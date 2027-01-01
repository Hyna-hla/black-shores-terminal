import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, promises as fs, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { getCharacter } from '@omni-bot-pet/roster';
import { createScreen } from '../apps/desktop/src/life-screen.cjs';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';
import { stylePortrait } from '../tools/lib/portrait.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = file => readFileSync(join(root, 'apps/desktop/src', file), 'utf8');
const { STORAGE_KEY, createRetentionCore, createAmbientSoundscape, encodeQrMatrix, renderQrToCanvas } =
  createRequire(import.meta.url)('../apps/desktop/src/retention.js');

test('all nine QR versions match an independent byte-mode ECC-L, mask 0 reference', () => {
  // Known matrices from qrcode-terminal, row-major 0/1 bytes, one full payload per version.
  const digest = createHash('sha256');
  [17, 32, 53, 78, 106, 134, 154, 192, 230].forEach((n, index) => {
    const qr = encodeQrMatrix('m'.repeat(n));
    assert.equal(qr.size, 21 + 4 * index);
    for (const row of qr.matrix) digest.update(Uint8Array.from(row, cell => Number(cell === 1)));
  });
  assert.equal(digest.digest('hex'), '2f1ca681392f59cb94008b937923943172d66095f51cd7995110196e73afbc93');
});

test('QR refresh draws square whole pixels with a four-module quiet zone and clears a rejected ticket', () => {
  const fills = [];
  const ctx = { fillRect(...rect) { fills.push([this.fillStyle, ...rect]); } };
  const view = {};
  const canvas = { width: 210, height: 210, style: {}, ownerDocument: { defaultView: view }, getContext: () => ctx };
  for (const dpr of [1, 1.25, 2, 3]) {
    view.devicePixelRatio = dpr;
    for (const input of ['接力', qrText, 'a'.repeat(230)]) {
      fills.length = 0;
      assert.equal(renderQrToCanvas(canvas, input), true);
      const side = Math.round(210 * dpr);
      assert.deepEqual([canvas.width, canvas.height, canvas.style.width, canvas.style.height], [side, side, '210px', '210px']);
      assert.equal(ctx.imageSmoothingEnabled, false);
      assert.deepEqual(fills.shift(), ['#ffffff', 0, 0, side, side]);
      const { matrix, size } = encodeQrMatrix(input);
      const cell = Math.floor(side / (size + 8)), offset = Math.floor((side - size * cell) / 2);
      assert.ok(offset >= 4 * cell && side - (offset + size * cell) >= 4 * cell);
      let index = 0;
      matrix.forEach((row, y) => row.forEach((value, x) => {
        if (value === 1) assert.deepEqual(fills[index++], ['#000000', offset + x * cell, offset + y * cell, cell, cell]);
      }));
      assert.equal(fills.length, index);
    }
  }
  for (const text of [null, undefined, {}, NaN, '', '   ', 'a'.repeat(231), '潮'.repeat(77)]) {
    fills.length = 0;
    assert.equal(renderQrToCanvas(canvas, text), false);
    assert.deepEqual(fills, [['#ffffff', 0, 0, 630, 630]]);
  }
  for (const bad of [null, {}, { getContext: () => null }, { getContext() { throw Error('detached'); } }]) {
    assert.equal(renderQrToCanvas(bad, 'test'), false);
  }
});

test('v1 migration keeps saved unlocks, numeric totals and same-day contracts without granting invalid rewards', () => {
  const today = '2026-12-31', saves = [], disk = new Map();
  assert.equal(STORAGE_KEY, 'black-shores.retention.v1');
  disk.set(STORAGE_KEY, JSON.stringify({
    crystals: '520', focusMinutes: '75', checkinCount: -6, rhythmMaxCombo: 'NaN', activeDates: {},
    lastActiveDate: today, contracts: { date: today, interact: true, arcade: 'false' },
    unlockedHalos: ['qinglan', 'qinglan'], activeHalo: 'qinglan', unlockedBlessings: ['b_aegis'],
    crowns: { keeper: { bestScore: '960', crownedAt: 1, mode: 'survivor' } },
  }));
  const core = createRetentionCore({
    storage: { getItem: k => disk.get(k), setItem: (k, v) => disk.set(k, v) },
    nowFn: () => Date.parse(today + 'T12:00:00'), onSave: state => saves.push(state),
  });
  const initial = core.getState();
  assert.deepEqual([initial.crystals, initial.focusMinutes, initial.checkinCount, initial.rhythmMaxCombo], [520, 75, 0, 0]);
  assert.equal(core.getActiveHalo().id, 'qinglan');
  assert.ok(core.hasBlessing('b_aegis'));
  assert.equal(core.hasCrown('toString'), false);
  for (const input of [NaN, Infinity, -1, 'bad', Symbol(), {}, null]) {
    assert.equal(core.recordFocusComplete(input).ok, false);
    assert.equal(core.recordCheckinRun(input).ok, false);
    assert.equal(core.recordArcadeResult({ score: input }).ok, false);
  }
  assert.equal(core.recordArcadeResult(null).ok, false);
  assert.equal(core.recordArcadeResult({ characterId: '__proto__', score: 1500 }).ok, false);
  assert.deepEqual(core.hydrate([]), initial);
  const written = saves.length;
  const merged = core.hydrate({
    crystals: NaN, focusMinutes: -5, activeDates: ['2026-12-30', null], streak: Infinity,
    contracts: { date: today, focus: true }, unlockedBlessings: ['b_magnet'],
  }, { merge: true });
  assert.equal(saves.length, written);
  assert.equal(merged.crystals, 520);
  assert.deepEqual(merged.activeDates, ['2026-12-30', today]);
  assert.deepEqual(merged.unlockedHalos, ['origin', 'qinglan']);
  assert.deepEqual(merged.unlockedBlessings, ['b_aegis', 'b_magnet']);
  merged.crowns.keeper.bestScore = NaN;
  merged.activeDates.length = 0;
  assert.equal(core.getState().crowns.keeper.bestScore, 960);
  assert.equal(core.getState().activeDates.length, 2);
  assert.equal(core.recordFocusComplete(25).gainedCrystals, 40);
  assert.ok(core.getState().unlockedMedals.includes('m_focus100'));
  assert.equal(core.recordArcadeResult({ score: 1800 }).fullClearBonus, 200);
  assert.equal(core.recordArcadeResult({ score: 1800 }).fullClearBonus, 0);
  assert.equal(JSON.parse(disk.get(STORAGE_KEY)).crystals, 520 + 40 + 160 + 200 + 60 * 2);
});

function audioFixture() {
  const host = new EventTarget(), contexts = [];
  host.document = new EventTarget();
  class Param {
    value = 1;
    events = [];
    setValueAtTime(value, time) { this.events.push(['set', value, time]); }
    setTargetAtTime(value, time, tau) { this.events.push(['target', value, time, tau]); }
    cancelAndHoldAtTime(time) { this.events.push(['hold', time]); }
    linearRampToValueAtTime(value, time) { this.events.push(['ramp', value, time]); }
    exponentialRampToValueAtTime(value, time) { this.events.push(['exp', value, time]); }
  }
  host.AudioContext = class {
    currentTime = 0;
    sampleRate = 1000;
    state = 'running';
    destination = {};
    nodes = [];
    buffers = 0;
    constructor() { contexts.push(this); }
    node(props) {
      const node = { context: this, ...props, connect(to) { this.to = to; return to; }, disconnect() { this.disconnected = true; } };
      this.nodes.push(node);
      return node;
    }
    createGain() { return this.node({ gain: new Param() }); }
    createDynamicsCompressor() {
      return this.node(Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map(name => [name, new Param()])));
    }
    createAnalyser() { return this.node({ getFloatTimeDomainData(data) { data.fill(.25); } }); }
    createBiquadFilter() { return this.node({ frequency: new Param(), Q: new Param() }); }
    createBuffer(channels, length) {
      this.buffers++;
      return { getChannelData: () => new Float32Array(length) };
    }
    createBufferSource() {
      return this.node({ start() { this.started = true; }, stop() { this.stopped = true; } });
    }
    createOscillator() { return Object.assign(this.createBufferSource(), { frequency: new Param() }); }
    async suspend() { this.state = 'suspended'; }
    async resume() { this.state = 'running'; }
    async close() { this.state = 'closed'; }
  };
  return { host, contexts, mix: createAmbientSoundscape(host) };
}

test('one gesture-gated graph mixes ambience, ducks overlapping voices and sleeps only when hidden', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { host, contexts, mix: standalone } = audioFixture();
  standalone.dispose();
  host.navigator = { userActivation: { hasBeenActive: false } };
  const sandbox = { window: host, setTimeout, clearTimeout, requestAnimationFrame: assert.fail };
  runInNewContext(source('shore-audio.js'), sandbox);
  const audio = host.ShoreAudio;
  assert.equal(audio.getContext(), null);
  assert.equal(audio.readRMS(), 0);
  assert.equal(contexts.length, 0);
  host.navigator.userActivation.hasBeenActive = true;
  const mix = createAmbientSoundscape(host);
  assert.ok(mix.toggle('rain'));
  const ac = audio.getContext(), compressor = audio.master.to;
  assert.equal(contexts.length, 1);
  assert.ok(ac.nodes.some(n => n.to === audio.lowpass));
  assert.equal(audio.lowpass.to, audio.bus.ambience);
  assert.equal(audio.bus.ambience.to.to, audio.master);
  assert.equal(audio.bus.ui.to, audio.master);
  assert.equal(audio.bus.voice.to, audio.master);
  assert.deepEqual(['threshold', 'knee', 'ratio', 'attack', 'release'].map(n => compressor[n].value),
    [-18, 12, 3, .003, .25]);
  assert.equal(audio.readRMS(), .25);
  audio.setNightMode(true);
  assert.deepEqual(audio.lowpass.frequency.events.at(-1), ['target', 4500, 0, 30]);
  audio.setFocusMode(true);
  assert.equal(audio.bus.ambience.to.gain.events.at(-1)[1], 10 ** (-2 / 20));
  const ui = audio.begin('ui'), voice = audio.begin('voice');
  const duck = audio.bus.ambience.gain.events;
  ui(); ui();
  assert.deepEqual(duck.at(-1), ['target', .5, 0, .06]);
  ac.currentTime = 1;
  voice();
  assert.deepEqual(duck.at(-1), ['target', 1, 1.15, .25]);
  ac.currentTime = 1.1;
  const next = audio.begin('ui');
  assert.deepEqual(duck.slice(-3).map(e => e[0]), ['hold', 'set', 'target']);
  next();
  mix.toggle('rain');
  t.mock.timers.tick(500);
  mix.dispose();
  assert.equal(ac.state, 'running', 'a retired ambience layer must not suspend the opening or preview');
  host.dispatchEvent(new Event('blur'));
  assert.ok(audio.master.gain.events.some(e => e[0] === 'target' && e[1] === 0 && e[3] === .08));
  t.mock.timers.tick(399);
  assert.equal(ac.state, 'running');
  host.dispatchEvent(new Event('focus'));
  t.mock.timers.tick(2);
  assert.equal(ac.state, 'running');
  host.document.hidden = true;
  host.document.dispatchEvent(new Event('visibilitychange'));
  host.dispatchEvent(new Event('focus'));
  t.mock.timers.tick(400);
  assert.equal(ac.state, 'suspended');
  assert.equal(audio.readRMS(), 0);
  host.document.hidden = false;
  host.document.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();
  assert.equal(ac.state, 'running');
  assert.deepEqual(audio.master.gain.events.at(-1), ['ramp', 1, ac.currentTime + .25]);
  assert.equal(audio.getContext(), ac);
  host.dispatchEvent(new Event('pagehide'));
  assert.equal(ac.state, 'closed');
});

test('the desktop ambient owner receives duck and tone changes without saving a different volume', async () => {
  const channels = new Set(), commands = [], reports = [];
  class Channel {
    constructor(name) { this.name = name; channels.add(this); }
    postMessage(data) {
      for (const other of channels) if (other !== this && other.name === this.name) other.onmessage?.({ data });
    }
    close() { channels.delete(this); }
  }
  const pet = audioFixture(), control = audioFixture();
  pet.mix.dispose();
  control.mix.dispose();
  const window = pet.host;
  Object.assign(window, { BroadcastChannel: Channel, Audio: class {}, HTMLMediaElement: class {},
    createVoicePlayer: () => ({}),
    petAPI: { onAmbient: fn => commands.push(fn), reportAmbient: state => reports.push(state), onMusic() {} } });
  Object.assign(control.host, { BroadcastChannel: Channel, settingsAPI: { ambient() {} },
    navigator: { userActivation: { hasBeenActive: true } } });
  const sandbox = { window, document: window.document, setTimeout, clearTimeout, queueMicrotask,
    AudioContext: window.AudioContext, localStorage: { getItem: () => null, setItem: assert.fail } };
  runInNewContext(source('shore-audio.js'), { window: control.host, setTimeout, clearTimeout });
  runInNewContext(source('shore-audio.js'), sandbox);
  runInNewContext(source('coast-radio.js'), sandbox);
  sandbox.createVoicePlayer = window.createVoicePlayer;
  const renderer = source('renderer.js'), start = renderer.indexOf('let audioCtx;');
  const end = renderer.indexOf("window.addEventListener('pagehide',", start);
  assert.ok(start > 0 && end > start);
  runInNewContext(renderer.slice(start, end), sandbox);
  for (const fn of commands) fn('status');
  assert.equal(pet.contexts.length, 0);
  for (const fn of commands) fn('toggle', 'rain');
  await Promise.resolve();
  const [ac] = pet.contexts, audio = window.ShoreAudio, ui = control.host.ShoreAudio;
  assert.equal(ac.createGain, window.AudioContext.prototype.createGain);
  assert.equal(pet.contexts.length, 1);
  assert.equal(ac, audio.context);
  assert.ok(ac.nodes.some(node => node.to === audio.lowpass && node.gain.value === .55));
  ui.getContext();
  ui.setNightMode(true);
  ui.setFocusMode(true);
  const done = ui.begin('ui');
  assert.deepEqual(audio.bus.ambience.gain.events.at(-1), ['target', .5, 0, .06]);
  assert.deepEqual(audio.lowpass.frequency.events.at(-1), ['target', 4500, 0, 30]);
  assert.equal(audio.bus.ambience.to.gain.events.at(-1)[1], 10 ** (-2 / 20));
  done();
  assert.deepEqual(audio.bus.ambience.gain.events.at(-1), ['target', 1, .15, .25]);
  control.host.dispatchEvent(new Event('pagehide'));
  assert.ok(reports.at(-1).rain && reports.at(-1).volume === .55 && ac.state === 'running');
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(ac.state, 'running', 'only renderer.js owns the borrowed context');
});

test('missing or rejected Web Audio leaves the public hooks quiet and retryable', async () => {
  const window = { navigator: { userActivation: { hasBeenActive: true } } };
  runInNewContext(source('shore-audio.js'), { window });
  const audio = window.ShoreAudio;
  audio.setNightMode(true);
  audio.setFocusMode(true);
  audio.begin('voice')();
  assert.equal(await audio.resume(), null);
  window.AudioContext = class { constructor() { throw Error('device unavailable'); } };
  assert.equal(await audio.resume(), null);
  assert.equal(audio.readRMS(), 0);
});

test('mixer reverses fades without a step, reuses buffers and suspends silent or hidden graphs', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { host, contexts, mix } = audioFixture();
  t.after(() => mix.dispose());
  for (const kind of ['toString', '__proto__', 'volume', null, {}]) assert.equal(mix.toggle(kind), false);
  assert.equal(contexts.length, 0);
  assert.equal(mix.toggle('waves'), true);
  const [ac] = contexts;
  const master = ac.nodes.find(n => n.to === ac.destination);
  const waves = ac.nodes.find(n => n.to === master);
  assert.deepEqual(master.gain.events.slice(-2), [['set', 0, 0], ['ramp', 0.55, 0.06]]);
  assert.deepEqual(waves.gain.events.at(-1), ['ramp', 0.55, 0.8]);
  ac.currentTime = 0.4;
  mix.toggle('rain');
  const before = ac.nodes.length;
  mix.toggle('waves');
  assert.deepEqual(waves.gain.events.slice(-2), [['set', 0.275, 0.4], ['ramp', 0, 0.65]]);
  ac.currentTime = 0.5;
  mix.toggle('waves');
  assert.ok(Math.abs(waves.gain.events.at(-2)[1] - 0.165) < 1e-6);
  t.mock.timers.tick(500);
  assert.equal(ac.nodes.length, before);
  assert.ok(!waves.disconnected);
  ac.currentTime = 1;
  mix.setVolume(0.1);
  assert.deepEqual(master.gain.events.slice(-2), [['set', 0.55, 1], ['ramp', 0.1, 1.06]]);
  ac.currentTime = 1.03;
  mix.setVolume(1.4);
  assert.ok(Math.abs(master.gain.events.at(-2)[1] - 0.325) < 1e-6);
  for (const input of [NaN, Infinity, null, {}, Symbol()]) mix.setVolume(input);
  assert.equal(mix.getTracks().volume, 1);
  mix.toggle('chime');
  const ringing = ac.nodes.length;
  t.mock.timers.tick(12000);
  assert.equal(ac.nodes.length, ringing, 'chimes must not accumulate oscillators');
  mix.setVolume(0);
  assert.equal(master.gain.events.at(-1)[1], 0);
  t.mock.timers.tick(100);
  assert.equal(ac.state, 'running');
  t.mock.timers.tick(60);
  await Promise.resolve();
  assert.equal(ac.state, 'suspended');
  assert.ok(ac.nodes.every(n => n === master || (n.disconnected && (!n.started || n.stopped))));
  assert.ok(mix.isAnyActive(), 'muting keeps selected tracks');
  mix.setVolume(0.6);
  assert.equal(ac.state, 'running');
  assert.equal(ac.buffers, 2);
  host.document.hidden = true;
  host.document.dispatchEvent(new Event('visibilitychange'));
  t.mock.timers.tick(200);
  await Promise.resolve();
  assert.equal(ac.state, 'suspended');
  host.document.hidden = false;
  host.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(ac.state, 'running');
  assert.equal(contexts.length, 1);
  mix.toggle('chime');
  mix.toggle('rain');
  mix.toggle('waves');
  t.mock.timers.tick(500);
  assert.equal(ac.state, 'suspended');
  assert.equal(mix.isAnyActive(), false);
  mix.toggle('chime');
  host.dispatchEvent(new Event('pagehide'));
  t.mock.timers.tick(15000);
  assert.equal(ac.state, 'closed');
  assert.ok(ac.nodes.every(n => n.disconnected && (!n.started || n.stopped)));
  assert.equal(mix.toggle('rain'), false);
});

test('mixer recovers from a partial audio graph failure and a late suspension', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { host, contexts, mix } = audioFixture();
  t.after(() => mix.dispose());
  const fail = t.mock.method(host.AudioContext.prototype, 'createBuffer', () => { throw Error('allocation'); });
  assert.equal(mix.toggle('rain'), false);
  assert.equal(contexts[0].state, 'closed');
  assert.ok(contexts[0].nodes.every(node => node.disconnected));
  fail.mock.restore();
  mix.toggle('rain');
  const ac = contexts[1];
  const failLayer = t.mock.method(ac, 'createOscillator', () => { throw Error('no oscillator'); });
  assert.equal(mix.toggle('chime'), false);
  assert.ok(mix.getTracks().rain && ac.state === 'running');
  failLayer.mock.restore();
  let finish;
  ac.suspend = () => new Promise(resolve => { finish = () => { ac.state = 'suspended'; resolve(); }; });
  mix.toggle('rain');
  t.mock.timers.tick(160);
  mix.toggle('rain');
  finish();
  await Promise.resolve();
  assert.equal(ac.state, 'running');
  assert.equal(ac.buffers, 1);
  assert.equal(createAmbientSoundscape({}).toggle('waves'), false);
});

test('desktop IPC owns the mix and merges disk before the first remote write', async () => {
  const calls = [], saved = [];
  const slider = new EventTarget(), stop = new EventTarget();
  const document = Object.assign(new EventTarget(), {
    readyState: 'complete',
    getElementById: id => ({ v38AmbVolume: slider, stopFocus: stop })[id] || null,
    querySelector: () => null, querySelectorAll: () => [],
  });
  let receive;
  const sandbox = {
    document, addEventListener() {},
    settingsAPI: {
      getRetention: async () => ({ retention: { crystals: 905, focusMinutes: 125 } }),
      saveRetention: state => saved.push(state.crystals),
      onAmbient: fn => { receive = fn; },
      ambient(...args) {
        calls.push(args);
        if (args[0] === 'status') receive({ waves: true, volume: 0.42 });
      },
    },
  };
  sandbox.window = sandbox;
  runInNewContext(source('retention.js'), sandbox);
  await Promise.resolve();
  assert.deepEqual(saved, [905]);
  const { soundscape } = sandbox.ShoreRetention;
  assert.equal(slider.value, '42');
  assert.equal(soundscape.toggle('rain'), true);
  assert.equal(soundscape.toggle('constructor'), false);
  soundscape.setVolume(0.65);
  receive({ rain: false, volume: 0.35 });
  assert.equal(slider.value, '35');
  assert.ok(soundscape.getTracks().waves && !soundscape.getTracks().rain);
  assert.deepEqual(calls, [['status'], ['toggle', 'rain'], ['volume', 0.65]]);
});

test('receiver retains the local screen protocol, native code field and accessible controls', () => {
  const html = source('receiver.html');
  const js = source('receiver.js');
  assert.match(html, /<bot-avatar data-direct-webgl id="actor" blink="auto"><\/bot-avatar>/);
  assert.deepEqual([...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]), ['/shore-tokens.css']);
  assert.deepEqual([...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), ['/avatar.js', '/receiver.js']);
  for (const id of ['actor', 'pet', 'leave', 'code', 'connect', 'status', 'connection']) {
    assert.equal(html.split('id="' + id + '"').length, 2, id);
  }
  for (const feature of ['inputmode="numeric"', 'maxlength="6"', 'pattern="[0-9]{6}"', 'autocomplete="one-time-code"',
    '摸摸头', '送回电脑', 'aria-live="polite"', ':focus-visible', 'prefers-color-scheme: light', 'data-shore-window']) {
    assert.ok(html.includes(feature), feature);
  }
  const tokens = source('shore-tokens.css');
  assert.match(tokens, /prefers-reduced-motion:\s*reduce\b/);
  assert.doesNotMatch(html + js + tokens, /https?:|(?:src|href)=["']\/\/|@import|@font-face|radial-gradient|\.innerHTML/i);
  for (const header of ['X-Code', 'X-Screen', 'X-Actor']) assert.ok(js.includes(header));
});

// Optional PNG export for visual review, e.g. $env:RETENTION_UI_SHOTS = "$env:TEMP\shore-receiver"
const shots = process.env.RETENTION_UI_SHOTS;
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(path => existsSync(path));
const qrText = 'http://127.0.0.1:48723/relay?ticket=' + '0123456789abcdef'.repeat(9);

function saveShot(name, png) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  writeFileSync(join(shots, name + '.png'), png);
}

async function captureLayouts({ send, evaluate, screenshot }, phase) {
  for (const [width, height] of [[390, 844], [1024, 700]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    for (const theme of ['dark', 'light']) {
      const reduced = theme === 'light';
      await send('Emulation.setEmulatedMedia', { features: [
        { name: 'prefers-color-scheme', value: theme },
        { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' },
      ] });
      const layout = await evaluate(`new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
        const rect = el => el.getBoundingClientRect();
        const buttons = [...document.querySelectorAll('button')].filter(b => rect(b).width);
        const style = getComputedStyle(buttons[0]);
        done({
          state: document.querySelector('main').dataset.state,
          theme: getComputedStyle(document.documentElement).colorScheme,
          motion: [style.transitionDuration, style.transitionTimingFunction, style.transitionProperty,
            style.transform, style.translate, style.scale, style.rotate, style.animationName,
            getComputedStyle(document.querySelector('#connection'), '::before').animationName],
          overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
          hit: buttons.every(b => rect(b).height >= 44 && rect(b).width >= 44),
          count: buttons.length,
          devices: rect(document.getElementById('devices')).width,
          actor: rect(document.getElementById('actor')).width,
        });
      })))`);
      assert.equal(layout.state, phase);
      assert.equal(layout.theme, theme);
      if (reduced) assert.deepEqual(layout.motion, ['0.12s', 'linear', 'opacity, color, background-color, border-color, outline-color',
        'none', 'none', 'none', 'none', 'none', 'none']);
      assert.equal(layout.overflow, false, JSON.stringify({ width, height, layout }));
      assert.ok(layout.hit);
      assert.equal(layout.count, phase === 'live' ? 2 : 1);
      assert.equal(layout.devices > 0, phase === 'idle');
      if (phase === 'live') assert.ok(layout.actor > 180);
      saveShot(phase + '-' + width + 'x' + height + '-' + theme, await screenshot());
    }
  }
}

// Use a constant probe instead of noise so any discontinuity in the actual rendered gain is measurable.
async function measureFades() {
  const rate = 48000, gains = [];
  let ac;
  class Meter extends OfflineAudioContext {
    constructor() { super(1, 2 * rate, rate); ac = this; }
    get state() { return 'running'; } // The test controls offline rendering pauses.
    createGain() { const node = super.createGain(); gains.push(node); return node; }
  }
  const mix = ShoreRetentionCore.createAmbientSoundscape({ AudioContext: Meter });
  mix.toggle('rain');
  gains[1].disconnect();
  const probe = ac.createConstantSource();
  probe.connect(gains[0]);
  probe.start();
  const change = (time, volume) => ac.suspend(time).then(() => {
    mix.setVolume(volume);
    return ac.resume();
  });
  const changes = [change(1, 0.1), change(1.03, 0.8), change(1.5, 0)];
  const data = (await ac.startRendering()).getChannelData(0);
  await Promise.all(changes);
  mix.dispose();
  let peakStep = 0;
  for (let i = 1; i < data.length; i++) peakStep = Math.max(peakStep, Math.abs(data[i] - data[i - 1]));
  return [data[0], data[rate], data[rate * 1.25], data.at(-1), peakStep];
}

test('headless Edge pairs on loopback, recovers the session, returns the avatar and verifies QR and audio output',
  { skip: !edge && !shots && 'Microsoft Edge not installed', timeout: 45000 }, async t => {
    assert.ok(edge, 'Microsoft Edge is required to capture screenshots');
    // stage-assets copies this script verbatim. Read the source when desktop-app is restaging vendor/.
    const readFile = fs.readFile;
    const vendor = join(root, 'apps/desktop/vendor/bot-avatar.js');
    t.mock.method(fs, 'readFile', (path, ...args) => readFile(
      path === vendor ? join(root, 'packages/avatar-core/src/bot-avatar.js') : path, ...args));
    const pet = getCharacter('shorekeeper');
    const pack = JSON.stringify(stylePortrait(pet.id, JSON.parse(readFileSync(join(root, pet.packRelPath), 'utf8')), pet.portrait));
    const moves = [];
    const screen = createScreen({
      current: () => ({ id: pet.id, name: pet.nameZh }), available: () => [{ ip: '127.0.0.1' }],
      pack: async () => pack, away: value => moves.push(value),
    });
    t.after(() => screen.stop());
    await screen.start('127.0.0.1');
    const { url, code } = screen.view().session;
    const css = await fetch(url + '/shore-tokens.css');
    assert.equal(css.status, 200);
    assert.equal(css.headers.get('content-type'), 'text/css; charset=utf-8');
    assert.equal(await css.text(), source('shore-tokens.css'));
    assert.equal((await fetch(url + '/coast-desktop.css')).status, 403);
    await withHeadlessPage(async page => {
      const { evaluate, navigate, send, logs } = page;
      const wait = async condition => {
        const result = await evaluate(`new Promise(done => {
          const until = performance.now() + 9000;
          function check() {
            if (${condition}) return done(true);
            if (performance.now() > until) return done(document.body.innerText);
            setTimeout(check, 30);
          }
          check();
        })`);
        assert.equal(result, true, condition + ' — ' + result + ' ' + logs.join('\n'));
      };
      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: "window.cspErrors = []; addEventListener('securitypolicyviolation', e => cspErrors.push([e.violatedDirective, e.blockedURI]))",
      });
      await navigate(url);
      assert.deepEqual(await evaluate('cspErrors'), []);
      assert.equal(await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--d-fade-calm').trim()"), '120ms');
      await captureLayouts(page, 'idle');
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await evaluate(`{
        const original = window.fetch;
        window.routes = [];
        window.fetch = async (route, options) => {
          routes.push(route);
          if (route === '/state' && window.failState) {
            window.failState = false;
            throw new TypeError('offline');
          }
          const response = await original(route, options);
          if (route === '/ready' && routes.filter(x => x === route).length === 1) throw new TypeError('lost reply');
          return response;
        };
        document.querySelector('input').focus();
      }`);
      await send('Input.insertText', { text: '0x12' });
      await evaluate('document.querySelector("form").requestSubmit()');
      assert.deepEqual(await evaluate('[document.querySelector("input").value, routes.length]'), ['012', 0]);
      assert.equal(await evaluate('document.querySelector(".digits").textContent'), '012');
      if (shots) saveShot('incomplete', await page.screenshot());
      await evaluate('document.querySelector("input").select()');
      await send('Input.insertText', { text: '000000' });
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await wait('routes.length === 1 && document.querySelector("input").getAttribute("aria-invalid") === "true"');
      if (shots) saveShot('wrong-code', await page.screenshot());
      await evaluate(`{
        const data = new DataTransfer();
        data.setData('text/plain', '${code.slice(0, 3)} ${code.slice(3)}');
        document.querySelector('input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }));
        document.querySelector('form').requestSubmit();
        document.querySelector('form').requestSubmit();
      }`);
      await wait('document.querySelector("main").dataset.state === "retrying"');
      if (shots) saveShot('reconnecting', await page.screenshot());
      await wait('document.querySelector("main").dataset.state === "live"');
      assert.equal(screen.active, true);
      assert.deepEqual(moves, [true]);
      assert.deepEqual(await evaluate('routes.filter(r => r === "/pair" || r === "/pack" || r === "/ready")'),
        ['/pair', '/pair', '/pack', '/ready', '/ready']);
      assert.equal(await evaluate('document.querySelector("h1").textContent'), pet.nameZh);
      assert.equal(await evaluate('document.querySelector("input").value'), '');
      await captureLayouts(page, 'live');
      assert.deepEqual(await evaluate('cspErrors'), []);
      await evaluate('document.getElementById("pet").click()');
      assert.equal(await evaluate('document.getElementById("status").textContent'), '我在呢。');
      await evaluate('window.failState = true; dispatchEvent(new Event("online"))');
      await wait('document.querySelector("main").dataset.state === "retrying"');
      assert.equal(await evaluate('document.getElementById("pet").disabled'), true);
      await evaluate('dispatchEvent(new Event("online"))');
      await wait('document.querySelector("main").dataset.state === "live"');
      assert.deepEqual(await evaluate('performance.getEntriesByType("resource").filter(r => !r.name.startsWith(location.origin + "/")).map(r => r.name)'), []);
      await evaluate('document.getElementById("leave").click(); document.getElementById("leave").click()');
      await wait('document.querySelector("main").dataset.state === "ended"');
      assert.deepEqual(moves, [true, false]);
      assert.equal(await evaluate('routes.filter(r => r === "/return").length'), 1);
      assert.equal(await evaluate('document.getElementById("actor").hasAttribute("rig")'), false);

      await navigate('about:blank');
      await page.setViewport(390, 844, 3);
      await evaluate(source('retention.js'));
      const [first, before, after, last, step] = await evaluate('(' + measureFades.toString() + ')()');
      assert.ok(first === 0 && last === 0 && Math.abs(before - 0.55) < 0.001 && Math.abs(after - 0.8) < 0.001);
      assert.ok(step < 0.0003, 'gain jumped by ' + step + ' in one sample');
      const qr = await evaluate(`(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 210;
        document.body.append(canvas);
        const draw = () => ShoreRetentionCore.renderQrToCanvas(canvas, ${JSON.stringify(qrText)});
        if (!draw() || !draw()) throw Error('QR drawing failed');
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 0; i < data.length; i += 4) {
          if (![0,255].includes(data[i]) || data[i] !== data[i+1] || data[i] !== data[i+2] || data[i+3] !== 255)
            throw Error('Non-binary QR pixel at ' + i);
        }
        return { side: canvas.width, css: canvas.clientWidth, png: canvas.toDataURL().split(',')[1] };
      })()`);
      assert.deepEqual([qr.side, qr.css], [630, 210]);
      saveShot('qr-3x', Buffer.from(qr.png, 'base64'));
      assert.deepEqual(logs.filter(line => line.startsWith('[exception]')), []);
    }, { executablePath: edge });
  });
