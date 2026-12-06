import { KEYS, parseChord } from './harmony.mjs';
import { getVoicings, renderDiagram, playVoicing, stopVoicing } from './instruments.mjs';
import { demo, barsOf, songLength, validateSong, performance, candidates } from './model.mjs';
import { icon } from './icons.mjs';
import { makeDialogs, esc } from './dialogs.mjs';

const $ = id => document.getElementById(id);

const storePrefix = 'cpasgrave.grille-jazz.v1.';
const books = new Map();
let storageOK = true;
let settings = {instrument:'piano', level:3};
let activeId = '';
try {
  const savedPrefs = JSON.parse(localStorage.getItem(storePrefix + 'prefs') || '{}');
  if (savedPrefs.instrument === 'guitar') settings.instrument = 'guitar';
  if ([1,2,3].includes(savedPrefs.level)) settings.level = savedPrefs.level;
  activeId = localStorage.getItem(storePrefix + 'active');
  for (const key of Object.keys(localStorage).filter(k => k.startsWith(storePrefix + 'song.'))) {
    try {const s = JSON.parse(localStorage.getItem(key)); if (validateSong(s)) books.set(s.id, s);} catch {}
  }
} catch { storageOK = false; }
let song = books.get(activeId) || books.values().next().value || demo();
let sectionId = song.sections[0].id, selectedId, measureNo = 1, useSubs = true, position = 0;
let preview = null, player = null, lastSuggestions = [], toastTimer;
const mobile = matchMedia('(max-width:780px)');
const section = () => song.sections.find(s => s.id === sectionId) || song.sections[0];
const selected = () => section().groups.flatMap(g => g.chords).find(c => c.id === selectedId);
const keyName = id => KEYS.find(k=>k.id===id);
const plural = n => `${n} mesure${n > 1 ? 's' : ''}`;
const instrumentLabel = () => settings.instrument === 'guitar' ? 'Guitare' : 'Piano';

function saveValue(key, value) {
  try {localStorage.setItem(storePrefix + key, value);} catch {storageOK=false;}
  $('saved').textContent = storageOK ? 'Sauvegarde sur cet appareil' : 'Stockage indisponible · exporte ton morceau';
}
function saveSong() {
  books.set(song.id, song);
  saveValue('song.' + song.id, JSON.stringify(song));
  saveValue('active', song.id);
}
function savePrefs() { saveValue('prefs', JSON.stringify(settings)); }
function notice(message) {
  const node=$('toast');
  node.textContent=message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>node.classList.remove('show'),2600);
}
function chooseSection(id) {
  sectionId=id; selectedId=section().groups[0]?.chords[0]?.id; measureNo=1; position=0; preview=null;
}
function chooseSong(next) {
  stop(); song=next; chooseSection(song.sections[0].id); useSubs=true; saveSong(); render();
}
function selectChord(id, number) {
  selectedId=id; measureNo=number; preview=null; position=0;
}
function displaySymbol(symbol) {
  const c=parseChord(symbol);
  return c ? `${esc(c.rootName)}<sup>${esc(c.quality.replaceAll('b','♭').replaceAll('#','♯'))}</sup>${c.bassName ? '<small>/'+esc(c.bassName)+'</small>' : ''}` : '';
}
function resolveSelection() {
  const bars=barsOf(section());
  if (!selected()) selectChord(bars[0]?.group.chords[0]?.id,1);
  if (!bars[measureNo-1]?.group.chords.some(c=>c.id===selectedId)) measureNo=bars.find(b=>b.group.chords.some(c=>c.id===selectedId))?.number || 1;
}
function effective(c) {return (useSubs && c?.sub) || c?.symbol;}
function currentChord() {return parseChord(preview?.symbol || effective(selected()));}
function voices(chord) {return chord ? getVoicings(chord, settings.instrument) : [];}
function renderTransport() {
  $('transport').innerHTML = icon(player?'stop':'play')+(player?'Arrêter':'Lire la grille');
  $('transport').disabled=!songLength(song);
}
function render() {
  resolveSelection();
  const sec=section(), bars=barsOf(sec), c=selected(), key=keyName(song.key);
  $('song-title').textContent=song.title;
  document.title=song.title+' · Grille de jazz';
  $('metadata').innerHTML=`<span>${icon('tune')}${esc(key.label)} · ${esc(key.signature.toLocaleLowerCase('fr'))}</span><span>${icon('grid')}${song.meter}</span><span>${icon('clock')}♩ = ${song.bpm}</span>`;
  renderTransport();
  $('form-chips').innerHTML=song.form.map(slot=>{
    const ref=song.sections.find(s=>s.id===slot.section);
    return `<button class="form-chip" data-act="goto" data-id="${ref.id}" aria-label="Ouvrir la section ${esc(ref.name)}">${esc(ref.name)}${slot.count>1?`<small>×${slot.count}</small>`:''}</button>`;
  }).join('<b class="form-sep" aria-hidden="true"></b>');
  $('sections').innerHTML=song.sections.map(s=>`<button data-act="goto" data-id="${s.id}" class="${s.id===sec.id?'active':''}" aria-current="${s.id===sec.id}">${esc(s.name)}</button>`).join('')+`<button data-act="new-section" class="new" aria-label="Ajouter une section">${icon('plus')}</button>`;
  $('measures').innerHTML=bars.map(({group:g,number,repeat})=>{
    const picked=measureNo===number && g.chords.some(ch=>ch.id===selectedId);
    return `<div class="measure ${picked?'selected':''} ${g.chords.length>1?'multi':''} ${g.chords.some(ch=>ch.sub)?'has-sub':''}" data-bar="${number}"><span class="measure-num">${String(number).padStart(2,'0')}${g.chords.some(ch=>ch.sub)?' · ✦':''}</span>`+g.chords.map(ch=>{
      const sym=effective(ch);
      return `<button data-act="select" data-id="${ch.id}" data-number="${number}" class="${picked&&ch.id===selectedId&&g.chords.length>1?'active-note':''}" aria-label="Mesure ${number}, ${esc(sym)}${repeat?', tenu':''}" aria-current="${picked&&ch.id===selectedId}"><span class="chord-name">${repeat?'𝄎':displaySymbol(sym)}</span></button>`;
    }).join('')+'</div>';
  }).join('')||'<p class="empty">Ajoute le premier accord de cette section.</p>';
  $('bar-count').textContent=plural(bars.length);
  const changed=song.sections.some(s=>s.groups.some(g=>g.chords.some(ch=>ch.sub)));
  $('version').innerHTML=changed?`<div class="compare"><button data-act="original" aria-pressed="${!useSubs}">Grille d’origine</button><button data-act="arranged" aria-pressed="${useSubs}">Avec substitutions</button></div>`:'';
  $('level').innerHTML=['1 · Familles','2 · Emprunts et dominantes','3 · Jusqu’au triton'].map((l,i)=>`<option value="${i+1}" ${settings.level===i+1?'selected':''}>${l}</option>`).join('');
  $('sub-context').textContent=c?`Section ${sec.name} · mesure ${measureNo} · ${c.symbol}`:'Choisis un accord dans la grille.';
  lastSuggestions=c?candidates(song,sec,c,settings.level):[];
  $('suggestions').innerHTML=(c?.sub?`<div class="button-row"><span class="small">Retenu : <b>${esc(c.sub)}</b></span><button data-act="restore" class="quiet">${icon('undo')} Rétablir ${esc(c.symbol)}</button></div>`:'')+lastSuggestions.map((s,i)=>`<article class="sub-card"><div class="sub-symbol">${displaySymbol(s.symbol)}</div><div><h3>${esc(s.title)}</h3><p>${esc(s.reason)}</p></div><button data-act="try" data-index="${i}">${s.symbol===c?.sub?'Revoir':'Essayer'}</button></article>`).join('')+(c&&!lastSuggestions.length?'<p class="empty">Aucune substitution proposée à ce niveau pour cet accord dans cette forme.</p>':'');
  renderInspector();
  highlight();
}
function renderInspector() {
  const chord=currentChord(), list=voices(chord);
  position=Math.min(Math.max(0,position), Math.max(0,list.length-1));
  const v=list[position], c=selected();
  const heading=preview?'À l’essai':`Mesure ${measureNo} · section ${section().name}`;
  const nl={C:'Do',D:'Ré',E:'Mi',F:'Fa',G:'Sol',A:'La',B:'Si'};
  const notes=chord?.notes.map(n=>n.replace(/^[A-G]/,l=>nl[l])).join(' · ');
  const actions=`<div class="instrument-controls"><button class="listen" data-act="hear" ${v?'':'disabled'}>${icon('speaker')} Écouter</button>${preview?`<button data-act="hear-base">Écouter ${esc(c.symbol)}</button>`:`<button data-act="edit-bar">${icon('edit')} Modifier</button>`}</div>`+(preview?`<p class="hint preview-hint">Essaie ${esc(preview.symbol)} avec la mélodie à la place de ${esc(c.symbol)}.</p><div class="button-row"><button class="primary" data-act="apply">${icon('check')} Retenir ${esc(preview.symbol)}</button><button data-act="cancel-preview">Annuler</button></div>`:'');
  const html=`<section class="instrument" aria-label="Accord à l’instrument"><div class="instrument-cover"><div class="instrument-head"><span>${icon(settings.instrument==='guitar'?'guitar':'piano')}${instrumentLabel()}</span><button data-act="settings" aria-label="Changer d’instrument">${icon('settings')}</button></div><div class="inspect-chord">${chord?displaySymbol(chord.symbol):'—'}</div><div class="instrument-notes">${esc(notes||'Choisis un accord')}</div></div><div class="instrument-body">`+
    (chord?`<div class="eyebrow">${esc(heading)}</div>${v?`<div class="diagram">${renderDiagram(chord,settings.instrument,v)}</div><div class="voicing-nav"><button class="icon" data-act="prev" aria-label="Position précédente" ${list.length<2?'disabled':''}>${icon('prev')}</button><span><b>${esc(v.label)}</b><br><span class="small">${position+1} / ${list.length}</span></span><button class="icon" data-act="next" aria-label="Position suivante" ${list.length<2?'disabled':''}>${icon('next')}</button></div><p class="hint voicing-desc">${esc(v.description)}</p>`:'<p class="empty">Aucun doigté disponible pour cette basse et cet accord.</p>'}
${actions}`:'<p class="empty">Le diagramme s’affichera ici quand tu ajouteras un accord.</p>')+
    `<button class="mobile-only context-link" data-act="to-subs">Voir les substitutions</button><button class="mobile-only context-link" data-act="close-sheet">Revenir à la grille</button></div></section>`;
  $('inspector-host').innerHTML=mobile.matches?'':html;
  $('sheet-content').innerHTML=mobile.matches?html:'';
}
function openSheet() { if (mobile.matches && !$('instrument-sheet').open) $('instrument-sheet').showModal(); }
function closeSheet() { if ($('instrument-sheet').open) $('instrument-sheet').close(); }
function highlight() {
  document.querySelectorAll('.playing').forEach(el=>el.classList.remove('playing'));
  const step=player?.step;
  if (step && sectionId===step.section) document.querySelector(`[data-bar="${step.number}"]`)?.classList.add('playing');
}
function stop() {
  if (player) clearTimeout(player.timer);
  player=null;
  stopVoicing(); renderTransport(); highlight();
}
async function audition(chord, idx=0) {
  const v=voices(chord)[idx];
  if (!v) {notice('Aucune position disponible.');return false;}
  try {if (await playVoicing(v,settings.instrument)) return true;} catch {}
  notice('Le son est indisponible dans ce navigateur.');
  return false;
}
function play() {
  if (player) {stop();return;}
  if (!songLength(song)) return;
  preview=null; position=0;
  const session={sequence:performance(song,useSubs),timer:0,step:null};
  player=session;
  const [num,den]=song.meter.split('/').map(Number);
  const duration=60000/song.bpm*num*4/den;
  async function advance() {
    if (player!==session) return;
    const {value:step,done}=session.sequence.next();
    if (done) {stop();return;}
    session.step=step;
    sectionId=step.section;selectChord(step.id,step.number);
    render();
    const sounded=await audition(parseChord(step.symbol));
    if (player!==session) return;
    if (!sounded) {stop();return;}
    session.timer=setTimeout(advance,duration*step.fraction);
  }
  advance();
}
function editResult(callback) {
  stop();callback();preview=null;position=0;saveSong();render();
}
const dialogs=makeDialogs({
  current:()=>({song,section:section(),selected:selected(),settings,books,measureNo}),
  chooseSong, editResult, chooseSection, selectChord, notice,
  preferences:(instrument)=>{settings.instrument=instrument;savePrefs();position=0;render();},
  install:async()=> {
    if (!installPrompt) return false;
    const prompt=installPrompt;installPrompt=null;
    await prompt.prompt();await prompt.userChoice;return true;
  },
  canInstall:()=>Boolean(installPrompt)
});
let installPrompt=null;
window.addEventListener('beforeinstallprompt', e=>{e.preventDefault();installPrompt=e;});
window.addEventListener('appinstalled',()=>{installPrompt=null;notice('Grille de jazz est installée.');});
$('level').onchange=e=>{settings.level=Number(e.target.value);savePrefs();preview=null;render();};
document.addEventListener('click', e=>{
  const button=e.target.closest('button[data-act]');
  if (!button || button.closest('#modal')) return;
  const act=button.dataset.act;
  if (act==='play') return play();
  if (act!=='close-sheet' && player) stop();
  switch(act) {
    case 'goto':chooseSection(button.dataset.id);render();break;
    case 'select':selectChord(button.dataset.id,Number(button.dataset.number));render();openSheet();break;
    case 'prev':case 'next':{
      const n=voices(currentChord()).length;
      if (n) position=(position+(act==='next'?1:-1)+n)%n;renderInspector();break;
    }
    case 'hear':audition(currentChord(),position);break;
    case 'hear-base':audition(parseChord(selected()?.symbol));break;
    case 'original':case 'arranged':useSubs=act==='arranged';preview=null;position=0;render();break;
    case 'try':preview=lastSuggestions[Number(button.dataset.index)];position=0;renderInspector();audition(currentChord());openSheet();break;
    case 'apply':
      if (preview && selected()) {
        editResult(()=>{selected().sub=preview.symbol;useSubs=true;});
        closeSheet();notice('Substitution retenue. La grille d’origine est conservée.');
      } break;
    case 'restore':editResult(()=>{selected().sub=null;});break;
    case 'cancel-preview':preview=null;position=0;renderInspector();break;
    case 'close-sheet':closeSheet();break;
    case 'to-subs':closeSheet();$('sub-title').scrollIntoView({block:'start'}); break;
    case 'library':case 'settings':case 'song':case 'quick':case 'form':case 'new-section':case 'section':case 'add':case 'edit-bar':case 'sources':
      closeSheet();dialogs.open(act);break;
  }
});
$('instrument-sheet').addEventListener('click',e=>{if(e.target===$('instrument-sheet'))closeSheet();});
mobile.addEventListener('change',()=>{closeSheet();renderInspector();});
document.addEventListener('visibilitychange',()=>{if(document.hidden && player) stop();});
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
chooseSection(sectionId);
saveSong();
render();
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js').catch(()=>{notice('Le mode hors connexion est indisponible.');});
