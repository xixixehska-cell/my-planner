/* 앱 껍데기만 보관. 기록은 보관하지 않음 */
const SHELL='planner-shell-v60',FONTS='planner-fonts-v1';
const HOME=new URL('./',self.location).href;
const FILES=['','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','badge-96.png'].map(p=>HOME+p);
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('planner-')&&![SHELL,FONTS].includes(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function page(req){
  const c=await caches.open(SHELL),old=await c.match(HOME);
  const net=fetch(HOME,{cache:'no-cache'}).then(r=>{if(r.ok&&!r.redirected&&r.url===HOME)c.put(HOME,r.clone());return r});
  if(!old)return net;
  /* 새 버전을 먼저 받되, 3초 넘게 걸리거나 끊기면 보관본으로 연다 */
  return Promise.race([net.catch(()=>old),new Promise(ok=>setTimeout(()=>ok(old.clone()),3000))]);
}
async function keep(req,name){
  const c=await caches.open(name),hit=await c.match(req);if(hit)return hit;
  const r=await fetch(req);if(r.ok||r.type==='opaque')c.put(req,r.clone());return r;
}
/* 공유로 받은 파일: 내 파일에서 여러 개 고르고 공유 → 차곡. 이 기기 안에 잠깐 두었다가 차곡이 읽으면 바로 지움 */
async function shareIn(req){let n=0;try{const fd=await req.formData(),c=await caches.open('planner-share');for(const k of await c.keys())await c.delete(k);
  for(const f of fd.getAll('f')){if(!f||typeof f==='string')continue;await c.put(HOME+'share-file/'+(n++),new Response(f,{headers:{'x-name':encodeURIComponent(f.name||('file'+n))}}))}}catch(x){}
  return Response.redirect(HOME+'?shared='+n,303)}
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);if(req.method==='POST'&&u.href===HOME+'share-in'){e.respondWith(shareIn(req));return}if(req.method!=='GET')return;
  if(u.origin===location.origin){
    if(req.mode==='navigate'){if(u.origin+u.pathname===HOME)e.respondWith(page(req));return}
    if(FILES.includes(u.href))e.respondWith(keep(req,SHELL));
  }else if(u.hostname==='cdn.jsdelivr.net')e.respondWith(keep(req,FONTS));
});
/* 폰 알림: 잠근 글은 이 기기의 열쇠로 풀어서 띄우고, 누르면 차곡을 엶 */
const lockKey=()=>new Promise(ok=>{try{const r=indexedDB.open('planner-lock',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>ok(null);
  r.onsuccess=()=>{const d=r.result,g=d.transaction('k').objectStore('k').get('k');g.onsuccess=()=>{d.close();ok(g.result&&g.result.k||null)};g.onerror=()=>{d.close();ok(null)}}}catch(x){ok(null)}});
async function opened(d){if(!d.z)return d;
  try{const u=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0)),m=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u(d.z.i),additionalData:new TextEncoder().encode('push')},await lockKey(),u(d.z.c))));
    if(!m.x)return {...m,g:d.g};
    const left=Math.max(1,Math.round((m.at-Date.now())/60000));return {t:(left===60?'1시간':left+'분')+' 뒤 '+m.x,b:m.e?m.s+'~'+m.e:m.s+' 시작',g:d.g}}
  catch(x){return {t:'차곡',b:'알림이 있어요. 차곡을 열어 확인해 주세요.',g:d.g}}}
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}
  e.waitUntil(opened(d).then(d=>self.registration.showNotification(String(d.t||'차곡'),{body:String(d.b||''),tag:String(d.g||'planner'),renotify:true,icon:HOME+'icon-192.png',badge:HOME+'badge-96.png',lang:'ko'})))});
self.addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const w=L.find(c=>c.url.startsWith(HOME));return w?w.focus():self.clients.openWindow(HOME)}))});
