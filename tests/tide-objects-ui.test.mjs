import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { listCharacters } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const src = file => readFileSync(new URL('../apps/desktop/src/' + file, import.meta.url), 'utf8');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
// Set TIDE_OBJECTS_SHOTS_DIR to a temporary directory to retain all 24 PNGs.
const shots = process.env.TIDE_OBJECTS_SHOTS_DIR;
const views = [
  ['qinglan', 1440, 900, 'qinglan', 'soft'],
  ['paper', 1440, 900, 'paper', 'soft'],
  ['low', 1440, 900, 'qinglan', 'low'],
  ['compact', 1024, 600, 'qinglan', 'soft'],
];

test('TideObjects exposes only install and observes motion and visibility changes', () => {
  const source = src('tide-objects.js');
  const window = { addEventListener() {} };
  new Script(source, { filename: 'tide-objects.js' }).runInNewContext({
    window, document: { documentElement: {}, addEventListener() {} },
    matchMedia: () => ({ addEventListener() {} }), MutationObserver: class { observe() {} },
  });
  assert.deepEqual(Object.keys(window.TideObjects), ['install']);
  assert.equal(typeof window.TideObjects.install, 'function');
  for (const token of ['document.hidden', 'visibilitychange', 'data-window-hidden', 'data-motion',
    'prefers-reduced-motion', 'cancelAnimationFrame', 'lostpointercapture', 'pointercancel']) {
    assert.ok(source.includes(token), token);
  }
});

test('desktop sheets retain the shell, gesture and balance selectors in every theme', () => {
  for (const [file, selectors] of Object.entries({
    'coast-desktop.css': ['aside.rail', '#v38DockVernier', '#mainNav', '#findAnything', 'header.top', '#topTools', '#tab-home .hero-l'],
    'tide-bank.css': ['#bank', '#quickCast', '#radio', '#btnCrystalsPill', '#v38CrysNum', 'tabular-nums'],
    'tide-objects.css': ['#toCast', '.to-stack', '.to-scenic', '.to-day', '.to-vinyl', '.to-collection'],
  })) {
    const css = src(file).replaceAll(/["'\s]/g, '');
    for (const rule of [...selectors, '[data-theme=paper]', '[data-tone=low]', 'prefers-reduced-motion:reduce',
      '[data-motion=off]', '[data-window-hidden]', ':focus-visible', '-webkit-app-region:no-drag']) {
      assert.ok(css.includes(rule.replaceAll(' ', '')), file + ' missing ' + rule);
    }
  }
  assert.match(src('coast-desktop.css'), /max-height:\s*614px/);
});

// Keep the production document, stylesheet order, dynamic icons, and radio DOM.
// The isolated page replaces Electron commands with a log and never starts audio.
async function fixture(characters) {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement;
  const load = file => new Promise((resolve, reject) => {
    const css = file.endsWith('.css');
    const node = document.createElement(css ? 'link' : 'script');
    if (css) { node.rel = 'stylesheet'; node.href = file; }
    else node.src = file;
    node.onload = resolve;
    node.onerror = () => reject(Error('Missing fixture dependency ' + file));
    document.head.append(node);
  });
  for (const file of ['kinetics', 'flip', 'desktop', 'qinglan']) await load('/assets/shore/' + file + '.css');
  const calls = [];
  window.settingsAPI = { onMusic() {}, music(op) { if (op !== 'status') calls.push(['music', op]); } };
  await load('./shore-audio.js');
  await load('./coast-radio.js');
  await load('/assets/desktop/atlas.js');
  await load('/assets/desktop/lettering.js');
  await load('./shore-craft.js');
  const { mountPlayer, tracks } = await import(location.origin + '/assets/shore/player.js');
  tracks.push(...CoastRadio.added);
  const { icon } = Shore;
  mountPlayer($('#radio'), '/apps/android/', icon);
  $$('.song i').forEach((art, i) => {
    if (tracks[i].cover.startsWith('..')) art.style.backgroundImage = 'url(./landscapes/' + tracks[i].cover.split('/').pop() + ')';
  });
  await load('./tide-objects.js');
  const app = $('.app');
  root.dataset.motion = 'off';
  root.dataset.planet = 'off';
  app.dataset.land = 'points';
  const portrait = c => '/tools/character-pipeline/work/' + c.id + '/flat.png';
  $('.coastBrand').innerHTML = '<img src="/assets/shore/logo.svg" alt="黑海岸终端">';
  $('#mainFace').src = portrait(characters[0]);
  $('#mainPetName').textContent = characters[0].name;
  $('#localWatch').textContent = '17:42';
  $('#shoreLine').textContent = '我会一直在这里守望你。海面很平静，要一起去灯塔看看吗？';
  $('#homeJournalSlot').innerHTML = '<button id="shore-key">陪伴手记</button>';
  Lettering.render($('#partnerName'), characters[0].name, { tier: 'name', size: 66, animate: false });
  $('#v38CrysNum').textContent = '128640';
  $('#touchKeys').innerHTML = [['cuddle', '摸摸头'], ['cheek', '戳脸'], ['snack', '投喂']].map(([id, text]) =>
    '<button class="tile cut" data-gesture="' + id + '">' + icon(id) + '<span><b>' + text + '</b></span></button>').join('');
  $('#priorPet').innerHTML = icon('left');
  $('#nextPet').innerHTML = icon('right');
  $('#quickCast').innerHTML = characters.map((c, i) =>
    '<button data-id="' + c.id + '" aria-pressed="' + !i + '"><span class="face"><img alt="" src="' + portrait(c) + '"></span></button>').join('');
  $('#companion').style.cssText = 'display:block;width:100%;aspect-ratio:1;background:center/contain no-repeat url(' + portrait(characters[0]) + ')';
  const scenes = [['shores.png', '黑海岸 · 余晖'], ['beacon.png', '黑海岸 · 星轨'], ['mist.webp', '氤柔水境'],
    ['rinascita.jpg', '黎那汐塔'], ['coast.png', '晴空灯塔'], ['garden.png', '海风花房'], ['deck.png', '暮色电台'],
    ['beacon.png', '莫比乌斯'], ['haven-day.png', '灯塔湾 · 昼夜']];
  const sceneFile = i => (i < 4 || i === 7 ? '/apps/android/scenes/' : './landscapes/') + scenes[i][0];
  const sceneURL = i => 'url("' + sceneFile(i) + '")';
  const panel = $('#scenery'), spot = $('#spot');
  $('#vista').style.backgroundImage = sceneURL(4);
  spot.innerHTML = icon('scene') + '<span>晴空灯塔</span>' + icon('down');
  scenes.forEach(([, name], i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.setAttribute('aria-pressed', String(i === 4));
    b.style.setProperty('--photo', sceneURL(i));
    panel.append(b);
  });
  function expand(open) {
    panel.hidden = !open;
    spot.setAttribute('aria-expanded', String(open));
  }
  spot.onclick = () => expand(panel.hidden);
  // Match companion.js. Disabling the focused Apply button must not dismiss the deck.
  $('#landscape').addEventListener('focusout', e => {
    if (!e.currentTarget.contains(e.relatedTarget)) expand(false);
  });
  const close = (focus = true) => { expand(false); if (focus) spot.focus(); };
  const snapshot = { characters, current: { character: characters[0].id } };
  $('#v38StreakGrid').innerHTML = ['+60', '+80', '+100', '星铃曲', '+120', '+150', '限定星环'].map((reward, i) =>
    '<div class="v38-sday' + (i < 2 ? ' done' : i === 2 ? ' today' : '') + '"><small>DAY ' + (i + 1) +
    '</small><b>' + (i < 3 ? '✓' : '✦') + '</b><span>' + reward + '</span></div>').join('');
  $('#v38FullContracts').innerHTML = [...document.querySelectorAll('#todayTasks button')].map(task =>
    '<button class="v38-contract-row">' + task.innerHTML + '</button>').join('');
  $('#v38BtnClaimStreak').textContent = '✦ 领取第 3 日连签礼 (+80 辉晶)';
  window.ShoreRetention = { getState: () => ({ activeDates: [new Date().toLocaleDateString('sv-SE')] }) };
  TideObjects.install({
    scenes, sceneURL, sceneFile, close,
    isHome: () => app.dataset.active === 'home' && !document.hidden && !root.hasAttribute('data-window-hidden'),
    snapshot: () => snapshot, getPortrait: async c => portrait(c),
    commit(i) { calls.push(['scene', i]); close(); },
    choose(id, sign) { calls.push(['character', id, sign]); },
    toast(message) { calls.push(['toast', message]); },
  });
  $('#toCast span').textContent = '角色唱片';
  function mark(tab = 'home') {
    const active = $('#mainNav [data-tab="' + tab + '"]');
    $('#mainNav .active').classList.remove('active');
    active.classList.add('active');
    const marker = $('#v38DockVernier');
    marker.style.height = active.offsetHeight + 'px';
    marker.style.transform = 'translate3d(0,' + active.offsetTop + 'px,0)';
  }
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  window.ui = { $, $$, calls, root, mark, frames, expand, snapshot };
  await Promise.all([...document.images].filter(img => img.src && img.getClientRects().length).map(img => img.decode()));
  await document.fonts.ready;
  await frames();
}

async function loadFixture({ send, navigate, evaluate }) {
  await send('Emulation.setScriptExecutionDisabled', { value: true });
  await navigate('/apps/desktop/src/settings.html');
  await send('Emulation.setScriptExecutionDisabled', { value: false });
  const characters = listCharacters().slice(0, 14).map(({ id, nameZh: name, nameEn }) => ({ id, name, nameEn }));
  await evaluate('(' + fixture + ')(' + JSON.stringify(characters) + ')');
}

// Check the cascade Edge actually paints, including late-loaded library styles.
// Compare text against both ends of a material gradient, not just its first stop.
function inspect(area) {
  const { $, $$ } = ui;
  const errors = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };
  const box = el => el.getBoundingClientRect();
  function fit(selector) {
    const el = $(selector), rect = box(el);
    check(rect.width > 0 && rect.height > 0 && rect.left >= -1 && rect.top >= -1 &&
      rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1, selector + ' outside viewport');
    check(el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
      selector + ' overflows by ' + (el.scrollWidth - el.clientWidth) + '×' + (el.scrollHeight - el.clientHeight));
  }
  function luminance(rgb) {
    const [r, g, b] = rgb.match(/[\d.]+/g).map(n => n / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  function contrast(text, surface) {
    const style = getComputedStyle($(surface));
    const colors = (style.backgroundImage === 'none' ? style.backgroundColor : style.backgroundImage).match(/rgba?\([^)]+\)/g);
    const fg = luminance(getComputedStyle($(text)).color);
    for (const rgb of colors) {
      const bg = luminance(rgb);
      const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
      check(ratio >= 4.5, text + ' contrast ' + ratio.toFixed(2) + ' against ' + surface);
    }
  }
  if (area === 'home') {
    for (const selector of ['aside.rail', '#mainNav', '#findAnything', 'header.top', '#topTools', '#tab-home .hero-l',
      '#touchKeys', '#homeMetaBaseline', '#bank', '#radio', '#toCast']) fit(selector);
    const hero = box($('.hero-l')), dock = box($('#bank'));
    check(hero.bottom + 8 < dock.top && hero.top > box($('header.top')).bottom, 'card touches chrome');
    check(box($('#mainNav')).bottom <= box($('#findAnything')).top, 'search covers last route');
    check(box($('#topTools')).left > box($('#crumbName')).right, 'no header drag space');
    for (const selector of ['aside.rail', 'header.top', '#topTools', '#spot', '#findAnything', '#mainNav button',
      '#btnCrystalsPill', '#bank', '#toCast']) {
      const expected = ['aside.rail', 'header.top'].includes(selector) ? 'drag' : 'no-drag';
      check(getComputedStyle($(selector)).getPropertyValue('-webkit-app-region') === expected, selector + ' lost ' + expected);
    }
    const first = box($('.nav-item .nav-ico'));
    for (const item of $$('#mainNav .nav-item')) {
      const ico = box(item.querySelector('.nav-ico')), label = box(item.querySelector('.nav-copy b'));
      const number = item.querySelector('.n'), route = item.dataset.tab;
      check(item.querySelectorAll('.nav-ico svg').length === 1, route + ' missing or doubled icon');
      check(Math.abs(ico.left - first.left) < 1 && Math.abs(ico.top + ico.height / 2 - label.top - label.height / 2) < 1.5,
        route + ' misaligned icon');
      if (number) check(box(number).width > 0 && label.right < box(number).left && box(number).right <= box(item).right,
        route + ' hidden or overlapping number');
    }
    for (const tab of ['appearance', 'garden', 'home']) {
      ui.mark(tab);
      const mark = box($('#v38DockVernier')), active = box($('#mainNav .active'));
      check(Math.abs(mark.y - active.y) <= 1 && Math.abs(mark.height - active.height) <= 1, tab + ' vernier mismatch');
      const rule = getComputedStyle($('#v38DockVernier'), '::before');
      check(rule.display !== 'none' && parseFloat(rule.width) >= 2 && parseFloat(rule.height) > 10, tab + ' missing locator');
    }
    check(getComputedStyle($('#v38DockVernier')).pointerEvents === 'none', 'marker intercepts clicks');
    for (const text of ['#shoreLine', '#bondLv', '#onlineTime', '#petOrigin', '#focusPet b']) contrast(text, '.hero-l');
    contrast('#mainNav .active .n', '#mainNav .active');
    contrast('#mainNav [data-tab=appearance] .n', 'aside.rail');
    contrast('#findAnything', '#findAnything');
    contrast('#btnQuickTone', 'header.top');
    contrast('#touchKeys button b', '#touchKeys button');
    contrast('#radio .recordLabel b', '#bank');
  } else if (area === 'balance') {
    fit('#shoreMorePanel'); fit('#btnCrystalsPill');
    contrast('#v38CrysNum', '#shoreMorePanel');
    contrast('#btnCrystalsPill span:last-child', '#shoreMorePanel');
    check(getComputedStyle($('#v38CrysNum')).fontVariantNumeric === 'tabular-nums', 'proportional balance');
  } else if (area === 'scenes') {
    fit('#scenery'); fit('.to-pick');
    contrast('.to-pick span', '#scenery');
    check($('.to-sky').style.backgroundImage.includes('coast.png'), 'incorrect preview');
  } else if (area === 'records') {
    fit('.to-collection'); fit('.to-foot');
    const stage = box($('.to-stack')), record = box($('.to-record.is-front'));
    check(Math.abs(stage.left + stage.width / 2 - record.left - record.width / 2) < 1, 'off-center record');
    contrast('.to-selection strong', '.to-collection');
    contrast('.to-foot>span', '.to-collection');
  } else if (area === 'radio') {
    fit('.to-radio'); fit('.to-turntable'); fit('.to-studio');
    for (const text of ['.musicHead button:last-child', '.song:nth-child(2) b', '.trackGain output', '.to-drive span']) {
      contrast(text, '.to-radio');
    }
    check(box($('.to-vinyl')).bottom <= box($('.to-drive')).top, 'disc overlaps controls');
  } else {
    fit('#v38DrawerContracts'); fit('.to-week');
    for (const day of $$('.to-day')) {
      check(box(day.querySelector('i')).right <= box(day).right + 1, 'handle leaves track');
    }
    contrast('.to-day b', '#v38DrawerContracts');
  }
  return errors;
}

test('Edge renders home, balance and gesture surfaces', async () => {
  await withHeadlessPage(async page => {
    const { evaluate, screenshot, setViewport, logs } = page;
    await loadFixture(page);
    const errors = [];
    if (shots) mkdirSync(shots, { recursive: true });
    for (const [name, width, height, theme, tone] of views) {
      await setViewport(width, height);
      await evaluate('Object.assign(ui.root.dataset,' + JSON.stringify({ theme, tone }) + ');ui.mark();ui.frames()');
      await evaluate('ui.$("#btnQuickTone").textContent=' + JSON.stringify(theme === 'paper' ? '纸面' : tone === 'low' ? '低亮' : '柔光'));
      // Follow the whole calm-mode transition. Changing palettes must leave
      // the audio clock unallocated, including when a meter reads silence.
      const silent = await evaluate(`(async () => {
        const idle = () => ShoreAudio.readRMS() === 0 && !ShoreAudio.context;
        if (!idle()) return false;
        await Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished));
        return idle();
      })()`);
      assert.ok(silent, name + ' started audio while switching themes');
      const capture = async (area, setup) => {
        if (setup) await evaluate(setup + ';ui.frames()');
        const problems = await evaluate('(' + inspect + ')(' + JSON.stringify(area) + ')');
        errors.push(...problems.map(problem => name + '/' + area + ' ' + problem));
        if (!shots && area !== 'home') return;
        const image = await screenshot();
        assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [width, height]);
        if (shots) writeFileSync(join(shots, name + '-' + area + '.png'), image);
      };
      await capture('home');
      await capture('balance', 'ui.$("#shoreMorePanel").hidden=false;ui.$("#shoreMore").setAttribute("aria-expanded","true")');
      await capture('scenes', 'ui.$("#shoreMorePanel").hidden=true;ui.$("#shoreMore").setAttribute("aria-expanded","false");ui.expand(true)');
      await capture('records', 'ui.expand(false);ui.$("#toCast").click()');
      await capture('radio', 'ui.$(".to-collection").close();ui.$(".recordLabel").click()');
      await capture('week', 'ui.$(".to-radio").close();ui.$("#v38DrawerContracts").hidden=false;ui.$(".app").classList.add("v38-drawer-open")');
      await evaluate('ui.$("#v38DrawerContracts").hidden=true;ui.$(".app").classList.remove("v38-drawer-open");ui.frames()');
    }
    assert.deepEqual([...errors, ...logs.filter(line => line.startsWith('[exception]'))], []);
  }, { executablePath: edge });
});

// Advance the real gesture handlers with deterministic pointer timing. In particular,
// hiding the window must cancel scheduled frames without waiting for a final tick.
async function exerciseGestures() {
  const { $, $$, root, calls, expand, snapshot } = ui;
  const check = (ok, message) => { if (!ok) throw Error(message + ' ' + JSON.stringify(calls)); };
  const key = (el, key, repeat = false) => el.dispatchEvent(new KeyboardEvent('keydown', {
    key, repeat, cancelable: true, bubbles: true,
  }));
  const pointer = (el, type, x, y = 100) => el.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, isPrimary: true, pointerId: 7, button: 0, clientX: x, clientY: y,
  }));
  const queue = new Map();
  let now = 1000, next = 0;
  const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame;
  const decode = HTMLImageElement.prototype.decode;
  Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
  window.requestAnimationFrame = cb => { queue.set(++next, cb); return next; };
  window.cancelAnimationFrame = id => queue.delete(id);
  function tick(ms = 16) {
    now += ms;
    for (const [id, cb] of [...queue]) if (queue.delete(id)) cb(now);
  }
  function settle() {
    for (let i = 0; i < 60 && queue.size; i++) tick();
    check(!queue.size, 'spring did not settle');
  }
  const stack = $('.to-stack'), confirm = $('.to-assign'), records = $('.to-collection');
  const index = () => Number($('.to-record.is-front').dataset.idx);
  try {
    root.dataset.motion = 'full';
    await Promise.resolve();
    $('#toCast').click();
    check(document.activeElement === stack && confirm.disabled, 'missing initial focus or current lock');
    // An identical short movement advances one slot only when released quickly.
    for (const pause of [130, 0]) {
      pointer(stack, 'pointerdown', 300);
      tick(32);
      pointer(stack, 'pointermove', 266);
      if (pause) tick(pause);
      pointer(stack, 'pointerup', 266);
      key(stack, 'Enter');
      check(!calls.length && confirm.disabled, 'unsettled flick committed');
      settle();
      check(index() === (pause ? 0 : 1), 'stale or missing release velocity');
    }
    for (const event of ['pointercancel', 'lostpointercapture']) {
      pointer(stack, 'pointerdown', 300);
      pointer(stack, 'pointermove', 130);
      key(stack, 'Enter');
      pointer(stack, event, 130);
      settle();
      check(index() === 1 && !stack.matches('.to-held') && !calls.length, 'cancel changed selection');
    }
    stack.dispatchEvent(new WheelEvent('wheel', { deltaY: 90, cancelable: true }));
    check(queue.size && confirm.disabled, 'wheel skipped the spring');
    root.dataset.motion = 'off';
    await Promise.resolve();
    check(!queue.size && index() === 2 && !confirm.disabled, 'motion off left an intermediate selection');
    key(stack, 'End'); key(stack, 'Home'); key(stack, 'ArrowRight'); key(stack, 'Enter', true);
    check(!queue.size && !calls.length && index() === 1, 'keyboard preview fired a command');
    key(stack, 'Escape');
    check(!records.open && !calls.length, 'Escape committed');
    $('#toCast').click();
    key(stack, 'ArrowLeft'); key(stack, 'Enter'); key(stack, 'Enter');
    check(!records.open && calls.length === 1 && calls[0].join() === ['character', snapshot.characters.at(-1).id, -1].join(),
      'explicit record selection did not choose once');
    calls.length = 0;

    const stage = $('.to-scenic'), use = $('.to-use'), panel = $('#scenery');
    let finish;
    HTMLImageElement.prototype.decode = () => new Promise(resolve => { finish = resolve; });
    for (const action of ['Escape', 'hide', 'preview', 'apply']) {
      expand(true);
      await Promise.resolve();
      stage.focus();
      key(stage, 'ArrowRight');
      check(!use.disabled && !calls.length, 'scene preview committed');
      use.focus();
      use.click();
      check(!panel.hidden && use.disabled && document.activeElement === stage, 'Apply lost panel focus');
      if (action === 'Escape') key(stage, 'Escape');
      if (action === 'hide') root.toggleAttribute('data-window-hidden', true);
      if (action === 'preview') key(stage, 'ArrowRight');
      await Promise.resolve();
      root.removeAttribute('data-window-hidden');
      finish();
      await Promise.resolve();
      if (action !== 'apply') check(!calls.length, 'stale image committed after ' + action);
      expand(false);
      await Promise.resolve();
    }
    check(calls.length === 1 && calls[0].join() === 'scene,5', 'explicit scene apply did not commit once');
    calls.length = 0;
    expand(true);
    await Promise.resolve();
    key(stage, 'ArrowLeft'); key(stage, 'Enter');
    finish();
    await Promise.resolve();
    check(calls.length === 1 && calls[0].join() === 'scene,3', 'scene Enter failed');
    calls.length = 0;
    expand(true);
    await Promise.resolve();
    $$('#scenery > button')[0].click();
    finish();
    await Promise.resolve();
    check(calls.length === 1 && calls[0].join() === 'scene,0', 'direct thumbnail did not apply once');
    calls.length = 0;

    root.dataset.motion = 'full';
    $('#v38DrawerContracts').hidden = false;
    await Promise.resolve();
    const days = $$('.to-day');
    key(days[0], 'ArrowDown');
    check(document.activeElement === days[1], 'weekly focus skipped a day');
    key(days[1], 'ArrowRight'); settle();
    check(days[1].getAttribute('aria-expanded') === 'true', 'weekly keyboard did not unroll');
    key(days[1], 'Escape'); settle();
    check(days[1].getAttribute('aria-expanded') === 'false', 'weekly Escape did not roll up');
    $('#v38DrawerContracts').hidden = true;
    $('.recordLabel').click();
    await Promise.resolve();
    // Sample the actual label over deliberately sparse frames. Spin-up must
    // reach cruise speed at 600 ms and braking must finish at 900 ms.
    const angle = () => Number($('.to-print').style.transform.match(/rotate\(([-.\de]+)rad\)/)?.[1] || 0);
    $('#radio').classList.add('playing');
    await Promise.resolve();
    tick(300);
    const halfway = angle();
    tick(300);
    const cruise = angle();
    tick(16);
    const brake = angle();
    check(halfway > 0 && cruise > halfway * 2, 'the platter did not accelerate');
    check(Math.abs((brake - cruise) / .016 - .74) < .0001, 'incorrect 600 ms cruise speed');
    $('#radio').classList.remove('playing');
    await Promise.resolve();
    tick(450);
    const coast = angle();
    tick(450);
    check(coast > brake && angle() > coast && angle() - coast < coast - brake, 'non-decaying brake');
    check(!queue.size && !calls.length, '900 ms brake leaked a frame or changed the transport');
    $('.to-motor').click(); tick();
    check(queue.size && !calls.length, 'motor failed or sent an audio command');
    $('#radio').classList.add('playing');
    await Promise.resolve();
    check($('.to-radio').matches('.to-on-air'), 'playing state not reflected');
    for (const flag of ['blur', 'hidden', 'window', 'motion']) {
      function pause(value) {
        if (flag === 'hidden') {
          if (value) Object.defineProperty(document, 'hidden', { value: true, configurable: true });
          else delete document.hidden;
          document.dispatchEvent(new Event('visibilitychange'));
        } else if (flag === 'blur') window.dispatchEvent(new Event(value ? 'blur' : 'focus'));
        else if (flag === 'window') root.toggleAttribute('data-window-hidden', value);
        else root.dataset.motion = value ? 'off' : 'full';
      }
      pause(true);
      await Promise.resolve();
      check(!queue.size && !$('.to-radio').matches('.to-on-air'), flag + ' retained animation work');
      pause(false);
      await Promise.resolve();
      tick();
      check(queue.size === 1, flag + ' duplicated or lost motor');
    }
    $('.to-radio').close();
    await Promise.resolve();
    check(!queue.size && !calls.length, 'closing the player left work or sent audio');
  } finally {
    window.requestAnimationFrame = raf;
    window.cancelAnimationFrame = caf;
    HTMLImageElement.prototype.decode = decode;
    delete performance.now;
  }
}

test('Edge gestures keep previews separate from commits and stop immediately when hidden or reduced', async () => {
  await withHeadlessPage(async page => {
    const { send, evaluate, logs } = page;
    await loadFixture(page);
    await evaluate('(' + exerciseGestures + ')()');
    // Real capture must keep the drag on the stack even when released over the dialog footer.
    const { x, y, endY } = await evaluate(`(() => {
      ui.$('#toCast').click();
      const r = ui.$('.to-stack').getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), endY: Math.round(r.bottom + 90) };
    })()`);
    for (const [type, dx, at] of [['mousePressed', 0, y], ['mouseMoved', 135, y], ['mouseReleased', 135, endY]]) {
      await send('Input.dispatchMouseEvent', { type, x: x - dx, y: at, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      assert.equal(await evaluate('ui.$(".to-stack").matches(".to-held")'), type !== 'mouseReleased');
    }
    assert.deepEqual(await evaluate('ui.calls'), []);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await evaluate('ui.frames()');
    assert.equal(await evaluate('ui.$(".to-assign").disabled'), false);
    await evaluate('ui.$(".to-collection").close();ui.frames()');
    await evaluate('ui.$("#toCast").click()');
    for (const [key, code] of [['ArrowRight', 39], ['Enter', 13]]) {
      for (const type of ['keyDown', 'keyUp']) {
        await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code });
      }
    }
    assert.deepEqual(await evaluate('ui.calls'), [['character', listCharacters()[1].id, 1]]);
    assert.deepEqual(logs.filter(line => line.startsWith('[exception]')), []);
  }, { executablePath: edge });
});
