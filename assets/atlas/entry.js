import {seal} from '../shore/coast.js';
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

// Only the native settings window and the local Android shell mount this UI.
// The host owns the active character, settings, account vault and pet actions.
function mount(api) {
  const host = document.createElement('div');
  host.id = 'omni-atlas';
  host.hidden = true;
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-label', '潮汐群岛与角色档案');
  host.setAttribute('aria-modal', 'true');
  const root = host.attachShadow({ mode: 'open' });
  const pageStyle = document.createElement('style');
  pageStyle.textContent = transitions;
  document.head.append(pageStyle);
  const style = document.createElement('style');
  style.textContent = [instrumentsCSS.replace(':root', ':host').replace('body {', ':host {'),
    shell, archiveCSS, tidesCSS, studioCSS, gardenCSS, shelfCSS, responsive, shoreCSS, jewelsCSS, tapeCSS, machineCSS, workshopCSS, forgeCSS, arcadeCSS, harborCSS, patrolCSS].join('\n');
  root.innerHTML = view;
  root.querySelector('.brand').insertAdjacentHTML('afterbegin',seal);
  host.style.setProperty('--observatory', 'url("'+scenes+'beacon.png")');
  root.prepend(style);
  document.body.append(host);
  const $ = id => root.getElementById(id);
  const main = root.querySelector('.main');
  const nav = [...root.querySelectorAll('[data-tab]')];
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const instruments = createInstruments(root);
  for (const id of ['modelThumbnails', 'roster', 'teamLine']) wheelScroll($(id), true);
  let snap, toastTimer, transition, targetPage, generation = 0, origin;
  const portraits = new Map();
  function showToast(message, error = false) {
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
      const result = localGarden(snap.current.character,op,slot,crop);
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
  function apply(tab, opening=false) {
    $('toast').classList.remove('visible');
    const previous=nav.find(b=>b.classList.contains('active'));
    const selected=nav.find(b=>b.dataset.tab===(tab==='archive'?'model':tab));
    const from=previous?.offsetLeft;
    main.dataset.page = tab;
    for (const button of nav) {
      const active = button.dataset.tab === (tab === 'archive' ? 'model' : tab);
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    for (const section of root.querySelectorAll('.tab')) section.classList.toggle('active', section.id === 'tab-' + tab);
    if(!opening&&previous&&selected&&previous!==selected&&!reduced.matches&&document.startViewTransition){
      const offset=from-selected.offsetLeft;
      selected.animate([{transform:'translateX('+offset+'px) skew(-9deg)'},{transform:'skew(-9deg)'}],
        {pseudoElement:'::before',duration:230,easing:'cubic-bezier(.2,.76,.24,1)'});
    }
    signal('pet-page');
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
    if (reduced.matches || !document.startViewTransition || document.hidden) return apply(tab);
    targetPage = tab;
    // Capture one complete page on each side. Character and landscape stay intact.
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
  const archive = createArchive({ root, instruments, api: settingsAPI, update, runAction: api.runAction,
    showToast, onPreview: id => signal('pet-preview', id) });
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
  const trial=installTrial({root,desktop,settingsAPI});
  const arcade=installArcade({root,desktop,settingsAPI,...trial});
  function refresh(next) {
    if (host.hidden || !next?.characters?.length) return;
    for (const id of portraits.keys()) {
      const c = next.characters.find(item => item.id === id);
      if (!c || c.packVersion !== snap?.characters.find(item => item.id === id)?.packVersion) portraits.delete(id);
    }
    snap = { current: { character: next.current.character }, characters: next.characters.map(c => ({
      ...c, builtin: c.builtin ?? !c.custom, name: c.nameEn ? c.name + ' (' + c.nameEn + ')' : c.name,
    })) };
    $('portableBadge').textContent = next.mobile ? 'ANDROID' : next.isPortable ? '便携模式' : '本地运行';
    $('versionText').textContent = next.version ? 'v' + next.version : 'BLACK SHORES';
    archive.render(snap);
    signal('pet-snapshot');
  }
  function hide() {
    if (host.hidden) return false;
    if (arcade.back() || trial.back()) return true;
    ++generation;
    transition?.skipTransition();
    transition = targetPage = null;
    $('lightTable').hidden = host.hidden = true;
    document.documentElement.classList.remove('atlas-visible', 'atlas-backwards');
    signal('pet-page');
    if(api.surface) api.surface.inert = false;
    origin?.focus?.({ preventScroll: true });
    return true;
  }
  for (const button of nav) button.onclick = () => openPage(button.dataset.tab);
  $('closeBtn').onclick = hide;
  const radio = $('atlasMusic');
  const syncPlayer = () => {
    const isPlaying = document.getElementById('radio')?.classList.contains('playing');
    radio.title = isPlaying ? '暂停配乐' : '播放配乐';
    radio.setAttribute('aria-label',radio.title);
    radio.setAttribute('aria-pressed',String(!!isPlaying));
  };
  radio.onclick=()=>document.querySelector('#radio .playToggle')?.click();
  new MutationObserver(syncPlayer).observe(document.getElementById('radio'),{attributes:true,attributeFilter:['class']});
  syncPlayer();
  $('optionsBtn').onclick = () => { hide(); api.go('appearance'); };
  $('toCommunity').onclick = () => { hide(); api.go('community'); };
  return {
    refresh, hide,
    open(tab, next) {
      if (!host.hidden) { refresh(next); openPage(tab); return; }
      origin = document.activeElement;
      if(api.surface) api.surface.inert = true;
      document.documentElement.classList.add('atlas-visible');
      host.toggleAttribute('day', !!next.mobile && document.documentElement.dataset.theme === 'light');
      host.toggleAttribute('mobile', !!next.mobile);
      host.hidden = false;
      // Sync the active classes before reading the layout for a newly opened tab.
      apply(tab,true);
      refresh(next);
      signal('pet-page');
      root.querySelector('nav .active')?.focus({ preventScroll: true });
    },
  };
}

window.OmniAtlas = {
  bindEffects,
  has: tab => tabs.includes(tab),
  refresh: next => instance?.refresh(next),
  hide: () => instance?.hide() || false,
  open(tab, next, api) {
    if (!next.characters?.length || !tabs.includes(tab)) return;
    instance ??= mount(api);
    instance.open(tab, next);
  },
};
