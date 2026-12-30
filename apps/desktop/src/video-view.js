'use strict';
(() => {
  const $ = (id) => document.getElementById('vd-' + id);
  const page = document.getElementById('tab-videos');
  const api = window.settingsAPI;
  if (!page || !api?.video) return;

  const dialog = $('settings');
  const shapes = {
    download: 'M12 3V15M7 10L12 15L17 10M4 19H20',
    link: 'M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11 4.93M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07L13 19.07',
    paste: 'M9 3H15V6H9ZM6 5H5a2 2 0 0 0-2 2V20a2 2 0 0 0 2 2H19a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H18',
    folder: 'M2 6H10L12 8H22V20H2ZM2 11H22',
    play: 'M6 4V20L20 12Z',
    reload: 'M20 11a8 8 0 0 0-14-4L3 10M3 4V10H9M4 13a8 8 0 0 0 14 4L21 14M21 20V14H15',
    close: 'M6 6L18 18M18 6L6 18',
    trash: 'M4 7H20M9 7V4H15V7M6 7L7 20H17L18 7',
    tune: 'M3 7H7M11 7H21M3 17H13M17 17H21M11 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0M17 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8ZM4 21v-1a6 6 0 0 1 16 0v1',
    shield: 'M12 2L20 6V12C20 17 16.5 20.5 12 22C7.5 20.5 4 17 4 12V6Z',
    video: 'M3 6H16V18H3ZM16 10L21 7V17L16 14Z',
  };

  const el = (tag, cls = '', text = '') => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', shapes[name] || shapes.download);
    svg.append(path);
    return svg;
  }

  page.querySelectorAll('[data-vd-icon]').forEach((node) => node.replaceWith(icon(node.dataset.vdIcon)));

  function btn(op, label, cls = '', glyph = '', dataset = {}) {
    const b = el('button', 'vd-btn ' + cls, label);
    b.type = 'button';
    b.dataset.op = op;
    for (const [k, v] of Object.entries(dataset)) {
      if (v !== undefined && v !== null) b.dataset[k] = String(v);
    }
    if (glyph) b.prepend(icon(glyph));
    return b;
  }

  function formatDuration(sec) {
    const total = Math.max(0, Math.floor(Number(sec) || 0));
    if (!total) return '';
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (v) => String(v).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function formatSize(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.round(n / 1024)} KB`;
  }

  function formatTime(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function actionMeta(action) {
    switch (action) {
      case 'login-bilibili': return { op: 'auth-bili', label: '去登录 B站' };
      case 'login-douyin': return { op: 'auth-douyin', label: '打开抖音窗口刷新验证' };
      case 'install-ytdlp':
      case 'install-ffmpeg': return { op: 'install-runtime', label: '一键准备内核' };
      case 'update-ytdlp': return { op: 'update-runtime', label: '更新 yt-dlp 内核' };
      default: return null;
    }
  }

  let snap = null;
  let parsing = false;
  let parsedItem = null;
  let parseError = null;
  let inlineEnqueueErr = null;
  let selectedQualityId = 'best';
  let selectedEpisodeIndex = 1;
  let noticeTimer = 0;
  let noticeText = '';
  let noticeIsError = false;
  let lastParsedRaw = '';
  let lastPreviewKey = '';

  const isActive = () => document.querySelector('.app')?.dataset.active === 'videos';

  function showNotice(msg, isErr = false) {
    clearTimeout(noticeTimer);
    noticeText = msg || '';
    noticeIsError = Boolean(isErr);
    renderNotice();
    if (noticeText && !isErr) {
      noticeTimer = setTimeout(() => {
        noticeText = '';
        renderNotice();
      }, 5200);
    }
  }

  function renderNotice() {
    const box = $('notice');
    if (!box) return;
    box.hidden = !noticeText;
    box.classList.toggle('vd-alert', noticeIsError);
    box.textContent = noticeText;
  }

  async function call(op, payload = {}) {
    let res;
    try {
      res = await api.video(op, payload);
    } catch {
      res = { ok: false, error: '无法连接到视频下载服务。' };
    }
    if (res?.snapshot) {
      snap = res.snapshot;
      if (inlineEnqueueErr?.action === 'install-ffmpeg' && snap?.runtime?.canMux) {
        inlineEnqueueErr = null;
      }
      renderAll();
    }
    return res || { ok: false, error: '未收到响应。' };
  }

  function renderHeader() {
    const rtBox = $('runtime');
    if (!rtBox) return;
    rtBox.replaceChildren();

    const rt = snap?.runtime;
    const prog = snap?.runtimeProgress;

    if (prog) {
      const wrap = el('div', 'vd-rt-progress');
      const txt = el('span', 'vd-small', `${prog.tool || '内核'} · ${prog.detail || '处理中…'}`);
      const cancelB = btn('cancel-runtime', '取消', 'vd-plain vd-sm');
      wrap.append(txt, cancelB);
      rtBox.append(wrap);
    } else if (!rt?.ytDlp?.found) {
      rtBox.append(btn('install-runtime', '一键准备内核', 'vd-dark', 'download'));
    } else if (!rt?.ffmpeg?.found) {
      const b = btn('install-runtime', '补全 ffmpeg', 'vd-warn', 'download');
      b.title = `yt-dlp ${rt.ytDlp.version || ''} 已就绪，缺少 ffmpeg 无法合并高清音视频`;
      rtBox.append(b);
    } else {
      const pill = el('button', 'vd-btn vd-rt-ok');
      pill.type = 'button';
      pill.dataset.op = 'open-settings';
      pill.title = `yt-dlp ${rt.ytDlp.version || ''} (${rt.ytDlp.source}) · ffmpeg ${rt.ffmpeg.version || ''} (${rt.ffmpeg.source})`;
      const dot = el('i', 'vd-dot ok');
      const label = el('span', '', `内核就绪 · ${rt.ytDlp.version || 'yt-dlp'}`);
      pill.append(dot, label);
      rtBox.append(pill);
    }

    const biliBtn = $('auth-bili');
    if (biliBtn) {
      const st = snap?.auth?.bilibili;
      biliBtn.replaceChildren(
        el('i', 'vd-dot ' + (st?.loggedIn ? 'ok' : 'off')),
        el('span', '', st?.loggedIn ? 'B站已登录' : 'B站登录'),
      );
      biliBtn.title = st?.loggedIn ? '已在本机隔离分区登录 B站（可下载 1080P+ 画质）' : '打开隔离 B站网页扫码登录，Cookie 仅存本机';
    }

    const dyBtn = $('auth-douyin');
    if (dyBtn) {
      const st = snap?.auth?.douyin;
      const cls = st?.loggedIn ? 'ok' : st?.hasVisitorCookies ? 'mid' : 'off';
      dyBtn.replaceChildren(
        el('i', 'vd-dot ' + cls),
        el('span', '', st?.loggedIn ? '抖音已登录' : st?.hasVisitorCookies ? '抖音访客就绪' : '抖音登录/验证'),
      );
      dyBtn.title = '打开隔离抖音网页获取访客 Cookie、手动滑块验证或登录账号，Cookie 仅存本机';
    }
  }

  function computePreviewKey() {
    return JSON.stringify([
      parsing,
      parseError ? `${parseError.error || ''}|${parseError.action || ''}` : '',
      parsedItem ? `${parsedItem.url}|${parsedItem.videoId}|${parsedItem.episodes?.length || 0}` : '',
      Boolean(snap?.runtime?.canMux ?? parsedItem?.canMux),
      snap?.prefs?.saveDir || '',
      inlineEnqueueErr ? `${inlineEnqueueErr.error || ''}|${inlineEnqueueErr.action || ''}` : '',
    ]);
  }

  function renderPreview(force = false) {
    const host = $('preview');
    if (!host) return;
    const key = computePreviewKey();
    if (!force && key === lastPreviewKey) return;
    lastPreviewKey = key;
    host.replaceChildren();

    if (parsing) {
      host.hidden = false;
      const card = el('div', 'vd-card vd-loading');
      card.append(el('span', 'vd-spinner'), el('span', '', '正在解析视频信息与可选画质，请稍候…'));
      host.append(card);
      return;
    }

    if (parseError) {
      host.hidden = false;
      const card = el('div', 'vd-card vd-err-card');
      const copy = el('div', 'vd-err-copy');
      copy.append(el('b', '', '解析未完成'), el('p', '', parseError.error || '解析失败。'));
      const actions = el('div', 'vd-actions');
      const act = actionMeta(parseError.action);
      if (act) actions.append(btn(act.op, act.label, 'vd-dark'));
      actions.append(btn('retry-parse', '重试解析', 'vd-go', 'reload'));
      card.append(copy, actions);
      host.append(card);
      return;
    }

    if (!parsedItem) {
      host.hidden = true;
      return;
    }

    host.hidden = false;
    const card = el('div', 'vd-card vd-preview-card');

    const thumbWrap = el('div', 'vd-thumb');
    if (parsedItem.coverDataUrl) {
      const img = el('img');
      img.src = parsedItem.coverDataUrl;
      img.alt = parsedItem.title || '';
      thumbWrap.append(img);
    } else {
      const ph = el('div', 'vd-thumb-ph');
      ph.append(icon('video'), el('span', '', parsedItem.siteLabel || '视频'));
      thumbWrap.append(ph);
    }
    const dur = formatDuration(parsedItem.duration);
    if (dur) thumbWrap.append(el('span', 'vd-dur', dur));

    const body = el('div', 'vd-preview-body');
    const metaTop = el('div', 'vd-meta-row');
    metaTop.append(el('span', 'vd-site ' + parsedItem.site, parsedItem.siteLabel));
    if (parsedItem.author) metaTop.append(el('span', 'vd-author', parsedItem.author));
    if (parsedItem.videoId) metaTop.append(el('span', 'vd-mono', parsedItem.videoId));

    const titleEl = el('h3', 'vd-title', parsedItem.title);
    titleEl.title = parsedItem.title;

    const controls = el('div', 'vd-controls');

    const qWrap = el('label', 'vd-ctrl');
    qWrap.append(el('span', '', '画质 / 格式'));
    const qSel = el('select', 'vd-select');
    qSel.id = 'vd-quality';
    const qualities = parsedItem.qualities || [];
    const canMux = Boolean(snap?.runtime?.canMux ?? parsedItem.canMux);
    for (const q of qualities) {
      const opt = el('option');
      opt.value = q.id;
      const sizeTxt = q.sizeBytes ? ` · ${formatSize(q.sizeBytes)}` : '';
      const muxWarn = q.needsFfmpeg && !canMux ? '（需 ffmpeg）' : '';
      opt.textContent = `${q.label}${sizeTxt}${muxWarn}`;
      qSel.append(opt);
    }
    if (!qualities.some((q) => q.id === selectedQualityId)) {
      selectedQualityId = qualities[0]?.id || 'best';
    }
    qSel.value = selectedQualityId;
    qSel.addEventListener('change', () => {
      selectedQualityId = qSel.value;
      if (inlineEnqueueErr) {
        inlineEnqueueErr = null;
        renderPreview();
      }
    });
    qWrap.append(qSel);
    controls.append(qWrap);

    if (Array.isArray(parsedItem.episodes) && parsedItem.episodes.length > 1) {
      const epWrap = el('label', 'vd-ctrl vd-ctrl-ep');
      epWrap.append(el('span', '', `分 P（共 ${parsedItem.episodes.length} P）`));
      const epSel = el('select', 'vd-select');
      epSel.id = 'vd-episode';
      for (const ep of parsedItem.episodes) {
        const opt = el('option');
        opt.value = String(ep.index);
        opt.textContent = `P${ep.index} · ${ep.title}`;
        epSel.append(opt);
      }
      if (!selectedEpisodeIndex || selectedEpisodeIndex > parsedItem.episodes.length) {
        selectedEpisodeIndex = parsedItem.selectedEpisode || 1;
      }
      epSel.value = String(selectedEpisodeIndex);
      epSel.addEventListener('change', () => { selectedEpisodeIndex = Number(epSel.value) || 1; });
      epWrap.append(epSel);
      controls.append(epWrap);
    }

    const footer = el('div', 'vd-preview-foot');
    const dirBtn = el('button', 'vd-dir-pick');
    dirBtn.type = 'button';
    dirBtn.dataset.op = 'pick-dir';
    const curDir = snap?.prefs?.saveDir || '';
    dirBtn.title = `当前保存目录：${curDir}（点击更改）`;
    dirBtn.append(icon('folder'), el('span', '', curDir || '选择保存目录'));

    const dlBtn = btn('start-download', '开始下载', 'vd-dark', 'download');
    footer.append(dirBtn, dlBtn);

    body.append(metaTop, titleEl, controls);
    if (inlineEnqueueErr) {
      const inlineBar = el('div', 'vd-inline-err');
      inlineBar.append(el('span', '', inlineEnqueueErr.error || '加入队列失败'));
      const act = actionMeta(inlineEnqueueErr.action);
      if (act) inlineBar.append(btn(act.op, act.label, 'vd-dark vd-sm'));
      body.append(inlineBar);
    }
    body.append(footer);
    card.append(thumbWrap, body);
    host.append(card);
  }

  function statusMeta(task) {
    switch (task.status) {
      case 'queued': return { label: '排队中', cls: 'mid' };
      case 'downloading': return { label: `${Math.round(task.percent || 0)}%`, cls: 'run' };
      case 'merging': return { label: '合并中', cls: 'run' };
      case 'done': return { label: '已完成', cls: 'ok' };
      case 'error': return { label: '失败', cls: 'err' };
      default: return { label: '已取消', cls: 'off' };
    }
  }

  function buildTaskRow(task) {
    const row = el('div', 'vd-row');
    row.dataset.taskId = task.id;

    const info = el('div', 'vd-row-info');
    const top = el('div', 'vd-row-top');
    const siteEl = el('span', 'vd-site ' + task.site, task.siteLabel || (task.site === 'bilibili' ? 'B站' : '抖音'));
    const nameEl = el('b', 'vd-row-title', task.title || '未命名视频');
    nameEl.title = task.title || '';
    top.append(siteEl, nameEl);
    if (task.episodeIndex) top.append(el('span', 'vd-chip', `P${task.episodeIndex}`));
    if (task.qualityLabel) top.append(el('span', 'vd-chip', task.qualityLabel));
    const pillEl = el('span', 'vd-pill-st');
    top.append(pillEl);

    const meterEl = el('div', 'vd-meter');
    const barEl = el('i');
    meterEl.append(barEl);

    const subEl = el('div', 'vd-row-sub');
    info.append(top, meterEl, subEl);

    const opsEl = el('div', 'vd-row-ops');
    row.append(info, opsEl);
    row._refs = { pillEl, meterEl, barEl, subEl, opsEl };
    return row;
  }

  function updateTaskRow(row, task) {
    row.className = 'vd-row vd-st-' + task.status;
    const { pillEl, meterEl, barEl, subEl, opsEl } = row._refs;
    const sm = statusMeta(task);
    pillEl.className = 'vd-pill-st ' + sm.cls;
    pillEl.textContent = sm.label;

    const isWorking = task.status === 'queued' || task.status === 'downloading' || task.status === 'merging';
    meterEl.hidden = !isWorking;
    if (isWorking) {
      barEl.style.width = `${Math.max(2, Math.min(100, Number(task.percent) || 0))}%`;
    }

    const subText = task.status === 'error'
      ? (task.error || '下载失败')
      : task.status === 'done'
        ? `${formatTime(task.finishedAt || task.createdAt)}${task.outputPath ? ` · ${task.outputPath}` : ''}`
        : (task.stageText || '');
    subEl.className = 'vd-row-sub' + (task.status === 'error' ? ' is-err' : '');
    subEl.textContent = subText;
    subEl.title = subText;

    // Only rebuild action buttons when status/action actually changes, so clicks never get swallowed during 150ms ticks
    const opsKey = `${task.status}|${task.action || ''}`;
    if (row.dataset.opsKey !== opsKey) {
      row.dataset.opsKey = opsKey;
      opsEl.replaceChildren();
      if (isWorking) {
        opsEl.append(btn('cancel-task', '取消', 'vd-plain vd-sm', 'close', { id: task.id }));
      } else if (task.status === 'done') {
        opsEl.append(
          btn('open-file', '播放', 'vd-go vd-sm', 'play', { id: task.id }),
          btn('open-folder', '目录', 'vd-sm', 'folder', { id: task.id }),
          btn('remove-task', '移除', 'vd-plain vd-sm', 'trash', { id: task.id }),
        );
      } else {
        const fix = actionMeta(task.action);
        if (fix) opsEl.append(btn(fix.op, fix.label, 'vd-sm'));
        opsEl.append(
          btn('retry-task', '重试', 'vd-go vd-sm', 'reload', { id: task.id }),
          btn('remove-task', '移除', 'vd-plain vd-sm', 'trash', { id: task.id }),
        );
      }
    }
  }

  function renderQueue() {
    const list = $('queue-list');
    const count = $('queue-count');
    if (!list) return;

    const tasks = snap?.tasks || [];
    const activeCount = tasks.filter((t) => t.status === 'queued' || t.status === 'downloading' || t.status === 'merging').length;
    if (count) {
      count.textContent = activeCount > 0 ? `进行中 ${activeCount} · 共 ${tasks.length} 条` : `共 ${tasks.length} 条记录`;
    }

    const clearBtn = $('clear-history');
    if (clearBtn) {
      clearBtn.disabled = !tasks.some((t) => t.status === 'done' || t.status === 'error' || t.status === 'canceled');
    }

    if (!tasks.length) {
      if (!list.querySelector('.vd-empty')) {
        list.replaceChildren();
        const empty = el('div', 'vd-empty');
        empty.append(
          el('span', 'vd-illustration', ''),
          el('b', '', '还没有下载记录'),
          el('p', '', '粘贴视频链接或分享口令，按 Enter 解析后选择画质。'),
        );
        const start = el('button','vd-btn vd-plain','输入链接　↗');
        start.type = 'button';
        start.onclick = () => $('url').focus();
        empty.append(start);
        list.append(empty);
      }
      return;
    }

    list.querySelector('.vd-empty')?.remove();
    const existing = new Map();
    for (const child of list.children) {
      if (child.dataset?.taskId) existing.set(child.dataset.taskId, child);
    }
    const wantedIds = new Set(tasks.map((t) => t.id));
    for (const [id, node] of existing.entries()) {
      if (!wantedIds.has(id)) node.remove();
    }

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      let row = existing.get(task.id);
      if (!row) row = buildTaskRow(task);
      updateTaskRow(row, task);
      const currentAt = list.children[i];
      if (currentAt !== row) {
        list.insertBefore(row, currentAt || null);
      }
    }
  }

  function renderSettingsDialog() {
    if (!dialog || !dialog.open || !snap) return;
    $('set-savedir').value = snap.prefs.saveDir || '';
    const proxyInput = $('set-proxy');
    if (proxyInput && document.activeElement !== proxyInput) {
      proxyInput.value = snap.prefs.proxy || '';
    }
    const rt = snap.runtime || {};
    $('set-ytdlp-info').textContent = rt.ytDlp?.found
      ? `${rt.ytDlp.version || '已检测到'} · ${rt.ytDlp.source} · ${rt.ytDlp.path}`
      : '未安装（可点击「一键准备内核」自动下载校验）';
    $('set-ffmpeg-info').textContent = rt.ffmpeg?.found
      ? `${rt.ffmpeg.version || '已检测到'} · ${rt.ffmpeg.source} · ${rt.ffmpeg.path}`
      : '未安装（B站高清与 MP3 需要 LGPL 版 ffmpeg）';
    $('set-bili-st').textContent = snap.auth?.bilibili?.label || '未登录';
    $('set-dy-st').textContent = snap.auth?.douyin?.label || '未登录';
  }

  function renderAll() {
    renderHeader();
    renderPreview();
    renderQueue();
    renderSettingsDialog();
    renderNotice();
  }

  async function doParse(rawInput) {
    const text = String(rawInput ?? $('url')?.value ?? '').trim();
    if (!text) {
      showNotice('请先粘贴 B站 或 抖音 视频链接。', true);
      return;
    }
    lastParsedRaw = text;
    parsing = true;
    parseError = null;
    inlineEnqueueErr = null;
    parsedItem = null;
    renderPreview(true);

    const res = await call('parse', { input: text });
    parsing = false;
    if (!res.ok) {
      parseError = res;
      renderPreview(true);
      return;
    }
    parsedItem = res.item;
    selectedQualityId = snap?.prefs?.defaultQuality || parsedItem.qualities?.[0]?.id || 'best';
    selectedEpisodeIndex = parsedItem.selectedEpisode || 1;
    renderPreview(true);
  }

  async function doStartDownload() {
    if (!parsedItem) return;
    inlineEnqueueErr = null;
    const q = (parsedItem.qualities || []).find((x) => x.id === selectedQualityId) || parsedItem.qualities?.[0];
    let targetUrl = parsedItem.url;
    let epIndex = null;
    let epTitle = '';
    if (Array.isArray(parsedItem.episodes) && parsedItem.episodes.length > 1) {
      const ep = parsedItem.episodes.find((e) => e.index === selectedEpisodeIndex) || parsedItem.episodes[0];
      if (ep) {
        epIndex = ep.index;
        epTitle = ep.title;
        targetUrl = ep.url || targetUrl;
      }
    }

    const res = await call('download', {
      url: targetUrl,
      site: parsedItem.site,
      title: parsedItem.title,
      qualityId: q?.id || 'best',
      qualityLabel: q?.label || '最高画质',
      formatSelector: q?.formatSelector || 'bestvideo+bestaudio/best',
      mode: q?.mode || 'video',
      needsFfmpeg: Boolean(q?.needsFfmpeg),
      episodeIndex: epIndex,
      episodeTitle: epTitle,
    });

    if (!res.ok) {
      inlineEnqueueErr = res;
      showNotice(res.error || '加入下载队列失败。', true);
      renderPreview(true);
      return;
    }
    showNotice('已加入下载队列。');
  }

  function dismissDialog() {
    if (dialog?.open) dialog.close();
  }

  page.addEventListener('click', async (ev) => {
    const target = ev.target.closest('button[data-op]');
    if (!target || target.disabled) return;
    const op = target.dataset.op;
    const id = target.dataset.id || '';

    if (op === 'parse') {
      await doParse();
    } else if (op === 'paste-parse') {
      const clip = await call('clipboard');
      if (clip.ok && clip.text?.trim()) {
        $('url').value = clip.text.trim();
        await doParse(clip.text.trim());
      } else {
        showNotice('剪贴板为空，请先复制视频链接或分享文案。', true);
      }
    } else if (op === 'clear-input') {
      $('url').value = '';
      parsedItem = null;
      parseError = null;
      inlineEnqueueErr = null;
      renderPreview(true);
      $('url').focus();
    } else if (op === 'retry-parse') {
      await doParse(lastParsedRaw || $('url').value);
    } else if (op === 'start-download') {
      await doStartDownload();
    } else if (op === 'pick-dir') {
      const r = await call('pickSaveDir');
      if (r.ok) showNotice('已更新默认保存目录。');
    } else if (op === 'open-root-folder') {
      const r = await call('openFolder');
      if (!r.ok) showNotice(r.error || '无法打开下载目录。', true);
    } else if (op === 'clear-history') {
      await call('clearHistory');
      showNotice('已清空已完成与已终止记录。');
    } else if (op === 'cancel-task') {
      await call('cancel', { taskId: id });
    } else if (op === 'retry-task') {
      const r = await call('retry', { taskId: id });
      if (!r.ok) showNotice(r.error || '重试失败。', true);
    } else if (op === 'open-file') {
      const r = await call('openFile', { taskId: id });
      if (!r.ok) showNotice(r.error || '无法打开文件。', true);
    } else if (op === 'open-folder') {
      const r = await call('openFolder', { taskId: id });
      if (!r.ok) showNotice(r.error || '无法打开目录。', true);
    } else if (op === 'remove-task') {
      await call('remove', { taskId: id, deleteFile: false });
    } else if (op === 'install-runtime') {
      showNotice('正在准备并校验下载内核…');
      const r = await call('runtime.install');
      showNotice(r.ok ? '下载内核已准备就绪。' : (r.error || '内核准备失败。'), !r.ok);
    } else if (op === 'update-runtime') {
      showNotice('正在连接 GitHub 校验并更新 yt-dlp…');
      const r = await call('runtime.update');
      showNotice(r.ok ? 'yt-dlp 已更新至最新校验版本。' : (r.error || '更新失败。'), !r.ok);
    } else if (op === 'cancel-runtime') {
      await call('runtime.cancel');
      showNotice('已取消内核下载。');
    } else if (op === 'auth-bili') {
      await call('auth.open', { site: 'bilibili' });
    } else if (op === 'auth-douyin') {
      await call('auth.open', { site: 'douyin', url: parsedItem?.site === 'douyin' ? parsedItem.url : '' });
    } else if (op === 'clear-auth-bili') {
      await call('auth.clear', { site: 'bilibili' });
      showNotice('已清除本机 B站 Cookie。');
    } else if (op === 'clear-auth-douyin') {
      await call('auth.clear', { site: 'douyin' });
      showNotice('已清除本机抖音 Cookie。');
    } else if (op === 'open-settings') {
      if (!snap) await call('status');
      dialog.showModal();
      renderSettingsDialog();
    } else if (op === 'close-settings') {
      dismissDialog();
    } else if (op === 'pick-ytdlp') {
      const r = await call('runtime.pick', { tool: 'yt-dlp' });
      if (r.ok) showNotice('已指定本地 yt-dlp 路径。');
    } else if (op === 'pick-ffmpeg') {
      const r = await call('runtime.pick', { tool: 'ffmpeg' });
      if (r.ok) showNotice('已指定本地 ffmpeg 路径。');
    } else if (op === 'reset-tools') {
      const r = await call('updatePrefs', { customYtDlpPath: '', customFfmpegPath: '' });
      if (r.ok) showNotice('已恢复自动探测内核路径。');
    } else if (op === 'save-proxy') {
      const r = await call('updatePrefs', { proxy: $('set-proxy').value });
      showNotice(r.ok ? '代理设置已保存。' : (r.error || '保存失败。'), !r.ok);
    }
  });

  $('url')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      doParse();
    }
  });

  dialog?.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      dismissDialog();
    }
  });

  api.onVideoChange((nextSnap) => {
    snap = nextSnap;
    if (inlineEnqueueErr?.action === 'install-ffmpeg' && snap?.runtime?.canMux) {
      inlineEnqueueErr = null;
    }
    if (isActive()) renderAll();
  });

  window.ShoreVideos = {
    enter() {
      call('status');
    },
    dismiss: dismissDialog,
  };
})();
