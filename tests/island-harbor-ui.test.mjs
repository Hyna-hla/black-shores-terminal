import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import H from '../assets/atlas/harbor.cjs';
import G from '../assets/atlas/tidepack.cjs';
import { harborRenderer } from '../assets/atlas/harbor-paint.js';

const source = file => readFileSync(new URL('../apps/desktop/src/' + file, import.meta.url), 'utf8');
const noop = () => {};
const gradient = () => ({ addColorStop: noop });
class Element extends EventTarget {
  classList = { contains: () => false, remove: noop };
  dataset = {};
  style = {};
  matches() { return false; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  append(child) { this.child = child; }
  remove() { this.removed = true; }
  setAttribute() {}
  removeAttribute() {}
  toggleAttribute() {}
  set innerHTML(html) {
    this.firstChild = this.firstElementChild = new Element();
    this.lastElementChild = new Element();
  }
}

// Record the actual drawing surface rather than serializing game state into
// the UI. No native canvas or external browser install is needed by node:test.
function canvas() {
  const el = Object.assign(new Element(), { clientWidth: 960, clientHeight: 540, parentElement: new Element() });
  const stack = [];
  const context = new Proxy({
    canvas: el, globalAlpha: 1, filter: 'none',
    createLinearGradient: gradient, createRadialGradient: gradient,
    save() {
      const { fillStyle, strokeStyle, globalAlpha, lineWidth } = this;
      stack.push({ fillStyle, strokeStyle, globalAlpha, lineWidth });
    },
    restore() { Object.assign(this, stack.pop()); }
  }, { get: (t, key) => key in t ? t[key] : noop });
  el.getContext = () => context;
  return el;
}

function browser() {
  const window = new Element(), motion = new Element(), document = new Element();
  const frames = new Map();
  let id = 0;
  window.OmniAtlas = { page: 'map' };
  motion.matches = false;
  document.documentElement = new Element();
  document.head = new Element();
  document.body = new Element();
  document.createElement = kind => kind === 'canvas' ? canvas() : new Element();
  const context = {
    window, self: window, document, performance, queueMicrotask, devicePixelRatio: 1,
    innerWidth: 1120, innerHeight: 730, matchMedia: () => motion,
    Path2D: class { moveTo() {} lineTo() {} ellipse() {} },
    MutationObserver: class {
      constructor(sync) { this.sync = sync; }
      observe(target) { target.addEventListener('mutated', this.sync); }
    },
    ResizeObserver: class { observe() {} },
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(key) { frames.delete(key); }
  };
  function step(t) {
    for (const [key, fn] of [...frames]) if (frames.delete(key)) fn(t);
  }
  return { window, motion, document, frames, step, load: file => runInNewContext(source(file), context) };
}

test('the harbor opening still imports without a DOM, WebGL, RAF or sound in its worker', () => {
  const self = {};
  runInNewContext(source('tide-harbor.js'), { self });
  for (const name of ['prepare', 'reflect', 'dispose']) assert.equal(typeof self.ShoreHarbor[name], 'function');
});

test('arcade retry reuses its canvas without retaining cues or decorating the next game', async () => {
  const { window, document, motion, load, frames } = browser();
  const arena = new Element(), field = canvas(), footer = new Element(), enemy = new Element();
  const controls = {
    '#v38aGameCv': field, '#v38aFootControls': footer, '#v38aM2K': new Element(),
    '#v38aM3Box': new Element(), '#v38aM3K': enemy, '#v38aBtnSkipFilm': { hidden: true }
  };
  arena.dataset.view = 'arena';
  arena.querySelector = key => controls[key];
  document.getElementById = () => arena;
  let runningMode = 'harbor';
  window.ShoreArcadeV38 = { getState: () => ({ runningMode }) };
  motion.matches = true;
  const c = field.getContext('2d'), translations = [];
  c.translate = (...args) => translations.push(args);
  const original = c.translate;
  load('tide-harbor.js');
  window.dispatchEvent(new Event('isle-play'));
  const calls = field.parentElement.child, cue = calls.lastElementChild;
  const frame = () => {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate(9, -7);
    c.drawImage({}, 0, 461, 1280, 384, 0, 260, 960, 280);
  };
  frame();
  assert.equal(Math.hypot(...translations[0]), 0);
  c.translate(110, 160);
  assert.deepEqual(translations.at(-1), [110, 160], 'keep body coordinates intact');
  c.fillStyle = '#92faf0';
  c.fillRect(550, 240, 72, 3.5);
  for (const color of ['#ffe694', '#ff6854']) {
    c.strokeStyle = color;
    c.ellipse(550, 390, 74, 22, 0, 0, Math.PI * 2);
    c.stroke();
  }
  await Promise.resolve();
  assert.equal(cue.dataset.signal, 'gold');
  assert.match(enemy.textContent, /失衡/);
  frame();
  c.fillStyle = '#92faf0';
  c.fillRect(550, 240, 70, 3.5);
  await Promise.resolve();
  assert.equal(cue.dataset.signal, 'break');
  footer.firstElementChild = new Element();
  footer.dispatchEvent(new Event('mutated'));
  assert.ok(calls.removed);
  assert.notEqual(field.parentElement.child, calls);
  assert.equal(enemy.textContent, '目标生命');
  runningMode = 'patrol';
  arena.dispatchEvent(new Event('mutated'));
  assert.equal(c.translate, original);
  assert.ok(field.parentElement.child.removed);
  assert.ok(controls['#v38aM3Box'].child.removed);
  assert.equal(frames.size, 0);
});

test('live harbor paint follows the original last 12 ticks and does not mutate the simulation', async t => {
  const { window, document, frames, load } = browser();
  const arena = new Element(), land = canvas(), boss = new Element();
  arena.classList.contains = key => key === 'portOpen';
  arena.querySelector = key => ({
    '.portLand canvas': land, '.portBoss': boss, '.portClock b': { textContent: '01' }
  })[key];
  document.getElementById = () => ({ shadowRoot: { getElementById: () => arena } });
  // The real renderer uses these two browser globals in fitCanvas and surface.
  for (const [key, value] of Object.entries({ document, devicePixelRatio: 1 })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  }
  load('tide-harbor.js');
  window.dispatchEvent(new Event('pet-page'));
  const calls = land.parentElement.child;
  const paint = harborRenderer(land, { port: { width: 1920, height: 845 }, lights: {} });
  const build = G.build(G.read({}, 'qingxiao'), 'qingxiao', true);
  const s = H.create(build, 1);
  while (s.phase === 'play' && !s.actors.some(a => a.attack?.left === 13)) H.step(s, 0);
  assert.equal(s.phase, 'play');
  for (const expected of ['wind', 'gold']) {
    const before = structuredClone(s);
    paint(s, [], true);
    await Promise.resolve();
    assert.equal(calls.lastElementChild.dataset.signal, expected);
    assert.deepEqual(s, before);
    H.step(s, 0);
  }
  assert.equal(frames.size, 0);
  arena.hidden = true;
  arena.dispatchEvent(new Event('mutated'));
  assert.ok(calls.removed);
  for (const name of ['ellipse', 'stroke', 'rect', 'drawImage', 'fillRect'])
    assert.equal(Object.hasOwn(land.getContext('2d'), name), false);
});

test('map and flight stop together on pause, visibility change and reduced motion', () => {
  const { window, document, frames, motion, step, load } = browser();
  const map = canvas(), sea = canvas(), water = canvas(), flight = canvas();
  const app = new Element();
  window.ShoreSky = { setting: () => 'off' };
  document.querySelector = key => key === '.app' ? app : null;
  document.getElementById = () => new Element();
  const root = Object.assign(new Element(), {
    getElementById: key => ({ 'tab-map': map, sea, tidalWater: water, pins: new Element() })[key]
  });
  load('tide-studio.js');
  load('tide-glider.js');
  const studio = window.TideStudio.attachAtlas(root);
  const glider = window.ShoreGlide(flight, sea);
  studio.light('dusk');
  glider.show(true);
  step(100);
  assert.equal(frames.size, 2);
  assert.match(sea.style.transform, /rotate/);
  glider.pause(true); studio.pause(true);
  assert.equal(frames.size, 0);
  for (const hidden of [true, false]) {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(frames.size, 0, 'changing tabs cannot override user pause');
  }
  studio.pause(false); glider.pause(false);
  assert.equal(frames.size, 2);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 0);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  step(60000);
  assert.equal(frames.size, 0);
  assert.equal(sea.style.transform, '');
  glider.show(false);
  assert.equal(flight.width * flight.height, 1);
});
