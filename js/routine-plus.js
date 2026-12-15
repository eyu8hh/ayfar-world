(()=> {
  const $=s=>document.querySelector(s), esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let db=null,user=null,role="ayoub",tab="schedule",schedules=[],habits=[],checks=[],busy=false,channel=null,poll=null,loadPromise=null,loadQueued=false,refreshTimer=null;
  const localDateKey=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const weekStartDate=(date=new Date())=>{const monday=new Date(date.getFullYear(),date.getMonth(),date.getDate());monday.setDate(monday.getDate()-((monday.getDay()+6)%7));return monday};
  const dateKey=h=>localDateKey(h.frequency==="weekly"?weekStartDate():new Date());
  const days=[["الأحد",0],["الإثنين",1],["الثلاثاء",2],["الأربعاء",3],["الخميس",4],["الجمعة",5],["السبت",6]];
  const root=()=>$("#routine-plus-app"),label=r=>r==="ayoub"?"أيوب 🌙":"فرحتي 🌸",dayNames=a=>(a||[]).map(n=>days.find(d=>d[1]===n)?.[0]).join("، ");

  // Draft protection: Realtime/poll refreshes re-render this panel; never
  // erase what is being typed here. Only fields actually edited (value
  // differs from the server-rendered default) are captured with focus/caret
  // and restored after the rebuild. Submitted values are marked consumed so
  // a successful send is not revived as a draft in the cleared form.
  const consumedDrafts=new Map();
  let pendingDrafts=null;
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
  // The load-error placeholder wipes the panel; stash the draft so the next
  // successful render can restore it.
  function stashPendingDrafts(container){
    const snap=captureDrafts(container);
    if(snap.values.size||snap.focusKey||!pendingDrafts)pendingDrafts=snap;
  }
  function takePendingDrafts(snap){
    const pending=pendingDrafts;pendingDrafts=null;
    if(pending){
      for(const [key,value] of pending.values)if(!snap.values.has(key))snap.values.set(key,value);
      if(!snap.focusKey&&pending.focusKey){snap.focusKey=pending.focusKey;snap.selectionStart=pending.selectionStart;snap.selectionEnd=pending.selectionEnd;snap.selectionDirection=pending.selectionDirection;}
    }
    return snap;
  }
  function render(){
    const el=root();if(!el)return;
    const drafts=takePendingDrafts(captureDrafts(el));
    el.innerHTML='<div class="routine-plus"><div class="routine-plus-head"><div><small>خطوات صغيرة تصنع يوماً أجمل</small><h4>جدولنا وعاداتنا 🌿</h4></div><span>♡</span></div><div class="routine-plus-tabs"><button type="button" data-plus-tab="schedule" class="'+(tab==="schedule"?"active":"")+'">جدولي الأسبوعي</button><button type="button" data-plus-tab="habits" class="'+(tab==="habits"?"active":"")+'">عاداتنا اليومية</button></div>'+(tab==="schedule"?renderSchedule():renderHabits())+'</div>';
    restoreDrafts(el,drafts);
    // Fields from the other tab are absent in this render; keep their draft
    // pending so switching back restores it instead of losing the typing.
    const present=new Set(draftFields(el).map(draftKey));
    const leftover={values:new Map([...drafts.values].filter(([key])=>!present.has(key))),focusKey:present.has(drafts.focusKey)?null:drafts.focusKey,selectionStart:drafts.selectionStart,selectionEnd:drafts.selectionEnd,selectionDirection:drafts.selectionDirection};
    if(leftover.values.size||leftover.focusKey)pendingDrafts=leftover;
  }
  function renderSchedule(){
    const today=new Date().getDay(),items=schedules.filter(x=>(x.days||[]).includes(today)).sort((a,b)=>a.start_time.localeCompare(b.start_time));
    return '<section class="routine-plus-section"><div class="routine-plus-subtitle"><b>برنامج اليوم</b><small>'+new Intl.DateTimeFormat("ar-MA",{weekday:"long",day:"numeric",month:"long"}).format(new Date())+'</small></div>'+(items.length?items.map(x=>'<article class="routine-schedule-card"><time>'+esc(x.start_time.slice(0,5))+(x.end_time?' – '+esc(x.end_time.slice(0,5)):'')+'</time><div><b>'+esc(x.title)+'</b><small>'+label(x.user_id===user.id?role:(role==="ayoub"?"farahati":"ayoub"))+' · '+esc(x.category)+'</small></div>'+(x.user_id===user.id?'<button type="button" data-delete-schedule="'+x.id+'" aria-label="حذف">×</button>':'<span class="routine-shared-tag">مشترك</span>')+'</article>').join(""):'<div class="routine-plus-empty">لا توجد أنشطة مجدولة لهذا اليوم. أضيفا أول موعد إلى أسبوعكما ♡</div>')+'</section><form id="routine-schedule-form" class="routine-plus-form"><b>أضف نشاطاً إلى أسبوعك</b><input class="routine-input" name="title" maxlength="80" required placeholder="مثلاً: الدراسة، الغداء، مكالمتنا…"><div class="routine-plus-fields"><label>من <input class="routine-input" type="time" name="start" required value="09:00"></label><label>إلى <input class="routine-input" type="time" name="end"></label></div><label class="routine-field-label">يتكرر في الأيام</label><div class="routine-days">'+days.map(d=>'<label><input type="checkbox" name="days" value="'+d[1]+'" '+([1,2,3,4,5].includes(d[1])?'checked':'')+'><span>'+d[0].slice(0,1)+'</span></label>').join("")+'</div><div class="routine-plus-fields"><label>التصنيف<select class="routine-select" name="category"><option>يومي</option><option>عمل ودراسة</option><option>راحة</option><option>رياضة</option><option>وقت لنا</option><option>عناية</option></select></label><label>الخصوصية<select class="routine-select" name="visibility"><option value="shared">يظهر للطرف الآخر</option><option value="private">خاص بي</option></select></label></div><button class="routine-plus-submit" type="submit" '+(busy?'disabled':'')+'>أضف إلى جدولي ♡</button><p class="routine-plus-feedback" id="routine-plus-feedback" role="status"></p></form>';
  }
  function renderHabits(){
    const my=habits.filter(h=>h.user_id===user.id),partner=habits.filter(h=>h.user_id!==user.id);
    const card=h=>{const done=checks.some(c=>c.habit_id===h.id&&c.check_date===dateKey(h));return '<article class="routine-habit-card '+(done?'done':'')+'"><button type="button" class="routine-habit-check" data-check-habit="'+h.id+'" data-checked="'+(done?'1':'0')+'">'+(done?'✓':esc(h.icon))+'</button><div><b>'+esc(h.title)+'</b><small>'+(h.frequency==="weekly"?"عادة أسبوعية":"عادة يومية")+' · '+(done?'أُنجزت اليوم':'بانتظار خطوة صغيرة')+'</small></div>'+(h.user_id===user.id?'<button type="button" class="routine-habit-delete" data-delete-habit="'+h.id+'">×</button>':'<span class="routine-shared-tag">لكما</span>')+'</article>'};
    return '<section class="routine-plus-section"><div class="routine-plus-subtitle"><b>عادات أيوب</b><small>خطواتك الصغيرة يا أيوب</small></div>'+(my.length?my.map(card).join(""):'<div class="routine-plus-empty">أضف عادة تحب الالتزام بها.</div>')+(partner.length?'<div class="routine-plus-subtitle"><b>عادات فرحتي</b><small>يمكنك تشجيعها بالتأشير عند إنجازها معاً</small></div>'+partner.map(card).join(""):'')+'</section><form id="routine-habit-form" class="routine-plus-form"><b>أضف عادة جديدة</b><input class="routine-input" name="title" maxlength="80" required placeholder="مثلاً: شرب الماء، القراءة، المشي…"><div class="routine-plus-fields"><label>رمز العادة<input class="routine-input" name="icon" maxlength="8" value="🌱"></label><label>التكرار<select class="routine-select" name="frequency"><option value="daily">يومية</option><option value="weekly">أسبوعية</option></select></label></div><label class="routine-field-label">من يرى هذه العادة؟</label><select class="routine-select" name="visibility"><option value="shared">نشاركها معاً</option><option value="private">خاصة بي</option></select><button class="routine-plus-submit" type="submit" '+(busy?'disabled':'')+'>أضف العادة ♡</button><p class="routine-plus-feedback" id="routine-plus-feedback" role="status"></p></form>';
  }
  function stopPoll(){if(poll){clearInterval(poll);poll=null;}}
  function startPoll(){if(!poll&&!document.hidden&&db&&user)poll=setInterval(load,25000);}
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden)stopPoll();
    else{load();startPoll();}
  });
  function scheduleLoad(){
    if(refreshTimer)clearTimeout(refreshTimer);
    refreshTimer=setTimeout(()=>{refreshTimer=null;load();},120);
  }
  async function load(){
    if(!db||!user||document.hidden)return;
    if(loadPromise){loadQueued=true;return loadPromise;}
    const activeUserId=user.id;
    const task=(async()=>{
      const now=new Date(),today=localDateKey(now),weekStart=localDateKey(weekStartDate(now));
      const [s,h,c]=await Promise.all([
        db.from("ayfar_routine_schedule").select("id,user_id,title,category,start_time,end_time,days,visibility,created_at").order("start_time"),
        db.from("ayfar_habits").select("id,user_id,title,icon,frequency,visibility,created_at").order("created_at"),
        db.from("ayfar_habit_checkins").select("habit_id,check_date").in("check_date",[today,weekStart])
      ]);
      if(user?.id!==activeUserId||document.hidden)return;
      if(s.error||h.error||c.error){const el=root();if(el){stashPendingDrafts(el);el.innerHTML='<div class="routine-plus-empty">تعذر تحميل الجدول والعادات: '+esc((s.error||h.error||c.error).message)+'</div>';}return}
      schedules=s.data||[];habits=h.data||[];checks=c.data||[];render();
    })();
    loadPromise=task;
    try{await task;}finally{
      if(loadPromise===task)loadPromise=null;
      if(loadQueued){loadQueued=false;queueMicrotask(()=>load().catch(error=>console.warn("AYFAR routine refresh:",error)));}
    }
  }
  async function submitSchedule(form){
    const f=new FormData(form),selected=f.getAll("days").map(Number);
    if(!selected.length){$("#routine-plus-feedback").textContent="اختر يوماً واحداً على الأقل.";return}
    if(f.get("end")&&f.get("end")<=f.get("start")){$("#routine-plus-feedback").textContent="وقت النهاية يجب أن يكون بعد البداية.";return}
    busy=true;render();
    const {error}=await db.from("ayfar_routine_schedule").insert({user_id:user.id,title:String(f.get("title")).trim(),category:f.get("category"),start_time:f.get("start"),end_time:f.get("end")||null,days:selected,visibility:f.get("visibility")});
    busy=false;if(error){const el=$("#routine-plus-feedback");if(el)el.textContent="تعذر الحفظ: "+error.message;return}markDraftsSubmitted(form);await load();
  }
  async function submitHabit(form){
    const f=new FormData(form);busy=true;render();
    const {error}=await db.from("ayfar_habits").insert({user_id:user.id,title:String(f.get("title")).trim(),icon:String(f.get("icon")||"🌱"),frequency:f.get("frequency"),visibility:f.get("visibility")});
    busy=false;if(error){const el=$("#routine-plus-feedback");if(el)el.textContent="تعذر الحفظ: "+error.message;return}markDraftsSubmitted(form);await load();
  }
  async function toggleHabit(id,done){
    const h=habits.find(x=>x.id===id);if(!h)return;
    if(done){const {error}=await db.from("ayfar_habit_checkins").delete().eq("habit_id",id).eq("check_date",dateKey(h));if(error)alert(error.message)}
    else{const {error}=await db.from("ayfar_habit_checkins").insert({habit_id:id,habit_owner:h.user_id,checked_by:user.id,check_date:dateKey(h)});if(error)alert(error.message)}
    await load();
  }
  async function init(){
    db=window.ayfarSupabase;if(!db)return;const {data}=await db.auth.getUser();user=data?.user;if(!user)return;
    const {data:p}=await db.from("profiles").select("role").eq("id",user.id).single();role=String(p?.role||"ayoub").toLowerCase();
    await load();
    if(!channel)channel=db.channel("ayfar-routine-plus").on("postgres_changes",{event:"*",schema:"public",table:"ayfar_routine_schedule"},scheduleLoad).on("postgres_changes",{event:"*",schema:"public",table:"ayfar_habits"},scheduleLoad).on("postgres_changes",{event:"*",schema:"public",table:"ayfar_habit_checkins"},scheduleLoad).subscribe();
    startPoll();
  }
  const el=root();if(el){
    el.addEventListener("click",async e=>{
      const t=e.target.closest("[data-plus-tab]");if(t){tab=t.dataset.plusTab;render();return}
      const d=e.target.closest("[data-delete-schedule]");if(d&&confirm("حذف هذا النشاط من الجدول؟")){await db.from("ayfar_routine_schedule").delete().eq("id",d.dataset.deleteSchedule);await load();return}
      const h=e.target.closest("[data-delete-habit]");if(h&&confirm("حذف هذه العادة وسجلها؟")){await db.from("ayfar_habits").delete().eq("id",h.dataset.deleteHabit);await load();return}
      const c=e.target.closest("[data-check-habit]");if(c)toggleHabit(c.dataset.checkHabit,c.dataset.checked==="1");
    });
    el.addEventListener("submit",e=>{if(e.target.id==="routine-schedule-form"){e.preventDefault();submitSchedule(e.target)}if(e.target.id==="routine-habit-form"){e.preventDefault();submitHabit(e.target)}});
  }
  let routineTouchStart=null;
  if(el){
    el.addEventListener("touchstart",event=>{const t=event.changedTouches?.[0];if(t)routineTouchStart={x:t.clientX,y:t.clientY}},{passive:true});
    el.addEventListener("touchend",event=>{const t=event.changedTouches?.[0];if(!t||!routineTouchStart)return;const dx=t.clientX-routineTouchStart.x,dy=t.clientY-routineTouchStart.y;routineTouchStart=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.25){tab=dx<0?"habits":"schedule";render()}},{passive:true});
  }
  window.AYFAR_RoutinePlus={init};
})();