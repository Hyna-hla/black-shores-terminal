'use strict';
// Shared by the desktop shell and the Android WebView. Only local character IDs are stored.
(() => {
  const key = 'shore4.castShelf.v1';
  const control = () => window.__BS_CONTROL__;
  const current = () => control()?.getSnapshot?.();
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    if (tag === 'button') el.type = 'button';
    return el;
  };
  const unique = ids => Array.isArray(ids) ? [...new Set(ids.filter(id => typeof id === 'string'))] : [];
  let data;
  try { data = JSON.parse(localStorage.getItem(key)); } catch {}
  const favorites = new Set(unique(data?.favorites));
  let recent = unique(data?.recent).slice(0, 9);
  function save() {
    try { localStorage.setItem(key, JSON.stringify({favorites:[...favorites], recent})); }
    catch { control()?.showToast('此设备暂时不能保存收藏，本次仍可使用'); }
  }
  const has = c => favorites.has(c.id);
  const count = chars => chars.filter(has).length;
  function remember(id) {
    if (!id || recent[0] === id) return;
    recent = [id, ...recent.filter(item => item !== id)].slice(0, 9);
    save();
  }
  // Desktop commits even while the home scene is suspended. Mobile announces
  // its selection only after the replacement model has loaded successfully.
  if (!window.settingsAPI) window.addEventListener('v37-character-change', e => remember(e.detail.id));
  function star() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d','M12 2.9 15.04 9l6.76.98-4.9 4.77 1.16 6.72L12 18.28 5.94 21.47 7.1 14.75 2.2 9.98 8.96 9Z');
    svg.append(path);
    return svg;
  }
  function pin(c, onToggle, withText = false) {
    const btn = make('button','cast-pin');
    const label = make('span','');
    btn.append(star());
    if (withText) btn.append(label);
    function refresh() {
      const on = has(c);
      btn.setAttribute('aria-pressed',String(on));
      btn.title = (on ? '取消收藏' : '收藏') + ' · ' + c.name;
      btn.setAttribute('aria-label',btn.title);
      label.textContent = on ? '已收藏' : '收藏';
    }
    refresh();
    btn.onclick = () => {
      if (has(c)) favorites.delete(c.id); else favorites.add(c.id);
      save();
      refresh();
      onToggle();
      window.petHaptic?.('tick');
    };
    return btn;
  }
  // A stable pigment for each character, independent of sort order and language.
  function decorate(card,c) {
    let seed = 7;
    for (const ch of c.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const pigments = ['81,165,232','99,194,180','160,141,230','240,171,106','217,139,175','104,143,209'];
    card.style.setProperty('--pigment', pigments[seed % pigments.length]);
    card.style.setProperty('--azimuth', (seed % 140 - 70) + 'deg');
    const orbit = make('i','cast-orbit');
    orbit.setAttribute('aria-hidden','true');
    card.firstElementChild.prepend(orbit);
  }
  const dialog = make('dialog','cast-shelf');
  dialog.id = 'castShelf';
  dialog.setAttribute('aria-labelledby','castShelfTitle');
  document.body.append(dialog);
  const trigger = document.getElementById('castQuick');
  trigger.prepend(star());
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-controls',dialog.id);
  dialog.addEventListener('click',e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('keydown',e => e.stopPropagation());
  const close = () => { if (!dialog.open) return false; dialog.close(); return true; };
  function show() {
    const state = current();
    const chars = state?.characters;
    const active = chars?.find(c => c.id === state.current.character);
    if (!active) return;
    remember(active.id);
    const title = make('h2','', '常用角色');
    title.id = 'castShelfTitle';
    const header = make('header','');
    const x = make('button','shelf-close','×');
    x.setAttribute('aria-label','关闭');
    x.onclick = close;
    header.append(title,x);
    const role = make('div','shelf-current');
    const pic = c => {
      const img = make('img','');
      img.alt = '';
      Promise.resolve(control().portrait(c)).then(url => {if (url && img.isConnected) img.src = url;}).catch(() => {});
      return img;
    };
    role.append(pic(active), make('div','',active.name), pin(active, () => {
      fill();
      // A hidden roster may still be mounted in either shell.
      window.dispatchEvent(new Event('cast-shelf-change'));
    }, true));
    const body = make('div','shelf-scroll');
    const all = make('button','shelf-all','打开角色库　→');
    all.onclick = () => { close(); control().openPage('roster'); };
    const byId = new Map(chars.map(c => [c.id,c]));
    function group(title,list) {
      body.append(make('h3','',title));
      const row = make('div','shelf-list');
      for (const c of list) {
        const btn = make('button','shelf-pick');
        btn.append(pic(c),make('span','',c.name));
        btn.title = c.name;
        btn.setAttribute('aria-pressed',String(c.id === active.id));
        btn.onclick = () => {
          close();
          if (c.id !== active.id) control().setCharacter(c.id,c.name);
        };
        row.append(btn);
      }
      body.append(row);
    }
    function fill(){
      body.replaceChildren();
      const pinned = [...favorites].reverse().map(id => byId.get(id)).filter(Boolean);
      const last = recent.map(id => byId.get(id)).filter(c => c && c.id !== active.id && !has(c)).slice(0,8);
      if (pinned.length) group('我的收藏 · '+pinned.length,pinned);
      else body.append(make('p','','点上方的星标收藏当前角色，也可以在角色库里收藏。'));
      if (last.length) group('最近陪伴',last);
    }
    dialog.replaceChildren(header,role,body,all);
    fill();
    dialog.showModal();
  }
  trigger.onclick = show;
  // Keep a half-entered alias through account refreshes. Drafts are never persisted.
  const drafts = new Map();
  function accountForm(adapter, head, row, input, channel) {
    const id = adapter.id;
    const toggle = make('button','account-expand');
    const draft = drafts.get(id) || {open:false, alias:'', channel:channel.value};
    input.value = draft.alias;
    if ([...channel.options].some(opt => opt.value === draft.channel)) channel.value = draft.channel;
    input.setAttribute('aria-label',adapter.nameZh + '账号备注');
    channel.setAttribute('aria-label',adapter.nameZh + '服务区');
    input.addEventListener('input',() => { draft.alias = input.value; });
    channel.addEventListener('change',() => { draft.channel = channel.value; });
    row.id = 'new-account-' + id;
    row.classList.add('account-form');
    toggle.setAttribute('aria-controls',row.id);
    function sync() {
      row.hidden = !draft.open;
      toggle.setAttribute('aria-expanded',String(draft.open));
      toggle.textContent = draft.open ? '收起' : '＋ 添加';
      toggle.setAttribute('aria-label', (draft.open ? '收起' : '添加') + adapter.nameZh + '账号');
    }
    toggle.onclick = () => {
      draft.open = !draft.open;
      drafts.set(id,draft);
      sync();
      if (draft.open) input.focus();
    };
    head.append(toggle);
    sync();
  }
  function added(id) {
    drafts.delete(id);
    const row = document.getElementById('new-account-'+id);
    if (row && !row.hidden) {
      row.querySelector('input').value = '';
      row.querySelector('input').dispatchEvent(new Event('input'));
      row.parentElement.querySelector('.account-expand')?.click();
      drafts.delete(id);
    }
  }
  window.CastShelf = {pin, decorate, has, count, close, remember};
  window.CommunityForm = {attach:accountForm, added};
})();
