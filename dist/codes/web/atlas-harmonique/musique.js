/* Données, calculs musicaux et arrangement. Les événements sont exprimés en noires, quelle que soit la signature. */
"use strict";
const Musique = (() => {
  const roots = ["C","D♭","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
  const letters = "CDEFGAB", pitches = [0,2,4,5,7,9,11];
  const families = {
    major: { suffix:"", title:"majeur", intervals:[0,4,7] },
    minor: { suffix:"m", title:"mineur", intervals:[0,3,7] },
    dominant: { suffix:"7", title:"de dominante", intervals:[0,4,7,10] },
    dim: { suffix:"°", title:"diminué", intervals:[0,3,6] },
  };
  const mod = (n, m) => (n % m + m) % m;
  const pc = name => mod(pitches[letters.indexOf(name[0])] + [...name.slice(1)].reduce((v, a) => v + (a === "♯" ? 1 : -1), 0), 12);
  function spell(root, interval, steps) {
    const letter = mod(letters.indexOf(root[0]) + steps, 7);
    const accidental = mod(pc(root)+interval-pitches[letter]+6,12)-6;
    return letters[letter]+(accidental<0?"♭":"♯").repeat(Math.abs(accidental));
  }
  function parse(label) {
    const match = /^([A-G](?:♯|♭){0,2})(m|7|°)?$/.exec(label);
    if (!match) throw new Error("Symbole d’accord inconnu.");
    const family = {m:"minor",7:"dominant","°":"dim"}[match[2]] || "major";
    return {root:match[1],family,notes:families[family].intervals.map((v,i)=>spell(match[1],v,i*2))};
  }
  function transform(label, op) {
    const {root, family} = parse(label);
    if (!["major","minor"].includes(family)) throw new Error("Le Tonnetz relie les triades majeures et mineures.");
    const sign = family === "major" ? 1 : -1;
    const [interval,steps] = {P:[0,0],L:[4,2],R:[-3,-2]}[op];
    let next = spell(root,interval*sign,steps*sign);
    if (next.length>2) next=roots[pc(next)];
    return next + (sign === 1 ? "m" : "");
  }
  function euclidean(steps,hits) {
    return Array.from({length:steps}, (_,i) => Number(mod(i*hits,steps)<hits));
  }
  function rotate(bits, distance) {
    return bits.map((_,i) => bits[mod(i-distance,bits.length)]);
  }
  function gaps(bits) {
    const on = bits.flatMap((value,i) => value ? [i] : []);
    return on.map((v,i) => mod(on[(i+1)%on.length]-v,bits.length) || bits.length);
  }
  function gcd(a,b) { return b ? gcd(b,a%b) : a; }
  function voice(label, previous=[]) {
    const chord=parse(label), notes=chord.notes.map(pc);
    const candidates=[];
    for (const bass of notes) {
      const offsets = notes.map(n=>mod(n-bass,12)).sort((a,b)=>a-b);
      for (let start=48+bass; start<=68; start+=12) {
        const stack=offsets.map(n=>start+n);
        if (stack.at(-1)<=82) candidates.push(stack);
      }
    }
    if (!previous.length) return families[chord.family].intervals.map(i=>60+notes[0]+i-(notes[0]>6?12:0));
    function score(notes) {
      const common = notes.filter(n=>previous.includes(n)).length;
      const movement = notes.reduce((sum,n,i)=>sum+Math.abs(n-previous[Math.min(i,previous.length-1)]),0);
      return movement - 3*common + .03*Math.abs(notes[0]-58);
    }
    return candidates.sort((a,b)=>score(a)-score(b))[0];
  }
  const MAX=64;
  const instruments={
    piano:{label:"Piano",gm:0}, guitar:{label:"Guitare nylon",gm:24}, organ:{label:"Orgue",gm:16},
    vibes:{label:"Vibraphone",gm:11}, strings:{label:"Cordes",gm:48}
  };
  const meters=[...new Set(["4/4","3/4","2/4","6/4","5/4","7/4","6/8","9/8","12/8","5/8","7/8","2/2","9/3",
    ...[2,4,8,16].flatMap(d=>Array.from({length:16},(_,i)=>(i+1)+"/"+d))])];
  const pulses={auto:"Selon la mesure",quarter:"Noire",dotted:"Noire pointée",eighth:"Croche",half:"Blanche"};
  const styles={block:"Accords plaqués",up:"Arpège montant",down:"Arpège descendant",bounce:"Arpège aller-retour"};
  const triggers={regular:"Régulières",circle:"Frappes du cercle",polyA:"Voix grave",polyB:"Voix aiguë",polyBoth:"Deux voix de la polyrythmie"};
  function timing(p) {
    const [n,d]=p.meter.split("/").map(Number), span=n*4/d;
    const unit={quarter:1,dotted:1.5,eighth:.5,half:2,auto:n%3===0 && n>3 && [4,8,16].includes(d)?12/d:4/d}[p.pulse];
    const seconds=60/(p.bpm*unit);
    return {n,d,span,unit,seconds,duration:span*seconds,pulses:span/unit};
  }
  function initial() {
    return {version:2,bpm:96,chords:["C","Am","F","G7"],route:[null,null,null,null],bits:euclidean(8,3),a:3,b:2,
      layers:{chords:true,circle:true,poly:false},hands:{a:true,b:true},meter:"4/4",pulse:"auto",
      instrument:"piano",style:"block",trigger:"regular",attacks:1,arpNotes:4};
  }
  // Les idées v2 de l'atelier (schéma 1) restent lisibles, sans écraser leur sauvegarde.
  function validate(raw) {
    const between=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
    const flags=(o,keys)=>o&&keys.every(k=>typeof o[k]==="boolean");
    const fail=()=>{throw new Error("Ce fichier ne contient pas une idée valide de l’atelier.");};
    if(!raw || ![1,2].includes(raw.version)) fail();
    const p=raw.version===1 ? {...initial(),...raw,version:2,route:raw.chords?.map(()=>null),trigger:raw.rhythmicChords?"circle":"regular"} : raw;
    if(!between(p.bpm,30,300) || !Array.isArray(p.chords) || p.chords.length>MAX ||
      !p.chords.every(c=>c===null || (typeof c==="string" && /^[A-G][♭♯]{0,2}(m|7|°)?$/.test(c))) ||
      !Array.isArray(p.route) || p.route.length!==p.chords.length || !p.route.every(r=>r===null ||
        (typeof r?.board==="string" && /^[\w-]{1,45}$/.test(r.board) && typeof r.node==="string" && /^[\w-]{1,45}$/.test(r.node))) ||
      !Array.isArray(p.bits) || !between(p.bits.length,4,24) || !p.bits.every(b=>b===0||b===1) ||
      !between(p.a,1,9)||!between(p.b,1,9)||!flags(p.layers,["chords","circle","poly"])||!flags(p.hands,["a","b"])||
      !meters.includes(p.meter)||!Object.hasOwn(pulses,p.pulse)||!Object.hasOwn(styles,p.style)||
      !Object.hasOwn(instruments,p.instrument)||!Object.hasOwn(triggers,p.trigger)||
      !between(p.attacks,1,16)||!between(p.arpNotes,1,16)) fail();
    const copy=initial();
    for(const key of Object.keys(copy)) copy[key]=JSON.parse(JSON.stringify(p[key]));
    copy.layers={chords:p.layers.chords,circle:p.layers.circle,poly:p.layers.poly};copy.hands={a:p.hands.a,b:p.hands.b};
    copy.route=p.route.map(r=>r?{board:r.board,node:r.node}:null);
    return copy;
  }
  function attackPositions(p) {
    const regular=n=>Array.from({length:n},(_,i)=>i/n);
    switch(p.trigger) {
      case "circle": return regular(p.bits.length).filter((_,i)=>p.bits[i]);
      case "polyA": return p.hands.a?regular(p.a):[];
      case "polyB": return p.hands.b?regular(p.b):[];
      case "polyBoth": return [...new Set([...(p.hands.a?regular(p.a):[]),...(p.hands.b?regular(p.b):[])])].sort((a,b)=>a-b);
      default: return regular(p.attacks);
    }
  }
  function gesture(voicing,p,beat,span) {
    if(!voicing?.length) return [];
    const event=(n,start,len)=>({beat:start,len,n,vel:76,track:"chords"});
    if(p.style==="block") return voicing.map(n=>event(n,beat,span*.88));
    const seq=p.style==="down"?[...voicing].reverse():p.style==="bounce"?[...voicing,...voicing.slice(1,-1).reverse()]:voicing;
    const step=span/p.arpNotes;
    return Array.from({length:p.arpNotes},(_,i)=>event(seq[i%seq.length],beat+i*step,step*.88));
  }
  function barEvents(p, voicing, solo) {
    const events=[], span=timing(p).span, enabled=key=>solo?key===solo:p.layers[key];
    if(enabled("chords") && voicing?.length) {
      const pos=attackPositions(p);
      pos.forEach((v,i)=>events.push(...gesture(voicing,p,v*span,((pos[i+1]??1)-v)*span)));
    }
    function hits(count,active,n,track) {
      for(let i=0;i<count;i++) if(active(i)) events.push({beat:span*i/count,len:Math.min(.16,span/count*.7),n,vel:i===0?100:78,track});
    }
    if(enabled("circle")) hits(p.bits.length,i=>p.bits[i],42,"circle");
    if(enabled("poly") && p.hands.a) hits(p.a,()=>true,36,"a");
    if(enabled("poly") && p.hands.b) hits(p.b,()=>true,75,"b");
    return events.sort((a,b)=>a.beat-b.beat);
  }
  function voices(chords) {
    let prev=[];return chords.map(l=>l?(prev=voice(l,prev)):[]);
  }
  function resize(p,n) {
    if(!Number.isInteger(n)||n<1||n>MAX) return;
    const c=[...p.chords],r=[...p.route];
    p.chords=Array.from({length:n},(_,i)=>c.length?c[i%c.length]:null);
    p.route=Array.from({length:n},(_,i)=>r.length?r[i%r.length]:null);
  }
  return {roots,families,pc,parse,transform,euclidean,rotate,gaps,gcd,voice,voices,initial,validate,barEvents,
    MAX,instruments,meters,pulses,styles,triggers,timing,attackPositions,gesture,resize};
})();
