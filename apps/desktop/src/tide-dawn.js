'use strict';
// Use the original lighthouse paths and the original transport. The classic replay remains separate.
window.ShoreDawn=(()=>{
  const pi=Math.PI, tau=pi*2;
  const clamp=n=>Math.max(0,Math.min(n,1)), smooth=x=>(x=clamp(x),x*x*(3-2*x));
  const ramp=(a,b,t)=>smooth((t-a)/(b-a));
  const mix=(x,y,f)=>x+(y-x)*f;
  function draft(paths,p){
    if(!p.ink)return null;
    const cx=1304,cy=362;
    const dist=(x,y)=>Math.hypot(x-cx,(y-cy)*1.17);
    const line=(g,x,y,u,v)=>{g.moveTo(x,y);g.lineTo(u,v)};
    const groups=new Map();
    // Sort the existing facets by distance along the radial construction front.
    for(const [x,y,u,v,width,alpha,delay,speed,role] of paths){
      const length=Math.hypot(x-u,y-v);
      if(length<.18||!Number.isFinite(length))continue;
      const near=dist(x,y),far=dist(u,v),r=Math.min(near,far),layer=width>1.3?0:width>.9?1:2;
      const start=.038+.69*(1-Math.exp(-r*.0025))+Math.min(.12,delay*.078)+layer*.048;
      const span=.084+Math.min(.29,length*.00065)+speed*.042;
      const key=layer*2+Number(alpha<.57);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push([...(near<=far?[x,y,u,v]:[u,v,x,y]),start,span,length,role]);
    }
    for(const a of groups.values())a.sort((x,y)=>x[4]-y[4]);
    const anchors=[[1233,413],[1370,415],[1119,437],[1414,432],[1250,553],[1435,553],[1212,767],[1361,767],[1060,831],[1570,672],[762,613],[1019,530],[436,650],[1705,646],[1821,677]];
    const pins=[[1299,363,97],[1250,553,197],[1361,767,151],[1056,498,131],[1706,645,118],[772,613,140]];
    const glow=(g,x,y,r,alpha)=>{
      const gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,'#fff8e1');gr.addColorStop(.13,'#ffedc7df');gr.addColorStop(.34,p.gold+'73');gr.addColorStop(1,p.gold+'00');
      g.globalAlpha=alpha;g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);
    };
    const strokes=[[1119,437,1192,415,1320,456,1413,431,1445,443],[1250,553,1434,553],[771,842,1061,831,1212,767,1361,767,1570,672],[764,658,424,658,0,725],[1624,695,1706,645,1826,646]];
    const paint=(g,t,filled,fade)=>{
      if(t>=1.99)return;
      g.save();g.lineCap='round';g.lineJoin='round';
      const guide=ramp(0,.2,t)*(1-ramp(.77,1.52,t));
      const bright=p.night>.5?'#beeeff':'#e4f7ff';
      if(guide>.005){
        g.globalAlpha=.53*guide;g.strokeStyle=bright;g.lineWidth=1.25;g.beginPath();
        const reach=ramp(0,.5,t);
        line(g,cx,cy-251*reach,cx,cy+480*reach);
        line(g,cx-671*reach,cy,cx+656*reach,cy);
        g.stroke();g.setLineDash([8,7,2,7]);g.lineWidth=1.01;
        g.globalAlpha=guide*.66;g.strokeStyle=p.ink;g.beginPath();
        for(let i=1;i<pins.length;i++){
          const [x,y,r]=pins[i],f=ramp(.13+i*.052,.55+i*.072,t);
          line(g,x-r*f,y,x+r*f,y);line(g,x,y-1.24*r*f,x,y+1.1*r*f);
        }
        g.stroke();g.setLineDash([]);
        for(let j=0;j<3;j++){
          const radius=[107,154,241][j],f=ramp(j*.08,.82+j*.05,t),a=-.5*pi+.8*j+.29*t;
          g.globalAlpha=guide*(j===2?.32:.77);
          g.beginPath();g.lineWidth=j===0?1.7:1.22;g.strokeStyle=j===1?p.ink:bright;
          for(let i=0;i<4;i++){
            const from=a+i*pi/2;
            g.moveTo(cx+radius*Math.cos(from),cy+radius*Math.sin(from));
            g.arc(cx,cy,radius,from,from+f*(i%2===0?1.34:1.56));
          }
          g.stroke();
        }
        g.beginPath();g.strokeStyle=p.ink;g.globalAlpha=guide*.63;g.lineWidth=1.24;
        for(let i=0;i<96*reach;i++){
          const a=-pi/2+tau*i/96,r=i%12===0?175:i%4===0?166:161;
          line(g,cx+157*Math.cos(a),cy+157*Math.sin(a),cx+r*Math.cos(a),cy+r*Math.sin(a));
        }
        g.stroke();
        g.beginPath();g.strokeStyle=p.gold;g.globalAlpha=guide;g.lineWidth=2.3;
        g.arc(cx,cy,149,t*3.7-2.47,t*3.7-.73);g.stroke();
      }
      const dry=(1-filled*.92)*(1-fade),heads=[];
      for(const [key,segments] of groups){
        const layer=Math.floor(key/2);
        g.beginPath();
        for(const [x,y,u,v,start,span,length,role] of segments){
          if(t<start)break;
          const f=smooth((t-start)/span),hx=mix(x,u,f),hy=mix(y,v,f);
          line(g,x,y,hx,hy);
          if(f<1&&length>34&&layer<2)heads.push([hx,hy,mix(x,hx,.8),mix(y,hy,.8)]);
        }
        g.strokeStyle=layer<2?p.ink:p.fine;
        g.globalAlpha=[.94,.59,.76,.49,.67,.37][key]*dry;
        g.lineWidth=[2.38,1.94,1.58,1.24,1.02,.89][key];g.stroke();
      }
      if(heads.length){
        g.lineWidth=2.36;g.globalAlpha=dry*.94;g.strokeStyle=p.gold;g.beginPath();
        for(const [x,y,u,v] of heads)line(g,x,y,u,v);
        g.stroke();g.fillStyle='#fffbea';
        for(const [x,y] of heads)g.fillRect(x-1.95,y-1.95,3.9,3.9);
      }
      for(const [x,y] of anchors){
        const d=.064+.69*(1-Math.exp(-dist(x,y)*.0025));
        const f=ramp(d,d+.12,t)*(1-ramp(d+.15,d+.49,t));
        if(f<.02)continue;
        glow(g,x,y,17,f*.85);g.lineWidth=1.6;g.strokeStyle=bright;
        g.globalAlpha=f;g.beginPath();g.arc(x,y,4+8*f,0,tau);g.stroke();
      }
      // Sequentially light the actual railings, roofs and gallery corners as the ink resolves.

      for(let i=0;i<strokes.length;i++){
        const a=strokes[i],v=t-.54-i*.104;
        const progress=ramp(0,.59,v)*(a.length/2-1);
        if(!progress||v>1.04)continue;
        g.beginPath();g.moveTo(a[0],a[1]);
        let x=a[0],y=a[1];
        for(let j=0;j<progress;j++){
          const f=clamp(progress-j);x=mix(a[j*2],a[j*2+2],f);y=mix(a[j*2+1],a[j*2+3],f);g.lineTo(x,y);
        }
        const alpha=ramp(0,.09,v)*(1-ramp(.49,1.04,v));
        g.globalAlpha=alpha;g.strokeStyle='#fff7d9';g.lineWidth=2.1;g.stroke();
        glow(g,x,y,24,alpha);
      }
      g.restore();
    };
    paint.geometry={groups,pins,anchors,strokes};
    return paint;
  }
  // The fallback renderer finishes revealing at scene time 2.99 (clock 3.85).
  const fullTitle=2.99+.86, extra=fullTitle+2-4.18;
  const duration=5.92+extra,prepare=3.98+extra,depart=4.18+extra,arrive=5.80+extra;
  const flightTime=t=>Math.min(t,Math.max(fullTitle,t-extra));
  // Matching the same clock and low-sky colours avoids a jump on a 2D handoff.
  const sceneTime=t=>t<1.64 ? .66*t+.088*t*t : t<2.57 ? 1.3183+(t-1.64)*.348 :
    t<3.58 ? 1.642+(t-2.57)*1.069 : t-.86;
  function openingGradient({sky,water,night}){
    if(night>.82)return 'radial-gradient(ellipse at 42% 4%, #556586, #2c364e 40%,#10192a 86%)';
    return `linear-gradient(180deg,${sky[0]},${sky[1]} 30%,${sky[2]} 52%,${sky[3]} 61%,${water[1]} 66%,${water[2]} 80%,${water[3]})`;
  }
  function flight(args){
    const {stage,renderer}=args,cover=stage.parentElement;
    const policy=renderer.playback||window.ShoreSky.playback(stage);
    let blurred=!document.hasFocus(),sleeping=false,time=0,manual=false;
    const playback={...policy,visible:()=>!blurred&&policy.visible()};
    // Explicit replay can bypass the transport's automatic reduced-motion check.
    // Release its lock even in manual seek mode without starting a GPU warm-up.
    function end(){
      if(cover.isConnected && cover.style.pointerEvents!=='none' && (renderer.still||!playback.allowed())){
        cover.style.visibility='hidden';
        window.ShoreOpening?.skip?.();
      }
    }
    if(!playback.allowed()||renderer.still){
      cover.style.visibility='hidden';
      queueMicrotask(end);
      return {duration:.01,prepare:0,layout(){},show(){},next(){return .01},freeze(){},dispose(){}};
    }
    const route=animate({...args,playback});
    // The atlas owns the one RAF. Hold its clock on blur as well as hide,
    // including a manual seek that has no next tick to repaint on resume.
    function sync(){
      if(!playback.allowed()){route.freeze();end();return}
      if(!playback.visible()){sleeping=true;route.freeze()}
      else if(sleeping){sleeping=false;route.show(time,manual)}
    }
    const blur=()=>{blurred=true;sync()},focus=()=>{blurred=false;sync()};
    const disconnect=playback.observe(sync);
    window.addEventListener('blur',blur);
    window.addEventListener('focus',focus);
    return {...route,
      show(t,seeking){
        time=t;manual=seeking;
        if(playback.visible())route.show(t,seeking);
        else sleeping=true;
      },
      next(t,dt){return !playback.allowed()?route.duration:playback.visible()?route.next(t,dt):t},
      dispose(){
        window.removeEventListener('blur',blur);
        window.removeEventListener('focus',focus);
        disconnect();route.dispose();
      }
    };
  }
  function animate(args){
    const {logo,home,stage,skip,progress,renderer,playback}=args;
    const cover=stage.parentElement;
    if(renderer?.cape)return {...window.ShoreCape.flight(args,setCovered),lock};
    const c=renderer.palette,night=smooth(((c.night||0)-.28)/.54);
    let gpu;
    try{gpu=window.ShoreDawnGL?.create({...args,night,onContextChange})}
    catch(error){console.warn('Dawn GPU unavailable',error)}
    if(!gpu)return canvasFlight(args);
    const view=gpu.canvas;
    const gradient=openingGradient(c);
    let fallback=null,box,w,h,started=false,stable=0,warm=0,last=-1,active=false;
    let cx,cy,latest=0,seeking=false,visual={x:0,y:0,w:0,h:0};
    stage.style.display='none';logo.style.opacity='0';
    view.style.display='';view.style.opacity='0';view.style.willChange='opacity';stage.after(view);
    progress.style.transform='scaleX(0)';progress.style.willChange='transform,opacity';
    skip.style.willChange='opacity';cover.style.background=gradient;
    function layout(){
      if(fallback)return fallback.layout();
      box=home.getBoundingClientRect();cx=innerWidth*.5;cy=innerHeight*.5;
      w=Math.min(innerWidth*.52,innerHeight*.86,940);h=w*366/1327;
      if(!box.width||box.left<0)box={left:15,top:17,width:112,height:112*366/1327};
      last=-1;
    }
    function position(t){
      const u=ramp(depart,arrive,t),arch=Math.sin(pi*u);
      const s=mix(1,box.width/w,u)-.031*arch;
      visual.w=w*s;visual.h=h*s;
      visual.x=mix(cx,box.left+box.width*.5,u)+arch*cx*.114-visual.w*.5;
      visual.y=mix(cy,box.top+box.height*.5,u)-arch*cy*.153-visual.h*.5;
      return visual;
    }
    function setCovered(covered){
      if(window.ShoreDawn.covered===covered)return;
      window.ShoreDawn.covered=covered;
      window.ShorePlanet?.syncRunning?.();
    }
    function render(t){
      gpu.render(Math.min(3.68,sceneTime(t)),flightTime(t),position(t));
    }
    function useCanvas(){
      setCovered(false);
      cover.style.background='';stage.style.display='';view.style.display='none';
      fallback=canvasFlight(args);
      fallback.layout();
    }
    function onContextChange(available){
      if(!gpu||!cover.isConnected||cover.style.pointerEvents==='none')return;
      if(!available){
        useCanvas();
      }else{
        fallback?.dispose();fallback=null;
        stage.style.display='none';logo.style.opacity='0';view.style.display='';
        active=false;warm=0;started=started||latest>0;
        layout();
      }
      if(playback.visible())show(latest,seeking);
    }
    function show(t,manual){
      latest=t;seeking=manual;
      if(fallback)return fallback.show(t,manual);
      if(!manual&&!started&&(window.ShoreHarbor.pending(c)||!home.complete||!logo.complete||document.readyState==='loading'))return;
      try{
        if(!manual&&!started){
          if(!warm){
            // Exercise draw states before starting the clock. The home is
            // already laid out under the cover, including its first WebGL pass.
            layout();render(1.25);render(3.18);render(5.1);render(0);
            warm=performance.now();view.style.opacity='.001';
          }
          return;
        }
        if(t!==last){
          setCovered(t<4.45+extra);
          render(t);last=t;
        }
        if(!active||manual){
          view.style.opacity=String(Math.max(.001,ramp(0,.34,t)));
          cover.style.background=t<.34?gradient:'';
          active=t>=.34;
        }
        if(t>=prepare||manual)skip.style.opacity=String(1-ramp(prepare,4.42+extra,t));
        progress.style.transform='scaleX('+t/duration+')';
        if(t>=prepare||manual)progress.style.opacity=String(1-clamp((t-prepare)/(duration-prepare)));
      }catch(error){
        console.warn('Dawn canvas fallback',error);gpu.dispose();gpu=null;
        useCanvas();fallback.show(t,manual);
      }
    }
    function next(t,dt){
      if(fallback)return fallback.next(t,dt);
      if(!started){
        if(!warm)return 0;
        stable=dt<.012?stable+1:0;
        if((stable<8||performance.now()-warm<95)&&performance.now()-warm<640)return 0;
        layout();started=true;
        return 0;
      }
      return t+Math.min(dt,.066);
    }
    // The fixed overlay owns hit testing and the transport traps Tab and Esc.
    // Switching inert on thousands of descendants at landing invalidates the
    // whole page. Move focus and isolate the background for screen readers.
    function lock(app,signal){
      const previous=app.getAttribute('aria-hidden'),oldOpacity=home.style.opacity;
      home.style.opacity='.001';
      cover.tabIndex=-1;cover.setAttribute('aria-modal','true');
      cover.focus({preventScroll:true});
      app.setAttribute('aria-hidden','true');
      document.addEventListener('focusin',e=>{
        if(app.contains(e.target))cover.focus({preventScroll:true});
      },{capture:true,signal});
      window.addEventListener('keydown',e=>{
        if(!signal.aborted&&e.target?.id!=='shoreGlider')e.stopImmediatePropagation();
      },{capture:true,signal});
      signal.addEventListener('abort',()=>{
        setCovered(false);home.style.opacity=oldOpacity;
        if(previous==null)app.removeAttribute('aria-hidden');
        else app.setAttribute('aria-hidden',previous);
      },{once:true});
    }
    // Release the home under the opaque warm-up, keeping the original modal
    // input lock and logo target in place until the shared clock finishes.
    return {duration,prepare:0,lock,layout,show,next,freeze(){fallback?.freeze()},
      dispose(){gpu?.dispose();fallback?.dispose()}};
  }

  function canvasFlight({logo,home,stage,skip,progress,renderer}){
    const night=smooth(((renderer.palette?.night||0)-.28)/.54);
    const white=night>0?logo.cloneNode(false):null;
    if(white){
      white.alt='';white.setAttribute('aria-hidden','true');
      white.style.filter='brightness(.35) invert(1) hue-rotate(180deg) saturate(1.3) drop-shadow(0 2px 4px #0a18377a)';
      logo.after(white);
    }
    const marks=white?[logo,white]:[logo];
    const cover=stage.parentElement;
    const colors=renderer.palette;
    const gradient=openingGradient(colors);
    let covered=false;
    function fadeIn(t){
      const active=t<.34;
      if(covered!==active){cover.style.background=active?gradient:'';covered=active}
      return ramp(0,.34,t);
    }
    const span=duration-prepare;
    let centerX,centerY,w,h,box,timeline=[],lastTime=-1,paused=false;
    const key=t=>clamp((t-prepare)/span);
    function frame(t){
      const u=ramp(depart,arrive,t),arch=Math.sin(pi*u);
      const s=mix(1,box.width/w,u)-.031*arch;
      // The path uses the centre of the lettering. Its final bounds are the sidebar's real image box.
      const x=mix(centerX,box.left+box.width/2,u)+arch*centerX*.114;
      const y=mix(centerY,box.top+box.height/2,u)-arch*centerY*.153;
      return 'translate3d('+(x-w*s*.5).toFixed(3)+'px,'+(y-h*s*.5).toFixed(3)+'px,0) scale('+s.toFixed(6)+')';
    }
    function clear(){
      for(const a of timeline)a.cancel();
      timeline=[];paused=false;
    }
    function freeze(){
      for(const a of timeline)a.pause();
      paused=!!timeline.length;
    }
    function layout(){
      clear();lastTime=-1;box=home.getBoundingClientRect();
      centerX=innerWidth*.5;centerY=innerHeight*.5;
      w=Math.min(innerWidth*.52,innerHeight*.86,940);h=w*366/1327;
      if(!box.width||box.left<0)box={left:15,top:17,width:112,height:112*366/1327};
      if(white){white.style.width=w+'px';white.style.height=h+'px'}
    }
    function tween(el,frames,t){
      const a=el.animate(frames,{duration:span*1000,fill:'both',easing:'linear'});
      a.currentTime=key(t)*span*1000;timeline.push(a);
    }
    // Reveal the rail ink from the leading side. No grey crossfade over the light UI.
    const wipe=t=>'inset(0 0 0 '+(ramp(5.23,5.59,flightTime(t))*100).toFixed(2)+'%)';
    const backdrop=t=>1-ramp(4.95,5.81,flightTime(t));
    function launch(t){
      const frames=Array.from({length:121},(_,i)=>prepare+span*i/120);
      for(const g of marks)tween(g,frames.map(x=>g===white?
        {transform:frame(x),opacity:night,clipPath:wipe(x)}:{transform:frame(x),opacity:1}),t);
      tween(stage,frames.map(x=>({opacity:backdrop(x)})),t);
      tween(progress,[{transform:'scaleX('+prepare/duration+')',opacity:1},{transform:'scaleX(1)',opacity:0}],t);
      tween(skip,[{opacity:1},{opacity:0,offset:.23},{opacity:0}],t);
    }
    function show(t,manual){
      if(!manual&&window.ShoreHarbor.pending(colors)){
        if(!covered){
          fadeIn(0);stage.style.opacity='0';progress.style.transform='scaleX(0)';
          for(const g of marks)g.style.opacity='0';
        }
        return;
      }
      const opening=fadeIn(t);
      // Allow time for the architectural drawing; keep the original dissolve and wordmark beat.
      const time=sceneTime(t);
      if(renderer.palette)renderer.palette.elapsed=t;
      const drawTime=Math.min(time,3.68);
      if(lastTime!==drawTime){renderer.render(drawTime);lastTime=drawTime}
      if(!manual&&t>=prepare&&logo.animate){
        if(!timeline.length){
          for(const g of marks)g.style.maskImage='none';
          launch(t);
        }else if(paused){for(const a of timeline)a.play();paused=false}
        return;
      }
      if(timeline.length)clear();
      const reveal=ramp(2.01,2.99,time),opacity=ramp(2.01,2.43,time);
      for(const g of marks){
        g.style.opacity=String(opacity*(g===white?night:1));
        if(g===white)g.style.clipPath=wipe(t);
        g.style.maskImage=reveal>=1?'none':'linear-gradient(102deg,#000 '+(reveal*145-40)+'%,transparent '+(reveal*145-6)+'%)';
        g.style.transform=frame(t);
      }
      stage.style.opacity=String(opening*backdrop(t));
      skip.style.opacity=String(1-ramp(prepare,4.42+extra,t));
      progress.style.transform='scaleX('+t/duration+')';progress.style.opacity=String(1-key(t));
    }
    function next(t,dt){
      // If the main thread stalls during warm-up, do not discard the entire drawing.
      if(window.ShoreHarbor.pending(colors))return 0;
      const first=timeline[0];
      if(first&&first.currentTime!=null)return first.playState==='finished'?duration:Math.max(t,prepare+first.currentTime/1000);
      return t+Math.min(dt,.066);
    }
    return {duration,prepare,layout,show,next,freeze,dispose(){clear();white?.remove()}};
  }
  return {draft,flight,duration};
})();
