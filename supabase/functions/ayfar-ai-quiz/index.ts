import { createClient } from "npm:@supabase/supabase-js@2";

// AYFAR WORLD · AI quiz Edge Function.
// Canonical participant key is "farahati" everywhere. Existing sessions may
// still carry the legacy "farhati" key in submissions/results; reads accept
// it, writes always use the canonical key. The companion migration
// 202612150001 updates ayfar_ai_quiz_submit_answer / ayfar_ai_quiz_claim_grading
// to match, so apply that migration before (or together with) deploying this
// function version.
//
// Question generation is free by default: questions come from the private
// bank ayfar_private.game_question_bank through the service-role-only RPC
// ayfar_ai_quiz_bank_questions (the private schema is not exposed through
// PostgREST, so the service-role client cannot read the table directly).
// Client-supplied questions (the old localQuestions payload, which carried
// answers) are never accepted. OpenAI generation remains an optional
// fallback only when OPENAI_API_KEY is configured and the bank path fails.

const APP_ORIGINS = new Set([
  "https://eyu8hh.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && APP_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

// Classified, client-safe errors. Unexpected failures become a generic 500;
// raw error.message values from PostgREST/OpenAI are logged server-side only.
class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// 64 KiB: generous for the legacy client payload (which still sends the
// now-ignored localQuestions), small enough to bound abuse.
const MAX_BODY_BYTES = 65_536;
const TOTAL_QUESTIONS = 15;
const categories = ["ثقافة عامة", "علوم", "تاريخ", "جغرافيا", "المغرب", "سينما", "ألغاز"];
const difficulties = ["سهل", "متوسط", "صعب"];
const schema = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      minItems: 15,
      maxItems: 15,
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          answer: { type: "string" },
          explanation: { type: "string" },
          category: { type: "string", enum: categories },
          difficulty: { type: "string", enum: difficulties },
        },
        required: ["question", "answer", "explanation", "category", "difficulty"],
        additionalProperties: false,
      },
    },
  },
  required: ["questions"],
  additionalProperties: false,
};
const gradeSchema = {
  type: "object",
  properties: {
    correct: { type: "boolean" },
    feedback: { type: "string" },
  },
  required: ["correct", "feedback"],
  additionalProperties: false,
};

type Role = "ayoub" | "farahati";

function canonicalRole(raw: unknown): Role | null {
  const value = String(raw || "").toLowerCase();
  if (value === "ayoub") return "ayoub";
  if (value === "farahati" || value === "farhati") return "farahati";
  return null;
}

// Read a participant's submission, accepting the legacy "farhati" key found
// in sessions created before the canonical-key unification.
// deno-lint-ignore no-explicit-any
function submissionOf(session: any, role: Role): string | undefined {
  const submissions = session?.submissions || {};
  if (typeof submissions[role] === "string" && submissions[role]) return submissions[role];
  if (role === "farahati" && typeof submissions.farhati === "string" && submissions.farhati) {
    return submissions.farhati;
  }
  return undefined;
}

// deno-lint-ignore no-explicit-any
function submissionsState(session: any): { ayoub: boolean; farahati: boolean } {
  return {
    ayoub: !!submissionOf(session, "ayoub"),
    farahati: !!submissionOf(session, "farahati"),
  };
}

// Normalize stored results to the canonical key before returning them.
// deno-lint-ignore no-explicit-any
function normalizeResults(results: any): any {
  if (!results || typeof results !== "object") return results || null;
  if (!results.farahati && results.farhati) {
    const { farhati, ...rest } = results;
    return { ...rest, farahati: farhati };
  }
  return results;
}

async function openAI(input: string, formatName: string, formatSchema: unknown) {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new Error("OPENAI_API_KEY is not configured.");
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      input,
      text: { format: { type: "json_schema", name: formatName, strict: true, schema: formatSchema } },
      store: false,
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`OpenAI request failed with status ${response.status}.`);
  const text = data?.output?.flatMap((o: any) => o.content || []).find((c: any) => c.type === "output_text")?.text;
  if (!text) throw new Error("OpenAI returned no usable output.");
  return JSON.parse(text);
}

function normalize(v: string) {
  return String(v || "").normalize("NFKC").toLocaleLowerCase("ar")
    .replace(/[ًٌٍَُِّْـٰ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/ة/g, "ه").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

interface QuizQuestion {
  question: string;
  answer: string;
  explanation: string;
  category: string;
  difficulty: string;
  options: string[];
}

// deno-lint-ignore no-explicit-any
function sanitizeQuestions(raw: any, requireOptions = true): QuizQuestion[] | null {
  if (!Array.isArray(raw) || raw.length !== TOTAL_QUESTIONS) return null;
  const questions: QuizQuestion[] = [];
  for (const q of raw) {
    if (
      !q || typeof q.question !== "string" || !q.question.trim() ||
      typeof q.answer !== "string" || !q.answer.trim() ||
      (requireOptions
        ? !Array.isArray(q.options) || q.options.length < 2 ||
          !q.options.every((v: unknown) => typeof v === "string" && v.trim())
        : q.options !== undefined && !Array.isArray(q.options))
    ) return null;
    questions.push({
      question: q.question.slice(0, 500),
      answer: q.answer.slice(0, 160),
      explanation: typeof q.explanation === "string" ? q.explanation.slice(0, 500) : "",
      category: categories.includes(q.category) ? q.category : "ثقافة عامة",
      difficulty: difficulties.includes(q.difficulty) ? q.difficulty : "متوسط",
      options: Array.isArray(q.options) ? q.options.slice(0, 4).map((v: string) => v.slice(0, 160)) : [],
    });
  }
  return questions;
}

// Free path: draw questions from the private bank via the service-role-only
// RPC. Answers stay server-side; only question/options/category/difficulty
// are ever returned to the client.
// deno-lint-ignore no-explicit-any
async function questionsFromBank(admin: any, cats: string[], level: string): Promise<QuizQuestion[] | null> {
  const { data, error } = await admin.rpc("ayfar_ai_quiz_bank_questions", {
    p_categories: cats,
    p_difficulty: level,
    p_count: TOTAL_QUESTIONS,
  });
  if (error) {
    console.warn("ayfar-ai-quiz: private bank RPC unavailable:", error.code || error.message);
    return null;
  }
  return sanitizeQuestions(data);
}

async function generateQuestions(
  // deno-lint-ignore no-explicit-any
  admin: any,
  cats: string[],
  level: string,
): Promise<QuizQuestion[]> {
  const fromBank = await questionsFromBank(admin, cats, level);
  if (fromBank) return fromBank;

  // Optional paid fallback, only when a key is configured.
  if (Deno.env.get("OPENAI_API_KEY")) {
    try {
      const prompt = `أنشئ مسابقة عربية أصلية من 15 سؤالاً بالضبط، متنوعة وغير مكررة داخل المجموعة. استخدم التصنيفات التالية فقط: ${cats.join("، ")}. مستوى الصعوبة: ${level === "متنوع" ? "وزع الأسئلة على السهل والمتوسط والصعب" : level}. اجعل الأسئلة دقيقة وذات إجابة محددة ومعلومة عامة مستقرة، وضمن المغرب وأسئلته عند اختيار تصنيف المغرب. لا تخترع حقائق أو أسئلة ملتبسة. أخرج JSON فقط وفق المخطط.`;
      const generated = await openAI(prompt, "ayfar_quiz", schema);
      // OpenAI-generated questions are free-text (no options), as before.
      const questions = sanitizeQuestions(generated.questions, false);
      if (questions) return questions;
    } catch (error) {
      console.warn("ayfar-ai-quiz: OpenAI fallback failed:", error);
    }
  }
  throw new HttpError(503, "تعذر تجهيز أسئلة المسابقة الآن؛ حاولا مجدداً بعد قليل.");
}

// deno-lint-ignore no-explicit-any
async function gradeSession(admin: any, session: any) {
  if (session.status === "revealed") {
    return { submitted: true, waiting: false, results: normalizeResults(session.results), index: session.current_index, total: TOTAL_QUESTIONS };
  }
  if (session.status !== "active" || !submissionOf(session, "ayoub") || !submissionOf(session, "farahati")) {
    return { submitted: true, waiting: true, status: session.status, index: session.current_index, total: TOTAL_QUESTIONS };
  }
  const { data: claimed, error: claimError } = await admin.rpc("ayfar_ai_quiz_claim_grading", { p_session_id: session.id });
  if (claimError) throw claimError;
  if (!claimed) {
    const { data: latest, error } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("id", session.id).single();
    if (error) throw error;
    if (latest.status === "revealed") {
      return { submitted: true, waiting: false, results: normalizeResults(latest.results), index: latest.current_index, total: TOTAL_QUESTIONS };
    }
    return { submitted: true, waiting: true, status: latest.status, index: latest.current_index, total: TOTAL_QUESTIONS };
  }
  const q = claimed.questions[claimed.current_index];
  const judged = await Promise.all((["ayoub", "farahati"] as Role[]).map(async (p) => {
    const playerAnswer = submissionOf(claimed, p) || "";
    let correct = normalize(playerAnswer) === normalize(q.answer);
    let feedback = correct ? "إجابة صحيحة، أحسنت!" : "ليست الإجابة المطابقة للإجابة النموذجية.";
    if (Deno.env.get("AYFAR_AI_GRADING_ENABLED") === "true" && Deno.env.get("OPENAI_API_KEY")) {
      try {
        const out = await openAI(`قيّم إجابة اللاعب في مسابقة ثقافة عامة. السؤال: ${q.question}. الإجابة النموذجية: ${q.answer}. إجابة اللاعب: ${playerAnswer}. اعتبر المرادفات والصياغات المختلفة صحيحة إذا كان المعنى صحيحاً. لا تقبل إجابة تناقض الحقيقة. أعد JSON فيه correct وfeedback بالعربية بجملة قصيرة.`, "ayfar_answer_grade", gradeSchema);
        correct = out.correct;
        feedback = out.feedback;
      } catch (error) {
        console.warn("ayfar-ai-quiz: AI grading unavailable; using local answer matching:", error);
      }
    }
    return { answer: playerAnswer, correct, feedback, points: correct ? 2 : 0 };
  }));
  const results = { ayoub: judged[0], farahati: judged[1], correctAnswer: q.answer, explanation: q.explanation };
  const { data: saved, error: saveError } = await admin.from("ayfar_ai_quiz_sessions")
    .update({ results, status: "revealed", grading_started_at: null, updated_at: new Date().toISOString() })
    .eq("id", claimed.id).eq("status", "active").eq("grading_started_at", claimed.grading_started_at)
    .select("id").maybeSingle();
  if (saveError) throw saveError;
  if (!saved) {
    const { data: latest, error } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("id", claimed.id).single();
    if (error) throw error;
    if (latest.status === "revealed") {
      return { submitted: true, waiting: false, results: normalizeResults(latest.results), index: latest.current_index, total: TOTAL_QUESTIONS };
    }
    return { submitted: true, waiting: true, status: latest.status, index: latest.current_index, total: TOTAL_QUESTIONS };
  }
  return { submitted: true, waiting: false, results, index: claimed.current_index, total: TOTAL_QUESTIONS };
}

// deno-lint-ignore no-explicit-any
function sessionPayload(session: any) {
  const q = session.questions?.[session.current_index];
  return {
    sessionId: session.id,
    index: session.current_index,
    total: TOTAL_QUESTIONS,
    question: q?.question || "",
    options: q?.options || [],
    category: q?.category || "",
    difficulty: q?.difficulty || "",
    status: session.status,
    submissions: submissionsState(session),
    results: normalizeResults(session.results),
  };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) throw new HttpError(401, "يجب تسجيل الدخول.");
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) throw new Error("Supabase environment is incomplete.");

    const declaredLength = Number(req.headers.get("Content-Length") || 0);
    if (declaredLength > MAX_BODY_BYTES) throw new HttpError(413, "حجم الطلب أكبر من المسموح.");
    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      throw new HttpError(413, "حجم الطلب أكبر من المسموح.");
    }
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody || "{}");
    } catch {
      throw new HttpError(400, "جسم الطلب غير صالح.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new HttpError(400, "جسم الطلب غير صالح.");
    }
    // Note: any client-supplied questions/answers (legacy localQuestions)
    // are deliberately ignored; questions only come from the private bank
    // or the optional server-side OpenAI fallback.
    const { action, gameId, sessionId, answer, categories: requestedCats, difficulty } = body as {
      action?: unknown;
      gameId?: unknown;
      sessionId?: unknown;
      answer?: unknown;
      categories?: unknown;
      difficulty?: unknown;
    };
    if (!["create", "status", "submit", "next"].includes(String(action))) {
      throw new HttpError(400, "إجراء غير معروف.");
    }
    for (const [value, label] of [[gameId, "المباراة"], [sessionId, "الجلسة"]] as const) {
      if (value !== undefined && value !== null && !UUID_PATTERN.test(String(value))) {
        throw new HttpError(400, `معرّف ${label} غير صالح.`);
      }
    }
    if (answer !== undefined && typeof answer !== "string") {
      throw new HttpError(400, "الإجابة غير صالحة.");
    }

    const authClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userError } = await authClient.auth.getUser();
    if (userError || !userData.user) throw new HttpError(401, "جلسة الدخول غير صالحة.");
    const admin = createClient(url, service, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const userId = userData.user.id;

    let resolvedGameId = gameId ? String(gameId) : null;
    if (!resolvedGameId && sessionId) {
      const { data: linkedSession } = await admin.from("ayfar_ai_quiz_sessions").select("game_id").eq("id", String(sessionId)).maybeSingle();
      resolvedGameId = linkedSession?.game_id || null;
    }
    if (!resolvedGameId) throw new HttpError(400, "معرّف المباراة أو الجلسة غير صالح.");
    const { data: game, error: gameError } = await admin.from("ayfar_games").select("id,game_key,status,host_id,guest_id,state").eq("id", resolvedGameId).maybeSingle();
    if (gameError) throw gameError;
    if (!game || ![game.host_id, game.guest_id].includes(userId)) {
      throw new HttpError(403, "المباراة غير موجودة أو لست مشاركاً فيها.");
    }
    if (game.game_key !== "riddles" || game.status !== "playing" || !game.state?.aiQuiz) {
      throw new HttpError(400, "هذه المباراة ليست في وضع المسابقة الذكية.");
    }
    const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (profileError) throw profileError;
    const role = canonicalRole(profile?.role);
    if (!role) throw new HttpError(403, "الحساب غير مخوّل.");

    if (action === "create") {
      const { data: existing } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("game_id", game.id).maybeSingle();
      if (existing) return json(sessionPayload(existing), 200, origin);
      const cats = Array.isArray(requestedCats)
        ? requestedCats.filter((c: unknown): c is string => typeof c === "string" && categories.includes(c))
        : categories;
      if (!cats.length) throw new HttpError(400, "اختر تصنيفاً واحداً على الأقل.");
      const level = ["متنوع", ...difficulties].includes(String(difficulty)) ? String(difficulty) : "متنوع";
      const questions = await generateQuestions(admin, cats, level);
      const { data: session, error } = await admin.from("ayfar_ai_quiz_sessions").insert({
        game_id: game.id, questions, current_index: 0, submissions: {}, status: "active",
      }).select("*").single();
      if (error) {
        if (error.code === "23505") {
          const { data: raced } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("game_id", game.id).maybeSingle();
          if (raced) return json(sessionPayload(raced), 200, origin);
        }
        throw error;
      }
      return json(sessionPayload(session), 200, origin);
    }

    if (!sessionId) throw new HttpError(400, "معرّف جلسة المسابقة مطلوب.");
    const { data: session, error: sessionError } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("id", String(sessionId)).eq("game_id", game.id).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) throw new HttpError(404, "جلسة المسابقة غير موجودة.");

    if (action === "status") {
      let latest = session;
      if (latest.status === "active" && submissionOf(latest, "ayoub") && submissionOf(latest, "farahati")) {
        const outcome = await gradeSession(admin, latest);
        if (!outcome.waiting) return json({ ...outcome, status: "revealed" }, 200, origin);
        const { data: refreshed } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("id", session.id).maybeSingle();
        if (refreshed) latest = refreshed;
      }
      const payload = sessionPayload(latest);
      return json({
        status: payload.status,
        index: payload.index,
        total: payload.total,
        question: payload.question,
        options: payload.options,
        category: payload.category,
        difficulty: payload.difficulty,
        submissions: payload.submissions,
        results: payload.results,
      }, 200, origin);
    }

    if (action === "submit") {
      if (session.status !== "active") {
        if (session.status === "revealed") {
          return json({ submitted: true, waiting: false, results: normalizeResults(session.results), index: session.current_index, total: TOTAL_QUESTIONS }, 200, origin);
        }
        throw new HttpError(409, "هذه الجولة مكتملة بالفعل.");
      }
      const cleanAnswer = String(answer || "").trim().slice(0, 240);
      if (!cleanAnswer && !submissionOf(session, role)) throw new HttpError(400, "اكتب إجابتك أولاً.");
      let latest = session;
      if (!submissionOf(latest, role)) {
        const { data: submittedSession, error: submissionError } = await admin.rpc("ayfar_ai_quiz_submit_answer", {
          p_session_id: session.id, p_role: role, p_answer: cleanAnswer,
        });
        if (submissionError) {
          const { data: refreshed } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("id", session.id).maybeSingle();
          if (!refreshed || !submissionOf(refreshed, role)) {
            console.warn("ayfar-ai-quiz: submission rejected:", submissionError.code || submissionError.message);
            throw new HttpError(409, "تعذر حفظ الإجابة؛ حدّث المسابقة وحاول مجدداً.");
          }
          latest = refreshed;
        } else if (submittedSession) latest = submittedSession;
      }
      if (!submissionOf(latest, "ayoub") || !submissionOf(latest, "farahati")) {
        return json({ submitted: true, waiting: true, status: latest.status }, 200, origin);
      }
      return json(await gradeSession(admin, latest), 200, origin);
    }

    if (action === "next") {
      if (role !== "ayoub") throw new HttpError(403, "أيوب فقط يمكنه الانتقال للسؤال التالي.");
      if (session.status === "finished") return json({ finished: true, total: TOTAL_QUESTIONS }, 200, origin);
      if (session.status !== "revealed") throw new HttpError(409, "لم تُكشف نتيجة الجولة بعد.");
      const nextIndex = session.current_index + 1;
      if (nextIndex >= TOTAL_QUESTIONS) {
        const { data: finished, error } = await admin.from("ayfar_ai_quiz_sessions").update({ status: "finished", updated_at: new Date().toISOString() }).eq("id", session.id).eq("status", "revealed").eq("current_index", session.current_index).select("id").maybeSingle();
        if (error) throw error;
        if (!finished) {
          const { data: latest } = await admin.from("ayfar_ai_quiz_sessions").select("status").eq("id", session.id).maybeSingle();
          if (latest?.status !== "finished") throw new HttpError(409, "تعذر إنهاء المسابقة؛ حدّث الصفحة وحاول مجدداً.");
        }
        return json({ finished: true, total: TOTAL_QUESTIONS }, 200, origin);
      }
      const next = session.questions[nextIndex];
      const { data: advanced, error } = await admin.from("ayfar_ai_quiz_sessions").update({ current_index: nextIndex, submissions: {}, results: null, grading_started_at: null, status: "active", updated_at: new Date().toISOString() }).eq("id", session.id).eq("status", "revealed").eq("current_index", session.current_index).select("id").maybeSingle();
      if (error) throw error;
      if (!advanced) {
        const { data: latest } = await admin.from("ayfar_ai_quiz_sessions").select("*").eq("id", session.id).maybeSingle();
        if (latest?.status === "active") {
          const currentQuestion = latest.questions[latest.current_index];
          return json({ finished: false, index: latest.current_index, total: TOTAL_QUESTIONS, question: currentQuestion.question, options: currentQuestion.options || [], category: currentQuestion.category, difficulty: currentQuestion.difficulty }, 200, origin);
        }
        throw new HttpError(409, "تعذر الانتقال؛ حدّث المسابقة وحاول مجدداً.");
      }
      return json({ finished: false, index: nextIndex, total: TOTAL_QUESTIONS, question: next.question, options: next.options || [], category: next.category, difficulty: next.difficulty }, 200, origin);
    }
    throw new HttpError(400, "إجراء غير معروف.");
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status, origin);
    console.error("ayfar-ai-quiz:", error);
    return json({ error: "حدث خطأ غير متوقع؛ حاولا مجدداً بعد قليل." }, 500, origin);
  }
});
