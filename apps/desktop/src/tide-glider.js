'use strict';
(()=>{
  const sky=window.ShoreSky;
  const $=s=>document.querySelector(s),app=$('.app'),root=document.documentElement;
  const limited=()=>!!window.ShoreKinetics?.isReduced?.()||!!window.ShoreKinetics?.isOff?.()||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rad=Math.PI*2,clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  let enabled=sky.setting('plane')==='on';
  for(const bar of document.querySelectorAll('[data-sky-control]')){
    const k=bar.dataset.skyControl;
    const mark=v=>{
      for(const b of bar.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===v));
    };
    mark(sky.setting(k));
    bar.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b||!sky.prefs[k].includes(b.dataset.value))return;
      const v=b.dataset.value;
      try{localStorage.setItem('shore-sky-'+k,v)}catch{return}
      mark(v);if(k==='plane'){enabled=v==='on';sync()}
    });
  }
  const plane=document.createElement('button');
  plane.type='button';plane.id='shoreGlider';plane.hidden=true;
  plane.setAttribute('aria-label','纸飞机，点击翻飞，按住拖动后松手放飞');
  plane.title='点按翻飞 · 拖动放飞';
  // Keep the 3D fold and depth order, without rewriting six SVG paths (and
  // invalidating the document layout) for each bank of the paper plane.
  const artwork=document.createElement('canvas');
  artwork.setAttribute('aria-hidden','true');plane.append(artwork);
  const pen=artwork.getContext('2d');
  let fills, density=0;
  function preparePaper(){
    density=devicePixelRatio;
    artwork.width=Math.ceil(80*density);artwork.height=Math.ceil(74*density);
    pen.setTransform(artwork.width/80,0,0,artwork.height/74,artwork.width/2,artwork.height/2);
    pen.lineJoin='round';
    const tint=(a,b)=>{const g=pen.createLinearGradient(-8,-13,2,12);g.addColorStop(0,a);g.addColorStop(1,b);return g};
    fills=['#345e8c','#80acdd',tint('#effbff','#77a6d9'),tint('#ffffff','#d0ecff'),'#ffd27d','#fff4bd'];
  }
  const wake=document.createElement('div');wake.id='gliderWake';wake.setAttribute('aria-hidden','true');wake.hidden=true;
  const trail=Array.from({length:11},(_,i)=>{
    const dot=document.createElement('i');wake.append(dot);dot.style.opacity=String((1-i/11)*.86);return dot;
  });
  document.body.append(wake,plane);
  let px=0,py=0,vx=0,vy=0,bearing=0,bank=0,climb=0,phase=-1.02,loop=1,prev=0,raf=0,drag=null,boot=false,reduce=false;
  let width=innerWidth,height=innerHeight,visible=false,hover=false,focused=false,lastTrail=0;
  let standby=false;
  const line=[];
  function shape(){
    const roll=bank+rad*loop;
    const cs=Math.cos(bearing),sn=Math.sin(bearing),cr=Math.cos(roll),sr=Math.sin(roll);
    function point(f,s,h=0){
      const side=s*cr-h*sr,up=h*cr+s*sr;
      const z=f*sn+side*cs,scale=235/(235-z);
      return [(f*cs-side*sn)*scale,(up+z*.41+climb*f)*scale];
    }
    const tip=point(30,0),keel=point(-21,0,11.5),l=point(-13,-3.5),r=point(-13,3.5),far=point(-21,-23,-3.8),near=point(-21,23,-3.8);
    if(density!==devicePixelRatio)preparePaper();
    pen.clearRect(-40,-37,80,74);
    const faces=[[tip,l,keel],[tip,keel,r],[tip,l,far],[tip,r,near],
      [point(-17.3,14,-2.5),point(-18.4,16.8,-3.05),point(21,3.1,-.55)],
      [point(-17,-14,-2.3),point(-18,-17,-3),point(17,-4,-.68)]];
    for(const i of cs*cr<0?[1,0,3,4,2,5]:[0,1,2,5,3,4]){
      const [a,b,c]=faces[i];
      pen.beginPath();pen.moveTo(...a);pen.lineTo(...b);pen.lineTo(...c);pen.closePath();
      pen.fillStyle=fills[i];pen.fill();
      if(i!==5){pen.lineWidth=i===4?.38:.8;pen.strokeStyle=i===4?'#d2a25e':'#4c7499';pen.stroke()}
    }
  }
  function place(ts,force=false){
    const scale=(hover||focused?1.12:1)*(drag?1.18:boot?1:.9);
    plane.style.transform='translate3d('+(px-32).toFixed(2)+'px,'+(py-29).toFixed(2)+'px,0) scale('+scale.toFixed(3)+')';
    shape();
    if(reduce)return;
    if(force||ts-lastTrail>=36){
      lastTrail=ts;
      if(force)line.length=0;
      line.unshift([px-16*Math.cos(bearing),py-6*Math.sin(bearing)-15*climb]);
      if(line.length>trail.length)line.pop();
      for(let i=0;i<trail.length;i++){
        const [x,y]=line[i]||[-100,-100];
        trail[i].style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) scale('+(1-.058*i)+') rotate(45deg)';
      }
    }
  }
  function goal(){
    const centre=boot?.677:.737,range=boot?.224:.188;
    return [(centre+range*Math.sin(phase))*width,(boot?.16:.168)*height+Math.min(34,.043*height)*Math.sin(phase*2+.49)];
  }
  function animate(ts){
    raf=0;if(!visible||reduce)return;
    if(prev&&ts-prev<(drag||loop<1||boot?15.8:standby?62:32)){raf=requestAnimationFrame(animate);return}
    const dt=prev?Math.min(.10,(ts-prev)*.001):.016;
    prev=ts;
    const slow=!drag&&(hover||focused);
    if(!drag){
      const ds=(slow?.043:boot?.59:.622)*dt;
      phase=(phase+ds)%rad;
      if(loop<1)loop=Math.min(1,loop+dt/1.04);
      const [u,v]=goal();
      const flight=Math.sin(loop*Math.PI);
      const targetY=v+flight*(26*Math.sin(loop*rad-.65)-Math.min(39,height*.047));
      const sub=Math.ceil(dt/.009),h=dt/sub;
      for(let i=0;i<sub;i++){
        vx+=((u-px)*15-vx*5.7)*h;vy+=((targetY-py)*18-vy*6.2)*h;
        px+=vx*h;py+=vy*h;
        if(px<35||px>width-35){px=clamp(px,35,width-35);vx*=-.46}
        if(py<68||py>height-42){py=clamp(py,68,height-42);vy*=-.51}
      }
    }
    const next=drag?Math.atan2(-38,vx||100):Math.atan2(Math.sin(phase)*.6,Math.cos(phase));
    bearing+=Math.atan2(Math.sin(next-bearing),Math.cos(next-bearing))*(1-Math.exp(-dt*7));
    climb+=(clamp(vy/630,-.4,.4)-.07-climb)*(1-Math.exp(-dt*8));
    bank+=(clamp(-.28*Math.sin(phase)+vy/900,-.6,.6)-bank)*(1-Math.exp(-dt*7));
    place(ts);raf=requestAnimationFrame(animate);
  }
  function flip(){
    if(!reduce)loop=0;
    else{bearing=bearing>1?0:Math.PI;place(0)}
  }
  function release(cancel){
    const p=drag;if(!p)return;drag=null;
    if(plane.hasPointerCapture(p.id))plane.releasePointerCapture(p.id);
    plane.classList.remove('air-held');
    if(cancel||performance.now()-p.time>120){vx=vy=0}
    if(!cancel&&!p.moved)flip();
    if(reduce){[px,py]=goal();place(0)}
  }
  plane.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||drag)return;
    e.preventDefault();e.stopPropagation();plane.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:px-e.clientX,dy:py-e.clientY,time:performance.now(),moved:false};
    vx=vy=0;plane.classList.add('air-held');
  });
  plane.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const now=performance.now(),dt=Math.max(6,now-drag.time);
    const x=clamp(e.clientX+drag.dx,32,width-32),y=clamp(e.clientY+drag.dy,66,height-40);
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;
    const speed=(s,d)=>clamp((dt<78&&s*d>0?s*.31:0)+d*750/dt,-1500,1500);
    vx=speed(vx,x-px);vy=speed(vy,y-py);px=x;py=y;drag.time=now;
    if(reduce)place(now);
  });
  for(const k of ['pointerup','pointercancel','lostpointercapture'])plane.addEventListener(k,e=>{
    if(drag?.id===e.pointerId)release(k!=='pointerup');
  });
  plane.addEventListener('click',e=>{e.stopPropagation();if(!e.detail)flip()});
  plane.onpointerenter=()=>{hover=true};plane.onpointerleave=()=>{hover=false};
  plane.onfocus=()=>{focused=true};plane.onblur=()=>{focused=false};
  window.addEventListener('blur',()=>release(true));
  function sync(){
    const start=$('#v37-opening'),isBoot=!!start&&!start.classList.contains('classic');
    standby=app.classList.contains('v37-standby');
    const normal=app.dataset.active==='home'&&!app.matches('.immersive')&&!root.matches('.atlas-visible,.v38-arcade-open,.journal-open')&&
      !$('#v37-sheet-wrap.open,dialog[open],#scenery:not([hidden]),#v38DrawerContracts:not([hidden]),#v37-palette.open');
    const on=enabled&&!document.hidden&&!root.matches('[data-game-paused],[data-window-hidden]')&&(start?isBoot:normal);
    const simple=limited();
    if(visible===on&&simple===reduce&&isBoot===boot&&width===innerWidth&&height===innerHeight)return;
    const fresh=!visible||isBoot&&!boot;
    boot=isBoot;visible=on;reduce=simple;width=innerWidth;height=innerHeight;
    cancelAnimationFrame(raf);raf=0;prev=0;
    plane.hidden=!on;wake.hidden=!on||reduce;
    if(!on){release(true);hover=focused=false;return}
    if(fresh||simple){
      phase=boot?-.81:-.44;[px,py]=goal();vx=vy=0;loop=1;bearing=-.23;bank=-.13;climb=-.1;
    }
    place(performance.now(),fresh);
    if(!simple)raf=requestAnimationFrame(animate);
  }
  const state=new MutationObserver(sync);
  state.observe(document.body,{childList:true});
  for(const v of [root,app,$('#scenery'),$('#v38DrawerContracts'),$('#v37-sheet-wrap'),$('#v37-palette')]){
    if(v)state.observe(v,{attributes:true,attributeFilter:['class','hidden','data-active','data-motion','data-window-hidden','data-game-paused']});
  }
  for(const d of document.querySelectorAll('dialog'))state.observe(d,{attributes:true,attributeFilter:['open']});
  for(const evt of ['resize','v37-prefs','bootend'])window.addEventListener(evt,sync);
  document.addEventListener('visibilitychange',sync);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',sync);
  sync();
})();
