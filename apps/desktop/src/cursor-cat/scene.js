'use strict';

// Live CatCursor rig, not sprite playback. The grab and ball integrator follow
// Resources/desktop.js (MIT, see LICENSE). All time values passed in are ms.
(() => {
  const sin = Math.sin(CatRig.ELEVATION), cos = Math.cos(CatRig.ELEVATION);
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  // Skinned actors face +Z, screen down.
  // Turn the completed pose (including hair, tail and feet) around the vertical
  // axis in the ground plane. Follow the shortest arc through the rear seam.
  const mix = (a,b,f) => a+(b-a)*f;
  const smooth = t => { t=clamp(t,0,1); return t*t*(3-2*t); };
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  class CompanionMotion {
    constructor(kind) {
      this.catgirl=kind==='lucille';
      this.pal=kind==='pig'||kind==='aemeath'?kind:null;
      this.frontOnly=kind==='phoebe';
      this.yaw=this.head=this.rate=0;
      this.rest=1;
      this.stroke=null;
      this.lastSide=-1;
    }
    // Lucille and Yaya share a ground plane. Steer the root before sampling
    // the gait, so feet, hair and cloth all see the velocity of the detour.
    aimBeside(actor,now,passive) {
      const s=actor.scale, cat=this.catgirl;
      const a=this.area=limits(actor,cat?60:61,cat?72:74,cat?72:74);
      const side=actor.side, px=actor.px, py=actor.py;
      const offset=(cat?63:64)*s;
      if(px>a.r-offset)actor.side=-1;
      else if(px<a.r-offset-88*s)actor.side=1;
      actor.tx=clamp(px+(actor.preview?0:actor.side*offset),a.l,a.r);
      actor.ty=clamp(py+(actor.preview?0:33*s),a.t,a.b);
      if(now==null||passive||actor.preview||actor.pinDir||actor.den||actor.trip||this.stroke){
        this.turn=null;
        return;
      }
      if(this.turn&&Math.hypot(px-this.turn.px,py-this.turn.py)>96*s)this.turn=null;
      if(side===actor.side)return;
      const {x,y}=actor;
      this.turn=null;
      // A screen jump may have already taken the pointer past the actor.
      if((x-px)*side<12*s||Math.hypot(x-px,y-py)>150*s)return;
      const via=clamp(py+(py+80*s<=a.b?80:-70)*s,a.t,a.b);
      this.turn={start:now,x,y,px,py,bend:via-(y+actor.ty)/2};
    }
    chase(actor,dt,now,tx,ty,calm,excursion=false) {
      const {x,y,scale:s}=actor, cat=this.catgirl;
      if(calm||this.stroke||actor.pinDir||excursion)this.turn=null;
      const turn=this.turn;
      if(turn){
        const u=smooth((now-turn.start)/240);
        const a=this.area;
        actor.x=mix(turn.x,tx,u);
        actor.y=clamp(mix(turn.y,ty,u)+turn.bend*Math.sin(Math.PI*u),a.t,a.b);
        actor.vx=(actor.x-x)/dt;
        actor.vy=(actor.y-y)/dt;
        if(u===1)this.turn=null;
        return;
      }
      // Critically damped pursuit. Keep each rig's original spring and leash.
      const k=cat?(calm?38:21):(calm?39:20), decay=Math.exp(-k*dt);
      const leash=actor.trip?1:Math.max(1,Math.hypot(x-tx,y-ty)/((cat?214:225)*s));
      const dx=(x-tx)/leash,dy=(y-ty)/leash;
      const ax=actor.vx+k*dx,ay=actor.vy+k*dy;
      const h=cat?(actor.den?56:67-11*actor.fold):73;
      const a=limits(actor,cat?57:59,h,h);
      actor.x=clamp(tx+(dx+dt*ax)*decay,a.l,a.r);
      actor.y=clamp(ty+(dy+dt*ay)*decay,a.t,a.b);
      actor.vx=(actor.vx-dt*k*ax)*decay;
      actor.vy=(actor.vy-dt*k*ay)*decay;
    }
    press(actor,button,x,y,now) {
      const pair=button==='both',s=actor.scale;
      const dx=x-actor.x;
      const side= Math.abs(dx)>6*s ? Math.sign(dx) : -this.lastSide;
      this.lastSide=side;
      const prev=this.pose;
      this.stroke={pair,x,y,side,start:now,up:Infinity,drag:false,held:false,
        from:prev?.amount>0?prev:null};
    }
    drag(x,y){
      const hit=this.stroke;
      if(!hit||!hit.held) return;
      hit.drag=true;
      hit.x=x;hit.y=y;
    }
    release(now){
      const hit=this.stroke;
      if(hit&&hit.held){hit.held=false;hit.up=now}
    }
    clear(){this.stroke=null;this.pose=null}
    // Android moves the whole floating window. Feed that velocity into
    // the same gait without applying its translation a second time.
    velocity(actor,now) {
      const v=actor.windowVelocity;
      if(v&&now-v.when<104)return v;
      return {vx:actor.vx/actor.scale,vy:actor.vy/actor.scale};
    }
    update(actor,dt,now,free,calm) {
      const s=actor.scale,t=this.stroke,fast=this.catgirl;
      const {vx,vy}=this.velocity(actor,now),speed=Math.hypot(vx,vy);
      let amount=0,load=0,tap=0,rebound=0,age=0,aimX=0,aimY=0,flash=0,side=0,pair=0,dx=0,dy=0;
      if(t){
        age=Math.max(0,now-t.start);
        side=t.side;
        const impact=fast?131:155, lock=impact+(fast?49:54);
        const end=t.held?Infinity:t.drag?t.up-t.start:Math.max(lock,Number.isFinite(t.up)?t.up-t.start:0);
        const fade=1-smooth((age-end)/(fast?195:225));
        const contact=smooth((age-22)/(impact-26));
        const lead=smooth(age/(fast?91:110));
        if(t.from&&age>128)t.from=null;
        const old=t.from,blend=smooth(age/108);
        load=Math.sin(Math.PI*clamp(age/impact,0,1))**2;
        tap=Math.sin(Math.PI*clamp((age-impact+41)/103,0,1))**2;
        rebound=Math.sin(Math.PI*clamp((age-end)/151,0,1))**2;
        flash=clamp((age-impact+18)/202,0,1);
        amount=Math.max(lead*fade,(old?.amount||0)*(1-blend));
        pair=mix(old?.pair??+t.pair,+t.pair,blend);
        // Plant the leading hand just outside the torso. While dragging,
        // follow the moving grip without switching sides under a held mouse.
        const cord=this.frontOnly&&t.drag&&!t.paper&&!calm
          ? smooth((age-105)/152)*(14+Math.min(12,speed*.022)) : 0;
        const palm=this.pal==='pig'?52:this.pal==='aemeath'?37:fast?28.5:this.frontOnly?34+cord:30.5;
        const reachX=side*palm*(1-pair);
        const reachY=this.pal==='pig'?29+4*pair:this.pal==='aemeath'?10+9*pair:
          this.frontOnly?4.4+11.6*pair:(fast?12:10)+pair*10;
        const squish=calm?.38:1;
        const drive=contact*fade;
        const margin=this.frontOnly?68:55;
        const a=this.area||limits(actor,this.frontOnly?54:39,margin,margin);
        const tx=clamp(t.x-reachX*s,a.l,a.r);
        const ty=clamp(t.y-reachY*s,a.t,a.b);
        const cap=t.drag?108:86;
        let ox=clamp((tx-actor.x)/s,-cap,cap)*drive;
        let oy=clamp((ty-actor.y)/s,-cap,cap)*drive;
        ox+=side*(1-pair)*(-2.5*load-1.7*rebound)*squish;
        oy+=(this.frontOnly ? -3.4*load+.65*tap-1.6*rebound : -5.8*load+2.6*tap-2.4*rebound)*squish;
        if(t.drag&&this.pose){
          const f=1-Math.exp(-dt/.023);
          ox=mix(this.pose.dx,ox,f);oy=mix(this.pose.dy,oy,f);
        }
        dx=mix(old?.dx??ox,ox,blend);dy=mix(old?.dy??oy,oy,blend);
        dx=clamp(actor.x+dx*s,a.l,a.r)-actor.x;
        dy=clamp(actor.y+dy*s,a.t,a.b)-actor.y;
        dx/=s;dy/=s;
        aimX=(t.x-actor.x)/s-dx;aimY=(t.y-actor.y)/s-dy;
        if(age>end+245)this.stroke=null;
      }
      if(speed>15&&free&&!t) {
        this.rest=0;
        this.bearing=this.frontOnly ? .86*Math.tanh(1.65*vx/speed) : Math.atan2(vx,vy);
      }else this.rest+=dt;
      const walking=free&&!t&&this.rest<(calm?.10:.17)&&this.bearing!==undefined;
      // End a large turn with a weight transfer and a closing step. The
      // support foot changes when the shoulders pass through the midline.
      // Touch, a performance or renewed travel always takes priority.
      const settle=free&&!t&&!calm&&!this.frontOnly&&!this.pal&&!walking;
      if(!settle)this.pivot=null;
      else if(this.wasWalking&&Math.abs(this.yaw)>.33){
        const angle=this.yaw;
        this.pivot={start:now,angle,duration:208+56*Math.abs(angle),
          side:actor.steps?.phase<.5?1:-1,amount:smooth((Math.abs(angle)-.33)/1.16)};
      }
      this.wasWalking=walking;
      let liftFoot=0,transfer=0;
      const target=walking?this.bearing:0;
      const e=wrap(target-this.yaw);
      const limit=t?38:free?15.8:24;
      const k=1-Math.exp(-dt/(t?.027:walking?.058:.093));
      let delta=clamp(e*k,-limit*dt,limit*dt);
      if(this.pivot){
        const {angle,start,duration,side,amount}=this.pivot;
        const u=clamp((now-start)/duration,0,1);
        const wave=u=>u<=0||u>=1?0:Math.sin(Math.PI*u)**2;
        liftFoot=amount*side*(wave(u/.48)-.72*wave((u-.5)/.48));
        transfer=amount*side*(wave(u/.44)-.74*wave((u-.46)/.50));
        delta=angle*(1-smooth(u))-this.yaw;
        if(u===1)this.pivot=null;
      }
      this.yaw=wrap(this.yaw+delta);
      this.rate=mix(this.rate,delta/dt,1-Math.exp(-dt/.048));
      this.head=mix(this.head,clamp(e*.28,-.25,.25),1-Math.exp(-dt/.055));
      if(!walking&&Math.abs(this.yaw)<.001)this.yaw=0;
      this.pose={yaw:this.yaw,lead:this.head,rate:this.rate,liftFoot,transfer,amount,load,tap,rebound,flash,
        x:t?.x,y:t?.y,dx,dy,aimX,aimY,side,pair,drag:!!t?.drag,paper:!!t?.paper,age};
      return this.pose;
    }
  }
  window.CompanionMotion=CompanionMotion;

  // A short contact mark at the true click, not at the sprite origin.
  function mark(ctx,p,coat) {
    const a=p.pose.hit;
    if(!a || !(a.flash>0&&a.flash<1) || !a.amount || !Number.isFinite(a.x))return;
    const t=a.flash, night=coat==='lucille';
    ctx.save();
    ctx.translate(a.x,a.y);
    const scale=Math.max(.72,p.scale);
    ctx.scale(scale,scale);
    ctx.lineCap='round';
    ctx.globalAlpha=(1-t*t)*.94;
    ctx.beginPath();
    ctx.arc(0,0,3+9*t,0,6.29);
    ctx.strokeStyle=night?'#ffe3ae':'#ffdfeb';ctx.lineWidth=1.55*(1-t)+.38;ctx.stroke();
    if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      const n=night?5:4;
      ctx.rotate(night?.34:.78);
      for(let j=0;j<n;j++){
        ctx.rotate(Math.PI*2/n);
        const r=6+10*t;
        ctx.beginPath();ctx.moveTo(r,0);ctx.lineTo(r+4.2*(1-t),0);
        ctx.strokeStyle=night?'#ffad60':'#ff91bd';ctx.lineWidth=2.8;ctx.stroke();
        ctx.strokeStyle='#fff8e5';ctx.lineWidth=1.2;ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Some standalone players load only their own actor scripts.
  const isPal = coat => !!window.PalRig && Object.hasOwn(PalRig.clips,coat);
  const articulated = coat => coat==='yaya'||coat==='lucille'||coat==='phoebe'||isPal(coat);

  // Display-local coordinates include the taskbar on any of the four sides.
  function limits(scene,margin,top,bottom) {
    const a=scene.workArea||{x:0,y:0,width:scene.width,height:scene.height};
    const w=Math.min(a.width,scene.width-a.x),h=Math.min(a.height,scene.height-a.y);
    const mx=Math.min(w/2,margin*scene.scale);
    return {l:a.x+mx,r:a.x+w-mx,t:a.y+Math.min(h/2,top*scene.scale),
      b:a.y+h-Math.min(h/2,bottom*scene.scale)};
  }

  class CursorCatScene {
    constructor(width, height, coat, scale, preview = false, nativeMenu = false) {
      window.CursorPostures?.prepare();
      this.width = width;
      this.height = height;
      this.preview = preview;
      this.nativeMenu = !!nativeMenu;
      this._coat = coat;
      this.scale = scale;
      this.lastTap = -Infinity;
      this.hissAt = -Infinity;
      this.hissRelease = Infinity;
      this.attention = 1;
      this.lastTime = null;
      this.activity = 0;
      this.menuOpacity=1;
    }

    get quiet() { return this.coat==='phoebe' ? !!this.phoebeQuiet : !!this.catQuiet; }
    setQuiet(value,now) {
      const changed=this.quiet!==!!value;
      if(this.coat==='phoebe')this.phoebeQuiet=!!value;
      else this.catQuiet=!!value;
      if(!this.cat)return;
      this.cat.quiet=this.quiet;
      if(!changed||this.fixed||this.show)return;
      this.cancelDrag(now);
      this.ball=null;
      this.lastTap=-Infinity;
      this.cat.motion?.clear();
      if(this.coat==='phoebe')this.cat.cancel(now);
      if(isPal(this.coat))this.cat.endPet(now);
    }

    get coat() { return this._coat; }
    set coat(next) {
      if(this._coat===next)return;
      if(isPal(this._coat)&&!isPal(next))window.PalRenderer?.release();
      this.show=this.menu=null;
      this.menuOpacity=1;
      this._coat = next;
      if (!this.cat) return;
      this.down = this.ball = this.pose = null;
      this.holding = this.grabbed = false;
      this.lastTap = this.hissAt = -Infinity;
      this.activity = this.lastTime ?? this.activity;
      this.lastTime = null;
      this.state = 'idle';
      this.createActor(this.x, this.y, this.activity);
    }

    createActor(x, y, now) {
      this.useRenderer();
      const props = { x, y, scale: this.scale };
      this.cat = isPal(this.coat) ? new PalController(props,this.preview,this.coat)
        : this.coat === 'phoebe' ? new PhoebeController(props, this.preview) : this.coat === 'lucille' ? new LucilleController(props, this.preview) : this.coat === 'yaya' ? new YayaController(props, this.preview) : CatController.create(props);
      if(this.cat.motion){
        this.cat.workArea=this.workArea;
        this.cat.quiet=this.quiet;
      }
      this.cat.setBounds(this.width, this.height);
      this.cat.pointerMove(x, y, now);
      this.x = x;
      this.y = y;
    }

    resize(width, height, scale) {
      if(width===this.width&&height===this.height&&scale===this.scale)return;
      if(this.menu){
        this.closeMenu(this.lastTime??0);
        this.menu=null;
      }
      this.width = width;
      this.height = height;
      if (scale !== this.scale) {
        this.cancelDrag();
        this.ball = null;
        this.scale = scale;
        this.cat?.setScale(scale);
      }
      if(this.cat?.motion)this.cat.workArea=this.workArea;
      this.cat?.setBounds(width, height);
      if(this.ball)this.ballBounds(false);
    }

    // A pinned actor owns its spot even if the pointer switches monitors.
    pinTo(mode,corner,now){
      mode=mode||'';
      const key=[this.coat,mode,corner,this.width,this.height,this.scale].join(':');
      if(key===this.pinKey)return;
      this.pinKey=key;
      const was=this.fixed;
      this.fixed=mode;
      if(!mode&&!was)return;
      this.menu=null;
      this.menuOpacity=1;
      this.cancelDrag(now);
      this.ball=this.show=null;
      this.lastTap=this.hissAt=-Infinity;
      const a=this.workArea||{x:0,y:0,width:this.width,height:this.height};
      const dir=corner==='left'?1:-1;
      const s=this.scale;
      const x=this.preview?this.width*.5: a.x+(dir>0?92*s:a.width-92*s);
      const y=this.preview?this.height*((this.coat==='phoebe'||isPal(this.coat))?.51:.58): a.y+a.height-(articulated(this.coat)?82:61)*s;
      // Layout and DPI changes do not constitute a new performance. The
      // controllers have already repositioned the nest and the fishing seat.
      if(mode&&mode===was&&this.pinCoat===this.coat&&this.pinDir===dir){
        const c=this.cat;
        this.x=x;this.y=y;
        if(c.motion){
          c.tx=c.px=x;c.ty=c.py=y;
          if(!c.den&&!c.trip){c.x=x;c.y=y;c.vx=c.vy=0}
        }
        return;
      }
      this.pinCoat=this.coat;
      this.pinDir=dir;
      if(!mode){
        const c=this.cat;
        c.pinDir=0;
        c.motion?.clear();
        if(c.den)c.wake(now);
        if(c.trip)c.comeBack(now);
        c.cancel?.(now);
        if(this.coat==='lucille')c.stop=c.shortEnd=now;
        this.activity=now;
        this.x=this.y=NaN;
        if(this.preview)this.input({x:this.width/2,y:this.height/2},now);
        return;
      }
      const old=this.cat;
      this.createActor(x,y,now);
      const c=this.cat;
      this.pinAt=this.activity=now;
      this.lastTime=null;
      this.pose=null;
      this.state='idle';
      if(c.motion){
        c.pinDir=dir;
        c.workArea=a;
        if(old?.motion && old.constructor===c.constructor && !this.preview){
          c.x=old.x;c.y=old.y;
        }
        c.tx=x;c.ty=y;
        if(this.coat==='phoebe'||isPal(this.coat))c.play(mode,now,true);
        if(mode==='nap')c.nest(now,true);
        if(mode==='fish'){
          c.goFish(now,a,true);
          c.trip.home=Infinity;c.trip.repeat=true;
        }
        if(mode==='tea')c.play('tea',now);
        if(mode==='dance')this.coat==='yaya'?c.play('sway',now):c.press('dance',x,y,now);
      }else{
        c.trigger(mode==='nap'?'lieDown':'sit');
      }
    }

    releasePaper(act,now) {
      if(!act||act.freed||act.reduce)return;
      if(this.cat.motion)this.cat.motion.release(now);
      else if(act.lifting)this.cat.drop();
      this.cat.pointerMove(this.x,this.y,now);
      act.freed=true;
    }
    endShow(now) {
      this.releasePaper(this.show,now);
      this.show=null;
    }

    // Keep the rig's real pointer coordinates for gestures and letter pickup.
    // Only the displayed companion steps aside while the user browses a menu.
    openMenu(x,y,now) {
      const s=this.scale,a=limits(this,82,105,72);
      // Menus usually open down and right and reverse near a screen edge.
      // When neither side is free, fade further instead of crossing the menu.
      const sx=a.r+82*s-x<255?1:-1,sy=a.b+72*s-y<310?1:-1;
      const roomX=(sx>0?a.r-x:x-a.l)>=75*s,roomY=(sy>0?a.b-y:y-a.t)>=70*s;
      const tx=clamp(x+sx*(roomX?97:-97)*s,a.l,a.r);
      const ty=clamp(y+sy*(roomY?81:-81)*s,a.t,a.b);
      const calm=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      // A second click can arrive during either leg of the previous dodge.
      // Depart from the visible position, never from the hidden follow target.
      const p=this.pose;
      const fromX=p?p.x+this.dx:x,fromY=p?p.y+this.dy:y;
      this.menu={x,y,start:now,tx,ty,fromX,fromY,alpha:this.menuOpacity,calm,
        opacity:(roomX||roomY)&&!calm ? .58 : .16};
    }
    closeMenu(now) {
      const m=this.menu;
      if(!m||m.exit!=null)return;
      m.exit=now;
      if(this.cat.motion&&(this.x!==m.x||this.y!==m.y))this.cat.pointerMove(this.x,this.y,now,true);
    }
    place(now) {
      const p=this.pose;
      this.dx=this.dy=0;
      if(!this.cat.motion){
        const a=limits(this,82,105,46);
        this.dx=clamp(this.fixed?this.x:p.x,a.l,a.r)-p.x;
        this.dy=clamp(this.fixed?this.y:p.y,a.t,a.b)-p.y;
      }
      const m=this.menu;
      this.menuOpacity=1;
      if(!m)return;
      const enter=smooth(((m.exit??now)-m.start)/136);
      const weight=m.exit==null?1:1-smooth((now-m.exit)/155);
      if(!weight){this.menu=null;return}
      if(!m.calm){
        this.dx=mix(this.dx,mix(m.fromX,m.tx,enter)-p.x,weight);
        this.dy=mix(this.dy,mix(m.fromY,m.ty,enter)-p.y,weight);
      }
      const gap=Math.hypot(this.x-m.tx,this.y-m.ty)/this.scale;
      const opacity=mix(.16,m.opacity,smooth((gap-54)/42));
      this.menuOpacity=mix(1,mix(m.alpha,opacity,enter),weight);
    }
    input({ x, y, action, delta, paper }, now) {
      if(this.fixed)return;
      if (!this.cat) this.createActor(x, y, now);
      const actor = this.cat.motion;
      if(this.menu&&this.menu.exit==null){
        if((!action||action==='up')&&now-this.menu.start<2500&&
           Math.hypot(x-this.menu.x,y-this.menu.y)<460){
          // Cats still need the real movement to release a hiss or a paw.
          if(actor){this.x=x;this.y=y;return}
        }else this.closeMenu(now);
      }
      // Wheel packets and chorded buttons can arrive before the first drag
      // sample. Only the physical left release should let go of a held hand.
      if(this.down&&(action==='wheel'||action==='both'||action==='right'))return;
      if(action==='wheel'&&(!Number.isFinite(delta)||!delta))return;
      // The game owns movement while the companion stands still. It never
      // captures system input and a missed click must not become a hand tap.
      if(this.coat==='phoebe'&&this.cat.game&&!['bubble','peek','rainbow','sit','shoo','wish'].includes(action)){
        if(action==='right'||action==='cancel'){
          this.cat.cancel(now);
          if(action==='right'&&!this.preview)this.cat.press('right',x,y,now);
        }else if(!action||action==='left'||action==='both'){
          this.x=x;this.y=y;
          this.cat.gamePointer(x,y,now,!!action);
        }
        return;
      }
      if(action==='hello'){
        if(this.coat==='phoebe'&&!this.phoebeQuiet&&!this.down&&!this.show&&!this.cat.special&&!actor.stroke&&!this.cat.dodgeUntil)
          this.cat.press('left',x,y,now);
        return;
      }
      if(action==='reveal-type'){if(this.show)this.show.revealed=true;return}
      if(action==='cancel-type'){this.endShow(now);return}
      if(action==='type'){
        if(this.down||this.holding||this.ball||this.show||!this.pose||!window.ShorePaper||!paper?.origin)return;
        if(this.menu){this.menu=null;this.place(now)}
        const px=this.pose.x+this.dx,py=this.pose.y+this.dy;
        const tx=actor ? px : this.pose.hotspot.x+this.dx;
        const ty=actor ? py+19*this.scale : this.pose.hotspot.y+this.dy;
        this.show=ShorePaper.create({x:tx,y:ty,start:now,scale:this.scale,area:this.workArea||
          {x:0,y:0,width:this.width,height:this.height},style:paper?.style,origin:paper?.origin,
          turn:paper?.turn??(this.turnCount||0),reduce:!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||!!paper?.reduce});
        if(!this.show)return;
        this.show.side=this.show.sx<tx?-1:1;
        this.turnCount=(this.turnCount||0)+1;
        this.activity=now;
        return;
      }
      if(this.show) {
        // Ignore sub-pixel movement while the paw is holding the prop.
        // Compare with the ORIGINAL real pointer so slow travel also wins.
        if(!action&&Math.hypot(x-this.x,y-this.y)<=11)return;
        this.endShow(now);
      }
      this.activity = now;
      // Explicit performances are allowed during quiet following. They never
      // synthesize a physical press or prime the next double tap.
      if(!actor&&(['stretch','pawBoth','roll','purr360'].includes(action)||(action==='hiss'&&this.coat==='maodie'))){
        this.cancelDrag(now);
        this.lastTap=-Infinity;
        if(action==='hiss')this.hiss(now);
        else{
          this.hissAt=-Infinity;
          this.cat.trigger(action);
        }
        return;
      }
      if (isPal(this.coat) && action && Object.hasOwn(PalRig.clips[this.coat],action)) {
        this.cancelDrag(now);
        this.lastTap=-Infinity;
        this.cat.play(action,now);
        return;
      }
      const explicit = action && ['sway','cuddle','tea','dance','nap','laugh','hiss','jump','fish','rainbow','sit','shoo','wish','bubble','peek'].includes(action);
      if (actor && explicit) {
        if(isPal(this.coat))return;
        if(this.coat==='phoebe'?!['rainbow','sit','shoo','wish','bubble','peek'].includes(action):this.coat==='lucille'?!['dance','nap','laugh','hiss','jump'].includes(action):!['sway','cuddle','tea','fish','jump'].includes(action))return;
        this.cancelDrag(now);
        this.lastTap = -Infinity;
        actor.clear();
        if (this.coat === 'lucille') this.cat.press(action,this.x,this.y,now);
        else if (action === 'fish') this.cat.goFish(now,this.workArea,true);
        else this.cat.play(action,now);
        return;
      }
      if (x !== this.x || y !== this.y) {
        this.cat.pointerMove(x, y, now, !!action||!!this.down);
        this.x = x;
        this.y = y;
      }
      if (action === 'up') {
        this.cancelDrag(now);
        return;
      }
      if(action==='right'&&this.nativeMenu){
        this.lastTap=-Infinity;
        if(this.rightPlay&&!this.quiet){
          if(this.coat==='phoebe'){this.cat.play('rainbow',now);return}
          // Other companions already map a right press to their own action.
        }else if(this.coat!=='phoebe'){
          // A resting companion already out of the way should stay put.
          if(!this.cat.den&&!this.cat.trip)this.openMenu(x,y,now);
          return;
        }
      }
      if(this.quiet && (action==='left'||action==='both'||action==='wheel'||
         (action==='right'&&(this.coat!=='phoebe'||this.preview)))){
        this.cat.lastInput=now;
        return;
      }
      if(action==='both'||action==='right'||action==='wheel')this.lastTap=-Infinity;
      if (action === 'left') {
        this.down = { x, y };
        // A nearby double tap earns a two-paw catch, even on fast mice.
        const phoebe=this.coat==='phoebe';
        if (now - this.lastTap < (phoebe?360:280) && Math.hypot(x - this.tapX, y - this.tapY) < 12) {
          action = 'both';
        }
        this.lastTap = action==='both'?-Infinity:now;
        this.tapX = x;
        this.tapY = y;
      }
      if (actor) {
        if (action === 'left' || action === 'both') {
          this.cat.press(action,x,y,now);
          actor.stroke.held=!!this.down;
        } else if (action === 'right' || action === 'wheel') {
          this.cancelDrag(now);
          actor.clear();
          if(action==='wheel') this.cat.scroll(0,delta,now);
          else this.cat.press('right',x,y,now);
        } else if (this.down && (actor.stroke?.drag || Math.hypot(x-this.down.x,y-this.down.y)>=5)) {
          actor.drag(x,y);
          this.lastTap=-Infinity;
        }
        return;
      }
      if (this.down && !this.holding && Math.hypot(x - this.down.x, y - this.down.y) >= 5) {
        this.beginDrag();
      }
      if (action === 'right' && this.coat === 'maodie' && !this.holding) {
        this.hiss(now);
        return;
      }
      if (now - this.hissAt < 1250 && (action || this.holding ||
          Math.hypot(x - this.hissX, y - this.hissY) > 28 * this.scale)) {
        this.hissRelease = Math.min(this.hissRelease, now);
      }
      if (this.holding) return;
      if (action === 'wheel') this.cat.scroll(0, delta, now);
      else if (action) this.cat.press(action, x, y, now);
    }

    hiss(now) {
      if (now - this.hissAt < 840 || this.holding) return;
      this.hissAt = this.activity = now;
      this.hissX = this.x;
      this.hissY = this.y;
      this.hissYaw = this.pose?.pose.root.yaw;
      this.hissRelease = Infinity;
      // A swipe would pull the shoulders down at the peak of the hiss.
      // Let the controller plant the feet and keep its sleep clock in sync.
      this.cat.trigger('sit');
    }

    ballBounds(reset) {
      const a=this.workArea||{x:0,y:0,width:this.width,height:this.height};
      // Yarn takes a horizontal span and a vertical end coordinate.
      this.ball.bounds(a.x,Math.min(a.width,this.width-a.x),a.y,
        Math.min(a.y+a.height,this.height),this.scale,reset);
    }

    beginDrag() {
      if(this.cat.motion) return;
      this.lastTap=-Infinity;
      const yarn = this.ball = createYarn();
      const b = yarn.b;
      this.ballBounds(true);
      b.x = this.x;
      b.z = (this.y + b.r * cos) / sin;
      b.tail.forEach((knot, i) => {
        knot.x = b.x + i * b.r * .2;
        knot.z = b.z + Math.sin(i * .62) * b.r * .42;
      });
      this.holding = true;
      this.grabbed = false;
      this.gripTime = 0;
    }

    cancelDrag(now=this.lastTime??0) {
      this.cat?.motion?.release(now);
      this.down = null;
      if (!this.holding) return;
      this.holding = false;
      this.cat.drop();
      this.released = now;
      const b = this.ball.b;
      // The held prop shares the paw's inset at screen edges. Bake it into
      // the released ball and all knots once, before the cat walks away.
      const dx=this.dx||0,dz=(this.dy||0)/sin;
      b.x+=dx;b.z+=dz;
      for(const knot of b.tail){knot.x+=dx;knot.z+=dz}
      const speed = Math.hypot(b.vx, b.vz);
      const factor = speed < 60 ? 0 : Math.min(1, 1100 / speed);
      b.vx *= factor;
      b.vz *= factor;
    }

    suspend(now) {
      // Mouse-up can occur outside the overlay while a fullscreen app or
      // the lock screen owns input. Never resume with a held paw or prop.
      this.endShow(now);
      this.cancelDrag(now);
      this.lastTap=-Infinity;
      this.menu=this.ball=null;
      this.menuOpacity=1;
      this.cat?.motion?.clear();
      if(!this.fixed&&(this.coat==='phoebe'||isPal(this.coat)))this.cat?.cancel(now);
    }

    restRate(now) {
      if(this.down||this.ball||this.show||
        (this.menu&&(this.menu.exit!=null||now-this.menu.start<=150)))return 0;
      if(this.pose?.rest===1||this.state==='sleep'&&now-this.activity>1000)return 12;
      if(this.state==='fish_wait')return 24;
      if(!this.cat.motion&&this.fixed&&now-this.pinAt>450){
        if(this.state==='sit')return 18;
        if(this.state==='knead')return 30;
      }
      if(this.state==='idle'&&now-this.activity>1600)return 24;
      return 0;
    }

    // Both the local playground and the desktop must see the real response.
    // An action button or a simulated hand in the typing scene cannot pass.
    practiced() {
      if(this.fixed||this.show||this.quiet||!this.cat)return false;
      if(this.coat==='phoebe')return this.state==='wish'&&!!this.cat.special?.gesture;
      if(isPal(this.coat))return this.state==='pet';
      if(this.cat.motion)return this.state==='guide'&&!!this.down;
      return this.state==='push'&&this.grabbed;
    }

    stepBall(pose, dt, now) {
      const yarn = this.ball;
      if (!yarn) return;
      const b = yarn.b;
      if (this.holding) {
        this.gripTime += dt;
        const g = pose.grip?.g || 0;
        const angle = pose.pose.root?.yaw || 0;
        const x = pose.hotspot.x, y = pose.hotspot.y + b.r * cos;
        const tx = x + g * ((pose.grip?.x || 0) + Math.sin(angle) * b.r * .85 - x);
        const ty = y + g * ((pose.grip?.y || 0) + Math.cos(angle) * b.r * .85 * sin - y);
        const blend = Math.max(1 - Math.exp(-dt / .035), Math.min(1, this.gripTime / .3));
        yarn.carry(b.x + (tx - b.x) * blend, b.z + (ty / sin - b.z) * blend, dt);
      } else if (now - this.released >= 900) {
        this.ball = null;
        return;
      }
      yarn.step(dt, this.holding);
      this.alpha = this.holding ? 1 : clamp((900 - now + this.released) / 500, 0, 1);
    }

    step(now) {
      if (!this.cat) return;
      if(this.menu&&now-this.menu.start>=2500)this.closeMenu(now);
      // Split slow display frames for stable paw contacts and yarn inertia.
      const elapsed = this.lastTime === null ? 16 : clamp(now - this.lastTime, 1, this.state === 'sleep' ? 100 : 66);
      this.lastTime = now;
      const yaya = articulated(this.coat);
      if (yaya) {
        this.cat.loop = this.fixed?this.fixed==='dance':this.loop === true;
        if(this.fixed==='tea' && now-this.cat.teaStart>5300)this.cat.play('tea',now);
        if (this.coat === 'lucille') {
          this.cat.autoNap = !this.fixed && this.autoFish !== false;
          this.cat.held = !!this.down;
        }
        if(this.coat==='phoebe'){
          this.cat.autoSit=this.phoebeSit!==false&&!this.fixed&&!this.down&&!this.show;
          this.cat.quiet=!!this.phoebeQuiet;
        }
        this.cat.autoFish = !this.fixed && this.autoFish !== false && !this.down;
        this.cat.workArea = this.workArea;
      }
      if(!yaya)this.cat.setReducedMotion(!!reduced?.matches);
      const act=this.show;
      if(act){
        const ms=now-act.start;
        if(ms>=act.end)this.endShow(now);
        else if(!act.reduce){
          if(ms>=act.release)this.releasePaper(act,now);
          else {
            const h=ShorePaper.hand(act,ms);
            const take=act.catchAt-(yaya?165:191);
            const lead=ShorePaper.hand(act,Math.min(ms+77,act.release));
            if(yaya){
              const c=this.cat;
              if(!act.approach){
                c.pointerMove(lead.x,lead.y,now,true);
                act.approach=true;
              }
              // Walk the rig's own feet, cloth and tail to the letter. The
              // simulated hand follows the cutout, not the system pointer.
              if(ms>=take&&!act.caught){
                c.press('left',act.sx,act.sy,now);
                Object.assign(c.motion.stroke,{held:true,paper:true,side:act.side});
                act.caught=true;
              }
              const pair=smooth((ms-act.catchAt-145)/355);
              const reach=(1-pair)*act.side*(this.coat==='lucille'?28.5:30.5);
              c.tx=clamp(lead.x-reach*this.scale*smooth(ms/245),46*this.scale,this.width-46*this.scale);
              c.ty=clamp(lead.y-(11+10*pair)*this.scale,56*this.scale,this.height-56*this.scale);
              if(act.caught&&c.motion.stroke){
                c.motion.stroke.pair=pair;
                c.motion.drag(h.x,h.y);
              }
            }else{
              this.cat.pointerMove(lead.x,lead.y,now);
              if(ms>=take&&!act.caught){
                this.cat.press('both',act.sx,act.sy,now);act.caught=true;
              }
              if(ms>=act.catchAt-54&&!act.lifting)act.lifting=this.cat.grab({height:13,dy:0});
            }
          }
        }
      }
      const n = Math.ceil(elapsed / (yaya ? 1000 / 120 : 18) - 1e-8);
      const dt = elapsed / n / 1000;
      for (let i = 1; i <= n; i++) {
        const t = now - (n - i) * dt * 1000;
        if (this.holding && !this.grabbed) {
          const r = this.ball.b.r;
          this.grabbed = this.cat.grab({ height: r * 1.45 / this.scale, dy: r * cos });
        }
        this.pose = this.cat.update(dt, t);
        this.stepBall(this.pose, dt, t);
      }
      if(!yaya && this.fixed && this.fixed!=='nap'){
        const t=(now-this.pinAt)/1000;
        const p=CatClips.clips.sit.pose(t,-.46*this.pinDir);
        const a=t*5.3,soft=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        p.root.yaw=.34*this.pinDir;
        p.head.yaw=-.23*this.pinDir;
        p.head.pitch=-.28+.028*Math.sin(t*2);
        p.head.roll=-.085*this.pinDir+.034*Math.sin(t*1.7);
        p.chest.y+=.64*Math.sin(t*2);
        p.tail.curlSide+=.23*Math.sin(t*2.15);
        p.eyes.open=1-.95*Math.pow(Math.max(0,Math.cos(t*1.34)),88);
        if(this.fixed==='knead'){
          const k=soft?.38:1;
          // Lean onto the supporting shoulder while the other paw lifts.
          p.chest.roll=.078*Math.sin(a-.14)*k;
          p.chest.x=-2.3*Math.sin(a-.13)*k;
          p.chest.y-=1.7*(1+Math.cos(2*a-.48))*k;
          p.head.y-=1.6*(1+Math.cos(2*a-.91))*k;
          p.head.roll+=.066*Math.sin(a-.56)*k;
          p.tail.wave+=.068*Math.sin(a*.5-.63)*k;
          p.eyes.open*=.53;
          for(const side of [-1,1]){
            const leg=side===1?p.legFL:p.legFR;
            const u=(a/(2*Math.PI)+(side<0?.5:0))%1;
            const t=clamp(u/.46,0,1),up=16*t*t*(1-t)*(1-t)*k;
            leg.y=7.9*up;leg.z+=5.6+3.7*(2*smooth(t)-1-2*u)*k;
            leg.curl=up*(.62-.35*t);
          }
        }
        this.pose.pose=p;this.pose.state=this.fixed;
      }
      this.place(now);
      const { state } = this.pose;
      if (yaya) {
        this.state = this.holding ? 'push' : state;
        return this.state;
      }
      if(this.coat!=='maodie'&&window.catListen&&!reduced?.matches&&!this.quiet&&!this.holding&&
        ['idle','sit','knead','sleep'].includes(state)){
        const age=this.fixed?now-this.pinAt:now-this.activity;
        window.catListen(this.pose.pose,this.coat,state,now*.001,smooth((age-280)/350));
      }
      if (this.coat === 'maodie') {
        const look = Number(!this.holding && (state === 'idle' || state === 'sit' || state==='knead'));
        this.attention += (look - this.attention) * (1 - Math.exp(-elapsed / (look ? 135 : 67)));
        this.pose.pose = window.maodiePose(this.pose.pose, now - this.hissAt, this.attention,
          now - this.hissRelease, this.hissYaw, now*.001, state);
      }
      this.state = this.holding ? 'push' : this.pose.pose.active > .02 ? 'hiss' : state;
      return this.state;
    }

    useRenderer() {
      window.CursorResources?.use(this.coat==='lucille'?window.drawLucille:
        this.coat==='yaya'?window.paintYayaMesh:this.coat==='phoebe'?window.drawPhoebe:
        isPal(this.coat)?window.PalRenderer:null);
    }

    drawCat(ctx,props=true) {
      this.useRenderer();
      const p = this.pose;
      if (this.cat.motion) {
        if(this.menu){ctx.save();ctx.translate(this.dx,this.dy)}
        if(isPal(this.coat)) window.drawPal(ctx,p);
        else if(this.coat==='phoebe') window.drawPhoebe(ctx,p);
        else if(this.coat==='lucille') window.drawLucille(ctx,p,this.cat,this.lastTime);
        else window.drawYaya(ctx,p,this.cat,this.lastTime);
        if(this.menu)ctx.restore();
        if(!this.show){
          if(this.coat!=='phoebe'&&this.coat!=='pig')mark(ctx,p,this.coat);
        }else if(props)ShorePaper.draw(ctx,this.show,this.lastTime-this.show.start);
        return;
      }
      CatRig.draw(ctx, p.pose, {
        x: p.x + this.dx, y: p.y + this.dy, scale: p.scale, coat: this.coat,
      });
      if(this.show&&props)ShorePaper.draw(ctx,this.show,this.lastTime-this.show.start);
    }

    ballCenter() {
      const center=this.ball.center();
      if(this.holding){center.x+=this.dx;center.y+=this.dy}
      return center;
    }

    drawBall(ctx) {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      if(this.holding)ctx.translate(this.dx, this.dy);
      this.ball.draw(ctx);
      ctx.restore();
    }
  }
  window.CursorCatScene = CursorCatScene;
})();
