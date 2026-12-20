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
    roster: ['全角色库（不分家）', '统一展示全部 23 位跨游戏内置角色与自定义 .json 角色包，一键切换主宠 / 副宠。'],
    community: ['实时便笺与多社区签到中心', '手动校准实时恢复推演 + 五大社区多账号签到管理（Phase 1 离线安全降级）。'],
    appearance: ['外观与互动', '尺寸、帧率、四边探头、双宠搭档、可选 AI 对话及日常小工具。'],
  };

  const CHANNEL_LABELS = { official: '官服', bilibili: 'B服', global: '国际服' };
  const GAME_LABELS = {
    wuwa: '鸣潮',
    genshin: '原神',
    hsr: '崩坏：星穹铁道',
    arknights: '明日方舟',
    endfield: '终末地',
    nte: '异环',
    'silver-palace': '白银之城',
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

  function renderRoster() {
    const chars = snap.characters || [];
    const games = snap.games || [];
    const cur = snap.current;
    $('rosterSummary').textContent = `全角色库 · 共 ${chars.length} 位角色`;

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
      btn.addEventListener('click', () => { activeGameFilter = pill.id; renderRoster(); });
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
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = c.accentColor || '#7fe3ff';
      title.append(dot, document.createTextNode(c.name));
      const tag = document.createElement('span');
      tag.className = 'char-game-tag';
      tag.textContent = c.gameName || c.gameId;
      top.append(title, tag);

      const actions = document.createElement('div');
      actions.className = 'char-card-actions';
      const btnMain = document.createElement('button');
      btnMain.className = 'btn sm' + (c.id === cur.character ? ' primary' : '');
      btnMain.textContent = c.id === cur.character ? '当前主宠' : '设为桌宠';
      btnMain.onclick = () => update({ character: c.id }, `已切换主宠：${c.name}`);

      const btnBuddy = document.createElement('button');
      btnBuddy.className = 'btn sm';
      btnBuddy.textContent = c.id === cur.buddyCharacter ? '当前副宠' : '设为副宠';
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

  function renderCommunity() {
    const comm = snap?.community;
    if (!comm) return;

    const noteGrid = $('dailyNoteGrid');
    noteGrid.textContent = '';
    if (!comm.notes.length) {
      const empty = document.createElement('div');
      empty.className = 'hint';
      empty.textContent = '暂无已校准便笺。可在下方选择游戏并填入当前体力值进行本地恢复预测。';
      noteGrid.appendChild(empty);
    } else {
      for (const note of comm.notes) {
        const card = document.createElement('div');
        card.className = 'note-card';
        const head = document.createElement('div');
        head.className = 'row between';
        const titleEl = document.createElement('strong');
        titleEl.textContent = `${GAME_LABELS[note.gameId] || note.gameId} · ${note.stamina.label}`;
        const valEl = document.createElement('span');
        valEl.textContent = `${note.projectedCurrent}/${note.stamina.max}`;
        head.append(titleEl, valEl);
        const bar = document.createElement('div');
        bar.className = 'note-bar';
        const fill = document.createElement('div');
        const pct = Math.min(100, Math.round((note.projectedCurrent / Math.max(1, note.stamina.max)) * 100));
        fill.className = 'note-fill' + (note.isNearCap ? ' near' : '');
        fill.style.width = `${pct}%`;
        bar.appendChild(fill);
        const eta = document.createElement('div');
        eta.className = 'hint';
        if (note.isFull) {
          eta.textContent = '已回满，记得及时清理哦！';
        } else {
          const hrs = Math.floor(note.remainingSecToFull / 3600);
          const mins = Math.ceil((note.remainingSecToFull % 3600) / 60);
          eta.textContent = `预计 ${hrs}h${mins}m 后回满`;
        }
        card.append(head, bar, eta);
        noteGrid.appendChild(card);
      }
    }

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
      const countBadge = document.createElement('span');
      countBadge.className = 'badge';
      countBadge.textContent = `${accounts.length} 账号`;
      head.append(nameWrap, countBadge);
      card.appendChild(head);

      for (const acct of accounts) {
        const row = document.createElement('div');
        row.className = 'acct-row';
        const top = document.createElement('div');
        top.className = 'row between';
        const label = document.createElement('span');
        label.textContent = `${acct.alias} · ${CHANNEL_LABELS[acct.channel] || acct.channel}`;
        const del = document.createElement('button');
        del.className = 'btn sm danger';
        del.textContent = '删除';
        del.onclick = () => runCommunity('remove-account', { accountId: acct.accountId }, '已移除账号');
        top.append(label, del);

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
        const statusLine = document.createElement('div');
        statusLine.className = 'hint';
        statusLine.textContent = acct.lastStatus === 'DEGRADED_WEBVIEW'
          ? '状态：Phase 1 离线降级就绪'
          : `状态：${acct.lastStatus || '待执行'}`;
        row.append(top, toggles, statusLine);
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
    $('sizeRange').value = String(cur.size);
    $('sizeValue').textContent = `${cur.size} px`;
    document.querySelectorAll('.size-chip').forEach((b) => b.classList.toggle('active', Number(b.dataset.size) === cur.size));
    $('fpsSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.fps) === cur.maxFps));
    $('followCursor').checked = Boolean(cur.followCursor);
    $('ambientIdle').checked = Boolean(cur.ambientIdle);
    $('edgeSnap').checked = Boolean(cur.edgeSnap);
    $('showHudPill').checked = Boolean(cur.showHudPill);
    $('lockedClickThrough').checked = Boolean(cur.lockedClickThrough);
    $('perchOnActiveWindow').checked = Boolean(cur.perchOnActiveWindow);
    $('perchRow').classList.toggle('hidden', !snap.capabilities.perch);
    $('buddyEnabled').checked = Boolean(cur.buddyEnabled);
    $('sfxMute').checked = Boolean(cur.sfxMute);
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
    $('pomoStatus').textContent = cur.pomodoro?.active ? `进行中 · 剩余 ${cur.pomodoro.text}` : '未开始';
    $('aboutVersion').textContent = `v${snap.version}`;
    $('aboutStorage').textContent = snap.storagePath;
    $('versionText').textContent = `v${snap.version}`;
    $('portableBadge').textContent = snap.isPortable ? '便携模式' : '本地运行';
    $('portableBadge').classList.toggle('warn', Boolean(snap.isPortable));
  }

  function renderAll() {
    if (!snap) return;
    renderRoster();
    renderCommunity();
    renderAppearance();
  }

  // Tabs
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.addEventListener('click', () => {
      const tab = item.dataset.tab;
      document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n === item));
      document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${tab}`));
      const [title, desc] = TAB_META[tab] || ['', ''];
      $('pageTitle').textContent = title;
      $('pageDesc').textContent = desc;
    });
  });

  $('closeBtn').onclick = () => api.close();
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.close(); });

  // Roster actions
  $('btnImportPack').onclick = () => runAction('import-pack', null, '角色包已导入');
  $('btnOpenWorkshop').onclick = () => runAction('open-workshop', null, '正在打开离线角色工坊…');

  // Community actions
  $('btnRunAllCheckin').onclick = () => runCommunity('run-all', null, '已执行安全签到巡检（Phase 1 离线降级）');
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
  $('sizeRange').addEventListener('input', () => { $('sizeValue').textContent = `${$('sizeRange').value} px`; });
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
  api.getSnapshot().then(applySnapshot).catch((err) => showToast(String(err), true));
})();
