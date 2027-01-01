import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { listCharacters, listGames } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const desktop = file => new URL('../apps/desktop/' + file, import.meta.url);
const read = file => readFileSync(desktop(file), 'utf8');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
const sizes = [[1440, 900], [1024, 768], [850, 700]];
const themes = {
  qinglan: ['qinglan', 'soft', '#f4f9fc', '#fbfdfe'],
  paper: ['paper', 'soft', '#faf9f5', '#fffefa'],
  low: ['qinglan', 'low', '#202225', '#282b2f'],
};
// Set CONTROL_SHELL_SHOTS_DIR to a temporary directory for visual review.
// Normal test runs verify the PNGs in memory and leave no snapshots in Git.
const shots = process.env.CONTROL_SHELL_SHOTS_DIR;

test('shell styles keep the three theme, keyboard, numeric and motion contracts offline', () => {
  for (const file of ['shore-ui.css', 'shore-craft.css', 'v38-spatial.css', 'coastline.css', 'tide-views.css',
    'shore-craft.js', 'coastline.js', 'tide-views.js']) {
    const source = read('src/' + file);
    assert.doesNotMatch(source, /(?:url\(\s*|@import\s+|(?:src|href)\s*=\s*|fetch\(\s*)["']?(?:https?:)?\/\//i, file);
    if (!file.endsWith('.css')) continue;
    const css = source.replaceAll(/[\s"']/g, '');
    const motion = file === 'v38-spatial.css' || file === 'shore-ui.css'
      ? ['prefers-reduced-motion:reduce', '[data-motion=off]'] : [];
    for (const rule of ['[data-theme=paper]', '[data-tone=low]', ':focus-visible', 'tabular-nums', ...motion]) {
      assert.ok(css.includes(rule), file + ' missing ' + rule);
    }
  }
  const calm = read('src/v38-spatial.css').replaceAll(/[\s"']/g, '').split('@layershore-calm{')[1];
  for (const token of ['html[data-motion=reduced]', 'html[data-motion=off]', 'prefers-reduced-motion:reduce',
    '@containerstyle(--shore-calm:1)', 'aside.rail', 'header.top', '#pages>.tab', 'dialog.ts-view', '.v38-drawer',
    '#castShelf', 'animation:none!important', 'translate:none!important', 'scale:none!important', 'rotate:none!important',
    'scroll-behavior:auto!important', 'transition-property:opacity,color,background-color,border-color,outline-color!important',
    'transition-duration:var(--d-fade-calm)!important', 'transition-timing-function:linear!important', 'transition-delay:0s!important']) {
    assert.ok(calm?.includes(token), 'missing shell motion rule ' + token);
  }
});

// Load settings.html, its real script order and the local character packs.
// Only the Electron bridge is replaced. No personal profile or audio is used.
function fixture() {
  const games = listGames().map(g => ({ ...g, name: g.nameZh }));
  const characters = listCharacters().map(c => ({
    id: c.id, name: c.nameZh, nameEn: c.nameEn, gameId: c.gameId, greet: c.greet,
    gameName: games.find(g => g.id === c.gameId).name, builtin: true, packVersion: 1, pack: c.packRelPath,
  }));
  return {
    version: JSON.parse(read('package.json')).version, capabilities: { windows: false }, games, characters,
    current: { character: characters[0].id, size: 240, maxFps: 60, bridgePort: 15777, sfxMute: true,
      llmConfig: { provider: 'openai', baseUrl: '', model: '' } },
  };
}

function install(snapshot) {
  const errors = [];
  window.addEventListener('error', e => errors.push(e.message || e.target?.src?.slice(0, 128) || e.target?.href), true);
  window.addEventListener('securitypolicyviolation', e => errors.push('CSP ' + e.blockedURI));
  for (const key of ['motion', 'opening', 'planet']) localStorage.setItem('omni-ui-' + key, 'off');
  const pack = async id => (await fetch('/' + snapshot.characters.find(c => c.id === id).pack)).json();
  const portraits = new Map();
  window.settingsAPI = {
    getSnapshot: async () => snapshot, getModel: pack,
    getPortrait(id) {
      if (!portraits.has(id)) portraits.set(id, pack(id).then(({ layers }) => layers.flat || layers.face));
      return portraits.get(id);
    },
    github: async () => ({ phase: 'idle' }), garden: async () => ({}), haven: async () => null,
    arcadeFiles: async () => null, ambient() {}, music() {}, onPage() {}, onChanged() {}, onVisibility() {},
    onRenderPause() {}, onMusic() {}, onInputCounts() {}, onUpdateProgress() {}, onAmbient() {},
    onAccountChange() {}, onVideoChange() {}, onHaven() {}, onGardenChange() {},
  };
  const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
  const until = async (ready, label) => {
    const start = performance.now();
    while (!ready()) {
      if (performance.now() - start > 15000) throw Error('Timed out waiting for ' + label + ': ' + errors.join(', '));
      await frame();
    }
    await frame();
  };
  const q = selector => document.querySelector(selector);
  window.shellQA = { errors, q, frame, until, click(selector) {
    const button = q(selector);
    button.focus({ preventScroll: true });
    button.click();
    return frame();
  } };
}

async function checkTransitions(motion, systemReduced) {
  const { q, frame } = shellQA;
  ShoreKinetics.setPref('motion', motion);
  await frame();
  const calm = systemReduced || motion !== 'full';
  const effects = el => el.getAnimations().map(animation => {
    const { effect } = animation;
    const frames = effect.getKeyframes();
    if (frames.some(f => f.translate || f.transform || f.scale || f.rotate)) throw Error('View entry moved its contents');
    if (calm && (!(animation instanceof CSSTransition) || animation.transitionProperty !== 'opacity' ||
        effect.getTiming().easing !== 'linear' || effect.getComputedTiming().endTime > 160))
      throw Error('Unexpected calm view animation on ' + el.id);
    return [frames[0].opacity, frames.at(-1).opacity, effect.getTiming().duration];
  });
  const exitEffects = el => el.getAnimations().flatMap(animation => {
    const { effect } = animation;
    const frames = effect.getKeyframes();
    if (frames.some(f => f.translate || f.transform || f.scale || f.rotate)) throw Error('View exit moved its contents');
    if (!(animation instanceof CSSTransition) ||
        !['opacity', 'overlay', 'display'].includes(animation.transitionProperty))
      throw Error('Unexpected view exit animation ' + (animation.transitionProperty || animation.constructor.name));
    if (animation.transitionProperty !== 'opacity') return [];
    if (calm && (effect.getTiming().easing !== 'linear' || effect.getComputedTiming().endTime > 160))
      throw Error('Unexpected calm view exit animation');
    return [[frames[0].opacity, frames.at(-1).opacity, effect.getTiming().duration]];
  });
  const route = async id => {
    window.__BS_CONTROL__.openPage(id);
    await Promise.resolve(); // allow the route observer to retune the existing WAAPI effect
    return effects(q('#tab-' + id));
  };
  const roster = await route('roster');
  const home = await route('home');
  const stale = effects(q('#tab-roster'));
  q('#tsStudio').focus();
  const first = TideViews.show('testView', 'First');
  const entry = effects(first.el);
  const second = TideViews.show('testCover', 'Second');
  const cover = effects(second.el);
  const covered = effects(first.el);
  if (systemReduced && !TideViews.reduced()) throw Error('OS motion preference ignored');
  second.close();
  const resumed = effects(first.el);
  first.close();
  const focus = document.activeElement.id;
  await Promise.allSettled(first.el.getAnimations().map(a => a.finished));
  await Promise.resolve();
  const live = TideViews.show('testView', 'Live');
  await Promise.allSettled(live.el.getAnimations().map(a => a.finished));
  live.close();
  const exit = exitEffects(live.el);
  const closing = live.el.isConnected && live.el.dataset.closing === 'true' &&
    live.el.inert && !live.el.hasAttribute('id');
  const reopened = TideViews.show('testView', 'Reopened');
  const canReopen = !!reopened && reopened.el !== live.el && q('#testView') === reopened.el && live.el.isConnected;
  reopened?.close();
  await Promise.allSettled([...document.querySelectorAll('dialog.ts-view')]
    .flatMap(el => el.getAnimations().map(a => a.finished)));
  await Promise.resolve();
  const unmounted = !live.el.isConnected && !reopened?.el.isConnected && !q('dialog.ts-view');
  if (!closing || !canReopen || !unmounted)
    throw Error(`Dialog exit lifecycle failed: closing=${closing} reopen=${canReopen} unmounted=${unmounted}`);
  return { roster, home, entry, cover, exit, stale, covered, resumed, focus: document.activeElement.id || focus };
}

async function checkStack() {
  const { q, frame } = shellQA;
  const root = document.documentElement;
  const calls = [];
  q('#tsStudio').focus();
  const open = id => {
    const view = TideViews.show(id, id);
    view.pause = () => calls.push('pause ' + id);
    view.resume = () => calls.push('resume ' + id);
    return view;
  };
  const a = open('first');
  const b = open('second');
  const duplicate = TideViews.show('second', 'Duplicate');
  root.setAttribute('data-window-hidden', '');
  await frame();
  const hidden = !a.visible() && !b.visible();
  root.removeAttribute('data-window-hidden');
  await frame();
  a.close(); // a suspended view may finish asynchronously
  const kept = document.activeElement === b.el && b.visible() && a.signal.aborted;
  b.close();
  const focus = document.activeElement.id;
  const syncClean = b.signal.aborted && !root.hasAttribute('data-ts-view') &&
    !a.el.isConnected && !q('dialog.ts-view:not([data-closing])');
  await Promise.allSettled([...document.querySelectorAll('dialog.ts-view')]
    .flatMap(el => el.getAnimations().map(x => x.finished)));
  await Promise.resolve();
  const afterFade = !q('dialog.ts-view');
  const c = TideViews.show('third', 'third');
  await Promise.allSettled(c.el.getAnimations().map(x => x.finished));
  c.close();
  const midFade = c.el.isConnected && c.el.dataset.closing === 'true';
  root.setAttribute('data-window-hidden', '');
  await Promise.resolve();
  const hiddenDrop = !c.el.isConnected && !q('dialog.ts-view');
  root.removeAttribute('data-window-hidden');
  return { calls, hidden, kept, duplicate: !!duplicate, focus,
    clean: syncClean && afterFade && midFade && hiddenDrop && document.activeElement.id === focus };
}

// Check actual painted text and container edges. The avatar carousel and the
// roster scroll intentionally, so check their viewports rather than their tracks.
function inspect(state, [theme, tone, chrome, panel]) {
  const { q } = shellQA;
  const root = document.documentElement;
  const issues = [];
  const check = (value, label) => { if (!value) issues.push(label); };
  const css = s => getComputedStyle(q(s));
  const rect = s => q(s).getBoundingClientRect();
  const token = name => css('html').getPropertyValue('--' + name).trim();
  const rgb = hex => 'rgb(' + hex.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(', ') + ')';
  const luminance = color => {
    const [r, g, b] = color.match(/\d+/g).map(Number).map(v => v / 255)
      .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const readable = (selector, bg) => {
    const a = luminance(css(selector).color), b = luminance(bg);
    check((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5, selector + ' contrast');
  };
  const fit = (...selectors) => {
    for (const s of selectors) {
      const r = rect(s);
      check(r.width && r.height && r.top >= -1 && r.left >= -1 &&
        r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, s + ' outside viewport');
      check(q(s).scrollWidth <= q(s).clientWidth, s + ' horizontal overflow');
    }
  };
  const separate = (...selectors) => {
    selectors.forEach((s, i) => {
      const a = rect(s);
      for (const other of selectors.slice(i + 1)) {
        const b = rect(other);
        check(a.right <= b.left + .5 || b.right <= a.left + .5 || a.bottom <= b.top + .5 ||
          b.bottom <= a.top + .5, s + ' overlaps ' + other);
      }
    });
  };
  check(root.scrollWidth <= innerWidth && root.scrollHeight <= innerHeight, 'root overflow');
  check(root.dataset.theme === theme && root.dataset.tone === tone, 'theme not applied');
  check(token('shell-header') === chrome && token('shell-float') === panel, 'surface palette');
  if (['home', 'roster', 'appearance'].includes(state)) {
    fit('.app', 'aside.rail', '#mainNav', '#findAnything', '#railMainPet', '#versionText', 'header.top',
      '#topTools', '#pages', '#tab-' + state);
    separate('aside.rail', 'header.top', '#pages');
    separate('header.top .crumb', '#topTools');
    separate('#spot', '#btnAmbientPill', '#btnNotes', '#btnQuickTone', '#shoreMore', '#immerse', '#closeBtn');
    separate('#mainNav', '#findAnything', '#railMainPet', '#versionText');
    const active = '#mainNav [aria-current=page]';
    check(q(active).dataset.tab === state && Math.abs(rect(active).top - rect('#v38DockVernier').top) < 1,
      'navigation locator');
    check(css(active).backgroundColor === rgb(token('tide-active')), 'navigation fill');
    check(css('header.top').backgroundColor === rgb(chrome), 'header fill');
    for (const button of document.querySelectorAll('#mainNav .nav-item')) {
      const range = document.createRange();
      range.selectNodeContents(button.querySelector('.nav-copy b'));
      const label = range.getBoundingClientRect();
      const badge = button.querySelector('.n');
      if (badge) {
        range.selectNodeContents(badge);
        check(label.right + 4 <= range.getBoundingClientRect().left, button.dataset.tab + ' badge spacing');
      }
    }
  }
  if (state === 'home') {
    for (const [name, shared] of Object.entries({ ink: 'ink', note: 'note', accent: 'accent', line: 'line',
      stroke: 'edge', card: 'card', key: 'key', hover: 'hover', shadow: 'shadow' })) {
      check(token('shell-' + name) && token('shell-' + name) === token('tide-' + shared), 'shell-' + name);
    }
    for (const s of ['#mainNav .n', '#versionText', '#localWatch', '#onlineTime', '#bondLv', '#v38CrysNum',
      '#v38StreakNum', '#v38PomoClock', '#tsStudio', '#imMeta', '#imFocusClock']) {
      check(css(s).fontVariantNumeric.includes('tabular-nums'), s + ' numerals');
    }
    fit('.hero-l', '#partnerName', '#stage .paren', '#bank', '.parade', '#radio', '#tsStudio', '#toCast');
    separate('.hero-l', '#petbox', '#stage .paren', '#bank');
    separate('#priorPet', '.parade', '#nextPet', '#tsStudio', '#toCast', '#radio');
    readable('#localWatch', rgb(panel));
    readable('#mainNav .n', css('#mainNav .active').backgroundColor);
    readable('#versionText', rgb(chrome));
  }
  const surfaces = {
    shelf: ['#castShelf', '#castShelf h2', '.shelf-close'],
    focus: ['#v38DrawerFocus', '#v38PomoClock', '.v38-mix-grid'],
    search: ['.v37-cmd', '.v37-cmd input'],
    sheet: ['#v37-sheet', '#shName', '#shClose'],
    menu: ['#shoreMorePanel', '#shoreMorePanel button'],
  };
  if (surfaces[state]) {
    const [surface, label] = surfaces[state];
    fit(...surfaces[state]);
    check(css(surface).backgroundColor === rgb(panel), surface + ' panel');
    readable(label, rgb(panel));
  }
  if (state === 'sheet') {
    readable('#shNo', rgb(panel));
    check(css('.v37-sheet-paper > .tag').opacity === '1', 'archive label faded');
    for (const s of ['#shNo', '#shCode', '#shOpen3D b']) {
      check(css(s).fontVariantNumeric.includes('tabular-nums'), s + ' numerals');
    }
  }
  if (state === 'focus') {
    separate('#v38DrawerFocus', '#petbox', '#stage .paren', '#bank');
    check(rect('#petbox').left - rect('#v38DrawerFocus').right >= 12, 'pet too close to drawer');
  }
  if (state === 'immersive') {
    fit('#immerseDock', '#imMeta', '#imExit');
    separate('#imMeta', '#imMusic', '#imExit');
    readable('#imExit', css('#imExit').backgroundColor);
  }
  if (state === 'appearance') {
    fit('#tab-appearance .phead', '#appearanceIndex');
    separate('#tab-appearance .phead', '#appearanceIndex');
  }
  if (state === 'roster') {
    fit('#tab-roster .phead', '#tsRosterHall');
    check(q('#charGrid').scrollWidth <= q('#charGrid').clientWidth, 'roster overflow');
  }
  if (state === 'studio' || state === 'hall') {
    const view = state === 'studio' ? '#tsSwitch' : '#tsHall';
    fit(view);
    check(rect(view).width === innerWidth && rect(view).height === innerHeight, 'full-window view');
    check(css(view).backgroundColor === rgb(chrome), view + ' frame');
    check(q(view).matches(':modal') && q(view).dataset.suspended === 'false', 'inactive top view');
    if (state === 'hall') check(q('#tsSwitch').dataset.suspended === 'true', 'studio still active');
  }
  return issues;
}

test('Edge renders the production shell and routes focus through stacked views in every theme and size', async () => {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required for the Windows visual regression');
  if (shots) mkdirSync(shots, { recursive: true });
  const snapshot = fixture();
  await withHeadlessPage(async ({ send, evaluate, navigate, setViewport, screenshot, logs }) => {
    const run = (fn, ...args) => evaluate('(' + fn + ')(...' + JSON.stringify(args) + ')');
    const media = value => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
    const key = async (key, windowsVirtualKeyCode) => {
      for (const type of ['keyDown', 'keyUp']) {
        await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode });
      }
      await evaluate('shellQA.frame()');
    };
    await media('no-preference');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + install + ')(' + JSON.stringify(snapshot) + ')' });
    // desktop-app.test.mjs restages vendor/ in parallel. Never start a second writer.
    const assets = ['bot-avatar.js', 'glyphs.js', 'lettering.js', 'atlas.js', 'field.js', 'mobius-field.js',
      'logo.svg', 'app-icon.png'].map(file => desktop('vendor/' + file));
    const deadline = Date.now() + 20000;
    while (!assets.every(existsSync)) {
      assert.ok(Date.now() < deadline, 'Run node apps/desktop/scripts/stage-assets.mjs before the desktop tests');
      await delay(50);
    }
    await navigate('/apps/desktop/src/settings.html');
    await run(async count => {
      await document.fonts.ready;
      const { q, until } = shellQA;
      await until(() => q('#companion[rig]') && q('#partnerName svg') && q('#mainFace').naturalWidth &&
        document.querySelectorAll('#quickCast img').length === count && q('#quickCast img').naturalWidth, 'companion');
    }, snapshot.characters.length);

    const page = [['0.72', '1', 150]], view = [['0', '1', 140]], exit = [['1', '0', 140]];
    const still = { stale: [], covered: [], resumed: [], focus: 'tsStudio' };
    assert.deepEqual(await run(checkTransitions, 'full', false),
      { ...still, roster: page, home: page, entry: view, cover: view, exit });
    for (const [mode, reduced] of [['reduced', false], ['off', false], ['full', true]]) {
      if (reduced) await media('reduce');
      const duration = mode === 'off' ? 80 : 120;
      const fade = [['0', '1', duration]], out = [['1', '0', duration]];
      assert.deepEqual(await run(checkTransitions, mode, reduced),
        { ...still, roster: [], home: [], entry: fade, cover: fade, exit: out }, mode + ', system reduce=' + reduced);
    }
    await evaluate("ShoreKinetics.setPref('motion', 'off')");
    await media('no-preference');
    assert.deepEqual(await run(checkStack), {
      calls: ['pause first', 'pause second', 'resume second'], hidden: true, duplicate: false,
      kept: true, clean: true, focus: 'tsStudio',
    });
    await key('Tab', 9);
    await evaluate("shellQA.q('#mainNav [data-tab=home]').focus()");
    await key('ArrowDown', 40);
    assert.ok(await run(() => document.activeElement.matches('#mainNav [data-tab=games]:focus-visible') &&
      parseFloat(getComputedStyle(document.activeElement).outlineWidth) >= 2 &&
      shellQA.q('.app').dataset.active === 'home'), 'keyboard focus should not navigate until activation');

    const click = selector => evaluate('shellQA.click(' + JSON.stringify(selector) + ')');
    const problems = [];
    for (const [width, height] of sizes) {
      await setViewport(width, height);
      for (const [name, palette] of Object.entries(themes)) {
        const capture = async state => {
          const label = [name, width, state].join('-');
          // Read the final theme colors, after the actual short cross-fade.
          await run(async () => {
            await Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition)
              .map(a => a.finished));
          });
          const issues = await run(inspect, state, palette);
          if (issues.length) problems.push([label, ...issues]);
          const png = await screenshot();
          assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], label);
          if (shots) writeFileSync(join(shots, label + '.png'), png);
        };
        await run(async ([theme, tone]) => {
          ShoreKinetics.setPref('theme', theme);
          ShoreKinetics.setPref('tone', tone);
          shellQA.q('#mainNav [data-tab=home]').focus({ preventScroll: true });
          await shellQA.frame();
        }, palette);
        await capture('home');
        for (const [state, trigger, close] of [
          ['focus', '#focusPet', 'ShoreRetention.closeDrawer()'],
          ['shelf', '#castQuick', 'CastShelf.close()'],
          ['search', '#findAnything', 'ShoreUX.closeOverlays()'],
          ['menu', '#shoreMore', "shellQA.q('#shoreMore').click()"],
          ['sheet', '#showFile', "shellQA.q('#shClose').click()"],
          ['immersive', '#immerse', "shellQA.q('#imExit').click()"],
          ['roster', '#mainNav [data-tab=roster]', "shellQA.q('#mainNav [data-tab=home]').click()"],
          ['appearance', '#mainNav [data-tab=appearance]', "shellQA.q('#mainNav [data-tab=home]').click()"],
        ]) {
          await click(trigger);
          await capture(state);
          await evaluate(close + '; shellQA.frame()');
        }
        await click('#tsStudio');
        await run(() => shellQA.until(() => shellQA.q('#tsSwitch')?.firstElementChild?.shadowRoot?.querySelector('#exit'), 'studio'));
        await capture('studio');
        await run(async () => {
          shellQA.q('#tsSwitch').firstElementChild.shadowRoot.querySelector('#exit').focus();
          ShoreHall.open('role');
          await shellQA.until(() => shellQA.q('#tsHall .hall:is(.ready,.no-gl)'), 'hall');
        });
        await capture('hall');
        await key('Escape', 27);
        assert.equal(await evaluate("shellQA.q('#tsSwitch').firstElementChild.shadowRoot.activeElement?.id"), 'exit');
        await key('Escape', 27);
        assert.equal(await evaluate('document.activeElement.id'), 'tsStudio');
      }
    }
    const errors = await run(() => [...shellQA.errors, ...performance.getEntriesByType('resource')
      .filter(r => r.responseStatus >= 400 || (/^https?:/.test(r.name) && new URL(r.name).origin !== location.origin))
      .map(r => r.name)]);
    assert.deepEqual([...errors, ...logs.filter(line => /^\[(exception|console\.(error|assert))\]/.test(line))], []);
    assert.deepEqual(problems, []);
  }, { executablePath: edge, width: sizes[0][0], height: sizes[0][1] });
});
