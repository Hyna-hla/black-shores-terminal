import {Inertia,clamp,mix,ease,between,pose,dimensions,railTravel,field,inHand,transform,contain} from './transport.js';
import {playEffect,mechanical} from './foley.js';

export function stampTape(btn,c,i,name){
  const serial=String(i+1).padStart(2,'0');
  let trace='';
  for(let n=0;n<=47;n++){
    const h=1+Math.abs(Math.sin((n+1)*(.68+i*.04))*Math.sin(n*.25+i)*Math.sin(n/47*Math.PI))*10;
    trace+='M'+(n*2+1)+' '+(12-h).toFixed(1)+'v'+(2*h).toFixed(1);
  }
  btn.innerHTML='<div class="carriage"><div class="jacket">'+
    '<i class="screws"></i><i class="screws"></i><i class="screws"></i><i class="screws"></i>'+
    '<div class="tapeArt"><div class="cover-art"><img alt="" draggable="false"/></div>'+
      '<div class="tapeText"><small>BS &nbsp; / &nbsp; '+serial+'</small><strong></strong><div class="edition"></div>'+
        '<svg viewBox="0 0 96 24" aria-hidden="true"><path stroke="currentColor" stroke-width="1.2" d="'+trace+'"/></svg></div>'+
      '<div class="tapeMark">A</div></div>'+
    '<div class="winder" aria-hidden="true"><i></i><span></span><i></i></div>'+
    '<div class="lowerLip"><b></b><i></i><i></i><b></b></div>'+
    '<div class="foil"></div></div>'+
    '<i class="edge upper"></i><i class="edge lower"></i><i class="edge left"></i><i class="edge right"></i><i class="rear"></i></div>'+
    '<div class="caseHull">'+
      '<div class="caseCap"><i></i></div>'+
      '<div class="caseSide"><span>'+serial+'</span><strong></strong><i></i></div>'+
      '<div class="caseFace">'+
        '<div class="caseHeader"><i></i> N° '+serial+' <i></i></div>'+
        '<div class="porthole"><img alt="" draggable="false"/></div>'+
        '<div class="caseTitle"></div>'+
        '<svg viewBox="0 0 132 19" aria-hidden="true"><path stroke="currentColor" fill="none" stroke-width=".7" d="M0 9 Q35 9 48 5 T85 9 T132 9 M0 9 Q35 10 48 13 T85 9 T132 9 M0 9 H132"/><path fill="currentColor" d="M65 1Q65 9 82 9Q65 9 65 18Q65 9 48 9Q65 9 65 1Z"/></svg>'+
        '<small>BS &nbsp;·&nbsp; R'+serial+'</small><div class="foil"></div></div></div>';
  for(const text of btn.querySelectorAll('strong'))text.textContent=name;
  btn.querySelector('.tapeText').classList.toggle('long',Array.from(name).length>4);
  const edition=(c.builtin?c.name.match(/\((.*)\)$/)?.[1]:null)||name;
  for(const node of btn.querySelectorAll('.edition,.caseTitle')){
    node.textContent=edition;
    node.classList.toggle('long',edition.length>14);
  }
}

// Both the button and pointer path move the same solid and use the same
// latch. Only a seated, latched tape may change the application snapshot.

export function tapeDeck({root,desktop,row,books,motion,showToast}){
  const $=id=>root.getElementById(id);
  const put=$('ejectVolume'),use=$('useVolume');
  const deck=document.createElement('div');
  deck.className='deck';
  deck.innerHTML='<div class="housing">'+
    '<div class="deckTop" aria-hidden="true"><i></i><b>BS</b> &nbsp; / &nbsp; DECK &nbsp; 01 <span></span></div>'+
    '<div class="deckSocket"><div class="well"><i class="axle"></i><i class="axle"></i>'+
    '<div class="dropMark"><svg viewBox="0 0 64 40" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 2 H55 Q60 2 60 7 V33 Q60 38 55 38 H9 Q4 38 4 33 V7 Q4 2 9 2 Z M13 38L17 31 H47 L51 38 M22 22 H42 A5 5 0 0 0 42 12 H22 A5 5 0 0 0 22 22 Z"/><circle cx="22" cy="17" r="2"/><circle cx="42" cy="17" r="2"/></svg></div>'+
    '<div class="guide leftRail"></div><div class="guide rightRail"></div>'+
    '<div class="tapeHead"><b></b><i></i><b></b></div></div></div>'+
    '<div class="pilot" aria-hidden="true"><i></i><i></i><i></i></div><div class="deckReadout" role="status" aria-atomic="true"></div>'+
    '<div class="meter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>';
  const status=deck.querySelector('.deckReadout');
  const latch=document.createElement('div');
  latch.className='deckFront';
  latch.innerHTML='<div class="shoe leftShoe"></div><div class="shoe rightShoe"></div><div class="deckLip"><b></b></div>';
  const shade=document.createElement('div');
  shade.className='tapeShadow';
  const guide=document.createElement('div');
  guide.className='travelGuide';
  guide.innerHTML='<svg viewBox="0 0 120 36" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18h48 M72 7l11 11-11 11M93 7l11 11-11 11" vector-effect="non-scaling-stroke" stroke-width="1.5"/><path d="M8 18l6-6 6 6-6 6Z" fill="currentColor"/></svg>';
  for(const obj of [shade,latch,guide])obj.setAttribute('aria-hidden','true');
  row.append(shade,deck,latch,guide);

  let selected,carriage,hull,cap,g,bounds,point,grid=false,phase='boxed';
  let travel,body,center,frame=0,time=0,stamp=0,revision=0,awaiting=false;
  let request=null,near=false,dwell=0,previous,inspection,glint;
  const idle=()=>phase==='boxed';
  const latching=()=>['align','feed','lock'].includes(phase);
  const isMain=()=>desktop.snapshot?.current.character===selected?.dataset.id;
  const animating=()=>motion()&&!document.hidden;
  function layout(){
    if(!selected||grid)return;
    bounds=row.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    g=dimensions(bounds.width,bounds.height,carriage.offsetWidth);
    row.classList.toggle('upright',g.stacked);
    row.style.setProperty('--deck-width',g.size+'px');
    row.style.setProperty('--deck-x',g.x+'px');
    row.style.setProperty('--deck-y',g.y+'px');
    guide.style.width=(g.stacked?g.height*.085:g.size*.24)+'px';
    guide.style.transform='translate(-50%,-50%) rotate('+(g.stacked?90:0)+'deg)';
    label();
  }
  new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(!width||!height)return;
    if(grid){
      // Keep whole rows in view. Let the last few percent of card width flex
      // when another row almost fits, without shrinking the label indefinitely.
      const style=getComputedStyle(row);
      const gap=parseFloat(style.rowGap);
      const natural=parseFloat(style.gridTemplateColumns)/Number(style.getPropertyValue('--tape-ratio'));
      const rows=Math.max(1,Math.floor((height+gap)/(natural*.9+gap)));
      row.style.setProperty('--cell-height',((height+gap)/rows-gap)+'px');
      return;
    }
    row.style.setProperty('--room',Math.floor(height*.765)+'px');
    if(idle()||!g)return;
    if(Math.abs(g.width-width)<.5&&Math.abs(g.height-height)<.5)return;
    if(!awaiting&&(point||latching()))abort();
    layout();
    body.reset(phase==='loaded'?g.bay:g.bench);
    wake();
  }).observe(row);
  function label(){
    const open=!idle()&&phase!=='return'&&phase!=='recoil';
    put.hidden=grid;
    put.disabled=!selected||awaiting;
    put.textContent=phase==='loaded'?'弹出卡带':open?'放回卡带':'取出卡带';
    put.setAttribute('aria-pressed',String(open));
    if(selected){
      const text=selected.querySelector('strong').textContent;
      selected.title=grid?'查看档案':idle()?'按住抽出，拖至读带器':phase==='loaded'?'点击退带':'拖入读带器，或点击放回';
      selected.setAttribute('aria-label',text+(isMain()?'，桌面主宠':'')+'，'+(grid?'查看档案':put.textContent));
    }
    use.disabled=!selected||!!request||latching()||awaiting;
    row.dataset.transport=phase;
    row.classList.toggle('unboxed',open);
    row.classList.toggle('working',!idle());
    row.classList.toggle('held',!!point);
    row.classList.toggle('magnet',near||latching());
    row.classList.toggle('reading',latching());
    row.classList.toggle('inserted',phase==='lock'||phase==='loaded');
    row.classList.toggle('online',phase==='loaded'&&isMain());
    const [text,hint]=readout(phase,grid,near,g?.stacked);
    if($('deckHint').textContent!==hint)$('deckHint').textContent=hint;
    if(status.textContent!==text)status.textContent=text;
    deck.setAttribute('aria-hidden',String(idle()));
  }
  function stage(next){
    phase=next;time=0;dwell=0;label();wake();
  }
  function wake(){
    if(!frame&&!idle())frame=requestAnimationFrame(draw);
  }
  function removeGhost(){
    previous?.remove();previous=null;
  }
  function reset(){
    ++revision;
    cancelAnimationFrame(frame);frame=0;stamp=0;
    inspection?.cancel();inspection=null;
    glint?.cancel();glint=null;
    removeGhost();
    if(selected){
      selected.classList.remove('handling','turnFile');
      for(const node of [carriage,hull,cap]){
        node.style.transform='';node.style.visibility='';
      }
      carriage.style.removeProperty('--glint');
      selected.title=selected.querySelector('strong').textContent;
      selected.setAttribute('aria-label',selected.title);
    }
    phase='boxed';request=point=null;near=false;dwell=0;time=0;
    row.classList.remove('offRail');
    deck.style.transform=latch.style.transform='';
    shade.style.opacity='0';
    label();
  }
  function stop(){reset();selected=null;grid=false;label();}
  function select(btn,asGrid,fast=false){
    if(btn===selected&&grid===asGrid){label();return;}
    reset();selected=btn;grid=asGrid;
    if(btn){
      carriage=btn.querySelector('.carriage');hull=btn.querySelector('.caseHull');cap=btn.querySelector('.caseCap');
      if(!grid&&!fast){
        playEffect('turn');
        if(animating())glint=btn.querySelector('.caseFace .foil').animate(
          [{transform:'translateX(-95%)'},{transform:'translateX(88%)'}],
          {duration:380,easing:'cubic-bezier(.32,.72,0,1)'});
      }
    }
    label();
  }
  function mount(){
    layout();
    selected.classList.add('handling');
    g.stored.ry=parseFloat(getComputedStyle(hull).getPropertyValue('--angle'))||37;
    body=new Inertia(g.bench);
    center=new Inertia({t:0});
    travel=new Inertia({t:0});
    near=false;dwell=0;
    stamp=0;
    const prev=books.get(desktop.snapshot.current.character);
    if(!prev||prev===selected||!animating())return;
    const ghost=document.createElement('div');
    ghost.className='oldTape';ghost.setAttribute('aria-hidden','true');
    ghost.style.setProperty('--landscape',prev.style.getPropertyValue('--landscape'));
    const old=prev.querySelector('.carriage').cloneNode(true);
    old.style.transform='none';ghost.append(old);row.append(ghost);
    ghost.style.transform='translate(-50%,-50%) '+transform(g.bay,g.lens);
    previous=ghost;
  }
  function ejectPrevious(){
    const ghost=previous;
    if(!ghost)return;
    const prev=books.get(desktop.snapshot.current.character);
    const sign=Number(prev?.dataset.was)>0?1:-1;
    const dest=pose(sign*g.width*.425,g.height*.14,-g.tape*.4,-20,48,-88,.49);
    const coast=pose(g.x+sign*g.size*.28,g.y-g.size*.24,g.tape*.18,-25,34,-24,g.bay.s*.93);
    // Fade each flat face, never the preserve-3d assembly.
    const at=(p,offset)=>({offset,transform:'translate(-50%,-50%) '+transform(p,g.lens)});
    for(const face of ghost.firstElementChild.children){
      face.animate([{opacity:1},{opacity:0}],{duration:210,delay:350,fill:'forwards'});
    }
    ghost.animate([at(g.bay,0),at(g.gate,.28),at(coast,.58),at(dest,1)],
      {duration:560,easing:'cubic-bezier(.3,.05,.37,1)',fill:'forwards'}).onfinish=()=>{
        ghost.remove();
        if(previous===ghost)previous=null;
      };
  }
  function free(){
    if(!idle()&&phase!=='pull')return;
    if(idle())mount();
    mechanical('release');
    ejectPrevious();
    stage(point?'hand':'bench');
  }
  function returnToBox(){
    if(awaiting||idle())return;
    point=null;request=null;near=false;++revision;
    removeGhost();
    mechanical('release');
    stage('return');
  }
  function toggle(){
    if(!selected||grid||awaiting)return;
    inspection?.cancel();inspection=null;
    if(idle())free();
    // Reverse in place. Remounting here would teleport the sleeve and discard velocity.
    else if(phase==='return'||phase==='recoil'){
      if(phase==='recoil')ejectPrevious();
      mechanical('release');
      stage('bench');
    }
    else returnToBox();
  }
  put.onclick=toggle;
  function grab(start){
    if(!selected||grid||awaiting||latching()||request||phase==='return')return false;
    if(phase==='recoil')reset();
    inspection?.cancel();inspection=null;
    const boxed=idle();
    if(boxed)mount();
    const {x,y}=bounds;
    const px=start.x-x-g.width/2,py=start.y-y-g.height/2;
    const origin=boxed?g.stored:phase==='loaded'?{x:0,y:-g.size*.021}:body.position;
    const limit=g.tape*.22;
    point={startX:start.x,startY:start.y,x:px,y:py,vx:0,vy:0,last:performance.now(),
      ox:clamp((px-origin.x)*(boxed?.48:.92),-limit,limit),
      oy:clamp((py-origin.y)*(boxed?.4:.9),-limit*.58,limit*.58),
      pressure:0,broken:!boxed,t:0,from:phase};
    if(boxed)stage('pull');
    else{
      if(phase==='loaded'){
        body.reset({...g.bay,x:0,y:-g.size*.021});
        mechanical('release');
      }
      stage('hand');
    }
    return true;
  }
  function drag(x,y){
    if(!point)return;
    const now=performance.now();
    const dt=clamp((now-point.last)/1000,1/180,.08);
    const px=x-bounds.x-g.width/2,py=y-bounds.y-g.height/2;
    point.vx=mix(point.vx,(px-point.x)/dt,.47);
    point.vy=mix(point.vy,(py-point.y)/dt,.47);
    point.last=now;point.x=px;point.y=py;
    if(!point.broken){
      const pull=railTravel(x-point.startX,y-point.startY,g.detent);
      point.t=pull.progress;
      if(pull.broken){point.broken=true;free();}
    }
    const zone=field(g,px,py);
    point.pressure=point.broken?zone.strength:0;
    point.hit=point.broken&&zone.catchable;
    const aligned=point.broken&&zone.inside;
    if(near!==aligned){
      near=aligned;dwell=0;label();
      if(near)mechanical('guide');
    }
    wake();
  }
  function release(commit){
    if(!point)return;
    const {from,broken,hit,x,y}=point;
    const guided=near;
    point=null;dwell=0;near=false;
    if(commit&&hit){align(false,guided);return;}
    if(!broken||(!commit&&from==='boxed')){
      if(!broken){stage('recoil');return;}
      returnToBox();return;
    }
    if(commit&&from==='bench'&&!g.stacked&&y>g.height*.16&&x<0){returnToBox();return;}
    stage('bench');
  }
  function abort(){
    if(awaiting||idle())return false;
    if(point)release(false);
    else if(phase!=='loaded'&&phase!=='return'&&phase!=='recoil')returnToBox();
    else return false;
    return true;
  }
  function align(greet,guided=near){
    point=null;near=false;
    request={id:selected.dataset.id,greet,rev:++revision};
    if(!guided)mechanical('guide');
    stage('align');
  }
  async function save(job){
    if(!job||job.rev!==revision||job.id!==selected?.dataset.id||desktop.page!=='shelf')return;
    awaiting=true;label();
    let ok=isMain();
    try{
      if(!ok)ok=await desktop.update({character:job.id});
    }catch{showToast('装载失败，请重试',true);}
    finally{awaiting=false;}
    if(job.rev!==revision){label();return;}
    request=null;
    if(!ok){stage('bench');return;}
    if(grid){
      label();showToast('已设为主宠');
    }else stage('loaded');
    if(job.greet)desktop.runAction('greet');
  }
  function apply(c){
    if(!selected||selected.dataset.id!==c.id||awaiting||request||point)return;
    if(phase==='return'||phase==='recoil')toggle();
    const greet=isMain();
    if(grid||phase==='loaded'){
      if(greet)desktop.runAction('greet');
      else save({id:c.id,rev:++revision});
      return;
    }
    if(idle())free();
    align(greet);
  }
  async function inspect(){
    if(!selected||awaiting)return;
    if(!idle())reset();
    if(inspection)return;
    const id=++revision;
    if(!grid&&animating()){
      inspection=hull.animate([{transform:getComputedStyle(hull).transform},
        {transform:'rotateX(-7deg) rotateY(84deg) scale(1.04)'}],
        {duration:230,easing:'cubic-bezier(.23,1,.32,1)',fill:'forwards'});
      try{await inspection.finished;}catch{return;}
      inspection.cancel();inspection=null;
      if(id!==revision)return;
    }
    desktop.openPage('model');
  }

  function render(u,p,slide){
    const {tape,size,x,y,lens,stored}=g;
    // The inner shell is behind the raised lip until it clears the sleeve.
    // No opacity dissolve is used to hide the hand-off between the two.
    const drop=ease((u-.1)/.78);
    const sleeveY=stored.y+drop*(g.height*.56+tape*.65);
    const opened=ease(u/.26);
    hull.style.transform=transform(pose(-drop*tape*.043,sleeveY,-tape*.26*drop,
      -21-5*drop,mix(stored.ry,41,drop),-1-2*drop,1.056-drop*.125),lens*1.38,stored.y);
    cap.style.transform='translateZ(calc(var(--depth)*-.5)) rotateX('+(90+opened*80)+'deg)';
    hull.style.visibility=u>.88?'hidden':'visible';
    const emerge=ease((u-.49)/.51);
    const lift=pose(-tape*.015*u,stored.y-tape*.135*ease(u/.55),tape*.024*u,
      -21,stored.ry,-90,.77);
    let q=between(lift,p,emerge);
    q.rx-=9*Math.sin(emerge*Math.PI);
    q.ry+=15*Math.sin(emerge*Math.PI);
    if(emerge>0)q=contain(g,q);
    carriage.style.transform=transform(q,lens,stored.y);
    carriage.style.setProperty('--glint',clamp(48-q.ry*1.4+q.x/g.width*54,-25,120)+'%');
    carriage.style.setProperty('--metal',clamp(.96+q.rx*.009-q.ry*.004,.48,1.23).toFixed(2));
    carriage.style.setProperty('--light',clamp(.85+q.ry*.008,.58,1.18).toFixed(2));
    row.classList.toggle('offRail',u>.68);
    const projection='translate(-50%,-50%) translate3d('+(-x*slide)+'px,'+(-y*slide)+'px,0)';
    deck.style.transform=latch.style.transform=projection;
    const height=clamp(q.z/tape,0,.4);
    const opacity=emerge*clamp(1-Math.abs(q.x-x)/size*.14);
    shade.style.opacity=String(opacity*(.72-height*1.45));
    shade.style.transform='translate(-50%,-50%) translate('+q.x+'px,'+
      (q.y+tape*(height*.73+.13))+'px) rotate('+q.rz+'deg) scale('+(q.s*.97+height)+')';
  }
  function draw(now){
    frame=0;
    if(idle()||!selected||!g)return;
    const dt=stamp?clamp((now-stamp)/1000,0,.046):1/60;
    stamp=now;time+=dt;
    const skip=!animating();
    const closing=phase==='return'||phase==='recoil';
    const goal=phase==='pull'?point.t:closing?0:1;
    const rate=phase==='return'?10:phase==='recoil'?24:phase==='pull'?47:point?22:14;
    if(skip)travel.reset({t:goal});
    // Travel reverses the same guide motion on a return.
    const moving=travel.advance({t:goal},dt,rate,.84);
    const u=clamp(travel.position.t);
    const destination=phase==='loaded'?1:0;
    if(skip)center.reset({t:destination});
    const shifting=center.advance({t:destination},dt,15,.91);
    const slide=center.position.t;
    let tracking=false,p=body.position;
    if(point){
      point.vx*=Math.exp(-dt*9);point.vy*=Math.exp(-dt*9);
      const target=contain(g,inHand(g,point,point.pressure));
      if(skip)body.reset(target);
      tracking=body.advance(target,dt,36+point.pressure*9,.79);
      if(near&&u>.88&&Math.abs(point.vx)+Math.abs(point.vy)<2.2*g.tape){
        dwell+=dt;
        if(dwell>.115){align(false);return;}
      }else dwell=0;
      p=body.position;
    }else if(phase==='bench'||phase==='align'){
      const target=phase==='align'?g.gate:g.bench;
      if(skip)body.reset(target);
      tracking=body.advance(target,dt,phase==='align'?20:16,.77);
      p=body.position;
      if(phase==='align'&&((time>.28&&u>.99)||skip)){
        body.reset(g.gate);p=body.position;
        stage('feed');mechanical('feed');
      }
    }else if(phase==='feed'){
      // Tapered rails arrest yaw first. Then the motor draws the tape
      // away from the viewer until it hits the two sprung stops.
      const t=skip?1:clamp(time/.385);
      const depth=ease((t-.18)/.82);
      p=between(g.gate,g.bay,ease(t/.84));
      p.z=mix(g.gate.z,0,depth);
      p.y+=g.size*.012*Math.sin(Math.PI*clamp((t-.76)/.24));
      p.rx-=ease(t/.24)*(1-depth)*3;
      body.reset(p);
      if(t>=1){stage('lock');mechanical('lock');}
    }else if(phase==='lock'||phase==='loaded'){
      p={...g.bay,x:g.x*(1-slide),y:g.bay.y-g.y*slide};
      body.reset(p);
      if(phase==='lock'&&!awaiting&&(time>=.142||skip)){
        const job=request;
        // The write can synchronously refresh the whole shelf.
        if(job)save(job);
      }
    }
    if(idle())return;
    if(closing&&u<.008){reset();mechanical('close');return;}
    render(u,p,slide);
    const automatic=phase==='feed'||phase==='align'||(phase==='lock'&&!awaiting);
    if(moving||shifting||tracking||automatic||(point&&near)||closing)wake();
    else stamp=0;
  }
  window.addEventListener('blur',()=>{if(point||latching())abort();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&(point||latching()))abort();});
  function syncMotion(){
    if(!motion()){
      removeGhost();
      inspection?.finish();
      glint?.cancel();glint=null;
    }
    wake();
  }
  return {select,stop,apply,inspect,toggle,grab,drag,release,abort,syncMotion};
}

// "Near" still permits withdrawal. Only the latch's completed save is online.
function readout(phase,grid,near,stacked){
  if(grid)return ['','选择封面 · 再按一次查看档案'];
  if(near)return ['磁吸捕捉','已靠近导轨 · 松手或停留装载'];
  switch(phase){
    case 'pull':return ['正在出带','继续向上抽出 · 松手回弹'];
    case 'hand':
    case 'bench':return ['等候进带',stacked?'向下拖入卡槽 · 靠近吸附':'向右拖入卡槽 · 靠近吸附'];
    case 'align':return ['磁吸对准','导轨已对准 · 即将进带'];
    case 'feed':return ['自动进带','卡带正在滑入 · 等待锁紧'];
    case 'lock':return ['锁紧中','卡带已入槽 · 正在锁紧'];
    case 'loaded':return ['主宠在线','卡带已锁紧 · 点按卡带退带'];
    case 'recoil':
    case 'return':return ['退带','卡带正在归位'];
    default:return ['','按住抽出 · 拖入卡槽装载主宠'];
  }
}
