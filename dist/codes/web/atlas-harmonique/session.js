/* Une même idée pour les deux pages. Aucun service distant. */
"use strict";
const Idee=(()=>{
  const key="atlas-harmonique.atelier.v3",oldKey="atlas-harmonique.atelier.v2";
  let stored=true,restored=false,stack=[];
  function read(){
    refreshHistory();
    let p=Musique.initial();
    const url=new URL(location.href),[section,carry]=url.hash.split("~idee=");
    if(carry){
      try{
        p=Musique.validate(JSON.parse(decodeURIComponent(carry)));save(p);restored=true;
        url.hash=section;try{history.replaceState(null,"",url);}catch{location.hash=section;}
        return p;
      }catch{}
    }
    try{const raw=localStorage.getItem(key)||localStorage.getItem(oldKey);
      if(raw){p=Musique.validate(JSON.parse(raw));restored=true;}
    }catch{stored=false;}
    return p;
  }
  function save(p){try{localStorage.setItem(key,JSON.stringify(p));stored=true;}catch{stored=false;}}
  function links(p){
    if(location.protocol!=="file:"&&stored)return;
    for(const link of document.querySelectorAll("a[href]")){
      const u=new URL(link.href);
      if(!/\/(?:index|planches)\.html$/.test(u.pathname)||u.pathname===location.pathname||u.protocol!==location.protocol||u.host!==location.host)continue;
      u.hash=u.hash.split("~idee=")[0]+"~idee="+encodeURIComponent(JSON.stringify(p));link.href=u.href;
    }
  }
  const historyKey=key+".historique";
  function refreshHistory(){try {
    const raw=JSON.parse(localStorage.getItem(historyKey)||"[]");
    stack=Array.isArray(raw)?raw.slice(-48).filter(x=>{
      try{Musique.validate({...Musique.initial(),chords:x.chords,route:x.route});return true;}catch{return false;}
    }):[];
  }catch{}}
  function storeHistory(){try{localStorage.setItem(historyKey,JSON.stringify(stack));}catch{}}
  function remember(p){
    refreshHistory();
    stack.push({chords:[...p.chords],route:[...p.route]});if(stack.length>48)stack.shift();storeHistory();
  }
  function undo(p){refreshHistory();const old=stack.pop();if(old){Object.assign(p,old);storeHistory();}return !!old;}
  return {key,read,save,links,remember,undo,refreshHistory,reset:()=>{stack=[];storeHistory();},get canUndo(){return stack.length>0;},
    get restored(){return restored;},get stored(){return stored;}};
})();

// Les deux pages exposent exactement les mêmes réglages et unités.
const Reglages=(()=>{
  function bind(container,get,onChange){
    const fields=new Map();
    function field(id,title,choices){
      const label=document.createElement("label"),name=document.createElement("span"),el=document.createElement(choices?"select":"input");
      name.textContent=title;el.id="reg-"+id;
      if(choices)for(const [key,value] of choices)el.add(new Option(value,key));
      else{el.type="number";const [min,max]=id==="bpm"?[30,300]:[1,16];el.min=min;el.max=max;el.step=1;}
      label.append(name,el);container.append(label);fields.set(id,el);
      el.onchange=()=>{
        if(!choices && (!el.checkValidity()||!Number.isInteger(el.valueAsNumber))){sync();return;}
        get()[id]=choices?el.value:el.valueAsNumber;
        sync();onChange(id);
      };
    }
    field("meter","Signature",Musique.meters.map(x=>[x,x]));
    field("bpm","Tempo · BPM");
    field("pulse","Unité du tempo",Object.entries(Musique.pulses));
    field("instrument","Instrument",Object.entries(Musique.instruments).map(([k,v])=>[k,v.label]));
    field("style","Jeu",Object.entries(Musique.styles));
    field("trigger","Attaques des accords",Object.entries(Musique.triggers));
    field("attacks","Attaques / mesure");field("arpNotes","Notes / arpège");
    const help=document.createElement("p");help.className="meter-readout";container.append(help);
    function sync(){
      const p=get();for(const [k,el] of fields)el.value=p[k];
      fields.get("attacks").disabled=p.trigger!=="regular";
      fields.get("arpNotes").disabled=p.style==="block";
      const c=Musique.timing(p),names={0.25:"double croche",0.5:"croche",0.75:"croche pointée",1:"noire",1.5:"noire pointée",2:"blanche",3:"blanche pointée"};
      const num=x=>x.toLocaleString("fr-FR",{maximumFractionDigits:2});
      const count=Musique.attackPositions(p).length;
      if(p.trigger!=="regular")fields.get("attacks").value=count;
      if(p.style==="block")fields.get("arpNotes").value="";
      help.textContent="Une mesure : "+num(c.pulses)+" pulsation"+(c.pulses>1?"s":"")+" ("+(names[c.unit]||"tiers de ronde")+") · "+num(c.duration)+" s · "+count+" attaque"+(count>1?"s":"")+" d’accord."
        +(p.meter==="9/3"?" Le MIDI note cette durée en 12/4.":"");
    }
    sync();return sync;
  }
  return {bind};
})();
