'use strict';

// Black Shores Terminal v3.7 — Control Center Logic (Zero innerHTML; safe DOM APIs only)
(() => {
  const api = window.settingsAPI;
  const K = window.ShoreKinetics;
  const $ = (id) => document.getElementById(id);
  const pad = (n, l = 2) => String(n).padStart(l, '0');

  let snap = null;
  let activeGameFilter = 'all';
  let provider = 'openai';
  let dirtyLlm = false;
  let activeRoute = 'home';
  let lastLogText = '';
  let tideCanvasLoops = [];
  let tideRaf = 0;

  const ROUTE_ORDER = ['home', 'map', 'shelf', 'garden', 'roster', 'community', 'appearance'];
  const ROUTE_META = {
    home:       ['00', 'COMPANION', '陪伴', ''],
    map:        ['01', 'TIDAL ATLAS', '潮汐群岛', '三维群岛海图与驻岛角色'],
    shelf:      ['02', 'TAPE DECK', '角色卡带', '立体带架与磁带装载'],
    garden:     ['03', 'SEED BANK', '岛上菜圃', '驻岛播种与作物投喂'],
    roster:     ['04', 'ROSTER', '全角色库', '选择主宠和搭档，或将角色包拖到桌宠上导入。'],
    community:  ['05', 'DAILY NOTES', '便笺签到', '查看体力恢复进度，管理各社区的账号和签到。'],
    appearance: ['06', 'APPEARANCE', '外观与互动', '调整桌宠在屏幕上的大小、动作、主题和声音。'],
    model:      ['AR', 'RESONANCE ARCHIVE', '共鸣档案', '角色立体互动档案'],
    archive:    ['PL', 'CHARACTER PLATE', '角色图版', '角色构造图版'],
    trial:      ['EX', 'ABYSSAL EXPEDITION', '深潮远征', '装备配装与远征试炼'],
  };

  const STATUS_META = {
    SUCCESS: { label: '已完成', cls: 'ok' },
    ALREADY_DONE: { label: '已签到', cls: 'ok' },
    NEEDS_HUMAN_VERIFICATION: { label: '需人工验证', cls: 'warn' },
    NEEDS_LOGIN: { label: '需登录', cls: 'warn' },
    DEGRADED_WEBVIEW: { label: '网页降级', cls: 'warn' },
    FAILED: { label: '失败', cls: 'danger' },
  };
  const CHANNEL_LABELS = { official: '官服', bilibili: 'B服', global: '国际服' };
  const GAME_LABELS = {
    wuwa: '鸣潮',
    genshin: '原神',
    hsr: '崩坏：星穹铁道',
    arknights: '明日方舟',
    endfield: '终末地',
    nte: '异环',
  };
  const GAME_SHORT = {
    wuwa: 'WUWA',
    genshin: 'GENSHIN',
    hsr: 'HSR',
    arknights: 'ARKNIGHTS',
    endfield: 'ENDFIELD',
    'silver-palace': 'SILVER',
    nte: 'NTE',
    anime: 'ANIME',
    custom: 'CUSTOM',
  };

  function projectNoteLocal(note, nowMs = Date.now()) {
    const parsedFetched = Date.parse(note?.fetchedAt);
    const fetchedMs = Number.isFinite(parsedFetched) ? parsedFetched : nowMs;
    const elapsedSec = Math.max(0, Math.floor((nowMs - fetchedMs) / 1000));
    const max = Math.max(0, Number(note?.stamina?.max) || 0);
    const current = Math.max(0, Math.min(max || Number(note?.stamina?.current) || 0, Number(note?.stamina?.current) || 0));
    const recovery = Math.max(0, Number(note?.stamina?.recoverySecPerPt) || 0);
    const gained = recovery > 0 ? Math.floor(elapsedSec / recovery) : 0;
    const projectedCurrent = max > 0 ? Math.min(max, current + gained) : current;
    const remainingPts = Math.max(0, max - projectedCurrent);
    const remInto = recovery > 0 ? elapsedSec % recovery : 0;
    const remainingSecToFull = remainingPts === 0 || recovery <= 0 ? 0 : remainingPts * recovery - remInto;
    const isFull = max > 0 && projectedCurrent >= max;
    const isNearCap = max > 0 && projectedCurrent / max >= 0.9;
    return { projectedCurrent, remainingSecToFull, isFull, isNearCap };
  }

  function makeChip(text, cls = '') {
    const el = document.createElement('span');
    el.className = 'note-chip' + (cls ? ' ' + cls : '');
    el.textContent = text;
    return el;
  }

  function showToast(message, isError = false) {
    if (K?.toast) {
      K.toast(message, isError);
      return;
    }
    const el = $('toast');
    if (el) {
      el.textContent = message;
      el.classList.toggle('err', isError);
      el.classList.add('visible');
    }
  }

  function applySnapshot(next) {
    if (!next) return;
    snap = next;
    renderAll();
  }

  async function update(patch, toastMsg) {
    const res = await api.update(patch);
    if (!res?.ok) {
      showToast(res?.error || '保存失败', true);
      return false;
    }
    if (res.snapshot) snap = res.snapshot;
    renderAll();
    if (toastMsg) showToast(toastMsg);
    return true;
  }

  async function runAction(name, payload, toastMsg) {
    const res = await api.action(name, payload);
    if (!res?.ok) {
      showToast(res?.error || '操作失败', true);
      return res;
    }
    if (res.snapshot) snap = res.snapshot;
    renderAll();
    if (!res.cancelled && toastMsg) showToast(toastMsg);
    return res;
  }

  async function runCommunity(name, payload, toastMsg) {
    const res = await api.communityAction(name, payload);
    if (!res?.ok) {
      showToast(res?.error || '操作失败', true);
      return res;
    }
    if (res.community && snap) snap.community = res.community;
    renderCommunity(name === 'run-all' || name === 'run-account');
    if (toastMsg) showToast(toastMsg);
    return res;
  }

  const faces = new Map();
  function getPortrait(c) {
    if (!faces.has(c.id) || faces.get(c.id).version !== c.packVersion) {
      faces.set(c.id, { version: c.packVersion, src: api.getPortrait(c.id).catch(() => null) });
    }
    return faces.get(c.id).src;
  }

  // Live topbar clock
  function tickClock() {
    const el = $('clock');
    if (!el) return;
    const d = new Date();
    el.textContent = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => pad(n)).join(':');
  }
  tickClock();
  setInterval(tickClock, 1000);

  // Sync topbar breadcrumb & sidebar active highlight
  function syncShellChrome(tab) {
    const [num, en, cn, desc] = ROUTE_META[tab] || ['--', tab.toUpperCase(), tab, ''];
    const crumbCode = $('crumbCode');
    const crumbName = $('crumbName');
    if (K) {
      K.scramble(crumbCode, `${num} / ${en}`, 500);
      K.scramble(crumbName, cn, 420);
    } else {
      if (crumbCode) crumbCode.textContent = `${num} / ${en}`;
      if (crumbName) crumbName.textContent = cn;
    }
    $('pageTitle').textContent = cn;
    $('pageDesc').textContent = desc;
    const navMatch = ROUTE_ORDER.includes(tab) ? tab : (tab === 'model' || tab === 'archive') ? 'home' : 'map';
    document.querySelectorAll('.rail .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === navMatch);
    });
    const app = document.querySelector('.app');
    app.dataset.active = tab;
    app.classList.toggle('atlas-on', window.OmniAtlas.has(tab));
    activeRoute = tab;
  }

  function moveSegIndicator(seg, instant = false) {
    if (!seg) return;
    const btn = seg.querySelector('button.active');
    const ind = seg.querySelector('.ind');
    if (!btn || !ind) return;
    if (instant || K?.isOff?.()) ind.style.transition = 'none';
    ind.style.width = btn.offsetWidth + 'px';
    ind.style.transform = `translateX(${btn.offsetLeft}px)`;
    if (instant || K?.isOff?.()) {
      void ind.offsetWidth;
      ind.style.transition = '';
    }
  }

  function syncSwitchState(input, animate = false) {
    const label = input?.closest('.switch.tg');
    if (!label) return;
    const st = label.querySelector('.st');
    const checked = Boolean(input.checked);
    const txt = checked ? 'ENABLED' : 'DISABLED';
    if (st) {
      if (animate && K) K.scramble(st, txt, 360);
      else st.textContent = txt;
    }
    if (animate && K && !K.isReduced()) {
      const sweep = label.querySelector('.sweep');
      const knob = label.querySelector('.knob');
      if (checked && sweep) {
        K.A(sweep, [{ transform: 'translateX(-101%)' }, { transform: 'translateX(101%)' }], { duration: 500, easing: K.E.swift });
      }
      if (knob) {
        K.A(knob, [{ scale: '1' }, { scale: '1.25 .8' }, { scale: '1' }], { duration: 400, easing: K.E.settle });
      }
    }
  }

  // Create Companion Home Controller
  const home = window.createCompanion({ api, update, openPage, showToast, getPortrait, runAction });

  // ============================================================
  // ROSTER PAGE (9.6 + 3D Tilt + Spring Underline + Flying Badge)
  // ============================================================
  let rosterKey;
  function moveRosterUnderline(instant = false) {
    const filters = $('rosterFilters');
    const active = filters?.querySelector('.filter-pill.active');
    const ul = filters?.querySelector('.ul');
    if (!active || !ul) return;
    if (instant || K?.isOff?.()) ul.style.transition = 'none';
    ul.style.width = active.offsetWidth + 'px';
    ul.style.transform = `translateX(${active.offsetLeft}px)`;
    if (instant || K?.isOff?.()) {
      void ul.offsetWidth;
      ul.style.transition = '';
    }
  }

  function renderRoster(animateStagger = false) {
    const chars = snap.characters || [];
    const games = snap.games || [];
    const cur = snap.current;
    const key = JSON.stringify([
      activeGameFilter, cur.character, cur.buddyEnabled, cur.buddyCharacter,
      chars.map((c) => [c.id, c.name, c.gameId, c.packVersion]),
    ]);
    if (rosterKey === key && !animateStagger) return;
    rosterKey = key;
    for (const id of faces.keys()) if (!chars.some((c) => c.id === id)) faces.delete(id);

    const countChip = $('rosterCountChip');
    if (countChip) countChip.textContent = pad(chars.length);
    $('rosterSummary').textContent = `RESONATORS / 共 ${chars.length} 位角色`;

    const filters = $('rosterFilters');
    filters.textContent = '';
    const counts = { all: chars.length };
    for (const c of chars) counts[c.gameId] = (counts[c.gameId] || 0) + 1;

    const pills = [
      { id: 'all', label: '全部', count: counts.all },
      ...games.map((g) => ({ id: g.id, label: g.nameZh, count: counts[g.id] || 0 })),
    ];
    if (counts.custom) pills.push({ id: 'custom', label: '自定义', count: counts.custom });

    for (const pill of pills) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-pill' + (activeGameFilter === pill.id ? ' active' : '');
      btn.dataset.r = '';
      btn.dataset.code = 'FLT-' + pill.id.toUpperCase();
      btn.textContent = pill.label;
      const small = document.createElement('small');
      small.textContent = pad(pill.count);
      btn.append(small);
      btn.setAttribute('aria-pressed', String(activeGameFilter === pill.id));
      btn.addEventListener('click', (event) => {
        if (activeGameFilter === pill.id) return;
        activeGameFilter = pill.id;
        rosterKey = '';
        renderRoster(true);
        if (!event.detail) filters.querySelector('.active')?.focus({ preventScroll: true });
      });
      filters.append(btn);
    }
    const ul = document.createElement('i');
    ul.className = 'ul';
    filters.append(ul);
    requestAnimationFrame(() => moveRosterUnderline(!animateStagger));

    const grid = $('charGrid');
    grid.textContent = '';
    const visible = activeGameFilter === 'all' ? chars : chars.filter((c) => c.gameId === activeGameFilter);

    visible.forEach((c, idx) => {
      const globalIdx = chars.indexOf(c);
      const numStr = pad(globalIdx + 1);
      const isMain = c.id === cur.character;
      const isBuddy = cur.buddyEnabled && c.id === cur.buddyCharacter;

      const card = document.createElement('div');
      card.className = 'char-card' + (isMain ? ' main-active' : '');

      const ghostn = document.createElement('span');
      ghostn.className = 'ghostn';
      ghostn.textContent = numStr;

      const head = document.createElement('div');
      head.className = 'head';
      const chip = document.createElement('span');
      chip.className = 'chip' + (isMain ? '' : ' line');
      chip.textContent = numStr;
      const gameTag = document.createElement('span');
      gameTag.className = 'tag';
      gameTag.textContent = GAME_SHORT[c.gameId] || (c.gameId || 'PACK').toUpperCase();
      head.append(chip, gameTag);

      const pic = document.createElement('div');
      pic.className = 'pic';
      const portrait = new Image();
      portrait.alt = c.name;
      portrait.decoding = 'async';
      getPortrait(c).then((src) => {
        if (src && portrait.isConnected) portrait.src = src;
      });
      pic.append(portrait);

      const nm = document.createElement('div');
      nm.className = 'nm';
      const b = document.createElement('b');
      b.textContent = c.name;
      b.title = c.name;
      const small = document.createElement('small');
      small.textContent = `${(c.nameEn || c.id).toUpperCase()} · ${c.gameName || c.gameId}`;
      nm.append(b, small);

      const actions = document.createElement('div');
      actions.className = 'char-card-actions';

      const btnMain = document.createElement('button');
      btnMain.type = 'button';
      btnMain.dataset.r = '';
      btnMain.dataset.code = 'SET-MAIN';
      btnMain.textContent = isMain ? '当前主宠' : '设为主宠';
      btnMain.onclick = () => {
        if (isMain) return;
        const doUpdate = () => update({ character: c.id }, `主宠已切换 · ${c.name}`);
        if (K?.flyBadge) {
          K.flyBadge(chip, $('mainFace'), `${numStr} · ${c.name}`, doUpdate);
        } else {
          doUpdate();
        }
      };

      const btnBuddy = document.createElement('button');
      btnBuddy.type = 'button';
      btnBuddy.dataset.r = '';
      btnBuddy.dataset.code = 'SET-BUDDY';
      btnBuddy.textContent = isBuddy ? '当前副宠' : '设为副宠';
      btnBuddy.onclick = () => update({ buddyCharacter: c.id, buddyEnabled: true }, `已召唤副宠 · ${c.name}`);

      actions.append(btnMain, btnBuddy);
      if (!c.builtin) {
        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'danger';
        btnDel.dataset.r = '';
        btnDel.dataset.code = 'HOLD-DEL';
        btnDel.textContent = '移除';
        if (K?.bindLongPress) {
          K.bindLongPress(btnDel, () => runAction('remove-pack', { id: c.id }, `已移除 ${c.name}`));
        } else {
          btnDel.onclick = () => runAction('remove-pack', { id: c.id }, `已移除 ${c.name}`);
        }
        actions.append(btnDel);
      }

      // 3D pointer tilt (±12deg / ±10deg) + radial highlight
      card.addEventListener('pointermove', (e) => {
        if (K?.isReduced?.()) return;
        const r = card.getBoundingClientRect();
        const u = (e.clientX - r.left) / Math.max(1, r.width);
        const v = (e.clientY - r.top) / Math.max(1, r.height);
        card.classList.add('tilt');
        card.style.setProperty('--ry', ((u - 0.5) * 12).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((0.5 - v) * 10).toFixed(2) + 'deg');
        card.style.setProperty('--sx', (u * 100).toFixed(1) + '%');
        card.style.setProperty('--sy', (v * 100).toFixed(1) + '%');
      });
      card.addEventListener('pointerleave', () => {
        card.classList.remove('tilt');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });

      card.append(ghostn, head, pic, nm, actions);
      grid.append(card);

      if (animateStagger && K && !K.isOff()) {
        K.A(
          card,
          [
            { opacity: 0, transform: 'translateY(24px) scale(.97)', filter: 'blur(5px)' },
            { opacity: 1, transform: 'none', filter: 'blur(0)' },
          ],
          { duration: 640, delay: Math.min(idx, 12) * 42, easing: K.E.expo },
        );
      }
    });
  }

  // ============================================================
  // DAILY NOTES & TIDE-GAUGE CANVAS METERS (9.7 + P1 #12)
  // ============================================================
  function stopTideCanvasLoop() {
    cancelAnimationFrame(tideRaf);
    tideRaf = 0;
  }

  function startTideCanvasLoop() {
    stopTideCanvasLoop();
    if (!tideCanvasLoops.length || !$('tab-community').classList.contains('active') || document.hidden) return;
    let lastDraw = 0;
    const drawFrame = (now) => {
      if (!$('tab-community').classList.contains('active') || document.hidden) {
        tideRaf = 0;
        return;
      }
      if (now - lastDraw >= 32) {
        lastDraw = now;
        const cs = getComputedStyle(document.documentElement);
        const accCol = cs.getPropertyValue('--acc').trim() || '#35e3c1';
        const dangerCol = cs.getPropertyValue('--danger').trim() || '#ff6b4a';
        const phase = K?.isReduced?.() ? 0 : now * 0.0022;
        for (const item of tideCanvasLoops) {
          const { canvas, ratio, nearCap, seed } = item;
          if (!canvas.isConnected) continue;
          const ctx = canvas.getContext('2d');
          const W = canvas.width;
          const H = canvas.height;
          ctx.clearRect(0, 0, W, H);
          const waterY = H * (1 - ratio);
          const col = nearCap ? dangerCol : accCol;

          // Back wave
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.28;
          ctx.beginPath();
          ctx.moveTo(0, H);
          for (let x = 0; x <= W; x += 2) {
            const y = waterY + Math.sin(x * 0.14 + phase + seed) * 2.6;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(W, H);
          ctx.closePath();
          ctx.fill();

          // Front wave
          ctx.globalAlpha = 0.82;
          ctx.beginPath();
          ctx.moveTo(0, H);
          for (let x = 0; x <= W; x += 2) {
            const y = waterY + Math.sin(x * 0.18 - phase * 1.2 + seed) * 2.0 + 1.5;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(W, H);
          ctx.closePath();
          ctx.fill();

          // Waterline crest highlight
          ctx.globalAlpha = 1;
          ctx.fillRect(0, Math.max(0, waterY - 1), W, 1.5);
        }
      }
      if (!K?.isReduced?.()) tideRaf = requestAnimationFrame(drawFrame);
      else tideRaf = 0;
    };
    tideRaf = requestAnimationFrame(drawFrame);
  }

  function renderDailyNotes(justCheckedIn = false) {
    const comm = snap?.community;
    if (!comm) return;
    const nowMs = Date.now();
    const noteGrid = $('dailyNoteGrid');
    noteGrid.textContent = '';
    tideCanvasLoops = [];
    stopTideCanvasLoop();

    if (!comm.notes.length) {
      const empty = document.createElement('div');
      empty.className = 'tag';
      empty.style.gridColumn = '1 / -1';
      empty.style.padding = '18px 0';
      empty.textContent = '暂无便笺数据 · 登录账号后点击「刷新便笺」，或在下方手动校准体力进行本地预测。';
      noteGrid.append(empty);
      return;
    }

    const today = new Date();
    const stampDate = `${pad(today.getMonth() + 1)}.${pad(today.getDate())}`;

    comm.notes.forEach((note, idx) => {
      const proj = projectNoteLocal(note, nowMs);
      const max = Math.max(1, Number(note.stamina.max) || 1);
      const ratio = Math.max(0.03, Math.min(1, proj.projectedCurrent / max));

      const card = document.createElement('div');
      card.className = 'note-card' + (proj.isNearCap ? ' near-cap' : '');

      // Vertical Tide-Gauge Canvas
      const meter = document.createElement('div');
      meter.className = 'tide-meter';
      meter.setAttribute('role', 'meter');
      meter.setAttribute('aria-label', `${GAME_LABELS[note.gameId] || note.gameId} ${note.stamina.label}`);
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', String(max));
      meter.setAttribute('aria-valuenow', String(proj.projectedCurrent));
      const cv = document.createElement('canvas');
      cv.width = 44;
      cv.height = 120;
      const ruler = document.createElement('div');
      ruler.className = 'tide-ruler';
      meter.append(cv, ruler);
      tideCanvasLoops.push({ canvas: cv, ratio, nearCap: proj.isNearCap, seed: idx * 1.9 });

      const body = document.createElement('div');
      body.className = 'note-body';

      const head = document.createElement('div');
      head.className = 'note-head';
      const titleEl = document.createElement('strong');
      titleEl.textContent = `${GAME_LABELS[note.gameId] || note.gameId} · ${note.stamina.label}`;
      const valEl = document.createElement('span');
      valEl.className = 'note-val';
      const numSpan = document.createElement('span');
      numSpan.textContent = String(proj.projectedCurrent);
      const maxSmall = document.createElement('small');
      maxSmall.textContent = ` / ${note.stamina.max}`;
      valEl.append(numSpan, maxSmall);
      head.append(titleEl, valEl);

      const metaRow = document.createElement('div');
      metaRow.className = 'note-chips';
      metaRow.append(makeChip(note.source === 'api' ? '实时接口' : '手动校准', note.source === 'api' ? 'done' : ''));
      if (proj.isFull) metaRow.append(makeChip('已回满', 'warn'));
      else if (proj.isNearCap) metaRow.append(makeChip('≥90% 提醒', 'warn'));

      const eta = document.createElement('div');
      eta.className = 'note-eta';
      if (proj.isFull) {
        eta.textContent = 'FULL · 已回满，记得及时清理';
      } else {
        const hrs = Math.floor(proj.remainingSecToFull / 3600);
        const mins = Math.ceil((proj.remainingSecToFull % 3600) / 60);
        eta.textContent = `ETA ${pad(hrs)}H ${pad(mins)}M TO FULL`;
      }

      body.append(head, metaRow, eta);

      if (note.reserve && Number(note.reserve.max) > 0) {
        const resLine = document.createElement('div');
        resLine.className = 'note-eta';
        resLine.textContent = `${note.reserve.label || '储备'} ${note.reserve.current}/${note.reserve.max}`;
        body.append(resLine);
      }

      const capsules = document.createElement('div');
      capsules.className = 'note-chips';
      if (note.dailies && Number(note.dailies.max) > 0) {
        const done = Boolean(note.dailies.claimed) || Number(note.dailies.current) >= Number(note.dailies.max);
        capsules.append(makeChip(`${note.dailies.label || '日常'} ${note.dailies.current}/${note.dailies.max}${done ? ' ✓' : ''}`, done ? 'done' : ''));
      }
      if (note.weeklyBosses && Number(note.weeklyBosses.max) > 0) {
        capsules.append(makeChip(`${note.weeklyBosses.label || '周本'} 剩 ${note.weeklyBosses.remaining}/${note.weeklyBosses.max}`, Number(note.weeklyBosses.remaining) === 0 ? 'done' : ''));
      }
      if (Array.isArray(note.extras)) {
        for (const ex of note.extras) {
          if (!ex?.label) continue;
          const cls = ex.status === 'done' ? 'done' : ex.status === 'warn' ? 'warn' : '';
          capsules.append(makeChip(`${ex.label}: ${ex.valueText || ''}`, cls));
        }
      }
      if (capsules.childElementCount > 0) body.append(capsules);

      card.append(meter, body);

      // Ink Stamp Drop on check-in completion
      if (justCheckedIn) {
        const stamp = document.createElement('span');
        stamp.className = 'checkin-stamp';
        stamp.textContent = `已签到 · ${stampDate}`;
        card.append(stamp);
        if (K && !K.isReduced()) {
          K.A(stamp, [
            { transform: 'rotate(-14deg) scale(1.7)', filter: 'blur(5px)', opacity: 0 },
            { transform: 'rotate(-7deg) scale(1)', filter: 'blur(0)', opacity: 1 },
          ], { duration: 480, delay: idx * 70, easing: K.E.bounce });
        }
      }

      noteGrid.append(card);
    });

    startTideCanvasLoop();
  }

  function renderCommunity(justCheckedIn = false) {
    const comm = snap?.community;
    if (!comm) return;

    renderDailyNotes(justCheckedIn);

    const commGrid = $('communityGrid');
    commGrid.textContent = '';
    comm.adapters.forEach((adapter, aIdx) => {
      const card = document.createElement('div');
      card.className = 'comm-card';

      const head = document.createElement('div');
      head.className = 'comm-head';
      const nameWrap = document.createElement('div');
      const idxSpan = document.createElement('span');
      idxSpan.className = 'comm-idx';
      idxSpan.textContent = pad(aIdx + 1);
      const strong = document.createElement('strong');
      strong.textContent = adapter.nameZh;
      const sub = document.createElement('div');
      sub.className = 'hint';
      sub.textContent = adapter.supportedGames.map((g) => GAME_LABELS[g] || g).join(' / ');
      nameWrap.append(idxSpan, strong, sub);

      const accounts = comm.accounts.filter((a) => a.adapterId === adapter.id);
      const badgeWrap = document.createElement('div');
      badgeWrap.className = 'comm-badges';
      const modeBadge = document.createElement('span');
      modeBadge.className = 'badge' + (adapter.mode === 'webview-only' ? ' warn' : '');
      modeBadge.textContent = adapter.mode === 'webview-only' ? '网页降级' : 'API + WEB';
      const countBadge = document.createElement('span');
      countBadge.className = 'badge';
      countBadge.textContent = `${pad(accounts.length)} 账号`;
      badgeWrap.append(modeBadge, countBadge);
      head.append(nameWrap, badgeWrap);
      card.append(head);

      for (const acct of accounts) {
        const row = document.createElement('div');
        row.className = 'acct-row';
        const top = document.createElement('div');
        top.className = 'acct-top';
        const label = document.createElement('span');
        label.className = 'acct-name';
        label.textContent = `${acct.alias} · ${CHANNEL_LABELS[acct.channel] || acct.channel}`;

        const badges = document.createElement('div');
        badges.className = 'comm-badges';
        const authBadge = document.createElement('span');
        const saved = acct.hasCredential && acct.lastStatus !== 'NEEDS_LOGIN';
        authBadge.className = 'badge ' + (saved ? 'ok' : 'warn');
        authBadge.textContent = saved ? '已保存登录' : '未登录';
        if (saved && acct.adapterId === 'skland') {
          authBadge.textContent = ({ verified: '登录已确认', unbound: '未绑定角色' })[acct.loginState] || '授权待确认';
          if (acct.loginState !== 'verified') authBadge.className = 'badge warn';
        }
        const stMeta = STATUS_META[acct.lastStatus] || { label: acct.lastStatus || '待执行', cls: '' };
        const stBadge = document.createElement('span');
        stBadge.className = 'badge' + (stMeta.cls ? ' ' + stMeta.cls : '');
        stBadge.textContent = stMeta.label;
        if (acct.lastStatus !== 'NEEDS_LOGIN') badges.append(authBadge);
        badges.append(stBadge);
        top.append(label, badges);

        const actions = document.createElement('div');
        actions.className = 'ctrl';
        const btnAuth = document.createElement('button');
        btnAuth.type = 'button';
        btnAuth.className = 'btn sm';
        btnAuth.textContent = acct.hasCredential ? '重新登录' : '登录授权';
        if (saved && acct.adapterId === 'skland') btnAuth.textContent = '打开森空岛';
        btnAuth.onclick = async () => {
          btnAuth.disabled = true;
          try {
            const res = await runCommunity('open-auth', { accountId: acct.accountId, adapterId: acct.adapterId });
            if (res?.ok) showToast(res.message, !res.completed);
          } finally {
            btnAuth.disabled = false;
          }
        };

        const btnRun = document.createElement('button');
        btnRun.type = 'button';
        btnRun.className = 'btn sm primary';
        btnRun.textContent = '立即签到';
        btnRun.onclick = async () => {
          btnRun.disabled = true;
          try {
            const res = await runCommunity('run-account', { accountId: acct.accountId });
            if (!res?.ok) return;
            const status = STATUS_META[res.result.status];
            const lbl = res.result.gameCheckin?.reason === 'NO_BOUND_ROLE' ? '未找到绑定角色' : status?.label;
            showToast(`${acct.alias} · ${lbl || '签到失败'}`, status?.cls !== 'ok');
          } finally {
            btnRun.disabled = false;
          }
        };

        actions.append(btnAuth, btnRun);
        if (acct.hasCredential && acct.adapterId === 'skland') {
          const check = document.createElement('button');
          check.type = 'button';
          check.className = 'btn sm';
          check.textContent = '检查登录';
          check.onclick = async () => {
            check.disabled = true;
            try {
              const res = await runCommunity('confirm-login', { accountId: acct.accountId });
              if (res?.ok) showToast(res.message, !res.completed);
            } finally {
              check.disabled = false;
            }
          };
          actions.insertBefore(check, btnRun);
        }
        if (acct.lastStatus === 'NEEDS_HUMAN_VERIFICATION') {
          const btnVerify = document.createElement('button');
          btnVerify.type = 'button';
          btnVerify.className = 'btn sm verify';
          btnVerify.textContent = '点击手动验证';
          btnVerify.onclick = () => runCommunity('resume-after-human-verify', { accountId: acct.accountId }, '已尝试恢复验证后签到');
          actions.append(btnVerify);
        }

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn sm danger';
        del.textContent = '删除';
        if (K?.bindLongPress) {
          K.bindLongPress(del, () => runCommunity('remove-account', { accountId: acct.accountId }, '已移除账号'));
        } else {
          del.onclick = () => runCommunity('remove-account', { accountId: acct.accountId }, '已移除账号');
        }
        actions.append(del);

        const toggles = document.createElement('div');
        toggles.className = 'ctrl';
        const makeToggle = (text, checked, onChange) => {
          const lb = document.createElement('label');
          lb.className = 'tag';
          lb.style.display = 'inline-flex';
          lb.style.alignItems = 'center';
          lb.style.gap = '5px';
          lb.style.cursor = 'pointer';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = Boolean(checked);
          cb.style.accentColor = 'var(--acc)';
          cb.onchange = () => onChange(cb.checked);
          lb.append(cb, document.createTextNode(text));
          return lb;
        };
        toggles.append(
          makeToggle('社区任务', acct.enableForumTasks, (v) =>
            runCommunity('update-account', { accountId: acct.accountId, patch: { enableForumTasks: v } }),
          ),
          makeToggle('实时便笺', acct.enableDailyNote, (v) =>
            runCommunity('update-account', { accountId: acct.accountId, patch: { enableDailyNote: v } }),
          ),
        );
        row.append(top, actions, toggles);
        card.append(row);
      }

      const addRow = document.createElement('div');
      addRow.className = 'comm-add-row';
      const aliasInput = document.createElement('input');
      aliasInput.type = 'text';
      aliasInput.className = 'inline-input';
      aliasInput.placeholder = '账号备注（如 官服主号）';
      const chSel = document.createElement('select');
      chSel.className = 'inline-select';
      for (const ch of comm.channels) {
        const opt = document.createElement('option');
        opt.value = ch;
        opt.textContent = CHANNEL_LABELS[ch] || ch;
        chSel.append(opt);
      }
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn sm primary';
      addBtn.textContent = '+ 添加账号';
      addBtn.onclick = () =>
        runCommunity('add-account', {
          adapterId: adapter.id,
          alias: aliasInput.value.trim() || `${adapter.nameZh}账号`,
          channel: chSel.value,
        }, `已添加到 ${adapter.nameZh}`);
      addRow.append(aliasInput, chSel, addBtn);
      card.append(addRow);
      commGrid.append(card);
    });

    const logEl = $('communityLog');
    const nextLog = comm.lastLog?.length ? comm.lastLog.join('\n') : '暂无执行记录';
    if (nextLog !== lastLogText) {
      lastLogText = nextLog;
      logEl.textContent = '';
      nextLog.split('\n').forEach((line, i) => {
        const div = document.createElement('div');
        div.textContent = line;
        logEl.append(div);
        if (K && !K.isReduced() && $('tab-community').classList.contains('active')) {
          K.scramble(div, line, 420, Math.min(i, 12) * 40);
        }
      });
    }
  }

  // ============================================================
  // APPEARANCE PAGE & CUSTOM RULER SLIDER (9.8)
  // ============================================================
  const sizeSlider = $('sizeSlider');
  const sizeTicks = sizeSlider?.querySelector('.ticks');
  if (sizeTicks && !sizeTicks.childElementCount) {
    for (let i = 0; i < 30; i++) {
      const tick = document.createElement('i');
      if (i % 5 === 0) tick.className = 'l';
      sizeTicks.append(tick);
    }
  }

  function paintSize(animateReadout = false) {
    const range = $('sizeRange');
    const min = Number(range.min) || 130;
    const max = Number(range.max) || 420;
    const val = Number(range.value) || 220;
    const f = Math.max(0, Math.min(1, (val - min) / (max - min)));
    const pct = (f * 100).toFixed(2) + '%';
    const fill = sizeSlider?.querySelector('.fill');
    const thumb = sizeSlider?.querySelector('.thumb');
    if (fill) fill.style.width = pct;
    if (thumb) thumb.style.left = pct;
    if (sizeTicks) {
      [...sizeTicks.children].forEach((t, i) => t.classList.toggle('f', i / 29 <= f));
    }
    const out = $('sizeValue');
    if (out) {
      out.textContent = '';
      out.append(document.createTextNode(String(val)));
      const unit = document.createElement('small');
      unit.textContent = 'PX';
      out.append(unit);
      if (animateReadout && K && !K.isReduced()) {
        K.A(out, [{ transform: 'scale(1.16)', color: 'var(--accT)' }, { transform: 'none' }], { duration: 400, easing: K.E.bounce });
      }
    }
  }

  function renderUiPrefsControls(instant = false) {
    if (!K) return;
    const p = K.getPrefs();
    document.querySelectorAll('#uiThemeSeg button').forEach((b) => b.classList.toggle('active', b.dataset.uiTheme === p.theme));
    document.querySelectorAll('#uiAccentSeg button').forEach((b) => b.classList.toggle('active', b.dataset.uiAccent === p.accent));
    document.querySelectorAll('#uiMotionSeg button').forEach((b) => b.classList.toggle('active', b.dataset.uiMotion === p.motion));
    document.querySelectorAll('#uiOpeningSeg button').forEach((b) => b.classList.toggle('active', b.dataset.uiOpening === p.opening));
    document.querySelectorAll('#uiPlanetSeg button').forEach((b) => b.classList.toggle('active', b.dataset.uiPlanet === p.planet));
    for (const id of ['uiThemeSeg', 'uiAccentSeg', 'uiMotionSeg', 'uiOpeningSeg', 'uiPlanetSeg']) {
      moveSegIndicator($(id), instant);
    }
  }

  function renderAppearance() {
    const cur = snap.current;
    if (!$('sizeRange').matches(':active')) {
      $('sizeRange').value = String(cur.size);
      paintSize(false);
    }
    document.querySelectorAll('.size-chip').forEach((b) => b.classList.toggle('active', Number(b.dataset.size) === cur.size));
    $('fpsSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.fps) === cur.maxFps));

    const boolMap = {
      followCursor: cur.followCursor,
      ambientIdle: cur.ambientIdle,
      edgeSnap: cur.edgeSnap,
      showHudPill: cur.showHudPill,
      autoRunCommunityOnStart: cur.autoRunCommunityOnStart,
      lockedClickThrough: cur.lockedClickThrough,
      perchOnActiveWindow: cur.perchOnActiveWindow,
      buddyEnabled: cur.buddyEnabled,
      sfxMute: cur.sfxMute,
      autoGhostInGame: cur.autoGhostInGame,
      autostart: cur.autostart,
      bridgeEnabled: cur.bridgeEnabled,
    };
    for (const [id, val] of Object.entries(boolMap)) {
      const el = $(id);
      if (!el) continue;
      el.checked = Boolean(val);
      syncSwitchState(el, false);
    }
    syncSwitchState($('uiSounds'), false);

    $('perchRow').classList.toggle('hidden', !snap.capabilities.perch);
    $('soundSource').textContent = cur.hasTouchSound ? '本机音频 · 原速播放' : '啾噜 · ElevenLabs 生成';
    if (!previewSource) previewLabel();
    $('resetSound').hidden = !cur.hasTouchSound;
    $('ttsSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tts === (cur.ttsMode || 'off')));
    $('grooveSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.groove) === Number(cur.grooveBpm || 0)));

    const buddySel = $('buddyChar');
    const sig = snap.characters.map((c) => `${c.id}|${c.name}`).join(';');
    if (buddySel.dataset.sig !== sig) {
      buddySel.dataset.sig = sig;
      buddySel.textContent = '';
      for (const c of snap.characters) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.name} (${c.gameName})`;
        buddySel.append(opt);
      }
    }
    buddySel.value = cur.buddyCharacter;

    const llm = cur.llmConfig;
    if (!dirtyLlm) {
      provider = llm.provider;
      $('llmEnabled').checked = Boolean(llm.enabled);
      syncSwitchState($('llmEnabled'), false);
      $('llmBase').value = llm.baseUrl;
      $('llmModel').value = llm.model;
    }
    document.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('active', b.dataset.preset === provider));

    $('autoGhostRow').classList.toggle('hidden', !snap.capabilities.windows);
    $('autostartRow').classList.toggle('hidden', !snap.capabilities.autostart);
    if (document.activeElement !== $('bridgePort')) $('bridgePort').value = String(cur.bridgePort);
    $('btnPortable').disabled = Boolean(snap.isPortable);
    $('btnPortable').textContent = snap.isPortable ? '已启用便携模式' : '切换为便携模式';
    $('pomoStatus').textContent = home.book.link.value?.timer?.left ? 'PAUSED · 暂停中' : cur.pomodoro?.active ? `ACTIVE · ${cur.pomodoro.text}` : 'READY · 未开始';
    $('aboutVersion').textContent = `v${snap.version}`;
    $('aboutStorage').textContent = snap.storagePath;
    $('versionText').textContent = `v${snap.version}`;
    $('portableBadge').textContent = snap.isPortable ? 'PORTABLE' : 'LOCAL';

    renderUiPrefsControls(true);
    for (const id of ['fpsSeg', 'ttsSeg', 'grooveSeg']) moveSegIndicator($(id), true);
  }

  function renderAll() {
    if (!snap) return;
    window.OmniAtlas.refresh(snap);
    home.render(snap);
    if ($('tab-roster').classList.contains('active')) renderRoster();
    renderCommunity();
    renderAppearance();
  }

  // ============================================================
  // UNIFIED PAGE ROUTER (GATE WIPE + RADIAL BURST FOR MAP)
  // ============================================================
  const lastScroll = new Map();
  let navBusy = false;

  function openPage(tab) {
    if (!tab) return;
    if (tab.startsWith('journal')) {
      openPage('home');
      const [, action, minutes] = tab.split('-');
      home.book.request(({ focus: 1, history: 2, prefs: 3 })[action] || 0, Number(minutes));
      return;
    }
    home.book.hide();
    home.closeQuickSheet?.();

    const prev = activeRoute;
    if (tab === prev && ((window.OmniAtlas.has(tab) && window.OmniAtlas.page === tab) || !window.OmniAtlas.has(tab))) {
      return;
    }

    const dir = (ROUTE_ORDER.indexOf(tab) >= ROUTE_ORDER.indexOf(prev)) ? 1 : -1;
    const [num, en] = ROUTE_META[tab] || ['--', tab.toUpperCase()];

    // Atlas-backed tabs (map / shelf / garden / model / archive / trial)
    if (window.OmniAtlas.has(tab)) {
      if (!snap) return;
      stopTideCanvasLoop();
      const doOpenAtlas = () => {
        syncShellChrome(tab);
        window.OmniAtlas.open(tab, snap, {
          ...api,
          update,
          runAction,
          go: openPage,
          surface: document.querySelector('.app'),
        });
      };
      if (tab === 'map' && K?.playBurst && !K.isReduced()) {
        K.playBurst(doOpenAtlas);
      } else {
        doOpenAtlas();
        if (K?.playGateBand && !K.isOff()) {
          const atlasEl = document.getElementById('omni-atlas');
          K.playGateBand(num, en, dir, atlasEl);
        }
      }
      return;
    }

    // Desktop-native tabs (home / roster / community / appearance)
    const wasAtlas = window.OmniAtlas.hide(true);
    const prior = document.querySelector('.tab.active');
    const next = $('tab-' + tab);
    if (!next) return;

    window.ShoreInk?.clear?.();
    if (prior && prior !== next) lastScroll.set(prior.id, prior.scrollTop);

    const switchDom = () => {
      document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s === next));
      syncShellChrome(tab);
      home.render(snap);
      if (tab === 'roster' && snap) renderRoster(true);
      if (tab === 'community') startTideCanvasLoop();
      else stopTideCanvasLoop();
      if (tab === 'appearance') {
        requestAnimationFrame(() => {
          for (const id of ['fpsSeg', 'ttsSeg', 'grooveSeg', 'uiThemeSeg', 'uiAccentSeg', 'uiMotionSeg', 'uiOpeningSeg', 'uiPlanetSeg']) {
            moveSegIndicator($(id), true);
          }
          syncChapterIndex();
        });
      }
      next.scrollTop = lastScroll.get(next.id) || 0;
    };

    if (prev === 'roster' && tab === 'home' && window.ShoreUX?.consumeHeroTransition?.(switchDom)) {
      return;
    }

    if (!wasAtlas && prior && prior !== next && K && !K.isOff() && !navBusy) {
      navBusy = true;
      next.classList.add('active');
      next.style.zIndex = '4';
      prior.style.zIndex = '2';
      syncShellChrome(tab);
      if (tab === 'roster' && snap) renderRoster(true);
      const D = K.playGateBand(num, en, dir, next, prior);
      K.enterPage(next, Math.round(D * 0.42));
      setTimeout(() => {
        prior.classList.remove('active');
        prior.style.zIndex = '';
        next.style.zIndex = '';
        prior.getAnimations().forEach((a) => a.cancel());
        navBusy = false;
        switchDom();
      }, D + 24);
    } else {
      switchDom();
      if (K && !K.isOff()) {
        K.playGateBand(num, en, dir, next);
        K.enterPage(next, 180);
      }
    }
  }

  api.onPage(openPage);
  window.addEventListener('v37-atlas-page', (e) => {
    const tab = e.detail?.tab;
    if (tab && ROUTE_META[tab]) syncShellChrome(tab);
  });

  // Sidebar navigation clicks + hover English scramble (5.4)
  document.querySelectorAll('.rail .nav-item').forEach((item) => {
    item.addEventListener('click', () => openPage(item.dataset.tab));
    item.addEventListener('mouseenter', () => {
      const sm = item.querySelector('.nav-copy small');
      if (sm && K) K.scramble(sm, null, 320);
    });
  });
  $('railMainPet')?.addEventListener('click', () => openPage('home'));
  $('railMainPet')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPage('home'); }
  });

  $('returnPet').onclick = () => openPage('home');
  $('closeBtn').onclick = () => api.close();

  // Global keyboard shortcuts (P0 #6: 0-6 nav, Esc, Ctrl+K)
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      window.ShoreUX?.toggleCommandPalette?.();
      return;
    }
    if (e.key === 'Escape' && !e.defaultPrevented) {
      if (window.ShoreUX?.closeOverlays?.()) return;
      if (home.closeQuickSheet?.()) return;
      if (home.player.close()) return;
      if (window.OmniAtlas.hide()) {
        syncShellChrome('home');
        document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-home'));
        home.render(snap);
        return;
      }
      api.close();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    if (e.target?.matches?.('input,textarea,select,[contenteditable="true"]')) return;
    if (document.documentElement.classList.contains('journal-open')) return;
    if (e.key >= '0' && e.key <= '6') {
      const targetTab = ROUTE_ORDER[Number(e.key)];
      if (targetTab) {
        e.preventDefault();
        openPage(targetTab);
      }
    }
  });

  // Roster actions
  $('btnImportPack').onclick = () => runAction('import-pack', null, '角色包已导入');
  $('btnOpenWorkshop').onclick = () => runAction('open-workshop', null, '正在打开离线角色工坊…');

  // Community actions
  K?.registerMagnetic?.($('btnRunAllCheckin'));
  $('btnRunAllCheckin').onclick = async () => {
    const btn = $('btnRunAllCheckin');
    btn.classList.add('busy');
    btn.disabled = true;
    try {
      await runCommunity('run-all', null, '已执行四社区签到与便笺刷新');
    } finally {
      btn.classList.remove('busy');
      btn.disabled = false;
    }
  };
  $('btnRefreshNotes').onclick = () => runCommunity('refresh-notes', null, '已刷新全部实时便笺');
  $('autoRunCommunityOnStart').addEventListener('change', () => {
    syncSwitchState($('autoRunCommunityOnStart'), true);
    update({ autoRunCommunityOnStart: $('autoRunCommunityOnStart').checked });
  });
  $('btnExportBackup').onclick = async () => {
    const res = await runAction('export-backup', null);
    if (res?.ok && !res.cancelled) showToast(`已导出脱敏备份：${res.filePath}`);
  };
  $('btnCalibNote').onclick = () => {
    const val = Number($('calibValue').value);
    if (!Number.isFinite(val) || val < 0) return showToast('请输入有效体力数值', true);
    runCommunity('calibrate-note', { gameId: $('calibGame').value, current: val }, '已更新便笺本地预测');
  };

  // Appearance actions — Audio preview
  const samples = [['tap', '轻点'], ['cheek', '戳脸'], ['double', '双击'], ['cuddle', '摸头'], ['snack', '投喂']];
  let previewCtx, previewSource, audition = 0, nextSample = 0;
  function previewLabel() {
    const btn = $('hearSound');
    if (btn?.lastChild) btn.lastChild.textContent = snap?.current.hasTouchSound ? '试听' : '试听 · ' + samples[nextSample][1];
  }
  const filePicker = $('soundFile');
  const audioContext = () => (previewCtx ??= new AudioContext());
  function stopPreview() {
    audition++;
    if (previewSource) {
      try { previewSource.stop(); } catch {}
      previewSource = null;
    }
    previewLabel();
  }
  $('chooseSound').onclick = () => filePicker.click();
  filePicker.onchange = async () => {
    const file = filePicker.files?.[0];
    filePicker.value = '';
    if (!file) return;
    if (!/\.(wav|mp3|ogg)$/i.test(file.name) || file.size > 2 * 1024 * 1024 || !file.size) {
      return showToast('请选择 2 MB 以内的 WAV、MP3 或 OGG 文件', true);
    }
    stopPreview();
    $('chooseSound').disabled = $('resetSound').disabled = true;
    try {
      const bytes = await file.arrayBuffer();
      const decoded = await audioContext().decodeAudioData(bytes.slice(0));
      if (decoded.duration < 0.05 || decoded.duration > 6) return showToast('叫声长度应为 0.05 至 6 秒', true);
      if (!await api.setTouchSound(new Uint8Array(bytes))) throw Error();
      showToast('双宠叫声已更换，时长 ' + decoded.duration.toFixed(2) + ' 秒');
    } catch {
      showToast('无法读取或保存音频，原叫声已保留', true);
    } finally {
      $('chooseSound').disabled = $('resetSound').disabled = false;
    }
  };
  $('hearSound').onclick = async () => {
    if (previewSource) return stopPreview();
    const ticket = ++audition;
    try {
      const ctx = audioContext();
      await ctx.resume();
      const custom = snap.current.hasTouchSound;
      const bytes = await api.previewSound(custom, samples[nextSample][0]);
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      if (ticket !== audition) return;
      const src = (previewSource = ctx.createBufferSource());
      const gain = ctx.createGain();
      src.buffer = decoded;
      gain.gain.value = 0.88;
      src.connect(gain).connect(ctx.destination);
      src.onended = () => { if (src === previewSource) stopPreview(); };
      home.player.send('duck');
      src.start();
      if (!custom) nextSample = (nextSample + 1) % samples.length;
      $('hearSound').lastChild.textContent = '停止';
    } catch {
      if (ticket === audition) {
        stopPreview();
        showToast('试听失败，请检查音频文件', true);
      }
    }
  };
  $('resetSound').onclick = async () => {
    stopPreview();
    try {
      if (!await api.setTouchSound(null)) throw Error();
      showToast('已恢复内置叫声');
    } catch {
      showToast('无法恢复，请检查存档目录', true);
    }
  };
  window.addEventListener('pagehide', stopPreview);

  // Size slider + presets
  $('sizeRange').addEventListener('pointerdown', () => sizeSlider?.classList.add('drag'));
  for (const ev of ['pointerup', 'pointercancel', 'blur']) {
    $('sizeRange').addEventListener(ev, () => sizeSlider?.classList.remove('drag'));
  }
  $('sizeRange').addEventListener('input', () => paintSize(false));
  $('sizeRange').addEventListener('change', () => {
    paintSize(true);
    update({ size: Number($('sizeRange').value) });
  });
  document.querySelectorAll('.size-chip').forEach((b) =>
    b.addEventListener('click', () => {
      $('sizeRange').value = b.dataset.size;
      paintSize(true);
      update({ size: Number(b.dataset.size) });
    }),
  );

  // Segmented controls
  $('fpsSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-fps]');
    if (!b) return;
    $('fpsSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    moveSegIndicator($('fpsSeg'));
    update({ maxFps: Number(b.dataset.fps) });
  });
  $('ttsSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tts]');
    if (!b) return;
    $('ttsSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    moveSegIndicator($('ttsSeg'));
    update({ ttsMode: b.dataset.tts }, '语音模式已更新');
  });
  $('grooveSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-groove]');
    if (!b) return;
    $('grooveSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    moveSegIndicator($('grooveSeg'));
    update({ grooveBpm: Number(b.dataset.groove) }, '节拍律动已更新');
  });

  // New v3.7 UI Theme / Accent / Motion / Opening / Planet controls (Section 04)
  $('uiThemeSeg')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ui-theme]');
    if (!b || !K) return;
    K.setPref('theme', b.dataset.uiTheme);
    renderUiPrefsControls(false);
    showToast(b.dataset.uiTheme === 'paper' ? '已切换至浅色纸面' : '已切换至深色墨面');
  });
  $('uiAccentSeg')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ui-accent]');
    if (!b || !K) return;
    K.setPref('accent', b.dataset.uiAccent);
    renderUiPrefsControls(false);
    showToast('强调色已更新 · ' + b.textContent);
  });
  $('uiMotionSeg')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ui-motion]');
    if (!b || !K) return;
    K.setPref('motion', b.dataset.uiMotion);
    renderUiPrefsControls(false);
    showToast('界面动效已设为 · ' + b.textContent);
  });
  $('uiOpeningSeg')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ui-opening]');
    if (!b || !K) return;
    K.setPref('opening', b.dataset.uiOpening);
    renderUiPrefsControls(false);
    showToast('开场动画策略已更新 · ' + b.textContent);
  });
  $('uiPlanetSeg')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ui-planet]');
    if (!b || !K) return;
    K.setPref('planet', b.dataset.uiPlanet);
    renderUiPrefsControls(false);
    showToast('星核粒子档位已更新 · ' + b.textContent);
  });
  $('btnReplayOpening')?.addEventListener('click', () => {
    openPage('home');
    setTimeout(() => window.ShoreOpening?.replay?.(), 80);
  });
  window.addEventListener('v37-prefs', () => renderUiPrefsControls(false));

  // Switches
  for (const id of ['followCursor', 'ambientIdle', 'edgeSnap', 'showHudPill', 'lockedClickThrough', 'perchOnActiveWindow', 'buddyEnabled', 'sfxMute', 'autoGhostInGame', 'bridgeEnabled']) {
    $(id).addEventListener('change', () => {
      syncSwitchState($(id), true);
      update({ [id]: $(id).checked });
    });
  }
  $('uiSounds').addEventListener('change', () => syncSwitchState($('uiSounds'), true));
  $('buddyChar').addEventListener('change', () => update({ buddyCharacter: $('buddyChar').value }));

  // LLM opt-in
  for (const id of ['llmBase', 'llmModel', 'llmKey', 'llmEnabled']) {
    $(id).addEventListener('input', () => {
      dirtyLlm = true;
      if (id === 'llmEnabled') syncSwitchState($('llmEnabled'), true);
    });
  }
  document.querySelectorAll('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      provider = b.dataset.preset;
      const p = snap.current.presets[provider];
      $('llmBase').value = p.baseUrl;
      $('llmModel').value = p.model;
      dirtyLlm = true;
      renderAppearance();
    }),
  );
  const llmCfg = () => ({
    provider,
    enabled: $('llmEnabled').checked,
    baseUrl: $('llmBase').value.trim(),
    model: $('llmModel').value.trim(),
    apiKey: $('llmKey').value.trim(),
  });
  $('btnSaveLlm').onclick = async () => {
    const ok = await update({ llmConfig: llmCfg() }, '对话设置已保存');
    if (ok) {
      dirtyLlm = false;
      $('llmStatus').textContent = '已保存';
      $('llmStatus').className = 'status-inline ok';
    }
  };
  $('btnTestLlm').onclick = async () => {
    $('llmStatus').textContent = '测试中…';
    const res = await api.testLlm(llmCfg());
    $('llmStatus').textContent = res?.ok ? '连接成功' : (res?.error || '连接失败');
    $('llmStatus').className = res?.ok ? 'status-inline ok' : 'status-inline err';
  };

  // System tools
  $('btnPomo25').onclick = () => runAction('start-pomodoro', { minutes: 25 }, '已开启 25 分钟专注');
  $('btnPomo45').onclick = () => runAction('start-pomodoro', { minutes: 45 }, '已开启 45 分钟专注');
  $('btnPomoStop').onclick = () => runAction('start-pomodoro', { minutes: 0 }, '已停止专注');
  $('autostart').onchange = () => {
    syncSwitchState($('autostart'), true);
    runAction('set-autostart', { enabled: $('autostart').checked }, '开机自启设置已更新');
  };
  $('btnSaveBridge').onclick = () => update({ bridgePort: Number($('bridgePort').value) }, '桥接端口已应用');
  $('btnReloadPet').onclick = () => runAction('reload-pet', null, '已重新加载桌宠');
  $('btnResetPos').onclick = () => runAction('reset-position', null, '已重置位置');
  $('btnOpenPacks').onclick = () => runAction('open-packs', null);
  $('btnPortable').onclick = () => runAction('portable', null, '已切换便携模式');

  // 1.2s Long-Press confirmation for Reset All (P1 #8)
  const doResetAll = async () => {
    const res = await runAction('reset-all', null, '已恢复默认设置');
    if (res?.ok && !res.cancelled) K?.resetUiPrefs?.();
  };
  if (K?.bindLongPress) K.bindLongPress($('btnResetAll'), doResetAll, 1200);
  else $('btnResetAll').onclick = doResetAll;

  // Sticky Chapter Index Rail for Appearance (P1 #11)
  const appTab = $('tab-appearance');
  const ciBtns = [...document.querySelectorAll('#appearanceIndex button')];
  const ciInd = $('ciInd');
  function syncChapterIndex() {
    if (!appTab?.classList.contains('active')) return;
    const secs = [...appTab.querySelectorAll('.section[data-sec]')];
    const scrollTop = appTab.scrollTop;
    let currentIdx = 0;
    secs.forEach((sec, i) => {
      const top = sec.offsetTop - 40;
      if (scrollTop >= top) currentIdx = i;
      const head = sec.querySelector('.shead.sticky');
      if (head) head.classList.toggle('is-stuck', scrollTop > sec.offsetTop - 4);
    });
    ciBtns.forEach((b, i) => b.classList.toggle('on', i === currentIdx));
    const activeBtn = ciBtns[currentIdx];
    if (activeBtn && ciInd) {
      ciInd.style.transform = `translateY(${activeBtn.offsetTop - 6}px)`;
    }
  }
  appTab?.addEventListener('scroll', syncChapterIndex, { passive: true });
  ciBtns.forEach((b) => {
    b.addEventListener('click', () => {
      const sec = $('sec-' + b.dataset.sec);
      if (sec) sec.scrollIntoView({ behavior: K?.isReduced?.() ? 'auto' : 'smooth', block: 'start' });
    });
  });

  // Expose runtime bridge for Command Palette / Radial Menu / Opening
  window.__BS_CONTROL__ = {
    openPage,
    getSnapshot: () => snap,
    setCharacter: (id, name) => update({ character: id }, `主宠已切换 · ${name}`),
    runCheckin: () => $('btnRunAllCheckin')?.click(),
    startFocus25: () => runAction('start-pomodoro', { minutes: 25 }, '已开启 25 分钟专注'),
    exportBackup: () => $('btnExportBackup')?.click(),
    showToast,
  };

  api.onChanged(applySnapshot);
  api.getSnapshot().then((next) => {
    window.OmniAtlas.bindEffects($('uiSounds'), !next.current.sfxMute);
    applySnapshot(next);
    const tab = location.hash.slice(1);
    if (tab && tab !== 'home') {
      openPage(tab);
    } else {
      syncShellChrome('home');
      window.ShoreOpening?.maybePlay?.();
    }
  }).catch((err) => showToast(String(err), true));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTideCanvasLoop();
    else if ($('tab-community').classList.contains('active')) startTideCanvasLoop();
  });
  window.addEventListener('resize', () => {
    moveRosterUnderline(true);
    for (const id of ['fpsSeg', 'ttsSeg', 'grooveSeg', 'uiThemeSeg', 'uiAccentSeg', 'uiMotionSeg', 'uiOpeningSeg', 'uiPlanetSeg']) {
      moveSegIndicator($(id), true);
    }
  });
  setInterval(() => {
    if ($('tab-community').classList.contains('active')) renderDailyNotes(false);
  }, 30000);
})();
