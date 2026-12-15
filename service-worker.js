const CACHE="ayfar-world-shell-v168";
const FILES=["./","./index.html","./css/app.css?v=21","./js/supabase-config.js","./js/supabase-client.js","./js/connection-status.js?v=1","./js/seed.js","./js/storage.js","./js/app.js?v=54","./js/plans.js","./js/calendar.js?v=2","./js/activities.js?v=1","./js/routine.js?v=2","./js/routine-plus.js?v=2","./js/pets.js?v=2","./css/routine-plus.css?v=1","./css/horizontal-layout.css?v=3","./css/visual-refresh.css?v=1","./css/typography-navigation-refresh.css?v=1","./css/design-polish.css?v=9","./css/rtl-swipe-polish.css?v=1","./css/home-dashboard.css?v=1","./css/home-dashboard-polish.css?v=1","./css/experience-quality-refresh.css?v=1","./css/notifications.css?v=1","./css/premium-ui-patterns.css?v=3","./css/individual-element-layout.css?v=1","./css/no-shadows.css?v=1","./css/ux-visual-fixes.css?v=6","./css/duo-interactive-world.css?v=1","./css/duo-touch-interactions.css?v=1","./css/home-page-expansion.css?v=1","./css/home-layout-stability.css?v=1","./css/visual-resources-refresh.css?v=1","./css/final-mobile-clarity.css?v=3","./js/duo-touch-interactions.js?v=1","./js/duo-interactive-world.js?v=1","./js/numeric-legibility.js?v=3","./css/visual-readability-v152.css?v=1","./css/global-viewport-scroll-v153.css?v=153","./css/ayfar-design-refresh.css?v=2","./css/contrast-repair.css?v=2","./css/typography-surface-audit-v163.css?v=163","./css/our-world-type-scale-v164.css?v=164","./css/ayfar-excellence-v167.css?v=167","./css/ayfar-design-v168.css?v=168","./js/ui-enhancements.js?v=1","./js/home-dashboard.js?v=1","./js/notifications.js?v=3","./js/knowledge-bank.js?v=55","./js/knowledge-bank-expansion.js?v=1","./js/games.js?v=71","./js/auth.js?v=2","./js/messages.js","./js/love-letters.js?v=7","./manifest.json","./assets/icons/icon.svg","./assets/brand/ayfar-logo.jpg","./assets/brand/ayfar-app-icon.jpg","./assets/brand/ayoub-profile.jpg","./assets/brand/farah-profile.jpg"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET") return;
  const url=new URL(event.request.url);
  const isAppAsset=url.origin===self.location.origin && (/\.(html|js|css)$/.test(url.pathname)||url.pathname.endsWith("/"));
  if(isAppAsset){
    event.respondWith(fetch(event.request).then(response=>{
      if(response && response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
      return response;
    }).catch(()=>caches.match(event.request).then(cached=>cached||caches.match("./index.html"))));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>{
    const network=fetch(event.request).then(response=>{
      if(response && response.ok && url.origin===self.location.origin){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
      return response;
    }).catch(()=>cached||(event.request.mode==="navigate"?caches.match("./index.html"):Response.error()));
    return cached||network;
  }));
});
self.addEventListener("push",event=>{
  let payload={};
  try{payload=event.data?event.data.json():{};}catch(_){payload={body:event.data?.text?.()||""};}
  const title=payload.title||"إشعار جديد من AYFAR WORLD";
  const options={
    body:payload.body||"لديك نشاط جديد في عالمكما.",
    icon:payload.icon||"./assets/brand/ayfar-app-icon.jpg",
    badge:payload.badge||"./assets/brand/ayfar-app-icon.jpg",
    tag:payload.tag||("ayfar-push-"+(payload.id||Date.now())),
    dir:"rtl",lang:"ar",silent:false,
    data:{url:payload.url||"./index.html",id:payload.id||null,eventType:payload.eventType||null}
  };
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const data=event.notification.data||{};
  const target=new URL(data.url||"./index.html",self.registration.scope);
  if(data.id)target.searchParams.set("ayfar_notification",data.id);
  if(data.eventType)target.searchParams.set("ayfar_event",data.eventType);
  event.waitUntil((async()=>{
    const clientsList=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for(const client of clientsList){
      if(new URL(client.url).origin!==self.location.origin)continue;
      if("focus" in client)await client.focus();
      client.postMessage({type:"AYFAR_OPEN_NOTIFICATION",id:data.id,eventType:data.eventType});
      return;
    }
    if(self.clients.openWindow)await self.clients.openWindow(target.href);
  })());
});
