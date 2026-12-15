(()=> {
  const supa=()=>window.ayfarSupabase;
  const $=s=>document.querySelector(s);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const modes=[
    {id:"daily",name:"يومي",icon:"☀️",items:[["wake","🌅","استيقظت للتو"],["sleep","😴","نائم / نائمة"],["breakfast","🥐","أتناول الفطور"],["lunch","🍽️","وقت الغداء"],["dinner","🍲","وقت العشاء"],["coffee","☕","قهوة واستراحة"],["shower","🚿","أستعد / عناية شخصية"],["quiet","🕯️","وقت هادئ لنفسي"]]},
    {id:"work",name:"العمل والدراسة",icon:"💻",items:[["work","💼","في العمل"],["study","📚","أدرس الآن"],["meeting","🗣️","اجتماع / حصة"],["course","🎓","أتعلم شيئاً جديداً"],["reading","📖","أقرأ"],["focus","🎧","وقت تركيز"],["break","🧃","استراحة قصيرة"]]},
    {id:"home",name:"البيت",icon:"🏡",items:[["clean","🧹","ترتيب وتنظيف"],["cook","👩‍🍳","أطبخ"],["laundry","🧺","غسيل الملابس"],["organize","🗂️","أنظم أغراضي"],["family","🏠","وقت مع العائلة"],["garden","🪴","أعتني بالنباتات"]]},
    {id:"wellness",name:"الصحة والعناية",icon:"🌿",items:[["gym","🏋️","تمرين رياضي"],["walk","🚶","أتمشى"],["run","🏃","أركض"],["selfcare","🧴","عناية بنفسي"],["rest","🛋️","أرتاح قليلاً"],["meditate","🌱","تأمل / هدوء"]]},
    {id:"fun",name:"الترفيه",icon:"🎮",items:[["game","🎮","ألعب الآن"],["movie","🎬","أشاهد فيلماً"],["series","📺","أتابع مسلسلاً"],["music","🎵","أستمع للموسيقى"],["social","📱","أتصفح هاتفي"],["creative","🎨","وقت إبداعي"],["hobby","🧩","أمارس هوايتي"]]},
    {id:"out",name:"الخروج والتنقل",icon:"🚗",items:[["commute","🚗","في الطريق"],["bus","🚌","في المواصلات"],["shopping","🛍️","أتسوق"],["errands","📍","أقضي مشاوير"],["outing","🌆","في نزهة"],["travel","✈️","أسافر / أتنقل"]]},
    {id:"social",name:"الناس والتواصل",icon:"💬",items:[["friends","🫂","مع الأصدقاء"],["call","📞","في مكالمة"],["visit","🚪","في زيارة"],["date","💗","موعد خاص"],["alone","🌙","أحتاج بعض الوقت وحدي"],["available","💚","متاح / متاحة الآن"]]},
    {id:"together",name:"لحظاتنا",icon:"♡",items:[["miss","💌","أفكر فيك"],["waiting","⏳","أنتظر مكالمتنا"],["watchtogether","🍿","نشاهد شيئاً معاً"],["listentogether","🎧","نستمع للموسيقى معاً"],["talk","💬","أريد أن نتحدث"],["plan","🗓️","أخطط لشيء لنا"]]}
  ];
  const moods=[["happy","😄","سعيد"],["love","🥰","مليء بالمحبة"],["calm","😌","هادئ"],["focused","🧠","مركز"],["excited","🤩","متحمس"],["playful","😜","مرح"],["tired","😴","متعب"],["stressed","😣","مضغوط"],["sad","😔","حزين"],["anxious","🫤","قلق"],["low","🌧️","مزاجي منخفض"],["space","🌙","أحتاج هدوءاً"]];
  let user=null,role="ayoub",statuses=[],music=[],channel=null,poll=null,activeTab="now",activeMode="daily",draftActivity="coffee",draftMood="calm",busy=false,ready=false,initializedUserId=null,loadToken=0;
  const root=()=>$("#routine-app");
  const activityById=id=>modes.flatMap(m=>m.items).find(x=>x[0]===id)||["available","💚","متاح الآن"];
  const moodById=id=>moods.find(x=>x[0]===id);
  const currentMode=()=>modes.find(m=>m.id===activeMode)||modes[0];
  function timeAgo(value){
    if(!value)return "الآن";
    const mins=Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/60000));
    if(mins<1)return "بدأ للتو";
    if(mins<60)return "منذ "+mins+" دقيقة";
    const hrs=Math.floor(mins/60);
    if(hrs<24)return "منذ "+hrs+" ساعة";
    return "منذ "+Math.floor(hrs/24)+" يوم";
  }
  function personCard(who,label,avatar){
    const item=statuses.find(s=>s.role===who);
    const mine=who===role;
    if(!item)return '<article class="routine-person '+(who==="ayoub"?"ayoub":"farahati")+'"><div class="routine-person-head"><span class="routine-avatar">'+avatar+'</span><div><b>'+label+'</b><small>'+(mine?"مساحتك اليومية":"مساحة الطرف الآخر")+'</small></div></div><div class="routine-private">لم يشارك '+(mine?"حالة حالية بعد":"حالة حالية الآن")+' ♡</div></article>';
    const expired=item.expires_at&&new Date(item.expires_at).getTime()<Date.now();
    const activity=activityById(item.activity_key);
    const mood=moodById(item.mood);
    return '<article class="routine-person '+(who==="ayoub"?"ayoub":"farahati")+'"><div class="routine-person-head"><span class="routine-avatar">'+avatar+'</span><div><b>'+label+'</b><small>'+(mine?"أنت الآن":"ما يفعله الآن")+' · '+esc(timeAgo(item.started_at))+'</small></div></div>'+(expired?'<div class="routine-private">انتهى الوقت المحدد لهذا النشاط.</div>':'<div class="routine-activity-icon">'+esc(activity[1])+'</div><h5>'+esc(item.activity_label||activity[2])+'</h5><p>'+esc(item.note||"")+'</p>'+(item.share_mood&&mood?'<span class="routine-mood">'+mood[1]+' '+esc(mood[2])+'</span>':'')+'</article>');
  }
  function renderNow(){
    const mode=currentMode(),own=statuses.find(s=>s.user_id===user?.id);
    const activityButtons=mode.items.map(x=>'<button type="button" class="'+(draftActivity===x[0]?"selected":"")+'" data-routine-activity="'+x[0]+'">'+x[1]+' '+esc(x[2])+'</button>').join("");
    const modeButtons=modes.map(m=>'<button type="button" class="'+(activeMode===m.id?"active":"")+'" data-routine-mode="'+m.id+'">'+m.icon+' '+esc(m.name)+'</button>').join("");
    const moodButtons=moods.map(m=>'<button type="button" class="'+(draftMood===m[0]?"selected":"")+'" data-routine-mood="'+m[0]+'">'+m[1]+' '+esc(m[2])+'</button>').join("");
    return '<div class="routine-section-title"><h4>ماذا يحدث الآن؟</h4><small>تتحدث تلقائياً بين الهاتفين</small></div><div class="routine-people">'+personCard("ayoub","أيوب","🌙")+personCard("farahati","فرحتي","🌸")+'</div><form class="routine-compose" id="routine-status-form"><h4>حدّث حالتك الآن</h4><p>اختر ما تفعله، ودع الطرف الآخر يشعر بأنه قريب من يومك.</p><span class="routine-field-label">اختر نمط اللحظة</span><div class="routine-mode-list">'+modeButtons+'</div><span class="routine-field-label">ماذا تفعل الآن؟</span><div class="routine-activity-list">'+activityButtons+'</div><span class="routine-field-label">كيف مزاجك؟</span><div class="routine-mood-list">'+moodButtons+'</div><label class="routine-field-label" for="routine-custom-activity">نشاط آخر غير موجود؟ (اختياري)</label><input class="routine-input" id="routine-custom-activity" maxlength="80" value="'+esc(own?.activity_key==="custom"?own.activity_label:"")+'" placeholder="اكتب ما تفعله الآن"><label class="routine-field-label" for="routine-note">تفصيل صغير (اختياري)</label><textarea class="routine-input routine-note" id="routine-note" maxlength="160" placeholder="مثلاً: أراجع دروسي، وبعدها سأكون متاحاً للمكالمة…">'+esc(own?.note||"")+'</textarea><div class="routine-form-row"><div><label class="routine-field-label" for="routine-duration">المدة المتوقعة</label><select class="routine-select" id="routine-duration"><option value="0" '+(Number(own?.duration_minutes||0)===0?"selected":"")+' >حتى أغيّرها بنفسي</option><option value="15" '+(Number(own?.duration_minutes)===15?"selected":"")+'>15 دقيقة</option><option value="30" '+(Number(own?.duration_minutes)===30?"selected":"")+'>30 دقيقة</option><option value="60" '+(Number(own?.duration_minutes)===60?"selected":"")+'>ساعة</option><option value="120" '+(Number(own?.duration_minutes)===120?"selected":"")+'>ساعتان</option><option value="240" '+(Number(own?.duration_minutes)===240?"selected":"")+'>4 ساعات</option><option value="480" '+(Number(own?.duration_minutes)===480?"selected":"")+'>8 ساعات</option></select></div><div><label class="routine-field-label" for="routine-visibility">من يرى حالتي؟</label><select class="routine-select" id="routine-visibility"><option value="shared" '+(own?.visibility!=="private"?"selected":"")+'>نشاركها معاً</option><option value="private" '+(own?.visibility==="private"?"selected":"")+'>خاصة بي</option></select></div></div><label class="routine-check-row"><span>أشارك مزاجي مع الطرف الآخر</span><input id="routine-share-mood" type="checkbox" '+(own?.share_mood!==false?"checked":"")+'></label><div class="routine-actions"><button type="submit" '+(busy?"disabled":"")+'>حفظ حالتي ♡</button><button class="secondary" type="button" data-routine-finish>انتهيت / متاح الآن</button></div><div class="routine-feedback" id="routine-feedback" role="status" aria-live="polite"></div><div class="routine-duration-note">يمكنك جعل حالتك خاصة في أي وقت. انتهاء المدة لا يحذفها؛ بل يوضح للطرف الآخر أن النشاط انتهى.</div></form>';
  }
  function parseYoutube(raw){
    try{
      const u=new URL(raw.trim()),host=u.hostname.toLowerCase().replace(/^www\./,"");
      if(!["youtube.com","m.youtube.com","music.youtube.com","youtu.be","youtube-nocookie.com"].includes(host))return null;
      const list=u.searchParams.get("list");
      if(list&&/^[A-Za-z0-9_-]{6,80}$/.test(list))return {media_type:"playlist",youtube_id:list};
      let id="";
      if(host==="youtu.be")id=u.pathname.split("/").filter(Boolean)[0]||"";
      else if(u.pathname==="/watch")id=u.searchParams.get("v")||"";
      else {const parts=u.pathname.split("/").filter(Boolean);if(["embed","shorts","live"].includes(parts[0]))id=parts[1]||"";else if(parts[0]==="playlist")return null;}
      if(!/^[A-Za-z0-9_-]{6,20}$/.test(id))return null;
      return {media_type:"video",youtube_id:id};
    }catch(_){return null;}
  }
  function renderMusic(){
    return '<div class="routine-section-title"><h4>موسيقى عالمنا 🎧</h4><small>قوائم وأغانٍ نضيفها معاً</small></div><form class="routine-music-form" id="routine-music-form"><h4>أضف قائمة أو أغنية من YouTube</h4><p>ضع رابط قائمة تشغيل كاملة أو رابط أغنية. ستظهر للطرف الآخر ويمكنه تشغيلها من هنا.</p><label class="routine-field-label" for="routine-music-title">اسم القائمة / الأغنية</label><input class="routine-input" id="routine-music-title" maxlength="100" placeholder="مثلاً: أغاني الطريق أو أغنيتنا"><label class="routine-field-label" for="routine-music-url">رابط YouTube</label><input class="routine-input" id="routine-music-url" type="url" required placeholder="https://www.youtube.com/playlist?list=…"><label class="routine-field-label" for="routine-music-mood">أجواء القائمة</label><select class="routine-select" id="routine-music-mood"><option value="عام">متنوعة</option><option value="رومانسية">رومانسية ♡</option><option value="هادئة">هادئة 🌙</option><option value="حماسية">حماسية ⚡</option><option value="ذكريات">ذكرياتنا ✨</option><option value="للطريق">للطريق 🚗</option></select><div class="routine-actions"><button type="submit" '+(busy?"disabled":"")+'>أضف إلى موسيقانا ♡</button></div><div class="routine-feedback" id="routine-music-feedback" role="status" aria-live="polite"></div></form><div class="routine-music-list">'+(music.length?music.map(item=>'<article class="routine-music-item"><iframe loading="lazy" title="'+esc(item.title)+'" src="https://www.youtube-nocookie.com/embed/'+(item.media_type==="playlist"?"videoseries?list=":"")+encodeURIComponent(item.youtube_id)+'" allow="accelerometer; encrypted-media; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe><div class="routine-music-copy"><div><b>'+esc(item.title)+'</b><small>'+(item.media_type==="playlist"?"قائمة تشغيل":"أغنية")+' · '+esc(item.mood||"متنوعة")+' · أضافها '+(item.added_by===user?.id?"أنت":(role==="ayoub"?"فرحتي":"أيوب"))+'</small></div><a href="https://www.youtube.com/'+(item.media_type==="playlist"?"playlist?list=":"watch?v=")+encodeURIComponent(item.youtube_id)+'" target="_blank" rel="noopener noreferrer">YouTube ↗</a></div><button class="routine-music-remove" type="button" data-routine-music-delete="'+esc(item.id)+'">إزالة من قائمتنا</button></article>').join(""):'<div class="routine-music-empty">لم نضف موسيقانا بعد.<br>ابدأ بأول قائمة تشغيل تحب أن تسمعها فرحتي معك. ♡</div>')+'</div><div class="routine-privacy-note">المشغل من YouTube الرسمي. لا يبدأ التشغيل تلقائياً، وقد يتطلب تسجيل الدخول أو الاتصال بالإنترنت حسب إعدادات YouTube.</div>';
  }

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
    el.innerHTML='<div class="routine-workspace"><div class="routine-tabs"><button type="button" data-routine-tab="now" class="'+(activeTab==="now"?"active":"")+'">روتيننا الآن</button><button type="button" data-routine-tab="music" class="'+(activeTab==="music"?"active":"")+'">موسيقى عالمنا ♫</button></div>'+(activeTab==="now"?renderNow():renderMusic())+'</div>';
    restoreDrafts(el,drafts);
    // Fields from the other tab are absent in this render; keep their draft
    // pending so switching back restores it instead of losing the typing.
    const present=new Set(draftFields(el).map(draftKey));
    const leftover={values:new Map([...drafts.values].filter(([key])=>!present.has(key))),focusKey:present.has(drafts.focusKey)?null:drafts.focusKey,selectionStart:drafts.selectionStart,selectionEnd:drafts.selectionEnd,selectionDirection:drafts.selectionDirection};
    if(leftover.values.size||leftover.focusKey)pendingDrafts=leftover;
  }
  async function loadAll(){
    if(!user||!supa())return;
    const token=++loadToken;
    const [s,m]=await Promise.all([
      supa().rpc("ayfar_routine_status_for_current_user"),
      supa().from("ayfar_shared_music").select("*").order("created_at",{ascending:false})
    ]);
    if(token!==loadToken)return;
    if(s.error||m.error){
      const msg=(s.error?.message||m.error?.message||"تعذر تحميل المساحة");
      if(root()){stashPendingDrafts(root());root().innerHTML='<div class="routine-empty">تعذر تحميل روتيننا وموسيقانا.<br>'+esc(msg)+'<br>تأكد من تشغيل ترحيل قاعدة البيانات أولاً.</div>';}
      return;
    }
    statuses=s.data||[];
    if(!ready){const own=statuses.find(item=>item.user_id===user.id);if(own){activeMode=modes.some(mode=>mode.id===own.category)?own.category:activeMode;draftActivity=own.activity_key||draftActivity;draftMood=own.mood||draftMood;}}
    music=m.data||[];
    render();
  }
  async function saveStatus(){
    if(busy||!user)return;
    const customActivity=$("#routine-custom-activity")?.value.trim()||"",activity=customActivity?["custom","✍️",customActivity]:activityById(draftActivity),duration=Number($("#routine-duration")?.value||0),visibility=$("#routine-visibility")?.value||"shared";
    const submitted=submittedDraftValues($("#routine-status-form"));busy=true;render();const feedback=$("#routine-feedback");if(feedback)feedback.textContent="جارٍ حفظ حالتك…";
    const {error}=await supa().rpc("ayfar_save_routine_status",{
      p_activity_key:activity[0],
      p_activity_label:activity[2],
      p_category:activeMode,
      p_mood:draftMood,
      p_note:$("#routine-note")?.value.trim()||"",
      p_visibility:visibility,
      p_share_mood:!!$("#routine-share-mood")?.checked,
      p_duration_minutes:duration
    });
    busy=false;
    if(error){render();const f=$("#routine-feedback");if(f)f.textContent="تعذر الحفظ: "+error.message;return;}
    markDraftsSubmitted(submitted);
    await loadAll();
  }
  async function finishStatus(){
    if(busy||!user)return;
    const submitted=submittedDraftValues($("#routine-status-form"));
    busy=true;
    const {error}=await supa().rpc("ayfar_save_routine_status",{
      p_activity_key:"available",
      p_activity_label:"متاح / متاحة الآن",
      p_category:"social",
      p_mood:draftMood,
      p_note:"",
      p_visibility:"shared",
      p_share_mood:true,
      p_duration_minutes:0
    });
    busy=false;
    if(error){const f=$("#routine-feedback");if(f)f.textContent="تعذر تحديث الحالة: "+error.message;return;}
    markDraftsSubmitted(submitted);
    await loadAll();
  }
  async function addMusic(){
    if(busy||!user)return;
    const url=$("#routine-music-url")?.value||"",parsed=parseYoutube(url),title=$("#routine-music-title")?.value.trim(),mood=$("#routine-music-mood")?.value||"عام";
    const feedback=$("#routine-music-feedback");
    if(!parsed){if(feedback)feedback.textContent="الرابط غير صالح. استخدم رابط قائمة تشغيل أو فيديو من YouTube.";return;}
    const submitted=submittedDraftValues($("#routine-music-form"));busy=true;render();const f=$("#routine-music-feedback");if(f)f.textContent="نضيفها إلى موسيقانا…";
    const {error}=await supa().from("ayfar_shared_music").insert({title:title|| (parsed.media_type==="playlist"?"قائمة موسيقية مشتركة":"أغنية من عالمنا"),youtube_url:url.trim(),youtube_id:parsed.youtube_id,media_type:parsed.media_type,mood,added_by:user.id});
    busy=false;
    if(error){render();const feedbackNow=$("#routine-music-feedback");if(feedbackNow)feedbackNow.textContent="تعذر إضافة الرابط: "+error.message;return;}
    markDraftsSubmitted(submitted);
    await loadAll();
    activeTab="music";render();
  }
  async function deleteMusic(id){
    if(busy||!confirm("هل تريد إزالة هذا العنصر من موسيقانا المشتركة؟"))return;
    busy=true;const {error}=await supa().from("ayfar_shared_music").delete().eq("id",id);busy=false;
    if(error){const f=$("#routine-music-feedback");if(f)f.textContent="تعذر الحذف: "+error.message;return;}
    await loadAll();
  }
  async function init(activeRole){
    if(!supa()||!root())return;
    const {data,error}=await supa().auth.getUser();
    if(error||!data?.user)return;
    user=data.user;
    if(initializedUserId!==user.id){initializedUserId=user.id;ready=false;statuses=[];music=[];activeMode="daily";draftActivity="coffee";draftMood="calm";}
    const {data:profile}=await supa().from("profiles").select("role").eq("id",user.id).single();
    const profileRole=String(profile?.role||activeRole||"ayoub").toLowerCase();role=profileRole==="farahati"||profileRole==="farhati"?"farahati":"ayoub";
    await loadAll();
    if(!channel){
      channel=supa().channel("ayfar-routine-and-music")
        .on("postgres_changes",{event:"*",schema:"public",table:"ayfar_shared_music"},loadAll)
        .subscribe();
    }
    if(poll)clearInterval(poll);
    poll=setInterval(loadAll,20000);
    ready=true;
  }
  const el=root();
  if(el){
    el.addEventListener("click",event=>{
      const tab=event.target.closest("[data-routine-tab]");if(tab){activeTab=tab.dataset.routineTab;render();return;}
      const mode=event.target.closest("[data-routine-mode]");if(mode){activeMode=mode.dataset.routineMode;draftActivity=currentMode().items[0][0];const custom=$("#routine-custom-activity");if(custom)custom.value="";render();return;}
      const activity=event.target.closest("[data-routine-activity]");if(activity){draftActivity=activity.dataset.routineActivity;const custom=$("#routine-custom-activity");if(custom)custom.value="";render();return;}
      const mood=event.target.closest("[data-routine-mood]");if(mood){draftMood=mood.dataset.routineMood;render();return;}
      if(event.target.closest("[data-routine-finish]")){finishStatus();return;}
      const del=event.target.closest("[data-routine-music-delete]");if(del)deleteMusic(del.dataset.routineMusicDelete);
    });
    el.addEventListener("submit",event=>{
      if(event.target.id==="routine-status-form"){event.preventDefault();saveStatus();}
      if(event.target.id==="routine-music-form"){event.preventDefault();addMusic();}
    });
  }
  window.AYFAR_Routine={init};
})();