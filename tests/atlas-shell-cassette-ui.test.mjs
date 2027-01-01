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
const atlas = name => read('assets/atlas/' + name);
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
const views = [[1440, 900], [1024, 768], [850, 700]];
const themes = { porcelain: ['qinglan', 'soft'], paper: ['paper', 'low'], charcoal: ['qinglan', 'low'] };
const captureDir = process.env.ATLAS_CASSETTE_SHOTS_DIR;
const settings = read('apps/desktop/src/settings.html');
const csp = settings.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i)[1];

// view.html is a shadow fragment. The host supplies CSP, scripts and the settings bridge.
test('Atlas remains a local fragment under the settings CSP', () => {
  assert.equal(csp, "default-src 'none'; script-src 'self'; frame-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:;");
  const sequence = ['glyphs', 'lettering', 'coast-radio', 'atlas', 'coastline', 'cast-library', 'island-studio'];
  const scripts = [...settings.matchAll(/<script src="[^"]*\/([^/"]+)\.js"/g)].map(m => m[1]);
  assert.deepEqual(scripts.filter(n => sequence.includes(n)), sequence);
  const view = atlas('view.html');
  assert.doesNotMatch(view, /<(?:script|link|base|iframe|meta|style)\b|\son\w+\s*=|\s(?:href|src)\s*=/i);
  const ids = [...view.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, `atlasMusic toCommunity optionsBtn closeBtn lightTable tab-map sea pins islandList zoomHall teamSize
    teamLine visit chartTools north aerial profile waterline sampleValue sampleFill sampleTrace sample mapNote holding mapTip saveScan
    tab-garden gardenPet gardenFace tasteMark gardenName tasteLog tasteReply seeds feedCrop terrace gardenSites beds gardenStatus gardenBatch
    tab-shelf collection volumes findRole gridMode collectionID deckHint bookcase indexTrack bookFill bookMarker bookSeek bookName
    bookLocation ejectVolume bookBack bookPosition bookNext readVolume useVolume tab-trial tab-model modelTouch outerMarks assembly
    fileIndex modelLatin modelCode modelName modelToMap modelGreeting modelHall modelTraits openArt modelApply modelReset headAngle
    angleValue modelThumbnails tab-archive poster registry terrain archiveCode latinName displayName greeting applyRole guideBtn plate
    plateNo printBack sprite portrait printFront stampId prevRole folioNow folioTotal nextRole roster portableBadge versionText currentPet toast`.split(/\s+/));
  for (const file of ['shell.css', 'shelf.css', 'cassette.css', 'machine.css', 'responsive.css', 'transitions.css', 'cassette.js', 'shelf.js']) {
    assert.doesNotMatch(atlas(file), /@import|(?:https?:)?\/\/[^\s/]+\.[a-z]+\b|\b(?:fetch|WebSocket|XMLHttpRequest)\s*\(/i, file);
  }
  const css = file => atlas(file + '.css').replace(/[\s"']/g, '');
  for (const file of ['shell', 'shelf', 'cassette']) assert.ok(css(file).includes(':focus-visible'), file);
  for (const file of ['shell', 'shelf']) assert.ok(css(file).includes('font-variant-numeric:tabular-nums'), file);
  for (const file of ['responsive', 'shelf', 'transitions']) {
    assert.match(css(file), /prefers-reduced-motion:reduce/);
    assert.match(css(file), /(?:html\[data-motion=off\]|html:is\(\[data-motion=off\])/);
    assert.match(css(file), /animation:none/);
  }
});

test('the foley bus limits twenty simultaneous latches and attenuates both voices and samples', async () => {
  const bundle = buildSync({
    entryPoints: [join(repo, 'assets/atlas/foley.js')], bundle: true, write: false,
    globalName: 'Foley', format: 'iife', loader: { '.wav': 'binary' },
  }).outputFiles[0].text;
  async function render(motion) {
    document.documentElement.dataset.motion = motion;
    const ctx = new OfflineAudioContext(1, 24000, 48000);
    const bus = ctx.createGain(), voices = [];
    bus.connect(ctx.destination);
    Foley.connect(bus);
    Foley.bindEffects(document.createElement('input'), true);
    const create = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => {
      const voice = create();
      voices.push(voice);
      return voice;
    };
    // Keep the noise reproducible, then force collisions in the variation picker.
    const random = Math.random;
    try {
      let seed = 23;
      Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      Foley.mechanical('lock');
      Math.random = () => .75;
      for (let i = 1; i < 20; i++) Foley.mechanical('lock');
    } finally { Math.random = random; }
    await Foley.playEffect('book');
    const pcm = (await ctx.startRendering()).getChannelData(0);
    const peak = data => 20 * Math.log10(data.reduce((p, s) => Math.max(p, Math.abs(s)), 0));
    const cents = voices.filter((_, i) => i % 3 === 0).map(v => v.detune.value);
    // The delayed latch starts at 71 ms. A unity-gain sample here clicks even below full scale.
    const at = Math.round(.071 * ctx.sampleRate);
    const spike = Math.abs(pcm[at] - (pcm[at - 1] + pcm[at + 1]) / 2);
    return { peak: peak(pcm), sample: peak(pcm.subarray(7200)), cents, spike };
  }
  await withHeadlessPage(async ({ evaluate, logs }) => {
    const mix = mode => evaluate(`(async () => {${bundle}\nreturn (${render})('${mode}')})()`);
    const full = await mix('full'), quiet = await mix('off');
    assert.equal(full.cents.length, 20);
    assert.ok(full.cents.every((n, i) => Math.abs(n) <= 25 && n !== full.cents[i - 1]));
    assert.ok(full.peak > -6 && full.peak <= -1, 'peak ' + full.peak + ' dBFS');
    assert.ok(full.spike < .05, 'one-sample impulse at the delayed latch');
    assert.ok(Math.abs(quiet.peak - full.peak + 4) < .01);
    assert.ok(Math.abs(quiet.sample - full.sample + 4) < .01);
    assert.deepEqual(logs, []);
  }, { executablePath: edge });
});

// Exercise both real entry points without depending on desktop-app.test's staged vendor directory.
function stageFixture(dir) {
  stageCompanions(repo, dir);
  buildSync({
    entryPoints: [join(repo, 'assets/atlas/entry.js')], outfile: join(dir, 'shared.js'),
    bundle: true, minify: true, target: 'chrome93', format: 'iife',
    loader: { '.html': 'text', '.css': 'text', '.wav': 'binary' },
  });
  const copy = (from, dest) => copyFileSync(join(repo, from), join(dir, dest));
  writeFileSync(join(dir, 'roster.json'), JSON.stringify({ characters: listCharacters() }));
  stageLettering(dir);
  copy('assets/desktop/lettering.js', 'lettering.js');
  copy('assets/shore/logo.svg', 'logo.svg');
  for (const name of ['coast-radio.js', 'coastline.js', 'cast-library.js', 'cast-library.css', 'island-studio.js', 'island-studio.css']) {
    copy('apps/desktop/src/' + name, name);
  }
  mkdirSync(join(dir, 'scenes'));
  for (const file of ['beacon.png', 'shores.png', 'mist.webp', 'rinascita.jpg']) copy('apps/android/scenes/' + file, 'scenes/' + file);
  for (const { id } of listCharacters()) copy('tools/character-pipeline/work/' + id + '/flat.png', id + '.png');
  const head = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + csp + '">';
  writeFileSync(join(dir, 'shared.html'), head + '<body><script src="shared.js"></script>');
  const chrome = ['kinetics', 'desktop', 'qinglan'].map(name => read('assets/shore/' + name + '.css'))
    .concat(['v38-spatial', 'shore-ui', 'shore-craft', 'coast-desktop', 'game-library'].map(name => read('apps/desktop/src/' + name + '.css')));
  const rail = settings.match(/<aside class="rail">[\s\S]*?<\/aside>/)[0];
  const top = settings.match(/<header class="top"[^>]*>[\s\S]*?<\/header>/)[0];
  writeFileSync(join(dir, 'desktop.html'), head + `
    <style>*{box-sizing:border-box;margin:0;padding:0} [hidden]{display:none!important} ${chrome.join('\n')}</style>
    <body><div hidden><button id="castQuick"></button><span id="libraryModes"></span>
    <input id="rosterSearch"><div id="charGrid"></div></div>
    <div class="app atlas-on" data-active="shelf">${rail}<main class="main">${top}</main></div>
    <script src="glyphs.js"></script><script src="lettering.js"></script>
    <script src="coast-radio.js"></script><script src="atlas.js"></script><script src="coastline.js"></script>
    <script src="cast-library.js"></script><script src="island-studio.js"></script>`);
}

function bridge(snapshot) {
  const desktop = location.pathname.endsWith('desktop.html');
  window.addEventListener('securitypolicyviolation', e => console.error('CSP', e.violatedDirective, e.blockedURI));
  window.addEventListener('error', e => { if (e.target !== window) console.error('resource', e.target.src || e.target.href); }, true);
  const api = {
    getPortrait: async id => '/' + id + '.png',
    async update(patch) {
      Object.assign(snapshot.current, patch);
      OmniAtlas.refresh(snapshot);
      return true;
    },
    runAction() {}, onGardenChange() {}, garden: async () => null,
  };
  if (desktop) window.settingsAPI = api;
  window.__BS_CONTROL__ = { getSnapshot: () => snapshot };
  localStorage.setItem('omni-ui-motion', 'off');
  window.mountShelf = async () => {
    const radio = document.createElement('div');
    radio.id = 'radio';
    radio.hidden = true;
    radio.innerHTML = '<div class="bars" style="--pos:0%"></div>';
    document.body.append(radio);
    if (desktop) {
      document.querySelector('.coastBrand').innerHTML = '<img alt="黑海岸终端" src="logo.svg">';
      document.querySelector('#mainNav .active').classList.remove('active');
      document.querySelector('#mainNav [data-tab=roster]').classList.add('active');
      document.querySelector('#crumbName').textContent = '角色库';
      document.querySelector('#versionText').textContent = 'v' + snapshot.version;
      document.querySelector('#mainPetName').textContent = snapshot.characters[0].name;
      document.querySelector('#mainFace').src = await api.getPortrait(snapshot.current.character);
    }
    OmniAtlas.open('shelf', { ...snapshot, mobile: !desktop }, api);
    const host = document.getElementById('omni-atlas');
    const root = host.shadowRoot;
    window.$ = sel => root.querySelector(sel);
    window.settle = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
    window.theme = (theme, tone, motion = 'off') => {
      if (desktop) document.querySelector('#btnQuickTone').textContent = theme === 'paper' ? '纸面' : tone === 'low' ? '低亮' : '柔光';
      for (const el of [document.documentElement, host]) Object.assign(el.dataset, { theme, tone, motion });
      dispatchEvent(new Event('v37-prefs'));
    };
    theme('qinglan', 'soft');
    await Promise.all([...root.querySelectorAll('link[rel=stylesheet]')].map(link => link.sheet || new Promise((resolve, reject) => {
      link.onload = resolve; link.onerror = () => reject(Error(link.href));
    })));
    await settle();
    await Promise.all([...root.querySelectorAll('.porthole img')].map(img => img.decode()));
    await document.fonts.ready;
    return settle();
  };
}

// Runs in the real shadow tree. Measure flat labels before perspective projection,
// then test their projected assemblies against the visible stage.
function inspect(state) {
  const problems = [];
  const shelf = $('#tab-shelf'), row = $('#bookcase');
  const root = shelf.getRootNode();
  const all = selector => [...root.querySelectorAll(selector)].filter(el => el.getClientRects().length);
  const label = el => el.id || el.className || el.textContent.trim().slice(0, 24);
  const box = el => el.getBoundingClientRect();
  const inside = (el, parent) => {
    const a = box(el), b = box(parent);
    if (a.left < b.left - 1 || a.top < b.top - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 1) {
      problems.push(label(el) + ' clipped by ' + label(parent));
    }
  };
  function separate(selector) {
    const group = all(selector);
    for (const [i, el] of group.entries()) for (const other of group.slice(i + 1)) {
      const a = box(el), b = box(other);
      if (Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1) {
        problems.push(label(el) + ' overlaps ' + label(other));
      }
    }
  }
  const expected = state === 'shelf' || state === 'grid' ? 'boxed' : state;
  if (row.dataset.transport !== expected || row.classList.contains('covers') !== (state === 'grid')) {
    problems.push('unexpected transport ' + row.dataset.transport);
  }
  const selected = $('.volume[aria-pressed=true]');
  if (!selected?.querySelector('img').naturalWidth) problems.push('missing portrait');
  if (shelf.getAnimations({subtree:true}).some(a => a.playState === 'running')) problems.push('motion while off');
  if (document.documentElement.scrollWidth > innerWidth || shelf.scrollWidth > shelf.clientWidth + 1) problems.push('horizontal overflow');
  for (const el of all('.library-head,.library-rule,#bookcase,#indexTrack,.shelf-foot,.shelf-tools > *,#tab-shelf button:not(.volume)')) inside(el, shelf);
  separate('.mast > *');
  separate('.mast button');
  separate('.library-title,.shelf-tools > *');
  separate('.library-head,.library-rule,#bookcase,.shelf-foot');
  separate('.volume-info,.shelf-foot button,#bookPosition,#indexTrack');
  separate('#bookName,#bookLocation');
  if (state === 'grid') {
    if (row.scrollWidth > row.clientWidth + 1) problems.push('grid scrolls horizontally');
    for (const el of all('.covers .volume')) {
      if (box(el).top < box(row).bottom - 1 && box(el).bottom > box(row).top + 1) inside(el, row);
    }
  } else if (state === 'shelf') {
    for (const el of all('.volume:not([inert]) :is(.caseFace,.caseSide,.caseCap)')) inside(el, row);
  } else {
    for (const el of all('.housing,.deckReadout,.handling .jacket')) inside(el, row);
    if (state === 'bench') separate('.handling .jacket,.housing');
    if (!$('.deckReadout').textContent) problems.push('empty readout');
  }
  const captions = '.mast button,.brand h1,.brand small,.app>footer span,.library-title h2,.library-title small,' +
    '.shelf-tools button,.library-modes button,#volumes,#collectionID,#deckHint,#bookName,#bookLocation,' +
    '.shelf-foot button,#bookPosition,.deckReadout,.deckTop,.caseHeader,.caseTitle,.caseSide strong,.caseFace small,' +
    '.tapeText small,.tapeText strong,.edition';
  for (const el of all(captions)) {
    if (el.clientWidth && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
      problems.push(label(el) + ' overflows ' + el.textContent.trim().slice(0, 25));
    }
  }
  for (const el of all('#volumes,#bookPosition,#repairTape b,.caseSide span,.caseHeader,.caseFace small,.tapeText small,.deckTop,.deckReadout,#versionText')) {
    if (!getComputedStyle(el).fontVariantNumeric.includes('tabular-nums')) problems.push(label(el) + ' lacks tabular figures');
  }
  // Compare rendered text to its nearest opaque backing. On the metal and
  // graphite gradients use the least favourable base, not the highlight.
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  function luminance(color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].reduce((sum, v, i) => {
      const n = v / 255;
      return sum + [.2126, .7152, .0722][i] * (n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
    }, 0);
  }
  for (const el of all(captions + ',#collection,#findRole,#repairTape b,.caseSide span,.tapeMark')) {
    if (!el.textContent.trim() && el.id !== 'findRole') continue;
    if (el.closest('.volume') && !selected.contains(el)) continue;
    const fg = getComputedStyle(el, el.id === 'findRole' ? '::placeholder' : null).color;
    let bg;
    if (el.closest('.caseFace')) bg = getComputedStyle(row).getPropertyValue('--graphite');
    else if (el.closest('.caseSide,.deckTop')) bg = getComputedStyle(row).getPropertyValue('--alloy');
    else for (let parent = el; parent; parent = parent.parentElement) {
      const color = getComputedStyle(parent).backgroundColor;
      if (color !== 'rgba(0, 0, 0, 0)') { bg = color; break; }
    }
    const a = luminance(fg), b = luminance(bg);
    const ratio = (Math.max(a,b) + .05) / (Math.min(a,b) + .05);
    if (!bg || ratio < 4.5) problems.push(label(el) + ' contrast ' + ratio.toFixed(2) + ' ' + fg + '/' + bg);
  }
  return [...new Set(problems)];
}

async function exerciseControls({ send, evaluate }, shell) {
  // A real keyboard event puts Edge in keyboard modality before focus is moved.
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  }
  assert.deepEqual(await evaluate(`(() => {
    const missing = [];
    const root = $('#tab-shelf').getRootNode();
    for (const el of root.querySelectorAll('.mast button, #tab-shelf :is(button,input,select):enabled')) {
      if (!el.clientWidth || el.tabIndex < 0 || el.inert) continue;
      el.focus({preventScroll:true});
      const outline = el.matches('select,input') ? el.parentElement :
        el.matches('.volume') ? el.querySelector('.caseFace') : el;
      const css = getComputedStyle(outline);
      if (!el.matches(':focus-visible') || css.outlineStyle === 'none' || parseFloat(css.outlineWidth) < 2) {
        missing.push(el.id || el.className);
      }
    }
    return missing;
  })()`), []);
  if (shell === 'desktop') {
    const edition = await evaluate(`(async () => {
      theme('qinglan','soft','full');
      await settle();
      const tape = $('.volume[aria-pressed=true]');
      tape.dataset.rank = '3';
      tape.focus({preventScroll:true});
      await settle();
      const material = [...tape.querySelectorAll('.caseFace,.jacket')].map(el => {
        const s = getComputedStyle(el);
        return [s.backgroundImage, s.borderTopWidth, s.borderTopColor, s.boxShadow];
      });
      const sweeps = tape.getAnimations({subtree:true}).filter(a => a.animationName === 'foil-sweep');
      const timing = sweeps.map(a => [a.effect.pseudoElement, a.effect.getTiming().duration, a.effect.getTiming().iterations]);
      await Promise.all(sweeps.filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished));
      const idle = $('#bookcase').getAnimations({subtree:true}).length;
      theme('qinglan','soft','off');
      await settle();
      return {material, timing, idle};
    })()`);
    assert.equal(edition.material.length, 2);
    assert.deepEqual(edition.material[0], edition.material[1]);
    const [surface, width, edge, bevel] = edition.material[0];
    assert.match(surface, /160deg.*rgb\(29, 35, 43\) 58%/);
    assert.equal(width, '1px');
    assert.match(edge, /oklab\(.*0\.55\)/);
    assert.match(bevel, /0\.08\).*1px.*inset/);
    assert.deepEqual(edition.timing, [['::after', 900, 1]]);
    assert.equal(edition.idle, 0);
  }
  const seek = query => evaluate(`$('#findRole').value=${JSON.stringify(query)};
    $('#findRole').dispatchEvent(new Event('input', {bubbles:true}));settle()`);
  await seek('no-such-tape');
  assert.deepEqual(await evaluate(`[$('#bookPosition').textContent,$('#bookcase').dataset.transport,
    [...$('.shelf-foot').querySelectorAll('button')].every(b=>b.disabled),
    getComputedStyle($('#useVolume')).backgroundColor === getComputedStyle($('#readVolume')).backgroundColor]`),
  ['00 / 00', 'boxed', true, true]);
  await seek('');
  await evaluate(`theme('dark','soft','full');$('#bookNext').click();settle()`);
  assert.equal(await evaluate(`getComputedStyle($('#tab-shelf')).backgroundColor`), 'rgb(30, 32, 35)');
  await evaluate(`document.documentElement.dataset.motion='off';settle()`);
  assert.equal(await evaluate(`$('#tab-shelf').hasAttribute('data-still') &&
    !$('#tab-shelf').getAnimations({subtree:true}).some(a=>a.playState==='running')`), true);
  await evaluate(`$('#bookBack').click();theme('qinglan','soft','full');settle()`);
  const reverse = await evaluate(`(async () => {
    const row = $('#bookcase'), put = $('#ejectVolume');
    put.click();
    await settle();
    put.click();
    const from = row.dataset.transport;
    const tape = $('.handling .carriage'), pose = tape.style.transform;
    put.click();
    return [from, row.dataset.transport, !!pose && tape === $('.handling .carriage') && pose === tape.style.transform];
  })()`);
  assert.deepEqual(reverse, ['return', 'bench', true]);
  const loaded = await evaluate(`(async () => {
    $('#useVolume').click();
    const deadline = performance.now() + 4000;
    while ($('#bookcase').dataset.transport !== 'loaded' && performance.now() < deadline) await settle();
    const bar = $('#bookcase .meter i');
    const level = () => new DOMMatrixReadOnly(getComputedStyle(bar).transform).d;
    const silent = level();
    bar.style.setProperty('--vu-level', '.375');
    const signal = level();
    bar.style.removeProperty('--vu-level');
    return [$('#bookcase').dataset.transport, silent, signal, level(), bar.getAnimations().length];
  })()`);
  assert.deepEqual(loaded, ['loaded', 0, .375, 0, 0]);
  const reels = (playing, position) => evaluate(`(async () => {
    const radio = document.getElementById('radio');
    radio.classList.toggle('playing', ${playing});
    radio.querySelector('.bars').style.setProperty('--pos', '${position}%');
    await settle();
    const animations = $('#bookcase').getAnimations({subtree:true});
    const loops = animations.filter(a => a.effect.getTiming().iterations === Infinity).length;
    const hubs = [...$('.handling').querySelectorAll('.winder i')];
    const turning = hubs.filter(el => el.getAnimations().some(a => a.playState === 'running')).length;
    await Promise.all(hubs.flatMap(el => el.getAnimations().filter(a =>
      a.effect.getTiming().iterations !== Infinity).map(a => a.finished)));
    return [$('#atlasMusic').getAttribute('aria-pressed'), loops, turning,
      ...hubs.map(el => getComputedStyle(el).transform)];
  })()`);
  const idle = await reels(false, 0);
  assert.deepEqual(idle.slice(0, 3), ['false', 0, 0]);
  assert.deepEqual(await reels(true, 0), ['true', 0, 0, ...idle.slice(3)], 'a stalled player stays still');
  const moving = await reels(true, .25);
  assert.deepEqual(moving.slice(0, 3), ['true', 0, 2]);
  assert.notEqual(moving[3], moving[4], 'the two reels turn at different speeds');
  assert.deepEqual(await reels(false, .5), ['false', 0, 0, ...moving.slice(3)], 'pause holds the last angles');
  await reels(true, .75);
  for (const mode of ['reduce', 'no-preference']) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: mode }] });
    if (mode === 'no-preference') await evaluate("document.documentElement.dataset.motion='off'");
    await evaluate('settle()');
    assert.deepEqual(await evaluate(`[$('#tab-shelf').hasAttribute('data-still'), $('#bookcase').dataset.transport,
      $('#bookcase').getAnimations({subtree:true}).length]`), [true, 'loaded', 0]);
  }
}

test('Edge renders the shared Atlas and Windows tape deck in all three sizes and themes', async t => {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required on Windows');
  const failures = new Set();
  const dir = mkdtempSync(join(tmpdir(), 'atlas-cassette-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  if (captureDir) mkdirSync(captureDir, { recursive: true });
  stageFixture(dir);
  const snapshot = {
    characters: listCharacters().map(({ id, gameId, nameZh, nameEn }) => ({ id, name: nameZh, nameEn, gameId, builtin: true })),
    games: listGames().map(({ id, nameZh }) => ({ id, nameZh })),
    current: { character: 'shorekeeper' }, version: '3.18.0',
  };
  await withHeadlessPage(async ({ send, navigate, setViewport, evaluate, screenshot, logs }) => {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + bridge + ')(' + JSON.stringify(snapshot) + ')' });
    for (const shell of ['desktop', 'shared']) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await navigate('/' + shell + '.html');
      assert.deepEqual(logs, []);
      await evaluate('mountShelf()');
      assert.deepEqual(logs, []);
      for (const [width, height] of views) {
        await setViewport(width, height);
        const backgrounds = new Set(), spines = new Set();
        for (const [name, [theme, tone]] of Object.entries(themes)) {
          await evaluate(`theme("${theme}", "${tone}"); settle()`);
          const [background, spine] = await evaluate(`['#tab-shelf','.caseSide'].map(s => getComputedStyle($(s)).backgroundColor)`);
          backgrounds.add(background); spines.add(spine);
          for (const [state, action] of [['shelf', ''], ['bench', '#ejectVolume'], ['loaded', '#useVolume'], ['grid', '#gridMode']]) {
            if (action) await evaluate(`$("${action}").click();settle()`);
            await evaluate('settle()');
            const issues = await evaluate('(' + inspect + ')("' + state + '")');
            for (const issue of issues) failures.add(shell + '/' + width + '/' + name + '/' + state + ': ' + issue);
            const png = await screenshot();
            assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
            if (captureDir) writeFileSync(join(captureDir, [shell, width, name, state].join('-') + '.png'), png);
          }
          await evaluate('$("#gridMode").click();settle()');
        }
        assert.equal(backgrounds.size, 3, 'shell themes');
        assert.equal(spines.size, 3, 'sleeve themes');
      }
      await exerciseControls({ send, evaluate }, shell);
      assert.deepEqual(logs, []);
      assert.deepEqual(await evaluate(`performance.getEntriesByType('resource').map(r => new URL(r.name))
        .filter(url => url.origin !== location.origin && url.protocol !== 'data:').map(String)`), []);
    }
    assert.deepEqual([...failures], []);
  }, { executablePath: edge, rootDir: dir, width: 1440, height: 900 });
});
