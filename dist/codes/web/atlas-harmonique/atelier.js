"use strict";
const $ = id=>document.getElementById(id);
const storageKey=Idee.key;
let project=Idee.read(), selectedBar=null, chord="C", prior=null, currentVoice=Musique.voice("C");
const titles={harmonie:"Accords voisins",cercle:"Cercle rythmique",polyrythmie:"Polyrythmie"};
const frNotes={C:"do",D:"ré",E:"mi",F:"fa",G:"sol",A:"la",B:"si"};
const localNote=s=>s.replace(/^[A-G]/,l=>frNotes[l]);
const status=msg=>{$("notice").textContent=msg;};
function keep() {
  Idee.save(project);Idee.links(project);syncSettings();saveMessage();
}
function saveMessage() {
  $("save-state").textContent=Idee.stored
    ? "Conservation automatique. Le fichier d’idée garde le chemin, ses rythmes et son interprétation."
    : "La sauvegarde du navigateur est indisponible. « Sauvegarder l’idée » conserve vos réglages dans un fichier.";
}
function tag(name, attrs={}, value) {
  const el=document.createElementNS("http://www.w3.org/2000/svg",name);
  for(const [key,val] of Object.entries(attrs)) el.setAttribute(key,val);
  if(value!==undefined) el.textContent=value;
  return el;
}
function svgText(x,y,value,cls) { return tag("text",{x,y,class:"svg-text "+cls},value); }
function action(el,fn) {
  el.addEventListener("click",fn);
  el.addEventListener("keydown",ev=>{
    if(ev.key==="Enter"||ev.key===" ") { ev.preventDefault(); fn(); }
  });
}
function options(id,values) {
  const select=$(id);
  select.replaceChildren(...values.map(value=>new Option(String(value),String(value))));
}
const range=(from,to)=>Array.from({length:to-from+1},(_,i)=>from+i);
function readout(id,main,sub) {
  const small=document.createElement("small"); small.textContent=sub;
  $(id).replaceChildren(main,small);
}
function drawBars() {
  const strip=$("bars");
  strip.replaceChildren();
  project.chords.forEach((label,i)=>{
    const button=document.createElement("button"), num=document.createElement("span"), name=document.createElement("b");
    button.className="bar "+(label?Musique.parse(label).family:"rest");
    button.setAttribute("aria-label",`Mesure ${i+1}, ${label||"silence"}`);
    button.setAttribute("aria-pressed",String(i===selectedBar));
    num.className="num"; num.textContent=String(i+1).padStart(2,"0"); name.textContent=label||"—";
    button.append(num,name);
    button.onclick=()=>{
      selectedBar=i;
      if(label && ["major","minor"].includes(Musique.parse(label).family)) setChord(label,false);
      if(label)hear(Musique.voices(project.chords)[i]);
      drawBars(); strip.children[i].focus({preventScroll:true});
    };
    strip.append(button);
  });
  if(!project.chords.length) strip.textContent="Boucle rythmique d’une mesure. Ajoutez un accord depuis le Tonnetz ou les planches.";
  $("bar-count").textContent=String(Math.max(1,project.chords.length))+(project.chords.length>1?" mesures":" mesure");
  const editing=selectedBar!==null;
  $("edit-bar").hidden=!editing; $("replace").hidden=!editing;
  if(editing) {
    $("bar-label").textContent="Mesure "+(selectedBar+1)+" · "+(project.chords[selectedBar]||"silence");
    $("left").disabled=selectedBar===0; $("right").disabled=selectedBar===project.chords.length-1;
  }
  $("add").disabled=project.chords.length>=Musique.MAX;
  $("measure-count").value=Math.max(1,project.chords.length);
  $("undo-bars").disabled=!Idee.canUndo;
  $("arr-sign").textContent="Arrangement · "+project.meter;
}
function append(label) {
  if(project.chords.length>=Musique.MAX) { status("La boucle contient déjà 64 mesures."); return; }
  Idee.remember(project);project.chords.push(label);project.route.push(null); selectedBar=project.chords.length-1;
  drawBars(); keep(); status(label+" ajouté en mesure "+project.chords.length+".");
}
function moveBar(distance) {
  const target=selectedBar+distance;
  if(selectedBar===null || target<0 || target>=project.chords.length) return;
  Idee.remember(project);
  [project.route[selectedBar],project.route[target]]=[project.route[target],project.route[selectedBar]];
  [project.chords[selectedBar],project.chords[target]]=[project.chords[target],project.chords[selectedBar]];
  selectedBar=target; drawBars(); keep();
}
function hear(notes) {
  AtelierSon.audition(notes,project).catch(()=>status("Le navigateur n’a pas pu démarrer le son."));
}
function setChord(label, sound) {
  prior=label===chord?null:chord;
  chord=label; currentVoice=Musique.voice(label,currentVoice);
  drawHarmony();
  if(sound) hear(currentVoice);
}
function drawHarmony() {
  const info=Musique.parse(chord), notes=info.notes, svg=$("tonnetz");
  const roots=Musique.roots.includes(info.root)?Musique.roots:[...Musique.roots,info.root];
  options("root",roots); $("root").value=info.root; $("quality").value=info.family;
  const vertices=[{x:153,y:178},{x:250,y:43},{x:347,y:178}];
  const points=vs=>vs.map(p=>p.x+","+p.y).join(" ");
  const centroid=vs=>({x:vs.reduce((s,p)=>s+p.x,0)/3,y:vs.reduce((s,p)=>s+p.y,0)/3});
  svg.replaceChildren(tag("title",{},chord+" et ses trois voisins"));
  const labels=[];
  for(const op of ["P","L","R"]) {
    const target=Musique.transform(chord,op), targetNotes=Musique.parse(target).notes;
    const pcs=targetNotes.map(Musique.pc);
    const removed=notes.findIndex(n=>!pcs.includes(Musique.pc(n)));
    const kept=vertices.filter((_,i)=>i!==removed), out=vertices[removed];
    const outer={x:kept[0].x+kept[1].x-out.x,y:kept[0].y+kept[1].y-out.y};
    const tri=[...kept,outer], center=centroid(tri);
    const button=tag("g",{class:"tri-hit",role:"button",tabindex:0,"aria-label":op+" vers "+target});
    button.append(tag("title",{},op+" · "+chord+" → "+target),tag("polygon",{points:points(tri)}),
      svgText(center.x,center.y-5,target,"tri-label"),svgText(center.x,center.y+16,op,"tri-op"));
    action(button,()=>{setChord(target,true); svg.querySelector('[data-op="'+op+'"]').focus({preventScroll:true});});
    button.dataset.op=op; svg.append(button);
    labels.push([outer,targetNotes.find(n=>!notes.some(old=>Musique.pc(old)===Musique.pc(n))),false]);
  }
  const mid=centroid(vertices);
  const core=tag("g",{class:"tri-center",role:"button",tabindex:0,"aria-label":"Écouter "+chord});
  core.append(tag("polygon",{class:"tri-core",points:points(vertices)}),svgText(mid.x,mid.y,chord,"tri-label"));action(core,()=>hear(currentVoice));svg.append(core);
  vertices.forEach((v,i)=>labels.push([v,notes[i],true]));
  for(const [p,n,inner] of labels) {
    const group=tag("g",{class:"vertex"+(inner?" inner":""),"pointer-events":"none"});
    group.append(tag("circle",{cx:p.x,cy:p.y,r:14}),svgText(p.x,p.y+1,n,""));
    svg.append(group);
  }
  let hint="P · parallèle     L · sensible     R · relatif";
  if(prior) {
    const prev=Musique.parse(prior).notes, common=notes.filter(n=>prev.some(old=>Musique.pc(old)===Musique.pc(n)));
    const before=prev.filter(n=>!notes.some(now=>Musique.pc(now)===Musique.pc(n)));
    const after=notes.filter(n=>!common.includes(n));
    hint=common.length===2 ? "Notes communes : "+common.map(localNote).join(" et ")+" · "+localNote(before[0])+" → "+localNote(after[0])
      : "Depuis "+prior+" · "+common.length+" note"+(common.length>1?"s communes":" commune")+".";
  }
  readout("chord-readout",chord+" · "+notes.map(localNote).join(" – "),hint);
}

const center={x:250,y:164};
function point(step,count,r) {
  const angle=2*Math.PI*step/count;
  return {x:center.x+r*Math.sin(angle),y:center.y-r*Math.cos(angle)};
}
function ring(svg,r) { svg.append(tag("circle",{cx:center.x,cy:center.y,r,class:"ring-line"})); }
function guideSweep(svg,id) {
  svg.append(tag("line",{id,x1:center.x,y1:center.y,x2:center.x,y2:center.y-122,class:"sweep",visibility:"hidden"}));
}
function drawCircle(focus) {
  const svg=$("circle-svg"), bits=project.bits, count=bits.length, total=bits.reduce((a,b)=>a+b,0);
  svg.replaceChildren(tag("title",{},"Motif de "+total+" frappes sur "+count+" pas"));
  ring(svg,124); ring(svg,97);
  const vertices=bits.flatMap((v,i)=>v?[point(i,count,124)]:[]);
  if(vertices.length>1) svg.append(tag("polygon",{points:vertices.map(v=>v.x+","+v.y).join(" "),class:"ring-polygon"}));
  guideSweep(svg,"circle-hand");
  svg.append(svgText(center.x,center.y-5,total+" / "+count,"hub-title"),svgText(center.x,center.y+23,"FRAPPES / PAS","hub-sub"));
  for(let i=0;i<count;i++) {
    const p=point(i,count,124);
    const el=tag("g",{class:"ring-step"+(bits[i]?" on":""),role:"button",tabindex:0,
      "aria-label":"Pas "+(i+1), "aria-pressed":String(!!bits[i]),"data-step":i});
    el.append(tag("circle",{cx:p.x,cy:p.y,r:Math.min(14,310/count),class:"dot"}),svgText(p.x,p.y+1,String(i+1),""));
    action(el,()=>{project.bits[i]=1-project.bits[i];drawCircle(i);keep();});
    svg.append(el);
  }
  if(focus!==undefined) svg.querySelector('[data-step="'+focus+'"]').focus({preventScroll:true});
  $("steps").value=count;
  $("rhythmic-chords").checked=project.trigger==="circle";
  options("hits",range(0,count)); $("hits").value=total;
  const distances=Musique.gaps(bits);
  readout("circle-info",total+" frappe"+(total===1?"":"s")+" sur "+count+" pas",
    distances.length?"Écarts entre frappes, en pas : "+distances.join(" · "):"Mesure silencieuse.");
}
function drawPoly() {
  const svg=$("poly-svg"), {a,b,hands}=project, common=Musique.gcd(a,b), grid=a*b/common;
  svg.replaceChildren(tag("title",{},a+" contre "+b));
  for(let i=0;i<grid;i++) {
    const start=point(i,grid,72),end=point(i,grid,133);
    svg.append(tag("line",{x1:start.x,y1:start.y,x2:end.x,y2:end.y,class:"ring-spoke"}));
  }
  for(const [count,r,color,enabled] of [[a,123,"var(--mint)",hands.a],[b,82,"var(--ochre)",hands.b]]) {
    ring(svg,r);
    const vs=range(0,count-1).map(i=>point(i,count,r));
    if(count>1) svg.append(tag("polygon",{points:vs.map(v=>v.x+","+v.y).join(" "),fill:"none",stroke:color,opacity:enabled ? .8 : .2}));
    for(const p of vs) svg.append(tag("circle",{cx:p.x,cy:p.y,r:8,fill:enabled?color:"var(--panel)",stroke:color}));
  }
  guideSweep(svg,"poly-hand");
  svg.append(svgText(center.x,center.y-5,a+" : "+b,"hub-title"),svgText(center.x,center.y+22,"GRAVE / AIGU","hub-sub"));
  $("poly-chords").checked=project.trigger==="polyBoth";
  $("ratio-a").value=a; $("ratio-b").value=b; $("hand-a").checked=hands.a; $("hand-b").checked=hands.b;
  readout("poly-info",common+" attaque"+(common===1?" commune":"s communes")+" par mesure",
    "Grille commune de "+grid+" subdivisions. Grave tous les "+grid/a+" pas, aigu tous les "+grid/b+" pas.");
}
function layerSelection() {
  for(const key of Object.keys(project.layers)) $("layer-"+key).checked=project.layers[key];
}
function showTab(tabName) {
  const id=Object.hasOwn(titles,tabName)?tabName:"harmonie";
  for(const key in titles) $(key).hidden=key!==id;
  for(const tab of document.querySelectorAll("[data-tab]")) {
    if(tab.dataset.tab===id) tab.setAttribute("aria-current","page");
    else tab.removeAttribute("aria-current");
  }
}
function frame(bar,fraction) {
  [...$("bars").children].forEach((el,i)=>{
    el.classList.toggle("playing",bar===i && AtelierSon.mode==="mix");
    if(bar===i) el.style.setProperty("--played",(fraction*100).toFixed(1)+"%");
  });
  for(const [id,solo] of [["circle-hand","circle"],["poly-hand","poly"]]) {
    const hand=$(id), visible=AtelierSon.mode===solo || (AtelierSon.mode==="mix" && project.layers[solo]);
    hand.setAttribute("visibility",visible?"visible":"hidden");
    if(visible) hand.setAttribute("transform",`rotate(${fraction*360} ${center.x} ${center.y})`);
  }
}
function soundButtons() {
  $("mix").textContent=AtelierSon.mode==="mix"?"■ Arrêter":"▶ Jouer la boucle";
  $("solo-circle").textContent=AtelierSon.mode==="circle"?"■ Arrêter le motif":"▷ Écouter le motif seul";
  $("solo-poly").textContent=AtelierSon.mode==="poly"?"■ Arrêter les voix":"▷ Écouter les voix";
}
function stop() { AtelierSon.stop(); soundButtons(); frame(-1,0); }
async function transport(mode) {
  if(AtelierSon.mode===mode) { stop(); status("Lecture arrêtée."); return; }
  const audible=Musique.barEvents(project,Musique.voice("C"),mode==="mix"?null:mode)
    .some(e=>e.track!=="chords" || project.chords.some(Boolean));
  if(!audible) { stop();status("Cette sélection est silencieuse. Activez une piste ou ajoutez une frappe.");return; }
  try {
    const starting=AtelierSon.play(()=>project,mode,frame);
    soundButtons(); status("Lecture en boucle. Les modifications s’entendent à la mesure suivante.");
    await starting;
  } catch { stop();status("Le navigateur n’a pas pu démarrer le son."); }
}
function redraw() {
  syncSettings();Idee.links(project);drawBars();drawHarmony();drawCircle();drawPoly();layerSelection();soundButtons();saveMessage();
}
function download(data,type,filename) {
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement("a");a.href=url;a.download=filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
options("measure-count",range(1,Musique.MAX));options("steps",range(4,24)); options("ratio-a",range(1,9)); options("ratio-b",range(1,9));
for(const link of document.querySelectorAll("[data-tab]")) link.onclick=ev=>{
  if(ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey) return;
  ev.preventDefault(); const tab=link.dataset.tab;
  if(location.hash.slice(1)!==tab) history.pushState(null,"","#"+tab);
  showTab(tab); link.focus({preventScroll:true});
};
window.addEventListener("hashchange",()=>showTab(location.hash.slice(1)));
const syncSettings=Reglages.bind($("settings"),()=>project,key=>{
  $("arr-sign").textContent="Arrangement · "+project.meter;
  $("rhythmic-chords").checked=project.trigger==="circle";$("poly-chords").checked=project.trigger==="polyBoth";
  if(key==="instrument")hear(currentVoice);
  keep();
});
$("measure-count").onchange=ev=>{
  const n=Number(ev.target.value);if(!Number.isInteger(n)||n<1||n>Musique.MAX){
    drawBars();status("Choisissez entre 1 et 64 mesures.");return;
  }
  if(n===project.chords.length)return;
  const old=project.chords.length;Idee.remember(project);Musique.resize(project,n);selectedBar=null;drawBars();keep();
  status(n+" mesure"+(n>1?"s":"")+(n>old&&old?" · la suite se répète.":" · longueur modifiée."));
};
$("undo-bars").onclick=()=>{if(Idee.undo(project)){selectedBar=null;drawBars();keep();status("Édition du chemin annulée.");}};
for(const key of Object.keys(project.layers)) $("layer-"+key).onchange=ev=>{project.layers[key]=ev.target.checked; keep();};
$("root").onchange=$("quality").onchange=()=>setChord($("root").value+Musique.families[$("quality").value].suffix,true);
$("audition").onclick=()=>hear(currentVoice);
$("add").onclick=()=>append(chord);
$("replace").onclick=()=>{if(selectedBar===null)return;Idee.remember(project);project.chords[selectedBar]=chord;project.route[selectedBar]=null;drawBars();keep();status("Mesure remplacée.");};
$("left").onclick=()=>moveBar(-1); $("right").onclick=()=>moveBar(1);
$("rest").onclick=()=>{if(selectedBar===null)return;Idee.remember(project);project.chords[selectedBar]=null;project.route[selectedBar]=null;drawBars();keep();};
$("remove").onclick=()=>{if(selectedBar===null)return;Idee.remember(project);project.chords.splice(selectedBar,1);project.route.splice(selectedBar,1);selectedBar=null;drawBars();keep();};
$("deselect").onclick=()=>{selectedBar=null;drawBars();};
$("steps").onchange=()=>{
  const n=Number($("steps").value), hits=Math.min(n,Number($("hits").value));
  project.bits=Musique.euclidean(n,hits);drawCircle();keep();status("Nouveau cercle réparti sur "+n+" pas.");
};
$("distribute").onclick=()=>{project.bits=Musique.euclidean(project.bits.length,Number($("hits").value));drawCircle();keep();};
for(const [id,trigger] of [["rhythmic-chords","circle"],["poly-chords","polyBoth"]]) $(id).onchange=ev=>{
  project.trigger=ev.target.checked?trigger:"regular";drawCircle();drawPoly();keep();
};
for(const [id,delta] of [["rotate-l",-1],["rotate-r",1]]) $(id).onclick=()=>{
  project.bits=Musique.rotate(project.bits,delta);drawCircle();keep();
};
for(const id of ["a","b"]) {
  $("ratio-"+id).onchange=ev=>{project[id]=Number(ev.target.value);drawPoly();keep();};
  $("hand-"+id).onchange=ev=>{project.hands[id]=ev.target.checked;drawPoly();keep();};
}
$("mix").onclick=()=>transport("mix"); $("solo-circle").onclick=()=>transport("circle"); $("solo-poly").onclick=()=>transport("poly");
$("save").onclick=()=>{download(JSON.stringify(project,null,2),"application/json","idee-atlas.json");status("Idée exportée avec ses accords, son tempo et ses motifs.");};
$("open").onclick=()=>$("file-input").click();
$("file-input").onchange=async ev=>{
  const file=ev.target.files[0]; if(!file)return;
  try {
    if(file.size>1000000) throw new Error("Le fichier est trop volumineux.");
    const next=Musique.validate(JSON.parse(await file.text()));
    stop();Idee.reset();project=next;selectedBar=null;redraw();keep();status("Idée chargée depuis "+file.name+".");
  } catch { status("Import impossible. Vérifiez qu’il s’agit d’un fichier d’idée JSON de l’atelier. La boucle actuelle est conservée."); }
  ev.target.value="";
};
$("midi").onclick=()=>{download(fichierMidi(project),"audio/midi","boucle-atlas.mid");status("MIDI exporté au tempo de la boucle, avec les pistes cochées.");};
window.addEventListener("pagehide",stop);
window.addEventListener("storage",ev=>{
  if(ev.key!==storageKey || !ev.newValue) return;
  try {
    project=Musique.validate(JSON.parse(ev.newValue));Idee.refreshHistory();
    selectedBar=null; redraw();
    status("Chemin synchronisé avec l’autre onglet.");
  } catch { /* Un fichier incompatible ne remplace pas la session en cours. */ }
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
redraw();showTab(location.hash.slice(1));
if(Idee.restored) $("save-state").textContent="Dernière boucle restaurée. « Sauvegarder l’idée » en garde une copie modifiable.";
const incoming=new URLSearchParams(location.search).get("accord");
if(incoming && /^[A-G][♭♯]{0,2}(m|7|°)?$/.test(incoming)) {
  const wrap=$("from-board"), btn=document.createElement("button");
  wrap.hidden=false;btn.textContent="Ajouter "+incoming+" à la boucle";btn.onclick=()=>append(incoming);
  wrap.replaceChildren("Accord choisi dans les planches · "+incoming,btn);
  if(["major","minor"].includes(Musique.parse(incoming).family)) setChord(incoming,false);
}
