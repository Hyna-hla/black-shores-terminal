import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { listCharacters, listGames } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';
import { stageCompanions } from '../apps/desktop/scripts/stage-companions.mjs';
import { stageLettering } from '../apps/desktop/scripts/stage-lettering.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const read = name => readFileSync(join(repo, name), 'utf8');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
const views = [[850, 660], [1024, 720], [1440, 900]];
const themes = ['qinglan', 'paper', 'low'];
const shots = process.env.GARDEN_SUPPER_SHOTS_DIR;
const settings = read('apps/desktop/src/settings.html');
const snapshot = {
  characters: listCharacters()
    .map(({ id, nameZh, nameEn, gameId }) => ({ id, name: nameZh, nameEn, gameId, builtin: true })),
  games: listGames().map(({ id, nameZh }) => ({ id, nameZh })),
  current: { character: 'shorekeeper' }, version: '3.18.0',
};

test('the Atlas garden stays local and retains keyboard, numeric and motion styles', () => {
  for (const file of ['garden.css', 'garden.js', 'garden-watch.js', 'supper.css', 'supper.js', 'island-info.js', 'islands.js', 'entry.js']) {
    const source = read('assets/atlas/' + file);
    assert.doesNotMatch(source, /@import|(?:https?|wss?|ftp):\/\/|["'(]\s*\/\/[^/\s]|\b(?:fetch|WebSocket|XMLHttpRequest|EventSource)\s*\(/i, file);
    if (file.endsWith('.css')) {
      const css = source.replace(/[\s"']/g, '');
      for (const token of [':focus-visible', 'font-variant-numeric:tabular-nums', 'prefers-reduced-motion:reduce',
        'html[data-motion=off]', 'transition:none!important', 'animation:none!important']) {
        assert.ok(css.includes(token), file + ' missing ' + token);
      }
    }
  }
});

// The pinned Windows shell mounts the garden helper and then adds the order
// and dew controls. Build both actual entries outside desktop-app's vendor/.
function stage(dir) {
  stageCompanions(repo, dir);
  const bundle = (file, name, globalName) => buildSync({
    entryPoints: [join(repo, 'assets/atlas', file)], outfile: join(dir, name),
    bundle: true, minify: true, target: 'chrome93', format: 'iife', globalName,
    loader: { '.html': 'text', '.css': 'text', '.wav': 'binary' },
  });
  bundle('entry.js', 'shared.js');
  bundle('farm.cjs', 'farm.js', 'Farm');
  const copy = (from, dest) => copyFileSync(join(repo, from), join(dir, dest));
  copy('assets/desktop/lettering.js', 'lettering.js');
  copy('assets/shore/logo.svg', 'logo.svg');
  copy('assets/brand/app-icon.png', 'app-icon.png');
  writeFileSync(join(dir, 'roster.json'), JSON.stringify({ characters: listCharacters() }));
  stageLettering(dir);
  for (const { id } of snapshot.characters) copy('tools/character-pipeline/work/' + id + '/flat.png', id + '.png');
  for (const file of ['coast-radio.js', 'coastline.js', 'cast-library.js', 'cast-library.css', 'island-studio.js', 'island-studio.css',
    'tide-sky.js', 'tide-studio.js', 'tide-glider.js']) {
    copy('apps/desktop/src/' + file, file);
  }
  mkdirSync(join(dir, 'scenes'));
  for (const file of ['beacon.png', 'shores.png', 'mist.webp', 'rinascita.jpg']) copy('apps/android/scenes/' + file, 'scenes/' + file);
  mkdirSync(join(dir, 'landscapes'));
  for (const file of ['garden', 'planter', 'radish', 'wheat', 'pumpkin']) {
    copy('apps/desktop/src/landscapes/' + file + '.png', 'landscapes/' + file + '.png');
  }
  const head = '<!doctype html><html lang="zh-CN"><meta charset="utf-8">' +
    settings.match(/<meta http-equiv="Content-Security-Policy"[^>]+>/i)[0] + '<link rel="icon" href="app-icon.png">';
  writeFileSync(join(dir, 'shared.html'), head + '<body><script src="farm.js"></script><script src="shared.js"></script>');
  const chrome = ['kinetics', 'desktop', 'qinglan'].map(n => read('assets/shore/' + n + '.css'))
    .concat(['v38-spatial', 'shore-ui', 'shore-craft', 'coastline', 'coast-desktop', 'game-library'].map(n => read('apps/desktop/src/' + n + '.css')));
  const rail = settings.match(/<aside class="rail">[\s\S]*?<\/aside>/)[0];
  const top = settings.match(/<header class="top"[^>]*>[\s\S]*?<\/header>/)[0];
  writeFileSync(join(dir, 'desktop.html'), head +
    '<style>*{box-sizing:border-box;margin:0;padding:0}[hidden]{display:none!important}' + chrome.join('\n') + '</style>' +
    '<body><div hidden><button id="tsStudio"></button><button id="castQuick"></button><span id="libraryModes"></span><input id="rosterSearch"><div id="charGrid"></div></div>' +
    '<div class="app atlas-on" data-active="garden">' + rail + '<main class="main">' + top + '</main></div>' +
    ['farm', 'glyphs', 'lettering', 'coast-radio', 'atlas', 'tide-sky', 'coastline', 'cast-library', 'island-studio', 'tide-glider', 'tide-studio']
      .map(n => '<script src="' + n + '.js"></script>').join(''));
}

// Use the production farm transactions against a disposable, legacy-format save.
function bridge(snapshot) {
  const desktop = location.pathname.endsWith('desktop.html');
  const owner = snapshot.current.character;
  const listeners = [];
  let save;
  const api = {
    getPortrait: async id => '/' + id + '.png',
    async update() { return true; }, runAction() {},
    onGardenChange(fn) { listeners.push(fn); },
    async garden(op, slot, crop) {
      return Farm.gardenAction(save, next => { save = structuredClone(next); }, op, slot, crop, Date.now(), owner);
    },
  };
  if (desktop) window.settingsAPI = api;
  window.__BS_CONTROL__ = { getSnapshot: () => snapshot, showToast: message => console.error(message) };
  addEventListener('securitypolicyviolation', e => console.error('CSP', e.violatedDirective, e.blockedURI));
  addEventListener('error', e => { if (e.target !== window) console.error('resource', e.target.src || e.target.href); }, true);
  localStorage.setItem('omni-ui-motion', 'off');
  localStorage.setItem('shore-sky-plane', 'off');
  window.settle = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))));
  window.resetGarden = async (empty = false) => {
    const now = Date.now(), plots = Array(18).fill(null);
    if (!empty) {
      plots[0] = { crop: 2, watered: now - 200000 };
      plots[1] = { crop: 1, watered: now - 49000 };
      plots[2] = { crop: 0, watered: null };
      plots[4] = { crop: 0, watered: now - 40000 };
      plots[6] = { crop: 1, watered: now - 95000 };
      plots[14] = { crop: 2, watered: now - 200000 };
    }
    save = { plots, stock: empty ? [0, 0, 0] : [12, 6, 3] };
    if (!empty) Object.assign(save, {
      studio: { dew: 8, shipments: [3, 4, 5], masters: {} }, tastings: { [owner]: [3, 1, 0] },
    });
    for (const fn of listeners) fn();
    return settle();
  };
  window.openMail = async () => {
    OmniAtlas.hide(true);
    const surface = document.createElement('div');
    surface.className = 'shell';
    surface.hidden = true;
    surface.innerHTML = '<div id="tab-home"></div><div id="hero"></div><button id="btnPomo"></button>';
    document.body.append(surface);
    localStorage.removeItem('omni_islands_v1');
    const book = installShoreBook({ stage: surface, pet: {}, say() {}, error: s => console.error(s), portrait: api.getPortrait });
    window.mail = selector => document.getElementById('shore-book').shadowRoot.querySelector(selector);
    await book.identify(owner, snapshot.characters.find(c => c.id === owner).name);
    await book.touch('tap');
    book.open(2);
    await settle();
    await mail('#face').decode();
    return settle();
  };
  window.previewCard = async () => {
    mail('.stamp.owned').click();
    const start = performance.now();
    while (!mail('[data-do=save]:enabled') && performance.now() - start < 3000) await settle();
    return settle();
  };
  window.mountGarden = async () => {
    await resetGarden();
    if (desktop) {
      document.querySelector('.coastBrand').innerHTML = '<img alt="黑海岸终端" src="logo.svg">';
      document.querySelector('#mainNav .active').classList.remove('active');
      document.querySelector('#mainNav [data-tab=garden]').classList.add('active');
      document.querySelector('#crumbName').textContent = '岛上菜圃';
      document.querySelector('#mainPetName').textContent = snapshot.characters.find(c => c.id === owner).name;
      document.querySelector('#mainFace').src = await api.getPortrait(owner);
      window.ShoreLife.watchGarden(() => api.garden('read'));
    }
    OmniAtlas.open('garden', { ...snapshot, mobile: !desktop }, api);
    const host = document.getElementById('omni-atlas'), root = host.shadowRoot;
    window.$ = selector => root.querySelector(selector);
    window.showPage = async page => {
      if (desktop) {
        document.querySelector('.app').dataset.active = page;
        document.querySelector('#crumbName').textContent = page === 'garden' ? '岛上菜圃' : '潮汐群岛';
        for (const b of document.querySelectorAll('#mainNav button')) b.classList.toggle('active', b.dataset.tab === page);
      }
      OmniAtlas.open(page, { ...snapshot, mobile: !desktop }, api);
      await settle();
      return settle();
    };
    window.theme = (name, motion = 'off') => {
      window.ShoreKinetics?.setPref('motion', motion);
      if (desktop) document.querySelector('#btnQuickTone').textContent = name === 'paper' ? '纸面' : name === 'low' ? '低亮' : '柔光';
      for (const el of [document.documentElement, host, document.getElementById('shore-book')].filter(Boolean)) Object.assign(el.dataset, {
        theme: name === 'paper' ? 'paper' : 'qinglan', tone: name === 'qinglan' ? 'soft' : 'low', motion,
      });
      dispatchEvent(new Event('v37-prefs'));
    };
    theme('qinglan');
    await Promise.all([...root.querySelectorAll('link[rel=stylesheet]')].map(link => link.sheet || new Promise((resolve, reject) => {
      link.onload = resolve; link.onerror = () => reject(Error(link.href));
    })));
    await settle();
    await $('#gardenFace').decode();
    await document.fonts.ready;
    return settle();
  };
}

// Runs inside the real shadow tree. Measure direct text runs as well as
// element boxes, since a nowrap label can escape a flex item without scrolling it.
function inspect(state) {
  const map = state === 'islands', dialog = ['supper', 'postcard', 'waiting'].includes(state);
  const journal = state === 'mail' || state === 'preview';
  const panel = journal ? mail('.wrap') : $(dialog ? '#supper' : map ? '#tab-map' : '#tab-garden');
  const root = panel.getRootNode(), problems = new Set();
  const box = el => el.getBoundingClientRect();
  const label = el => el.id || el.className || el.textContent.trim().slice(0, 24);
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  const all = selector => [...panel.querySelectorAll(selector)].filter(visible);
  const within = (r, b) => r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
  function separate(selector) {
    const group = all(selector);
    for (const [i, el] of group.entries()) for (const other of group.slice(i + 1)) {
      const a = box(el), b = box(other);
      if (Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1) {
        problems.add(label(el) + ' overlaps ' + label(other));
      }
    }
  }
  const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  if (!visible(panel) || !within(box(panel), screen) || document.documentElement.scrollWidth > innerWidth ||
      panel.scrollWidth > panel.clientWidth + 1 || panel.scrollHeight > panel.clientHeight + 1) problems.add('panel clipped');
  if (panel.getAnimations({ subtree: true }).some(a => a.playState === 'running')) problems.add('motion while disabled');
  if (journal) {
    if (state === 'mail') {
      const ids = all('.stamp').map(el => el.dataset.card).join('');
      if (ids !== (root.host.hasAttribute('desktop') ? '01235' : '012345') || all('.stamp.owned').length !== 1) {
        problems.add('missing stamps');
      }
      separate('.stamp');
      separate('h2,.stamps,h3,#page>p');
    } else {
      const art = mail('canvas');
      if (art?.width !== 1260 || art.height !== 906 || !mail('[data-do=save]:enabled')) problems.add('postcard not ready');
      separate('.back,.post,.postFoot');
    }
    separate('header>*');
    separate('aside,#page');
    separate('button');
  } else if (dialog) {
    if (!panel.open || !$('.note img').naturalWidth) problems.add('missing dialog or companion');
    if ((state === 'postcard') !== $('.note').classList.contains('postcard')) problems.add('unexpected reply');
    separate('header,.note,#cookbook,#recipeCosts,#returnGift,.supperTip,.supperActions');
    separate('.note div,.postmark');
    separate('.note div,.note img');
    separate('button');
  } else if (map) {
    if (all('#islandList button').length !== 3 || !$('#holding').textContent) problems.add('missing island information');
    separate('#isleBar > *');
    separate('#isleDock > *');
    separate('#islandList button,#zoomHall');
    separate('#isleRoster,#isleDock,#isleBar');
    separate('.atlas-key,#chartTools,#mapNote');
  } else {
    if (all('#beds button').length !== 6 || all('#seeds button').length !== 3) problems.add('missing crops or beds');
    if (state === 'empty' && !$('#feedCrop').disabled) problems.add('empty feed enabled');
    const badge = document.querySelector('#mainNav .crop-count');
    if (badge && visible(badge) && !within(box(badge), box(badge.parentElement))) problems.add('rail badge clipped');
    separate('.seed-paper > *');
    separate('#terrace > :not(.island-scene)');
    separate('#dewBar > *');
    separate('button');
    for (const bed of all('#beds button')) {
      if (!within(box(bed.querySelector('span')), box(bed))) problems.add('detached plot action');
    }
  }
  // Decode computed CSS colors (including color-mix) and alpha-composite
  // each text node against its actual matte ancestors.
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const colors = new Map();
  function rgba(value) {
    if (!colors.has(value)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      colors.set(value, Array.from(ctx.getImageData(0, 0, 1, 1).data));
    }
    return colors.get(value);
  }
  const blend = ([r, g, b, a], bg) => [r, g, b].map((v, i) => (v * a + bg[i] * (255 - a)) / 255);
  function background(el) {
    if (!el) return [255, 255, 255];
    const c = rgba(getComputedStyle(el).backgroundColor);
    return c[3] === 255 ? c.slice(0, 3) : blend(c, background(el.parentElement));
  }
  function luminance(rgb) {
    return rgb.map(v => v / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  }
  for (const stop of panel.querySelectorAll('#who linearGradient stop')) {
    const a = luminance(background(stop.closest('#who'))), b = luminance(rgba(getComputedStyle(stop).stopColor));
    if ((Math.max(a, b) + .05) / (Math.min(a, b) + .05) < 4.5) problems.add('name contrast');
  }
  for (const el of all('*')) {
    if (!(el instanceof HTMLElement)) continue;
    const style = getComputedStyle(el), r = box(el);
    if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) problems.add(label(el) + ' horizontal overflow');
    if (el.clientHeight && el.scrollHeight > el.clientHeight + 1 && /hidden|clip|auto/.test(style.overflowY) &&
        !el.matches('#tab-map:not([data-studio]) #teamLine')) {
      problems.add(label(el) + ' clipped height');
    }
    if (el.matches('button')) {
      const roster = el.closest('#teamLine');
      if (roster && (r.bottom <= box(roster).top || r.top >= box(roster).bottom)) continue;
      if (!within(r, box(panel)) || (roster && !within(r, box(roster)))) problems.add(label(el) + ' outside panel');
      if (!el.disabled && !el.contains(root.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) {
        problems.add(label(el) + ' obstructed');
      }
      if (parseFloat(style.transitionDuration)) problems.add(label(el) + ' transition while disabled');
    }
    const text = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
    if (!text.length || !parseFloat(style.fontSize)) continue;
    if (text.some(n => /\d/.test(n.data)) && !style.fontVariantNumeric.includes('tabular-nums')) {
      problems.add(label(el) + ' missing tabular numbers');
    }
    const bg = background(el), fg = rgba(style.color).slice();
    fg[3] *= Number(style.opacity);
    const a = luminance(bg), b = luminance(blend(fg, bg));
    const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (ratio < 4.5) problems.add(label(el) + ' contrast ' + ratio.toFixed(2));
    for (const node of text) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const run of range.getClientRects()) {
        if (run.width > 0 && (run.left < r.left - 1 || run.right > r.right + 1)) problems.add(label(el) + ' text overflow');
      }
    }
  }
  return [...problems];
}

async function exercise({ send, evaluate }, shell) {
  const key = async (name, code) => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code,
        text: type === 'keyDown' && name === 'Enter' ? '\r' : '' });
    }
    await evaluate('settle()');
  };
  const focus = selector => evaluate('(' + function checkFocus(selector) {
    const el = $(selector), style = getComputedStyle(el);
    return el.matches(':focus-visible') && style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2;
  } + ')("' + selector + '")');
  const click = selector => evaluate('$("' + selector + '").click();settle()');
  await evaluate('resetGarden(true)');
  await key('Tab', 9);
  await evaluate('$("#kitchenOpen").focus()');
  assert.ok(await focus('#kitchenOpen'), 'kitchen launcher focus');
  await key('Enter', 13);
  assert.ok(await focus('#supper .dismiss'), 'close button focus');
  await key('Tab', 9);
  assert.ok(await focus('#cookbook button'), 'meal focus');
  await click('#makeMeal');
  assert.equal(await evaluate('$("#beds button").dataset.action'), 'water');
  await click('#makeMeal');
  assert.equal(await evaluate('$("#beds button").dataset.action'), 'grow');
  assert.ok(await evaluate('$("#makeMeal").disabled && /\\d+:\\d{2}/.test($("#makeMeal").textContent)'));
  assert.deepEqual(await evaluate('(' + inspect + ')("waiting")'), []);
  await key('Escape', 27);
  assert.ok(await focus('#kitchenOpen'), 'return focus');
  await evaluate('$("#beds button").focus()');
  assert.ok(await focus('#beds button'), 'bed focus');
  await click('#gardenSites button:nth-child(2)');
  assert.deepEqual(await evaluate('[$("#tab-map").dataset.island,$("#terrace").dataset.site]'), ['1', '1']);
  await click('#mixRow');
  await click('#gardenBatch [data-batch=water]');
  assert.equal(await evaluate('$("#beds").querySelectorAll("[data-action=grow]").length'), 3);
  await click('#gardenSites button');
  await evaluate('resetGarden()');
  await click('#feedCrop');
  assert.ok(await evaluate('$("#tasteReply").textContent && $("#seeds b").textContent === "×11"'));
  await click('#gardenBatch [data-batch=harvest]');
  assert.equal(await evaluate('$("#seeds b").textContent'), '×12');
  assert.equal(await evaluate('document.querySelectorAll("[data-harvest]").length'), 0);
  if (shell === 'desktop') {
    await click('#deliver');
    assert.equal(await evaluate('$("#shipped").textContent'), '已交付 4 单');
    await click('#hasten');
    assert.equal(await evaluate('$("#dewCount").textContent'), '10');
  }
  // Interrupt real CSS and Web Animations. The crop clock must remain visible.
  await evaluate('theme("low","full");resetGarden()');
  assert.ok(await evaluate('$("#beds").getAnimations({subtree:true}).some(a=>a.playState==="running")'), 'live crops');
  await click('#kitchenOpen');
  await click('#makeMeal');
  assert.ok(await evaluate('$("#supper").hasAttribute("data-serving") && !!$(".postcard")'), 'serving cue');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await evaluate('settle()');
  assert.deepEqual(await evaluate('(' + inspect + ')("postcard")'), []);
  assert.ok(await evaluate('!$("#supper").hasAttribute("data-serving")'));
  await click('#makeMeal');
  assert.equal(await evaluate('$("#makeMeal").textContent'), '佩戴花瓣风车');
  await click('#seeBeds');
  assert.deepEqual(await evaluate('(' + inspect + ')("garden")'), []);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await evaluate('settle()');
  await click('#gardenBatch [data-batch=harvest]');
  assert.ok(await evaluate('!!document.querySelector("[data-harvest]")'), 'live harvest');
  await evaluate('document.documentElement.dataset.motion="off";settle()');
  assert.deepEqual(await evaluate('(' + inspect + ')("garden")'), []);
  assert.equal(await evaluate('document.querySelectorAll("[data-harvest]").length'), 0);
  await evaluate('theme("qinglan");resetGarden()');
}

test('Edge renders the desktop and shared garden, supper, postcard and island panels', { timeout: 120000 }, async t => {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required');
  const dir = mkdtempSync(join(tmpdir(), 'garden-supper-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  if (shots) mkdirSync(shots, { recursive: true });
  stage(dir);
  const failures = new Set();
  await withHeadlessPage(async page => {
    const { send, navigate, setViewport, evaluate, screenshot, logs } = page;
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + bridge + ')(' + JSON.stringify(snapshot) + ')' });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    for (const shell of ['desktop', 'shared']) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await navigate('/' + shell + '.html');
      await evaluate('mountGarden()');
      const errors = () => logs.filter(line => /^\[(exception|console\.error)\]/.test(line));
      assert.deepEqual(errors(), []);
      for (const section of ['garden', 'islands', 'mail']) {
        if (section === 'islands') {
          await exercise(page, shell);
          await evaluate('showPage("map")');
          if (shell === 'desktop') await evaluate('$("#isleTeam").click();settle()');
        }
        if (section === 'mail') await evaluate('openMail()');
        for (const [width, height] of views) {
          await setViewport(width, height);
          const backgrounds = new Map();
          for (const name of themes) {
            await evaluate('theme("' + name + '");settle()');
            const check = async (state, capture = true) => {
              const id = [shell, width, name, state].join('-');
              await evaluate('settle()');
              const issues = await evaluate('(' + inspect + ')("' + state + '")');
              for (const issue of issues) failures.add(id + ' ' + issue);
              const surface = { garden: '.seed-paper', supper: '#supper', postcard: '.postcard', islands: '.atlas-key', mail: '.stamp.owned', preview: '.post' }[state];
              if (surface) {
                if (!backgrounds.has(state)) backgrounds.set(state, new Set());
                const query = section === 'mail' ? 'mail' : '$';
                backgrounds.get(state).add(await evaluate('getComputedStyle(' + query + '("' + surface + '")).backgroundColor'));
              }
              if (capture) {
                const png = await screenshot();
                assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], id);
                if (shots) writeFileSync(join(shots, id + '.png'), png);
              }
            };
            if (section === 'islands') {
              await check('islands');
              if (shell === 'shared' && name === 'low') {
                await evaluate('$("#teamLine button:last-child").focus();settle()');
                assert.ok(await evaluate('$("#teamLine").scrollTop > 0'), 'last resident is reachable');
                await check('islands', false);
                await evaluate('$("#teamLine button:first-child").focus();settle()');
              }
              continue;
            }
            if (section === 'mail') {
              await check('mail');
              await evaluate('previewCard()');
              await check('preview');
              await evaluate('mail("[data-do=list]").click();settle()');
              continue;
            }
            await evaluate('resetGarden(true).then(()=>{$("#gardenSites button").click();return settle()})');
            await check('empty', width === 850);
            await evaluate('resetGarden()');
            await check('garden');
            await evaluate('$("#kitchenOpen").click();settle()');
            await check('supper');
            await evaluate('$("#makeMeal").click();settle()');
            await check('postcard');
            await evaluate('$("#supper").close();settle()');
          }
          for (const [state, colors] of backgrounds) assert.equal(colors.size, 3, shell + ' ' + state + ' did not change themes');
        }
      }
      assert.deepEqual(errors(), []);
      assert.deepEqual(await evaluate("performance.getEntriesByType('resource').filter(e=>e.responseStatus>=400 || " +
        "(!['blob:','data:'].includes(new URL(e.name).protocol) && new URL(e.name).origin!==location.origin)).map(e=>e.name)"), []);
    }
  }, { executablePath: edge, rootDir: dir, width: 850, height: 660 });
  assert.deepEqual([...failures], []);
});
