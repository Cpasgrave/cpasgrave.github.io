/* Écoute, arrangement et MIDI utilisent les mêmes gestes et la même horloge musicale. */
"use strict";
const AtelierSon = (() => {
  let ctx,noise,runBus,preview,timer,animation,generation=0,mode=null;
  const waves={}, live=new WeakMap();
  // Spectre, attaque, décroissance, maintien, filtre initial et final, durée naturelle.
  const colors={
    piano:[[1,.46,.29,.16,.10,.07],.008,.65,.36,4000,950,3.8],
    guitar:[[1,.53,.13,.08,.28,.08,.05,.03],.004,.23,.19,2900,510,1.65],
    organ:[[1,.65,.42,.52,0,.16,0,.17],.024,.12,.91,6300,6200,0],
    vibes:[[1,0,0,.60,0,0,0,0,.12],.006,.45,.46,7800,2800,3],
    strings:[[1,.51,.34,.25,.20,.16,.14,.12,.11,.10,.09,.08],.14,.27,.85,950,2350,0]
  };
  async function ready(){
    if(!ctx){
      ctx=new AudioContext(); noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.18),ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
      for(const [id,[harmonics]] of Object.entries(colors))
        waves[id]=ctx.createPeriodicWave(new Float32Array(harmonics.length+1),Float32Array.from([0,...harmonics]));
    }
    if(ctx.state!=="running") await ctx.resume();
  }
  function channel(level){
    const out=ctx.createGain();out.gain.value=level;out.connect(ctx.destination);live.set(out,new Set());return out;
  }
  function fade(out){
    if(!out)return;
    out.gain.setTargetAtTime(.0001,ctx.currentTime,.009);
    for(const src of live.get(out)||[]) try{src.stop(ctx.currentTime+.065);}catch{}
    setTimeout(()=>out.disconnect(),90);
  }
  function note(e,t,seconds,out,instrument){
    const env=ctx.createGain(), tone=e.track==="chords",hat=e.track==="circle",kick=e.track==="a";
    const level=(tone?.105:hat?.09:.21)*e.vel/100;
    const filter=ctx.createBiquadFilter();let src,end;
    env.connect(out);filter.connect(env);
    env.gain.setValueAtTime(.0001,t);
    if(tone){
      const [,atk,dec,sustain,bright,dark,cap]=colors[instrument];
      const hold=Math.max(.008,Math.min(e.len*seconds,cap||Infinity)),attack=Math.min(hold*.5,atk);
      end=t+hold+Math.min(.09,hold*.35);
      src=ctx.createOscillator();src.setPeriodicWave(waves[instrument]);
      src.frequency.value=440*2**((e.n-69)/12);
      filter.type="lowpass";filter.Q.value=.55;filter.frequency.setValueAtTime(bright,t);
      filter.frequency.exponentialRampToValueAtTime(dark,t+Math.min(.30,hold));
      env.gain.exponentialRampToValueAtTime(level,t+attack);
      env.gain.exponentialRampToValueAtTime(level*sustain,t+Math.min(hold,attack+dec));
      const tail=cap?Math.max(.008,level*sustain*Math.exp(-hold/(cap*.33))):level*sustain;
      env.gain.exponentialRampToValueAtTime(tail,t+hold);
    }else{
      const len=kick?.14:hat?.065:.085;end=t+len;
      filter.type=hat?"highpass":"lowpass";filter.frequency.value=hat?5700:3500;
      if(hat){src=ctx.createBufferSource();src.buffer=noise;}
      else{src=ctx.createOscillator();src.frequency.setValueAtTime(kick?145:970,t);src.frequency.exponentialRampToValueAtTime(kick?44:615,t+len*.8);}
      env.gain.exponentialRampToValueAtTime(level,t+.006);
    }
    env.gain.exponentialRampToValueAtTime(.0001,end);
    src.connect(filter);const pool=live.get(out);pool.add(src);
    src.onended=()=>{pool.delete(src);src.disconnect();filter.disconnect();env.disconnect();};
    src.start(t);src.stop(end+.009);
  }
  function stop(){
    generation++;mode=null;clearInterval(timer);cancelAnimationFrame(animation);
    fade(runBus);runBus=null;fade(preview);preview=null;
  }
  let auditionId=0;
  async function audition(notes,p){
    const id=++auditionId,gen=generation;await ready();if(id!==auditionId||gen!==generation)return;
    fade(preview);preview=channel(mode?.57:.9);
    for(const e of Musique.gesture(notes,p,0,p.style==="block"?.86:1.05))
      note(e,ctx.currentTime+.014+e.beat,1,preview,p.instrument);
  }
  async function play(getProject,requested,onFrame,once=false,onEnd=()=>{}){
    stop();const id=generation;mode=requested;
    try{await ready();}catch(err){if(id===generation)stop();throw err;}
    if(id!==generation)return;
    runBus=channel(.83);
    let nextStart=ctx.currentTime+.045,seq=0,bar=null,frames=[],finish=Infinity;
    function ahead(){
      if(id!==generation)return;
      const now=ctx.currentTime,horizon=now+.12;
      if(now>=finish){stop();onEnd();return;}
      frames=frames.filter(f=>f.start+f.length>now);
      for(let pass=0;pass<12;pass++){
        if(!bar){
          if(nextStart>horizon||finish<Infinity)break;
          const p=getProject(),count=Math.max(1,p.chords.length);
          if(once&&seq>=count){finish=nextStart;break;}
          const index=seq++%count,{duration,seconds}=Musique.timing(p);
          if(nextStart<now-.12)nextStart=now+.012;
          bar={start:nextStart,length:duration,index,seconds,instrument:p.instrument,
            events:Musique.barEvents(p,Musique.voices(p.chords)[index],requested==="mix"?null:requested),pos:0};
          nextStart+=duration;frames.push(bar);
        }
        while(bar.pos<bar.events.length){
          const e=bar.events[bar.pos],t=bar.start+e.beat*bar.seconds;
          if(t>horizon)break;
          if(t>=now-.06)note(e,Math.max(t,now+.001),bar.seconds,runBus,bar.instrument);
          bar.pos++;
        }
        if(bar.pos<bar.events.length)break;
        bar=null;
      }
    }
    function frame(){
      if(id!==generation)return;
      const now=ctx.currentTime,b=frames.find(f=>f.start<=now&&f.start+f.length>now);
      if(b)onFrame(b.index,(now-b.start)/b.length,b);
      animation=requestAnimationFrame(frame);
    }
    ahead();timer=setInterval(ahead,30);frame();
  }
  return {play,stop,audition,get mode(){return mode;}};
})();

function fichierMidi(project) {
  // 960 ticks par noire. Les évènements de toutes les pistes ont la même origine.
  const ppq=960, bars=Math.max(1,project.chords.length), clock=Musique.timing(project), length=Math.round(ppq*clock.span*bars);
  const text=s=>[...s].map(c=>c.charCodeAt(0));
  const be=(n,bytes)=>Array.from({length:bytes},(_,i)=>(n>>>((bytes-i-1)*8))&255);
  function variable(n) {
    const result=[n&127];
    while((n=Math.floor(n/128))>0) result.unshift((n&127)|128);
    return result;
  }
  function track(name,events) {
    const data=[0,255,3,...variable(name.length),...text(name)];
    let previous=0;
    for(const e of events.sort((a,b)=>a.t-b.t || (a.order||0)-(b.order||0))) {
      data.push(...variable(e.t-previous),...e.bytes); previous=e.t;
    }
    data.push(...variable(length-previous),255,47,0);
    return [...text("MTrk"),...be(data.length,4),...data];
  }
  const tempo=Math.round(clock.seconds*1000000);
  // 9/3 dure douze noires. Le MIDI exige un dénominateur binaire.
  const odd=clock.d===3,sig=odd?[12,4]:[clock.n,clock.d];
  const metaEvents=[{t:0,bytes:[255,81,3,...be(tempo,3)]},
    {t:0,bytes:[255,88,4,sig[0],Math.log2(sig[1]),Math.round(clock.unit*24),8]}];
  if(odd){const msg=text("Signature originale : 9/3");metaEvents.push({t:0,bytes:[255,1,msg.length,...msg]});}
  const meta=track("Tempo",metaEvents);
  const groups={chords:[],circle:[],a:[],b:[]}, voicings=Musique.voices(project.chords);
  for(let i=0;i<bars;i++) for(const e of Musique.barEvents(project,voicings[i]||[],null)) {
    const t=Math.round((clock.span*i+e.beat)*ppq), channel=e.track==="chords"?0:9;
    groups[e.track].push({t,order:1,bytes:[144+channel,e.n,e.vel]},
      {t:Math.min(length,t+Math.round(e.len*ppq)),order:0,bytes:[128+channel,e.n,0]});
  }
  if(groups.chords.length) groups.chords.unshift({t:0,order:-1,bytes:[192,Musique.instruments[project.instrument].gm]});
  const names={chords:"Accords",circle:"Cercle",a:"Poly grave",b:"Poly aigu"};
  const tracks=[meta,...Object.keys(groups).filter(key=>groups[key].length).map(key=>track(names[key],groups[key]))];
  return new Uint8Array([...text("MThd"),0,0,0,6,0,1,...be(tracks.length,2),...be(ppq,2),...tracks.flat()]);
}
