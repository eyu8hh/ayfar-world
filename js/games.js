(()=> {
"use strict";
const client=()=>window.ayfarSupabase,$=s=>document.querySelector(s);
const names={who:"من يعرف الآخر أكثر؟",thisorthat:"هذا أم ذاك؟",qa:"سؤال وجواب",truth:"صراحة أم تحدي",speed:"تحدي السرعة",mixed:"معرفة مختلطة",predict:"ماذا سيختار؟",compatibility:"اختبار التوافق",riddles:"الألغاز والفوازير",flags:"تحدي أعلام الدول",geography:"العواصم والجغرافيا"};
const prompts={
 who:["ما أكثر شيء يفرح شريكك؟","ما الوجبة التي يفضلها شريكك؟","ما أكثر شيء يزعج شريكك؟","ما المكان الذي يتمنى شريكك زيارته؟","ما الهدية التي تسعد شريكك؟"],
 thisorthat:[["البحر","الجبل"],["القهوة","الشاي"],["السهر","الاستيقاظ مبكراً"],["السفر","البقاء في المنزل"],["الأفلام","المسلسلات"],["الصيف","الشتاء"],["المكالمات","الرسائل"],["المفاجآت","التخطيط"],["الحلو","المالح"],["مدينة","طبيعة"]],
 qa:["ما ذكرى تتمنى أن نعيشها معاً؟","ما الشيء الصغير الذي يحسن يومك؟","ما صفة تحبها في نفسك؟","ما مكانك المفضل للهدوء؟","ما حلم تريد تحقيقه؟","ما أكثر موقف جعلك تبتسم مؤخراً؟"],
 truth:["ما أول انطباع أخذته عني؟","ما شيء لم تخبرني به من قبل؟","صف يوماً مثالياً بالنسبة لك.","ما عادة مضحكة لديك؟","قل مجاملة صادقة للطرف الآخر."],
 dare:["أرسل رسالة صوتية تقول فيها ثلاث صفات تحبها في الطرف الآخر.","قل مجاملة صادقة دون استخدام كلمة جميل.","اختر أغنية تصف مزاجك الآن وأرسل اسمها.","قلّد طريقة كلام الطرف الآخر لعشر ثوانٍ.","اكتب ذكرى جميلة جمعتكما في جملة واحدة."],
 speed:[],
 mixed:[], predict:["ما النشاط الذي تفضله في عطلة نهاية الأسبوع؟","ما الهدية التي تختارها؟","أي وجهة سفر تفضل؟","ما الطعام الذي تختاره الآن؟","هل تفضل الهدوء أم المغامرة؟","ما نوع السهر الذي تختاره؟","أي فصل من السنة تفضله؟","كيف تفضل قضاء يوم عطلة؟","أي نوع أفلام تختار للمشاهدة؟","ما المشروب الذي تطلبه غالباً؟"],
 compatibility:[["وقت الصباح","وقت المساء"],["البحر","الجبل"],["رسالة","مكالمة"],["فيلم","نزهة"],["تخطيط","عفوية"],["القهوة","الشاي"],["السفر","الاستقرار"],["الهدوء","الحركة"],["المفاجآت","التخطيط المسبق"],["المدينة","الطبيعة"]],

 riddles:[]
};
let sourceBank=[];
const quizBanks={mixed:[],speed:[],riddles:[],geography:[]};
const BANK_GAME_KEYS=new Set(["mixed","speed","riddles","geography"]);
const SERVER_BANK_GAME_KEYS=new Set([...BANK_GAME_KEYS,"flags"]);
let questionBankLoadPromise=null;
function loadQuestionScript(src){
 return new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src=src;script.async=false;script.onload=resolve;
  script.onerror=()=>{script.remove();reject(new Error("تعذر تحميل بنك الأسئلة. تحقق من الاتصال ثم أعد المحاولة."));};
  document.head.appendChild(script);
 });
}
async function ensureQuestionBank(){
 if(questionBankLoadPromise)return questionBankLoadPromise;
 questionBankLoadPromise=(async()=>{
  if(!Array.isArray(window.AYFAR_QUESTION_BANK))await loadQuestionScript("js/ayfar-question-bank.js?v=2");
  if(!window.AYFAR_QUESTION_BANK_STATS)await loadQuestionScript("js/ayfar-question-bank-expansion.js?v=2");
  sourceBank=Array.isArray(window.AYFAR_QUESTION_BANK)?window.AYFAR_QUESTION_BANK:[];
  quizBanks.mixed=sourceBank;quizBanks.speed=sourceBank;
  quizBanks.riddles=sourceBank.filter(q=>q.category==="الألغاز والمنطق والذكاء");
  quizBanks.geography=sourceBank.filter(q=>q.category==="الجغرافيا والدول والعواصم");
  if(!sourceBank.length)throw new Error("بنك الأسئلة غير متاح حالياً.");
 })();
 try{await questionBankLoadPromise;}catch(error){questionBankLoadPromise=null;throw error;}
}
let room=null,role=null,uid=null,channel=null,poll=null,roomRefreshBusy=false,roomRefreshQueued=false,lastPointTotals=null,clock=null,speedExpiryPending=false,aiNextPending=false,aiStatusPoll=null,aiStatusBusy=false,serverClockOffsetMs=0;let chatOpen=false,chatSending=false,chatDraft="",chatShouldFocus=false;let challengeChannel=null,challengePoll=null,incomingChallenge=null,outgoingChallenge=null,challengeBusy=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const canonicalRole=p=>["farahati","farhati"].includes(String(p||"").toLowerCase())?"farahati":"ayoub";
const other=p=>canonicalRole(p)==="ayoub"?"farahati":"ayoub",label=p=>p==="ayoub"?"أيوب 🌙":"فرحتي 🌸";
const norm=v=>String(v??"").normalize("NFKC").replace(/[ًٌٍَُِّْـٰ]/g,"").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/[٠-٩۰-۹]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d)>=0?"٠١٢٣٤٥٦٧٨٩".indexOf(d):"۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\s+/g," ").trim().toLocaleLowerCase("ar");

// Draft protection: a re-render triggered by the partner (Realtime/poll) must
// never erase what is being typed here. Only fields the user actually edited
// (value differs from the server-rendered default) are captured, together
// with focus and caret, then restored after the rebuild. Values confirmed as
// submitted are marked consumed so a successful send is not revived as a draft.
const consumedDrafts=new Map();
function draftKey(el){
 if(el.id)return "#"+el.id;
 if(el.name)return (el.type==="checkbox"||el.type==="radio")?el.name+"="+el.value:el.name;
 return null;
}
function draftFields(container){
 return container?[...container.querySelectorAll("input,textarea,select")].filter(el=>draftKey(el)&&!["file","hidden","button","submit","reset","image"].includes(el.type)):[];
}
function isDirtyDraft(el){
 if(el.type==="checkbox"||el.type==="radio")return el.checked!==el.defaultChecked;
 if(el.tagName==="SELECT"){const d=[...el.options].find(o=>o.defaultSelected)||el.options[0];return el.value!==(d?d.value:"");}
 return el.value!==el.defaultValue;
}
function captureDrafts(container){
 const snap={values:new Map(),focusKey:null,selectionStart:null,selectionEnd:null,selectionDirection:null};
 for(const el of draftFields(container)){
  const key=draftKey(el);
  if(consumedDrafts.has(key)){
   const consumed=consumedDrafts.get(key);consumedDrafts.delete(key);
   if(consumed.checked!==undefined?el.checked===consumed.checked:el.value===consumed.value)continue;
  }
  if(isDirtyDraft(el))snap.values.set(key,el.type==="checkbox"||el.type==="radio"?{checked:el.checked}:{value:el.value});
 }
 const active=document.activeElement;
 if(active&&container&&container.contains(active)&&draftKey(active)){
  snap.focusKey=draftKey(active);
  try{snap.selectionStart=active.selectionStart;snap.selectionEnd=active.selectionEnd;snap.selectionDirection=active.selectionDirection;}catch(_){}
 }
 return snap;
}
function restoreDrafts(container,snap){
 if(!container||!snap)return;
 for(const el of draftFields(container)){
  const key=draftKey(el),saved=snap.values.get(key);
  if(saved){
   if(saved.checked!==undefined){if(el.checked!==saved.checked)el.checked=saved.checked;}
   else if(el.value!==saved.value)el.value=saved.value;
  }
  if(key===snap.focusKey){
   el.focus({preventScroll:true});
   if(snap.selectionStart!==null){try{el.setSelectionRange(snap.selectionStart,snap.selectionEnd,snap.selectionDirection||"none");}catch(_){}}
  }
 }
}
// Snapshot the exact values being sent, so typing that continues while
// the request is in flight is not mistaken for the submitted draft.
function submittedDraftValues(container){
 const values=new Map();
 for(const el of draftFields(container))values.set(draftKey(el),el.type==="checkbox"||el.type==="radio"?{checked:el.checked}:{value:el.value});
 return values;
}
function markDraftsSubmitted(container){
 const values=container instanceof Map?container:submittedDraftValues(container);
 for(const [key,value] of values)consumedDrafts.set(key,value);
}
function show(html){const body=$("#pagebody"),drafts=captureDrafts(body);$("#home").classList.add("hidden");$("#page").classList.remove("hidden");body.innerHTML=html;restoreDrafts(body,drafts)}
function toast(t){const x=$("#toast");if(x){x.textContent=t;x.classList.add("show");setTimeout(()=>x.classList.remove("show"),2200)}}
async function currentUser(){const {data,error}=await client().auth.getUser();if(error||!data.user)throw Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");uid=data.user.id}
async function rpc(n,a){const {data,error}=await client().rpc(n,a);if(error)throw error;return data}
function shuffleOrder(n){const order=Array.from({length:n},(_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}return order}
function questionIndex(s,key,len){const order=s.questionOrder?.[key];return order?.length?order[(s.round-1)%order.length]:(s.round-1)%len}
function normalizeParticipantKeys(state){if(!state||typeof state!=="object")return state;const move=(obj)=>{if(!obj||typeof obj!=="object")return;if(Object.prototype.hasOwnProperty.call(obj,"farhati")){if(!Object.prototype.hasOwnProperty.call(obj,"farahati"))obj.farahati=obj.farhati;delete obj.farhati;}};for(const key of ["scores","answers","truthAnswers","guesses","truthChoice","aiSubmitted","aiResults","bankResult","whoSubmitted","whoJudgments"])move(state[key]);if(!state.scores||typeof state.scores!=="object")state.scores={ayoub:0,farahati:0};if(!state.answers||typeof state.answers!=="object")state.answers={};if(Array.isArray(state.chatMessages))state.chatMessages.forEach(m=>{if(m?.sender==="farhati")m.sender="farahati"});return state}
function fresh(key){const sizes={...Object.fromEntries(Object.keys(prompts).map(k=>[k,prompts[k].length])),...Object.fromEntries(["flags"].map(k=>[k,window.AYFAR_KNOWLEDGE?.[k]?.length||0]))};for(const [k,list] of Object.entries(quizBanks))sizes[k]=list.length;const questionOrder={};for(const [k,n] of Object.entries(sizes))if(n)questionOrder[k]=shuffleOrder(n);return {key,phase:"ready",round:0,total:key==="thisorthat"||key==="predict"||key==="compatibility"||key==="riddles"||key==="flags"||key==="geography"||key==="mixed"?10:5,scores:{ayoub:0,farahati:0},answers:{},history:[],turn:"ayoub",questionIndex:0,questionOrder,scoredRound:0,found:[],diffIndex:Math.floor(Math.random()*12)}}
const ROOM_KEY="ayfar_active_room_v1",LAST_GAME_KEY="ayfar_last_game_v1";function rememberGame(key,id){try{localStorage.setItem(LAST_GAME_KEY,JSON.stringify({key,id,at:Date.now()}))}catch(_){}}function cleanup(){chatOpen=false;chatSending=false;chatDraft="";if(channel)client().removeChannel(channel);channel=null;if(poll)clearInterval(poll);poll=null;if(clock)clearInterval(clock);clock=null;if(aiStatusPoll)clearInterval(aiStatusPoll);aiStatusPoll=null;aiStatusBusy=false;speedExpiryPending=false;room=null;roomRefreshQueued=false;try{localStorage.removeItem(ROOM_KEY)}catch(_){}}
async function leaveCurrentGame(){if(room&&room.state?.phase!=="finished"){try{localStorage.removeItem(ROOM_KEY);}catch(_){}cleanup();location.reload();return;}cleanup();location.reload();}
function challengeGameName(challenge){return challenge?.state?.aiQuiz?"المسابقة الذكية":names[typeof challenge==="string"?challenge:challenge?.game_key]||"لعبتنا الخاصة";}
function showChallengeWaiting(c){
 if(document.querySelector("#challenge-waiting"))return;
 show('<div class="panel challenge-waiting-card" id="challenge-waiting"><div class="challenge-orbit"><span>♡</span></div><small class="eyebrow">AYFAR · PRIVATE CHALLENGE</small><h2>أرسلت تحدياً إلى '+(role==="ayoub"?"فرحتي 🌸":"أيوب 🌙")+'</h2><p>اخترنا لعبة <b>'+esc(challengeGameName(c))+'</b>. سيبدأ اللعب تلقائياً عندما يقبل الطرف الآخر.</p><div class="challenge-waiting-status"><span class="challenge-pulse"></span> بانتظار القبول</div><button type="button" class="secondary-action" id="cancel-game-challenge">إلغاء التحدي</button></div>');
 $("#cancel-game-challenge")?.addEventListener("click",cancelChallenge);
}
function renderIncomingChallenge(c){
 let layer=document.getElementById("ayfar-challenge-layer");
 if(!c){if(layer)layer.remove();return;}
 if(!layer){layer=document.createElement("div");layer.id="ayfar-challenge-layer";document.body.appendChild(layer);}
 if(layer.dataset.dismissedChallenge===c.id)return;
 layer.innerHTML='<section class="challenge-invite-card" role="dialog" aria-modal="true" aria-label="تحدٍّ جديد"><div class="challenge-invite-top"><span class="challenge-invite-icon">♡</span><span class="challenge-invite-kicker">AYFAR · NEW CHALLENGE</span><button type="button" class="challenge-dismiss" id="challenge-dismiss" aria-label="إغلاق">×</button></div><small class="eyebrow">تحدٍّ جديد من '+(role==="ayoub"?"فرحتي 🌸":"أيوب 🌙")+'</small><h2>هل أنت مستعد للعب؟</h2><p>تمت دعوتك إلى <b>'+esc(challengeGameName(c.game_key))+'</b>. اقبل التحدي لنبدأ معاً.</p><div class="challenge-invite-actions"><button type="button" class="primary" id="accept-game-challenge" '+(challengeBusy?'disabled':'')+'><span>✓</span> قبول التحدي</button><button type="button" class="secondary-action" id="reject-game-challenge" '+(challengeBusy?'disabled':'')+'>رفض التحدي</button></div><div class="challenge-secure-note">مباراة خاصة بين حسابيكما فقط</div></section>';
 $("#challenge-dismiss")?.addEventListener("click",()=>{const box=document.getElementById("ayfar-challenge-layer");if(!box)return;box.dataset.dismissedChallenge=c.id;box.style.background="transparent";box.style.backdropFilter="none";box.style.webkitBackdropFilter="none";box.style.placeItems="start center";box.style.padding="12px";box.innerHTML='<button type="button" class="challenge-mini-pill" id="reopen-game-challenge">♡ تحدٍّ بانتظارك · عرض</button>';$("#reopen-game-challenge")?.addEventListener("click",()=>{box.dataset.dismissedChallenge="";box.style.background="rgba(34,13,24,.48)";box.style.backdropFilter="blur(8px)";box.style.webkitBackdropFilter="blur(8px)";box.style.placeItems="center";box.style.padding="20px";renderIncomingChallenge(c)});});
 $("#accept-game-challenge")?.addEventListener("click",()=>acceptChallenge(c.id));
 $("#reject-game-challenge")?.addEventListener("click",()=>rejectChallenge(c.id));
}
async function launchAcceptedChallenge(c){
 if(!c?.game_id||room?.id===c.game_id)return;
 const {data,error}=await client().rpc("ayfar_game_get",{p_game_id:c.game_id});
 if(error||!data){if(error)console.warn("AYFAR accepted challenge:",error);return;}
 if(BANK_GAME_KEYS.has(data.game_key))await ensureQuestionBank();
 if(room)cleanup();
 room=data;role=canonicalRole(window.WorldStore.get().active);
 try{localStorage.setItem(ROOM_KEY,room.id);localStorage.removeItem("ayfar_pending_challenge_v1")}catch(_){}
 outgoingChallenge=null;renderIncomingChallenge(null);watch();render();toast("تم قبول التحدي! لنبدأ اللعب ❤️");
}
async function refreshChallenges(){
 if(!uid||document.hidden)return;
 const {data,error}=await client().from("ayfar_game_challenges").select("*").or("from_user.eq."+uid+",to_user.eq."+uid).order("created_at",{ascending:false}).limit(20);
 if(error){console.warn("AYFAR challenge sync:",error);return;}
 const rows=data||[];
 const pendingIncoming=rows.find(c=>c.to_user===uid&&c.status==="pending")||null;
 const pendingOutgoing=rows.find(c=>c.from_user===uid&&c.status==="pending")||null;
 const acceptedStored=(()=>{try{return localStorage.getItem("ayfar_pending_challenge_v1")}catch(_){return null}})();
 incomingChallenge=pendingIncoming;
 renderIncomingChallenge(incomingChallenge);
 if(pendingOutgoing){
  outgoingChallenge=pendingOutgoing;
  if(!acceptedStored){try{localStorage.setItem("ayfar_pending_challenge_v1",pendingOutgoing.id)}catch(_){}}
  if(!room&&!document.querySelector("#challenge-waiting"))showChallengeWaiting(pendingOutgoing);
 }
 const accepted=rows.find(c=>c.id===acceptedStored&&c.from_user===uid&&c.status==="accepted"&&c.game_id);
 if(accepted){await launchAcceptedChallenge(accepted);return;}
 const ended=rows.find(c=>c.id===acceptedStored&&c.from_user===uid&&["rejected","cancelled","expired"].includes(c.status));
 if(ended){
  try{localStorage.removeItem("ayfar_pending_challenge_v1")}catch(_){}
  outgoingChallenge=null;
  if(document.querySelector("#challenge-waiting")){toast(ended.status==="rejected"?"تم رفض التحدي":"انتهى التحدي");location.reload();}
 }
}
async function initChallenges(profileRole){
 try{
  await currentUser();
  role=canonicalRole(profileRole||window.WorldStore.get().active);
  if(challengeChannel)client().removeChannel(challengeChannel);
  challengeChannel=client().channel("ayfar-challenges-"+uid).on("postgres_changes",{event:"*",schema:"public",table:"ayfar_game_challenges"},()=>refreshChallenges()).subscribe();
  if(challengePoll)clearInterval(challengePoll);
  await refreshChallenges();
  if(!document.hidden)challengePoll=setInterval(refreshChallenges,4000);
 }catch(e){console.warn("AYFAR challenge initialization:",e);}
}
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){
  if(poll){clearInterval(poll);poll=null;}
  if(challengePoll){clearInterval(challengePoll);challengePoll=null;}
  return;
 }
 if(room){
  const roomId=room.id;
  watch();
  refreshRoom(roomId);
 }
 if(uid){
  refreshChallenges();
  if(!challengePoll)challengePoll=setInterval(refreshChallenges,4000);
 }
});
async function createChallenge(key,state){
 try{
  // Detach this tab from the current room; the server-side match remains resumable.
  if(room)cleanup();
  await currentUser();role=canonicalRole(window.WorldStore.get().active);
  const challenge=await rpc("ayfar_challenge_send",{p_game_key:key,p_state:state});
  outgoingChallenge=challenge;
  try{localStorage.setItem("ayfar_pending_challenge_v1",challenge.id)}catch(_){}
  showChallengeWaiting(challenge);
  await refreshChallenges();
 }catch(e){
  show('<div class="panel"><div class="bigheart">♡</div><h2>تعذر إرسال التحدي</h2><p>'+esc(e.message||"حدث خطأ غير متوقع")+'</p><button type="button" class="primary" id="challenge-return">العودة إلى عالمنا</button></div>');
  $("#challenge-return")?.addEventListener("click",()=>location.reload());
 }
}
async function start(key){try{if(BANK_GAME_KEYS.has(key))await ensureQuestionBank();await createChallenge(key,fresh(key));}catch(e){toast(e.message||"تعذر تجهيز اللعبة");}}
async function startAiQuiz(){
 // The server owns the questions and their answers; the client neither needs
 // a local correctAnswer nor sends model answers (localQuestions) anywhere.
 const settings={categories:["ثقافة عامة","علوم","تاريخ","جغرافيا","سينما","ألغاز"],difficulty:"متنوع",count:15};
 const state={...fresh("riddles"),total:15,aiQuiz:true,aiQuizSettings:settings};
 await createChallenge("riddles",state);
}
async function acceptChallenge(id){
 if(challengeBusy)return;challengeBusy=true;renderIncomingChallenge(incomingChallenge);
 try{
  await currentUser();role=canonicalRole(window.WorldStore.get().active);
  const game=await rpc("ayfar_challenge_accept",{p_challenge_id:id});
  if(!game)throw Error("انتهت صلاحية هذا التحدي. اطلب تحدياً جديداً.");
  if(BANK_GAME_KEYS.has(game.game_key))await ensureQuestionBank();
  if(room)cleanup();
  room=game;incomingChallenge=null;renderIncomingChallenge(null);
  try{localStorage.setItem(ROOM_KEY,room.id)}catch(_){}
  watch();render();toast("قبلت التحدي! حظاً سعيداً لكما ❤️");
 }catch(e){toast(e.message||"تعذر قبول التحدي");}
 finally{challengeBusy=false;refreshChallenges();}
}
async function rejectChallenge(id){
 if(challengeBusy)return;challengeBusy=true;
 try{await rpc("ayfar_challenge_reject",{p_challenge_id:id});incomingChallenge=null;renderIncomingChallenge(null);toast("تم رفض التحدي");}
 catch(e){toast(e.message||"تعذر رفض التحدي");}
 finally{challengeBusy=false;refreshChallenges();}
}
async function cancelChallenge(){
 if(!outgoingChallenge)return;
 try{await rpc("ayfar_challenge_cancel",{p_challenge_id:outgoingChallenge.id});}
 catch(e){toast(e.message||"تعذر إلغاء التحدي");return;}
 try{localStorage.removeItem("ayfar_pending_challenge_v1")}catch(_){}
 outgoingChallenge=null;location.reload();
}
function parsePointTotals(data){
 // Tolerate the shapes a totals RPC may return: one row/object with named
 // totals, or one row per participant. Returns null when unrecognised so the
 // caller can fall back to summing finished matches locally.
 const first=Array.isArray(data)?data[0]:data;
 const row=(first&&typeof first==="object"&&(first.totals||first.points)&&typeof (first.totals||first.points)==="object")?(first.totals||first.points):first;
 if(!row||typeof row!=="object")return null;
 const pick=(...keys)=>{for(const k of keys){if(row[k]!==undefined&&row[k]!==null&&Number.isFinite(Number(row[k])))return Math.max(0,Number(row[k]));}return null;};
 let ayoub=pick("ayoub","ayoub_points","ayoubPoints","points_ayoub");
 let farahati=pick("farahati","farhati","farahati_points","farhati_points","farahatiPoints","farhatiPoints","points_farahati","points_farhati");
 if((ayoub===null||farahati===null)&&Array.isArray(data)){
  for(const r of data){
   const who=String(r?.role||r?.player||r?.participant||"").toLowerCase();
   const v=Number(r?.points??r?.total??r?.score);
   if(!Number.isFinite(v))continue;
   if(who==="ayoub"&&ayoub===null)ayoub=Math.max(0,v);
   if((who==="farahati"||who==="farhati")&&farahati===null)farahati=Math.max(0,v);
  }
 }
 if(ayoub===null||farahati===null)return null;
 return {ayoub,farahati,matches:Number(row.matches??row.match_count??0)||0};
}
async function loadPointTotals(){
 const nodes={ayoub:$("#ap"),farahati:$("#fp"),shared:$("#sp")};
 if(!nodes.ayoub||!nodes.farahati||!nodes.shared)return;
 // Keep the last known totals on screen while refreshing; only show the
 // placeholder when nothing has loaded yet.
 if(!lastPointTotals)Object.values(nodes).forEach(node=>{node.textContent="…";node.setAttribute("aria-busy","true");});
 try{
  await currentUser();
  let totals=null;
  try{
   const {data,error}=await client().rpc("ayfar_points_totals");
   if(error)throw error;
   totals=parsePointTotals(data);
   if(!totals)throw Error("Unexpected ayfar_points_totals result shape");
  }catch(rpcError){
   // RPC not deployed yet (or failed): fall back to summing the latest
   // finished matches. Scoring rules are unchanged either way.
   console.warn("AYFAR points RPC unavailable, falling back to finished matches:",rpcError?.message||rpcError);
   const {data,error}=await client().rpc("ayfar_games_for_current_user",{p_statuses:["finished"],p_limit:50});
   if(error)throw error;
   totals={ayoub:0,farahati:0,matches:0};
   for(const row of Array.isArray(data)?data:[]){
    const state=row?.state||{};
    if(row?.status!=="finished"||state.phase!=="finished"||state.endedEarly===true)continue;
    const a=Number(state.scores?.ayoub),f=Number(state.scores?.farahati);
    totals.ayoub+=Number.isFinite(a)&&a>0?a:0;
    totals.farahati+=Number.isFinite(f)&&f>0?f:0;
    totals.matches++;
   }
  }
  lastPointTotals=totals;
  const format=value=>new Intl.NumberFormat("ar-MA",{maximumFractionDigits:0}).format(value);
  nodes.ayoub.textContent=format(totals.ayoub);
  nodes.farahati.textContent=format(totals.farahati);
  nodes.shared.textContent=format(totals.ayoub+totals.farahati);
  Object.entries(nodes).forEach(([key,node])=>{node.removeAttribute("aria-busy");node.dataset.pointsStatus="loaded";node.title=key==="shared"?"مجموع نقاط أيوب وفرحتي من المباريات المكتملة":"مجموع نقاط المباريات المكتملة";});
  return totals;
 }catch(error){
  console.warn("AYFAR points summary:",error);
  if(lastPointTotals){
   Object.values(nodes).forEach(node=>{node.removeAttribute("aria-busy");node.dataset.pointsStatus="loaded";node.title="آخر نقاط معروفة؛ تعذر تحديثها الآن، تحقق من الاتصال";});
  }else{
   Object.values(nodes).forEach(node=>{node.textContent="—";node.removeAttribute("aria-busy");node.dataset.pointsStatus="error";node.title="تعذر تحميل النقاط؛ تحقق من الاتصال وأعد المحاولة";});
  }
  return lastPointTotals;
 }
}
async function loadOpenGames(){
 loadPointTotals();
 loadMatchHistory();
 const host=$("#unfinished-games");if(!host)return;
 host.innerHTML='<div class="unfinished-loading">نبحث عن مبارياتكما المحفوظة…</div>';
 try{
  await currentUser();
  const {data,error}=await client().rpc("ayfar_games_for_current_user",{p_statuses:["playing","waiting"],p_limit:20});
  if(error)throw error;
  const rows=(data||[]).filter(x=>x.state?.phase!=="finished"&&!x.state?.endedEarly);
  if(!rows.length){host.innerHTML='<div class="unfinished-empty"><span>♡</span><b>لا توجد مباريات معلّقة</b><small>كل مباراة تبدأانها ستظهر هنا إذا خرجتما قبل إكمالها.</small></div>';return;}
  host.innerHTML=rows.map(x=>{
   const title=x.state?.aiQuiz?"المسابقة الذكية":names[x.game_key]||"مباراة AYFAR";
   const round=Math.max(0,Number(x.state?.round||0)),total=Math.max(1,Number(x.state?.total||10));
   const when=x.updated_at?new Intl.DateTimeFormat("ar-MA",{dateStyle:"medium",timeStyle:"short"}).format(new Date(x.updated_at)):"";
   const status=x.state?.phase==="ready"?"بانتظار بدء اللعب":x.state?.phase==="play"?"الجولة "+'<b class="ayfar-numeric">'+round+'</b> من <b class="ayfar-numeric">'+total+'</b>':"مباراة محفوظة";
   const progress=x.state?.phase==="ready"?0:Math.min(100,Math.round((round/total)*100));
   return '<article class="unfinished-match"><div class="unfinished-match-icon">♡</div><div class="unfinished-match-info"><div class="unfinished-match-title-row"><b>'+esc(title)+'</b><span class="unfinished-match-state">'+(x.state?.phase==="ready"?"قيد التجهيز":"مستمرة")+'</span></div><small class="unfinished-match-status">'+status+'</small><div class="unfinished-progress" role="progressbar" aria-label="تقدم المباراة" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+progress+'"><span style="transform:scaleX('+(progress/100)+')"></span></div><div class="unfinished-match-meta"><div class="unfinished-match-score"><span><i>🌙</i> أيوب <b>'+Number(x.state?.scores?.ayoub||0)+'</b></span><span><i>🌸</i> فرحتي <b>'+Number(x.state?.scores?.farahati||0)+'</b></span></div><small class="unfinished-match-updated">آخر تحديث: '+esc(when)+'</small></div></div><div class="unfinished-match-actions"><button type="button" class="unfinished-resume" data-resume-game="'+esc(x.id)+'" aria-label="إكمال المباراة" title="إكمال المباراة"><svg class="match-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.8a1 1 0 0 1 1.5-.86l9.2 6.2a1 1 0 0 1 0 1.66l-9.2 6.2A1 1 0 0 1 8 18.14V5.8Z" fill="currentColor"/></svg><span>إكمال المباراة</span></button><button type="button" class="unfinished-stop" data-stop-game="'+esc(x.id)+'" aria-label="إيقاف المباراة" title="إيقاف المباراة"><svg class="match-action-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/></svg><span>إيقاف</span></button></div></article>';
  }).join("");
  host.querySelectorAll("[data-resume-game]").forEach(b=>b.addEventListener("click",()=>resumeGame(b.dataset.resumeGame)));
  host.querySelectorAll("[data-stop-game]").forEach(b=>b.addEventListener("click",()=>stopSavedGame(b.dataset.stopGame)));
 }catch(e){console.warn("AYFAR saved matches:",e);host.innerHTML='<div class="unfinished-empty"><b>تعذر تحميل المباريات</b><small>تحقق من الاتصال ثم أعد المحاولة.</small><button type="button" class="unfinished-resume" id="retry-open-games">إعادة المحاولة</button></div>';$("#retry-open-games")?.addEventListener("click",loadOpenGames);}
}
async function loadMatchHistory(){
 const host=$("#match-history");if(!host)return;
 host.innerHTML='<div class="unfinished-loading">نجهّز سجل مبارياتكما…</div>';
 try{
  await currentUser();
  const {data,error}=await client().rpc("ayfar_games_for_current_user",{p_statuses:["finished"],p_limit:40});
  if(error)throw error;
  const rows=(data||[]).filter(x=>x.state?.phase==="finished"&&!x.state?.endedEarly).slice(0,12);
  if(!rows.length){host.innerHTML='<div class="history-empty"><span>♡</span><b>لا توجد مباريات مكتملة بعد</b><small>ستظهر هنا نتائج مبارياتكما القادمة.</small></div>';return;}
  host.innerHTML=rows.map(x=>{
   const s=x.state||{},title=s.aiQuiz?"المسابقة الذكية":names[x.game_key]||"مباراة AYFAR";
   const a=Number(s.scores?.ayoub||0),f=Number(s.scores?.farahati||0);
   const winner=a>f?"أيوب 🌙":f>a?"فرحتي 🌸":"تعادل جميل ♡";
   const date=x.updated_at?new Intl.DateTimeFormat("ar-MA",{dateStyle:"medium",timeStyle:"short"}).format(new Date(x.updated_at)):"";
   const rounds=s.aiQuiz?Math.min(Number(s.aiIndex||0)+1,Number(s.total||15)):Math.min(Number(s.round||1)-1,Number(s.total||1));
   return '<article class="history-match"><div class="history-match-icon">🏆</div><div class="history-match-main"><div class="history-match-title"><b>'+esc(title)+'</b><span>'+esc(winner)+'</span></div><div class="history-match-score"><span>🌙 أيوب <b>'+a+'</b></span><i>—</i><span>🌸 فرحتي <b>'+f+'</b></span></div><small>'+rounds+' جولة · '+esc(date)+'</small></div></article>';
  }).join("");
 }catch(e){console.warn("AYFAR match history:",e);host.innerHTML='<div class="history-empty"><b>تعذر تحميل سجل المباريات</b><small>تحقق من الاتصال ثم أعد تحميل الصفحة.</small></div>';}
}
async function resumeGame(id){
 try{
  await currentUser();
  const {data,error}=await client().rpc("ayfar_game_get",{p_game_id:id});
  if(error)throw error;if(!data||!["playing","waiting"].includes(data.status)||data.state?.phase==="finished")throw Error("هذه المباراة لم تعد متاحة.");
  if(BANK_GAME_KEYS.has(data.game_key))await ensureQuestionBank();
  if(room)cleanup();
  room=data;role=canonicalRole(window.WorldStore.get().active);
  try{localStorage.setItem(ROOM_KEY,room.id);}catch(_){}
  const home=$("#home"),page=$("#page");if(home)home.classList.add("hidden");if(page)page.classList.remove("hidden");
  watch();render();
 }catch(e){toast(e.message||"تعذر استئناف المباراة");loadOpenGames();}
}
async function stopSavedGame(id){
 if(!window.confirm("هل تريد إيقاف هذه المباراة نهائياً؟ لن تتمكنا من إكمالها بعد ذلك."))return;
 try{
  await currentUser();
  const {data,error}=await client().rpc("ayfar_game_get",{p_game_id:id});
  if(error)throw error;if(!data)throw Error("المباراة غير موجودة.");
  await rpc("ayfar_game_stop",{p_game_id:data.id,p_expected_version:data.version});
  if(room?.id===id)cleanup();
  toast("تم إيقاف المباراة");loadOpenGames();
 }catch(e){toast(e.message||"تعذر إيقاف المباراة");}
}
async function restore(){try{const id=localStorage.getItem(ROOM_KEY);if(!id)return;await currentUser();const {data,error}=await client().rpc("ayfar_game_get",{p_game_id:id});if(error)throw error;if(!data){localStorage.removeItem(ROOM_KEY);return}if(BANK_GAME_KEYS.has(data.game_key))await ensureQuestionBank();room=data;role=canonicalRole(window.WorldStore.get().active);watch();render()}catch(e){console.warn("AYFAR game restore:",e);toast("تعذر استعادة المباراة. تحقق من الاتصال ثم حدّث الصفحة.")}}
async function refreshRoom(roomId){
 // Single-flight fetch of the authoritative row, shared by Realtime events,
 // the fallback poll and tab-visibility returns. Re-renders only on a newer
 // version, and render()/show() protect in-progress typing.
 if(roomRefreshBusy){roomRefreshQueued=true;return;}
 roomRefreshBusy=true;
 try{
  do{
   roomRefreshQueued=false;
   if(document.hidden||!room||room.id!==roomId)break;
   const startedAt=Date.now();
   const {data,error}=await client().rpc("ayfar_game_get",{p_game_id:roomId});
   const endedAt=Date.now();
   if(error||!data||room?.id!==roomId||data.id!==roomId)break;
   if(data.game_key==="speed"&&data.state?.deadlineAt)observeServerTime(data,startedAt,endedAt);
   if(Number(data.version)>Number(room.version)){room=data;render();}
  }while(roomRefreshQueued);
 }catch(e){console.warn("AYFAR room refresh:",e);}
 finally{roomRefreshBusy=false;}
}
function watch(){
 if(!room)return;
 const roomId=room.id;
 if(channel){client().removeChannel(channel);channel=null;}
 if(poll)clearInterval(poll);
 poll=null;
 if(document.hidden)return;
 // Realtime first, filtered to this match only; the poll below stays as a
 // slower fallback for dropped sockets or missed events. Switching matches
 // or leaving (cleanup) removes the previous subscription above.
 try{
  channel=client().channel("ayfar-game-"+roomId)
   .on("postgres_changes",{event:"UPDATE",schema:"public",table:"ayfar_games",filter:"id=eq."+roomId},payload=>{
    if(!room||room.id!==roomId)return;
    const next=payload?.new;
    if(next&&Number(next.version)<=Number(room.version))return;
    refreshRoom(roomId);
   })
   .subscribe();
 }catch(e){console.warn("AYFAR game realtime unavailable, polling only:",e);channel=null;}
 poll=setInterval(()=>refreshRoom(roomId),12000);
}
function observeServerTime(row,startedAt,endedAt){const stamp=Date.parse(row?.updated_at);if(!Number.isFinite(stamp))return;const estimate=stamp-((startedAt+endedAt)/2);if(!Number.isFinite(serverClockOffsetMs)||serverClockOffsetMs===0||Math.abs(estimate-serverClockOffsetMs)<2500)serverClockOffsetMs=estimate;}

async function bankAction(name,extra={}){
 if(!room)return false;
 const roomId=room.id;
 for(let attempt=0;attempt<3;attempt++){
  if(!room||room.id!==roomId)return false;
  const base=room;
  try{
   const updated=await rpc(name,{p_game_id:base.id,p_expected_version:base.version,...extra});
   if(room?.id===roomId&&Number(updated.version)>=Number(room.version))room=updated;
   if(name==="ayfar_game_bank_next")speedExpiryPending=false;
   render();return true;
  }catch(error){
   const {data}=await client().rpc("ayfar_game_get",{p_game_id:roomId});
   if(data&&room?.id===roomId)room=data;
   if(name==="ayfar_game_bank_answer"&&data?.state?.answers?.[role]){render();return true;}
   if(name==="ayfar_game_bank_start"&&data?.state?.phase==="play"){render();return true;}
   if(name==="ayfar_game_bank_next"&&Number(data?.state?.round)>Number(base.state?.round)){render();return true;}
   if(!data||Number(data.version)<=Number(base.version)||attempt===2){
    render();toast(error?.message||"تعذر تسجيل الحركة. حدّث المباراة وحاول مجدداً.");return false;
   }
  }
 }
 return false;
}

function gameActionAlreadyApplied(action,state,base){
 const s=state||{};
 if(action==="start")return s.phase==="play";
 if(action==="answer")return !!s.answers?.[role];
 if(action==="who_submit")return !!s.whoSubmitted?.[role];
 if(action==="who_judge")return Object.prototype.hasOwnProperty.call(s.whoJudgments||{},role);
 if(action==="predict_actual")return !!s.actualChoice;
 if(action==="predict_guess")return !!s.prediction;
 if(action==="truth_choice")return !!s.truthChoice?.[role];
 if(action==="truth_skip")return !!s.answers?.[role];
 if(action==="next")return Number(s.round)>Number(base?.state?.round);
 return false;
}
async function gameAction(action,payload={}){
 if(!room)return false;
 const roomId=room.id;
 for(let attempt=0;attempt<3;attempt++){
  if(!room||room.id!==roomId)return false;
  const base=room;
  try{
   const updated=await rpc("ayfar_game_action",{p_game_id:base.id,p_expected_version:base.version,p_action:action,p_payload:payload});
   if(room?.id===roomId&&Number(updated.version)>=Number(room.version))room=updated;
   render();return true;
  }catch(error){
   const {data}=await client().rpc("ayfar_game_get",{p_game_id:roomId});
   if(data&&room?.id===roomId)room=data;
   if(data&&gameActionAlreadyApplied(action,data.state,base)){render();return true;}
   if(!data||Number(data.version)<=Number(base.version)||attempt===2){
    render();toast(error?.message||"تعذر حفظ الحركة. حدّث المباراة وحاول مجدداً.");return false;
   }
  }
 }
 return false;
}

function bankResultMarkup(s,nextLabel){
 const result=s.bankResult;if(!result)return "";
 const line=p=>'<p>'+(result[p]?.correct?'✅':'❌')+' '+label(p)+': '+esc(s.answers?.[p]||"")+' · '+Number(result[p]?.points||0)+' نقطة</p>';
 return '<div class="question-card"><h3>الإجابة الصحيحة</h3><b>'+esc(result.correctAnswer||"")+'</b><p>'+esc(result.explanation||"")+'</p>'+line("ayoub")+line("farahati")+'</div><button type="button" class="primary" id="next">'+nextLabel+'</button>';
}

async function save(mutator,status){if(!room)return;const roomId=room.id;for(let attempt=0;attempt<3;attempt++){if(!room||room.id!==roomId)return;const base=room,s=normalizeParticipantKeys(JSON.parse(JSON.stringify(base.state||{})));mutator(s);try{let startedAt=Date.now();let updated=await rpc("ayfar_game_update",{p_game_id:base.id,p_expected_version:base.version,p_state:s,p_status:status||null});let endedAt=Date.now();observeServerTime(updated,startedAt,endedAt);if(base.game_key==="speed"&&s.phase==="play"&&s.deadlineAt===null){const serverStartedAt=Date.parse(updated.updated_at);const deadlineAt=(Number.isFinite(serverStartedAt)?serverStartedAt:endedAt+serverClockOffsetMs)+15000;const correctedState={...(updated.state||s),deadlineAt};startedAt=Date.now();updated=await rpc("ayfar_game_update",{p_game_id:base.id,p_expected_version:updated.version,p_state:correctedState,p_status:status||null});endedAt=Date.now();observeServerTime(updated,startedAt,endedAt);}if(room?.id===roomId&&Number(updated.version)>=Number(room.version))room=updated;render();return}catch(e){const {data}=await client().rpc("ayfar_game_get",{p_game_id:base.id});if(!data)break;if(room?.id===roomId&&Number(data.version)>=Number(room.version))room=data;if(Number(data.version)<=Number(base.version))break;}}if(room?.id===roomId){render();toast("تعذر حفظ الحركة بعد عدة محاولات. تمت مزامنة آخر حالة؛ أعد المحاولة إن لم تظهر إجابتك.")}}
function shell(inner){
 const state=room?.state||fresh(room?.game_key||"who"),key=room?.game_key||"who";
 const messages=Array.isArray(state.chatMessages)?state.chatMessages:[];
 const currentDraft=$("#game-chat-input")?.value??chatDraft;chatDraft=currentDraft;
 const icons={who:"🧠",thisorthat:"⚖️",qa:"💬",truth:"♡",speed:"⚡",mixed:"✦",predict:"🔮",compatibility:"♡",riddles:"🧩",flags:"🏳️",geography:"🌍"};
 const title=state.aiQuiz?"المسابقة الذكية":(names[key]||"لعبتنا");
 const phaseLabel=state.phase==="ready"?"المباراة جاهزة":state.phase==="finished"?"اكتملت المباراة":state.phase==="play"?"المباراة جارية":"تحدٍ خاص بينكما";
 const currentRound=state.aiQuiz?Math.min(Number(state.aiIndex||0)+1,Number(state.total||15)):Math.min(Number(state.round||1),Number(state.total||1));
 const progress=state.phase==="finished"?100:Math.max(0,Math.min(100,((currentRound-1)/Math.max(1,Number(state.total||1)))*100));
 const progressMarkup=state.phase==="play"||state.phase==="finished"?'<div class="game-progress-wrap"><div class="game-progress-label"><span>تقدم المباراة</span><b>'+currentRound+' / '+(state.total||1)+'</b></div><div class="game-progress-track"><span style="transform:scaleX('+(progress/100)+')"></span></div></div>':'';
 const scoreMarkup='<div class="game-scoreboard"><div class="game-player-score ayoub"><span class="game-player-avatar">☾</span><span class="game-player-name">أيوب</span><b>'+Number(state.scores?.ayoub||0)+'</b><small>نقطة</small></div><div class="game-score-divider">VS</div><div class="game-player-score farahati"><span class="game-player-avatar">♡</span><span class="game-player-name">فرحتي</span><b>'+Number(state.scores?.farahati||0)+'</b><small>نقطة</small></div></div>';
 const svgChat='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11h8M8 14h5"/></svg>';
 const svgSend='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3-7.2 18-3.7-7.1L3 10.2 21 3Z"/><path d="M10.1 13.9 15 9"/></svg>';
 const svgHeart='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.2-8.8 10-8.8 10S3.2 14 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"/></svg>';
 const panel=chatOpen?'<section class="game-chat-panel" id="game-chat-panel" role="dialog" aria-labelledby="game-chat-title" tabindex="-1"><header class="game-chat-head"><div class="game-chat-brand"><span class="game-chat-brandmark" aria-hidden="true">♡</span><span><b id="game-chat-title">حديثنا أثناء اللعب</b><small><i class="game-chat-online"></i> محادثة خاصة بينكما</small></span></div><button type="button" class="game-chat-close" id="game-chat-close" aria-label="إغلاق المحادثة">×</button></header><div class="game-chat-context"><span>'+svgHeart+' مساحة صغيرة لكما</span><span>لا تؤثر في النقاط</span></div><div class="game-chat-messages" id="game-chat-messages" aria-live="polite">'+(messages.length?messages.map(m=>'<div class="game-chat-message-row '+(m.sender===role?'mine':'theirs')+'"><span class="game-chat-avatar '+(m.sender==='ayoub'?'ayoub':'farahati')+'">'+(m.sender==='ayoub'?'🌙':'🌸')+'</span><article class="game-chat-message"><div class="game-chat-meta"><b>'+(m.sender===role?'أنت':(m.sender==='ayoub'?'أيوب':'فرحتي'))+'</b><time>'+esc(new Date(m.at||Date.now()).toLocaleTimeString('ar-MA',{hour:'2-digit',minute:'2-digit'}))+'</time></div><p>'+esc(m.text)+'</p><div class="game-chat-reactions">'+["❤️","😂","👏","😍"].map(emoji=>'<button type="button" class="game-chat-reaction '+((m.reactions?.[emoji]||[]).includes(role)?"is-active":"")+'" data-chat-react="'+esc(m.id)+'" data-reaction="'+emoji+'" aria-pressed="'+String((m.reactions?.[emoji]||[]).includes(role))+'">'+emoji+' <span>'+((m.reactions?.[emoji]||[]).length||"")+'</span></button>').join("")+'</div></article></div>').join(''):'<div class="game-chat-empty"><span class="game-chat-empty-icon">'+svgChat+'</span><b>هنا يبدأ حديثكما</b><p>أرسل كلمة لطيفة أو تعليقاً أثناء اللعب ❤️</p></div>')+'</div><div class="game-chat-composer"><div class="game-chat-quick" aria-label="ردود سريعة"><button type="button" data-chat-quick="❤️" aria-label="قلب">❤️</button><button type="button" data-chat-quick="😂" aria-label="ضحك">😂</button><button type="button" data-chat-quick="👏" aria-label="تصفيق">👏</button><button type="button" data-chat-quick="😘" aria-label="قبلة">😘</button></div><form id="game-chat-form" class="game-chat-form"><input id="game-chat-input" maxlength="500" autocomplete="off" value="'+esc(chatDraft)+'" placeholder="اكتب شيئاً جميلاً…" aria-label="اكتب رسالة" required><button type="submit" aria-label="إرسال الرسالة" '+(chatSending?'disabled':'')+'>'+svgSend+'</button></form><small class="game-chat-footnote">رسائلكما خاصة ومتزامنة بين الهاتفين</small></div></section>':'';
 const cleanInner=inner.replace(/^<h2>.*?<\/h2>/,"").replace(/<div class="score-strip">.*?<\/div>/,"");
 show('<div class="panel sync-game game-screen game-'+esc(key)+'" data-phase="'+esc(state.phase)+'"><div class="game-screen-header"><div class="game-screen-icon">'+(icons[key]||"♡")+'</div><div class="game-screen-heading"><small>AYFAR WORLD · PLAY TOGETHER</small><h2>'+esc(title)+'</h2><span>'+phaseLabel+'</span></div><span class="game-live-mark"><i></i> خاص</span></div>'+progressMarkup+scoreMarkup+'<div class="game-screen-content">'+cleanInner+'</div></div><div class="game-chat-widget">'+panel+'<button type="button" class="game-chat-toggle '+(chatOpen?'is-open':'')+'" id="game-chat-toggle" aria-haspopup="dialog" aria-controls="game-chat-panel" aria-expanded="'+String(chatOpen)+'" aria-label="فتح المحادثة الجانبية"><span class="game-chat-toggle-icon">'+svgChat+'</span><span class="game-chat-toggle-label">محادثتنا</span><i>'+messages.length+'</i></button></div>');
 const log=$("#game-chat-messages");if(log)log.scrollTop=log.scrollHeight;
 document.querySelectorAll("[data-chat-react]").forEach(button=>button.addEventListener("click",()=>{const messageId=button.dataset.chatReact,emoji=button.dataset.reaction,shouldReact=!button.classList.contains("is-active");save(x=>{const message=(x.chatMessages||[]).find(item=>item.id===messageId);if(!message)return;message.reactions=message.reactions||{};const actors=Array.isArray(message.reactions[emoji])?message.reactions[emoji]:[];message.reactions[emoji]=shouldReact?(actors.includes(role)?actors:[...actors,role]):actors.filter(actor=>actor!==role);});}));
 $("#game-chat-input")?.addEventListener("input",e=>{chatDraft=e.target.value});
 $("#game-chat-toggle")?.addEventListener("click",()=>{chatOpen=!chatOpen;chatShouldFocus=chatOpen;render();if(!chatOpen)$("#game-chat-toggle")?.focus()});
 $("#game-chat-close")?.addEventListener("click",()=>{chatOpen=false;chatShouldFocus=false;render();$("#game-chat-toggle")?.focus()});
 const chatPanel=$("#game-chat-panel");
 if(chatPanel)chatPanel.addEventListener("keydown",event=>{
  if(event.key==="Escape"){event.preventDefault();chatOpen=false;chatShouldFocus=false;render();$("#game-chat-toggle")?.focus();}
 });
 if(chatOpen&&chatShouldFocus){chatShouldFocus=false;$("#game-chat-input")?.focus();}
 document.querySelectorAll("[data-chat-quick]").forEach(b=>b.addEventListener("click",()=>{const input=$("#game-chat-input");if(input){input.value=(input.value+" "+b.dataset.chatQuick).trim();chatDraft=input.value;input.focus();}}));
 $("#game-chat-form")?.addEventListener("submit",async e=>{e.preventDefault();if(chatSending)return;const input=$("#game-chat-input"),value=input?.value.trim();if(!value)return;chatSending=true;chatDraft="";if(input)input.value="";const message={id:uid+":"+Date.now(),sender:role,text:value,at:new Date().toISOString()};try{await save(x=>{x.chatMessages=Array.isArray(x.chatMessages)?x.chatMessages:[];if(!x.chatMessages.some(m=>m?.id===message.id))x.chatMessages.push(message);if(x.chatMessages.length>100)x.chatMessages=x.chatMessages.slice(-100)});}finally{chatSending=false;const send=$("#game-chat-form button[type=submit]");if(send)send.disabled=false}});
}
async function syncAiQuizStatus(){
 if(aiStatusBusy||!room||!room.state?.aiQuizSession||!room.state?.aiQuiz)return;
 aiStatusBusy=true;const gameId=room.id,sessionId=room.state.aiQuizSession;
 try{
  const {data,error}=await client().functions.invoke("ayfar-ai-quiz",{body:{action:"status",gameId,sessionId}});
  if(error||!data||!room||room.id!==gameId)return;
  const current=room.state||{},hasResults=!!data.results;
  const needsUpdate=Number(current.aiIndex||0)!==Number(data.index||0)
   ||(data.question&&current.aiQuestion!==data.question)
   ||(data.submissions?.ayoub&&!current.aiSubmitted?.ayoub)
   ||(data.submissions?.farahati&&!current.aiSubmitted?.farahati)
   ||(hasResults&&(!current.aiResults||current.aiScoredIndex!==data.index))
   ||(data.status==="finished"&&current.phase!=="finished");
  if(!needsUpdate)return;
  await save(x=>{
   if(x.aiQuizSession!==sessionId)return;
   if(data.index!==undefined&&Number(x.aiIndex||0)!==Number(data.index)){
    x.aiIndex=Number(data.index);x.round=Number(data.index)+1;x.aiResults=null;x.aiSubmitted={};x.aiScoredIndex=null;
   }
   if(data.question)x.aiQuestion=data.question;
   if(data.options?.length)x.aiOptions=data.options;
   if(data.category)x.aiCategory=data.category;
   if(data.difficulty)x.aiDifficulty=data.difficulty;
   x.aiSubmitted=x.aiSubmitted||{};
   if(data.submissions?.ayoub)x.aiSubmitted.ayoub=true;
   if(data.submissions?.farahati)x.aiSubmitted.farahati=true;
   if(data.results&&x.aiScoredIndex!==data.index){
    x.aiResults=data.results;x.aiScoredIndex=data.index;
    x.scores=x.scores||{ayoub:0,farahati:0};
    x.scores.ayoub=Number(x.scores.ayoub||0)+Number(data.results.ayoub?.points||0);
    x.scores.farahati=Number(x.scores.farahati||0)+Number(data.results.farahati?.points||0);
   }
   if(data.status==="finished")x.phase="finished";
  });
 }catch(e){console.warn("AYFAR AI quiz status:",e)}finally{aiStatusBusy=false}
}
function render(){if(clock){clearInterval(clock);clock=null;}if(!room)return;const s=normalizeParticipantKeys(room.state||fresh(room.game_key)),key=room.game_key;room.state=s;if(s.aiQuiz&&s.aiQuizSession&&s.phase==="play"){if(!aiStatusPoll)aiStatusPoll=setInterval(syncAiQuizStatus,2500);}else if(aiStatusPoll){clearInterval(aiStatusPoll);aiStatusPoll=null;}if(room.status==="waiting"){shell('<h2>'+esc(names[key])+'</h2><p>هذه مباراة قديمة أُنشئت بنظام رمز الدعوة السابق.</p><p class="notice">ابدأ تحدياً جديداً من الصفحة الرئيسية بالطريقة الجديدة.</p><button type="button" class="primary" id="exit">العودة إلى الألعاب</button>');$("#exit").onclick=leaveCurrentGame;return}
if(s.phase==="ready"){shell('<h2>'+esc(names[key])+'</h2><p>اتصلتما بنجاح! كل واحد يلعب من هاتفه.</p><div class="score-strip"><span>🌙 '+s.scores.ayoub+'</span><span>🌸 '+s.scores.farahati+'</span></div>'+'<button type="button" class="primary" id="begin">ابدأ اللعب ♡</button>'+'<button type="button" class="secondary-action" id="exit">إيقاف مؤقت والعودة</button>');$("#begin")?.addEventListener("click",async()=>{if(s.phase!=="ready")return;if(s.aiQuiz){try{const {data,error}=await client().functions.invoke("ayfar-ai-quiz",{body:{action:"create",gameId:room.id,categories:s.aiQuizSettings.categories,difficulty:s.aiQuizSettings.difficulty}});if(error)throw error;if(data?.error)throw Error(data.error);await save(x=>{x.phase=data.status==="finished"?"finished":"play";x.round=Number(data.index||0)+1;x.aiQuizSession=data.sessionId;x.aiQuestion=data.question;x.aiOptions=data.options||[];x.aiIndex=Number(data.index||0);x.aiCategory=data.category;x.aiDifficulty=data.difficulty;x.aiSubmitted={...(data.submissions||{})};x.aiResults=data.results||null;if(data.results&&x.aiScoredIndex!==data.index){x.scores.ayoub+=Number(data.results.ayoub?.points||0);x.scores.farahati+=Number(data.results.farahati?.points||0);x.aiScoredIndex=data.index;}});}catch(e){toast(e.message||"تعذر إنشاء الأسئلة الذكية")}return;}if(SERVER_BANK_GAME_KEYS.has(key)){await bankAction("ayfar_game_bank_start");return;}await gameAction("start");});$("#exit").onclick=leaveCurrentGame;return}
if(s.phase==="finished"){
 const ayoub=Number(s.scores?.ayoub||0),farahati=Number(s.scores?.farahati||0);
 const winner=ayoub>farahati?"أيوب 🌙":farahati>ayoub?"فرحتي 🌸":"تعادل جميل ♡";
 const lead=Math.abs(ayoub-farahati);
 const completed=s.aiQuiz?Math.min(Number(s.aiIndex||0)+1,Number(s.total||0)):Math.min(Number(s.round||1)-1,Number(s.total||0));
 const total=Math.max(1,Number(s.total||1));
 const compatibilityRate=key==="compatibility"?Math.round((Math.min(ayoub,farahati)/total)*100):null;
 const matchCount=key==="thisorthat"?Math.min(ayoub,farahati):null;
 const outcome=ayoub===farahati?"تقارب جميل بينكما":(ayoub>farahati?"هذه الجولة لأيوب":"هذه الجولة لفرحتي");
 const scoreLabel=key==="compatibility"?"اختيارات متوافقة":key==="thisorthat"?"اختيارات متطابقة":"مجموع النقاط";
 const extra=key==="compatibility"?'<div class="final-highlight"><small>نسبة توافقكما</small><strong>'+compatibilityRate+'%</strong><span>من '+total+' اختيارات</span></div>':key==="thisorthat"?'<div class="final-highlight"><small>الاختيارات المتطابقة</small><strong>'+matchCount+'</strong><span>من '+total+' اختيارات</span></div>':'';
 shell('<div class="final-result"><div class="final-result-medal">🏆</div><small class="final-result-kicker">AYFAR WORLD · MATCH COMPLETE</small><h2>انتهت مباراتكما</h2><p class="final-result-winner">'+winner+'</p><p class="final-result-caption">'+outcome+'</p><div class="final-result-summary"><div><small>الجولات المكتملة</small><strong>'+completed+' / '+total+'</strong></div><div><small>الفارق في النتيجة</small><strong>'+lead+' '+(key==="compatibility"||key==="thisorthat"?"اختيار":"نقطة")+'</strong></div></div>'+extra+'<div class="final-result-scores"><article class="final-score-ayoub"><span>🌙</span><small>أيوب</small><strong>'+ayoub+'</strong><em>'+scoreLabel+'</em></article><article class="final-score-farahati"><span>🌸</span><small>فرحتي</small><strong>'+farahati+'</strong><em>'+scoreLabel+'</em></article></div><p class="final-result-note">شكراً لأنكما صنعتما هذه اللحظة معاً ♡</p><button type="button" class="primary" id="again">مباراة جديدة</button><button type="button" class="secondary-action" id="exit">العودة إلى عالمنا</button></div>');
 $("#again").onclick=()=>start(key);$("#exit").onclick=leaveCurrentGame;return
 }
let html='<h2>'+esc(names[key])+'</h2><p>الجولة '+s.round+' من '+s.total+'</p>'+(key==="speed"?'<div class="question-card">الوقت المتبقي: <b id="speed-countdown">15</b> ثانية</div>':"")+'<div class="score-strip"><span>🌙 '+s.scores.ayoub+'</span><span>🌸 '+s.scores.farahati+'</span></div>';
const submitted=!!s.answers[role],both=!!s.answers.ayoub&&!!s.answers.farahati;
if(key==="flags"){
 const bank=window.AYFAR_KNOWLEDGE||{},entry=(bank.flags||[])[questionIndex(s,"flags",(bank.flags||[]).length||1)];
 if(!entry){html+='<p class="notice">تعذر تحميل بنك الأعلام.</p>';}
 else{html+='<div class="question-card">ما الدولة التي ينتمي إليها هذا العلم؟</div><img class="flag-question" src="https://flagcdn.com/w320/'+esc(entry.code)+'.png" alt="علم دولة" loading="lazy"><div class="knowledge-options">'+entry.options.map(v=>'<button type="button" class="secondary-action knowledge-option" data-knowledge-answer="'+esc(v)+'" '+(submitted?'disabled':'')+'>'+esc(v)+'</button>').join("")+'</div>'+(submitted?'<p class="notice">تم تثبيت اختيارك. بانتظار الطرف الآخر…</p>':"")+(both?bankResultMarkup(s,"العلم التالي"):"");}
}
if(key==="riddles"){if(s.aiQuiz){html+='<p>السؤال '+(s.aiIndex+1)+' من 15 · '+esc(s.aiCategory||"ثقافة عامة")+' · مستوى '+esc(s.aiDifficulty||"متنوع")+'</p><div class="question-card">'+esc(s.aiQuestion||"يتم تحضير السؤال…")+'</div>'+(s.aiResults?'<div class="question-card"><b>الإجابة الصحيحة:</b> '+esc(s.aiResults.correctAnswer||"")+'</b><p>'+esc(s.aiResults.explanation||"")+'</p><p>أيوب: '+esc(s.aiResults.ayoub?.feedback||"")+' · '+Number(s.aiResults.ayoub?.points||0)+' نقطة</p><p>فرحتي: '+esc(s.aiResults.farahati?.feedback||"")+' · '+Number(s.aiResults.farahati?.points||0)+' نقطة</p></div>'+(role==="ayoub"?'<button type="button" class="primary" id="ai-next">السؤال التالي</button>':'<p class="notice">بانتظار أيوب للانتقال إلى السؤال التالي…</p>'):(s.aiSubmitted?.[role]?'<p class="notice">تم تسجيل إجابتك. بانتظار الطرف الآخر…</p>':(s.aiOptions?.length?'<div class="knowledge-options">'+s.aiOptions.map(v=>'<button type="button" class="secondary-action ai-option" data-ai-answer="'+esc(v)+'">'+esc(v)+'</button>').join("")+'</div>':'<input id="answer" class="text" maxlength="240" placeholder="اكتب إجابتك"><button type="button" class="primary" id="submit">إرسال الإجابة</button>')))}else{const list=quizBanks.riddles||[],item=list[questionIndex(s,"riddles",list.length||1)];if(!item){html+='<p class="notice">تعذر تحميل بنك الألغاز.</p>';}else{html+='<p class="eyebrow">'+esc(item.difficulty)+'</p><div class="question-card">'+esc(item.question)+'</div><div class="knowledge-options">'+item.options.map((v,i)=>'<button type="button" class="secondary-action bank-option" data-bank-answer="'+esc(v)+'" '+(submitted||(key==="speed"&&!s.deadlineAt)?'disabled':'')+'>'+String.fromCharCode(65+i)+' · '+esc(v)+'</button>').join("")+'</div>'+(submitted?'<p class="notice">تم تثبيت اختيارك. بانتظار الطرف الآخر…</p>':"")+(both?bankResultMarkup(s,"اللغز التالي"):"");}}}else if(["mixed","speed","geography"].includes(key)){const list=quizBanks[key]||[],item=list[questionIndex(s,key,list.length||1)];if(!item){html+='<p class="notice">تعذر تحميل بنك الأسئلة. حدّث الصفحة وحاول مجدداً.</p>';}else{html+=(key==="speed"?'<p class="eyebrow">تحدي السرعة · 15 ثانية</p>':"")+(key==="mixed"?'<p class="eyebrow">'+esc(item.category)+' · '+esc(item.difficulty)+'</p>':'<p class="eyebrow">'+esc(item.difficulty)+'</p>')+'<div class="question-card">'+esc(item.question)+'</div><div class="knowledge-options">'+item.options.map((v,i)=>'<button type="button" class="secondary-action bank-option" data-bank-answer="'+esc(v)+'" '+(submitted||(key==="speed"&&!s.deadlineAt)?'disabled':'')+'>'+String.fromCharCode(65+i)+' · '+esc(v)+'</button>').join("")+'</div>'+(submitted?'<p class="notice">تم تثبيت اختيارك. بانتظار الطرف الآخر…</p>':"")+(both?bankResultMarkup(s,"السؤال التالي"):"");}}else if(key==="thisorthat"||key==="compatibility"){const q=key==="thisorthat"?prompts.thisorthat[questionIndex(s,"thisorthat",prompts.thisorthat.length)]:prompts.compatibility[questionIndex(s,"compatibility",prompts.compatibility.length)];html+='<div class="question-card">'+(key==="thisorthat"?"اختر ما تفضله":"أي الخيارين أقرب إليك؟")+'</div>'+(submitted?'<p>تم تسجيل اختيارك، بانتظار الآخر.</p>':q.map(v=>'<button type="button" class="secondary-action choice" data-choice="'+esc(v)+'" style="margin:6px">'+esc(v)+'</button>').join(""))+(both?'<div class="question-card"><h3>نتيجة الاختيارات</h3><p>اختيار أيوب: '+esc(s.answers.ayoub)+'</p><p>اختيار فرحتي: '+esc(s.answers.farahati)+'</p><p>'+(s.answers.ayoub===s.answers.farahati?"اختياركما متطابق! حصل كل منكما على نقطة ♡":"اختلاف جميل في الذوق، لا نقاط لهذه الجولة.")+'</p></div><button type="button" class="primary" id="next">السؤال التالي</button>':"")}
else if(key==="truth"){const choice=s.truthChoice?.[role];const q=(choice==="تحدي"?prompts.dare:prompts.truth)[(s.round-1)%5];html+=!choice?'<div class="question-card">اختَر بطاقتك لهذا الدور. يمكنك تخطي أي بطاقة لا تناسبك.</div><button type="button" class="secondary-action" data-truth-choice="صراحة">صراحة</button><button type="button" class="secondary-action" data-truth-choice="تحدي">تحدي</button>':'<div class="question-card"><b>'+choice+'</b><p>'+esc(q)+'</p></div>'+(submitted?'<p class="notice">تم إرسال ردك. بانتظار الطرف الآخر…</p>':'<textarea id="answer" class="text" rows="3" placeholder="اكتب إجابتك أو أكد إنجاز التحدي"></textarea><button type="button" class="primary" id="submit">إرسال الرد</button><button type="button" class="secondary-action" id="skip-truth">تخطي البطاقة</button>')+(both?'<div class="question-card"><h3>نتيجة الجولة</h3><p>اكتمل الدور بينكما ♡</p><p>الصراحة والتحديات المكتملة تمنح نقطة لكل لاعب. التخطي لا يمنح نقاطاً.</p><p>أيوب: '+(s.answers.ayoub==='[تم التخطي]'?'تم التخطي':'شارك')+' · فرحتي: '+(s.answers.farahati==='[تم التخطي]'?'تم التخطي':'شاركت')+'</p></div><button type="button" class="primary" id="next">البطاقة التالية</button>':"")}
else if(key==="who"){
 const q=prompts.who[questionIndex(s,"who",prompts.who.length)],truth=s.truthAnswers||{},guesses=s.guesses||{},submitted=s.whoSubmitted||{},judgments=s.whoJudgments||{};
 const bothSubmitted=!!submitted.ayoub&&!!submitted.farahati;
 const bothJudged=Object.prototype.hasOwnProperty.call(judgments,"ayoub")&&Object.prototype.hasOwnProperty.call(judgments,"farahati");
 html+='<div class="question-card">'+esc(q)+'</div>';
 if(!bothSubmitted){
  html+=submitted[role]?'<p class="notice">حُفظت إجابتك وتخمينك معاً. ننتظر شريكك…</p>':'<p>أجب عن نفسك وتوقع إجابة شريكك في الواجهة نفسها.</p><label class="field" for="who-self">إجابتي عن نفسي</label><textarea id="who-self" class="text" rows="2" maxlength="300" placeholder="اكتب إجابتك الحقيقية">'+esc(truth[role]||"")+'</textarea><label class="field" for="who-guess">تخميني لإجابة شريكي</label><textarea id="who-guess" class="text" rows="2" maxlength="300" placeholder="ما الإجابة التي تتوقعها؟">'+esc(guesses[role]||"")+'</textarea><button type="button" class="primary" id="who-submit">إرسال الإجابتين</button>';
 }else{
  html+='<div class="question-card"><h3>كشف الإجابات</h3><p>إجابة أيوب: '+esc(truth.ayoub)+'</p><p>تخمين أيوب لفرحتي: '+esc(guesses.ayoub)+'</p><p>إجابة فرحتي: '+esc(truth.farahati)+'</p><p>تخمين فرحتي لأيوب: '+esc(guesses.farahati)+'</p></div><div class="question-card"><h3>تقييم التخمين</h3><p>هل كان تخمين '+label(other(role))+' لإجابتك صحيحاً في المعنى؟ لا يشترط تطابق الكلمات.</p>';
  html+=Object.prototype.hasOwnProperty.call(judgments,role)?'<p class="notice">تم تسجيل تقييمك.</p>':'<div class="knowledge-options"><button type="button" class="primary" data-who-judge="yes">نعم، المعنى صحيح ✓</button><button type="button" class="secondary-action" data-who-judge="no">لا، ليس صحيحاً</button></div>';
  html+='<p class="notice">تقييم الشريك: '+(Object.prototype.hasOwnProperty.call(judgments,other(role))?(judgments[other(role)]?"صحيح":"غير صحيح"):"بانتظار التقييم")+'</p></div>';
  if(bothJudged)html+='<div class="question-card"><h3>نتيجة الجولة</h3><p>أيوب: '+(judgments.farahati?"+1 نقطة":"0 نقطة")+'</p><p>فرحتي: '+(judgments.ayoub?"+1 نقطة":"0 نقطة")+'</p></div><button type="button" class="primary" id="next">الجولة التالية</button>';
  else html+='<p class="notice">تظهر النتيجة بعد أن يقيّم كل واحد تخمين الآخر.</p>';
 }
}
else if(key==="predict"){const q=prompts.predict[questionIndex(s,"predict",prompts.predict.length)],predictor=s.round%2===1?"ayoub":"farahati",actual=s.actualChoice,pred=s.prediction;html+='<div class="question-card">'+esc(q)+'</div><p>المتوقع: '+label(predictor)+' · صاحب الاختيار: '+label(other(predictor))+'</p>'+(!actual?(role===other(predictor)?'<p>اختر إجابتك الحقيقية دون إخبار شريكك.</p><textarea id="actual-choice" class="text" rows="2" placeholder="اختيارك الحقيقي"></textarea><button type="button" class="primary" id="actual-submit">تثبيت اختياري</button>':'<p class="notice">بانتظار '+label(other(predictor))+' لإدخال اختياره الحقيقي…</p>'):"")+(actual&&!pred?(role===predictor?'<p>خمن اختيار شريكك:</p><textarea id="prediction" class="text" rows="2" placeholder="توقعك"></textarea><button type="button" class="primary" id="predict-submit">إرسال التوقع</button>':'<p class="notice">تم تثبيت الاختيار. ننتظر توقع '+label(predictor)+'…</p>'):"")+(actual&&pred?'<div class="question-card"><h3>كشف التوقع</h3><p>الاختيار الحقيقي: '+esc(actual)+'</p><p>توقع الشريك: '+esc(pred)+'</p><p>'+(norm(actual)===norm(pred)?'توقع صحيح! نقطة للمُتوقع ♡':'التوقع لم يطابق الاختيار، لا نقطة هذه الجولة.')+'</p></div><button type="button" class="primary" id="next">الجولة التالية</button>':"")}else if(key==="qa"){const list=prompts[key],item=list[questionIndex(s,key,list.length)],q=key==="speed"?item[0]:key==="mixed"?item[1]:item;html+=(key==="mixed"?'<p class="eyebrow">'+esc(item[0])+'</p>':"")+'<div class="question-card">'+esc(q)+'</div>'+(submitted?'<p class="notice">تم تثبيت إجابتك. بانتظار إجابة الطرف الآخر…</p>':'<textarea id="answer" class="text" rows="3" placeholder="اكتب إجابتك هنا"></textarea><button type="button" class="primary" id="submit">إرسال الإجابة</button>')+(both?(function(){const expected=key==="mixed"?item[2]:key==="speed"?item[1]:null;if(expected){const a=norm(s.answers.ayoub)===norm(expected),f=norm(s.answers.farahati)===norm(expected);return '<div class="question-card"><h3>الإجابة الصحيحة</h3><b>'+esc(expected)+'</b><p>'+(a?'✅':'❌')+' أيوب: '+esc(s.answers.ayoub)+' · '+(a?(key==="mixed"?'+2':'+1'):'0')+' نقطة</p><p>'+(f?'✅':'❌')+' فرحتي: '+esc(s.answers.farahati)+' · '+(f?(key==="mixed"?'+2':'+1'):'0')+' نقطة</p></div>'}return '<div class="question-card"><h3>إجابات الجولة</h3><p>إجابة أيوب: '+esc(s.answers.ayoub)+'</p><p>إجابة فرحتي: '+esc(s.answers.farahati)+'</p><p>'+(s.answers.ayoub===s.answers.farahati?'نقطة مشاركة لكل لاعب أكمل إجابته ♡':'نقطة مشاركة لكل لاعب أكمل إجابته ♡')+'</p></div>'})()+'<button type="button" class="primary" id="next">السؤال التالي</button>':"")}
html+='<p id="game-status" class="notice">تتم مزامنة الحركات بين الهاتفين تلقائياً.</p><button type="button" class="secondary-action" id="exit">إيقاف مؤقت والعودة</button>';shell(html);
$("#exit").onclick=leaveCurrentGame;
$("#who-submit")?.addEventListener("click",()=>{const answer=$("#who-self")?.value.trim(),guess=$("#who-guess")?.value.trim();if(!answer||!guess)return toast("أكمل الإجابة والتخمين معاً");gameAction("who_submit",{answer,guess})});
document.querySelectorAll("[data-who-judge]").forEach(button=>button.addEventListener("click",()=>gameAction("who_judge",{correct:button.dataset.whoJudge==="yes"})));
$("#actual-submit")?.addEventListener("click",()=>{const v=$("#actual-choice")?.value.trim();if(!v)return toast("اكتب اختيارك");gameAction("predict_actual",{choice:v})});
$("#predict-submit")?.addEventListener("click",()=>{const v=$("#prediction")?.value.trim();if(!v)return toast("اكتب توقعك");gameAction("predict_guess",{prediction:v})});
async function submitAiAnswer(value){
 const v=String(value||"").trim();if(!v)return toast("اختر إجابتك أولاً");
 try{const {data,error}=await client().functions.invoke("ayfar-ai-quiz",{body:{action:"submit",gameId:room.id,sessionId:s.aiQuizSession,answer:v}});if(error)throw error;if(data?.error)throw Error(data.error);
  await save(x=>{x.aiSubmitted=x.aiSubmitted||{};x.aiSubmitted[role]=true;if(data.results){x.aiResults=data.results;if(x.aiScoredIndex!==x.aiIndex){x.scores.ayoub+=Number(data.results.ayoub?.points||0);x.scores.farahati+=Number(data.results.farahati?.points||0);x.aiScoredIndex=x.aiIndex;}}});
 }catch(e){toast(e.message||"تعذر تصحيح الإجابة")}
}
$("#submit")?.addEventListener("click",()=>{const v=$("#answer")?.value.trim();if(key==="riddles"&&s.aiQuiz)return submitAiAnswer(v);if(!v)return toast("اكتب إجابتك أولاً");gameAction("answer",{answer:v})});
document.querySelectorAll("[data-ai-answer]").forEach(b=>b.onclick=()=>{if(s.aiSubmitted?.[role])return;submitAiAnswer(b.dataset.aiAnswer)});

document.querySelectorAll("[data-knowledge-answer]").forEach(b=>b.onclick=()=>{if(s.answers?.[role])return;bankAction("ayfar_game_bank_answer",{p_answer:b.dataset.knowledgeAnswer});});
document.querySelectorAll("[data-bank-answer]").forEach(b=>b.onclick=()=>{if(s.answers?.[role]||(key==="speed"&&!s.deadlineAt))return;bankAction("ayfar_game_bank_answer",{p_answer:b.dataset.bankAnswer});});

$("#ai-next")?.addEventListener("click",async()=>{if(role!=="ayoub"||aiNextPending)return;aiNextPending=true;const button=$("#ai-next");if(button)button.disabled=true;try{const {data,error}=await client().functions.invoke("ayfar-ai-quiz",{body:{action:"next",gameId:room.id,sessionId:s.aiQuizSession}});if(error)throw error;if(data?.error)throw Error(data.error);if(data.finished){await save(x=>{if(x.aiQuizSession!==s.aiQuizSession)return;x.phase="finished";x.aiQuizFinished=true});return;}await save(x=>{if(x.aiQuizSession!==s.aiQuizSession||x.phase!=="play")return;if(Number(x.aiIndex||0)<Number(data.index)){x.round=Number(data.index)+1;x.aiIndex=data.index;x.aiQuestion=data.question;x.aiOptions=data.options||[];x.aiCategory=data.category;x.aiDifficulty=data.difficulty;x.aiSubmitted={};x.aiResults=null;x.aiScoredIndex=null;}});}catch(e){toast(e.message||"تعذر الانتقال للسؤال التالي")}finally{aiNextPending=false}});
$("#next")?.addEventListener("click",()=>{if(SERVER_BANK_GAME_KEYS.has(key)){bankAction("ayfar_game_bank_next");return;}gameAction("next");});
$("#skip-truth")?.addEventListener("click",()=>gameAction("truth_skip"));
document.querySelectorAll("[data-truth-choice]").forEach(b=>b.onclick=()=>gameAction("truth_choice",{choice:b.dataset.truthChoice}));
bodyChoice();
if(clock)clearInterval(clock);clock=null;speedExpiryPending=false;
if(key==="speed"&&s.phase==="play"&&s.deadlineAt&&!both){const tick=()=>{const el=$("#speed-countdown");if(!el)return;const left=Math.max(0,Math.ceil((Number(s.deadlineAt)-(Date.now()+serverClockOffsetMs))/1000));el.textContent=String(left);if(left===0&&!speedExpiryPending){speedExpiryPending=true;bankAction("ayfar_game_bank_timeout");}};clock=setInterval(tick,250);tick();}
function bodyChoice(){document.querySelectorAll("[data-choice]").forEach(b=>b.onclick=()=>gameAction("answer",{answer:b.dataset.choice}))}





}

window.AYFAR_Games={start,startAiQuiz,cleanup,restore,resume:restore,resumeGame,stopSavedGame,loadOpenGames,loadMatchHistory,initChallenges};
document.addEventListener("click",e=>{const ai=e.target.closest("[data-ai-quiz]");if(ai){e.preventDefault();e.stopImmediatePropagation();startAiQuiz();return}const b=e.target.closest("[data-game]");if(!b||!names[b.dataset.game])return;e.preventDefault();e.stopImmediatePropagation();start(b.dataset.game)},true);
})();