// Music theory, chord shapes and diagram drawing. No page state in here.
const L='CDEFGAB', LP=[0,2,4,5,7,9,11], STD=[40,45,50,55,59,64], NECK=24;
// Tunings, low string first. `shift` lowers the sound but keeps chord names by shape, as players name them.
const TUNINGS=[['std','Standard','EADGBE',STD],['dropd','Drop D','DADGBE',[38,45,50,55,59,64]],['ddd','Double drop D','DADGBD',[38,45,50,55,59,62]],['dadgad','DADGAD','D modal',[38,45,50,55,57,62]],
['opend','Open D','DADF♯AD',[38,45,50,54,57,62]],['opendm','Open D minor','DADFAD',[38,45,50,53,57,62]],['openg','Open G','DGDGBD',[38,43,50,55,59,62]],['opengm','Open G minor','DGDGB♭D',[38,43,50,55,58,62]],['gmodal','G modal','DGDGCD',[38,43,50,55,60,62]],
['openc','Open C','CGCGCE',[36,43,48,55,60,64]],['orkney','Orkney','CGDGCD',[36,43,50,55,60,62]],['opene','Open E','EBEG♯BE',[40,47,52,56,59,64]],['opena','Open A','EAEAC♯E',[40,45,52,57,61,64]],
['half','Half step down','names stay by shape',STD,-1],['whole','Whole step down','names stay by shape',STD,-2]].map(([id,name,sub,notes,shift=0])=>({id,name,sub,notes,shift}));
let TUNING=STD;
const setTuning=t=>{TUNING=t?.notes||STD};
const inTuning=(t,fn)=>{const old=TUNING;setTuning(t);try{return fn()}finally{TUNING=old}};
// Names of the open strings, spelled the way the tuning is written (B♭ in Open G minor)
const openNames=()=>{ for(const t of TUNINGS) if(t.notes.join()===TUNING.join()) for(const x of [t.name,t.sub]){ const l=x.match(/^(?:[A-G][♯♭]?){6}$/)&&x.match(/[A-G][♯♭]?/g); if(l) return l } return TUNING.map(m=>pretty(SHARP[m%12])) };
const tuneKey=t=>(t?.notes||STD).join();
const ROOTS=['C','C#','Db','D','D#','Eb','E','F','F#','Gb','G','G#','Ab','A','A#','Bb','B'];
const MAJOR_KEYS=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const MINOR_KEYS=['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
const mod=(n,m=12)=>((n%m)+m)%m;
const parseNote=n=>({l:L.indexOf(n[0]),a:[...n.slice(1)].reduce((s,c)=>s+(c==='#'?1:-1),0)});
const pc=n=>{const p=parseNote(n);return mod(LP[p.l]+p.a)};
const pretty=s=>String(s).replace(/#/g,'♯').replace(/b(?=\d|$|[IViv/])|(?<=[A-G])b/g,'♭');
const SHARP=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], FLAT=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const flatty=r=>r.includes('b')||r==='F';

// Spell the note `semis` above `root` as scale degree `deg` (1-7)
function spell(root,semis,deg){
  const r=parseNote(root), l=(r.l+deg-1)%7, want=mod(pc(root)+semis), a=mod(want-LP[l]+6)-6;
  if(Math.abs(a)>1) return (flatty(root)?FLAT:SHARP)[want];
  return L[l]+(a===1?'#':a===-1?'b':'');
}
const DEG_LETTER=[1,2,2,3,3,4,4,5,6,6,7,7];
const cleanRoot=n=>ROOTS.includes(n)?n:(n.includes('b')?FLAT:SHARP)[pc(n)];
const spellInKey=(p,key)=>{const s=mod(p-pc(key.root));return cleanRoot(spell(key.root,s,DEG_LETTER[s]))};
// Time signatures: len = bar length in quarter notes, beat = one counted beat in quarter notes
const METERS=['2/4','3/4','4/4','5/4','6/8','7/8','9/8','12/8'];
const meter=t=>{ const [n,d]=(/^[1-9]\d?\/(2|4|8|16)$/.test(t)?t:'4/4').split('/').map(Number), comp=d===8&&n%3===0; return {n,d,comp,len:n*4/d,beat:4/d,pulse:comp?1.5:1} };

// id, suffix shown after the root, label, quality (M m d a), tones "semitones:degree", tones that may be left out, roman suffix
const TYPES=[
['maj','','Major','M','0:1 4:3 7:5','7',''],
['m','m','Minor','m','0:1 3:3 7:5','7',''],
['7','7','Dominant 7','M','0:1 4:3 7:5 10:7','7','7'],
['maj7','maj7','Major 7','M','0:1 4:3 7:5 11:7','7','maj7'],
['m7','m7','Minor 7','m','0:1 3:3 7:5 10:7','7','7'],
['add9','add9','Add 9','M','0:1 2:2 4:3 7:5','7','add9'],
['sus2','sus2','Suspended 2','M','0:1 2:2 7:5','','sus2'],
['sus4','sus4','Suspended 4','M','0:1 5:4 7:5','','sus4'],
['6','6','Major 6','M','0:1 4:3 7:5 9:6','7','6'],
['m6','m6','Minor 6','m','0:1 3:3 7:5 9:6','7','6'],
['madd9','m(add9)','Minor add 9','m','0:1 2:2 3:3 7:5','7','add9'],
['69','6/9','Six-nine','M','0:1 2:2 4:3 7:5 9:6','7','6/9'],
['9','9','Dominant 9','M','0:1 2:2 4:3 7:5 10:7','7','9'],
['maj9','maj9','Major 9','M','0:1 2:2 4:3 7:5 11:7','7','maj9'],
['m9','m9','Minor 9','m','0:1 2:2 3:3 7:5 10:7','7','9'],
['11','11','Dominant 11','M','0:1 2:2 4:3 5:4 7:5 10:7','2 4 7','11'],
['m11','m11','Minor 11','m','0:1 2:2 3:3 5:4 7:5 10:7','2 7','11'],
['13','13','Dominant 13','M','0:1 2:2 4:3 7:5 9:6 10:7','2 7','13'],
['maj13','maj13','Major 13','M','0:1 2:2 4:3 7:5 9:6 11:7','2 7','maj13'],
['7sus4','7sus4','7 sus 4','M','0:1 5:4 7:5 10:7','7','7sus4'],
['9sus4','9sus4','9 sus 4','M','0:1 2:2 5:4 7:5 10:7','7','9sus4'],
['mMaj7','m(maj7)','Minor-major 7','m','0:1 3:3 7:5 11:7','7','maj7'],
['maj7#11','maj7#11','Major 7 sharp 11','M','0:1 4:3 6:4 7:5 11:7','7','maj7#11'],
['dim','dim','Diminished','d','0:1 3:3 6:5','','°'],
['dim7','dim7','Diminished 7','d','0:1 3:3 6:5 9:7','','°7'],
['m7b5','m7b5','Half-diminished (m7♭5)','d','0:1 3:3 6:5 10:7','','ø7'],
['aug','aug','Augmented','a','0:1 4:3 8:5','','+'],
['7#5','7#5','7 sharp 5','a','0:1 4:3 8:5 10:7','','+7'],
['7b5','7b5','7 flat 5','M','0:1 4:3 6:5 10:7','','7b5'],
['7b9','7b9','7 flat 9','M','0:1 1:2 4:3 7:5 10:7','7','7b9'],
['7#9','7#9','7 sharp 9','M','0:1 3:2 4:3 7:5 10:7','7','7#9'],
['5','5','Power chord (5)','M','0:1 7:5','','5'],
['add11','add11','Add 11','M','0:1 4:3 5:4 7:5','7','add11'],
['add#11','add#11','Add sharp 11','M','0:1 4:3 6:4 7:5','7','add#11'],
['madd11','m(add11)','Minor add 11','m','0:1 3:3 5:4 7:5','7','add11'],
].map(([id,suf,label,q,t,opt,rom],i)=>({id,suf,label,q,rom,i,deg:Object.fromEntries(t.split(' ').map(x=>x.split(':').map(Number))),
  opt:opt?opt.split(' ').map(Number):[]}));
const T=Object.fromEntries(TYPES.map(t=>[t.id,t]));
for(const t of TYPES) t.set=Object.keys(t.deg).map(Number);

const chordName=c=>c.custom||pretty(c.root)+T[c.type].suf.replace(/#/g,'♯').replace(/b(?=\d)/g,'♭')+(c.bass&&pc(c.bass)!==pc(c.root)?'/'+pretty(c.bass):'');

// ---- Roman numerals ----
const DEG_ROMAN=['I','bII','II','bIII','III','IV','#IV','V','bVI','VI','bVII','VII'];
const MIN_ROMAN=['I','bII','II','III','#III','IV','#IV','V','VI','#VI','VII','#VII'];
function numeral(root,type,key){
  const s=mod(pc(root)-pc(key.root)), q=T[type].q;
  let r=(key.mode==='minor'?MIN_ROMAN:DEG_ROMAN)[s];
  if(key.mode==='minor'&&q==='d'){ if(s===11) r='VII'; if(s===10) r='bVII' }
  if(q==='m'||q==='d') r=r.replace(/[IV]+/,x=>x.toLowerCase());
  return r;
}
// Short form for tiles: IV, vi, vii°
const romanShort=(c,key)=>pretty(numeral(c.root,c.type,key))+(T[c.type].q==='d'?(c.type==='m7b5'?'ø':'°'):T[c.type].q==='a'?'+':'');
// Bass written as the chord tone it lands on: V/3 is a V chord with its third in the bass
const BASS_IV=['1','b2','2','b3','3','4','b5','5','#5','6','b7','7'];
function bassTag(c){
  if(!c.bass||pc(c.bass)===pc(c.root)) return '';
  const s=mod(pc(c.bass)-pc(c.root)), d=T[c.type].deg[s];
  return '/'+(d===3||d===5?d:BASS_IV[s]);
}
const romanFull=(c,key)=>numeral(c.root,c.type,key)+T[c.type].rom+bassTag(c);

const UP={'':'maj','M':'maj','maj':'maj','°':'dim','o':'dim','dim':'dim','°7':'dim7','o7':'dim7','dim7':'dim7','ø':'m7b5','ø7':'m7b5','m7b5':'m7b5','+':'aug','aug':'aug','+7':'7#5','M7':'maj7','Δ':'maj7','Δ7':'maj7','6/9':'69'};
const LOW={'':'m','m':'m','7':'m7','m7':'m7','9':'m9','m9':'m9','11':'m11','m11':'m11','6':'m6','m6':'m6','add9':'madd9','maj7':'mMaj7','M7':'mMaj7'};
function parseNumeral(tok,key,depth=0){
  if(depth>4||tok.length>40) return null; const has=(o,k)=>Object.hasOwn(o,k);
  tok=tok.trim().replace(/♭/g,'b').replace(/♯/g,'#');
  let sec=tok.match(/^(.+)\/([b#]*(?:VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)[°oø]?)$/);
  if(sec){ const t=parseNumeral(sec[2],key,depth+1); return t&&parseNumeral(sec[1],{root:t.root,mode:'major'},depth+1) }
  const m=tok.match(/^([b#]*)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/); if(!m) return null;
  let [,acc,num,suf]=m, bass=null;
  const bm=suf.match(/^(.*)\/([b#]?[1-79])$/); if(bm&&!(bm[2]==='9'&&bm[1]==='6')){ suf=bm[1]; bass=bm[2] }
  const low=num===num.toLowerCase(), type=low&&has(LOW,suf)?LOW[suf]:has(UP,suf)?UP[suf]:has(T,suf)?suf:null;
  if(!type) return null;
  const d=['I','II','III','IV','V','VI','VII'].indexOf(num.toUpperCase());
  let s=(key.mode==='minor'?[0,2,3,5,7,8,10]:LP)[d];
  if(key.mode==='minor'&&d===6&&T[type].q==='d') s=11;
  s+=[...acc].reduce((a,c)=>a+(c==='#'?1:-1),0);
  const root=cleanRoot(spell(key.root,mod(s),d+1)), c={root,type,bass:''};
  if(bass){
    const deg=+bass.replace(/\D/g,''); let bs=null;
    if(bass.length===1&&(deg===3||deg===5)) bs=+Object.keys(T[type].deg).find(k=>T[type].deg[k]===deg);
    if(bs==null||isNaN(bs)) bs=mod(LP[(deg-1)%7]+(bass[0]==='b'?-1:bass[0]==='#'?1:0));
    c.bass=cleanRoot(spell(root,bs,deg));
  }
  return c;
}
const splitNumerals=s=>s.trim().split(/[\s,|–—-]+/).filter(Boolean);
const parseProg=(str,key)=>splitNumerals(str).map(t=>parseNumeral(t,key));

const DIATONIC={major:'I ii iii IV V vi vii°',minor:'i ii° III iv v V VI VII'};

// ---- Naming the notes in a shape ----
const midi=(frets)=>frets.map((f,i)=>f<0?null:TUNING[i]+f);
function identify(frets,key){
  const ms=midi(frets).filter(x=>x!=null); if(ms.length<2) return [];
  const pcs=[...new Set(ms.map(x=>x%12))], bass=Math.min(...ms)%12, out=[];
  for(const r of pcs) for(const t of TYPES){
    const iv=pcs.map(p=>mod(p-r));
    if(!iv.every(x=>x in t.deg)) continue;
    const miss=t.set.filter(x=>!iv.includes(x));
    if(!miss.every(x=>t.opt.includes(x))) continue;
    if(t.id==='dim7'&&r!==bass) continue;
    out.push({score:miss.length*2+(r===bass?0:2.5)+t.i*.06,root:spellInKey(r,key),type:t.id,p:r});
  }
  out.sort((a,b)=>a.score-b.score); return out.filter(o=>o.score<out[0].score+3.2).slice(0,4).map(o=>({root:o.root,type:o.type,
    bass:o.p===bass?'':cleanRoot(spell(o.root,mod(bass-o.p),T[o.type].deg[mod(bass-o.p)]))}));
}
// Likely names for a fingering, best first. Falls back to a near match: one missing or one extra note.
function nameShape(frets,key){
  const exact=identify(frets,key); if(exact.length) return exact;
  const ms=midi(frets).filter(x=>x!=null), pcs=[...new Set(ms.map(x=>x%12))]; if(pcs.length<2) return [];
  const bass=Math.min(...ms)%12, out=[];
  for(const p of pcs) for(const t of TYPES){
    const iv=pcs.map(x=>mod(x-p)), extra=iv.filter(x=>!(x in t.deg)), miss=t.set.filter(x=>!iv.includes(x)&&!t.opt.includes(x));
    if(extra.length+miss.length!==1) continue;
    const root=spellInKey(p,key), n=extra.length?spell(root,extra[0],DEG_LETTER[extra[0]]):spell(root,miss[0],t.deg[miss[0]]), low=mod(bass-p);
    // an extra note that is the bass makes a slash chord
    const slash=extra.length&&extra[0]===low;
    out.push({score:(slash?0:extra.length?1.5:2.5)+t.opt.filter(x=>!iv.includes(x)).length*1.5+(p===bass?0:slash?0:2.5)+t.i*.1,root,type:t.id,bass:p===bass?'':cleanRoot(spell(root,low,t.deg[low]||DEG_LETTER[low])),
      note:slash?'':extra.length?`plus an added ${pretty(n)}`:`without its ${pretty(n)}`});
  }
  // every note of a dim7 can be its root, so one name is enough
  let dim=false; return out.sort((a,b)=>a.score-b.score).filter(o=>o.type!=='dim7'||!dim&&(dim=true)).slice(0,4);
}
const longName=c=>pretty(c.root)+' '+T[c.type].label.replace(/^[A-Z]/,x=>x.toLowerCase())+(c.bass?` with ${pretty(c.bass)} in the bass`:'');
function fits(frets,c){
  const t=T[c.type], r=pc(c.root), ms=midi(frets).filter(x=>x!=null); if(!ms.length) return false;
  const iv=[...new Set(ms.map(x=>mod(x-r)))], b=mod(Math.min(...ms)-r), want=c.bass?mod(pc(c.bass)-r):0;
  return b===want&&iv.every(x=>x in t.deg||x===want)&&t.set.every(x=>iv.includes(x)||t.opt.includes(x));
}
const noteNames=(frets,c)=>frets.map((f,i)=>{
  if(f<0) return '';
  const s=mod(TUNING[i]+f-pc(c.root)); return spell(c.root,s,T[c.type].deg[s]||DEG_LETTER[s]);
});

// ---- Moves: steps after the starting shape. d = {string: fret} that differ from the shape, g = fingers for those ----
const stepFrets=(c,st)=>c.frets.map((f,i)=>st&&i in st.d?+st.d[i]:f);
const stepFing=(c,st)=>c.fingers.map((g,i)=>st&&i in st.d?st.g?.[i]||'':g);
const movers=c=>[5,4,3,2,1,0].filter(s=>(c.moves||[]).some(m=>s in m.d&&+m.d[s]!==c.frets[s]));
const shapeText=f=>f.some(x=>x>9)?f.map(x=>x<0?'x':x).join('-'):f.map(x=>x<0?'x':x).join('');
const pathText=c=>[c.frets,...(c.moves||[]).map(m=>stepFrets(c,m))].map(shapeText).join(' > ');
function parsePath(str){
  const out=str.trim().split(/\s*(?:>|→|,)\s*/).map(t=>t.replace(/^[-\s.]+|[-\s.]+$/g,'')).filter(Boolean).map(t=>{ const p=/[-\s.]/.test(t)?t.split(/[-\s.]+/):[...t]; if(p.length!==6||!p.every(x=>/^(x|\d{1,2})$/i.test(x))) return null; const f=p.map(x=>/x/i.test(x)?-1:+x); return f.some(x=>x>NECK)?null:f });
  return out.length&&out.every(Boolean)?out:null;
}
// A finger for a note added to a shape: a neighbour's finger on the same fret, else the highest free one
function freeFinger(c,st,s,f){
  if(f<=0) return ''; const fr=stepFrets(c,st), fg=stepFing(c,st); fr[s]=f;
  for(const n of [s-1,s+1]) if(fr[n]===f&&fg[n]) return fg[n];
  return ['4','3','2','1'].find(x=>!fg.some((g,i)=>i!==s&&g===x&&fr[i]>0))||'';
}
// Change every moved note by an amount per string, dropping what leaves the neck
const shiftMoves=(moves,by)=>(moves||[]).map(m=>{ const d={},g={}; for(const s in m.d){ const f=+m.d[s], n=f<0?f:f+by(+s); if(f<0||(n>=0&&n<=NECK)){ d[s]=n; g[s]=n>0?m.g?.[s]||'':'' } } return {...m,d,g} });
// Chord length is counted in the song's beats (c.beats); without one a chord lasts a full bar
const beatsOf=(c,mt)=>c.beats>0&&c.beats<=1000?c.beats:mt.n;
const chordMeter=(c,mt)=>({...mt,n:beatsOf(c,mt),len:beatsOf(c,mt)*mt.beat});
const half=x=>{ const w=Math.floor(x), f={.25:'¼',.5:'½',.75:'¾'}[x-w]; return f?(w||'')+f:String(Math.round(x*100)/100) };
const lenText=(b,mt)=>b%mt.n===0?`${b/mt.n} bar${b>mt.n?'s':''}`:`${half(b)} beat${b>1?'s':''}`;
// Lay chords into bars. A chord that crosses a bar line continues in the next bar with cont set.
function toBars(chords,mt){
  const bars=[]; let left=0; chords.forEach((c,i)=>{ let b=beatsOf(c,mt), cont=false;
    while(b>1e-6){ if(left<1e-6){ bars.push([]); left=mt.n } const n=Math.min(b,left); bars.at(-1).push({c,i,n,cont}); b-=n; left-=n; cont=true } });
  return {bars,left};
}
// When each step lands, in quarter notes from the start of the bar
// A move set to beat 1 lands with the chord. Moves on the same beat follow each other closely.
function stepTimes(c,mt=meter()){ const n=(c.moves||[]).length; let p=-.1; return (c.moves||[]).map((m,i)=>p=Math.min(mt.len-.1,Math.max(p+.1,+m.at>=1&&+m.at<mt.n+1?(m.at-1)*mt.beat:mt.len*(i+1)/(n+1)))) }

// ---- Fingerings ----
function autoFinger(fr){
  const on=fr.map((f,s)=>({f,s})).filter(x=>x.f>0), res=['','','','','','']; if(!on.length) return res;
  const min=Math.min(...on.map(x=>x.f)), low=on.filter(x=>x.f===min); let rest=on, next=1;
  const a=low[0].s, z=low[low.length-1].s, clear=fr.slice(a,z+1).every(f=>f!==0);
  if(on.length>4||(low.length>=3&&on.length>low.length&&clear)||(low.length>=2&&z===5&&clear&&on.length>3)){
    if(!clear||low.length<2) return null;
    low.forEach(x=>res[x.s]='1'); rest=on.filter(x=>x.f>min); next=2;
    if(rest.length>3){
      const g=rest.filter(x=>x.f===rest[0].f);
      if(g.length===rest.length&&g[g.length-1].s-g[0].s===g.length-1){ g.forEach(x=>res[x.s]='3'); return res }
      return null;
    }
  }
  rest=[...rest].sort((x,y)=>x.f-y.f||x.s-y.s);
  rest.forEach((x,i)=>{ const left=rest.length-i-1, n=Math.max(next,Math.min(x.f-min+1,4-left)); res[x.s]=String(n); next=n+1 });
  return next>5?null:res;
}

// ---- Shape library: hand-entered open shapes, then movable shapes, then computed ones ----
const OPEN=`C x32010 x32010|C7 x32310 x32410|Cmaj7 x32000 x32000|Cadd9 x32030 x21030|Cadd9 x32033 x21034|C/G 332010 342010|C/E 032010 032010|Csus4 x33011 x34011|Csus2 x30013 x30014|Cmaj7/B x22010 x23010
D xx0232 xx0132|D7 xx0212 xx0213|Dmaj7 xx0222 xx0111|Dm xx0231 xx0231|Dm7 xx0211 xx0211|Dsus2 xx0230 xx0130|Dsus4 xx0233 xx0134|D/F# 2x0232 Tx0132|D/F# 200232 100243|D7/F# 2x0212 Tx0213|D6 xx0202 xx0102|Dadd9/F# 2x0230 Tx0130|D/A x00232 x00132|Dm/F 1x0231 Tx0231|Dm/C x30231 x40231
E 022100 023100|E7 020100 020100|E7 022130 023140|Emaj7 021100 031200|Em 022000 023000|Em7 022030 023040|Em7 020000 020000|Esus4 022200 023400|Eadd9 024100 024100|Em(add9) 024000 013000|Em/B x22000 x12000|E/G# 4x2400 3x1400
F 133211 134211|F 1x3211 Tx3211|Fmaj7 xx3210 xx3210|Fmaj7 1x3210 Tx3210|Fadd9 xx3213 xx3214|F/A x03211 x03211|Fmaj7/A x03210 x03210|F/C x33211 x34211|Fmaj7/C x33210 x34210|Fmaj7/G 3x3210 4x3210
G 320003 210003|G 320033 210034|G7 320001 320001|Gmaj7 320002 310002|Gsus4 3x0013 3x0014|Gadd9 3x0203 2x0103|G6 320000 210000|G/B x20003 x10003|G/B x20033 x10034|G/D xx0003 xx0003|G/F# 220003 110003|G/F 1x0003 1x0003
A x02220 x01230|A7 x02020 x02030|Amaj7 x02120 x02130|Am x02210 x02310|Am7 x02010 x02010|Asus2 x02200 x01200|Asus4 x02230 x01240|Aadd9 x02420 x01420|Am/G 3x2210 4x2310|Am/F# 2x2210 2x3410|A/C# x42220 x41230|A/E 002220 001230|Am/E 002210 002310|Am/C x32210 x42310|Am(add9) x02410 x02410
B7 x21202 x21304|Bm x24432 x13421|Bm7 x20202 x10203|Bm7 x24232 x13121|Bm7b5 x2323x x1324x|Bm11 x20230 x10230|Bdim x2343x x1243x`;
const SUF=Object.fromEntries(TYPES.map(t=>[t.suf,t.id]));
function parseName(n){ const m=n.match(/^([A-G][b#]?)(.*?)(?:\/([A-G][b#]?))?$/); return {root:m[1],type:SUF[m[2]],bass:m[3]||''} }
const digits=s=>[...s].map(c=>c==='x'?-1:+c), fing=s=>[...s].map(c=>c==='x'||c==='0'?'':c);
const CURATED=OPEN.split(/[|\n]/).map(x=>{const [n,f,g]=x.split(' ');return {...parseName(n),frets:digits(f),fingers:fing(g)}});
// type, string holding the root (0 = low E), frets above the barre, fingers
const MOVABLE=[
['maj',0,'022100','134211'],['m',0,'022000','134111'],['7',0,'020100','131211'],['m7',0,'020000','131111'],['maj7',0,'0x110x','1x342x'],['sus4',0,'022200','123411'],['7sus4',0,'020200','131411'],['maj',0,'0x2100','Tx3211'],
['maj',1,'x02220','x12341'],['m',1,'x02210','x13421'],['7',1,'x02020','x13141'],['m7',1,'x02010','x13121'],['maj7',1,'x02120','x13241'],['sus2',1,'x02200','x13411'],['sus4',1,'x02230','x12341'],['m7b5',1,'x0101x','x1324x'],['maj',1,'x32010','x43121'],
['maj',2,'xx0232','xx1243'],['m',2,'xx0231','xx1342'],['dim7',2,'xx0101','xx1324'],['maj7',2,'xx0222','xx1333'],['m7',2,'xx0211','xx1422'],['7',2,'xx0212','xx1324'],
].map(([type,s,f,g])=>({type,s,frets:digits(f),fingers:fing(g)}));

const TUNED={'38,45,50,55,59,64':'D 000232 000132|Dm 000231 000231|D7 000212 000213|Dmaj7 000222 000111|Dsus4 000233 000134|Dsus2 000230 000130|D5 000xxx 000xxx|Em 222000 111000|E 222100 234100|F 303211 304211|F xx3211 xx3211|F 333211 333211|G 5x0003 3x0001|G5 5x0033 3x0011',
'38,45,50,55,57,62':'D5 000200 000100|Dsus4 000000 000000|D 004200 003100|Dm 003200 002100'};
const TUNED_SHAPES=Object.fromEntries(Object.entries(TUNED).map(([k,v])=>[k,v.split('|').map(x=>{const [n,f,g]=x.split(' ');return {...parseName(n),frets:digits(f),fingers:fing(g)}})]));
const shapeKey=s=>s.frets.join();
const shapeCache=new Map();
function shapesFor(c){
  const root=pc(c.root), bass=c.bass?pc(c.bass):root, id=[root,c.type,bass,TUNING].join('|'); if(shapeCache.has(id)) return shapeCache.get(id);
  const out=[], seen=new Set(), add=(frets,fingers)=>{ if(TUNING!==STD&&!fits(frets,c)) return; const k=frets.join(); if(!seen.has(k)){ seen.add(k); out.push({frets,fingers}) } };
  for(const s of TUNED_SHAPES[TUNING.join()]||[]) if(pc(s.root)===root&&s.type===c.type&&bass===root) add(s.frets,s.fingers);
  const own=out.length;
  for(const s of CURATED) if(pc(s.root)===root&&s.type===c.type&&(s.bass?pc(s.bass):root)===bass) add(s.frets,s.fingers);
  if(bass===root) for(const m of MOVABLE) if(m.type===c.type){
    const rel=m.frets[m.s], p=mod(root-(TUNING[m.s]+rel)); if(p<1||p>10) continue;
    add(m.frets.map(f=>f<0?-1:f+p),m.fingers);
  }
  const moved=out.length; computed(root,T[c.type],bass).forEach(s=>add(s.frets,s.fingers));
  const std=out.slice(own,moved).sort((a,b)=>rank(a)-rank(b)), far=s=>TUNING!==STD&&rank(s)>5;
  const list=[...out.slice(0,own),...std.filter(s=>!far(s)),...out.slice(moved),...std.filter(far)];
  shapeCache.set(id,list); return list;
}
const rank=(s)=>{const on=s.frets.filter(f=>f>0),i=CURATED.findIndex(x=>x.frets===s.frets);return i>=0?i/1000:1+Math.min(...on)};
function computed(root,t,bass){
  const allowed=new Set(t.set.map(x=>mod(x+root))); allowed.add(bass);
  const must=t.set.filter(x=>!t.opt.includes(x)).map(x=>mod(x+root)), need=t.id==='5'?3:4, found=[];
  for(let base=1;base<=17;base++){
    const opts=TUNING.map(o=>{ const r=[-1]; if(allowed.has(o%12)) r.push(0); for(let f=base;f<base+4;f++) if(allowed.has((o+f)%12)) r.push(f); return r });
    const fr=[];
    (function go(i,started){
      if(i===6){
        const on=fr.filter(f=>f>0), snd=fr.filter(f=>f>=0).length; if(snd<need||(on.length?Math.min(...on)!==base:base>1)) return;
        if(Math.min(...midi(fr).filter(x=>x!=null))%12!==bass) return;
        const have=new Set(midi(fr).filter(x=>x!=null).map(x=>x%12)); if(!must.every(m=>have.has(m))) return;
        const first=fr.findIndex(f=>f>=0), last=5-[...fr].reverse().findIndex(f=>f>=0); let inner=0; for(let j=first;j<last;j++) if(fr[j]<0) inner++;
        if(inner>1) return; const fingers=autoFinger(fr); if(!fingers) return;
        const span=on.length?Math.max(...on)-base:0, used=new Set(fingers.filter(Boolean)).size, optMiss=t.opt.filter(x=>!have.has(mod(x+root))).length;
        const stray=base>4?fr.filter(f=>f===0).length*.5:0;
        found.push({frets:[...fr],fingers,base,score:used*.6+span*.7+(6-snd)*.5+inner*1.2+optMiss*.8+stray+base*.05}); return;
      }
      for(const f of opts[i]){
        if(!started&&f>=0&&(TUNING[i]+f)%12!==bass) continue;
        fr[i]=f; go(i+1,started||f>=0);
      }
      fr.length=i;
    })(0,false);
  }
  const zones=[[],[],[],[],[],[]]; found.sort((a,b)=>a.score-b.score);
  for(const f of found){ const z=zones[Math.min(5,Math.floor((f.base-1)/3))]; if(z.length<(f.base>12?3:5)) z.push(f) }
  return zones.flat();
}
const bestShape=c=>{ const s=shapesFor(c)[0]||(c.bass&&shapesFor({...c,bass:''})[0])||{frets:[-1,-1,-1,-1,-1,-1],fingers:['','','','','','']}; return {frets:[...s.frets],fingers:[...s.fingers]} };

// New shape for a chord that has moves: prefer one that starts the moving strings on the same notes, shifted by `up`.
// `was` is the tuning the old frets were written in.
function reshape(c,up=0,was=TUNING){
  const mv=movers(c); if(!mv.length) return bestShape(c);
  const by=s=>was[s]+up-TUNING[s], miss=x=>mv.reduce((n,s)=>n+(c.frets[s]<0?0:x.frets[s]===c.frets[s]+by(s)?0:x.frets[s]<0?3:1),0);
  const top=shapesFor(c).slice(0,12).map((x,i)=>({x,m:miss(x)+i*.15})).sort((a,b)=>a.m-b.m)[0]?.x||bestShape(c);
  const n={...c,frets:[...top.frets],fingers:[...top.fingers]};
  // steps that rested on the old shape's note keep that note
  const full=c.moves.map(m=>({...m,d:Object.fromEntries(mv.map(s=>[s,stepFrets(c,m)[s]])),g:{}}));
  n.moves=shiftMoves(full,by).map(m=>{ for(const s in m.d) if(m.d[s]===n.frets[s]) delete m.d[s]; for(const s in m.d) m.g[s]=freeFinger(n,m,+s,m.d[s]); return m });
  return {frets:n.frets,fingers:n.fingers,moves:n.moves};
}

// Moves that found no place on the neck are counted here, so the page can say so
const lostMoves={n:0,in:[]}, lose=(c,n)=>{ lostMoves.n+=n; lostMoves.in.push(chordName(c)); return c }, moveNotes=l=>l.reduce((n,m)=>n+Object.keys(m.d).length,0);
// Which of a chord's moves can be played on another shape x, sounding the same notes (shifted by `up`)?
// Each moving string's notes are placed on a string of x that starts on the same note. `was` is the tuning the old frets were written in.
function hostMoves(c,x,up=0,was=TUNING){
  if(!up&&was===TUNING&&x.frets.join()===c.frets.join()) return {moves:JSON.parse(JSON.stringify(c.moves)),lost:0,under:false};
  const mv=movers(c), on=x.frets.filter(f=>f>0), hi=Math.max(0,...on), lo=on.length?Math.min(...on):1, to=[]; let lost=0, under=false;
  const tune=mv.map(s=>[c.frets[s],...c.moves.map(m=>stepFrets(c,m)[s])].map(f=>f<0?null:was[s]+f+up));
  tune.forEach((t,k)=>{ const ok=s=>!to.includes(s)&&(t[0]==null?s===mv[k]&&x.frets[s]<0:x.frets[s]>=0&&TUNING[s]+x.frets[s]===t[0])&&t.every(n=>n==null||n===TUNING[s]||n>TUNING[s]&&n-TUNING[s]<=NECK&&(x.frets[s]===c.frets[s]&&s===mv[k]&&!up||n-TUNING[s]>=hi-4&&n-TUNING[s]<=lo+4));
    const s=[mv[k],0,1,2,3,4,5].find(ok)??-1; to.push(s); if(s<0) lost++; else if(t.some(n=>n!=null&&n>TUNING[s]&&n-TUNING[s]<lo)) under=true });
  const n={...x,fingers:[...x.fingers]}, moves=c.moves.map(m=>{ const d={}, st={...m,d,g:{}}; to.forEach((s,k)=>{ if(s<0) return; const p=tune[k][c.moves.indexOf(m)+1], f=p==null?-1:p-TUNING[s]; if(f!==x.frets[s]) d[s]=f }); for(const s in d) st.g[s]=s==mv[to.indexOf(+s)]&&m.g?.[s]&&x.frets[s]===c.frets[s]?m.g[s]:freeFinger(n,st,+s,d[s]); return st });
  return {moves:lost<mv.length?moves:null,lost,under};
}
// When a moved note falls off the end of the neck, find a nearby shape that plays the same tune on another string
function rehome(c,nc,up){
  const low=Math.min(...c.frets.filter(f=>f>0))+up; let best=null;
  for(const [i,x] of shapesFor(nc).entries()){
    const on=x.frets.filter(f=>f>0); if(Math.max(0,...on)>14) continue;
    const h=hostMoves(c,x,up); if(h.lost||!h.moves) continue;
    const m=i*.15+Math.abs((on.length?Math.min(...on):1)-low)*.5+(h.under?3:0); // reaching behind the hand comes last
    if(!best||m<best.m) best={m,x,h};
  }
  return best&&{...nc,frets:[...best.x.frets],fingers:[...best.x.fingers],moves:best.h.moves};
}
// How many moved notes leave the neck when string s shifts by by(s)
const offNeck=(c,by)=>(c.moves||[]).reduce((n,m)=>n+Object.keys(m.d).filter(s=>{ const f=+m.d[s], x=f+by(+s); return f>=0&&(x<0||x>NECK) }).length,0);

// Move a chord by semitones. Closed shapes slide; shapes with open strings get a fresh shape.
function transposeChord(c,semis,key){
  const nc={...c,root:spellInKey(mod(pc(c.root)+semis),key),bass:c.bass?spellInKey(mod(pc(c.bass)+semis),key):'',custom:'',fingers:[...c.fingers]};
  const on=c.frets.filter(f=>f>0);
  if(on.length&&!c.frets.includes(0)){
    let d=mod(semis); const lo=Math.min(...on), hi=Math.max(...on);
    if(hi+d>(hi>=12?20:14)||(d>6&&lo+d-12>=1)) d-=12;
    if(lo+d>=1){ nc.frets=c.frets.map(f=>f<0?f:f+d); if(!c.moves) return nc; nc.moves=shiftMoves(c.moves,()=>d); const n=moveNotes(c.moves)-moveNotes(nc.moves); return n?rehome(c,nc,d)||lose(nc,n):nc }
  }
  const up=mod(semis)>6?mod(semis)-12:mod(semis);
  const x={...nc,...reshape(nc,up)}, n=movers(c).filter(s=>c.moves.some(m=>+m.d[s]>=0&&+m.d[s]+up<0)).length;
  return n?rehome(c,nc,up)||lose(x,n):x;
}

// ---- Chord diagram (strings run down, frets run across) ----
function windowFor(frets,rows=4){
  const on=frets.filter(f=>f>0&&f<=NECK), max=Math.max(0,...on), min=on.length?Math.min(...on):1;
  return max<=rows?{base:1,rows}:{base:min,rows:Math.max(rows,max-min+1)};
}
const glyph=x=>/^[1-4T]$/.test(x)?x:'';
const SX=20, SG=16, TOP=26, FH=19;
const rowsOf=c=>windowFor([...c.frets,...(c.moves||[]).flatMap(m=>Object.values(m.d).map(Number))]).rows;
function diagram(c,o={}){
  const rings=o.rings||(o.base?[]:(c.moves||[]).flatMap(m=>Object.entries(m.d).map(([s,f])=>({s:+s,f:+f,g:m.g?.[s]}))).filter(x=>x.f>0&&x.f!==c.frets[x.s]));
  const w=o.base?{base:o.base,rows:o.rows}:windowFor([...c.frets,...rings.map(x=>x.f)]), fh=o.base||w.rows<5?FH:w.rows===5?17:14.8, H=TOP+w.rows*fh, x=s=>SX+s*SG, y=f=>TOP+(f-w.base+.5)*fh;
  const names=noteNames(c.frets,c), g=[];
  for(let f=0;f<=w.rows;f++) g.push(`<path class="fret" d="M${SX} ${TOP+f*fh}H${SX+5*SG}"/>`);
  for(let s=0;s<6;s++) g.push(`<path class="str" d="M${x(s)} ${TOP}V${H}"/>`);
  if(w.base===1) g.push(`<path class="nut" d="M${SX-1} ${TOP-1.5}H${SX+5*SG+1}"/>`);
  if(o.frets) for(let f=0;f<w.rows;f++) g.push(`<text class="fnum" x="6" y="${TOP+(f+.5)*fh+3}">${w.base+f}</text>`);
  else if(w.base>1) g.push(`<text class="fnum" x="6.5" y="${TOP+fh/2+3.5}">${w.base}</text>`);
  const bars={};
  c.frets.forEach((f,s)=>{ if(f>0&&c.fingers[s]) (bars[c.fingers[s]+'@'+f]??=[]).push(s) });
  for(const k in bars) if(bars[k].length>1){ const f=+k.split('@')[1], a=bars[k][0], z=bars[k].at(-1); if(f<w.base||f>=w.base+w.rows) continue;
    g.push(`<rect class="bar" x="${x(a)-7}" y="${y(f)-7}" width="${(z-a)*SG+14}" height="14" rx="7"/>`) }
  const seen=new Set(), opens=new Set(); for(const q of rings) if(!seen.has(q.s+'.'+q.f)&&q.f>=w.base&&q.f<w.base+w.rows){ seen.add(q.s+'.'+q.f); g.push(`<circle class="ring" cx="${x(q.s)}" cy="${y(q.f)}" r="7.2"/><text class="rfin" x="${x(q.s)}" y="${y(q.f)+3.6}">${glyph(q.g)}</text>`) }
  // a fretted string that a move lets ring open
  if(!o.rings&&!o.base) for(let q=0;q<6;q++) if(c.frets[q]!==0&&(c.moves||[]).some(m=>q in m.d&&+m.d[q]===0)) opens.add(q);
  for(const q of opens) g.push(`<circle class="ring" cx="${x(q)}" cy="${TOP-12}" r="7.2"/><text class="rfin" x="${x(q)}" y="${TOP-8.4}">0</text>`);
  if(o.open) openNames().forEach((n,s)=>g.push(`<text class="tun" x="${x(s)}" y="7">${n}</text>`));
  c.frets.forEach((f,s)=>{ const hot=o.hot?.includes(s)?' hot':'';
    if(f===0) g.push(`<text class="open${hot}" x="${x(s)}" y="${TOP-8}">0</text>`);
    else if(f<0) opens.has(s)||g.push(`<text class="mute${hot}" x="${x(s)}" y="${TOP-8}">x</text>`);
    else if(f>=w.base&&f<w.base+w.rows) g.push(`<circle class="dot${hot}" cx="${x(s)}" cy="${y(f)}" r="7.2"/><text class="fin" x="${x(s)}" y="${y(f)+3.6}">${glyph(c.fingers[s])}</text>`);
    if(f>=0) g.push(`<text class="note${hot}" x="${x(s)}" y="${H+12}">${pretty(names[s])}</text>`);
  });
  return `<svg class="dg" viewBox="0 0 114 ${H+17}" ${o.attr||''} role="img" aria-label="${String(o.label||'Chord diagram').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`)}">${g.join('')}</svg>`;
}

const PROGS=[
['Verse–chorus staple','I V vi IV','major','Pop, folk, rock'],['Doo-wop','I vi IV V','major','50s ballads'],['Three chords','I IV V I','major','Folk, country, blues'],
['Minor-leaning pop','vi IV I V','major','Pop, singer-songwriter'],['Canon','I V vi iii IV I IV V','major','Classical, ballads'],['Two-five-one','ii7 V7 Imaj7','major','Jazz'],
['Turnaround','Imaj7 vi7 ii7 V7','major','Jazz, standards'],['Circle of fifths','iii7 vi7 ii7 V7 Imaj7','major','Jazz, soul'],['Twelve-bar blues','I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7','major','Blues'],
['Quick-change blues','I7 IV7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7','major','Blues'],['Stepwise falling bass','I V/3 vi I/5 IV I/3 ii7 V','major','Fingerstyle, folk'],['Walk-up','I I/3 IV V','major','Folk, gospel'],
['Falling line on vi','I V/3 vi vi/b7 IV I/3 ii7 V7','major','Fingerstyle ballads'],['Mixolydian loop','I bVII IV I','major','Rock, folk'],['Minor plagal','I IV iv I','major','Ballads'],['Borrowed flat three','I bIII IV I','major','Rock'],
['Ragtime circle','I VI7 II7 V7','major','Ragtime, Piedmont blues'],['Chromatic mediant','I III IV iv','major','Alternative'],['Suspended drone','I Isus4 I Isus2','major','Fingerstyle intro'],['Royal road','IVmaj7 V7 iii7 vi','major','City pop'],
['Andalusian cadence','i VII VI V','minor','Flamenco, folk'],['Minor pop loop','i VI III VII','minor','Pop, rock'],['Natural minor','i iv v i','minor','Folk'],['Harmonic minor','i iv V7 i','minor','Classical, tango'],
['Minor two-five-one','iiø7 V7 i','minor','Jazz'],['Minor line cliché','i imaj7 i7 i6','minor','Fingerstyle, film'],['Dorian vamp','i7 IV7','minor','Funk, modal jazz'],['Minor circle','iv7 VII7 IIImaj7 VImaj7 iiø7 V7 i','minor','Jazz standards'],
['Minor climb','i III iv VI','minor','Folk rock'],['Aeolian return','i VI VII i','minor','Rock, film']
].map(([name,num,mode,tag],i)=>({id:'p'+i,name,num,mode,tag}));
if(typeof module!=='undefined') module.exports={NECK,toBars,chordMeter,beatsOf,lenText,nameShape,longName,meter,METERS,OPEN,CURATED,MOVABLE,TYPES,T,ROOTS,PROGS,fits,shapesFor,bestShape,parseProg,parseNumeral,romanFull,romanShort,identify,chordName,pc,autoFinger,noteNames,transposeChord,lostMoves,openNames,half,hostMoves,offNeck,stepFing,windowFor,diagram,STD,TUNINGS,TUNED_SHAPES,setTuning,inTuning,parsePath,pathText,freeFinger,stepFrets,stepTimes,shiftMoves,movers,midi,pretty,MAJOR_KEYS,MINOR_KEYS,DIATONIC,mod};
