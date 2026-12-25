/* 晴岚 · 程序化艺术字引擎 v2 (Qinglan Lettering)
 * 输入：汉字笔顺骨架（hanzi-writer-data medians，Arphic PL）
 * 骨相：去入笔 / 去短钩 / 横平竖直吸附 / 圆角转折 / 圆端等线
 * 分级：tier 'name'  —— 完整版：渐变 + 生长浪线 + 四芒星
 *       tier 'title' —— 简化版：单色墨蓝，无浪线无星芒
 * 浪线：按字形择笔生长（末字右端横/捺优先，底部长横次之），复杂字或无合适笔画时取消；
 *       主浪线由主笔画宽度渐收至 18%→0，辅助细线 10%，二者自笔端切线方向自然延出。
 * 入场：波形牵引 → 空心笔画浮现 → 笔画翻转展开 → 局部色散 → 字形聚合 → 星芒点亮（≈1.15s）
 *       笔顺数据保留于字内，字与字之间按归一化进度交错生成。
 */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const BASE = 900, GAP = 150, MINW = 520;
  const GLYPHS = root.QL_GLYPHS;
  let uid = 0;

  const mk = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const f = v => Math.round(v * 10) / 10;
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => 1 - Math.pow(1 - t, 3);
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  function turn(a, b, c) {
    let d = ang(b, c) - ang(a, b);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d);
  }
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.map(p => p.slice());
    const a = pts[0], b = pts[pts.length - 1], L = dist(a, b) || 1;
    let dmax = 0, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L;
      if (d > dmax) { dmax = d; idx = i; }
    }
    if (dmax > eps) return rdp(pts.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(pts.slice(idx), eps));
    return [a.slice(), b.slice()];
  }
  function cleanStroke(median) {
    let p = rdp(median.map(([x, y]) => [x, BASE - y]), 26);
    if (p.length > 2 && dist(p[0], p[1]) < 60 && turn(p[0], p[1], p[2]) > 0.5) p.shift();
    if (p.length > 2) {
      const n = p.length;
      if (dist(p[n - 2], p[n - 1]) < 58 && turn(p[n - 3], p[n - 2], p[n - 1]) > 1.0) p.pop();
    }
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], deg = Math.abs(ang(a, b) * 180 / Math.PI);
      if (deg < 9 || deg > 171) b[1] = a[1];
      else if (Math.abs(deg - 90) < 9) b[0] = a[0];
    }
    if (dist(p[0], p[p.length - 1]) < 70) {
      const a = p[0], b = p[p.length - 1], t = ang(a, b), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      p = [[m[0] - Math.cos(t) * 38, m[1] - Math.sin(t) * 38], [m[0] + Math.cos(t) * 38, m[1] + Math.sin(t) * 38]];
    }
    return p;
  }
  function roundedPath(p, r) {
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i - 1], b = p[i], c = p[i + 1], l1 = dist(a, b), l2 = dist(b, c);
      if (!l1 || !l2) continue;
      const rr = Math.min(r, l1 / 2, l2 / 2);
      const u1 = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], u2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
      d += `L${f(b[0] - u1[0] * rr)} ${f(b[1] - u1[1] * rr)}Q${f(b[0])} ${f(b[1])} ${f(b[0] + u2[0] * rr)} ${f(b[1] + u2[1] * rr)}`;
    }
    const l = p[p.length - 1];
    return d + `L${f(l[0])} ${f(l[1])}`;
  }
  const polyLen = p => p.reduce((s, q, i) => s + (i ? dist(p[i - 1], q) : 0), 0);

  function layout(text, gap = GAP) {
    const glyphs = [];
    let x = 0;
    for (const ch of text) {
      const med = GLYPHS && GLYPHS[ch];
      if (!med) { glyphs.push({ ch, missing: true, x, w: 860 }); x += 860 + gap; continue; }
      const strokes = med.map(cleanStroke);
      let minX = Infinity, maxX = -Infinity;
      for (const s of strokes) for (const q of s) { minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); }
      const w = Math.max(maxX - minX, MINW), dx = x - minX + (w - (maxX - minX)) / 2;
      for (const s of strokes) for (const q of s) q[0] += dx;
      glyphs.push({ ch, strokes, x, w, maxX: maxX + dx });
      x += w + gap;
    }
    return { glyphs, width: Math.max(0, x - gap) };
  }

  /* ── 生长浪线 ── */
  function spline(ctrl, step = 12) {
    const out = [];
    const P = i => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
    for (let i = 0; i < ctrl.length - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const n = Math.max(2, Math.ceil(dist(p1, p2) / step));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(j => .5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(ctrl[ctrl.length - 1].slice());
    return out;
  }
  function frame(c) {
    const L = [0];
    for (let i = 1; i < c.length; i++) L.push(L[i - 1] + dist(c[i - 1], c[i]));
    const tot = L[L.length - 1] || 1;
    const N = c.map((p, i) => {
      const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = dist(a, b) || 1;
      let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      if (ny < 0) { nx = -nx; ny = -ny; }                    // 法线统一朝下
      return [nx, ny];
    });
    return { L, tot, N };
  }
  function ribbon(c, wf) {
    const { L, tot, N } = frame(c), left = [], right = [];
    c.forEach((p, i) => {
      const w = wf(L[i] / tot) / 2;
      left.push(`${f(p[0] - N[i][0] * w)} ${f(p[1] - N[i][1] * w)}`);
      right.push(`${f(p[0] + N[i][0] * w)} ${f(p[1] + N[i][1] * w)}`);
    });
    return 'M' + left.join('L') + 'L' + right.reverse().join('L') + 'Z';
  }
  function chooseGrowth(glyphs) {
    const real = glyphs.filter(g => !g.missing);
    if (!real.length) return null;
    let bottom = 0;
    real.forEach(g => g.strokes.forEach(s => s.forEach(q => { bottom = Math.max(bottom, q[1]); })));
    const last = real[real.length - 1], cands = [];
    real.forEach(g => {
      const complex = g.strokes.length > 10 ? .45 : g.strokes.length > 8 ? .8 : 1;
      g.strokes.forEach((s, si) => {
        const n = s.length, a = s[n - 2], b = s[n - 1], len = polyLen(s), L = dist(a, b) || 1;
        const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L;
        if (dx < .55 || len < 220) return;
        if (g === last && b[0] >= g.maxX - 70) {
          cands.push({ end: b, dir: [dx, dy], kind: dy > .3 ? 'sweep' : 'flow', score: (1 + len / 1400 + (si === g.strokes.length - 1 ? .3 : 0)) * complex });
        } else if (g !== last && Math.abs(dy) < .2 && b[1] >= bottom - 90) {
          cands.push({ end: b, dir: [dx, dy], kind: 'under', score: (.78 + len / 1600) * complex });
        }
      });
    });
    cands.sort((a, b) => b.score - a.score);
    return cands.length && cands[0].score >= .9 ? Object.assign(cands[0], { bottom }) : null;
  }
  function growthLine(c) {
    const [ex, ey] = c.end, [dx, dy] = c.dir;
    if (c.kind === 'sweep') return spline([[ex, ey], [ex + dx * 90, ey + dy * 90], [ex + dx * 90 + 170, ey + dy * 90 + 26], [ex + dx * 90 + 400, ey + dy * 90 + 10]]);
    if (c.kind === 'flow') return spline([[ex, ey], [ex + 110, ey + dy * 110 + 4], [ex + 280, ey + 38], [ex + 480, ey + 24]]);
    const ty = c.bottom + 50;
    return spline([[ex, ey], [ex + 110, ey + 10], [ex + 300, ty], [ex + 600, ty - 12]]);
  }

  /* ── 渲染 ── */
  function render(host, text, opts = {}) {
    const tier = opts.tier || 'name', full = tier === 'name';
    const size = opts.size || 72, W = opts.weight || (full ? 96 : 88);
    // High-frequency section titles ('title' tier) render instantaneously; 'name' tier animates crisply within UI budget
    const animate = full && opts.animate !== false && document.documentElement.dataset.motion === 'full';
    const id = 'ql' + (++uid);
    const { glyphs, width } = layout(text, full ? 190 : 245);
    const grow = full ? chooseGrowth(glyphs) : null;
    host.replaceChildren();
    host.setAttribute('aria-label', text);
    const padL = W, padR = full ? 560 : W, padT = W, padB = full ? 140 : W;
    const skew = full ? Math.tan(-6 * Math.PI / 180) : 0;
    const vbX = -padL + skew * 1000, vbW = width + padL + padR - skew * 1000, vbY = -padT, vbH = 1000 + padT + padB - 80;
    const svg = mk('svg', { viewBox: `${f(vbX)} ${vbY} ${f(vbW)} ${vbH}`, width: f(vbW * size / 1024), height: f(vbH * size / 1024), class: 'ql ql-' + tier, 'aria-label': text, role: 'img' }, host);
    // Shadow-root icon rules can otherwise shrink an entire name to 21px.
    svg.style.width = svg.getAttribute('width') + 'px';
    svg.style.stroke = 'none';
    const defs = mk('defs', {}, svg);
    const grad = (gid, attrs, stops) => {
      const g = mk('linearGradient', Object.assign({ id: id + gid, gradientUnits: 'userSpaceOnUse' }, attrs), defs);
      stops.forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a == null ? 1 : a }, g));
    };
    grad('g', { x1: 0, y1: 80, x2: Math.min(width, 900) * .35, y2: 1000 },
      opts.palette || (full ? [[0, '#0B1422'], [.45, '#15335C'], [.8, 'var(--name-blue,#2A6FD6)'], [1, 'var(--name-tip,#5FA8FA)']] : [[0, '#15335C'], [1, '#15335C']]));
    grad('w', { x1: 0, y1: 0, x2: width + 500, y2: 0 }, [[0, 'var(--name-blue,#2A6FD6)'], [.6, 'var(--name-tip,#4F98F2)'], [1, 'var(--wave-tip,#8EC2F7)']]);
    grad('au', { x1: -60, y1: -60, x2: 60, y2: 60 }, [[0, '#F7E9C4'], [.45, '#D9B877'], [.7, '#A47E40'], [1, '#E8CE92']]);
    const rg = mk('radialGradient', { id: id + 'gl' }, defs);
    [[0, '#FFF6DD', .6], [.5, '#F3DDA8', .16], [1, '#F3DDA8', 0]].forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, rg));

    // 笔画几何
    const strokes = [];
    glyphs.forEach((g, gi) => {
      if (g.missing) return;
      g.strokes.forEach((s, si) => {
        const a = s[0], b = s[s.length - 1];
        strokes.push({ d: roundedPath(s, 96), gi, si, n: g.strokes.length, len: polyLen(s), horiz: Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) });
      });
    });
    const word = mk('g', full ? { transform: 'skewX(-6)' } : {}, svg);
    const strokeAttrs = (col, w) => ({ fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

    // 空心笔画遮罩（只露出笔画外缘）
    let rimG = null, carrier = null, dispC = null, dispV = null;
    if (full && animate) {
      const m = mk('mask', { id: id + 'rim', maskUnits: 'userSpaceOnUse', x: vbX - 200, y: vbY - 200, width: vbW + 400, height: vbH + 400 }, defs);
      const mw = mk('g', strokeAttrs('#fff', W), m), mb = mk('g', strokeAttrs('#000', W - 14), m);
      strokes.forEach(s => { mk('path', { d: s.d }, mw); mk('path', { d: s.d }, mb); });
      carrier = mk('path', { d: (() => { let d = ''; for (let i = 0; i <= 60; i++) { const u = i / 60, x = -260 + u * (width + 520); d += (i ? 'L' : 'M') + f(x) + ' ' + f(520 + 90 * Math.sin(u * Math.PI * 5) * (1 - u * .6)); } return d; })(), pathLength: 1, fill: 'none', stroke: `url(#${id}w)`, 'stroke-width': 10, 'stroke-linecap': 'round' }, word);
      rimG = mk('g', Object.assign(strokeAttrs('#4F98F2', W), { mask: `url(#${id}rim)` }), word);
      dispC = mk('g', Object.assign(strokeAttrs('#22C3FF', W), { opacity: .7, style: 'mix-blend-mode:multiply' }), word);
      dispV = mk('g', Object.assign(strokeAttrs('#8C7BFF', W), { opacity: .7, style: 'mix-blend-mode:multiply' }), word);
    }
    const body = mk('g', strokeAttrs(`url(#${id}g)`, W), word);

    const seq = [];
    let unfoldEnd = 0;
    strokes.forEach((s, k) => {
      // Appreciable ~640ms calligraphic stroke-order reveal with flowing wave-tail bloom
      const base = (s.si / s.n) * 148 + (76 * s.gi) / Math.max(1, glyphs.length - 1);
      const p = mk('path', { d: s.d, pathLength: 1 }, body);
      p.style.transformBox = 'fill-box'; p.style.transformOrigin = 'center';
      const jx = (hash(k + 7) - .5) * 42, jy = (hash(k + 13) - .5) * 42;
      const flat = s.horiz ? 'scale(1, .16)' : 'scale(.16, 1)';
      seq.push([p, 'unfold', base + 38, 310, { jx, jy, flat }]);
      unfoldEnd = Math.max(unfoldEnd, base + 348);
      if (rimG) {
        const r = mk('path', { d: s.d, pathLength: 1 }, rimG);
        seq.push([r, 'draw', base, 220]);
        [[dispC, 10], [dispV, -10]].forEach(([g, off]) => {
          const q = mk('path', { d: s.d }, g);
          q.style.transformBox = 'fill-box'; q.style.transformOrigin = 'center';
          seq.push([q, 'disp', base + 52, 290, { jx, jy, flat, off }]);
        });
      }
    });
    glyphs.forEach(g => {
      if (!g.missing) return;
      const t = mk('text', { x: g.x + g.w / 2, y: 780, 'text-anchor': 'middle', 'font-size': 860, fill: `url(#${id}g)`, 'font-family': 'DengXian Light, DengXian, Microsoft YaHei UI', 'font-weight': 300 }, svg);
      t.textContent = g.ch;
      seq.push([t, 'fade', 200, 400]);
    });

    let tip = null;
    if (grow) {
      const c = growthLine(grow), fr = frame(c);
      const main = mk('path', { d: ribbon(c, u => u < .22 ? lerp(W, W * .18, ease(u / .22)) : u < .8 ? lerp(W * .18, W * .14, (u - .22) / .58) : lerp(W * .14, 0, (u - .8) / .2)), fill: `url(#${id}w)` }, word);
      const off = W * .5 + 30, i0 = Math.floor(c.length * .3), i1 = Math.floor(c.length * .92);
      const ac = c.slice(i0, i1).map((p, j) => [p[0] + fr.N[i0 + j][0] * off, p[1] + fr.N[i0 + j][1] * off]);
      const aux = ac.length > 3 ? mk('path', { d: ribbon(ac, u => W * .1 * Math.pow(Math.sin(Math.PI * u), .5)), fill: `url(#${id}w)`, opacity: .8 }, word) : null;
      // 生长：以中心线描边作遮罩逐段显影
      const gm = mk('mask', { id: id + 'grow', maskUnits: 'userSpaceOnUse', x: vbX - 200, y: vbY - 200, width: vbW + 400, height: vbH + 400 }, defs);
      const cd = 'M' + c.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
      const mp = mk('path', { d: cd, pathLength: 1, fill: 'none', stroke: '#fff', 'stroke-width': W * 1.2, 'stroke-linecap': 'round' }, gm);
      const mp2 = mk('path', { d: 'M' + ac.map(p => f(p[0]) + ' ' + f(p[1])).join('L'), pathLength: 1, fill: 'none', stroke: '#fff', 'stroke-width': 40, 'stroke-linecap': 'round' }, gm);
      main.setAttribute('mask', `url(#${id}grow)`); if (aux) aux.setAttribute('mask', `url(#${id}grow)`);
      seq.push([mp, 'draw', Math.max(0, unfoldEnd - 170), 255]);
      if (ac.length > 3) seq.push([mp2, 'draw', Math.max(0, unfoldEnd - 120), 245]);
      const e = c[c.length - 1], e0 = c[c.length - 4] || c[0], l = dist(e0, e) || 1;
      tip = [e[0] + (e[0] - e0[0]) / l * 46, e[1] + (e[1] - e0[1]) / l * 46];
    } else if (full) {
      const g = [...glyphs].reverse().find(q => !q.missing);
      if (g) tip = [g.maxX + 70, 120];
    }
    if (tip) {
      const star = mk('g', { transform: `translate(${f(tip[0])} ${f(tip[1])})` }, word);
      star.dataset.at = `translate(${f(tip[0])}px, ${f(tip[1])}px)`;
      mk('circle', { r: 70, fill: `url(#${id}gl)` }, star);
      mk('path', { d: 'M0-74C6-18 18-6 74 0 18 6 6 18 0 74-6 18-18 6-74 0-18-6-6-18 0-74Z', fill: `url(#${id}au)` }, star);
      seq.push([star, 'pop', Math.max(0, unfoldEnd - 45), 250]);
    }

    let total = 0;
    for (const [el, kind, delay, dur, o] of seq) {
      total = Math.max(total, delay + dur);
      if (!animate) continue;
      const E = 'cubic-bezier(.16,1,.3,1)';
      if (kind === 'unfold') {
        el.animate([
          { transform: `translate(${o.jx}px, ${o.jy}px) ${o.flat}`, opacity: 0 },
          { opacity: 1, offset: .25 },
          { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 }], { duration: dur, delay, easing: E, fill: 'backwards' });
      } else if (kind === 'disp') {
        el.animate([
          { transform: `translate(${o.jx + o.off}px, ${o.jy}px) ${o.flat}`, opacity: 0 },
          { transform: `translate(${o.off * .6}px, 0px) scale(1, 1)`, opacity: 1, offset: .35 },
          { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 0 }], { duration: dur, delay, easing: E, fill: 'both' });
      } else if (kind === 'draw') {
        el.setAttribute('stroke-dasharray', '1 2');
        el.animate([{ strokeDashoffset: 1, opacity: 0 }, { opacity: 1, offset: .05 }, { strokeDashoffset: 0, opacity: 1 }], { duration: dur, delay, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'backwards' });
      } else if (kind === 'pop') {
        const at = el.dataset.at;
        el.animate([{ transform: at + ' scale(0.86) rotate(-24deg)', opacity: 0 }, { transform: at + ' scale(1.08) rotate(3deg)', opacity: 1, offset: .55 }, { transform: at + ' scale(1) rotate(0deg)', opacity: 1 }],
          { duration: dur, delay, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
      } else if (kind === 'fade') {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, delay, fill: 'backwards' });
      }
    }
    if (animate && rimG) {
      rimG.animate([{ opacity: 1 }, { opacity: 1, offset: .72 }, { opacity: 0 }], { duration: unfoldEnd, fill: 'forwards' });
      carrier.setAttribute('stroke-dasharray', '1 2');
      carrier.animate([{ strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: .3, opacity: .9, offset: .45 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 680, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    } else if (carrier) carrier.remove();
    return { svg, duration: total, grow: grow ? grow.kind : 'none' };
  }

  // Snapshot refreshes skip re-animating the same character; switching character in Resonance Archive reveals crisply.
  function name(host, text, size) {
    if (host.querySelector('.ql-name') && host.getAttribute('aria-label') === text) return;
    render(host, text, { tier: 'name', size, animate: host?.id !== 'bookName' });
  }

  root.Lettering = { render, name };
})(window);
