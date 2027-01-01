import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { listCharacters, listGames } from '@omni-bot-pet/roster';
import { gardenAction } from '../assets/atlas/farm.cjs';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const desktop = path => new URL('../apps/desktop/' + path, import.meta.url);
const read = path => readFileSync(desktop(path), 'utf8');
const html = read('src/settings.html'), js = read('src/settings.js');
const rail = ['home', 'games', 'roster', 'map', 'garden', 'tools', 'haven', 'community', 'appearance'];
const extras = ['accounts', 'videos', 'github'];
const atlas = ['map', 'garden', 'shelf', 'model', 'archive'];
const themes = {
  qinglan: ['qinglan', 'soft', '柔光', '#f4f9fc'],
  paper: ['paper', 'soft', '纸面', '#faf9f5'],
  low: ['qinglan', 'low', '低亮', '#202225'],
};
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(name => join(process.env[name] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);

test('the settings entry keeps its CSP, local resources and safe DOM rendering', () => {
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML/i);
  const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/g);
  assert.deepEqual(policy, [
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; frame-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; connect-src \'self\' blob:;"',
  ]);
  assert.doesNotMatch(html, /<script(?!\s+src=)|\son[a-z]+\s*=/i);
  for (const source of [html, js]) {
    assert.doesNotMatch(source, /(?:\b(?:src|href|srcset)\s*=\s*|url\(\s*|@import\s+|fetch\(\s*)["'\x60]?(?:(?:https?:)?\/\/|javascript:)/i);
  }
  const resources = [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g)].map(m => m[1]);
  assert.ok(resources.every(path => /^(?:\.\.?\/|#)/.test(path)));
  const scripts = ['../vendor/atlas.js', './motion.js', './companion.js', './settings.js', './shore-craft.js', './game-library.js'];
  assert.deepEqual(resources.filter(path => scripts.includes(path)), scripts);
});

test('an opening waits for a gesture and releases its UI voice without closing the shared clock', async () => {
  await withHeadlessPage(async ({ navigate, evaluate, send, logs }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await evaluate(`{
      document.body.replaceChildren();
      const add = (tag, id) => {
        const el = document.createElement(tag);
        el.id = id;
        document.body.append(el);
        return el;
      };
      add('div', 'openingMusic');
      add('template', 'openingSoundToggle').content.append(document.createElement('button'));
      add('div', 'v37-opening').append(document.createElement('button'));
      localStorage.setItem('shore-opening-music', 'normal');
      window.counts = { loads: 0, clocks: 0, ui: 0, closed: 0, suspended: 0 };
      window.settingsAPI = { onMusic() {}, async openingTrack() { counts.loads++; return new ArrayBuffer(4); } };
      window.AudioContext = class extends OfflineAudioContext {
        constructor() { super(1, 48000, 48000); counts.clocks++; }
        get state() { return 'running'; }
        decodeAudioData() { return this.createBuffer(1, 48000, 48000); }
        createGain() {
          const gain = super.createGain(), connect = gain.connect.bind(gain);
          gain.connect = node => { if (node === ShoreAudio.bus.ui) counts.ui++; return connect(node); };
          return gain;
        }
        async suspend() { counts.suspended++; }
        async close() { counts.closed++; }
      };
    }`);
    await evaluate(read('src/shore-audio.js'));
    await evaluate(read('src/opening-score.js'));
    await evaluate('ShoreOpeningScore.start({time:.1, duration:1, isPlaying:()=>true})');
    assert.deepEqual(await evaluate('[counts.loads, counts.clocks]'), [0, 0]);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x: 50, y: 100, button: 'left', clickCount: 1 });
    }
    const result = await evaluate(`(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      const clock = ShoreAudio.context;
      ShoreOpeningScore.stop();
      return [counts, !!clock && await ShoreAudio.resume() === clock];
    })()`);
    assert.deepEqual(result, [{ loads: 1, clocks: 1, ui: 1, closed: 0, suspended: 0 }, true]);
    assert.deepEqual(logs.filter(s => /^\[(exception|console\.error)\]/.test(s)), []);
  });
});

test('twenty preview clicks, a natural end and focus reversals stay continuous on the shared output', async () => {
  const start = js.indexOf('// Appearance actions — Audio preview');
  const end = js.indexOf('// Size slider + presets', start);
  assert.ok(start > 0 && end > start);
  assert.ok(html.indexOf('./shore-audio.js') > 0);
  for (const file of ['retention.js', 'opening-score.js', 'settings.js']) {
    assert.ok(html.indexOf('./shore-audio.js') < html.indexOf('./' + file));
  }
  // Render DC instead of a recording. Every adjacent-sample step is caused
  // by an envelope, including a manual stop during the 12 ms attack.
  async function measure(bindPreview) {
    const rate = 48000;
    let contexts = 0, starts = 0;
    Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: true } });
    window.AudioContext = class extends OfflineAudioContext {
      constructor() { super(1, rate * 2, rate); contexts++; }
      get state() { return 'running'; }
      decodeAudioData() {
        const buffer = this.createBuffer(1, rate * .18, rate);
        buffer.getChannelData(0).fill(1);
        return buffer;
      }
    };
    const button = bindPreview(() => { starts++; });
    const ac = ShoreAudio.getContext();
    const change = (time, fn) => ac.suspend(time).then(async () => { await fn(); await ac.resume(); });
    await button.onclick();
    const changes = [];
    for (let i = 1; i < 20; i++) changes.push(change(i * .008, () => button.onclick()));
    changes.push(change(.35, () => button.onclick()));
    const probe = ac.createConstantSource();
    probe.connect(ShoreAudio.bus.voice);
    probe.start(.7);
    for (const [t, type] of [[.9, 'blur'], [1.1, 'focus'], [1.19, 'blur'], [1.25, 'focus']]) {
      changes.push(change(t, () => window.dispatchEvent(new Event(type))));
    }
    const pcm = (await ac.startRendering()).getChannelData(0);
    await Promise.all(changes);
    let peak = 0, step = 0, where = 0;
    for (let i = 1; i < pcm.length; i++) {
      peak = Math.max(peak, Math.abs(pcm[i]));
      if (i >= .7 * rate && i < .85 * rate) continue; // unshaped reference source
      const edge = Math.abs(pcm[i] - pcm[i - 1]);
      if (edge > step) { step = edge; where = i / rate; }
    }
    const at = t => pcm[Math.round(rate * t)];
    return { contexts, starts, step, where, peak, during: at(.1), stopped: at(.3), natural: at(.45),
      end: at(.56), muted: at(1.003), restored: at(1.8) };
  }
  const bindPreview = `function (onStart) {
    const controls = Object.fromEntries(['hearSound', 'soundFile', 'resetSound', 'chooseSound'].map(id =>
      [id, {lastChild: {textContent: ''}}]));
    const $ = id => controls[id], snap = {current: {hasTouchSound: true}};
    const api = {previewSound: async () => new Uint8Array(4)}, home = {player: {send: onStart}};
    const showToast = text => { throw Error(text); };
    ${js.slice(start, end)}
    return controls.hearSound;
  }`;
  await withHeadlessPage(async ({ navigate, evaluate, logs }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await evaluate(read('src/shore-audio.js'));
    const r = await evaluate(`(${measure})(${bindPreview})`);
    assert.deepEqual([r.contexts, r.starts], [1, 11]);
    assert.ok(r.during > .1 && r.natural > .1 && r.restored > .1, JSON.stringify(r));
    assert.deepEqual([r.stopped, r.end, r.muted], [0, 0, 0]);
    assert.ok(r.step < .006 && r.peak <= 10 ** (-1 / 20), JSON.stringify(r));
    assert.deepEqual(logs.filter(s => /^\[(exception|console\.error)\]/.test(s)), []);
  });
});

test('landmarks, manual tabs, dialogs and notifications have stable names and targets', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(html, /<main\b[^>]+aria-label="控制中心"/);
  assert.match(html, /<nav id="mainNav"[^>]+aria-label="[^"]+">\s*<div role="tablist"[^>]+aria-orientation="vertical"/);
  const tabs = [...html.matchAll(/<button [^>]*data-tab="([^"]+)"[^>]*>/g)];
  assert.deepEqual(tabs.map(m => m[1]), rail);
  for (const [tag, id] of tabs) {
    for (const attr of ['role="tab"', 'id="nav-' + id + '"', 'aria-controls="tab-' + id + '"',
      'aria-selected="' + (id === 'home') + '"', 'tabindex="' + (id === 'home' ? 0 : -1) + '"']) {
      assert.ok(tag.includes(attr), id + ' missing ' + attr);
    }
    assert.match(html, new RegExp('id="tab-' + id + '"[^>]*role="tabpanel"[^>]*aria-labelledby="nav-' + id + '"'));
  }
  for (const id of ['toast', 'v38RewardToast', 'v38QrStatus', 'llmStatus']) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*role="status"[^>]*aria-live="polite"'));
  }
  for (const id of ['closeBtn', 'shClose', 'priorPet', 'nextPet', 'closeCommunityPicker', 'imPrev', 'imNext']) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*aria-label="[^"]+"'));
  }
});

// The real shell, packs and Atlas run in a disposable profile. Only the Electron
// bridge is replaced. The farm uses an empty save, and no account service is called.
function fixture() {
  const games = listGames().map(game => ({ ...game, name: game.nameZh }));
  const characters = listCharacters().map(c => ({
    id: c.id, gameId: c.gameId, name: c.nameZh, nameEn: c.nameEn, greet: c.greet,
    gameName: games.find(g => g.id === c.gameId).name, pack: c.packRelPath, packVersion: 1, builtin: true,
  }));
  const character = characters[0].id;
  const farm = Object.fromEntries(['read', 'studio'].map(op => [op, gardenAction(null, () => {}, op, null, null, Date.now(), character)]));
  const snapshot = {
    version: JSON.parse(read('package.json')).version, games, characters,
    storagePath: '本机测试目录', capabilities: { windows: true, perch: true, autostart: true },
    current: { character, buddyCharacter: characters[1].id, size: 240, maxFps: 60, catCoat: 'black', catSize: 100,
      bridgePort: 15777, sfxMute: true, llmConfig: { provider: 'openai', baseUrl: '', model: '' } },
    community: {
      notes: [], channels: ['official'], adapters: [{ id: 'miyoushe', nameZh: '米游社', supportedGames: ['genshin'] }],
      accounts: [{ accountId: 'test-1', adapterId: 'miyoushe', channel: 'official', alias: '测试账号' }],
    },
  };
  return { snapshot, farm };
}

function install({ snapshot, farm }) {
  const errors = [], calls = [], changes = [];
  performance.setResourceTimingBufferSize(2000);
  addEventListener('error', e => errors.push(e.message || e.target.src || e.target.href || 'resource error'), true);
  addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  addEventListener('securitypolicyviolation', e => errors.push('CSP ' + e.violatedDirective + ' ' + e.blockedURI));
  const profile = new URLSearchParams(location.search).get('profile');
  localStorage.setItem('omni-ui-theme', profile === 'paper' ? 'paper' : 'qinglan');
  localStorage.setItem('omni-ui-qinglan-tone', profile === 'low' ? 'low' : 'soft');
  for (const key of ['opening', 'motion', 'planet']) localStorage.setItem('omni-ui-' + key, 'off');
  const pack = async id => (await fetch('/' + snapshot.characters.find(c => c.id === id).pack)).json();
  const today = new Date().toLocaleDateString('sv-SE');
  const range = { total: { total: 0 }, proxy: {}, daily: [{ date: today }], harnesses: [], models: [] };
  const noop = () => {};
  window.settingsAPI = {
    getSnapshot: async () => snapshot, getModel: pack,
    getPortrait: async id => '/tools/character-pipeline/work/' + id + '/flat.png',
    garden: async op => farm[op] || farm.read,
    github: async () => ({ phase: 'idle' }), arcadeFiles: async () => null,
    tools: async () => ({ hotkey: 'Alt+Space' }),
    haven: async () => ({ day: today, tasks: [], notes: [], plans: {}, today: [], counts: { water: 0, stretch: 0, eyes: 0 },
      days: Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.now() - (6 - i) * 86400000).toLocaleDateString('sv-SE'), count: 0, focus: 0 })) }),
    tokenUsage: async () => ({ cache: {}, ranges: { today: range, '7d': range, '30d': range, all: range }, scannedAt: Date.now(), sources: [] }),
    report: async () => ({ enabled: false, rows: [], total: 0 }),
    accounts: async () => ({ ok: true, data: { revision: 1, focus: 'overview', current: {}, items: [],
      platforms: [{ id: 'codex', name: 'Codex', icon: 'terminal', hint: '网页版', methods: [{ id: 'web', type: 'web', label: '网页版' }] }] } }),
    video: async () => ({ ok: true, snapshot: { prefs: {}, runtime: {}, tasks: [] } }),
    update: async patch => { calls.push(['update', patch]); return { ok: true }; },
    communityAction: async (op, data) => {
      calls.push([op, data.accountId]);
      if (op === 'start-miyoushe-qr') return new Promise(resolve => { qa.answerQr = resolve; });
      return { ok: true, community: snapshot.community, savedToVault: true };
    },
    testLlm: async () => { throw Error('offline'); },
    onChanged: fn => changes.push(fn), onPage: fn => { qa.page = fn; },
    close: () => calls.push(['close']), music: noop, ambient: noop, onMusic: noop, onVisibility: noop,
    onRenderPause: noop, onAmbient: noop, onInputCounts: noop, onUpdateProgress: noop, onAccountChange: noop,
    onVideoChange: noop, onGardenChange: noop, onHaven: noop, onRetentionChanged: noop, onCursorPracticed: noop,
    watchCursorPractice: noop,
  };
  window.communityAPI = {
    onCalendarChanged: noop,
    calendar: async () => ({ ok: true, today, days: {}, config: { time: '09:00', mode: 'manual', notify: true },
      checkedStreak: 0, activeStreak: 0, accounts: snapshot.community.accounts.length }),
  };
  const q = selector => document.querySelector(selector);
  const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
  const until = async (check, label) => {
    const start = performance.now();
    while (!check()) {
      if (errors.length || performance.now() - start > 15000) throw Error(label + ': ' + errors.join(', '));
      await frame();
    }
    await frame();
  };
  window.qa = { q, frame, until, calls, errors, snapshot,
    refresh() { for (const fn of changes) fn(snapshot); },
    async click(selector) {
      const el = q(selector);
      if (!el?.getClientRects().length || el.disabled) throw Error('Unavailable control ' + selector);
      el.focus({ preventScroll: true });
      el.click();
      await frame();
    },
    prefs() {
      const { theme, tone, motion } = document.documentElement.dataset;
      return [theme, tone, motion, q('#btnQuickTone')?.textContent];
    },
  };
  requestAnimationFrame(function firstFrame() {
    const app = q('.app');
    if (app && getComputedStyle(app).visibility === 'visible') qa.first = qa.prefs();
    else requestAnimationFrame(firstFrame);
  });
}

async function inspect(id, [theme, tone, label, color], isAtlas, onRail) {
  const { q, frame, prefs } = qa;
  const root = document.documentElement;
  const problems = [];
  const check = (result, message) => { if (!result) problems.push(message); };
  const fades = [];
  const checkCalm = el => {
    const style = getComputedStyle(el);
    check(style.transitionProperty === 'opacity, color, background-color, border-color, outline-color' &&
      style.transitionDuration === '0.08s' && style.transitionTimingFunction === 'linear' &&
      style.transitionDelay === '0s' && style.animationName === 'none', el.id + ' missing motion-off contract');
    for (const animation of el.getAnimations()) {
      const allowed = animation instanceof CSSTransition &&
        /^(opacity|color|background-color|border-(top-|bottom-|left-|right-)?color|outline-color)$/.test(animation.transitionProperty) &&
        animation.effect.getTiming().easing === 'linear' && animation.effect.getComputedTiming().endTime <= 160;
      check(allowed, el.id + ' unexpected motion ' + (animation.transitionProperty || animation.constructor.name));
      if (allowed) fades.push(animation);
    }
  };
  const route = () => q('.app').dataset.active;
  const rect = el => el.getBoundingClientRect();
  const fit = el => {
    const r = rect(el);
    check(r.width > 0 && r.height > 0 && r.top >= -1 && r.left >= -1 &&
      r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, (el.id || el.className) + ' outside viewport');
    check(el.scrollWidth <= el.clientWidth + 1, (el.id || el.className) + ' horizontal overflow');
  };
  const expected = [theme, tone, 'off', label];
  const host = q('#omni-atlas');
  const tab = q('#nav-' + id);
  const panel = q('#tab-' + id);
  check(route() === id, 'route ' + route());
  check(String(prefs()) === String(expected), 'preferences ' + prefs());
  check(getComputedStyle(root).getPropertyValue('--shell-header').trim() === color, 'surface palette');
  check(root.scrollWidth <= innerWidth && root.scrollHeight <= innerHeight, 'document overflow');
  for (const selector of ['.app', 'aside.rail', '#mainNav', 'header.top', '#topTools', '#pages']) fit(q(selector));
  check(rect(q('aside.rail')).right <= rect(q('#pages')).left + 1, 'rail overlaps content');
  check(rect(q('.crumb')).right <= rect(q('#topTools')).left + 1, 'header overlap');
  check(rect(q('#mainNav')).bottom <= rect(q('#findAnything')).top + 1, 'rail covers search');
  const selected = [...document.querySelectorAll('#mainNav [aria-selected=true]')];
  check(selected.length === Number(onRail) && (!onRail || selected[0] === tab), 'selection');
  check(document.querySelectorAll('#mainNav [tabindex="0"]').length === 1, 'roving tab stop');
  if (onRail) {
    check(tab.tabIndex === 0 && tab.getAttribute('aria-current') === 'page', 'current tab');
    checkCalm(tab);
    check(tab.getAttribute('aria-controls') === panel.id && panel.getAttribute('aria-labelledby') === tab.id, 'tab relation');
    check(!panel.hidden && panel.classList.contains('active'), 'inactive tab panel');
  }
  const visible = [...q('#pages').children].filter(el => el.matches('.tab, .atlas-panel') && el.getClientRects().length);
  check(visible.length === Number(!!panel) && (!panel || visible[0] === panel), 'stale page still visible');
  if (isAtlas) {
    await qa.until(() => host?.shadowRoot?.querySelector('#tab-' + id + '.active'), 'Atlas ' + id);
    const view = host.shadowRoot.querySelector('#tab-' + id);
    fit(host);
    fit(view);
    check(host.dataset.theme === theme && host.dataset.tone === tone && host.dataset.motion === 'off', 'Atlas palette');
    if (onRail) check(panel.getAttribute('aria-owns') === host.id, 'Atlas ownership');
    check(view.querySelector('button, canvas, img') && view.clientWidth > innerWidth / 2, 'empty Atlas');
  } else {
    fit(panel);
    check(!host || host.hidden, 'Atlas obscures page');
    checkCalm(panel);
    const anchors = {
      home: '#partnerName svg', games: '#glCards .gl-card', roster: '#charGrid .char-card',
      tools: '#etSurface .et-item', haven: '#hvHello', community: '#ckDays button',
      appearance: '#sizeRange', accounts: '#ac-head h3', videos: '#vd-runtime button', github: '#ghCheck',
    };
    const el = q(anchors[id]);
    check(el?.getClientRects().length && rect(el).top < innerHeight && rect(el).bottom > 0, 'content not painted');
  }
  check(!document.activeElement.closest('[hidden], [inert]'), 'focus inside inactive content');
  await Promise.all(fades.map(a => a.finished));
  check(fades.every(a => a.playState === 'finished'), 'navigation fade did not settle');
  await frame();
  return problems;
}

async function keyboard({ send, evaluate }) {
  const run = fn => evaluate('(' + fn + ')()');
  const click = selector => evaluate('qa.click(' + JSON.stringify(selector) + ')');
  const key = async (key, code, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key, modifiers, windowsVirtualKeyCode: code,
        text: type === 'keyDown' && key === 'Enter' ? '\r' : undefined,
        code: key === ' ' ? 'Space' : key.length === 1 ? (/\d/.test(key) ? 'Digit' : 'Key') + key.toUpperCase() : key });
    }
    await evaluate('qa.frame()');
  };
  const focus = async id => assert.equal(await evaluate('document.activeElement.id'), id);
  const route = async id => assert.equal(await evaluate('qa.q(".app").dataset.active'), id);
  const esc = () => key('Escape', 27);
  await evaluate('qa.q("#nav-home").focus()');
  await key('ArrowUp', 38);
  await focus('nav-appearance');
  await route('home');
  await key('Home', 36);
  await focus('nav-home');
  await key('End', 35);
  await key('Enter', 13);
  await route('appearance');
  await key('ArrowDown', 40);
  await key(' ', 32);
  await route('home');
  await key('PageDown', 34, 2);
  await route('games');
  await focus('nav-games');
  await key('PageUp', 33, 2);
  await route('home');
  await key('k', 75, 2);
  assert.ok(await evaluate('document.activeElement.matches("#v37-cmd-wrap.open input")'));
  await esc();
  await focus('nav-home');
  await key('g', 71, 2);
  await focus('gameSearch');
  await key('4', 52);
  await route('games');
  await run(async () => { qa.page('map'); await qa.frame(); });
  await focus('omni-atlas');
  await run(async () => { qa.page('home'); await qa.frame(); });
  await focus('tab-home');
  await click('#nav-roster');
  await esc();
  await focus('nav-home');
  await click('#nav-roster');
  await key('f', 70, 2);
  await focus('rosterSearch');
  await send('Input.insertText', { text: '<未找到的角色>' });
  assert.ok(await evaluate('qa.q(".roster-empty[role=status]")?.textContent.includes("没有匹配")'));
  await esc();
  await route('roster');
  await focus('rosterSearch');
  await esc();
  await route('home');
  await focus('tab-home');

  await click('#showFile');
  await focus('shClose');
  await key('Tab', 9);
  await focus('shIslandBtn');
  await key('Tab', 9, 8);
  await focus('shClose');
  await esc();
  await focus('showFile');
  for (const [trigger, id, back] of [
    ['focusPet', 'Focus', 'focusPet'], ['btnAmbientPill', 'Focus', 'btnAmbientPill'],
    ['btnStreakPill', 'Contracts', 'shoreMore'], ['btnCrystalsPill', 'Codex', 'shoreMore'],
  ]) {
    if (back === 'shoreMore') await click('#shoreMore');
    await click('#' + trigger);
    assert.equal(await evaluate('document.activeElement.closest(".v38-drawer")?.id'), 'v38Drawer' + id);
    assert.equal(await evaluate('qa.q("#' + trigger + '").ariaExpanded'), 'true');
    await esc();
    await focus(back);
    assert.equal(await evaluate('qa.q("#' + trigger + '").ariaExpanded'), 'false');
  }
  await click('#shoreMore');
  await key('End', 35);
  await focus('cmdBtn');
  await esc();
  await focus('shoreMore');
  await key('4', 52);
  await route('community');
  await click('[aria-controls="v38ImportCredModal"]');
  await focus('v38ImportInput');
  await key('k', 75, 2);
  await focus('v38ImportInput');
  await click('#v38ImportConfirm');
  await focus('v38ImportInput');
  assert.equal(await evaluate('qa.q("#v38ImportInput").ariaInvalid'), 'true');
  await key('Tab', 9, 8);
  await focus('v38ImportClose');
  await key('Tab', 9, 8);
  await focus('v38ImportConfirm');
  await run(() => qa.refresh());
  await esc();
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-controls")'), 'v38ImportCredModal');
  await click('[aria-controls="v38QrModal"]');
  await focus('v38QrRefresh');
  await esc();
  await run(() => qa.answerQr({ ok: true, url: 'late', ticket: 'late' }));
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-controls")'), 'v38QrModal');
  await run(() => { qa.snapshot.community.accounts = []; qa.refresh(); });
  await click('#btnRunAllCheckin');
  assert.ok(await evaluate('document.activeElement.matches("#communityChoices button")'));
  await esc();
  await focus('btnRunAllCheckin');
  await click('#btnCalibNote');
  await focus('calibValue');
  assert.equal(await evaluate('qa.q("#calibValue").ariaInvalid'), 'true');
  await send('Input.insertText', { text: '100' });
  await evaluate('qa.q("#calibMax").value = "90"');
  await click('#btnCalibNote');
  await focus('calibMax');
  await click('#nav-appearance');
  await evaluate('qa.q("#bridgePort").value = "65536"');
  await click('#btnSaveBridge');
  await focus('bridgePort');
  assert.ok(await run(() => {
    const port = qa.q('#bridgePort');
    return port.ariaInvalid === 'true' && document.getElementById(port.getAttribute('aria-describedby')).textContent.includes('65535');
  }));
  await evaluate('qa.q("#bridgePort").select()');
  await send('Input.insertText', { text: '15600' });
  await key('Enter', 13);
  assert.equal(await evaluate('qa.q("#bridgePort").ariaInvalid'), null);
  assert.deepEqual(await evaluate('qa.calls'), [['start-miyoushe-qr', 'test-1'], ['update', { bridgePort: 15600 }]]);
  await click('#btnTestLlm');
  await focus('llmBase');
  await run(() => {
    for (const [id, value] of [['llmBase', 'https://example.test/v1'], ['llmModel', 'demo']]) {
      const field = qa.q('#' + id);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await click('#btnTestLlm');
  assert.match(await evaluate('qa.q("#llmStatus").textContent'), /连接失败/);
  await click('[data-ui-theme=paper]');
  assert.deepEqual(await evaluate('qa.prefs()'), ['paper', 'low', 'off', '纸面']);
  await click('#btnQuickTone');
  assert.deepEqual(await evaluate('qa.prefs()'), ['qinglan', 'soft', 'off', '柔光']);
  await click('[data-ui-tone=low]');
  await click('[data-ui-motion=reduced]');
  await click('[data-ui-motion=off]');
  assert.deepEqual(await evaluate('qa.prefs()'), ['qinglan', 'low', 'off', '低亮']);
  assert.ok(await run(() => ['theme', 'tone', 'motion'].every((key, i) => {
    const selected = document.querySelectorAll('[data-ui-' + key + '][aria-pressed=true]');
    return selected.length === 1 && selected[0].getAttribute('data-ui-' + key) === qa.prefs()[i];
  })));
}

test('Edge visits every control center page and checks keyboard focus in all three palettes', async () => {
  if (process.platform === 'win32') assert.ok(edge, 'Install Microsoft Edge for the Windows regression');
  const shots = process.env.SETTINGS_UX_SHOTS_DIR;
  if (shots) mkdirSync(shots, { recursive: true });
  await withHeadlessPage(async browser => {
    const { send, evaluate, navigate, setViewport, screenshot, logs } = browser;
    const run = (fn, ...args) => evaluate('(' + fn + ')(...' + JSON.stringify(args) + ')');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + install + ')(' + JSON.stringify(fixture()) + ')' });
    // desktop-app.test.mjs is the sole writer of vendor/ in the parallel test command.
    const deadline = Date.now() + 30000;
    while (!['app-icon.png', 'atlas.js', 'mobius-field.js', 'bot-avatar.js', 'glyphs.js', 'lettering.js'].every(
      file => existsSync(desktop('vendor/' + file)))) {
      assert.ok(Date.now() < deadline, 'Stage desktop resources before running this test on its own');
      await delay(50);
    }
    const failures = [];
    for (const [name, palette] of Object.entries(themes)) {
      await setViewport(1440, 900);
      await navigate('/apps/desktop/src/settings.html?profile=' + name);
      await run(async () => {
        await document.fonts.ready;
        await qa.until(() => qa.first && qa.q('#companion[rig]') && qa.q('#mainFace').naturalWidth &&
          qa.q('#partnerName svg') && qa.q('#quickCast img')?.naturalWidth, 'initial render');
      });
      assert.deepEqual(await evaluate('qa.first'), [palette[0], palette[1], 'off', palette[2]], name + ' first paint');
      if (name === 'qinglan') {
        const { nodes } = await send('Accessibility.getFullAXTree');
        const has = (role, name) => nodes.some(n => n.role?.value === role && n.name?.value === name);
        assert.ok(has('main', '控制中心') && has('navigation', '主要功能导航') && has('tablist', '控制中心页面'));
        assert.deepEqual(nodes.filter(n => n.role?.value === 'tab').map(n => n.name.value),
          ['陪伴', '游戏库', '角色库', '潮汐群岛', '岛上菜圃', '效率工具', '潮间小站', '社区签到', '外观与互动']);
        assert.ok(has('button', '黑海岸终端，回到陪伴主页'));
        assert.ok(has('tabpanel', '陪伴'));
      }
      for (const [width, height] of [[1440, 900], [850, 700]]) {
        await setViewport(width, height);
        for (const id of [...rail, ...extras, 'shelf', 'model', 'archive']) {
          const label = [name, width, id].join('-');
          if (rail.includes(id)) await evaluate('qa.click("#nav-' + id + '")');
          else if (extras.includes(id)) {
            await evaluate('qa.click("#shoreMore")');
            await evaluate('qa.click("[data-extra=' + id + ']")');
          } else await run(async route => { qa.page(route); await qa.frame(); }, id);
          const issues = await run(inspect, id, palette, atlas.includes(id), rail.includes(id));
          if (issues.length) failures.push([label, ...issues]);
          const png = await screenshot();
          assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], label);
          if (shots) writeFileSync(join(shots, label + '.png'), png);
        }
      }
      if (name === 'low') {
        await evaluate('qa.click("#nav-home")');
        await keyboard(browser);
      }
      const errors = await run(() => [...qa.errors, ...performance.getEntriesByType('resource')
        .filter(r => r.responseStatus >= 400 || (/^https?:/.test(r.name) && new URL(r.name).origin !== location.origin))
        .map(r => r.name)]);
      assert.deepEqual(errors, [], name);
    }
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.(error|assert))\]/.test(line)), []);
    assert.deepEqual(failures, []);
  }, { executablePath: edge, width: 1440, height: 900 });
});
