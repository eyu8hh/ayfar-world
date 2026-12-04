/* AYFAR WORLD · verified connection indicator */
(()=>{
 "use strict";
 const node=()=>document.getElementById("connection-status");
 let active=false,disposed=false,pending=null,lastCheckAt=0,generation=0;
 function render(state,label){
  const el=node();if(!el)return;
  el.dataset.state=state;
  el.textContent=state==="online"?"● متصل":state==="offline"?"● دون اتصال":state==="checking"?"● جارٍ التحقق":state==="idle"?"● غير مسجل":"● تعذر الاتصال";
  el.setAttribute("aria-label",label);
  el.title=label;
 }
 async function refresh(){
  if(!active||disposed)return;
  if(!navigator.onLine){generation++;pending=null;render("offline","الجهاز غير متصل بالإنترنت");return;}
  if(pending)return pending;
  const token=generation;
  let task;
  task=(async()=>{
   render("checking","جارٍ التحقق من اتصال AYFAR بخدمة الحساب");
   try{
    const db=window.ayfarSupabase;
    if(!db?.auth?.getUser)throw new Error("خدمة الحساب غير جاهزة");
    const {data,error}=await db.auth.getUser();
    if(token!==generation||!active||disposed)return;
    if(error||!data?.user)throw error||new Error("الجلسة غير متاحة");
    const result=await db.from("profiles").select("id").eq("id",data.user.id).maybeSingle();
    if(token!==generation||!active||disposed)return;
    if(result.error)throw result.error;
    if(!result.data)throw new Error("تعذر التحقق من ملف الحساب");
    lastCheckAt=Date.now();
    render("online","اتصال الإنترنت وخدمة AYFAR يعملان");
   }catch(error){
    if(token!==generation||!active||disposed)return;
    lastCheckAt=Date.now();
    render("error",error?.message||"تعذر التحقق من الاتصال بخدمة AYFAR");
   }
  })().finally(()=>{if(pending===task)pending=null});
  pending=task;
  return task;
 }
 function init(){
  generation++;pending=null;disposed=false;active=true;refresh();
 }
 function dispose(){
  generation++;active=false;disposed=true;pending=null;
  render("idle","لم يتم تسجيل الدخول");
 }
 window.AYFAR_ConnectionStatus={init,refresh,dispose};
 window.addEventListener("online",()=>{if(active)refresh()});
 window.addEventListener("offline",()=>{
  generation++;pending=null;
  if(active)render("offline","الجهاز غير متصل بالإنترنت");
 });
 document.addEventListener("visibilitychange",()=>{
  if(active&&!document.hidden&&Date.now()-lastCheckAt>30000)refresh();
 });
})();
