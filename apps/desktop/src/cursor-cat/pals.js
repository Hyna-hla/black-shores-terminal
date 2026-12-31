'use strict';
(() => {
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  const smooth=x=>x*x*(3-2*x);
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');

  class PalController {
    constructor({x,y,scale},preview,id){
      this.id=id;
      this.preview=preview;
      this.x=this.px=x;this.y=this.py=y;this.scale=scale;
      this.motion=new CompanionMotion(id);
      this.vx=this.vy=this.walk=this.phase=this.sway=this.look=this.tilt=0;
      this.velocity=0;this.side=1;this.cooldown=0;
      this.speed=this.turnRate=this.drive=this.run=this.brake=0;
      this.rub=this.nuzzle=0;
      this.yaw=id==='pig'?-.68:-.13;
      this.born=null;
      this.display={};
    }
    setBounds(w,h){
      if(w!==this.width||h!==this.height){this.cross=this.pet=null}
      this.width=w;this.height=h;this.aim();
    }
    setScale(scale){this.scale=scale;this.cross=this.pet=null;this.aim()}
    bounds(){
      const a=this.workArea||{x:0,y:0,width:this.width,height:this.height},s=this.scale;
      const w=Math.min(this.width-a.x,a.width),h=Math.min(this.height-a.y,a.height);
      const action=this.special?.action;
      const mx=Math.min(w/2,s*(action==='cool'||action==='poke'?97:this.id==='pig'?69:55));
      const my=Math.min(h/2,s*(action==='leap'||action==='console'?85:69));
      return {l:a.x+mx,r:a.x+w-mx,t:a.y+my,b:a.y+h-Math.min(h/2,68*s)};
    }
    aim(){
      if(this.pinDir||this.pet)return;
      const a=this.bounds(),s=this.scale;
      if(this.px>a.r-78*s)this.side=-1;
      else if(this.px<a.r-146*s)this.side=1;
      const center=this.preview&&!this.interactivePreview;
      const dx=this.side*(this.id==='pig'?76:63)*s;
      this.tx=clamp(center?this.width/2:this.px+dx,a.l,a.r);
      this.ty=clamp(center?this.height*.53:this.py+23*s,a.t,a.b);
    }
    endPet(now){
      if(!this.pet)return;
      this.pet=null;
      this.lastInput=now;
      this.aim();
    }
    // Reserve a short approach from the resting cursor to the crown. A pass
    // across the head must reverse direction before it earns a response.
    strokeHead(x,y,now){
      const s=this.scale,pig=this.id==='pig';
      let p=this.pet;
      if(p&&now>=p.until)return false;
      if(!p){
        if(this.born==null||now-(this.activeAt??this.born)<650)return false;
        p={x:this.x+(pig?18*Math.sin(this.yaw):0)*s,y:this.y-(pig?32:35)*s,
          fromX:this.px,fromY:this.py,opened:now,dir:0};
      }
      const dx=(x-p.x)/s,dy=(y-p.y)/s;
      // A straight horizontal move from rest passes just below the crown.
      // Yield as soon as the pointer has travelled without approaching it.
      // A stroke already inside the target may be perfectly horizontal.
      const height=Math.abs(p.fromY-p.y)/s;
      if(p.entered==null&&height>6&&Math.abs(x-p.fromX)>13*s&&
        Math.abs(dy)>height-.95&&Math.abs(dy)>6)return false;
      if(Math.abs(dx)>(pig?38:34)||Math.abs(dy)>21){
        if(p.entered!=null)return false;
        const vx=p.x-p.fromX,vy=p.y-p.fromY;
        const u=((x-p.fromX)*vx+(y-p.fromY)*vy)/(vx*vx+vy*vy||1);
        if(u<=0||u>=1||Math.hypot(x-p.fromX-vx*u,y-p.fromY-vy*u)>(10+12*u)*s)return false;
        p.until=Math.min(p.opened+430,now+96);
      }else{
        if(p.entered==null){p.entered=now;p.extreme=dx}
        // A normal move that stops on the head gets its cursor back promptly.
        if(!p.stroking)p.until=Math.min(p.entered+680,now+165);
        const travel=dx-p.extreme;
        if(p.dir*travel>0)p.extreme=dx;
        else if(Math.abs(travel)>=14){
          if(p.dir&&now-p.entered>=85){
            p.stroking=true;
            p.until=now+1120;
          }
          p.dir=Math.sign(travel);
          p.extreme=dx;
        }
        p.lean=clamp(dx/24,-1,1);
      }
      this.pet=p;
      this.tx=this.x;this.ty=this.y;
      return true;
    }
    pointerMove(x,y,now,passive=false){
      const free=!this.special&&!this.pinDir&&!this.motion.stroke&&!passive;
      const calm=!!reduced?.matches;
      const petting=free&&!calm&&!this.quiet&&!this.cross&&this.strokeHead(x,y,now);
      const old=this.side,s=this.scale;
      this.px=x;this.py=y;this.lastInput=now;
      if(petting)return;
      this.pet=null;
      this.aim();
      // A side change should not sweep the torso across the click target.
      // Only detour on a real crossing, never after a large pointer warp.
      if(!free||calm||Math.abs(this.x-x)>145*s)this.cross=null;
      else if(old!==this.side&&this.side*(this.x-x)<-12*s){
        const a=this.bounds(),dir=y+77*s<=a.b?1:-1;
        this.cross={x:this.x,y:this.y,start:now,dir};
      }
    }
    play(action,now,pinned=false){
      if(!Object.hasOwn(PalRig.clips[this.id],action))return;
      this.cross=this.pet=null;
      this.motion.clear();
      this.lastInput=now;
      this.special={action,start:now,pinned};
      this.aim();
    }
    cancel(now){
      this.cross=this.pet=null;
      this.motion.clear();this.special=null;this.lastInput=now;this.aim();
    }
    press(button,x,y,now){
      if(button==='right'){this.play(this.id==='pig'?'flop':'console',now);return}
      this.cross=this.pet=null;
      this.special=null;this.lastInput=now;this.aim();
      this.motion.press(this,button,x,y,now);
    }
    scroll(_dx,dy,now){
      if(!dy||now<this.cooldown)return;
      this.play(this.id==='pig'?'flip':'leap',now);
      this.cooldown=now+(this.id==='pig'?3220:1190);
    }
    update(dt,now){
      this.born??=now;
      const follow=(x,target,tau)=>x+(target-x)*(1-Math.exp(-dt/tau));
      const calm=!!reduced?.matches,s=this.scale,pig=this.id==='pig';
      let time=0,action='';
      if(this.special){
        const m=this.special,d=PalRig.clips[this.id][m.action];
        time=Math.max(0,(now-m.start)*.001);
        if(m.pinned)time%=d+.56;
        if(time<d)action=m.action;
        else if(!m.pinned){this.special=null;this.aim()}
      }
      if(this.pet&&(now>=this.pet.until||calm||this.quiet))this.endPet(now);
      const a=this.bounds(),x=this.x,y=this.y;
      const cross=this.cross;
      if(cross&&!calm){
        const u=smooth(clamp((now-cross.start)/245,0,1));
        const arc=Math.sin(Math.PI*u)*s*(cross.dir>0?55:-101);
        this.x=clamp(cross.x+(this.tx-cross.x)*u,a.l,a.r);
        this.y=clamp(cross.y+(this.ty-cross.y)*u+arc,a.t,a.b);
        if(u>=1)this.cross=null;
      }else{
        this.cross=null;
        this.x=follow(x,clamp(this.tx,a.l,a.r),this.pinDir?.1:.066);
        this.y=follow(y,clamp(this.ty,a.t,a.b),this.pinDir?.1:.066);
      }
      this.vx=(this.x-x)/dt;this.vy=(this.y-y)/dt;
      const speed=Math.hypot(this.vx,this.vy)/s;
      const free=!this.special&&!this.pinDir;
      const hit=this.motion.update(this,dt,now,free,calm);
      const px=clamp(this.x+hit.dx*s,a.l,a.r),py=clamp(this.y+hit.dy*s,a.t,a.b);
      // The overlay can sample the same mouse position for several frames.
      // Filter its speed before deriving cadence, never the pointer position.
      const mobile=free&&!this.motion.stroke&&!this.pet;
      const previous=this.speed;
      this.speed=follow(previous,mobile?Math.min(510,speed):0,speed>previous?.039:.031);
      if(this.speed>12)this.moving=true;
      if(this.speed<5||!mobile)this.moving=false;
      this.walk=follow(this.walk,+!!this.moving,this.moving?.052:.092);
      this.run=follow(this.run,smooth(clamp((this.speed-87)/188,0,1)),.061);
      const accel=clamp((this.speed-previous)/dt/2850,-1,1);
      this.drive=follow(this.drive,mobile?accel:0,.059);
      this.brake=follow(this.brake,mobile?Math.max(0,-accel):0,.086);
      this.velocity=follow(this.velocity,clamp(this.vx/(470*s),-1,1),.054);
      this.sway=follow(this.sway,this.velocity,.116);
      const interact=!this.preview||this.interactivePreview;
      this.look=follow(this.look,free&&interact?clamp((this.px-px)/(84*s),-1,1):0,.105);
      this.tilt=follow(this.tilt,free&&interact?clamp((this.py-py)/(92*s),-1,1):0,.105);
      let rest=(this.pinDir||-this.side)*(pig?.68:.145);
      if(!interact&&!this.pinDir)rest=pig?-.68:-.145;
      if(action==='flop'||action==='poke')rest=.73;
      if(action==='flip'||action==='boop')rest=-.68;
      if(action==='cool')rest=-.28;
      if(action==='console')rest=-.12;
      const contact=(hit.side||1)*(pig?.54:.21)*(1-hit.pair);
      const target=hit.amount>0?contact:cross?this.side*1.1:mobile&&this.moving?hit.yaw:rest;
      const diff=wrap(target-this.yaw);
      const delta=clamp(diff*(1-Math.exp(-dt/(hit.amount?.052:.068))),-15*dt,15*dt);
      this.yaw=wrap(this.yaw+delta);
      this.turnRate=follow(this.turnRate,mobile?delta/dt:0,.046);
      const turning=smooth(clamp((Math.abs(this.turnRate)-1.5)/9,0,1));
      const cadence=(pig?.90:1.06)+(pig?1.20:1.38)*Math.tanh(this.speed/74)+.89*this.run;
      const step=dt*Math.PI*2*(cadence+turning*.46);
      // Keep the diagonal pair through reversals. Finish the current half
      // cycle on a stop, so the next start never begins with a hanging paw.
      const left=(Math.PI-this.phase%Math.PI)%Math.PI;
      this.phase=(this.phase+(this.moving||turning>.15?step:Math.min(left,step*1.5)))%(2*Math.PI);
      const walk=Math.max(this.walk*(.24+.76*smooth(clamp(this.speed/49,0,1))),turning*.61);
      const travel=Math.min((pig?.39:.31)+this.run*.092,this.speed/((pig?111:106)*cadence))*this.walk;
      const stroking=this.pet?.stroking;
      this.rub=follow(this.rub,stroking?1:0,stroking?.086:.13);
      this.nuzzle=follow(this.nuzzle,stroking?this.pet.lean:0,.093);
      const state=hit.drag?'drag':this.motion.stroke?(hit.pair?'catch':'touch'):action||(stroking?'pet':this.walk>.16?'walk':'idle');
      if(state!=='idle'||speed>3||Math.abs(diff)>.015)this.activeAt=now;
      const restLevel=clamp((now-(this.activeAt??this.born)-260)/550,0,1);
      const clock=(now-this.born)*.001;
      const pose={clock,time:action?time:clock,action,now,hit,calm,walk,phase:this.phase,
        run:this.run,travel,bank:clamp(this.turnRate/12,-1,1),drive:this.drive,brake:this.brake,
        yaw:this.yaw,sway:this.sway,look:this.look,tilt:this.tilt,
        rub:calm||!free||this.motion.stroke?0:this.rub,nuzzle:this.nuzzle,side:this.side};
      return {x:px,y:py,scale:s,state,rest:restLevel,id:this.id,pose,display:this.display,hotspot:{x:px,y:py+19*s}};
    }
  }
  window.PalController=PalController;
  window.drawPal=(ctx,p)=>{
    const v=p.pose, f=PalRig.sample(p.id,v.action,v.time,v);
    // A click can interrupt an upside-down roll. Return through the closest
    // angle from the last displayed skeleton without delaying the input.
    const cache=p.display;
    if(cache.action && cache.action!==v.action && v.now-cache.now<210){
      cache.from=cache.last;cache.start=v.now;
    }
    if(cache.from){
      const u=clamp((v.now-cache.start)/138,0,1),w=(1-u)*(1-u)*(1+2*u);
      for(const [name,target] of Object.entries(f.joints)){
        const from=cache.from[name];
        for(let i=0;i<target.length;i++){
          const diff=(from[i]??(i>5?1:0))-target[i];
          target[i]+=w*(i<3?wrap(diff):diff);
        }
      }
      if(u>=1)cache.from=null;
    }
    cache.last=f.joints;cache.action=v.action;cache.now=v.now;
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const frame=PalRenderer.frameFor(p.id,f,v);
    if(frame){
      PalProps.behind(ctx,f,v);
      ctx.save();ctx.globalAlpha*=f.opacity;
      PalRenderer.draw(ctx,frame);
      ctx.restore();
      PalProps.front(ctx,f,v);
    }else window.CursorPostures?.draw(ctx,p.id,0,0,1);
    ctx.restore();
  };
})();
