'use strict';

(() => {
  const cat = document.getElementById('cat');
  const ball = document.getElementById('ball');
  let scene, fps, raf, timer, due = 0;
  const side = 288;
  function prepare() {
    for (const canvas of [cat, ball]) {
      canvas.width = canvas.height = Math.ceil(side * devicePixelRatio);
      canvas.style.width = canvas.style.height = side + 'px';
      canvas.getContext('2d').scale(devicePixelRatio, devicePixelRatio);
    }
    scene?.resize(innerWidth, innerHeight, scene.scale);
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

  function tick(time) {
    raf = 0;
    if (!scene?.cat || document.hidden) return;
    if (scene.coat !== 'lucille' && scene.coat !== 'yaya' && time + 2 < due) { raf = requestAnimationFrame(tick); return; }
    const now = performance.now();
    const state = scene.step(now);
    const p = scene.pose;
    paint(cat, p.x + scene.dx, p.y + scene.dy, ctx => scene.drawCat(ctx));
    ball.hidden = !scene.ball;
    if (scene.ball) {
      const center = scene.ball.center();
      paint(ball, center.x + scene.dx, center.y + scene.dy, ctx => scene.drawBall(ctx));
    }
    if (state === 'sleep' && !scene.ball && now - scene.activity > 1000) {
      timer = setTimeout(wake, 65);
    } else {
      const interval = 1000 / fps;
      due = (scene.coat === 'yaya' || scene.coat === 'lucille') ? 0 : Math.max(time - interval * .5, due) + interval;
      raf = requestAnimationFrame(tick);
    }
  }

  function wake() {
    clearTimeout(timer);
    if (!raf) {
      due = 0;
      raf = requestAnimationFrame(tick);
    }
  }

  addEventListener('resize', prepare);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wake();
  });
  window.catInput.listen(({ coat, size, fps: limit, reset, loop, fish, workArea }) => {
    fps = limit || 120;
    if (!scene || reset) {
      scene = new CursorCatScene(innerWidth, innerHeight, coat, size / 100);
      prepare();
      ball.hidden = true;
    } else {
      scene.coat = coat;
      scene.resize(innerWidth, innerHeight, size / 100);
    }
    scene.loop = loop;
    scene.autoFish = fish !== false;
    if (workArea) scene.workArea = workArea;
    wake();
  }, input => {
    scene.input(input, performance.now());
    wake();
  });
})();
