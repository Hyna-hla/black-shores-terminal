'use strict';

(() => {
  const canvas = document.getElementById('catPreview');
  const ctx = canvas.getContext('2d');
  const section = canvas.closest('.scroll');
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
    // A settings update can scroll or unhide this section before the
    // observer's first delivery. Read the actual clip on every resync.
    const box = canvas.getBoundingClientRect();
    const clip = section.getBoundingClientRect();
    visible = box.bottom > clip.top && box.top < clip.bottom && w > 0 && h > 0;
    if (!visible || live || !w || !h || document.hidden) {
      scene = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const scale = Math.min(size / 100, h / 153, coat==='lucille' ? w/135 : coat==='yaya' ? w/219 : 1);
    if (!scene || scene.width !== w || scene.height !== h || canvas.width !== Math.round(w * devicePixelRatio)) {
      canvas.width = Math.round(w * devicePixelRatio);
      canvas.height = Math.round(h * devicePixelRatio);
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      scene = new CursorCatScene(w, h, coat, scale, true);
      const now = performance.now();
      scene.input({ x: w * .5, y: h * .85 }, now);
    } else if (scene.coat !== coat || scene.scale !== scale) {
      const switched = scene.coat !== coat;
      scene.coat = coat;
      scene.resize(w, h, scale);
      if (coat === 'lucille' || coat === 'yaya') {
        if (switched) scene.input({x: w / 2, y: h * .85}, performance.now());
      } else if (coat === 'maodie') scene.hiss(performance.now());
      else scene.cat.meow(.6);
    }
    scene.loop = options.loop;
    scene.autoFish = options.fish;
    wake();
  }
  window.previewLucille = action => {
    sync();
    if (!scene || scene.coat !== 'lucille') return;
    scene.input({x:scene.x, y:scene.y, action}, performance.now());
    wake();
  };
  window.previewYayaFishing = () => {
    sync();
    if (!scene || scene.coat !== 'yaya') return;
    scene.input({x:scene.x,y:scene.y,action:'fish'},performance.now());
    wake();
  };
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
    if (scene && scene.state !== 'roll' && scene.state !== 'jump') e.preventDefault();
    pointer(e, 'wheel', -e.deltaY);
  };
  const viewport = new IntersectionObserver(sync, {root: section});
  const layout = new ResizeObserver(sync);
  viewport.observe(canvas);
  layout.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  window.updateCatPreview = cur => {
    const lucille = cur.catCoat === 'lucille';
    options = { live: cur.cursorCat, coat: cur.catCoat, size: cur.catSize, loop: lucille ? cur.lucilleLoop : cur.yayaLoop, fish: lucille ? cur.lucilleNap : cur.yayaFish };
    const yaya = cur.catCoat === 'yaya';
    document.getElementById('catMoves').textContent = lucille
      ? '左键摇摆 · 右键欢笑 · 滚轮猫跳 · 拖动推球'
      : yaya
      ? '左键摇摆 · 双击捧脸舞 · 右键喝奶茶 · 拖动推球 · 滚轮跳跃'
      : cur.catCoat === 'maodie'
      ? '右键哈气 · 双击双扑 · 拖动推球 · 滚轮翻身'
      : '左右键拍爪 · 中键双扑 · 拖动推球 · 滚轮翻身';
    canvas.parentElement.dataset.live = String(cur.cursorCat);
    document.getElementById('catHint').textContent = cur.cursorCat
      ? (cur.inputPaused ? '已随桌宠暂停' : lucille ? (cur.lucilleNap ? '停下鼠标 22 秒，露希尔会去角落睡觉' : '露希尔正在跟随指针，右键看她笑') : yaya ? (cur.yayaFish ? '停下鼠标 22 秒，娅娅会去钓鱼' : '娅娅正在跟随指针，右键请她喝奶茶') : '猫咪已跟随系统指针，试试来回晃动')
      : (lucille || yaya) ? '移入互动' : '移入试逗';
    sync();
  };
})();
