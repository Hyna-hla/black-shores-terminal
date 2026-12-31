'use strict';

(() => {
  const cat = document.getElementById('cat');
  const ball = document.getElementById('ball');
  let scene, fps, raf, timer, due = 0, pin, corner;
  const side = 288;
  const props=ShorePaper.surface();
  cat.style.zIndex='2';
  let showing=false, suspended=false, practice='',previousGesture=false;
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
    if (time + .6 < due) { raf = requestAnimationFrame(tick); return; }
    const now = performance.now();
    const state = scene.step(now);
    if(practice===scene.coat){
      const recognized=scene.practiced();
      if(recognized&&!previousGesture){
        window.catInput.practiced(practice);
        practice='';
      }
      previousGesture=recognized;
    }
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
      const center = scene.ballCenter();
      paint(ball, center.x, center.y, ctx => scene.drawBall(ctx));
    }
    const rest=scene.restRate(now);
    if(rest){
      // Keep idle breathing alive without repainting the mesh at monitor rate.
      // Pointer IPC interrupts this wait instead of waiting for a slow frame.
      timer=setTimeout(wake,1000/Math.min(rest,fps||rest)-8);
    } else {
      // Auto follows requestAnimationFrame. Explicit limits apply to every rig.
      const limit=scene.fixed?Math.min(60,fps||60):fps;
      const interval=limit?1000/limit:0;
      due=interval ? (time-due>interval?time:due)+interval : 0;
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

  window.catInput.onPractice(coat=>{
    practice=coat;
    previousGesture=scene?.coat===coat&&scene.practiced();
  });
  window.catInput.onSuspend(value => {
    suspended = value;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf = due = 0;
    if (suspended) {
      practice='';
      window.CursorResources?.use();
      scene?.suspend(performance.now());
      hideProps();
    }
    else if (!document.hidden) wake();
  });
  addEventListener('resize', prepare);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wake();
  });
  window.catInput.listen(({ coat, size, fps: limit, reset, loop, fish, phoebeSit, quiet, rightPlay, workArea, pin:lock, corner:edge }) => {
    if (fps!==limit) due=0;
    fps = limit;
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
    scene.rightPlay=!!rightPlay;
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
