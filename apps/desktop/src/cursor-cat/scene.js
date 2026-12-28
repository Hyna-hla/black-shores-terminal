'use strict';

// Live CatCursor rig, not sprite playback. The grab and ball integrator follow
// Resources/desktop.js (MIT, see LICENSE). All time values passed in are ms.
(() => {
  const sin = Math.sin(CatRig.ELEVATION), cos = Math.cos(CatRig.ELEVATION);
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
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
      if (action === 'fish') {
        if (this.coat === 'yaya') {
          this.cancelDrag(now);
          this.cat.goFish(now,this.workArea,true);
        }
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

    cancelDrag(now) {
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
        this.cat.loop = this.coat === 'lucille' ? this.loop === true : this.loop !== false;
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
      if (this.coat === 'lucille') return window.drawLucille(ctx, p);
      if (this.coat === 'yaya') return window.drawYaya(ctx, p);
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
