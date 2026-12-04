/* AYFAR WORLD · verified connection indicator */
(()=>{
 "use strict";
 const node=()=>document.getElementById("connection-status");
 let active=false,disposed=false,pending=null,lastCheckAt=0;
 function render(state,label){
  const el=node();if(!el)return;
  el.dataset.state=state;
  el.textContent=state==="online"?"● متصل":state==="offline"?"● دون اتصال":state==="checking"?"● جارٍ التحقق":"● تعذر الاتصال";
  el.setAttribute("aria-label",label);
  el.title=label;
 }
 async function refresh(){
  if(!active||disposed)return;
  if(!navigator.onLine){render("offline","الجهاز غير متصل بالإنترنت");return;}
  if(pending)return pending;
  pending=(async()=>{
   render("checking","جارٍ التحقق من اتصال AYFAR بخدمة الحساب");
   try{
    const db=window.ayfarSupabase;
    if(!db?.auth?.getUser)throw new Error("خدمة الحساب غير جاهزة");
    const {data,error}=await db.auth.getUser();
    if(error||!data?.user)throw error||new Error("الجلسة غير متاحة");
    const result=await db.from("profiles").select("id").eq("id",data.user.id).maybeSingle();
    if(result.error)throw result.error;
    if(!result.data)throw new Error("تعذر التحقق من ملف الحساب");
    lastCheckAt=Date.now();
    render("online","اتصال الإنترنت وخدمة AYFAR يعملان");
   }catch(error){
    lastCheckAt=Date.now();
    render("error",error?.message||"تعذر التحقق من الاتصال بخدمة AYFAR");
   }
  })().finally(()=>{pending=null});
  return pending;
 }
 function init(){
  disposed=false;active=true;refresh();
 }
 function dispose(){
  active=false;disposed=true;pending=null;
  render("idle","لم يتم تسجيل الدخول");
 }
 window.AYFAR_ConnectionStatus={init,refresh,dispose};
 window.addEventListener("online",()=>{if(active)refresh()});
 window.addEventListener("offline",()=>{if(active)render("offline","الجهاز غير متصل بالإنترنت")});
 document.addEventListener("visibilitychange",()=>{
  if(active&&!document.hidden&&Date.now()-lastCheckAt>30000)refresh();
 });
})();
