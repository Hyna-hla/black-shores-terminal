// Lazy, local script for file:// Electron, Android assets and the standalone build.
let pending;
export function players(scenes) {
 if(window.IslandActors)return Promise.resolve(window.IslandActors);
 if(!pending)pending=new Promise((resolve,reject)=>{
  const el=document.createElement('script');
  el.src=new URL('../actors/actors.js',scenes).href;
  el.onload=()=>window.IslandActors?resolve(window.IslandActors):el.onerror();
  el.onerror=()=>{pending=null;el.remove();reject(Error('未能载入演武素材'));};
  document.head.append(el);
 });
 return pending;
}
export function fitCanvas(el,max=1500) {
 const w=el.clientWidth,h=el.clientHeight;
 if(!w||!h)return;
 const ratio=Math.min(devicePixelRatio||1,2,max/Math.max(w,h));
 const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
 if(el.width!==pw||el.height!==ph){el.width=pw;el.height=ph;}
 const c=el.getContext('2d');
 c.setTransform(pw/w,0,0,ph/h,0,0);
 c.clearRect(0,0,w,h);
 return {c,w,h};
}
// One animated actor in the inventory and in the existing authoritative replay.
export function trialActor(holder,scenes){
 const canvas=document.createElement('canvas');holder.append(canvas);
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 let token=0,actor=null,id,frame,then,duel,started,looping=false,track;
 function dispose(){
  token++;id=null;cancelAnimationFrame(frame);actor?.release();actor=null;
  holder.classList.remove('hasBody');duel=null;
 }
 function pulse(time){
  frame=0;
  if(!actor||document.hidden||!looping)return;
  const fight=duel?.isConnected;
  if(!fight&&!holder.offsetWidth)return;
  const surface=fitCanvas(fight?duel:canvas,890);
  if(surface){
   const {c,w,h}=surface;
   const k=fight&&track?track.k:0;
   const age=k?(time-track.time)*track.rate/1000:(time-started)/1000;
   if(k&&age>=actor.motions[k].duration&&k<4)track=null;
   const size=Math.min(w,h);
   actor.draw(c,k,Math.max(0,age),{x:w*(fight?.415:.5),y:h*(fight?.85:.96),height:size*(fight?.69:.88),effects:!!fight&&!reduced.matches});
  }
  const next=t=>{
   if(!looping||document.hidden)return;
   if(t-then<(fight?8:32)){frame=requestAnimationFrame(next);return;}
   then=t;pulse(t);
  };
  if(fight||!reduced.matches)frame=requestAnimationFrame(next);
 }
 function wake(){
  cancelAnimationFrame(frame);then=performance.now();
  if(looping&&actor)frame=requestAnimationFrame(pulse);
 }
 document.addEventListener('visibilitychange',wake);
 window.addEventListener('resize',wake);
 reduced.addEventListener?.('change',wake);
 return {
  dispose,
  async show(key){
    if(key===id){looping=true;wake();return;}
    dispose();const epoch=token;id=key;looping=true;
    try{
      const api=await players(scenes);
      if(epoch!==token||!api.roster.some(c=>c.id===key))return;
      const body=await api.load(key);
      if(epoch!==token){body.release();return;}
      actor=body;started=performance.now();holder.classList.add('hasBody');
      if(duel)duel.parentNode?.classList.add('hasBody');
      wake();
    }catch{if(epoch===token)dispose();} // portrait fallback for user packs
  },
  pause(val){looping=!val;wake();},
  stage(node){
    duel=null;track=null;
    if(node){duel=document.createElement('canvas');node.append(duel);if(actor)node.classList.add('hasBody');}
    wake();
  },
  // Cue the windup in advance of the host's hit, never changing the saved damage.
  cues(log,ms){
    if(!actor)return [];
    const cues=[];let next=-500;
    for(const e of log){
      if(!e.dealt||e.kind==='反伤')continue;
      const k=e.kind==='普攻'?1:2,span=k===1?425:678;
      const m=actor.motions[k],rate=1000*m.duration/span;
      const t=e.time*ms-m.events[0]*1000/rate;
      if(t<next)continue;
      cues.push({k,rate,t});next=t+span*.85;
    }
    return cues;
  },
  play(k,time,rate=1){track={k,time,rate};}
 };
}
