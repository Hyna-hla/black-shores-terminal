'use strict';
(() => {
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');

  class PalController {
    constructor({x,y,scale},preview,id){
      this.id=id;
      this.preview=preview;
      this.x=this.px=x;this.y=this.py=y;this.scale=scale;
      this.motion=new CompanionMotion(id);
      this.vx=this.vy=this.walk=this.phase=this.sway=this.look=this.tilt=0;
      this.velocity=0;this.side=1;this.cooldown=0;
      this.yaw=id==='pig'?-.68:-.13;
      this.born=null;
      this.display={};
    }
    setBounds(w,h){this.width=w;this.height=h;this.aim()}
    setScale(scale){this.scale=scale;this.aim()}
    bounds(){
      const a=this.workArea||{x:0,y:0,width:this.width,height:this.height},s=this.scale;
      const w=Math.min(this.width-a.x,a.width),h=Math.min(this.height-a.y,a.height);
      const action=this.special?.action;
      const mx=Math.min(w/2,s*(action==='cool'||action==='poke'?97:this.id==='pig'?69:55));
      const my=Math.min(h/2,s*(action==='leap'||action==='console'?85:69));
      return {l:a.x+mx,r:a.x+w-mx,t:a.y+my,b:a.y+h-Math.min(h/2,68*s)};
    }
    aim(){
      if(this.pinDir)return;
      const a=this.bounds(),s=this.scale;
      if(this.px>a.r-78*s)this.side=-1;
      else if(this.px<a.r-146*s)this.side=1;
      const center=this.preview&&!this.interactivePreview;
      const dx=this.side*(this.id==='pig'?76:63)*s;
      this.tx=clamp(center?this.width/2:this.px+dx,a.l,a.r);
      this.ty=clamp(center?this.height*.53:this.py+23*s,a.t,a.b);
    }
    pointerMove(x,y,now){
      this.px=x;this.py=y;this.lastInput=now;this.aim();
    }
    play(action,now,pinned=false){
      if(!Object.hasOwn(PalRig.clips[this.id],action))return;
      this.motion.clear();
      this.lastInput=now;
      this.special={action,start:now,pinned};
      this.aim();
    }
    cancel(now){
      this.motion.clear();this.special=null;this.lastInput=now;this.aim();
    }
    press(button,x,y,now){
      if(button==='right'){this.play(this.id==='pig'?'flop':'console',now);return}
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
      const a=this.bounds(),x=this.x,y=this.y;
      this.x=follow(x,clamp(this.tx,a.l,a.r),this.pinDir?.1:.066);
      this.y=follow(y,clamp(this.ty,a.t,a.b),this.pinDir?.1:.066);
      this.vx=(this.x-x)/dt;this.vy=(this.y-y)/dt;
      const speed=Math.hypot(this.vx,this.vy)/s;
      const free=!this.special&&!this.pinDir;
      const hit=this.motion.update(this,dt,now,free,calm);
      const px=clamp(this.x+hit.dx*s,a.l,a.r),py=clamp(this.y+hit.dy*s,a.t,a.b);
      this.walk=follow(this.walk,free&&!this.motion.stroke?clamp((speed-9)/105,0,1):0,.071);
      this.phase=(this.phase+dt*this.walk*(8.1+Math.min(13,speed*.022)))%(2*Math.PI);
      this.velocity=follow(this.velocity,clamp(this.vx/(470*s),-1,1),.054);
      this.sway=follow(this.sway,this.velocity,.116);
      const interact=!this.preview||this.interactivePreview;
      this.look=follow(this.look,free&&interact?clamp((this.px-px)/(84*s),-1,1):0,.105);
      this.tilt=follow(this.tilt,free&&interact?clamp((this.py-py)/(92*s),-1,1):0,.105);
      let rest=(this.pinDir||-this.side)*(pig?.68:.145);
      if(this.preview&&!this.pinDir)rest=pig?-.68:-.145;
      if(action==='flop'||action==='poke')rest=.73;
      if(action==='flip'||action==='boop')rest=-.68;
      if(action==='cool')rest=-.28;
      if(action==='console')rest=-.12;
      const contact=(hit.side||1)*(pig?.54:.21)*(1-hit.pair);
      const target=hit.amount>0?contact:free&&this.walk>.135?hit.yaw:rest;
      const diff=wrap(target-this.yaw);
      this.yaw=wrap(this.yaw+clamp(diff*(1-Math.exp(-dt/(hit.amount?.052:.085))),-15*dt,15*dt));
      const state=hit.drag?'drag':this.motion.stroke?(hit.pair?'catch':'touch'):action||(this.walk>.16?'walk':'idle');
      if(state!=='idle'||speed>3||Math.abs(diff)>.015)this.activeAt=now;
      const restLevel=clamp((now-(this.activeAt??this.born)-260)/550,0,1);
      const clock=(now-this.born)*.001;
      const pose={clock,time:action?time:clock,action,now,hit,calm,walk:this.walk,phase:this.phase,
        yaw:this.yaw,sway:this.sway,look:this.look,tilt:this.tilt};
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
    PalProps.behind(ctx,f,v);
    ctx.save();ctx.globalAlpha*=f.opacity;
    PalRenderer.draw(ctx,p.id,f,v);ctx.restore();
    PalProps.front(ctx,f,v);ctx.restore();
  };
})();