'use strict';
(()=>{
  const sky=window.ShoreSky;
  const $=s=>document.querySelector(s),app=$('.app'),root=document.documentElement;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const limited=()=>motion.matches||root.matches('[data-motion=off],[data-motion=reduced]')||
    !!window.ShoreKinetics?.isReduced?.()||!!window.ShoreKinetics?.isOff?.();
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
  let fills, density=0, paper;
  function preparePaper(){
    paper=root.dataset.theme;
    density=devicePixelRatio;
    artwork.width=Math.ceil(80*density);artwork.height=Math.ceil(74*density);
    pen.setTransform(artwork.width/80,0,0,artwork.height/74,artwork.width/2,artwork.height/2);
    pen.lineJoin='round';
    const tint=(a,b)=>{const g=pen.createLinearGradient(-8,-13,2,12);g.addColorStop(0,a);g.addColorStop(1,b);return g};
    fills=paper==='paper'
      ? ['#1e575e','#649492',tint('#fff3da','#88b3ab'),tint('#fffff5','#f3dab5'),'#c16d38','#ffd986']
      : ['#345e8c','#80acdd',tint('#effbff','#77a6d9'),tint('#ffffff','#d0ecff'),'#ffd27d','#fff4bd'];
  }
  const wake=document.createElement('div');wake.id='gliderWake';wake.setAttribute('aria-hidden','true');wake.hidden=true;
  const slip=document.createElement('canvas'),stream=slip.getContext('2d');
  slip.width=520;slip.height=320;wake.append(slip);
  // The two ribbons retain actual wingtip positions across a turn. Sample by
  // time, so a 144 Hz display doesn't shorten the wake.
  function ribbons(c,history,now,x,y,dx,dy,speed,life,drift=0) {
    if (!history.length || now-history[0].t>=16) history.unshift({x,y,dx,dy,t:now});
    while (history.length && now-history.at(-1).t>life) history.pop();
    c.save();c.lineCap='round';
    for (const sign of [-1,1]) {
      for (let i=1;i<history.length;i++) {
        const a=history[i-1],b=history[i],k=1-(now-b.t)/life;
        c.globalAlpha=k*k*(.36+.54*speed);
        c.strokeStyle=sign<0?'#fff3ca':'#f1ffff';c.lineWidth=.55+k*1.45;
        c.beginPath();c.moveTo(a.x+sign*a.dx,a.y+sign*a.dy+drift*(now-a.t)/life);
        c.lineTo(b.x+sign*b.dx,b.y+sign*b.dy+drift*(1-k));c.stroke();
      }
    }
    c.restore();
  }
  document.body.append(wake,plane);
  let px=0,py=0,vx=0,vy=0,bearing=0,bank=0,climb=0,phase=-1.02,loop=1,prev=0,raf=0,drag=null,boot=false,reduce=false;
  let width=innerWidth,height=innerHeight,visible=false,hover=false,focused=false;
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
    if(density!==devicePixelRatio||paper!==root.dataset.theme)preparePaper();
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
    if(force)line.length=0;
    const speed=Math.min(1,Math.hypot(vx,vy)/460),cs=Math.cos(bearing),sn=Math.sin(bearing);
    const x=Math.round(px)-260,y=Math.round(py)-160;
    wake.style.transform='translate3d('+x+'px,'+y+'px,0)';
    stream.clearRect(0,0,520,320);stream.save();stream.translate(-x,-y);
    ribbons(stream,line,ts,px-16*cs,py-6*sn-15*climb,-sn*14,cs*6+bank*13,speed,410);
    stream.restore();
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
    const normal=app.dataset.active==='home'&&!app.matches('.immersive')&&!root.matches('.atlas-visible,.v38-arcade-open,.journal-open,[data-ts-view]')&&
      !$('#v37-sheet-wrap.open,dialog[open],#scenery:not([hidden]),#v38DrawerContracts:not([hidden]),#v37-palette.open');
    const on=enabled&&!document.hidden&&!root.matches('[data-game-paused],[data-window-hidden]')&&(start?isBoot:normal);
    const simple=limited();
    if(visible===on&&simple===reduce&&isBoot===boot&&width===innerWidth&&height===innerHeight&&paper===root.dataset.theme)return;
    const fresh=!visible||isBoot&&!boot;
    boot=isBoot;visible=on;reduce=simple;width=innerWidth;height=innerHeight;
    cancelAnimationFrame(raf);raf=0;prev=0;
    plane.hidden=!on;wake.hidden=!on||reduce;
    if(!on){release(true);line.length=0;hover=focused=false;return}
    if(fresh||simple){
      phase=boot?-.81:-.44;[px,py]=goal();vx=vy=0;loop=1;bearing=-.23;bank=-.13;climb=-.1;
    }
    place(performance.now(),fresh);
    if(!simple)raf=requestAnimationFrame(animate);
  }
  const state=new MutationObserver(sync);
  state.observe(document.body,{childList:true});
  for(const v of [root,app,$('#scenery'),$('#v38DrawerContracts'),$('#v37-sheet-wrap'),$('#v37-palette')]){
    if(v)state.observe(v,{attributes:true,attributeFilter:['class','hidden','data-active','data-motion','data-window-hidden','data-game-paused','data-theme','data-ts-view']});
  }
  for(const d of document.querySelectorAll('dialog'))state.observe(d,{attributes:true,attributeFilter:['open']});
  for(const evt of ['resize','v37-prefs','bootend','pageshow'])window.addEventListener(evt,sync);
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(raf);raf=prev=0;visible=false;release(true);});
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',sync);
  sync();

  // A projected paper dart over the live islands. Only the scenery banks,
  // never the toolbar or hit targets. The original atlas regains its camera
  // unchanged when the pilot lands.
  window.ShoreGlide=(canvas,scenery)=>{
    const c=canvas.getContext('2d'),hist=[];
    let active=false,paused=false,frame=0,stamp=0,time=0,w=0,h=0,grip=null,manual=0;
    let x=.46,y=.57,u=x,v=y,dx=0,dy=0,roll=0,distance=0;
    const airspeed=()=>Math.min(1,Math.hypot(dx,dy)*1.9+.23);
    const canFly=()=>active&&!paused&&!document.hidden&&window.OmniAtlas.page==='map'&&
      !root.matches('[data-game-paused],[data-window-hidden],[data-ts-view],.v38-arcade-open');
    function draw(now,still) {
      c.clearRect(0,0,w,h);
      const cx=x*w,cy=y*h,r=clamp(Math.min(w,h)*.096,48,85);
      const speed=airspeed();
      const size=r/64, tilt=still?0:roll;
      const cs=Math.cos(tilt),sn=Math.sin(tilt);
      const tip=-62, tail=33+tilt*9;
      if(!still){
        // Perspective lines begin outside the central third. They never
        // compete with the paper's leading edge or the instrument labels.
        c.save();c.lineCap='round';
        for(let i=0;i<32;i++){
          const a=i*2.39996,p=(i*.618+distance*(.39+.13*(i%4)))%1;
          const d=.29+.47*p*p,l=(.016+.066*speed)*(.4+p);
          const ax=Math.cos(a)*w,ay=Math.sin(a)*h;
          c.globalAlpha=Math.sin(p*Math.PI)*(.12+.43*speed);
          c.strokeStyle=i%5?'#e3faff':'#ffe5a9';c.lineWidth=.65+p;
          c.beginPath();c.moveTo(cx+ax*d,cy+ay*d);c.lineTo(cx+ax*(d+l),cy+ay*(d+l));c.stroke();
        }
        c.restore();
        // Project the same two endpoints as the folds below. The moving air
        // carries older samples aft even when the pilot holds a steady aim.
        ribbons(c,hist,now,cx+(tilt*20*cs-tail*sn)*size,cy+(tilt*20*sn+tail*cs)*size,
          (58*cs+tilt*16*sn)*size,(58*sn-tilt*16*cs)*size,speed,720,r*(2.9+speed));
      }
      c.save();c.translate(cx,cy);c.rotate(tilt);c.scale(size,size);
      const warm=root.dataset.theme==='paper';
      const fold=(points,fill,edge='#254d65')=>{
        c.beginPath();for (let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
        c.closePath();c.fillStyle=fill;c.fill();c.lineJoin='round';c.strokeStyle=edge;c.lineWidth=1.05;c.stroke();
      };
      const tint=(a,b)=>{const g=c.createLinearGradient(0,-48,0,42);g.addColorStop(0,a);g.addColorStop(1,b);return g;};
      fold([0,tip,12,31,0,47,-12,31],warm?'#437579':'#335987');
      fold([0,tip,0,46,-9,30],warm?'#b0cfbb':'#86b1d4');
      for (const side of [-1,1]) {
        c.save();c.scale(side,1);
        const wing=58+side*tilt*20, back=tail-side*tilt*16;
        const lit=side===1;
        fold([0,tip,wing,back,7,20],tint('#fffef5',lit?(warm?'#fff0ce':'#e2f5ff'):(warm?'#9ac2bd':'#95bbdf')));
        fold([0,tip,7,20,1,38],lit?'#6695a9':'#f1f9f7');
        fold([6,-50,wing-6,back-2,wing-14,back-5],warm?'#c1874c':'#ecb961','#fff8da');
        c.restore();
      }
      c.restore();
      scenery.style.transform=still?'':`scale(1.022) rotate(${(-tilt*.035).toFixed(5)}rad)`;
    }
    function run(now) {
      frame=0;
      if(!canFly()||limited())return;
      const dt=stamp?clamp((now-stamp)*.001,0,.05):1/60;
      stamp=now;time+=dt;
      if(grip===null && time>manual) {
        u=.5+.265*Math.sin(time*.63);v=.55+.15*Math.sin(time*.91+.28);
      }
      const k=1-Math.exp(-dt*10);
      dx+=((u-x)*6-dx)*k;dy+=((v-y)*6-dy)*k;
      x=clamp(x+dx*dt,.12,.88);y=clamp(y+dy*dt,.2,.85);
      roll+=(clamp(dx*1.52,-.39,.39)-roll)*(1-Math.exp(-dt*6.4));
      distance+=dt*(.76+airspeed());
      draw(now,false);
      frame=requestAnimationFrame(run);
    }
    function syncFlight() {
      cancelAnimationFrame(frame);frame=stamp=0;hist.length=0;
      if(!canFly()) {
        grip=null;
        if(!active){scenery.style.transform='';canvas.width=canvas.height=1;}
        return;
      }
      w=canvas.clientWidth;h=canvas.clientHeight;
      if(!w||!h)return;
      const density=Math.min(1.5,devicePixelRatio,1800/w,1280/h);
      const pw=Math.round(w*density),ph=Math.round(h*density);
      if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
      c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      if(limited()){roll=dx=dy=0;draw(0,true);}
      else {draw(performance.now(),false);frame=requestAnimationFrame(run);}
    }
    const aim=(a,b)=>{
      if(!canFly())return;
      u=clamp(a,.13,.87);v=clamp(b,.22,.84);manual=time+3;
      if(limited()){x=u;y=v;draw(0,true);}
    };
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||!canFly())return;
      grip=e.pointerId;canvas.setPointerCapture(grip);aim(e.offsetX/w,e.offsetY/h);
    });
    canvas.addEventListener('pointermove',e=>{if(e.pointerId===grip)aim(e.offsetX/w,e.offsetY/h)});
    for(const event of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(event,e=>{
      if(e.pointerId===grip){grip=null;manual=time+1.45;}
    });
    canvas.addEventListener('steer',e=>{
      const key=e.detail;
      aim(u+.08*((key==='ArrowRight')-(key==='ArrowLeft')),v+.07*((key==='ArrowDown')-(key==='ArrowUp')));
    });
    const observer=new MutationObserver(syncFlight);
    observer.observe(root,{attributes:true,attributeFilter:['data-motion','data-game-paused','data-window-hidden','data-theme','data-ts-view','class']});
    new ResizeObserver(()=>{if(active)syncFlight()}).observe(canvas);
    motion.addEventListener('change',syncFlight);
    document.addEventListener('visibilitychange',syncFlight);
    window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);frame=stamp=0});
    window.addEventListener('pageshow',syncFlight);
    return {
      show(on){active=on;if(on){distance=time=manual=dx=dy=roll=0;x=u=.46;y=v=.57;}syncFlight();},
      pause(on){if(on!==paused){paused=on;syncFlight();}}
    };
  };
})();
