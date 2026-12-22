import P from './patrol.cjs';
import {icon,renderer} from './patrol-paint.js';

// Never hand the rehearsal a game save, the input journal or the garden API.
// Seeking reconstructs a short, deterministic slice including hit effects.
export function practiceRoom(panel,actor,portrait,build,selected,quiet){
  let choice=selected.k,beat=1,frame=0,playing=!quiet,slow=true,awake=true;
  let deadline=0,raf=0,state,contact=false;
  const $=s=>panel.querySelector(s);
  panel.innerHTML=`<header><h2>六武器试招</h2><button data-pt="back" class="ptClose" aria-label="返回武器库">×</button></header>
  <div class="ptLabRack">${P.arms.map((v,k)=>'<button data-arm="'+k+'">'+icon({k,element:k%4})+v.name+'</button>').join('')}</div>
  <div class="ptLabStage"><canvas aria-label="武器动作演练"></canvas><canvas aria-hidden="true"></canvas><span></span></div>
  <input aria-label="动作帧" type="range" min="0" max="24" value="0">
  <div class="ptLabControls">
    <button data-step="-1" aria-label="上一帧">−1</button><button data-play></button><button data-step="1" aria-label="下一帧">+1</button>
    <button data-speed></button><button data-up></button><button data-beat></button>
  </div><p></p><small>演练使用独立的试用武器，不消耗材料，不结算奖励。</small>`;
  const view=renderer($('canvas'),$('canvas+canvas'),null,actor,portrait);
  const slider=$('input'),label=$('.ptLabStage span');
  const abort=new AbortController();
  function reset(){
    const bag=P.fresh(228);
    const w=P.weapon(bag,choice,choice%4,0,awake?3:0);
    bag.kit=[w.id];
    state=P.create(build,bag);state.hero.x=82;state.hero.y=59;state.hero.started=true;
    state.hits[w.id]=beat-1;
    for(const a of state.enemies){
      a.hp=0;state.p.until[0][a.i]=1000;
    }
    const place=(i,x,y)=>Object.assign(state.enemies[i],{x,y,cd:100,hp:1e30,life:1e30,kind:'c'});
    place(3,130,59);
    if(choice===1||choice===4)place(4,181,51);
    frame=0;contact=false;view.reset();view.size(state);
    view.paint(state,0,quiet,0);
  }
  function paint(next){
    if(next<frame||!state)reset();
    while(frame<next){
      state.cd[state.p.kit[0]]=frame?100:0;
      P.step(state,0);
      contact=false;
      for(const e of state.events){
        if(e.kind==='hit')contact=true;
        view.event(e,quiet);
      }
      state.events.length=0;view.paint(state,1/60,quiet,0);frame++;
    }
    const returning=choice===1&&awake;
    const part=contact?(frame===P.contact?'命中':'折返命中'):frame===0?'站定':
      frame<P.contact?'起手':returning&&frame<P.contact+P.returnTime?'折返':state.active.length?'收招':'回正';
    slider.value=frame;label.textContent='第 '+frame+' 帧 · '+part;
    label.classList.toggle('contact',contact);
  }
  function update(){
    for(const b of panel.querySelectorAll('[data-arm]'))b.setAttribute('aria-pressed',Number(b.dataset.arm)===choice);
    $('[data-play]').textContent=playing?'暂停':'播放';
    $('[data-speed]').textContent=slow?'0.5×':'1×';
    $('[data-up]').textContent=awake?'+3 觉醒':'+0 基础';
    $('[data-up]').setAttribute('aria-pressed',awake);
    $('[data-beat]').hidden=choice!==0;
    $('[data-beat]').textContent=['横斩','上挑','踏斩'][beat-1]+' ↻';
    const spec=P.arms[choice];
    $('p').textContent=spec.info+'。'+(awake?spec.evo+'。':'')+'第 '+P.contact+' 帧命中'+(choice===1&&awake?'，第 '+(P.contact+P.returnTime)+' 帧折返命中。':'。');
    deadline=0;cancelAnimationFrame(raf);
    if(playing)raf=requestAnimationFrame(loop);
  }
  function loop(t){
    if(document.hidden){deadline=0;raf=requestAnimationFrame(loop);return;}
    const gap=(slow?2:1)*1000/60;
    if(!deadline)deadline=t;
    if(t>=deadline){
      const jump=Math.min(3,1+Math.floor((t-deadline)/gap));
      // Always present the contact, even on a slow WebView.
      const hit=[P.contact,...(choice===1&&awake?[P.contact+P.returnTime]:[])].find(f=>f>frame&&f<=frame+jump);
      paint(frame===24?0:hit??Math.min(frame+jump,24));
      deadline=Math.max(t,deadline+(hit?1:jump)*gap)+(contact?slow?137:0:frame===24?380:0);
    }
    raf=requestAnimationFrame(loop);
  }
  panel.addEventListener('click',e=>{
    const el=e.target.closest('button');if(!el||el.hasAttribute('data-pt'))return;
    const d=el.dataset;
    if('play' in d)playing=!playing;
    else if('speed' in d)slow=!slow;
    else if('step' in d){playing=false;paint((frame+25+Number(d.step))%25);}
    else{
      if('arm' in d){choice=Number(d.arm);beat=1;}
      if('up' in d)awake=!awake;
      if('beat' in d)beat=beat%3+1;
      const desired=playing?0:frame;
      reset();paint(desired);
    }
    update();
  },{signal:abort.signal});
  slider.addEventListener('input',()=>{playing=false;paint(Number(slider.value));update();},{signal:abort.signal});
  panel.scrollTop=0;paint(quiet?P.contact:0);update();
  $('.ptClose').focus({preventScroll:true});
  return {
    close(){abort.abort();cancelAnimationFrame(raf);},
    resize(){view.size(state);view.paint(state,0,quiet,0);}
  };
}
