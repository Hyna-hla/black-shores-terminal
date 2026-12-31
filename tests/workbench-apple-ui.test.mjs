import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { listCharacters } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const root = join(repo, 'apps', 'workbench');
const viewports = [[850, 700], [1024, 768], [1440, 900]];

// The checked-out dist may be a junction shared with another worktree.
const outDir = mkdtempSync(join(tmpdir(), 'workbench-ui-'));
after(() => rmSync(outDir, { recursive: true, force: true, maxRetries: 5 }));
before(async () => {
  const require = createRequire(join(root, 'package.json'));
  const { build } = await import(pathToFileURL(require.resolve('vite')).href);
  await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: false } });
});

function checkPage(path, selector, check) {
  return withHeadlessPage(async (page) => {
    const { evaluate, navigate, send, logs } = page;
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: "localStorage.setItem('bot-avatar:lang', 'zh'); localStorage.setItem('bot-avatar:theme', 'light')",
    });
    await navigate('/#/' + path);
    const waitFor = async (condition) => {
      const found = await evaluate(`(async () => {
        const deadline = performance.now() + 15000;
        while (performance.now() < deadline) {
          if (${condition}) return true;
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        return false;
      })()`);
      assert.ok(found, 'Timed out waiting for ' + condition);
    };
    await waitFor(`document.querySelector('${selector}')`);
    const key = async (key, code = key, modifiers = 0) => {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, modifiers });
    };
    await check({ ...page, key, waitFor });
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.error)\]/.test(line)), []);
    assert.deepEqual(await evaluate(`performance.getEntriesByType('resource')
      .map(entry => new URL(entry.name)).filter(u => /^https?:$/.test(u.protocol) && u.origin !== location.origin)
      .map(u => u.href)`), []);
  }, { rootDir: outDir, width: 850, height: 700 });
}

// Run inside Edge. Check actual control geometry, including the scrollable panes.
function measureLayout() {
  const problems = [];
  const root = document.documentElement;
  if (root.scrollWidth > innerWidth) problems.push('page width ' + root.scrollWidth);
  for (const el of document.querySelectorAll(
    '.header .inner, .nav, .ctas, .seg, .act-chip, .filter-pill, .preset-pill, .btn, .roles, .layers, figcaption, .code-block pre, .table-wrap',
  )) {
    if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) problems.push(el.className + ' ' + el.textContent.slice(0, 30));
  }
  const preview = document.querySelector('.preview');
  if (preview && preview.scrollHeight > preview.clientHeight + 1) problems.push('clipped preview controls');
  const actions = [...document.querySelectorAll('.act-chip')];
  if (actions.length && new Set(actions.map(el => el.offsetTop)).size !== 2) problems.push('unexpected action rows');
  for (const el of document.querySelectorAll('.num, .badge, .filter-pill small, .size-presets button, output, .label code, .layers-card small, .prose code')) {
    if (!getComputedStyle(el).fontVariantNumeric.includes('tabular-nums')) problems.push('proportional figures on ' + el.outerHTML.slice(0, 80));
  }
  // Sample secondary text and the active selection on their actual solid surfaces.
  function luminance(rgb) {
    const [r, g, b] = rgb.match(/[\d.]+/g).map(c => Number(c) / 255)
      .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  for (const el of document.querySelectorAll(
    '.header .search, .privacy, .eyebrow span, .prose, .preset-note, .seg button.on, .act-chip, .layers-card figcaption, .code-block pre',
  )) {
    if (!el.getClientRects().length || !el.textContent.trim()) continue;
    let surface = el;
    while (surface.parentElement && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') {
      surface = surface.parentElement;
    }
    const fg = luminance(getComputedStyle(el).color);
    const bg = luminance(getComputedStyle(surface).backgroundColor);
    const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
    if (!(ratio >= 4.5)) problems.push('low contrast ' + ratio.toFixed(2) + ' on ' + el.textContent.slice(0, 30));
  }
  return problems;
}

async function checkLayouts({ evaluate, setViewport, waitFor }) {
  for (const lang of ['zh-CN', 'en']) {
    if (lang === 'en') {
      await evaluate("document.querySelector('.header .lang').click()");
      await waitFor("document.documentElement.lang === 'en' && (!document.querySelector('.docs') || document.querySelector('article h1')?.textContent === 'Quick start')");
    }
    for (const [width, height] of viewports) {
      await setViewport(width, height);
      for (const theme of ['light', 'dark']) {
        await evaluate(`(async () => {
          if (document.documentElement.dataset.theme !== '${theme}') document.querySelector('.header .theme').click();
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        })()`);
        const label = [lang, width, theme].join(' ');
        assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'), theme, label);
        assert.deepEqual(await evaluate(`(${measureLayout})()`), [], label);
      }
    }
  }
}

async function checkFocus(evaluate, selector) {
  const focused = await evaluate(`(() => {
    const el = document.activeElement;
    const style = getComputedStyle(el);
    return el.matches(${JSON.stringify(selector)}) && el.matches(':focus-visible')
      && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
  })()`);
  assert.ok(focused, 'Expected visible keyboard focus on ' + selector);
}

test('preview layouts keep both languages readable and switch themes in one paint', () =>
  checkPage('', '#playground [data-char-id]', async page => {
    await checkLayouts(page);
    const { send, evaluate } = page;
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const switched = await evaluate(`(async () => {
      const root = document.documentElement;
      document.querySelector('.header .theme').click();
      await new Promise(resolve => requestAnimationFrame(resolve));
      return [root.dataset.theme, localStorage.getItem('bot-avatar:theme'),
        document.querySelector('.stage').dataset.backdrop,
        document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.transitionProperty)];
    })()`);
    assert.deepEqual(switched, ['light', 'light', 'light', []]);
  }));

test('maker keeps keyboard navigation separate from playback and fits six imported layers', () =>
  checkPage('maker', '#svgInput', async page => {
    const { evaluate, send, key, waitFor } = page;
    await evaluate("document.querySelector('.mode-panel [aria-checked=true]').focus()");
    await key('End');
    await waitFor("document.querySelector('.drop[data-slot=front]')");
    await checkFocus(evaluate, '.mode-panel button[aria-checked=true]');
    await key('Home');
    await waitFor("document.querySelector('#svgInput')");
    await evaluate("document.querySelector('.acts button').focus()");
    await key('ArrowDown');
    await checkFocus(evaluate, '.acts button:nth-child(8)');
    await key('End');
    await checkFocus(evaluate, '.acts button:last-child');
    assert.equal(await evaluate("document.querySelectorAll('.acts [tabindex=\"0\"]').length"), 1);
    assert.equal(await evaluate("document.querySelectorAll('.acts [aria-pressed=true]').length"), 0);
    await key('Tab');
    await checkFocus(evaluate, '.row-card .row');

    const sample = listCharacters().find(c => c.id === 'shorekeeper');
    const { root: documentNode } = await send('DOM.getDocument');
    const { nodeId } = await send('DOM.querySelector', { nodeId: documentNode.nodeId, selector: '#importJson' });
    await send('DOM.setFileInputFiles', { nodeId, files: [join(repo, sample.packRelPath)] });
    await waitFor("document.querySelectorAll('[data-layer-key]').length === 6 && document.querySelector('#eyeColor')");
    await checkLayouts(page);
  }));

test('reduced motion, document navigation and dialog focus survive a keyboard round trip', () =>
  checkPage('docs/getting-started', '.prose [data-copy]', async page => {
    const { evaluate, key, waitFor } = page;
    await evaluate("document.querySelector('.header .search').focus()");
    await key('k', 'KeyK', 2);
    await waitFor("document.querySelector('dialog[open]')");
    await checkFocus(evaluate, 'dialog [role=combobox]');
    await key('ArrowUp');
    assert.equal(await evaluate("document.querySelector('#doc-hits li:last-child').getAttribute('aria-selected')"), 'true');
    await key('Tab');
    await checkFocus(evaluate, 'dialog .dismiss');
    await key('Escape');
    await waitFor("!document.querySelector('dialog[open]')");
    await checkFocus(evaluate, '.header .search');

    await evaluate("document.querySelector('.mobilebar .menu').click()");
    await checkFocus(evaluate, '.sidebar a.on');
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.sidebar')).transitionDuration"), '0s');
    await key('Escape');
    await checkFocus(evaluate, '.mobilebar .menu');
    await checkLayouts(page);
  }));
