'use strict';

// Live CatCursor rig, not sprite playback. The grab and ball integrator follow
// Resources/desktop.js (MIT, see LICENSE). All time values passed in are ms.
(() => {
  const sin = Math.sin(CatRig.ELEVATION), cos = Math.cos(CatRig.ELEVATION);
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  // Both actors are fully skinned. Their forward axis is +Z, screen down.
  // Turn the completed pose (including hair, tail and feet) around the vertical
  // axis in the ground plane. Follow the shortest arc through the rear seam.
  const mix = (a,b,f) => a+(b-a)*f;
  const smooth = t => { t=clamp(t,0,1); return t*t*(3-2*t); };
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  class CompanionMotion {
    constructor(kind) {
      this.catgirl=kind==='lucille';
      this.yaw=this.head=this.rate=0;
      this.rest=1;
      this.stroke=null;
      this.lastSide=-1;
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
        const reachX=side*(fast?28.5:30.5)*(1-pair);
        const reachY=(fast?12:10)+pair*10;
        const squish=calm?.38:1;
        const drive=contact*fade;
        const mx=Math.min(actor.width/2, (fast?42:39)*s),my=Math.min(actor.height/2,55*s);
        const tx=clamp(t.x-reachX*s,mx,actor.width-mx);
        const ty=clamp(t.y-reachY*s,my,actor.height-my);
        const cap=t.drag?108:86;
        let ox=clamp((tx-actor.x)/s,-cap,cap)*drive;
        let oy=clamp((ty-actor.y)/s,-cap,cap)*drive;
        ox+=side*(1-pair)*(-2.5*load-1.7*rebound)*squish;
        oy+=(-5.8*load+2.6*tap-2.4*rebound)*squish;
        if(t.drag&&this.pose){
          const f=1-Math.exp(-dt/.023);
          ox=mix(this.pose.dx,ox,f);oy=mix(this.pose.dy,oy,f);
        }
        dx=mix(old?.dx??ox,ox,blend);dy=mix(old?.dy??oy,oy,blend);
        dx=clamp(actor.x+dx*s,mx,actor.width-mx)-actor.x;
        dy=clamp(actor.y+dy*s,my,actor.height-my)-actor.y;
        dx/=s;dy/=s;
        aimX=(t.x-actor.x)/s-dx;aimY=(t.y-actor.y)/s-dy;
        if(age>end+245)this.stroke=null;
      }
      if(speed>15&&free&&!t) {
        this.rest=0;
        this.bearing=Math.atan2(vx,vy);
      }else this.rest+=dt;
      const walking=free&&!t&&this.rest<(calm?.10:.17)&&this.bearing!==undefined;
      const target=walking?this.bearing:0;
      const e=wrap(target-this.yaw);
      const limit=t?38:free?15.8:24;
      const k=1-Math.exp(-dt/(t?.027:walking?.058:.093));
      const delta=clamp(e*k,-limit*dt,limit*dt);
      this.yaw=wrap(this.yaw+delta);
      this.rate=mix(this.rate,delta/dt,1-Math.exp(-dt/.048));
      this.head=mix(this.head,clamp(e*.28,-.25,.25),1-Math.exp(-dt/.055));
      if(!walking&&Math.abs(this.yaw)<.001)this.yaw=0;
      this.pose={yaw:this.yaw,lead:this.head,rate:this.rate,amount,load,tap,rebound,flash,
        x:t?.x,y:t?.y,dx,dy,aimX,aimY,side,pair,drag:!!t?.drag,age};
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

  class CursorCatScene {
    constructor(width, height, coat, scale, preview = false) {
      this.width = width;
      this.height = height;
      this.preview = preview;
      this._coat = coat;
      this.scale = scale;
      this.lastTap = -Infinity;
      this.hissAt = -Infinity;
      this.hissRelease = Infinity;
      this.attention = 1;
      this.lastTime = null;
      this.activity = 0;
    }

    get coat() { return this._coat; }
    set coat(next) {
      const changeRig = this._coat !== next && [this._coat,next].some(c => c === 'yaya' || c === 'lucille');
      this._coat = next;
      if (!changeRig || !this.cat) return;
      this.down = this.ball = this.pose = null;
      this.holding = this.grabbed = false;
      this.lastTap = this.hissAt = -Infinity;
      this.activity = this.lastTime ?? this.activity;
      this.lastTime = null;
      this.state = 'idle';
      this.createActor(this.x, this.y, this.activity);
    }

    createActor(x, y, now) {
      const props = { x, y, scale: this.scale };
      this.cat = this.coat === 'lucille' ? new LucilleController(props, this.preview) : this.coat === 'yaya' ? new YayaController(props, this.preview) : CatController.create(props);
      this.cat.setBounds(this.width, this.height);
      this.cat.pointerMove(x, y, now);
      this.x = x;
      this.y = y;
    }

    resize(width, height, scale) {
      this.width = width;
      this.height = height;
      if (scale !== this.scale) {
        this.cancelDrag();
        this.ball = null;
        this.scale = scale;
        this.cat?.setScale(scale);
      }
      this.cat?.setBounds(width, height);
    }

    input({ x, y, action, delta }, now) {
      if (!this.cat) this.createActor(x, y, now);
      this.activity = now;
      const actor = this.cat.motion;
      const explicit = action && ['sway','cuddle','tea','dance','nap','laugh','hiss','jump','fish'].includes(action);
      if (actor && explicit) {
        if(this.coat==='lucille'?!['dance','nap','laugh','hiss','jump'].includes(action):!['sway','cuddle','tea','fish','jump'].includes(action))return;
        this.cancelDrag(now);
        this.lastTap = -Infinity;
        actor.clear();
        if (this.coat === 'lucille') this.cat.press(action,this.x,this.y,now);
        else if (action === 'fish') this.cat.goFish(now,this.workArea,true);
        else this.cat.play(action,now);
        return;
      }
      if (x !== this.x || y !== this.y) {
        this.cat.pointerMove(x, y, now);
        this.x = x;
        this.y = y;
      }
      if (action === 'up') {
        this.cancelDrag(now);
        return;
      }
      if (action === 'left') {
        this.down = { x, y };
        // A nearby double tap earns a two-paw catch, even on fast mice.
        if (now - this.lastTap < 280 && Math.hypot(x - this.tapX, y - this.tapY) < 12) {
          action = 'both';
        }
        this.lastTap = now;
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
          this.lastTap=-Infinity;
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

    beginDrag() {
      if(this.cat.motion) return;
      const yarn = this.ball = createYarn();
      const b = yarn.b;
      yarn.bounds(0, this.width, 0, this.height, this.scale, true);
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
      const speed = Math.hypot(b.vx, b.vz);
      const factor = speed < 60 ? 0 : Math.min(1, 1100 / speed);
      b.vx *= factor;
      b.vz *= factor;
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
      // Split slow display frames for stable paw contacts and yarn inertia.
      const elapsed = this.lastTime === null ? 16 : clamp(now - this.lastTime, 1, this.state === 'sleep' ? 100 : 66);
      this.lastTime = now;
      const yaya = this.coat === 'yaya' || this.coat === 'lucille';
      if (yaya) {
        this.cat.loop = this.loop === true;
        if (this.coat === 'lucille') {
          this.cat.autoNap = this.autoFish !== false;
          this.cat.held = !!this.down;
        }
        this.cat.autoFish = this.autoFish !== false && !this.down;
        this.cat.workArea = this.workArea;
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
      const { x, y, scale, state } = this.pose;
      if (yaya) {
        // Human feet, hair and hands already share display coordinates.
        this.dx = this.dy = 0;
        this.state = this.holding ? 'push' : state;
        return this.state;
      }
      // Keep ears and tail inside the display even on negative-origin monitors.
      this.dx = clamp(x, 82 * scale, this.width - 82 * scale) - x;
      this.dy = clamp(y, 105 * scale, this.height - 46 * scale) - y;
      if (this.coat === 'maodie') {
        const look = Number(!this.holding && (state === 'idle' || state === 'sit'));
        this.attention += (look - this.attention) * (1 - Math.exp(-elapsed / (look ? 135 : 67)));
        this.pose.pose = window.maodiePose(this.pose.pose, now - this.hissAt, this.attention,
          now - this.hissRelease, this.hissYaw);
      }
      this.state = this.holding ? 'push' : this.pose.pose.active > .02 ? 'hiss' : state;
      return this.state;
    }

    drawCat(ctx) {
      const p = this.pose;
      if (this.cat.motion) {
        if(this.coat==='lucille') window.drawLucille(ctx,p);
        else window.drawYaya(ctx,p);
        mark(ctx,p,this.coat);
        return;
      }
      CatRig.draw(ctx, p.pose, {
        x: p.x + this.dx, y: p.y + this.dy, scale: p.scale, coat: this.coat,
      });
    }

    drawBall(ctx) {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      ctx.translate(this.dx, this.dy);
      this.ball.draw(ctx);
      ctx.restore();
    }
  }
  window.CursorCatScene = CursorCatScene;
})();
