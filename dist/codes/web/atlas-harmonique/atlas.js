"use strict";

const boards = window.planches;
const $ = (id) => document.getElementById(id);
const families = {
  major: ["Majeurs", "accord majeur"],
  minor: ["Mineurs", "accord mineur"],
  dominant: ["Dominantes", "septième de dominante"],
  dim: ["Diminués", "accord diminué"],
};
const letterNames = { C: "Do", D: "Ré", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };
const naturalPitches = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const intervals = { major: [0,4,7], minor: [0,3,7], dominant: [0,4,7,10], dim: [0,3,6] };
const zoomLevels = [1, 1.5, 2, 3];
let board, nodes, selected = null, french = false, traced = false, zoomIndex = 0;
let exampleIndex = 0;
let playback=null, recording=false, project=Idee.read();
const say=text=>{$("route-status").textContent=text;};
let drawnChords = new Map(), drawnEdges = [];

function html(tag, className, content) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (content !== undefined) el.textContent = content;
  return el;
}
function svg(tag, attributes, content) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  if (content !== undefined) el.textContent = content;
  return el;
}
function notation(label) { return french ? label.replace(/^[A-G]/, (l) => letterNames[l]) : label; }
function pitchOf(label) {
  return naturalPitches[label[0]] + (label[1] === "♭" ? -1 : label[1] === "♯" ? 1 : 0);
}
function chordNotes(node) {
  const letters = "CDEFGAB", start = letters.indexOf(node.label[0]);
  return intervals[node.family].map((interval, i) => {
    const letter = letters[(start + i * 2) % 7];
    const delta = (pitchOf(node.label) + interval - naturalPitches[letter] + 18) % 12 - 6;
    const accidental = delta < 0 ? "♭".repeat(-delta) : "♯".repeat(delta);
    return notation(letter + accidental);
  });
}
function successors(id) {
  return board.edges.flatMap((edge) => {
    if (edge.from === id) return [edge.to];
    if (edge.both && edge.to === id) return [edge.from];
    return [];
  });
}
function pointToward(a, b, offset) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x + (b.x - a.x) * offset / length, y: a.y + (b.y - a.y) * offset / length };
}
function edgePath(edge) {
  const a = nodes.get(edge.from), b = nodes.get(edge.to);
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
  const bend = edge.bend || 0;
  const control = { x: (a.x + b.x)/2 - bend*dy/length, y: (a.y + b.y)/2 + bend*dx/length };
  const start = pointToward(a, control, a.r + 1.5);
  const end = pointToward(b, control, b.r + 1.5);
  return `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`;
}
function drawDiagram() {
  const graph = $("diagram");
  graph.replaceChildren(svg("title", {id:"svg-title"}, board.title), svg("desc", {id:"svg-desc"},
    "Accords reliés par des flèches. Au clavier, parcourez les accords avec les flèches et sélectionnez avec Entrée."));
  const defs = svg("defs", {});
  for (const [id, color] of [["arrow","var(--arrow)"],["rose","var(--major)"]]) {
    const marker = svg("marker", {id, viewBox:"0 0 10 10", refX:8, refY:5, markerUnits:"userSpaceOnUse", markerWidth:9, markerHeight:9, orient:"auto-start-reverse"});
    marker.append(svg("path", {d:"M 1 1.5 L 8 5 L 1 8.5", fill:"none", stroke:color, "stroke-width":1.65, "stroke-linecap":"round", "stroke-linejoin":"round"}));
    defs.append(marker);
  }
  graph.append(defs);
  const ticks = svg("g", {"aria-hidden":"true",class:"plot-tick"});
  for (let i=0; i<72; i++) {
    const angle = i*Math.PI/36, outer = 392, inner = outer - (i%6 === 0 ? 5.5 : 2.5);
    ticks.append(svg("line", {x1:400+inner*Math.sin(angle),y1:400-inner*Math.cos(angle),x2:400+outer*Math.sin(angle),y2:400-outer*Math.cos(angle)}));
  }
  graph.append(ticks, svg("path", {d:"M 389 400 H 411 M 400 389 V 411",class:"center-cross","aria-hidden":"true"}));
  const lines = svg("g", {"aria-hidden":"true"});
  drawnEdges = board.edges.map(edge => {
    const color = edge.tone || "arrow", marker = `url(#${color})`;
    const el = svg("path", {d:edgePath(edge),class:"edge" + (edge.tone ? " "+edge.tone : ""), "marker-end":marker});
    if (edge.both) el.setAttribute("marker-start", marker);
    lines.append(el);
    return {edge, el};
  });
  graph.append(lines, svg("g", {id:"trail-layer","aria-hidden":"true"}));
  drawnChords = new Map();
  const circles = svg("g", {});
  for (const node of board.nodes) {
    const el = svg("g", {class:"chord "+node.family,transform:`translate(${node.x} ${node.y})`,tabindex:"-1",role:"button","aria-pressed":"false"});
    const text = svg("text", {"text-anchor":"middle",dy:".34em"});
    el.append(svg("title", {}), svg("circle",{class:"halo",r:node.r+4}), svg("circle",{class:"disc",r:node.r}), text);
    el.addEventListener("click", () => choose(node.id));
    el.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); choose(node.id); return; }
      const dir = {ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[ev.key];
      if (!dir) return;
      ev.preventDefault();
      const next = board.nodes[(board.nodes.indexOf(node)+dir+board.nodes.length) % board.nodes.length];
      moveFocus(next.id);
    });
    circles.append(el);
    drawnChords.set(node.id, el);
  }
  graph.append(circles);
  drawnChords.get(board.nodes[0].id).setAttribute("tabindex","0");
}
function moveFocus(id, focus=true) {
  for (const [key, el] of drawnChords) el.setAttribute("tabindex", key === id ? "0" : "-1");
  if (focus) drawnChords.get(id).focus();
}
function updateLabels() {
  $("english").setAttribute("aria-pressed", String(!french));
  $("french").setAttribute("aria-pressed", String(french));
  for (const [id, el] of drawnChords) {
    const n = nodes.get(id), label = notation(n.label);
    const accessible = label + ", " + families[n.family][1];
    el.setAttribute("aria-label", accessible);
    el.querySelector("title").textContent = accessible + " · Écouter et voir les liaisons";
    const text = el.querySelector("text");
    text.textContent = label;
    text.style.fontSize = Math.min(n.r*.91, (n.r*2-7)/(label.length*.60))+"px";
  }
  updateSequence(); drawPersonal();
  showInspector();
}
function updateSequence() {
  const example = board.examples[exampleIndex];
  $("example-title").textContent = example.title;
  $("example-ref").textContent = example.time || board.ref;
  const next = $("next-example");
  next.hidden = board.examples.length < 2;
  if (!next.hidden) {
    next.textContent = (exampleIndex+1)+" / "+board.examples.length+" →";
    next.setAttribute("aria-label", "Parcours suivant, "+board.examples[(exampleIndex+1)%board.examples.length].title);
    next.title = next.getAttribute("aria-label");
  }
  const seq = $("sequence");
  seq.replaceChildren();
  example.path.forEach((id, i) => {
    if (i) seq.append(html("span", "next", "›"));
    const button=html("button","step"+(playback?.type==="example"&&playback.index===i?" current":""),notation(nodes.get(id).label));
    button.title="Écouter "+notation(nodes.get(id).label);button.onclick=()=>choose(id);seq.append(button);
  });
}
function updateHighlights() {
  const path = board.examples[exampleIndex].path;
  const out = selected ? successors(selected) : [];
  const trail = $("trail-layer");
  trail.replaceChildren();
  for (const {edge,el} of drawnEdges) {
    const outgoing = selected && (edge.from === selected || edge.both && edge.to === selected);
    el.classList.toggle("hot", !!outgoing);
    el.classList.toggle("faded", !!selected && !outgoing);
  }
  if (traced) {
    for (let i=1; i<path.length; i++) {
      const a=path[i-1], b=path[i];
      const route = drawnEdges.find(({edge}) => edge.from === a && edge.to === b || edge.both && edge.from === b && edge.to === a);
      if (route) trail.append(svg("path", {class:"trail", d:route.el.getAttribute("d")}));
    }
  }
  const myIds=project.route.map((_,i)=>localNode(i)), chosenIds=new Set(myIds.filter(Boolean));
  if(!traced) {
    for(let i=1;i<myIds.length;i++) {
      const a=myIds[i-1],b=myIds[i];if(!a||!b||a===b)continue;
      const edge=drawnEdges.find(({edge:e})=>e.from===a&&e.to===b||e.both&&e.from===b&&e.to===a);
      if(edge)trail.append(svg("path",{class:"trail",d:edge.el.getAttribute("d")}));
      else {
        const x=nodes.get(a),y=nodes.get(b),p=pointToward(x,y,x.r+2),q=pointToward(y,x,y.r+2);
        trail.append(svg("path",{class:"trail jump",d:"M "+p.x+" "+p.y+" L "+q.x+" "+q.y}));
      }
    }
  }
  const playingId=playback?.type==="example"?path[playback.index]:playback?myIds[playback.index]:null;
  for (const [id, el] of drawnChords) {
    el.classList.toggle("in-path",!traced&&chosenIds.has(id));
    el.classList.toggle("chosen", id === selected || id === playingId);
    el.classList.toggle("faded", !!selected && id !== selected && !out.includes(id));
    el.setAttribute("aria-pressed", String(id === selected));
  }
  $("trace").setAttribute("aria-pressed", String(traced));
  $("trace").textContent = traced ? "Masquer le tracé" : "Voir le tracé";
}
function showInspector() {
  const box = $("inspection");
  box.replaceChildren();
  $("clear").hidden = !selected;
  if (!selected) {
    box.append(html("p","", "Choisissez un accord pour voir ses notes et les accords que ses flèches permettent de rejoindre."));
    return;
  }
  const n = nodes.get(selected), info = html("p");
  info.append(html("strong",n.family,notation(n.label)), " · "+families[n.family][1]+" · "+chordNotes(n).join(" – "));
  box.append(info);
  if (n.reconstitue) box.append(html("p","","Libellé du bord inférieur complété par symétrie."));
  const list = html("div","neighbors");
  list.append(html("span","","Vers"));
  const destinations = successors(selected);
  for (const id of destinations) {
    const dest = nodes.get(id), button=html("button",dest.family,notation(dest.label));
    button.addEventListener("click", () => { choose(id); moveFocus(id); });
    list.append(button);
  }
  if (!destinations.length) list.append(document.createTextNode("aucune flèche sortante sur cette planche."));
  box.append(list);
  const use = html("a","use-chord","Utiliser "+notation(n.label)+" dans l’atelier →");
  use.href = "index.html?accord="+encodeURIComponent(n.label)+"#harmonie";
  box.append(use);Idee.links(project);
}
function choose(id) {
  stopPlayback();
  traced = false;
  selected = id;
  moveFocus(id,false);
  const label=nodes.get(id).label;
  if(recording){
    if(project.chords.length>=Musique.MAX)say("Le chemin contient déjà 64 mesures.");
    else {Idee.remember(project);project.chords.push(label);project.route.push({board:board.id,node:id});
      savePath();say("Mesure "+project.chords.length+" · "+notation(label)+" ajouté.");}
  }
  preview(Musique.voice(label));
  updateHighlights();
  showInspector();
}
function fitDiagram(center=false) {
  const frame = $("plot-scroll"), oldWidth = $("plot").offsetWidth;
  const oldMargin = Math.max(0,(frame.clientWidth-oldWidth)/2);
  const oldX = oldWidth ? (frame.scrollLeft + frame.clientWidth/2 - oldMargin)/oldWidth : .5;
  const oldY = oldWidth ? (frame.scrollTop + frame.clientHeight/2)/oldWidth : .5;
  const base = Math.min(frame.clientWidth, Math.max(545, Math.min(800,window.innerHeight-180)));
  const width = Math.round(base * zoomLevels[zoomIndex]);
  frame.style.height = base+"px";
  $("plot").style.width = width+"px";
  frame.scrollLeft = width*(center ? .5 : oldX) - frame.clientWidth/2;
  frame.scrollTop = width*(center ? .5 : oldY) - frame.clientHeight/2;
  $("zoom-value").textContent = Math.round(zoomLevels[zoomIndex]*100)+" %";
  $("zoom-out").disabled = zoomIndex===0;
  $("zoom-in").disabled = zoomIndex===zoomLevels.length-1;
}

// Chemin commun aux quatre planches et à la bande de mesures de l'atelier.
function localNode(i){
  const r=project.route[i];return r?.board===board.id && nodes.get(r.node)?.label===project.chords[i]?r.node:null;
}
function preview(notes){AtelierSon.audition(notes,project).catch(()=>say("Le navigateur n’a pas pu démarrer le son."));}
function savePath(){Idee.save(project);Idee.links(project);drawPersonal();syncSettings();}
function drawPersonal(){
  const count=project.chords.length;
  $("route-count").textContent=count+" mesure"+(count===1?"":"s");
  $("undo-path").disabled=!Idee.canUndo;$("listen-path").disabled=!count;
  $("listen-path").textContent=playback?.type==="path"?"■ Arrêter":"▶ Écouter mon chemin";
  for(const id of ["record","plot-record"]){
    $(id).setAttribute("aria-pressed",String(recording));$(id).textContent=recording?"● Saisie active":"Saisir les clics";
  }
  const strip=$("my-path");strip.replaceChildren();
  if(!count)strip.append(html("span","path-empty","Cliquez sur le premier accord de votre chemin."));
  project.chords.forEach((label,i)=>{
    const btn=html("button",label?Musique.parse(label).family:"");
    btn.append(html("span","",String(i+1)),label?notation(label):"—");
    btn.setAttribute("aria-label","Mesure "+(i+1)+" : "+(label?notation(label):"silence"));
    btn.classList.toggle("now",playback?.type==="path"&&playback.index===i);
    btn.onclick=()=>{
      stopPlayback();traced=false;selected=localNode(i);updateHighlights();showInspector();
      if(label)preview(Musique.voices(project.chords)[i]);
      say("Mesure "+(i+1)+" · "+(label?notation(label):"silence"));strip.children[i]?.focus({preventScroll:true});
    };strip.append(btn);
  });
  $("sound-tag").textContent=Musique.instruments[project.instrument].label+" · "+project.meter;
}
function stopPlayback(){
  AtelierSon.stop();playback=null;$("listen").textContent="Écouter";updateSequence();drawPersonal();
}
async function listen(type){
  if(playback?.type===type){stopPlayback();updateHighlights();return;}
  stopPlayback();
  const example=board.examples[exampleIndex].path;
  const get=()=>type==="path"?project:{...project,chords:example.map(id=>nodes.get(id).label)};
  const p=get(),scope=type==="path"?"mix":"chords";
  const audible=Musique.barEvents(p,Musique.voice("C"),scope==="mix"?null:scope)
    .some(e=>e.track!=="chords"||p.chords.some(Boolean));
  if(!audible){say("Cette suite est silencieuse. Vérifiez les attaques et les pistes dans l’atelier.");return;}
  const run={type,index:-1};playback=run;selected=null;traced=type==="example";
  $("listen").textContent=traced?"Arrêter":"Écouter";showInspector();drawPersonal();updateHighlights();
  const end=()=>{if(playback!==run)return;stopPlayback();updateHighlights();say("Fin du parcours.");};
  try{
    await AtelierSon.play(get,scope,(i)=>{
      if(playback!==run||run.index===i)return;
      run.index=i;
      if(type==="path")Array.from($("my-path").children).forEach((b,j)=>b.classList.toggle("now",i===j));
      else updateSequence();
      updateHighlights();
    },true,end);
  }catch{end();say("Le navigateur n’a pas pu démarrer l’écoute.");}
}
const syncSettings=Reglages.bind($("settings"),()=>project,key=>{
  savePath();
  if(key==="instrument"){const label=selected?nodes.get(selected).label:project.chords.find(Boolean)||"C";preview(Musique.voice(label));}
});
function toggleRecord(){recording=!recording;traced=false;drawPersonal();updateHighlights();
  say(recording?"Saisie active : chaque clic ajoute une mesure.":"Écoute libre : les clics ne modifient plus le chemin.");}
$("record").onclick=$("plot-record").onclick=toggleRecord;
$("new-path").onclick=()=>{
  stopPlayback();if(project.chords.length)Idee.remember(project);project.chords=[];project.route=[];recording=true;selected=null;traced=false;
  savePath();updateHighlights();showInspector();say("Nouveau chemin : cliquez sur les accords dans l’ordre voulu.");
};
$("undo-path").onclick=()=>{if(!Idee.undo(project))return;stopPlayback();traced=false;savePath();updateHighlights();say("Édition du chemin annulée.");};
$("listen-path").onclick=()=>listen("path");
window.addEventListener("storage",ev=>{
  if(ev.key!==Idee.key||!ev.newValue)return;
  try{const next=Musique.validate(JSON.parse(ev.newValue));stopPlayback();project=next;Idee.refreshHistory();syncSettings();drawPersonal();updateHighlights();say("Chemin synchronisé avec l’atelier.");}catch{}
});
window.addEventListener("pagehide",()=>{if(board)stopPlayback();});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&board)stopPlayback();});
function loadBoard() {
  const requested = location.hash.slice(1);
  const next = boards.find(p => p.id===requested) || boards[0];
  if (board === next) return;
  if (board) stopPlayback();
  board = next;
  nodes = new Map(board.nodes.map(node => [node.id,node]));
  selected=null; traced=false; zoomIndex=0; exampleIndex=0;
  const number = String(boards.indexOf(board)+1).padStart(2,"0");
  document.title = board.title+" · Atlas harmonique";
  $("plate-number").textContent = "Planche "+number+" / "+String(boards.length).padStart(2,"0");
  $("board-title").textContent = board.title;
  $("intro-text").textContent = board.intro;
  $("figure-label").textContent = "FIG. "+number+" · "+board.source;
  $("example-kind").textContent = board.id==="roue" ? "Parcours de la vidéo" : "Parcours proposé";
  $("guide").textContent = board.guide;
  $("reconstruction").textContent = board.ref+" · "+board.note;
  $("legend").replaceChildren();
  for (const [family,[label]] of Object.entries(families)) {
    if (!board.nodes.some(n => n.family===family)) continue;
    const item=html("span"); item.append(html("i",family),label); $("legend").append(item);
  }
  for (const link of $("board-list").children) {
    if (link.hash==="#"+board.id) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  drawDiagram(); updateLabels(); updateHighlights(); fitDiagram(true);
}
boards.forEach((p,i) => {
  const link = html("a","board-link");
  link.href="#"+p.id;
  link.append(html("span","index",String(i+1).padStart(2,"0")),html("span","",p.short),html("span","go","↗"));
  link.addEventListener("click", () => { if (window.matchMedia("(max-width:820px)").matches) window.scrollTo(0,0); });
  $("board-list").append(link);
});
$("english").onclick = () => { french=false; updateLabels(); };
$("french").onclick = () => { french=true; updateLabels(); };
$("zoom-in").onclick = () => { zoomIndex++; fitDiagram(); };
$("zoom-out").onclick = () => { zoomIndex--; fitDiagram(); };
$("listen").onclick = ()=>listen("example");
$("next-example").onclick = () => {
  stopPlayback();
  exampleIndex = (exampleIndex+1) % board.examples.length;
  selected = null; traced = true;
  updateSequence(); updateHighlights(); showInspector();
};
$("trace").onclick = () => {
  stopPlayback(); selected=null; traced=!traced;
  showInspector(); updateHighlights();
};
$("clear").onclick = () => { selected=null; updateHighlights(); showInspector(); };
window.addEventListener("resize", () => fitDiagram());
window.addEventListener("hashchange",loadBoard);
loadBoard();
Idee.links(project);
