// Desktop-only SVG field and molecular separators. Loaded after the settings DOM.
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const TAU = Math.PI * 2;
  /* ═════════ 隔离多重分子直线 ═════════ */
  function molecule(host) {
    host.replaceChildren();
    const W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    const svg = mk('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'mol-svg' }, host);
    const type = host.dataset.mol;
    if (type === 'corner') {           // 角标：一个原子 + 两条双键
      const at = host.dataset.at, sx = at.includes('r') ? -1 : 1, sy = at.includes('b') ? -1 : 1;
      const ox = sx > 0 ? 3.5 : W - 3.5, oy = sy > 0 ? 3.5 : H - 3.5;
      [-1.2, 1.2].forEach(o => {
        mk('line', { x1: ox + sx * 6, y1: oy + o, x2: ox + sx * (W - 6), y2: oy + o, class: o > 0 ? 'thin' : '' }, svg);
        mk('line', { x1: ox + o, y1: oy + sy * 6, x2: ox + o, y2: oy + sy * (H - 6), class: o > 0 ? 'thin' : '' }, svg);
      });
      mk('circle', { cx: ox, cy: oy, r: 2.8, class: 'atom' }, svg);
      mk('circle', { cx: ox + sx * (W - 2), cy: oy, r: 1.4, class: 'dot' }, svg);
      mk('circle', { cx: ox, cy: oy + sy * (H - 2), r: 1.4, class: 'dot' }, svg);
      return;
    }
    const horiz = type === 'h', bonds = +(host.dataset.bonds || 2);
    const L = horiz ? W : H, T = horiz ? H : W;
    const nodes = (host.dataset.nodes || '0,1').split(',').map(Number);
    const branches = (host.dataset.branch || '').split(',').filter(Boolean).map(Number);
    const mid = Math.round(T / 2) + .5, gap = 2.5;
    const P = (s, o) => horiz ? [s, mid + o] : [mid + o, s];
    const pos = nodes.map(f => Math.min(L - 3.5, Math.max(3.5, f * L)));
    for (let i = 0; i < pos.length - 1; i++) {
      const a = pos[i] + 6.5, b = pos[i + 1] - 6.5;
      if (b <= a) continue;
      for (let k = 0; k < bonds; k++) {
        const o = (k - (bonds - 1) / 2) * gap, [x1, y1] = P(a, o), [x2, y2] = P(b, o);
        mk('line', { x1, y1, x2, y2, class: k ? 'thin' : '' }, svg);
      }
    }
    pos.forEach((s, i) => {
      const [x, y] = P(s, 0);
      if (i === 0 || i === pos.length - 1) mk('circle', { cx: x, cy: y, r: 2.7, class: 'atom' }, svg);
      else { mk('circle', { cx: x, cy: y, r: 4.2, class: 'halo' }, svg); mk('circle', { cx: x, cy: y, r: 1.6, class: 'dot' }, svg); }
    });
    branches.forEach(f => {               // 支链：60° 双键 + 末端原子
      const [x, y] = P(Math.min(L - 3.5, Math.max(3.5, f * L)), 0);
      const ang = horiz ? -Math.PI / 3 : -Math.PI / 6, ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux, len = 15;
      [-1.2, 1.2].forEach(o => mk('line', { x1: x + ux * 6 + nx * o, y1: y + uy * 6 + ny * o, x2: x + ux * len + nx * o, y2: y + uy * len + ny * o, class: o > 0 ? 'thin' : '' }, svg));
      mk('circle', { cx: x + ux * (len + 3), cy: y + uy * (len + 3), r: 2.3, class: 'atom' }, svg);
    });
  }
  /* ═════════ 不规则函数曲线 + 交错编织线（背景场） ═════════ */
  const field = $('#field');
  const fDefs = mk('defs', {}, field);
  const fGrads = [];
  function grad(id, stops) {
    const g = mk('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 1000, y2: 0 }, fDefs);
    stops.forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g));
    fGrads.push(g);
  }
  grad('fb', [[0, '#3A7FE0', 0], [.22, '#3A7FE0', .18], [.45, '#3A7FE0', .55], [.72, '#86B6F2', .5], [1, '#3A7FE0', 0]]);
  grad('fw', [[0, '#fff', 0], [.25, '#fff', .85], [.6, '#fff', 1], [.88, '#fff', .7], [1, '#fff', 0]]);
  grad('fg', [[0, '#C9A464', 0], [.28, '#E6CB8E', .75], [.52, '#A27C3E', .9], [.78, '#E9D3A0', .7], [1, '#C9A464', 0]]);
  const fieldG = mk('g', {}, field);
  const fieldNodes = mk('g', {}, field);
  const AMP = [1, .46, .22, .1];
  const CURVES = [
    { y: .12, A: 20, s: -.05, f: [.52, 1.27, 2.9, 4.6], ph: [0, 1.7, 3.1, .4], w: [.05, -.09, .13, -.06], tone: 'w', sw: 1.5 },
    { y: .25, A: 30, s: .07, f: [.38, 1.1, 2.35, 3.8], ph: [2, .3, 1.2, 2.6], w: [-.04, .07, -.1, .08], tone: 'b', sw: .8 },
    { y: .5, A: 40, s: -.14, f: [.45, .98, 2.2, 3.3], ph: [1, 2.2, .6, 1.9], w: [.03, -.06, .09, -.05], braid: { n: 3, B: 13, f: 3.4, w: .35, tones: ['b', 'w', 'g'], sw: [.9, 1.4, .8] } },
    { y: .67, A: 26, s: .04, f: [.6, 1.45, 2.7, 5.1], ph: [.4, 1.1, 2.7, .2], w: [-.05, .08, -.12, .07], tone: 'w', sw: 1.8 },
    { y: .83, A: 22, s: .09, f: [.33, 1.2, 2.5, 4.2], ph: [2.4, .9, 1.6, 3], w: [.04, -.07, .1, -.09], braid: { n: 2, B: 9, f: 2.3, w: -.28, tones: ['w', 'b'], sw: [1.4, .8] } },
    { y: .93, A: 14, s: -.03, f: [.5, 1.6, 3.3, 5.5], ph: [1.3, 2.9, .5, 1.1], w: [.06, -.05, .08, -.1], tone: 'g', sw: .75 },
  ];
  CURVES.forEach(c => {
    const n = c.braid ? c.braid.n : 1;
    c.paths = [];
    for (let k = 0; k < n; k++) {
      const tone = c.braid ? c.braid.tones[k] : c.tone, sw = c.braid ? c.braid.sw[k] : c.sw;
      const shadow = tone === 'w' ? mk('path', { class: 'curve', pathLength: 1, stroke: 'url(#fb)', 'stroke-width': sw + 1.6, opacity: .32 }, fieldG) : null;
      const p = mk('path', { class: 'curve', pathLength: 1, stroke: `url(#f${tone})`, 'stroke-width': sw }, fieldG);
      p.style.animationDelay = (CURVES.indexOf(c) * 120 + k * 60) + 'ms';
      if (shadow) shadow.style.animationDelay = p.style.animationDelay;
      c.paths.push({ el: p, tone, shadow });
    }
  });
  const NODE_POOL = [];
  function nodeAt(i) {
    if (!NODE_POOL[i]) {
      const g = mk('g', {}, fieldNodes);
      mk('circle', { r: 5, fill: 'none', 'stroke-width': .6, opacity: .45 }, g);
      mk('circle', { r: 2.1, fill: '#fff', 'stroke-width': 1 }, g);
      NODE_POOL[i] = g;
    }
    return NODE_POOL[i];
  }
  const smooth = p => {
    let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
    for (let i = 1; i < p.length - 1; i++) d += `Q${p[i][0].toFixed(1)} ${p[i][1].toFixed(1)} ${((p[i][0] + p[i + 1][0]) / 2).toFixed(1)} ${((p[i][1] + p[i + 1][1]) / 2).toFixed(1)}`;
    const l = p[p.length - 1];
    return d + `L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
  };
  let FW = 0, FH = 0, LENS = { x: 0, y: 0 };
  function sizeField() {
    FW = innerWidth; FH = innerHeight;
    field.setAttribute('viewBox', `0 0 ${FW} ${FH}`);
    fGrads.forEach(g => g.setAttribute('x2', FW));
    const s = $('#petbox').getBoundingClientRect();
    LENS = { x: s.left + s.width / 2, y: s.top + s.height / 2, sx: 190, sy: 210, k: 64 };
  }
  function fieldFrame(t, kick) {
    const N = 96, nodes = [];
    for (const c of CURVES) {
      const strands = [];
      for (let k = 0; k < c.paths.length; k++) {
        const pts = new Array(N + 1);
        for (let i = 0; i <= N; i++) {
          const u = i / N, x = -40 + u * (FW + 80);
          let y = c.y * FH + c.s * (u - .5) * FH, v = 0;
          for (let j = 0; j < 4; j++) v += AMP[j] * Math.sin(TAU * c.f[j] * u + c.ph[j] + c.w[j] * t * 1.6);
          const env = .6 + .4 * Math.sin(TAU * .7 * u + c.ph[0] + t * .05);
          y += v * c.A * env * (1 + kick * .6);
          if (c.braid) y += c.braid.B * env * Math.sin(TAU * c.braid.f * u + k * TAU / c.braid.n + t * c.braid.w);
          const dx = x - LENS.x, dy = y - LENS.y;
          y += LENS.k * Math.tanh(dy / 34) * Math.exp(-(dx * dx) / (2 * LENS.sx * LENS.sx) - (dy * dy) / (2 * LENS.sy * LENS.sy));
          pts[i] = [x, y];
        }
        const dStr = smooth(pts);
        c.paths[k].el.setAttribute('d', dStr);
        if (c.paths[k].shadow) c.paths[k].shadow.setAttribute('d', dStr);
        strands.push(pts);
      }
      // 交错节点：同一 x 网格，符号翻转即交点
      for (let a = 0; a < strands.length; a++) for (let b = a + 1; b < strands.length; b++) {
        const A = strands[a], B = strands[b], gold = c.paths[a].tone === 'g' || c.paths[b].tone === 'g';
        for (let i = 0; i < N; i++) {
          const d0 = A[i][1] - B[i][1], d1 = A[i + 1][1] - B[i + 1][1];
          if (d0 * d1 < 0) {
            const f = d0 / (d0 - d1), x = A[i][0] + f * (A[i + 1][0] - A[i][0]), y = A[i][1] + f * (A[i + 1][1] - A[i][1]);
            if (x > 220 && x < FW - 10) nodes.push([x, y, gold]);
          }
        }
      }
    }
    nodes.forEach(([x, y, gold], i) => {
      const g = nodeAt(i), col = gold ? '#B8914F' : '#3A7FE0';
      g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      g.firstChild.setAttribute('stroke', col); g.lastChild.setAttribute('stroke', col);
      g.style.display = '';
    });
    for (let i = nodes.length; i < NODE_POOL.length; i++) NODE_POOL[i].style.display = 'none';
  }
  /* 罗马音旁的三股编织花饰 */
  const braid = $('#braid'), braidPaths = ['#3A7FE0', '#9DBFE8', 'url(#bg)'].map((c, i) => mk('path', { fill: 'none', stroke: c, 'stroke-width': i === 1 ? 1.3 : .9, 'stroke-linecap': 'round' }, braid));
  { const d = mk('defs', {}, braid), g = mk('linearGradient', { id: 'bg' }, d); [[0, '#E8CE92'], [.5, '#A47E40'], [1, '#F7E9C4']].forEach(([o, c]) => mk('stop', { offset: o, 'stop-color': c }, g)); }
  mk('path', { d: 'M80 9c.5 2.6 1.4 3.5 4 4-2.6.5-3.5 1.4-4 4-.5-2.6-1.4-3.5-4-4 2.6-.5 3.5-1.4 4-4z', transform: 'translate(0 -4)', fill: 'url(#bg)' }, braid);
  function braidFrame(t) {
    braidPaths.forEach((p, k) => {
      let d = '';
      for (let i = 0; i <= 40; i++) {
        const u = i / 40, x = u * 74, env = Math.sin(Math.PI * u);
        const y = 9 + env * 5.5 * Math.sin(TAU * 1.6 * u + k * TAU / 3 + t * .9);
        d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
      }
      p.setAttribute('d', d);
    });
  }

  const app = $('.app');
  const doc = document.documentElement;
  let raf = 0, started = 0, kick = 0, px = 0, py = 0, tx = 0, ty = 0;
  // Keep slow SVG paths near 30 fps even on high refresh rate displays.
  let lastFrame = -Infinity;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - lastFrame < 1000 / 30 - 1) return;
    const dt = Math.min(3, (now - lastFrame) * .06);
    lastFrame = now;
    const t = (now - started) / 1000;
    px += (tx - px) * (1 - .94 ** dt);
    py += (ty - py) * (1 - .94 ** dt);
    kick *= .96 ** dt;
    const pan = `translate(${(-px * 8).toFixed(2)} ${(-py * 6).toFixed(2)})`;
    fieldG.setAttribute('transform', pan);
    fieldNodes.setAttribute('transform', pan);
    fieldFrame(t, kick);
    braidFrame(t);
  }

  // Rendering a static frame keeps the same geometry at every motion level.
  function syncRunning() {
    const visible = doc.dataset.theme === 'qinglan' && app.dataset.active === 'home'
      && !document.hidden && !doc.matches('[data-window-hidden], [data-game-paused], .atlas-visible, .journal-open')
      && !app.matches('.v37-opening-hold, .immersive');
    const moving = visible && doc.dataset.motion === 'full';
    if (!moving) {
      cancelAnimationFrame(raf);
      raf = 0;
      px = py = tx = ty = kick = 0;
    }
    if (!visible) return;
    sizeField();
    if (!moving) {
      fieldG.removeAttribute('transform');
      fieldNodes.removeAttribute('transform');
      fieldFrame(0, 0);
      braidFrame(0);
    } else if (!raf) {
      started = performance.now();
      lastFrame = -Infinity;
      raf = requestAnimationFrame(frame);
    }
  }

  const molecules = new ResizeObserver(entries => entries.forEach(({ target }) => molecule(target)));
  document.querySelectorAll('[data-mol]').forEach(el => molecules.observe(el));
  const state = new MutationObserver(syncRunning);
  state.observe(app, { attributes: true, attributeFilter: ['data-active', 'class'] });
  state.observe(doc, { attributes: true, attributeFilter: ['class', 'data-motion', 'data-theme', 'data-window-hidden', 'data-game-paused'] });
  new ResizeObserver(syncRunning).observe($('#stage'));
  document.addEventListener('visibilitychange', syncRunning);
  window.addEventListener('resize', syncRunning);
  window.addEventListener('v37-character-change', e => {
    if (raf && !e.detail.firstMount) kick = 1;
  });
  window.addEventListener('pointermove', e => {
    if (!raf) return;
    tx = e.clientX / innerWidth * 2 - 1;
    ty = e.clientY / innerHeight * 2 - 1;
  }, { passive: true });
  syncRunning();
})();
