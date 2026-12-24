// Black Shores Terminal v3.7 — Unified Kinetics, Preferences, Reticle, Transitions & Wireframe Primitive
import kineticsCSS from './kinetics.css';

const PREF_KEYS = {
  theme: 'omni-ui-theme',
  accent: 'omni-ui-accent',
  motion: 'omni-ui-motion',
  opening: 'omni-ui-opening',
  planet: 'omni-ui-planet',
  openingSeen: 'omni-ui-opening-seen',
};

const VALID = {
  theme: ['ink', 'paper'],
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
    if (v && VALID[key].includes(v)) return v;
  } catch {}
  return fallback;
}

const state = {
  theme: readPref('theme', 'ink'),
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
  state.theme = 'ink';
  state.accent = 'tide';
  state.motion = sysReduced.matches ? 'reduced' : 'full';
  state.opening = 'launch';
  state.planet = 'high';
  state.hasExplicitMotion = false;
  try {
    for (const k of ['theme', 'accent', 'motion', 'opening', 'planet']) {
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
  const old = el.textContent;
  if (old === nextStr || isReduced()) {
    el.textContent = nextStr;
    return;
  }
  el.textContent = '';
  const rt = document.createElement('span');
  rt.className = 'rt';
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
    { duration: 520, easing: E.snap, fill: 'forwards' },
  );
  const done = () => {
    if (el.isConnected) el.textContent = nextStr;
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
let fxLayer, retEl, retTxt, gateWrap, bandEl, bandNum, bandTxt, burstCanvas, toastStack;
let retTarget = null;
let retState = { x: 0, y: 0, w: 0, h: 0 };
let retRaf = 0;
let retLast = 0;
let burstBusy = false;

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

function getTargetCode(el) {
  if (!el) return '';
  if (el.dataset?.code) return el.dataset.code;
  if (el.dataset?.tab) return 'NAV · ' + el.dataset.tab.toUpperCase();
  if (el.id) return el.id.replace(/([A-Z])/g, '-$1').toUpperCase().slice(0, 18);
  const label = el.getAttribute('aria-label') || el.textContent?.trim() || '';
  return label.slice(0, 14).toUpperCase();
}

function showReticleFor(el) {
  if (!retEl) return;
  if (el === retTarget) return;
  retTarget = el;
  if (!el || effectiveMotion() === 'off') {
    retEl.style.opacity = '0';
    return;
  }
  retTxt.textContent = getTargetCode(el);
  if (retEl.style.opacity !== '1') {
    const r = el.getBoundingClientRect();
    retState = { x: r.left - 14, y: r.top - 14, w: r.width + 28, h: r.height + 28 };
  }
  retEl.style.opacity = '1';
  if (!retRaf) {
    retLast = performance.now();
    retRaf = requestAnimationFrame(tickReticle);
  }
}

function tickReticle(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - retLast) / 1000));
  retLast = now;
  if (!retTarget || !retTarget.isConnected) {
    retTarget = null;
    if (retEl) retEl.style.opacity = '0';
    retRaf = 0;
    return;
  }
  const r = retTarget.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) {
    retTarget = null;
    if (retEl) retEl.style.opacity = '0';
    retRaf = 0;
    return;
  }
  const goal = { x: r.left - 5, y: r.top - 5, w: r.width + 10, h: r.height + 10 };
  const k = isReduced() ? 1 : 1 - Math.exp(-dt * 22);
  retState.x += (goal.x - retState.x) * k;
  retState.y += (goal.y - retState.y) * k;
  retState.w += (goal.w - retState.w) * k;
  retState.h += (goal.h - retState.h) * k;
  retEl.style.transform = `translate3d(${retState.x.toFixed(2)}px,${retState.y.toFixed(2)}px,0)`;
  retEl.style.width = retState.w.toFixed(2) + 'px';
  retEl.style.height = retState.h.toFixed(2) + 'px';
  retRaf = requestAnimationFrame(tickReticle);
}

export function clickMark(x, y) {
  if (!fxLayer || isReduced()) return;
  const m = document.createElement('div');
  m.className = 'v37-mark';
  m.style.left = Math.round(x) + 'px';
  m.style.top = Math.round(y) + 'px';
  const rg = document.createElement('i'); rg.className = 'rg';
  const h = document.createElement('i'); h.className = 'h';
  const v = document.createElement('i'); v.className = 'v';
  const em = document.createElement('em');
  em.textContent = `X ${pad(Math.round(x), 4)} · Y ${pad(Math.round(y), 4)}`;
  m.append(rg, h, v, em);
  fxLayer.append(m);
  A(rg, [{ transform: 'scale(.15)', opacity: 1 }, { transform: 'scale(1.9)', opacity: 0 }], { duration: 820, easing: E.expo, fill: 'forwards' });
  A(h, [{ transform: 'scaleX(1.8)', opacity: 1 }, { transform: 'scaleX(.2)', opacity: 0 }], { duration: 600, easing: E.expo, fill: 'forwards' });
  A(v, [{ transform: 'scaleY(1.8)', opacity: 1 }, { transform: 'scaleY(.2)', opacity: 0 }], { duration: 600, easing: E.expo, fill: 'forwards' });
  A(em, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 820, delay: 120, easing: E.out, fill: 'forwards' });
  setTimeout(() => m.remove(), 980);
}

export function toast(message, isError = false) {
  if (!toastStack) return;
  const el = document.createElement('div');
  el.className = 'v37-toast' + (isError ? ' err' : '');
  const code = document.createElement('small');
  code.textContent = (isError ? 'ERR · ' : 'OK · ') + pad(Math.floor(Math.random() * 9999), 4);
  const txt = document.createElement('b');
  txt.textContent = String(message || '');
  const bar = document.createElement('i');
  el.append(code, txt, bar);
  toastStack.append(el);
  while (toastStack.children.length > 4) toastStack.firstElementChild.remove();
  uiTick(isError ? 'warn' : 'ok');

  if (effectiveMotion() === 'full') {
    A(el, [{ clipPath: 'inset(0 0 0 100%)', transform: 'translateX(28px)' }, { clipPath: 'inset(0 0 0 0%)', transform: 'none' }], { duration: 460, easing: E.expo, fill: 'forwards' });
  } else {
    A(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'forwards' });
  }
  A(bar, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 2500, easing: 'linear', fill: 'forwards' });

  setTimeout(() => {
    if (!el.isConnected) return;
    const out = effectiveMotion() === 'full'
      ? A(el, [{ clipPath: 'inset(0 0 0 0%)' }, { clipPath: 'inset(0 100% 0 0)' }], { duration: 340, easing: E.swift, fill: 'forwards' })
      : A(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
    if (out) out.finished.then(() => el.remove(), () => el.remove());
    else el.remove();
  }, 2550);
}

export function playGateBand(num, label, dir = 1, toEl = null, fromEl = null) {
  const mode = effectiveMotion();
  uiTick('gate');
  if (mode !== 'full') {
    if (toEl && mode === 'reduced') A(toEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    return 0;
  }
  const D = 600;
  const W = gateWrap?.clientWidth || (window.innerWidth - 208);
  if (toEl) {
    const clip = dir > 0
      ? ['polygon(0% 0%,0% 0%,-14% 100%,-14% 100%)', 'polygon(0% 0%,114% 0%,100% 100%,-14% 100%)']
      : ['polygon(114% 0%,114% 0%,100% 100%,100% 100%)', 'polygon(-14% 0%,114% 0%,100% 100%,-14% 100%)'];
    A(toEl, [{ clipPath: clip[0] }, { clipPath: clip[1] }], { duration: D, easing: E.swift });
  }
  if (fromEl) {
    A(fromEl, [{ opacity: 1, transform: 'none' }, { opacity: 0.35, transform: `translateX(${-dir * 4}%) scale(.975)` }], { duration: D, easing: E.swift });
  }
  if (bandEl) {
    bandEl.getAnimations().forEach((a) => a.cancel());
    bandNum.textContent = num;
    bandTxt.textContent = `${num} / ${label}`;
    bandEl.style.display = 'block';
    const anim = A(
      bandEl,
      [
        { transform: `translateX(${dir > 0 ? -160 : W + 30}px) skewX(-8deg) scaleX(.25)` },
        { transform: `translateX(${dir > 0 ? W * 0.45 : W * 0.55}px) skewX(-8deg) scaleX(1)`, offset: 0.5 },
        { transform: `translateX(${dir > 0 ? W + 40 : -170}px) skewX(-8deg) scaleX(.3)` },
      ],
      { duration: D, easing: E.swift, fill: 'forwards' },
    );
    const hide = () => {
      bandEl.style.display = 'none';
      bandEl.getAnimations().forEach((a) => a.cancel());
    };
    if (anim) anim.finished.then(hide, hide);
    else setTimeout(hide, D + 20);
  }
  return D;
}

// Section 6.9 Radial Burst Transition (exclusively for entering Tidal Atlas)
export function playBurst(onMidSwitch) {
  if (isReduced() || !burstCanvas) {
    onMidSwitch?.();
    return;
  }
  if (burstBusy) {
    onMidSwitch?.();
    return;
  }
  burstBusy = true;
  uiTick('gate');
  const cv = burstCanvas;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cs = getComputedStyle(document.documentElement);
  const acc = cs.getPropertyValue('--acc').trim() || '#35e3c1';
  const ink = cs.getPropertyValue('--ink').trim() || '#0b0d10';
  const paper = cs.getPropertyValue('--paper').trim() || '#ecebe6';
  const mute = cs.getPropertyValue('--mute').trim() || '#8b919a';

  const x = W * 0.58;
  const y = H * 0.5;
  const R = Math.min(W, H) * 0.305;
  const Dg = Math.hypot(W, H);
  const tau = Math.PI * 2;
  let switched = false;
  const L = Dg / 9;
  const tiles = [];
  for (let a = -6; a <= 6; a++) {
    for (let b = -6; b <= 6; b++) {
      tiles.push([a, b, Math.hypot(a, b) * 0.035 + Math.random() * 0.1]);
    }
  }
  const ringText = 'TIDAL ATLAS · 潮汐群岛 · FIELD 01 · ';
  const t0 = performance.now();
  const T = 1450;

  function step(now) {
    const t = clamp((now - t0) / T);
    c.clearRect(0, 0, W, H);

    // Ink flash
    c.globalAlpha = clamp(t * 14);
    c.fillStyle = ink;
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;

    if (t > 0.12 && !switched) {
      switched = true;
      onMidSwitch?.();
    }

    // Expanding paper radial field
    const pf = ease3((t - 0.08) / 0.22);
    if (pf > 0) {
      c.fillStyle = paper;
      c.beginPath();
      c.arc(x, y, pf * Dg, 0, tau);
      c.fill();
    }

    c.save();
    c.translate(x, y);

    // 8 ray bundles
    for (let j = 0; j < 8; j++) {
      const p = ease3((t - 0.28 - (j % 3) * 0.025) / 0.2);
      if (!p) continue;
      c.save();
      c.rotate((j * tau) / 8 + 0.35);
      for (const [col, w, o] of [[acc, 9, 0], [ink, 3, 14], [mute, 2, 22], [acc, 2, -12]]) {
        c.fillStyle = col;
        c.fillRect(R * 0.95, o - w / 2, p * Dg, w);
      }
      c.restore();
    }

    // 6 ripple rings
    for (let k = 0; k < 6; k++) {
      const p = ease3((t - 0.16 - k * 0.035) / 0.3);
      if (!p) continue;
      c.strokeStyle = k % 2 ? ink : acc;
      c.lineWidth = k % 2 ? 1 : 2.5;
      c.beginPath();
      c.arc(0, 0, R * (0.62 + k * 0.17) * p, 0, tau);
      c.stroke();
    }

    // 30 aperture blades spiraling in
    for (let j = 0; j < 30; j++) {
      const p = ease3((t - 0.13 - ((j * 7) % 11) * 0.008) / 0.17);
      if (!p) continue;
      c.save();
      c.rotate((j * tau) / 30 + (1 - p) * 1.4);
      c.fillStyle = j % 7 ? ink : mute;
      c.beginPath();
      const r = (j % 5 ? R * 0.92 : R * 0.8) * p;
      c.moveTo(0, 0);
      c.arc(0, 0, r, 0, tau / 30 + 0.004);
      c.closePath();
      c.fill();
      c.restore();
    }

    // Center diamond + tide-wave emblem & rotating monospace ring
    const g = ease3((t - 0.22) / 0.16);
    if (g > 0.01) {
      c.scale(g, g);
      c.fillStyle = paper;
      c.beginPath();
      c.arc(0, 0, R * 0.4, 0, tau);
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -R * 0.4);
      c.lineTo(R * 0.4, 0);
      c.lineTo(0, R * 0.4);
      c.lineTo(-R * 0.4, 0);
      c.closePath();
      c.stroke();
      c.strokeStyle = acc;
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(-R * 0.3, R * 0.06);
      c.quadraticCurveTo(-R * 0.15, -R * 0.12, 0, R * 0.06);
      c.quadraticCurveTo(R * 0.15, R * 0.24, R * 0.3, R * 0.06);
      c.stroke();
      c.fillStyle = paper;
      c.font = '700 11px "Cascadia Mono", Consolas, monospace';
      c.textAlign = 'center';
      const rr = R * 0.5;
      for (let i = 0; i < ringText.length; i++) {
        c.save();
        c.rotate((i / ringText.length) * tau - t * 1.2);
        c.fillText(ringText[i], 0, -rr);
        c.restore();
      }
    }
    c.restore();

    // Diamond block dissolve revealing Tidal Atlas
    if (t > 0.5) {
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      for (let i = 0; i < tiles.length; i++) {
        const [a, b, dl] = tiles[i];
        const p = ease3((t - 0.5 - dl) / 0.2);
        if (!p) continue;
        c.save();
        c.translate(a * L, b * L);
        c.rotate((1 - p) * 0.8);
        const s = (L + 2) * p;
        c.fillRect(-s / 2, -s / 2, s, s);
        c.restore();
      }
      c.restore();
    }

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      cv.width = 1;
      cv.height = 1;
      burstBusy = false;
    }
  }
  requestAnimationFrame(step);
}

// Staggered entrance animation helper for any page container
export function enterPage(container, baseDelay = 0) {
  if (!container) return;
  const items = [...container.querySelectorAll('[data-in]')];
  items.forEach((el, i) => {
    A(
      el,
      [
        { opacity: 0, transform: 'translateY(18px)', filter: 'blur(6px)' },
        { opacity: 1, transform: 'none', filter: 'blur(0)' },
      ],
      { duration: 740, delay: baseDelay + Math.min(i, 12) * 52, easing: E.expo },
    );
  });
  container.querySelectorAll('[data-assemble]').forEach((el) => {
    el.dataset.text ??= el.textContent;
    assemble(el, el.dataset.text, baseDelay + 110);
  });
  container.querySelectorAll('[data-scramble]').forEach((el, i) => {
    scramble(el, null, 680, baseDelay + 180 + i * 80);
  });
}

// Flying badge ("飞章") from source element to target element
export function flyBadge(fromEl, toEl, label, onArrive) {
  if (!fxLayer || !fromEl || !toEl || isReduced()) {
    onArrive?.();
    return;
  }
  const fr = fromEl.getBoundingClientRect();
  const tr = toEl.getBoundingClientRect();
  if (!fr.width || !tr.width) {
    onArrive?.();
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
    { duration: 680, easing: E.swift, fill: 'forwards' },
  );
  const done = () => {
    badge.remove();
    A(toEl, [{ transform: 'scale(1.45)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], { duration: 560, easing: E.bounce });
    onArrive?.();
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

// Magnetic Primary CTA (P1 #9: 60px zone, max 6px pull)
const magneticTargets = new Set();
export function registerMagnetic(el) {
  if (!el || magneticTargets.has(el)) return;
  magneticTargets.add(el);
  el.style.transition = el.style.transition
    ? el.style.transition + ', translate .45s var(--snap)'
    : 'translate .45s var(--snap)';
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
  retEl = document.createElement('div');
  retEl.className = 'v37-ret';
  retEl.innerHTML = '<span></span><span></span><span></span><span></span><em></em>';
  retTxt = retEl.querySelector('em');
  fxLayer.append(retEl);

  gateWrap = document.createElement('div');
  gateWrap.id = 'v37-gate-wrap';
  gateWrap.setAttribute('aria-hidden', 'true');
  bandEl = document.createElement('div');
  bandEl.id = 'v37-band';
  bandNum = document.createElement('i');
  bandTxt = document.createElement('b');
  bandEl.append(bandNum, bandTxt);
  gateWrap.append(bandEl);

  burstCanvas = document.createElement('canvas');
  burstCanvas.id = 'v37-burst';
  burstCanvas.width = 1;
  burstCanvas.height = 1;
  burstCanvas.setAttribute('aria-hidden', 'true');

  toastStack = document.createElement('div');
  toastStack.id = 'v37-toasts';
  toastStack.setAttribute('role', 'status');
  toastStack.setAttribute('aria-live', 'polite');

  document.body.append(fxLayer, gateWrap, burstCanvas, toastStack);

  // Global delegated press recoil (scale property, never overwrites transform)
  let pressedEl = null;
  function pressDown(el) {
    if (!el || el.disabled || isOff() || el.closest?.('.slider, #islePlay, #combat')) return;
    if (pressedEl && pressedEl !== el) pressUp();
    pressedEl = el;
    el.getAnimations().filter((a) => a.id === 'v37-press').forEach((a) => a.cancel());
    const targetScale = el.matches('.sq, .sq-btn, #closeBtn, #immerse, .journey') ? '0.84' : '0.945';
    const anim = A(el, [{ scale: '1' }, { scale: targetScale }], { duration: 110, easing: E.out, fill: 'forwards' });
    if (anim) anim.id = 'v37-press';
    uiTick('click');
  }
  function pressUp() {
    const el = pressedEl;
    if (!el) return;
    pressedEl = null;
    el.getAnimations().filter((a) => a.id === 'v37-press').forEach((a) => a.cancel());
    if (!isOff() && el.isConnected) {
      const fromScale = el.matches('.sq, .sq-btn, #closeBtn, #immerse, .journey') ? '0.84' : '0.945';
      A(el, [{ scale: fromScale }, { scale: '1' }], { duration: 500, easing: E.bounce });
    }
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const t = resolveTarget(e);
    if (t && t.matches('button, #cove, .switch')) pressDown(t);
    // Avoid click marks inside minigames
    const inGame = e.composedPath?.().some((n) => n instanceof Element && (n.id === 'islePlay' || n.id === 'combat'));
    if (!inGame) clickMark(e.clientX, e.clientY);
  }, true);

  for (const ev of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(ev, pressUp, { passive: true });
  }

  // Hover + Keyboard Focus Reticle (works across document + ShadowDOM!)
  document.addEventListener('pointermove', (e) => {
    const t = resolveTarget(e);
    showReticleFor(t);
    // Magnetic CTAs
    if (!isReduced() && magneticTargets.size) {
      for (const btn of magneticTargets) {
        if (!btn.isConnected || btn.offsetWidth === 0) {
          if (!btn.isConnected) magneticTargets.delete(btn);
          continue;
        }
        const r = btn.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const nearX = Math.max(0, Math.abs(dx) - r.width / 2);
        const nearY = Math.max(0, Math.abs(dy) - r.height / 2);
        const dist = Math.hypot(nearX, nearY);
        if (dist < 60) {
          const pull = (1 - dist / 60);
          const ox = clamp((dx / (r.width / 2 + 60)) * 6 * pull, -6, 6);
          const oy = clamp((dy / (r.height / 2 + 60)) * 6 * pull, -6, 6);
          btn.style.translate = `${ox.toFixed(2)}px ${oy.toFixed(2)}px`;
        } else if (btn.style.translate) {
          btn.style.translate = '';
        }
      }
    }
  }, { passive: true });

  document.addEventListener('pointerleave', () => showReticleFor(null));
  window.addEventListener('blur', () => showReticleFor(null));
  document.addEventListener('focusin', (e) => {
    const t = resolveTarget(e);
    if (t && t.matches(':focus-visible')) showReticleFor(t);
  }, true);
  document.addEventListener('focusout', () => {
    if (retTarget && !retTarget.matches(':hover')) showReticleFor(null);
  }, true);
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
  playGateBand,
  playBurst,
  enterPage,
  flyBadge,
  bindLongPress,
  registerMagnetic,
  createWireframeEngine,
  uiTick,
};
