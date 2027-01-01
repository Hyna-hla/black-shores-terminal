import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const desktop = name => read('apps/desktop/src/' + name);
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);

test('the dial stays local and honours both motion controls', () => {
  const css = desktop('tide-dial.css'), js = desktop('tide-dial.js');
  for (const rule of ['[data-dial-tone="warm"]', '--dial-track', '--dial-glide', '--dial-surface-primary',
    ':focus-visible', 'tabular-nums', 'non-scaling-stroke', '@layer shore-calm', 'prefers-reduced-motion: reduce', 'data-motion="off"']) {
    assert.ok(css.includes(rule), rule);
  }
  const local = (css + js).replaceAll('http://www.w3.org/2000/svg', '');
  assert.doesNotMatch(local, /@import\b|(?:https?|wss?|ftp):\/\/|\b(?:fetch|XMLHttpRequest|WebSocket|setInterval|setTimeout)\s*\(/i);
  for (const [, url] of local.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) assert.match(url, /^#[\w-]+$/);
});

// Load the actual window, CSP, shared pet-base layer, renderer and updateZones.
// Build its two generated scripts in memory so concurrent desktop staging is harmless.
function fixture() {
  const html = desktop('index.html');
  const files = new Map([
    ['/src/index.html', html], ['/vendor/bot-avatar.js', read('packages/avatar-core/src/bot-avatar.js')],
    ['/vendor/motifs.js', read('assets/shore/motifs.js')], ['/denia.json', read('avatars/wuwa/denia.json')],
  ]);
  for (const [, file] of html.matchAll(/(?:src|href)="\.\/([\w.-]+)"/g)) files.set('/src/' + file, desktop(file));
  for (const file of ['instruments.css', 'pet.css']) files.set('/vendor/' + file, read('assets/atlas/' + file));
  for (const [name, entry] of [['floating', 'shore/float'], ['dial', 'atlas/dial']]) {
    files.set('/vendor/' + name + '.js', buildSync({
      entryPoints: ['assets/' + entry + '.js'], bundle: true, write: false, format: 'iife',
      loader: { '.css': 'text', '.html': 'text', '.wav': 'binary' }, target: 'chrome93',
    }).outputFiles[0].contents);
  }
  const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };
  const missing = [];
  const server = createServer((req, res) => {
    if (req.url === '/favicon.ico') return res.writeHead(204).end();
    if (!files.has(req.url)) { missing.push(req.url); return res.writeHead(404).end(); }
    res.writeHead(200, { 'Content-Type': mime[req.url.split('.').at(-1)] + '; charset=utf-8' });
    res.end(files.get(req.url));
  });
  return { server, missing };
}

function preload() {
  const events = {}, calls = [];
  const emit = (event, ...args) => events[event].forEach(fn => fn(...args));
  window.petAPI = {
    loadPack: async () => (await fetch('/denia.json')).json(), loadSfx: async () => null,
    journal: async (_op, _data, id) => ({ id, prefs: { frequency: 0 }, p: { days: 1, entries: [] } }),
    setHitZones: zones => { ui.zones = zones; },
    sendAlphaMask() {}, moveMask() {}, reportAmbient() {},
  };
  for (const event of ['Hud', 'Cursor', 'State', 'InputCounts', 'Ambient', 'Music', 'PlayAction', 'Toast',
    'Say', 'ActionToast', 'HavenPrompt', 'ToggleChat', 'ChatReset', 'BuddyResonance', 'BridgeCmd', 'Dial',
    'TouchSound', 'Journal']) petAPI['on' + event] = fn => (events[event] ??= []).push(fn);
  for (const op of ['startDrag', 'stopDrag', 'openSettings', 'dialAction', 'feedCrop', 'showContextMenu']) {
    petAPI[op] = (...args) => calls.push([op, ...args]);
  }
  addEventListener('securitypolicyviolation', e => console.error(e.violatedDirective, e.blockedURI));
  localStorage.setItem('omni-ui-motion', 'off');
  const stock = { ready: 18, items: [
    { name: '樱桃萝卜', count: 0 }, { name: '金穗麦', count: 12 }, { name: '蜜糖南瓜', count: 123 },
  ] };
  window.ui = {
    emit, calls, zones: [], stock,
    open(offset = {}, snap = true, basket = stock) {
      ui.offset = offset;
      emit('Dial', snap, basket, offset);
    },
    pref(key, value) {
      localStorage.setItem('omni-ui-' + key, value);
      dispatchEvent(new StorageEvent('storage', { key: 'omni-ui-' + key }));
    },
    state: size => emit('State', { character: 'denia', characterName: '达妮娅', size, packVersion: 1,
      lockedClickThrough: false, suspended: false, peek: null, chatReady: true, ambientIdle: false }),
    frames: () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    async calm() {
      const ms = document.documentElement.dataset.motion === 'off' ? 80 : 120;
      const transitions = quick.getAnimations({ subtree: true });
      for (const a of transitions) {
        const { delay, duration, endTime } = a.effect.getComputedTiming();
        if (!(a instanceof CSSTransition) ||
            !/^(opacity|color|background-color|border(?:-(?:top|right|bottom|left))?-color|outline-color)$/.test(a.transitionProperty) ||
            delay || duration > ms || endTime > 160 || a.effect.getKeyframes()[0].easing !== 'linear')
          throw Error('Unexpected dial motion ' + (a.transitionProperty || a.animationName));
      }
      await Promise.all(transitions.map(a => a.finished));
    },
    button: id => quick.querySelector('[data-command="' + id + '"]'),
  };
}

// Compare both against the original analytical geometry and against the actual
// rectangles advertised over IPC. A stale or consistently resized zone must fail.
function inspect() {
  const failures = [];
  const check = (ok, issue) => { if (!ok) failures.push(issue); };
  const near = (a, b) => Math.abs(a - b) < .05;
  const inside = (a, b) => a.left >= b.left - .05 && a.top >= b.top - .05 &&
    a.right <= b.right + .05 && a.bottom <= b.bottom + .05;
  const apart = (a, b) => a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left;
  const { dx = 0, dy = 0, room = Infinity } = ui.offset;
  const d = Math.min(.96 * Math.min(innerWidth, innerHeight),
    Math.min(room, innerWidth - Math.abs(dx), innerHeight - Math.abs(dy)) - 8);
  const x = (innerWidth + dx) / 2, y = (innerHeight + dy) / 2;
  const buttons = [...quick.querySelectorAll('button')];
  const zone = (el, i, cx, cy, size) => {
    const r = el.getBoundingClientRect(), z = ui.zones[i], pad = i ? 1 : 0;
    check(near(r.width, size) && near(r.height, size) && near(r.left + size / 2, cx) &&
      near(r.top + size / 2, cy), 'geometry ' + i);
    check(z && z.left === r.left - pad && z.right === r.right + pad && z.top === r.top - pad &&
      z.bottom === r.bottom + pad && !!z.round === !i, 'IPC ' + i);
    return r;
  };
  check(ui.zones.length === buttons.length + 1, 'zone count');
  const dial = zone(quick, 0, x, y, d);
  const boxes = [];
  for (const [i, button] of buttons.entries()) {
    const id = button.dataset.command, a = (i + .5) * 2 * Math.PI / buttons.length;
    const box = zone(button, i + 1, x + .375 * d * Math.sin(a), y - .375 * d * Math.cos(a), .204 * d);
    check(inside(box, dial) && boxes.every(r => apart(r, box)), 'overlapping key ' + id);
    boxes.push(box);
    const face = button.querySelector('.orb-face'), glyph = face.querySelector('.ti').getBoundingClientRect();
    const label = face.querySelector('.label').getBoundingClientRect(), badge = button.querySelector('b');
    check(inside(face.getBoundingClientRect(), box) && inside(label, box) && inside(glyph, box) &&
      apart(label, glyph) && button.scrollWidth <= button.clientWidth + 1, 'face ' + id);
    if (badge) {
      const b = badge.getBoundingClientRect();
      check(inside(b, box) && apart(b, label) && apart(b, glyph) && near(b.right, box.right) &&
        near(b.top, box.top) && badge.scrollWidth <= badge.clientWidth + 1, 'badge ' + id);
      check(getComputedStyle(badge).fontVariantNumeric === 'tabular-nums', 'digits ' + id);
      check(document.elementFromPoint(b.right - 3, b.top + b.height / 2)?.closest('button') === button,
        'badge hit ' + id);
    }
    if (button.matches(':focus-visible')) {
      const style = getComputedStyle(face);
      const ink = quick.dataset.dialTone === 'warm' ? 'rgb(41, 40, 35)' : 'rgb(255, 255, 255)';
      check(style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2 &&
        parseFloat(style.outlineOffset) <= -2 && style.outlineColor === ink, 'focus ' + id);
    }
    if (button.matches('[data-clock="running"], [data-clock="paused"]')) {
      const dot = getComputedStyle(face, '::after'), size = parseFloat(dot.width);
      const right = box.right - face.clientLeft - parseFloat(dot.right);
      const top = box.top + face.clientTop + parseFloat(dot.top);
      const marker = { left: right - size, right, top, bottom: top + size };
      check(size >= 5 && inside(marker, box) && apart(marker, glyph) && apart(marker, label) &&
        (dot.backgroundColor === 'rgba(0, 0, 0, 0)') === (button.dataset.clock === 'paused'), 'clock dot');
    }
  }
  return failures;
}

// Read the rendered PNG at twelve o'clock, clear of the avatar and the hover arc.
// A 1 CSS px tick may straddle one extra physical pixel through antialiasing.
async function inspectTick(png) {
  const img = new Image();
  img.src = 'data:image/png;base64,' + png;
  await img.decode();
  const scale = devicePixelRatio, radius = 4 * scale;
  const ctx = new OffscreenCanvas(2 * radius + 1, 1).getContext('2d');
  const y = Math.floor(img.height * .14) - 2 * scale;
  ctx.drawImage(img, radius - img.width / 2, -y);
  const row = ctx.getImageData(0, 0, 2 * radius + 1, 1).data.filter((_, i) => i % 4 === 0);
  const sign = quick.dataset.dialTone === 'warm' ? -1 : 1;
  const contrast = Array.from(row, value => (value - row[0]) * sign);
  return { peak: Math.max(...contrast), pixels: contrast.filter(n => n > 15).length };
}

test('Edge · dial finishes, hit zones, real keyboard and pointer input at 1x and 2x', { timeout: 90000 }, async t => {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required on Windows');
  const { server, missing } = fixture();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  await withHeadlessPage(async ({ send, navigate, setViewport, evaluate, screenshot, logs }) => {
    const run = (fn, ...args) => evaluate('(' + fn + ')(...' + JSON.stringify(args) + ')');
    const codes = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
    const key = async (key, shift = false) => {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', {
        type, key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: codes[key], modifiers: shift ? 8 : 0,
        text: type === 'keyUp' ? '' : key === 'Enter' ? '\r' : key === ' ' ? ' ' : '',
      });
    };
    const mouse = async (id, type = 'mouseMoved') => {
      const { x, y } = await run(id => {
        const r = (id ? ui.button(id) : quick).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, id);
      await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left',
        buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
    };
    const focus = async expected => assert.equal(await run(() => quick.querySelector('button:focus-visible')?.dataset.command), expected);
    const commands = async expected => assert.deepEqual(await run(() => [...quick.querySelectorAll('button')].map(b => b.dataset.command)), expected);
    const closed = async () => assert.equal(await run(() => quick.hidden && !stage.classList.contains('dial') && !ui.zones.length), true);
    const idle = async () => assert.deepEqual(await run(() => quick.getAnimations({ subtree: true }).map(a => a.animationName || a.transitionProperty)), []);
    const calm = async () => {
      await run(() => ui.calm());
      await idle();
    };
    const glide = async expected => {
      await calm();
      const actual = await run(() => {
        const style = getComputedStyle(quick.querySelector('.to-glide'));
        if (style.opacity === '0') return null;
        const m = new DOMMatrix(style.transform);
        return Math.round((Math.atan2(m.b, m.a) * 180 / Math.PI + 360) % 360);
      });
      assert.equal(actual, expected);
    };
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + preload + ')()' });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 166, g: 166, b: 166, a: 1 } });
    await navigate('http://127.0.0.1:' + server.address().port + '/src/index.html');
    await run(async () => {
      const ready = new Promise((resolve, reject) => {
        pet.addEventListener('load', resolve, { once: true });
        pet.addEventListener('avatar-fallback', () => reject(Error('WebGL avatar unavailable')), { once: true });
      });
      ui.state(220);
      await ready;
      await document.fonts.ready;
    });
    let count = 0;
    const layoutIssues = [];
    for (const size of [260, 300, 422]) for (const dpi of [1, 2]) {
      await setViewport(size, size, dpi);
      await run(size => ui.state(Math.round(size / 1.92)), size);
      for (const tone of ['dark', 'warm']) {
        const shot = async state => {
          const name = [tone, size, dpi + 'x', state].join('-');
          await run(() => ui.frames());
          await calm();
          const issues = await run(inspect);
          const png = await screenshot();
          assert.equal(png.toString('ascii', 1, 4), 'PNG');
          assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size * dpi, size * dpi]);
          assert.ok(png.length > 5000, name);
          if (state === 'home-hover') {
            const { peak, pixels } = await run(inspectTick, png.toString('base64'));
            assert.ok(peak > 30 && pixels >= dpi && pixels <= dpi + 1, name + ' tick ' + peak + '/' + pixels);
          }
          // Keep screenshots in memory unless a review directory is explicitly supplied.
          if (process.env.TIDE_DIAL_SHOTS) writeFileSync(join(process.env.TIDE_DIAL_SHOTS, name + '.png'), png);
          if (issues.length) layoutIssues.push([name, issues]);
          count++;
        };
        await run(tone => { ui.pref('theme', tone === 'warm' ? 'paper' : 'qinglan'); ui.open(); }, tone);
        await commands(['home', 'chat', 'books', 'more', 'garden', 'heart']);
        assert.deepEqual(await run(() => [quick.dataset.dialTone,
          getComputedStyle(ui.button('chat').firstChild).backgroundColor,
          getComputedStyle(quick.querySelector('.arc-track')).strokeWidth,
          getComputedStyle(quick.querySelector('.to-glide path')).strokeWidth,
          getComputedStyle(quick.querySelector('.to-glide path')).vectorEffect]),
          [tone, tone === 'warm' ? 'rgb(247, 245, 240)' : 'rgb(41, 41, 44)', '1px', '1.5px', 'non-scaling-stroke']);
        await mouse('garden');
        await glide(270);
        await shot('home-hover');
        await mouse(null);
        await glide(null);
        await key('Tab');
        await focus('home');
        await key('Tab', true);
        await focus('heart');
        await glide(330);
        await shot('home-focus');
        await key('Enter');
        await commands(['snack', 'orbit', 'audio', 'dock', 'back', 'heart']);
        await focus('snack');
        await key('ArrowRight');
        await focus('orbit');
        await run(() => ui.emit('Hud', { clock: 'running' }));
        await shot('running');
        await run(() => ui.emit('Hud', { clock: 'paused' }));
        assert.equal(await run(() => ui.button('orbit').ariaLabel), '继续专注');
        await shot('paused');
        await key('ArrowLeft');
        await key(' ');
        await commands(['crop-0', 'crop-1', 'crop-2', 'garden', 'back', 'snack']);
        await focus('crop-1');
        assert.deepEqual(await run(() => [...quick.querySelectorAll('b')].map(b => b.textContent)), ['0', '12', '99+', '18']);
        await key('ArrowUp');
        await focus('snack');
        await key('ArrowDown');
        await focus('crop-1');
        await key('Tab');
        await focus('crop-2');
        await glide(150);
        await shot('basket-focus');
        await mouse('crop-1');
        await glide(90);
        await shot('basket-hover');
        await mouse('crop-0');
        await glide(150);
        await mouse(null);
        await key('Escape');
        await focus('snack');
        await key('Escape');
        await focus('heart');
        await key('Escape');
        await closed();
      }
    }
    assert.deepEqual(await run(() => ui.calls), []);
    assert.deepEqual(layoutIssues, []);

    // A dock-side opening and a resize use the available work area, not the viewport centre.
    await run(() => ui.open({ dx: 78, dy: -43, room: 300 }, false));
    assert.deepEqual(await run(inspect), []);
    assert.deepEqual(await run(async () => {
      const key = ui.button('home');
      const colors = [];
      for (const [k, v] of [['theme', 'qinglan'], ['qinglan-tone', 'soft'], ['qinglan-tone', 'low']]) {
        ui.pref(k, v);
        await ui.calm();
        colors.push([quick.dataset.dialTone, key.isConnected, getComputedStyle(key.firstChild).backgroundColor]);
      }
      return colors;
    }), [['dark', true, 'rgb(57, 57, 61)'], ['warm', true, 'rgb(255, 255, 255)'], ['dark', true, 'rgb(57, 57, 61)']]);
    await setViewport(360, 350);
    await run(() => ui.frames());
    assert.deepEqual(await run(inspect), []);
    await key('ArrowLeft');
    await focus('heart');
    await key('Enter');
    await commands(['snack', 'orbit', 'audio', 'cheer', 'back', 'heart']);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter',
      windowsVirtualKeyCode: 13, text: '\r', autoRepeat: true });
    await focus('snack');
    await key('Enter');
    await focus('crop-1');
    await key(' ');
    await closed();
    assert.deepEqual(await run(() => ui.calls), [['feedCrop', 1]]);

    // Exercise actual transitions, including the 330 -> 30 degree seam. Inspect the
    // live layout before arrival finishes and verify the same track survives page swaps.
    await setViewport(422, 422);
    await run(() => ui.frames());
    const settle = () => run(async () => {
      await ui.frames();
      await Promise.all(quick.getAnimations({ subtree: true }).map(a => a.finished));
    });
    assert.equal(await run(() => {
      ui.pref('theme', 'qinglan');
      ui.pref('motion', 'full');
      ui.open();
      ui.ring = quick.querySelector(':scope > svg');
      return quick.getAnimations({ subtree: true }).some(a => a.transitionProperty === 'opacity');
    }), true, 'full motion should reveal the dial');
    assert.deepEqual(await run(inspect), []);
    await settle();
    await mouse('heart');
    await settle();
    await glide(330);
    await mouse('home');
    const travel = await run(() => {
      const animation = ui.ring.querySelector('.to-glide').getAnimations().find(a => a.transitionProperty === 'transform');
      return animation?.effect.getKeyframes().map(frame => frame.transform);
    });
    assert.deepEqual(travel, ['rotate(330deg)', 'rotate(390deg)']);
    await settle();
    await glide(30);
    await mouse('home', 'mousePressed');
    await settle();
    assert.equal(await run(() => getComputedStyle(ui.button('home').firstChild).transform !== 'none'), true);
    assert.deepEqual(await run(inspect), []);
    await mouse('home', 'mouseReleased');
    await closed();
    assert.deepEqual(await run(() => ui.calls), [['feedCrop', 1], ['openSettings', 'home']]);
    await mouse(null);
    await run(() => ui.open());
    await settle();
    await mouse('more');
    await key('Tab');
    await focus('home');
    const angle = () => run(() => parseFloat(ui.ring.querySelector('.to-glide').style.transform.slice(7)));
    const start = await angle();
    await key('ArrowRight');
    await focus('chat');
    assert.equal(await angle() - start, 60, 'stationary pointer interrupted keyboard travel');
    await key('Tab', true);
    await key('Tab', true);
    await key('Enter');
    await key('Enter');
    await focus('crop-1');
    assert.equal(await run(() => quick.contains(ui.ring) && [...quick.querySelectorAll('.orb-face')].every(face =>
      getComputedStyle(face).opacity === '1' && getComputedStyle(face).transform === 'none')), true, 'submenu flash');
    await run(() => dispatchEvent(new Event('blur')));
    await closed();

    // No entrance or spatial travel. Hover and focus can still fade the arc and ink.
    for (const mode of ['off', 'reduced', 'system']) {
      // Reopening under the previous command would immediately start a hover fade.
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 211, y: 211 });
      await send('Emulation.setEmulatedMedia', { features: mode === 'system'
        ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [] });
      await run(mode => { ui.pref('motion', mode === 'system' ? 'full' : mode); ui.open(); }, mode);
      await idle();
      await mouse('chat');
      assert.equal(await run(ms => {
        const arc = quick.querySelector('.to-glide');
        return arc.getAnimations().some(a => a instanceof CSSTransition &&
          a.transitionProperty === 'opacity' && a.effect.getTiming().duration === ms);
      }, mode === 'off' ? 80 : 120), true, mode + ' arc fade');
      await calm();
      await mouse('garden');
      await glide(270);
      await mouse('garden', 'mousePressed');
      await calm();
      assert.equal(await run(() => getComputedStyle(ui.button('garden').firstChild).transform), 'none');
      assert.deepEqual(await run(inspect), []);
      await mouse('garden', 'mouseReleased');
      await closed();
    }
    assert.deepEqual(await run(() => ui.calls.slice(2)), Array(3).fill(['openSettings', 'garden']));
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.(error|assert))\]/.test(line)), []);
    assert.deepEqual(missing, []);
    assert.equal(count, 72);
    t.diagnostic(count + ' Edge screenshots, 260/300/422 px, 1x/2x, no console or CSP errors');
  }, { executablePath: edge, width: 422, height: 422 });
});
