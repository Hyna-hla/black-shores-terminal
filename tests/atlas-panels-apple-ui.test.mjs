import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { listCharacters } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';
import { actorBundle } from '../tools/lib/stage-atlas.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(join(repo, file), 'utf8');
const atlas = file => read('assets/atlas/' + file);
const desktop = file => read('apps/desktop/src/' + file);
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
const sizes = [[850, 620], [1024, 720], [1440, 900]];
const themes = ['porcelain', 'paper', 'low'];
const panels = ['instruments', 'archive', 'tides', 'studio', 'pet', 'arcade'];

test('panel sources use local assets, accessible controls and both motion preferences', () => {
  const base = atlas('instruments.css');
  for (const name of panels) {
    const css = atlas(name + '.css');
    const js = name === 'pet' ? '' : atlas(name + '.js');
    // createElementNS needs the SVG namespace. It never loads this URI.
    const source = (css + js).replaceAll(/createElementNS\(\s*['"]http:\/\/www\.w3\.org\/2000\/svg['"]/g, 'createElementNS(svgNS');
    assert.doesNotMatch(source, /(?:https?|ftp|wss?):\/\/|@import\b|(?:src|href)\s*=\s*['"]\/\/|\b(?:fetch|WebSocket|XMLHttpRequest)\s*\(/i, name);
    for (const [, url] of source.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) assert.match(url, /^#[\w-]+$/, name);
    for (const [, file] of js.matchAll(/\bfrom\s*['"]([^'"]+)/g)) assert.match(file, /^\.\.?\//, file);
    assert.match(css, /prefers-reduced-motion:\s*reduce/, name);
    assert.match(css, /data-motion=['"]?off/, name);
    assert.match(css, /tabular-nums/, name);
  }
  for (const scope of ['#tab-map', '#tab-model', '#tab-archive', '#islePlay']) {
    assert.ok(base.split('{').some(rule => rule.includes(scope) && rule.includes(':focus-visible')), scope);
  }
  assert.match(atlas('pet.css'), /:focus-visible/);
  assert.match(base, /data-theme="paper"/);
  assert.match(base, /data-tone="low"/);
});

// Serve the checked-out entry point, desktop styles, local glyphs and real
// WebGL/arcade assets from memory. No dependency on the mutable staging tree.
function fixture() {
  const files = new Map();
  const add = (name, data) => files.set('/' + name, data);
  const scripts = (name, entry) => add(name, buildSync({
    entryPoints: [join(repo, entry)], bundle: true, write: false, format: 'iife',
    loader: { '.css': 'text', '.html': 'text', '.wav': 'binary' }, target: 'chrome93',
  }).outputFiles[0].contents);
  scripts('atlas.js', 'assets/atlas/entry.js');
  scripts('vendor/dial.js', 'assets/atlas/dial.js');
  const { program, files: images } = actorBundle(repo);
  add('actors/actors.js', program);
  for (const image of images) add('actors/' + image, () => readFileSync(join(repo, 'assets/actors', image)));
  add('vendor/bot-avatar.js', read('packages/avatar-core/src/bot-avatar.js'));
  for (const name of ['pet.css', 'instruments.css']) add('vendor/' + name, atlas(name));
  for (const name of ['tide-icons.js', 'tide-dial.js', 'tide-dial.css', 'island-studio.css',
    'tide-studio.js', 'island-studio.js', 'motion.js']) add(name, desktop(name));
  const characters = listCharacters().map(({ id, nameZh, nameEn, greet, packRelPath }) => {
    add(id + '.json', () => read(packRelPath));
    return { id, name: nameZh, nameEn, greet, packVersion: 1, builtin: true };
  });
  const glyphs = {};
  for (const char of new Set('潮汐群岛' + characters.map(c => c.name).join(''))) {
    const path = join(repo, 'apps/desktop/node_modules/hanzi-writer-data', char + '.json');
    if (existsSync(path)) glyphs[char] = JSON.parse(readFileSync(path, 'utf8')).medians;
  }
  add('lettering.js', 'window.QL_GLYPHS=' + JSON.stringify(glyphs) + ';\n' + read('assets/shore/lettering.js'));
  const head = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="icon" href="data:,">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; ' +
    'style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; connect-src \'self\'">';
  const include = names => names.map(name => '<script src="/' + name + '.js"></script>').join('');
  add('atlas.html', head + '<style>html{--railw:148px;--cn:"Microsoft YaHei UI",sans-serif;' +
    '--lat:"Segoe UI",sans-serif;--mono:Consolas,monospace;--num:"Segoe UI",sans-serif}body{margin:0}</style>' +
    '<body><button id="tsStudio" hidden></button>' + include(['vendor/bot-avatar', 'lettering', 'atlas']));
  // The desktop extension must observe the WebGL renderer during construction.
  add('dock.html', files.get('/atlas.html') + include(['tide-studio', 'island-studio']));
  const pet = desktop('index.html');
  add('pet.html', pet.slice(0, pet.indexOf('<script src=')) + include(['vendor/bot-avatar', 'motion', 'vendor/dial', 'tide-icons', 'tide-dial']));
  const missed = [];
  const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json',
    webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };
  const server = createServer((req, res) => {
    if (req.url === '/favicon.ico') return res.writeHead(204).end();
    const data = files.get(req.url);
    if (!data) { missed.push(req.url); return res.writeHead(404).end(); }
    res.writeHead(200, { 'Content-Type': types[req.url.split('.').at(-1)] + '; charset=utf-8' });
    res.end(typeof data === 'function' ? data() : data);
  });
  return { server, missed, characters };
}

function preload() {
  const error = (...args) => console.error(...args);
  addEventListener('securitypolicyviolation', e => error(e.violatedDirective, e.blockedURI));
  addEventListener('error', e => { if (e.target !== window) error('asset', e.target.src || e.target.href); }, true);
  localStorage.setItem('omni-ui-motion', 'off');
  addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.motion = 'off'; }, { once: true });
  const packs = new Map();
  const calls = [];
  const pack = id => {
    if (!packs.has(id)) packs.set(id, fetch('/' + id + '.json').then(r => r.json()));
    return packs.get(id);
  };
  window.settingsAPI = {
    getModel: pack, getPortrait: async id => (await pack(id)).layers.flat,
    runAction: async kind => calls.push(kind), update: async patch => { calls.push(patch); return true; },
    saveSection: async () => { calls.push('save'); return true; }, onGardenChange() {},
  };
  window.petAPI = {
    onDial(fn) { window.openDial = fn; }, onHud() {}, onMusic() {},
    openSettings: id => calls.push(id), feedCrop: i => calls.push(i),
  };
  window.ShoreGlide = () => ({ pause() {}, show() {} });
  window.ui = { calls, pack };
  window.setTheme = theme => {
    const paper = theme === 'paper', tone = theme === 'porcelain' ? 'soft' : 'low';
    if (window.ShoreKinetics) {
      ShoreKinetics.setPref('tone', tone);
      ShoreKinetics.setPref('theme', paper ? 'paper' : 'qinglan');
    } else {
      document.documentElement.dataset.theme = paper ? 'paper' : 'dark';
      localStorage.setItem('omni-ui-theme', paper ? 'paper' : 'qinglan');
      localStorage.setItem('omni-ui-qinglan-tone', tone);
      dispatchEvent(new StorageEvent('storage', { key: null }));
    }
  };
  window.settle = async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  };
  window.until = async fn => {
    const start = performance.now();
    while (!fn()) {
      if (performance.now() - start > 15000) throw Error('Timeout: ' + fn);
      await new Promise(resolve => setTimeout(resolve, 35));
    }
    await settle();
  };
}

async function mountAtlas(characters) {
  window.snapshot = { characters, current: { character: 'denia' } };
  ShoreKinetics.setPref('motion', 'off');
  setTheme('porcelain');
  OmniAtlas.open('map', snapshot, settingsAPI);
  window.root = document.getElementById('omni-atlas').shadowRoot;
  window.q = s => root.querySelector(s);
  window.click = s => q(s).click();
  window.show = async tab => {
    OmniAtlas.open(tab, snapshot, settingsAPI);
    await until(() => q('#tab-' + tab + '.active'));
  };
  await until(() => q('#sea canvas') && q('#holding').textContent && q('#roster').children.length === characters.length);
  await Promise.all([...root.querySelectorAll('#roster img')].map(async img => {
    await until(() => img.src);
    await img.decode();
  }));
  await settle();
}

async function mountPet() {
  window.root = document;
  window.q = s => document.querySelector(s);
  window.click = s => q(s).click();
  setTheme('porcelain');
  const data = await ui.pack('denia');
  BotAvatar.define('pet-preview', data);
  const pet = q('#pet');
  pet.setAttribute('blink', 'off');
  pet.setAttribute('rig', 'pet-preview');
  pet.unbindTracking();
  window.dial = createDial(q('#stage'), () => {}, () => {});
  await until(() => pet.querySelector('canvas'));
  const motion = createPetMotion(pet, () => {});
  window.stock = { ready: 5, items: [{ name: '萝卜', count: 0 }, { name: '小麦', count: 12 }, { name: '南瓜', count: 155 }] };
  q('#chatTitle').textContent = '达妮娅';
  q('#chatProvider').textContent = '本地模型';
  q('#chatLog').append(q('#chatWelcome').content.cloneNode(true));
  q('.chat-empty span').textContent = '输入消息或选择一个话题';
  q('#chatInput').placeholder = '发消息给达妮娅';
  window.chat = on => {
    dial.close();
    for (const node of [q('#chatPanel'), q('#chat-capsule')]) {
      node.inert = !on;
      node.classList.toggle('open', on);
    }
    q('#stage').classList.toggle('history', on);
    q('#chatHistory').setAttribute('aria-expanded', String(on));
    motion.showHistory(on, false);
  };
}

// Check real line boxes, not just the width of the page. A horizontal
// character strip is intentional, a clipped label within a tile is not.
function inspect(selector) {
  const panel = q(selector), issues = [];
  const bounds = panel.getBoundingClientRect();
  const name = el => el.id || el.className || el.dataset.play || el.textContent.trim().slice(0, 16);
  const check = (ok, message) => { if (!ok) issues.push(message); };
  const visible = el => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
    !el.closest('[hidden], [inert]') && el.getBoundingClientRect().width > 0;
  const rgb = color => color.match(/[\d.]+/g).map(Number);
  const mix = (fg, bg) => fg.slice(0, 3).map((v, i) => v * (fg[3] ?? 1) + bg[i] * (1 - (fg[3] ?? 1)));
  const light = color => color.slice(0, 3).reduce((sum, n, i) => {
    const v = n / 255;
    return sum + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  }, .05);
  function backdrop(el) {
    if (!el) return [255, 255, 255];
    const paint = rgb(getComputedStyle(el).backgroundColor);
    return paint[3] == null ? paint : mix(paint, backdrop(el.parentElement));
  }
  const inBox = (a, b, pad = 1.5) => a.left >= b.left - pad && a.right <= b.right + pad &&
    a.top >= b.top - pad && a.bottom <= b.bottom + pad;
  const collision = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  check(inBox(bounds, { left: 0, top: 0, right: innerWidth, bottom: innerHeight }), 'panel outside viewport');
  check(panel.scrollWidth <= panel.clientWidth + 1, 'panel scrolls horizontally');
  if (selector === '#tab-map') {
    const sea = q('#sea canvas').getBoundingClientRect();
    const viewport = (q('#tidalViewport') || panel).getBoundingClientRect();
    check(inBox(sea, viewport) && sea.width > 240 && sea.height > 150, 'island canvas outside chart');
  }
  if (selector === '#stage' && !q('#chatPanel').inert) {
    check(q('#pet').getBoundingClientRect().bottom <= q('#chatPanel').getBoundingClientRect().top, 'chat covers pet');
  }
  const controls = [];
  for (const el of panel.querySelectorAll('*')) {
    if (!(el instanceof HTMLElement) || !visible(el) || el.matches('option, style, script, template')) continue;
    const box = el.getBoundingClientRect(), css = getComputedStyle(el);
    const strip = el.closest('#modelThumbnails, #roster, #teamLine');
    if (el.matches('button, input, select')) {
      if (!strip) check(inBox(box, bounds), name(el) + ' outside panel');
      if (strip) {
        const rect = strip.getBoundingClientRect(), left = rect.left + strip.clientLeft, right = left + strip.clientWidth;
        // Layout boxes of off-screen items extend past a scrolling list.
        // Only intersecting tiles are painted and participate in hit testing.
        if (strip.id === 'teamLine' && panel.hasAttribute('data-studio')) {
          if (box.bottom <= rect.top + 1 || box.top >= rect.bottom - 1) continue;
          check(inBox(box, rect), 'partly visible resident ' + el.title);
        }
        if (el.ariaPressed === 'true' && strip.id !== 'teamLine') {
          check(box.left >= left - 1 && box.right <= right + 1, strip.id + ' hides selected role');
        }
        if (box.right > left + 1 && box.left < right - 1) {
          check(box.left >= left - 1 && box.right <= right + 1, strip.id + ' cuts through ' + (el.title || name(el)));
        }
      }
      if (el.closest('.arcCard, .pierShade, .islePanel, .bio-actions, .record-actions, .arcNav, .arcSlot, .arcGear, .arcFoot, #chartTools, .arcGrid, .pierMenu, #pins, #isleDock, #isleBar, .inspect-control, .folio, #quick, .chat-head, .chat-chips, .chat-capsule')) {
        for (const [other, rect] of controls) {
          check(!collision(box, rect), 'overlap ' + name(el) + ' / ' + name(other));
        }
        controls.push([el, box]);
      }
    }
    if (el.matches('.record, .bio, .atlas-key, .arcColumns, .arcHead, .arcRules, .armory, .arcCard, .arcSlot, .arcNav, .pierMenu, #isleBar, #isleDock, #waterline, .record-actions, .inspect-control, .arcFoot, .arcConsole, #arcVeil, #chatPanel, .chat-head, .chat-chips')) {
      check(el.scrollWidth <= el.clientWidth + 1, name(el) + ' horizontal overflow');
      if (!el.matches('.atlas-key, #arcVeil')) check(el.scrollHeight <= el.clientHeight + 1, name(el) + ' vertical overflow');
    }
    if (el.matches('button, input, select, .msg, .chat-empty, .arcTag, #greeting, #modelGreeting, #modelLatin, #latinName, #modelTraits, #angleValue, #mapTip, #sampleValue, #charmLink, #charmStat, #boardTip')) {
      check(el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
        name(el) + ' clips ' + el.scrollWidth + 'x' + el.scrollHeight + ' in ' + el.clientWidth + 'x' + el.clientHeight);
    }
    if (el.matches('#holding, #teamSize, #angleValue, #archiveCode, #folioNow, #modelCode, #sampleValue, #baseNum, .arcTag, #quick b')) {
      check(css.fontVariantNumeric.includes('tabular-nums'), name(el) + ' missing tabular digits');
    }
    const text = [...el.childNodes].filter(n => n.nodeType === 3 && n.data.trim());
    if (!text.length || parseFloat(css.fontSize) === 0 || el.closest('[aria-hidden=true]')) continue;
    const bg = backdrop(el), ink = rgb(css.color);
    ink[3] = (ink[3] ?? 1) * Number(css.opacity);
    const ratio = light(mix(ink, bg)) / light(bg);
    const contrast = Math.max(ratio, 1 / ratio);
    check(contrast >= 4.5, name(el) + ' contrast ' + contrast.toFixed(2) + ' ' + css.color + ' on ' + bg);
    for (const node of text) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) {
        if (!line.width || !line.height) continue;
        if (!strip) check(inBox(line, bounds, 2), name(el) + ' text outside panel');
        if (el.matches('button, b, span, p, label, small, h2, h3, output, strong, .arcTag, .arcLetter, .msg')) {
          check(inBox(line, box, 3), name(el) + ' text clipped');
        }
      }
    }
  }
  return [...new Set(issues)];
}

test('headless Edge · real Atlas panels, live themes, layout, contrast, keyboard and saves', { timeout: 180000 }, async t => {
  if (process.platform === 'win32') assert.ok(edge, 'Install Microsoft Edge for the Windows screenshot regression');
  const { server, missed, characters } = fixture();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  await withHeadlessPage(async ({ navigate, evaluate, screenshot, send, logs, setViewport }) => {
    const run = (fn, ...args) => evaluate('(' + fn + ')(...' + JSON.stringify(args) + ')');
    const key = async (key, code) => {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code });
    };
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + preload + ')()' });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const failures = [];
    let count = 0;
    const capture = async (name, selector, width, height) => {
      await evaluate('settle()');
      const problems = await run(inspect, selector);
      if (problems.length) failures.push([name, problems]);
      const png = await screenshot();
      assert.equal(png.toString('ascii', 1, 4), 'PNG');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
      assert.ok(png.length > 5000, name + ' empty screenshot');
      // By default screenshots never leave memory. For visual review, point
      // ATLAS_PANEL_SHOTS at a pre-created temporary directory outside Git.
      if (process.env.ATLAS_PANEL_SHOTS) writeFileSync(join(process.env.ATLAS_PANEL_SHOTS, name + '.png'), png);
      count++;
    };
    const view = async (name, selector) => {
      const colors = new Set();
      for (const [width, height] of sizes) {
        await setViewport(width, height);
        for (const theme of themes) {
          await run(theme => setTheme(theme), theme);
          await capture(name + '-' + theme + '-' + width, selector, width, height);
          const paint = await run(s => {
            const face = { '#quick': '.orb-face', '#stage': '.panel-glass', '#tab-model': '.record', '#tab-archive': '#poster' };
            return getComputedStyle(q(face[s] || s)).backgroundColor;
          }, selector);
          colors.add(paint);
          const [r, g, b] = paint.match(/[\d.]+/g).map(Number);
          assert.ok(theme === 'low' ? Math.max(r, g, b) < 90 : Math.min(r, g, b) > 210 &&
            (theme === 'paper' ? r > b : r <= b), [name, theme, paint].join(' '));
        }
      }
      assert.equal(colors.size, 3, name + ' did not follow all three themes');
    };
    const errors = () => {
      assert.deepEqual(logs.filter(line => /^\[(exception|console\.(error|assert))\]/.test(line)), []);
      assert.deepEqual(missed, [], 'Missing fixture assets');
    };

    await navigate(origin + '/atlas.html');
    try {
      await run(mountAtlas, characters);
      await view('map', '#tab-map');
      await evaluate("click('#profile')");
      await view('section', '#tab-map');
      assert.equal(await run(() => {
        const sample = q('#sample');
        sample.value = 74; sample.dispatchEvent(new Event('input'));
        click('#saveScan'); click('#profile');
        return q('#sampleValue').textContent === '74%' && ui.calls.includes('save');
      }), true);
      await evaluate("click('#visit'); until(() => q('#assembly canvas') && q('#modelName').ariaLabel)");
      await view('model', '#tab-model');
      await evaluate("q('#modelTouch').focus()");
      await key('ArrowRight', 39);
      assert.equal(await evaluate("q('#angleValue').textContent"), '3°');
      await evaluate("click('#modelReset'); click('#openArt'); settle()");
      await view('archive', '#tab-archive');
      await evaluate("click('#guideBtn'); q('#roster [aria-pressed=true]').focus()");
      await key('ArrowRight', 39);
      assert.equal(await evaluate("root.activeElement.matches('#roster [aria-pressed=true]:focus-visible')"), true);
      assert.equal(await evaluate("q('#plate').classList.contains('technical') && q('#guideBtn').ariaPressed"), 'true');
      assert.equal(await evaluate("getComputedStyle(root.activeElement).outlineOffset"), '-3px');
      await capture('guide-low-1440', '#tab-archive', 1440, 900);
      await evaluate("click('#applyRole'); settle()");
      assert.equal(await evaluate("ui.calls.at(-1).character === root.activeElement.dataset.id"), true);
      await key('ArrowLeft', 37);
      await evaluate("click('#applyRole'); click('#guideBtn'); settle()");
      assert.equal(await evaluate('ui.calls.at(-1)'), 'greet');
      await setViewport(850, 620);
      await run(async () => {
        await show('model');
        click('#modelThumbnails [data-id=cinderella]');
        await until(() => q('#modelLatin').textContent === 'Cinderella (Ashlee)');
      });
      await capture('long-name-low-850', '#tab-model', 850, 620);
      await evaluate("click('#modelThumbnails button:last-child'); until(() => q('#modelThumbnails button:last-child').ariaPressed === 'true')");
      await evaluate("click('#openArt'); until(() => !q('#portrait').hidden)");
      await capture('archive-last-low-850', '#tab-archive', 850, 620);
      assert.equal(await evaluate("q('#roster button:last-child').ariaPressed"), 'true');
      await evaluate("show('map')");
      await run(() => {
        OmniAtlas.refresh({ ...snapshot, characters: snapshot.characters.filter(c => c.id === 'denia') });
        click('#islandList button:first-child');
        return until(() => q('#teamLine .team-empty') && q('#visit').disabled);
      });
      await capture('empty-low-850', '#tab-map', 850, 620);
      await run(() => {
        OmniAtlas.refresh(snapshot);
        localStorage.setItem('black-shores.arcade.1', JSON.stringify({
          grid: [3, 5, 4], charm: 1, hard: true, best: { hard: 1875 }, pairs: { denia: 'qingxiao' }, future: 23,
        }));
        click('#chartTools [data-arcade]');
        return until(() => q('.arcLobby [data-play=start]:enabled'));
      });
      await view('arcade', '#islePlay');
      assert.equal(await evaluate("q('.arcTag').textContent.includes('1875') && q('[data-play=charm].on').dataset.n"), '1');
      const point = await run(() => {
        const box = q('#cells .item').getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      });
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
      await evaluate("setTheme('paper'); settle()");
      assert.equal(await evaluate("q('#cells .item').matches(':hover')"), true);
      await capture('hover-paper-1440', '#islePlay', 1440, 900);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
      await run(() => {
        const cell = q('#cells .unit');
        cell.focus(); cell.click();
      });
      assert.equal(await evaluate("root.activeElement.matches('.marked[aria-pressed=true]')"), true);
      await evaluate("click('#cells [data-n=\"0\"]'); click('[data-play=start]'); until(() => q('#baseNum').textContent)");
      await view('match', '#islePlay');
      await key('Escape', 27);
      await view('pause', '#islePlay');
      assert.deepEqual(await evaluate("JSON.parse(localStorage.getItem('black-shores.arcade.1'))"), {
        grid: [0, 5, 4], charm: 1, hard: true, best: { hard: 1875 }, pairs: { denia: 'qingxiao' }, future: 23,
      });
      await key('Escape', 27);
      await evaluate("until(() => q('#arcVeil').hidden);");
      await evaluate("click('.arcHead [data-play=pause]'); click('[data-play=lobby]'); until(() => q('.arcLobby [data-play=start]:enabled'))");
      await evaluate("click('[data-play=mode][data-n=\"1\"]'); until(() => q('.brief') && q('[data-play=start]:enabled'))");
      await view('tower', '#islePlay');
      await evaluate("click('[data-play=demo]'); settle()");
      await view('demo', '#islePlay');
      await evaluate("click('[data-play=pose][data-n=\"1\"]'); settle()");
      assert.equal(await evaluate("q('[data-play=pose].on').dataset.n"), '1');
      await key('Escape', 27);
      await evaluate("until(() => q('.arcLobby [data-play=start]:enabled'))");
      await key('Escape', 27);
      assert.equal(await evaluate("q('#islePlay').hidden && root.activeElement.matches('[data-arcade]')"), true);
      errors();
      await navigate(origin + '/dock.html');
      await run(mountAtlas, characters);
      await evaluate("until(() => q('#tab-map[data-studio]') && root.querySelector('link[rel=stylesheet]')?.sheet)");
      await view('dock', '#tab-map');
      await evaluate("click('#isleTeam'); settle()");
      await view('islanders', '#tab-map');
      await setViewport(850, 620);
      await evaluate("click('#islandList button:first-child'); settle()");
      await capture('islanders-long-low-850', '#tab-map', 850, 620);
      assert.equal(await evaluate("q('#isleRoster').scrollHeight <= q('#isleRoster').clientHeight + 1 && q('#teamLine').scrollHeight > q('#teamLine').clientHeight"), true);
      await evaluate("q('#teamLine button:last-child').focus(); settle()");
      await capture('islanders-end-low-850', '#tab-map', 850, 620);
      assert.equal(await evaluate("q('#teamLine').scrollTop > 0 && root.activeElement === q('#teamLine button:last-child')"), true);
      await key('Escape', 27);
      await evaluate("click('#isleGear'); settle()");
      await capture('map-tools-low-850', '#tab-map', 850, 620);
      await key('Escape', 27);
      await evaluate("click('#profile'); until(() => !q('#waterline').hidden)");
      await view('dock-section', '#tab-map');
      await evaluate("click('#profile'); show('archive')");
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await run(async () => {
        ShoreKinetics.setPref('motion', 'full');
        q('#nextRole').dispatchEvent(new MouseEvent('click', { detail: 1 }));
        click('#guideBtn');
        await settle();
      });
      assert.equal(await evaluate("q('#tab-archive').getAnimations({subtree:true}).length"), 0);
      await send('Emulation.setEmulatedMedia', { features: [] });
      errors();

      await navigate(origin + '/pet.html');
      await run(mountPet);
      await evaluate('openDial(true, stock); settle()');
      await view('pet', '#quick');
      await evaluate("click('#quick [data-command=heart]'); click('#quick [data-command=snack]'); settle()");
      await view('basket', '#quick');
      assert.equal(await evaluate("q('#quick button:disabled b').textContent"), '0');
      await evaluate("chat(true); settle()");
      await view('chat', '#stage');
      await run(() => {
        const log = q('#chatLog');
        log.replaceChildren();
        for (const [who, line] of [['pet', '群星的轨迹，捕捉到啦！'], ['user', '今天的记录有 12 条。'], ['sys', '连接已中断，请稍后再试。']]) {
          const msg = document.createElement('div');
          msg.className = 'msg ' + who;
          msg.textContent = line;
          log.append(msg);
        }
        q('#chatInput').focus();
      });
      await capture('messages-low-1440', '#stage', 1440, 900);
      await key('Tab', 9);
      assert.equal(await evaluate("document.activeElement.matches('button:focus-visible') && getComputedStyle(document.activeElement).outlineStyle"), 'solid');
      assert.equal(await evaluate("document.getAnimations().filter(a=>a.effect.target.closest('#quick, .chat-panel, .chat-capsule')).length"), 0);
      errors();
      t.diagnostic(count + ' Edge PNGs, ' + sizes.length + ' viewports, ' + themes.length + ' live themes');
      assert.deepEqual(failures, []);
    } catch (error) {
      if (failures.length) t.diagnostic(JSON.stringify(failures.slice(0, 8)));
      if (logs.length || missed.length) t.diagnostic(JSON.stringify({ logs: logs.slice(-8), missed }));
      throw error;
    }
  }, { executablePath: edge });
});
