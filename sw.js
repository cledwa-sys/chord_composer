// Keeps the whole app on the device so it opens without a connection.
const V='2026.12.28-9024a', CACHE='chord-composer-'+V, FILES=["./", "app.js", "theory.js", "figtree.woff2", "gabarito.woff2"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(async f=>{ const r=await fetch(f,{cache:'reload'}); if(!r.ok) throw Error(f); await c.put(f,r) })))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('chord-composer-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{ if(e.data==='go') self.skipWaiting() });
self.addEventListener('fetch',e=>{ const u=new URL(e.request.url); if(e.request.method!=='GET'||u.origin!==location.origin||/\.(png|webmanifest)$/.test(u.pathname)) return; // logos and manifest come straight from the web, or iPadOS can miss the Home Screen logo
 
  e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true}))||fetch(e.request))) });
