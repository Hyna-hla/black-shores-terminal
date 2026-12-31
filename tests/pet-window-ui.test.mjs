import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { buildSync } from 'esbuild';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const src = name => read('apps/desktop/src/' + name);
const html = src('index.html');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
// Set PET_WINDOW_SHOTS_DIR to a temporary directory outside the repository to keep the PNGs.
const shots = process.env.PET_WINDOW_SHOTS_DIR;

test('the pet window retains its CSP, shared skins, avatar and interactive shells', () => {
  const csp = "default-src 'none'; script-src 'self'; media-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http://127.0.0.1:* http://localhost:*; connect-src 'self' http://127.0.0.1:9880; base-uri 'none'; form-action 'none'";
  assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${csp}" />`));
  for (const part of ['href="../vendor/instruments.css"', '@import url("../vendor/pet.css") layer(pet-base)',
    'href="./tide-dial.css"', 'src="./tide-dial.js"', 'id="stage"', 'id="pet" data-direct-webgl',
    'id="quick" hidden', 'id="bubble" class="speech" inert', 'id="chat-capsule" class="chat-capsule" inert',
    'id="chatPanel" class="chat-panel"', 'id="hud"', 'id="input-tally"', 'id="chatInput"',
    'id="chatSend"', 'id="chatHistory"', 'id="chatClose"', 'id="chatLog"', 'class="chip"',
    'prefers-reduced-motion: reduce', '[data-motion="off"]', ':focus-visible']) assert.ok(html.includes(part), part);
  new Script(src('renderer.js'), { filename: 'renderer.js' });
});

// Serve the unmodified page and build the two shared bundles in memory. The desktop
// staging test can replace vendor/ concurrently without changing these resources.
function fixtureServer() {
  const files = new Map([
    ['/src/index.html', html], ['/vendor/bot-avatar.js', read('packages/avatar-core/src/bot-avatar.js')],
    ['/vendor/motifs.js', read('assets/shore/motifs.js')], ['/denia.json', read('avatars/wuwa/denia.json')],
  ]);
  for (const [, name] of html.matchAll(/(?:src|href)="\.\/([\w.-]+)"/g)) files.set('/src/' + name, src(name));
  for (const file of ['instruments.css', 'pet.css']) files.set('/vendor/' + file, read('assets/atlas/' + file));
  for (const [name, entry] of [['floating', 'shore/float'], ['dial', 'atlas/dial']]) {
    files.set('/vendor/' + name + '.js', buildSync({
      entryPoints: ['assets/' + entry + '.js'], bundle: true, write: false, format: 'iife',
      loader: { '.css': 'text', '.html': 'text', '.wav': 'binary' }, target: 'chrome93',
    }).outputFiles[0].text);
  }
  const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };
  return createServer((req, res) => {
    if (!files.has(req.url)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': mime[req.url.split('.').at(-1)] + '; charset=utf-8' });
    res.end(files.get(req.url));
  });
}

function preload() {
  const handlers = {}, calls = [], replies = [];
  const emit = (name, ...args) => handlers[name].forEach(fn => fn(...args));
  const petState = { character: 'denia', characterName: '达妮娅', size: 220, packVersion: 1,
    lockedClickThrough: false, autoGameGhost: false, suspended: false, peek: null,
    chatReady: true, chatRevision: 1, provider: '本地模型', ambientIdle: false, activeHalo: 'origin' };
  const state = patch => emit('State', { ...Object.assign(petState, patch) });
  const api = window.petAPI = {
    loadPack: async () => (await fetch('/denia.json')).json(), loadSfx: async () => null,
    journal: async (_op, _data, id) => ({ id, prefs: { frequency: 0 }, p: { days: 1, entries: [] } }),
    askChat: msg => new Promise((resolve, reject) => replies.push({ msg, resolve, reject })),
    answerHaven: async (...args) => { calls.push(['answerHaven', ...args]); return true; },
    setHitZones: zones => { window.ui.zones = zones; },
    sendAlphaMask() {}, moveMask() {},
  };
  for (const key of ['Hud', 'Cursor', 'State', 'InputCounts', 'Ambient', 'Music', 'PlayAction', 'Toast',
    'Say', 'ActionToast', 'HavenPrompt', 'ToggleChat', 'ChatReset', 'BuddyResonance', 'BridgeCmd', 'Dial',
    'TouchSound', 'Journal']) api['on' + key] = fn => (handlers[key] ??= []).push(fn);
  for (const key of ['startDrag', 'stopDrag', 'chatClosed', 'clearChat', 'openSettings', 'reportAmbient'])
    api[key] = (...args) => calls.push([key, ...args]);
  const timers = new Map();
  const schedule = window.setTimeout, clear = window.clearTimeout;
  window.setTimeout = (fn, ms, ...args) => {
    const id = schedule(() => { timers.delete(id); fn(...args); }, ms);
    if (new Error().stack.split('\n')[2]?.includes('/src/renderer.js')) timers.set(id, fn);
    return id;
  };
  window.clearTimeout = id => { timers.delete(id); clear(id); };
  // Exercise the ambient scheduler on a silent graph without access to speakers.
  window.AudioContext = class extends OfflineAudioContext {
    constructor() { super(2, 44100, 44100); }
    async resume() {}
    async close() {}
  };
  const theme = value => {
    localStorage.setItem('omni-ui-theme', value);
    dispatchEvent(new StorageEvent('storage', { key: 'omni-ui-theme' }));
  };
  const input = text => {
    chatInput.value = text;
    chatInput.dispatchEvent(new Event('input'));
  };
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  function expire() {
    if (timers.size !== 1) throw Error('Expected a single pending toast');
    const [[id, fn]] = timers;
    clearTimeout(id);
    fn();
  }
  window.ui = { emit, state, calls, replies, theme, input, frames, timers, expire, zones: [] };
  localStorage.setItem('omni-ui-motion', 'off');
}

// Verify the actual rectangles sent to Electron, including the 4px speech margin.
// These are the original capsule and history footprints from motion.showHistory().
function inspectLayout() {
  const rect = (el, pad = 0) => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad };
  };
  const capsule = document.getElementById('chat-capsule');
  const zones = [];
  if (!capsule.inert) zones.push(rect(capsule));
  if (!chatPanel.inert) zones.push(rect(chatPanel));
  if (bubble.matches('.visible.actionable') && bubble.getClientRects().length) zones.push(rect(bubble, 4));
  const errors = [];
  const check = (ok, message) => { if (!ok) errors.push(message); };
  check(zones.length === ui.zones.length && zones.every((zone, i) =>
    Object.keys(zone).every(key => zone[key] === ui.zones[i][key])), 'stale hit zones');
  const near = (a, b) => Math.abs(a - b) < .05;
  if (!capsule.inert) {
    const box = capsule.getBoundingClientRect();
    check(near(box.width, Math.min(348, innerWidth * .96)) && near(box.height, 37) &&
      near(box.bottom, innerHeight - 5) && near(box.left + box.right, innerWidth), 'capsule');
  }
  if (!chatPanel.inert) {
    const panel = chatPanel.getBoundingClientRect();
    check(near(panel.width, Math.min(338, innerWidth * .94)) && near(panel.height, Math.min(238, innerHeight * .55)) &&
      near(panel.bottom, innerHeight - 48) && near(panel.left + panel.right, innerWidth), 'history');
    check(panel.bottom < rect(capsule).top && panel.top >= rect(pet).bottom - .1, 'overlap');
  }
  if (bubble.matches('.visible') && bubble.getClientRects().length) {
    const box = bubble.getBoundingClientRect();
    check(near(box.left + box.right, innerWidth) && box.width <= Math.min(340, innerWidth * .94) + .1 &&
      box.top === (innerHeight <= 330 || innerWidth <= 285 ? 4 : 9), 'speech');
  }
  for (const el of document.querySelectorAll('.glass, button, .bubble-glass > span, #chatTitle, #chatProvider, .msg, #hudText span, #input-tally b')) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const box = rect(el);
    check(box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
      'offscreen ' + (el.id || el.className));
    // The decorative speech tail intentionally extends below its surface.
    check(el.scrollWidth <= el.clientWidth + 1 && (el.matches('.bubble-glass') || el.scrollHeight <= el.clientHeight + 1),
      'clipped ' + (el.id || el.className || el.textContent));
  }
  return errors;
}

test('pet window interaction, hit zones and screenshots in headless Edge', async t => {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required for the Windows regression');
  const server = fixtureServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  await withHeadlessPage(async ({ navigate, evaluate, screenshot, send, logs, setViewport }) => {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${preload})()` });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await navigate(`http://127.0.0.1:${server.address().port}/src/index.html`);
    const run = fn => evaluate(`(${fn})()`);
    const shot = async name => {
      await run(() => ui.frames());
      assert.deepEqual(await run(inspectLayout), [], name);
      if (shots) {
        mkdirSync(shots, { recursive: true });
        writeFileSync(join(shots, name + '.png'), await screenshot());
      }
    };
    await run(async () => {
      const ready = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('WebGL avatar did not load')), 15000);
        pet.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
        pet.addEventListener('avatar-fallback', () => {
          clearTimeout(timer);
          reject(Error('Expected WebGL layers'));
        }, { once: true });
      });
      ui.state({ inputCounts: { keys: 2841, clicks: 725 } });
      await ready;
      ui.emit('Hud', { wpText: '⚡ 星穹铁道 298/300', pomoText: '专注 120:24', clock: 'running' });
    });
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 187, g: 190, b: 194, a: 1 } });
    const resize = async size => {
      const side = Math.round(size * 1.92);
      await setViewport(side, side, shots ? 2 : 1);
      await evaluate(`ui.state({size:${size}})`);
    };
    for (const size of [120, 130, 180, 420, 220]) {
      await resize(size);
      await run(() => ui.emit('HavenPrompt', { kind: 'note', text: '下午三点，记得起来走走。', ticket: 'tea' }));
      await shot('note-' + size);
      await run(() => document.querySelector('.haven-buttons button').click());
      assert.equal(await run(() => bubble.inert && !ui.timers.size && !ui.zones.length), true);
      await run(() => ui.emit('ActionToast', { text: '今天的体力快满了。', actionLabel: '去看看', tab: 'community' }));
      await shot('action-' + size);
      await run(() => { document.querySelector('.bubble-act-btn').click(); ui.emit('ToggleChat'); chatHistory.click(); });
      await shot('history-' + size);
      await run(() => chatClose.click());
    }
    assert.equal(await run(() => ui.calls.filter(([op, tab]) => op === 'openSettings' && tab === 'community').length), 5);
    await resize(120);
    const longSpeech = await run(() => {
      ui.emit('Toast', '沿着海岸走一走吧。'.repeat(12) + '我们到灯塔啦。');
      const span = bubble.querySelector('span');
      const height = span.clientHeight;
      const first = span.scrollTop;
      ui.expire();
      const second = span.scrollTop;
      for (let n = 0; n < 10 && ui.timers.size; n++) ui.expire();
      return [first, second >= height - 1, span.scrollTop + height >= span.scrollHeight - 1,
        bubble.inert, ui.timers.size, ui.zones.length];
    });
    assert.deepEqual(longSpeech, [0, true, true, true, 0, 0]);
    await resize(220);
    const palettes = await run(() => {
      const colors = [];
      for (const theme of ['qinglan', 'paper']) {
        ui.theme(theme);
        for (const activeHalo of ['origin', 'qinglan', 'crimson', 'butterfly']) {
          ui.state({ activeHalo });
          colors.push([getComputedStyle(document.querySelector('.chat-dot')).backgroundColor,
            getComputedStyle(document.querySelector('.panel-glass')).backgroundColor]);
        }
      }
      return colors;
    });
    assert.equal(new Set(palettes.map(c => c[0])).size, 8);
    assert.equal(new Set(palettes.map(c => c[1])).size, 2);
    for (const [theme, halo] of [['qinglan', 'origin'], ['qinglan', 'qinglan'], ['paper', 'crimson'], ['paper', 'butterfly']]) {
      await evaluate(`ui.theme('${theme}'); ui.state({activeHalo:'${halo}'}); ui.emit('Say','今天的海风很轻，去灯塔看看吗？')`);
      await shot('speech-' + halo);
    }
    await run(() => {
      ui.emit('Hud', { wpText: '⚡ 鸣潮 128/240', pomoText: '专注暂停', clock: 'paused' });
      ui.emit('HavenPrompt', null);
    });
    await shot('paused');
    await run(() => { ui.emit('ToggleChat'); ui.input('今天的天气怎么样？'); });
    await shot('capsule-paper');
    assert.equal(await run(() => chatInput.matches(':focus-visible') && !chatSend.disabled), true);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    assert.equal(await run(() => chatSend.matches(':focus-visible') && getComputedStyle(chatSend).outlineStyle === 'solid'), true);
    await shot('focus-send');
    await run(() => { chatHistory.click(); chatSend.click(); });
    await shot('busy-paper');
    assert.equal(await run(() => chatSend.disabled && chatChips.querySelectorAll(':disabled').length === 4 &&
      chatPanel.ariaBusy === 'true' && !document.getAnimations().length), true);
    await run(() => ui.replies.shift().resolve({ ok: true, reply: '[happy] 雨停了，海面上有一小片阳光。' }));
    await shot('conversation-paper');
    await run(() => ui.theme('qinglan'));
    await shot('conversation-dark');
    assert.equal(await run(() => chatLog.lastElementChild.textContent), '雨停了，海面上有一小片阳光。');

    await run(() => {
      chatChips.firstElementChild.click();
      chatClear.click();
      chatChips.lastElementChild.click();
      ui.replies.shift().resolve({ ok: true, reply: '旧消息' });
    });
    assert.equal(await run(() => !chatLog.textContent.includes('旧消息') && chatPanel.ariaBusy === 'true'), true);
    await run(() => ui.replies.shift().reject(Error('offline')));
    await shot('error-dark');
    assert.equal(await run(() => !!chatLog.querySelector('.sys') && chatPanel.ariaBusy === 'false'), true);
    await run(() => {
      chatChips.firstElementChild.click();
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }));
    });
    assert.equal(await run(() => !chatPanel.inert), true);
    await run(() => {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      ui.replies.shift().reject(Error('cancelled'));
    });
    assert.equal(await run(() => chatPanel.inert && !ui.zones.length && !chatLog.querySelector('.thinking') && !ui.timers.size), true);
    await run(() => { ui.state({ chatReady: false, chatRevision: 2 }); ui.emit('ToggleChat'); chatHistory.click(); });
    await resize(130);
    await shot('offline-small');
    await run(() => chatChips.firstElementChild.click());
    await shot('stamina-small');
    await run(() => chatLog.querySelector('.chip').click());
    assert.deepEqual(await run(() => ui.calls.at(-1)), ['openSettings', 'community']);
    await run(() => { ui.input('帮我专注 25 分钟'); chatSend.click(); });
    await run(() => chatLog.lastElementChild.querySelector('.chip').click());
    assert.deepEqual(await run(() => ui.calls.at(-1)), ['openSettings', 'journal-focus-25']);
    await run(() => {
      ui.input('菜圃怎么样？');
      chatSend.click();
      ui.emit('ChatReset');
    });
    assert.equal(await run(() => !!chatLog.querySelector('.chat-empty') && chatPanel.ariaBusy === 'false'), true);
    await run(() => { chatClose.click(); ui.state({ lockedClickThrough: true }); });
    await resize(220);
    await shot('ghost');
    assert.equal(await run(() => getComputedStyle(stage).opacity), '0.36');
    await run(() => ui.state({ autoGameGhost: true }));
    await shot('auto-game');
    assert.equal(await run(() => getComputedStyle(stage).opacity), '0.24');
    for (const edge of ['left', 'right', 'top', 'bottom']) {
      await evaluate(`ui.state({lockedClickThrough:false, autoGameGhost:false, peek:{edge:'${edge}',diameter:88,along:211}})`);
      await shot('peek-' + edge);
      assert.equal(await run(() => !ui.zones.length && getComputedStyle(pet, '::after').pointerEvents === 'none'), true);
    }
    await run(() => ui.state({ peek: null }));
    const mouse = (type, x) => send('Input.dispatchMouseEvent', { type, x, y: 210, button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await mouse('mousePressed', 206);
    await mouse('mouseMoved', 230);
    await shot('dragging');
    assert.equal(await run(() => stage.classList.contains('dragging')), true);
    await run(() => dispatchEvent(new Event('blur')));
    await mouse('mouseReleased', 230);
    assert.deepEqual(await run(() => ui.calls.filter(([op]) => op === 'stopDrag')), [['stopDrag', 'cancel']]);
    await run(() => {
      document.documentElement.dataset.motion = 'full';
      ui.emit('InputCounts', { keys: 2842, clicks: 726 });
      document.documentElement.dataset.motion = 'off';
    });
    assert.equal(await run(() => document.getAnimations().length), 0);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await run(() => {
      document.documentElement.dataset.motion = 'full';
      ui.emit('ToggleChat');
      chatHistory.click();
      ui.emit('PlayAction', 'snack', 0);
    });
    await shot('reduced-motion');
    assert.equal(await run(() => !document.getAnimations().length && !document.querySelector('.snack')), true);
    await run(() => {
      chatClose.click();
      for (let i = 0; i < 3; i++) {
        ui.emit('BuddyResonance', { yaw: 5 });
        ui.emit('PlayAction', 'happy', { companion: true, x: 20, y: 20 });
        ui.emit('Toast', '检查清理');
      }
    });
    assert.equal(await run(() => ui.timers.size), 3);
    await run(() => { ui.emit('Ambient', 'toggle', 'chime'); ui.state({ suspended: true }); });
    assert.equal(await run(() => ui.timers.size), 0);
    await run(() => ui.state({ suspended: false }));
    assert.equal(await run(() => ui.timers.size), 1);
    await run(() => { ui.emit('Toast', '退出'); dispatchEvent(new PageTransitionEvent('pagehide')); });
    assert.equal(await run(() => ui.timers.size), 0);
    assert.deepEqual(logs.filter(line => /^\[(exception|console.error)\]/.test(line)), []);
  }, { executablePath: edge, width: 422, height: 422 });
});
