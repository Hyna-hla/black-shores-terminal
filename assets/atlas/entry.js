import { seal } from '../shore/coast.js';
import { registerShadowHost, isReduced, isOff, A, E, toast as v37Toast, createWireframeEngine, scramble } from '../shore/kinetics.js';
import atlasV37CSS from '../shore/atlas-v37.css';
import tapeCSS from './cassette.css';
import forgeCSS from './forge.css';
import workshopCSS from './trial.css';
import arcadeCSS from './arcade.css';
import patrolCSS from './patrol.css';
import harborCSS from './harbor.css';
import { installArcade } from './arcade.js';
import { installTrial } from './trial.js';
import machineCSS from './machine.css';
import jewelsCSS from '../shore/jewels.css';
import shoreCSS from '../shore/atlas.css';
import view from './view.html';
import instrumentsCSS from './instruments.css';
import shell from './shell.css';
import archiveCSS from './archive.css';
import shelfCSS from './shelf.css';
import studioCSS from './studio.css';
import gardenCSS from './garden.css';
import tidesCSS from './tides.css';
import responsive from './responsive.css';
import transitions from './transitions.css';
import { createInstruments } from './instruments.js';
import { createArchive } from './archive.js';
import { installTides } from './tides.js';
import { installShelf } from './shelf.js';
import { installGarden } from './garden.js';
import { installStudio } from './studio.js';
import { localGarden } from '../shore/link.js';
import { installBook } from '../shore/book.js';
window.installShoreBook = installBook;
import { wheelScroll, noteMeters, reveal } from './feedback.js';
import { bindEffects, playEffect } from './foley.js';

window.OmniMotion = { wheelScroll, noteMeters, reveal };
if (window.settingsAPI) createInstruments(document);

const scenes = new URL('scenes/', document.currentScript.src).href;
const tabs = ['map', 'garden', 'shelf', 'trial', 'model', 'archive'];
const signal = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
let instance;

// Desktop-only Tidal Atlas contour wireframe trace overlay (reusing 7.1 wireframe engine)
function playAtlasContourTrace(root) {
  if (isReduced() || !root) return;
  const mapTab = root.getElementById('tab-map');
  if (!mapTab) return;
  mapTab.querySelector('.v37-atlas-wire')?.remove();
  const W = mapTab.clientWidth || 912;
  const H = mapTab.clientHeight || 696;
  if (!W || !H) return;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas');
  cv.className = 'v37-atlas-wire';
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;';
  mapTab.append(cv);
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const eng = createWireframeEngine(W, H);
  const centers = [[W * 0.44, H * 0.42, 110, 68], [W * 0.64, H * 0.56, 128, 78], [W * 0.78, H * 0.36, 98, 62]];
  centers.forEach(([cx, cy, rx, ry], j) => {
    for (let ring = 1; ring <= 4; ring++) {
      const pts = [];
      const steps = 26;
      const rScale = 0.42 + ring * 0.22;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wob = 1 + 0.08 * Math.sin(a * 3 + j * 1.7 + ring * 0.4) + 0.04 * Math.cos(a * 5 - j);
        pts.push([cx + Math.cos(a) * rx * rScale * wob, cy + Math.sin(a) * ry * rScale * wob]);
      }
      eng.addPolyline(pts, ring === 1 ? 1.15 : 0.7, 0.72 - ring * 0.1, j * 0.12 + ring * 0.06, 0.012, 0.26);
    }
  });
  // Route line linking the 3 islands
  eng.addPolyline([[W * 0.44, H * 0.42], [W * 0.55, H * 0.47], [W * 0.64, H * 0.56], [W * 0.73, H * 0.46], [W * 0.78, H * 0.36]], 1.4, 0.9, 0.35, 0.06, 0.35);

  const cs = getComputedStyle(document.documentElement);
  const acc = cs.getPropertyValue('--acc').trim() || '#35e3c1';
  const paper = cs.getPropertyValue('--paper').trim() || '#ecebe6';
  const t0 = performance.now();
  const dur = 1250;
  function tick(now) {
    if (!cv.isConnected || document.hidden) { eng.dispose(); cv.remove(); return; }
    const elapsed = (now - t0) / 1000;
    const p = elapsed / (dur / 1000);
    const fade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
    eng.render(elapsed * 1.15, ctx, { stroke: paper, tip: acc, bloom: 0.42 * fade, lineAlpha: 0.55 * fade });
    if (p < 1) requestAnimationFrame(tick);
    else { eng.dispose(); cv.width = 1; cv.height = 1; cv.remove(); }
  }
  requestAnimationFrame(tick);
}

// Desktop-only block-decode reveal inside Resonance Archive (model)
function playModelDecode(root) {
  if (isReduced() || !root) return;
  const tab = root.getElementById('tab-model');
  if (!tab) return;
  tab.querySelector('.v37-model-tiles')?.remove();
  const grid = document.createElement('div');
  grid.className = 'v37-model-tiles';
  grid.style.cssText = 'position:absolute;inset:0;display:grid;grid-template-columns:repeat(16,1fr);grid-template-rows:repeat(11,1fr);pointer-events:none;z-index:20;';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 176; i++) {
    const cell = document.createElement('i');
    cell.style.background = Math.random() < 0.08 ? 'var(--acc)' : 'var(--ink3)';
    const x = i % 16;
    const y = (i / 16) | 0;
    A(cell, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.4)' }], {
      duration: 240,
      delay: 60 + x * 24 + Math.random() * 110 + y * 5,
      easing: E.out,
      fill: 'forwards',
    });
    frag.append(cell);
  }
  grid.append(frag);
  tab.append(grid);
  setTimeout(() => grid.remove(), 950);
}

// Only the native settings window and the local Android shell mount this UI.
// The host owns the active character, settings, account vault and pet actions.
function mount(api) {
  const isDesktop = !!window.settingsAPI;
  const host = document.createElement('div');
  host.id = 'omni-atlas';
  host.hidden = true;
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-label', '潮汐群岛与角色档案');
  host.setAttribute('aria-modal', isDesktop ? 'false' : 'true');
  const root = host.attachShadow({ mode: 'open' });
  const pageStyle = document.createElement('style');
  pageStyle.textContent = transitions;
  document.head.append(pageStyle);
  const style = document.createElement('style');
  style.textContent = [
    instrumentsCSS.replace(':root', ':host').replace('body {', ':host {'),
    shell, archiveCSS, tidesCSS, studioCSS, gardenCSS, shelfCSS, responsive,
    shoreCSS, jewelsCSS, tapeCSS, machineCSS, workshopCSS, forgeCSS, arcadeCSS, harborCSS, patrolCSS,
    atlasV37CSS,
  ].join('\n');
  root.innerHTML = view;
  root.querySelector('.brand').insertAdjacentHTML('afterbegin', seal);
  host.style.setProperty('--observatory', 'url("' + scenes + 'beacon.png")');
  root.prepend(style);
  document.body.append(host);
  if (isDesktop) registerShadowHost(host);

  const $ = (id) => root.getElementById(id);
  const main = root.querySelector('.main');
  const nav = [...root.querySelectorAll('[data-tab]')];
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const instruments = createInstruments(root);
  for (const id of ['modelThumbnails', 'roster', 'teamLine']) wheelScroll($(id), true);
  let snap, toastTimer, transition, targetPage, generation = 0, origin;
  const portraits = new Map();

  function showToast(message, error = false) {
    if (isDesktop && host.hasAttribute('desktop')) {
      v37Toast(message, error);
      return;
    }
    clearTimeout(toastTimer);
    const el = $('toast');
    el.classList.toggle('err', error);
    el.textContent = message;
    el.classList.add('visible');
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2450);
  }

  const settingsAPI = {
    ...api,
    getPortrait(id) {
      if (!portraits.has(id)) portraits.set(id, api.getPortrait(id).catch(() => null));
      return portraits.get(id);
    },
    garden: api.garden || ((op, slot, crop) => {
      const result = localGarden(snap.current.character, op, slot, crop);
      if (result.fed) api.runAction('snack', crop);
      return result;
    }),
  };

  async function update(patch, options) {
    const ok = await api.update(patch);
    if (!ok) showToast('暂时无法切换角色', true);
    else if (options?.toast) showToast(options.toast);
    return ok;
  }

  function apply(tab, opening = false) {
    $('toast').classList.remove('visible');
    const previous = nav.find((b) => b.classList.contains('active'));
    const selected = nav.find((b) => b.dataset.tab === (tab === 'archive' ? 'model' : tab));
    const from = previous?.offsetLeft;
    main.dataset.page = tab;
    for (const button of nav) {
      const active = button.dataset.tab === (tab === 'archive' ? 'model' : tab);
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    for (const section of root.querySelectorAll('.tab')) {
      section.classList.toggle('active', section.id === 'tab-' + tab);
    }
    if (!host.hasAttribute('desktop') && !opening && previous && selected && previous !== selected && !reduced.matches && document.startViewTransition) {
      const offset = from - selected.offsetLeft;
      selected.animate([{ transform: 'translateX(' + offset + 'px) skew(-9deg)' }, { transform: 'skew(-9deg)' }],
        { pseudoElement: '::before', duration: 230, easing: 'cubic-bezier(.2,.76,.24,1)' });
    }
    signal('pet-page');
    if (host.hasAttribute('desktop')) {
      signal('v37-atlas-page', { tab });
      if (tab === 'map') setTimeout(() => playAtlasContourTrace(root), opening ? 240 : 120);
      if (tab === 'model') setTimeout(() => playModelDecode(root), 40);
      if (tab === 'shelf') {
        const title = root.querySelector('#tab-shelf .library-title h2');
        if (title) scramble(title, '角色卡带', 420);
      }
      if (tab === 'garden') {
        const title = root.querySelector('#tab-garden .seed-paper h2');
        if (title) scramble(title, '岛上菜圃', 420);
      }
    }
  }

  function openPage(tab) {
    const old = main.dataset.page;
    if ((targetPage || old) === tab || !tabs.includes(tab)) return;
    const rev = ++generation;
    transition?.skipTransition();
    transition = targetPage = null;
    $('lightTable').hidden = true;
    if (old === tab) return;
    if (old === 'shelf' && tab === 'model') playEffect('book');
    // Desktop uses unified v3.7 Gate Wipe / Burst transition instead of Android lightTable
    if (host.hasAttribute('desktop')) {
      if (tab === 'map' && !isReduced() && window.ShoreKinetics?.playBurst) {
        window.ShoreKinetics.playBurst(() => apply(tab));
        return;
      }
      if (!isOff() && window.ShoreKinetics?.playGateBand) {
        const metaMap = {
          map: ['01', 'TIDAL ATLAS'],
          shelf: ['02', 'TAPE DECK'],
          garden: ['03', 'SEED BANK'],
          model: ['AR', 'RESONANCE ARCHIVE'],
          archive: ['PL', 'CHARACTER PLATE'],
          trial: ['EX', 'ABYSSAL EXPEDITION'],
        };
        const [num, lbl] = metaMap[tab] || ['--', tab.toUpperCase()];
        const dir = tabs.indexOf(tab) >= tabs.indexOf(old) ? 1 : -1;
        apply(tab);
        window.ShoreKinetics.playGateBand(num, lbl, dir, root.getElementById('tab-' + tab));
        return;
      }
      return apply(tab);
    }
    if (reduced.matches || !document.startViewTransition || document.hidden) return apply(tab);
    targetPage = tab;
    document.documentElement.classList.toggle('atlas-backwards', tabs.indexOf(tab) < tabs.indexOf(old));
    transition = document.startViewTransition(() => {
      if (generation !== rev) return;
      $('lightTable').hidden = false;
      apply(tab);
    });
    transition.ready.catch(() => {});
    transition.finished.finally(() => {
      if (generation === rev) { $('lightTable').hidden = true; transition = targetPage = null; }
    });
  }

  const archive = createArchive({
    root, instruments, api: settingsAPI, update, runAction: api.runAction,
    showToast, onPreview: (id) => signal('pet-preview', id),
  });

  const desktop = {
    get snapshot() { return snap; },
    showToast,
    get page() { return host.hidden ? '' : main.dataset.page; },
    get selected() { return archive.selected; },
    preview: archive.select, openPage, scenes, runAction: api.runAction, update,
  };

  for (const install of [installTides, installStudio, installShelf, installGarden]) {
    install({ root, desktop, settingsAPI, instruments });
  }
  const trial = installTrial({ root, desktop, settingsAPI });
  const arcade = installArcade({ root, desktop, settingsAPI, ...trial });

  function refresh(next) {
    if (host.hidden || !next?.characters?.length) return;
    for (const id of portraits.keys()) {
      const c = next.characters.find((item) => item.id === id);
      if (!c || c.packVersion !== snap?.characters.find((item) => item.id === id)?.packVersion) portraits.delete(id);
    }
    snap = {
      current: { character: next.current.character },
      characters: next.characters.map((c) => ({
        ...c, builtin: c.builtin ?? !c.custom, name: c.nameEn ? c.name + ' (' + c.nameEn + ')' : c.name,
      })),
    };
    $('portableBadge').textContent = next.mobile ? 'ANDROID' : next.isPortable ? '便携模式' : '本地运行';
    $('versionText').textContent = next.version ? 'v' + next.version : 'BLACK SHORES';
    archive.render(snap);
    signal('pet-snapshot');
  }

  function hide(force = false) {
    if (host.hidden) return false;
    if (!force && (arcade.back() || trial.back())) return true;
    if (force) arcade.close?.();
    ++generation;
    transition?.skipTransition();
    transition = targetPage = null;
    $('lightTable').hidden = host.hidden = true;
    document.documentElement.classList.remove('atlas-visible', 'atlas-backwards');
    signal('pet-page');
    if (api.surface) api.surface.inert = false;
    if (!host.hasAttribute('desktop')) origin?.focus?.({ preventScroll: true });
    return true;
  }

  for (const button of nav) button.onclick = () => openPage(button.dataset.tab);
  $('closeBtn').onclick = () => hide();
  const radio = $('atlasMusic');
  const syncPlayer = () => {
    const isPlaying = document.getElementById('radio')?.classList.contains('playing');
    radio.title = isPlaying ? '暂停配乐' : '播放配乐';
    radio.setAttribute('aria-label', radio.title);
    radio.setAttribute('aria-pressed', String(!!isPlaying));
  };
  radio.onclick = () => document.querySelector('#radio .playToggle')?.click();
  const radioEl = document.getElementById('radio');
  if (radioEl) {
    new MutationObserver(syncPlayer).observe(radioEl, { attributes: true, attributeFilter: ['class'] });
    syncPlayer();
  }
  $('optionsBtn').onclick = () => { hide(true); api.go('appearance'); };
  $('toCommunity').onclick = () => { hide(true); api.go('community'); };

  return {
    refresh,
    hide,
    get page() { return host.hidden ? '' : main.dataset.page; },
    open(tab, next) {
      const desktopMode = isDesktop && !next.mobile;
      host.toggleAttribute('desktop', desktopMode);
      host.toggleAttribute('mobile', !!next.mobile);
      host.toggleAttribute('day', !!next.mobile && document.documentElement.dataset.theme === 'light');
      if (!host.hidden) {
        refresh(next);
        openPage(tab);
        return;
      }
      origin = document.activeElement;
      if (api.surface && !desktopMode) api.surface.inert = true;
      document.documentElement.classList.add('atlas-visible');
      host.hidden = false;
      apply(tab, true);
      refresh(next);
      signal('pet-page');
      if (!desktopMode) root.querySelector('nav .active')?.focus({ preventScroll: true });
    },
  };
}

window.OmniAtlas = {
  bindEffects,
  has: (tab) => tabs.includes(tab),
  get page() { return instance?.page || ''; },
  refresh: (next) => instance?.refresh(next),
  hide: (force = false) => instance?.hide(force) || false,
  open(tab, next, api) {
    if (!next.characters?.length || !tabs.includes(tab)) return;
    instance ??= mount(api);
    instance.open(tab, next);
  },
};
