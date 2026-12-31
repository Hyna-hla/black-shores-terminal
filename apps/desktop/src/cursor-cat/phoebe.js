'use strict';
(() => {
  const base = document.currentScript.src;
  const clips = {rainbow:['Rainbow',3.4],sit:['Sit',5.6],shoo:['Shoo',3.2],wish:['Wish',3]};
  const clamp = (x,a,b)=>Math.max(a,Math.min(b,x));
  const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
  const mix=(a,b,t)=>a+(b-a)*t;
  const env=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let player,loading,lastFrame,due,failed=false,previous,owner;
  let atlas,gameAtlas,frame,anchorsLoading=false;
  function sheet(name){
    const image=new Image();
    image.src=new URL(name,base).href;
    return image;
  }
  function moduleForWindow(){
    if(window.PhoebeGL)return Promise.resolve(window.PhoebeGL);
    if(frame?.contentWindow?.PhoebeGL)return Promise.resolve(frame.contentWindow.PhoebeGL);
    return new Promise((resolve,reject)=>{
      // The settings shell owns Three r166. The skinned player and its shader
      // use r180. A disposable, same-origin child owns only the latter.
      if(window.__THREE__){
        const host=frame=document.createElement('iframe');
        host.hidden=true;
        host.title='菲比模型';
        host.src=new URL('phoebe-renderer.html',base).href;
        host.onload=()=>{
          try{resolve(host.contentWindow.PhoebeGL)}catch(e){reject(e)}
        };
        host.onerror=()=>reject(Error('Phoebe frame failed to load'));
        document.body.append(host);
        return;
      }
      const script=document.createElement('script');
      script.src=new URL('phoebe-player.js',base).href;
      script.onerror=()=>{script.remove();reject(Error('Phoebe renderer failed to load'))};
      script.onload=()=>{script.remove();resolve(window.PhoebeGL)};
      document.head.append(script);
    });
  }
  function prepare(){
    if(loading)return;
    const job=loading={};
    moduleForWindow().then(mod=>{
      if(loading===job)return mod.create(225);
    }).then(result=>{
      if(loading!==job){dispose(result);return}
      player=result;
      failed=false;previous=atlas=gameAtlas=null;
      player.canvas.addEventListener('webglcontextlost',e=>{
        if(player!==result)return;
        e.preventDefault();
        // Three rebuilds its renderer on restore, but the ink pass and
        // skinned materials still hold handles from the lost context.
        // Dispose them now, while the old context still owns those handles.
        failed=true;player=null;
        result.dispose();
      },{once:true});
      player.canvas.addEventListener('webglcontextrestored',()=>{
        retire(result.canvas);
        if(loading===job){loading=null;prepare()}
      },{once:true});
    }).catch(e=>{
      if(loading!==job)return;
      failed=true;
      console.warn('菲比使用预渲染动作',e.message);
    });
  }
  function retire(canvas){
    const gl=canvas.getContext('webgl2');
    if(gl&&!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  function dispose(old){
    if(!old)return;
    old.dispose();
    retire(old.canvas);
  }
  function release(){
    const old=player;
    loading=player=previous=owner=atlas=gameAtlas=null;
    failed=false;
    dispose(old);
    frame?.remove();frame=null;
  }
  function loadAnchors(){
    if(anchorsLoading||window.PhoebeAnchors)return;
    anchorsLoading=true;
    const points=document.createElement('script');
    points.src=new URL('phoebe-anchors.js',base).href;
    points.onload=points.onerror=()=>points.remove();
    document.head.append(points);
  }
  // Keep at most one short stroke. A shake and a loop must be distinguishable
  // even when a high-polling-rate mouse sends many points per display frame.
  class Gestures {
    constructor(){this.points=[];this.turns=[];this.wheels=[];this.reset(0,0)}
    reset(x,y){
      this.points.length=this.turns.length=this.wheels.length=0;
      this.extreme=x;this.axisY=y;this.direction=0;this.last=-Infinity;
    }
    move(x,y,now){
      if(now-this.last>320)this.reset(x,y);
      this.last=now;
      const p=this.points,prev=p.at(-1);
      if(prev&&Math.hypot(x-prev.x,y-prev.y)<4)return;
      if(prev&&Math.hypot(x-prev.x,y-prev.y)>260){this.reset(x,y);this.last=now}
      p.push({x,y,now});
      // A 360 px diameter loop can have 283 accepted points at 4 px spacing.
      // Retain its beginning on high-refresh displays, plus a little hand jitter.
      while(p.length>320||p[0].now<now-1800)p.shift();
      if(p.length>=11&&this.loop(x,y,now))return 'wish';
      if(Math.abs(y-this.axisY)>35){
        this.direction=0;this.axisY=y;this.extreme=x;this.turns.length=0;return;
      }
      const dx=x-this.extreme;
      if(this.direction*dx>0){this.extreme=x;return}
      if(Math.abs(dx)<26)return;
      while(this.turns.length&&now-this.turns[0]>465)this.turns.shift();
      if(this.direction)this.turns.push(now);
      this.direction=Math.sign(dx);this.extreme=x;
      if(this.turns.length>=3)return 'rainbow';
    }
    loop(x,y,now){
      const p=this.points;
      let l=x,r=x,t=y,b=y,length=0;
      for(let i=p.length-2;i>=0;i--){
        const q=p[i],n=p[i+1];
        length+=Math.hypot(n.x-q.x,n.y-q.y);
        l=Math.min(l,q.x);r=Math.max(r,q.x);t=Math.min(t,q.y);b=Math.max(b,q.y);
        const w=r-l,h=b-t;
        if(Math.max(w,h)>360||length>2.05*720)break;
        if(now-q.now<235||p.length-i<11||Math.min(w,h)<48||Math.min(w,h)<.59*Math.max(w,h))continue;
        if(Math.hypot(q.x-x,q.y-y)>.21*Math.min(w,h)||length<1.23*(w+h)||length>2.05*(w+h))continue;
        const cx=(r+l)/2,cy=(b+t)/2;
        let angle=0,travel=0,ox=0,oy=0,valid=true;
        for(let j=i;j<p.length;j++){
          const dx=2*(p[j].x-cx)/w,dy=2*(p[j].y-cy)/h;
          const rr=dx*dx+dy*dy;
          if(rr<.30||rr>1.73){valid=false;break}
          if(j!==i){
            const a=Math.atan2(ox*dy-oy*dx,ox*dx+oy*dy);
            angle+=a;travel+=Math.abs(a);
          }
          ox=dx;oy=dy;
        }
        if(valid&&Math.abs(angle)>5.75&&Math.abs(angle)>.82*travel)return true;
      }
      return false;
    }
    wheel(delta,now){
      if(!Number.isFinite(delta)||!delta)return false;
      const q=this.wheels;
      if(q.length&&Math.sign(delta)!==Math.sign(q.at(-1).delta))q.length=0;
      while(q.length&&(q[0].now<now-900||q.length>=128))q.shift();
      q.push({delta,now});
      return q.length>=3&&q.reduce((a,e)=>a+Math.min(360,Math.abs(e.delta)),0)>=840;
    }
  }
  class PhoebeController {
    constructor({x,y,scale},preview){
      this.motion=new CompanionMotion('phoebe');
      this.gestures=new Gestures();this.frameKey={};
      this.x=this.px=x;this.y=this.py=y;this.scale=scale;this.preview=preview;
      this.vx=this.vy=this.stride=this.weight=this.lean=this.bob=0;
      this.side=1;this.gaze={x:0,y:0};
      this.dodgeUntil=this.cooldown=this.pat=this.strokeX=this.patUntil=0;
      this.lastWink=this.lastTouch=this.rubAt=-Infinity;
      this.opacity=1;
      prepare();
    }
    setBounds(w,h){this.width=w;this.height=h;this.aim()}
    setScale(s){this.scale=s;this.aim()}
    bounds(wide=false){
      const a=this.workArea,s=this.scale;
      const x=a?.x??0,y=a?.y??0;
      const w=Math.min(a?.width??this.width,this.width-x);
      const h=Math.min(a?.height??this.height,this.height-y);
      const mx=Math.min(w/2,54*s),my=Math.min(h/2,69*s);
      return {l:x+mx,r:x+w-Math.min(w/2,(wide?112:54)*s),t:y+my,b:y+h-my};
    }
    aim(){
      if(this.pinDir||this.special?.seated)return;
      const s=this.scale,a=this.bounds();
      if(this.game){
        // Keep the entire play area visible, even in a monitor corner.
        const l=a.l-54*s,r=a.r+54*s,t=a.t-69*s,b=a.b+69*s;
        const mx=Math.min((r-l)/2,100*s),my=Math.min((b-t)/2,92*s);
        this.tx=clamp(this.preview?(l+r)/2:this.gameX,l+mx,r-mx);
        this.ty=clamp(this.preview?(t+b)/2+Math.min(8*s,(b-t)/15):this.gameY,t+my,b-69*s);
        return;
      }
      const old=this.side;
      if(this.px>a.r-92*s)this.side=-1;
      else if(this.px<a.r-174*s)this.side=1;
      // Take a shallow arc around the pointer when the available side changes.
      if(old!==this.side&&Number.isFinite(this.lastInput)&&!this.preview&&!this.dodgeUntil){
        this.cross={start:this.lastInput,dir:this.py+97*s<a.b?1:-1};
      }
      const centered=this.preview&&!this.interactivePreview;
      const ox=centered?0:this.side*(this.preview?58:68)*s,oy=centered?0:21*s;
      this.tx=clamp(this.px+ox,a.l,a.r);
      this.ty=clamp(this.py+oy,a.t,a.b);
      if(this.dodgeUntil){
        // Keep the context menu clear even while the user moves down its rows.
        const g=this.dodge;
        this.tx=clamp(g.x+(g.x-a.l>=73*s?-88:83)*s,a.l,a.r);
        this.ty=clamp(g.y+(g.y-a.t>=65*s?-85:68)*s,a.t,a.b);
      }
    }
    rise(now,moving=false){
      if(!this.special?.seated)return;
      const age=(now-this.special.start)/1000;
      // An interrupted descent reverses from the current pose. Once settled,
      // use the authored stand-up ending rather than replaying the sit down.
      this.special={action:'sit',start:now,exit:Math.max(0,this.special.auto?Math.min(age,1.35):age),auto:false};
      this.patUntil=0;this.cooldown=moving?now:now+390;this.aim();
    }
    seatedMove(x,y,now){
      const s=this.scale,dx=(x-this.x)/s,dy=(y-this.y)/s;
      const age=now-this.special.start;
      const onHat=dx*dx/(51*51)+(dy+37)*(dy+37)/(27*27)<1.1;
      if(onHat&&age>760&&!this.quiet){
        const d=this.rubAt>now-350?x-this.rubX:0;
        this.rubAt=now;this.rubX=x;
        if(!this.rubDir||Math.sign(this.rubDir)===Math.sign(d))this.rubDir=(this.rubDir||0)+d;
        else this.rubDir=d;
        if(Math.abs(this.rubDir)>9*s){
          if(this.patUntil<now)this.patStart=now;
          this.patUntil=now+695;this.strokeTarget=clamp(dx/32,-1,1);
          this.rubDir=0;
        }
        return true;
      }
      this.rubAt=-Infinity;this.rubDir=0;
      const ux=(x-this.anchorX)/s,uy=(y-this.anchorY)/s;
      if(Math.hypot(ux,uy)<=Math.max(12/s,18))return true;
      // Only reserve the approach to the brim, including a diagonal approach
      // from a corner or the taskbar where the actor is clamped to the work area.
      if(!this.quiet){
        if(onHat)return true;
        const vx=(this.x-this.anchorX)/s,vy=(this.y-this.anchorY)/s-37;
        const t=clamp((ux*vx+uy*vy)/Math.max(1,vx*vx+vy*vy),0,1);
        if(Math.hypot(ux-t*vx,uy-t*vy)<18+9*t)return true;
      }
      return !this.special.auto&&this.preview;
    }
    pointerMove(x,y,now,passive=false){
      this.px=x;this.py=y;this.lastInput=now;
      if(this.game){if(!passive)this.gamePointer(x,y,now,false);return}
      if(this.special?.seated){
        if(!passive&&this.seatedMove(x,y,now))return;
        this.rise(now,!passive);
      }
      this.aim();
      if(passive||this.pinDir||this.motion.stroke?.held||this.dodgeUntil||now<this.cooldown||
          (this.special&&this.special.exit==null)||this.quiet||reduced?.matches){
        this.gestures.reset(x,y);return;
      }
      const act=this.gestures.move(x,y,now);
      if(act){
        this.play(act,now);
        this.special.gesture=true;
      }
    }
    play(action,now,pinned=false){
      if(!pinned&&(action==='bubble'||action==='peek')){
        this.cancel(now);
        this.game=PhoebeGames.create(action,now);
        if(failed)gameAtlas??=sheet('phoebe-games.webp');
        this.gameX=this.px+this.side*90*this.scale;
        this.gameY=this.py+12*this.scale;
        this.aim();
        return;
      }
      if(!Object.hasOwn(clips,action))return;
      this.game?.cancel();this.game=null;
      this.lastInput=now;this.dodgeUntil=0;this.cross=null;
      this.gestures.reset(this.px,this.py);this.cooldown=now+clips[action][1]*1000;
      this.patUntil=0;this.pat=0;this.rubAt=-Infinity;this.lastTouch=-Infinity;this.fly=null;
      this.special={action,start:now,pinned};
      this.motion.clear();this.aim();
      if(action==='sit'&&!pinned){
        this.anchorX=this.px;this.anchorY=this.py;
        this.special.seated=true;
      }
    }
    cancel(now){
      this.game?.cancel();this.game=null;
      this.special=null;this.lastInput=now;this.cooldown=this.dodgeUntil=this.patUntil=0;
      this.pat=0;this.lastTouch=-Infinity;this.cross=null;this.fly=null;
      this.motion.clear();this.gestures.reset(this.px,this.py);this.aim();
    }
    gamePointer(x,y,now,pressed){
      this.px=x;this.py=y;this.lastInput=now;
      this.game.pointer((x-this.x)/this.scale,(y-this.y)/this.scale,now,pressed);
    }
    scroll(_x,delta,now){
      this.lastInput=now;
      if(this.quiet||this.dodgeUntil||this.motion.stroke?.held)return;
      if(this.preview){if(this.special?.action!=='shoo')this.play('shoo',now);return}
      if(this.special?.auto)this.rise(now);
      if(now<this.cooldown||reduced?.matches)return;
      if(this.gestures.wheel(delta,now))this.play('shoo',now);
    }
    press(button,x,y,now){
      this.lastInput=now;
      if(button==='right'){
        if(this.preview&&!this.quiet){this.play('rainbow',now);return}
        this.cancel(now);this.dodgeUntil=now+2500;this.dodge={x,y};this.aim();return;
      }
      if(this.dodgeUntil){this.dodgeUntil=0;this.aim()}
      this.gestures.reset(x,y);this.cooldown=now+465;this.cross=null;
      if(this.special?.seated)this.rise(now);
      else if(this.special?.exit==null){this.special=null;this.aim()}
      this.motion.press(this,button,x,y,now);
      const paired=button==='both';
      this.wink=!paired&&now-this.lastWink>2300;
      if(this.wink)this.lastWink=now;
      this.lastTouch=now;this.paired=paired;this.fly=null;
    }
    sampleClip(now,calm){
      const idle={clip:'Idle',time:((now-this.born)*.001*(calm?.55:1))%4.8};
      if(this.game){
        const game=this.game.sample(now);
        if(game)return {clip:game.clip,time:game.time,game};
        this.cancel(now);this.cooldown=now+320;
        return idle;
      }
      if(!this.special)return idle;
      const {action,start,pinned,auto,exit}=this.special,[name,length]=clips[action];
      let age=Math.max(0,(now-start)*.001);
      if(exit!=null){
        if(exit<1.32)age=age>=exit/4?length:exit-age*4;
        else age=Math.max(4.58,exit>4.58&&exit<5.6?exit:4.58)+age*3.35;
      }else if(pinned||auto){
        if(action==='sit'&&age>=1.35)age=1.35+(age-1.35)%3.22;
        else if(action==='wish'){
          age%=5.2;if(age>=length)return idle;
        }else age%=length;
      }
      if(age>=length){this.special=null;this.aim();return idle}
      return {clip:name,time:age};
    }
    update(dt,now){
      const s=this.scale,calm=!!reduced?.matches;
      const follow=(a,b,k)=>mix(a,b,1-Math.exp(-dt/k));
      this.born??=now;this.lastInput??=now;
      if(this.dodgeUntil&&now>=this.dodgeUntil){this.dodgeUntil=0;this.aim()}
      if(!this.autoSit&&this.special?.auto)this.rise(now);
      if(this.autoSit&&!this.game&&!this.preview&&!this.pinDir&&!this.special&&!this.motion.stroke&&now-this.lastInput>=18000){
        this.anchorX=this.px;this.anchorY=this.py;this.gestures.reset(this.px,this.py);
        this.special={action:'sit',start:now,auto:true,seated:true};
      }
      const {clip,time,game}=this.sampleClip(now,calm);
      const normal=clip==='Idle';
      const a=this.bounds(clip==='Rainbow');
      if(clip==='Wish')a.r=Math.max(a.l,a.r-27*s);
      const target=clamp(this.tx,a.l,a.r);
      const x=this.x,y=this.y;
      const arc=this.cross&&!calm?this.cross.dir*66*s*env(now-this.cross.start,0,70,108,270):0;
      if(this.cross&&now-this.cross.start>=270)this.cross=null;
      const tau=this.pinDir?.094:this.dodgeUntil?.045:.058;
      this.x=follow(x,target,tau);
      this.y=follow(y,clamp(this.ty+arc,a.t,a.b),tau);
      this.vx=(this.x-x)/dt;this.vy=(this.y-y)/dt;
      const motion=this.motion;
      const hit=motion.update(this,dt,now,normal&&!this.pinDir,calm);
      const speed=Math.hypot(this.vx,this.vy)/s;
      this.pat=follow(this.pat,now<this.patUntil&&!this.quiet?1:0,now<this.patUntil?.090:.165);
      this.strokeX=follow(this.strokeX,this.strokeTarget||0,.085);
      this.opacity=follow(this.opacity,this.dodgeUntil?.38:1,this.dodgeUntil?.068:.123);
      const offset=calm&&!hit.paper?.16:1;
      const px=clamp(this.x+hit.dx*s*offset,a.l,a.r),py=clamp(this.y+hit.dy*s*offset,a.t,a.b);
      const gx=(this.px-px)/s,gy=(py-this.py)/s;
      const drift=calm?0:.055*Math.sin(now*.0021)+.035*Math.sin(now*.0047);
      let lookX=clamp(gx/79+drift,-1,1),lookY=clamp(gy/72+drift*.53,-1,1);
      if(game){
        lookX=game.gaze.x;lookY=game.gaze.y;
      }else if(clip==='Wish'){
        lookX=.87*env(time,.80,1.16,1.88,2.36);
        lookY=-.78*env(time,.21,.49,.77,.95)+.84*env(time,.92,1.32,1.80,2.45);
      }
      this.gaze.x=follow(this.gaze.x,lookX,.083);
      this.gaze.y=follow(this.gaze.y,lookY,.099);
      const age=now-this.lastTouch;
      const free=normal&&!motion.stroke&&!this.pinDir;
      this.lean=follow(this.lean,free&&!calm?Math.tanh(this.vx/(510*s)):0,.097);
      this.bob=follow(this.bob,free&&!calm?Math.tanh(this.vy/(510*s)):0,.11);
      this.weight=follow(this.weight,free?clamp((speed-7)/92,0,calm?.46:1):0,.064);
      this.stride=(this.stride+dt*(.76+Math.min(1.34,speed*.0027))*this.weight)%.8;
      hit.actor=this.frameKey;hit.exiting=this.special?.exit!=null;
      const active=(normal||hit.exiting)&&!hit.paper;
      const holding=!!motion.stroke?.held&&age>330;
      const dragging=!!(hit.drag&&motion.stroke?.held);
      const warm=active?Math.max(env(age,0,118,245,545)*(this.paired?1:.79),holding?.55:0):0;
      const twinkle=active&&!calm&&!this.quiet&&this.wink&&!hit.drag?env(age,45,130,204,335):0;
      hit.wink=twinkle?twinkle*hit.side:0;hit.joy=game?.joy??warm;
      hit.game=game;
      hit.pat=clip==='Sit'?this.pat*(hit.exiting?1-hit.amount:1):0;hit.patAge=now-(this.patStart??now);
      hit.strokeX=this.strokeX;hit.gleam=Math.max(warm,hit.pat);
      hit.lean=this.lean;hit.bob=this.bob;hit.clock=now*.001;hit.gaze=this.gaze;
      hit.held=!!motion.stroke?.held;hit.calm=calm;hit.quiet=this.quiet;
      hit.touchAge=age;hit.paired=this.paired;
      hit.letGo=Number.isFinite(motion.stroke?.up)?now-motion.stroke.up:Infinity;
      if(active&&!calm&&!this.quiet&&hit.drag&&!hit.held&&hit.letGo<190&&age-hit.letGo>=320&&!this.fly){
        this.fly={at:now-hit.letGo,x:hit.x,y:hit.y,side:hit.side};
      }
      if(this.fly&&(!active||now-this.fly.at>585))this.fly=null;
      if(this.fly){
        hit.fly={u:clamp((now-this.fly.at)/580,0,1),side:this.fly.side,
          x:clamp((this.fly.x-px)/s,-87,87),y:clamp((this.fly.y-py)/s,-85,85)};
        hit.gleam=Math.max(hit.gleam,1-hit.fly.u);
      }
      const still=speed<3&&this.weight<.03&&!motion.stroke&&!this.fly&&this.pat<.015&&age>560&&
        Math.abs(this.opacity-(this.dodgeUntil?.38:1))<.01&&
        (normal||clip==='Sit'&&time>=1.34&&time<4.59&&this.special?.exit==null);
      if(!still)this.activeAt=now;
      const rest=still?clamp((now-(this.activeAt??this.born)-260)/540,0,1):0;
      // An input takes the lead immediately, even during the last few frames
      // of standing up. Only a stationary seated pose offers the hat hint.
      const state=game?(game.phase==='won'?(game.action==='bubble'?'pop':'found'):
        game.phase==='miss'?(game.action==='bubble'?'escape':'miss'):game.action):
        this.dodgeUntil?'dodge':dragging?'drag':
        motion.stroke?(motion.stroke.pair?'catch':'touch'):
        hit.exiting?(speed>15?'walk':'idle'):hit.pat>.12?'pat':
        this.special?.action||(this.weight>.15?'walk':'idle');
      return {x:px,y:py,scale:s,rest,state,opacity:this.opacity,owner:this.frameKey,
        pose:{clip,time,hit,weight:this.weight,phase:this.stride,now},hotspot:{x:px,y:py+14*s}};
    }
  }
  window.PhoebeController=PhoebeController;
  const gameFrames={};
  let offset=0;
  for(const [clip,count,length] of window.PhoebeGames?.clips||[]){
    gameFrames[clip]=[offset,count,length];offset+=count;
  }
  function backup(ctx,p,unit) {
    const {clip,time,weight,phase,hit}=p.pose;
    // Avoid decoding the 3510 × 3600 fallback during a healthy GPU startup.
    if(failed)loadAnchors();
    const image=failed?(hit.game?(gameAtlas??=sheet('phoebe-games.webp')):(atlas??=sheet('phoebe-fallback.webp'))):null;
    if(!image?.naturalWidth){
      window.CursorPostures?.draw(ctx,'phoebe',p.x,p.y,p.scale);
      return;
    }
    const walk=clip==='Idle'&&weight>.28;
    const [start,count,duration]=gameFrames[clip]||{Idle:[0,12,4.8],Walk:[12,10,.8],Rainbow:[22,41,3.4],Sit:[63,56,5.6],Shoo:[119,39,3.2],Wish:[158,36,3]}[walk?'Walk':clip];
    let frame=start+clamp(Math.floor((walk?phase:time)*count/duration),0,count-1);
    if(walk&&Math.abs(hit.yaw)>.28)frame+=(hit.yaw<0?240:250)-start;
    if((clip==='Idle'||hit.exiting)&&hit.amount>.07){
      const both=hit.pair>.5;
      const closed=both?hit.age>=75&&hit.age<312:Math.abs(hit.wink)>.38;
      if(closed)frame=(both?208:hit.side>0?201:194)+Math.round(hit.amount*6);
      else frame=(both?230:hit.side>0?225:220)+Math.round(hit.amount*4);
    }else if(clip==='Sit'&&hit.pat>.12)frame=(hit.strokeX<0?235:215)+Math.round(hit.pat*4);
    ctx.drawImage(image,(frame%13)*270,Math.floor(frame/13)*180,270,180,p.x-1.08*unit,p.y-.72*unit,unit*2.16,unit*1.44);
    const q=window.PhoebeAnchors?.[frame+(hit.game?260:0)];
    if(q){
      const at=i=>({x:q[i]*.001,y:q[i+1]*.001});
      return {left:at(0),right:at(2),clip:at(4),mouth:at(6),eyeLeft:at(8),eyeRight:at(10)};
    }
  }
  window.drawPhoebe=(ctx,p)=>{
    if(!loading)prepare();
    const {clip,time,hit,weight,phase,now}=p.pose;
    const unit=103*p.scale;
    ctx.save();
    ctx.globalAlpha*=p.opacity;
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    if(player&&!failed){
      const period=1000/(60-48*p.rest);
      const changed=previous!==clip||p.owner!==owner||now<lastFrame;
      if(changed||now>=due-1||now-lastFrame>=period-1){
        try{
          player.sample(clip,time,hit.yaw,.084,weight,phase,hit,PhoebeLight.emission);
          due=changed||!due?now+period:clamp(due+period,now+.45*period,now+period);
          previous=clip;lastFrame=now;owner=p.owner;
        }catch(err){failed=true;console.warn('菲比切换到预渲染动作',err.message)}
      }
    }
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
    PhoebeLight.ground(ctx,p,player&&!failed?player.anchors:null);ctx.restore();
    if(player&&!failed)ctx.drawImage(player.canvas,p.x-1.08*unit,p.y-.72*unit,2.16*unit,1.44*unit);
    const anchors=player&&!failed?player.anchors:backup(ctx,p,unit);
    ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
    PhoebeLight.front(ctx,p,anchors);
    if(hit.game)PhoebeGames.draw(ctx,hit.game,anchors,hit.calm);
    ctx.restore();
  };
  window.drawPhoebe.release=release;
})();
