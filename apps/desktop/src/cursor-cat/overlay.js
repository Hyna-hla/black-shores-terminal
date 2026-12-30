'use strict';

(() => {
  const cat = document.getElementById('cat');
  const ball = document.getElementById('ball');
  let scene, fps, raf, timer, due = 0, pin, corner;
  const side = 288;
  const props=ShorePaper.surface();
  cat.style.zIndex='2';
  let showing=false, suspended=false;
  function prepare() {
    for (const canvas of [cat, ball]) {
      canvas.width = canvas.height = Math.ceil(side * devicePixelRatio);
      canvas.style.width = canvas.style.height = side + 'px';
      canvas.getContext('2d').scale(devicePixelRatio, devicePixelRatio);
    }
    scene?.resize(innerWidth, innerHeight, scene.scale);
    scene?.pinTo(pin,corner,performance.now());
  }

  function paint(canvas, x, y, draw) {
    const dx = Math.round(x * devicePixelRatio) / devicePixelRatio - side / 2;
    const dy = Math.round(y * devicePixelRatio) / devicePixelRatio - side / 2;
    canvas.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, side, side);
    ctx.save();
    ctx.translate(-dx, -dy);
    draw(ctx);
    ctx.restore();
  }

  function hideProps(){
    if(!showing)return;
    props.clear();
    delete cat.dataset.scene;
    showing=false;
  }
  function tick(time) {
    raf = 0;
    if (suspended || !scene?.cat || document.hidden) return;
    if ((scene.fixed || scene.coat !== 'lucille' && scene.coat !== 'yaya') && time + 2 < due) { raf = requestAnimationFrame(tick); return; }
    const now = performance.now();
    const state = scene.step(now);
    const p = scene.pose;
    if(cat.dataset.state!==state)cat.dataset.state=state;
    if(scene.menu||cat.style.opacity)cat.style.opacity=scene.menuOpacity===1?'':String(+scene.menuOpacity.toFixed(2));
    paint(cat, p.x + scene.dx, p.y + scene.dy, ctx => scene.drawCat(ctx,false));
    if(scene.show){
      props.render(scene.show,now-scene.show.start);
      cat.dataset.scene=scene.show.kind;
      showing=true;
    }else hideProps();
    ball.hidden = !scene.ball;
    if (scene.ball) {
      const center = scene.ball.center();
      paint(ball, center.x + scene.dx, center.y + scene.dy, ctx => scene.drawBall(ctx));
    }
    const parked=scene.menu&&scene.menu.exit==null&&now-scene.menu.start>150;
    if(p.rest===1&&!scene.show&&(!scene.menu||parked)){
      // Wake just ahead of the next sample. Pointer IPC interrupts this wait.
      timer=setTimeout(wake, 1000/12-8);
    } else if (state=== 'sleep' && !scene.ball && !scene.show && now - scene.activity > 1000) {
      timer = setTimeout(wake, 65);
    } else {
      const interval = 1000 / (scene.fixed?Math.min(60,fps):fps);
      due = !scene.fixed && (scene.coat === 'yaya' || scene.coat === 'lucille') ? 0 : Math.max(time - interval * .5, due) + interval;
      raf = requestAnimationFrame(tick);
    }
  }

  function wake() {
    if (suspended) return;
    clearTimeout(timer);
    if (!raf) {
      due = 0;
      raf = requestAnimationFrame(tick);
    }
  }

  window.catInput.onSuspend(value => {
    suspended = value;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf = due = 0;
    if (suspended) {
      if(scene?.coat==='phoebe'||scene?.cat instanceof PalController){
        scene.cancelDrag(performance.now());
        scene.lastTap=-Infinity;
        if(!scene.fixed)scene.cat?.cancel(performance.now());
      }
      hideProps();
    }
    else if (!document.hidden) wake();
  });
  addEventListener('resize', prepare);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wake();
  });
  window.catInput.listen(({ coat, size, fps: limit, reset, loop, fish, phoebeSit, quiet, workArea, pin:lock, corner:edge }) => {
    fps = limit || 120;
    pin=lock;corner=edge;
    if (!scene || reset) {
      props.clear();delete cat.dataset.scene;showing=false;
      scene = new CursorCatScene(innerWidth, innerHeight, coat, size / 100, false, true);
      if(workArea)scene.workArea=workArea;
      prepare();
      ball.hidden = true;
    } else {
      scene.coat = coat;
      scene.resize(innerWidth, innerHeight, size / 100);
    }
    scene.endShow(performance.now());hideProps();
    scene.loop = loop;
    scene.phoebeSit=phoebeSit;
    scene.setQuiet(quiet,performance.now());
    scene.autoFish = fish !== false;
    if (workArea) scene.workArea = workArea;
    scene.pinTo(pin,corner,performance.now());
    wake();
  }, input => {
    if(!scene)return;
    if(input.action==='type'&&scene.cat&&!scene.pose)scene.step(performance.now());
    scene.input(input, performance.now());
    if(!scene.show)hideProps();
    wake();
  });
})();
