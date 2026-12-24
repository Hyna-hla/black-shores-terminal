// Black Shores Terminal v3.7 — P1/P2 Desktop UX Interactions
// 1. Ctrl+K Terminal Command Palette (fuzzy search pages, settings, 26 chars, actions & '>' commands)
// 2. Right-click / blank-area long-press Radial Quick Wheel (7 nav slices)
// 3. Hold '?' Keyboard Shortcut Badge Overlay
// 4. Shared-Element View Transition helper (Roster card -> Home pet stage)
import { A, E, clamp, pad, isReduced, isOff, scramble, setPref, getPrefs, toast, uiTick } from './kinetics.js';

const NAV_PAGES = [
  { id: 'home', num: '00', name: '陪伴', en: 'COMPANION', keys: 'home 陪伴 主页 桌宠 companion' },
  { id: 'map', num: '01', name: '潮汐群岛', en: 'TIDAL ATLAS', keys: 'map 潮汐 群岛 地图 游乐场 atlas island' },
  { id: 'shelf', num: '02', name: '角色卡带', en: 'TAPE DECK', keys: 'shelf 卡带 书架 tape deck' },
  { id: 'garden', num: '03', name: '岛上菜圃', en: 'SEED BANK', keys: 'garden 菜圃 种植 投喂 seed' },
  { id: 'roster', num: '04', name: '全角色库', en: 'ROSTER', keys: 'roster 角色 角色库 导入 工坊' },
  { id: 'community', num: '05', name: '便笺签到', en: 'DAILY NOTES', keys: 'community 便笺 签到 体力 米游社 库街区 森空岛 notes' },
  { id: 'appearance', num: '06', name: '外观与互动', en: 'APPEARANCE', keys: 'appearance 外观 设置 互动 主题 字体 动效 settings' },
];

const CLI_MAP = {
  theme: { key: 'theme', vals: ['ink', 'paper'], labels: { ink: '暗墨主题', paper: '浅纸主题' } },
  accent: { key: 'accent', vals: ['tide', 'flare', 'bloom'], labels: { tide: '潮青强调色', flare: '炽橙强调色', bloom: '堇紫强调色' } },
  motion: { key: 'motion', vals: ['full', 'reduced', 'off'], labels: { full: '完整动效', reduced: '减弱动效', off: '关闭动效' } },
  opening: { key: 'opening', vals: ['launch', 'always', 'off'], labels: { launch: '每次启动播放开场', always: '每次打开播放开场', off: '关闭开场' } },
  planet: { key: 'planet', vals: ['high', 'standard', 'off'], labels: { high: '星核粒子 · 高档', standard: '星核粒子 · 标准', off: '星核粒子 · 关闭' } },
};

function fuzzyScore(query, haystack) {
  if (!query) return 1;
  const q = query.toLowerCase().trim();
  const h = haystack.toLowerCase();
  if (h.includes(q)) return 100 - h.indexOf(q) * 0.2;
  let qi = 0;
  let score = 0;
  for (let i = 0; i < h.length && qi < q.length; i++) {
    if (h[i] === q[qi]) {
      score += 10;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}

export function installDesktopUX() {
  if (!window.settingsAPI) return null;

  const ctrl = () => window.__BS_CONTROL__;

  // ============================================================
  // 1. Ctrl+K Terminal Command Palette
  // ============================================================
  const cmdWrap = document.createElement('div');
  cmdWrap.id = 'v37-cmd-wrap';
  cmdWrap.setAttribute('role', 'dialog');
  cmdWrap.setAttribute('aria-modal', 'true');
  cmdWrap.setAttribute('aria-label', '终端指令面板');

  const cmdBox = document.createElement('div');
  cmdBox.className = 'v37-cmd cut';
  const cmdHead = document.createElement('div');
  cmdHead.className = 'v37-cmd-head';
  const cmdPrompt = document.createElement('span');
  cmdPrompt.className = 'v37-cmd-prompt';
  cmdPrompt.textContent = '>_';
  const cmdInput = document.createElement('input');
  cmdInput.className = 'v37-cmd-input';
  cmdInput.type = 'text';
  cmdInput.placeholder = '搜索页面、设置项、角色，或输入 > theme paper / > replay …';
  cmdInput.autocomplete = 'off';
  cmdInput.spellcheck = false;
  const cmdCursor = document.createElement('span');
  cmdCursor.className = 'v37-cmd-cursor';
  cmdCursor.setAttribute('aria-hidden', 'true');
  cmdHead.append(cmdPrompt, cmdInput, cmdCursor);

  const cmdList = document.createElement('div');
  cmdList.className = 'v37-cmd-list';
  cmdList.setAttribute('role', 'listbox');

  const cmdFoot = document.createElement('div');
  cmdFoot.className = 'v37-cmd-foot';
  const footL = document.createElement('span');
  footL.textContent = '↑↓ 选择 · ENTER 执行 · ESC 关闭';
  const footR = document.createElement('span');
  footR.textContent = 'CLI: > theme | accent | motion | opening | planet | replay';
  cmdFoot.append(footL, footR);

  cmdBox.append(cmdHead, cmdList, cmdFoot);
  cmdWrap.append(cmdBox);
  document.body.append(cmdWrap);

  let cmdResults = [];
  let cmdActive = 0;

  function jumpToSetting(rowEl) {
    ctrl()?.openPage?.('appearance');
    setTimeout(() => {
      if (!rowEl || !rowEl.isConnected) return;
      rowEl.scrollIntoView({ behavior: isReduced() ? 'auto' : 'smooth', block: 'center' });
      rowEl.classList.remove('v37-flash-row');
      void rowEl.offsetWidth;
      rowEl.classList.add('v37-flash-row');
      setTimeout(() => rowEl.classList.remove('v37-flash-row'), 1300);
    }, 180);
  }

  function buildCatalog() {
    const items = [];
    // Pages
    for (const p of NAV_PAGES) {
      items.push({
        kind: 'PAGE',
        title: `${p.num} ${p.name}`,
        meta: p.en,
        search: `${p.num} ${p.name} ${p.en} ${p.keys}`,
        run: () => ctrl()?.openPage?.(p.id),
      });
    }
    items.push({
      kind: 'PAGE',
      title: '同行手记 · 轻聊 / 专注 / 收藏',
      meta: 'SHORE BOOK',
      search: 'book 同行手记 日记 轻聊 专注 收藏 偏好 journal',
      run: () => {
        ctrl()?.openPage?.('home');
        setTimeout(() => document.getElementById('shore-key')?.click(), 120);
      },
    });
    items.push({
      kind: 'PAGE',
      title: '深潮远征 · 像素回合战',
      meta: 'TRIAL',
      search: 'trial 深潮远征 战斗 远征',
      run: () => ctrl()?.openPage?.('trial'),
    });
    items.push({
      kind: 'PAGE',
      title: '3D 角色档案模型',
      meta: 'MODEL',
      search: 'model 3d 模型 档案 resonance archive',
      run: () => ctrl()?.openPage?.('model'),
    });

    // Quick actions & theme presets
    items.push(
      {
        kind: 'ACTION',
        title: '全部签到并刷新便笺',
        meta: 'RUN ALL',
        search: 'checkin 签到 全部签到 刷新便笺 体力',
        run: () => {
          ctrl()?.openPage?.('community');
          setTimeout(() => ctrl()?.runCheckin?.(), 160);
        },
      },
      {
        kind: 'ACTION',
        title: '开启 25 分钟专注番茄钟',
        meta: 'FOCUS 25M',
        search: 'focus 专注 番茄钟 pomodoro 25',
        run: () => ctrl()?.startFocus25?.(),
      },
      {
        kind: 'ACTION',
        title: '导出脱敏配置备份',
        meta: 'BACKUP',
        search: 'backup 备份 导出 export',
        run: () => ctrl()?.exportBackup?.(),
      },
      {
        kind: 'ACTION',
        title: '重播开场线框生成动画',
        meta: '> REPLAY',
        search: 'replay 开场 重播 opening 线框 终端塔',
        run: () => {
          ctrl()?.openPage?.('home');
          setTimeout(() => window.ShoreOpening?.replay?.(), 80);
        },
      },
      {
        kind: 'ACTION',
        title: '切换沉浸模式',
        meta: 'IMMERSE',
        search: 'immerse 沉浸 模式 隐藏 侧栏',
        run: () => {
          ctrl()?.openPage?.('home');
          setTimeout(() => document.getElementById('immerse')?.click(), 100);
        },
      },
      {
        kind: 'THEME',
        title: '切换明暗主题（暗墨 ↔ 浅纸）',
        meta: '> THEME',
        search: 'theme 主题 暗墨 浅纸 ink paper light dark',
        run: () => {
          const next = getPrefs().theme === 'ink' ? 'paper' : 'ink';
          setPref('theme', next);
          toast(next === 'paper' ? '已切换至浅纸主题' : '已切换至暗墨主题');
        },
      },
    );

    // Every [data-setting] row in Appearance
    document.querySelectorAll('#tab-appearance [data-setting]').forEach((row) => {
      const kw = row.dataset.setting || '';
      const label = row.querySelector('.k b, .tg-copy b')?.textContent?.trim() || kw.split(' ')[0];
      const sub = row.querySelector('.k small, .tg-copy small')?.textContent?.trim() || 'SETTING';
      items.push({
        kind: 'SETTING',
        title: label,
        meta: sub.toUpperCase().slice(0, 18),
        search: `${label} ${sub} ${kw}`,
        run: () => jumpToSetting(row),
      });
    });

    // All 26 characters
    const chars = ctrl()?.getSnapshot?.()?.characters || [];
    chars.forEach((c, idx) => {
      items.push({
        kind: 'CHAR',
        title: `设为主宠 · ${c.name}`,
        meta: `${pad(idx + 1)} · ${(c.nameEn || c.id).toUpperCase()}`,
        search: `${c.name} ${c.nameEn || ''} ${c.id} ${c.gameName || ''} 角色 切换 主宠`,
        run: () => ctrl()?.setCharacter?.(c.id, c.name),
      });
    });

    return items;
  }

  function buildCliMatches(raw) {
    const body = raw.slice(1).trim();
    const parts = body.split(/\s+/).filter(Boolean);
    const cmd = (parts[0] || '').toLowerCase();
    const arg = (parts[1] || '').toLowerCase();
    const out = [];

    if (!cmd || 'replay'.startsWith(cmd)) {
      out.push({
        kind: 'CLI',
        title: '> replay — 重播黑海岸终端塔开场动画',
        meta: 'OPENING',
        run: () => {
          ctrl()?.openPage?.('home');
          setTimeout(() => window.ShoreOpening?.replay?.(), 80);
        },
      });
    }
    for (const [name, spec] of Object.entries(CLI_MAP)) {
      if (cmd && !name.startsWith(cmd)) continue;
      for (const v of spec.vals) {
        if (arg && !v.startsWith(arg)) continue;
        out.push({
          kind: 'CLI',
          title: `> ${name} ${v} — ${spec.labels[v]}`,
          meta: spec.key.toUpperCase(),
          run: () => {
            setPref(spec.key, v);
            toast(`已执行 > ${name} ${v}（${spec.labels[v]}）`);
          },
        });
      }
    }
    for (const p of NAV_PAGES) {
      if (!cmd || p.id.startsWith(cmd) || p.num === cmd) {
        out.push({
          kind: 'CLI',
          title: `> ${p.id} — 前往 ${p.num} ${p.name}`,
          meta: p.en,
          run: () => ctrl()?.openPage?.(p.id),
        });
      }
    }
    return out;
  }

  function renderCmdList(animateFirst = false) {
    const q = cmdInput.value.trim();
    if (q.startsWith('>')) {
      cmdResults = buildCliMatches(q).slice(0, 12);
    } else {
      const cat = buildCatalog();
      if (!q) {
        cmdResults = cat.slice(0, 12);
      } else {
        cmdResults = cat
          .map((item) => ({ item, score: fuzzyScore(q, item.search) }))
          .filter((r) => r.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 14)
          .map((r) => r.item);
      }
    }
    cmdActive = clamp(cmdActive, 0, Math.max(0, cmdResults.length - 1));
    cmdList.textContent = '';

    if (!cmdResults.length) {
      const empty = document.createElement('div');
      empty.className = 'v37-cmd-item';
      const k = document.createElement('span'); k.className = 'k'; k.textContent = 'NONE';
      const b = document.createElement('b'); b.textContent = '没有匹配的页面、设置项或指令';
      const s = document.createElement('small'); s.textContent = 'TRY > THEME';
      empty.append(k, b, s);
      cmdList.append(empty);
      return;
    }

    cmdResults.forEach((item, idx) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'v37-cmd-item' + (idx === cmdActive ? ' on' : '');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(idx === cmdActive));

      const k = document.createElement('span');
      k.className = 'k';
      k.textContent = item.kind;
      const b = document.createElement('b');
      b.textContent = item.title;
      const s = document.createElement('small');
      s.textContent = item.meta;

      row.append(k, b, s);
      row.addEventListener('mouseenter', () => {
        if (cmdActive !== idx) {
          cmdActive = idx;
          syncCmdSelection();
        }
      });
      row.addEventListener('click', () => executeCmd(idx));
      cmdList.append(row);

      if (animateFirst && !isReduced() && idx < 6) {
        scramble(b, item.title, 260, idx * 24);
      }
    });
  }

  function syncCmdSelection() {
    [...cmdList.children].forEach((row, idx) => {
      row.classList.toggle('on', idx === cmdActive);
      row.setAttribute('aria-selected', String(idx === cmdActive));
      if (idx === cmdActive) row.scrollIntoView({ block: 'nearest' });
    });
  }

  function executeCmd(index) {
    const target = cmdResults[index];
    if (!target) return;
    uiTick('ok');
    closeCommandPalette();
    target.run?.();
  }

  function openCommandPalette() {
    closeRadial();
    closeKbdOverlay();
    cmdWrap.classList.add('open');
    cmdInput.value = '';
    cmdActive = 0;
    renderCmdList(true);
    uiTick('gate');
    if (!isReduced()) {
      A(cmdWrap, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: E.out });
      A(cmdBox, [{ opacity: 0, transform: 'translateY(-14px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: E.snap });
    }
    requestAnimationFrame(() => cmdInput.focus());
  }

  function closeCommandPalette() {
    if (!cmdWrap.classList.contains('open')) return false;
    cmdWrap.classList.remove('open');
    return true;
  }

  function toggleCommandPalette() {
    if (cmdWrap.classList.contains('open')) closeCommandPalette();
    else openCommandPalette();
  }

  cmdInput.addEventListener('input', () => {
    cmdActive = 0;
    renderCmdList(false);
  });
  cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cmdResults.length) {
        cmdActive = (cmdActive + 1) % cmdResults.length;
        syncCmdSelection();
        uiTick('tick');
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdResults.length) {
        cmdActive = (cmdActive - 1 + cmdResults.length) % cmdResults.length;
        syncCmdSelection();
        uiTick('tick');
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeCmd(cmdActive);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeCommandPalette();
    }
  });
  cmdWrap.addEventListener('click', (e) => {
    if (e.target === cmdWrap) closeCommandPalette();
  });
  document.getElementById('cmdBtn')?.addEventListener('click', () => toggleCommandPalette());

  // ============================================================
  // 2. Right-Click / Blank-Area Long-Press Radial Quick Menu
  // ============================================================
  const radWrap = document.createElement('div');
  radWrap.id = 'v37-radial';
  radWrap.setAttribute('role', 'menu');
  radWrap.setAttribute('aria-label', '快捷扇形导航');

  const radHub = document.createElement('div');
  radHub.className = 'v37-rad-hub';
  const radCore = document.createElement('div');
  radCore.className = 'v37-rad-core';
  radCore.textContent = 'NAV';
  radHub.append(radCore);

  const radItems = NAV_PAGES.map((p, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v37-rad-item cut-sm';
    btn.dataset.tab = p.id;
    const sm = document.createElement('small');
    sm.textContent = p.num;
    const sp = document.createElement('span');
    sp.textContent = p.name;
    btn.append(sm, sp);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      uiTick('ok');
      closeRadial();
      ctrl()?.openPage?.(p.id);
    });
    radHub.append(btn);
    return { btn, page: p, angle: -Math.PI / 2 + (idx / NAV_PAGES.length) * Math.PI * 2 };
  });

  radWrap.append(radHub);
  document.body.append(radWrap);

  let radCenter = { x: 0, y: 0 };
  let radHot = -1;
  let blankHoldTimer = 0;
  let blankHoldOrigin = null;

  function openRadial(clientX, clientY) {
    if (document.documentElement.classList.contains('journal-open')) return;
    if (window.ShoreOpening?.isPlaying?.()) return;
    closeCommandPalette();
    const padX = 165;
    const padY = 135;
    const cx = clamp(clientX, padX, window.innerWidth - padX);
    const cy = clamp(clientY, padY, window.innerHeight - padY);
    radCenter = { x: cx, y: cy };
    radHot = -1;
    radHub.style.left = `${Math.round(cx)}px`;
    radHub.style.top = `${Math.round(cy)}px`;
    radWrap.classList.add('open');
    uiTick('gate');

    const radius = 112;
    radItems.forEach((it, idx) => {
      it.btn.classList.remove('hot');
      const tx = Math.cos(it.angle) * radius;
      const ty = Math.sin(it.angle) * radius;
      it.btn.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`;
      if (!isReduced()) {
        A(it.btn, [
          { transform: 'translate(0px, 0px) scale(.2)', opacity: 0 },
          { transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(1)`, opacity: 1 },
        ], { duration: 360, delay: idx * 22, easing: E.bounce });
      }
    });
    if (!isReduced()) {
      A(radCore, [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 280, easing: E.snap });
    }
  }

  function closeRadial() {
    if (!radWrap.classList.contains('open')) return false;
    radWrap.classList.remove('open');
    radHot = -1;
    return true;
  }

  radWrap.addEventListener('pointermove', (e) => {
    const dx = e.clientX - radCenter.x;
    const dy = e.clientY - radCenter.y;
    if (Math.hypot(dx, dy) < 34) {
      radHot = -1;
    } else {
      let best = -1;
      let bestD = Infinity;
      const radius = 112;
      radItems.forEach((it, idx) => {
        const ix = radCenter.x + Math.cos(it.angle) * radius;
        const iy = radCenter.y + Math.sin(it.angle) * radius;
        const d = Math.hypot(e.clientX - ix, e.clientY - iy);
        if (d < bestD) { bestD = d; best = idx; }
      });
      radHot = bestD < 95 ? best : -1;
    }
    radItems.forEach((it, idx) => it.btn.classList.toggle('hot', idx === radHot));
    radCore.textContent = radHot >= 0 ? radItems[radHot].page.num : 'NAV';
  });
  radWrap.addEventListener('pointerup', (e) => {
    if (radHot >= 0 && e.target === radWrap) {
      const target = radItems[radHot].page.id;
      uiTick('ok');
      closeRadial();
      ctrl()?.openPage?.(target);
      return;
    }
    if (e.target === radWrap) closeRadial();
  });
  radWrap.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    closeRadial();
  });

  // Right-click triggers Radial Quick Wheel (excluding inputs & minigames)
  document.addEventListener('contextmenu', (e) => {
    const path = e.composedPath ? e.composedPath() : [e.target];
    const blocked = path.some((n) => n instanceof Element && n.matches?.('input, textarea, select, [contenteditable="true"], #islePlay, #combat, #v37-cmd-wrap, #v37-sheet-wrap'));
    if (blocked) return;
    e.preventDefault();
    openRadial(e.clientX, e.clientY);
  });

  // 300ms blank-area press triggers Radial Quick Wheel (outside pet/planet/controls)
  document.addEventListener('pointerdown', (e) => {
    clearTimeout(blankHoldTimer);
    if (e.button !== 0 || radWrap.classList.contains('open') || cmdWrap.classList.contains('open')) return;
    const path = e.composedPath ? e.composedPath() : [e.target];
    const interactive = path.some((n) => n instanceof Element && n.matches?.('button, a, input, textarea, select, label, #petbox, #planetCanvas, #islePlay, #combat, .char-card, .switch, .slider'));
    if (interactive) return;
    blankHoldOrigin = { x: e.clientX, y: e.clientY };
    blankHoldTimer = setTimeout(() => {
      if (blankHoldOrigin) {
        openRadial(blankHoldOrigin.x, blankHoldOrigin.y);
        blankHoldOrigin = null;
      }
    }, 320);
  }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (blankHoldOrigin && Math.hypot(e.clientX - blankHoldOrigin.x, e.clientY - blankHoldOrigin.y) > 8) {
      clearTimeout(blankHoldTimer);
      blankHoldOrigin = null;
    }
  }, { passive: true });
  for (const ev of ['pointerup', 'pointercancel']) {
    window.addEventListener(ev, () => { clearTimeout(blankHoldTimer); blankHoldOrigin = null; }, { passive: true });
  }

  // ============================================================
  // 3. Hold '?' Keyboard Shortcut Badge Overlay (P2 #16)
  // ============================================================
  const kbdWrap = document.createElement('div');
  kbdWrap.id = 'v37-kbd-overlay';
  kbdWrap.setAttribute('aria-hidden', 'true');
  document.body.append(kbdWrap);

  let kbdOpen = false;
  function openKbdOverlay() {
    if (kbdOpen || cmdWrap.classList.contains('open')) return;
    kbdOpen = true;
    kbdWrap.textContent = '';

    const stamp = (el, text, dx = 0, dy = 0) => {
      if (!el || el.offsetWidth === 0) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const b = document.createElement('span');
      b.className = 'v37-kbd-badge';
      b.textContent = text;
      b.style.left = `${Math.round(r.left + r.width * 0.5 + dx)}px`;
      b.style.top = `${Math.round(r.top + r.height * 0.5 + dy)}px`;
      kbdWrap.append(b);
    };

    document.querySelectorAll('.rail .nav-item').forEach((item, idx) => {
      stamp(item, String(idx), -72, 0);
    });
    stamp(document.getElementById('cmdBtn'), 'CTRL+K', 0, -22);
    stamp(document.getElementById('closeBtn'), 'ESC', 0, 26);
    stamp(document.getElementById('immerse'), '沉浸', 0, 26);
    stamp(document.getElementById('priorPet'), '←', 0, -24);
    stamp(document.getElementById('nextPet'), '→', 0, -24);

    const legend = document.createElement('div');
    legend.className = 'v37-kbd-legend cut-sm';
    for (const [k, d] of [
      ['0–6', '切换页面'],
      ['CTRL+K', '指令面板'],
      ['← / →', '切换主宠'],
      ['右键', '扇形快捷盘'],
      ['ESC', '返回 / 关闭'],
    ]) {
      const sp = document.createElement('span');
      const b = document.createElement('b');
      b.textContent = k;
      sp.append(b, document.createTextNode(d));
      legend.append(sp);
    }
    kbdWrap.append(legend);
    kbdWrap.classList.add('open');
  }

  function closeKbdOverlay() {
    if (!kbdOpen) return false;
    kbdOpen = false;
    kbdWrap.classList.remove('open');
    kbdWrap.textContent = '';
    return true;
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.target?.matches?.('input,textarea,select,[contenteditable="true"]')) return;
      openKbdOverlay();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === '?' || e.key === '/' || e.key === 'Shift') closeKbdOverlay();
  });
  window.addEventListener('blur', () => {
    closeKbdOverlay();
    closeRadial();
  });

  // ============================================================
  // 4. Shared Element View Transition (Roster Card -> Home Stage)
  // ============================================================
  let pendingHero = null;
  document.addEventListener('click', (e) => {
    const card = e.target?.closest?.('.char-card');
    if (!card) return;
    const btn = e.target.closest('.char-card-actions button:first-child');
    if (!btn) return;
    const img = card.querySelector('.char-img');
    if (img) {
      pendingHero = { el: img, at: Date.now() };
    }
  }, true);

  function consumeHeroTransition(onSwitch) {
    const fresh = pendingHero && (Date.now() - pendingHero.at < 10000) && pendingHero.el?.isConnected;
    const oldImg = fresh ? pendingHero.el : null;
    pendingHero = null;
    if (!oldImg || isOff() || isReduced() || typeof document.startViewTransition !== 'function') {
      return false;
    }
    const petbox = document.getElementById('petbox');
    if (!petbox) return false;
    oldImg.style.viewTransitionName = 'v37-pet-hero';
    const vt = document.startViewTransition(() => {
      oldImg.style.viewTransitionName = '';
      onSwitch();
      petbox.style.viewTransitionName = 'v37-pet-hero';
    });
    vt.finished.finally(() => {
      oldImg.style.viewTransitionName = '';
      petbox.style.viewTransitionName = '';
    });
    return true;
  }

  function closeOverlays() {
    if (closeCommandPalette()) return true;
    if (closeRadial()) return true;
    if (closeKbdOverlay()) return true;
    return false;
  }

  const api = {
    openCommandPalette,
    closeCommandPalette,
    toggleCommandPalette,
    openRadial,
    closeRadial,
    openKbdOverlay,
    closeKbdOverlay,
    consumeHeroTransition,
    closeOverlays,
  };
  window.ShoreUX = api;
  return api;
}
