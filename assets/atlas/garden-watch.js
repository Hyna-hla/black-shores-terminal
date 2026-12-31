import { bedsPerIsland } from './farm.cjs';
import { islands } from './island-info.js';
import { plantArt } from './produce.js';

// Keep only the timers and the three crop IDs. This view never writes to the save.
let destination = -1, report;
export function nextGardenSite(fallback) {
  const site = destination;
  destination = -1;
  return site < 0 ? fallback : site;
}
export function gardenChanged(garden) { report?.(garden); }

function currentPlot(plots, now) {
  let ripe = 0, dry = 0, nearest, water, harvest;
  for (const p of plots) {
    if (p.due === null) { dry++; water ??= p; }
    else if (p.due <= now) {
      ripe++;
      if (!harvest || harvest.due > p.due) harvest = p;
    } else if (!nearest || nearest.due > p.due) nearest = p;
  }
  const target = harvest || water || nearest;
  if (!target) return null;
  return { ...target, ripe, dry, wake: nearest?.due, mode: ripe ? 'ripe' : dry ? 'dry' : 'grow' };
}

export function watchGarden(read) {
  const link = document.querySelector('#mainNav [data-tab="garden"],#rail [data-nav="garden"]');
  if (!link || report) return;
  const anchor = document.getElementById('findAnything');
  const badge = document.createElement('span');
  badge.className = 'crop-count';
  badge.setAttribute('aria-hidden','true');
  link.append(badge);
  let peek;
  if (anchor) {
    peek = document.createElement('button');
    peek.type = 'button';
    peek.id = 'gardenPeek';
    peek.hidden = true;
    peek.innerHTML = '<svg viewBox="-44 -46 88 85" aria-hidden="true"></svg><span><small></small><b></b></span><i></i>';
    anchor.after(peek);
    // These two controls live in the settings document, outside the Atlas
    // shadow root. A pending count uses the rail's existing number column.
    const style = document.createElement('style');
    style.textContent = `
      @layer shore-shell {
        .rail #mainNav [data-tab=garden]:has(.crop-count:not([hidden])) .n {display:none!important}
      }
      .app aside.rail #mainNav button[data-tab=garden] .crop-count:not([hidden]) {
        position:static;grid-area:1/3;justify-self:end;min-width:18px;height:18px;
        margin:0;font-size:11px;font-variant-numeric:tabular-nums;
      }
      .app .rail #gardenPeek {
        background:var(--c-paper);border:1px solid var(--c-line);color:var(--c-ink);
        font-variant-numeric:tabular-nums;gap:5px;
      }
      .app .rail #gardenPeek small {color:var(--c-note)}
      .app .rail #gardenPeek svg {filter:saturate(.8)}
      .app .rail #gardenPeek:focus-visible {outline:2px solid var(--c-blue);outline-offset:2px}
      @media(hover:hover) {.app .rail #gardenPeek:hover {background:var(--c-soft);border-color:var(--c-blue)}}
      .app .rail #gardenPeek:active {background:var(--c-water)}
      html[data-motion=off] .rail #gardenPeek {animation:none!important;transition:none!important;scale:none!important}
      @media(prefers-reduced-motion:reduce) {
        .app .rail #gardenPeek {animation:none!important;transition:none!important;scale:none!important}
      }`;
    document.head.append(style);
  }
  let plots = [], timer, revision = 0, last = '';
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  function show() {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = Date.now(), state = currentPlot(plots, now);
    if (!state) {
      badge.hidden = true;
      if (peek) peek.hidden = true;
      link.removeAttribute('data-field');
      link.removeAttribute('title');
      link.removeAttribute('aria-label');
      last = '';
      return;
    }
    const { site, mode, crop, ripe, dry, due, wake } = state;
    const key = [site,mode,crop,ripe,dry,due].join('/');
    const name = islands[site].name, remaining = Math.max(0, Math.ceil((due-now)/1000));
    const clock = Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
    const count = plots.filter(p => p.site===site && (ripe ? p.due!=null && p.due<=now : p.due===null)).length;
    const label = ripe ? '可收获 '+count+' 块' : dry ? '待浇水 '+count+' 块' : clock+' 后成熟';
    if (key !== last) {
      last = key;
      const text = ripe ? '三岛共 '+ripe+' 块可收获' : dry ? '共 '+dry+' 块待浇水' : '作物生长中';
      link.title = '岛上菜圃 · '+text+' · '+name;
      link.setAttribute('aria-label', link.title);
      link.dataset.field = mode;
      badge.hidden = !(ripe || dry);
      put(badge,String(ripe||dry));
      if (peek) {
        peek.hidden = false;
        peek.dataset.mode = mode;
        peek.querySelector('svg').innerHTML = plantArt[crop];
        put(peek.querySelector('small'), name);
        peek.title = '前往'+name+' · '+text;
      }
    }
    if (peek) put(peek.querySelector('b'), label);
    // Refresh only the visible countdown. Else wake at the next harvest boundary.
    if (wake) {
      const ticking = mode==='grow' && peek?.getClientRects().length;
      const delay = ticking ? ((wake-now-1)%1000)+1 : wake-now;
      timer = setTimeout(show, Math.min(2147483000,Math.max(35,delay+5)));
    }
  }
  function enter() {
    // Navigation from an island map always respects the island the user picked.
    if (['map','garden'].includes(window.OmniAtlas?.page)) return;
    destination = currentPlot(plots, Date.now())?.site ?? -1;
    setTimeout(() => { destination = -1; }, 0);
  }
  link.addEventListener('click', enter, true);
  if (peek) peek.onclick = () => link.click();
  report = garden => {
    if (!garden?.plots || !garden.crops) return;
    revision++;
    plots = garden.plots.flatMap((p,i) => p ? [{
      site: Math.floor(i/bedsPerIsland), crop: p.crop,
      due: p.watered==null ? null : p.watered+garden.crops[p.crop].ms
    }] : []);
    show();
  };
  async function refresh() {
    if (document.hidden) { clearTimeout(timer); return; }
    const ticket = ++revision;
    try { const result = await read(); if (ticket===revision) report(result); }
    catch { /* A damaged save must not prevent the rest of the home from opening. */ }
  }
  document.addEventListener('visibilitychange',refresh);
  window.settingsAPI?.onGardenChange?.(refresh);
  window.addEventListener('pet-page',show);
  if (peek) {
    new ResizeObserver(show).observe(peek);
    new MutationObserver(show).observe(document.querySelector('.app'),{attributes:true,attributeFilter:['data-active']});
  }
  refresh();
}

