// Keeps the whole app on the device so it opens without a connection.
// FILES lists each file with its SHA-256, so an update is stored only when every file is the right one.
const V='2026.12.28-76349', CACHE='chord-composer-'+V, FILES={"./": "41f130426a564c951a6085684a03ea641f12b8390476f64fc94c32bbc4ba5fec", "app.js": "4bdd85b33367a5e54fd6cfa86b7e4f7060ca9305249a4fd287d2049b44fc1516", "theory.js": "060e22f56f182b4445f9d56f1b543e0185f2c325b7574aa1130456053f4ae062", "figtree.woff2": "85d7f36bea5381fb9d47b8bf214dcac04a358c7f8676cb186cf0ecbc4ca3968f", "gabarito.woff2": "3f68614d6f0567cfe10c321e8b2bd93fb837b03ac84ca743c64bd0d8fdcc07b0"}, ROOT=new URL('./',self.location.href), at=f=>new URL(f,ROOT).href;
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function get(f){
  const r=await fetch(at(f),{cache:'reload'}); if(!r.ok) throw Error(f);
  const body=await r.arrayBuffer(); if(hex(await crypto.subtle.digest('SHA-256',body))!==FILES[f]) throw Error('Not the expected file: '+f);
  return new Response(body,{headers:{'Content-Type':r.headers.get('Content-Type')||''}});
}
// Fetch and check everything first, then store it in one go
async function fill(){ const names=Object.keys(FILES), all=await Promise.all(names.map(get)), c=await caches.open(CACHE); await Promise.all(names.map((f,i)=>c.put(at(f),all[i]))) }
let filling=null; const refill=()=>filling??=fill().catch(()=>{}).finally(()=>filling=null);
self.addEventListener('install',e=>e.waitUntil(fill()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('chord-composer-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{ if(e.data==='go') self.skipWaiting() });
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET') return; const u=new URL(e.request.url); if(u.origin!==ROOT.origin) return;
  // Only the app's own files are answered here. Logos and the manifest come straight from the web, or iPadOS can miss the Home Screen logo.
  const page=e.request.mode==='navigate', home=u.pathname===ROOT.pathname||u.pathname===ROOT.pathname+'index.html';
  const f=page?home?'./':null:u.search?null:Object.keys(FILES).find(f=>f!=='./'&&at(f)===u.href); if(!f) return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(at(f))).then(r=>{ if(r) return r; e.waitUntil(refill()); return fetch(e.request) }));
});
