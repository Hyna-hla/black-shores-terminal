// Black Shores Terminal v3.7 — Unified Kinetics, Preferences, Reticle, Transitions & Wireframe Primitive
import kineticsCSS from './kinetics.css';

const PREF_KEYS = {
  theme: 'omni-ui-theme',
  tone: 'omni-ui-qinglan-tone',
  accent: 'omni-ui-accent',
  motion: 'omni-ui-motion',
  opening: 'omni-ui-opening',
  planet: 'omni-ui-planet',
  openingSeen: 'omni-ui-opening-seen',
};

const VALID = {
  theme: ['qinglan', 'paper'],
  tone: ['low', 'soft', 'bright'],
  accent: ['tide', 'flare', 'bloom'],
  motion: ['full', 'reduced', 'off'],
  opening: ['launch', 'always', 'off'],
  planet: ['high', 'standard', 'off'],
};

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const rnd = (a, b) => a + Math.random() * (b - a);
export const ease3 = (x) => 1 - Math.pow(1 - clamp(x), 3);
export const pad = (n, l = 2) => String(n).padStart(l, '0');

// Analytical damped harmonic oscillator sampled at 40 points -> CSS linear()
export function springCurve(z, hz, fallback) {
  if (typeof CSS === 'undefined' || !CSS.supports('animation-timing-function', 'linear(0, 1)')) {
    return fallback;
  }
  const w = 2 * Math.PI * hz;
  const wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z));
  const samples = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
    samples.push(i === 40 ? 1 : +x.toFixed(4));
  }
  return 'linear(' + samples.join(',') + ')';
}

export const E = {
  snap: springCurve(0.58, 1.8, 'cubic-bezier(.19,.95,.2,1.22)'),
  settle: springCurve(0.8, 1.45, 'cubic-bezier(.18,.76,.19,1.1)'),
  bounce: springCurve(0.4, 2.4, 'cubic-bezier(.18,1.48,.32,1)'),
  expo: 'cubic-bezier(.19,1,.22,1)',
  swift: 'cubic-bezier(.7,0,.2,1)',
  out: 'cubic-bezier(.4,0,.2,1)',
};

const sysReduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const shadowMirrors = new Set();

function readPref(key, fallback) {
  try {
    const v = localStorage.getItem(PREF_KEYS[key]);
    if (key === 'theme' && v === 'ink' && window.settingsAPI) {
      localStorage.setItem(PREF_KEYS.theme, 'qinglan');
      return 'qinglan';
    }
    if (v && VALID[key].includes(v)) return v;
  } catch {}
  return fallback;
}

const state = {
  theme: readPref('theme', 'qinglan'),
  tone: readPref('tone', 'soft'),
  accent: readPref('accent', 'tide'),
  motion: readPref('motion', sysReduced.matches ? 'reduced' : 'full'),
  opening: readPref('opening', 'launch'),
  planet: readPref('planet', 'high'),
  hasExplicitMotion: (() => {
    try { return localStorage.getItem(PREF_KEYS.motion) !== null; } catch { return false; }
  })(),
};

export function effectiveMotion() {
  if (state.motion === 'off') return 'off';
  if (state.motion === 'reduced' || (!state.hasExplicitMotion && sysReduced.matches)) return 'reduced';
  return 'full';
}

export const isOff = () => effectiveMotion() === 'off';
export const isReduced = () => effectiveMotion() !== 'full';

function syncTarget(el) {
  if (!el) return;
  el.dataset.theme = state.theme;
  el.dataset.tone = state.tone;
  el.dataset.accent = state.accent;
  el.dataset.motion = effectiveMotion();
  el.dataset.planet = state.planet;
}

export function applyPrefs() {
  const root = document.documentElement;
  syncTarget(root);
  root.style.setProperty('--snap', E.snap);
  root.style.setProperty('--settle', E.settle);
  root.style.setProperty('--bounce', E.bounce);
  root.style.setProperty('--expo', E.expo);
  root.style.setProperty('--swift', E.swift);
  for (const host of shadowMirrors) {
    if (!host.isConnected) { shadowMirrors.delete(host); continue; }
    syncTarget(host);
    host.style.setProperty('--snap', E.snap);
    host.style.setProperty('--settle', E.settle);
    host.style.setProperty('--bounce', E.bounce);
  }
  window.dispatchEvent(new CustomEvent('v37-prefs', { detail: { ...state, effectiveMotion: effectiveMotion() } }));
}

export function registerShadowHost(host) {
  if (!host) return;
  shadowMirrors.add(host);
  syncTarget(host);
  host.style.setProperty('--snap', E.snap);
  host.style.setProperty('--settle', E.settle);
  host.style.setProperty('--bounce', E.bounce);
}

export function getPrefs() {
  return { ...state, effectiveMotion: effectiveMotion() };
}

export function setPref(key, value) {
  if (!VALID[key] || !VALID[key].includes(value)) return false;
  state[key] = value;
  if (key === 'motion') state.hasExplicitMotion = true;
  try { localStorage.setItem(PREF_KEYS[key], value); } catch {}
  applyPrefs();
  return true;
}

export function resetUiPrefs() {
  state.theme = 'qinglan';
  state.tone = 'soft';
  state.accent = 'tide';
  state.motion = sysReduced.matches ? 'reduced' : 'full';
  state.opening = 'launch';
  state.planet = 'high';
  state.hasExplicitMotion = false;
  try {
    for (const k of ['theme', 'tone', 'accent', 'motion', 'opening', 'planet']) {
      localStorage.removeItem(PREF_KEYS[k]);
    }
  } catch {}
  applyPrefs();
}

sysReduced.addEventListener?.('change', () => {
  if (!state.hasExplicitMotion) {
    state.motion = sysReduced.matches ? 'reduced' : 'full';
    applyPrefs();
  }
});

// WAAPI wrapper respecting full / reduced / off motion modes
export function A(el, frames, opts = {}) {
  if (!el || typeof el.animate !== 'function') return null;
  const mode = effectiveMotion();
  const opt = { fill: 'backwards', ...opts };
  if (mode === 'off') {
    opt.duration = 0;
    opt.delay = 0;
    return el.animate(frames, opt);
  }
  if (mode === 'reduced') {
    // Preserve fade only, strip displacement / blur / scale / clip-path
    const hasOpacity = Array.isArray(frames) && frames.some((f) => 'opacity' in f);
    if (hasOpacity) {
      const first = frames[0];
      const last = frames[frames.length - 1];
      const fadeFrames = [
        { opacity: first.opacity ?? 0 },
        { opacity: last.opacity ?? 1 },
      ];
      opt.duration = Math.min(260, opt.duration ?? 220);
      opt.delay = Math.min(40, opt.delay ?? 0);
      opt.easing = E.out;
      return el.animate(fadeFrames, opt);
    }
    opt.duration = 0;
    opt.delay = 0;
    return el.animate(frames, opt);
  }
  return el.animate(frames, opt);
}

// Micro WebAudio UI sounds (respects existing omni-ui-sounds toggle)
let audioCtx = null;
let lastTickMs = 0;
export function uiTick(kind = 'tick') {
  try {
    if (document.hidden) return;
    if (localStorage.getItem('omni-ui-sounds') !== 'on') return;
    const nowMs = performance.now();
    if (nowMs - lastTickMs < 35) return;
    lastTickMs = nowMs;
    audioCtx ??= new AudioContext();
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime + 0.002;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    const specs = {
      tick:  { f0: 1480, f1: 720, dur: 0.016, vol: 0.018, q: 2.2 },
      click: { f0: 940,  f1: 310, dur: 0.026, vol: 0.032, q: 1.6 },
      gate:  { f0: 540,  f1: 1120, dur: 0.055, vol: 0.024, q: 1.4 },
      ok:    { f0: 880,  f1: 1320, dur: 0.048, vol: 0.026, q: 1.5 },
      warn:  { f0: 320,  f1: 210, dur: 0.075, vol: 0.030, q: 1.2 },
    };
    const s = specs[kind] || specs.tick;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(s.f0, now);
    osc.frequency.exponentialRampToValueAtTime(s.f1, now + s.dur);
    filter.frequency.value = s.f0;
    filter.Q.value = s.q;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(s.vol, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + s.dur);
    osc.connect(filter).connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + s.dur + 0.005);
    osc.onended = () => { osc.disconnect(); filter.disconnect(); gain.disconnect(); };
  } catch {}
}

// Text Effects (Section 6.7)
const LATIN_SCRAMBLE = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#/+<>*';
const CJK_SCRAMBLE = '▚▞▙▟■□◧◨';
const scrambleState = new WeakMap();

export function scramble(el, text, dur = 620, delay = 0) {
  if (!el) return;
  const final = String(text ?? el.dataset.text ?? el.textContent ?? '');
  el.dataset.text = final;
  const prev = scrambleState.get(el);
  if (prev) {
    cancelAnimationFrame(prev.raf);
    clearTimeout(prev.to);
  }
  if (isReduced() || !final) {
    el.textContent = final;
    return;
  }
  const hasCjk = /[\u4e00-\u9fff]/.test(final);
  const pool = hasCjk ? CJK_SCRAMBLE : LATIN_SCRAMBLE;
  const rec = { raf: 0, to: 0 };
  scrambleState.set(el, rec);
  const run = () => {
    const t0 = performance.now();
    const step = (now) => {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - t0) / dur);
      let out = '';
      for (let i = 0; i < final.length; i++) {
        const ch = final[i];
        if (ch === ' ' || ch === '/' || ch === '·' || i / final.length < p * 1.25 - 0.25) {
          out += ch;
        } else {
          out += pool[(Math.random() * pool.length) | 0];
        }
      }
      el.textContent = out;
      if (p < 1) rec.raf = requestAnimationFrame(step);
      else el.textContent = final;
    };
    rec.raf = requestAnimationFrame(step);
  };
  if (delay > 0) rec.to = setTimeout(run, delay);
  else run();
}

export function assemble(el, text, delay = 0) {
  if (!el) return;
  const final = String(text ?? el.dataset.text ?? el.textContent ?? '');
  el.dataset.text = final;
  el.textContent = '';
  const mode = effectiveMotion();
  if (mode === 'off') {
    el.textContent = final;
    return;
  }
  if (mode === 'reduced') {
    el.textContent = final;
    A(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: Math.min(40, delay) });
    return;
  }
  [...final].forEach((ch, i) => {
    const s = document.createElement('span');
    s.className = 'ch';
    s.style.display = 'inline-block';
    s.textContent = ch === ' ' ? '\u00a0' : ch;
    el.append(s);
    A(
      s,
      [
        {
          opacity: 0,
          transform: `translate(${rnd(-26, 26).toFixed(1)}px,${rnd(24, 56).toFixed(1)}px) rotate(${rnd(-18, 18).toFixed(1)}deg) scale(1.25)`,
          filter: 'blur(9px)',
        },
        { opacity: 1, transform: 'none', filter: 'blur(0)' },
      ],
      { duration: 860, delay: delay + i * 75, easing: E.settle },
    );
  });
}

export function glitch(el) {
  if (!el || isReduced()) return;
  el.classList.remove('v37-glitch');
  void el.offsetWidth;
  el.classList.add('v37-glitch');
}

export function roll(el, next, dir = 1, lineH = 56) {
  if (!el) return;
  const nextStr = String(next);
  const old = el.firstElementChild?.dataset.rollValue ?? el.textContent;
  if (old === nextStr || isReduced()) {
    el.textContent = nextStr;
    return;
  }
  el.textContent = '';
  const rt = document.createElement('span');
  rt.className = 'rt';
  rt.dataset.rollValue = nextStr;
  rt.style.display = 'flex';
  rt.style.flexDirection = 'column';
  const a = document.createElement('span');
  const b = document.createElement('span');
  a.style.height = b.style.height = lineH + 'px';
  a.style.display = b.style.display = 'block';
  a.textContent = dir > 0 ? old : nextStr;
  b.textContent = dir > 0 ? nextStr : old;
  rt.append(a, b);
  el.append(rt);
  const anim = A(
    rt,
    dir > 0
      ? [{ transform: 'translateY(0)' }, { transform: `translateY(${-lineH}px)` }]
      : [{ transform: `translateY(${-lineH}px)` }, { transform: 'translateY(0)' }],
    { duration: 245, easing: E.out, fill: 'forwards' },
  );
  const done = () => {
    if (rt.parentNode === el) el.textContent = nextStr;
  };
  if (anim) anim.finished.then(done, done);
  else done();
}

// Reusable Wireframe Growth Primitive (Section 7.1 — Opening, Atlas Contours, Empty States, Archive Frame)
export function createWireframeEngine(width, height) {
  const paths = [];
  const lineCanvas = document.createElement('canvas');
  lineCanvas.width = width;
  lineCanvas.height = height;
  const lineCtx = lineCanvas.getContext('2d');

  const glowW = Math.max(1, Math.round(width / 4));
  const glowH = Math.max(1, Math.round(height / 4));
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowW;
  glowCanvas.height = glowH;
  const glowCtx = glowCanvas.getContext('2d');

  function addWire(x1, y1, x2, y2, lw = 0.85, alpha = 0.85, start = 0, dur = 0.45, color = null) {
    paths.push([x1, y1, x2, y2, lw, alpha, start, Math.max(0.06, dur), color]);
  }
  function addPolyline(pts, lw = 1, alpha = 0.9, startBase = 0, stepDelay = 0.04, dur = 0.35, color = null) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      addWire(x1, y1, x2, y2, lw, alpha, startBase + i * stepDelay, dur, color);
    }
  }
  function addBox(x, y, w, h, lw = 0.75, alpha = 0.75, start = 0, dur = 0.35, color = null) {
    addPolyline([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], lw, alpha, start, 0.03, dur, color);
  }

  function render(t, targetCtx, opts = {}) {
    const strokeCol = opts.stroke || '#ecebe6';
    const tipCol = opts.tip || '#35e3c1';
    const bloomStrength = opts.bloom ?? 0.62;
    const lineAlpha = opts.lineAlpha ?? 1;
    const clear = opts.clear !== false;

    lineCtx.clearRect(0, 0, width, height);
    for (let i = 0; i < paths.length; i++) {
      const [x1, y1, x2, y2, lw, k, b, d, col] = paths[i];
      const p = ease3((t - b) / d);
      if (p <= 0) continue;
      const cx = x1 + (x2 - x1) * p;
      const cy = y1 + (y2 - y1) * p;
      lineCtx.globalAlpha = k * (0.28 + 0.72 * clamp((t - b) * 4));
      lineCtx.strokeStyle = col || strokeCol;
      lineCtx.lineWidth = lw;
      lineCtx.beginPath();
      lineCtx.moveTo(x1, y1);
      lineCtx.lineTo(cx, cy);
      lineCtx.stroke();
      if (p < 0.998) {
        lineCtx.globalAlpha = 1;
        lineCtx.fillStyle = tipCol;
        lineCtx.fillRect(cx - 1.25, cy - 1.25, 2.5, 2.5);
        lineCtx.strokeStyle = tipCol;
        lineCtx.globalAlpha = 0.55;
        lineCtx.lineWidth = 0.8;
        lineCtx.beginPath();
        lineCtx.moveTo(cx - 9, cy);
        lineCtx.lineTo(cx + 9, cy);
        lineCtx.stroke();
      }
    }
    lineCtx.globalAlpha = 1;

    if (clear) targetCtx.clearRect(0, 0, width, height);
    targetCtx.save();
    targetCtx.globalAlpha = lineAlpha;
    targetCtx.drawImage(lineCanvas, 0, 0, width, height);
    if (bloomStrength > 0.01) {
      glowCtx.clearRect(0, 0, glowW, glowH);
      glowCtx.drawImage(lineCanvas, 0, 0, glowW, glowH);
      targetCtx.globalCompositeOperation = 'lighter';
      targetCtx.globalAlpha = bloomStrength;
      targetCtx.drawImage(glowCanvas, 0, 0, width, height);
      targetCtx.globalAlpha = bloomStrength * 0.38;
      targetCtx.drawImage(glowCanvas, -7, -3, width + 14, height + 6);
    }
    targetCtx.restore();
  }

  function dispose() {
    lineCanvas.width = 1;
    lineCanvas.height = 1;
    glowCanvas.width = 1;
    glowCanvas.height = 1;
    paths.length = 0;
  }

  return { paths, addWire, addPolyline, addBox, render, dispose };
}

// Desktop Runtime Singleton
let installed = false;
let fxLayer, toastStack;
let keyboardInput = false;
let entrance;

const INTERACTIVE_SEL = '[data-r], button:not(:disabled), a[href], select:not(:disabled), input[type="range"]:not(:disabled), .switch';

function resolveTarget(ev) {
  const path = ev.composedPath ? ev.composedPath() : [ev.target];
  for (const node of path) {
    if (!(node instanceof Element)) continue;
    if (node.closest?.('#islePlay, #combat, .v37-no-ret')) return null;
    if (node.matches?.(INTERACTIVE_SEL)) {
      if (node.closest?.('[hidden], [inert]')) return null;
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.width < window.innerWidth * 0.72 && r.height < window.innerHeight * 0.65) {
        return node;
      }
    }
  }
  return null;
}

export function clickMark(x, y) {
  if (!fxLayer || isReduced()) return;
  const m = document.createElement('div');
  m.className = 'v37-mark';
  m.style.left = Math.round(x) + 'px';
  m.style.top = Math.round(y) + 'px';
  const rg = document.createElement('i'); rg.className = 'rg';
  m.append(rg);
  fxLayer.append(m);
  const ripple = A(rg, [{scale:'.7', opacity:.82}, {scale:'1.65', opacity:0}], {duration:260,easing:E.out});
  ripple.finished.then(() => m.remove(), () => m.remove());
}

export function toast(message, isError = false) {
  if (!toastStack) return;
  const previous = toastStack.lastElementChild;
  if (previous?.querySelector('b')?.textContent === message && previous.classList.contains('err') === isError) return;
  const el = document.createElement('div');
  el.className = 'v37-toast' + (isError ? ' err' : '');
  const code = document.createElement('small');
  code.textContent = isError ? '!' : '✓';
  code.setAttribute('aria-hidden','true');
  const txt = document.createElement('b');
  txt.textContent = String(message || '');
  const bar = document.createElement('i');
  el.append(code, txt, bar);
  toastStack.append(el);
  while (toastStack.children.length > 4) toastStack.firstElementChild.remove();
  uiTick(isError ? 'warn' : 'ok');

  const duration = isError ? 4600 : 2500;
  if (!isOff()) A(el, [{ opacity: 0, translate: '0 9px' }, { opacity: 1, translate: 'none' }],
    {duration:220, easing:E.out});
  if (!isReduced()) A(bar, [{scale:'1 1'}, {scale:'0 1'}], { duration, easing:'linear', fill:'forwards' });
  setTimeout(() => {
    if (!el.isConnected) return;
    if (isOff()) return el.remove();
    A(el,[{opacity:1},{opacity:0, translate:'0 -5px'}],{duration:150,easing:E.out,fill:'forwards'})
      .finished.then(() => el.remove(), () => el.remove());
  },duration);
}

// One interruptible entrance, shared by the native tabs and the desktop Atlas.
export function enterPage(container, dir = 1) {
  if (!container) return;
  entrance?.cancel();
  const title = container.querySelector('h2.title[data-assemble], .atlas-key h2, .library-title h2, .seed-paper h2');
  if (title && window.Lettering && !title.querySelector('.ql-title')) {
    title.dataset.text ??= title.textContent;
    window.Lettering.render(title, title.dataset.text, { tier:'title', size:title.matches('.title') ? 46 : 38, animate:false });
  }
  if (isOff() || keyboardInput || window.ShoreOpening?.isPlaying()) return;
  uiTick('gate');
  entrance = A(container, [{ opacity:.42, translate:'0 ' + (dir * 8) + 'px' }, { opacity:1, translate:'none' }],
    {duration:isReduced() ? 120 : 230, easing:'cubic-bezier(.23,1,.32,1)'});
}

// Flying badge ("飞章") from source element to target element
export function flyBadge(fromEl, toEl, label) {
  if (!fxLayer || !fromEl || !toEl || isReduced()) {
    return;
  }
  const fr = fromEl.getBoundingClientRect();
  const tr = toEl.getBoundingClientRect();
  if (!fr.width || !tr.width) {
    return;
  }
  const badge = document.createElement('div');
  badge.className = 'chip cut-sm';
  badge.textContent = label;
  badge.style.cssText = `position:fixed;left:${fr.left}px;top:${fr.top}px;z-index:2147483410;pointer-events:none;`;
  fxLayer.append(badge);
  const dx = tr.left + tr.width * 0.5 - fr.left;
  const dy = tr.top + tr.height * 0.5 - fr.top;
  const anim = A(
    badge,
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${(dx * 0.45).toFixed(1)}px,${(dy * 0.45 - 115).toFixed(1)}px) scale(1.28) rotate(-8deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(.45)`, opacity: 0.25 },
    ],
    { duration: 275, easing: E.swift, fill: 'forwards' },
  );
  const done = () => {
    badge.remove();
    A(toEl, [{scale:'1.08'}, {scale:'1'}], {duration:160,easing:E.out});
  };
  if (anim) anim.finished.then(done, done);
  else done();
}

// Long-press hold confirmation (P1 #8: 1.2s tide-gauge + ring + spring rollback)
export function bindLongPress(btn, onConfirm, durationMs = 1200) {
  if (!btn || btn._v37HoldBound) return;
  btn._v37HoldBound = true;
  btn.classList.add('v37-hold');
  btn.title = (btn.title ? btn.title + ' · ' : '') + '长按 1.2 秒确认';

  const gauge = document.createElement('i');
  gauge.className = 'hold-gauge';
  gauge.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 18 18');
  svg.setAttribute('class', 'hold-ring');
  svg.setAttribute('aria-hidden', 'true');
  const bg = document.createElementNS(svg.namespaceURI, 'circle');
  bg.setAttribute('class', 'bg'); bg.setAttribute('cx', '9'); bg.setAttribute('cy', '9'); bg.setAttribute('r', '7');
  const fg = document.createElementNS(svg.namespaceURI, 'circle');
  fg.setAttribute('class', 'fg'); fg.setAttribute('cx', '9'); fg.setAttribute('cy', '9'); fg.setAttribute('r', '7');
  svg.append(bg, fg);
  btn.prepend(gauge, svg);

  let raf = 0;
  let start = 0;
  let active = false;
  let completed = false;
  let progress = 0;

  function setProgress(p) {
    progress = clamp(p);
    gauge.style.transform = `scaleX(${progress})`;
    fg.style.strokeDashoffset = String((1 - progress) * 44);
  }

  function cancelHold(springBack = true) {
    if (!active) return;
    active = false;
    cancelAnimationFrame(raf);
    raf = 0;
    if (springBack && progress > 0 && !completed && !isReduced()) {
      const from = progress;
      A(gauge, [{ transform: `scaleX(${from})` }, { transform: 'scaleX(0)' }], { duration: 420, easing: E.snap });
    }
    setProgress(0);
  }

  function step(now) {
    if (!active) return;
    const p = clamp((now - start) / durationMs);
    setProgress(p);
    if (p >= 1) {
      active = false;
      completed = true;
      setProgress(0);
      A(btn, [{ filter: 'brightness(2)' }, { filter: 'brightness(1)' }], { duration: 360, easing: E.expo });
      uiTick('ok');
      onConfirm();
      return;
    }
    raf = requestAnimationFrame(step);
  }

  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || btn.disabled) return;
    active = true;
    completed = false;
    start = performance.now();
    btn.setPointerCapture?.(e.pointerId);
    raf = requestAnimationFrame(step);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    btn.addEventListener(ev, () => cancelHold(true));
  }
  btn.addEventListener('click', (e) => {
    // Allow keyboard activation (detail === 0), block accidental single mouse click
    if (e.detail > 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!completed) toast('请按住 1.2 秒以确认此操作');
      completed = false;
    } else {
      onConfirm();
    }
  }, true);
}

// Install global desktop kinetics layer (no-op on Android)
export function installDesktopKinetics() {
  if (installed || !window.settingsAPI) return;
  installed = true;

  const style = document.createElement('style');
  style.id = 'v37-kinetics-style';
  style.textContent = kineticsCSS;
  document.head.prepend(style);
  applyPrefs();

  // Global FX DOM nodes
  fxLayer = document.createElement('div');
  fxLayer.id = 'v37-fx';
  fxLayer.setAttribute('aria-hidden', 'true');
  toastStack = document.createElement('div');
  toastStack.id = 'v37-toasts';
  toastStack.setAttribute('role', 'status');
  toastStack.setAttribute('aria-live', 'polite');

  document.body.append(fxLayer, toastStack);

  // CSS retargets the pressed state from its current value, including on cancelled drags.
  let pressed = null;
  function release() {
    pressed?.removeAttribute('data-press');
    pressed = null;
  }
  window.addEventListener('keydown', () => { keyboardInput = true; }, true);
  document.addEventListener('pointerdown', e => {
    keyboardInput = false;
    release();
    if (e.button !== 0 || isOff()) return;
    const target = resolveTarget(e);
    if (!target?.matches('button, .switch') || target.closest('#v37-opening, #islePlay, #combat, #tab-trial')) return;
    if (!isReduced()) {
      pressed = target;
      pressed.setAttribute('data-press','');
    }
    uiTick('click');
  }, true);
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, release, true);
}

// Export global namespace for settings.js / companion.js
window.ShoreKinetics = {
  E,
  A,
  clamp,
  rnd,
  ease3,
  pad,
  getPrefs,
  setPref,
  resetUiPrefs,
  effectiveMotion,
  isOff,
  isReduced,
  registerShadowHost,
  installDesktopKinetics,
  scramble,
  assemble,
  glitch,
  roll,
  toast,
  clickMark,
  enterPage,
  flyBadge,
  bindLongPress,
  createWireframeEngine,
  uiTick,
};
