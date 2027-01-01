'use strict';

// Black Shores Terminal — control center. Render user content with DOM text nodes.
(() => {
  const api = window.settingsAPI;
  const K = window.ShoreKinetics;
  const $ = (id) => document.getElementById(id);
  const pad = (n, l = 2) => String(n).padStart(l, '0');

  let snap = null;
  const library = window.ShoreLibrary;
  let provider = 'openai';
  let dirtyLlm = false;
  let activeRoute = 'home';
  let lastPrimaryRoute = 'home';
  let lastLogText = '';
  let noteLiveTimer = 0;

  const ROUTE_ORDER = ["home","map","roster","garden","community","appearance","accounts","videos","haven","github"];
  const nav = $('mainNav');
  const railTabs = [...nav.querySelectorAll('[role="tab"]')];
  const railPages = railTabs.map(b => b.dataset.tab);
  const panels = [...document.querySelectorAll('#pages > .tab, #pages > .atlas-panel')];
  const ROUTE_META = {
    tools: ['T', 'TOOLS', '效率工具', '日常效率与电脑管理'],
    games: ['G', 'ARCADE', '游戏库', '查找游戏、收藏与最近玩过的游戏。'],
    github: ['09', 'GITHUB', 'GitHub 仓库', '前往开源仓库点亮 Star，或检查版本更新。'],
    accounts: ['06','ACCOUNTS','账号切换','管理独立登录和启动目录。'],
    videos: ['07', 'VIDEOS', '视频下载', '解析并下载 B站 与 抖音 视频。'],
    haven: ['08', 'HAVEN', '潮间小站', '日常小憩、待办与数字生活报告。'],
    home:       ['00', 'COMPANION', '陪伴', ''],
    map:        ['01', 'TIDAL ATLAS', '潮汐群岛', '三维群岛海图与驻岛角色'],
    shelf:      ['02', 'LIBRARY', '角色库', '立体带架与磁带装载'],
    garden:     ['03', 'SEED BANK', '岛上菜圃', '驻岛播种与作物投喂'],
    roster:     ['02', 'LIBRARY', '角色库', '选择主宠和搭档，或将角色包拖到桌宠上导入。'],
    community:  ['04', 'DAILY NOTES', '社区签到', '查看体力恢复进度，管理各社区的账号和签到。'],
    appearance: ['05', 'APPEARANCE', '外观与互动', '调整桌宠在屏幕上的大小、动作、主题和声音。'],
    model:      ['AR', 'RESONANCE ARCHIVE', '共鸣档案', '角色立体互动档案'],
    archive:    ['PL', 'CHARACTER PLATE', '角色图版', '角色构造图版'],
  };

  const STATUS_META = {
    SUCCESS: { label: '✓ 已完成', cls: 'ok' },
    ALREADY_DONE: { label: '✓ 已签到', cls: 'ok' },
    NEEDS_HUMAN_VERIFICATION: { label: '⏱ 需人工验证', cls: 'warn' },
    NEEDS_LOGIN: { label: '⚠ 需重登', cls: 'danger' },
    DEGRADED_WEBVIEW: { label: '◌ 网页降级', cls: 'warn' },
    FAILED: { label: '⚠ 签到失败', cls: 'danger' },
  };
  const CHANNEL_LABELS = { official: '官服', bilibili: 'B服', global: '国际服' };
  const GAME_LABELS = {
    wuwa: '鸣潮',
    genshin: '原神',
    hsr: '崩坏：星穹铁道',
    zzz: '绝区零',
    arknights: '明日方舟',
    endfield: '终末地',
    nte: '异环',
  };
  const GAME_SHORT = {
    wuwa: 'WUWA',
    genshin: 'GENSHIN',
    hsr: 'HSR',
    zzz: 'ZZZ',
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
    const rawCur = Number(note?.stamina?.current);
    const current = Number.isFinite(rawCur) ? Math.max(0, rawCur) : 0;
    const recovery = Math.max(0, Number(note?.stamina?.recoverySecPerPt) || 0);
    const parsedFullAt = note?.stamina?.fullAtIso ? Date.parse(note.stamina.fullAtIso) : NaN;

    let projectedCurrent;
    let remainingSecToFull;
    if (max > 0 && current >= max) {
      projectedCurrent = current;
      remainingSecToFull = 0;
    } else if (max > 0 && Number.isFinite(parsedFullAt) && parsedFullAt > 0) {
      if (parsedFullAt <= nowMs) {
        projectedCurrent = max;
        remainingSecToFull = 0;
      } else {
        remainingSecToFull = Math.max(0, Math.ceil((parsedFullAt - nowMs) / 1000));
        const missingPts =
          recovery > 0 ? Math.ceil(remainingSecToFull / recovery) : Math.max(0, max - current);
        projectedCurrent = Math.max(current, Math.min(max, max - missingPts));
      }
    } else {
      const gained = recovery > 0 ? Math.floor(elapsedSec / recovery) : 0;
      projectedCurrent = max > 0 ? Math.min(max, current + gained) : current;
      const remainingPts = Math.max(0, max - projectedCurrent);
      const remInto = recovery > 0 ? elapsedSec % recovery : 0;
      remainingSecToFull = remainingPts === 0 || recovery <= 0 ? 0 : remainingPts * recovery - remInto;
    }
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

  // Announce only the new item, not every message still visible in the stack.
  const toasts = $('v37-toasts');
  toasts?.setAttribute('aria-atomic', 'false');
  toasts?.setAttribute('aria-relevant', 'additions');
  let toastTimer;
  function showToast(message, isError = false) {
    const text = String(message ?? '').trim();
    if (!text) return;
    if (K?.toast && toasts) return K.toast(text, isError);
    const el = $('toast');
    clearTimeout(toastTimer);
    el.classList.toggle('err', isError);
    el.classList.add('visible');
    if (el.textContent !== text) el.textContent = text;
    toastTimer = setTimeout(() => {
      el.classList.remove('visible');
      el.textContent = '';
    }, isError ? 4600 : 2500);
  }

  function clearError(field) {
    const error = $(field.id + 'Error');
    if (!error?.classList.contains('field-error')) return;
    error.remove();
    field.removeAttribute('aria-invalid');
    const hint = (field.getAttribute('aria-describedby') || '').split(' ').filter(id => id !== error.id).join(' ');
    if (hint) field.setAttribute('aria-describedby', hint);
    else field.removeAttribute('aria-describedby');
  }

  function fieldError(field, message) {
    clearError(field);
    const error = document.createElement('p');
    error.id = field.id + 'Error';
    error.className = 'field-error';
    // A focus change reads the description. Announce in place only on Enter.
    if (field === document.activeElement) error.setAttribute('role', 'alert');
    error.textContent = message;
    (field.closest('.srow, .calib-bar') || field).after(error);
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '));
    field.focus();
  }

  for (const id of ['bridgePort', 'calibValue', 'calibMax', 'llmBase', 'llmModel', 'llmKey', 'v38ImportInput']) {
    $(id).addEventListener('input', e => clearError(e.target));
  }

  function applySnapshot(next) {
    if (!next) return;
    snap = next;
    renderAll();
  }

  async function update(patch, toastMsg) {
    const res = await api.update(patch).catch(() => null);
    if (!res?.ok) {
      showToast(res?.error || '未能保存设置，请重试。', true);
      return false;
    }
    if (res.snapshot) snap = res.snapshot;
    renderAll();
    if (toastMsg) showToast(toastMsg);
    return true;
  }

  async function runAction(name, payload, toastMsg) {
    const res = await api.action(name, payload).catch(() => null);
    if (!res?.ok) {
      showToast(res?.error || '操作未完成，请重试。', true);
      return res;
    }
    if (res.snapshot) snap = res.snapshot;
    renderAll();
    if (!res.cancelled && toastMsg) showToast(toastMsg);
    return res;
  }

  const isCheckedIn = status => status === 'SUCCESS' || status === 'ALREADY_DONE';
  function verifiedAttendance(action, response, accounts) {
    const checked = new Map();
    if (!response?.ok || !accounts?.length) return checked;
    const results = action === 'run-all' ? response.result?.accountResults
      : action === 'resume-after-human-verify' && response.result?.completed ? [response.result.accountResult]
      : action === 'run-account' ? [response.result] : [];
    if (!Array.isArray(results)) return checked;
    const known = new Set(accounts.map(a => a.accountId));
    for (const row of results) {
      if (!row?.accountId || !known.has(row.accountId) || !isCheckedIn(row.status)) continue;
      const detail = row.gameCheckin;
      if (detail?.reason === 'NO_BOUND_ROLE' || detail?.status && !isCheckedIn(detail.status)) continue;
      const roles = Array.isArray(detail?.results) ? detail.results.filter(r => isCheckedIn(r?.status)) : null;
      if (roles && !roles.length && !detail.skipped) continue;
      checked.set(row.accountId, roles);
    }
    return checked;
  }

  function matchesCheckedNote(checked, note) {
    if (!checked?.has(note.accountId) || note.source !== 'api' || note.accountId === 'local-manual') return false;
    const roles = checked.get(note.accountId);
    return !roles?.length || roles.some(role => (!role.gameId || role.gameId === note.gameId)
      && (!role.uid || !note.uid || String(role.uid) === String(note.uid)));
  }

  async function runCommunity(name, payload, toastMsg) {
    const res = await api.communityAction(name, payload).catch(() => null);
    if (!res?.ok) {
      showToast(res?.error || '社区暂时无法响应，请稍后重试。', true);
      return res;
    }
    if (res.community && snap) snap.community = res.community;
    const checked = verifiedAttendance(name, res, snap?.community?.accounts);
    const savedNote = name === 'calibrate-note' && res.note?.source === 'manual-fallback'
      && res.note.gameId === payload?.gameId && res.note.accountId === 'local-manual';
    const count = savedNote ? 1 : checked.size;
    const reward = count ? window.ShoreRetention?.recordCheckinRun?.(count, savedNote) : null;
    window.ShoreRetention?.onSnapshot?.(snap);
    renderCommunity(checked);
    if (name === 'run-all') {
      const total = res.result?.accountResults?.length || 0;
      if (!total) showToast('没有可签到的社区账号', true);
      else if (checked.size < total) showToast(`签到完成 ${checked.size} 个账号，${total - checked.size} 个待处理`, true);
      else if (!reward?.gainedCrystals) showToast(`已确认 ${checked.size} 个账号签到完成`);
    } else if (name === 'run-account') {
      const status = res.result?.status;
      const alias = snap?.community?.accounts?.find(a => a.accountId === payload?.accountId)?.alias;
      const prefix = alias ? alias + ' · ' : '';
      if (!checked.size) {
        const reason = res.result?.gameCheckin?.reason === 'NO_BOUND_ROLE' ? '未找到绑定角色'
          : (!isCheckedIn(status) && STATUS_META[status]?.label) || '尚未确认签到结果';
        showToast(prefix + reason, true);
      } else if (!reward?.gainedCrystals) {
        showToast(prefix + (status === 'ALREADY_DONE' ? '今日已签到' : '签到完成'));
      }
    } else if (name === 'resume-after-human-verify') {
      if (!checked.size) showToast(STATUS_META[res.result?.status]?.label || '尚未确认签到结果', true);
      else if (!reward?.gainedCrystals) showToast('已确认签到完成');
    } else if (toastMsg && !reward?.gainedCrystals) showToast(toastMsg);
    return res;
  }

  const faces = new Map();
  function getPortrait(c) {
    if (!faces.has(c.id) || faces.get(c.id).version !== c.packVersion) {
      faces.set(c.id, { version: c.packVersion, src: api.getPortrait(c.id).catch(() => null) });
    }
    return faces.get(c.id).src;
  }

  function setTabStop(target) {
    for (const btn of railTabs) btn.tabIndex = btn === target ? 0 : -1;
  }

  // shore-craft owns Up/Down/Home/End. Follow its focus without activating a page.
  nav.addEventListener('focusin', e => {
    if (railTabs.includes(e.target)) setTabStop(e.target);
  });
  nav.addEventListener('focusout', e => {
    if (!nav.contains(e.relatedTarget)) setTabStop(nav.querySelector('.active') || e.target);
  });

  function alignRail() {
    const active = nav.querySelector('.active');
    const vernier = $('v38DockVernier');
    vernier.hidden = !active;
    if (!active?.offsetHeight) return;
    vernier.style.height = active.offsetHeight + 'px';
    vernier.style.transform = `translate3d(0, ${active.offsetTop}px, 0)`;
  }

  // Sync topbar breadcrumb & sidebar active highlight
  function syncShellChrome(tab) {
    const [num, en, cn, desc] = ROUTE_META[tab] || ['--', tab.toUpperCase(), tab, ''];
    const crumbCode = $('crumbCode');
    const crumbName = $('crumbName');
    crumbCode.textContent = num + ' / ' + en;
    crumbName.textContent = cn;
    $('pageTitle').textContent = cn;
    $('pageDesc').textContent = desc;
    if (tab === 'shelf') lastPrimaryRoute = tab;
    if (ROUTE_ORDER.includes(tab) || tab === "games" || tab === "tools") {
      lastPrimaryRoute = tab;
    }
    const navMatch = lastPrimaryRoute === 'shelf' ? 'roster' : lastPrimaryRoute;
    const active = railTabs.find(b => b.dataset.tab === navMatch);
    for (const btn of railTabs) {
      const selected = btn === active;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-selected', String(btn.dataset.tab === tab));
      if (selected) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    }
    setTabStop(active || railTabs.find(b => b.tabIndex === 0) || railTabs[0]);
    alignRail();
    const atlas = $('omni-atlas');
    for (const panel of panels) {
      const visible = panel.id === 'tab-' + tab;
      panel.classList.toggle('active', visible);
      panel.hidden = !visible;
      if (panel.classList.contains('atlas-panel')) {
        if (visible && atlas) panel.setAttribute('aria-owns', atlas.id);
        else panel.removeAttribute('aria-owns');
      }
    }
    if (atlas && window.OmniAtlas.has(tab)) {
      // This is an inline view on desktop, not a modal dialog.
      atlas.setAttribute('role', $(`tab-${tab}`) ? 'group' : 'region');
      atlas.removeAttribute('aria-modal');
      atlas.setAttribute('aria-label', cn);
      atlas.tabIndex = -1;
    }
    const retBtn = $('returnPet');
    if (retBtn) {
      const isSubView = tab === 'model' || tab === 'archive';
      retBtn.hidden = !isSubView;
      if (isSubView) {
        const backTarget = tab === 'archive' ? 'model' : lastPrimaryRoute || 'home';
        const backName = (ROUTE_META[backTarget] || ROUTE_META.home)[2];
        retBtn.textContent = `← 返回${backName}`;
        retBtn.dataset.backTo = backTarget;
      }
    }
    const app = document.querySelector('.app');
    if (app.dataset.active !== tab) app.dataset.active = tab;
    app.classList.toggle('atlas-on', window.OmniAtlas.has(tab));
    activeRoute = tab;
  }

  function moveSegIndicator(seg, instant = false) {
    if (!seg) return;
    seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b.classList.contains('active'))));
    const btn = seg.querySelector('button.active');
    const ind = seg.querySelector('.ind');
    if (!btn || !ind) return;
    if (instant || K?.isReduced?.()) ind.style.transition = 'none';
    ind.style.width = btn.offsetWidth + 'px';
    ind.style.transform = `translateX(${btn.offsetLeft}px)`;
    if (instant || K?.isReduced?.()) {
      void ind.offsetWidth;
      ind.style.transition = '';
    }
  }

  function syncSwitchState(input) {
    const status = input?.closest('.switch.tg')?.querySelector('.st');
    if (status) status.textContent = input.checked ? '已开启' : '已关闭';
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
    ul.style.bottom = 'auto';
    ul.style.top = (active.offsetTop + active.offsetHeight - 2) + 'px';
    ul.style.transform = `translate3d(${active.offsetLeft}px, 0, 0)`;
    if (instant || K?.isReduced?.()) {
      void ul.offsetWidth;
      ul.style.transition = '';
    }
  }

  function renderRoster(animateStagger = false) {
    const chars = snap.characters || [];
    const games = snap.games || [];
    const cur = snap.current;
    const key = JSON.stringify([
      library.group, library.query, CastShelf.count(chars), cur.character, cur.buddyEnabled, cur.buddyCharacter,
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
      { id: ':star', label: '收藏', count: CastShelf.count(chars) },
      ...library.islandGroup(chars),
      ...games.map((g) => ({ id: g.id, label: g.nameZh, count: counts[g.id] || 0 })),
    ];
    if (counts.custom) pills.push({ id: 'custom', label: '自定义', count: counts.custom });

    for (const pill of pills) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-pill' + (library.group === pill.id ? ' active' : '');
      btn.dataset.r = '';
      btn.dataset.code = pill.id === ':star' ? 'FLT-STAR' : 'FLT-' + pill.id.toUpperCase();
      const short = {hsr:'星穹铁道', endfield:'终末地', anime:'番剧联动'}[pill.id];
      if (short) {
        const name = document.createElement('span');
        name.className = 'filter-long';
        name.textContent = pill.label;
        const compact = document.createElement('span');
        compact.className = 'filter-short';
        compact.textContent = short;
        btn.append(name, compact);
        btn.title = pill.label;
      } else btn.textContent = pill.label;

      const small = document.createElement('small');
      small.textContent = pad(pill.count);
      btn.append(small);
      btn.setAttribute('aria-pressed', String(library.group === pill.id));
      btn.addEventListener('click', (event) => {
        if (library.group === pill.id) return;
        library.group = pill.id;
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
    const q = library.query.trim().toLowerCase();
    const visible = chars.filter(c => library.filter(c) && library.matches(c));

    if (!visible.length) {
      const empty = document.createElement('div');
      empty.style.gridColumn = '1 / -1';
      empty.style.padding = '22px 16px';
      empty.style.textAlign = 'center';
      empty.style.color = 'var(--ink-muted)';
      empty.style.fontSize = '13px';
      empty.textContent = q ? '没有匹配的角色，试试其他关键词。'
        : library.group === ':star' ? '还没有收藏。点击角色卡上的星标即可收藏。' : '这个分组还没有角色。';
      empty.className='roster-empty';
      empty.setAttribute('role', 'status');
      const clear = document.createElement('button');
      clear.textContent = q ? '清除筛选' : '浏览全部角色';
      clear.type = 'button';
      clear.onclick = () => { resetRoster(); $('rosterSearch').focus(); };
      empty.append(clear);
      grid.append(empty);
      return;
    }

    visible.forEach((c, idx) => {
      const globalIdx = chars.indexOf(c);
      const numStr = pad(globalIdx + 1);
      const isMain = c.id === cur.character;
      const isBuddy = cur.buddyEnabled && c.id === cur.buddyCharacter;

      const card = document.createElement('div');
      card.className = 'char-card' + (isMain ? ' main-active' : '') + (isBuddy ? ' buddy-active' : '');
      card.dataset.charId = c.id;

      const preview = document.createElement('button');
      preview.className = 'shore-preview';
      preview.type = 'button';
      preview.setAttribute('aria-label', '预览' + c.name + ' · 潮线与字间');
      preview.setAttribute('aria-haspopup', 'dialog');
      preview.onclick = () => {
        const tab = $('tab-roster');
        const scroll = tab.scrollTop;
        window.TideStudio.open(c.id);
        $('tsSwitch')?.addEventListener('close', () => {
          if (activeRoute !== 'roster') return;
          tab.scrollTop = scroll;
          grid.querySelector(`[data-char-id="${CSS.escape(c.id)}"] .shore-preview`)?.focus({ preventScroll: true });
        }, { once: true });
      };

      const head = document.createElement('span');
      head.className = 'head';
      const gameTag = document.createElement('span');
      gameTag.className = 'tag';
      gameTag.textContent = c.gameName || GAME_SHORT[c.gameId] || '角色';
      head.append(gameTag);

      if (isMain || isBuddy) {
        const roleWrap = document.createElement('span');
        roleWrap.style.display = 'inline-flex';
        roleWrap.style.gap = '4px';
        roleWrap.style.marginLeft = 'auto';
        if (isMain) {
          const mb = document.createElement('span');
          mb.className = 'v38-role-badge is-main';
          mb.textContent = '● 主宠';
          roleWrap.append(mb);
        }
        if (isBuddy) {
          const bb = document.createElement('span');
          bb.className = 'v38-role-badge is-buddy';
          bb.textContent = '◇ 副宠';
          roleWrap.append(bb);
        }
        head.append(roleWrap);
      }

      const pic = document.createElement('span');
      pic.className = 'pic';
      const portrait = new Image();
      portrait.alt = c.name;
      portrait.decoding = 'async';
      getPortrait(c).then((src) => {
        if (src && portrait.isConnected) portrait.src = src;
      });
      pic.append(portrait);

      const nm = document.createElement('span');
      nm.className = 'nm';
      const b = document.createElement('b');
      b.textContent = c.name;
      b.title = c.name;
      nm.append(b);

      const actions = document.createElement('div');
      actions.className = 'char-card-actions';

      const btnMain = document.createElement('button');
      btnMain.type = 'button';
      btnMain.dataset.r = '';
      btnMain.dataset.code = 'SET-MAIN';
      btnMain.textContent = isMain ? '● 当前主宠' : '设为主宠';
      btnMain.setAttribute('aria-pressed', String(isMain));
      btnMain.onclick = () => {
        if (isMain) return;
        update({ character: c.id }, '主宠已切换 · ' + c.name);
      };

      const btnBuddy = document.createElement('button');
      btnBuddy.type = 'button';
      btnBuddy.dataset.r = '';
      btnBuddy.dataset.code = 'SET-BUDDY';
      btnBuddy.textContent = isBuddy ? '◇ 当前副宠' : '设为副宠';
      btnBuddy.title = isBuddy ? '再次点击即可遣散桌面副宠' : '召唤为桌面副宠搭档';
      btnBuddy.setAttribute('aria-pressed', String(isBuddy));
      btnBuddy.onclick = () => {
        if (isBuddy) {
          update({ buddyEnabled: false }, `已遣散桌面副宠 · ${c.name}`);
        } else {
          update({ buddyCharacter: c.id, buddyEnabled: true }, `已召唤副宠 · ${c.name}`);
        }
      };

      actions.append(btnMain, btnBuddy);
      if (!c.builtin) {
        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'danger';
        btnDel.dataset.r = '';
        btnDel.dataset.code = 'HOLD-DEL';
        btnDel.textContent = '⚠ 移除';
        if (K?.bindLongPress) {
          K.bindLongPress(btnDel, () => runAction('remove-pack', { id: c.id }, `已移除 ${c.name}`));
        } else {
          btnDel.onclick = () => runAction('remove-pack', { id: c.id }, `已移除 ${c.name}`);
        }
        actions.append(btnDel);
      }

      preview.append(head, pic, nm);
      const pin = CastShelf.pin(c, () => {
        if (library.group === ':star') {
          renderRoster();
          const pins = grid.querySelectorAll('.cast-pin');
          (pins[Math.min(idx, pins.length-1)] || grid.querySelector('button'))?.focus({preventScroll:true});
        } else {
          rosterKey = '';
          filters.querySelector('[data-code="FLT-STAR"] small').textContent = pad(CastShelf.count(chars));
          moveRosterUnderline(true);
        }
      });
      card.append(preview, pin, library.link(c), actions);
      CastShelf.decorate(card,c);
      grid.append(card);

        if (animateStagger && K && !K.isReduced()) {
        K.A(
          card,
          [
            { opacity: .32, translate: '0 8px' },
            { opacity: 1, translate: 'none' },
          ],
          { duration: 200, delay: Math.min(Math.floor(idx / 4), 2) * 36, easing: K.E.expo },
        );
      }
    });
    window.ShoreRetention?.syncUi?.();
  }

  // ============================================================
  // DAILY NOTES & PRECISION OPTICAL TELEMETRY GAUGE
  // ============================================================
  function stopTideCanvasLoop() {
    if (noteLiveTimer) {
      clearInterval(noteLiveTimer);
      noteLiveTimer = 0;
    }
  }

  function startTideCanvasLoop() {
    stopTideCanvasLoop();
    if (!snap?.community?.notes?.length || !$('tab-community')?.classList.contains('active') || document.hidden) {
      return;
    }
    noteLiveTimer = setInterval(() => {
      if (!$('tab-community')?.classList.contains('active') || document.hidden) {
        stopTideCanvasLoop();
        return;
      }
      renderDailyNotes(false);
    }, 60000);
  }

  function renderDailyNotes(checked) {
    const comm = snap?.community;
    if (!comm) return;
    const nowMs = Date.now();
    const noteGrid = $('dailyNoteGrid');
    noteGrid.textContent = '';
    stopTideCanvasLoop();

    if (!comm.notes.length) {
      const emptyBox = document.createElement('div');
      emptyBox.style.gridColumn = '1 / -1';
      emptyBox.style.padding = '12px 14px';
      emptyBox.style.borderRadius = '10px';
      emptyBox.style.border = '1px dashed var(--line-strong)';
      emptyBox.style.display = 'flex';
      emptyBox.style.flexDirection = 'column';
      emptyBox.style.gap = '10px';
      const emptyTxt = document.createElement('div');
      emptyTxt.style.fontSize = '12.5px';
      emptyTxt.style.color = 'var(--ink-muted)';
      const heading = document.createElement('b');
      heading.textContent = '暂无体力便笺';
      emptyTxt.textContent = '登录社区同步体力，或在下方输入当前体力。';
      emptyBox.append(heading, emptyTxt);
      noteGrid.append(emptyBox);
      return;
    }

    const today = new Date();
    const stampDate = `${pad(today.getMonth() + 1)}.${pad(today.getDate())}`;
    const knownAccountIds = new Set((comm.accounts || []).map((a) => a.accountId));

    comm.notes.forEach((note, idx) => {
      const proj = projectNoteLocal(note, nowMs);
      const max = Math.max(1, Number(note.stamina.max) || 1);
      const rawRatio = proj.projectedCurrent / max;
      const clampedRatio = Math.max(0, Math.min(1, rawRatio));
      const pctNum = Math.round(rawRatio * 100);
      const gameTitle = `${GAME_LABELS[note.gameId] || note.gameId} · ${note.stamina.label}`;

      const card = document.createElement('div');
      card.className =
        'note-card' +
        (proj.isFull ? ' is-full near-cap' : proj.isNearCap ? ' near-cap' : '');

      const body = document.createElement('div');
      body.className = 'note-body';

      const head = document.createElement('div');
      head.className = 'note-head';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'note-title-wrap';
      const pip = document.createElement('i');
      pip.className = 'note-pip';
      pip.setAttribute('aria-hidden', 'true');
      const titleEl = document.createElement('strong');
      titleEl.textContent = gameTitle;
      titleWrap.append(pip, titleEl);
      if (note.source === 'api' && note.nickname && note.nickname !== '本地校准') {
        const roleTag = document.createElement('span');
        roleTag.className = 'note-role-tag';
        roleTag.textContent = note.nickname;
        titleWrap.append(roleTag);
      }

      const valEl = document.createElement('span');
      valEl.className = 'note-val';
      const numSpan = document.createElement('span');
      numSpan.textContent = String(proj.projectedCurrent);
      const maxSmall = document.createElement('small');
      maxSmall.textContent = ` / ${note.stamina.max}`;
      valEl.append(numSpan, maxSmall);
      head.append(titleWrap, valEl);

      // Precision Quartz Horizontal Stamina Gauge
      const meter = document.createElement('div');
      meter.className =
        'stamina-meter' +
        (proj.isFull ? ' is-full' : proj.isNearCap ? ' is-near' : '') +
        (proj.projectedCurrent <= 0 ? ' is-empty' : '');
      meter.setAttribute('role', 'meter');
      meter.setAttribute('aria-label', `${GAME_LABELS[note.gameId] || note.gameId} ${note.stamina.label}`);
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', String(max));
      meter.setAttribute('aria-valuenow', String(proj.projectedCurrent));

      const track = document.createElement('div');
      track.className = 'stamina-track';
      const fill = document.createElement('div');
      fill.className = 'stamina-fill';
      fill.style.setProperty('--fill-pct', `${(clampedRatio * 100).toFixed(2)}%`);

      const ticks = document.createElement('div');
      ticks.className = 'stamina-ticks';
      ticks.setAttribute('aria-hidden', 'true');
      for (const mark of [25, 50, 75, 90]) {
        const tick = document.createElement('i');
        tick.style.left = `${mark}%`;
        if (mark === 90) {
          tick.className = 'warn-tick';
        }
        ticks.append(tick);
      }
      track.append(fill, ticks);

      const foot = document.createElement('div');
      foot.className = 'stamina-foot';
      const eta = document.createElement('span');
      eta.className = 'note-eta';
      if (proj.isFull) {
        eta.textContent = '已回满 · 建议尽快清理体力';
      } else {
        const hrs = Math.floor(proj.remainingSecToFull / 3600);
        const mins = Math.ceil((proj.remainingSecToFull % 3600) / 60);
        eta.textContent = `预计 ${hrs} 小时 ${pad(mins)} 分后回满`;
      }
      const pctEl = document.createElement('span');
      pctEl.className = 'stamina-pct';
      pctEl.textContent = `${pctNum}%`;
      foot.append(eta, pctEl);
      meter.append(track, foot);

      const fetchedMs = Date.parse(note.fetchedAt);
      const ageHours = Number.isFinite(fetchedMs) ? (nowMs - fetchedMs) / 3600000 : 0;
      const isStale = ageHours > 12;
      const fetchedTimeTxt = Number.isFinite(fetchedMs)
        ? (() => {
            const fd = new Date(fetchedMs);
            return `${pad(fd.getHours())}:${pad(fd.getMinutes())} 刷新`;
          })()
        : '';

      const metaBar = document.createElement('div');
      metaBar.className = 'note-meta-bar';
      const metaRow = document.createElement('div');
      metaRow.className = 'note-chips';
      if (isStale) {
        metaRow.append(makeChip('⏱ 数据过期', 'warn'));
      } else if (note.source === 'api') {
        metaRow.append(makeChip('● 实测数据', 'done'));
      } else {
        metaRow.append(makeChip('◌ 手动预测', 'predicted'));
      }
      if (fetchedTimeTxt) metaRow.append(makeChip(fetchedTimeTxt, ''));
      if (proj.isFull) metaRow.append(makeChip('⏱ 已回满', 'warn'));
      else if (proj.isNearCap) metaRow.append(makeChip('⏱ ≥90% 提醒', 'warn'));
      metaBar.append(metaRow);

      const isManualOrOrphan =
        note.source !== 'api' ||
        note.accountId === 'local-manual' ||
        !knownAccountIds.has(note.accountId);
      if (isManualOrOrphan) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'note-remove-btn';
        delBtn.textContent = '✕ 移除';
        delBtn.title = '移除此条便笺记录';
        delBtn.setAttribute('aria-label', `移除 ${gameTitle} 便笺`);
        delBtn.onclick = async () => {
          delBtn.disabled = true;
          const res = await api.communityAction('remove-note', {
            accountId: note.accountId || 'local-manual',
            gameId: note.gameId,
            uid: note.uid,
          }).catch(() => null);
          if (!res?.ok) {
            delBtn.disabled = false;
            const msg = String(res?.error || '').includes('未知社区操作')
              ? '请先从系统托盘退出并重启一次黑海岸终端以启用移除功能'
              : res?.error || '移除失败';
            showToast(msg, true);
            return;
          }
          if (res.community && snap) snap.community = res.community;
          window.ShoreRetention?.onSnapshot?.(snap);
          renderCommunity(false);
          showToast(`已移除「${gameTitle}」便笺`);
        };
        metaBar.append(delBtn);
      }

      body.append(head, meter, metaBar);

      if (note.reserve && Number(note.reserve.max) > 0) {
        const resLine = document.createElement('div');
        resLine.className = 'note-eta';
        resLine.textContent = `${note.reserve.label || '储备'} ${note.reserve.current}/${note.reserve.max}`;
        body.append(resLine);
      }

      const capsules = document.createElement('div');
      capsules.className = 'note-chips note-capsules';
      if (note.dailies && Number(note.dailies.max) > 0) {
        const done = Boolean(note.dailies.claimed) || Number(note.dailies.current) >= Number(note.dailies.max);
        capsules.append(makeChip(`${note.dailies.label || '日常'} ${note.dailies.current}/${note.dailies.max}${done ? ' ✓' : ''}`, done ? 'done' : ''));
      }
      if (note.weeklyBosses && Number(note.weeklyBosses.max) > 0) {
        const wMax = Number(note.weeklyBosses.max);
        const rawRem = Number(note.weeklyBosses.remaining ?? 0);
        const wRem = Number.isFinite(rawRem) ? Math.max(0, Math.min(wMax, rawRem)) : 0;
        const legacyWuwaInverted =
          note.gameId === 'wuwa' &&
          note.source === 'api' &&
          note.weeklyBosses.current === undefined;
        const wDone = Number.isFinite(Number(note.weeklyBosses.current))
          ? Math.max(0, Math.min(wMax, Number(note.weeklyBosses.current)))
          : legacyWuwaInverted
            ? wRem
            : Math.max(0, wMax - wRem);
        const isDone = wDone >= wMax;
        capsules.append(
          makeChip(
            `${note.weeklyBosses.label || '周本'} ${wDone}/${wMax}${isDone ? ' ✓' : ''}`,
            isDone ? 'done' : '',
          ),
        );
      }
      if (Array.isArray(note.extras)) {
        for (const ex of note.extras) {
          if (!ex?.label) continue;
          const label = String(ex.label);
          let valTxt = String(ex.valueText ?? '');
          let status = ex.status;
          if ((label.includes('电台') || label.includes('先约')) && !label.includes('经验')) {
            const zeroCapMatch = /^(\d+)\s*\/\s*0$/.exec(valTxt.trim());
            if (zeroCapMatch) {
              const lv = Number(zeroCapMatch[1]);
              valTxt = `${lv}/70`;
              if (lv >= 70) status = 'done';
            }
          }
          const cls = status === 'done' ? 'done' : status === 'warn' ? 'warn' : '';
          capsules.append(makeChip(`${label}: ${valTxt}`, cls));
        }
      }
      if (capsules.childElementCount > 0) body.append(capsules);

      card.append(body);

      // Ink Stamp Drop on check-in completion
      if (!isManualOrOrphan && checked && matchesCheckedNote(checked, note)) {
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

  function renderCommunity(checked) {
    const comm = snap?.community;
    if (!comm) return;

    renderDailyNotes(checked);

    // First-screen summary & batch health banner (instant rush-hour scan without relying on color alone)
    const allAccts = comm.accounts || [];
    const hasAccounts = allAccts.length > 0;
    const batchButton = $('btnRunAllCheckin');
    batchButton.querySelector('b').textContent = hasAccounts ? '全部签到并刷新' : '添加社区账号';
    batchButton.title = hasAccounts ? '签到并同步已添加的账号' : '选择社区，添加账号';
    if (hasAccounts) {
      batchButton.removeAttribute('aria-haspopup');
      batchButton.removeAttribute('aria-controls');
    } else {
      batchButton.setAttribute('aria-haspopup', 'dialog');
      batchButton.setAttribute('aria-controls', 'communityPicker');
    }
    $('btnRefreshNotes').disabled = !hasAccounts || $('btnRefreshNotes').classList.contains('busy');
    $('btnRefreshNotes').title = hasAccounts ? '同步游戏体力数据' : '添加社区账号后可刷新';
    const day = new Date().toDateString();
    let okCount = 0, errCount = 0;
    for (const a of allAccts) {
      if (a.lastStatus === 'FAILED' || a.lastStatus === 'NEEDS_LOGIN') errCount++;
      else if (a.hasCredential && isCheckedIn(a.lastStatus) && new Date(a.lastRunAt).toDateString() === day) okCount++;
    }
    const warnCount = allAccts.length - okCount - errCount;
    const latestFetchMs = (comm.notes || []).reduce((mx, n) => {
      const t = Date.parse(n?.fetchedAt);
      return Number.isFinite(t) && t > mx ? t : mx;
    }, 0);
    const latestStr = latestFetchMs
      ? (() => {
          const d = new Date(latestFetchMs);
          return `最近刷新 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        })()
      : '尚未同步便笺';
    const summaryEl = $('communitySummaryLine');
    if (summaryEl) {
      summaryEl.textContent = allAccts.length
        ? `${allAccts.length} 个账号 · 今日已签 ${okCount} · ${latestStr}`
        : '未添加社区账号';
    }
    const batchBanner = $('communityBatchBanner');
    if (batchBanner) {
      if (!allAccts.length) {
        batchBanner.hidden = true;
      } else {
        batchBanner.hidden = false;
        batchBanner.classList.toggle('has-err', errCount > 0);
        batchBanner.classList.toggle('has-warn', errCount === 0 && warnCount > 0);
        const summary = errCount + warnCount
          ? [warnCount && `待签到或验证 ${warnCount}`, errCount && `失败或需重登 ${errCount}`].filter(Boolean).join(' · ')
          : '所有账号今日均已签到';
        if (batchBanner.textContent !== summary) batchBanner.textContent = summary;
      }
    }

    const commGrid = $('communityGrid');
    commGrid.textContent = '';
    comm.adapters.forEach((adapter, aIdx) => {
      const card = document.createElement('div');
      card.className = 'comm-card';
      card.dataset.community = adapter.id;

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
      modeBadge.textContent = adapter.mode === 'webview-only' ? '网页登录' : '支持同步';
      const countBadge = document.createElement('span');
      countBadge.className = 'badge';
      countBadge.textContent = `${accounts.length} 个账号`;
      if (adapter.mode === 'webview-only') badgeWrap.append(modeBadge);
      if (accounts.length) badgeWrap.append(countBadge);
      head.append(nameWrap, badgeWrap);
      card.append(head);

      for (const acct of accounts) {
        const row = document.createElement('div');
        row.className = 'acct-row';
        row.dataset.accountId = acct.accountId;
        const top = document.createElement('div');
        top.className = 'acct-top';
        const label = document.createElement('span');
        label.className = 'acct-name';
        label.textContent = `${acct.alias} · ${CHANNEL_LABELS[acct.channel] || acct.channel}`;

        const badges = document.createElement('div');
        badges.className = 'comm-badges';
        const authBadge = document.createElement('span');
        if (acct.hasCredential && acct.lastStatus === 'NEEDS_LOGIN') {
          authBadge.className = 'badge warn';
          authBadge.textContent = '凭证已存 · 待重验';
        } else if (acct.hasCredential) {
          authBadge.className = 'badge ok';
          authBadge.textContent = '已加密保存';
          if (['skland','nte'].includes(acct.adapterId)) {
            authBadge.textContent =
              ({ verified: '登录已确认', unbound: '已保存 · 未绑角色' })[acct.loginState] || '已加密保存';
          }
        } else {
          authBadge.className = 'badge warn';
          authBadge.textContent = '未登录';
        }
        const stMeta = isCheckedIn(acct.lastStatus) && new Date(acct.lastRunAt).toDateString() !== day
          ? { label: '今日待签到', cls: '' }
          : STATUS_META[acct.lastStatus] || { label: acct.lastStatus || '待执行', cls: '' };
        const stBadge = document.createElement('span');
        stBadge.className = 'badge' + (stMeta.cls ? ' ' + stMeta.cls : '');
        stBadge.textContent = stMeta.label;
        badges.append(authBadge, stBadge);
        if (acct.enableForumTasks && acct.lastForumStatus) {
          const fOk = acct.lastForumStatus === 'SUCCESS' || acct.lastForumStatus === 'ALREADY_DONE';
          const fBadge = document.createElement('span');
          fBadge.className = 'badge ' + (fOk ? 'ok' : 'warn');
          fBadge.textContent = fOk ? '社区任务✓' : '社区待办';
          badges.append(fBadge);
        }
        top.append(label, badges);

        const actions = document.createElement('div');
        actions.className = 'ctrl';
        const btnAuth = document.createElement('button');
        btnAuth.type = 'button';
        btnAuth.className = 'btn sm';
        btnAuth.textContent = acct.hasCredential ? '网页重登' : '网页登录';
        btnAuth.onclick = async () => {
          btnAuth.disabled = true;
          try {
            const res = await runCommunity('open-auth', { accountId: acct.accountId, adapterId: acct.adapterId });
            if (res?.ok) showToast(res.message, !res.completed && !res.savedToVault);
          } finally {
            btnAuth.disabled = false;
          }
        };
        actions.append(btnAuth);

        if (adapter.supportsQrLogin || adapter.id === 'miyoushe') {
          const btnQr = document.createElement('button');
          btnQr.type = 'button';
          btnQr.className = 'btn sm';
          btnQr.textContent = '扫码登录';
          btnQr.setAttribute('aria-controls', 'v38QrModal');
          btnQr.setAttribute('aria-haspopup', 'dialog');
          btnQr.title = '使用米游社 App 扫码获取长效 stoken_v2（支持自动续期）';
          btnQr.onclick = () => openMiyousheQrModal(acct, btnQr);
          actions.append(btnQr);
        }

        const btnImport = document.createElement('button');
        btnImport.type = 'button';
        btnImport.className = 'btn sm';
        btnImport.textContent = '粘贴凭证';
        btnImport.setAttribute('aria-controls', 'v38ImportCredModal');
        btnImport.setAttribute('aria-haspopup', 'dialog');
        btnImport.title = '粘贴 Cookie / Token / JSON 加密写入本机保险库';
        btnImport.onclick = () => openImportCredentialModal(adapter, acct, btnImport);
        actions.append(btnImport);

        const btnRun = document.createElement('button');
        btnRun.type = 'button';
        btnRun.className = 'btn sm primary';
        btnRun.textContent = '立即签到';
        btnRun.onclick = async () => {
          btnRun.disabled = true;
          try {
            await runCommunity('run-account', { accountId: acct.accountId });
          } finally {
            btnRun.disabled = false;
          }
        };

        if (acct.hasCredential) {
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
          actions.append(check);
        }
        actions.append(btnRun);
        if (acct.lastStatus === 'NEEDS_HUMAN_VERIFICATION') {
          const btnVerify = document.createElement('button');
          btnVerify.type = 'button';
          btnVerify.className = 'btn sm verify';
          btnVerify.textContent = '点击手动验证';
          btnVerify.onclick = () => runCommunity('resume-after-human-verify', { accountId: acct.accountId }, '已尝试恢复验证后签到');
          actions.append(btnVerify);
        } else if (acct.lastStatus === 'DEGRADED_WEBVIEW') {
          const btnPortal = document.createElement('button');
          btnPortal.type = 'button';
          btnPortal.className = 'btn sm verify';
          btnPortal.textContent = '🌐 官网补签';
          btnPortal.onclick = () =>
            runCommunity('open-human-verify', { accountId: acct.accountId, adapterId: acct.adapterId }, '已在独立会话打开官网补签');
          actions.append(btnPortal);
        }

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn sm danger';
        del.textContent = '⚠ 删除';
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
        if (Array.isArray(adapter.games) && adapter.games.length > 1) {
          const activeGames = Array.isArray(acct.enabledGames) && acct.enabledGames.length
            ? acct.enabledGames
            : adapter.games.slice();
          for (const gId of adapter.games) {
            const gLabel = GAME_LABELS[gId] === '崩坏：星穹铁道' ? '星穹铁道' : (GAME_LABELS[gId] || gId);
            toggles.append(
              makeToggle(gLabel, activeGames.includes(gId), (checked) => {
                const next = checked
                  ? [...new Set([...activeGames, gId])]
                  : activeGames.filter((x) => x !== gId);
                if (!next.length) {
                  showToast('至少需保留一个启用游戏', true);
                  renderCommunity();
                  return;
                }
                runCommunity('update-account', { accountId: acct.accountId, patch: { enabledGames: next } });
              }),
            );
          }
        }
        row.append(top);
        if (acct.authHint) {
          const hintEl = document.createElement('div');
          hintEl.className = 'acct-hint';
          hintEl.textContent = acct.authHint;
          row.append(hintEl);
        }
        row.append(actions, toggles);
        card.append(row);
      }

      const addRow = document.createElement('div');
      addRow.className = 'comm-add-row';
      const aliasInput = document.createElement('input');
      aliasInput.type = 'text';
      aliasInput.className = 'inline-input';
      aliasInput.placeholder = '账号备注（可选）';
      aliasInput.setAttribute('aria-label', adapter.nameZh + '账号备注');
      aliasInput.maxLength = 32;
      const chSel = document.createElement('select');
      chSel.className = 'inline-select';
      chSel.setAttribute('aria-label', adapter.nameZh + '服务区');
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
      addBtn.onclick = async () => {
        const aliasVal = aliasInput.value.trim() || `${adapter.nameZh}账号`;
        const res = await runCommunity('add-account', {
          adapterId: adapter.id,
          alias: aliasVal,
          channel: chSel.value,
        }, `已添加到 ${adapter.nameZh}`);
        if (res?.ok) CommunityForm.added(adapter.id);
      };
      aliasInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.isComposing) {
          ev.preventDefault();
          addBtn.click();
        }
      });
      addRow.append(aliasInput, chSel, addBtn);
      CommunityForm.attach(adapter,head,addRow,aliasInput,chSel);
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

  // Kinetics owns persistence, system motion preferences and the Atlas shadow host.
  const preferenceGroups = {
    theme: 'uiThemeSeg', tone: 'uiToneSeg', accent: 'uiAccentSeg',
    motion: 'uiMotionSeg', opening: 'uiOpeningSeg', planet: 'uiPlanetSeg',
  };
  function syncPreferences(instant = false) {
    if (!K) return;
    const p = K.getPrefs();
    const root = document.documentElement;
    const motion = p.effectiveMotion || p.motion;
    for (const [key, value] of Object.entries({ theme: p.theme, tone: p.tone, motion })) {
      if (root.dataset[key] !== value) root.dataset[key] = value;
    }
    const tone = { soft: '柔光', bright: '明亮', low: '低亮' };
    const quick = $('btnQuickTone');
    const paper = p.theme === 'paper';
    const label = paper ? '纸面' : tone[p.tone];
    if (quick.textContent !== label) quick.textContent = label;
    quick.title = paper ? '切换至晴岚柔光' : '切换晴岚亮度';
    quick.setAttribute('aria-label', label + '，' + quick.title);
    $('qinglanToneRow').hidden = paper;
    const tide = document.querySelector('[data-ui-accent="tide"]');
    tide.textContent = paper ? '潮汐青' : '潮汐蓝';
    for (const [key, id] of Object.entries(preferenceGroups)) {
      const group = $(id);
      for (const button of group.querySelectorAll('button')) {
        const selected = button.getAttribute('data-ui-' + key) === p[key];
        button.classList.toggle('active', selected);
      }
      moveSegIndicator(group, instant);
    }
  }

  function renderCounts(counts) {
    if (!counts || !snap) return;
    snap.current.inputCounts = counts;
    for (const [id, value] of Object.entries({
      todayKeys: counts.keys, todayClicks: counts.clicks,
      totalKeys: counts.totalKeys, totalClicks: counts.totalClicks,
    })) $(id).textContent = value.toLocaleString('zh-CN');
    $('clearInputCounts').disabled = !(counts.totalKeys || counts.totalClicks);
  }

  function renderAppearance() {
    const cur = snap.current;
    $('pointerTools').hidden = !snap.capabilities.windows;
    if (snap.capabilities.windows) {
      for (const b of document.querySelectorAll('#pointerTools [data-coat], #pointerTools [data-cat-size]')) {
        b.setAttribute('aria-pressed', String(b.dataset.coat === cur.catCoat || Number(b.dataset.catSize) === cur.catSize));
      }
      const pin=cur.catPins?.[cur.catCoat]||'';
      $('pinOptions').querySelector('span').textContent=cur.catCoat==='phoebe'?'固定':'固定动作';
      const selected=$('catRoster').querySelector('[aria-pressed=true]');
      const stage=$('catPlayground');
      $('catName').textContent=selected.textContent;
      $('catMode').textContent=cur.cursorCat&&cur.inputPaused?'已暂停':pin?(cur.cursorCat?'已固定':'固定预览'):
        cur.cursorCat?(cur.quiet?'安静跟随':'桌面跟随'):'试玩';
      stage.style.setProperty('--pet-slot',CursorPostures.slot(cur.catCoat));
      stage.style.setProperty('--pet-size',cur.catSize/100);
      stage.dataset.paused=String(!!(cur.cursorCat&&cur.inputPaused));
      const isPal=Object.hasOwn(PalRig.clips,cur.catCoat);
      const allowed=isPal?PalRig.pins[cur.catCoat]:cur.catCoat==='phoebe'?['sit','wish','rainbow','shoo']:cur.catCoat==='lucille'?['nap','dance']:cur.catCoat==='yaya'?['fish','tea','dance']:['nap','knead','sit'];
      $('catActs').hidden=!!pin||!['black','orange','maodie'].includes(cur.catCoat);
      for(const b of $('catActs').querySelectorAll('button')){
        b.hidden=b.dataset.act==='hiss'&&cur.catCoat!=='maodie';
        b.disabled=!!(cur.cursorCat&&cur.inputPaused);
      }
      $('palOptions').hidden=!!pin||!isPal;
      for(const group of $('palOptions').querySelectorAll('[data-pal]')){
        group.hidden=group.dataset.pal!==cur.catCoat;
        for(const b of group.querySelectorAll('button'))b.disabled=!!(cur.cursorCat&&cur.inputPaused);
      }
      for(const b of document.querySelectorAll('#pinOptions [data-pin]')){
        if(b.dataset.pin==='sit')b.textContent=cur.catCoat==='phoebe'?'坐下':'坐看';
        if(b.dataset.pin==='shoo')b.textContent='捂鼻';
        b.hidden=!!b.dataset.pin&&!allowed.includes(b.dataset.pin);
        b.setAttribute('aria-pressed',String(b.dataset.pin===pin));
      }
      $('pinSpot').hidden=!pin;
      $('applyPin').hidden=!pin;
      if(pin) {
        const name=$('pinOptions').querySelector('[aria-pressed="true"]')?.textContent || '动作';
        const corner=cur.catCorner==='left'?'左下角':'右下角';
        $('pinSummary').textContent=(cur.cursorCat ? (cur.inputPaused?'已暂停':'已固定') : '预览') + ' · ' + name + ' · ' + corner;
        $('pinCommit').textContent=cur.cursorCat ? '恢复跟随' : '启用并固定';
      }
      for(const b of document.querySelectorAll('#pinSpot [data-corner]')) b.setAttribute('aria-pressed',String(b.dataset.corner===cur.catCorner));
      syncTheatre(cur);
      $('phoebeSit').setAttribute('aria-pressed',String(cur.phoebeSit));
      $('catQuiet').hidden=!!pin;
      $('catRight').hidden=!!pin||cur.quiet;
      const play=!!cur.catRightPlay?.[cur.catCoat];
      const rightName={black:'拍右爪',orange:'拍右爪',maodie:'哈气',lucille:'哈气',
        yaya:'喝奶茶',phoebe:'吐彩虹',pig:'飘魂',aemeath:'玩手柄'}[cur.catCoat];
      for(const b of $('catRight').querySelectorAll('[data-right]')){
        const action=b.dataset.right==='play';
        if(action)b.textContent=rightName;
        b.setAttribute('aria-pressed',String(action===play));
      }
      $('catQuiet').setAttribute('aria-pressed',String(cur.quiet));
      $('phoebeOptions').hidden = !!pin || cur.catCoat !== 'phoebe';
      for(const b of document.querySelectorAll('#phoebeOptions button[data-phoebe]')) b.disabled=!!(cur.cursorCat&&cur.inputPaused);
      $('lucilleOptions').hidden = !!pin || cur.catCoat !== 'lucille';
      $('lucilleLoop').setAttribute('aria-pressed', String(cur.lucilleLoop));
      $('lucilleNap').setAttribute('aria-pressed', String(cur.lucilleNap));
      for (const id of ['lucilleDance','lucilleLaugh','lucilleHiss','lucilleJump','lucilleSleep']) {
        $(id).disabled = !!(cur.cursorCat && cur.inputPaused);
      }
      $('yayaOptions').hidden = !!pin || cur.catCoat !== 'yaya';
      $('yayaLoop').setAttribute('aria-pressed', String(cur.yayaLoop));
      $('yayaFish').setAttribute('aria-pressed', String(cur.yayaFish));
      $('yayaGoFish').textContent = cur.cursorCat ? '去钓鱼' : '试玩钓鱼';
      for(const id of ['yayaGoFish','yayaSway','yayaCuddle','yayaJump','yayaTea']){
        $(id).disabled=!!(cur.cursorCat&&cur.inputPaused);
      }
      $('countStatus').textContent = !cur.inputCounter ? '未开启' : cur.inputPaused ? '已暂停' : '计数中';
      renderCounts(cur.inputCounts);
      window.updateCatPreview(cur);
    }
    if (!$('sizeRange').matches(':active')) {
      $('sizeRange').value = String(cur.size);
      paintSize(false);
    }
    document.querySelectorAll('.size-chip').forEach((b) => b.classList.toggle('active', Number(b.dataset.size) === cur.size));
    $('fpsSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.fps) === cur.maxFps));

    const boolMap = {
      cursorCat: cur.cursorCat,
      inputCounter: cur.inputCounter,
      typingShow:cur.typingShow,
      followCursor: cur.followCursor,
      ambientIdle: cur.ambientIdle,
      edgeSnap: cur.edgeSnap,
      showHudPill: cur.showHudPill,
      lockedClickThrough: cur.lockedClickThrough,
      perchOnActiveWindow: cur.perchOnActiveWindow,
      buddyEnabled: cur.buddyEnabled,
      sfxMute: cur.sfxMute,
      autoGhostInGame: cur.autoGhostInGame,
      pauseFullscreen: cur.pauseFullscreen,
      trackAppUsage: cur.trackAppUsage,
      autostart: cur.autostart,
      bridgeEnabled: cur.bridgeEnabled,
    };
    for (const [id, val] of Object.entries(boolMap)) {
      const el = $(id);
      if (!el) continue;
      el.checked = Boolean(val);
      syncSwitchState(el);
    }
    syncSwitchState($('uiSounds'));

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
      syncSwitchState($('llmEnabled'));
      $('llmBase').value = llm.baseUrl;
      $('llmModel').value = llm.model;
    }
    document.querySelectorAll('[data-preset]').forEach(b => {
      b.classList.toggle('active', b.dataset.preset === provider);
      b.setAttribute('aria-pressed', String(b.dataset.preset === provider));
    });

    $('trackAppUsageRow').classList.toggle('hidden', !snap.capabilities.windows);
    $('pauseFullscreenRow').classList.toggle('hidden', !snap.capabilities.windows);
    $('autoGhostRow').classList.toggle('hidden', !snap.capabilities.windows);
    $('autostartRow').classList.toggle('hidden', !snap.capabilities.autostart);
    if (document.activeElement !== $('bridgePort') && !$('bridgePort').hasAttribute('aria-invalid')) {
      $('bridgePort').value = String(cur.bridgePort);
    }
    $('btnPortable').disabled = Boolean(snap.isPortable);
    $('btnPortable').textContent = snap.isPortable ? '已启用便携模式' : '切换为便携模式';
    $('pomoStatus').textContent = home.book.link.value?.timer?.left ? 'PAUSED · 暂停中' : cur.pomodoro?.active ? `ACTIVE · ${cur.pomodoro.text}` : 'READY · 未开始';
    $('ghVersion').textContent = '当前版本 v'+snap.version;
    $('ghAuto').disabled = !cur.installed;
    $('ghAuto').checked = cur.installed && cur.autoUpdate;
    $('ghPolicy').textContent = !cur.installed ? '目录版请先安装 Windows 版，即可开启自动更新。'
      : cur.autoUpdate ? '每 6 小时检查一次，校验通过后随正常退出安装。' : '关闭时仅手动检查和安装。';
    if (!$('ghResult').dataset.state) {
      const message = $('ghAuto').checked ? '已开启后台检查' : '点击检查以读取最新发行版';
      if ($('ghStatus').textContent !== message) $('ghStatus').textContent = message;
    }
    $('aboutVersion').textContent = `v${snap.version}`;
    $('aboutStorage').textContent = snap.storagePath;
    $('versionText').textContent = `v${snap.version}`;
    $('portableBadge').textContent = snap.isPortable ? 'PORTABLE' : 'LOCAL';

    for (const id of ['fpsSeg', 'ttsSeg', 'grooveSeg']) moveSegIndicator($(id), true);
  }

  function renderAll() {
    if (!snap) return;
    CastShelf.remember(snap.current.character);
    window.OmniAtlas.refresh(snap);
    home.render(snap);
    if ($('tab-roster').classList.contains('active')) renderRoster();
    renderCommunity();
    renderAppearance();
    window.ShoreRetention?.onSnapshot?.(snap);
  }

  // ============================================================
  // MiYouShe App QR Login Modal & Manual Encrypted Credential Paste Modal
  // ============================================================
  let modalOrigin;
  function showModal(modal, first, trigger) {
    modalOrigin = trigger;
    modal.hidden = false;
    document.querySelector('.app').inert = true;
    first.focus({ preventScroll: true });
  }

  function hideModal(modal) {
    if (modal.hidden) return false;
    modal.hidden = true;
    document.querySelector('.app').inert = false;
    // A fresh community snapshot replaces the whole account row while the dialog is open.
    const account = modalOrigin?.closest('.acct-row')?.dataset.accountId;
    const replacement = account && $('communityGrid').querySelector(
      `[data-account-id="${CSS.escape(account)}"] [aria-controls="${modal.id}"]`);
    const target = modalOrigin?.isConnected ? modalOrigin : replacement;
    modalOrigin = null;
    target?.focus({ preventScroll: true });
    if (document.activeElement === document.body) {
      if (activeRoute === 'community') $('btnRunAllCheckin').focus({ preventScroll: true });
      else focusPage();
    }
    return true;
  }

  // Include the archive's island link as well as its open and close buttons.
  // Intercept Tab before the legacy two-button sheet handler.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.isComposing || e.defaultPrevented) return;
    const modal = e.target.closest?.('#v37-sheet-wrap, .v38-modal-backdrop, #v38RadialCompass');
    if (!modal || modal.inert || modal.hidden) return;
    const items = [...modal.querySelectorAll('button, textarea, input, select, a[href], [tabindex]')]
      .filter(el => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length && !el.closest('[inert]'));
    if (!items.length) return;
    e.preventDefault();
    e.stopPropagation();
    const at = items.indexOf(document.activeElement);
    items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
  }, true);

  let qrPollTimer = 0;
  let qrSession = 0;
  let activeQrAccount = null;
  function closeMiyousheQrModal() {
    if (!activeQrAccount) return false;
    clearTimeout(qrPollTimer);
    ++qrSession;
    activeQrAccount = null;
    return hideModal($('v38QrModal'));
  }

  async function startMiyousheQrSession() {
    if (!activeQrAccount) return;
    clearTimeout(qrPollTimer);
    const session = ++qrSession;
    const { accountId } = activeQrAccount;
    const status = $('v38QrStatus');
    const canvas = $('v38QrCanvas');
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    status.textContent = '正在获取二维码…';
    const res = await api.communityAction('start-miyoushe-qr', { accountId }).catch(() => null);
    if (session !== qrSession) return;
    if (!res?.ok || !res.url || !res.ticket) {
      status.textContent = res?.error || '未能获取二维码，请刷新。';
      return;
    }
    if (!window.ShoreRetention?.renderQrToCanvas?.(canvas, res.url)) {
      status.textContent = '无法显示二维码，请改用网页登录或粘贴凭证。';
      return;
    }
    status.textContent = '请用米游社 App 扫码。';
    const { ticket, device } = res;
    async function pollLogin() {
      const poll = await api.communityAction('poll-miyoushe-qr', { accountId, ticket, device }).catch(() => null);
      if (session !== qrSession) return;
      if (poll?.ok && poll.completed) {
        if (poll.community && snap) snap.community = poll.community;
        renderCommunity(false);
        window.ShoreRetention?.onSnapshot?.(snap);
        closeMiyousheQrModal();
        showToast(poll.message || '已登录米游社');
        return;
      }
      if (poll?.stat === 'Expired') {
        status.textContent = '二维码已过期，请刷新。';
        return;
      }
      const message = !poll?.ok ? '暂时无法确认登录，正在重试…'
        : poll.stat === 'Scanned' ? '请在手机上确认登录。' : '请用米游社 App 扫码。';
      if (status.textContent !== message) status.textContent = message;
      qrPollTimer = setTimeout(pollLogin, 2200);
    }
    qrPollTimer = setTimeout(pollLogin, 2200);
  }

  function openMiyousheQrModal(acct, trigger) {
    activeQrAccount = acct;
    showModal($('v38QrModal'), $('v38QrRefresh'), trigger);
    void startMiyousheQrSession();
  }

  $('v38QrClose').onclick = closeMiyousheQrModal;
  $('v38QrRefresh').onclick = startMiyousheQrSession;
  $('v38QrModal').onclick = e => {
    if (e.target === e.currentTarget) closeMiyousheQrModal();
  };

  let activeImportTarget = null;
  const IMPORT_HINTS = {
    miyoushe: '支持粘贴包含 cookie_token / ltoken / stoken_v2 / mid 的 Cookie 字符串或 JSON（凭证经本机 DPAPI 加密存储）。',
    kurobbs: '支持粘贴库街区 Web 请求头中的 token（JWT）或 localStorage userInfo JSON。',
    skland: '支持粘贴 "cred,token" 或包含 SK_OAUTH_CRED_KEY 与 SK_TOKEN_CACHE_KEY 的 JSON。',
    nte: '支持粘贴塔吉多 Authorization Bearer token 或包含 token / refreshToken 的 JSON。',
  };

  function closeImportCredentialModal() {
    if (!activeImportTarget) return false;
    activeImportTarget = null;
    clearError($('v38ImportInput'));
    $('v38ImportInput').value = '';
    return hideModal($('v38ImportCredModal'));
  }

  function openImportCredentialModal(adapter, acct, trigger) {
    activeImportTarget = { adapter, acct };
    $('v38ImportTitle').textContent = `导入凭证 · ${adapter.nameZh}（${acct.alias}）`;
    $('v38ImportHint').textContent = IMPORT_HINTS[adapter.id] || IMPORT_HINTS.miyoushe;
    showModal($('v38ImportCredModal'), $('v38ImportInput'), trigger);
  }

  $('v38ImportClose')?.addEventListener('click', closeImportCredentialModal);
  $('v38ImportCancel')?.addEventListener('click', closeImportCredentialModal);
  $('v38ImportCredModal')?.addEventListener('click', (e) => {
    if (e.target === $('v38ImportCredModal')) closeImportCredentialModal();
  });
  $('v38ImportConfirm')?.addEventListener('click', async () => {
    const target = activeImportTarget;
    if (!target) return;
    const rawInput = $('v38ImportInput')?.value?.trim() || '';
    if (!rawInput) return fieldError($('v38ImportInput'), '请粘贴登录凭证。');
    const btn = $('v38ImportConfirm');
    btn.disabled = true;
    try {
      const res = await runCommunity('import-credential', {
        accountId: target.acct.accountId,
        adapterId: target.adapter.id,
        rawInput,
      });
      if (res?.ok && target === activeImportTarget) {
        closeImportCredentialModal();
        showToast(res.message || '凭证已加密保存', !res.completed && !res.savedToVault);
      }
    } finally {
      btn.disabled = false;
    }
  });

  // ============================================================
  // Route changes commit synchronously. Motion never owns navigation state.
  // ============================================================
  const lastScroll = new Map();
  let pendingRoute = location.hash.slice(1);

  function openPage(tab) {
    if (typeof tab !== 'string' || !tab) return;
    if (!snap) { pendingRoute = tab; return; }
    const toolPage=tab.startsWith('tool-')?tab.slice(5):'';
    if(toolPage)tab='tools';
    if (tab === 'notes') {
      window.ShoreUX?.closeOverlays?.();
      window.ShoreHaven?.openNotes();
      return;
    }
    if (!Object.hasOwn(ROUTE_META, tab) && !tab.startsWith('journal')) return;
    if (tab === 'games' && window.ShoreArcadeV38?.isOpen()) return;
    if (window.OmniAtlas.has(tab) && !snap.characters?.length) {
      showToast('请先在角色库导入角色。', true);
      return;
    }
    closeMiyousheQrModal();
    closeImportCredentialModal();
    if (picker.open) picker.close();
    if (!panel.hidden) showTools(false);
    if(activeRoute==='tools'&&tab!=='tools')window.EfficiencyTools.leave();
    if (tab !== 'haven') window.ShoreHaven?.leave();
    if (tab !== 'accounts') window.ShoreAccounts?.dismiss();
    if (tab !== 'videos') window.ShoreVideos?.dismiss();
    if (tab.startsWith('journal')) {
      openPage('home');
      const [, action, minutes] = tab.split('-');
      home.book.request(({ focus: 1, history: 2, prefs: 3 })[action] || 0, Number(minutes));
      return;
    }
    home.book.hide();
    home.closeQuickSheet?.();
    window.ShoreRetention?.closeDrawer?.();
    closeRadialCompass();

    const prev = activeRoute;
    if (tab === prev && ((window.OmniAtlas.has(tab) && window.OmniAtlas.page === tab) || !window.OmniAtlas.has(tab))) {
      if(tab==='tools')window.EfficiencyTools.enter(toolPage);
      return;
    }

    const routeIndex = name => ROUTE_ORDER.indexOf(name === 'shelf' ? 'roster' : name);
    const dir = routeIndex(tab) >= routeIndex(prev) ? 1 : -1;
    if (prev === 'shelf' && tab === 'roster') library.returnId = library.selected;
    const prior = $('pages').querySelector('.tab.active');
    const origin = document.activeElement;
    if (prior && !window.OmniAtlas.has(prev)) lastScroll.set(prior.id, prior.scrollTop);
    window.ShoreInk?.clear?.();

    // Atlas-backed tabs (map / shelf / garden / model / archive)
    if (window.OmniAtlas.has(tab)) {
      stopTideCanvasLoop();
      window.OmniAtlas.open(tab, snap, {
        ...api, update, runAction, go: openPage, surface: document.querySelector('.app'),
      });
      // Atlas also emits v37-atlas-page for navigation within its shadow tree.
      finishNavigation(origin);
      return;
    }

    window.OmniAtlas.hide(true);
    const next = $('tab-' + tab);
    if (!next) return;

    syncShellChrome(tab);
    home.render(snap);
    if (tab === 'roster' && snap) { $('rosterSearch').value = library.query; renderRoster(); library.restore(); requestAnimationFrame(() => { moveRosterUnderline(true); syncToFilters(); }); }
    if (tab === 'games') window.GameLibrary?.enter();
    if (tab === 'tools') window.EfficiencyTools.enter(toolPage);
    if (tab === 'accounts') window.ShoreAccounts?.enter();
    if (tab === 'videos') window.ShoreVideos?.enter();
    if (tab === 'haven') window.ShoreHaven?.enter();
    if (tab === 'community') startTideCanvasLoop();
    else stopTideCanvasLoop();
    next.scrollTop = lastScroll.get(next.id) || 0;
    if (tab === 'appearance') {
      next.querySelectorAll('.seg').forEach(seg => moveSegIndicator(seg, true));
      syncChapterIndex();
      syncWeatherPreview();
    }
    K?.enterPage(next, dir);
    finishNavigation(origin);
  }

  // Chromium can blur a hidden control at the next layout, after the route commit.
  // Preserve focus explicitly placed by the destination (e.g. game search).
  function finishNavigation(origin) {
    if (document.activeElement !== origin && document.activeElement !== document.body) return;
    if (railTabs.includes(origin)) {
      const current = nav.querySelector('[aria-selected="true"]');
      if (current) return current.focus({ preventScroll: true });
      focusPage();
    } else if (origin === more || (origin !== document.body && !origin.getClientRects().length)) {
      focusPage();
    }
  }

  function focusPage() {
    const target = window.OmniAtlas.has(activeRoute) ? $('omni-atlas') : $('tab-' + activeRoute);
    target?.focus({ preventScroll: true });
  }

  api.onPage(openPage);
  window.addEventListener('v37-atlas-page', (e) => {
    const tab = e.detail?.tab;
    if (tab && ROUTE_META[tab]) syncShellChrome(tab);
  });

  nav.addEventListener('click', e => {
    const item = e.target.closest('[role="tab"]');
    if (!item) return;
    const route = item.dataset.tab;
    const page = $('tab-' + route);
    if (route === activeRoute && page.classList.contains('scroll')) {
      page.scrollTo({ top: 0, behavior: K?.isReduced() ? 'instant' : 'smooth' });
    } else {
      openPage(route);
    }
  });

  // Wheel scrubbing on Top Horological Sliding-Vernier Dock
  let dockWheelLock = 0;
  nav.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const now = performance.now();
    if (now - dockWheelLock < 140) return;
    dockWheelLock = now;
    const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) > 0 ? 1 : -1;
    const curIdx = Math.max(0, railPages.indexOf(activeRoute==='shelf'?'roster':activeRoute));
    const nextTab = railPages[(curIdx + delta + railPages.length) % railPages.length];
    openPage(nextTab);
  }, { passive: false });

  $('btnNotes').onclick = () => openPage('notes');
  document.querySelectorAll('#shoreMorePanel [data-extra]').forEach(b => b.onclick = () => openPage(b.dataset.extra));
  const more = $('shoreMore');
  const tools = $('shoreTools');
  const panel = $('shoreMorePanel');
  function showTools(open) {
    panel.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
  }
  more.onclick = (e) => {
    showTools(panel.hidden);
    if (!panel.hidden && !e.detail) panel.querySelector('button')?.focus();
  };
  panel.addEventListener('click', (e) => {
    if (!e.target.closest('button')) return;
    more.focus({ preventScroll: true });
    showTools(false);
  }, true);
  document.addEventListener('pointerdown', e => {
    if (!panel.hidden && !tools.contains(e.target)) showTools(false);
  });
  tools.addEventListener('focusout', e => {
    if (!tools.contains(e.relatedTarget)) showTools(false);
  });
  tools.addEventListener('keydown', e => {
    if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (e.key === 'Escape' && !panel.hidden) {
      e.stopPropagation();
      e.preventDefault();
      showTools(false);
      more.focus();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      showTools(true);
      const items = [...panel.querySelectorAll('button')];
      let i = items.indexOf(document.activeElement);
      if (i < 0 && e.key === 'ArrowUp') i = 0;
      items[(i + items.length + (e.key === 'ArrowDown' ? 1 : -1)) % items.length].focus();
    }
  });
  window.addEventListener('pet-page', () => showTools(false));

  // Retention owns drawer focus and dismissal. Mirror visibility for every opener,
  // including the two entries whose menu closes before the drawer receives focus.
  const drawerObserver = new MutationObserver(records => {
    for (const { target } of records) {
      for (const trigger of document.querySelectorAll(`[aria-controls="${target.id}"]`)) {
        trigger.setAttribute('aria-expanded', String(!target.hidden));
      }
    }
  });
  for (const drawer of document.querySelectorAll('.v38-drawer')) {
    drawerObserver.observe(drawer, { attributes: true, attributeFilter: ['hidden'] });
    drawer.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();
    });
  }
  $('todayToggle').onclick = () => {
    const tasks = $('todayTasks');
    tasks.hidden = !tasks.hidden;
    $('todayToggle').setAttribute('aria-expanded', String(!tasks.hidden));
  };

  $('btnQuickTone').addEventListener('click', () => {
    const { theme, tone } = K.getPrefs();
    if (theme === 'paper') {
      // Set the target tone while the paper palette is still in effect.
      if (tone !== 'soft') K.setPref('tone', 'soft');
      K.setPref('theme', 'qinglan');
    } else {
      const order = ['soft', 'bright', 'low'];
      K.setPref('tone', order[(order.indexOf(tone) + 1) % order.length]);
    }
  });
  window.addEventListener('v37-prefs', () => syncPreferences());
  syncPreferences(true);

  // Right-Click 8-Station Radial Jump Compass on empty background
  const compassEl = $('v38RadialCompass');
  const compassRing = $('v38CompassRing');
  function closeRadialCompass() {
    return hideModal(compassEl);
  }
  if (compassRing && !compassRing.querySelector('.v38-compass-btn')) {
    const labels = [
      ['home', '陪伴'],
      ['map', '潮汐群岛'],
      ['roster', '角色库'],
      ['garden', '岛上菜圃'],
      ['community', '社区签到'],
      ['appearance', '外观设置'],
      ['notes', '桌宠便签'],
      ['games','游戏库'],
    ];
    labels.forEach(([tabId, label], idx) => {
      const ang = -Math.PI / 2 + (idx / labels.length) * Math.PI * 2;
      const r = 98;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'v38-compass-btn';
      b.dataset.compassTab = tabId;
      b.textContent = label;
      b.style.left = (118 + Math.cos(ang) * r).toFixed(1) + 'px';
      b.style.top = (118 + Math.sin(ang) * r).toFixed(1) + 'px';
      b.onclick = (ev) => {
        ev.stopPropagation();
        closeRadialCompass();
        openPage(tabId);
      };
      compassRing.append(b);
    });
  }
  compassEl.addEventListener('click', closeRadialCompass);
  compassEl.addEventListener('keydown', e => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!step || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    const items = [...compassRing.querySelectorAll('button')];
    items[(items.indexOf(e.target) + step + items.length) % items.length].focus();
  });
  window.addEventListener('contextmenu', (e) => {
    if (document.documentElement.classList.contains('v38-arcade-open')) return;
    if (document.documentElement.classList.contains('journal-open')) return;
    if (document.querySelector('dialog[open], .v38-modal-backdrop:not([hidden]), #v37-sheet-wrap.open, .app[inert]')) return;
    const el = e.target instanceof Element ? e.target : null;
    if (el?.closest('input, textarea, select, button, a, .comm-card, .note-card, .v38-modal, #v37-cmd-wrap, #v37-sheet-wrap')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    window.ShoreUX?.closeRadial?.();
    if (!compassEl || !compassRing) return;
    const navMatch = lastPrimaryRoute==='shelf'?'roster':lastPrimaryRoute||'home';
    compassRing.querySelectorAll('.v38-compass-btn').forEach((btn) => {
      const current = btn.dataset.compassTab === navMatch;
      btn.classList.toggle('is-active', current);
      if (current) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    const cx = Math.max(148, Math.min(window.innerWidth - 148, e.clientX || window.innerWidth * 0.5));
    const cy = Math.max(148, Math.min(window.innerHeight - 148, e.clientY || window.innerHeight * 0.5));
    compassRing.style.left = cx + 'px';
    compassRing.style.top = cy + 'px';
    showModal(compassEl, compassRing.querySelector('.is-active') || compassRing.querySelector('button'), document.activeElement);
  }, { capture: true });
  $('railMainPet')?.addEventListener('click', () => openPage('home'));
  $('railMainPet')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPage('home'); }
  });

  $('returnPet').onclick = () => openPage($('returnPet').dataset.backTo || lastPrimaryRoute || 'home');
  $('closeBtn').onclick = () => api.close();

  const ghLastKey='black-shores.github.lastCheck';
  const lastCheck=Number(localStorage.getItem(ghLastKey));
  function showCheckTime(time){
    $('ghLast').textContent='上次检查　'+new Date(time).toLocaleString('zh-CN',{hour12:false});
  }
  if(lastCheck>0)showCheckTime(lastCheck);
  for(const button of document.querySelectorAll('#tab-github [data-gh]')){
    button.onclick=async()=>{
      const res=await api.github('open',button.dataset.gh).catch(()=>null);
      if(!res?.ok)showToast('无法打开浏览器，请复制仓库链接。',true);
    };
  }
  $('ghCopy').onclick=async()=>{
    try{
      await navigator.clipboard.writeText('https://github.com/Hyna-hla/black-shores-terminal');
      showToast('已复制仓库链接');
    }catch{showToast('复制失败，请检查剪贴板权限。',true)}
  };
  let transferState = {};
  function showTransfer(value){
    if(!value?.phase)return;
    transferState=value;
    const {phase,version,size,percent}=value;
    const transferring=phase==='downloading';
    const text={
      available: 'Windows x64 · '+Math.ceil(size/1048576)+' MB',
      downloading:'正在下载 v'+version+' · '+percent+'%',
      checking:'正在核对最新安装包…', verifying:'正在校验安装包…',
      ready:'v'+version+' 已通过 SHA-256 校验'+($('ghAuto').checked?'，退出后自动安装':''),
      failed:'下载或校验失败，请检查网络后重试。',
      unavailable:'暂无更新的 Windows x64 安装包。'
    }[phase];
    $('ghTransfer').hidden=!text;
    const progress = $('ghProgressText');
    // Keep the percentage available on the progress bar without reading each tick.
    progress.setAttribute('aria-live', transferring ? 'off' : 'polite');
    if (progress.textContent !== (text || '')) progress.textContent = text || '';
    $('ghProgress').hidden=!transferring;
    $('ghProgress').value=percent||0;
    $('ghDownload').hidden=!['available','failed'].includes(phase);
    $('ghInstall').hidden=phase!=='ready';
    $('ghCancel').hidden=!transferring;
  }
  $('ghAuto').onchange=async()=>{
    await update({autoUpdate:$('ghAuto').checked});
    showTransfer(transferState);
  };
  $('ghDownload').onclick=()=>api.github('download').catch(() => showToast('无法开始下载，请重试。', true));
  $('ghCancel').onclick=()=>api.github('cancel').catch(() => showToast('未能取消下载，请重试。', true));
  $('ghInstall').onclick=()=>api.github('install').catch(() => showToast('未能启动安装，请重试。', true));
  api.onUpdateProgress(showTransfer);
  api.github('update-state').then(showTransfer).catch(()=>{});
  $('ghCheck').onclick=async()=>{
    const btn=$('ghCheck'),go=$('ghGo'),status=$('ghStatus'),info=$('ghInfo'),notes=$('ghNotes');
    if(btn.disabled||!snap)return;
    btn.disabled=true;btn.textContent='正在检查…';
    $('ghResult').dataset.state='loading';
    status.textContent='正在读取 GitHub 发行信息…';
    info.textContent='';go.hidden=notes.hidden=true;
    try{
      const res=await api.github('check').catch(()=>null);
      const time=Date.now();showCheckTime(time);
      try{localStorage.setItem(ghLastKey,String(time))}catch{}
      if(res?.stars!=null)$('ghStars').textContent='　'+res.stars.toLocaleString('zh-CN');
      const fresh=res?.ok&&res.newer;
      if(!['ready','downloading','verifying','checking'].includes(transferState.phase))showTransfer({phase:'idle'});
      $('ghResult').dataset.state=!res?.ok?'offline':fresh?'update':'current';
      go.hidden=false;go.dataset.gh='releases';go.textContent='在 Releases 核对 ↗';
      if(!res?.ok){
        status.textContent=res?.reason==='version'?'暂时无法识别远端版本':'暂时无法连接 GitHub 接口';
        info.textContent=res?.reason==='version'?'请到发行页核对版本号。':'网络可能已断开，或接口请求次数已达上限。稍后可以再试。';
        go.textContent='直接在浏览器打开 Releases 查看 ↗';
      }else if(res.source==='empty'){
        status.textContent='当前版本 v'+snap.version;
        info.textContent='仓库暂未发布正式版本或标签，可到 Releases 核对。';
      }else{
        status.textContent=fresh?'发现新版本 v'+res.remoteVersion:res.remoteVersion===snap.version?'当前已是最新版本':'本机 v'+snap.version+' 高于仓库版本';
        info.textContent=res.source==='tag'?'暂无正式 Release，按最新标签 v'+res.remoteVersion+' 比对。':
          'GitHub 发行版 v'+res.remoteVersion+(res.publishedAt?'　·　发布于 '+new Date(res.publishedAt).toLocaleDateString('zh-CN'):'');
        if(fresh){
          if(snap.current.installed && res.installer && !['ready','downloading','verifying'].includes(transferState.phase))
            showTransfer({phase:'available',version:res.remoteVersion,size:res.size});
          if(!res.installer)info.textContent+=' · 尚无可校验的 Windows 安装包';
          notes.textContent=res.notes||'暂无更新说明，请前往仓库查看详情。';notes.hidden=false;
          go.dataset.gh=res.source==='tag'?'releases':'latest';go.textContent='前往下载最新版 ↗';
        }
      }
    }finally{btn.disabled=false;btn.textContent='立即检查更新'}
  };
  $('findAnything').onclick = () => window.ShoreUX?.openCommandPalette?.();
  for (const btn of $('settingsJumps').querySelectorAll('[data-jump]')) {
    const el = $(btn.dataset.jump);
    btn.onclick = () => {
      if (el === $('openLife')) return el.click();
      const dest = el.getClientRects().length ? el : $('pointerTools');
      const tab = $('tab-appearance');
      const y = dest.getBoundingClientRect().top - tab.getBoundingClientRect().top + tab.scrollTop;
      const top = y - (dest.id === 'pinOptions' ? Math.min(165,tab.clientHeight * .3) : 44);
      tab.scrollTo({top,behavior: K?.isReduced?.() || K?.isOff?.() ? 'instant' : 'smooth'});
      dest.querySelector('button:not([hidden]),input')?.focus({preventScroll:true});
      if (!K?.isReduced?.() && !K?.isOff?.()) dest.animate(
        [{outline:'2px solid transparent'},{outline:'2px solid var(--datum)',offset:.36},{outline:'2px solid transparent'}],
        {duration:1350});
      if (btn.dataset.jump === 'sec-04') syncWeatherPreview();
    };
  }

  // Native dialogs and feature-specific handlers get first refusal.
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat) return;
    if (document.querySelector('dialog[open], #v37-sheet-wrap.open:not([inert])') ||
        $('omni-atlas')?.shadowRoot?.querySelector('dialog[open]')) return;
    if (activeQrAccount || activeImportTarget || !compassEl.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMiyousheQrModal() || closeImportCredentialModal() || closeRadialCompass();
      }
      return;
    }
    if (e.key === 'Escape' && cancelRehearsal()) { e.preventDefault(); return; }
    const key = e.key.toLowerCase();
    const command = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
    const editing = e.composedPath()[0];
    const inField = editing?.isContentEditable || editing?.matches?.('input, textarea, select, [role="textbox"]');
    const overlay = document.querySelector('.app.immersive, .app[inert], .app.v38-drawer-open, #v37-opening') ||
      document.documentElement.matches('.v38-arcade-open, .journal-open');
    if (command && key === 'k' && !overlay) {
      e.preventDefault();
      window.ShoreUX?.toggleCommandPalette?.();
      return;
    }
    if (document.querySelector('#v37-cmd-wrap.open')) return;
    if (command && !overlay) {
      if (key === 'n' || key === 'g' || (key === 'f' && activeRoute === 'games')) {
        e.preventDefault();
        if (key === 'n') openPage('notes');
        else if (activeRoute === 'games') window.GameLibrary?.focusSearch();
        else openPage('games');
        return;
      }
      if (key === 'f' && (activeRoute === 'roster' || activeRoute === 'shelf')) {
        const search = activeRoute === 'roster' ? $('rosterSearch') : $('omni-atlas')?.shadowRoot?.getElementById('findRole');
        if (!search) return;
        e.preventDefault();
        if (activeRoute === 'roster') rosterTab.scrollTop = 0;
        search.focus({ preventScroll: true });
        search.select();
        return;
      }
      if (!inField && (key === 'pageup' || key === 'pagedown')) {
        e.preventDefault();
        const index = Math.max(0, railPages.indexOf(activeRoute));
        const item = railTabs[(index + (key === 'pageup' ? -1 : 1) + railTabs.length) % railTabs.length];
        openPage(item.dataset.tab);
        item.focus({ preventScroll: true });
        return;
      }
    }
    if (e.key === 'Escape' && e.target === $('rosterSearch') && library.query) {
      e.preventDefault();
      $('rosterSearch').value = '';
      $('rosterSearch').dispatchEvent(new Event('input'));
      return;
    }
    if (e.key === 'Escape') {
      if (window.ShoreArcadeV38?.closeOverlay?.()) return;
      if (window.ShoreRetention?.closeDrawer?.()) return;
      if (window.ShoreUX?.closeOverlays?.()) return;
      if (home.closeQuickSheet?.()) return;
      if (home.player.close()) return;
      if (activeRoute === 'games' && window.GameLibrary?.back()) { e.preventDefault(); return; }
      if (activeRoute === 'tools' && window.EfficiencyTools.back()) { e.preventDefault(); return; }
      if (activeRoute === 'archive') {
        openPage('model');
        return;
      }
      if (activeRoute === 'model' && lastPrimaryRoute && lastPrimaryRoute !== activeRoute) {
        openPage(lastPrimaryRoute);
        return;
      }
      if (activeRoute === 'shelf' && library.back()) return;
      if (window.OmniAtlas.hide() && window.OmniAtlas.page) return;
      if (activeRoute !== 'home') {
        openPage('home');
        return;
      }
      api.close();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || inField || overlay || !panel.hidden) return;
    if (/^[0-9]$/.test(e.key)) {
      const targetTab = ROUTE_ORDER[Number(e.key)];
      if (targetTab) {
        e.preventDefault();
        openPage(targetTab);
        if (railPages.includes(targetTab)) $('nav-' + targetTab).focus({ preventScroll: true });
        else focusPage();
      }
      return;
    }
  });

  // Roster search & actions
  const rosterTab = $('tab-roster');
  window.addEventListener('cast-shelf-change', () => { rosterKey = ''; });
  function resetRoster() {
    library.query = $('rosterSearch').value = '';
    library.group = 'all';
    renderRoster(false);
    rosterTab.scrollTop = 0;
  }
  $('locateMain').onclick = () => {
    resetRoster();
    const target = $('charGrid').querySelector('.main-active .shore-preview');
    if (!target) return;
    target.focus({preventScroll:true});
    const row = target.closest('.char-card');
    const box = row.getBoundingClientRect(), port = rosterTab.getBoundingClientRect();
    if (box.bottom > port.bottom - 12) {
      rosterTab.scrollTop += box.top - port.top - Math.max(0, (port.height - box.height) / 2);
    }
  };
  const toFilters = $('backToFilters');
  const syncToFilters = () => { toFilters.hidden = rosterTab.scrollTop < 170; };
  rosterTab.addEventListener('scroll', syncToFilters, {passive:true});
  toFilters.onclick = () => {
    rosterTab.scrollTop = 0;
    $('rosterSearch').focus({preventScroll:true});
  };
  $('rosterFilters').addEventListener('keydown', e => {
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    const list = [...e.currentTarget.querySelectorAll('button')];
    const at = list.indexOf(e.target);
    if (at < 0) return;
    e.stopPropagation();
    e.preventDefault();
    const i = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 :
      (at + (e.key === 'ArrowLeft' ? -1 : 1) + list.length) % list.length;
    list[i].focus();
  });
  $('rosterSearch')?.addEventListener('input', (e) => {
    library.query = String(e.target.value || '');
    rosterKey = '';
    renderRoster(false);
  });
  $('btnImportPack').onclick = () => runAction('import-pack', null, '角色包已导入');
  $('btnOpenWorkshop').onclick = () => runAction('open-workshop', null, '正在打开离线角色工坊…');

  // Community actions
  const picker = $('communityPicker');
  $('closeCommunityPicker').onclick = () => picker.close();
  picker.addEventListener('keydown', e => e.stopPropagation());
  picker.addEventListener('click', e => {
    if (e.target !== picker) return;
    const rect = picker.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) picker.close();
  });
  function chooseCommunity() {
    if (activeRoute !== 'community') openPage('community');
    const list = $('communityChoices');
    list.replaceChildren();
    for (const adapter of snap?.community?.adapters || []) {
      const item = document.createElement('button');
      const name = document.createElement('b');
      const games = document.createElement('small');
      item.type = 'button';
      name.textContent = adapter.nameZh;
      games.textContent = adapter.supportedGames.map(game => GAME_LABELS[game] || game).join(' / ');
      item.append(name, games);
      item.onclick = () => {
        picker.close();
        const target = $('communityGrid').querySelector(`[data-community="${CSS.escape(adapter.id)}"] .comm-add-row input`);
        if (target?.parentElement.hidden) target.closest('.comm-card').querySelector('.account-expand')?.click();
        target?.focus({ preventScroll:true });
        target?.closest('.comm-card')?.scrollIntoView({ block:'center', behavior:K?.isReduced?.() ? 'instant' : 'smooth' });
      };
      list.append(item);
    }
    if (!list.childElementCount) return showToast('暂时没有可添加的社区，请稍后重试。', true);
    if (!picker.open) {
      list.firstElementChild.autofocus = true;
      picker.showModal();
    }
  }
  $('btnRunAllCheckin').onclick = async () => {
    if (!snap?.community?.accounts?.length) return chooseCommunity();
    const btn = $('btnRunAllCheckin');
    btn.classList.add('busy');
    btn.disabled = true;
    try {
      await runCommunity('run-all', null);
    } finally {
      btn.classList.remove('busy');
      btn.disabled = false;
    }
  };
  $('btnRefreshNotes').onclick = async () => {
    const btn = $('btnRefreshNotes');
    btn.classList.add('busy');
    btn.disabled = true;
    try {
      const started = Date.now();
      const response = await runCommunity('refresh-notes', null);
      if (response?.ok) {
        const updated = response.notes?.filter(n => n.source === 'api' && Date.parse(n.fetchedAt) >= started).length || 0;
        if (updated) showToast(`已同步 ${updated} 条便笺`);
        else showToast('没有新的体力数据');
      }
    } finally {
      btn.classList.remove('busy');
      btn.disabled = !snap?.community?.accounts?.length;
    }
  };
  $('btnExportBackup').onclick = async () => {
    const res = await runAction('export-backup', null);
    if (res?.ok && !res.cancelled) showToast(`已导出脱敏备份：${res.filePath}`);
  };
  const DEFAULT_CALIB_MAX = {
    wuwa: 240,
    genshin: 200,
    hsr: 300,
    zzz: 240,
    arknights: 180,
    endfield: 240,
    nte: 240,
  };
  function syncCalibMaxPlaceholder() {
    const maxInput = $('calibMax');
    if (!maxInput) return;
    const def = DEFAULT_CALIB_MAX[$('calibGame')?.value] || 240;
    maxInput.placeholder = `上限 ${def}`;
  }
  $('calibGame')?.addEventListener('change', syncCalibMaxPlaceholder);
  syncCalibMaxPlaceholder();

  const submitCalibNote = async () => {
    const btn = $('btnCalibNote');
    if (btn.disabled) return;
    const current = $('calibValue'), max = $('calibMax');
    if (!current.validity.valid) return fieldError(current, '当前体力请输入 0 至 999 的整数。');
    if (!max.validity.valid) return fieldError(max, '体力上限请输入 1 至 999 的整数，或留空。');
    if (max.value && max.valueAsNumber < current.valueAsNumber) {
      return fieldError(max, '体力上限不能低于当前体力。');
    }
    const payload = { gameId: $('calibGame').value, current: current.valueAsNumber };
    if (max.value) payload.max = max.valueAsNumber;
    btn.disabled = true;
    try {
      const res = await runCommunity('calibrate-note', payload, '已更新本地体力预测');
      if (res?.ok && res.note) {
        $('calibValue').value = '';
        if ($('calibMax')) $('calibMax').value = '';
      }
    } finally { btn.disabled = false }
  };
  $('btnCalibNote').onclick = submitCalibNote;
  $('calibValue').addEventListener('input', () => clearError($('calibMax')));
  for (const inpId of ['calibValue', 'calibMax']) {
    $(inpId)?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        submitCalibNote();
      }
    });
  }

  // Appearance actions — Audio preview
  const samples = [['tap', '轻点'], ['cheek', '戳脸'], ['double', '双击'], ['cuddle', '摸头'], ['snack', '投喂']];
  let previewSource, audition = 0, nextSample = 0;
  function previewLabel() {
    const btn = $('hearSound');
    if (btn?.lastChild) btn.lastChild.textContent = snap?.current.hasTouchSound ? '试听' : '试听 · ' + samples[nextSample][1];
  }
  const filePicker = $('soundFile');
  const audioContext = () => window.ShoreAudio?.getContext();
  function stopPreview() {
    audition++;
    if (previewSource) {
      const { src, gain, end, finish } = previewSource;
      previewSource = null;
      try {
        const t = src.context.currentTime;
        const level = gain.value;
        if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t);
        else gain.cancelScheduledValues(t);
        gain.setValueAtTime(level, t);
        gain.setTargetAtTime(0, t, .02);
        // A short sample may run out before the scheduled stop. Land on zero
        // at either boundary, including a stop in the middle of the attack.
        const until = Math.min(t + .1, end);
        if (until > t) {
          const tail = Math.max(t, until - .01);
          gain.setValueAtTime(level * Math.exp((t - tail) / .02), tail);
          gain.linearRampToValueAtTime(0, until);
        }
        src.stop(t + .1);
      } catch { finish(); }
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
      const ctx = await window.ShoreAudio?.resume();
      if (!ctx || ticket !== audition) return;
      const custom = snap.current.hasTouchSound;
      const bytes = await api.previewSound(custom, samples[nextSample][0]);
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      if (ticket !== audition || window.ShoreAudio.muted) return;
      const src = ctx.createBufferSource(), envelope = ctx.createGain();
      const gain = envelope.gain, t = ctx.currentTime, end = t + decoded.duration;
      src.buffer = decoded;
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(0.88, t + 0.012);
      gain.setValueAtTime(0.88, Math.max(t + .012, end - .02));
      gain.linearRampToValueAtTime(0, end);
      src.connect(envelope).connect(window.ShoreAudio.bus.ui);
      home.player.send('duck');
      src.start(t);
      const endDuck = window.ShoreAudio.begin('ui');
      const finish = src.onended = () => {
        src.onended = null;
        src.disconnect();
        envelope.disconnect();
        endDuck();
        if (previewSource?.src === src) {
          previewSource = null;
          previewLabel();
        }
      };
      previewSource = { src, gain, end, finish };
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

  // The single preference event updates both the toolbar and the settings page.
  const preferenceLabels = {
    theme: '主题', tone: '晴岚亮度', accent: '强调色',
    motion: '界面动效', opening: '开场动画', planet: '场景粒子',
  };
  // The lighthouse is already a full-window overlay. Keeping the current route also
  // keeps the scroll position, focus and any unsaved preferences when the user skips.
  function replayOpening(classic) {
    const play = () => window.ShoreOpening?.replay({ classic });
    // The classic canvas is built synchronously. Start its construction inside
    // a frame so the first animation timestamp excludes that work.
    if (classic) requestAnimationFrame(play);
    else play();
  }
  $('btnReplayOpening')?.addEventListener('click', () => replayOpening(false));
  $('btnClassicOpening')?.addEventListener('click', () => replayOpening(true));
  $('weatherPreview').addEventListener('click', () => replayOpening(false));
  function syncWeatherPreview() {
    const sky = window.ShoreSky;
    if (!sky) return;
    const light = sky.setting('light');
    const weather = sky.setting('weather');
    // Use the same local-time palette weights as the running lighthouse.
    const {dawn, dusk, night} = sky.palette('soft', new Date(), light, weather);
    const weights = {dawn, day: Math.max(0, 1 - dawn - dusk - night), dusk, night};
    const frames = Object.keys(weights).filter(k => weights[k] > .0001);
    const still = $('weatherStill');
    const blend = $('weatherBlend');
    const frame = part => './sky-previews/' + part + '-' + weather + '.jpg';
    if (still.getAttribute('src') !== frame(frames[0])) still.src = frame(frames[0]);
    blend.hidden = frames.length < 2;
    if (!blend.hidden) {
      if (blend.getAttribute('src') !== frame(frames[1])) blend.src = frame(frames[1]);
      blend.style.opacity = String(weights[frames[1]]);
    }
    const label = {auto:'跟随时间',dawn:'凌晨',day:'白天',dusk:'黄昏',night:'午夜',clear:'晴朗',rain:'雨天',snow:'暴雪'};
    const caption = label[light] + ' · ' + label[weather];
    $('weatherCaption').textContent = caption;
    $('weatherPreview').setAttribute('aria-label', '重播开场，' + caption);
  }
  $('sec-04').addEventListener('click', (e) => {
    if (e.target.closest('[data-sky-control] button')) return syncWeatherPreview();
    const button = e.target.closest('.seg button');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    const key = Object.keys(preferenceGroups).find(k => preferenceGroups[k] === button.parentElement.id);
    if (key && K?.setPref(key, button.getAttribute('data-ui-' + key))) {
      showToast(preferenceLabels[key] + ' · ' + button.textContent);
    }
  });

  // Switches
  const roster=[...$('catRoster').querySelectorAll('[data-coat]')];
  for (const [index,b] of roster.entries()) {
    b.style.setProperty('--pet-slot',CursorPostures.slot(b.dataset.coat));
    b.onclick=()=>{if(snap.current.catCoat!==b.dataset.coat)update({catCoat:b.dataset.coat})};
    b.addEventListener('keydown',event=>{
      if(event.ctrlKey||event.altKey||event.metaKey)return;
      const columns=roster.findIndex(item=>item.offsetTop!==roster[0].offsetTop);
      if(columns<1)return;
      const next={ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index-columns,ArrowDown:index+columns,
        Home:0,End:roster.length-1}[event.key];
      if(next==null)return;
      event.preventDefault();
      roster[(next+roster.length)%roster.length].focus();
    });
  }
  for(const b of document.querySelectorAll('#pinOptions [data-pin]')) b.onclick=()=>update({catPins:{...snap.current.catPins,[snap.current.catCoat]:b.dataset.pin}});
  for(const b of document.querySelectorAll('#pinSpot [data-corner]')) b.onclick=()=>update({catCorner:b.dataset.corner});
  $('pinCommit').onclick=()=>{
    const cur=snap.current;
    if(!cur.catPins?.[cur.catCoat])return;
    if(cur.cursorCat)update({catPins:{...cur.catPins,[cur.catCoat]:''}},'已恢复跟随');
    else update({cursorCat:true},'指针伙伴已开启');
  };
  let rehearsal=null,checkingInk=false;
  const inkNames={carry:'装信封',toss:'抛出去',plane:'折飞机'};
  function syncTheatre(cur) {
    const pinned=cur.catPins?.[cur.catCoat]&&cur.cursorCat;
    const busy=cur.inputPaused?'桌宠已暂停':pinned?'固定动作优先':cur.pomodoro?.active||cur.pomodoro?.paused?'专注期间暂停':'';
    const actor=cur.cursorCat?document.querySelector('[data-coat="'+cur.catCoat+'"]')?.textContent:'主宠';
    for(const b of document.querySelectorAll('#showPane [data-ink]')){
      b.setAttribute('aria-pressed',String(b.dataset.ink===cur.typingStyle));
    }
    $('typingRate').value=cur.typingRate;
    $('typingPlace').value=cur.typingPlace;
    if(busy&&rehearsal)cancelRehearsal();
    if(rehearsal||checkingInk)return;
    $('showState').textContent=busy||actor+(cur.typingShow?' · 自动演出':' · 仅试演');
    $('tryShow').disabled=!!busy;
    $('tryShow').textContent='试演一次';
    $('tryShow').removeAttribute('data-running');
  }
  function cancelRehearsal(){
    if(!rehearsal)return false;
    clearInterval(rehearsal);rehearsal=null;syncTheatre(snap.current);return true;
  }
  for(const b of document.querySelectorAll('#showPane [data-ink]')){
    b.onclick=()=>{cancelRehearsal();update({typingStyle:b.dataset.ink})};
  }
  for(const name of ['typingRate','typingPlace'])$(name).onchange=()=>{
    cancelRehearsal();update({[name]:$(name).value});
  };
  $('typingShow').addEventListener('change',cancelRehearsal);
  $('tryShow').onclick=()=>{
    if(cancelRehearsal()||checkingInk)return;
    const button=$('tryShow'),status=$('showState');
    const target=performance.now()+3000;
    button.dataset.running='yes';button.textContent='取消';
    status.textContent='3 秒后取字';
    rehearsal=setInterval(async()=>{
      if(activeRoute!=='appearance'){cancelRehearsal();return}
      const left=Math.ceil((target-performance.now())/1000);
      if(left>0){status.textContent=left+' 秒后取字';return}
      clearInterval(rehearsal);rehearsal=null;checkingInk=true;
      status.textContent='正在找字…';button.disabled=true;button.textContent='取字中';
      try{
        const result=await api.action('cat-show');
        if(result?.ok){
          status.textContent='正在演出 · '+(inkNames[result.style]||'搬字');
          await new Promise(resolve=>setTimeout(resolve,2900));
        }else showToast(result?.error||'附近没有找到清晰的字',true);
      }finally{checkingInk=false;syncTheatre(snap.current)}
    },100);
  };
  $('lucilleLoop').onclick = () => update({lucilleLoop: !snap.current.lucilleLoop});
  $('phoebeSit').onclick = () => update({phoebeSit: !snap.current.phoebeSit});
  for(const b of $('catRight').querySelectorAll('[data-right]')) b.onclick=()=>{
    const cur=snap.current, play=b.dataset.right==='play';
    if(!!cur.catRightPlay?.[cur.catCoat]!==play)
      update({catRightPlay:{...cur.catRightPlay,[cur.catCoat]:play}});
  };
  $('catQuiet').onclick = () => {
    const cur=snap.current;
    update(cur.catCoat==='phoebe' ? {phoebeQuiet:!cur.quiet}
      : {catQuiet:{...cur.catQuiet,[cur.catCoat]:!cur.quiet}});
  };
  $('lucilleNap').onclick = () => update({lucilleNap: !snap.current.lucilleNap});
  for (const [key,action] of [['lucilleDance','dance'],['lucilleLaugh','laugh'],['lucilleHiss','hiss'],['lucilleJump','jump'],['lucilleSleep','nap']]) {
    $(key).onclick = () => snap.current.cursorCat ? runAction('lucille-'+action) : window.previewCompanion('lucille',action);
  }
  for(const b of document.querySelectorAll('#phoebeOptions button[data-phoebe]')) {
    b.onclick=()=>snap.current.cursorCat?runAction('phoebe-'+b.dataset.phoebe):window.previewCompanion('phoebe',b.dataset.phoebe);
  }
  for(const b of document.querySelectorAll('#palOptions [data-act], #catActs [data-act]')){
    const pal=b.closest('[data-pal]')?.dataset.pal, action=b.dataset.act;
    b.onclick=()=>{
      const coat=pal||snap.current.catCoat;
      return snap.current.cursorCat ? runAction('pal-perform',{coat,action}) : window.previewCompanion(coat,action);
    };
  }
  $('yayaLoop').onclick = () => update({ yayaLoop: !snap.current.yayaLoop });
  $('yayaFish').onclick = () => update({ yayaFish: !snap.current.yayaFish });
  for(const [key,action] of [['yayaGoFish','fish'],['yayaJump','jump'],['yayaTea','tea'],['yayaSway','sway'],['yayaCuddle','cuddle']]) {
    $(key).onclick=()=>snap.current.cursorCat?runAction('yaya-'+action):window.previewCompanion('yaya',action);
  }
  for (const b of document.querySelectorAll('#pointerTools [data-cat-size]')) {
    b.onclick = () => update({ catSize: Number(b.dataset.catSize) });
  }
  let clearCountsTimer;
  $('clearInputCounts').onclick = () => {
    if (clearCountsTimer) {
      clearTimeout(clearCountsTimer);
      clearCountsTimer = null;
      $('clearInputCounts').textContent = '清空计数';
      runAction('clear-input-counts', null, '今日和累计计数已清空');
      return;
    }
    $('clearInputCounts').textContent = '清空每日和累计计数？';
    clearCountsTimer = setTimeout(() => {
      $('clearInputCounts').textContent = '清空计数';
      clearCountsTimer = null;
    }, 3500);
  };
  api.onInputCounts(renderCounts);
  for (const id of ['cursorCat', 'inputCounter', 'typingShow', 'followCursor', 'ambientIdle', 'edgeSnap', 'showHudPill', 'lockedClickThrough', 'perchOnActiveWindow', 'buddyEnabled', 'sfxMute', 'autoGhostInGame', 'pauseFullscreen', 'trackAppUsage', 'bridgeEnabled']) {
    $(id).addEventListener('change', () => {
      syncSwitchState($(id));
      update({ [id]: $(id).checked });
    });
  }
  $('uiSounds').addEventListener('change', () => syncSwitchState($('uiSounds')));
  $('buddyChar').addEventListener('change', () => update({ buddyCharacter: $('buddyChar').value }));

  // LLM opt-in
  for (const id of ['llmBase', 'llmModel', 'llmKey', 'llmEnabled']) {
    $(id).addEventListener('input', () => {
      dirtyLlm = true;
      $('llmStatus').textContent = '';
      if (id === 'llmEnabled') syncSwitchState($('llmEnabled'));
    });
  }
  document.querySelectorAll('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      provider = b.dataset.preset;
      clearError($('llmBase'));
      clearError($('llmModel'));
      $('llmStatus').textContent = '';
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
  function checkedLlmConfig() {
    const config = llmCfg();
    if (!/^https:\/\//i.test(config.baseUrl) || !URL.canParse(config.baseUrl)) {
      return fieldError($('llmBase'), '请输入完整的 HTTPS 接口地址。');
    }
    if (!config.model || config.model.length > 200) {
      return fieldError($('llmModel'), '请输入模型名称，最多 200 个字符。');
    }
    if (config.apiKey && !/^[!-~]{1,4096}$/.test(config.apiKey)) {
      return fieldError($('llmKey'), '请检查 API Key 是否含空格或换行。');
    }
    return config;
  }

  $('btnSaveLlm').onclick = async () => {
    const config = checkedLlmConfig();
    if (!config) return;
    const ok = await update({ llmConfig: config });
    if (ok) {
      dirtyLlm = false;
      $('llmStatus').textContent = '已保存';
      $('llmStatus').className = 'status-inline ok';
    }
  };
  $('btnTestLlm').onclick = async () => {
    const config = checkedLlmConfig();
    const status = $('llmStatus');
    if (!config || status.hasAttribute('aria-busy')) return;
    status.textContent = '正在测试连接…';
    status.className = 'status-inline';
    status.setAttribute('aria-busy', 'true');
    const res = await api.testLlm(config).catch(() => null);
    status.removeAttribute('aria-busy');
    if (!status.textContent) return; // The user edited the form during the request.
    status.textContent = res?.ok ? '连接成功' : (res?.error || '连接失败，请检查接口地址后重试。');
    status.className = res?.ok ? 'status-inline ok' : 'status-inline err';
  };

  // System tools
  $('btnPomo25').onclick = () => runAction('start-pomodoro', { minutes: 25 }, '已开启 25 分钟专注');
  $('btnPomo45').onclick = () => runAction('start-pomodoro', { minutes: 45 }, '已开启 45 分钟专注');
  $('btnPomoStop').onclick = () => runAction('start-pomodoro', { minutes: 0 }, '已停止专注');
  $('autostart').onchange = () => {
    syncSwitchState($('autostart'));
    runAction('set-autostart', { enabled: $('autostart').checked }, '开机自启设置已更新');
  };
  $('btnSaveBridge').onclick = () => {
    const port = $('bridgePort');
    if (!port.validity.valid) return fieldError(port, '桥接端口请输入 1 至 65535 的整数。');
    return update({ bridgePort: port.valueAsNumber }, '桥接端口已应用');
  };
  $('bridgePort').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && !e.repeat) {
      e.preventDefault();
      $('btnSaveBridge').click();
    }
  });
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
    if (scrollTop + appTab.clientHeight >= appTab.scrollHeight - 2) currentIdx = secs.length - 1;
    ciBtns.forEach((b, i) => {
      const selected = i === currentIdx;
      b.classList.toggle('on', selected);
      if (selected) b.setAttribute('aria-current','location');
      else b.removeAttribute('aria-current');
    });
    const activeBtn = ciBtns[currentIdx];
    if (activeBtn && ciInd) {
      ciInd.style.transform = `translateY(${activeBtn.offsetTop}px)`;
    }
  }
  appTab?.addEventListener('scroll', syncChapterIndex, { passive: true });
  ciBtns.forEach((b, index) => {
    b.addEventListener('keydown', (e) => {
      const n = ciBtns.length;
      const next = {ArrowUp:(index+n-1)%n, ArrowDown:(index+1)%n, Home:0, End:n-1}[e.key];
      if (next === undefined) return;
      e.preventDefault();
      ciBtns[next].focus({ preventScroll:true });
      ciBtns[next].click();
    });
    b.addEventListener('click', () => {
      const sec = $('sec-' + b.dataset.sec);
      if (sec) sec.scrollIntoView({ behavior: K?.isReduced?.() || K?.isOff?.() ? 'instant' : 'smooth', block: 'start' });
      if (b.dataset.sec === '04') syncWeatherPreview();
    });
  });

  // Initial layout can finish after the rail first measures itself.
  const railObserver = new ResizeObserver(alignRail);
  railObserver.observe(nav);
  document.fonts.ready.then(alignRail);
  // Expose runtime bridge for Command Palette / Radial Menu / Opening
  window.__BS_CONTROL__ = {
    openPage,
    getSnapshot: () => snap,
    portrait: getPortrait,
    setCharacter: (id, name) => update({ character: id }, `主宠已切换 · ${name}`),
    runCheckin: () => $('btnRunAllCheckin')?.click(),
    refreshNotes: () => $('btnRefreshNotes')?.click(),
    startFocus25: () => runAction('start-pomodoro', { minutes: 25 }, '已开启 25 分钟专注'),
    toggleBuddy: () => {
      const next = !snap?.current?.buddyEnabled;
      update({ buddyEnabled: next }, next ? '已召唤桌面副宠搭档' : '已遣散桌面副宠搭档');
    },
    toggleGhost: () => {
      const next = !snap?.current?.lockedClickThrough;
      update({ lockedClickThrough: next }, next ? '已开启桌宠鼠标全穿透' : '已恢复桌宠互动模式');
    },
    exportBackup: () => $('btnExportBackup')?.click(),
    showToast,
  };

  api.onChanged(applySnapshot);
  window.ShoreOpening?.maybePlay?.();
  const ready = new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  Promise.all([api.getSnapshot(), ready]).then(([next]) => {
    window.OmniAtlas.bindEffects($('uiSounds'), !next.current.sfxMute);
    applySnapshot(next);
    window.ShoreLife.watchGarden(() => api.garden('read'));
    syncShellChrome('home');
    if (pendingRoute && pendingRoute !== 'home') openPage(pendingRoute);
  }).catch(() => showToast('控制中心加载失败，请关闭后重新打开。', true));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTideCanvasLoop();
    else if ($('tab-community').classList.contains('active')) startTideCanvasLoop();
  });
  window.addEventListener('resize', () => {
    moveRosterUnderline(true);
    for (const id of ['fpsSeg', 'ttsSeg', 'grooveSeg', 'uiThemeSeg', 'uiToneSeg', 'uiAccentSeg', 'uiMotionSeg', 'uiOpeningSeg', 'uiPlanetSeg']) {
      moveSegIndicator($(id), true);
    }
  });
})();
