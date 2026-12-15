(()=>{
let channel=null,pollTimer=null,reconnectTimer=null,openGeneration=0,activeContext=null,refreshingGeneration=null,refreshQueuedGeneration=null,retryDelay=2000,pollDelay=4000,disposed=true,needsReconnect=false,renderedMessageSignature=null;
const $=s=>document.querySelector(s),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const show=html=>{$("#home").classList.add("hidden");$("#page").classList.remove("hidden");$("#pagebody").innerHTML=html};
const setStatus=message=>{const el=$("#realtime-status");if(el)el.textContent=message};
const clearTimers=()=>{if(pollTimer)clearTimeout(pollTimer);if(reconnectTimer)clearTimeout(reconnectTimer);pollTimer=null;reconnectTimer=null};
async function stopChannel(){const old=channel;channel=null;if(old&&activeContext?.client){try{await activeContext.client.removeChannel(old)}catch(error){console.warn("Message channel cleanup failed:",error)}}}
function dispose(){disposed=true;openGeneration++;clearTimers();const client=activeContext?.client;activeContext=null;if(channel&&client){const old=channel;channel=null;Promise.resolve(client.removeChannel(old)).catch(()=>{})}}
function isCurrent(generation){return !disposed&&generation===openGeneration&&!!activeContext&&!!$("#msg-form")}
function renderRows(rows,user,role){
 const list=$("#message-list");if(!list)return;
 const signature=(rows||[]).map(m=>String(m.id)+":"+String(m.created_at)).join("|");
 if(signature===renderedMessageSignature)return;
 const previousHeight=list.scrollHeight,previousTop=list.scrollTop,nearLatest=previousHeight-previousTop-list.clientHeight<90;
 const otherSender=role==="ayoub"?"فرحتي 🌸":"أيوب 🌙";
 const items=(rows||[]).map(m=>'<article class="message-bubble '+(m.sender_id===user.id?"sent":"received")+'"><div>'+esc(m.body).replace(/\n/g,"<br>")+'</div><small>'+(m.sender_id===user.id?"أنت":otherSender)+' · '+new Date(m.created_at).toLocaleString("ar-MA",{dateStyle:"medium",timeStyle:"short"})+'</small></article>').join("");
 list.innerHTML=items||'<p class="empty-messages">لا توجد رسائل بعد. اتركا أول كلمة هنا ♡</p>';
 renderedMessageSignature=signature;
 if(nearLatest)list.scrollTop=list.scrollHeight;else list.scrollTop=previousTop;
}
async function refreshMessages(generation=openGeneration){
 if(!isCurrent(generation))return;
 if(refreshingGeneration===generation){refreshQueuedGeneration=generation;return}
 refreshingGeneration=generation;
 try{
  const {client,user,role}=activeContext;
  const query=client.from("private_messages").select("id,sender_id,body,created_at").order("created_at",{ascending:false});
  const {data:rows,error}=await (typeof query.limit==="function"?query.limit(200):query);
  if(error)throw error;
  if(!isCurrent(generation))return;
  renderRows([...(rows||[])].reverse(),user,role);
 }catch(error){if(isCurrent(generation)){setStatus("تعذر تحديث الرسائل. سنحاول مجدداً تلقائياً.");console.warn("Private messages refresh failed:",error)}}
 finally{if(refreshingGeneration===generation){refreshingGeneration=null;if(refreshQueuedGeneration===generation){refreshQueuedGeneration=null;if(isCurrent(generation))queueMicrotask(()=>refreshMessages(generation))}}}
}
function stopPolling(){if(pollTimer)clearTimeout(pollTimer);pollTimer=null}
function schedulePolling(generation,delay=pollDelay){
 stopPolling();if(!isCurrent(generation)||document.visibilityState==="hidden")return;
 pollTimer=setTimeout(async()=>{pollTimer=null;if(!isCurrent(generation)||document.visibilityState==="hidden")return;await refreshMessages(generation);pollDelay=Math.min(Math.round(pollDelay*1.5),30000);schedulePolling(generation,pollDelay)},delay);
}
function scheduleReconnect(generation,delay=retryDelay){
 if(reconnectTimer||!isCurrent(generation)||document.visibilityState==="hidden")return;
 reconnectTimer=setTimeout(()=>{reconnectTimer=null;connectRealtime(generation)},delay);
 retryDelay=Math.min(Math.round(retryDelay*1.8),30000);
}
async function connectRealtime(generation){
 if(!isCurrent(generation)||document.visibilityState==="hidden")return;
 await stopChannel();if(!isCurrent(generation))return;
 const {client,user}=activeContext;
 needsReconnect=true;setStatus("الاتصال المباشر غير مستقر — يجري التحديث الاحتياطي.");
 schedulePolling(generation,0);
 const candidate=client.channel("ayfar-private-messages-"+user.id+"-"+generation)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"private_messages"},payload=>{
   const message=payload.new;
   if(!message||!activeContext||generation!==openGeneration)return;
   if(message.recipient_id===user.id||message.sender_id===user.id)refreshMessages(generation);
  })
  .subscribe(status=>{
   if(!isCurrent(generation))return;
   if(status==="SUBSCRIBED"){
    needsReconnect=false;retryDelay=2000;pollDelay=4000;stopPolling();if(reconnectTimer){clearTimeout(reconnectTimer);reconnectTimer=null}
    setStatus("متصل — الرسائل تصل تلقائياً ♡");
   }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){
    needsReconnect=true;setStatus("الاتصال المباشر متوقف مؤقتاً — نحدّث الرسائل تلقائياً.");
    schedulePolling(generation);scheduleReconnect(generation);
   }else setStatus("جارٍ تفعيل الاتصال المباشر...");
  });
 channel=candidate;
}
async function open(){
 dispose();disposed=false;renderedMessageSignature=null;const generation=++openGeneration,role=window.WorldStore.get().active,client=window.ayfarSupabase;
 show('<div class="panel"><p>جارٍ تحميل الرسائل...</p></div>');
 try{
  const {data:{user},error:uerr}=await client.auth.getUser();if(uerr||!user)throw new Error("انتهت جلسة الدخول، سجّل الدخول مجدداً.");
  const {data:profiles,error:perr}=await client.from("profiles").select("id,role").in("role",["ayoub","farahati"]);if(perr)throw perr;
  const recipient=profiles.find(p=>p.role===(role==="ayoub"?"farahati":"ayoub"));if(!recipient)throw new Error("تعذر العثور على الحساب الآخر.");
  activeContext={client,user,recipient,role};
  show('<div class="panel messages-panel"><div class="bigheart">💌</div><small class="eyebrow">OUR PRIVATE CORNER</small><h2>رسائلنا الخاصة</h2><p>'+(role==="ayoub"?"اكتب لفرحتي رسالة تبقى بينكما.":"هذه رسائلك الخاصة من أيوب 🌙.")+'</p><p id="realtime-status" class="notice" role="status" aria-live="polite" aria-atomic="true">جارٍ تفعيل الاتصال المباشر...</p><div id="message-list" class="message-list"><p class="empty-messages">جارٍ تحميل الرسائل...</p></div><form id="msg-form" class="message-form"><label class="field" for="msg-body">رسالة إلى '+(role==="ayoub"?"فرحتي 🌸":"أيوب 🌙")+'</label><textarea id="msg-body" class="text" rows="4" maxlength="5000" required placeholder="اكتب ما تريد أن تقوله..."></textarea><button class="primary" type="submit">إرسال الرسالة ♡</button><p id="msg-status" class="notice" role="status" aria-live="polite" aria-atomic="true"></p></form><button type="button" class="secondary-action" id="refresh-msg">تحديث الرسائل</button></div>');
  if(generation!==openGeneration)return;
  await refreshMessages(generation);if(generation!==openGeneration)return;
  $("#refresh-msg").onclick=()=>refreshMessages(generation);
  const form=$("#msg-form");
  form.onsubmit=async event=>{
   event.preventDefault();if(!isCurrent(generation))return;
   const field=$("#msg-body"),button=form.querySelector("button"),status=$("#msg-status"),body=field.value.trim();if(!body)return;
   button.disabled=true;status.textContent="جارٍ الإرسال...";
   const {error:sendError}=await client.from("private_messages").insert({sender_id:user.id,recipient_id:recipient.id,body});
   if(!isCurrent(generation))return;
   if(sendError){status.textContent="تعذر الإرسال: "+sendError.message;button.disabled=false;return}
   if(field.value.trim()===body)field.value="";
   status.textContent="أُرسلت رسالتك بنجاح ♡";button.disabled=false;
   await refreshMessages(generation);
  };
  connectRealtime(generation);
 }catch(error){
  if(generation!==openGeneration)return;
  show('<div class="panel"><h2>تعذر فتح الرسائل</h2><p>'+esc(error.message||"حدث خطأ في الاتصال.")+'</p><button type="button" class="primary" id="retry-msg">إعادة المحاولة</button></div>');
  $("#retry-msg").onclick=open;
 }
}
document.addEventListener("visibilitychange",()=>{
 if(disposed||!activeContext)return;
 if(document.visibilityState==="hidden"){stopPolling();if(reconnectTimer){clearTimeout(reconnectTimer);reconnectTimer=null}}
 else{const generation=openGeneration;refreshMessages(generation);if(needsReconnect||!channel)connectRealtime(generation);else if(!pollTimer&&reconnectTimer)schedulePolling(generation,0)}
});
$("#messages").addEventListener("click",open);
window.AYFAR_Messages={dispose};
})();