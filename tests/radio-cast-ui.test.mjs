import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { buildSync } from 'esbuild';
import { listCharacters, listGames } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const source = file => readFileSync(new URL('../apps/desktop/src/' + file, import.meta.url), 'utf8');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
// Set RADIO_CAST_SHOTS_DIR to a temporary folder for manual review. Normal runs keep PNGs in memory.
const shots = process.env.RADIO_CAST_SHOTS_DIR;
const views = [
  ['qinglan', 1440, 900, 'qinglan', 'soft'],
  ['paper', 1440, 900, 'paper', 'soft'],
  ['low', 1440, 900, 'qinglan', 'low'],
  ['compact', 1024, 600, 'paper', 'soft'],
  ['narrow', 850, 660, 'qinglan', 'soft'],
];

test('radio and library keep the shell selectors, theme and accessible state contracts', () => {
  const html = source('settings.html');
  for (const file of ['coast-radio', 'cast-library']) {
    assert.ok(html.includes('./' + file + '.js') && html.includes('./' + file + '.css'));
    const css = source(file + '.css').replace(/["'\s]/g, '');
    for (const token of ['[data-theme=paper]', '[data-tone=low]', '[data-motion=off]',
      'prefers-reduced-motion:reduce', 'animation:none!important', 'transition:none!important',
      ':focus-visible', 'font-variant-numeric:tabular-nums', '-webkit-app-region:no-drag']) {
      assert.ok(css.includes(token), file + ' missing ' + token);
    }
  }
  for (const id of ['radio', 'tab-roster', 'libraryModes', 'rosterFilters', 'rosterSearch', 'charGrid', 'locateMain']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
});

test('the shared 22-track catalogue restores every index and uses the existing playback protocol', () => {
  const window = {}, prefs = new Map();
  runInNewContext(source('coast-radio.js'), { window, localStorage: { getItem: k => prefs.get(k) } });
  const radio = window.CoastRadio;
  const tracks = [{ id: 'dusk' }, { id: 'harbor' }, ...radio.added];
  assert.equal(new Set(tracks.map(t => t.id)).size, 22);
  for (const [i, track] of tracks.entries()) {
    prefs.set('omni-shore-song', track.id);
    assert.equal(radio.restore(tracks), i);
    assert.ok(radio.duration(i) > 0);
  }
  assert.equal(radio.advance(op => op, assert.fail), 'next');
  prefs.set('omni-shore-play-mode', 'one');
  assert.equal(radio.advance(assert.fail, () => 'replay'), 'replay');
  prefs.set('omni-shore-play-mode', 'shuffle');
  const seen = new Set([0]);
  let current = 0;
  for (let step = 1; step < tracks.length; step++) {
    radio.advance((op, i) => {
      assert.equal(op, 'select');
      assert.ok(tracks[i] && !seen.has(i));
      seen.add(i);
      current = i;
    }, assert.fail, current);
  }
  assert.equal(seen.size, tracks.length);
});

test('the shipped dial shares a clock for start, drag, interrupted braking and reduced motion', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  const frames = new Map(), listeners = [], prefs = new Map(), gains = [], states = [], channels = [];
  let serial = 0, element, clock, nodes = 0;
  const media = Object.assign(new EventTarget(), { matches: false });
  class Audio extends EventTarget {
    paused = true;
    playbackRate = 1;
    #volume = 1;
    constructor() { super(); element = this; nodes++; }
    get volume() { return this.#volume; }
    set volume(value) { this.#volume = value; }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  const context = {
    state: 'running', get currentTime() { return Date.now() / 1000; },
    createGain: () => ({ context, connect() {}, gain: { setTargetAtTime(...args) { gains.push(args); } } }),
    createMediaElementSource(audio) { assert.equal(audio, element); clock = this; return { connect() {} }; },
  };
  class Channel {
    constructor() { channels.push(this); }
    postMessage(data) { for (const item of channels) if (item !== this) item.onmessage({ data }); }
    close() {}
  }
  const document = { documentElement: { dataset: {} }, querySelectorAll: () => [], getElementById: () => null,
    currentScript: { src: 'file:///desktop/vendor/dial.js' } };
  const window = {
    Audio, HTMLMediaElement: Audio, BroadcastChannel: Channel, document, URL,
    addEventListener() {}, matchMedia: () => media, MutationObserver: class { observe() {} },
    createVoicePlayer: o => o, petAPI: { onMusic: cb => listeners.push(cb), reportMusic: s => states.push(s) },
    localStorage: { getItem: k => prefs.get(k) ?? null, setItem: (k, v) => prefs.set(k, v) },
    setTimeout, clearTimeout, setInterval, clearInterval, performance: { now: () => Date.now(), timeOrigin: 0 },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; }, cancelAnimationFrame: id => frames.delete(id),
  };
  window.window = window;
  const createVoice = window.createVoicePlayer;
  runInNewContext(source('coast-radio.js'), window);
  runInNewContext(readFileSync(new URL('../assets/desktop/dial.js', import.meta.url), 'utf8'), window);
  window.createVoicePlayer({ context: () => context });
  assert.equal(window.createVoicePlayer, createVoice);
  const control = { BroadcastChannel: Channel, settingsAPI: {}, addEventListener() {} };
  runInNewContext(source('coast-radio.js'), { window: control });
  const { drive } = control.CoastRadio.vinyl;
  const send = async (op, n) => { for (const cb of listeners) cb(op, n); await Promise.resolve(); };
  const tick = ms => {
    t.mock.timers.tick(ms);
    for (const [id, fn] of [...frames]) if (frames.delete(id)) fn(Date.now());
  };
  await send('status');
  assert.equal(window.Audio, Audio, 'the very next Audio must be native');
  assert.equal(clock, undefined, 'status alone must not start an audio graph');
  await send('toggle');
  assert.equal(clock, context);
  assert.equal(element.preservesPitch, false);
  assert.equal(element.playbackRate, .94);
  assert.deepEqual(gains.at(-1), [.38, 0, .15]);
  tick(225);
  assert.ok(element.playbackRate > .97 && element.playbackRate < 1);
  tick(225);
  assert.equal(element.playbackRate, 1);
  assert.equal(frames.size, 0);
  for (const [omega, rate] of [[.37, .5], [.925, 1.25], [30, 1.5], [-4, .5], [null, 1]]) {
    drive(omega);
    assert.equal(element.playbackRate, rate);
  }
  await send('toggle');
  assert.deepEqual(gains.at(-1), [0, .45, .12]);
  assert.equal(states.at(-1).playing, false);
  tick(450);
  assert.ok(!element.paused && element.playbackRate < .925 && element.playbackRate > .85);
  tick(450);
  assert.equal(element.playbackRate, .85);
  assert.ok(element.paused && !frames.size);
  await send('toggle');
  tick(100);
  await send('toggle');
  tick(170);
  await send('toggle');
  tick(950);
  assert.ok(!element.paused && states.at(-1).playing && element.playbackRate === 1);
  await send('volume', 61);
  tick(60);
  assert.equal(prefs.get('omni-shore-volume'), '61');
  document.documentElement.dataset.motion = 'off';
  await send('toggle');
  tick(300);
  assert.equal(element.playbackRate, 1);
  assert.ok(!element.paused && !frames.size);
  tick(600);
  delete document.documentElement.dataset.motion;
  media.matches = true;
  await send('toggle');
  drive(5);
  assert.equal(element.playbackRate, 1);
  assert.equal(gains.at(-1)[0], .61);
  assert.equal(gains.at(-1)[2], .15);
  assert.equal(nodes, 1);
});

// Run the real renderer and event bindings without booting the Electron app or reading a user profile.
function rosterRenderer() {
  const js = source('settings.js');
  function between(start, end) {
    const from = js.indexOf(start), to = js.indexOf(end, from);
    assert.ok(from >= 0 && to > from, 'missing roster binding ' + start);
    return js.slice(from, to);
  }
  return `function (snap, update) {
    const $ = id => document.getElementById(id), api = window.settingsAPI, K = window.ShoreKinetics;
    const pad = n => String(n).padStart(2, '0'), library = window.ShoreLibrary;
    const activeRoute = 'roster';
    ${between('const GAME_SHORT =', 'function projectNoteLocal')}
    ${between('const faces =', 'function setTabStop(')}
    ${between('let rosterKey;', 'function stopTideCanvasLoop')}
    ${between("const rosterTab = $('tab-roster')", "$('btnImportPack').onclick")}
    return renderRoster;
  }`;
}

// Build only the tape controller in memory, as stageCompanions does. This
// fixture must be independent of vendor/ while desktop-app.test stages it.
function tapeController() {
  return buildSync({
    stdin: {
      contents: 'export { installShelf } from "./shelf.js"; export { createInstruments } from "./instruments.js";',
      resolveDir: fileURLToPath(new URL('../assets/atlas/', import.meta.url)),
    },
    format: 'iife', globalName: 'ShoreLife', write: false, bundle: true, minify: true,
    loader: { '.css': 'text', '.wav': 'binary' },
  }).outputFiles[0].text;
}

async function fixture(snap, makeRoster) {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const load = file => new Promise((resolve, reject) => {
    const css = file.endsWith('.css'), node = document.createElement(css ? 'link' : 'script');
    if (css) { node.rel = 'stylesheet'; node.href = file; }
    else node.src = file;
    node.onload = resolve;
    node.onerror = () => reject(Error('fixture dependency ' + file));
    document.head.append(node);
  });
  for (const file of ['kinetics', 'flip', 'desktop', 'qinglan']) await load('/assets/shore/' + file + '.css');
  const calls = [], changes = [], routes = [];
  const portrait = id => '/tools/character-pipeline/work/' + id + '/flat.png';
  let publish;
  const api = window.settingsAPI = {
    getPortrait: async id => portrait(id),
    music(op, value) { if (op !== 'status') calls.push(value == null ? [op] : [op, value]); },
    onMusic(listener) { publish = listener; },
  };
  await load('./coast-radio.js');
  await load('/assets/desktop/atlas.js');
  await load('./coastline.js');
  await load('./cast-library.js');
  await load('./tide-objects.js');
  await load('./shore-craft.js');
  const { mountPlayer, tracks } = await import('/assets/shore/player.js');
  tracks.push(...CoastRadio.added);
  mountPlayer($('#radio'), '/apps/android/', Shore.icon);
  $$('.song i').forEach((cover, i) => {
    if (tracks[i].cover.startsWith('..')) cover.style.backgroundImage = 'url(./landscapes/' + tracks[i].cover.split('/').pop() + ')';
  });
  TideObjects.install({ snapshot: () => snap, getPortrait: c => api.getPortrait(c.id) });
  const state = { index: 0, playing: true, dance: true, volume: 38, duration: 111.06, elapsed: 43 };
  function music(patch) { Object.assign(state, patch); publish({ ...state }); }
  music({});
  const app = $('.app'), root = document.documentElement;
  root.dataset.motion = 'off';
  root.dataset.planet = 'off';
  $('.coastBrand').innerHTML = '<img src="/assets/shore/logo.svg" alt="黑海岸终端">';
  $('#mainFace').src = portrait(snap.current.character);
  $('#mainPetName').textContent = snap.characters[0].name;
  $('#localWatch').textContent = '17:42';
  $('#crumbName').textContent = '角色库';
  $('#vista').style.backgroundImage = 'url(./landscapes/coast.png)';
  $('#mainNav .active').classList.remove('active');
  const nav = $('#mainNav [data-tab=roster]');
  nav.classList.add('active');
  function mark() {
    const marker = $('#v38DockVernier');
    marker.style.height = nav.offsetHeight + 'px';
    marker.style.transform = 'translate3d(0,' + nav.offsetTop + 'px,0)';
  }

  const host = document.createElement('div');
  host.id = 'omni-atlas';
  host.hidden = true;
  host.setAttribute('desktop', '');
  document.body.append(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const read = async path => (await fetch('/assets/' + path)).text();
  shadow.innerHTML = await read('atlas/view.html');
  const styles = document.createElement('style');
  const sheets = await Promise.all(['atlas/instruments', 'atlas/shell', 'atlas/tides', 'atlas/shelf',
    'atlas/responsive', 'shore/atlas', 'shore/jewels', 'atlas/cassette', 'atlas/machine', 'shore/atlas-v37']
    .map(name => read(name + '.css')));
  sheets[0] = sheets[0].replace(':root', ':host').replace('body {', ':host {');
  styles.textContent = sheets.join('\n');
  shadow.prepend(styles);
  shadow.querySelector('.main').dataset.page = 'shelf';
  shadow.querySelector('.tab.active').classList.remove('active');
  shadow.getElementById('tab-shelf').classList.add('active');
  function update(patch) { changes.push(patch); return true; }
  const render = makeRoster(snap, update);
  const desktop = window.OmniAtlas = {
    page: '', snapshot: snap, selected: snap.current.character, scenes: '/apps/android/scenes/',
    preview(id) { this.selected = id; window.dispatchEvent(new Event('pet-preview')); },
    update, openPage,
  };
  function openPage(page) {
    routes.push(page);
    const deck = page === 'shelf';
    desktop.page = deck ? 'shelf' : '';
    app.classList.toggle('atlas-on', deck);
    app.dataset.active = page;
    for (const tab of $$('#pages > .tab')) tab.classList.toggle('active', tab.id === 'tab-' + page);
    host.hidden = !deck;
    root.classList.toggle('atlas-visible', deck);
    if (!deck) {
      $('#rosterSearch').value = ShoreLibrary.query;
      render();
      ShoreLibrary.restore();
    }
    window.dispatchEvent(new Event('pet-page'));
    mark();
  }
  window.__BS_CONTROL__ = { getSnapshot: () => snap, openPage };
  ShoreLife.installShelf({ root: shadow, desktop, settingsAPI: api, instruments: ShoreLife.createInstruments(shadow) });
  const link = shadow.querySelector('link[href$="cast-library.css"]');
  if (!link.sheet) await new Promise((resolve, reject) => { link.onload = resolve; link.onerror = reject; });
  function theme(theme, tone, motion = 'off') {
    for (const el of [root, host]) Object.assign(el.dataset, { theme, tone, motion });
    $('#btnQuickTone').textContent = theme === 'paper' ? '纸面' : tone === 'low' ? '低亮' : '柔光';
    window.dispatchEvent(new Event('v37-prefs'));
    mark();
  }
  const ready = async () => {
    await frames();
    const images = host.hidden ? $$('#charGrid img') : [...shadow.querySelectorAll('.volume:not([inert]) .porthole img')];
    await Promise.all(images.filter(img => {
      const r = img.getBoundingClientRect();
      return r.height && r.top < innerHeight && r.bottom > 0;
    }).map(img => img.decode()));
    await document.fonts.ready;
    await frames();
  };
  window.ui = { $, $$, calls, changes, routes, music, shadow, root, snap, openPage, frames, theme, ready };
  theme('qinglan', 'soft');
  openPage('roster');
  await ready();
}

async function loadFixture(page) {
  await page.send('Emulation.setScriptExecutionDisabled', { value: true });
  await page.navigate('/apps/desktop/src/settings.html');
  await page.send('Emulation.setScriptExecutionDisabled', { value: false });
  const games = listGames().map(({ id, nameZh }) => ({ id, nameZh }));
  const characters = listCharacters().map(({ id, nameZh: name, nameEn, gameId }) => ({
    id, name, nameEn, gameId, gameName: games.find(g => g.id === gameId).nameZh, builtin: true,
  }));
  const snap = { characters, games, current: { character: characters[0].id, buddyCharacter: characters[3].id, buddyEnabled: true } };
  await page.evaluate(tapeController());
  await page.evaluate('(' + fixture + ')(' + JSON.stringify(snap) + ',' + rosterRenderer() + ')');
}

test('Edge routes keyboard, drag and tape actions through the existing controls', async () => {
  await withHeadlessPage(async page => {
    const { evaluate, send, logs } = page;
    const key = async (key, vk, modifiers = 0) => {
      for (const type of ['keyDown', 'keyUp']) {
        await send('Input.dispatchKeyEvent', {
          type, key, code: key === ' ' ? 'Space' : key === 'f' ? 'KeyF' : key, windowsVirtualKeyCode: vk, modifiers,
          text: key === 'Enter' && type === 'keyDown' ? '\r' : '',
        });
      }
    };
    const calls = () => evaluate('ui.calls.splice(0)');
    const motion = value => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
    await motion('no-preference');
    await loadFixture(page);
    await evaluate('ui.$(".recordLabel").click();ui.frames()');
    assert.ok(await evaluate('document.activeElement.matches(".to-play")'));
    await key(' ', 32);
    await key('ArrowLeft', 37);
    await key('ArrowRight', 39);
    assert.deepEqual(await calls(), [['toggle'], ['select', 21], ['next']]);
    await key('f', 70, 2);
    await send('Input.insertText', { text: 'aurora' });
    await key('ArrowLeft', 37);
    assert.deepEqual(await evaluate('ui.$$(".song:not([hidden])").map(b => b.dataset.song)'), ['21']);
    await key('ArrowDown', 40);
    await key('Enter', 13);
    assert.deepEqual(await calls(), [['select', 21]]);
    await evaluate('ui.music({index:21});ui.frames()');
    assert.equal(await evaluate('ui.$(".coast-count").textContent'), '22 / 22');
    await key('f', 70, 2);
    await key('Escape', 27);
    assert.ok(await evaluate('ui.$(".to-radio").open && !ui.$(".coast-search").value'));

    // Drag the waveform itself, then the volume control. Seeking commits on release.
    for (const selector of ['.timeline input', '.trackGain input']) {
      const { x, y, width } = await evaluate('ui.$("' + selector + '").getBoundingClientRect().toJSON()');
      for (const [type, amount] of [['mousePressed', .25], ['mouseMoved', .72], ['mouseReleased', .72]]) {
        await send('Input.dispatchMouseEvent', {
          type, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
          x: x + width * amount, y: y + 12,
        });
        if (selector === '.timeline input' && type === 'mouseMoved') assert.deepEqual(await calls(), []);
      }
    }
    const [[seek, fraction], ...volume] = await calls();
    assert.ok(seek === 'seek' && Math.abs(fraction - .72) < .03);
    assert.ok(volume.length && volume.every(([op]) => op === 'volume'));
    const level = volume.at(-1)[1];
    assert.equal(await evaluate('ui.$(".trackGain output").textContent'), level + '%');
    await key('ArrowLeft', 37);
    assert.deepEqual(await calls(), [['volume', level - 1]]);

    const moving = () => evaluate('(' + (async () => {
      const plate = ui.$('.to-print'), start = plate.style.transform;
      await ui.frames();
      return [start !== plate.style.transform, ui.$('.to-eq').getAnimations({ subtree: true }).length > 0,
        !ui.$('.to-motor').disabled];
    }) + ')()');
    await evaluate('ui.theme("qinglan","soft","full");ui.frames()');
    assert.deepEqual(await moving(), [true, false, true]);
    assert.deepEqual(await evaluate(`(() => {
      const eq = ui.$('.to-eq'), head = getComputedStyle(eq, '::after');
      const icon = getComputedStyle(ui.$('.to-radio .coast-icon path'));
      return [head.width, head.backgroundColor !== 'rgba(0, 0, 0, 0)',
        Math.abs(parseFloat(head.left) / eq.clientWidth - parseFloat(eq.style.getPropertyValue('--played')) / 100) < .01,
        getComputedStyle(ui.$('.to-studio > small'), '::before').borderTopWidth, icon.strokeWidth, icon.vectorEffect];
    })()`), ['2px', true, true, '1px', '1.5px', 'non-scaling-stroke']);
    await evaluate('ui.theme("qinglan","soft","off");ui.frames()');
    assert.deepEqual(await moving(), [false, false, false]);
    await evaluate('ui.theme("qinglan","soft","full");ui.frames()');
    await motion('reduce');
    await evaluate('ui.frames()');
    assert.deepEqual(await moving(), [false, false, false]);
    await key('Escape', 27);
    assert.equal(await evaluate('ui.$(".to-radio").open'), false);
    assert.deepEqual(await calls(), []);

    await evaluate('ui.theme("qinglan","soft");ui.$("#rosterSearch").focus()');
    await key('ArrowDown', 40);
    await key('ArrowRight', 39);
    assert.ok(await evaluate('document.activeElement === ui.$$(".shore-preview")[1] && getComputedStyle(document.activeElement).outlineStyle === "solid"'));
    await key('End', 35);
    await evaluate('ui.ready()');
    assert.ok(await evaluate('document.activeElement === ui.$$(".shore-preview").at(-1) && document.activeElement.querySelector("img").naturalWidth'));
    await key('Tab', 9); // favorite
    await key('Tab', 9); // tape
    await key('Enter', 13);
    await evaluate('ui.ready()');
    assert.equal(await evaluate('ui.shadow.querySelectorAll(".volume").length'), 43);
    assert.ok(await evaluate('ui.shadow.activeElement?.dataset.id === ui.snap.characters.at(-1).id'));
    await evaluate('ui.shadow.getElementById("gridMode").click();ui.ready()');
    assert.equal(await evaluate('ui.shadow.getElementById("gridMode").ariaPressed'), 'true');
    await evaluate('ui.shadow.querySelector("[data-view=grid]").click();ui.ready()');
    assert.ok(await evaluate('document.activeElement === ui.$$(".tape-link").at(-1)'));
    assert.deepEqual(await evaluate('ui.changes'), []);

    await evaluate('ui.$("[data-code=FLT-WUWA]").click();ui.$("#rosterSearch").focus()');
    await send('Input.insertText', { text: '鸣潮 shorekeeper' });
    await evaluate('ui.ready()');
    assert.equal(await evaluate('ui.$(".library-hits").textContent'), '1 位');
    await evaluate('ui.$(".cast-pin").click();ui.$("[data-code=FLT-STAR]").click();ui.ready()');
    assert.deepEqual(await evaluate('ui.$$(".char-card").map(b => b.dataset.charId)'), ['shorekeeper']);
    await evaluate('ui.$("#rosterSearch").focus()');
    await send('Input.insertText', { text: 'xxx' });
    await evaluate('ui.$(".roster-empty button").click();ui.ready()');
    assert.equal(await evaluate('ui.$$(".char-card").length'), 43);
    await evaluate('ui.$(".char-card:nth-child(2) [data-code=SET-MAIN]").click();ui.$(".buddy-active [data-code=SET-BUDDY]").click()');
    assert.deepEqual(await evaluate('ui.changes'), [{ character: 'aemeath' }, { buddyEnabled: false }]);
    assert.deepEqual(logs.filter(s => s.startsWith('[exception]')), []);
  }, { executablePath: edge, width: 1440, height: 900 });
});

function inspect(area) {
  const scope = area === 'tapes' ? ui.shadow : document;
  const $ = sel => scope.querySelector(sel);
  const errors = [];
  function check(ok, reason) { if (!ok) errors.push(reason); }
  function fit(sel) {
    const el = $(sel), r = el.getBoundingClientRect();
    check(r.width && r.height && r.x >= -1 && r.y >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, sel + ' outside window');
    check(el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
      sel + ' overflow ' + (el.scrollWidth - el.clientWidth) + 'x' + (el.scrollHeight - el.clientHeight));
  }
  function luminance(color) {
    const [r, g, b] = color.match(/[\d.]+/g).slice(0, 3).map(n => n / 255)
      .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  function contrast(text, surface, pseudo) {
    const fg = luminance(getComputedStyle($(text), pseudo).color);
    const bg = getComputedStyle($(surface)).backgroundColor;
    check(!bg.startsWith('rgba'), surface + ' needs a solid background for contrast check');
    const l = luminance(bg), ratio = (Math.max(fg, l) + .05) / (Math.min(fg, l) + .05);
    check(ratio >= 4.5, text + ' contrast ' + ratio.toFixed(2) + ' against ' + surface);
  }
  function numbers(...selectors) {
    for (const sel of selectors) check(getComputedStyle($(sel)).fontVariantNumeric === 'tabular-nums', sel + ' proportional numerals');
  }
  if (area === 'radio') {
    for (const sel of ['.to-radio', '.to-turntable', '.to-studio', '.to-drive', '.coast-now', '.coast-filter', '.trackGain', '.to-mix']) fit(sel);
    const plate = $('.to-vinyl').getBoundingClientRect();
    check(Math.abs(plate.width - plate.height) < 1 && plate.width > 200, 'vinyl size ' + plate.width + 'x' + plate.height);
    check(plate.bottom < $('.coast-caption').getBoundingClientRect().top, 'vinyl covers caption');
    check($('.coast-songs').clientHeight >= $('.song').clientHeight * 3, 'queue too short');
    check(ui.$$('.coast-songs .song').length === 22, 'missing tracks');
    for (const sel of ['.coast-count', '.coast-bpm', '.coast-time', '.trackGain output', '.timeline output', '.coast-now strong']) contrast(sel, '.to-radio');
    contrast('.to-drive span', '.to-turntable');
    contrast('.coast-search', '.coast-filter', '::placeholder');
    contrast('.song[aria-pressed=true] small', '.song[aria-pressed=true]');
    contrast('.to-play', '.to-play');
    numbers('.coast-count', '.coast-bpm', '.coast-time', '.coast-num', '.coast-hits', '.trackGain output', '.timeline output');
  } else if (area === 'roster') {
    for (const sel of ['#tab-roster .phead', '#rosterFilters', '#libraryModes', '.library-search', '#btnOpenWorkshop']) fit(sel);
    const grid = $('#charGrid'), cards = [...grid.children];
    check(cards.length === 43 && cards.every((c, i) => c.dataset.charId === ui.snap.characters[i].id), 'roster binding');
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    check(columns >= (innerWidth >= 1400 ? 5 : innerWidth >= 1000 ? 4 : 3), columns + ' columns');
    check($('#tab-roster').scrollWidth <= $('#tab-roster').clientWidth + 1, 'roster horizontal scroll');
    check(grid.scrollWidth <= grid.clientWidth + 1, 'grid horizontal scroll');
    for (const card of cards) {
      const image = card.querySelector('img');
      check(image.loading === 'lazy' && image.decoding === 'async', card.dataset.charId + ' loading');
      const r = card.getBoundingClientRect();
      for (const item of card.querySelectorAll('.tag,.nm b,.tape-link,.char-card-actions button')) {
        const b = item.getBoundingClientRect();
        check(b.left >= r.left && b.right <= r.right && b.bottom <= r.bottom && item.scrollWidth <= item.clientWidth + 1 && item.scrollHeight <= item.clientHeight + 1,
          card.dataset.charId + ' clipped ' + item.textContent);
      }
      check(card.querySelector('.nm b').getBoundingClientRect().right < card.querySelector('.tape-link').getBoundingClientRect().left, 'name touches tape');
      check(image.getBoundingClientRect().bottom <= card.querySelector('.nm').getBoundingClientRect().top + 1, 'portrait overlaps name');
    }
    const active = '.main-active [data-code="SET-MAIN"]';
    contrast(active, active);
    contrast('.char-card .tag', '.char-card');
    contrast('.char-card .nm b', '.char-card');
    contrast('#rosterSearch', '.library-search', '::placeholder');
    contrast('.filter-pill.active small', '.filter-pill.active');
    contrast('#rosterCountChip', '#tab-roster');
    contrast('#btnOpenWorkshop', '#btnOpenWorkshop');
    contrast('#locateMain', '#locateMain');
    numbers('#rosterCountChip', '.filter-pill small');
  } else {
    for (const sel of ['#tab-shelf', '.library-head', '.shelf-tools', '.shelf-foot', '#bookLocation', '#bookPosition', '#useVolume', '#gridMode']) fit(sel);
    contrast('#bookLocation', '.shelf-foot');
    contrast('#bookName', '.shelf-foot');
    check(Math.abs($('#tab-shelf').getBoundingClientRect().top - ui.$('header.top').getBoundingClientRect().bottom) <= 1, 'gap above deck');
    contrast('#findRole', '.lookup', '::placeholder');
    contrast('#useVolume', '#useVolume');
    numbers('#volumes', '#bookPosition');
  }
  return errors;
}

test('Edge paints the native radio, all 43 cards and the tape switch in three themes and compact windows', async () => {
  await withHeadlessPage(async page => {
    const { evaluate, setViewport, screenshot, logs } = page;
    await loadFixture(page);
    const errors = [];
    if (shots) mkdirSync(shots, { recursive: true });
    for (const [name, width, height, theme, tone] of views) {
      await setViewport(width, height);
      await evaluate(`ui.theme('${theme}','${tone}');ui.ready()`);
      for (const [area, setup] of [
        ['roster', 'ui.$("#tab-roster").scrollTop = 0'],
        ['radio', 'ui.$(".recordLabel").click()'],
        ['tapes', 'ui.$(".to-radio").close();ui.$(".tape-link").click()'],
      ]) {
        await evaluate(setup + ';ui.ready()');
        const problems = await evaluate('(' + inspect + ')("' + area + '")');
        errors.push(...problems.map(problem => name + '/' + area + ' ' + problem));
        const image = await screenshot();
        assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [width, height]);
        if (shots) writeFileSync(join(shots, name + '-' + area + '.png'), image);
      }
      await evaluate('ui.openPage("roster");ui.ready()');
    }
    assert.deepEqual([...errors, ...logs.filter(s => s.startsWith('[exception]'))], []);
  }, { executablePath: edge, width: 1440, height: 900 });
});
