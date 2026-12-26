'use strict';

(() => {
  const canvas = document.getElementById('catPreview');
  const ctx = canvas.getContext('2d');
  let scene, options, visible, frame, timer;
  function draw(time) {
    frame = 0;
    if (!scene || !visible || document.hidden) return;
    scene.step(time);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    scene.drawCat(ctx);
    if (scene.ball) scene.drawBall(ctx);
    if (scene.state === 'sleep') timer = setTimeout(wake, 70);
    else frame = requestAnimationFrame(draw);
  }
  function wake() {
    clearTimeout(timer);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function sync() {
    if (!options) return;
    const { live, coat, size } = options;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!visible || live || !w || !h || document.hidden) {
      scene = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const scale = Math.min(size / 100, h / 153);
    if (!scene || scene.width !== w || scene.height !== h) {
      canvas.width = w * devicePixelRatio;
      canvas.height = h * devicePixelRatio;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      scene = new CursorCatScene(w, h, coat, scale);
      scene.input({ x: w * .45, y: h * .85 }, performance.now());
    } else if (scene.coat !== coat || scene.scale !== scale) {
      scene.coat = coat;
      scene.resize(w, h, scale);
      if (coat === 'maodie') scene.hiss(performance.now());
      else scene.cat.meow(.6);
    }
    wake();
  }
  function pointer(event, action, delta) {
    if (!scene) return;
    const box = canvas.getBoundingClientRect();
    scene.input({ x: event.clientX - box.left, y: event.clientY - box.top, action, delta }, performance.now());
    wake();
  }
  canvas.onpointermove = e => pointer(e);
  canvas.onpointerdown = e => {
    if (!scene) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    pointer(e, ['left', 'both', 'right'][e.button]);
  };
  canvas.onpointerup = e => pointer(e, 'up');
  canvas.onpointercancel = () => scene?.cancelDrag(performance.now());
  canvas.oncontextmenu = e => { if (scene) e.preventDefault(); };
  canvas.onwheel = e => {
    // Let the first tick play a roll without scrolling the playground away.
    // A sustained wheel scroll should still allow leaving the section.
    if (scene && scene.state !== 'roll') e.preventDefault();
    pointer(e, 'wheel', -e.deltaY);
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  new ResizeObserver(sync).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  window.updateCatPreview = cur => {
    options = { live: cur.cursorCat, coat: cur.catCoat, size: cur.catSize };
    document.getElementById('catMoves').textContent = cur.catCoat === 'maodie'
      ? '右键哈气 · 双击双扑 · 拖动推球 · 滚轮翻身'
      : '左右键拍爪 · 中键双扑 · 拖动推球 · 滚轮翻身';
    canvas.parentElement.dataset.live = String(cur.cursorCat);
    document.getElementById('catHint').textContent = cur.cursorCat
      ? (cur.inputPaused ? '已随桌宠暂停' : '猫咪已跟随系统指针，试试来回晃动')
      : '移入试逗';
    sync();
  };
})();
