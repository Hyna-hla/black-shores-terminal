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
    audio: 'M9 17V5l12-2v12M9 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M21 15a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
    check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
    error: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6m0 3v.3',
    merge: 'M5 3v5l7 6 7-6V3M12 14v7M8 17l4 4 4-4',
    fold: 'M5 15l7-7 7 7',
    bilibili: 'M8 6 5 3m11 3 3-3M5 6h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Zm3 5v3m8-3v3',
    douyin: 'M14 4v11a5 5 0 1 1-5-5m5-6c1 4 3.5 6 7 6',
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

  const timestamp = new Intl.DateTimeFormat('zh-CN', {
    month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:false,
  });
  function formatTime(ts) {
    if (!ts) return '';
    const date = new Date(ts);
    return Number.isFinite(date.getTime()) ? timestamp.format(date) : '';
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
  let batch = [], selected = 0;
  const noticeTimers = new WeakMap();
  let lastPreviewKey = '';
  const current = () => batch[selected];
  const siteName = site => site === 'bilibili' ? 'B站' : site === 'douyin' ? '抖音' : '链接';
  const covers = new Map();
  const input = $('url');
  const parseButton = page.querySelector('[data-op=parse]');
  const submissions = new Map();
  input.setAttribute('aria-label', '视频链接、BV 号或分享口令');
  input.placeholder = '粘贴视频链接、BV 号或分享口令，可一次添加多条';
  page.querySelector('.vd-head h2').textContent = '视频下载工坊';
  page.querySelector('.vd-sub').textContent = '仅下载公开或账号有权访问的视频';
  page.querySelector('[data-op=clear-input]').setAttribute('aria-label', '清空输入');
  $('set-proxy').setAttribute('aria-label', '网络代理（选填）');
  $('set-savedir').setAttribute('aria-label', '默认保存目录');
  $('preview').setAttribute('aria-label', '解析结果');
  $('preview').setAttribute('role', 'region');
  $('clear-history').textContent = '清空历史';
  $('clear-history').title = '移除已完成、失败和取消的记录，保留本地文件';
  const sources = el('div', 'vd-sources');
  const inputBox = el('div', 'vd-input-box');
  input.before(inputBox);
  inputBox.append(input, sources);
  const inputStatus = el('span', 'vd-input-status');
  inputStatus.setAttribute('role', 'status');
  sources.append(inputStatus, el('span', 'vd-keys', 'Enter 解析 · Shift + Enter 换行'));

  function siteBadge(site, label = siteName(site)) {
    const badge = el('span', 'vd-site ' + site, label);
    badge.prepend(icon(site === 'bilibili' || site === 'douyin' ? site : 'link'));
    return badge;
  }

  // Split share messages for the single-link IPC. Validation and redirects stay in video-links.cjs.
  function linksFrom(text) {
    const links = new Map();
    const tokens = text.replace(/[,;](?=https?:\/\/)/gi, ' ').match(/https?:\/\/[^\s<>"'`\u3000-\u303f\uff00-\uffef]+|(?<![a-zA-Z0-9])BV[a-zA-Z0-9]{10}(?![a-zA-Z0-9])/gi) || [];
    for (const token of tokens) {
      const raw = token.replace(/[),.;!?'"}\]>，。！？、）】》；：“”‘’]+$/, '');
      let site = '';
      if (raw.startsWith('BV')) site = 'bilibili';
      else {
        try {
          const host = new URL(raw).hostname;
          if (/^(?:(?:www\.|m\.)?bilibili\.com|b23\.tv)$/.test(host)) site = 'bilibili';
          if (/^(?:(?:www\.|m\.|v\.)?douyin\.com|(?:www\.)?iesdouyin\.com)$/.test(host)) site = 'douyin';
        } catch { /* Let the service explain malformed URLs. */ }
      }
      if (!links.has(raw)) links.set(raw, { raw, site });
    }
    return [...links.values()];
  }

  function updateSources() {
    const links = linksFrom(input.value);
    inputStatus.replaceChildren();
    for (const site of ['bilibili', 'douyin', '']) {
      const count = links.filter(link => link.site === site).length;
      if (count) inputStatus.append(siteBadge(site, `${siteName(site)} × ${count}`));
      else if (!links.length && site) inputStatus.append(siteBadge(site));
    }
    syncParseButton(links);
  }
  function parseEntries(text, links = linksFrom(text)) {
    return links.length ? links : [{ raw:text, site:'' }];
  }
  function parsingSameBatch(entries) {
    return batch.some(entry => entry.parsing) && entries.length === batch.length &&
      entries.every((entry, index) => entry.raw === batch[index].raw);
  }
  function syncParseButton(links) {
    const busy = batch.length > 0 && parsingSameBatch(parseEntries(input.value.trim(), links));
    if (parseButton.disabled === busy) return;
    parseButton.disabled = busy;
    parseButton.setAttribute('aria-busy', String(busy));
    parseButton.replaceChildren(icon('link'), busy ? '正在解析' : '解析链接');
  }
  input.addEventListener('input', () => {
    updateSources();
    if (!input.value.trim() && batch.length) resetPreview();
  });
  updateSources();

  const isActive = () => document.querySelector('.app')?.dataset.active === 'videos';

  function showNotice(msg, isErr = false) {
    const box = dialog.open ? dialogNotice : $('notice');
    clearTimeout(noticeTimers.get(box));
    box.hidden = !msg;
    box.classList.toggle('vd-alert', Boolean(isErr));
    box.replaceChildren();
    if (msg) box.append(icon(isErr ? 'error' : 'check'), msg);
    if (msg && !isErr) noticeTimers.set(box, setTimeout(() => { box.hidden = true; }, 5200));
  }

  const dialogNotice = el('div', 'vd-dialog-notice');
  dialogNotice.hidden = true;
  dialogNotice.setAttribute('role', 'status');
  dialog.querySelector('.vd-dh').after(dialogNotice);

  function setSnapshot(next) {
    snap = next;
    if (snap.runtime?.canMux) {
      for (const entry of batch) {
        if (entry.enqueueError?.action === 'install-ffmpeg') entry.enqueueError = null;
      }
    }
    if (isActive()) renderAll();
  }

  async function call(op, payload = {}) {
    let res;
    try {
      res = await api.video(op, payload);
    } catch {
      res = { ok: false, error: '无法连接到视频下载服务。' };
    }
    if (res?.snapshot) setSnapshot(res.snapshot);
    return res || { ok: false, error: '未收到响应。' };
  }

  const clampPercent = value => Math.min(100, Math.max(0, Number(value) || 0));
  function progressBar(label) {
    const track = el('div', 'vd-meter');
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', label);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.append(el('i'));
    return track;
  }
  function setProgress(track, value) {
    const pct = clampPercent(value);
    if (track.getAttribute('aria-valuenow') === String(pct)) return;
    track.setAttribute('aria-valuenow', String(pct));
    track.firstChild.style.transform = `scaleX(${pct / 100})`;
  }

  const settingsRuntime = el('div', 'vd-install');
  dialog.querySelector('[data-op=install-runtime]').parentElement.after(settingsRuntime);
  function runtimeProgress(host, prog) {
    let wrap = host.querySelector('.vd-rt-progress');
    if (!wrap) {
      wrap = el('div', 'vd-rt-progress');
      const body = el('div', 'vd-rt-body');
      body.append(el('span', 'vd-small'), progressBar('下载内核安装进度'));
      wrap.append(body, btn('cancel-runtime', '取消', 'vd-plain vd-sm'));
      host.replaceChildren(wrap);
    }
    const label = wrap.querySelector('.vd-small');
    const detail = prog.detail || '处理中…';
    const pct = prog.percent && !detail.includes('%') ? Math.round(clampPercent(prog.percent)) + '% · ' : '';
    label.textContent = `${prog.tool || '内核'} · ${pct}${detail}`;
    label.title = label.textContent;
    setProgress(wrap.querySelector('.vd-meter'), prog.percent);
  }

  // Download snapshots arrive every 150 ms. Keep buttons and their keyboard focus in place.
  let lastHeaderKey = '';
  function renderHeader() {
    const rtBox = $('runtime'), rt = snap?.runtime, prog = snap?.runtimeProgress;
    if (prog) {
      runtimeProgress(rtBox, prog);
    }
    settingsRuntime.hidden = !prog;
    const key = JSON.stringify([rt, Boolean(prog), snap?.auth]);
    if (key === lastHeaderKey) return;
    lastHeaderKey = key;
    if (!prog) {
      if (!rt?.ytDlp?.found) {
        rtBox.replaceChildren(btn('install-runtime', '一键准备内核', 'vd-dark', 'download'));
      } else if (!rt?.ffmpeg?.found) {
        const b = btn('install-runtime', '补全 ffmpeg', 'vd-warn', 'download');
        b.title = `yt-dlp ${rt.ytDlp.version || ''} 已就绪，缺少 ffmpeg 无法合并高清音视频`;
        rtBox.replaceChildren(b);
      } else {
        const pill = btn('open-settings', '', 'vd-rt-ok');
        pill.title = `yt-dlp ${rt.ytDlp.version || ''} (${rt.ytDlp.source}) · ffmpeg ${rt.ffmpeg.version || ''} (${rt.ffmpeg.source})`;
        pill.append(el('i', 'vd-dot ok'), el('span', '', '内核就绪'), el('span', 'vd-version', rt.ytDlp.version || 'yt-dlp'));
        rtBox.replaceChildren(pill);
      }
    }
    for (const site of ['bilibili', 'douyin']) {
      const bili = site === 'bilibili', b = $(bili ? 'auth-bili' : 'auth-douyin');
      const st = snap?.auth?.[site], visitor = !bili && st?.hasVisitorCookies;
      const state = st?.loggedIn ? 'ok' : visitor ? 'mid' : 'off';
      const label = st?.loggedIn ? '已登录' : visitor ? '访客就绪' : bili ? '登录' : '登录/验证';
      b.replaceChildren(icon(site), el('span', '', siteName(site) + label), el('i', 'vd-dot ' + state));
      b.title = bili ? '在隔离窗口登录 B站，Cookie 仅存本机' : '在隔离窗口完成抖音验证或登录，Cookie 仅存本机';
      const status = $(bili ? 'set-bili-st' : 'set-dy-st');
      status.dataset.state = state;
      status.textContent = st?.label || '未登录';
    }
  }

  const switcher = el('div', 'vd-switcher');
  const previewTools = el('div', 'vd-preview-tools');
  const previewToggle = btn('toggle-preview', '', 'vd-sm vd-plain');
  previewToggle.setAttribute('aria-controls', 'vd-preview');
  const previewSummary = el('span', 'vd-preview-summary');
  previewSummary.setAttribute('role', 'status');
  let collapsed = false;
  function setCollapsed(value) {
    collapsed = value;
    previewToggle.setAttribute('aria-expanded', String(!value));
    previewToggle.replaceChildren(icon('fold'), value ? '展开预览' : '收起预览');
    $('preview').hidden = value || !current();
  }
  setCollapsed(false);
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', '切换视频预览');
  previewTools.append(switcher, previewSummary, previewToggle);
  $('preview').before(previewTools);
  previewTools.hidden = true;
  switcher.hidden = true;
  function renderSwitcher() {
    previewTools.hidden = !batch.length;
    const finished = batch.filter(entry => entry.item || entry.error).length;
    const failed = batch.filter(entry => entry.error).length;
    previewSummary.textContent = batch.length > 1
      ? `已解析 ${finished - failed}/${batch.length}${failed ? ' · 失败 ' + failed : ''}`
      : current()?.error ? '解析失败' : current()?.item ? (current().added ? '已加入队列' : '解析预览') : '正在解析…';
    switcher.hidden = batch.length < 2;
    if (switcher.hidden) { switcher.replaceChildren(); return; }
    batch.forEach((entry, index) => {
      const b = entry.button;
      const state = entry.error ? 'error' : entry.added ? 'added' : entry.item ? 'ready' : entry.parsing ? 'parsing' : 'waiting';
      const [glyph, label] = {
        error:['error','解析失败'], ready:['check','已解析'], added:['check','已加入'],
        parsing:['link','解析中'], waiting:['clock','待解析'],
      }[state];
      if (b.dataset.state !== state) {
        b.dataset.state = state;
        b.replaceChildren(icon(glyph), `${index + 1} · ${siteName(entry.item?.site || entry.site)}${state === 'added' ? ' · 已加入' : ''}`);
        b.title = `${label} · ${entry.item?.title || entry.raw}`;
        b.setAttribute('aria-label', `第 ${index + 1} 条，${b.title}`);
      }
      b.setAttribute('aria-pressed', String(index === selected));
    });
  }

  function loadCover(frame, src) {
    if (typeof src !== 'string' || !src.startsWith('data:image/') || frame.dataset.loaded) return;
    frame.dataset.loaded = 'true';
    const img = el('img');
    img.alt = '';
    img.decoding = 'async';
    img.onerror = () => img.remove();
    img.src = src;
    frame.append(img);
  }

  function thumbnail(site, src, duration, isAudio = false) {
    const frame = el('div', 'vd-thumb ' + site);
    frame.setAttribute('aria-hidden', 'true');
    const fallback = el('div', 'vd-thumb-ph');
    fallback.append(icon(isAudio ? 'audio' : site === 'douyin' ? 'douyin' : 'bilibili'));
    frame.append(fallback);
    loadCover(frame, src);
    const dur = formatDuration(duration);
    if (dur) frame.append(el('span', 'vd-dur', dur));
    return frame;
  }

  function renderPreview(force = false) {
    const host = $('preview'), entry = current();
    const parsedItem = entry?.item, parseError = entry?.error, inlineEnqueueErr = entry?.enqueueError;
    const canMux = Boolean(snap?.runtime?.canMux ?? parsedItem?.canMux);
    const key = JSON.stringify([selected, Boolean(entry?.parsing), entry?.raw, parsedItem?.url,
      parseError?.error, canMux, snap?.prefs?.saveDir, inlineEnqueueErr?.error]);
    if (!force && key === lastPreviewKey) {
      syncDownload();
      return;
    }
    lastPreviewKey = key;
    const focusId = host.contains(document.activeElement) ? document.activeElement.id : '';
    host.replaceChildren();
    host.hidden = collapsed || !entry;
    host.setAttribute('aria-busy', String(Boolean(entry?.parsing)));
    if (!entry) return;
    if (parseError) {
      const card = el('div', 'vd-card vd-err-card');
      const copy = el('div', 'vd-err-copy');
      copy.setAttribute('role', 'alert');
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
      const card = el('div', 'vd-card vd-loading');
      card.setAttribute('role', 'status');
      card.append(entry.parsing ? el('span', 'vd-spinner') : icon('clock'),
        el('span', '', entry.parsing ? '正在解析视频信息与可选画质…' : '正在等待前面的链接解析完成…'));
      host.append(card);
      return;
    }
    const card = el('div', 'vd-card vd-preview-card');
    const thumbWrap = thumbnail(parsedItem.site, parsedItem.coverDataUrl, parsedItem.duration);
    const body = el('div', 'vd-preview-body');
    const metaTop = el('div', 'vd-meta-row');
    metaTop.append(siteBadge(parsedItem.site, parsedItem.siteLabel));
    if (parsedItem.author) {
      const author = el('span', 'vd-author', parsedItem.author);
      author.title = parsedItem.author;
      metaTop.append(author);
    }
    if (parsedItem.videoId) metaTop.append(el('span', 'vd-mono', parsedItem.videoId));

    const titleEl = el('h3', 'vd-title', parsedItem.title);
    titleEl.title = parsedItem.title;

    const controls = el('div', 'vd-controls');

    const qWrap = el('label', 'vd-ctrl');
    qWrap.append(el('span', '', '画质 / 格式'));
    const qSel = el('select', 'vd-select');
    qSel.id = 'vd-quality';
    const qualities = parsedItem.qualities || [];
    const isAudio = q => Boolean(q.mode?.startsWith('audio'));
    const groups = [el('optgroup'), el('optgroup')];
    groups[0].label = '视频'; groups[1].label = '仅音频';
    for (const q of qualities) {
      const opt = el('option');
      opt.value = q.id;
      const sizeTxt = q.sizeBytes ? ` · ${formatSize(q.sizeBytes)}` : '';
      const muxWarn = q.needsFfmpeg && !canMux ? '（需 ffmpeg）' : '';
      opt.textContent = `${q.label}${sizeTxt}${muxWarn}`;
      groups[isAudio(q) ? 1 : 0].append(opt);
    }
    for (const group of groups) if (group.childElementCount) qSel.append(group);
    const modes = el('div', 'vd-modes');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', '下载类型');
    const syncMode = () => {
      const q = qualities.find(q => q.id === entry.quality);
      const audio = Boolean(q && isAudio(q));
      for (const b of modes.children) b.setAttribute('aria-pressed', String((b.dataset.mode === 'audio') === audio));
      qSel.value = entry.quality;
      qSel.title = qSel.selectedOptions[0]?.textContent || '';
    };
    const selectionChanged = () => {
      if (entry.enqueueError) {
        entry.enqueueError = null;
        renderPreview(true);
      }
      syncDownload();
    };
    const changeQuality = value => {
      const old = qualities.find(q => q.id === entry.quality);
      if (old) entry[isAudio(old) ? 'audio' : 'video'] = old.id;
      entry.quality = value;
      syncMode();
      selectionChanged();
    };
    if (groups.every(group => group.childElementCount)) {
      for (const audio of [false, true]) {
        const b = btn('format', audio ? '仅音频' : '视频', 'vd-sm', audio ? 'audio' : 'video', { mode:audio ? 'audio' : 'video' });
        b.onclick = () => {
          if (b.getAttribute('aria-pressed') === 'true') return;
          const other = qualities.find(q => isAudio(q) === audio);
          changeQuality(entry[b.dataset.mode] || other.id);
        };
        modes.append(b);
      }
      metaTop.append(modes);
    }
    syncMode();
    qSel.addEventListener('change', () => changeQuality(qSel.value));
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
      epSel.value = String(entry.episode);
      epSel.title = epSel.selectedOptions[0]?.textContent || '';
      epSel.addEventListener('change', () => {
        entry.episode = Number(epSel.value) || 1;
        epSel.title = epSel.selectedOptions[0]?.textContent || '';
        selectionChanged();
      });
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
    dlBtn.setAttribute('aria-live', 'polite');
    footer.append(dirBtn, dlBtn);

    body.append(metaTop, titleEl, controls);
    if (inlineEnqueueErr) {
      const inlineBar = el('div', 'vd-inline-err');
      inlineBar.setAttribute('role', 'alert');
      inlineBar.append(el('span', '', inlineEnqueueErr.error || '加入队列失败'));
      const act = actionMeta(inlineEnqueueErr.action);
      if (act) inlineBar.append(btn(act.op, act.label, 'vd-dark vd-sm'));
      body.append(inlineBar);
    }
    body.append(footer);
    card.append(thumbWrap, body);
    host.append(card);
    syncDownload();
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll:true });
  }

  const states = {
    queued: ['排队中', 'mid', 'clock'], parsing: ['解析中', 'parse', 'link'],
    downloading: ['下载中', 'run', 'download'], merging: ['合并中', 'merge', 'merge'],
    done: ['已完成', 'ok', 'check'], error: ['失败', 'err', 'error'], canceled: ['已取消', 'off', 'close'],
  };
  const working = task => ['queued', 'parsing', 'downloading', 'merging'].includes(task.status);

  function taskSummary(task) {
    if (task.status === 'error') return task.error || '下载失败';
    if (task.status === 'done') return [formatTime(task.finishedAt || task.createdAt), task.outputPath].filter(Boolean).join(' · ');
    if (task.status !== 'downloading') return task.stageText || '';
    const size = [formatSize(task.downloadedBytes), formatSize(task.totalBytes)].filter(Boolean).join(' / ');
    const bytes = task.totalBytes && !task.downloadedBytes ? '共 ' + size : size;
    return [task.speed, bytes, task.eta && '剩余 ' + task.eta].filter(Boolean).join('   ·   ') || task.stageText || '正在连接视频流…';
  }

  function buildTaskRow(task) {
    const row = el('div', 'vd-row');
    row.dataset.taskId = task.id;

    const info = el('div', 'vd-row-info');
    const top = el('div', 'vd-row-top');
    const nameEl = el('b', 'vd-row-title', task.title || '未命名视频');
    nameEl.title = task.title || '';
    const pillEl = el('span', 'vd-pill-st');
    top.append(pillEl, nameEl);

    const meta = el('div', 'vd-meta-row');
    meta.append(siteBadge(task.site, task.siteLabel));
    if (task.episodeIndex) {
      const ep = el('span', 'vd-chip', `P${task.episodeIndex}`);
      ep.title = task.episodeTitle || '';
      meta.append(ep);
    }
    if (task.qualityLabel) {
      const quality = el('span', 'vd-chip vd-quality', task.qualityLabel);
      quality.title = task.qualityLabel;
      meta.append(quality);
    }
    const percent = el('strong', 'vd-percent');
    meta.append(percent);

    const meterEl = progressBar((task.title || '视频') + '下载进度');
    const subEl = el('div', 'vd-row-sub');
    info.append(top, meta, meterEl, subEl);
    const opsEl = el('div', 'vd-row-ops');
    const thumb = thumbnail(task.site, null, 0, task.mode?.startsWith('audio'));
    row.append(thumb, info, opsEl);
    row._refs = { thumb, pillEl, meterEl, percent, subEl, opsEl };
    return row;
  }

  function updateTaskRow(row, task) {
    const { thumb, pillEl, meterEl, percent, subEl, opsEl } = row._refs;
    loadCover(thumb, task.coverDataUrl || covers.get(task.id));
    const isWorking = working(task);
    if (row.dataset.status !== task.status) {
      row.dataset.status = task.status;
      row.className = 'vd-row vd-st-' + task.status;
      const [label, cls, glyph] = states[task.status] || states.canceled;
      pillEl.className = 'vd-pill-st ' + cls;
      pillEl.replaceChildren(icon(glyph), label);
      subEl.classList.toggle('is-err', task.status === 'error');
      meterEl.hidden = percent.hidden = !['downloading','merging'].includes(task.status);
    }
    if (!meterEl.hidden) {
      const value = clampPercent(task.percent);
      setProgress(meterEl, value);
      const text = value.toFixed(1) + '%';
      if (percent.textContent !== text) percent.textContent = text;
    }
    const summary = taskSummary(task);
    if (summary !== subEl.textContent) {
      subEl.textContent = summary;
      subEl.title = summary;
    }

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
    const activeCount = tasks.filter(working).length;
    const summary = activeCount ? `进行中 ${activeCount} · 共 ${tasks.length} 条` : `共 ${tasks.length} 条记录`;
    if (count && count.textContent !== summary) count.textContent = summary;

    const clearBtn = $('clear-history');
    if (clearBtn) {
      clearBtn.disabled = clearBtn.getAttribute('aria-busy') === 'true' ||
        !tasks.some(t => ['done', 'error', 'canceled'].includes(t.status));
    }

    if (!tasks.length) {
      if (!list.querySelector('.vd-empty')) {
        list.replaceChildren();
        covers.clear();
        const empty = el('div', 'vd-empty');
        const illustration = icon('download');
        empty.append(
          illustration,
          el('b', '', '还没有下载记录'),
          el('p', '', '粘贴链接后按 Enter 解析，选择画质或仅保存音频。'),
        );
        const start = btn('focus-input', '输入链接', 'vd-go', 'link');
        start.onclick = () => input.focus();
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
      if (!wantedIds.has(id)) { covers.delete(id); node.remove(); }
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
    for (const el of [$('set-ytdlp-info'), $('set-ffmpeg-info')]) el.title = el.textContent;
    for (const button of dialog.querySelectorAll('[data-op=install-runtime],[data-op=update-runtime]')) {
      button.disabled = Boolean(snap.runtimeProgress);
    }
    if (snap.runtimeProgress) runtimeProgress(settingsRuntime, snap.runtimeProgress);
  }

  function renderAll() {
    renderHeader();
    renderPreview();
    renderQueue();
    renderSettingsDialog();
  }

  async function parseOne(entry) {
    if (entry.parsing) return;
    entry.parsing = true;
    entry.error = null;
    syncParseButton();
    renderSwitcher();
    if (entry === current()) renderPreview(true);
    const res = await call('parse', { input: entry.raw });
    if (!batch.includes(entry)) return;
    entry.parsing = false;
    syncParseButton();
    if (!res.ok || !res.item) entry.error = res;
    else {
      entry.item = res.item;
      const choices = res.item.qualities || [];
      entry.quality = choices.find(q => q.id === snap?.prefs?.defaultQuality)?.id || choices[0]?.id || 'best';
      entry.episode = res.item.selectedEpisode || 1;
    }
    renderSwitcher();
    if (entry === current()) renderPreview(true);
  }

  function resetPreview() {
    batch = [];
    selected = 0;
    syncParseButton();
    showNotice('');
    renderSwitcher();
    renderPreview(true);
  }

  async function doParse(rawInput = input.value) {
    const text = rawInput.trim();
    if (!text) {
      showNotice('请先粘贴 B站或抖音视频链接。', true);
      input.focus();
      return;
    }
    showNotice('');
    const entries = parseEntries(text);
    if (parsingSameBatch(entries)) {
      setCollapsed(false);
      return;
    }
    batch = entries;
    selected = 0;
    setCollapsed(false);
    switcher.replaceChildren();
    if (entries.length > 1) {
      entries.forEach((entry, index) => {
        entry.button = btn('select-parse', '', 'vd-sm', '', { index });
        switcher.append(entry.button);
      });
      switcher.scrollLeft = 0;
    }
    // A new paste or clear invalidates late results without changing the IPC contract.
    for (const entry of entries) {
      if (entries !== batch) break;
      await parseOne(entry);
    }
  }

  function downloadOptions(entry) {
    const parsedItem = entry.item;
    const q = (parsedItem.qualities || []).find(x => x.id === entry.quality) || parsedItem.qualities?.[0];
    let targetUrl = parsedItem.url;
    let epIndex = null;
    let epTitle = '';
    if (Array.isArray(parsedItem.episodes) && parsedItem.episodes.length > 1) {
      const ep = parsedItem.episodes.find(e => e.index === entry.episode) || parsedItem.episodes[0];
      epIndex = ep.index;
      epTitle = ep.title;
      targetUrl = ep.url || targetUrl;
    }

    return {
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
    };
  }

  function downloadKey(options) {
    return JSON.stringify([options.site, options.url, options.qualityId, options.episodeIndex, snap?.prefs?.saveDir]);
  }

  function downloadState(options, key) {
    const receipt = submissions.get(key);
    if (receipt) return receipt.state;
    const queued = snap?.tasks?.some(task => working(task) && task.site === options.site &&
      task.url === options.url && task.qualityId === options.qualityId &&
      (task.episodeIndex ?? null) === options.episodeIndex &&
      (!snap.prefs?.saveDir || !task.saveDir || task.saveDir === snap.prefs.saveDir));
    return queued ? 'queued' : 'ready';
  }

  // Change the button in place so queue updates never recreate a focused selector.
  function syncDownload() {
    const entry = current();
    if (!entry?.item) return;
    const host = $('preview'), start = host.querySelector('[data-op=start-download]');
    if (!start) return;
    const options = downloadOptions(entry);
    const state = downloadState(options, downloadKey(options));
    if (start.dataset.state === state) return;
    const adding = state === 'adding', queued = state === 'queued';
    start.dataset.state = state;
    start.disabled = state !== 'ready';
    start.setAttribute('aria-busy', String(adding));
    start.replaceChildren(icon(queued ? 'check' : adding ? 'clock' : 'download'),
      queued ? '已加入队列' : adding ? '加入中…' : '开始下载');
    for (const control of host.querySelectorAll('select,[data-op=format],[data-op=pick-dir]')) control.disabled = adding;
    if (Boolean(entry.added) !== queued) {
      entry.added = queued;
      renderSwitcher();
    }
  }

  async function doStartDownload() {
    const entry = current();
    if (!entry?.item) return;
    const options = downloadOptions(entry), key = downloadKey(options);
    if (downloadState(options, key) !== 'ready') return;
    const receipt = { state:'adding' };
    submissions.set(key, receipt);
    entry.enqueueError = null;
    syncDownload();
    const res = await call('download', options);
    if (!res.ok) {
      submissions.delete(key);
      entry.enqueueError = res;
      if (entry === current()) renderPreview(true);
      else {
        syncDownload();
        showNotice(res.error || '加入下载队列失败。', true);
      }
      return;
    }
    // Enqueue returns only an ID. Bridge the brief gap before the next snapshot arrives.
    receipt.state = 'queued';
    setTimeout(() => {
      submissions.delete(key);
      syncDownload();
    }, 1500);
    entry.added = true;
    if (entry === current() && $('preview').querySelector('.vd-inline-err')) renderPreview(true);
    syncDownload();
    if (res.taskId && entry.item.coverDataUrl) {
      // The service persists no cover. Reuse its local preview for this session only.
      covers.set(res.taskId, entry.item.coverDataUrl);
      if (covers.size > 100) covers.delete(covers.keys().next().value);
      if (isActive()) renderQueue();
    }
    renderSwitcher();
    showNotice('已加入下载队列。');
  }

  async function queueAction(button, op, payload, failure) {
    const label = button.lastChild;
    const text = label.textContent;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    label.textContent = text + '中…';
    const result = await call(op, payload);
    label.textContent = text;
    button.removeAttribute('aria-busy');
    button.disabled = false;
    if (!result.ok) showNotice(result.error || failure, true);
    if (op === 'clearHistory') {
      renderQueue();
      if (result.ok) showNotice('已清空历史记录，本地文件已保留。');
    }
  }

  function dismissDialog() {
    if (dialog?.open) dialog.close();
    dialogNotice.hidden = true;
  }

  page.addEventListener('click', async (ev) => {
    const target = ev.target.closest('button[data-op]');
    if (!target || target.disabled) return;
    const op = target.dataset.op;
    const id = target.dataset.id || '';

    if (op === 'parse') {
      await doParse();
    } else if (op === 'paste-parse') {
      const previous = input.value;
      target.disabled = true;
      target.setAttribute('aria-busy', 'true');
      const clip = await call('clipboard');
      target.disabled = false;
      target.removeAttribute('aria-busy');
      if (previous !== input.value) return;
      if (clip.ok && clip.text?.trim()) {
        input.value = clip.text.trim();
        updateSources();
        await doParse(clip.text.trim());
      } else {
        showNotice('剪贴板为空，请先复制视频链接或分享文案。', true);
      }
    } else if (op === 'clear-input') {
      input.value = '';
      resetPreview();
      updateSources();
      input.focus();
    } else if (op === 'toggle-preview') {
      setCollapsed(!collapsed);
    } else if (op === 'select-parse') {
      selected = Number(target.dataset.index);
      setCollapsed(false);
      renderSwitcher();
      renderPreview(true);
      target.scrollIntoView({ block:'nearest', inline:'nearest' });
    } else if (op === 'retry-parse') {
      if (current()?.error) await parseOne(current());
    } else if (op === 'start-download') {
      await doStartDownload();
    } else if (op === 'pick-dir') {
      const r = await call('pickSaveDir');
      if (r.ok) showNotice('已更新默认保存目录。');
      else if (!r.canceled) showNotice(r.error || '未能更改保存目录。', true);
    } else if (op === 'open-root-folder') {
      const r = await call('openFolder');
      if (!r.ok) showNotice(r.error || '无法打开下载目录。', true);
    } else if (op === 'clear-history') {
      await queueAction(target, 'clearHistory', {}, '清理记录失败。');
    } else if (op === 'cancel-task') {
      await queueAction(target, 'cancel', { taskId: id }, '取消任务失败。');
    } else if (op === 'retry-task') {
      await queueAction(target, 'retry', { taskId: id }, '重试失败。');
    } else if (op === 'open-file') {
      const r = await call('openFile', { taskId: id });
      if (!r.ok) showNotice(r.error || '无法打开文件。', true);
    } else if (op === 'open-folder') {
      const r = await call('openFolder', { taskId: id });
      if (!r.ok) showNotice(r.error || '无法打开目录。', true);
    } else if (op === 'remove-task') {
      await queueAction(target, 'remove', { taskId: id, deleteFile: false }, '无法移除记录。');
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
      const r = await call('auth.open', { site: 'bilibili' });
      if (!r.ok) showNotice(r.error || '无法打开 B站登录窗口。', true);
    } else if (op === 'auth-douyin') {
      const parsedItem = current()?.item;
      const r = await call('auth.open', { site: 'douyin', url: parsedItem?.site === 'douyin' ? parsedItem.url : '' });
      if (!r.ok) showNotice(r.error || '无法打开抖音登录窗口。', true);
    } else if (op === 'clear-auth-bili') {
      const r = await call('auth.clear', { site: 'bilibili' });
      showNotice(r.ok ? '已清除本机 B站 Cookie。' : (r.error || '清除登录状态失败。'), !r.ok);
    } else if (op === 'clear-auth-douyin') {
      const r = await call('auth.clear', { site: 'douyin' });
      showNotice(r.ok ? '已清除本机抖音 Cookie。' : (r.error || '清除登录状态失败。'), !r.ok);
    } else if (op === 'open-settings') {
      if (!snap) {
        const r = await call('status');
        if (!r.ok) return showNotice(r.error || '加载设置失败。', true);
      }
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
      if (!e.repeat) doParse();
    }
  });

  dialog?.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      dismissDialog();
    }
  });

  api.onVideoChange(setSnapshot);

  window.ShoreVideos = {
    enter() {
      call('status').then(r => {
        if (!r.ok && isActive()) showNotice(r.error || '读取下载状态失败。', true);
      });
    },
    dismiss: dismissDialog,
  };
})();
