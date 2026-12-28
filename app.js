{
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
// SOLO is set by the standalone, offline build
const SOLO=window.SOLO||null;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8), clone=o=>JSON.parse(JSON.stringify(o));
const C0={root:'C',mode:'major'};

// ---- Storage: a copy on this device at once, then the person's private online store ----
let items=Object.create(null), prefs={view:'compose',cur:null,sec:0,lib:'shapes',z:44,num:true,shapes:false,lr:'C',lt:'maj',map:'cube'};
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
const okId=v=>typeof v==='string'&&/^[\w-]{1,80}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const valid=i=>i&&typeof i==='object'&&['song','voicing','prog','rec'].includes(i.kind)&&(i.deleted||i.data&&typeof i.data==='object'&&(i.kind!=='song'||Array.isArray(i.data.sections)&&i.data.sections.length>0));
for(const [k,v] of Object.entries(ls.get('fs.items')||{})) if(okId(k)&&valid(v)){ if(v.data) v.data.id=k; if(!Number.isFinite(v.updated)) v.updated=0; items[k]=v }
for(const [k,v] of Object.entries(ls.get('fs.prefs')||{})) if(k!=='__proto__') prefs[k]=v;
let stuck=false, audioAt=null, col=null, remote=Object.create(null), confirmed=false, dirty=new Set(), pushing=false, localOK=true, pushT;
const list=kind=>Object.entries(items).filter(([,v])=>v.kind===kind&&!v.deleted).sort((a,b)=>b[1].updated-a[1].updated).map(([,v])=>v.data);
const keep=()=>{ localOK=ls.set('fs.items',items) };
const savePrefs=()=>ls.set('fs.prefs',prefs);
function put(kind,data){ items[data.id]={kind,data,updated:Date.now()}; keep(); queue(data.id) }
function del(id){ items[id]={kind:items[id].kind,deleted:true,updated:Date.now()}; keep(); queue(id) }
function queue(id){ dirty.add(id); status(); clearTimeout(pushT); pushT=setTimeout(push,700) }
async function push(){
  if(!col||!confirmed||pushing) return; pushing=true; status(); let fail=false;
  for(const id of [...dirty]){
    const it=items[id]; dirty.delete(id);
    try{ await col.doc(id).set({kind:it.kind,updated:it.updated,deleted:!!it.deleted,json:it.deleted?'':JSON.stringify(it.data)}); remote[id]=it.updated }
    catch(e){ dirty.add(id); fail=true; if(e?.code==='revoked'||e?.code==='invalid_argument'){ col=null; break } }
  }
  pushing=false; stuck=fail; status(); if(dirty.size&&col) pushT=setTimeout(push,fail?15000:300);
}
function status(){
  $('status').textContent=!Object.keys(items).length?'':col&&confirmed&&!stuck?(dirty.size||pushing?'Saving…':'Saved'):localOK?'Saved on this device':'Not saved yet';
}
function merge(snap){
  let cur=false, any=false;
  for(const d of snap.docs){ const r=d.data(); if(!r||!okId(d.id)) continue; if(!d.metadata?.hasPendingWrites) remote[d.id]=r.updated;
    if(items[d.id]&&items[d.id].updated>=r.updated) continue;
    let data=null; try{ data=r.deleted?null:cleanItem(r.kind,JSON.parse(r.json),d.id) }catch{ continue }
    const it={kind:r.kind,updated:r.updated,...(r.deleted?{deleted:true}:{data})}; if(!valid(it)) continue;
    items[d.id]=it; any=true; if(song&&d.id===song.id) cur=true;
  }
  if(!snap.metadata.fromCache){ confirmed=true; for(const id in items) if(!(remote[id]>=items[id].updated)) dirty.add(id); if(dirty.size) push(); sendAudio(); tidyAudio() }
  if(any){ keep();
    if(cur){ if(items[song.id].deleted) openLatest(); else { song=clone(items[song.id].data); undo=[]; redo=[]; prefs.sec=okSec(prefs.sec); if(!E) useTuning() } }
    else if(song?.draft&&song.fresh) openLatest();
    if(!song) return status();
    if(!document.querySelector('dialog[open]')&&!drag&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) render();
    refreshRecs();
  }
  status();
}
(async()=>{ try{
  const [db,user]=await Promise.all([window.claude?.use('db'),window.claude?.use('user')]); const id=await user?.id(); if(!db||!id) return;
  audioAt=rid=>db.collection('data/users/'+id+'/audio/'+rid); col=db.collection('data/users/'+id); col.onSnapshot(merge,()=>{ col=null; status() });
}catch{ col=null } status() })();

// ---- The open song ----
let song, undo=[], redo=[], E=null, drag=null;
const newSec=(name,chords=[])=>({id:uid(),name,key:null,repeat:1,note:'',chords});
const mk=(root,type='maj',bass='')=>{ const c={root,type,bass,custom:''}; return {id:uid(),...c,...bestShape(c)} };
const blank=()=>({id:uid(),title:'',key:{...C0},tempo:84,sections:[newSec('Verse')],draft:true});
// What a first-time visitor opens: a small original song with themes, moves, a walking bass and a bridge in the relative minor
function starter(){ const s=blank(), F={G:['G','maj','320003','21...3'],Em:['E','m','022000','.23...'],C:['C','maj','x32010','.32.1.'],D:['D','maj','xx0232','...132'],Am:['A','m','x02210','..231.'],GB:['G','maj','x20003','.1...3','B'],B7:['B','7','x21202','.213.4']};
  const mv=(...d)=>d.map(x=>({d:x?{[x[0]]:x[1]}:{},g:x&&x[1]>0?{[x[0]]:x[2]}:{},at:'',t:''})), c=(k,m,b)=>{ const [root,type,f,g,bass='']=F[k]; return {id:uid(),root,type,bass,custom:'',frets:[...f].map(x=>x==='x'?-1:+x),fingers:[...g].map(x=>x==='.'?'':x),...(m?{moves:m}:{}),...(b?{beats:b}:{})} };
  const hi=()=>mv([4,3,'4'],null), sus=()=>mv([5,3,'4'],null), A=()=>[c('G'),c('Em'),c('C',hi()),c('D',sus())], B=()=>[c('G'),c('Em'),c('Am',hi()),c('D')], t={id:uid(),name:'Verse theme',c:0,versions:[]}, v1=newVer(t,A()), v2=newVer(t,B()), run=(cs,v)=>{ const n=uid(); cs.forEach(x=>x.th={i:n,t:t.id,v:v.id}); return cs };
  const sect=(name,note,cs,more)=>({...newSec(name,cs),note,...more});
  return Object.assign(s,{title:'Porch Light (example)',key:{root:'G',mode:'major'},fresh:true,example:true,themes:[t],note:'An example song to explore. Change anything you like.',sections:[
    sect('Verse','Two versions of one theme. The second trades C for Am.',[...run(A(),v1),...run(B(),v2)]),
    sect('Chorus','The bass walks down: C, B, A.',[c('C'),c('GB'),c('Am'),c('D',sus()),c('C'),c('GB'),c('Am',null,2),c('D',null,2),c('G')],{repeat:2}),
    sect('Bridge','Moves to E minor, the relative minor of G.',[c('Em'),c('B7'),c('C',hi()),c('D')],{key:{root:'E',mode:'minor'}}),
    sect('Closing','The verse theme again, coming to rest on G.',[...run(A(),v1),c('G')])]}) }

const okSec=n=>Math.max(0,Math.min(Math.floor(+n)||0,song.sections.length-1));
function openSong(s){ if(song&&s.id!==song.id) $('toast').hidden=true; song=clone(s); undo=[]; redo=[]; prefs.cur=song.id; prefs.sec=0; useTuning(); savePrefs() }
function openLatest(){ const l=list('song'); openSong(l.length?l[0]:starter()) }
function boot(){ const s=items[prefs.cur]; const sec=prefs.sec; if(s&&!s.deleted&&s.kind==='song'){ openSong(s.data); prefs.sec=okSec(sec) } else openLatest() }
const store=()=>{ delete song.draft; delete song.fresh; put('song',clone(song)) };
function mark(){ undo.push(JSON.stringify(song)); if(undo.length>80) undo.shift(); redo=[] }
// opt.quiet: no theme message; opt.label: label for any new theme versions this change makes
function commit(fn,opt={}){ $('toast').hidden=true; mark(); fn(); const v=syncThemes(opt.label||''); store(); render(); if(v&&!opt.quiet) setTimeout(()=>tellVersion(v),0) }

// ---- Themes: song > section > theme > chord. A chord in a theme carries th = {i: this place, t: theme, v: version} ----
// A theme's color is its hue; a version's look is its pattern. Six hues, then their dark versions, each with a contrast color for patterns
const HUES=[['#C9D690','#727A4E'],['#D690CC','#7A4E74'],['#D6AF90','#7A624E'],['#90D6D1','#4E7A77'],['#9E90D6','#574E7A'],['#90D691','#4E7A4F']];
const TC=[...HUES.map(([a,m])=>({bg:a,fg:m,ink:'#111c2b'})),...HUES.map(([a,m])=>({bg:m,fg:a,ink:'#fff'}))];
// Patterns for versions 2 to 11, as [tile width, path, line width (0 = filled)], 22 high. Version 1 is solid
const PATS=(()=>{ const up=(w,x=[-2,-1,0,1])=>x.map(k=>`M${k*w-2} 24L${k*w+24} -2`).join(''), dn=(w,x=[-2,-1,0,1])=>x.map(k=>`M${k*w-2} -2L${k*w+24} 24`).join('');
  return [[20,up(20),3.2],[14,'M2.8 11A4.2 4.2 0 1 0 11.2 11A4.2 4.2 0 1 0 2.8 11Z',0],[20,'M-1 11H21',5],[18,'M3 -2L13 11L3 24',2.8],[24,'M-6 11Q0 1 6 11T18 11T30 11',3],[20,dn(20),3.2],[12,'M6 -1V23',2.8],[16,'M8 4.5L14 11L8 17.5L2 11Z',0],[18,'M15 -2L5 11L15 24',2.8],[16,up(16,[-2,-1,0,1,2])+dn(16,[-2,-1,0,1,2]),1.8]] })();
const patCache={}, patUrl=(c,p)=>patCache[c.bg+p]??=(([w,d,l])=>`url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="22" viewBox="0 0 ${w} 22"><path d="${d}" ${l?`fill="none" stroke="${c.fg}" stroke-width="${l}"`:`fill="${c.fg}"`}/></svg>`)}')`)(PATS[p]);
// The look of version n of a theme; without n, the theme itself
const look=(t,n=1)=>({...TC[t.c%TC.length],p:(n-1)%(PATS.length+1)-1});
// A band's own style; a small chip keeps its lettering on solid color with the pattern at the end
const TS=(c,chip)=>`color:${c.ink};background:${c.p<0?c.bg:chip?`linear-gradient(${c.bg},${c.bg}) 0 0/calc(100% - 26px) 100% no-repeat,${patUrl(c,c.p)} 100% 0/auto 100% repeat-x ${c.bg};padding-right:34px`:`${patUrl(c,c.p)} 0 0/auto 100% repeat-x ${c.bg}`}`;
const onBand=(c,html)=>html&&c.p>=0?`<em class="pt" style="background:${c.bg}">${html}</em>`:html;
const snap=cs=>cs.map(c=>{ const {id,key,th,...x}=clone(c); if(!x.moves?.length) delete x.moves; return x });
const sigOf=cs=>JSON.stringify(cs.map(c=>[pc(c.root),c.type,c.bass?pc(c.bass):-1,c.custom||'',c.frets,c.fingers,c.beats||0,(c.moves||[]).map(m=>[Object.entries(m.d).map(([k,v])=>k+':'+v).sort().join(),Object.entries(m.g).filter(([,v])=>v).map(([k,v])=>k+':'+v).sort().join(),m.at||'',m.t||''])]));
const runs=()=>song.sections.flatMap(s=>{ const out=[]; s.chords.forEach((c,k)=>{ if(!c.th) return; const l=out.at(-1); if(l&&l.i===c.th.i&&l.a+l.cs.length===k) l.cs.push(c); else out.push({...c.th,s,a:k,cs:[c]}) }); return out });
const themeOf=id=>song.themes?.find(t=>t.id===id), verOf=(t,v)=>themeOf(t)?.versions.find(x=>x.id===v), runOf=i=>runs().find(x=>x.i===i);
const verName=(t,v)=>`${t.name||'Theme'} v${v.n}`;
const newVer=(t,cs,label='')=>{ const v={id:uid(),n:Math.max(0,...t.versions.map(x=>x.n))+1,label,chords:snap(cs)}; t.versions.push(v); return v };
// After every change: keep each place in one piece, and give changed places their own version
function syncThemes(label){
  const seen=new Set(); let out=null;
  for(const x of runs()){ if(seen.has(x.i)||!verOf(x.t,x.v)) x.cs.forEach(c=>delete c.th); else seen.add(x.i) }
  const all=runs();
  for(const t of song.themes||[]) for(const v of [...t.versions]){
    const base=sigOf(v.chords), here=all.filter(x=>x.v===v.id), same=here.filter(x=>sigOf(x.cs)===base), groups=new Map();
    for(const x of here) if(!same.includes(x)){ const g=sigOf(x.cs); groups.set(g,[...(groups.get(g)||[]),x]) }
    let keepFree=!same.length;
    for(const [g,xs] of groups){
      if(keepFree&&!t.versions.some(y=>y!==v&&sigOf(y.chords)===g)){ v.chords=snap(xs[0].cs); keepFree=false; continue }
      const old=t.versions.find(y=>y!==v&&sigOf(y.chords)===g), nv=old||newVer(t,xs[0].cs,label);
      xs.forEach(x=>x.cs.forEach(c=>c.th.v=nv.id)); out={t,v:nv,from:v,i:xs[0].i,others:same.length,old:!!old};
    }
  }
  return out;
}
function tellVersion({t,v,from,i,others,old}){
  if(old) return toast(`This now matches ${verName(t,v)}.`);
  toast(`Saved as ${verName(t,v)}.`,...(others?[`Change all of v${from.n} instead`,()=>changeAll(i,from.id)]:[]));
}
// Put one place's chords everywhere a version (or, with no version, the whole theme) appears
function changeAll(i,vid){ const src=runOf(i); if(!src) return; const t=themeOf(src.t), cs=snap(src.cs), was=src.v; let n=0;
  commit(()=>{ const v=t.versions.find(x=>x.id===(vid||src.v)); for(const x of runs().filter(x=>x.t===t.id&&(!vid||x.v===vid||x.i===i)).reverse()){ n++; place(x,cs,v.id) } v.chords=clone(cs); if(vid&&was!==vid&&!runs().some(x=>x.v===was)) t.versions=t.versions.filter(x=>x.id!==was) },{quiet:1});
  toast(`${verName(t,verOf(t.id,vid||was))} changed in ${n} places.`,'Undo',acts.undo) }
function place(x,cs,vid){ const keys=x.cs.map(c=>c.key); x.s.chords.splice(x.a,x.cs.length,...clone(cs).map((c,k)=>({...c,id:uid(),...(keys[k]?{key:keys[k]}:{}),th:{i:x.i,t:x.t,v:vid}}))) }
const freshPlaces=cs=>{ const m={}; cs.forEach(c=>{ if(c.th) c.th={...c.th,i:m[c.th.i]??=uid()} }) };
let pick=null;
function pickStart(i){ pick={s:sec().id,a:i}; render() }
function pickEnd(i){ const a=Math.min(pick.a,i), z=Math.max(pick.a,i); pick=null; render(); nameTheme(a,z) }
function nameTheme(a,z){ const cs=sec().chords.slice(a,z+1), l=song.themes||[], next=String.fromCharCode(65+l.length%26)+' theme';
  sheet(`<div class="stack"><div class="row"><h2 class="grow">Make a theme</h2><button data-act="shut">Cancel</button></div><p>${cs.map(c=>esc(chordName(c))).join('  ')}</p>
  ${l.length?`<div class="dupbox"><h3>A version of a theme you have</h3><div class="row">${l.map(t=>`<button data-act="thadd" data-t="${esc(t.id)}" data-a="${a}" data-z="${z}" style="${TS(look(t),1)}">${esc(t.name)}</button>`).join('')}</div></div>`:''}
  <div class="dupbox"><h3>${l.length?'Or a new theme':'Name it'}</h3><div class="row"><input id="thnew" value="${esc(next)}" aria-label="Theme name" autocomplete="off" style="flex:1"><button class="pri" data-act="thadd" data-a="${a}" data-z="${z}">Save theme</button></div></div></div>`) }
function addTheme(a,z,tid,name){ let t,v; const cs=sec().chords.slice(a,z+1), g=sigOf(cs);
  commit(()=>{ song.themes??=[]; t=themeOf(tid); if(!t){ const used=song.themes.map(x=>x.c); t={id:uid(),name:name||'Theme',c:(k=>k<0?used.length%TC.length:k)(TC.findIndex((_,k)=>!used.includes(k))),versions:[]}; song.themes.push(t) }
    v=t.versions.find(x=>sigOf(x.chords)===g)||newVer(t,cs); const i=uid(); cs.forEach(c=>c.th={i,t:t.id,v:v.id}) },{quiet:1});
  const more=matches(g,cs.length); toast(`Marked as ${verName(t,v)}.${more.length?` The same chords are in ${more.length} other place${more.length>1?'s':''}.`:''}`,...(more.length?[more.length>1?'Mark those too':'Mark that too',()=>commit(()=>{ for(const [s,k] of matches(g,cs.length)){ const i=uid(); s.chords.slice(k,k+cs.length).forEach(c=>c.th={i,t:t.id,v:v.id}) } },{quiet:1})]:[])) }
function matches(g,n){ const out=[]; for(const s of song.sections) for(let k=0;k+n<=s.chords.length;k++){ const w=s.chords.slice(k,k+n); if(!w.some(c=>c.th)&&sigOf(w)===g){ out.push([s,k]); k+=n-1 } } return out }
const units=cs=>{ const out=[]; cs.forEach(c=>{ const l=out.at(-1); if(l&&c.th&&l[0].th?.i===c.th.i) l.push(c); else out.push([c]) }); return out };
const places=vid=>{ const m=new Map(); runs().filter(x=>x.v===vid).forEach(x=>m.set(x.s.name||'Untitled',(m.get(x.s.name||'Untitled')||0)+1)); return [...m].map(([n,k])=>n+(k>1?` ×${k}`:'')).join(', ') };
let thHere=null;
function verRow(t,v,run){ const on=run?.v===v.id, used=places(v.id); return `<div class="take"><div class="row"><b class="vn" style="${TS(look(t,v.n),1)}">v${v.n}</b><input data-vl="${esc(v.id)}" data-t="${esc(t.id)}" id="vl-${v.id}" value="${esc(v.label)}" placeholder="Describe this version" aria-label="Description of version ${v.n}" autocomplete="off"></div>
  <p>${v.chords.map(c=>esc(chordName(c))).join('  ')}${v.chords.some(c=>c.moves)?' <span class="sm">(with moves)</span>':''}</p><p class="sm">${used?'In '+esc(used):'Not in the song right now'}</p>
  <div class="row"><button data-act="verplay" data-t="${esc(t.id)}" data-v="${esc(v.id)}">Play</button><button data-act="verins" data-t="${esc(t.id)}" data-v="${esc(v.id)}">Add to end of ${esc(sec().name)||'section'}</button>${run&&!on?`<button data-act="verswap" data-v="${esc(v.id)}">Use here</button>`:''}${on?'<span class="rn">Used here</span>':''}${used?'':`<button class="warn" data-act="verdel" data-t="${esc(t.id)}" data-v="${esc(v.id)}">Delete</button>`}</div></div>` }
function themeSheet(i){ const x=runOf(i); if(!x) return; thHere=i; const t=themeOf(x.t), v=verOf(x.t,x.v), n=runs().filter(y=>y.t===t.id).length, us=units(x.s.chords), k=us.findIndex(u=>u[0].th?.i===i);
  sheet(`<div class="stack"><div class="row"><h2 class="grow">${esc(verName(t,v))}</h2><button data-act="shut">Close</button></div><label class="f">Theme name<input data-thn="${esc(t.id)}" id="thn" value="${esc(t.name)}" autocomplete="off"></label>
  <div class="row"><button data-act="thplay">Play</button><button class="rose" data-act="thdup">Duplicate</button><button data-act="thmove" data-d="-1" ${k>0?'':'disabled'}>Move earlier</button><button data-act="thmove" data-d="1" ${k<us.length-1?'':'disabled'}>Move later</button></div>
  <h3>Versions</h3>${t.versions.map(y=>verRow(t,y,x)).join('')}
  <div class="row">${n>1?`<button data-act="thall">Make all ${n} places match this one</button>`:''}<button data-act="thsave">Save to my progressions</button><button data-act="thun">Remove the label</button><button class="warn" data-act="thdel">Remove these chords</button></div></div>`) }
function themesSheet(){ thHere=null; const l=song.themes||[];
  sheet(`<div class="stack"><div class="row"><h2 class="grow">Themes</h2><button data-act="shut">Close</button></div>${l.length?l.map(t=>`<div class="dupbox"><div class="row"><input data-thn="${esc(t.id)}" id="thn-${esc(t.id)}" value="${esc(t.name)}" aria-label="Theme name" autocomplete="off" style="flex:1;font-weight:700"><button class="warn" data-act="thkill" data-t="${esc(t.id)}">Delete theme</button></div>${t.versions.map(v=>verRow(t,v)).join('')}</div>`).join(''):'<p>A theme is a short idea that comes back in a song. Hold a chord tile, tap <b>Start a theme</b>, then tap the last chord in it.</p>'}</div>`) }
const reSheet=()=>thHere?themeSheet(thHere):themesSheet();
const band=(s,k)=>{ const c=s.chords[k], t=c?.th&&themeOf(c.th.t), v=t&&verOf(t.id,c.th.v); if(!v) return null; return {t,v,c:look(t,v.n),first:s.chords[k-1]?.th?.i!==c.th.i,last:s.chords[k+1]?.th?.i!==c.th.i,name:verName(t,v)} };
function step(from,to){ if(!from.length) return; $('toast').hidden=true; to.push(JSON.stringify(song)); song=JSON.parse(from.pop()); prefs.sec=okSec(prefs.sec); store(); render() }
const sec=()=>song.sections[prefs.sec];
const secKey=s=>s.key||song.key;
function keyAt(s,i){ let k=secKey(s); for(let j=0;j<=i&&j<s.chords.length;j++) if(s.chords[j].key) k=s.chords[j].key; return k }
const endKey=s=>keyAt(s,s.chords.length);
const kv=k=>k?String(k.root).replace(/[^A-G#b]/g,'')+' '+(k.mode==='minor'?'minor':'major'):'', vk=v=>{ if(!v) return null; const [root,mode]=v.split(' '); return {root,mode} };
const keyOpts=(sel,first)=>(first?`<option value="">${first}</option>`:'')+[['Major',MAJOR_KEYS,'major'],['Minor',MINOR_KEYS,'minor']].map(([l,ks,m])=>`<optgroup label="${l}">${ks.map(r=>`<option value="${r} ${m}" ${kv(sel)===r+' '+m?'selected':''}>${pretty(r)} ${m}</option>`).join('')}</optgroup>`).join('');
const same=(a,b)=>pc(a.root)===pc(b.root)&&a.type===b.type&&(a.bass?pc(a.bass):-1)===(b.bass?pc(b.bass):-1);
// Reuse the voicing already in this song for the same chord, else the standard shape
function voiced(c){ for(const s of [sec(),...song.sections]) for(const x of [...s.chords].reverse()) if(same(x,c)&&fits(x.frets,x)) return {id:uid(),root:c.root,type:c.type,bass:c.bass,custom:'',frets:[...x.frets],fingers:[...x.fingers]};
  return {id:uid(),root:c.root,type:c.type,bass:c.bass||'',custom:'',...bestShape(c)} }
const useTuning=()=>setTuning(E?E.tuning:song.tuning);
const tuneName=t=>!t?'Standard':t.id==='custom'?t.notes.map(m=>pretty(SHARP[m%12])).join(' '):t.name;
const strName=s=>{ const n=pretty(SHARP[TUNING[s]%12]); return s===5?n.toLowerCase():n };
const TECH={h:'Hammer-on',p:'Pull-off',s:'Slide'}, beats=()=>{ const m=meter(song.time), n=beatsOf(E.c,m), out=[]; for(let v=1;v<n+1;v+=m.d===4?.5:1){ const b=(v-1)%m.n+1; out.push([v,(n>m.n?`Bar ${Math.floor((v-1)/m.n)+1}, beat `:'Beat ')+Math.floor(b)+(b%1?' &amp;':'')]) } return out };
const names=(c,s)=>[c.frets,...(c.moves||[]).map(m=>stepFrets(c,m))].map(f=>noteNames(f,c)[s]);
// Small tab of only the strings that move: e 0 h3 p1 0
function moveTab(c){
  const mv=movers(c); if(!mv.length) return '';
  const rows=mv.map(s=>{ let p=c.frets[s]; return `<span><i>${strName(s)}</i> ${p<0?'x':p}${c.moves.map(m=>{ const f=stepFrets(c,m)[s], o=f===p?' –':` ${esc(m.t)}${f<0?'x':f}`; p=f; return o }).join('')}</span>` });
  if(mv.length===1) rows.push(`<span class="mn">${names(c,mv[0]).map(n=>pretty(n)||'x').join(' ')}</span>`);
  return `<div class="mv">${rows.join('')}</div>`;
}
const long=n=>n.length>4?' long':'';

// ---- Drawing the page ----
function render(){
  popClose();
  useTuning();
  document.querySelectorAll('#views button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===prefs.view));
  for(const v of ['compose','perform','library']) $(v).hidden=v!==prefs.view;
  if(document.activeElement!==$('title')) $('title').value=song.title;
  $('undo').disabled=!undo.length; $('redo').disabled=!redo.length; savePrefs(); status();
  ({compose,perform,library})[prefs.view]();
}
function recLabel(){ const n=recsOf(song.id).length; return n?`Recordings (${n})`:'Record' }
// ---- Welcome page: opens once for a new person, and later from Songs as How it works ----
const WPIC=(b,l)=>`<svg viewBox="0 0 104 72" aria-hidden="true">${b}</svg>`, WTILE=(x,y,w,h,b='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="var(--tile)"/>${b}`;
const WGRID=(x,y,d)=>`<path d="M${x} ${y}h40M${x} ${y+12}h40M${x} ${y+24}h40M${x} ${y+36}h40${[0,1,2,3,4,5].map(i=>`M${x+i*8} ${y}v36`).join('')}" stroke="var(--ink)" stroke-width="1" fill="none"/><path d="M${x-.5} ${y}h41" stroke="var(--ink)" stroke-width="3"/>${d.map(([a,b])=>`<circle cx="${x+a*8}" cy="${y+b*12-6}" r="4.6" fill="var(--head)"/>`).join('')}`;
const WTX=(x,y,t,z=17,f='var(--ink)',a='middle')=>`<text x="${x}" y="${y}" text-anchor="${a}" style="font:700 ${z}px/1 var(--disp)" fill="${f}">${t}</text>`;
const WPICS={
  chords:()=>WTILE(18,4,68,64,WGRID(32,20,[[1,3],[2,2],[4,1]])),
  arrange:()=>`${WTILE(4,16,28,40,WTX(18,42,'G'))}<rect x="38" y="16" width="28" height="40" rx="7" fill="none" stroke="var(--mid)" stroke-width="2" stroke-dasharray="4 3"/><g transform="rotate(6 86 30)">${WTILE(71,8,28,40,WTX(85,34,'C'))}</g><path d="M80 58q-14 10 -26 2m0 0l8-3m-8 3l5 6" stroke="var(--path)" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  moves:()=>WTILE(6,12,92,48,`<rect x="15" y="25" width="21" height="22" rx="5" fill="var(--head)"/>${WTX(25.5,42,'B',16,'#fff')}${WTX(49,42,'1',18)}<rect x="58" y="25" width="17" height="22" rx="5" fill="var(--acc)"/>${WTX(66.5,42,'3',18,'var(--on)')}${WTX(85,42,'1',18)}`),
  themes:()=>`<defs><pattern id="wst" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#C9D690"/><rect width="2.4" height="9" fill="#7f8c45"/></pattern></defs><rect x="4" y="6" width="96" height="13" rx="4" fill="#C9D690"/>${WTILE(4,21,46,13)}${WTILE(54,21,46,13)}<rect x="4" y="40" width="96" height="13" rx="4" fill="url(#wst)"/>${WTILE(4,55,46,13)}${WTILE(54,55,46,13)}`,
  sections:()=>`<rect x="12" y="4" width="80" height="20" rx="6" fill="var(--ink)"/>${WTX(22,19,'Verse',13,'var(--field)','start')}${WTX(22,42,'Chorus',13,'var(--ink)','start')}${WTX(22,64,'Bridge',13,'var(--ink)','start')}`,
  perform:()=>`<svg viewBox="0 0 300 84" aria-hidden="true">${[['G','I'],['Em','vi'],['C','IV'],['D','V']].map(([n,m],i)=>`<path d="M${6+i*74} 8v68" stroke="var(--ink)" stroke-width="3"/>${WTX(18+i*74,38,n,30,'var(--ink)','start')}${WTX(18+i*74,64,m,16,'var(--deep)','start')}`).join('')}<path d="M298 8v68" stroke="var(--ink)" stroke-width="3"/></svg>`,
  explore:()=>{ const P=(cx,i)=>[cx+34*Math.sin(i*Math.PI/6),42-34*Math.cos(i*Math.PI/6)], clock=(cx,on,f)=>`<circle cx="${cx}" cy="42" r="34" fill="none" stroke="var(--mid)" stroke-width="2"/><path d="M${on.map(i=>P(cx,i).map(n=>n.toFixed(1)).join(' ')).join('L')}Z" fill="${f}" fill-opacity=".3" stroke="${f}" stroke-width="4" stroke-linejoin="round"/>${[...Array(12).keys()].map(i=>{ const [x,y]=P(cx,i), o=on.includes(i); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${o?6.5:3}" fill="${o?f:'var(--mid)'}"/>` }).join('')}`; return `<svg viewBox="0 0 300 84" aria-hidden="true">${clock(78,[10,2,5],'var(--acc)')}<path d="M132 42h34m0 0l-9-7m9 7l-9 7" stroke="var(--path)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${clock(222,[3,7,10],'var(--path)')}</svg>` }};
function welcome(first){ const it=(k,h,t)=>`<li>${WPIC(WPICS[k]())}<div><h3>${h}</h3><p>${t}</p></div></li>`;
  sheet(`<div id="wel"><div class="wtop"><svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#22334b"/><path d="M150 212H512M150 256H512M150 300H512" stroke="#7891b3" stroke-width="10"/><path d="M364 142A158 158 0 1 0 364 370" stroke="#90aed6" stroke-width="66" stroke-linecap="round" fill="none"/><circle cx="384" cy="256" r="48" fill="#d69790"/></svg><div class="grow"><h2>${first?'Welcome to Chord Composer':'How it works'}</h2><p>Build a song from chords, shapes and ideas.</p></div>${first?'':'<button data-act="shut">Close</button>'}</div>
  <div class="wgrid"><section><h2>Compose</h2><ul>${it('chords','Chords','Tap a chord to add it. Tap its tile to change the chord, shape or length.')}${it('arrange','Arrange','Hold a tile, or pull the dots in its corner, and drag it where you want it.')}${it('moves','Moves','Mark the riffs, hammer-ons and added notes you play around a chord.')}${it('themes','Themes','Label a motif that comes back, and keep track of its variations.')}${it('sections','Sections','Give the verse, chorus and bridge their own chords.')}</ul></section>
  <div class="wcol"><section><h2>Perform</h2>${WPICS.perform()}<p>See the whole song’s structure on one page and play from it. Show chord names, shapes, frets or moves.</p></section><section><h2>Explore</h2>${WPICS.explore()}<p>Find what comes next. Look up chord shapes and progressions, find a key, or name a chord. Use the maps to see leading tones and hear moves into the next chord.</p></section></div></div>
  <div class="wbtn"><button class="pri" data-act="exsong">Open the example song</button><button data-act="newsong">Start ${first?'my own':'a new'} song</button>${first&&SOLO?'<button data-act="restorepick">Bring in my songs from a backup</button>':''}</div></div>`); $('sheet').scrollTop=0; $('sheet').focus?.() }
function hello(){ const e=$('hello'); e.hidden=!!SOLO||!song.example||!!prefs.hi; if(!e.hidden&&!e.innerHTML) e.innerHTML=`<div class="row"><h2 class="grow">New here? Start with this example song</h2><button data-act="hioff">Close</button></div><ol><li><b>Listen.</b> Tap Play to hear ${esc(song.sections[0].name)}. The small numbers on a tile are finger moves.</li><li><b>Change a chord.</b> Tap a tile to try another chord, shape or move. Press and hold it for more options.</li><li><b>Play along.</b> Perform shows the whole song on one page.</li><li><b>Look for ideas.</b> In Explore, open Maps and then Pitch clock, and choose Trace my song.</li></ol><div class="row"><button class="pri" data-act="newsong">Start my own song</button></div>` }
function compose(){ hello();
  $('recbtn').textContent=recLabel(); if(pick&&pick.s!==sec().id) pick=null; $('pickbar').hidden=!pick;
  const mt=meter(song.time), s=sec(), k=endKey(s);
  $('secs').innerHTML=song.sections.map((x,i)=>`<button data-act="sec" data-i="${i}" aria-pressed="${i===prefs.sec}">${esc(x.name)||'Untitled'}<span>${pretty(kv(secKey(x)))}${x.repeat>1?' ×'+x.repeat:''}</span></button>`).join('');
  $('songkey').innerHTML=keyOpts(song.key); $('time').innerHTML=METERS.map(t=>`<option ${t===(song.time||'4/4')?'selected':''}>${t}</option>`).join(''); $('tempo').value=song.tempo;
  const tn=song.tuning; $('tuning').innerHTML=TUNINGS.map(t=>`<option value="${esc(t.id)}" ${(tn?.id||'std')===t.id?'selected':''}>${t.name} (${t.sub})</option>`).join('')+(tn?.id==='custom'?`<option value="custom" selected>Custom (${tuneName(tn)})</option>`:'')+`<option value="edit">${tn?.id==='custom'?'Edit custom tuning…':'Custom tuning…'}</option>`;
  $('bar').innerHTML=`<input id="secname" aria-label="Section name" value="${esc(s.name)}" placeholder="Section name" autocomplete="off">
  <select id="seckey" aria-label="Section key">${keyOpts(s.key,'Song key')}</select>
  <select id="secrep" aria-label="Repeats">${[1,2,3,4,5,6,7,8].map(n=>`<option value="${n}" ${n===s.repeat?'selected':''}>Play ×${n}</option>`).join('')}</select>
  <button data-act="play" id="play" ${s.chords.length?'':'disabled'}>${playing?'Stop':'Play'}</button><button data-act="toprogs">Progressions</button><button data-act="notes" aria-pressed="${!!prefs.notes}">Comments${song.note||s.note?' ●':''}</button><button data-act="secmenu">Section…</button>`;
  $('compose').classList.toggle('noting',!!prefs.notes); $('notes').hidden=!prefs.notes;
  $('songnotel').textContent=`Comments on ${song.title||'this song'}`; $('secnotel').textContent=`Comments on ${s.name||'this section'}`;
  for(const [id,v] of [['songnote',song.note||''],['secnote',s.note||'']]) if($(id).value!==v) $(id).value=v;
  $('pal').innerHTML=DIATONIC[k.mode].split(' ').map(n=>{ const c=parseNumeral(n,k); return `<button data-act="quick" data-n="${n}" aria-label="Add ${chordName(c)}">${chordName(c)}<span>${romanShort(c,k)}</span></button>` }).join('')+`<button class="pri" data-act="new">Any chord</button>`;
  const slots=Math.max(16,Math.ceil((s.chords.length+1)/4)*4);
  $('grid').innerHTML=Array.from({length:slots},(_,i)=>{ const c=s.chords[i];
    if(!c) return `<div class="cell" style="order:${i}"><button class="slot" data-act="new" aria-label="Add a chord">${i===s.chords.length?'+':''}</button></div>`;
    const n=chordName(c), r=romanShort(c,keyAt(s,i));
    const rows=rowsOf(c), th=band(s,i); return `<div class="cell tile${th?' th':''}${pick?.a===i?' sel':''}${rows>5?' tall':rows>4?' mid':''}${movers(c).length?' mvd':''}" data-i="${i}" style="order:${i}" tabindex="0" role="button" aria-label="${esc(n)}, ${r}, chord ${i+1}. Edit">${th?`<button class="thb${th.c.p>=0?' str':''}${th.first?' first':i%4===0?' cont':''}${th.last?' last':i%4===3?' go':''}" style="${TS(th.c)}" data-act="thmenu" data-i="${esc(c.th.i)}" aria-label="${esc(th.name)}${th.first?'':', continued'}">${th.first?onBand(th.c,esc(th.name)+(th.v.label?` <span>${esc(th.v.label)}</span>`:'')):i%4===0?onBand(th.c,'<span>continued</span>'):''}</button>`:''}<div class="in"><div class="tx"><span class="nm${long(n)}">${esc(n)}</span><span class="rn">${r}</span>${beatsOf(c,mt)!==mt.n?`<span class="bt in2">${lenText(beatsOf(c,mt),mt)}</span>`:''}</div>${beatsOf(c,mt)!==mt.n?`<span class="bt">${lenText(beatsOf(c,mt),mt)}</span>`:''}${diagram(c)}${moveTab(c)}${c.key?`<span class="kc">Key: ${pretty(kv(c.key))}</span>`:''}</div><i class="grip"></i></div>` }).join('');
}
// Shapes per section: a section's own button wins over the Shapes button at the top, and always brings its moves along
// Each section can show shapes ('s'), frets ('f') or neither ('n'); older saves hold true or false
const allView=()=>prefs.shapes?'s':prefs.pf?'f':'n', viewOf=s=>{ const v=prefs.sv?.[s.id]; return v===true?'s':v===false?(prefs.pf?'f':'n'):v??allView() };
const shapesOn=s=>viewOf(s)==='s', movesOn=s=>prefs.pm!==false||[true,'s'].includes(prefs.sv?.[s.id]);
const popAttr=(s,i)=>`data-act="pop" data-s="${esc(s.id)}" data-i="${i}" role="button" tabindex="0" aria-label="${esc(chordName(s.chords[i]))}, show shape"`;
let popKey=''; const popClose=()=>{ $('ppop').hidden=true; document.querySelectorAll('.popped').forEach(e=>e.classList.remove('popped')); popKey='' };
function popShape(el,sid,i){ const key=sid+'.'+i, was=popKey; popClose(); if(was===key) return; const s=song.sections.find(x=>x.id===sid), c=s?.chords[i]; if(!c) return;
  const m=$('ppop'), n=chordName(c); m.innerHTML=`<div class="row"><b class="nm${long(n)}">${esc(n)}</b><span class="rn grow">${romanShort(c,keyAt(s,i))}</span></div>${diagram(c)}${moveTab(c)}<button data-act="pophear" data-s="${esc(sid)}" data-i="${i}">Listen</button>`; m.hidden=false; popKey=key; el.classList.add('popped');
  const b=(el.querySelector('b')||el).getBoundingClientRect(), w=m.offsetWidth, h=m.offsetHeight, below=innerHeight-b.bottom-12, top=below>=h?b.bottom+8:b.top>=h+12?b.top-h-8:Math.max(8,innerHeight-h-8);
  // with no room above or below, sit beside the name so it stays visible
  const side=below<h&&b.top<h+12, x=side?(b.right+w+16<innerWidth?b.right+12:b.left-w-12):b.left-12;
  m.style.left=Math.max(8,Math.min(innerWidth-w-8,x))+'px'; m.style.top=top+'px' }
addEventListener('pointerdown',e=>{ if(popKey&&!e.target.closest?.('#ppop,[data-act=pop]')) popClose() },true);
$('perform').addEventListener('scroll',()=>{ if(popKey) popClose() },{passive:true}); addEventListener('resize',()=>popClose());
document.addEventListener('keydown',e=>{ if(e.key==='Escape') popClose(); const t=e.target.closest?.('[data-act=pop]'); if(t&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); t.click() } });
// Fingering as text, with each move's new fret stacked under the string that moves, first at the top
function fretText(c,mv){ const wide=Math.max(...c.frets)>9, w=wide?2:1, x=f=>f<0?'x':f, ms=mv?movers(c):[]; let was=c.frets, say='';
  const rows=ms.length?c.moves.map((m,r)=>{ const now=stepFrets(c,m), ch=ms.filter(s=>now[s]!==was[s]), on=(ch.length?ch:ms).sort((a,b)=>a-b); was=now; say+=`, then ${on.map(s=>x(now[s])).join(' and ')}`; return on.map(s=>`<i style="grid-area:${r+2}/${s*w+1}"><u>${x(now[s])}</u></i>`).join('') }).join(''):'';
  return `<span class="frt${wide?' wide':''}${ms.length>1?' two':''}" role="img" aria-label="Fingering ${shapeText(c.frets)}${say}">${c.frets.map((f,s)=>`<s style="grid-area:1/${s*w+1}">${x(f)}</s>${wide&&s<5?`<s style="grid-area:1/${s*2+2}">-</s>`:''}`).join('')}${rows}</span>` }
function pChord(c,s,i){ return `${prefs.num?`<span class="rn">${romanShort(c,keyAt(s,i))}</span>`:''}${c.key?`<span class="kc">Key: ${pretty(kv(c.key))}</span>`:''}${shapesOn(s)?`<div class="pbox">${diagram(c,movesOn(s)?{}:{rings:[]})}</div>`:viewOf(s)==='f'?fretText(c,movesOn(s)):''}${movesOn(s)&&viewOf(s)!=='f'?moveTab(c):''}` }
const none='<div class="chs"><p class="sm">No chords yet</p></div>';
const pBand=(s,i,cont)=>{ if(prefs.pt===false||!s.chords.some(c=>c.th)) return ''; const b=band(s,i); return `<span class="thp${b?.c.p>=0?' str':''}${b?.last&&!cont?' last':''}" ${b?`style="${TS(b.c)}"`:''}>${b&&b.first&&!cont?onBand(b.c,esc(b.name)):''}</span>` };
function plain(s){ const mt=meter(song.time); return s.chords.length?`<div class="chs">${s.chords.map((c,i)=>{ const n=chordName(c),b=beatsOf(c,mt); return `<div ${popAttr(s,i)}>${pBand(s,i)}<b class="${n.length>5?'long':''}">${esc(n)}</b>${b!==mt.n?`<span class="bt">${lenText(b,mt)}</span>`:''}${pChord(c,s,i)}</div>` }).join('')}</div>`:none }
// Chord chart: four bars to a line, chords sized by their beats, slashes counting beats where chords share a bar
function barred(s){ if(!s.chords.length) return none; const mt=meter(song.time), {bars,left}=toBars(s.chords,mt);
  return `<div class="bars${s.repeat>1?' rpt':''}${shapesOn(s)?' shp':''}">${bars.map((b,bi)=>{ const split=b.length>1||(bi===bars.length-1&&left>0);
    return `<div class="bar n${Math.min(b.length,4)}${bi===bars.length-1?' end':''}">${b.map(x=>`<div class="sg" ${popAttr(s,x.i)} style="flex:${x.n} 1 0">${pBand(s,x.i,x.cont)}<b class="${chordName(x.c).length>5?'long':''}${x.cont?' cont':''}">${esc(chordName(x.c))}</b>${split?`<span class="sl" aria-label="${lenText(x.n,mt)}">${'/ '.repeat(Math.max(1,Math.floor(x.n)))}</span>`:''}${x.cont?'':pChord(x.c,s,x.i)}</div>`).join('')}${bi===bars.length-1&&left>0?`<div style="flex:${left} 1 0"></div>`:''}</div>` }).join('')}</div>` }
// Redrawing keeps the first chord in view where it was, so turning shapes or frets on doesn't lose your place
function perform(){ const box=$('perform'), bar=box.querySelector('.ctl'), edge=bar&&box.scrollTop>0&&box.offsetParent!==null?bar.getBoundingClientRect().bottom:null;
  const seen=edge!=null&&[...box.querySelectorAll('[data-act=pop]')].find(e=>e.getBoundingClientRect().bottom>edge+12), hold=seen&&{s:seen.dataset.s,i:seen.dataset.i,y:seen.getBoundingClientRect().top};
  drawPerform();
  if(hold){ const e=[...box.querySelectorAll('[data-act=pop]')].find(e=>e.dataset.s===hold.s&&e.dataset.i===hold.i); if(e) box.scrollTop+=e.getBoundingClientRect().top-hold.y } }
function drawPerform(){
  $('perform').style.setProperty('--z',prefs.z+'px');
  const t=(on,act,l)=>`<button data-act="${act}" aria-pressed="${on}">${l}</button>`;
  $('perform').innerHTML=`<div class="ctl"><b class="grow">${pretty(kv(song.key))}, ${esc(song.time||'4/4')}, ${esc(song.tempo)} bpm${song.tuning?', '+esc(tuneName(song.tuning)):''}</b>${t(prefs.num,'pnum','Numerals')}${t(prefs.shapes,'pshapes','Shapes')}${t(!prefs.shapes&&!!prefs.pf,'pfrets','Frets')}${t(prefs.pm!==false,'pmoves','Moves')}${t(prefs.bars!==false,'pbars','Bar lines')}${t(prefs.pn!==false,'pnotes','Comments')}${song.themes?.length?t(prefs.pt!==false,'pthemes','Themes'):''}<button data-act="z" data-d="-6" aria-label="Smaller text">A−</button><button data-act="z" data-d="6" aria-label="Larger text">A+</button><button data-act="recs">${recLabel()}</button></div>${prefs.pn!==false&&song.note?`<p class="pnote top1">${esc(song.note)}</p>`:''}`+
  song.sections.map(s=>`<section class="ps"><div><div class="psh"><h2>${esc(s.name)||'Untitled'}</h2>${s.chords.length?[['s','Shapes'],['f','Frets']].map(([v,l])=>`<button data-act="secview" data-v="${v}" data-id="${esc(s.id)}" aria-pressed="${viewOf(s)===v}" aria-label="${l} for ${esc(s.name)||'this section'}">${l}</button>`).join(''):''}</div>${s.key&&kv(s.key)!==kv(song.key)?`<span class="kc">Key: ${pretty(kv(s.key))}</span><br>`:''}${s.repeat>1?`<span class="rep">×${s.repeat}</span>`:''}</div>${prefs.bars===false?plain(s):barred(s)}${prefs.pn!==false&&s.note?`<p class="pnote">${esc(s.note)}</p>`:''}</section>`).join('');
}
const chips=(arr,cur,act)=>arr.map(([v,l])=>`<button data-act="${act}" data-v="${v}" aria-pressed="${v===cur}">${l}</button>`).join('');
const typeOpts=cur=>TYPES.map(t=>`<option value="${esc(t.id)}" ${t.id===cur?'selected':''}>${t.label}</option>`).join('');
let libShapes=[], pb={name:'',num:'',mode:null};
function library(){
  document.querySelectorAll('#libtabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===prefs.lib));
  if(prefs.lib==='mine'){
    const v=list('voicing');
    $('lib').innerHTML=`<div class="row"><p class="grow">Voicings you save from the chord editor.</p><button class="pri" data-act="newvoice">New voicing</button></div>`+(v.length?`<div class="cards">${v.map(c=>{const n=chordName(c);return `<button class="card" data-act="openvoice" data-id="${esc(c.id)}"><span class="nm${long(n)}">${esc(n)}</span><span class="sm">${esc(c.label)||'&nbsp;'}${c.tuning?' '+esc(tuneName(c.tuning)):''}</span>${inTuning(c.tuning,()=>diagram(c))}</button>`}).join('')}</div>`:`<p class="empty">Nothing here yet. Open any chord tile, change its shape, and the new voicing is saved here when you press Done.</p>`);
  } else if(prefs.lib==='shapes'){
    const c={root:prefs.lr,type:prefs.lt,bass:''}; libShapes=shapesFor(c);
    $('lib').innerHTML=`<div class="chips">${chips(ROOTS.filter(r=>!['D#','G#','A#','Gb'].includes(r)).map(r=>[r,pretty(r)]),prefs.lr,'lroot')}</div><div class="row"><select id="ltype" aria-label="Chord type">${typeOpts(prefs.lt)}</select><h2>${chordName(c)}</h2><span class="rn">${romanShort(c,song.key)} in ${pretty(kv(song.key))}</span><span class="sm">${esc(tuneName(song.tuning))} tuning</span></div>
    <div class="cards">${libShapes.map((s,i)=>`<button class="card" data-act="libshape" data-i="${i}" aria-label="Use shape ${i+1}">${diagram({...c,...s})}</button>`).join('')}</div>`;
  } else if(prefs.lib==='maps'){ mapsPage();
  } else if(prefs.lib==='key'){ keyPage();
  } else if(prefs.lib==='find'){ finder(); drawFind();
  } else {
    const k=endKey(sec()), mode=pb.mode||k.mode;
    const mine=list('prog'), shown=PROGS.filter(p=>(!pf.st||STYLES[pf.st].test(p.tag))&&(!pf.mode||p.mode===pf.mode)).sort((a,b)=>(a.mode!==k.mode)-(b.mode!==k.mode));
    $('lib').innerHTML=(pb.open?`<div class="build"><div class="row"><h2 class="grow">Write a progression</h2><button data-act="pbopen">Close</button></div><div class="g"><label class="f">Name<input id="pbname" value="${esc(pb.name)}" autocomplete="off"></label><label class="f">Numerals<input id="pbnum" value="${esc(pb.num)}" placeholder="ii7 V7 Imaj7" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><label class="f">Mode<select id="pbmode"><option value="major">Major</option><option value="minor" ${mode==='minor'?'selected':''}>Minor</option></select></label></div>
    <div class="chips">${(DIATONIC[mode]+(mode==='major'?' bVII iv V7/V V7':' V7 iiø7')).split(' ').map(n=>`<button data-act="pbadd" data-v="${n}">${pretty(n)}</button>`).join('')}<button data-act="pbback" aria-label="Remove last numeral">Remove last</button></div>
    <div class="row"><p class="grow" id="pbprev"></p><button class="pri" data-act="pbsave">Save progression</button></div><p class="sm">Upper case is major, lower case is minor. V/3 puts the chord’s third in the bass, and V7/V is a secondary dominant.</p></div>`:`<div class="row"><p class="grow">Shown in ${pretty(kv(k))}, your key in ${esc(sec().name)||'this section'}.</p><button class="pri" data-act="pbopen">Write a progression</button></div>`)+
    (mine.length?`<h2>My progressions</h2><div class="progs">${mine.map(p=>progCard(p,k,1)).join('')}</div>`:'')+`<h2>Common progressions</h2><div class="row"><div class="chips">${chips([['','All styles'],...Object.keys(STYLES).map(x=>[x,x])],pf.st,'pfst')}</div><div class="chips">${chips([['','Major and minor'],['major','Major'],['minor','Minor']],pf.mode,'pfmode')}</div></div><div class="progs">${shown.map(p=>progCard(p,k)).join('')||'<p>None match both filters.</p>'}</div>`;
    if(pb.open)
    preview();
  }
}
// ---- Chord finder: fingering in, likely names out ----
let F={text:'x32010',frets:[-1,3,2,0,1,0],pick:0,base:1};
function finder(){
  $('lib').innerHTML=`<div class="find"><div class="fl"><div id="fdg"></div><div class="row"><button data-act="fwin" data-d="-1">Frets ↑</button><button data-act="fwin" data-d="1">Frets ↓</button><select id="fbase" aria-label="First fret shown">${Array.from({length:NECK-4},(_,i)=>`<option value="${i+1}" ${F.base===i+1?'selected':''}>Fret ${i+1}</option>`).join('')}</select><button data-act="fclear">Clear</button></div></div>
  <div class="fr"><label class="f">Fingering, low string to high<input id="ftext" value="${esc(F.text)}" placeholder="x32010" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><p class="sm">Use x for a string you don’t play and 0 for open. For frets 10 and up, add dashes: x-10-12-12-11-10. You can also tap the fretboard.</p><div id="fout"></div></div></div>`;
}
const fChord=()=>{ const n=nameShape(F.frets,endKey(sec())); return {all:n,c:n[Math.min(F.pick,n.length-1)]} };
function drawFind(){ if($('fbase')) $('fbase').value=F.base;
  const ok=!!F.frets, fr=F.frets||[-1,-1,-1,-1,-1,-1], k=endKey(sec()), {all,c}=ok?fChord():{all:[]}, any=c||{root:k.root,type:'maj',bass:''}, fg=autoFinger(fr)||['','','','','',''];
  $('fdg').innerHTML=diagram({...any,frets:fr,fingers:fg},{base:F.base,rows:5,frets:1,open:!!song.tuning,attr:'id="fsvg"',label:'Fretboard. Tap a string and fret'});
  $('fout').innerHTML=!ok?'<p>Keep going: one character for each of the six strings.</p>':!c?`<p>${fr.filter(f=>f>=0).length<2?'Add at least two notes to name a chord.':'These notes don’t match a chord this app knows.'}</p>`:
  `<div class="fname">${chordName(c)}</div><p class="flong">${longName(c)}${c.note?', '+c.note:''}</p><div class="row" style="margin:12px 0"><span class="rn">${romanShort(c,k)}</span><span>in ${pretty(kv(k))}</span></div><p>Notes: <b>${noteNames(fr,c).filter(Boolean).map(pretty).join(' ')}</b></p>
  ${all.length>1?`<h3>Could also be</h3><div class="chips">${all.map((d,i)=>c===d?'':`<button data-act="fpick" data-i="${i}">${chordName(d)}${d.note?' '+d.note:''}</button>`).join('')}</div>`:''}
  <div class="row" style="margin-top:18px"><button data-act="flisten">Listen</button><button data-act="fedit">Open in editor</button><button data-act="fsave">Save to my voicings</button><button class="pri" data-act="fadd">Add to ${esc(sec().name)||'section'}</button></div>`;
}
const fShape=()=>{ const {c}=fChord(); return {root:c.root,type:c.type,bass:c.bass,custom:'',frets:[...F.frets],fingers:autoFinger(F.frets)||F.frets.map(()=>'')} };
function setFind(frets,text){ F.frets=frets; F.pick=0; if(text==null){ F.text=shapeText(frets); $('ftext').value=F.text } if(frets){ const on=frets.filter(f=>f>0); if(on.length&&(Math.min(...on)<F.base||Math.max(...on)>F.base+4)) F.base=windowFor(frets,5).base } drawFind() }
$('lib').addEventListener('click',e=>{ const g=e.target.closest('#fsvg'); if(!g) return; const {s,f}=hit(e,g,F.base); if(f==null) return; const n=[...(F.frets||[-1,-1,-1,-1,-1,-1])]; n[s]=f===0?(n[s]===0?-1:0):n[s]===f?0:f; setFind(n) });
const progKey=(p,k)=>({root:p.mode===k.mode?k.root:cleanKey(k.root,p.mode),mode:p.mode});
const cleanKey=(r,mode)=>(mode==='minor'?MINOR_KEYS:MAJOR_KEYS).find(x=>pc(x)===pc(r));
const STYLES={'Folk and fingerstyle':/folk|fingerstyle|gospel|ragtime|country/i,'Pop and rock':/pop|rock|ballad|singer|alternative/i,'Blues':/blues/i,'Jazz and soul':/jazz|standards|soul|funk/i,'Classical and film':/classical|film|tango|flamenco/i};
let pf={st:'',mode:''};
// Chords for a progression in a key: saved shapes and moves when it has them, else shapes from the song or the library
function progChords(p,pk){ if(p.cs&&tuneKey(p.tuning)===TUNING.join()){ const d=mod(pc(pk.root)-pc(p.key.root)); return clone(p.cs).map(c=>({...(d?transposeChord(c,d,pk):c),id:uid()})) }
  return parseProg(p.num,pk).map((c,i)=>c&&{...voiced(c),...(p.cs?.[i]?.beats?{beats:p.cs[i].beats}:{})}).filter(Boolean) }
const saveProg=(name,cs,k,tag)=>put('prog',{id:uid(),name,num:cs.map(c=>romanFull(c,k)).join(' '),mode:k.mode,tag,cs:snap(cs),key:{...k},tuning:clone(song.tuning||null)});
const progCard=(p,k,mine)=>{ const pk=progKey(p,k), d=p.cs?mod(pc(pk.root)-pc(p.key.root)):0, names=parseProg(p.num,pk).map((c,i)=>c?chordName(p.cs&&!d?p.cs[i]:c):'?'), id=esc(p.id); return `<div class="prog" id="pg-${id}"><div><h3>${esc(p.name)}</h3><span class="sm">${esc(p.tag||'')}${p.cs?(p.tag?', ':'')+'with shapes'+(p.cs.some(c=>c.moves)?' and moves':''):''}</span></div><div class="num">${esc(pretty(p.num))}</div><div class="pcs">${names.map(n=>`<span class="pc">${esc(n)}</span>`).join(' ')}</div><div class="row"><button class="rose pl" data-act="progplay" data-id="${id}">Play</button><button data-act="useprog" data-id="${id}">Add to ${esc(sec().name)||'section'}</button><button data-act="secprog" data-id="${id}">New section</button><button data-act="progedit" data-id="${id}">Edit</button>${mine?`<button class="warn" data-act="delprog" data-id="${id}">Delete</button>`:''}</div></div>` };
// ---- Maps: Cube Dance (Douthett and Steinbach 1998) and the circle of fifths ----
// Places are 'pc'+M, m or a. An augmented chord has three possible roots, so its place uses the lowest.
const MAPS=(()=>{ const cube={at:{},ed:[]}, fif={at:{},ed:[]}, P=(deg,r)=>[500+r*Math.sin(deg*Math.PI/180),500-r*Math.cos(deg*Math.PI/180)], R=[446,326,206];
  // Clock position is the sum of a chord's notes: 0, 3, 6, 9 hold the augmented chords, and one hour is one semitone in one voice
  for(let a=0;a<4;a++) cube.at[a+'a']=P(mod(3*a)*30,326);
  for(let g=0;g<4;g++){ const col=[0,4,8].map(d=>g+d); 
    col.forEach((r,j)=>{ cube.at[r+'m']=P(mod(3*r+10)*30,R[j]); cube.at[r+'M']=P(mod(3*r+11)*30,R[(3-j)%3]) }) }
  for(let r=0;r<12;r++){ cube.ed.push([r+'m',r+'M'],[r+'m',mod(r+8)+'M'],[r+'M',mod(r)%4+'a'],[r+'m',mod(r+3)%4+'a']);
    fif.at[r+'M']=P(mod(7*r)*30,430); fif.at[r+'m']=P(mod(7*(r+3))*30,280); fif.ed.push([r+'M',mod(r+7)+'M'],[r+'m',mod(r+7)+'m'],[r+'M',mod(r+9)+'m']) }
  for(const m of [cube,fif]){ m.nb={}; for(const n in m.at) m.nb[n]=[]; for(const [a,b] of m.ed){ m.nb[a].push(b); m.nb[b].push(a) } }
  return {cube,fifths:fif} })();
let mp={cur:null,path:[],hist:[],to:false,routes:null,ri:0,note:'',tun:''};
const onMap=(id,map=prefs.map)=>!!id&&!!MAPS[map].at[id];
const placeOf=c=>{ const t=T[c.type], r=pc(c.root); return t.q==='a'?r%4+'a':t.q==='d'||(t.deg[3]===undefined&&t.deg[4]===undefined)?null:r+t.q };
const inKeyPcs=k=>(k.mode==='major'?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10]).map(x=>mod(x+pc(k.root)));
const homeId=k=>pc(k.root)+(k.mode==='minor'?'m':'M');
const mapNote=(p,k)=>{ if(inKeyPcs(k).includes(p)) return spellInKey(p,k); const m=mod(pc(k.root)+(k.mode==='minor'?3:0)), sharp=[7,2,9,4,11].includes(m)||(m===6&&!k.root.includes('b')); return m===0?spellInKey(p,k):(sharp?SHARP:FLAT)[p] };
function chordAt(id,k){ const n=parseInt(id), q=id.at(-1); if(q!=='a') return uns((prefs.map==='tonnetz'?mapNote:spellInKey)(n,k),q==='M'?'maj':'m');
  const t=pc(k.root), r=[t,mod(t+7),mod(t+5),mod(t+2),...inKeyPcs(k)].find(x=>x%4===n); return uns(spellInKey(r??n,k),'aug') }
const triad=id=>{ const n=parseInt(id); return (id.at(-1)==='M'?[0,4,7]:id.at(-1)==='m'?[0,3,7]:[0,4,8]).map(x=>mod(n+x)) };
function moved(a,b,k){ const A=triad(a), B=triad(b), sp=(id,p)=>{ const c=chordAt(id,k), i=mod(p-pc(c.root)); return pretty(spell(c.root,i,i>5?5:i?3:1)) }, keep=B.filter(x=>A.includes(x)), off=A.filter(x=>!B.includes(x)), on=B.filter(x=>!A.includes(x)), up=(x,y)=>{ const d=mod(y-x); return d>6?d-12:d };
  const perms=on.length<2?[on]:on.length===2?[on,[on[1],on[0]]]:[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]].map(p=>p.map(i=>on[i])), best=perms.sort((x,y)=>x.reduce((s,v,i)=>s+Math.abs(up(off[i],v)),0)-y.reduce((s,v,i)=>s+Math.abs(up(off[i],v)),0))[0];
  return off.map((x,i)=>`${sp(a,x)} ${up(x,best[i])>0?'up':'down'} to ${sp(b,best[i])}`).join(', ')+(keep.length?`. Keeps ${keep.map(p=>sp(b,p)).join(' and ')}`:'') }
// The shape that asks the least of the hand coming from another one
function nearShape(c,from){ if(!from||from.frets.every(f=>f<0)) return {...voiced(c)};
  const cost=(s,i)=>s.frets.reduce((t,f,n)=>{ const g=from.frets[n]; return t+(f===g?0:f<0||g<0?1.2:!f||!g?1.1:Math.abs(f-g)) },0)+i*.35;
  const s=shapesFor(c).slice(0,14).map((x,i)=>[cost(x,i),x]).sort((a,b)=>a[0]-b[0])[0]?.[1]||bestShape(c); return {id:uid(),...c,custom:'',frets:[...s.frets],fingers:[...s.fingers]} }
// Every shortest way between two places
function routes(a,b,map=prefs.map){ const nb=MAPS[map].nb, d={[b]:0}, q=[b]; for(let i=0;i<q.length;i++) for(const n of nb[q[i]]) if(d[n]===undefined){ d[n]=d[q[i]]+1; q.push(n) }
  const out=[], go=p=>{ const l=p.at(-1); if(l===b) return out.push(p); for(const n of nb[l]) if(d[n]===d[l]-1) go([...p,n]) }; go([a]); return out }
const mapKey=()=>endKey(sec());
function mapCur(){ const t=TUNING.join(); if(mp.tun!==t){ mp={...mp,cur:null,path:[],hist:[],routes:null,to:false,note:'',tun:t} } if(!mp.cur){ const k=mapKey(); mp.cur=voiced(uns(k.root,k.mode==='major'?'maj':'m')) } return mp.cur }
// Path chords that already live in the song keep a link to their tile, so adding the path only adds the rest
const inSong=x=>{ const q=mp.src?.[x.id]; return !!q&&song.sections.some(s=>s.chords.some(c=>c.id===q)) };
const linked=x=>{ const q=mp.src?.[x.id]; if(q) for(const s of song.sections){ const i=s.chords.findIndex(c=>c.id===q); if(i>=0) return {s,i,c:s.chords[i]} } };
// base remembers how a linked chord looked in the song, so only real changes are offered for saving
const pSig=c=>JSON.stringify([c.root,c.type,c.bass||'',c.frets,(c.moves||[]).map(m=>[m.d,m.at||'',m.t||''])]);
const link=(id,c)=>{ (mp.src??={})[id]=c.id; (mp.base??={})[id]=pSig(c) };
const pathId=c=>{ const id=uid(), q=mp.src?.[c.id]; if(q&&!mp.path.some(x=>mp.src[x.id]===q)){ mp.src[id]=q; (mp.base??={})[id]=mp.base[c.id] } return id };
const changed=()=>mp.path.filter(x=>inSong(x)&&mp.base?.[x.id]&&pSig(x)!==mp.base[x.id]);
function toAdd(){ const l=mp.path.filter(x=>!inSong(x)); if(l.length||changed().length) return l; const here=sec().chords.map(c=>c.id); return mp.path.some(x=>here.includes(mp.src?.[x.id]))?[]:mp.path }
const pending=()=>changed().length+toAdd().length;
// A new chord goes right after the chord it follows in the path
const anchorOf=x=>{ const i=mp.path.indexOf(x); for(let j=i-1;j>=0;j--){ const l=linked(mp.path[j]); if(l) return {...l,i:l.i+1} } for(let j=i+1;j<mp.path.length;j++){ const l=linked(mp.path[j]); if(l) return l } };
function useLabel(raw){ const a=toAdd(), c=changed(), n=a.length, m=c.length, all=n===mp.path.length, ss=new Set([...c.map(x=>linked(x).s),...(all?[sec()]:a.map(x=>anchorOf(x)?.s||sec()))]), to=ss.size>1?'your song':([...ss][0]?.name||'section'); if(raw===true) return to; return esc(m?`Save ${m+n} ${m+n===1?'change':'changes'} to ${to}`:all?`Add to ${to}`:n?`Add ${n} new to ${to}`:'No new chords to add') }
function savePath(){ const a=toAdd(), c=changed(), all=a.length===mp.path.length, to=useLabel(true); if(!a.length&&!c.length) return; stop(true);
  commit(()=>{ for(const x of c){ const o=linked(x).c; o.frets=[...x.frets]; o.fingers=[...x.fingers]; if(x.moves?.length) o.moves=clone(x.moves); else delete o.moves; mp.base[x.id]=pSig(o) }
    for(const x of a){ const n={...snap([x])[0],id:uid()}, at=all?null:anchorOf(x); if(at){ const L=at.s.chords[at.i-1]?.th, R=at.s.chords[at.i]?.th; if(L&&L.i===R?.i) n.th={...L}; at.s.chords.splice(at.i,0,n) } else sec().chords.push(n); link(x.id,n) } });
  if(all) prefs.view='compose'; render(); const n=a.length, m=c.length; toast([m&&`${m} ${m===1?'chord':'chords'} updated`,n&&`${n} ${n===1?'chord':'chords'} added`].filter(Boolean).join(' and ')+` in ${to}.`,'Undo',acts.undo) }
// Where you are: at is the place in the path, and stays put while you try out other chords
const pathAt=()=>mp.path.findIndex(x=>x.id===mp.cur?.id), onPath=()=>pathAt()>=0, nextUp=()=>mp.at!=null?mp.path[mp.at+1]:null;
function syncPath(){ mp.path=mp.path.map(x=>{ const o=linked(x)?.c, b=mp.base?.[x.id]; if(!o||!b||pSig(x)!==b||pSig(o)===b) return x; mp.base[x.id]=pSig(o); const n={...snap([o])[0],id:x.id}; if(mp.cur?.id===x.id) mp.cur=clone(n); return n });
  const i=pathAt(); if(i>=0) mp.at=i; else if(!mp.path.length) mp.at=null; else if(mp.at>=mp.path.length) mp.at=mp.path.length-1 }
const putPath=c=>{ if(mp.path.some(x=>x.id===c.id)) layPath(mp.path.map(x=>x.id===c.id?clone(c):x),true) };
function goPath(i,quiet){ const n=mp.path[i+1]; mp.at=i; mp.cmp=n&&(prefs.map==='clock'||prefs.map==='hands')?clone(n):null; mp.tp=null; if(quiet){ mp.cur=clone(mp.path[i]); mp.mv=null; if(mp.cmp&&chordName(mp.cmp)===chordName(mp.cur)) mp.cmp=null; stop(true); render() } else mapTap(clone(mp.path[i])) }
function insertChord(x){ const at=mp.at, a=mp.path[at], b=mp.path[at+1], n={...clone(x),id:uid()}; if(!a||!b) return; layPath([...mp.path.slice(0,at+1),n,...mp.path.slice(at+1)],true); goPath(at+1,true); ckPair([a,n,b]); toast(`${chordName(n)} inserted between ${chordName(a)} and ${chordName(b)}.`,'Undo',()=>{ mp.path=mp.hist.pop()||[]; goPath(at,true) }) }
const between2=()=>`between ${esc(chordName(mp.path[mp.at]))} and ${esc(chordName(nextUp()))}`, insBtn=()=>!onPath()&&nextUp()?`<button data-act="mapins">Insert ${between2()}</button>`:'';
const layPath=(p,keep)=>{ if(!keep){ mp.vw=null; mp.t0=null; mp.tp=null } mp.hist.push(mp.path); if(mp.hist.length>30) mp.hist.shift(); mp.path=p; mp.sid=song.id; mp.note=''; mp.routes=null };
function layRoute(){ const k=mapKey(); mp.path=[]; mp.rid=pathId(mp.from); let from=mp.from; mp.path=mp.routes[mp.ri].map((id,i)=>from=i?nearShape(chordAt(id,k),from):{...clone(from),id:mp.rid}) }
function mapSvg(k){ const M=MAPS[prefs.map], cube=prefs.map==='cube', me=placeOf(mp.cur), near=M.nb[me]||[], key=inKeyPcs(k), r=cube?43:46, f=n=>n.toFixed(1);
  let s=''; if(!cube){ const t0=mod(7*mod(pc(k.root)+(k.mode==='minor'?3:0)))*30, P=(d,R)=>`${f(500+R*Math.sin(d*Math.PI/180))} ${f(500-R*Math.cos(d*Math.PI/180))}`;
    s+=`<path class="mkey" d="M${P(t0-45,494)}A494 494 0 0 1 ${P(t0+45,494)}L${P(t0+45,216)}A216 216 0 0 0 ${P(t0-45,216)}Z"/>` }
  s+=M.ed.map(([a,b])=>`<path class="med${a===me||b===me?' on':''}" d="M${M.at[a].map(f)}L${M.at[b].map(f)}"/>`).join('');
  const ps=mp.path.map(placeOf).filter(x=>onMap(x)), seen={}; ps.forEach((b,i)=>{ const a=ps[i-1]; if(i&&a!==b) seen[a+'>'+b]=(seen[a+'>'+b]||0)+1 });
  s+=Object.entries(seen).map(([e,n])=>{ const [a,b]=e.split('>'), [x1,y1]=M.at[a], [x2,y2]=M.at[b], L=Math.hypot(x2-x1,y2-y1), nx=-(y2-y1)/L, ny=(x2-x1)/L, o=seen[b+'>'+a]?Math.min(34,L*.2):0, cx=(x1+x2)/2+nx*o*2, cy=(y1+y2)/2+ny*o*2, q=t=>[(1-t)**2*x1+2*t*(1-t)*cx+t*t*x2,(1-t)**2*y1+2*t*(1-t)*cy+t*t*y2], room=t=>Math.min(...Object.values(M.at).map(([x,y])=>Math.hypot(x-q(t)[0],y-q(t)[1]))), ts=[.5,.44,.56,.38,.62,.32,.68,.26,.74], t=ts.find(t=>room(t)>r+15)??ts.reduce((a,b)=>room(b)>room(a)?b:a), [mx,my]=q(t), ang=Math.atan2(q(t+.02)[1]-q(t-.02)[1],q(t+.02)[0]-q(t-.02)[0])*180/Math.PI;
    return `<path class="mline" stroke-width="${6+Math.min(3,n-1)*2.5}" d="M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}"/><path class="marr" transform="translate(${f(mx)} ${f(my)}) rotate(${f(ang)})" d="M-10 -14L15 0L-10 14Z"/>` }).join('');
  s+=Object.entries(M.at).map(([id,[x,y]])=>{ const c=chordAt(id,k), n=chordName(c), inn=triad(id).every(p=>key.includes(p));
    return `<g class="mn${inn?' in':''}${id===homeId(k)?' hm':''}${id===me?' me':''}${near.includes(id)?' nr':''}" data-act="mapgo" data-v="${id}" data-n="${id}" role="button" tabindex="0" aria-label="${esc(n)}, ${esc(pretty(romanFull(c,k)))}${id===me?', selected':''}"><circle cx="${f(x)}" cy="${f(y)}" r="${r}"/><text x="${f(x)}" y="${f(y-1)}"${n.length>4?' style="font-size:22px"':''}>${esc(n)}</text><text class="r" x="${f(x)}" y="${f(y+23)}">${esc(pretty(romanFull(c,k)))}</text></g>` }).join('');
  if(ps.length){ const [x,y]=M.at[ps[0]]; s+=`<g class="mst"><circle cx="${f(x-r*.72)}" cy="${f(y-r*.72)}" r="17"/><text x="${f(x-r*.72)}" y="${f(y-r*.72+7)}">1</text></g>` }
  return `<svg id="map" viewBox="0 0 1000 1000" role="group" aria-label="${cube?'Cube Dance':'Circle of fifths'}">${s}</svg>` }
// ---- Pitch clock and ring of modes: the Dorian note sits at the top, so a scale is its own mirror image ----
const MAPNAMES={fifths:'Circle of fifths',cube:'Cube Dance',hands:'Fretboard',clock:'Pitch clock',modes:'Ring of modes',tonnetz:'Tonnetz'};
const relMajor=k=>mod(pc(k.root)+(k.mode==='minor'?3:0));
const pcsOf=c=>[...new Set([...T[c.type].set,...(c.bass?[mod(pc(c.bass)-pc(c.root))]:[])].map(x=>mod(x+pc(c.root))))];
const noteIn=(c,p)=>{ const i=mod(p-pc(c.root)), d=T[c.type].deg[i]; return d?spell(c.root,i,d):c.bass&&pc(c.bass)===p?c.bass:null };
const MODES=[['Lydian',[0,2,4,6,7,9,11]],['Major',[0,2,4,5,7,9,11]],['Mixolydian',[0,2,4,5,7,9,10]],['Dorian',[0,2,3,5,7,9,10]],['Minor',[0,2,3,5,7,8,10]],['Phrygian',[0,1,3,5,7,8,10]],['Locrian',[0,1,3,5,6,8,10]]];
const FAM=['♯4','','♭7','♯6','','♭2','♭2 ♭5'], FAMT=(m,n)=>m===1||m===4?'':m===6?'On its own: everything flat except the 4th.':`${m<3?'Major':'Minor'} family: ${m<3?'major':'natural minor'} with a ${FAM[m]}, ${n}.`;
const modeNote=(root,m,i)=>spell(root,MODES[m][1][i],i+1), homeMode=k=>k.mode==='major'?1:4;
const joinAnd=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1);
const step12=(a,b)=>{ const d=mod(b-a); return d>6?d-12:d };
// What two chords share, and the smallest way the other notes can move
function between(a,b){ const P=pcsOf(a), Q=pcsOf(b), keep=Q.filter(x=>P.includes(x)), off=P.filter(x=>!Q.includes(x)), on=Q.filter(x=>!P.includes(x)); let best=null;
  const go=(i,left,mv,cost)=>{ if(best&&cost>=best.cost) return; if(i===off.length||!left.length){ const un=off.slice(i).filter(x=>!mv.some(m=>m[0]===x)); best={cost,mv,add:left,drop:un}; return }
    for(const q of left) go(i+1,left.filter(x=>x!==q),[...mv,[off[i],q]],cost+Math.abs(step12(off[i],q))); if(off.length-i>left.length) go(i+1,left,mv,cost) };
  go(0,on,[],0); const drop=off.filter(x=>!best.mv.some(m=>m[0]===x)); return {keep,mv:best.mv,add:best.add,drop,cost:best.mv.reduce((s,[x,y])=>s+Math.abs(step12(x,y)),0)} }
function betweenText(a,b){ const r=between(a,b), A=p=>pretty(noteIn(a,p)), B=p=>pretty(noteIn(b,p)), t=[]; if(r.keep.length) t.push(`Keeps ${joinAnd(r.keep.map(B))}.`); if(r.mv.length) t.push(joinAnd(r.mv.map(([x,y])=>`${A(x)} ${step12(x,y)>0?'up':'down'} to ${B(y)}`))+'.'); if(r.add.length) t.push(`Adds ${joinAnd(r.add.map(B))}.`); if(r.drop.length) t.push(`Drops ${joinAnd(r.drop.map(A))}.`); return t.join(' ')||'The same notes.' }
// The chord a scale builds on one of its notes
function onScale(p,set,name){ const i=set.indexOf(p); if(i<0) return null; const iv=n=>mod(set[(i+n)%7]-p), t=iv(2)===4?(iv(4)===8?'aug':'maj'):iv(4)===6?'dim':'m'; return uns(name,t) }
// Where a tense chord wants to go: a tritone closes or opens by half steps, each corner of an augmented triangle acts as a V, sus notes settle
function resolves(c,k){ const r=pc(c.root), t=T[c.type], has=n=>t.set.includes(n), out=[], key=inKeyPcs(k), put=(p,why,prefer)=>{ const nm=mapNote(p,k), fits3=q=>[0,q==='m'?3:4,7].every(x=>key.includes(mod(p+x))), q=fits3('m')?'m':fits3('M')?'maj':prefer; if(!out.some(([x])=>pc(x.root)===p)) out.push([uns(nm,q),why]) };
  if(t.q==='a') for(const x of [0,4,8]){ const p=mod(r+x+5), n=mapNote(p,k), w=`${pretty(noteIn(c,mod(r+x))||mapNote(mod(r+x),k))}aug as its V`; out.push([uns(n,'m'),w]); if([0,4,7].every(y=>key.includes(mod(p+y)))) out.push([uns(n,'maj'),w]) }
  else { if(!has(3)&&!has(4)){ if(has(5)||has(2)) out.push([uns(c.root,'maj'),'The suspended note settles'],[uns(c.root,'m'),'The suspended note settles']) }
    for(let a=0;a<12;a++) if(has(a)&&has(mod(a+6))&&!(t.q!=='d'&&a!==4&&a!==10)&&!(t.q==='d'&&!has(9)&&a!==0)) put(mod(r+a+1),`${pretty(noteIn(c,mod(r+a)))} up to ${pretty(mapNote(mod(r+a+1),k))}`,t.q==='d'?'m':'maj') }
  return out.slice(0,4) }
const lastStep=(c,m)=>m.lead?[]:[{d:{},g:{}}], mvAt=(c,m)=>(c.moves||[]).findIndex(x=>+x.d[m.s]===m.f), mvOn=(c,m)=>mvAt(c,m)>=0;
// Notes within reach of the held shape that belong to the key: moves to try, best first
function moveIdeas(c,k,next,m){ const col=colorOf(k,m), bl=col.includes(bluePc(k))?-1:bluePc(k), pt=pentPcs(k), key=[...inKeyPcs(k),bl,...col], snd=c.frets.map((f,s)=>f>=0?s:-1).filter(s=>s>=0), top=snd.slice(-4), low=snd[0], out=[], Q=next?pcsOf(next):[], P=pcsOf(c);
  for(const s of top) if(s!==low) for(const d of [-1,1,-2,2,3,-3,4,5]){ const f0=c.frets[s], f=f0+d; if(f<0||f>NECK) continue; const p=mod(TUNING[s]+f); if(!key.includes(p)) continue;
    const others=c.frets.filter((x,i)=>i!==s&&x>0), all=f>0?[...others,f]:others, span=all.length?Math.max(...all)-Math.min(...all):0, fg=new Set(c.fingers.filter((g,i)=>i!==s&&g&&c.frets[i]>0)); if(span>(f>=7?4:3)||(f>0&&fg.size>=4)) continue;
    const from=mod(TUNING[s]+f0), nl=nameShape(c.frets.map((x,i)=>i===s?f:x),k), nm=nl.find(x=>pc(x.root)===pc(c.root)&&x.type!=='5')||nl.find(x=>!x.bass&&x.type!=='5'), lead=Q.includes(p)&&!P.includes(p)?`A note of ${chordName(next)}`:Q.some(q=>!P.includes(q)&&Math.abs(step12(p,q))===1)?`Steps to ${pretty(noteIn(next,Q.find(q=>!P.includes(q)&&Math.abs(step12(p,q))===1))||'')}, part of ${chordName(next)}`:'';
    out.push({s,f,p,from,lead,tag:col.includes(p)?'m':p===bl?'b':pt.includes(p)?'p':'',name:nm&&chordName(nm)!==chordName(c)?chordName(nm):'',score:Math.abs(d)*1.1+(5-s)*.7+(lead?-3:0)+(P.includes(p)?1.2:0)+(nm?-.6:0)+(col.includes(p)?-4:p===bl?1:pt.includes(p)?-.4:0)}) }
  out.sort((a,b)=>a.score-b.score); const l=out.slice(0,8), b=out.find(m=>m.tag==='b'), nb=l.filter(m=>m.tag==='b'); if(b&&!nb.length){ if(l.length>7) l.pop(); l.push(b) } return l.filter(m=>m.tag!=='b'||nb.indexOf(m)<2) }
const keyName=(p,k)=>pretty(mapNote(p,k)), ladder=l=>{ if(!audio()) return; hush(); const t=ac.currentTime+.08; l.forEach((m,i)=>{ const s=ac.createBufferSource(), g=ac.createGain(); s.buffer=string(m); g.gain.value=.34; s.connect(g).connect(ac.destination); s.start(t+i*.27); g.gain.setTargetAtTime(0,t+i*.27+(i===l.length-1?1.4:.3),.05); voices.push(s) }) };
// Pentatonic: the key without its tritone. Blues: the note a tritone from the minor root put back in
// Notes outside the key follow its signature: sharps in sharp keys, flats in flat keys
const tritoneOf=k=>[mod(relMajor(k)+5),mod(relMajor(k)+11)], pentPcs=k=>inKeyPcs(k).filter(p=>!tritoneOf(k).includes(p)), minorRoot=k=>mod(relMajor(k)+9), bluePc=k=>mod(relMajor(k)+3);
const noteK=(p,k)=>p===bluePc(k)&&prefs.ck==='scale'&&prefs.cks==='blues'?spell(mapNote(minorRoot(k),k),6,5):mapNote(p,k);
const scaleOf=k=>prefs.cks==='pent'?pentPcs(k):prefs.cks==='blues'?[...pentPcs(k),bluePc(k)]:inKeyPcs(k);
const DSEM=[0,2,4,5,7,9,11];
function ivName(n,deg){ if(!n) return 'R'; if(!deg) return ['R','m2','M2','m3','M3','P4','TT','P5','m6','M6','m7','M7'][n]; const g=(deg-1)%7, d=mod(n-DSEM[g]+6)-6, perf=g===0||g===3||g===4; return (perf?['d','P','A'][d+1]:['d','m','M','A'][d+2])+(g+1) }
const ivs=()=>prefs.civ==='1', ivChord=(c,p)=>{ const n=mod(p-pc(c.root)); return ivName(n,T[c.type].deg[n]) };
const ivChips=()=>`<div class="chips">${chips([['','Notes'],['1','Intervals']],prefs.civ||'','ckiv')}</div>`;
function clockSvg(k){ const c=mp.cur, d=mp.cmp, scale=prefs.ck==='scale', top=mod(relMajor(k)+2), R=scale?325:385, f=n=>n.toFixed(1), at=(p,r=R)=>{ const a=mod(p-top)*Math.PI/6; return [500+r*Math.sin(a),500-r*Math.cos(a)] }, key=scale?scaleOf(k):inKeyPcs(k), full=inKeyPcs(k), mcol=colorOf(k,mp.mcol), sv=scale?prefs.cks||'full':'', blue=bluePc(k), mr=minorRoot(k), P=scale?[]:pcsOf(c), Q=scale||!d?[]:pcsOf(d), tonic=pc(k.root);
  const poly=(l,cls)=>{ const q=[...l].sort((a,b)=>mod(a-top)-mod(b-top)).map(p=>at(p).map(f).join(' ')); return q.length<2?'':`<path class="${cls}" d="M${q.join('L')}Z"/>` };
  const arrow=(a,b,cls,ri=R-86)=>{ const n=step12(a,b), A=at(a,ri), B=at(b,ri), m=((mod(a-top)+n/2)*Math.PI)/6, rc=ri-(Math.abs(n)<3?46:70+Math.abs(n)*14), C=[500+rc*Math.sin(m),500-rc*Math.cos(m)], g=Math.atan2(B[1]-C[1],B[0]-C[0])*180/Math.PI; return `<path class="ckar ${cls}" d="M${A.map(f)}Q${C.map(f)} ${B.map(f)}"/><path class="ckhd ${cls}" transform="translate(${B.map(f)}) rotate(${f(g)})" d="M-10 -13L14 0L-10 13Z"/>` };
  let s=`<circle class="ckring" cx="500" cy="500" r="${R}"/>`;
  if(sv&&sv!=='full'){ s+=poly(pentPcs(k),'ckp'); if(sv==='blues'){ const A=at(blue,R-60), B=at(mr,R-60), a=(mod(mr-top)*30+90)*Math.PI/180, m=[(A[0]+B[0])/2+26*Math.sin(a),(A[1]+B[1])/2-26*Math.cos(a)]; s+=`<path class="cktri" d="M${A.map(f)}L${B.map(f)}"/><text class="ckt" transform="translate(${m.map(f)}) rotate(${f(mod(mr-top)*30-270)})">tritone</text>` } }
  else if(scale){ const h=relMajor(k), a=mod(h+11), b=mod(h+5), A=at(a,R-60), B=at(b,R-60), mx=(A[0]+B[0])/2, my=(A[1]+B[1])/2; s+=`<path class="cktri" d="M${A.map(f)}L${B.map(f)}"/><text class="ckt" x="500" y="${f(my-18)}">tritone</text>`+arrow(a,h,'nv',R-70)+arrow(b,mod(h+4),'nv',R-70) }
  else { s+=poly(P,'ckp')+(d?poly(Q,'ckq'):''); if(d&&!mp.mv) s+=between(c,d).mv.map(([x,y])=>arrow(x,y,'nv')).join(''); if(mp.mv) s+=arrow(mp.mv[0],mp.mv[1],'rs') }
  const MN=['Lydian','Major','Mixolydian','Dorian','Minor','Phrygian','Locrian'], ML=[5,0,7,2,9,4,11];
  for(let p=0;p<12;p++){ const [x,y]=at(p), inn=key.includes(p), A=P.includes(p), B=Q.includes(p), root=scale?p===tonic:A&&p===pc(c.root)||B&&!A&&p===pc(d.root), r=root?56:inn||A||B?48:40, n=pretty((A&&noteIn(c,p))||(B&&noteIn(d,p))||noteK(p,k)), gone=scale&&full.includes(p)&&!inn, bl=sv==='blues'&&p===blue, lab=ivs()?scale?ivName(mod(p-pc(k.root)),mod(p-pc(k.root))===6&&!bl?0:bl&&k.mode==='minor'?5:0):ivChord(c,p):n;
    s+=`<g class="ckn${!scale&&mcol.includes(p)&&!A&&!B?' mc':''}${gone?' gone':''}${bl?' b':''}${inn?' in':''}${scale&&root?' a':''}${A?' a':''}${B?A?' ab':' b':''}" data-act="ckgo" data-v="${p}" role="button" tabindex="0" aria-label="${esc(n)}${A?', in '+esc(chordName(c)):''}${B?', in '+esc(chordName(d)):''}"><circle cx="${f(x)}" cy="${f(y)}" r="${r}"/><text x="${f(x)}" y="${f(y+11)}">${esc(lab)}</text></g>`;
    if(sv&&sv!=='full'){ const w=p===mr?'minor root':p===relMajor(k)?'major root':bl?'blue note':''; if(w){ const [u,v]=at(p,R+92); w.split(' ').forEach((x,i)=>s+=`<text class="ckm" x="${f(u)}" y="${f(v-6+i*28)}">${x}</text>`) } }
    else if(scale){ const i=ML.indexOf(mod(p-relMajor(k))); if(i>=0){ const [u,v]=at(p,R+98); s+=`<text class="ckm" x="${f(u)}" y="${f(v+8)}">${MN[i]}</text>` } } }
  if(!scale) s+=`<text class="ckc" x="500" y="${d?492:508}">${esc(chordName(c))}</text>${d?`<text class="ckc2" x="500" y="536">${esc(chordName(d))}</text>`:''}`;
  if(!scale&&mp.at!=null&&mp.path.length>1){ const here=onPath(), i=mp.at, side=(j,x,cap)=>{ const y=mp.path[j]; if(!y) return ''; const n=chordName(y); return `<g class="ckside" data-act="mapchip" data-i="${j}" role="button" tabindex="0" aria-label="${cap} chord, ${esc(n)}"><rect x="${x-92}" y="0" width="184" height="222" rx="20"/><text class="cap" x="${x}" y="30">${cap}</text>${miniClock(y,c,k,`x="${x-70}" y="36" width="140" height="140"`)}<text class="nm" x="${x}" y="207">${esc(n)}</text></g>` };
    s+=side(here?i-1:i,92,here?'Last':'From')+side(i+1,908,'Next')+`<text class="ckpos" x="500" y="${d?580:556}">${here?`${i+1} of ${mp.path.length}`:'not in your path'}</text>` }
  return `<svg id="map" class="ck" viewBox="0 0 1000 1000" role="group" aria-label="Pitch clock">${s}</svg>` }
// The whole path at once: roots joined on the big clock, and one small clock per chord
function pathClock(k){ const top=mod(relMajor(k)+2), R=385, f=n=>n.toFixed(1), at=(p,r=R)=>{ const a=mod(p-top)*Math.PI/6; return [500+r*Math.sin(a),500-r*Math.cos(a)] }, key=inKeyPcs(k), used=new Set(mp.path.flatMap(pcsOf)), rt=mp.path.map(c=>pc(c.root)), seen={}; rt.forEach((b,i)=>{ const a=rt[i-1]; if(i&&a!==b) seen[a+'>'+b]=(seen[a+'>'+b]||0)+1 });
  let s=`<circle class="ckring" cx="500" cy="500" r="${R}"/>`+Object.entries(seen).map(([e,n])=>{ const [a,b]=e.split('>').map(Number), A=at(a), B=at(b), L=Math.hypot(B[0]-A[0],B[1]-A[1]), o=seen[b+'>'+a]?34:0, M=[(A[0]+B[0])/2-(B[1]-A[1])/L*o*2,(A[1]+B[1])/2+(B[0]-A[0])/L*o*2], m=[(A[0]+B[0]+2*M[0])/4,(A[1]+B[1]+2*M[1])/4]; return `<path class="mline" stroke-width="${7+Math.min(3,n-1)*2.5}" d="M${A.map(f)}Q${M.map(f)} ${B.map(f)}"/><path class="marr" transform="translate(${m.map(f)}) rotate(${f(Math.atan2(B[1]-A[1],B[0]-A[0])*180/Math.PI)})" d="M-13 -18L20 0L-13 18Z"/>` }).join('');
  for(let p=0;p<12;p++){ const [x,y]=at(p), u=used.has(p), inn=key.includes(p), hm=p===pc(k.root), r=rt.includes(p)?56:u||inn?46:38, n=pretty(noteK(p,k)); s+=`<g class="ckn pv${inn&&u?' in':''}${inn&&!u?' gone':''}${!inn&&u?' ext':''}${hm?' a':''}"><circle cx="${f(x)}" cy="${f(y)}" r="${r}"/><text x="${f(x)}" y="${f(y+11)}">${esc(ivs()?ivName(mod(p-pc(k.root)),0):n)}</text></g>` }
  if(rt.length){ const [x,y]=at(rt[0],R+76); s+=`<g class="mst"><circle cx="${f(x)}" cy="${f(y)}" r="20"/><text x="${f(x)}" y="${f(y+7)}">1</text></g>` }
  return `<svg id="map" class="ck" viewBox="0 0 1000 1000" role="group" aria-label="Your path on the pitch clock">${s}</svg>` }
function miniClock(c,prev,k,attr='aria-hidden="true"'){ const top=mod(relMajor(k)+2), at=(p,r=40)=>{ const a=mod(p-top)*Math.PI/6; return [50+r*Math.sin(a),50-r*Math.cos(a)].map(n=>n.toFixed(1)) }, P=pcsOf(c), Q=prev?pcsOf(prev):[], l=[...P].sort((a,b)=>mod(a-top)-mod(b-top)); let s='<circle class="mnr" cx="50" cy="50" r="40"/>'; for(let p=0;p<12;p++) if(!P.includes(p)){ const [x,y]=at(p); s+=`<circle class="mnd" cx="${x}" cy="${y}" r="2.4"/>` }
  if(l.length>1) s+=`<path class="mns" d="M${l.map(p=>at(p).join(' ')).join('L')}Z"/>`; return `<svg viewBox="0 0 100 100" ${attr}>${s}${P.map(p=>{ const [x,y]=at(p); return `<circle class="${Q.includes(p)?'mnk':'mnn'}" cx="${x}" cy="${y}" r="${p===pc(c.root)?8.5:6}"/>` }).join('')}</svg>` }
function pathSide(k){ const l=mp.path; if(!l.length) return `<h2>Your path</h2><p>Nothing here yet. Add chords from the Chords view, or choose Trace my song above to see a section all at once.</p>`; const key=inKeyPcs(k), used=[...new Set(l.flatMap(pcsOf))], inn=used.filter(p=>key.includes(p)), ex=used.filter(p=>!key.includes(p)), miss=key.filter(p=>!used.includes(p)), N=p=>pretty(noteK(p,k));
  return `<h2>Your path</h2><p>Uses ${inn.length===7?'all':inn.length+' of the'} 7 notes in ${pretty(kv(k))}${miss.length?`, leaving out ${joinAnd(miss.map(N))}`:''}${ex.length?`. ${joinAnd(ex.map(N))} ${ex.length===1?'comes':'come'} from outside the key`:''}.</p><p class="sm">Navy dots are notes held over from the chord before. Rose dots are new. The larger dot is the root. Tap a clock to open that chord.</p><div class="ckminis">${l.map((c,i)=>`<button class="ckmini" data-act="mapchip" data-i="${i}"><b>${esc(chordName(c))}</b>${miniClock(c,l[i-1],k)}<span>${i?(n=>`keeps ${n} of ${pcsOf(c).length}`)(pcsOf(c).filter(p=>pcsOf(l[i-1]).includes(p)).length):'start'}</span></button>`).join('')}</div>` }
const seePath=()=>{ prefs.ck='path'; render() };
const srcOf=()=>{ const id=mp.src?.[mp.cur.id]; if(id) for(const s of song.sections){ const c=s.chords.find(x=>x.id===id); if(c) return {s,c} } };
function curCard(k,extra=''){ const c=mp.cur, src=srcOf(), diff=src&&JSON.stringify([src.c.frets,src.c.moves||[]])!==JSON.stringify([c.frets,c.moves||[]]);
  return `<div class="mcur"><div class="pbox">${diagram(c)}</div><div class="stack2"><div class="row"><h2>${esc(chordName(c))}</h2><span class="rn">${esc(pretty(romanFull(c,k)))}</span></div>${moveTab(c)}<div class="row"><button class="${onPath()?'':'pri'}" data-act="mapadd">${onPath()?'Repeat at the end':'Add to path'}</button><button data-act="maphear">Hear it</button><button data-act="mapshape">Another shape</button>${prefs.map==='clock'&&mp.path.length?'<button data-act="seepath">See whole path</button>':''}${c.moves?.length?'<button data-act="mvclear">Clear moves</button>':''}</div>${insBtn()?`<div class="row">${insBtn()}</div>`:''}${onPath()?changed().some(x=>x.id===c.id)?`<button class="rose" data-act="mapuse">${useLabel()}</button>`:'':diff?`<button class="rose" data-act="srcsave">Update this chord in ${esc(src.s.name)||'your song'}</button>`:''}${extra}</div></div>` }
const picker=(c,a,b,l)=>`<div class="row ckpick"><span class="sm">${l}</span><select id="${a}" aria-label="${l}: root">${c?'':'<option value="">Choose</option>'}${[...new Set([...(c?[c.root]:[]),...ROOTS.filter(r=>(!['D#','G#','A#','Gb'].includes(r)||r===mapNote(pc(r),mapKey())))])].map(r=>`<option value="${r}" ${c?.root===r?'selected':''}>${pretty(r)}</option>`).join('')}</select><select id="${b}" aria-label="${l}: type" ${c?'':'disabled'}>${typeOpts(c?.type||'maj')}</select>${b==='cqt'&&c?'<button data-act="ckoff">Clear</button>':''}</div>`;
const small=(x,i,k,why,on)=>`<button data-act="ckcmp" data-i="${i}" aria-pressed="${!!on}"><span class="row"><b>${esc(chordName(x))}</b><span class="rn">${esc(pretty(romanFull(x,k)))}</span></span>${diagram(x)}<span class="sm">${esc(why)}</span></button>`;
const ckAdds=d=>{ const n=onPath()&&nextUp(), x=esc(chordName(d)); return n?chordName(n)===chordName(d)?'':`<button class="rose" data-act="ckins">Insert ${x} ${between2()}</button><button data-act="ckadd">Add ${x} at the end</button>`:`<button data-act="ckadd">Add ${x} to path</button>` };
// Chords that connect two others: V, shared notes, a walking bass, a suspension, a half-step slide
function connect(a,b,k){ const key=inKeyPcs(k), rb=pc(b.root), out=[], N=chordName, nm=p=>mapNote(p,k), put=(x,why)=>{ if(![a,b].some(y=>same(x,y))&&!out.some(([y])=>same(x,y))) out.push([x,why]) }, fifth=T[b.type].deg[7]===5;
  if(fifth) put(uns(nm(mod(rb+7)),'7'),`The V of ${N(b)}, a strong pull into it`);
  const sh=(x,y)=>pcsOf(x).filter(p=>pcsOf(y).includes(p)).length, tri=Object.keys(MAPS.fifths.at).filter(id=>triad(id).every(p=>key.includes(p))).map(id=>uns(nm(parseInt(id)),id.at(-1)==='M'?'maj':'m')), mid=tri.filter(x=>!(pc(x.root)===pc(a.root))&&pc(x.root)!==rb).map(x=>[x,sh(x,a),sh(x,b)]).filter(x=>x[1]&&x[2]).sort((x,y)=>y[1]+y[2]-x[1]-x[2]), sayS=([x,p,q])=>`Shares ${p} ${p===1?'note':'notes'} with ${N(a)} and ${q} with ${N(b)}`; if(mid[0]) put(mid[0][0],sayS(mid[0]));
  const ba=pc(a.bass||a.root), bb=pc(b.bass||b.root), d=step12(ba,bb); if(Math.abs(d)>1&&Math.abs(d)<5) for(let i=1;i<Math.abs(d);i++){ const p=mod(ba+Math.sign(d)*i); if(!key.includes(p)) continue; const x=tri.filter(x=>triad(placeOf(x)).includes(p)).sort((x,y)=>(mod(p-pc(y.root))===4)-(mod(p-pc(x.root))===4)||sh(y,a)-sh(x,a))[0]; if(x) put(pc(x.root)===p?x:uns(x.root,x.type,cleanRoot(nm(p))),`Walks the bass ${d>0?'up':'down'}: ${[ba,p,bb].map(q=>pretty(nm(q))).join(', ')}`); break }
  if(mid[1]) put(mid[1][0],sayS(mid[1])); if(fifth&&(T[b.type].deg[3]||T[b.type].deg[4])) put(uns(b.root,'sus4'),`Holds back ${N(b)}, then lets it settle`);
  put(uns(nm(mod(rb+11)),'dim7'),`Slides up a half step into ${N(b)}`); return out.slice(0,6) }
function betweenList(k){ if(!onPath()||!nextUp()) return ''; const a=mp.path[mp.at], b=nextUp(), l=connect(a,b,k); mp.bet=l.map(([x])=>nearShape(x,a)); return `<h3>Chords ${between2()}</h3><p class="sm">Tap a card to hear all three in a row. Insert puts the chord in your path as a full bar, and you can change its length in Compose.</p><div class="mnear bet">${l.map(([x,why],i)=>`<div><button data-act="behear" data-i="${i}" aria-pressed="${!!mp.cmp&&chordName(mp.cmp)===chordName(x)}"><span class="row"><b>${esc(chordName(x))}</b><span class="rn">${esc(pretty(romanFull(x,k)))}</span></span>${diagram(mp.bet[i])}<span class="sm">${esc(why)}</span></button><button class="rose" data-act="beins" data-i="${i}" aria-label="Insert ${esc(chordName(x))}">Insert</button></div>`).join('')}</div>` }
function clockSide(k){ const c=mp.cur, d=mp.cmp, key=inKeyPcs(k), isC=x=>d&&chordName(x)===chordName(d); mp.near=[]; const card=(x,why)=>{ const y=isC(x)?d:nearShape(x,c); mp.near.push(y); return small(y,mp.near.length-1,k,why,isC(x)) };
  if(prefs.ck==='scale'&&prefs.cks&&prefs.cks!=='full'){ const N=p=>pretty(noteK(p,k)), t=tritoneOf(k), mr=minorRoot(k), bl=bluePc(k), bs=prefs.cks==='blues', ord=[...scaleOf(k)].sort((a,b)=>mod(a-pc(k.root))-mod(b-pc(k.root)));
    return `<h3>${pretty(k.root)} ${k.mode} ${bs?'pentatonic plus the blue note':'pentatonic'}</h3><p class="big">${ord.map(N).join(' ')}</p><p>${bs?`${N(bl)} sits a tritone from ${N(mr)}, the minor root. It wants to slide down to ${N(mod(bl-1))} or up to ${N(mod(bl+1))}, so pass through it more than you rest on it.`:`Take out ${N(t[0])} and ${N(t[1])}, the two notes of the tritone, and no half steps are left. These five sit easily over most chords in your key.`}</p><div class="row"><button class="pri" data-act="ckrun" data-v="${relMajor(k)}">Hear it from ${N(relMajor(k))}</button><button data-act="ckrun" data-v="${mr}">From ${N(mr)}, the minor root</button></div><p class="sm">Tap a note in your key for the chord built on it.${bs?' Tap the blue note to hear it slide.':''}</p>${curCard(k)}` }
  if(prefs.ck==='scale'){ const h=relMajor(k), H=uns(mapNote(h,k),'maj'), lt=keyName(mod(h+11),k), fa=keyName(mod(h+5),k), mn=k.mode==='minor';
    return `<h3>The pull in ${pretty(kv(k))}</h3><p>${lt} and ${fa} are a tritone apart. ${lt} resolves up to ${keyName(h,k)} and ${fa} down to ${keyName(mod(h+4),k)}, which lands on ${esc(chordName(H))}.${mn?` To pull toward ${esc(chordName(uns(k.root,'m')))} instead, raise ${keyName(mod(pc(k.root)+10),k)} to ${pretty(spell(k.root,11,7))} and use ${esc(chordName(uns(mapNote(mod(pc(k.root)+7),k),'7')))}.`:''}</p><div class="row"><button data-act="ckpull" data-v="0">Hear it resolve to ${esc(chordName(H))}</button>${mn?`<button data-act="ckpull" data-v="1">To ${esc(chordName(uns(k.root,'m')))}</button>`:''}</div><p class="sm">Tap a note in your key for the chord built on it.</p>${curCard(k)}` }
  const res=resolves(c,k), all=ROOTS.filter(r=>r===mapNote(pc(r),k)).flatMap(r=>[uns(r,'maj'),uns(r,'m')]).filter(x=>!(pc(x.root)===pc(c.root)&&placeOf(x)===placeOf(c))&&(prefs.cany||pcsOf(x).every(p=>key.includes(p)))).map(x=>[x,between(c,x)]).sort((a,b)=>b[1].keep.length-a[1].keep.length||a[1].cost-b[1].cost).slice(0,prefs.cany?9:6);
  const nx=onPath()&&nextUp()||d, mv=mp.ideas=moveIdeas(c,k,nx,mp.mcol), nn=p=>ivs()?ivChord(c,p):pretty(noteIn(c,p)||noteK(p,k));
  return curCard(k)+`<div class="ckcmpb">${picker(c,'cpr','cpt','Chord')}${picker(d,'cqr','cqt','Compare with')}${d?`<p><b>${esc(chordName(c))} to ${esc(chordName(d))}:</b> ${esc(betweenText(c,d))}</p><div class="row"><button data-act="ckboth">Hear both</button><button data-act="ckto">Go to ${esc(chordName(d))}</button>${ckAdds(d)}</div>`:''}</div>
  <div class="row"><h3 class="grow">Moves to try on ${esc(chordName(c))}</h3><label class="mcol sm">Color <select id="mcol"><option value="">Just your key</option>${MODES.map(([n],i)=>i===homeMode(k)?'':`<option value="${i}" ${mp.mcol===i?'selected':''}>${n}</option>`).join('')}</select></label></div>${colorOf(k,mp.mcol).length?`<p class="sm">${MODES[mp.mcol][0]} adds ${joinAnd(colorOf(k,mp.mcol).map(p=>pretty(inMode(p,k,mp.mcol))))} to ${pretty(kv(k))}. ${mv.some(m=>m.tag==='m')?'':'This shape can’t reach it, so try another shape or chord.'}</p>`:''}${mv.length?`<p class="sm">Notes you can reach while holding it. Pentatonic notes are usually the safest, and the blue note adds color.${nx?` The ones that lead into ${esc(chordName(nx))} come first.`:''} Tap a card to hear it, or Add to put it on the chord.</p><div class="ckmv">${mv.map((m,i)=>`<div><button data-act="mvhear" data-i="${i}"><span class="mv"><span><i>${strName(m.s)}</i> ${c.frets[m.s]} ${m.f}${m.lead?'':' '+c.frets[m.s]}</span></span><b>${nn(m.from)} to ${nn(m.p)}</b>${m.tag?`<span class="mtag${m.tag==='b'?' bl':m.tag==='m'?' mo':''}">${m.tag==='b'?'Blue note':m.tag==='m'?MODES[mp.mcol][0]+' note':'Pentatonic'}</span>`:''}<span class="sm">${esc([m.lead,m.name&&'Makes '+m.name].filter(Boolean).join('. ')||(pcsOf(c).includes(m.p)?'Another note of the chord':m.tag==='b'?`Passes to ${pretty(noteK(mod(m.p-1),k))} or ${pretty(noteK(mod(m.p+1),k))}`:'A passing note'))}</span></button><button class="${mvOn(c,m)?'mvon':'rose'}" data-act="mvadd" data-i="${i}" aria-pressed="${mvOn(c,m)}" aria-label="${mvOn(c,m)?'Remove this move':'Add this move'}">${mvOn(c,m)?'Added ✓':'Add'}</button></div>`).join('')}</div>`:'<p class="sm">This shape has no free finger near a note in your key. Try another shape.</p>'}
  ${betweenList(k)}
  ${res.length?`<h3>Where it can resolve</h3><div class="mnear">${res.map(([x,w])=>card(x,w)).join('')}</div>`:''}
  <div class="row"><h3 class="grow">Chords it connects to</h3><div class="chips">${chips([['','In your key'],['1','Any key']],prefs.cany||'','ckany')}</div></div><p class="sm">Most shared notes first. Tap one to see it on the clock with ${esc(chordName(c))}.</p><div class="mnear">${all.map(([x])=>card(x,betweenText(c,x))).join('')}</div>` }
// ---- Ring of modes ----
function modeOf(c,k){ const h=homeMode(k), r=pc(k.root), P=pcsOf(c).map(p=>mod(p-r)); return [0,1,2,3,4,5,6].filter(m=>P.every(p=>MODES[m][1].includes(p))).sort((a,b)=>Math.abs(a-h)-Math.abs(b-h))[0] }
function modesSvg(k){ const f=n=>n.toFixed(1), h=homeMode(k), sel=mp.mode??h, at=(i,r=350)=>{ const a=(-150+i*50)*Math.PI/180; return [500+r*Math.sin(a),500-r*Math.cos(a)] }, cnt=[0,0,0,0,0,0,0]; for(const c of modeSec().chords){ const m=modeOf(c,k); if(m!=null&&m!==h) cnt[m]++ }
  const arc=(a,b,r)=>{ const p=x=>{ x=x*Math.PI/180; return `${f(500+r*Math.sin(x))} ${f(500-r*Math.cos(x))}` }; return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}` };
  let s=`<path class="fam" d="${arc(-167,-33,350)}"/><path class="fam" d="${arc(-17,117,350)}"/><path id="fam0" class="fmp" d="${arc(-150,-50,452)}"/><path id="fam1" class="fmp" d="${arc(0,100,452)}"/><text class="ckm"><textPath href="#fam0" startOffset="50%">Major family</textPath></text><text class="ckm"><textPath href="#fam1" startOffset="50%">Minor family</textPath></text>`; for(let i=0;i<6;i++){ const [x1,y1]=at(i),[x2,y2]=at(i+1), j=MODES[i][1].findIndex((v,n)=>v!==MODES[i+1][1][n]), [tx,ty]=at(i+.5,212); s+=`<path class="med" d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}"/><text class="ckt" x="${f(tx)}" y="${f(ty+8)}">${pretty(modeNote(k.root,i,j))} to ${pretty(modeNote(k.root,i+1,j))}</text>` }
  const S=MODES[sel][1], dot=p=>{ const a=p*Math.PI/6; return [500+122*Math.sin(a),500-122*Math.cos(a)] }; s+=`<circle class="ckring" cx="500" cy="500" r="122"/><path class="ckp" d="M${S.map(p=>dot(p).map(f).join(' ')).join('L')}Z"/>`+S.map((p,i)=>{ const [x,y]=dot(p), nw=!MODES[h][1].includes(p); return `<g class="ckd${nw?' new':''}"><circle cx="${f(x)}" cy="${f(y)}" r="25"/><text x="${f(x)}" y="${f(y+7)}">${ivs()?ivName(p,i+1):pretty(modeNote(k.root,sel,i))}</text></g>` }).join('');
  s+=MODES.map(([n],i)=>{ const [x,y]=at(i); return `<g class="mn md in${i===sel?' me':''}${i===h?' hm':''}" data-act="modego" data-v="${i}" role="button" tabindex="0" aria-label="${pretty(k.root)} ${n}${i===h?', your key':''}${cnt[i]?`, ${cnt[i]} chords lean here`:''}"><circle cx="${f(x)}" cy="${f(y)}" r="78"/><text x="${f(x)}" y="${f(y+(i===h||FAM[i]?0:9))}">${n}</text>${i===h||FAM[i]?`<text class="r${i===h?'':' fl'}" x="${f(x)}" y="${f(y+30)}">${i===h?'your key':FAM[i]}</text>`:''}</g>${cnt[i]?`<g class="mst"><circle cx="${f(x+56)}" cy="${f(y-56)}" r="22"/><text x="${f(x+56)}" y="${f(y-49)}">${cnt[i]}</text></g>`:''}` }).join('');
  const [bx,by]=at(0,500),[dx,dy]=at(6,500); s+=`<text class="ckm" x="${f(bx)}" y="${f(by+6)}">brightest</text><text class="ckm" x="${f(dx)}" y="${f(dy+6)}">darkest</text>`;
  return `<svg id="map" class="ck" viewBox="0 0 1000 1000" role="group" aria-label="Ring of modes on ${pretty(k.root)}">${s}</svg>` }
const modeSec=()=>song.sections.find(s=>s.id===mp.msec)||sec(), modeKey=()=>secKey(modeSec());
// ---- Writing in a mode: recolor a section, or reach the mode's own notes with moves ----
const modeSet=(k,m)=>MODES[m][1].map(x=>mod(x+pc(k.root))), colorOf=(k,m)=>m==null||m===homeMode(k)?[]:modeSet(k,m).filter(p=>!inKeyPcs(k).includes(p));
const inMode=(p,k,m)=>{ const i=modeSet(k,m).indexOf(p); return i<0?mapNote(p,k):modeNote(k.root,m,i) }, modeName=(k,m)=>`${pretty(k.root)} ${m===1||m===4?MODES[m][0].toLowerCase():MODES[m][0]}`;
const KIN=[['maj','m','dim','aug'],['7','maj7','m7','m7b5','mMaj7'],['add9','madd9'],['6','m6'],['9','maj9','m9'],['sus2','sus4'],['5']];
// The chord a scale allows on a root, keeping the flavor of the chord it replaces
function kinOn(c,p,S,k,m){ const fam=KIN.find(g=>g.includes(c.type))||KIN[0]; for(const t of [...new Set([c.type,...fam,...KIN[0]])]) if(T[t].set.every(x=>S.includes(mod(p+x)))) return uns(cleanRoot(inMode(p,k,m)),t); return null }
// Swaps avoid the home chord and whatever already sits on either side, so the section keeps moving
function swapsFor(c,k,m){ const all=modeSec().chords, near=all.flatMap((x,i)=>chordName({...x,custom:''})===chordName({...c,custom:''})?[all[i-1],all[i+1]]:[]).filter(Boolean).map(x=>chordName({...x,custom:''})); const S=modeSet(k,m), col=colorOf(k,m), P=pcsOf(c), fits=P.every(p=>S.includes(p)), r=pc(c.root), home=r===pc(k.root), nm=chordName({...c,custom:''});
  let l=S.map(p=>kinOn(c,p,S,k,m)).filter(x=>x&&chordName(x)!==nm).map(x=>{ const Q=pcsOf(x), sh=Q.filter(p=>P.includes(p)).length, hot=Q.some(p=>col.includes(p)); return {x,sh,hot,s:sh*2+(hot?1.5:0)+(pc(x.root)===r?2.5:0)-(T[x.type].q==='d'||T[x.type].q==='a'?4.6:0)-(!home&&pc(x.root)===pc(k.root)?2.6:0)-(near.includes(chordName(x))?1.2:0)} });
  if(home) l=fits?[]:l.filter(y=>pc(y.x.root)===r); else if(fits) l=l.filter(y=>y.hot&&y.sh);
  return {fits,home,l:l.sort((a,b)=>b.s-a.s).slice(0,3)} }
const rcKey=()=>modeSec().id+'|'+(mp.mode??homeMode(modeKey())), plainName=c=>chordName({...c,custom:''});
function recolor(k,m){ if(mp.rc?.id!==rcKey()) mp.rc={id:rcKey(),pick:{}}; const rows=[], by={}; for(const c of modeSec().chords){ const n=plainName(c); if(by[n]) by[n].n++; else { const s=swapsFor(c,k,m); rows.push(by[n]={name:n,c,n:1,...s}) } }
  for(const r of rows) r.i=mp.rc.pick[r.name]??(r.fits||!r.l.length?-1:0); let prev=null; const after=modeSec().chords.map(c=>{ const r=by[plainName(c)], y=r.l[r.i]; if(!y){ prev=c; return {c,on:false} } const {moves,...rest}=clone(c), s=nearShape(y.x,prev||c), n={...rest,root:y.x.root,type:y.x.type,bass:'',custom:'',frets:s.frets,fingers:s.fingers}; prev=n; return {c:n,on:true,lost:!!c.moves?.length} }); return {rows,after} }
function recolorHtml(k,m){ const s=modeSec(), col=colorOf(k,m), nm=modeName(k,m), sn=esc(s.name)||'this section'; if(!s.chords.length) return `<h3>Make ${sn} ${MODES[m][0]}</h3><p>Add chords to ${sn} first.</p>`;
  const {rows,after}=recolor(k,m), ch=after.filter(x=>x.on).length, has=after.some(x=>pcsOf(x.c).some(p=>col.includes(p))), lost=after.filter(x=>x.lost).length, N=joinAnd(col.map(p=>pretty(inMode(p,k,m)))), shown=rows.filter(r=>r.l.length), still=rows.filter(r=>!r.l.length).map(r=>esc(r.name));
  return `<h3>Make ${sn} ${MODES[m][0]}</h3><p class="sm">Choose a swap for each chord, or keep it. Chords that don’t fit ${nm} start with my best guess.</p><div class="rcs">${shown.map(r=>`<div class="rcrow"><div><b>${esc(r.name)}</b><span class="sm">${r.fits?'Fits already':'Has '+joinAnd(pcsOf(r.c).filter(p=>!modeSet(k,m).includes(p)).map(p=>pretty(noteIn(r.c,p)||mapNote(p,k))))+', not in '+nm}${r.n>1?`. Used ${r.n} times`:''}</span></div><div class="chips">${[[-1,'Keep '+esc(r.name)],...r.l.map((y,i)=>[i,esc(chordName(y.x))])].map(([i,t])=>`<button data-act="rcpick" data-n="${esc(r.name)}" data-i="${i}" aria-pressed="${r.i===i}">${t}</button>`).join('')}</div></div>`).join('')}</div>${still.length?`<p class="sm">${joinAnd(still)} ${still.length===1?'stays':'stay'} as ${still.length===1?'it is':'they are'}.</p>`:''}
  <div class="rcout" id="rcout"><div class="pcs">${after.map(x=>`<span class="pc kp${x.on?' new':''}"><b>${esc(plainName(x.c))}</b></span>`).join('')}</div>${has?'':`<p class="sm">Nothing here has ${N} yet, so it won’t sound ${MODES[m][0]}. Try one of the swaps, or a move below.</p>`}${lost?`<p class="sm">${lost} swapped ${lost===1?'chord has moves that':'chords have moves that'} won’t carry over.</p>`:''}
  <div class="row"><button data-act="rcwas">Hear it as it is</button><button class="pri" data-act="rcnew" ${ch?'':'disabled'}>Hear it in ${MODES[m][0]}</button></div><div class="row"><button class="rose" data-act="rcuse" ${ch?'':'disabled'}>Change ${sn}</button><button data-act="rccopy" ${ch?'':'disabled'}>Make a new section instead</button></div></div>` }
// Moves that reach the mode's notes from the shapes already in the section
function colorMoves(k,m){ const cs=modeSec().chords, col=colorOf(k,m), S=modeSet(k,m), out=[], seen=new Set(); cs.forEach((c,i)=>{ if(!pcsOf(c).every(p=>S.includes(p))||pcsOf(c).some(p=>col.includes(p))) return; const nx=cs[i+1]&&plainName(cs[i+1])!==plainName(c)?cs[i+1]:null; for(const x of moveIdeas(c,k,nx,m).filter(x=>x.tag==='m')){ const g=plainName(c)+c.frets+x.s+x.f+(x.lead||''); if(seen.has(g)) continue; seen.add(g); out.push({...x,c,i,nx,score:x.score+out.filter(y=>y.c===c).length*1.4}) } }); return out.sort((a,b)=>a.score-b.score).slice(0,8) }
function colorHtml(k,m){ const col=colorOf(k,m), N=col.map(p=>pretty(inMode(p,k,m))), l=mp.cmv=colorMoves(k,m), sn=esc(modeSec().name)||'this section'; if(!modeSec().chords.length) return '';
  return `<h3>Reach ${N.length>1?'the '+MODES[m][0]+' notes':N[0]} with a move</h3>${l.length?`<p class="sm">Keep your chords and touch ${joinAnd(N)} on the way through. Tap a card to hear it, or Add to put it on that chord.</p><div class="ckmv">${l.map((x,i)=>`<div><button data-act="cmhear" data-i="${i}"><b>${esc(plainName(x.c))}</b><span class="sm">Chord ${x.i+1} of ${modeSec().chords.length}</span><span class="mv"><span><i>${strName(x.s)}</i> ${x.c.frets[x.s]} ${x.f}${x.lead?'':' '+x.c.frets[x.s]}</span></span><b>${pretty(noteIn(x.c,x.from)||mapNote(x.from,k))} to ${pretty(inMode(x.p,k,m))}</b>${x.lead?`<span class="sm">${esc(x.lead)}</span>`:''}</button>${(on=>`<button class="${on?'mvon':'rose'}" data-act="cmadd" data-i="${i}" aria-pressed="${on}">${on?'Added ✓':'Add'}</button>`)(mvOn(cmNow(x),x))}</div>`).join('')}</div>`:`<p class="sm">None of the shapes in ${sn} can reach ${joinAnd(N)} without letting go. The swaps above are the way in.</p>`}<div class="row"><button data-act="cmclock">Work on ${MODES[m][0]} moves in the pitch clock</button></div>` }
const cmPath=x=>mp.path.findIndex(y=>mp.src?.[y.id]===x.c.id), cmNow=x=>mp.path[cmPath(x)]||x.c;
// Put the section on the path unless that would throw away unsaved work
function secOnPath(){ const s=modeSec(), i=song.sections.indexOf(s); if(s.chords.every(c=>mp.path.some(y=>mp.src?.[y.id]===c.id))) return true; if(mp.path.length&&pending()&&mp.sid===song.id){ toast('Your path has changes you haven’t saved. Save or clear it first.'); return false } traceMap('s:'+i); return true }
const sameNotes=(k,m)=>{ const r=mod(pc(k.root)-[5,0,7,2,9,4,11][m]), M=cleanKey(ROOTS.find(x=>pc(x)===r),'major'), n=cleanKey(ROOTS.find(x=>pc(x)===mod(r+9)),'minor'); return [`${pretty(M)} major`,`${pretty(n)} minor`].filter(x=>x!==modeName(k,m)) };
function modesSide(k){ const h=homeMode(k), sel=mp.mode??h, S=MODES[sel][1].map(x=>mod(x+pc(k.root))), H=MODES[h][1].map(x=>mod(x+pc(k.root))), s=modeSec(), chg=S.map((p,i)=>H.includes(p)?null:`${pretty(modeNote(k.root,sel,i))} instead of ${pretty(modeNote(k.root,h,i))}`).filter(Boolean), nm=i=>`${pretty(k.root)} ${MODES[i][0].toLowerCase()==='major'||MODES[i][0]==='Minor'?MODES[i][0].toLowerCase():MODES[i][0]}`;
  const ch=S.map((p,i)=>onScale(p,S,modeNote(k.root,sel,i))).map(x=>[x,pcsOf(x).filter(p=>!H.includes(p))]), ord=[...ch.filter(x=>x[1].length),...ch.filter(x=>!x[1].length)]; mp.near=ord.map(([x])=>nearShape(x,mp.cur));
  const lean={}; for(const c of s.chords){ const m=modeOf(c,k), n=chordName(c); if(m!==h) (lean[m??'x']??=new Set()).add(n) }
  const say=n=>{ const c=s.chords.find(c=>chordName(c)===n); return pretty(n)+(c.type==='7'?` (or the V of ${keyName(mod(pc(c.root)+5),k)})`:'') };
  const L=Object.entries(lean).map(([m,v])=>`${joinAnd([...v].map(say))}, ${m==='x'?'outside all seven modes':'toward '+MODES[m][0]}`);
  return `<h2>${nm(sel)}</h2><p>${S.map((p,i)=>pretty(modeNote(k.root,sel,i))).join(' ')}</p>${FAMT(sel,'')?`<p><b>${FAMT(sel,pretty(modeNote(k.root,sel,[3,0,6,5,0,1,0][sel])))}</b></p>`:''}<p>${sel===h?'This is your key as written. Pick another mode to see which notes change and which chords that opens up.':`${sel<h?'Brighter':'Darker'} than ${nm(h)}: ${joinAnd(chg)}.`}</p>${sel!==h?`<p class="sm">Same seven notes as ${joinAnd(sameNotes(k,sel))}. What makes it ${MODES[sel][0]} is ${pretty(k.root)} feeling like home, so begin or end on ${esc(chordName(onScale(pc(k.root),S,k.root)))} and keep coming back to it.</p>`:''}<div class="row"><button class="pri" data-act="modehear">Hear the scale</button>${sel!==h?`<button data-act="modevs">Hear it after ${nm(h)}</button>`:''}</div>
  <div class="rnote2"><b>${esc(s.name)||'This section'}</b> ${s.chords.length?L.length?'steps outside your key with '+esc(L.join('; '))+'.':`stays in ${nm(h)}.`:'has no chords yet.'}${L.length&&sel===h?' If a different chord feels like home there, it may be in another key altogether. <button data-act="mokey">Check in Key finder</button>':''}</div>
  ${sel!==h?recolorHtml(k,sel)+colorHtml(k,sel):''}
  <h3>${sel===h?'Chords in your key':'Chords that bring out '+MODES[sel][0]+' come first'}</h3><p class="sm">Tap one to hear it and hold it.</p><div class="mnear">${ord.map(([x,nw],i)=>`<button data-act="mapnear" data-i="${i}" class="${nw.length?'hot':''}"><span class="row"><b>${esc(chordName(x))}</b><span class="rn">${esc(pretty(romanFull(x,k)))}</span></span>${diagram(mp.near[i])}<span class="sm">${nw.length?'Has '+joinAnd(nw.map(p=>pretty(noteIn(x,p)))):'Also in your key'}</span></button>`).join('')}</div><h3>In your hand</h3>${curCard(k)}` }
// ---- Tonnetz (Euler): notes on a grid, fifths across, major thirds up to the right. Major chords point up, minor chords point down ----
MAPS.tonnetz=(()=>{ const m={at:{},nb:{}}; for(let r=0;r<12;r++){ m.at[r+'M']=m.at[r+'m']=1; m.nb[r+'M']=[r+'m',mod(r+9)+'m',mod(r+4)+'m']; m.nb[r+'m']=[r+'M',mod(r+3)+'M',mod(r+8)+'M'] } return m })();
const TS1=184, TH1=159.35, tdist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), tmid=l=>({x:l.reduce((s,p)=>s+p.x,0)/l.length,y:l.reduce((s,p)=>s+p.y,0)/l.length});
// The grid has no edges: build whatever part of it surrounds a point. The tonic note sits at 0,0
function tonGrid(k,at,w,h){ const t=pc(k.root), pts=[], tri=[], ix={}; for(let r=Math.floor(-(at.y+h)/TH1);r<=Math.ceil(-(at.y-h)/TH1);r++) for(let c=Math.floor((at.x-w)/TS1-r/2);c<=Math.ceil((at.x+w)/TS1-r/2);c++) pts.push(ix[c+','+r]={c,r,p:mod(t+7*c+4*r),x:(c+r/2)*TS1,y:-r*TH1});
  for(const a of pts){ const b=ix[(a.c+1)+','+a.r]; if(!b) continue; for(const [q,o] of [['M',ix[a.c+','+(a.r+1)]],['m',ix[(a.c+1)+','+(a.r-1)]]]) if(o) tri.push({id:a.p+q,pts:[a,b,o],...tmid([a,b,o])}) }
  return {pts,tri} }
// A chord's notes as the tightest cluster on the grid, near where the hand last was
const tonBase=(c,pts)=>{ const id=placeOf(c), t=id&&onMap(id,'tonnetz')?pts.filter(q=>triad(id).includes(q.p)):pts; return {...tmid(t.length?t:pts),base:t} };
function tonPlace(c,G,ref){ let best=null; const P=pcsOf(c); for(const r of G.pts) if(r.p===pc(c.root)){ const got=[r], left=new Set(P.filter(p=>p!==r.p)); let cost=0;
    while(left.size){ let b=null; for(const q of G.pts) if(left.has(q.p)){ const d=got.reduce((s,g)=>s+tdist(g,q),0)/got.length; if(!b||d<b.d-.01) b={q,d} } if(!b) break; got.push(b.q); left.delete(b.q.p); cost+=b.d }
    if(left.size) continue; const m=tmid(got), t=cost+tdist(tonBase(c,got),ref); if(!best||t<best.t-.01) best={t,pts:got,...m} } return best }
// Where a chord sits on a path: the middle of its basic triangle. Sus chords have none, so they sit on the middle note of their line
const tonSpot=(c,k,ref)=>{ const pl=tonPlace(c,tonGrid(k,ref,560,480),ref); return {pts:pl.pts,...tonBase(c,pl.pts)} }, tonKey=c=>onMap(placeOf(c),'tonnetz')?placeOf(c):chordName(c), TON0={x:92,y:-40}, SPAN=[[3.5*TS1,TH1],[1.5*TS1,-3*TH1]];
// Every step goes to the nearest copy of the next chord. A move already drawn is not drawn again further off, only thickened.
// lap: true when the chords come back to the first one on a different copy of it
function tonWalk(k){ const p=mp.path, st=[], segs={}; if(!p.length) return {st,segs:[]}; let raw=mp.t0||TON0; p.forEach((c,i)=>{ const a=st[i-1]; if(!i) st.push(tonSpot(c,k,raw)); else { const e=tonKey(p[i-1])+'>'+tonKey(c); if(tonKey(p[i-1])===tonKey(c)) st.push({...a}); else { const g=segs[e]??={a,b:tonSpot(c,k,a),n:0}; g.n++; st.push(g.b) } } });
  const e0=tonKey(p.at(-1))+'>'+tonKey(p[0]); if(p.length>2&&p.length<17&&tonKey(p.at(-1))!==tonKey(p[0])&&!segs[e0]) segs[e0]={a:st.at(-1),b:tonSpot(p[0],k,st.at(-1)),n:1,back:true};
  let lap=null; const f=tonKey(p[0]); if(new Set(p.map(tonKey)).size>2){ const o=tonSpot(p[0],k,raw); let r=o; for(const c of p.slice(1)) r=tonSpot(c,k,r); if(tonKey(p.at(-1))!==f&&segs[e0]?.back) r=tonSpot(p[0],k,r); if(tonKey(p.at(-1))===f||segs[e0]?.back) lap=tdist(r,o)>60; }
  return {st,segs:Object.values(segs),lap} }
// Fit the drawn path, or the held chord, in the window
function tonFit(k,w){ const l=w.st.length?[...w.st,...w.segs.map(g=>g.b)]:[tonSpot(mp.cur,k,TON0)], xs=l.map(p=>p.x), ys=l.map(p=>p.y), a=Math.min(...xs), b=Math.max(...xs), c=Math.min(...ys), d=Math.max(...ys); mp.vw={x:(a+b)/2,y:(c+d)/2,z:Math.min(2,Math.max(1,(b-a+300)/1000,(d-c+260)/860))} }
const tonBox=v=>`${(v.x-500*v.z).toFixed(1)} ${(v.y-430*v.z).toFixed(1)} ${1000*v.z} ${860*v.z}`;
function tonInner(k,play=-1){ const W=tonWalk(k), st=W.st; mp.lap=W.lap; mp.back=W.segs.some(g=>g.back); if(!mp.vw||mp.vk!==kv(k)){ mp.vk=kv(k); tonFit(k,W) } const v=mp.vw; if(play>=0&&st[play]&&(Math.abs(st[play].x-v.x)>440*v.z||Math.abs(st[play].y-v.y)>370*v.z)){ v.x=st[play].x; v.y=st[play].y }
  mp.dn={x:v.x,y:v.y}; const G=tonGrid(k,v,500*v.z+320,430*v.z+320), key=inKeyPcs(k), f=n=>n.toFixed(1), id=p=>f(p.x)+' '+f(p.y), vis=p=>Math.abs(p.x-v.x)<500*v.z+520&&Math.abs(p.y-v.y)<430*v.z+520;
  let li=-1; mp.path.forEach((c,i)=>{ if(chordName(c)===chordName(mp.cur)) li=i }); const c=play>=0?mp.path[play]:mp.cur, tp=mp.tp&&mp.tp.n===chordName(c)?mp.tp:null, me=play>=0?st[play]:tonSpot(c,k,tp||(li>=0?st[li]:st.at(-1))||mp.t0||TON0), own=new Set(me.pts.map(id)), on=q=>own.has(id(q));
  let s=G.tri.map(t=>{ const x=chordAt(t.id,k), n=chordName(x), inn=triad(t.id).every(p=>key.includes(p)), sel=t.pts.every(on); return `<g class="mn tt${inn?' in':''}${sel?' me':''}${t.id===homeId(k)?' hm':''}${sel&&play>=0?' now':''}" data-act="mapgo" data-v="${esc(t.id)}" data-n="${esc(t.id)}" data-p="${f(t.x)} ${f(t.y)}" role="button" tabindex="-1" aria-label="${esc(n)}, ${esc(pretty(romanFull(x,k)))}${sel?', selected':''}"><path d="M${t.pts.map(id).join('L')}Z"/><text x="${f(t.x)}" y="${f(t.y+(t.id.at(-1)==='M'?6:13))}">${esc(n)}</text></g>` }).join('');
  s+=me.pts.flatMap((a,i)=>me.pts.slice(i+1).filter(b=>tdist(a,b)<TS1+2).map(b=>`<path class="tedge${play>=0?' now':''}" d="M${id(a)}L${id(b)}"/>`)).join('');
  // When two chords touch at a single note, the line runs through that note
  const draw=({a,b,n,back},dx=0,dy=0,gh='')=>{ const A={x:a.x+dx,y:a.y+dy}, B={x:b.x+dx,y:b.y+dy}, sh=a.base.filter(p=>b.base.some(q=>id(p)===id(q))), via=sh.length===1&&tdist(sh[0],a)>40&&tdist(sh[0],b)>40?{x:sh[0].x+dx,y:sh[0].y+dy}:null, rev=W.segs.some(g=>id(g.a)===id(b)&&id(g.b)===id(a)), L=tdist(A,B)||1, o=rev&&!via?Math.min(26,L*.18):0, M={x:(A.x+B.x)/2-(B.y-A.y)/L*o*2,y:(A.y+B.y)/2+(B.x-A.x)/L*o*2}, m=via?{x:via.x*.42+B.x*.58,y:via.y*.42+B.y*.58}:{x:(A.x+B.x+2*M.x)/4,y:(A.y+B.y+2*M.y)/4}, F=via||A;
    return `<path class="mline${gh}${back?' bk':''}" stroke-width="${gh?5:7+Math.min(3,n-1)*2.5}" d="M${id(A)}${via?'L'+id(via)+'L':'Q'+id(M)+' '}${id(B)}"/><path class="marr${gh}" transform="translate(${id(m)}) rotate(${f(Math.atan2(B.y-F.y,B.x-F.x)*180/Math.PI)})" d="M-10 -14L15 0L-10 14Z"/>` };
  const [u,w]=SPAN, R=Math.ceil((1000*v.z+900)/500)+Math.ceil((Math.abs(v.x)+Math.abs(v.y))/480); for(let i=-R;i<=R;i++) for(let j=-R;j<=R;j++) if(i||j){ const dx=i*u[0]+j*w[0], dy=i*u[1]+j*w[1]; for(const g of W.segs) if(vis({x:g.a.x+dx,y:g.a.y+dy})||vis({x:g.b.x+dx,y:g.b.y+dy})) s+=draw(g,dx,dy,' gh') }
  s+=W.segs.map(g=>draw(g)).join('');
  s+=G.pts.map(q=>{ const n=pretty((on(q)&&noteIn(c,q.p))||mapNote(q.p,k)); return `<g class="ckn tn${key.includes(q.p)?' in':''}${on(q)?' a':''}${on(q)&&play>=0?' now':''}"><circle cx="${f(q.x)}" cy="${f(q.y)}" r="${on(q)?32:27}"/><text x="${f(q.x)}" y="${f(q.y+9)}">${esc(n)}</text></g>` }).join('');
  const pill=(p,x,cls)=>{ const t=placeOf(x), tr=onMap(t), n=tr?chordName(chordAt(t,k)):chordName(x), w=26+n.length*15, y=p.y+(!tr?58:t.at(-1)==='M'?-3:3); return `<g class="tpill ${cls}"><rect x="${f(p.x-w/2)}" y="${f(y-22)}" width="${w}" height="44" rx="22"/><text x="${f(p.x)}" y="${f(y+9)}">${esc(n)}</text></g>` }, done=new Set([id(me)]), ends=[...st.map((p,i)=>[p,i]),...W.segs.flatMap(g=>[g.a,g.b]).map(p=>[p,st.findIndex(q=>id(q)===id(p))]),...W.segs.filter(g=>g.back).map(g=>[g.b,0])];
  for(const [p,i] of ends) if(i>=0&&!done.has(id(p))){ done.add(id(p)); s+=pill(p,mp.path[i],'') } if(st.some(p=>id(p)===id(me))) s+=pill(me,c,play>=0?'now':'me');
  if(st.length>1){ const y=st[0].y+(placeOf(mp.path[0])?.at(-1)==='M'?38:-38); s+=`<g class="mst"><circle cx="${f(st[0].x)}" cy="${f(y)}" r="15"/><text x="${f(st[0].x)}" y="${f(y+7)}">1</text></g>` }
  return s }
function tonSvg(k,play){ const s=tonInner(k,play); return `<svg id="map" class="ck tz" viewBox="${tonBox(mp.vw)}" role="group" aria-label="Tonnetz, drag to move">${s}</svg>` }
function tonDraw(play){ const e=$('map'); if(!e?.classList.contains('tz')) return; e.innerHTML=tonInner(mapKey(),play); e.setAttribute('viewBox',tonBox(mp.vw)) }
let td=null; const tz=new Map();
$('lib').addEventListener('pointerdown',e=>{ const g=e.target.closest('#map.tz'); if(!g||e.button) return; tz.set(e.pointerId,{x:e.clientX,y:e.clientY}); const l=[...tz.values()]; td={far:td?.far||tz.size>1,x:e.clientX,y:e.clientY,vx:mp.vw.x,vy:mp.vw.y,z:mp.vw.z,gap:l.length>1?Math.hypot(l[0].x-l[1].x,l[0].y-l[1].y):0} });
addEventListener('pointermove',e=>{ if(!td||!tz.has(e.pointerId)) return; const g=$('map'); if(!g?.classList.contains('tz')){ td=null; tz.clear(); return } tz.set(e.pointerId,{x:e.clientX,y:e.clientY}); const l=[...tz.values()], v=mp.vw;
  if(l.length>1){ v.z=Math.min(2.4,Math.max(.7,td.z*td.gap/Math.max(20,Math.hypot(l[0].x-l[1].x,l[0].y-l[1].y)))) } else { const dx=e.clientX-td.x, dy=e.clientY-td.y; if(!td.far&&Math.hypot(dx,dy)<9) return; td.far=true; const q=g.getScreenCTM()?.a||1; v.x=td.vx-dx/q; v.y=td.vy-dy/q }
  if(!playing&&(tdist(v,mp.dn)>260||l.length>1)) tonDraw(); else g.setAttribute('viewBox',tonBox(v)) });
const tonUp=e=>{ if(!tz.delete(e.pointerId)||!td) return; if(tz.size){ const p=[...tz.values()][0]; td={...td,x:p.x,y:p.y,vx:mp.vw.x,vy:mp.vw.y,z:mp.vw.z,far:true}; return } if(td.far){ tdrag=performance.now(); if(!playing) tonDraw(); } td=null }; let tdrag=-1e9; addEventListener('pointerup',tonUp); addEventListener('pointercancel',tonUp);
$('lib').addEventListener('click',e=>{ if(performance.now()-tdrag<300&&e.target.closest('#map.tz')){ e.preventDefault(); e.stopPropagation() } },true);
function tonWords(c,k){ const P=pcsOf(c), n=esc(chordName(c)), t=Object.keys(MAPS.tonnetz.at).filter(id=>triad(id).every(p=>P.includes(p))), N=p=>pretty(noteIn(c,p)||spellInKey(p,k)), used=new Set(t.flatMap(triad)), ex=P.filter(p=>!used.has(p)), names=joinAnd(t.map(id=>esc(chordName(chordAt(id,k)))));
  if(t.length===1&&!ex.length) return 'Cross any edge and two notes stay while one moves.'; if(t.length) return `${n} is ${t.length===1?'the '+names+' triangle':t.length+' triangles joined together, '+names}${ex.length?', plus '+joinAnd(ex.map(N)):''}.`;
  if(P.length===2) return `${n} is a single edge. It could open into a major or a minor triangle.`; const line=(st)=>P.find(p=>P.every((_,i)=>P.includes(mod(p+st*i)))), l=[[7,'fifths'],[4,'major thirds'],[3,'minor thirds']].find(([x])=>line(x)!==undefined);
  return l?`${n} is a straight line of ${l[1]}, ${P.map((_,i)=>N(mod(line(l[0])+l[0]*i))).join(' ')}. It never closes into a triangle, so it ${l[0]===7?'wants to fall to one side':'can lead several ways'}.`:`${n} does not close into a triangle.` }
const routeList=k=>mp.routes?.length>1?`<h3>${mp.ways} ways, ${mp.routes[0].length-1} moves each</h3>${mp.ways>8?`<p class="sm">These 8 stay closest to ${pretty(kv(k))}.</p>`:''}<div class="chips rts">${mp.routes.map((p,i)=>`<button data-act="maproute" data-i="${i}" aria-pressed="${i===mp.ri}">${p.slice(1,-1).map(id=>esc(chordName(chordAt(id,k)))).join(', ')}</button>`).join('')}</div>`:'';
function tonSide(k){ const c=mp.cur, P=pcsOf(c), l=Object.keys(MAPS.tonnetz.at).map(id=>chordAt(id,k)).filter(x=>!(pc(x.root)===pc(c.root)&&x.type===c.type)).map(x=>[x,between(c,x)]).filter(x=>x[1].keep.length>1).sort((a,b)=>b[1].keep.length-a[1].keep.length||a[1].cost-b[1].cost).slice(0,6); mp.near=l.map(([x])=>nearShape(x,c));
  return curCard(k,onMap(placeOf(c))?`<div class="row"><button class="${mp.to?'rose':''}" data-act="mapto" aria-pressed="${mp.to}">${mp.to?'Cancel route':'Route to…'}</button></div>${mp.to?'<p class="rnote">Now tap the chord you want to end on.</p>':''}`:'')+`<div class="rnote2">${tonWords(c,k)}</div>${mp.lap!=null?`<div class="rnote2"><b>Your path:</b> ${mp.lap?`it lands on a different copy of ${esc(chordName(mp.path[0]))}. The chords travel all the way around the grid instead of turning back. The faint lines carry on from there, so drag along them to keep going.${mp.back?' The dashed line is the step from your last chord back to the first.':''}`:`it comes back to the same ${esc(chordName(mp.path[0]))} it started from.${mp.back?' The dashed line is the step back to the start.':''}`}</div>`:''}<div class="ckcmpb">${picker(c,'cpr','cpt','Chord')}</div>${routeList(k)}
  <h3>One step away</h3><p class="sm">Chords that share two or more notes. Shapes are picked to stay close to the one you’re holding.</p><div class="mnear">${l.map(([x],i)=>`<button data-act="mapnear" data-i="${i}"><span class="row"><b>${esc(chordName(x))}</b><span class="rn">${esc(pretty(romanFull(x,k)))}</span></span>${diagram(mp.near[i])}<span class="sm">${esc(betweenText(c,x))}</span></button>`).join('')}</div>` }
// ---- Fretboard neighbors: how much the hand has to do between two shapes ----
function grips(c){ const g={}; c.frets.forEach((f,s)=>{ if(f>0){ const n=c.fingers[s]||'', o=g[(n||'s'+s)+'@'+f]??={n,f,s:[]}; o.s.push(s) } }); return Object.values(g) }
const fgName=n=>n==='T'?'thumb':n;
function handMove(a,b){ const A=grips(a), B=grips(b), stay=b.frets.filter((f,i)=>f>=0&&f===a.frets[i]).length, d0=A[0]&&B[0]?B[0].f-A[0].f:0;
  let mute=0; b.frets.forEach((f,i)=>{ if((f<0)!==(a.frets[i]<0)) mute++ });
  if(d0&&!a.frets.includes(0)&&!b.frets.includes(0)&&A.length===B.length&&b.frets.every((f,i)=>f<0?a.frets[i]<0:a.frets[i]>0&&f-a.frets[i]===d0)) return {cost:.7+.25*Math.abs(d0),n:0,slide:d0,stay,txt:`Slide the whole shape ${d0>0?'up':'down'} ${Math.abs(d0)} ${Math.abs(d0)===1?'fret':'frets'}`};
  const usedA=new Set(), keep=[], swap=[], move=[], add=[]; let cost=mute*.12; const rest=[];
  for(const pass of [1,0]) for(const y of B){ if(y.x) continue; const x=A.find(x=>!usedA.has(x)&&x.f===y.f&&x.s.some(s=>y.s.includes(s))&&(!pass||x.n===y.n)); if(x){ usedA.add(x); y.x=1; if(x.n===y.n) keep.push(y.n); else { swap.push(y.n); cost+=.55 } } }
  for(const y of B) if(!y.x) rest.push(y);
  for(const y of rest){ const x=A.find(x=>!usedA.has(x)&&x.n===y.n); if(y.s.length>1) cost+=.5; if(x){ usedA.add(x); move.push(y.n); cost+=.75+.22*Math.min(7,Math.abs(x.f-y.f)+.6*Math.abs(x.s[0]-y.s[0])) } else { add.push(y.n); cost+=.95 } }
  const lift=A.filter(x=>!usedA.has(x)).map(x=>x.n).filter(n=>!swap.includes(n)); cost+=lift.length*.25;
  const W=(v,l)=>l.length?`${v} ${joinAnd(l.map(fgName).filter(Boolean).sort())}`:'', t=[W('Keep',keep),W('Move',move),W('Add',add),W('Switch held notes to',swap),W('Lift',lift)].filter(Boolean);
  return {cost,n:move.length+add.length+swap.length,stay,txt:t.join('. ')||'Nothing moves'} }
const handShort=m=>m.slide?'slide '+(m.slide>0?'up ':'down ')+Math.abs(m.slide):!m.n?'just lift':m.n===1?'1 finger':m.n+' fingers', handText=m=>`${m.txt}.${m.stay?` ${m.stay} ${m.stay===1?'string rings':'strings ring'} on.`:''}`;
function handNear(c,k){ const key=inKeyPcs(k), tri=prefs.fnt==='tri', types=tri?['maj','m']:['maj','m','7','maj7','m7','add9','sus2','sus4','madd9','6'], best=new Map(), nc=chordName(c), put=(x,s,i,mine)=>{ if(s.frets.join()===c.frets.join()) return; const n=chordName(x), m=handMove(c,s), t=m.cost+i*.07-(mine?.25:0), o=best.get(n); if(!o||t<o.t) best.set(n,{t,m,mine:mine||o?.mine&&t>o.t,c:{id:uid(),root:x.root,type:x.type,bass:x.bass||'',custom:'',frets:[...s.frets],fingers:[...s.fingers]}}) };
  for(let r=0;r<12;r++) for(const y of types){ const root=spellInKey(r,k), v=[uns(root,y)]; if(!tri&&(y==='maj'||y==='m')) v.push(uns(root,y,cleanRoot(spell(root,y==='m'?3:4,3))),uns(root,y,cleanRoot(spell(root,7,5)))); if(!prefs.cany&&!pcsOf(v[0]).every(p=>key.includes(p))) continue;
    for(const x of v) if(chordName(x)!==nc) shapesFor(x).slice(0,16).forEach((s,i)=>put(x,s,i)) }
  for(const s of song.sections) for(const x of s.chords) if(!x.custom&&x.frets.some(f=>f>=0)&&chordName(x)!==nc&&(!tri||x.type==='maj'||x.type==='m')) put(x,x,0,true);
  const per={}; return [...best.values()].sort((a,b)=>a.t-b.t).filter(x=>(per[pc(x.c.root)]=(per[pc(x.c.root)]||0)+1)<=2).slice(0,8) }
function handSvg(k,l,play){ const c=mp.cur, X=[130,500,870], Y=[152,540,928], at=[[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1],[0,0]].map(([a,b])=>[X[a],Y[b]]), card=(x,[cx,cy],foot,cls,i)=>`<g class="hc ${cls}"${i==null||play?'':` data-act="mapnear" data-i="${i}" role="button" tabindex="0" aria-label="${esc(chordName(x))}, ${esc(foot)}"`}><rect x="${cx-122}" y="${cy-148}" width="244" height="296" rx="22"/><text class="hn" x="${cx}" y="${cy-108}">${esc(chordName(x))}</text>${diagram(x,{attr:`x="${cx-98}" y="${cy-98}" width="196" height="200" style="width:196px;height:200px;max-width:none"`})}<text class="hf" x="${cx}" y="${cy+130}">${esc(foot)}</text></g>`;
  let s=''; l.forEach((x,i)=>{ const j=(i+1)%8, y=l[j]; if(y&&i!==j&&Math.min(handMove(x.c,y.c).cost,handMove(y.c,x.c).cost)<=1.6) s+=`<path class="hl2" d="M${at[i].join(' ')}L${at[j].join(' ')}"/>` });
  s+=l.map((x,i)=>`<path class="hl" stroke-width="${(4+Math.max(0,3-x.m.cost)*6).toFixed(1)}" d="M500 540L${at[i].join(' ')}"/>`).join('')+l.map((x,i)=>card(x.c,at[i],handShort(x.m),x.mine?'mine':'',i)).join('')+card(c,[500,540],play?'playing':'in your hand',play?'me now':'me');
  return `<svg id="map" class="ck" viewBox="0 0 1000 1080" role="group" aria-label="Shapes near ${esc(chordName(c))}">${s}</svg>` }
function handSide(k,l){ const c=mp.cur, d=mp.cmp, to=d?shapesFor(d).map((s,i)=>({c:{id:uid(),root:d.root,type:d.type,bass:d.bass||'',custom:'',frets:[...s.frets],fingers:[...s.fingers]},m:handMove(c,s),i})).concat(d.frets.some(f=>f>=0)?[{c:clone(d),m:handMove(c,d),i:0}]:[]).filter((x,i,a)=>a.findIndex(y=>y.c.frets.join()===x.c.frets.join())===i).sort((a,b)=>a.m.cost+a.i*.07-b.m.cost-b.i*.07).filter((x,i,a)=>{ const g=y=>y.c.frets.map(f=>f>0?f:'').join(); return a.findIndex(y=>g(y)===g(x))===i||x.c.frets.join()===d.frets.join() }).slice(0,6):[]; mp.near=l.map(x=>x.c); mp.tos=to.map(x=>x.c); const n=d&&esc(chordName(d));
  const card=(x,i,act,on,tag)=>`<button data-act="${act}" data-i="${i}" aria-pressed="${!!on}"><span class="row"><b>${esc(chordName(x.c))}</b><span class="rn">${esc(pretty(romanFull(x.c,k)))}</span></span>${diagram(x.c)}<span class="sm">${esc(handText(x.m))}</span>${tag?'<span class="mtag">In your song</span>':''}</button>`;
  return curCard(k)+`<div class="ckcmpb">${picker(d,'cqr','cqt','Going to')}${d?`<p><b>${esc(chordName(c))} to ${n}:</b> ${esc(handText(handMove(c,d)))}</p><div class="row"><button data-act="ckboth">Hear both</button><button data-act="ckto">Go to ${n}</button>${ckAdds(d)}</div>`:`<p class="sm">Choose a chord to find the easiest way to reach it from here.</p>`}</div>
  ${d&&to.length?`<h3>Easiest shapes for ${n}</h3><p class="sm">Tap one to use it and hear the change.</p><div class="mnear">${to.map((x,i)=>card(x,i,'hto',x.c.frets.join()===d.frets.join())).join('')}</div>`:''}
  <h3>Easiest chords to reach</h3><div class="mnear">${l.map((x,i)=>card(x,i,'mapnear',false,x.mine)).join('')}</div>` }
function mapShow(i){ const k=mapKey(), e=$('map'), c=mp.path[i]; if(!e||!c) return; mp.shown=true; if(prefs.map==='tonnetz') tonDraw(i); else { const o=mp.cur; mp.cur=c; e.outerHTML=handSvg(k,handNear(c,k),true); mp.cur=o } }
function mapBack(){ if(!mp.shown) return; mp.shown=false; const e=$('map'), k=mapKey(); if(!e||!mp.cur) return; if(prefs.map==='tonnetz') tonDraw(); else if(prefs.map==='hands'){ const l=handNear(mp.cur,k); mp.near=l.map(x=>x.c); e.outerHTML=handSvg(k,l) } else if(prefs.map==='clock') e.outerHTML=clockSvg(k) }
// ---- Key finder: which key a set of chords points to, and why ----
let K={src:null,text:'',cs:[],bad:[],r:'C',t:'maj',song:null,sig:''}, kres=[];
const KALIAS={M:'maj',maj:'maj',Maj:'maj',major:'maj',min:'m',mi:'m','-':'m',minor:'m',min7:'m7',mi7:'m7','-7':'m7',M7:'maj7',Maj7:'maj7',ma7:'maj7','Δ':'maj7','Δ7':'maj7',M9:'maj9',Maj9:'maj9',sus:'sus4','7sus':'7sus4','9sus':'9sus4','2':'sus2',add2:'add9',madd9:'madd9',madd2:'madd9','°':'dim',o:'dim','°7':'dim7',o7:'dim7','ø':'m7b5','ø7':'m7b5','+':'aug','+7':'7#5','-7b5':'m7b5',min7b5:'m7b5',dom7:'7',min6:'m6',min9:'m9','69':'69'};
function readChord(x){ x=x.replace(/♯/g,'#').replace(/♭/g,'b'); const m=x.match(/^([A-Ga-g][b#]?)(.*?)(?:\/([A-Ga-g][b#]?))?$/); if(!m) return null; const type=SUF[m[2]]??KALIAS[m[2]]??SUF[m[2].replace(/[()]/g,'')], up=s=>cleanRoot(s[0].toUpperCase()+s.slice(1)); return type?{root:up(m[1]),type,bass:m[3]?up(m[3]):''}:null }
function readChords(text){ const cs=[], bad=[]; for(const x of text.split(/[\s,|;→>–—]+/)) if(x&&!/^[-x%.:]+$/i.test(x)&&!/^n\.?c\.?$/i.test(x)){ const c=readChord(x); c?cs.push(c):bad.push(x) } return {cs,bad} }
// The V chord of a key, and chords that act as the V of something else
const isDom=c=>['maj','7','9','13','7sus4','9sus4','7b9','7#9','7#5'].includes(c.type);
function judge(c,next,k){ const key=inKeyPcs(k), P=pcsOf(c), r=mod(pc(c.root)-pc(k.root)), base=placeOf(c), tri=base&&onMap(base,'fifths')?triad(base):P, n=chordName({...c,custom:''}), kn=pretty(kv(k));
  if(P.every(p=>key.includes(p))) return {f:1};
  if(k.mode==='minor'&&((r===7&&isDom(c))||(r===11&&T[c.type].q==='d'))) return {f:.95,why:`${n} raises ${pretty(spellInKey(mod(pc(k.root)+10),k))} to ${pretty(spell(k.root,11,7))}, which is normal in minor`};
  const to=mod(pc(c.root)+5), goal=next&&pc(next.root)===to&&next, inn=key.includes(to)&&to!==pc(k.root);
  if(isDom(c)&&goal&&inn) return {f:.6,why:`${n} is the V of ${chordName({...goal,custom:'',bass:''})}`};
  if(tri.every(p=>key.includes(p))) return {f:.75,why:`${n} sits in ${kn}, with one added note from outside`};
  const other={root:k.root,mode:k.mode==='major'?'minor':'major'}, ok=inKeyPcs(other); if(k.mode==='major'&&tri.every(p=>ok.includes(p))) return {f:.45,why:`${n} is borrowed from ${pretty(kv(other))}`};
  if(k.mode==='minor'&&r===5&&T[c.type].q==='M') return {f:.5,why:`${n} is the major IV, a Dorian sound`};
  if(k.mode==='minor'&&r===0&&T[c.type].q==='M') return {f:.4,why:`${n} is the home chord turned major`};
  if(isDom(c)&&inn) return {f:.35,why:`${n} could be the V of ${keyName(to,k)}`};
  return {f:0,why:`${n} is outside ${kn}`} }
function findKeys(cs){ if(!cs.length) return []; const w=cs.map(c=>c.beats||4), W=w.reduce((a,b)=>a+b,0), out=[]; for(const [mode,roots] of [['major',MAJOR_KEYS],['minor',MINOR_KEYS]]) for(const root of roots){ const k={root,mode}, h=pc(root), open=c=>T[c.type].deg[3]===undefined&&T[c.type].deg[4]===undefined, home=c=>pc(c.root)===h&&(open(c)||T[c.type].q===(mode==='major'?'M':'m')), J=cs.map((c,i)=>judge(c,cs[i+1]||cs[0],k)), a=cs[0], z=cs.at(-1), n=chordName(uns(root,mode==='major'?'maj':'m')), clues=[]; let s=10-13*J.reduce((t,x,i)=>t+(1-x.f)*w[i],0)/W;
    const share=cs.reduce((t,c,i)=>t+(home(c)?w[i]:0),0)/W; if(share) s+=share*2; else s-=2.2;
    if(cs.length>1&&home(a)&&home(z)){ s+=3.5; clues.push(kName(a)===kName(z)?`Starts and ends on ${kName(a)}`:`Starts on ${kName(a)} and ends on ${kName(z)}`) } else if(home(a)){ s+=1.5; clues.push(`Starts on ${kName(a)}`) } else if(cs.length>1&&home(z)){ s+=1.2; clues.push(`Ends on ${kName(z)}`) }
    let v=0, p=0, vn=''; cs.forEach((c,i)=>{ const x=cs[i+1]; if(!x||!home(x)) return; const d=mod(pc(c.root)-h); if(d===7&&isDom(c)){ v++; vn=chordName({...c,custom:'',bass:''}) } else if((d===5&&T[c.type].q!=='d')||d===10) p++ });
    if(v){ s+=Math.min(2.4,v*1.2); clues.push(`${vn} resolves to ${n}`) } s+=Math.min(.6,p*.3);
    if(cs.length>2&&!home(z)&&mod(pc(z.root)-h)===7&&isDom(z)&&J.at(-1).f>=.9){ s+=.9; clues.push(home(a)?`${kName(z)} at the end leads back to ${kName(a)}`:`Ends on ${kName(z)}, the V, which pulls toward ${n}`) }
    if(!share) clues.push(`${n} itself never appears`);
    out.push({k,s,J,n,clues,belong:J.filter(x=>x.f>=.9).length}) } return out.sort((x,y)=>y.s-x.s) }
const kSources=()=>[...(mp.path.length?[['path','My path on the map']]:[]),...song.sections.map(s=>['s:'+s.id,s.name||'Untitled',s.chords.length]).filter(x=>x[2]).map(([a,b])=>[a,b]),...(song.sections.filter(s=>s.chords.length).length>1?[['all','Whole song']]:[])];
const kFrom=v=>v==='path'?mp.path:v==='all'?song.sections.flatMap(s=>s.chords):v?.startsWith('s:')?song.sections.find(s=>'s:'+s.id===v)?.chords||[]:null;
function kEdit(){ K.src='own'; K.song=song.id; K.bad=[]; K.text=K.cs.map(kName).join('  '); render() }
const kName=c=>chordName({...c,custom:''});
function kLoad(v){ const cs=kFrom(v); K.src=v; K.song=song.id; if(cs){ K.cs=snap(cs); K.text=cs.map(kName).join('  '); K.bad=[] } }
function keyPage(){ const S=kSources(); if(K.song!==song.id||(K.src!=='own'&&(!S.some(x=>x[0]===K.src)))) kLoad(S.some(x=>x[0]==='s:'+sec().id)?'s:'+sec().id:S[0]?.[0]||'own'); else if(K.src!=='own') kLoad(K.src); if(K.src==='own'&&K.song!==song.id) K.song=song.id;
  $('lib').innerHTML=`<div class="row"><p class="grow">Pick a section or type your chords to see which keys they fit.</p></div><div class="build kin"><div class="row"><label class="f">Look at<select id="ksrc">${S.map(([v,n])=>`<option value="${esc(v)}" ${v===K.src?'selected':''}>${esc(n)}</option>`).join('')}<option value="own" ${K.src==='own'?'selected':''}>Chords I type</option></select></label><label class="f grow">Chords, in order<input id="ktext" value="${esc(K.text)}" placeholder="G  Em  Am  D" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label></div>
  <div class="row"><select id="kr" aria-label="Root to add">${ROOTS.filter(r=>r!=='Gb').map(r=>`<option value="${r}" ${r===K.r?'selected':''}>${pretty(r)}</option>`).join('')}</select><select id="kt" aria-label="Chord type to add">${typeOpts(K.t)}</select><button data-act="kadd">Add chord</button><button data-act="kback">Remove last</button><button data-act="kclear">Clear</button></div></div><div id="kout"></div>`; drawKey() }
function drawKey(){ const o=$('kout'); if(!o) return; const cs=K.cs, long12=cs.length>12, bad=K.bad.length?`<p class="sm">I couldn’t read ${joinAnd(K.bad.map(x=>'“'+esc(x)+'”'))}. Try names like F♯m, Cadd9 or D/F♯.</p>`:''; kres=findKeys(cs);
  if(!cs.length){ o.innerHTML=bad||'<p>Add a few chords to begin. Three or more give the clearest answer.</p>'; return }
  const top=kres[0], l=kres.filter((x,i)=>i<4&&(i<2||top.s-x.s<5)), close=l.filter(x=>top.s-x.s<1.6), src=K.src==='all'?'song':K.src?.startsWith('s:')?song.sections.find(s=>'s:'+s.id===K.src):null, now=src==='song'?song.key:src?secKey(src):null, to=src==='song'?'the song':src?esc(src.name)||'this section':'', key=x=>pretty(kv(x));
  const card=(x,i)=>{ const out=x.J.map((j,n)=>j.why).filter((w,n,a)=>w&&a.indexOf(w)===n), set=now&&kv(now)===kv(x.k), dl=x.k.mode==='major'?0:3;
    return `<div class="prog kcard${i?'':' best'}" id="kc-${i}"><div class="row"><h3 class="grow">${key(x.k)}</h3><span class="mtag${close.includes(x)&&!i?' bl':''}">${i===0?(close.length>1?'Most likely':'Best match'):close.includes(x)?'Also likely':'Less likely'}</span></div>
    <div class="pcs">${cs.map((c,n)=>long12&&cs.findIndex(y=>kName(y)===kName(c))!==n?'':`<span class="${long12?'':'pc '}kp${x.J[n].f<.9?' out':''}"><b>${esc(kName(c))}</b><i>${esc(pretty(romanFull(c,x.k)))}</i></span>`).join('')}<span class="${long12?'':'pc '}kp end"><b>${esc(x.n)}</b><i>home</i></span></div>
    <ul><li>${x.belong===cs.length?(cs.length===1?'The chord belongs':'All '+cs.length+' chords belong')+' to '+key(x.k):`${x.belong} of ${cs.length} chords belong to ${key(x.k)}`}</li>${x.clues.map(t=>`<li>${esc(t)}</li>`).join('')}${out.slice(0,4).map(t=>`<li>${esc(t)}</li>`).join('')}</ul>
    <div class="row"><button class="rose pl" data-act="kplay" data-i="${i}">${long12?'Play last 8, then ':'Play, then '}${esc(x.n)}</button>${src?set?`<span class="sm">Already the key for ${to}</span>`:`<button data-act="kset" data-i="${i}">Set as key for ${to}</button>`:''}</div></div>` };
  const rel=close.length>1&&pc(close[0].k.root)!==pc(close[1].k.root)&&relMajor(close[0].k)===relMajor(close[1].k);
  const secs=K.src==='all'?song.sections.filter(s=>s.chords.length).map(s=>{ const b=findKeys(s.chords)[0]; return `<button data-act="ksec" data-v="s:${esc(s.id)}"><b>${esc(s.name)||'Untitled'}</b><span>${key(b.k)}${kv(b.k)===kv(secKey(s))?'':`, set to ${key(secKey(s))}`}</span></button>` }).join(''):'';
  o.innerHTML=bad+(cs.length<3?'<p class="sm">With so few chords, several keys fit about equally well.</p>':'')+(close.length>1?`<div class="rnote2">${rel?`${key(close[0].k)} and ${key(close[1].k)} use the same seven notes, so the chords alone can’t settle it. `:'More than one key fits well here. '}Play each one: the right key is the one whose last chord sounds like coming home.</div>`:'')+(secs?`<h3>By section</h3><div class="ksecs">${secs}</div>`:'')+`<div class="progs kres">${l.map(card).join('')}</div>` }
function mapsPage(){ mapCur(); syncPath(); const c=mp.cur, own=!['cube','fifths'].includes(prefs.map), hl=prefs.map==='hands'?handNear(c,mapKey()):null, md=prefs.map==='modes', k=md?modeKey():mapKey(), cube=prefs.map==='cube', me=placeOf(c), near=own?[]:(MAPS[prefs.map].nb[me]||[]).filter(()=>onMap(me)), off=own?0:mp.path.filter(x=>!onMap(placeOf(x))).length;
  mp.near=near.map(id=>nearShape(chordAt(id,k),c));
  const order=near.map((id,i)=>[id,mp.near[i],i]), rr=runs(), th=(song.themes||[]).flatMap(t=>t.versions.filter(v=>rr.some(x=>x.t===t.id&&x.v===v.id)).map(v=>`<option value="t:${esc(t.id)}:${esc(v.id)}">${esc(verName(t,v))}</option>`)).join('');
  let far=''; if(!own&&!cube&&onMap(me)){ const maj=x=>mod(7*x), a=maj(pc(k.root)+(k.mode==='minor'?3:0)), b=maj(parseInt(me)+(me.endsWith('m')?3:0)), d=Math.min(mod(a-b),mod(b-a)), kn=kv({root:c.root,mode:me.endsWith('m')?'minor':'major'}); if(d) far=`<p class="sm">${d} ${d===1?'step':'steps'} around from ${pretty(kv(k))}. The key of ${pretty(kn)} shares ${Math.max(2,7-d)} of its 7 notes.</p>` }
  $('lib').innerHTML=`<div class="row"><div class="chips">${chips(Object.entries(MAPNAMES),prefs.map,'mapset')}</div><p class="grow sm">${prefs.map==='tonnetz'?`Lines run in fifths across, major thirds and minor thirds on the slants. Triangles pointing up are major, down are minor. White is in ${pretty(kv(k))}, rose is your home chord, and the dark outline is the chord you’re holding. The grid repeats forever, so every chord has many copies.`:hl?'Shapes your hand can reach most easily, easiest at the top and then clockwise. Thicker lines take less movement. A rose outline means the chord is in your song.':prefs.map==='clock'?prefs.ck==='path'?`Lines join the roots of your chords in order. White notes are in ${pretty(kv(k))} and used, dashed ones are in the key but unused, a dark outline is a note from outside the key, and rose is home.`:prefs.ck==='scale'?prefs.cks==='pent'?`${pretty(kv(k))} without its tritone. Dashed circles are the notes that drop out.`:prefs.cks==='blues'?'The pentatonic with one tension put back in: the note a tritone from the minor root.':`Every note of ${pretty(kv(k))}, with the root of each mode. The Dorian note is at the top, so the scale mirrors itself.`:`Twelve notes in a circle, a chord as a shape. White notes are in ${pretty(kv(k))}.`:md?'The same root in seven modes. Each step darkens one note by a semitone.':(cube?'Each line moves one note by one semitone. Augmented chords join the four cubes.':'Neighbors are a fifth apart. Minor chords sit inside their relative majors.')+` White chords are in ${pretty(kv(k))}, rose is your home chord, and the dark outline is the chord you’re holding.`}</p>
    ${md?`<select id="msec" aria-label="Section">${song.sections.map(s=>`<option value="${esc(s.id)}" ${s===modeSec()?'selected':''}>${esc(s.name)||'Untitled'}</option>`).join('')}</select>`:''}<select id="mtrace" ${md?'hidden':''} aria-label="Trace my song"><option value="">Trace my song</option><option value="all">Whole song</option><optgroup label="Sections">${song.sections.map((s,i)=>`<option value="s:${i}">${esc(s.name)||'Untitled'}</option>`).join('')}</optgroup>${th?`<optgroup label="Themes">${th}</optgroup>`:''}</select></div>
  <div class="mpath" id="mpath">${mp.path.length?`<div class="mrow"><div class="mchips">${mp.path.map((x,i)=>`<button class="pc${i===mp.at?' at':''}" data-act="mapchip" data-i="${i}">${esc(chordName(x))}</button>`).join('')}</div><div class="row mact"><button class="rose pl" data-act="mapplay">Play</button><button data-act="mapundo">Step back</button><button data-act="mapclear">Clear</button><button data-act="mapuse" ${pending()?'':'disabled'}>${useLabel()}</button><button data-act="mapsave">Save as progression</button></div></div>`:`<div class="row"><p class="grow">Your path is empty. Tap a chord on the map, then Add to path.</p>${mp.hist.length?'<button data-act="mapundo">Step back</button>':''}</div>`}
    ${mp.note?`<p class="sm">${esc(mp.note)}</p>`:''}${off?`<p class="sm">${off} ${off===1?'chord has':'chords have'} no place on this map (sus, power and diminished chords), so the line skips ${off===1?'it':'them'}.</p>`:''}</div>
  <div class="mapg"><div class="mapw">${prefs.map==='clock'?`<div class="chips ckv">${chips([['chord','Chords'],['path','Whole path'],['scale','Scale and modes']],prefs.ck||'chord','ckview')}</div><div class="ckv row">${prefs.ck==='scale'?`<div class="chips">${chips([['full','Full scale'],['pent','Pentatonic'],['blues','Blues']],prefs.cks||'full','cks')}</div>`:''}${ivChips()}</div>${prefs.ck==='path'?pathClock(k):clockSvg(k)}`:prefs.map==='tonnetz'?`<div class="ckv row"><p class="sm grow">Drag to move around the grid.</p><button data-act="tzoom" data-d="1.25" aria-label="Zoom out">−</button><button data-act="tzoom" data-d=".8" aria-label="Zoom in">+</button><button data-act="tzhome">Center</button></div>${tonSvg(k)}`:hl?`<div class="ckv row"><div class="chips">${chips([['','All chords'],['tri','Major and minor']],prefs.fnt||'','fnt')}</div><div class="chips">${chips([['','In your key'],['1','Any key']],prefs.cany||'','ckany')}</div></div>${handSvg(k,hl)}`:md?`<div class="ckv row">${ivChips()}</div>${modesSvg(k)}`:mapSvg(k)}</div><div class="mside">${own?(md?modesSide(k):hl?handSide(k,hl):prefs.map==='tonnetz'?tonSide(k):prefs.ck==='path'?pathSide(k):clockSide(k))+'</div></div>':''}${own?'':`
    <div class="mcur"><div class="pbox">${diagram(c)}</div><div class="stack2"><div class="row"><h2>${esc(chordName(c))}</h2><span class="rn">${esc(pretty(romanFull(c,k)))}</span></div><div class="row"><button class="pri" data-act="mapadd">Add to path</button><button data-act="maphear">Hear it</button><button data-act="mapshape">Another shape</button><button class="${mp.to?'rose':''}" data-act="mapto" aria-pressed="${mp.to}">${mp.to?'Cancel route':'Route to…'}</button>${insBtn()}</div>${mp.to?`<p class="rnote">Now tap the chord you want to end on.</p>`:far}</div></div>
    ${routeList(k)}
    ${near.length?`<h3>One step away</h3><p class="sm">Shapes are picked to stay close to the one you’re holding.</p><div class="mnear">${order.map(([id,x,i])=>`<button data-act="mapnear" data-i="${i}"><span class="row"><b>${esc(chordName(x))}</b><span class="rn">${esc(pretty(romanFull(x,k)))}</span></span>${diagram(x)}<span class="sm">${esc(moved(me,id,k))}</span></button>`).join('')}</div>`:`<p>${esc(chordName(c))} has no place on this map. It shows major${cube?', minor and augmented':' and minor'} chords.</p>`}
  </div></div>`}` }
const mapTap=c=>{ stop(true); mp.cur=c; mp.mv=null; if(mp.cmp&&chordName(mp.cmp)===chordName(c)) mp.cmp=null; mp.note=''; render(); strum(c) };
function mapGo(id){ const k=mapKey(); if(mp.to){ const a=placeOf(mp.cur); mp.to=false; if(!onMap(a)||a===id) return render();
    layPath(mp.path); const ky=inKeyPcs(k), fit=p=>p.filter(x=>triad(x).every(n=>ky.includes(n))).length; mp.routes=routes(a,id).sort((x,y)=>fit(y)-fit(x)); mp.ways=mp.routes.length; mp.routes=mp.routes.slice(0,8); mp.ri=0; mp.from=clone(mp.cur); layRoute(); mp.cur=clone(mp.path.at(-1)); render(); return playMap() }
  mapTap(nearShape(chordAt(id,k),mp.cur)) }
const ckPair=l=>{ stop(true); playSection(l.map(c=>({...clone(c),beats:undefined})),null) }, modeRun=(k,l)=>{ stop(true); const b=48+mod(pc(k.root)-0), r=b<52?b+12:b; ladder(l.flatMap(m=>[...MODES[m][1],12].map(x=>r+x))) };
function clockShow(a,b,i){ if(!a) return; mp.shown=true; const o=[mp.cur,mp.cmp,mp.mv], w=mp.at; mp.at=i; mp.cur=a; mp.cmp=null; mp.mv=null; const e=$('map'); if(e) e.outerHTML=clockSvg(mapKey()); [mp.cur,mp.cmp,mp.mv]=o; mp.at=w }
function playMap(){ if(!mp.path.length) return; playSection(mp.path,null,{querySelectorAll:()=>document.querySelectorAll('#mpath .pc'),at:i=>['tonnetz','hands'].includes(prefs.map)?mapShow(i):prefs.map==='clock'&&prefs.ck==='path'?(e=>{ e?.classList.add('now'); e?.scrollIntoView({block:'nearest'}) })(document.querySelectorAll('.ckmini')[i]):prefs.map==='clock'&&prefs.ck!=='scale'?clockShow(mp.path[i],mp.path[i+1],i):document.querySelector(`#map [data-n="${placeOf(mp.path[i]||{type:'5',root:'C'})}"]`)?.classList.add('now')}); const b=document.querySelector('#mpath .pl'); if(b&&playing) b.textContent='Stop' }
function traceMap(v){ const [t,a,b]=v.split(':'); let cs, n; if(t==='all'){ cs=song.sections.flatMap(s=>s.chords); n='the whole song' } else if(t==='s'){ cs=song.sections[+a].chords; n=song.sections[+a].name||'this section' } else { const x=runs().find(x=>x.t===a&&x.v===b); if(!x) return; cs=x.cs; const y=(song.themes||[]).find(y=>y.id===a); n=verName(y,y.versions.find(z=>z.id===b)) }
  stop(true); if(!cs.length){ toast('There are no chords there yet.'); return render() } mp.src={...mp.src}; if(t==='s') prefs.sec=+a; layPath(snap(cs).map((c,i)=>{ const id=uid(); if(cs[i].id) link(id,cs[i]); return {...c,id} })); mp.cur=clone(mp.path[0]); mp.at=0; mp.mv=null; mp.cmp=mp.path[1]&&(prefs.map==='clock'||prefs.map==='hands')&&chordName(mp.path[1])!==chordName(mp.path[0])?clone(mp.path[1]):null; mp.to=false; mp.note=`Traced ${n}.${prefs.map==='tonnetz'?' Sevenths and added notes sit on their basic triangle, and thicker lines are moves you repeat.':['cube','fifths'].includes(prefs.map)?' Added notes and sevenths are drawn as their basic chord, and thicker lines are moves you repeat.':''}`; render() }
// ---- Progression editor with substitutes ----
let PE=null;
const uns=(root,type,bass='')=>({root:cleanRoot(root),type,bass});
function subs(c,k,next){ const r=pc(c.root), q=T[c.type].q, at=(n,t,why)=>[uns(spellInKey(mod(r+n),k),t),why], out=[];
  if(q==='M'||q==='a') out.push(at(9,'m','Relative minor, shares two notes'),at(4,'m','Up a third, shares two notes'),at(0,'m','Same root, turned minor'),at(0,'maj7','Softer'),at(0,'add9','More open'),at(0,'sus4','Suspended, wants to resolve'));
  else out.push(at(3,'maj','Relative major, shares two notes'),at(8,'maj','Down a third, shares two notes'),at(0,'maj','Same root, turned major'),at(0,'m7','Softer'),at(0,'madd9','More open'),at(0,'sus2','Neither major nor minor'));
  if(T[c.type].deg[4]||T[c.type].deg[3]) out.push([uns(c.root,c.type,cleanRoot(spell(c.root,T[c.type].deg[4]?4:3,3))),'Third in the bass']);
  if(mod(r-pc(k.root))===7) out.push([uns(spellInKey(mod(pc(k.root)+10),k),'maj'),'Gentler than V']);
  if(next){ const n=pc(next.root); out.push([uns(spellInKey(mod(n+7),k),'7'),`Pulls toward ${chordName(next)}`],[uns(spellInKey(mod(n+1),k),'7'),`Slides down into ${chordName(next)}`],[uns(spellInKey(mod(n+11),k),'dim7'),`Passing chord up to ${chordName(next)}`]) }
  const seen=new Set([[r,c.type,c.bass?pc(c.bass):-1]+'']); return out.filter(([x])=>{ const g=[pc(x.root),x.type,x.bass?pc(x.bass):-1]+''; return !seen.has(g)&&seen.add(g) }) }
function openPE(p){ const k=progKey(p,endKey(sec())); PE={id:p.cs||/^p\d+$/.test(p.id)===false?p.id:null,name:p.name,k,cs:progChords(p,k),i:0,tag:p.tag||''}; PE.was=clone(PE.cs); drawPE() }
function drawPE(){ const {cs,k,i}=PE, c=cs[i];
  sheet(`<div class="stack" id="pe"><div class="row"><h2 class="grow">Edit progression</h2><button data-act="shut">Close</button></div><label class="f">Name<input id="pename" value="${esc(PE.name)}" autocomplete="off"></label>
  <div class="row"><div class="chips pes grow">${cs.map((x,n)=>`<button class="pc" data-act="pesel" data-i="${n}" aria-pressed="${n===i}">${esc(chordName(x))}<span class="sm">${esc(pretty(romanFull(x,k)))}</span></button>`).join('')}</div><button class="rose pl" data-act="peplay">Play</button></div>
  ${c?`<div class="peb"><div class="pbox">${diagram(c)}</div><div><h3>Try in place of ${esc(chordName(c))}</h3><p class="sm">Tap one to swap it in and hear it between its neighbors.</p><div class="subs">${PE.was[i]&&!same(PE.was[i],c)?`<button data-act="peback"><b>${esc(chordName(PE.was[i]))}</b><span>Back to the original</span></button>`:''}${subs(c,k,cs[i+1]).map(([x,why],n)=>PE.was[i]&&same(PE.was[i],x)?'':`<button data-act="peswap" data-n="${n}"><b>${esc(chordName(x))}</b><span>${esc(why)}</span></button>`).join('')}</div></div></div>`:''}
  <div class="row"><button data-act="peadd">Repeat this chord</button><button data-act="perm" ${cs.length>1?'':'disabled'}>Take it out</button></div>
  <div class="row"><button data-act="peuse">Add to ${esc(sec().name)||'section'}</button><span class="grow"></span>${PE.id?'<button data-act="pesave" data-new="1">Save a copy</button>':''}<button class="pri" data-act="pesave">${PE.id?'Save changes':'Save to my progressions'}</button></div></div>`) }
const peHear=()=>{ const a=Math.max(0,PE.i-1); playSection(PE.cs.slice(a,PE.i+2),null,{querySelectorAll:()=>[...document.querySelectorAll('.pes .pc')].slice(a)}) };
$('sheet').addEventListener('close',()=>{ if(PE){ PE=null; stop(true) } });
function preview(){
  const k=endKey(sec()), pk=progKey({mode:$('pbmode').value},k), toks=splitNumerals(pb.num), cs=toks.map(t=>parseNumeral(t,pk)), bad=toks.filter((t,i)=>!cs[i]);
  $('pbprev').textContent=!toks.length?'Type numerals or tap them to build a progression.':bad.length?`Can’t read: ${bad.join(', ')}`:cs.map(chordName).join('  ')+'  in '+pretty(kv(pk));
  return toks.length&&!bad.length;
}

// ---- Chord editor ----
function edit(ctx,c,extra={}){
  E={ctx,c:clone({custom:'',bass:'',...c}),finger:'auto',touched:false,saveLib:true,sec:prefs.sec,mode:'shape',step:-1,tuning:clone(song.tuning||null),...extra}; useTuning(); E.base=windowFor(E.c.frets,5).base; showEditor();
}
function showEditor(){ drawEditor(); if(!$('editor').open) $('editor').showModal() }
const eKey=()=>E.ctx==='tile'?(E.c.key||keyAt(sec(),E.i-1)||secKey(sec())):E.ctx==='new'?endKey(sec()):song.key;
const known=c=>shapesFor(c).some(s=>shapeKey(s)===shapeKey(c))||list('voicing').some(v=>tuneKey(v.tuning)===TUNING.join()&&same(v,c)&&shapeKey(v)===shapeKey(c));
const steps=()=>E.c.moves??=[], curStep=()=>E.mode==='moves'&&E.step>=0?steps()[E.step]:null;
function drawEditor(){
  const c=E.c,k=eKey(),n=chordName(c);
  $('eh').innerHTML=`<span class="nm">${esc(n)}</span><span class="rn">${romanShort(c,k)}</span><span class="sm grow">in ${pretty(kv(k))}${E.tuning?', '+esc(tuneName(E.tuning)):''}</span><div class="seg">${chips([['shape','Shape'],...(E.ctx==='voicing'?[]:[['moves','Moves'+(movers(c).length?' ●':'')]]),['find','Chord finder']],E.mode,'emode')}</div><button data-act="listen">Listen</button><button class="bare" data-act="cancel">Cancel</button>`;
  const st=curStep(), hot=st?Object.keys(st.d).map(Number).filter(s=>+st.d[s]!==c.frets[s]):[];
  $('edg').innerHTML=diagram(st?{...c,frets:stepFrets(c,st),fingers:stepFing(c,st)}:c,{base:E.base,rows:5,frets:1,open:!!E.tuning,hot,rings:hot.filter(s=>c.frets[s]>0).map(s=>({s,f:c.frets[s],g:''})),attr:'id="esvg"',label:'Fretboard. Tap a string and fret to place a finger'});
  $('fings').innerHTML=chips([['auto','Auto'],['1','1'],['2','2'],['3','3'],['4','4'],['T','T']],E.finger,'finger');
  const on=c.frets.filter(f=>f>0);
  $('etools').innerHTML=`<button data-act="win" data-d="-1" ${E.base<=1?'disabled':''}>Frets ↑</button><button data-act="win" data-d="1" ${E.base>=NECK-4?'disabled':''}>Frets ↓</button><select id="ewin" aria-label="First fret shown">${Array.from({length:NECK-4},(_,i)=>`<option value="${i+1}" ${E.base===i+1?'selected':''}>Fret ${i+1}</option>`).join('')}</select>${st?'<button data-act="stepreset">Back to shape</button>':`<button data-act="slide" data-d="-1" ${on.length&&Math.min(...on)>1?'':'disabled'}>Shape ↑</button><button data-act="slide" data-d="1" ${on.length&&Math.max(...on)<NECK?'':'disabled'}>Shape ↓</button><button data-act="clear">Clear</button>`}`;
  if(E.mode==='moves'){ drawMoves(); return foot() }
  if(E.mode==='find'){ drawNames(); return foot() }
  const ids=identify(c.frets,k), ok=fits(c.frets,c), mine=mineFor(c), sh=shapesFor(c); E.list=[...mine,...sh];
  const card=(s,i)=>`<button class="card" data-act="pick" data-i="${i}" aria-pressed="${shapeKey(s)===shapeKey(c)}" aria-label="Shape ${i+1}">${diagram({...c,...s},{rings:[]})}${s.label?`<span class="sm">${esc(s.label)}</span>`:''}</button>`;
  const top=$('er').scrollTop;
  $('er').innerHTML=lenRow()+`<div class="chips">${DIATONIC[k.mode].split(' ').map(x=>{const d=parseNumeral(x,k);return `<button data-act="setname" data-r="${d.root}" data-t="${d.type}" data-b="" aria-pressed="${same(d,c)}">${chordName(d)}</button>`}).join('')}</div>
  <div class="g3"><label class="f">Root<select id="eroot">${ROOTS.map(r=>`<option value="${r}" ${r===c.root?'selected':''}>${pretty(r)}</option>`).join('')}</select></label><label class="f">Chord type<select id="etype">${typeOpts(c.type)}</select></label><label class="f">Bass note<select id="ebass"><option value="">Root</option>${ROOTS.map(r=>`<option value="${r}" ${r===c.bass?'selected':''}>${pretty(r)}</option>`).join('')}</select></label></div>
  <div><h3>${ids.length?'These notes spell':'These notes don’t match a named chord'}</h3>${ids.length?`<div class="chips" style="margin-top:6px">${ids.map(d=>`<button data-act="rename" data-r="${d.root}" data-t="${d.type}" data-b="${d.bass}" aria-pressed="${same(d,c)}">${chordName(d)}</button>`).join('')}</div>`:''}${ok?'':`<p class="sm" style="margin-top:6px">The shape isn’t a full ${esc(n)}. Keep it as it is, or tap a name that fits.</p>`}</div>
  ${E.ctx==='tile'?`<label class="f">Change key from this chord on<select id="ekey">${keyOpts(c.key,'No change')}</select></label>`:''}
  <h3>Shapes for ${chordName({...c,custom:''})}${mine.length?', yours first':''}</h3><div class="cards">${E.list.map(card).join('')}</div>
  <div class="g3" style="grid-template-columns:1fr 1fr"><label class="f">Show this name instead<input id="ecustom" value="${esc(c.custom)}" autocomplete="off"></label><label class="f">Note on this voicing<input id="elabel" value="${esc(E.label||'')}" placeholder="Travis pick, high G" autocomplete="off"></label></div>`;
  $('er').scrollTop=top; foot();
}
// ---- Moves panel: a tab grid of the steps, ending on the next chord ----
function nextChord(){ if(E.ctx!=='tile') return null; const s=sec(); return s.chords[E.i+1]||song.sections[prefs.sec+1]?.chords[0]||null }
function drawMoves(){
  const c=E.c, ms=steps(), cols=[{f:c.frets,n:'Start'},...ms.map((m,i)=>({f:stepFrets(c,m),n:String(i+1),m}))], nx=nextChord();
  cols.forEach((o,i)=>{ o.names=noteNames(o.f,c); const ids=identify(o.f,eKey()), a=ids.find(d=>pc(d.root)===pc(c.root))||ids[0]; o.spell=i?a?chordName(a):'':chordName(c) });
  if(nx){ cols.push({f:nx.frets,names:noteNames(nx.frets,nx),n:'Next',spell:chordName(nx),next:true}) }
  const cell=(o,i,s)=>{ const p=cols[i-1], d=p&&p.f[s]!==o.f[s], by=d&&p.f[s]>=0&&o.f[s]>=0?o.f[s]-p.f[s]:0;
    return `<td class="${d?'ch':''}${i-1===E.step&&!o.next?' on':''}${o.next?' nx':''}">${o.f[s]<0?'x':`${d?esc(o.m?.t):''}${o.f[s]} <small>${pretty(o.names[s])}${by?by>0?' ↑':' ↓':''}</small>`}</td>` };
  const m=curStep(), left=$('mtab')?.scrollLeft||0;
  $('er').innerHTML=lenRow()+`<label class="f">The path, starting from the shape<input id="epath" value="${esc(pathText(c))}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="x32010 &gt; x32013 &gt; x32011 &gt; x32010"></label>
  <div class="scroll" id="mtab"><table class="mt"><thead><tr><th></th>${cols.map((o,i)=>o.next?`<th class="nx"><span>${o.n}</span></th>`:`<th><button data-act="step" data-i="${i-1}" aria-pressed="${i-1===E.step}">${o.n}</button></th>`).join('')}</tr></thead><tbody>${[5,4,3,2,1,0].map(s=>`<tr><th>${strName(s)}</th>${cols.map((o,i)=>cell(o,i,s)).join('')}</tr>`).join('')}<tr class="sp"><th></th>${cols.map(o=>`<td class="${o.next?'nx':''}">${esc(o.spell)}</td>`).join('')}</tr></tbody></table></div>
  <div class="row"><button class="pri" data-act="addstep">Add a move</button>${m?'<button data-act="copystep">Copy this move</button><button class="warn" data-act="delstep">Delete move</button>':''}</div>
  ${m?`<div class="g3" style="grid-template-columns:1fr 1fr"><label class="f">Move ${E.step+1} lands on<select id="eat"><option value="">Evenly spaced</option>${beats().map(([b,l])=>`<option value="${b}" ${+m.at===b?'selected':''}>${l}</option>`).join('')}</select></label><label class="f">Played as<select id="etech"><option value="">Plucked</option>${Object.entries(TECH).map(([v,l])=>`<option value="${v}" ${m.t===v?'selected':''}>${l}</option>`).join('')}</select></label></div>
  <p class="sm">Tap the fretboard to place this move’s note. Tap the note again to put that string back.</p>`:`<p class="sm">${ms.length?'Tap a numbered column to edit that move, or type the whole path above.':'Hold the shape and add a move for each finger change, or type the whole path above. The last column shows the next chord, so you can see which voices hold and which step.'}</p>`}`;
  $('mtab').scrollLeft=left;
}
function addStep(copy){ const ms=steps(), at=E.step<0?ms.length:E.step+1, src=copy&&curStep(); ms.splice(at,0,src?{...clone(src),at:''}:{d:{},g:{},at:'',t:''}); E.step=at; E.mode='moves'; drawEditor(); $('mtab').scrollLeft+=70 }
function setPath(v){ const p=parsePath(v); if(!p){ toast('Write six frets per shape, like x32010 > x32013.'); return drawEditor() }
  const c=E.c, old=steps(); if(p[0].join()!==c.frets.join()){ c.frets=p[0]; c.fingers=autoFinger(p[0])||p[0].map(()=>''); E.touched=true }
  c.moves=p.slice(1).map((f,i)=>{ const m={d:{},g:{},at:old[i]?.at||'',t:old[i]?.t||''}; f.forEach((x,s)=>{ if(x!==c.frets[s]) m.d[s]=x }); for(const s in m.d) m.g[s]=old[i]?.d[s]===m.d[s]?old[i].g[s]||'':freeFinger(c,m,+s,m.d[s]); return m });
  E.step=Math.min(E.step,c.moves.length-1); drawEditor() }
function tapStep(a){ const c=E.c,m=curStep(),s=a.s,cur=s in m.d?+m.d[s]:c.frets[s], back=()=>{ delete m.d[s]; delete m.g[s] }, put=f=>{ if(f===c.frets[s]) return back(); const g=E.finger==='auto'?freeFinger(c,m,s,f):f>0?E.finger:''; m.d[s]=f; m.g[s]=g };
  if(a.f===0){ if(cur>0) put(0); else if(cur===0) put(-1); else if(s in m.d) back(); else put(0) }
  else if(cur===a.f&&s in m.d&&(E.finger==='auto'||m.g[s]===E.finger)) back(); else put(a.f); drawEditor() }
function lenRow(){ if(E.ctx==='voicing') return ''; const m=meter(song.time), b=beatsOf(E.c,m), q=[[m.n/2,'½ bar'],[m.n,'1 bar'],[m.n*2,'2 bars']].filter(([v])=>m.d===4||v%1===0);
  return `<div class="lenrow"><b>Length</b><button data-act="len" data-d="-1" aria-label="One beat shorter" ${b<=1?'disabled':''}>−</button><span class="lv">${half(b)} beat${b>1?'s':''}</span><button data-act="len" data-d="1" aria-label="One beat longer" ${b>=m.n*8?'disabled':''}>+</button><div class="chips">${q.map(([v,l])=>`<button data-act="len" data-v="${v}" aria-pressed="${v===b}">${l}</button>`).join('')}</div></div>` }
function foot(){
  const isNew=!known(E.c), where=esc(sec().name)||'section';
  $('ef').innerHTML=E.ctx==='voicing'?`${E.id?'<button class="warn" data-act="delvoice">Delete</button>':''}<span class="grow"></span>${tuneKey(E.tuning)===tuneKey(song.tuning)?`<button data-act="voiceadd">Add to ${where}</button>`:`<span class="sm">For ${esc(tuneName(E.tuning))}. This song is in ${esc(tuneName(song.tuning))}.</span>`}<button class="pri" data-act="done">Save voicing</button>`:
  `${E.ctx==='tile'?'<button class="big out" data-act="deltile"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h14M8 5V3h4v2M5 5l1 12h8l1-12"/></svg>Remove</button><button class="big rose" data-act="duptile"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M4 13H3V3h10v1"/></svg>Duplicate</button>':''}<span class="grow"></span>${isNew||E.label?`<label class="ck"><input type="checkbox" id="esave" ${E.saveLib?'checked':''}>Save to my voicings</label>`:'<button data-act="savevoice">Save to my voicings</button>'}<button class="pri" data-act="done">${E.ctx==='tile'?'Done':'Add to '+where}</button>`;
}
// Saved voicings for this chord, plus saved closed shapes of the same type slid to this root
function mineFor(c){
  const out=[],seen=new Set();
  for(const v of list('voicing')){ if(v.type!==c.type||tuneKey(v.tuning)!==TUNING.join()) continue; let s=null;
    if(same(v,c)) s=v; else if(!v.bass&&!c.bass&&!v.frets.includes(0)){ const t=transposeChord(v,mod(pc(c.root)-pc(v.root)),C0); if(!t.frets.includes(0)&&t.frets.some(f=>f>0)) s={...t,label:v.label||'Moved from '+chordName(v)} }
    if(s&&!seen.has(shapeKey(s))){ seen.add(shapeKey(s)); out.push(s) } }
  return out;
}
// ---- Chord finder tab: the name follows the notes ----
function drawNames(){
  const c=E.c,k=eKey(); if(!$('efind')) $('er').innerHTML=`<label class="f">Fingering, low string to high<input id="efind" placeholder="x32010" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><p class="sm">Type it, or tap the fretboard. Use x for a string you don’t play, 0 for open, and dashes for frets 10 and up.</p><div id="eout"></div>`;
  const typing=document.activeElement===$('efind'); if(!typing) $('efind').value=shapeText(c.frets);
  if(typing&&!E.findOk){ $('eout').innerHTML='<p>Keep going: one character for each of the six strings.</p>'; return }
  const all=nameShape(c.frets,k), now=all.find(d=>same(d,c));
  $('eout').innerHTML=!all.length?`<p>${c.frets.filter(f=>f>=0).length<2?'Add at least two notes to name a chord.':'These notes don’t match a chord this app knows. Pick a name on the Shape tab.'}</p>`:
  `${now?`<div class="fname">${chordName(now)}</div><p class="flong">${longName(now)}${now.note?', '+now.note:''}</p>`:`<p>This tile is named ${esc(chordName(c))}. Tap a name below to change it.</p>`}<p style="margin-top:10px">Notes: <b>${noteNames(c.frets,c).filter(Boolean).map(pretty).join(' ')}</b></p>
  ${now&&all.length<2?'':`<h3>${now?'Could also be':'These notes make'}</h3><div class="chips">${all.filter(d=>d!==now).map(d=>`<button data-act="rename" data-r="${d.root}" data-t="${d.type}" data-b="${d.bass}">${chordName(d)}${d.note?' '+d.note:''}</button>`).join('')}</div>`}`;
}
function autoName(){ const n=E.mode==='find'&&nameShape(E.c.frets,eKey())[0]; if(n) Object.assign(E.c,{root:n.root,type:n.type,bass:n.bass,custom:''}) }
// Moves follow a chord to a new shape when the same notes can be reached there. Trying several shapes in a row always starts from the moves as last written.
const shapeOf=c=>JSON.stringify([c.frets,c.moves||[]]);
function carry(c,x,hold){ const src=hold.now===shapeOf(c)&&hold.tune===TUNING.join()?hold.src:clone(c), n={...c,frets:[...x.frets],fingers:[...x.fingers]}; let lost=0;
  if(movers(src).length){ const h=hostMoves(src,n); lost=h.lost; if(h.moves) n.moves=h.moves; else delete n.moves } else if(src.moves) n.moves=clone(src.moves);
  hold.src=src; hold.now=shapeOf(n); hold.tune=TUNING.join(); return {n,lost,was:clone(c)} }
const lostMsg=n=>`${n===1?'One move doesn’t':n+' moves don’t'} fit this shape and ${n===1?'was':'were'} left out.`;
function putShape(x){ const {n,lost,was}=carry(E.c,x,E.hold??={}), me=E; delete E.c.moves; Object.assign(E.c,n); if(lost) toast(lostMsg(lost),'Undo',()=>{ if(E===me){ delete E.c.moves; Object.assign(E.c,was); E.base=windowFor(E.c.frets,5).base; drawEditor() } }) }
function setName(root,type,bass,reshape){
  Object.assign(E.c,{root,type,bass:bass&&pc(bass)!==pc(root)?bass:'',custom:''});
  if(reshape){ const m=mineFor(E.c)[0]; putShape(m||bestShape(E.c)); E.base=windowFor(E.c.frets,5).base }
  drawEditor();
}
function refinger(){ if(E.finger==='auto') E.c.fingers=autoFinger(E.c.frets)||E.c.frets.map((f,i)=>f>0?E.c.fingers[i]||'':'') }
let press=null;
function hit(e,svg=$('esvg'),base=E?.base){ const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const s=Math.max(0,Math.min(5,Math.round((p.x-SX)/SG))), r=Math.floor((p.y-TOP)/FH); return {s,f:p.y<TOP-1?0:r>4?null:base+r} }
$('edg').addEventListener('pointerdown',e=>{ if(e.target.closest('#esvg')){ e.preventDefault(); if(document.activeElement===$('efind')) $('efind').blur(); press={...hit(e),id:e.pointerId} } });
addEventListener('pointerup',e=>{ if(!press||!E||e.pointerId!==press.id) return; const a=press,b=hit(e); press=null; if(a.f==null) return; if(curStep()) return tapStep(a); const {frets,fingers}=E.c;
  E.touched=true;
  if(a.f===0){ frets[a.s]=frets[a.s]===0?-1:0; fingers[a.s]='' }
  else if(Math.abs(b.s-a.s)>=1&&b.f===a.f){ const [lo,hi]=[Math.min(a.s,b.s),Math.max(a.s,b.s)], g=E.finger==='auto'?'1':E.finger;
    for(let s=lo;s<=hi;s++) if(frets[s]<=a.f){ frets[s]=a.f; fingers[s]=g } }
  else if(frets[a.s]===a.f&&(E.finger==='auto'||fingers[a.s]===E.finger)){ frets[a.s]=0; fingers[a.s]='' }
  else { frets[a.s]=a.f; fingers[a.s]=E.finger==='auto'?'':E.finger }
  refinger(); autoName(); drawEditor() });
addEventListener('pointercancel',e=>{ if(press?.id===e.pointerId) press=null });
function finish(){
  const c=E.c; if(!c.frets.some(f=>f>=0)) return toast('Put at least one note in the shape first.');
  const want=$('esave')?.checked; if(E.ctx!=='voicing'&&want) saveVoice(true);
  c.moves=(c.moves||[]).map(m=>({...m})); if(!movers(c).length) delete c.moves;
  if(E.ctx==='voicing'){ saveVoice(); close(); return render() }
  if(E.ctx==='tile') commit(()=>{ sec().chords[E.i]={...c,id:sec().chords[E.i].id} });
  else commit(()=>{ delete c.key; sec().chords.push({...c,id:uid()}) });
  if(prefs.view!=='compose') toast(`${chordName(c)} added to ${sec().name||'the section'}.`,'Show',()=>{prefs.view='compose';render()}); close();
}
function saveVoice(quiet){ const {root,type,bass,custom,frets,fingers}=E.c, old=E.id||list('voicing').find(v=>tuneKey(v.tuning)===TUNING.join()&&same(v,E.c)&&shapeKey(v)===shapeKey(E.c))?.id; put('voicing',{id:old||uid(),root,type,bass,custom,frets:[...frets],fingers:[...fingers],tuning:clone(E.tuning||null),label:E.label||''}); if(!quiet) toast(`${chordName(E.c)} saved to my voicings.`) }
function close(){ $('editor').close() }
$('editor').addEventListener('close',()=>{E=null;press=null;useTuning()});

// ---- Sheets ----
const sheet=h=>{ const t=$('toast'), had=$('sheet').contains(t); if(had) document.body.append(t); $('sheet').innerHTML=h; if(had) $('sheet').append(t); if(!$('sheet').open) $('sheet').showModal() }, shut=()=>$('sheet').close();
const backNote=()=>prefs.backed?`Last backup: ${new Date(prefs.backed).toLocaleDateString(undefined,{month:'long',day:'numeric'})}.`:'You haven’t backed up this device yet. Your songs are only here.';
function songsSheet(){
  const l=list('song');
  sheet(`<div class="stack"><div class="row"><h2 class="grow">Songs</h2><button data-act="shut">Close</button></div><div class="row"><button class="pri grow" data-act="newsong">New song</button><button data-act="exsong">Open the example song</button></div>
  ${l.map(s=>`<div class="song"><button class="open" data-act="opensong" data-id="${esc(s.id)}">${esc(s.title)||'Untitled song'}${s.id===song.id?' (open)':''}<span>${pretty(kv(s.key))}${s.tuning?', '+esc(tuneName(s.tuning)):''}, ${s.sections.map(x=>esc(x.name)||'Untitled').join(', ')}${recsOf(s.id).length?`, ${recsOf(s.id).length} recording${recsOf(s.id).length>1?"s":""}`:""}</span></button>${recsOf(s.id).length?`<button data-act="hearsong" data-id="${esc(s.id)}">Hear it</button>`:""}${dl?`<button data-act="songshare" data-id="${esc(s.id)}">Share</button>`:""}<button data-act="dupsong" data-id="${esc(s.id)}">Copy</button><button class="warn" data-act="delsong" data-id="${esc(s.id)}">Delete</button></div>`).join('')||'<p>No saved songs yet. A song saves itself as soon as you change it.</p>'}
  <div class="row"><button data-act="songbring">Bring in a song</button>${dl?'<button data-act="backup">Back up everything</button>':''}<button data-act="restorepick">Restore a backup</button>${SOLO?'<button data-act="how">How it works</button><button data-act="usage">My usage</button>':''}</div><p class="sm">Backups hold songs, voicings, progressions and recordings.${SOLO?` ${backNote()} Version ${esc(SOLO.v)}.`:''}</p></div>`);
}
const NAMES=['Intro','Verse','Pre-chorus','Chorus','Bridge','Solo','Interlude','Closing','Section A','Section B','Section C'];
function secSheet(){ const s=sec(), i=prefs.sec, n=song.sections.length;
  sheet(`<div class="stack"><div class="row"><h2 class="grow">${esc(s.name)||'Untitled'}</h2><button data-act="shut">Close</button></div><div class="chips">${chips(NAMES.map(x=>[x,x]),s.name,'secnm')}</div>
  <div class="dupbox"><h3>Duplicate this section</h3><div class="row"><button class="rose" data-act="secdup" data-m="all">Everything</button><button class="rose" data-act="secdup" data-m="chords" ${s.chords.length?'':'disabled'}>Chords only</button></div><p class="sm">Chords only leaves out moves and comments, so you can add new ones.</p>
  <div class="row"><select id="dupkey" aria-label="Key for the copy">${keyOpts({root:cleanKey(spellInKey(pc(secKey(s).root)+2,C0),secKey(s).mode),mode:secKey(s).mode})}</select><button class="rose" data-act="secdup" data-m="key" ${s.chords.length?'':'disabled'}>Copy in this key</button></div></div>
  <div class="row"><button data-act="secmove" data-d="-1" ${i?'':'disabled'}>Move earlier</button><button data-act="secmove" data-d="1" ${i<n-1?'':'disabled'}>Move later</button></div>
  <div class="row"><button data-act="secsaveprog" ${s.chords.length?'':'disabled'}>Save chords as a progression</button><button class="warn" data-act="secdel" ${n>1?'':'disabled'}>Delete section</button></div></div>`) }
let toastT; function toast(msg,label,fn){ const t=$('toast'); t.textContent=msg+' '; if(label){ const b=document.createElement('button'); b.textContent=label; b.onclick=()=>{t.hidden=true;if(label==='Undo') undid();fn()}; t.append(b) } ((document.querySelector('dialog[open]'))||document.body).append(t); t.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>t.hidden=true,label?9000:3500) }
for(const d of [$('editor'),$('sheet')]) d.addEventListener('close',()=>document.body.append($('toast')));
let dl=null; if(!SOLO) Promise.resolve(window.claude?.use('downloads')).then(d=>dl=d||null).catch(()=>{});
// Without Claude, hand files to the share sheet (Save to Files on iPad), or download them on a computer
if(SOLO) dl={save:async({filename,data})=>{ const b=data instanceof Blob?data:new Blob([data],{type:'application/json'}), f=new File([b],filename,{type:b.type||'application/octet-stream'}), touch=navigator.maxTouchPoints>0;
  if(touch&&navigator.canShare?.({files:[f]})){ const go=()=>navigator.share({files:[f]}); try{ await go() }catch(e){ if(e?.name==='AbortError') throw {code:'declined'}; if(e?.name!=='NotAllowedError') throw e;
      // The file took a moment to prepare, so the share sheet needs a fresh tap
      await new Promise((ok,no)=>{ sheet(`<div class="stack"><h2>Your file is ready</h2><p>${esc(filename)}, ${(f.size/1e6).toFixed(1)} MB. Choose Save to Files to keep it.</p><div class="row"><button class="pri" id="sharego">Save it</button><button data-act="shut">Cancel</button></div></div>`); $('sharego').onclick=()=>{ $('sheet').removeEventListener('close',off); go().then(ok,e=>no(e?.name==='AbortError'?{code:'declined'}:e)); shut() }; const off=()=>no({code:'declined'}); $('sheet').addEventListener('close',off,{once:true}) }) } return }
  const u=URL.createObjectURL(b), a=document.createElement('a'); a.href=u; a.download=filename; a.click(); setTimeout(()=>URL.revokeObjectURL(u),60000) }};

// ---- Tuning ----
function tuneSheet(){ const t=song.tuning?.notes||STD;
  sheet(`<div class="stack"><div class="row"><h2 class="grow">Custom tuning</h2><button data-act="shut">Close</button></div><div class="six">${t.map((m,i)=>`<label class="f">${['6th, low','5th','4th','3rd','2nd','1st, high'][i]}<select id="ct${i}">${Array.from({length:15},(_,k)=>STD[i]-8+k).map(n=>`<option value="${n}" ${n===m?'selected':''}>${pretty(SHARP[n%12])}${n===STD[i]?' (standard)':n<STD[i]?` (${STD[i]-n} down)`:` (${n-STD[i]} up)`}</option>`).join('')}</select></label>`).join('')}</div><button class="pri" data-act="tuneset">Use this tuning</button></div>`) }
function setSongTuning(t){
  const sid=song.id, old=song.tuning||null, was=old?.notes||STD, now=t?.notes||STD, all=()=>song.sections.flatMap(s=>s.chords);
  const lost=new Set(all().filter(c=>fits(c.frets,c)).map(c=>c.id));
  commit(()=>{ if(t) song.tuning=t; else delete song.tuning });
  for(const c of all()) if(fits(c.frets,c)) lost.delete(c.id);
  const n=lost.size; if(!n) return toast(`Tuning is now ${tuneName(t)}.`);
  toast(`Tuning is now ${tuneName(t)}. ${n} chord${n===1?'':'s'} kept the old fingering and now sound${n===1?'s':''} different.`,'Find new shapes',()=>{ if(song.id!==sid) return; const gone=all().reduce((k,c)=>k+offNeck(c,i=>was[i]-now[i]),0); commit(()=>{
    for(const s of song.sections) s.chords=s.chords.map(c=>lost.has(c.id)?{...c,...reshape(c,0,was)}:c.moves?{...c,moves:shiftMoves(c.moves,i=>was[i]-now[i])}:c) });
    if(gone) toast(`${gone===1?'One moved note':gone+' moved notes'} didn’t fit on the neck in this tuning and ${gone===1?'was':'were'} left out.`,'Undo',acts.undo) }); }
function addProg(p,fresh){
  commit(()=>{ if(fresh){ song.sections.push(newSec(freeName())); prefs.sec=song.sections.length-1 }
    const s=sec(), k=endKey(s), pk=progKey(p,k), cs=progChords(p,pk);
    if(kv(pk)!==kv(k)){ if(!s.chords.length) s.key=pk; else cs[0].key=pk }
    s.chords.push(...cs) }); prefs.view='compose'; render(); toast(`${p.name} added to ${sec().name||'the section'}.`) }
// Verse, Verse 2, Verse 3
function nextName(name){ const base=(name||'').replace(/\s+\d+$/,'')||'Section', have=song.sections.map(s=>s.name); let n=2; while(have.includes(`${base} ${n}`)) n++; return `${base} ${n}` }
// Says which moves a key change had to leave out, if any
const freshLost=()=>{ lostMoves.n=0; lostMoves.in=[] }, lostText=()=>{ const n=lostMoves.n, on=[...new Set(lostMoves.in)]; freshLost(); return n?`${n===1?'One move':n+' moves'} on ${joinAnd(on)} didn’t fit on the neck and ${n===1?'was':'were'} left out.`:'' };
function dupSection(how,key){
  const from=sec(), s=clone(from); s.id=uid(); s.name=nextName(from.name); s.chords.forEach(c=>c.id=uid()); freshPlaces(s.chords);
  if(how==='chords'){ s.note=''; s.chords.forEach(c=>{ delete c.moves }) }
  let gone=''; if(how==='key'){ freshLost(); const d=mod(pc(key.root)-pc(secKey(from).root)); let k=key; s.key=key;
    if(d) s.chords=s.chords.map(c=>{ if(c.key) k={root:cleanKey(spellInKey(pc(c.key.root)+d,C0),c.key.mode),mode:c.key.mode}; return {...transposeChord(c,d,k),...(c.key?{key:k}:{})} }); gone=lostText() }
  shut(); stop(); commit(()=>{ song.sections.splice(prefs.sec+1,0,s); prefs.sec++ },{quiet:1,label:how==='key'?'in '+pretty(kv(key)):how==='chords'?'without moves':''});
  toast(`${s.name} added${how==='key'?' in '+pretty(kv(key)):how==='chords'?' with chords only':''}.${gone?' '+gone:''}`,'Undo',acts.undo);
}
function dupTile(i){ use('dup'); commit(()=>{ const c=clone(sec().chords[i]); delete c.key; sec().chords.splice(i+1,0,{...c,id:uid()}) }) }
function freeName(){ const have=song.sections.map(s=>s.name); return ['Verse','Chorus','Bridge','Intro','Closing','Section A','Section B','Section C'].find(n=>!have.includes(n))||'Section '+(have.length+1) }
function moveKey(scope,to){
  const s=sec(), from=scope==='song'?song.key:secKey(s), target=to||song.key, d=mod(pc(target.root)-pc(from.root));
  const secs=scope==='song'?song.sections.filter(x=>!x.key):[s], has=secs.some(x=>x.chords.length);
  commit(()=>{ if(scope==='song') song.key=to; else s.key=to });
  if(d&&has) toast(`Key is now ${pretty(kv(target))}. The chords stayed the same.`,'Move chords too',()=>{ if(!secs.every(x=>song.sections.includes(x))) return; freshLost(); commit(()=>{
    for(const x of secs){ let k=target; x.chords=x.chords.map(c=>{ if(c.key) k={root:cleanKey(spellInKey(pc(c.key.root)+d,C0),c.key.mode),mode:c.key.mode}; return {...transposeChord(c,d,k),...(c.key?{key:k}:{})} }) } },{quiet:1,label:'in '+pretty(kv(target))}); const gone=lostText(); if(gone) toast(gone,'Undo',acts.undo) });
}

// ---- Share one song as a file, and bring one in as a new copy ----
let bringOne=false, incoming=null;
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
function shareSheet(id){ const s=items[id]?.data; if(!s) return; const recs=recsOf(id), notes=!!(s.note||s.sections.some(x=>x.note)), mb=recs.reduce((a,x)=>a+(x.size||0),0)/1e6;
  sheet(`<div class="stack"><div class="row"><h2 class="grow">Share ${esc(s.title)||'Untitled song'}</h2><button data-act="shut">Close</button></div><p>This makes a file you can send by AirDrop, Messages or email. The other person opens it in Chord Composer with Songs, then Bring in a song. Your song stays as it is.</p>
  ${notes?'<label class="ck"><input type="checkbox" id="shnotes"> Include my comments</label>':''}${recs.length?`<label class="ck"><input type="checkbox" id="shrecs"> Include ${plural(recs.length,'recording')} (${mb<.1?'under 0.1':mb.toFixed(1)} MB)</label>`:''}
  <p class="sm">The file has the chords, moves, sections and themes.${notes||recs.length?` Your ${notes&&recs.length?'comments and recordings are':notes?'comments are':'recordings are'} left out unless you tick them.`:''}</p><div class="row"><button class="pri" data-act="songsend" data-id="${esc(id)}">Share the file</button><button data-act="songs">Back to Songs</button></div></div>`) }
async function sendSong(id){ if(!items[id]?.data) return shut(); const s=clone(items[id].data), notes=$('shnotes')?.checked, recs=$('shrecs')?.checked?recsOf(id):[], out=[]; delete s.example; delete s.draft; delete s.fresh;
  if(!notes){ s.note=''; for(const x of s.sections) x.note='' }
  if(recs.length) toast('Getting the recordings ready…');
  let bad=0; for(const d of recs) try{ const b=await getAudio(d); out.push({name:d.name,at:d.at,dur:d.dur,type:b.type||d.type,sec:s.sections.findIndex(x=>x.id===d.sec),b64:await asText(b)}) }catch{ bad++ }
  const name=(s.title||'Untitled song').replace(/[^\p{L}\p{N} ._-]/gu,'').trim()||'Song';
  try{ await dl.save({filename:`${name} - Chord Composer.json`,data:new Blob([JSON.stringify({app:'chord-composer-song',v:1,song:s,recs:out})],{type:'application/json'})}); toast(`${s.title||'Untitled song'} is ready to share.${bad?` ${plural(bad,'recording')} couldn’t be included.`:''}`) }
  catch(e){ if(e?.code!=='declined') toast('The song couldn’t be shared.') } }
// A shared file comes from someone else, so the song is rebuilt from the parts the app knows, with new ids throughout
const str=(v,n=80)=>typeof v==='string'?v.slice(0,n):'', num=(v,a,b,d)=>typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.trim()&&Number.isFinite(+v)?Math.min(b,Math.max(a,+v)):d, arr=(v,n)=>Array.isArray(v)?v.slice(0,n):[], note=v=>/^[A-G](#|b)?$/.test(v)?v:'';
const cleanKeyOf=k=>k&&note(k.root)&&['major','minor'].includes(k.mode)?{root:k.root,mode:k.mode}:null, cleanFing=v=>/^[1-4T]$/.test(v)?String(v):'';
function cleanMove(m){ const d={}, g={}; for(let i=0;i<6;i++){ const f=m?.d?.[i]; if(f!=null&&f!==''&&Number.isInteger(+f)&&+f>=-1&&+f<=NECK) d[i]=+f; const x=m?.g?.[i]; if(x===''||cleanFing(x)) g[i]=cleanFing(x) }
  return {at:m?.at==null||m.at===''||!(num(m.at,0,1000,0)>=1)?'':String(+m.at),t:typeof m?.t==='string'&&Object.hasOwn(TECH,m.t)?m.t:'',d,g} }
function cleanChord(c){ if(!c||!note(c.root)||!Object.hasOwn(T,c.type)||!Array.isArray(c.frets)||c.frets.length!==6||!c.frets.every(f=>Number.isInteger(f)&&f>=-1&&f<=NECK)) throw Error('chord');
  const o={root:c.root,type:c.type,bass:note(c.bass),custom:str(c.custom),frets:[...c.frets],fingers:Array.from({length:6},(_,i)=>cleanFing(c.fingers?.[i]))}, m=arr(c.moves,64).map(cleanMove), b=Math.round(num(c.beats,0,400,0)*2)/2; if(m.length) o.moves=m; if(b) o.beats=b; return o }
function cleanTuning(t){ if(!t||!Array.isArray(t.notes)||t.notes.length!==6||!t.notes.every(n=>Number.isInteger(n)&&n>=20&&n<=90)) return null; const k=TUNINGS.find(y=>y.id===t.id&&y.notes.join()===t.notes.join()); return k?k.id==='std'?null:clone(k):{id:'custom',name:'Custom',notes:[...t.notes],shift:0} }
// keep: true for the person's own backup, where ids stay; a song shared by someone else gets new ones
function readSong(x,keep=false){ const ids=Object.create(null), nid=v=>keep&&okId(v)?v:ids['_'+v]??=uid(), own=v=>keep&&okId(v)?v:uid();
  if(!x||!Array.isArray(x.sections)||!x.sections.length) throw Error('song');
  const themes=arr(x.themes,200).filter(t=>t&&typeof t==='object').map(t=>({id:nid(t.id),name:str(t.name,200),c:Math.round(num(t.c,0,99,0)),versions:arr(t.versions,200).filter(v=>v&&typeof v==='object').map(v=>({id:nid(v.id),n:Math.round(num(v.n,1,999,1)),label:str(v.label,200),chords:arr(v.chords,500).map(cleanChord)}))})).filter(t=>t.versions.length);
  const placed=(t,v)=>themes.some(a=>a.id===nid(t)&&a.versions.some(b=>b.id===nid(v)));
  const o={id:own(x.id),title:str(x.title,300),key:cleanKeyOf(x.key)||{...C0},tempo:Math.round(num(x.tempo,30,240,84)),note:str(x.note,200000),sections:x.sections.slice(0,300).map(s=>{ if(!s||typeof s!=='object') throw Error('section'); return {id:own(s.id),name:str(s.name,200),key:cleanKeyOf(s.key),repeat:Math.round(num(s.repeat,1,8,1)),note:str(s.note,200000),chords:arr(s.chords,2000).map(c=>{ const n={id:own(c?.id),...cleanChord(c)}, k=cleanKeyOf(c.key); if(k) n.key=k; if(c.th&&placed(c.th.t,c.th.v)) n.th={i:nid(c.th.i),t:nid(c.th.t),v:nid(c.th.v)}; return n })} })};
  if(themes.length) o.themes=themes; if(METERS.includes(x.time)) o.time=x.time; const t=cleanTuning(x.tuning); if(t) o.tuning=t; if(keep&&x.example) o.example=true;
  return o }
// Everything from a backup or the online copy is rebuilt from the parts the app knows. Anything unreadable throws and is skipped.
function cleanItem(kind,x,id){ if(!x||typeof x!=='object'||!okId(id)) throw Error('item');
  if(kind==='song') return {...readSong(x,true),id};
  if(kind==='voicing') return {id,...cleanChord(x),tuning:cleanTuning(x.tuning),label:str(x.label,200)};
  if(kind==='prog'){ const mode=x.mode==='minor'?'minor':'major', o={id,name:str(x.name,200),num:str(x.num,4000),mode,tag:str(x.tag,200)}, key=cleanKeyOf(x.key); if(Array.isArray(x.cs)&&x.cs.length&&key) Object.assign(o,{cs:arr(x.cs,500).map(cleanChord),key,tuning:cleanTuning(x.tuning)}); else if(!parseProg(o.num,{root:'C',mode}).length||parseProg(o.num,{root:'C',mode}).some(c=>!c)) throw Error('prog'); return o }
  if(kind==='rec'){ if(!okId(x.song)) throw Error('rec'); return {id,song:x.song,name:str(x.name,200)||'Recording',at:num(x.at,0,8e15,Date.now()),dur:num(x.dur,0,86400,0),type:cleanType(x.type)||'audio/mp4',size:num(x.size,0,1e9,0),sec:okId(x.sec)?x.sec:'',n:Math.round(num(x.n,0,1000,0)),up:!!x.up} }
  throw Error('kind') }
const cleanType=t=>{ const m=String(t||'').split(';')[0].trim().toLowerCase(); return /^audio\/[a-z0-9.+-]{1,40}$/.test(m)?m:'' }, MAXREC=30e6, MAXIN=200e6;
function readAudio(a,type){ if(typeof a?.b64!=='string'||a.b64.length>MAXREC*1.4) throw Error('audio'); const t=cleanType(a.type||type||'audio/mp4'); if(!t) throw Error('type'); const bin=atob(a.b64), u=new Uint8Array(bin.length); if(!u.length) throw Error('empty'); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return new Blob([u],{type:t}) }
function bringSheet(d){ const s=readSong(d.song), recs=(Array.isArray(d.recs)?d.recs:[]).slice(0,100).filter(a=>typeof a?.b64==='string'&&a.b64&&cleanType(a.type)); incoming={s,recs};
  const was=s.title||'Untitled song', have=list('song').map(x=>x.title||'Untitled song'); let t=was, n=1; while(have.includes(t)) t=`${was} (shared${n++>1?' '+(n-1):''})`; s.title=t;
  const notes=!!(s.note||s.sections.some(x=>x.note));
  sheet(`<div class="stack"><div class="row"><h2 class="grow">Bring in this song?</h2><button data-act="shut">Cancel</button></div><div class="take"><h3>${esc(was)}</h3><p>${pretty(kv(s.key))}, ${esc(s.time||'4/4')}, ${s.tempo} bpm, ${esc(tuneName(s.tuning))}${s.tuning?'':' tuning'}</p><p>${s.sections.map(x=>`${esc(x.name)||'Untitled'}: ${plural(x.chords.length,'chord')}`).join('<br>')}</p>${notes||recs.length?`<p>Comes with ${[notes?'comments':'',recs.length?plural(recs.length,'recording'):''].filter(Boolean).join(' and ')}.</p>`:''}</div>
  <p class="sm">${t!==was?`You already have a song with this name, so this one will be called ${esc(t)}. `:''}It’s added as a new song. Nothing you have is changed.</p><div class="row"><button class="pri" data-act="bringadd">Add to my songs</button></div></div>`) }
async function bringAdd(){ if(!incoming) return; const {s,recs}=incoming; incoming=null; stop(true); put('song',s); let bad=0;
  for(const a of recs) try{ const id=uid(), b=readAudio(a); await keepAudio(id,b); put('rec',{id,song:s.id,name:String(a.name||'Recording').slice(0,80),at:Number.isFinite(a.at)?a.at:Date.now(),dur:num(a.dur,0,86400,0),type:b.type,size:b.size,sec:s.sections[a.sec]?.id||'',n:0,up:false}) }catch{ bad++ }
  shut(); openSong(s); prefs.view='compose'; render(); sendAudio(); toast(`${s.title} added to your songs.${bad?` ${plural(bad,'recording')} couldn’t be read.`:''}`) }

// ---- Taps ----
const find=id=>[...list('prog'),...PROGS].find(p=>p.id===id);
const acts={
  recs:()=>recSheet(),recstart:()=>startRec(),recstop:()=>stopRec(),recadd:()=>$('recfile').click(),recplay:d=>playRec(d.id),recsave:d=>saveRec(d.id),
  recdel:d=>{ if(askDel!==d.id){ askDel=d.id; return recSheet() } askDel=null; dropRec(d.id); recSheet(); render() },
  hearsong:d=>{ if(!recsOf(d.id).length||!items[d.id]?.data) return; if(d.id!==song.id){ openSong(items[d.id].data); render() } recSheet(); playRec(recsOf(song.id)[0].id) },
  pbars:()=>{prefs.bars=prefs.bars===false;render()},
  len:d=>{ const m=meter(song.time), b=beatsOf(E.c,m), v=d.v?+d.v:d.d>0?Math.floor(b)+1:Math.ceil(b)-1; if(v<1||v>m.n*8) return; if(v===m.n) delete E.c.beats; else E.c.beats=v; drawEditor() },
  notes:()=>{prefs.notes=!prefs.notes;render()},pmoves:()=>{prefs.pm=prefs.pm===false;render()},pnotes:()=>{prefs.pn=prefs.pn===false;render()},
  tuneset:()=>{const notes=[0,1,2,3,4,5].map(i=>+$('ct'+i).value), p=TUNINGS.find(t=>!t.shift&&t.notes.join()===notes.join());shut();setSongTuning(p?p.id==='std'?null:clone(p):{id:'custom',name:'Custom',notes,shift:0})},
  emode:d=>{E.mode=d.v;if(d.v==='moves'&&!steps().length)E.step=-1;drawEditor()},step:d=>{E.step=+d.i;drawEditor()},addstep:()=>addStep(),copystep:()=>addStep(true),delstep:()=>{steps().splice(E.step,1);E.step--;drawEditor()},stepreset:()=>{const m=curStep();m.d={};m.g={};drawEditor()},
  fwin:d=>{F.base=Math.max(1,Math.min(NECK-4,F.base+ +d.d));drawFind()},fclear:()=>{F.base=1;setFind([-1,-1,-1,-1,-1,-1])},fpick:d=>{F.pick=+d.i;drawFind()},
  flisten:()=>strum(fShape()),fedit:()=>edit('new',fShape()),fadd:()=>{const c=fShape();commit(()=>sec().chords.push({...c,id:uid()}));toast(`${chordName(c)} added to ${sec().name||'the section'}.`,'Show',()=>{prefs.view='compose';render()})},
  fsave:()=>{const c=fShape(),old=list('voicing').find(v=>tuneKey(v.tuning)===TUNING.join()&&same(v,c)&&shapeKey(v)===shapeKey(c));if(!old)put('voicing',{id:uid(),...c,tuning:clone(song.tuning||null),label:''});toast(`${chordName(c)} ${old?'is already in':'saved to'} my voicings.`)},
  tmtheme:d=>{ $('tmenu').hidden=true; const c=sec().chords[+d.i]; c.th?themeSheet(c.th.i):pickStart(+d.i) },thmenu:d=>themeSheet(d.i),themes:()=>themesSheet(),pickone:()=>pickEnd(pick.a),pickno:()=>{pick=null;render()},pthemes:()=>{prefs.pt=prefs.pt===false;render()},
  thadd:d=>{ const name=$('thnew').value.trim(); shut(); addTheme(+d.a,+d.z,d.t,name) },
  thplay:()=>{ const x=runOf(thHere); shut(); playSection(x.cs,x.a) },verplay:d=>{ stop(); playSection(verOf(d.t,d.v).chords,null) },
  thdup:()=>{ const i=thHere; shut(); commit(()=>{ const x=runOf(i), cs=clone(x.cs); cs.forEach(c=>{c.id=uid();delete c.key}); freshPlaces(cs); x.s.chords.splice(x.a+x.cs.length,0,...cs) }) },
  thmove:d=>{ const x=runOf(thHere); commit(()=>{ const u=units(x.s.chords), k=u.findIndex(y=>y[0].th?.i===thHere), j=k+ +d.d; [u[k],u[j]]=[u[j],u[k]]; x.s.chords=u.flat() }); themeSheet(thHere) },
  verins:d=>{ shut(); commit(()=>{ const i=uid(); sec().chords.push(...clone(verOf(d.t,d.v).chords).map(c=>({...c,id:uid(),th:{i,t:d.t,v:d.v}}))) }); const t=themeOf(d.t); toast(`${verName(t,verOf(d.t,d.v))} added to ${sec().name||'the section'}.`) },
  verswap:d=>{ commit(()=>{ const x=runOf(thHere); place(x,verOf(x.t,d.v).chords,d.v) }); reSheet() },verdel:d=>{ commit(()=>{ const t=themeOf(d.t); t.versions=t.versions.filter(v=>v.id!==d.v) }); reSheet() },
  thall:()=>{ const i=thHere; shut(); changeAll(i) },thun:()=>{ const i=thHere; shut(); commit(()=>runOf(i).cs.forEach(c=>delete c.th)) },thdel:()=>{ const i=thHere; shut(); commit(()=>{ const x=runOf(i); x.s.chords.splice(x.a,x.cs.length) }); toast('Chords removed.','Undo',acts.undo) },
  thkill:d=>{ commit(()=>{ runs().filter(x=>x.t===d.t).forEach(x=>x.cs.forEach(c=>delete c.th)); song.themes=song.themes.filter(t=>t.id!==d.t) }); themesSheet(); toast('Theme deleted. Its chords are still in the song.','Undo',()=>{acts.undo();if($('sheet').open)themesSheet()}) },
  tmdup:d=>{$('tmenu').hidden=true;dupTile(+d.i)},tmedit:d=>{$('tmenu').hidden=true;openTile(+d.i)},tmdel:d=>{$('tmenu').hidden=true;removeTile(+d.i)},
  songs:songsSheet,shut,undo:()=>step(undo,redo),redo:()=>step(redo,undo),
  view:d=>{prefs.view=d.v;stop();render()},lib:d=>{prefs.lib=d.v;stop(true);render()},
  sec:d=>{prefs.sec=+d.i;stop();render()},addsec:()=>commit(()=>{song.sections.push(newSec(freeName()));prefs.sec=song.sections.length-1}),
  quick:d=>commit(()=>sec().chords.push(voiced(parseNumeral(d.n,endKey(sec()))))),
  new:()=>{ const k=endKey(sec()); edit('new',voiced({root:k.root,type:k.mode==='minor'?'m':'maj',bass:''})) },
  toprogs:()=>{prefs.view='library';prefs.lib='progs';render()},secmenu:secSheet,play:()=>playing?stop(true):playSection(),
  pnum:()=>{prefs.num=!prefs.num;render()},pfrets:()=>{const on=prefs.shapes||!prefs.pf;prefs.pf=on;if(on)prefs.shapes=false;for(const s of song.sections) delete prefs.sv?.[s.id];render()},pshapes:()=>{prefs.shapes=!prefs.shapes;if(prefs.shapes)prefs.pf=false;for(const s of song.sections) delete prefs.sv?.[s.id];render()},pop:()=>{},pophear:d=>strum(song.sections.find(s=>s.id===d.s).chords[+d.i]),
  secview:d=>{ const s=song.sections.find(x=>x.id===d.id); prefs.sv={...prefs.sv,[d.id]:viewOf(s)===d.v?'n':d.v}; render() },z:d=>{prefs.z=Math.max(24,Math.min(84,prefs.z+ +d.d));render()},
  lroot:d=>{prefs.lr=d.v;render()},libshape:d=>edit('new',{root:prefs.lr,type:prefs.lt,...clone(libShapes[d.i])}),
  newvoice:()=>edit('voicing',mk(song.key.root,song.key.mode==='minor'?'m':'maj')),openvoice:d=>{const v=items[d.id].data;edit('voicing',v,{id:v.id,label:v.label,tuning:clone(v.tuning||null)})},
  useprog:d=>addProg(find(d.id)),secprog:d=>addProg(find(d.id),1),delprog:d=>{const p=find(d.id);del(d.id);render();toast('Progression deleted.','Undo',()=>{put('prog',p);render()})},
  pbadd:d=>{pb.num=(pb.num.trim()+' '+d.v).trim();$('pbnum').value=pb.num;preview()},pbback:()=>{pb.num=splitNumerals(pb.num).slice(0,-1).join(' ');$('pbnum').value=pb.num;preview()},
  pbsave:()=>{ if(!preview()) return toast('Add numerals the app can read first.'); put('prog',{id:uid(),name:pb.name.trim()||'My progression',num:splitNumerals(pb.num).join(' '),mode:$('pbmode').value,tag:''}); pb={name:'',num:'',mode:null}; stop(true); render(); toast('Progression saved.') },
  listen:()=>strum(E.c),cancel:close,done:finish,finger:d=>{E.finger=d.v;if(d.v==='auto')refinger();drawEditor()},
  win:d=>{E.base=Math.max(1,Math.min(NECK-4,E.base+ +d.d));drawEditor()},
  slide:d=>{ const n=+d.d,c=E.c,shut=!c.frets.includes(0); if(c.moves){ const was=clone(c.moves), k=moveNotes(was); c.moves=shiftMoves(was,()=>n); const gone=k-moveNotes(c.moves); if(gone){ const old=clone({...c,moves:was}), base=E.base, me=E; toast(`${gone===1?'One moved note':gone+' moved notes'} can’t go any ${n<0?'lower':'higher'}, so ${gone===1?'it was':'they were'} left out.`,'Undo',()=>{ if(E===me){ Object.assign(E.c,old); E.base=base; drawEditor() } }) } } c.frets=c.frets.map(f=>f>0?f+n:f); if(shut){ c.root=spellInKey(pc(c.root)+n,eKey()); if(c.bass) c.bass=spellInKey(pc(c.bass)+n,eKey()); c.custom='' } E.touched=true; E.base=windowFor(c.frets,5).base; drawEditor() },
  clear:()=>{E.c.frets=[-1,-1,-1,-1,-1,-1];E.c.fingers=['','','','','',''];E.touched=true;drawEditor()},
  setname:d=>setName(d.r,d.t,d.b,true),rename:d=>setName(d.r,d.t,d.b,false),
  pick:d=>{const s=E.list[d.i];if(!s) return;putShape(s);E.touched=false;E.base=windowFor(s.frets,5).base;drawEditor()},
  savevoice:()=>{saveVoice();drawEditor()},deltile:()=>{const i=E.i;close();removeTile(i)},duptile:()=>{const i=E.i,c=clone(E.c);delete c.key;close();commit(()=>sec().chords.splice(i+1,0,{...c,id:uid()}))},
  delvoice:()=>{const v=items[E.id].data;del(E.id);close();render();toast('Voicing deleted.','Undo',()=>{put('voicing',v);render()})},
  voiceadd:()=>{const c=clone(E.c);close();delete c.label;delete c.tuning;commit(()=>sec().chords.push({...c,id:uid()}));toast(`${chordName(c)} added to ${sec().name||'the section'}.`)},
  how:()=>welcome(),hioff:()=>{prefs.hi=1;savePrefs();$('hello').hidden=true},exsong:()=>{ shut(); const x=list('song').find(s=>s.example&&/\(example\)$/.test(s.title)); if(x){ if(x.id!==song.id) openSong(x) } else { const n=starter(); delete n.fresh; openSong(n) } prefs.hi=0; prefs.wel=1; prefs.view='compose'; render() },
  newsong:()=>{prefs.wel=1;shut();openSong(blank());prefs.view='compose';render();$('title').focus()},opensong:d=>{shut();if(d.id!==song.id)openSong(items[d.id].data);render()},
  dupsong:d=>{const s=clone(items[d.id].data);s.id=uid();s.title=(s.title||'Untitled song')+' copy';delete s.example;put('song',s);songsSheet()},
  delsong:d=>{const s=items[d.id].data;del(d.id);if(song.id===d.id)openLatest();render();songsSheet();toast(`${s.title||'Untitled song'} deleted.`,'Undo',()=>{put('song',s);render();if($('sheet').open)songsSheet()})},
  backup:async()=>{ const live=Object.entries(items).filter(([,v])=>!v.deleted), recs=live.filter(([,v])=>v.kind==='rec'), got=[], parts=[]; let bad=0; if(recs.length) toast('Getting your recordings ready…');
    for(const [id,v] of recs) try{ const b=await getAudio(v.data); parts.push(`${got.length?',':''}${JSON.stringify(id)}:{"type":${JSON.stringify(b.type)},"b64":"`,await asText(b),'"}'); got.push(id) }catch{ bad++ }
    const out=Object.fromEntries(live.filter(([id,v])=>v.kind!=='rec'||got.includes(id))), n=live.filter(([,v])=>v.kind==='song').length;
    try{ await dl.save({filename:`chord-composer-backup-${new Date().toLocaleDateString('en-CA')}.json`,data:new Blob(['{"app":"fingerstyle-songbook","items":',JSON.stringify(out),',"audio":{',...parts,'}}'],{type:'application/json'})}); prefs.backed=Date.now(); savePrefs(); if($('sheet').open&&$('sheet').querySelector('.song')) songsSheet(); toast(`Backed up ${n} ${n===1?'song':'songs'}${got.length?` and ${got.length} ${got.length===1?'recording':'recordings'}`:''}.${bad?` ${bad} ${bad===1?'recording':'recordings'} couldn’t be loaded and ${bad===1?'is':'are'} not in it.`:''}`) }
    catch(e){ if(e?.code!=='declined') toast('The backup wasn’t saved.') } },
  restorepick:()=>{ bringOne=false; $('restore').click() },songbring:()=>{ bringOne=true; $('restore').click() },songshare:d=>shareSheet(d.id),songsend:d=>sendSong(d.id),bringadd:()=>bringAdd(),
  secnm:d=>{commit(()=>sec().name=d.v);secSheet()},secmove:d=>{commit(()=>{const i=prefs.sec,j=i+ +d.d,a=song.sections;[a[i],a[j]]=[a[j],a[i]];prefs.sec=j});secSheet()},
  secdup:d=>dupSection(d.m,vk($('dupkey').value)),
  secdel:()=>{shut();stop();commit(()=>{song.sections.splice(prefs.sec,1);prefs.sec=Math.max(0,prefs.sec-1)});toast('Section deleted.','Undo',acts.undo)},
  mapset:d=>{prefs.map=d.v;mp.to=false;mp.routes=null;mp.mv=null;stop(true);render()},mapgo:d=>{ mp.tp=d.p&&!mp.to?{n:chordName(chordAt(d.v,mapKey())),x:+d.p.split(' ')[0],y:+d.p.split(' ')[1]}:null; mapGo(d.v) },tzoom:d=>{ mp.vw.z=Math.min(2.4,Math.max(.7,mp.vw.z*+d.d)); tonDraw() },tzhome:()=>{ mp.vw=null; tonDraw() },fnt:d=>{prefs.fnt=d.v;stop(true);render()},hto:d=>{ mp.cmp=clone(mp.tos[+d.i]); stop(true); render(); ckPair([mp.cur,mp.cmp]) },mapnear:d=>{ mp.to=false; mapTap(mp.near[+d.i]) },mapchip:d=>{ if(prefs.map==='clock'&&prefs.ck==='path') prefs.ck='chord'; goPath(+d.i) },maphear:()=>{stop(true);strum(mp.cur)},
  mapadd:()=>{ stop(true); if(!mp.path.length) mp.t0=mp.tp; mp.tp=null; layPath([...mp.path,{...clone(mp.cur),id:pathId(mp.cur)}],true); mp.cur=clone(mp.path.at(-1)); render(); document.querySelector('#mpath .mchips')?.lastElementChild.scrollIntoView({block:'nearest',inline:'end'}); if(prefs.map==='clock') toast(`${chordName(mp.cur)} added to your path.`,'See whole path',seePath) },mapundo:()=>{stop(true);mp.path=mp.hist.pop()||[];{const p=mp.path[pathAt()]; if(p) mp.cur=clone(p)} mp.routes=null;mp.note='';render()},mapclear:()=>{stop(true);layPath([]);render()},
  mapshape:()=>{ const c=mp.cur, l=shapesFor(c), i=l.findIndex(x=>x.frets.join()===c.frets.join()), s=l[(i+1)%l.length]; if(s) { const on=onPath(), id=on?c.id:uid(); if(!on&&mp.src?.[c.id]){ mp.src[id]=mp.src[c.id]; mp.base[id]=mp.base[c.id] } const {n:x,lost}=carry(c,s,mp.hold?.id===c.id?mp.hold:mp.hold={}), n={...x,id}, was=clone(c); mp.hold.id=id; putPath(n); mapTap(n); if(lost) toast(lostMsg(lost),'Undo',()=>{ if(mp.cur?.id===id){ const o={...was,id}; putPath(o); mapTap(o) } }) } },
  mapto:()=>{mp.to=!mp.to;render()},maproute:d=>{ stop(true); mp.ri=+d.i; layRoute(); render(); playMap() },mapplay:()=>playing?stop(true):playMap(),
  mapuse:()=>savePath(),mapins:()=>insertChord(mp.cur),ckins:()=>insertChord(mp.cmp),beins:d=>insertChord(mp.bet[+d.i]),behear:d=>{ mp.cmp=clone(mp.bet[+d.i]); mp.mv=null; stop(true); render(); ckPair([mp.path[mp.at],mp.cmp,nextUp()]) },
  mapsave:()=>{ const p=mp.path, a=chordName(p[0]), b=chordName(p.at(-1)); saveProg(`${MAPNAMES[prefs.map]} path, ${a} to ${b}`,p,mapKey(),'From a map'); toast('Saved to my progressions.','Show',acts.toprogs) },
  ckiv:d=>{prefs.civ=d.v;render()},cks:d=>{prefs.cks=d.v;stop(true);render()},ckrun:d=>{ stop(true); const k=mapKey(), r=+d.v, b=r<4?60+r:48+r, l=scaleOf(k).map(p=>mod(p-r)).sort((a,b)=>a-b); ladder([...l,12].map(x=>b+x)) },
  seepath:()=>{ stop(true); seePath() },ckview:d=>{prefs.ck=d.v;mp.mv=null;stop(true);render()},ckany:d=>{prefs.cany=d.v;render()},ckoff:()=>{ const n=onPath()&&nextUp(); mp.cmp=n&&mp.cmp&&chordName(n)!==chordName(mp.cmp)?clone(n):null; render() },
  ckgo:d=>{ const k=mapKey(), p=+d.v; if(prefs.ck==='scale'&&prefs.cks==='blues'&&p===bluePc(k)){ stop(true); return ladder([60+p,59+p,60+p,61+p]) } const key=inKeyPcs(k), n=mapNote(p,k), S=k.mode==='minor'?MODES[4][1]:MODES[1][1]; mapTap(nearShape(onScale(p,S.map(x=>mod(x+pc(k.root))),n)||uns(n,'maj'),mp.cur)) },
  ckcmp:d=>{ const x=mp.near[+d.i], same=mp.cmp&&chordName(mp.cmp)===chordName(x); mp.cmp=same?null:clone(x); mp.mv=null; stop(true); render(); if(!same) ckPair([mp.cur,mp.cmp]) },
  ckboth:()=>ckPair([mp.cur,mp.cmp]),ckto:()=>{ const x=mp.cmp; mp.cmp=null; mapTap(x) },ckadd:()=>{ stop(true); layPath([...mp.path,...(mp.path.length?[]:[{...clone(mp.cur),id:pathId(mp.cur)}]),{...clone(mp.cmp),id:pathId(mp.cmp)}]); mp.cur=clone(mp.path.at(-1)); mp.cmp=null; render(); if(prefs.map==='clock') toast(`${chordName(mp.cur)} added to your path.`,'See whole path',seePath) },
  ckpull:d=>{ const k=mapKey(), h=relMajor(k), t=+d.v?pc(k.root):h, a=voiced(uns(spellInKey(mod(t+7),k),'7')), b=nearShape(uns(spellInKey(t,k),+d.v?'m':'maj'),a); ckPair([a,b]) },
  mvhear:d=>{ const m=mp.ideas[+d.i], c=clone(mp.cur); mp.mv=[m.from,m.p]; const e=$('map'), q=mp.cmp; mp.cmp=null; if(e) e.outerHTML=clockSvg(mapKey()); mp.cmp=q; const n=m.lead&&(onPath()&&nextUp()||mp.cmp); c.moves=[{d:{[m.s]:m.f},g:{}},...lastStep(c,m)]; stop(true); if(n) ckPair([c,n]); else strum(c) },
  mvadd:d=>{ const m=mp.ideas[+d.i], c=clone(mp.cur), was=clone(mp.cur), at=mvAt(c,m), k=mapKey(), nn=p=>pretty(noteIn(c,p)||noteK(p,k)), nm=`${nn(m.from)} to ${nn(m.p)}`; stop(true);
    if(at>=0){ const next=c.moves[at+1]; c.moves.splice(at,next&&!Object.keys(next.d).length?2:1); if(!c.moves.some(x=>Object.keys(x.d).length)) delete c.moves; putPath(c); mapTap(c); return toast(`${nm} removed from ${chordName(c)}.`) }
    const st={d:{[m.s]:m.f},g:{}}; st.g[m.s]=freeFinger(c,st,m.s,m.f); { const l=c.moves||[], hang=l.length&&Object.keys(l.at(-1).d).length&&!m.lead; c.moves=hang?[...l.slice(0,-1),st,{d:{},g:{}},l.at(-1)]:[...l,st,...lastStep(c,m)] } putPath(c); mapTap(c); if(prefs.map==='clock'){ mp.mv=[m.from,m.p]; const e=$('map'); if(e) e.outerHTML=clockSvg(k) }
    toast(`${nm} added to ${chordName(c)}${onPath()?' in your path':''}.`,'Undo',()=>{ putPath(was); mapTap(was) }) },mvclear:()=>{ const c=clone(mp.cur); delete c.moves; putPath(c); mapTap(c) },
  srcsave:()=>{ const o=srcOf(); if(!o) return; const c=mp.cur, n=o.s.name||'your song'; commit(()=>{ o.c.frets=[...c.frets]; o.c.fingers=[...c.fingers]; if(c.moves?.length) o.c.moves=clone(c.moves); else delete o.c.moves }); render(); toast(`${chordName(c)} updated in ${n}.`,'Undo',acts.undo) },
  modego:d=>{mp.mode=+d.v;stop(true);render();acts.modehear()},modehear:()=>{ const k=modeKey(); modeRun(k,[mp.mode??homeMode(k)]) },modevs:()=>{ const k=modeKey(); modeRun(k,[homeMode(k),mp.mode]) },
  tmmap:d=>{ $('tmenu').hidden=true; mapCur(); const t=sec().chords[+d.i]; prefs.view='library'; prefs.lib='maps'; if(prefs.map==='clock') prefs.ck='chord';
    if(!mp.path.length||mp.sid!==song.id||!pending()) traceMap('s:'+prefs.sec); let i=mp.path.findIndex(x=>mp.src?.[x.id]===t.id); if(i>=0){ mp.cmp=null; return goPath(i,true) }
    mp.cur={...snap([t])[0],id:uid()}; link(mp.cur.id,t); mp.cmp=null; mp.mv=null; mp.at=null; const nx=sec().chords[+d.i+1]; if(nx&&chordName(nx)!==chordName(t)){ mp.cmp={...snap([nx])[0],id:uid()}; link(mp.cmp.id,nx) } stop(true); render() },
  kadd:()=>{ stop(true); K.cs=[...K.cs,uns(K.r,K.t)]; kEdit() },kback:()=>{ stop(true); K.cs=K.cs.slice(0,-1); kEdit() },kclear:()=>{ stop(true); K.cs=[]; kEdit() },ksec:d=>{ stop(true); kLoad(d.v); render() },
  kplay:(d,b)=>{ if(playing&&b.textContent==='Stop') return stop(true); const x=kres[+d.i], cs=(K.cs.length>12?K.cs.slice(-8):K.cs).map(c=>c.frets?clone(c):voiced(c)), end=nearShape(uns(x.k.root,x.k.mode==='major'?'maj':'m'),cs.at(-1)), was=b.textContent; playSection([...cs,end],null,$('kc-'+d.i)); if(playing) b.textContent='Stop'; b.dataset.t=was },
  kset:d=>{ const k=kres[+d.i].k, all=K.src==='all', x=song.sections.find(s=>'s:'+s.id===K.src); stop(true); commit(()=>{ if(all) song.key={...k}; else x.key=kv(k)===kv(song.key)?null:{...k} }); toast(`${all?'The song':x.name||'The section'} is now in ${pretty(kv(k))}. The chords stayed the same.`,'Undo',acts.undo) },
  rcpick:d=>{ const k=modeKey(), i=+d.i, r=recolor(k,mp.mode).rows.find(r=>r.name===d.n); mp.rc.pick[d.n]=i; stop(true); render(); strum(i<0?r.c:nearShape(r.l[i].x,r.c)) },
  rcwas:(d,b)=>{ if(playing&&b.textContent==='Stop') return stop(true); stop(true); b.classList.add('pl'); b.dataset.t=b.textContent; playSection(modeSec().chords,null,$('rcout')); if(playing) b.textContent='Stop' },
  rcnew:(d,b)=>{ if(playing&&b.textContent==='Stop') return stop(true); stop(true); b.classList.add('pl'); b.dataset.t=b.textContent; playSection(recolor(modeKey(),mp.mode).after.map(x=>x.c),null,$('rcout')); if(playing) b.textContent='Stop' },
  rcuse:()=>{ const s=modeSec(), m=mp.mode, l=recolor(modeKey(),m).after, n=l.filter(x=>x.on).length; stop(true); commit(()=>{ s.chords=l.map(x=>x.c) },{quiet:1,label:MODES[m][0]}); toast(`${n} ${n===1?'chord':'chords'} changed in ${s.name||'the section'}.`,'Undo',acts.undo) },
  rccopy:()=>{ const s=modeSec(), m=mp.mode, l=recolor(modeKey(),m).after, i=song.sections.indexOf(s), n=clone(s); n.id=uid(); n.name=`${s.name||'Section'} ${MODES[m][0]}`; n.chords=l.map(x=>({...clone(x.c),id:uid()})); freshPlaces(n.chords); stop(true); commit(()=>{ song.sections.splice(i+1,0,n); prefs.sec=i+1; mp.msec=n.id },{quiet:1,label:MODES[m][0]}); toast(`${n.name} added after ${s.name||'the section'}.`,'Undo',acts.undo) },
  cmhear:d=>{ const x=mp.cmv[+d.i], c=clone(x.c); c.moves=[{d:{[x.s]:x.f},g:{}},...lastStep(c,x)]; stop(true); x.lead&&x.nx?ckPair([c,x.nx]):strum(c) },
  cmadd:d=>{ const x=mp.cmv[+d.i], m=mp.mode, sid=modeSec().id; if(!secOnPath()) return; mp.mode=m; mp.msec=sid; const i=cmPath(x); if(i<0) return; const keep=mp.ideas; mp.at=i; mp.cur=clone(mp.path[i]); mp.cmp=null; mp.ideas=[x]; acts.mvadd({i:0}); mp.ideas=keep },
  cmclock:()=>{ const m=mp.mode; if(!secOnPath()) return; mp.mcol=m; prefs.map='clock'; prefs.ck='chord'; const x=mp.cmv?.[0], i=x?cmPath(x):0; goPath(Math.max(0,i),true) },
  mokey:()=>{ stop(true); K.src='s:'+modeSec().id; K.song=song.id; prefs.lib='key'; render() },
  secsaveprog:()=>{const x=sec();saveProg(`${song.title||'Untitled song'}, ${x.name||'section'}`,x.chords,secKey(x),'From a song');shut();toast('Saved to my progressions.','Show',acts.toprogs)},
  thsave:()=>{const x=runOf(thHere),t=themeOf(x.t);saveProg(`${verName(t,verOf(x.t,x.v))}, ${song.title||'Untitled song'}`,x.cs,keyAt(x.s,x.a),'Theme');shut();toast('Theme saved to my progressions.','Show',acts.toprogs)},
  progplay:(d,b)=>{ if(playing&&b.textContent==='Stop') return stop(true); const p=find(d.id), el=$('pg-'+d.id); playSection(progChords(p,progKey(p,endKey(sec()))),null,el); if(playing) b.textContent='Stop' },
  progedit:d=>openPE(find(d.id)),pbopen:()=>{pb.open=!pb.open;render();if(pb.open)$('pbnum').focus()},pfst:d=>{pf.st=d.v;render()},pfmode:d=>{pf.mode=d.v;render()},
  pesel:d=>{PE.i=+d.i;stop(true);drawPE();strum(PE.cs[PE.i])},peplay:(d,b)=>{ if(playing&&b.textContent==='Stop') return stop(true); stop(true); playSection(PE.cs,null,document.querySelector('.pes')); if(playing) b.textContent='Stop' },
  peswap:d=>{ const c=PE.cs[PE.i], x=subs(c,PE.k,PE.cs[PE.i+1])[+d.n][0]; PE.cs[PE.i]={...voiced(x),...(c.beats?{beats:c.beats}:{})}; drawPE(); peHear() },peback:()=>{ PE.cs[PE.i]=clone(PE.was[PE.i]); drawPE(); peHear() },
  peadd:()=>{ const c=clone(PE.cs[PE.i]); PE.cs.splice(PE.i+1,0,c); PE.was.splice(PE.i+1,0,clone(c)); PE.i++; drawPE() },perm:()=>{ PE.cs.splice(PE.i,1); PE.was.splice(PE.i,1); PE.i=Math.min(PE.i,PE.cs.length-1); drawPE() },
  peuse:()=>{ const cs=PE.cs.map(c=>({...clone(c),id:uid()})), k=PE.k, n=PE.name; shut(); commit(()=>{ const s=sec(), e=endKey(s); if(kv(k)!==kv(e)){ if(!s.chords.length) s.key=k; else cs[0].key=k } s.chords.push(...cs) }); prefs.view='compose'; render(); toast(`${n} added to ${sec().name||'the section'}.`) },
  pesave:d=>{ const {cs,k,id,tag}=PE, name=$('pename').value.trim()||'My progression'; if(id&&!d.new) put('prog',{...items[id].data,name,num:cs.map(c=>romanFull(c,k)).join(' '),mode:k.mode,cs:snap(cs),key:{...k},tuning:clone(song.tuning||null)}); else saveProg(id?name+' copy':name,cs,k,tag); shut(); render(); toast('Saved to my progressions.') },
};
let dropAt=-1e4;
// ---- My usage: counts of taps and time per screen, kept on this device and off until someone turns it on ----
// [group, label, taps that count, 1 if it changes the song or path]. Only what is listed here is ever counted.
const FEATS=[
['Compose','Add a chord','quick new',1],['Compose','Open a chord to edit','open'],['Compose','Pick another shape','pick'],['Compose','Add a finger move','addstep copystep'],['Compose','Move a chord','move',1],['Compose','Duplicate a chord','dup duptile',1],['Compose','Remove a chord','rm',1],['Compose','Play a section','play'],['Compose','Add or duplicate a section','addsec secdup',1],['Compose','Use themes','thadd verins thdup verswap',1],['Compose','Open comments','notes'],['Compose','Change the key','songkey seckey',1],['Compose','Change the tuning','tuning tuneset',1],
['Recordings','Record','recstart'],['Recordings','Play a recording','recplay hearsong'],['Recordings','Add an audio file','recadd'],
['Perform','Numerals','pnum'],['Perform','Shapes','pshapes'],['Perform','Frets','pfrets'],['Perform','Moves','pmoves'],['Perform','Bar lines','pbars'],['Perform','Comments','pnotes'],['Perform','Themes','pthemes'],['Perform','Text size','z'],['Perform','Tap a chord for its shape','pop'],['Perform','Shapes or Frets for one section','secview'],
['Explore','Open a chord shape','libshape'],['Explore','Save a voicing','savevoice fsave'],['Explore','Add a found chord to the song','fadd',1],['Explore','Play a progression','progplay'],['Explore','Add a progression to the song','useprog secprog peuse',1],['Explore','Write a progression','pbsave'],['Explore','Edit a progression','progedit'],['Explore','Hear a key','kplay'],['Explore','Use a key it found','kset',1],
['Maps','Trace my song','mtrace tmmap'],['Maps','Add a chord to the path','mapadd ckadd',1],['Maps','Route to a chord','mapto'],['Maps','Play the path','mapplay'],['Maps','Add the path to the song','mapuse',1],['Maps','Save the path as a progression','mapsave'],['Maps','Compare two chords','ckcmp ckboth'],['Maps','Hear a move','mvhear cmhear'],['Maps','Add a move','mvadd cmadd',1],['Maps','Hear a chord in between','behear'],['Maps','Insert a chord in between','beins mapins ckins',1],['Maps','Whole path on the pitch clock','ck:path'],['Maps','Scale and modes on the pitch clock','ck:scale'],['Maps','Intervals','iv'],['Maps','Choose a mode','modego'],['Maps','Hear a section in another mode','rcnew'],['Maps','Recolor a section','rcuse rccopy',1],
['Songs','New song','newsong'],['Songs','Switch songs','opensong'],['Songs','Copy a song','dupsong'],['Songs','Share a song','songsend'],['Songs','Bring in a song','bringadd'],['Songs','Back up everything','backup']].map(([g,l,a,c])=>({id:a.split(' ')[0],g,l,a:a.split(' '),c}));
const FEAT=Object.fromEntries(FEATS.flatMap(f=>f.a.map(a=>[a,f]))), LIBN={mine:'My voicings',shapes:'Chord shapes',progs:'Progressions',find:'Chord finder',key:'Key finder'};
let US=SOLO?ls.get('fs.usage',null):null, usSpan=7, usAsk=false, usLast=null, usUndo=0, usTouch=Date.now(), usAt=Date.now(), usGone=0, usWhere='', usT;
if(!US||typeof US.d!=='object'||!US.d) US={on:false,d:{}};
for(const k in US.d){ const d=US.d[k]; if(!d||typeof d!=='object') delete US.d[k]; else for(const x of ['c','t','u']) if(!d[x]||typeof d[x]!=='object') d[x]={} }
const usDay=(t=Date.now())=>new Date(t).toLocaleDateString('en-CA'), usKeep=()=>{ clearTimeout(usT); usT=null; ls.set('fs.usage',US) }, usSoon=()=>{ usT??=setTimeout(usKeep,2000) };
function usNow(){ const k=usDay(); if(!US.d[k]){ US.d[k]={c:{},t:{},u:{}}; for(const x of Object.keys(US.d).sort().slice(0,-90)) delete US.d[x] } return US.d[k] }
const usAdd=(o,k,n=1)=>{ o[k]=(o[k]||0)+n; usSoon() };
const usScreen=()=>prefs.view==='library'?prefs.lib==='maps'?'map:'+prefs.map:'lib:'+prefs.lib:prefs.view;
const usName=k=>k==='compose'?'Compose':k==='perform'?'Perform':k.startsWith('map:')?MAPNAMES[k.slice(4)]:LIBN[k.slice(4)];
function use(a){ if(!US.on) return; const f=Object.hasOwn(FEAT,a)&&FEAT[a]; if(!f) return; usAdd(usNow().c,f.id); usLast=f.c?{id:f.id,t:Date.now()}:null }
// An undo within 20 seconds counts against the change it took back
function undid(){ const t=Date.now(); if(!US.on||t-usUndo<100) return; usUndo=t; const d=usNow(); usAdd(d.c,'undo'); if(usLast&&t-usLast.t<20000) usAdd(d.u,usLast.id); usLast=null }
// Time counts while the app is in front, up to 5 minutes after the last touch (15 in Perform, where hands are on the guitar)
function usTick(){ const t=Date.now(), gap=t-usAt, was=usWhere; usAt=t; usWhere=usScreen(); if(!US.on||document.hidden||!was||gap<=0||gap>60000||$('use')) return; if(t-usTouch>(was==='perform'?15:5)*60000) return; usAdd(usNow().t,was,gap/1000) }
if(SOLO){
  document.addEventListener('click',e=>{ const b=e.target.closest?.('[data-act]'); if(!b||b.disabled||performance.now()-dropAt<350) return; const a=b.dataset.act;
    if(a==='undo') return undid(); if(b.textContent==='Stop'||(a==='mapto'&&b.getAttribute('aria-pressed')==='true')) return;
    use(a==='ckview'?'ck:'+b.dataset.v:a==='ckiv'?b.dataset.v?'iv':'':a) },true);
  document.addEventListener('change',e=>{ if(['songkey','seckey','tuning','mtrace'].includes(e.target.id)&&e.target.value) use(e.target.id) },true);
  for(const n of ['pointerdown','keydown','scroll']) addEventListener(n,()=>{ usTick(); usTouch=Date.now() },{capture:true,passive:true});
  setInterval(usTick,15000);
  addEventListener('visibilitychange',()=>{ if(document.hidden){ usGone=Date.now(); const t=usAt; if(US.on&&usWhere&&!$('use')&&usGone-t<60000&&usGone-usTouch<(usWhere==='perform'?15:5)*60000) usAdd(usNow().t,usWhere,(usGone-t)/1000); usAt=usGone; if(US.on) usKeep() } else { usAt=usTouch=Date.now(); if(US.on&&usAt-usGone>18e5) usAdd(usNow().c,'visit') } });
  addEventListener('pagehide',()=>{ if(US.on) usKeep() });
  if(US.on) usAdd(usNow().c,'visit') }
function usSum(){ const from=usDay(Date.now()-(usSpan-1)*864e5), c={}, t={}, u={}; let days=0; for(const [k,d] of Object.entries(US.d)) if(k>=from){ days++; for(const [o,x] of [[c,d.c],[t,d.t],[u,d.u]]) for(const i in x) o[i]=(o[i]||0)+x[i] }
  const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]), by=Object.fromEntries(FEATS.map(f=>[f.id,f]));
  return {days,visits:c.visit||0,undos:c.undo||0,time:top(t).filter(([k,n])=>n>=30&&usName(k)),used:top(c).filter(([k])=>by[k]).map(([k,n])=>[by[k],n]),back:top(u).filter(([k])=>by[k]).map(([k,n])=>[by[k],n,c[k]||n]),none:FEATS.filter(f=>!c[f.id]),dark:['compose','perform',...Object.keys(LIBN).map(k=>'lib:'+k),...Object.keys(MAPNAMES).map(k=>'map:'+k)].filter(k=>!(t[k]>=30)).map(usName)} }
const usMin=s=>s<90?'1 min':s<3600?Math.round(s/60)+' min':`${Math.floor(s/3600)} hr ${Math.round(s%3600/60)} min`.replace(' 0 min',''), usTimes=n=>n===1?'once':n===2?'twice':n+' times';
const usGroups=l=>[...new Set(l.map(f=>f.g))].map(g=>[g,l.filter(f=>f.g===g).map(f=>f.l)]);
function usageSheet(){ usAsk=false; drawUsage() }
function drawUsage(){ const head='<div class="stack" id="use"><div class="row"><h2 class="grow">My usage</h2><button data-act="shut">Close</button></div>', priv='It counts taps and time, never your song names, chords, comments or recordings. The counts stay on this device unless you copy them.', has=Object.keys(US.d).length;
  if(!US.on&&!has) return sheet(head+`<p>See which screens and tools you use most, which you haven’t tried, and what you tend to undo.</p><p>${priv}</p><div class="row"><button class="pri" data-act="uson">Start counting</button></div></div>`);
  const x=usSum(), bars=(l,nm,val)=>{ const m=Math.max(...l.map(a=>a[1])); return `<div class="ubars">${l.map(a=>`<div><span>${nm(a)}</span><i><s style="width:${Math.max(2,a[1]/m*100)}%"></s></i><b>${val(a)}</b></div>`).join('')}</div>` };
  sheet(head+`<div class="chips">${chips([['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days']],String(usSpan),'usspan')}</div>${US.on?'':'<p class="rnote2">Counting is off. These are your earlier counts.</p>'}
  ${x.days?`<p>Used on ${x.days} ${x.days===1?'day':'days'}, opened ${usTimes(x.visits)}.</p>`:'<p>Nothing counted in this stretch yet.</p>'}
  ${x.time.length?`<h3>Where your time goes</h3>${bars(x.time,a=>usName(a[0]),a=>usMin(a[1]))}`:x.days?'<p class="sm">Time shows up after you’ve spent half a minute on a screen.</p>':''}
  ${x.used.length?`<h3>What you use most</h3>${bars(x.used.slice(0,12),a=>`${a[0].l}<em>${a[0].g}</em>`,a=>a[1])}`:''}
  ${x.back.length?`<h3>What you undo right away</h3><p>${x.back.slice(0,6).map(([f,n,of])=>`${f.l}: ${n} of ${Math.max(n,of)}`).join('<br>')}</p>`:''}
  ${x.used.length?`<h3>Not used in this stretch</h3>${x.dark.length?`<p><b>Screens:</b> ${x.dark.join(', ')}</p>`:''}${usGroups(x.none).map(([g,l])=>`<p><b>${g}:</b> ${l.join(', ')}</p>`).join('')}`:''}
  <div class="row">${x.days?'<button class="pri" data-act="uscopy">Copy summary</button>':''}<button data-act="${US.on?'usoff':'uson'}">${US.on?'Stop counting':'Start counting'}</button><button class="warn" data-act="usclear">${usAsk?'Tap again to clear':'Clear counts'}</button></div><p class="sm">${priv} Screens left untouched stop counting after 5 minutes, or 15 in Perform. Counts older than 90 days drop off.</p></div>`) }
function usText(){ const x=usSum(), l=[`How I use Chord Composer, last ${usSpan} days (version ${SOLO.v})`,`Used on ${x.days} ${x.days===1?'day':'days'}, opened ${usTimes(x.visits)}, ${x.undos} ${x.undos===1?'undo':'undos'}`,'','Time by screen',...x.time.map(([k,n])=>`- ${usName(k)}: ${usMin(n)}`),'','Taps',...x.used.map(([f,n])=>`- ${f.g}, ${f.l}: ${n}`)];
  if(x.back.length) l.push('','Undone right away',...x.back.map(([f,n,of])=>`- ${f.l}: ${n} of ${Math.max(n,of)}`)); l.push('','Not used',...(x.dark.length?['- Screens: '+x.dark.join(', ')]:[]),...usGroups(x.none).map(([g,a])=>`- ${g}: ${a.join(', ')}`)); return l.join('\n') }
Object.assign(acts,{usage:usageSheet,usspan:d=>{usSpan=+d.v;usAsk=false;drawUsage()},
  uson:()=>{ US.on=true; usAt=usTouch=Date.now(); usAdd(usNow().c,'visit'); usKeep(); drawUsage(); toast('Counting has started.') },usoff:()=>{ US.on=false; usKeep(); drawUsage() },
  usclear:()=>{ if(!usAsk){ usAsk=true; return drawUsage() } usAsk=false; US.d={}; usLast=null; usKeep(); drawUsage(); toast('Counts cleared.') },
  uscopy:async()=>{ const s=usText(); try{ await navigator.clipboard.writeText(s) }catch{ const a=document.createElement('textarea'); a.value=s; $('sheet').append(a); a.select(); const ok=document.execCommand('copy'); a.remove(); if(!ok) return toast('The summary couldn’t be copied.') } toast('Summary copied.') }});
function tileMenu(i){ const m=$('tmenu'), t=document.querySelector(`#grid .tile[data-i="${i}"]`); if(!t) return; m.innerHTML=`<button class="rose" data-act="tmdup" data-i="${i}">Duplicate</button><button data-act="tmedit" data-i="${i}">Edit</button><button data-act="tmtheme" data-i="${i}">${sec().chords[i].th?'Theme':'Start a theme'}</button><button data-act="tmmap" data-i="${i}">Show on a map</button><button class="warn" data-act="tmdel" data-i="${i}">Remove</button>`; m.hidden=false;
  const r=t.getBoundingClientRect(), w=m.offsetWidth, h=m.offsetHeight; m.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px'; m.style.top=Math.max(8,Math.min(innerHeight-h-8,r.top+r.height/2-h/2))+'px'; m.firstChild.focus({preventScroll:true}) }
addEventListener('pointerdown',e=>{ if(!$('tmenu').hidden&&!e.target.closest?.('#tmenu')){ $('tmenu').hidden=true; if(e.target.closest?.('#grid')) dropAt=performance.now() } },true);
document.addEventListener('click',e=>{ if(performance.now()-dropAt<350){ e.preventDefault(); return }
  const b=e.target.closest('[data-act]'); if(b?.dataset.act==='thmenu'&&pick) return pickEnd(+b.closest('.tile').dataset.i); if(b?.dataset.act==='pop') return popShape(b,b.dataset.s,+b.dataset.i); if(b&&!b.disabled) return Object.hasOwn(acts,b.dataset.act)&&acts[b.dataset.act](b.dataset,b);
  const t=e.target.closest('#grid .tile'); if(t&&pick) return pickEnd(+t.dataset.i); if(t) e.target.closest('.grip')?tileMenu(+t.dataset.i):openTile(+t.dataset.i) });
const openTile=i=>{ use('open'); edit('tile',sec().chords[i],{i}) };
function removeTile(i){ use('rm'); const n=chordName(sec().chords[i]); commit(()=>sec().chords.splice(i,1)); toast(`${n} removed.`,'Undo',acts.undo) }
function moveTile(a,b){ if(a!==b) use('move'); if(a!==b) commit(()=>{const s=sec().chords;s.splice(b,0,...s.splice(a,1)); const c=s[b], L=s[b-1]?.th, R=s[b+1]?.th; if(L&&L.i===R?.i) c.th={...L}; else if(c.th&&L?.i!==c.th.i&&R?.i!==c.th.i) delete c.th}); else render() }
document.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('.mn,.ckn,.hc,.ckside')){ e.preventDefault(); const v=e.target.dataset.v, A=e.target.dataset.act; if(A==='mapnear'||A==='mapchip') return acts[A](e.target.dataset); if(A!=='mapgo'){ acts[A]({v}); return document.querySelector(`#map [data-act="${A}"][data-v="${v}"]`)?.focus() } mapGo(v); return document.querySelector(`#map [data-n="${v}"]`)?.focus() } if(e.key==='Escape') $('tmenu').hidden=true; const t=e.target.closest?.('#grid .tile');
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!/INPUT|TEXTAREA/.test(e.target.tagName)&&!E){ e.preventDefault(); if(e.shiftKey) return acts.redo(); if(undo.length) undid(); return acts.undo() }
  if(!t) return; const i=+t.dataset.i;
  if(e.key==='Enter'||e.key===' '){ e.preventDefault(); openTile(i) } else if(e.key==='Delete'||e.key==='Backspace') removeTile(i);
  else if(e.altKey&&/^Arrow/.test(e.key)){ e.preventDefault(); const j=Math.max(0,Math.min(sec().chords.length-1,i+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-4,ArrowDown:4})[e.key])); moveTile(i,j); document.querySelector(`#grid .tile[data-i="${j}"]`)?.focus() } });
// Text boxes save as you type; one undo step per visit
let themeTyped=false; $('sheet').addEventListener('close',()=>{ if(themeTyped){ themeTyped=false; render() } });
let typed=null; document.addEventListener('focusin',()=>typed=null);
document.addEventListener('input',e=>{ const t=e.target,v=t.value, text=fn=>{ if(typed!==t.id){ mark(); typed=t.id; $('undo').disabled=false } fn(); store() };
  if(t.dataset.thn||t.dataset.vl){ if(typed!==t.id){ mark(); typed=t.id } if(t.dataset.thn) themeOf(t.dataset.thn).name=v; else verOf(t.dataset.t,t.dataset.vl).label=v; themeTyped=true; store(); return }
  if(t.dataset.rec){ const d=items[t.dataset.rec]?.data; if(d) put('rec',{...d,name:v}); return }
  if(t.id==='title') text(()=>song.title=v); else if(t.id==='secnote') text(()=>sec().note=v); else if(t.id==='songnote') text(()=>song.note=v);
  else if(t.id==='secname') text(()=>{ sec().name=v; document.querySelector('#secs [aria-pressed=true]').firstChild.data=v||'Untitled' });
  else if(t.id==='tempo'&&+v>=30&&+v<=240) text(()=>song.tempo=+v);
  else if(t.id==='ktext'){ const p=readChords(v); K.src='own'; K.song=song.id; K.text=v; K.cs=p.cs; K.bad=p.bad; $('ksrc').value='own'; stop(true); drawKey() }
  else if(t.id==='ftext'){ F.text=v; const p=parsePath(v.replace(/,/g,'-')); setFind(p?.length===1?p[0]:null,v) }
  else if(t.id==='pename') PE.name=v;
  else if(t.id==='pbname') pb.name=v; else if(t.id==='pbnum'){ pb.num=v; preview() }
  else if(t.id==='efind'){ const p=parsePath(v.replace(/,/g,'-')); E.findOk=p?.length===1; if(E.findOk){ E.c.frets=p[0]; E.c.fingers=autoFinger(p[0])||p[0].map(()=>''); E.touched=true; E.base=windowFor(p[0],5).base; autoName() } drawEditor() }
  else if(t.id==='ecustom'){ E.c.custom=v; document.querySelector('#eh .nm').textContent=chordName(E.c) } else if(t.id==='elabel'){ const had=!!E.label; E.label=v; if(had!==!!v) foot() } });
document.addEventListener('change',e=>{ const t=e.target,v=t.value;
  if(t.dataset.recsec){ const d=items[t.dataset.recsec]?.data; if(d) put('rec',{...d,sec:v}); return }
  if(t.id==='recfile'){ const f=t.files[0]; t.value=''; if(f) addRecFile(f); return }
  if(t.id==='songkey') moveKey('song',vk(v)); else if(t.id==='seckey') moveKey('section',vk(v)); else if(t.id==='secrep') commit(()=>sec().repeat=+v);
  else if(t.id==='tuning'){ if(v==='edit'){ compose(); tuneSheet() } else if(v!=='custom') setSongTuning(v==='std'?null:clone(TUNINGS.find(x=>x.id===v))) }
  else if(t.id==='time') commit(()=>{ const a=meter(song.time), b=meter(v); song.time=v; for(const x of song.sections) for(const c of x.chords) if(c.beats&&c.beats*2%a.n===0){ const n=c.beats/a.n*b.n; c.beats=b.d===4?n:Math.max(1,Math.round(n)); if(c.beats===b.n) delete c.beats } });
  else if(t.id==='epath') setPath(v); else if(t.id==='eat'){ curStep().at=v; drawEditor() } else if(t.id==='etech'){ curStep().t=v; drawEditor() }
  else if(t.id==='tempo') t.value=song.tempo; else if(t.id==='ewin'){ E.base=+v; drawEditor() } else if(t.id==='fbase'){ F.base=+v; drawFind() } else if(t.id==='kr'){ K.r=v } else if(t.id==='kt'){ K.t=v } else if(t.id==='ksrc'){ stop(true); if(v==='own') K.src='own'; else kLoad(v); render(); if(v==='own') $('ktext').focus() } else if(t.id==='mcol'){ mp.mcol=v===''?null:+v; mp.mv=null; stop(true); render() } else if(t.id==='msec'){ mp.msec=v; mp.mode=null; render() } else if(['cpr','cpt','cqr','cqt'].includes(t.id)){ if(!v) return; const cp=t.id[1]==='p', o=cp?mp.cur:mp.cmp, x=nearShape(uns(t.id[2]==='r'?v:o.root,t.id[2]==='t'?v:o?.type||'maj'),mp.cur); if(cp) mapTap(x); else { mp.cmp=x; mp.mv=null; stop(true); render(); ckPair([mp.cur,x]) } } else if(t.id==='mtrace'){ if(v) traceMap(v) } else if(t.id==='ltype'){ prefs.lt=v; render() } else if(t.id==='pbmode'){ pb.mode=v; render() }
  else if(t.id==='eroot') setName(v,E.c.type,E.c.bass,!E.touched); else if(t.id==='etype') setName(E.c.root,v,E.c.bass,!E.touched); else if(t.id==='ebass') setName(E.c.root,E.c.type,v,!E.touched);
  else if(t.id==='ekey'){ if(v) E.c.key=vk(v); else delete E.c.key; drawEditor() } else if(t.id==='esave') E.saveLib=t.checked;
  else if(t.id==='restore'){ const f=t.files[0]; t.value=''; if(f) restoreFile(f) } });
async function restoreFile(f){ const one=bringOne; bringOne=false; let d;
  if(f.size>MAXIN) return toast('That file is too big to open here.');
  try{ d=JSON.parse(await f.text()); if(d?.app==='chord-composer-song') return bringSheet(d); if(d?.app!=='fingerstyle-songbook'||!d.items||typeof d.items!=='object') throw 0 }catch{ return toast('That file isn’t a song or backup from this app.') }
  if(one) return toast('That’s a full backup, not one song. Use Restore a backup to add everything in it.');
  let n=0, m=0, bad=0; const aud=d.audio&&typeof d.audio==='object'?d.audio:{}, now=Date.now();
  // One damaged song or recording is skipped and counted; the rest still come in
  for(const [id,it] of Object.entries(d.items)){ if(!it||typeof it!=='object'||it.deleted) continue; const at=num(it.updated,0,now,0), old=okId(id)?items[id]:null; if(old&&!old.deleted&&old.updated>=at) continue;
    try{ const x=cleanItem(it.kind,it.data,id);
      if(it.kind==='rec'){ if(!Object.hasOwn(aud,id)) throw Error('audio'); await keepAudio(id,readAudio(aud[id],x.type)); put('rec',{...x,n:0,up:false}); m++ }
      else { const fresh=!items[id]; put(it.kind,x); if(fresh) items[id].updated=at||items[id].updated; n++ } }catch{ bad++ } }
  keep(); if(items[song.id]&&!items[song.id].deleted) openSong(items[song.id].data); else if(song.draft) openLatest(); render(); shut(); sendAudio();
  toast(`Restored ${plural(n,'item')}${m?` and ${plural(m,'recording')}`:''}.${bad?` ${bad} couldn’t be read and ${bad===1?'was':'were'} skipped.`:''}`) }

// ---- Dragging tiles: hold a tile, or pull its corner grip ----
$('grid').addEventListener('pointerdown',e=>{ const t=e.target.closest('.tile'); if(!t||e.button||drag||pick) return;
  drag={t,id:e.pointerId,x:e.clientX,y:e.clientY,from:+t.dataset.i,to:+t.dataset.i,on:false,sx:e.clientX,sy:e.clientY,quick:e.pointerType==='mouse'||!!e.target.closest('.grip')};
  if(!drag.quick) drag.timer=setTimeout(()=>lift(drag.x,drag.y),220) });
function lift(x,y){ const r=drag.t.getBoundingClientRect(), g=drag.t.cloneNode(true); g.classList.add('ghost'); g.removeAttribute('tabindex'); Object.assign(g.style,{width:r.width+'px',height:r.height+'px',left:r.left+'px',top:r.top+'px'});
  drag.g=g; drag.dx=x-r.left; drag.dy=y-r.top; drag.on=true; drag.t.classList.add('lift'); $('zones').hidden=false; $('compose').append(g); auto() }
const inside=(el,x,y)=>{const r=el.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom};
function auto(){ if(!drag?.on) return; const r=$('scroll').getBoundingClientRect(), y=drag.y; if(drag.x>r.left&&y>r.top-40){ if(y<r.top+45) $('scroll').scrollTop-=7; else if(y>r.bottom-45&&!inside($('zones'),drag.x,y)) $('scroll').scrollTop+=7 } requestAnimationFrame(auto) }
addEventListener('pointermove',e=>{ if(!drag||e.pointerId!==drag.id) return; const far=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
  if(!drag.on){ if(drag.quick){ if(far>5) lift(drag.x,drag.y); else return } else { if(far>9){ clearTimeout(drag.timer); drag=null } return } }
  const x=drag.x=e.clientX,y=drag.y=e.clientY; drag.g.style.left=x-drag.dx+'px'; drag.g.style.top=y-drag.dy+'px';
  drag.over=null; if(Math.hypot(x-drag.sx,y-drag.sy)>10) drag.moved=true; const zones=[$('dupz'),$('trash'),...$('secs').children]; for(const z of zones){ const o=!drag.over&&inside(z,x,y)&&!(z.dataset.i!=null&&+z.dataset.i===prefs.sec); z.classList.toggle('over',o); if(o) drag.over=z }
  if(drag.over) return; const cells=[...$('grid').children], c=cells.find(c=>inside(c,x,y)); if(!c) return;
  const n=sec().chords.length, to=Math.min(+c.style.order,n-1); if(to===drag.to) return; drag.to=to;
  const arr=[...Array(n).keys()]; arr.splice(to,0,...arr.splice(drag.from,1)); arr.forEach((i,pos)=>cells[i].style.order=pos) });
function endDrag(cancel){ if(!drag) return; clearTimeout(drag.timer); const d=drag; drag=null; if(!d.on) return; dropAt=performance.now(); d.g.remove(); $('zones').hidden=true; $('trash').classList.remove('over'); $('dupz').classList.remove('over');
  if(cancel) return render(); if(d.over===$('trash')) return removeTile(d.from); if(d.over===$('dupz')) return dupTile(d.from);
  if(!d.moved){ render(); return tileMenu(d.from) }
  if(d.over){ const j=+d.over.dataset.i; const c=sec().chords[d.from]; use('move'); commit(()=>{ sec().chords.splice(d.from,1); delete c.th; song.sections[j].chords.push(c) }); return toast(`${chordName(c)} moved to ${song.sections[j].name||'the section'}.`,'Undo',acts.undo) }
  moveTile(d.from,d.to) }
addEventListener('pointerup',e=>{ if(drag&&e.pointerId===drag.id) endDrag() }); addEventListener('pointercancel',e=>{ if(drag&&e.pointerId===drag.id) endDrag(true) });
document.addEventListener('touchmove',e=>{ if(drag?.on||drag?.quick) e.preventDefault() },{passive:false}); $('grid').addEventListener('contextmenu',e=>{ e.preventDefault(); const t=e.target.closest('.tile'); if(t&&!drag&&performance.now()-dropAt>600) tileMenu(+t.dataset.i) });
// Press and hold a section name for its menu
let hold=null; addEventListener('pointerdown',()=>{ if(hold?.fired){ dropAt=-1e4; hold=null } },true); const secMenu=i=>{ if(i!==prefs.sec){ prefs.sec=i; stop(); render() } secSheet() };
$('secs').addEventListener('pointerdown',e=>{ const b=e.target.closest('button'); if(!b||e.button) return; hold={id:e.pointerId,x:e.clientX,y:e.clientY}; hold.t=setTimeout(()=>{ hold.fired=true; dropAt=performance.now()+6e4; secMenu(+b.dataset.i) },450) });
addEventListener('pointermove',e=>{ if(hold&&!hold.fired&&e.pointerId===hold.id&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9){ clearTimeout(hold.t); hold=null } });
for(const n of ['pointerup','pointercancel']) addEventListener(n,e=>{ if(hold&&e.pointerId===hold.id){ clearTimeout(hold.t); if(hold.fired) dropAt=performance.now(); hold=null } });
$('secs').addEventListener('contextmenu',e=>{ e.preventDefault(); const b=e.target.closest('button'); if(b&&!$('sheet').open&&!hold) secMenu(+b.dataset.i) });

// ---- Sound: plucked strings ----
let ac=null, bufs={}, playing=null, voices=[];
function audio(){ try{ ac??=new (window.AudioContext||window.webkitAudioContext)(); if(ac.state!=='running') ac.resume() }catch{ toast('Sound isn’t available here.') } return ac }
function string(m){ if(bufs[m]) return bufs[m]; const sr=ac.sampleRate, n=Math.floor(sr*2.4), b=ac.createBuffer(1,n,sr), d=b.getChannelData(0), per=sr/(440*2**((m-69)/12)), N=Math.floor(per-.5), fr=per-.5-N;
  let p=0; for(let i=0;i<=N;i++){ p=p*.55+(Math.random()*2-1)*.45; d[i]=p } for(let i=N+2;i<n;i++){ const a=d[i-N]*(1-fr)+d[i-N-1]*fr, z=d[i-N-1]*(1-fr)+d[i-N-2]*fr; d[i]=(a+(z||0))*.4985 }
  let mx=0; for(let i=0;i<n;i+=3) mx=Math.max(mx,Math.abs(d[i])); for(let i=0;i<n;i++) d[i]*=.8/mx*Math.min(1,(n-i)/4000); return bufs[m]=b }
let ring={};
function pluck(st,fret,t,v=.3){ if(fret<0) return; const s=ac.createBufferSource(), g=ac.createGain(); s.buffer=string(TUNING[st]+fret+((E?E.tuning:song.tuning)?.shift||0)); g.gain.value=v; s.connect(g).connect(ac.destination); s.start(t);
  ring[st]?.gain.setTargetAtTime(0,t,.012); ring[st]=g; voices.push(s); s.onended=()=>{const i=voices.indexOf(s);if(i>=0)voices.splice(i,1)} }
function strum(c){ if(!audio()) return; hush(); const t=ac.currentTime+.08; let p=c.frets, k=0; p.forEach((f,s)=>{ if(f>=0) pluck(s,f,t+.055*k++) });
  (c.moves||[]).forEach((m,i)=>{ const f=stepFrets(c,m); f.forEach((x,s)=>{ if(x!==p[s]) pluck(s,x,t+.9+i*.6,.34) }); p=f }) }
function hush(){ for(const v of voices.splice(0)) try{v.stop()}catch{} ring={} }
// One bar: a steady eighth-note pattern on the held shape, with each move sounding when it lands
function bar(c,whole){
  const mt=chordMeter(c,whole), per=whole.len*2;
  const at=stepTimes(c,mt), ev=[]; let p=c.frets; const now=t=>{ let f=c.frets; at.forEach((x,i)=>{ if(x<=t+.01) f=stepFrets(c,c.moves[i]) }); return f };
  (c.moves||[]).forEach((m,i)=>{ const f=stepFrets(c,m); f.forEach((x,s)=>{ if(x!==p[s]&&x>=0) ev.push([at[i],s,x,m.t==='h'||m.t==='p'||m.t==='s'?.24:.36]) }); p=f });
  for(let j=0;j<mt.len*2;j++){ const f=now(j/2), on=f.map((x,s)=>x>=0?s:-1).filter(s=>s>=0), hi=on.slice(-3), lo=on[0], alt=on.length>4?on[2]:on[1]??lo;
    const pat=mt.comp?[[lo,hi.at(-1)],[hi[0]],[hi[1]],[alt],[hi[1]],[hi[0]]]:[[lo,hi.at(-1)],[hi[0]],[alt],[hi[1]],[whole.n===3?alt:lo],[hi.at(-1)],[alt],[hi[1]]];
    for(const s of pat[j%per%pat.length]) if(s!=null&&!ev.some(e=>e[1]===s&&Math.abs(e[0]-j/2)<.3)) ev.push([j/2,s,f[s],j%2?.2:.27]) }
  return ev.sort((a,b)=>a[0]-b[0]);
}
function playSection(cs=sec().chords,off=0,el=null){ if(!audio()) return; stop(); hush(); const mt=meter(song.time), b=60/(song.tempo>0?song.tempo:84)/mt.pulse, t0=ac.currentTime+.15, from=[]; cs.reduce((t,c)=>(from.push(t),t+chordMeter(c,mt).len),0); playing={i:-1};
  const tick=()=>{ if(!playing) return; const i=++playing.i; if(i>=cs.length) return stop(true); const at=t0+from[i]*b;
    for(const [t,st,f,v] of bar(cs[i],mt)) pluck(st,f,Math.max(ac.currentTime,at+t*b),v);
    document.querySelectorAll('.now').forEach(x=>x.classList.remove('now')); const at1=off==null?el?.querySelectorAll('.pc')[i]:document.querySelector(`#grid .tile[data-i="${i+off}"]`); at1?.classList.add('now'); at1?.scrollIntoView({block:'nearest'}); el?.at?.(i);
    playing.t=setTimeout(tick,Math.max(0,(at+chordMeter(cs[i],mt).len*b-.08-ac.currentTime)*1000)) }; tick(); if(playing&&$('play')) $('play').textContent='Stop' }
function stop(draw){ if(!playing) return; document.querySelectorAll('.pl').forEach(b=>b.textContent=b.dataset.t||'Play'); document.querySelectorAll('.pc.now,.mn.now,.ckmini.now').forEach(x=>x.classList.remove('now')); clearTimeout(playing.t); playing=null; hush(); mapBack(); document.querySelectorAll('.tile.now').forEach(x=>x.classList.remove('now')); if($('play')) $('play').textContent='Play' }

// ---- Recordings: metadata syncs like songs; the sound is kept on this device and, in pieces, in the private store ----
const recsOf=id=>list('rec').filter(x=>x.song===id).sort((a,b)=>b.at-a.at);
const PIECE=240000, MAXSEC=600, MAXFILE=12e6, ROOM=65e6, mem=new Map(), have=new Set();
let rec=null, askDel=null, sending=false, sendT, nowPlaying=null, recNote='';
const clock=v=>{ const s=Math.max(0,+v||0); return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}` };
const idb=(mode,fn)=>new Promise((ok,no)=>{ const o=indexedDB.open('chord-composer',1); o.onupgradeneeded=()=>o.result.createObjectStore('audio'); o.onerror=()=>no(o.error);
  o.onsuccess=()=>{ const d=o.result, t=d.transaction('audio',mode), q=fn(t.objectStore('audio')); t.oncomplete=()=>{ d.close(); ok(q?.result) }; t.onerror=t.onabort=()=>{ d.close(); no(t.error) } } });
async function keepAudio(id,blob){ mem.set(id,blob); try{ const buf=await blob.arrayBuffer(); await idb('readwrite',s=>s.put({buf,type:blob.type},id)) }catch{} }
async function localAudio(id){ if(mem.has(id)) return mem.get(id); try{ const x=await idb('readonly',s=>s.get(id)); if(x){ const b=new Blob([x.buf],{type:x.type}); mem.set(id,b); return b } }catch{} return null }
async function getAudio(d){ const l=await localAudio(d.id); if(l) return l; if(!audioAt) throw Error('offline'); if(!d.up) throw Error('pending');
  const parts=[]; for(let i=0;i<d.n;i+=4) parts.push(...await Promise.all([0,1,2,3].filter(k=>i+k<d.n).map(async k=>{ const s=await audioAt(d.id).doc('p'+(i+k)).get(); if(!s.exists) throw Error('missing'); return s.data().b }))); 
  const bin=atob(parts.join('')), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); const b=new Blob([u],{type:d.type}); keepAudio(d.id,b); return b }
const asText=b=>new Promise((ok,no)=>{ const f=new FileReader(); f.onload=()=>ok(f.result.slice(f.result.indexOf(',')+1)); f.onerror=no; f.readAsDataURL(b) });
async function sendAudio(){ if(!audioAt||!confirmed||sending) return; sending=true; let again=false;
  for(const d of list('rec').filter(x=>!x.up)){ const b=await localAudio(d.id); if(!b) continue;
    try{ const t=await asText(b), n=Math.ceil(t.length/PIECE); for(let i=0;i<n;i++) await audioAt(d.id).doc('p'+i).set({b:t.slice(i*PIECE,(i+1)*PIECE)});
      const cur=items[d.id]; if(cur&&!cur.deleted) put('rec',{...cur.data,n,up:true}); else for(let i=0;i<n;i++) await audioAt(d.id).doc('p'+i).delete(); refreshRecs() }
    catch(e){ again=true; if(e?.code==='quota_exceeded'){ recNote='Online storage is full. Newer recordings are on this device only until you delete some.'; refreshRecs(); again=false; break } } }
  sending=false; clearTimeout(sendT); if(again) sendT=setTimeout(sendAudio,20000) }
async function dropRec(id){ const d=items[id]?.data; if(!d) return; if(nowPlaying?.id===id){ if(nowPlaying.url) URL.revokeObjectURL(nowPlaying.url); nowPlaying=null } del(id); mem.delete(id); try{ await idb('readwrite',s=>s.delete(id)) }catch{} if(audioAt) for(let i=0;i<(d.n||0);i++) try{ await audioAt(id).doc('p'+i).delete() }catch{} }
// A deleted song can be undone for a while, so its recordings go a day later
function tidyAudio(){ for(const d of list('rec')){ const s=items[d.song]; if(s?.deleted&&Date.now()-s.updated>864e5) dropRec(d.id) } }
async function addRec(blob,dur,name){ const id=uid(); if(song.draft) store();
  const n=recsOf(song.id).length+1; await keepAudio(id,blob); put('rec',{id,song:song.id,name:name||`Take ${n}`,at:Date.now(),dur,type:blob.type,size:blob.size,sec:'',n:0,up:false}); render(); sendAudio(); return id }

let recAsk=false;
async function startRec(){ if(rec||recAsk) return; recAsk=true; try{ await openMic() }finally{ recAsk=false } }
async function openMic(){ recNote='';
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder) return micOff();
  stop(true); hush(); $('sheet').querySelectorAll('audio').forEach(a=>a.pause()); let stream;
  try{ stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}}) }catch(e){ return micOff(e) }
  const type=['audio/mp4;codecs=mp4a.40.2','audio/mp4','audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t)), parts=[];
  let m; try{ m=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),audioBitsPerSecond:64000}) }catch(e){ stream.getTracks().forEach(t=>t.stop()); return micOff() }
  rec={m,stream,t0:performance.now(),songId:song.id};
  m.ondataavailable=e=>{ if(e.data?.size) parts.push(e.data) };
  m.onstop=async()=>{ const r=rec; rec=null; const dur=(performance.now()-r.t0)/1000; stream.getTracks().forEach(t=>t.stop()); cancelAnimationFrame(r.raf); r.src?.disconnect(); $('recbar').hidden=true;
    const b=new Blob(parts,{type:(m.mimeType||type||'audio/mp4').split(';')[0]}); if(!b.size||dur<.5) return toast('That recording was too short to keep.');
    if(song.id!==r.songId){ const s=items[r.songId]; if(s&&!s.deleted) openSong(s.data); else return toast('The song this recording was for has been deleted, so it wasn’t kept.') } await addRec(b,dur); recSheet() };
  stream.getTracks().forEach(t=>t.onended=()=>stopRec()); try{ m.start(1000) }catch{ rec=null; stream.getTracks().forEach(t=>t.stop()); return micOff() }
  if($('sheet').open) shut(); $('recbar').hidden=false; let an=null,buf;
  try{ audio(); rec.src=ac.createMediaStreamSource(stream); an=ac.createAnalyser(); an.fftSize=512; buf=new Uint8Array(512); rec.src.connect(an) }catch{}
  const tick=()=>{ if(!rec) return; const t=(performance.now()-rec.t0)/1000; $('rectime').textContent=clock(t); if(an){ an.getByteTimeDomainData(buf); let p=0; for(const x of buf) p=Math.max(p,Math.abs(x-128)); $('reclevel').style.width=Math.min(100,p/1.1)+'%' } if(t>=MAXSEC) return stopRec(); rec.raf=requestAnimationFrame(tick) }; tick() }
function stopRec(){ if(rec&&rec.m.state!=='inactive') rec.m.stop() }
function micOff(e){ recNote=e?.name==='NotFoundError'?'No microphone was found on this device.':'The microphone isn’t available here. If you just allowed it, the page reloads and you can press Record again. In the Claude app it can’t be used: open Chord Composer in Safari, or record in Voice Memos and add the file.'.replace(/If you just.*/,m=>SOLO?'Allow it for this app in Settings, or record in Voice Memos and add the file.':m); recSheet() }
async function addRecFile(f){ recNote=''; const ext=(f.name.split('.').pop()||'').toLowerCase(), type=/^audio\//.test(f.type)?f.type.replace('x-m4a','mp4'):{m4a:'audio/mp4',mp4:'audio/mp4',mp3:'audio/mpeg',wav:'audio/wav',webm:'audio/webm',aac:'audio/aac'}[ext];
  if(!type) recNote='That isn’t an audio file this app can use. Try m4a, mp3 or wav.'; else if(f.size>MAXFILE) recNote='That file is over 12 MB. Use a shorter clip, or an m4a or mp3 version.';
  if(recNote) return recSheet();
  const b=new Blob([await f.arrayBuffer()],{type}), u=URL.createObjectURL(b), a=new Audio(), dur=await new Promise(ok=>{ a.onloadedmetadata=()=>ok(isFinite(a.duration)?a.duration:0); a.onerror=()=>ok(null); setTimeout(()=>ok(0),4000); a.preload='metadata'; a.src=u }); URL.revokeObjectURL(u);
  if(dur===null){ recNote='This device can’t play that file.'; return recSheet() } await addRec(b,dur,f.name.replace(/\.[^.]+$/,'')); recSheet() }
async function playRec(id){ const d=items[id]?.data; if(!d) return; stop(true); hush(); recNote='';
  try{ if(nowPlaying?.url) URL.revokeObjectURL(nowPlaying.url); nowPlaying={id,loading:true}; recSheet(); const b=await getAudio(d); if(nowPlaying?.id!==id) return; nowPlaying={id,url:URL.createObjectURL(b)}; recSheet(); $('recaudio')?.play().catch(()=>{}) }
  catch(e){ nowPlaying=null; recNote=e.message==='pending'?'That recording is still uploading from the device you made it on. Open Chord Composer there to finish.':'That recording couldn’t be loaded. Check your connection and try again.'; recSheet() } }
async function saveRec(id){ const d=items[id]?.data; if(!d) return; try{ const b=await getAudio(d), ext={'audio/mp4':'m4a','audio/x-m4a':'m4a','audio/mpeg':'mp3','audio/mp3':'mp3','audio/webm':'webm','audio/wav':'wav','audio/x-wav':'wav','audio/wave':'wav','audio/vnd.wave':'wav','audio/aac':'aac','audio/x-aac':'aac','audio/ogg':'ogg','audio/flac':'flac','audio/x-flac':'flac'}[cleanType(b.type)||cleanType(d.type)]; if(!ext) return toast('This format can’t be saved from here.'); await dl.save({filename:`${(song.title||'Song')} ${d.name}`.replace(/[^\p{L}\p{N} ._-]/gu,'')+'.'+ext,data:b}) }catch(e){ if(e?.code!=='declined') toast('The recording couldn’t be saved.') } }
function refreshRecs(){ $('sheet').querySelectorAll('[data-st]').forEach(e=>{ if(items[e.dataset.st]?.data?.up) e.hidden=true }); if($('sheet').open&&$('sheet').querySelector('.recs')&&!/INPUT|SELECT/.test(document.activeElement?.tagName)&&(!$('recaudio')||$('recaudio').paused)) recSheet() }
function recSheet(){ const l=recsOf(song.id), used=list('rec').reduce((a,d)=>a+(d.size||0),0), old=$('recaudio'), pos=old&&nowPlaying?.url===old.src?[old.currentTime,!old.paused]:null;
  if(askDel&&!l.some(d=>d.id===askDel)) askDel=null;
  sheet(`<div class="stack recs"><div class="row"><h2 class="grow">Recordings</h2><button data-act="shut">Close</button></div><p>${esc(song.title)||'Untitled song'}</p>
  <div class="row"><button class="pri" data-act="recstart">Record</button><button data-act="recadd">Add an audio file</button></div>${recNote?`<p class="rnote">${esc(recNote)}</p>`:''}
  ${l.map(d=>{ const s=song.sections, on=nowPlaying?.id===d.id; return `<div class="take"><div class="row"><input data-rec="${esc(d.id)}" id="rn-${esc(d.id)}" value="${esc(d.name)}" aria-label="Recording name" autocomplete="off"><button data-act="recplay" data-id="${esc(d.id)}" ${on&&nowPlaying.loading?'disabled':''}>${on&&nowPlaying.loading?'Loading…':'Play'}</button></div>${on&&nowPlaying.url?`<audio id="recaudio" controls src="${nowPlaying.url}"></audio>`:''}
  <div class="row"><span class="sm grow">${d.dur?clock(d.dur)+', ':''}${new Date(d.at).toLocaleDateString(undefined,{month:'short',day:'numeric'})}${d.up||SOLO?'':`<span data-st="${esc(d.id)}">, saving online</span>`}</span><select data-recsec="${esc(d.id)}" id="rs-${esc(d.id)}" aria-label="Part of the song"><option value="">Whole song</option>${s.map(x=>`<option value="${esc(x.id)}" ${x.id===d.sec?'selected':''}>${esc(x.name)||'Untitled'}</option>`).join('')}</select>${dl?`<button data-act="recsave" data-id="${esc(d.id)}">Save file</button>`:''}<button class="warn" data-act="recdel" data-id="${esc(d.id)}">${askDel===d.id?'Delete for good?':'Delete'}</button></div></div>` }).join('')||'<p>Nothing recorded yet. Press Record, then play. You can keep looking at your chords while it records.</p>'}
  ${used?`<p class="sm">All your recordings use ${Math.max(.1,used/1e6).toFixed(1)} of about ${ROOM/1e6} MB, or roughly ${Math.max(0,Math.round((ROOM-used)/48e4/10)*10)} minutes left.</p>`.replace(/ of about .*? left/,m=>SOLO?' MB on this device':m):''}</div>`);
  if(pos&&$('recaudio')){ const a=$('recaudio'); a.currentTime=pos[0]; if(pos[1]) a.play().catch(()=>{}) } }
$('sheet').addEventListener('close',()=>{ if(nowPlaying?.url) URL.revokeObjectURL(nowPlaying.url); nowPlaying=null; askDel=null; recNote=''; $('sheet').innerHTML='' });
addEventListener('online',()=>sendAudio());

function start(d){ boot(); if(d?.song&&d.song.id===prefs.cur) song=d.song; render(); if(d?.E){ E={mode:'shape',step:-1,tuning:null,...d.E}; useTuning(); showEditor() } }
const hot=window.claude?.hot; hot?.snapshot?.(()=>({E,song})); hot?.ready?hot.ready(start):start(hot?.data);
if(SOLO&&song.example&&!prefs.wel){ welcome(true); $('sheet').addEventListener('close',()=>{ prefs.wel=1; savePrefs() },{once:true}) }
if(SOLO){ navigator.storage?.persist?.().catch(()=>{});
  const bar=(msg,label,fn,later)=>{ const e=$('solobar'); e.innerHTML=`<span>${esc(msg)}</span><button class="pri">${esc(label)}</button><button>Later</button>`; const [a,b]=e.querySelectorAll('button'); a.onclick=()=>{ e.hidden=true; fn() }; b.onclick=()=>{ e.hidden=true; later?.() }; e.hidden=false };
  if('serviceWorker' in navigator){ let going=false; const had=!!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(going){ going=false; location.reload() } });
    navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{ const ready=()=>{ if(r.waiting&&navigator.serviceWorker.controller) bar('A new version is ready.','Update',()=>{ going=true; r.waiting?.postMessage('go') }) };
      ready(); r.addEventListener('updatefound',()=>{ const w=r.installing; w?.addEventListener('statechange',()=>{ if(w.state==='installed'){ if(had||navigator.serviceWorker.controller) ready() } }) });
      const look=()=>{ if(!document.hidden&&navigator.onLine) r.update().catch(()=>{}) }; addEventListener('visibilitychange',look); addEventListener('online',look) }).catch(()=>{}) }
  const mine=Object.values(items).filter(v=>!v.deleted&&v.kind==='song'), newest=Math.max(0,...mine.map(v=>v.updated)), since=prefs.backed||Math.min(...mine.map(v=>v.updated));
  if(mine.length&&newest>(prefs.backed||0)&&Date.now()-since>7*864e5&&Date.now()-(prefs.nag||0)>3*864e5) setTimeout(()=>{ if($('solobar').hidden) bar(prefs.backed?'It’s been a while since your last backup.':'Your songs are only on this device.','Back up',()=>acts.backup(),()=>{ prefs.nag=Date.now(); savePrefs() }) },1500) }
addEventListener('visibilitychange',()=>{ if(document.hidden&&dirty.size){ clearTimeout(pushT); push() } });
}
