import { KEYS, parseChord, palette } from './harmony.mjs';
import { uid, newSong, group, sectionLength, songLength, quickGroups, validateSong, meters } from './model.mjs';
import { icon } from './icons.mjs';

export function esc(value) {return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
export function makeDialogs(api) {
  const modal=document.getElementById('modal');
  const content=document.getElementById('modal-inner');
  let submit=null, click=null, formState=null;
  const close=()=>modal.close();
  const field=(id,label,control)=>`<label for="${id}">${label}${control}</label>`;
  const textInput=(id,value='',attrs='')=>`<input id="${id}" value="${esc(value)}" ${attrs}>`;
  const option=(value,label,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`;
  const btn=(id,label,cls='')=>`<button type="button" class="${cls}" data-dialog="${id}">${label}</button>`;
  const get=id=>document.getElementById(id);
  const state=()=>api.current();
  function chordPad(inputId, append) {
    const pad=document.getElementById('chord-pad');
    let sevenths=false;
    function draw() {
      pad.innerHTML='<div class="pad-heading"><span>Accords de la tonalité</span><div class="chooser">'+
        ['Triades','Septièmes'].map((name,i)=>'<button type="button" data-quality="'+i+'" aria-pressed="'+(Boolean(i)===sevenths)+'">'+name+'</button>').join('')+
        '</div></div><div class="button-row">'+palette(state().song.key,sevenths).map(s=>'<button type="button" data-symbol="'+esc(s)+'">'+esc(s.replaceAll('b','♭').replaceAll('#','♯'))+'</button>').join('')+'</div>';
    }
    draw();
    pad.onclick=e=>{
      const b=e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-quality')) {sevenths=b.dataset.quality==='1';draw();return;}
      const input=get(inputId);
      const before=append?input.value.trim().replace(/\|\s*$/,'').trim():'';
      input.value=(before?before+' | ':'')+b.dataset.symbol;
    };
  }
  function show(title,html,saveText,onSubmit,onClick,extra='') {
    submit=onSubmit;click=onClick;
    content.innerHTML=`<div class="dialog-heading"><h2 id="modal-title">${esc(title)}</h2>${btn('close',icon('close')+'<span class="sr">Fermer</span>','icon subtle')}</div><form id="edit-form"><div class="form-fields">${html}</div><p id="dialog-error" class="error" role="alert"></p>${saveText?`<div class="modal-actions">${extra}${btn('close','Annuler')}<button class="primary" type="submit">${esc(saveText)}</button></div>`:extra}</form>`;
    modal.setAttribute('aria-labelledby','modal-title');
    if (!modal.open) modal.showModal();
    modal.scrollTop=0;
  }
  function error(message) {get('dialog-error').textContent=message;}
  function change(fn) {api.editResult(fn); close();}
  modal.addEventListener('submit',e=>{e.preventDefault();try{submit?.();}catch(ex){error(ex.message);}});
  modal.addEventListener('click',e=>{
    if(e.target===modal) return close();
    const button=e.target.closest('button[data-dialog]');
    if (!button) return;
    if (button.dataset.dialog==='close') return close();
    try {click?.(button.dataset.dialog,button);} catch(ex) {error(ex.message);}
  });
  function songEditor(fresh=false) {
    const song=fresh?newSong(''):state().song;
    show(fresh?'Nouveau morceau':'Modifier le morceau',
      field('title','Titre',textInput('title',song.title,'required maxlength="100" placeholder="Titre du morceau"'))+
      field('key','Tonalité et armure',`<select id="key">${KEYS.map(k=>option(k.id,`${k.label} · ${k.signature}`,song.key)).join('')}</select>`)+
      `<div class="fields-inline">${field('meter','Mesure',`<select id="meter">${meters.map(m=>option(m,m,song.meter)).join('')}</select>`)}${field('bpm','Tempo (♩ / min)',textInput('bpm',song.bpm,'type="number" min="30" max="300" required'))}</div>`+
      (fresh?'':'<p class="hint">La tonalité sert à analyser la grille. Les accords saisis gardent leur hauteur.</p>'),
      fresh?'Créer le morceau':'Enregistrer',()=>{
        const title=get('title').value.trim();
        if (!title) throw Error('Donne un titre au morceau.');
        const values={title,key:get('key').value,meter:get('meter').value,bpm:Number(get('bpm').value)};
        if (fresh) {Object.assign(song,values);api.chooseSong(song);close();}
        else change(()=>Object.assign(song,values));
      });
  }
  function library() {
    const {song,books}=state();
    const rows=[...books.values()].map(s=>`<button class="library-item" type="button" data-dialog="pick" data-id="${s.id}"><span>${esc(s.title)}<small>${esc(KEYS.find(k=>k.id===s.key).label)} · ${s.meter} · ${songLength(s)} mes.</small></span>${s.id===song.id?icon('check'):''}</button>`).join('');
    show('Mes morceaux',`<div>${rows}</div><div class="button-row">${btn('new',icon('plus')+' Nouveau morceau','primary')}${btn('export','Exporter ce morceau')}${btn('import','Importer un morceau')}</div><input type="file" accept=".json,application/json" id="import-file" hidden><p class="hint">Tes morceaux sont enregistrés dans ce navigateur. Un fichier exporté te permet de les retrouver sur un autre appareil.</p>`,'',null,(id,el)=>{
      if(id==='new') return songEditor(true);
      if(id==='pick') {api.chooseSong(books.get(el.dataset.id));close();return;}
      if(id==='export') {
        const blob=new Blob([JSON.stringify({format:'grille-de-jazz',version:1,song},null,2)],{type:'application/json'});
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);link.download=(song.title.replace(/[\\/:*?"<>|]+/g,'-')||'morceau')+'.json';
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000);return;
      }
      if(id==='import') get('import-file').click();
    });
    get('import-file').onchange=async e=>{
      try {
        const file=e.target.files[0];if(!file)return;
        if(file.size>5000000) throw Error('Le fichier dépasse 5 Mo.');
        const doc=JSON.parse(await file.text());
        if (doc.format!=='grille-de-jazz'||doc.version!==1||!validateSong(doc.song)) throw Error('Choisis un export de morceau Grille de jazz valide.');
        const s=doc.song;
        if (books.has(s.id)) {s.id=uid();s.title=(s.title.slice(0,89)+' (importé)');}
        api.chooseSong(s);close();api.notice('Morceau importé.');
      }catch(ex){error(ex instanceof SyntaxError?'Ce fichier ne contient pas un morceau JSON valide.':ex.message);}
      finally{e.target.value='';}
    };
  }
  function settings() {
    const s=state().settings;
    const standalone=matchMedia('(display-mode:standalone)').matches;
    show('Réglages',field('instrument','Instrument',`<select id="instrument">${option('piano','Piano',s.instrument)}${option('guitar','Guitare · accordage standard',s.instrument)}</select>`)+
      '<p class="hint">Ce choix s’applique à tous tes morceaux sur cet appareil.</p>'+
      (standalone?'':`<div><h3>Installer sur Android</h3>${api.canInstall()?btn('install','Installer Grille de jazz'):'<p class="hint">Dans le menu de Chrome, choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>'}</div>`),
      'Enregistrer',()=>{api.preferences(get('instrument').value);close();},id=>{if(id==='install')api.install().catch(()=>error('Ouvre le menu du navigateur pour installer l’application.'));});
  }
  function nextName(sections) {
    let n=0,label;
    do {label=String.fromCharCode(65+n%26)+(n>=26?String(Math.floor(n/26)+1):'');n++;}while(sections.some(s=>s.name===label));
    return label;
  }
  function sectionEditor(fresh) {
    const {song,section}=state();
    const name=fresh?nextName(song.sections):section.name;
    show(fresh?'Ajouter une section':'Modifier la section',field('section-name','Nom de la section',textInput('section-name',name,'required maxlength="24"'))+
      (fresh?'<p class="hint">La nouvelle section sera ajoutée une fois à la fin de la forme.</p>':''),
      fresh?'Ajouter':'Enregistrer',()=>{
        const name=get('section-name').value.trim();
        if(!name||song.sections.some(s=>(fresh||s!==section)&&s.name.toLowerCase()===name.toLowerCase()))throw Error('Choisis un nom de section unique.');
        change(()=>{
          if(fresh){const s={id:uid(),name,groups:[]};song.sections.push(s);song.form.push({section:s.id,count:1});api.chooseSection(s.id);}
          else section.name=name;
        });
      },id=>{if(id==='delete')show('Retirer la section '+section.name+' ?',`<p>Ses ${sectionLength(section)} mesures et ses passages seront retirés du morceau.</p>`,'Retirer la section',()=>change(()=>{
        song.sections=song.sections.filter(s=>s!==section);song.form=song.form.filter(slot=>slot.section!==section.id);
        if(!song.form.length)song.form.push({section:song.sections[0].id,count:1});
        api.chooseSection(song.sections[0].id);
      }));},!fresh&&song.sections.length>1?btn('delete','Retirer la section'):'');
  }
  function barEditor(edit) {
    const {section,selected,measureNo}=state();
    const g=edit?section.groups.find(x=>x.chords.some(c=>c.id===selected?.id)):null;
    const entries=section.groups.filter(x=>x!==g);
    const idx=g?section.groups.indexOf(g):entries.length;
    const location=entries.map((x,i)=>option(String(i),'Avant '+x.chords.map(c=>c.symbol).join(' / ')+' · groupe '+(i+1),String(idx))).join('')+option(String(entries.length),'Fin de la section',String(idx));
    show(g?`Modifier la mesure ${measureNo}`:'Ajouter une mesure',
      field('symbols','Accord(s)',textInput('symbols',g?.chords.map(c=>c.symbol).join(' ')||'','required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Ex. Dm7 ou Dm7 G7"'))+
      '<div id="chord-pad" class="chord-pad"></div>'+
      '<p class="hint">Un accord peut durer plusieurs mesures. Pour partager une mesure, sépare deux à quatre accords par des espaces.</p>'+
      `<div class="fields-inline">${field('duration','Durée en mesures',textInput('duration',g?.bars||1,'type="number" min="1" max="64" required'))}${field('location','Emplacement',`<select id="location">${location}</select>`)}</div>`,
      g?'Enregistrer':'Ajouter',()=>{
        const input=get('symbols').value.trim();
        const symbols=input.split(/\s+/).map(s=>{const c=parseChord(s);if(!c)throw Error('Accord « '+s+' » inconnu. Exemples admis : Ré, Am7, G7♭9, C/E.');return c.symbol;});
        const bars=Number(get('duration').value);
        if(symbols.length>4 || (symbols.length>1&&bars!==1))throw Error('Pour partager une mesure, saisis deux à quatre accords et une durée de 1.');
        const at=Number(get('location').value);
        change(()=>{
          const updated=group(symbols,bars);
          if(g){updated.id=g.id;updated.chords=updated.chords.map((c,i)=>c.symbol===g.chords[i]?.symbol?g.chords[i]:c);}
          section.groups=[...entries.slice(0,at),updated,...entries.slice(at)];
          api.selectChord(updated.chords[0].id,1+entries.slice(0,at).reduce((n,x)=>n+x.bars,0));
        });
      },id=>{if(id==='delete')show('Retirer cette mesure ?',`<p>Retirer ${esc(g.chords.map(c=>c.symbol).join(' / '))} (${g.bars} mes.) de la section ${esc(section.name)} ?</p>`,'Retirer',()=>change(()=>{section.groups=entries;}));},g?btn('delete','Retirer'):'');
    chordPad('symbols',false);
  }
  function quick() {
    const {section}=state();
    show('Saisie rapide',field('quick-text','Ajouter à la section '+esc(section.name),'<textarea id="quick-text" required spellcheck="false" autocapitalize="off" placeholder="Cmaj7 ×2 | Am7 | Dm7 G7 | Cmaj7"></textarea>')+
      '<div id="chord-pad" class="chord-pad"></div><p class="hint">Touche un accord pour ajouter une mesure. Au clavier, sépare les mesures avec une barre verticale ou un retour à la ligne. Un espace partage une mesure. « ×2 » tient un accord deux mesures.</p>','Ajouter à la grille',()=>{
        const groups=quickGroups(get('quick-text').value),start=sectionLength(section)+1;
        change(()=>{section.groups.push(...groups);api.selectChord(groups[0].chords[0].id,start);});
      });
    chordPad('quick-text',true);
  }
  function formEditor(fresh=true) {
    const {song}=state();
    if(fresh)formState=song.form.map(slot=>({...slot}));
    const capture=()=>{formState.forEach((s,i)=>{s.section=get('fs'+i).value;s.count=Number(get('fc'+i).value);});};
    const rows=formState.map((slot,i)=>`<div class="slot"><select aria-label="Section du passage ${i+1}" id="fs${i}">${song.sections.map(s=>option(s.id,s.name,slot.section)).join('')}</select><input id="fc${i}" aria-label="Nombre de répétitions du passage ${i+1}" type="number" value="${slot.count}" min="1" max="32" required>`+
      [['up','Avancer ce passage',i===0],['down','Reculer ce passage',i===formState.length-1],['trash','Retirer ce passage',formState.length===1]].map(([act,label,disabled])=>`<button type="button" data-dialog="${act}" data-i="${i}" aria-label="${label}" ${disabled?'disabled':''}>${icon(act)}</button>`).join('')+'</div>').join('');
    show('Forme du morceau',`<p class="hint">Choisis les sections dans l’ordre de jeu et le nombre de passages pour chacune.</p><div>${rows}</div><div>${btn('add',icon('plus')+' Ajouter un passage')}</div>`,
      'Enregistrer la forme',()=>{capture();change(()=>{song.form=formState;});},(id,el)=>{
        capture();const i=Number(el.dataset.i);
        if(id==='up')[formState[i-1],formState[i]]=[formState[i],formState[i-1]];
        if(id==='down')[formState[i+1],formState[i]]=[formState[i],formState[i+1]];
        if(id==='trash')formState.splice(i,1);
        if(id==='add')formState.push({section:song.sections[0].id,count:1});
        formEditor(false);
      });
  }
  function sources() {
    show('Méthodes et sources',`<div class="source-list">
      <div><h3>1 · Familles harmoniques</h3><p>En do majeur, Cmaj7 et Am7 ont trois notes communes. Am7 peut prolonger la tonique et rend souvent une fin de phrase moins conclusive.</p><a href="https://online.berklee.edu/takenote/reharmonization-simple-substitution/" target="_blank" rel="noopener">Randy Felts · Reharmonization Techniques</a></div>
      <div><h3>2 · Emprunts et dominantes</h3><p>Dans Dm7 – G7 – C, Dm7 peut devenir Dm7♭5, emprunt à do mineur. D7 est une autre possibilité : son fa♯ attire l’oreille vers sol.</p></div>
      <div><h3>3 · Substitution tritonique</h3><p>Devant C, D♭7 peut remplacer G7. Le fa et le si (écrit do♭ dans D♭7) échangent leurs rôles de tierce et de septième. La basse descend de ré♭ à do.</p><a href="https://viva.pressbooks.pub/openmusictheorycopy/chapter/substitutions/" target="_blank" rel="noopener">Megan Lavengood · Substitutions, Open Music Theory</a></div>
      <div><h3>Vérifier avec la mélodie</h3><p>Le moteur analyse les accords. Chante la note tenue sur chaque remplacement : un la sur Dm7 devient une friction contre le la♭ de Dm7♭5. En fin de section, une proposition liée à la résolution doit convenir à chacun des passages écrits.</p><a href="https://college.berklee.edu/bt/131/reharmonizing.html" target="_blank" rel="noopener">Paul Schmeling · Reharmonization with Constant Structure Chords</a></div></div>`,'');
  }
  return {open(id){
    if(id==='library')return library();
    if(id==='song')return songEditor();
    if(id==='settings')return settings();
    if(id==='new-section'||id==='section')return sectionEditor(id==='new-section');
    if(id==='add'||id==='edit-bar')return barEditor(id==='edit-bar');
    if(id==='quick')return quick();
    if(id==='form')return formEditor();
    if(id==='sources')return sources();
  }};
}
