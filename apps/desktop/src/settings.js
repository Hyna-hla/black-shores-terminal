'use strict';

(() => {
  const api = window.settingsAPI;
  const $ = (id) => document.getElementById(id);
  let snap = null;
  let activeGameFilter = 'all';
  let provider = 'openai';
  let dirtyLlm = false;
  let toastTimer = 0;

  const TAB_META = {
    home: ['陪伴',''],
    roster: ['全角色库', '选择主宠和搭档，或将角色包拖到桌宠上导入。'],
    community: ['便笺签到', '查看体力恢复进度，管理各社区的账号和签到。'],
    appearance: ['外观与互动', '调整桌宠在屏幕上的大小、动作和声音。'],
  };

  const STATUS_META = {
    SUCCESS: { label: '已完成', cls: 'ok' },
    ALREADY_DONE: { label: '已签到', cls: 'ok' },
    NEEDS_HUMAN_VERIFICATION: { label: '需人工验证', cls: 'warn' },
    NEEDS_LOGIN: { label: '需登录', cls: 'warn' },
    DEGRADED_WEBVIEW: { label: '网页降级', cls: 'warn' },
    FAILED: { label: '失败', cls: 'danger' },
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

  const CHANNEL_LABELS = { official: '官服', bilibili: 'B服', global: '国际服' };
  const GAME_LABELS = {
    wuwa: '鸣潮',
    genshin: '原神',
    hsr: '崩坏：星穹铁道',
    arknights: '明日方舟',
    endfield: '终末地',
    nte: '异环',
  };

  function showToast(message, isError = false) {
    const el = $('toast');
    el.textContent = message;
    el.classList.toggle('err', isError);
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2500);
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
    renderCommunity();
    if (toastMsg) showToast(toastMsg);
    return res;
  }

  const faces = new Map();
  function getPortrait(c) {
    if (!faces.has(c.id) || faces.get(c.id).version !== c.packVersion) {
      faces.set(c.id, {version:c.packVersion, src:api.getPortrait(c.id).catch(()=>null)});
    }
    return faces.get(c.id).src;
  }
  const home = window.createCompanion({api, update, openPage, showToast, getPortrait, runAction});
  let rosterKey;
  function renderRoster() {
    const chars = snap.characters || [];
    const games = snap.games || [];
    const cur = snap.current;
    const key = JSON.stringify([activeGameFilter, cur.character, cur.buddyEnabled, cur.buddyCharacter,
      chars.map(c => [c.id,c.name,c.gameId,c.packVersion])]);
    if (rosterKey === key) return;
    rosterKey = key;
    for (const id of faces.keys()) if (!chars.some(c => c.id === id)) faces.delete(id);
    $('rosterSummary').textContent = `共 ${chars.length} 位角色`;

    const filters = $('rosterFilters');
    filters.textContent = '';
    const counts = { all: chars.length };
    for (const c of chars) counts[c.gameId] = (counts[c.gameId] || 0) + 1;

    const pills = [
      { id: 'all', label: `全部 (${counts.all})`, color: '#7fe3ff' },
      ...games.map((g) => ({ id: g.id, label: `${g.nameZh} (${counts[g.id] || 0})`, color: g.accentColor })),
    ];
    if (counts.custom) pills.push({ id: 'custom', label: `自定义 (${counts.custom})`, color: '#f5b041' });

    for (const pill of pills) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-pill' + (activeGameFilter === pill.id ? ' active' : '');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = pill.color;
      btn.append(dot, document.createTextNode(pill.label));
      btn.setAttribute('aria-pressed', String(activeGameFilter === pill.id));
      btn.addEventListener('click', event => {
        if(activeGameFilter===pill.id)return;
        activeGameFilter = pill.id;
        renderRoster();
        if (!event.detail) filters.querySelector('.active')?.focus({preventScroll:true});
        window.OmniMotion.reveal($('charGrid'));
      });
      filters.appendChild(btn);
    }

    const grid = $('charGrid');
    grid.textContent = '';
    const visible = activeGameFilter === 'all' ? chars : chars.filter((c) => c.gameId === activeGameFilter);
    for (const c of visible) {
      const card = document.createElement('div');
      card.className = 'char-card' + (c.id === cur.character ? ' main-active' : '');

      const top = document.createElement('div');
      top.className = 'char-card-top';
      const title = document.createElement('div');
      title.className = 'char-card-name';
      const portrait = new Image();
      portrait.alt = '';
      portrait.className = 'char-face';
      portrait.decoding = 'async';
      getPortrait(c).then(src => { if(src && portrait.isConnected) portrait.src = src; });
      title.textContent = c.name;
      title.title = c.name;
      const tag = document.createElement('span');
      tag.className = 'char-game-tag';
      tag.textContent = c.gameName || c.gameId;
      top.append(portrait, title, tag);

      const actions = document.createElement('div');
      actions.className = 'char-card-actions';
      const btnMain = document.createElement('button');
      btnMain.className = 'btn sm' + (c.id === cur.character ? ' primary' : '');
      btnMain.textContent = c.id === cur.character ? '当前主宠' : '设为主宠';
      btnMain.onclick = () => update({ character: c.id }, `已切换主宠：${c.name}`);

      const btnBuddy = document.createElement('button');
      btnBuddy.className = 'btn sm';
      btnBuddy.textContent = cur.buddyEnabled && c.id === cur.buddyCharacter ? '当前副宠' : '设为副宠';
      btnBuddy.onclick = () => update({ buddyCharacter: c.id, buddyEnabled: true }, `已召唤副宠：${c.name}`);

      actions.append(btnMain, btnBuddy);
      if (!c.builtin) {
        const btnDel = document.createElement('button');
        btnDel.className = 'btn sm danger';
        btnDel.textContent = '移除';
        btnDel.onclick = () => runAction('remove-pack', { id: c.id }, `已移除 ${c.name}`);
        actions.append(btnDel);
      }

      card.append(top, actions);
      grid.appendChild(card);
    }
  }

  function renderDailyNotes() {
    const comm = snap?.community;
    if (!comm) return;
    const nowMs = Date.now();
    const noteGrid = $('dailyNoteGrid');
    const meter = window.OmniMotion.noteMeters(noteGrid, 'div');
    noteGrid.textContent = '';
    if (!comm.notes.length) {
      const empty = document.createElement('div');
      empty.className = 'hint';
      empty.textContent = '暂无便笺数据。登录账号后点击「刷新便笺」，或在下方手动校准当前体力值进行本地预测。';
      noteGrid.appendChild(empty);
      return;
    }
    for (const note of comm.notes) {
      const proj = projectNoteLocal(note, nowMs);
      const card = document.createElement('div');
      card.className = 'note-card' + (proj.isNearCap ? ' near-cap' : '');

      const head = document.createElement('div');
      head.className = 'row between';
      const titleEl = document.createElement('strong');
      titleEl.textContent = `${GAME_LABELS[note.gameId] || note.gameId} · ${note.stamina.label}`;
      const valEl = document.createElement('span');
      valEl.textContent = `${proj.projectedCurrent}/${note.stamina.max}`;
      head.append(titleEl, valEl);

      const metaRow = document.createElement('div');
      metaRow.className = 'note-chips';
      metaRow.appendChild(makeChip(note.source === 'api' ? '实时接口' : '手动校准', note.source === 'api' ? 'done' : ''));
      if (proj.isFull) metaRow.appendChild(makeChip('已回满', 'warn'));
      else if (proj.isNearCap) metaRow.appendChild(makeChip('≥90% 提醒', 'warn'));

      const bar = meter(note, proj, titleEl.textContent);

      const eta = document.createElement('div');
      eta.className = 'hint';
      if (proj.isFull) {
        eta.textContent = '已回满，记得及时清理哦！';
      } else {
        const hrs = Math.floor(proj.remainingSecToFull / 3600);
        const mins = Math.ceil((proj.remainingSecToFull % 3600) / 60);
        eta.textContent = `预计 ${hrs}h${mins}m 后回满`;
      }

      card.append(head, metaRow, bar, eta);

      if (note.reserve && Number(note.reserve.max) > 0) {
        const resLine = document.createElement('div');
        resLine.className = 'hint';
        resLine.textContent = `${note.reserve.label || '储备'}：${note.reserve.current}/${note.reserve.max}`;
        card.appendChild(resLine);
      }

      const capsules = document.createElement('div');
      capsules.className = 'note-chips';
      if (note.dailies && Number(note.dailies.max) > 0) {
        const done = Boolean(note.dailies.claimed) || Number(note.dailies.current) >= Number(note.dailies.max);
        capsules.appendChild(
          makeChip(`${note.dailies.label || '日常'} ${note.dailies.current}/${note.dailies.max}${done ? ' ✓' : ''}`, done ? 'done' : ''),
        );
      }
      if (note.weeklyBosses && Number(note.weeklyBosses.max) > 0) {
        capsules.appendChild(
          makeChip(`${note.weeklyBosses.label || '周本'} 剩 ${note.weeklyBosses.remaining}/${note.weeklyBosses.max}`, Number(note.weeklyBosses.remaining) === 0 ? 'done' : ''),
        );
      }
      if (Array.isArray(note.extras)) {
        for (const ex of note.extras) {
          if (!ex?.label) continue;
          const cls = ex.status === 'done' ? 'done' : ex.status === 'warn' ? 'warn' : '';
          capsules.appendChild(makeChip(`${ex.label}: ${ex.valueText || ''}`, cls));
        }
      }
      if (capsules.childElementCount > 0) card.appendChild(capsules);

      noteGrid.appendChild(card);
    }
  }

  function renderCommunity() {
    const comm = snap?.community;
    if (!comm) return;

    renderDailyNotes();

    const commGrid = $('communityGrid');
    commGrid.textContent = '';
    for (const adapter of comm.adapters) {
      const card = document.createElement('div');
      card.className = 'comm-card';
      const head = document.createElement('div');
      head.className = 'row between';
      const nameWrap = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = adapter.nameZh;
      const sub = document.createElement('div');
      sub.className = 'hint';
      sub.textContent = adapter.supportedGames.map((g) => GAME_LABELS[g] || g).join(' / ');
      nameWrap.append(strong, sub);

      const accounts = comm.accounts.filter((a) => a.adapterId === adapter.id);
      const badgeWrap = document.createElement('div');
      badgeWrap.className = 'row';
      badgeWrap.style.gap = '6px';
      const modeBadge = document.createElement('span');
      modeBadge.className = 'badge' + (adapter.mode === 'webview-only' ? ' warn' : '');
      modeBadge.textContent = adapter.mode === 'webview-only' ? '网页降级' : 'API + 网页';
      const countBadge = document.createElement('span');
      countBadge.className = 'badge';
      countBadge.textContent = `${accounts.length} 账号`;
      badgeWrap.append(modeBadge, countBadge);
      head.append(nameWrap, badgeWrap);
      card.appendChild(head);

      for (const acct of accounts) {
        const row = document.createElement('div');
        row.className = 'acct-row';
        const top = document.createElement('div');
        top.className = 'row between wrap';
        const label = document.createElement('span');
        label.textContent = `${acct.alias} · ${CHANNEL_LABELS[acct.channel] || acct.channel}`;

        const badges = document.createElement('div');
        badges.className = 'row';
        badges.style.gap = '5px';
        const authBadge = document.createElement('span');
        const saved = acct.hasCredential && acct.lastStatus !== 'NEEDS_LOGIN';
        authBadge.className = 'badge ' + (saved ? 'ok' : 'warn');
        authBadge.textContent = saved ? '已保存登录信息' : '未登录';
        if (saved && acct.adapterId === 'skland') {
          authBadge.textContent = ({ verified: '登录已确认', unbound: '未绑定角色' })[acct.loginState] || '签到授权待确认';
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
        actions.className = 'row wrap';
        actions.style.gap = '6px';
        const btnAuth = document.createElement('button');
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
        btnRun.className = 'btn sm primary';
        btnRun.textContent = '立即签到';
        btnRun.onclick = async () => {
          btnRun.disabled = true;
          try {
            const res = await runCommunity('run-account', { accountId: acct.accountId });
            if (!res?.ok) return;
            const status = STATUS_META[res.result.status];
            const label = res.result.gameCheckin?.reason === 'NO_BOUND_ROLE' ? '未找到绑定角色' : status?.label;
            showToast(`${acct.alias} · ${label || '签到失败'}`, status?.cls !== 'ok');
          } finally { btnRun.disabled = false; }
        };

        actions.append(btnAuth, btnRun);
        if (acct.hasCredential && acct.adapterId === 'skland') {
          const check = document.createElement('button');
          check.className = 'btn sm';
          check.textContent = '检查登录';
          check.onclick = async () => {
            check.disabled = true;
            try {
              const res = await runCommunity('confirm-login', { accountId: acct.accountId });
              if (res?.ok) showToast(res.message, !res.completed);
            } finally { check.disabled = false; }
          };
          actions.insertBefore(check, btnRun);
        }
        if (acct.lastStatus === 'NEEDS_HUMAN_VERIFICATION') {
          const btnVerify = document.createElement('button');
          btnVerify.className = 'btn sm verify';
          btnVerify.textContent = '点击手动验证';
          btnVerify.onclick = () => runCommunity('resume-after-human-verify', { accountId: acct.accountId }, '已尝试恢复验证后签到');
          actions.appendChild(btnVerify);
        }
        const del = document.createElement('button');
        del.className = 'btn sm danger';
        del.textContent = '删除';
        del.onclick = () => runCommunity('remove-account', { accountId: acct.accountId }, '已移除账号');
        actions.appendChild(del);

        const toggles = document.createElement('div');
        toggles.className = 'row wrap';
        const makeToggle = (text, checked, onChange) => {
          const lb = document.createElement('label');
          lb.className = 'hint';
          lb.style.display = 'inline-flex';
          lb.style.alignItems = 'center';
          lb.style.gap = '4px';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = Boolean(checked);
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
        card.appendChild(row);
      }

      const addRow = document.createElement('div');
      addRow.className = 'row wrap';
      const aliasInput = document.createElement('input');
      aliasInput.type = 'text';
      aliasInput.className = 'inline-input grow';
      aliasInput.placeholder = '账号备注（如 官服主号）';
      const chSel = document.createElement('select');
      chSel.className = 'inline-select';
      for (const ch of comm.channels) {
        const opt = document.createElement('option');
        opt.value = ch;
        opt.textContent = CHANNEL_LABELS[ch] || ch;
        chSel.appendChild(opt);
      }
      const addBtn = document.createElement('button');
      addBtn.className = 'btn sm primary';
      addBtn.textContent = '+ 添加账号';
      addBtn.onclick = () =>
        runCommunity('add-account', {
          adapterId: adapter.id,
          alias: aliasInput.value.trim() || `${adapter.nameZh}账号`,
          channel: chSel.value,
        }, `已添加到 ${adapter.nameZh}`);
      addRow.append(aliasInput, chSel, addBtn);
      card.appendChild(addRow);
      commGrid.appendChild(card);
    }

    $('communityLog').textContent = comm.lastLog?.length ? comm.lastLog.join('\n') : '暂无执行记录';
  }

  function renderAppearance() {
    const cur = snap.current;
    if (!$('sizeRange').matches(':active')) {
      $('sizeRange').value = String(cur.size);
      paintSize();
    }
    document.querySelectorAll('.size-chip').forEach((b) => b.classList.toggle('active', Number(b.dataset.size) === cur.size));
    $('fpsSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.fps) === cur.maxFps));
    $('followCursor').checked = Boolean(cur.followCursor);
    $('ambientIdle').checked = Boolean(cur.ambientIdle);
    $('edgeSnap').checked = Boolean(cur.edgeSnap);
    $('showHudPill').checked = Boolean(cur.showHudPill);
    $('autoRunCommunityOnStart').checked = Boolean(cur.autoRunCommunityOnStart);
    $('lockedClickThrough').checked = Boolean(cur.lockedClickThrough);
    $('perchOnActiveWindow').checked = Boolean(cur.perchOnActiveWindow);
    $('perchRow').classList.toggle('hidden', !snap.capabilities.perch);
    $('buddyEnabled').checked = Boolean(cur.buddyEnabled);
    $('sfxMute').checked = Boolean(cur.sfxMute);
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
        buddySel.appendChild(opt);
      }
    }
    buddySel.value = cur.buddyCharacter;

    const llm = cur.llmConfig;
    if (!dirtyLlm) {
      provider = llm.provider;
      $('llmEnabled').checked = Boolean(llm.enabled);
      $('llmBase').value = llm.baseUrl;
      $('llmModel').value = llm.model;
    }
    document.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('active', b.dataset.preset === provider));

    $('autoGhostInGame').checked = Boolean(cur.autoGhostInGame);
    $('autoGhostRow').classList.toggle('hidden', !snap.capabilities.windows);
    $('autostart').checked = Boolean(cur.autostart);
    $('autostartRow').classList.toggle('hidden', !snap.capabilities.autostart);
    $('bridgeEnabled').checked = Boolean(cur.bridgeEnabled);
    if (document.activeElement !== $('bridgePort')) $('bridgePort').value = String(cur.bridgePort);
    $('btnPortable').disabled = Boolean(snap.isPortable);
    $('btnPortable').textContent = snap.isPortable ? '已启用便携模式' : '切换为便携模式';
    $('pomoStatus').textContent = home.book.link.value?.timer?.left ? '暂停中' : cur.pomodoro?.active ? `进行中 · 剩余 ${cur.pomodoro.text}` : '未开始';
    $('aboutVersion').textContent = `v${snap.version}`;
    $('aboutStorage').textContent = snap.storagePath;
    $('versionText').textContent = `v${snap.version}`;
    $('portableBadge').textContent = snap.isPortable ? '便携模式' : '本地运行';
    $('portableBadge').classList.toggle('warn', Boolean(snap.isPortable));
  }

  function renderAll() {
    if (!snap) return;
    window.OmniAtlas.refresh(snap);
    home.render(snap);
    if ($('tab-roster').classList.contains('active')) renderRoster();
    renderCommunity();
    renderAppearance();
  }

  function openPage(tab) {
    if(tab?.startsWith('journal')){
      openPage('home');
      const [,action,minutes]=tab.split('-');
      home.book.request(({focus:1,history:2,prefs:3})[action]||0,Number(minutes));
      return;
    }
    home.book.hide();
    if (window.OmniAtlas.has(tab)) {
      if (snap) window.OmniAtlas.open(tab, snap, {
        ...api, update, runAction, go: openPage, surface:document.querySelector('.app'),
      });
    } else {
      window.OmniAtlas.hide();
      document.querySelector(`.nav-item[data-tab="${tab}"]`)?.click();
    }
  }
  api.onPage(openPage);

  const content = document.querySelector('.content');
  const stopScroll = window.OmniMotion.wheelScroll(content);
  const lastScroll = new Map();
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.addEventListener('click', () => {
      const tab = item.dataset.tab;
      if (window.OmniAtlas.has(tab)) return openPage(tab);
      const prior = document.querySelector('.tab.active');
      if (prior?.id === 'tab-' + tab) return;
      window.ShoreInk.clear();
      stopScroll();
      if (prior) lastScroll.set(prior.id, content.scrollTop);
      document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n === item));
      document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${tab}`));
      document.querySelector('.app').dataset.active = tab;
      home.render(snap);
      if (tab === 'roster' && snap) renderRoster();
      const [title, desc] = TAB_META[tab] || ['', ''];
      $('pageTitle').textContent = title;
      $('pageDesc').textContent = desc;
      const section = $('tab-' + tab);
      content.scrollTop = lastScroll.get(section.id) || 0;
      window.OmniMotion.reveal(section, prior?.compareDocumentPosition(section) & 2 ? -1 : 1);
    });
  });

  $('returnPet').onclick = () => openPage('home');
  $('closeBtn').onclick = () => api.close();
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !home.player.close() && !window.OmniAtlas.hide()) api.close();
  });

  // Roster actions
  $('btnImportPack').onclick = () => runAction('import-pack', null, '角色包已导入');
  $('btnOpenWorkshop').onclick = () => runAction('open-workshop', null, '正在打开离线角色工坊…');

  // Community actions
  $('btnRunAllCheckin').onclick = () => runCommunity('run-all', null, '已执行四社区签到与便笺刷新');
  $('btnRefreshNotes').onclick = () => runCommunity('refresh-notes', null, '已刷新全部实时便笺');
  $('autoRunCommunityOnStart').addEventListener('change', () => update({ autoRunCommunityOnStart: $('autoRunCommunityOnStart').checked }));
  $('btnExportBackup').onclick = async () => {
    const res = await runAction('export-backup', null);
    if (res?.ok && !res.cancelled) showToast(`已导出脱敏备份：${res.filePath}`);
  };
  $('btnCalibNote').onclick = () => {
    const val = Number($('calibValue').value);
    if (!Number.isFinite(val) || val < 0) return showToast('请输入有效体力数值', true);
    runCommunity('calibrate-note', { gameId: $('calibGame').value, current: val }, '已更新便笺本地预测');
  };

  // Appearance actions
  const samples = [['tap','轻点'], ['cheek','戳脸'], ['double','双击'], ['cuddle','摸头'], ['snack','投喂']];
  let previewCtx, previewSource, audition = 0, nextSample = 0;
  function previewLabel() {
    $('hearSound').lastChild.textContent = snap?.current.hasTouchSound ? '试听' : '试听 · ' + samples[nextSample][1];
  }
  const filePicker = $('soundFile');
  const audioContext = () => previewCtx ??= new AudioContext();
  function stopPreview() {
    audition++;
    if (previewSource) { try { previewSource.stop(); } catch {} previewSource = null; }
    previewLabel();
  }
  $('chooseSound').onclick = () => filePicker.click();
  filePicker.onchange = async () => {
    const file = filePicker.files?.[0];
    filePicker.value = '';
    if (!file) return;
    if (!/\.(wav|mp3|ogg)$/i.test(file.name) || file.size > 2*1024*1024 || !file.size) {
      return showToast('请选择 2 MB 以内的 WAV、MP3 或 OGG 文件',true);
    }
    stopPreview();
    $('chooseSound').disabled = $('resetSound').disabled = true;
    try {
      const bytes = await file.arrayBuffer();
      const decoded = await audioContext().decodeAudioData(bytes.slice(0));
      if (decoded.duration < .05 || decoded.duration > 6) return showToast('叫声长度应为 0.05 至 6 秒',true);
      if (!await api.setTouchSound(new Uint8Array(bytes))) throw Error();
      showToast('双宠叫声已更换，时长 ' + decoded.duration.toFixed(2) + ' 秒');
    } catch { showToast('无法读取或保存音频，原叫声已保留',true); }
    finally { $('chooseSound').disabled = $('resetSound').disabled = false; }
  };
  $('hearSound').onclick = async () => {
    if (previewSource) return stopPreview();
    const ticket = ++audition;
    try {
      const ctx = audioContext();
      await ctx.resume();
      const custom = snap.current.hasTouchSound;
      const bytes = await api.previewSound(custom, samples[nextSample][0]);
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
      if (ticket !== audition) return;
      const src = previewSource = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer=decoded;
      gain.gain.value=.88;
      src.connect(gain).connect(ctx.destination);
      src.onended=()=>{ if(src===previewSource)stopPreview(); };
      home.player.send('duck');
      src.start();
      if (!custom) nextSample = (nextSample + 1) % samples.length;
      $('hearSound').lastChild.textContent='停止';
    } catch { if(ticket===audition){stopPreview();showToast('试听失败，请检查音频文件',true);} }
  };
  $('resetSound').onclick = async () => {
    stopPreview();
    try {
      if(!await api.setTouchSound(null))throw Error();
      showToast('已恢复内置叫声');
    } catch { showToast('无法恢复，请检查存档目录',true); }
  };
  window.addEventListener('pagehide',stopPreview);
  function paintSize() {
    const range=$('sizeRange');
    range.style.setProperty('--fill', 100*(range.value-range.min)/(range.max-range.min)+'%');
    $('sizeValue').textContent = range.value + ' px';
  }
  $('sizeRange').addEventListener('input',paintSize);
  $('sizeRange').addEventListener('change', () => update({ size: Number($('sizeRange').value) }));
  document.querySelectorAll('.size-chip').forEach((b) => b.addEventListener('click', () => update({ size: Number(b.dataset.size) })));
  $('fpsSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-fps]');
    if (b) update({ maxFps: Number(b.dataset.fps) });
  });
  for (const id of ['followCursor', 'ambientIdle', 'edgeSnap', 'showHudPill', 'lockedClickThrough', 'perchOnActiveWindow', 'buddyEnabled', 'sfxMute', 'autoGhostInGame', 'bridgeEnabled']) {
    $(id).addEventListener('change', () => update({ [id]: $(id).checked }));
  }
  $('buddyChar').addEventListener('change', () => update({ buddyCharacter: $('buddyChar').value }));
  $('ttsSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tts]');
    if (b) update({ ttsMode: b.dataset.tts }, '语音模式已更新');
  });
  $('grooveSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-groove]');
    if (b) update({ grooveBpm: Number(b.dataset.groove) }, '节拍律动已更新');
  });

  // LLM opt-in
  for (const id of ['llmBase', 'llmModel', 'llmKey', 'llmEnabled']) {
    $(id).addEventListener('input', () => { dirtyLlm = true; });
  }
  document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    provider = b.dataset.preset;
    const p = snap.current.presets[provider];
    $('llmBase').value = p.baseUrl;
    $('llmModel').value = p.model;
    dirtyLlm = true;
    renderAppearance();
  }));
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
      $('llmStatus').className = 'status ok';
    }
  };
  $('btnTestLlm').onclick = async () => {
    $('llmStatus').textContent = '测试中…';
    const res = await api.testLlm(llmCfg());
    $('llmStatus').textContent = res?.ok ? '连接成功' : (res?.error || '连接失败');
    $('llmStatus').className = res?.ok ? 'status ok' : 'status err';
  };

  // Collapsible tools
  $('btnPomo25').onclick = () => runAction('start-pomodoro', { minutes: 25 }, '已开启 25 分钟专注');
  $('btnPomo45').onclick = () => runAction('start-pomodoro', { minutes: 45 }, '已开启 45 分钟专注');
  $('btnPomoStop').onclick = () => runAction('start-pomodoro', { minutes: 0 }, '已停止专注');
  $('autostart').onchange = () => runAction('set-autostart', { enabled: $('autostart').checked }, '开机自启设置已更新');
  $('btnSaveBridge').onclick = () => update({ bridgePort: Number($('bridgePort').value) }, '桥接端口已应用');
  $('btnReloadPet').onclick = () => runAction('reload-pet', null, '已重新加载桌宠');
  $('btnResetPos').onclick = () => runAction('reset-position', null, '已重置位置');
  $('btnOpenPacks').onclick = () => runAction('open-packs', null);
  $('btnPortable').onclick = () => runAction('portable', null, '已切换便携模式');
  $('btnResetAll').onclick = () => runAction('reset-all', null, '已恢复默认设置');

  api.onChanged(applySnapshot);
  api.getSnapshot().then(next => {
    window.OmniAtlas.bindEffects($('uiSounds'), !next.current.sfxMute);
    applySnapshot(next);
    const tab = location.hash.slice(1);
    if (tab) openPage(tab);
  }).catch((err) => showToast(String(err), true));
  setInterval(renderDailyNotes, 30000);
})();
