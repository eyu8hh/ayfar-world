-- AYFAR WORLD · 2026-12-15 server/security hardening.
--
-- Contents:
--   (a) public.ayfar_points_totals(): authoritative points totals over ALL
--       finished, non-early-ended matches (the client summary in
--       js/games.js loadPointTotals only sees the latest 50 finished rows
--       and can undercount; it also matches state.phase='finished',
--       endedEarly<>true, positive scores only, shared = ayoub+farahati).
--       Legacy score key 'farhati' is accepted when 'farahati' is absent,
--       mirroring normalizeParticipantKeys in the client.
--   (b) EXECUTE hardening: revoke from public/anon, grant to authenticated,
--       for participant RPCs that previously relied on default PUBLIC grants.
--       Each function is guarded with to_regprocedure so the migration is a
--       no-op for objects that do not exist in a given environment.
--   (c) AI-quiz canonical key: ayfar_ai_quiz_submit_answer /
--       ayfar_ai_quiz_claim_grading accept and store the canonical
--       'farahati' key (legacy 'farhati' input is normalized, and a legacy
--       stored submission still counts). Required by the updated
--       ayfar-ai-quiz Edge Function; apply this migration before or together
--       with deploying that function version.
--   (d) public.ayfar_ai_quiz_bank_questions(...): service-role-only RPC that
--       draws quiz questions from the private bank
--       ayfar_private.game_question_bank so the quiz works for free without
--       OPENAI_API_KEY. The private schema is not exposed through PostgREST,
--       so the Edge Function cannot read the table directly with the
--       service-role client; this SECURITY DEFINER RPC is the narrow bridge.
--       EXECUTE is granted to service_role only, never to anon/authenticated,
--       and answers are returned only to the Edge Function, which stores
--       them in the RLS-locked session table and never sends them to clients
--       before both players submit.
--
-- Safety: idempotent and re-runnable, no destructive changes, no data
-- deletion, no RLS policy changes. NOT applied to production by this file;
-- applying it is a separate, explicitly approved step.

begin;

-- ---------------------------------------------------------------------------
-- (a) Authoritative points totals
-- ---------------------------------------------------------------------------
create or replace function public.ayfar_points_totals()
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_ayoub numeric := 0;
  v_farahati numeric := 0;
  v_matches bigint := 0;
begin
  if v_user is null then
    raise exception 'يجب تسجيل الدخول أولاً' using errcode = '42501';
  end if;
  select lower(p.role) into v_role
  from public.profiles p
  where p.id = v_user;
  if coalesce(v_role, '') not in ('ayoub', 'farahati', 'farhati') then
    raise exception 'الحساب غير مخوّل' using errcode = '42501';
  end if;

  select
    coalesce(sum(case
      when jsonb_typeof(g.state -> 'scores' -> 'ayoub') = 'number'
        then greatest((g.state -> 'scores' ->> 'ayoub')::numeric, 0)
      else 0
    end), 0),
    coalesce(sum(case
      when jsonb_typeof(g.state -> 'scores' -> 'farahati') = 'number'
        then greatest((g.state -> 'scores' ->> 'farahati')::numeric, 0)
      when jsonb_typeof(g.state -> 'scores' -> 'farhati') = 'number'
        then greatest((g.state -> 'scores' ->> 'farhati')::numeric, 0)
      else 0
    end), 0),
    count(*)
  into v_ayoub, v_farahati, v_matches
  from public.ayfar_games g
  where g.status = 'finished'
    and g.state ->> 'phase' = 'finished'
    and g.state -> 'endedEarly' is distinct from 'true'::jsonb;

  return jsonb_build_object(
    'ayoub', round(v_ayoub)::bigint,
    'farahati', round(v_farahati)::bigint,
    'shared', round(v_ayoub + v_farahati)::bigint,
    'matches', v_matches
  );
end;
$$;

revoke all on function public.ayfar_points_totals() from public, anon;
grant execute on function public.ayfar_points_totals() to authenticated;

-- ---------------------------------------------------------------------------
-- (b) EXECUTE hardening for participant RPCs (guarded; skip missing objects)
-- ---------------------------------------------------------------------------
do $$
declare
  v_signature text;
begin
  foreach v_signature in array array[
    'public.ayfar_game_set_secret(uuid, bigint, text)',
    'public.ayfar_game_guess_secret(uuid, bigint, text)',
    'public.ayfar_challenge_reject(uuid)',
    'public.ayfar_challenge_cancel(uuid)',
    'public.get_daily_love_letter()',
    'public.open_daily_love_letter(uuid)',
    'public.change_ayfar_stars(bigint, text)'
  ]
  loop
    if to_regprocedure(v_signature) is not null then
      execute format('revoke all on function %s from public, anon', v_signature);
      execute format('grant execute on function %s to authenticated', v_signature);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- (c) AI-quiz canonical participant key ('farahati'; legacy 'farhati' read)
-- ---------------------------------------------------------------------------
do $guard$
begin
  if to_regclass('public.ayfar_ai_quiz_sessions') is not null then
    execute $fn$
      create or replace function public.ayfar_ai_quiz_submit_answer(
        p_session_id uuid,
        p_role text,
        p_answer text
      )
      returns public.ayfar_ai_quiz_sessions
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        v_session public.ayfar_ai_quiz_sessions;
        v_role text := case when p_role = 'farhati' then 'farahati' else p_role end;
        v_answer text := left(btrim(coalesce(p_answer, '')), 240);
      begin
        if coalesce(v_role, '') not in ('ayoub', 'farahati') then
          raise exception 'دور اللاعب غير صالح';
        end if;
        if v_answer = '' then
          raise exception 'الإجابة فارغة';
        end if;

        update public.ayfar_ai_quiz_sessions
        set submissions = coalesce(submissions, '{}'::jsonb) || jsonb_build_object(v_role, v_answer),
            updated_at = now()
        where id = p_session_id
          and status = 'active'
          and not (coalesce(submissions, '{}'::jsonb) ? v_role)
          and not (v_role = 'farahati' and coalesce(submissions, '{}'::jsonb) ? 'farhati')
        returning * into v_session;

        if found then
          return v_session;
        end if;

        select * into v_session
        from public.ayfar_ai_quiz_sessions
        where id = p_session_id;

        if not found then
          raise exception 'جلسة المسابقة غير موجودة';
        end if;
        if v_session.status <> 'active' then
          raise exception 'هذه الجولة مكتملة بالفعل';
        end if;
        if coalesce(v_session.submissions, '{}'::jsonb) ? v_role
           or (v_role = 'farahati' and coalesce(v_session.submissions, '{}'::jsonb) ? 'farhati') then
          raise exception 'سبق أن أرسلت إجابتك لهذه الجولة';
        end if;
        raise exception 'تعذر حفظ الإجابة؛ أعد المحاولة';
      end;
      $body$;
    $fn$;

    execute $fn$
      create or replace function public.ayfar_ai_quiz_claim_grading(p_session_id uuid)
      returns public.ayfar_ai_quiz_sessions
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        v_session public.ayfar_ai_quiz_sessions;
      begin
        update public.ayfar_ai_quiz_sessions
        set grading_started_at = now(), updated_at = now()
        where id = p_session_id
          and status = 'active'
          and coalesce(submissions, '{}'::jsonb) ? 'ayoub'
          and (coalesce(submissions, '{}'::jsonb) ? 'farahati'
               or coalesce(submissions, '{}'::jsonb) ? 'farhati')
          and (grading_started_at is null or grading_started_at < now() - interval '2 minutes')
        returning * into v_session;
        if found then return v_session; end if;
        return null;
      end;
      $body$;
    $fn$;

    execute 'revoke all on function public.ayfar_ai_quiz_submit_answer(uuid, text, text) from public, anon, authenticated';
    execute 'grant execute on function public.ayfar_ai_quiz_submit_answer(uuid, text, text) to service_role';
    execute 'revoke all on function public.ayfar_ai_quiz_claim_grading(uuid) from public, anon, authenticated';
    execute 'grant execute on function public.ayfar_ai_quiz_claim_grading(uuid) to service_role';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- (d) Private-bank question draw for the AI quiz (service_role only)
-- ---------------------------------------------------------------------------
do $guard$
begin
  if to_regclass('ayfar_private.game_question_bank') is not null then
    execute $fn$
      create or replace function public.ayfar_ai_quiz_bank_questions(
        p_categories text[],
        p_difficulty text,
        p_count integer
      )
      returns jsonb
      language plpgsql
      security definer
      set search_path = ''
      as $body$
      declare
        v_count integer := greatest(1, least(coalesce(p_count, 15), 15));
        v_short text[] := coalesce(p_categories, '{}'::text[]);
        v_long text[];
        v_result jsonb;
      begin
        -- Only the Edge Function (service_role) may draw answer-bearing rows.
        if coalesce(auth.role(), '') <> 'service_role' then
          raise exception 'غير مخوّل' using errcode = '42501';
        end if;

        -- The client quiz uses short category names; the private bank may
        -- store the long names used by the client question bank. Match both.
        select coalesce(array_agg(case c
          when 'علوم' then 'العلوم والطبيعة'
          when 'تاريخ' then 'التاريخ والحضارات'
          when 'جغرافيا' then 'الجغرافيا والدول والعواصم'
          when 'سينما' then 'السينما والأفلام والمسلسلات'
          when 'ألغاز' then 'الألغاز والمنطق والذكاء'
          else c
        end), '{}'::text[])
        into v_long
        from unnest(v_short) as c;

        with deduped as (
          select distinct on (lower(btrim(b.question)))
            b.question, b.options, b.correct_answer, b.explanation,
            b.category, b.difficulty
          from ayfar_private.game_question_bank b
          where jsonb_typeof(b.options) = 'array'
            and jsonb_array_length(b.options) = 4
            and b.correct_answer between 0 and 3
            and btrim(b.question) <> ''
            and btrim(coalesce(b.options ->> b.correct_answer, '')) <> ''
          order by lower(btrim(b.question)), b.game_key, b.question_index
        ),
        ranked as (
          select d.*,
            (d.category = any (v_short) or d.category = any (v_long)) as category_match,
            (coalesce(p_difficulty, 'متنوع') = 'متنوع' or d.difficulty = p_difficulty) as difficulty_match
          from deduped d
        ),
        picked as (
          select *
          from ranked
          order by category_match desc, difficulty_match desc, random()
          limit v_count
        )
        select jsonb_agg(jsonb_build_object(
          'question', p.question,
          'answer', p.options ->> p.correct_answer,
          'explanation', coalesce(p.explanation, ''),
          'category', case p.category
            when 'العلوم والطبيعة' then 'علوم'
            when 'التاريخ والحضارات' then 'تاريخ'
            when 'الجغرافيا والدول والعواصم' then 'جغرافيا'
            when 'السينما والأفلام والمسلسلات' then 'سينما'
            when 'الألغاز والمنطق والذكاء' then 'ألغاز'
            else p.category
          end,
          'difficulty', p.difficulty,
          'options', p.options
        ) order by random())
        into v_result
        from picked p;

        -- Fewer rows than requested: signal insufficiency with an empty
        -- array so the caller can fall back instead of starting a short quiz.
        if v_result is null or jsonb_array_length(v_result) < v_count then
          return '[]'::jsonb;
        end if;
        return v_result;
      end;
      $body$;
    $fn$;

    execute 'revoke all on function public.ayfar_ai_quiz_bank_questions(text[], text, integer) from public, anon, authenticated';
    execute 'grant execute on function public.ayfar_ai_quiz_bank_questions(text[], text, integer) to service_role';
  end if;
end;
$guard$;

-- (e) Realtime publication for stars and daily letters, so the client's
-- postgres_changes subscriptions actually receive events. RLS still applies
-- to subscribers; this only enables change streaming for the two accounts.
do $pub$
declare
  t text;
begin
  foreach t in array array['ayfar_star_wallet','ayfar_star_history','love_letters']
  loop
    if to_regclass('public.' || t) is not null
       and not exists (
         select 1 from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = t
       ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$pub$;

commit;
