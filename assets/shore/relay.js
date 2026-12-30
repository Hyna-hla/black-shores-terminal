import {charmSVG,plate} from './keepsakes.js';

// The departing frame is taken before the texture swap. The real, interactive
// rig receives the star on its first rendered frame. No second WebGL context.
export function installRelay(pet,small){
  if(!pet?.canvas||pet.relay)return;
  const media=matchMedia('(prefers-reduced-motion:reduce)');
  const quiet=()=>media.matches||window.ShoreKinetics?.isReduced?.()||document.hidden||pet.suspended;
  const layer=(kind,css)=>{
    const el=document.createElement('span');
    el.dataset.relay=kind;
    el.setAttribute('aria-hidden','true');
    el.style.cssText='position:absolute;display:block;pointer-events:none;user-select:none;line-height:0;'+css;
    pet.append(el);
    return el;
  };
  let pin,wear=-1,frame,dir=1,guard,live=[],pieces=[],owner='',last=0,compact=false;
  function animate(el,frames,ms){
    const a=el.animate(frames,{duration:ms,fill:'both',easing:'linear'});
    live.push(a);
    return a;
  }
  let hint;
  function release(){
    hint?.remove();hint=null;
  }
  function pull(dx,dy,threshold,target,src){
    if(!target||Math.abs(dx)<19||Math.abs(dx)<=Math.abs(dy)*1.5){release();return}
    if(!hint){
      hint=layer('pending','left:50%;bottom:-8%;z-index:9;display:flex;align-items:center;gap:7px;transform:translateX(-50%);height:40px;box-sizing:border-box;border:1px solid #fff9;border-radius:24px;padding:3px 14px 3px 4px;background:#102943eb;color:white;font:600 13px/1.2 "Microsoft YaHei",sans-serif;white-space:nowrap;box-shadow:0 3px 14px #081f4345');
      hint.innerHTML='<img alt="" style="height:30px;width:30px;border-radius:50%;background:#daeafc;object-fit:contain"><span></span><span style="color:#ffdc97;font-size:11px"></span>';
    }
    if(hint.dataset.id!==target.id){
      hint.dataset.id=target.id;
      hint.children[0].hidden=!src;
      if(src)hint.children[0].src=src;
      hint.children[1].textContent=Array.from(target.name).slice(0,9).join('');
    }
    hint.lastChild.textContent=Math.abs(dx)>threshold?'松开换人':dx<0?'继续左滑':'继续右滑';
  }
  function clear(){
    release();
    clearTimeout(guard);
    for(const a of live)a.cancel();
    for(const n of pieces)n.remove();
    live=[];pieces=[];frame=null;
    if(pin)pin.style.visibility='';
  }
  function flourish(){
    if(!pin||quiet()||live.length)return;
    const rotor=pin.querySelector('[data-rotor]');
    if(rotor){
      rotor.getAnimations().forEach(anim=>anim.cancel());
      rotor.style.transformOrigin='50px 43px';
      rotor.animate([{transform:'rotate(0)'},{transform:'rotate(450deg)'}],{duration:920,easing:'cubic-bezier(.13,.68,.28,1)'});
    }
    pin.getAnimations().forEach(a=>a.cancel());
    pin.animate([
      {transform:'translateY(0) rotate(0deg)'},{transform:'translateY(-16%) rotate(-19deg)',offset:.24},
      {transform:'translateY(-5%) rotate(13deg)',offset:.52},{transform:'translateY(0) rotate(-5deg)',offset:.8},
      {transform:'translateY(0) rotate(0deg)'}
    ],{duration:760});
  }
  function dress(id,kind=-1){
    if(id===owner&&wear===kind)return;
    owner=id;wear=kind;pin?.remove();pin=null;
    if(!(kind>=0&&kind<=2))return;
    pin=layer('keepsake','right:2%;bottom:6%;width:23%;aspect-ratio:1;z-index:4;transform-origin:50% 12%;filter:drop-shadow(0 1px 0 white) drop-shadow(0 2px 3px #2b162b44)');
    pin.dataset.kind=String(kind);
    pin.innerHTML=charmSVG(kind);
    if(live.length||frame)pin.style.visibility='hidden';
    else flourish();
  }
  function before(direction=1){
    const waiting=frame;
    clear();
    if(quiet()||!pet.offsetWidth||!pet.getAttribute('rig'))return;
    try{
      frame=waiting||pet.captureFrame?.();
      if(!frame)return;
      dir=direction<0?-1:1;
      if(pin)pin.style.visibility='hidden';
      guard=setTimeout(clear,3500);
    }catch{clear()}
  }
  function receive(){
    if(!frame||quiet()||!pet.canvas.isConnected){clear();return}
    clearTimeout(guard);
    const saved=frame;frame=null;
    const now=performance.now();
    compact=small||now-last<430;last=now;
    const duration=compact?490:850;
    const w=pet.offsetWidth;
    const old=layer('depart','inset:0;z-index:1');
    old.append(saved);pieces.push(old);
    const token=layer('star','width:22%;aspect-ratio:1;left:39%;top:39%;z-index:5;filter:drop-shadow(0 0 3px #fffef2) drop-shadow(0 2px 4px #e08c4c88)');
    token.innerHTML=charmSVG(wear);pieces.push(token);
    const move=(offset,x,y,size,angle,opacity=1,easing='cubic-bezier(.28,.68,.36,1)')=>({
      offset,opacity,easing,transform:'translate3d('+x*w*dir+'px,'+y*w+'px,0) rotate('+angle*dir+'deg) scale('+size+')'
    });
    const span=compact?.226:.269, meeting=compact?.44:.525;
    animate(old,[
      move(0,0,0,1,0),move(.12,-.045,.023,.94,-5),move(.32,-span,-.048,meeting,-6),
      move(.45,-span,.018,meeting,9),move(.62,-span-.04,-.035,meeting*.91,-6),
      move(.84,-.47,.05,.22,-22,0),move(1,-.47,.05,.22,-22,0)
    ],duration);
    const arrival=animate(pet.canvas,[
      move(0,.47,.04,.22,13,0),move(.13,.415,.04,.3,9,0),
      move(.34,span,.02,meeting,-7),move(.53,span,-.03,meeting,5),move(.64,span,.027,meeting,-10),
      move(.86,-.015,-.028,1.012,3),move(1,0,0,1,0)
    ],duration);
    const arc=[];
    for(let i=0;i<=48;i++){
      const t=i/48,q=Math.max(0,Math.min(1,(t-.23)/.41)),fade=Math.max(0,(t-.64)/.36);
      const x=-.17+.34*q+fade*.17;
      const y=.125-.40*4*q*(1-q)+.18*fade;
      arc.push(move(t,x,y,(.75+.25*Math.sin(q*Math.PI))*(1-.24*fade),-26+q*55-28*fade,
        Math.min(1,Math.max(0,(t-.12)*9),Math.max(0,(1-t)*6)),'linear'));
    }
    animate(token,arc,duration);
    if(!compact){
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3-.62,dx=Math.cos(a),dy=Math.sin(a);
        const spark=layer('glint','z-index:6;left:48%;top:48%;width:4%;aspect-ratio:1;clip-path:polygon(50% 0,66% 35%,100% 50%,66% 65%,50% 100%,34% 65%,0 50%,34% 35%);background:'+(j%2?'#fff':'#ffdf86'));
        pieces.push(spark);
        animate(spark,[move(0,.17,.12,0,0,0),move(.60,.17,.12,0,0,0),
          move(.72,.17+.10*dx,.12+.10*dy,1,16),move(1,.17+.22*dx,.12+.22*dy,.25,66,0)],duration);
      }
    }
    // Gaze leads the catch. The action mixer allows the next gesture to interrupt it.
    const sec=duration/1000;
    const timed=list=>list.map(([t,v])=>[t*sec,v]);
    pet.play?.({tracks:{
      yaw:timed([[0,0],[.32,-13*dir],[.64,-9*dir],[.87,2*dir],[1,0]]),
      pitch:timed([[0,0],[.41,-9],[.64,8],[.83,-4],[1,0]]),
      sy:timed([[0,0],[.55,0],[.63,-.056],[.82,.025],[1,0]]),
      lid:timed([[0,'base'],[.54,'base'],[.63,0],[.74,0],[.87,'base']]),
      bend:timed([[0,'base'],[.58,'base'],[.66,.98],[.77,.74],[.88,'base']])
    }});
    arrival.onfinish=()=>{if(live.includes(arrival)){clear();flourish()}};
    guard=setTimeout(clear,duration+320);
  }
  pet.addEventListener('load',receive);
  pet.addEventListener('avatar-fallback',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
  media.addEventListener?.('change',clear);
  pet.relay={plate,before,clear,dress,flourish,pull,release};
}

