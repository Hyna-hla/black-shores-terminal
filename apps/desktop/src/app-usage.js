'use strict';

(() => {
  const api = window.settingsAPI;
  const dialog = document.createElement('dialog');
  dialog.id = 'usageDialog';
  dialog.setAttribute('aria-labelledby', 'uaTitle');
  dialog.innerHTML = `
    <div class="ua-banner">
      <div class="ua-line ua-head">
        <h2 id="uaTitle">应用使用时长</h2>
        <div class="ua-switch" role="group" aria-label="统计范围">
          <button type="button" data-range="day" aria-pressed="true">单日</button>
          <button type="button" data-range="week" aria-pressed="false">近 7 日</button>
        </div>
        <button type="button" id="uaClose" aria-label="关闭应用时长"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="ua-line ua-summary">
        <div><div id="uaTotal"></div><p id="uaCount"></p></div>
        <div class="ua-distribution" hidden>
          <div class="ua-line"><span>前 3 款应用占比</span><strong></strong></div>
          <div class="ua-stack" aria-hidden="true"></div>
        </div>
      </div>
    </div>
    <div class="ua-line ua-tools">
      <div class="ua-date">
        <button type="button" id="uaPrev" aria-label="前一天"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button>
        <input type="date" id="uaDay" aria-label="截止日期">
        <button type="button" id="uaNext" aria-label="后一天"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
        <button type="button" id="uaToday">今天</button>
      </div>
      <label class="ua-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>
        <input type="search" id="uaSearch" placeholder="搜索应用或进程名" aria-label="搜索应用或进程名" aria-controls="uaList" autocomplete="off">
      </label>
    </div>
    <div class="ua-grid ua-legend">
      <span>排名</span><span id="uaMatches" aria-live="polite">应用</span><span>时长占比</span>
      <button type="button" id="uaSort" aria-controls="uaList">前台时长<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12m-5-5 5 5 5-5"/></svg></button>
    </div>
    <div id="uaList" tabindex="0" role="list" aria-label="应用时长排行，使用上下方向键浏览"></div>
    <div class="ua-line ua-base">
      <p id="uaStatus" role="status"></p>
      <label><input id="uaEnabled" type="checkbox">统计应用时长</label>
    </div>`;
  document.body.append(dialog);
  const $ = id => dialog.querySelector('#' + id);
  const list = $('uaList'), search = $('uaSearch'), ranges = [...dialog.querySelectorAll('[data-range]')];
  const pad = n => String(n).padStart(2, '0');
  const validSeconds = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;

  function durationParts(seconds) {
    if (!validSeconds(seconds)) return [['—', '']];
    if (seconds > 0 && seconds < 1) return [['< 1', '秒']];
    const n = Math.floor(seconds), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, s = n % 60;
    return [[h, '小时'], [m, '分'], [s, '秒']].filter(([value, unit]) => value || (!n && unit === '秒'));
  }
  function duration(seconds, exact = false) {
    if (exact && validSeconds(seconds) && (!seconds || seconds >= 1)) {
      const n = Math.floor(seconds);
      return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(pad).join(':');
    }
    return durationParts(seconds).map(([digits, unit]) => unit ? digits + ' ' + unit : digits).join(' ');
  }

  function ratio(seconds, total) {
    return validSeconds(seconds) && validSeconds(total) && total > 0 ? Math.min(1, seconds / total) : 0;
  }
  function percent(value) {
    if (value <= 0) return '0%';
    if (value >= 1 - Number.EPSILON) return '100%';
    if (value < .001) return '<0.1%';
    return value > .999 ? '>99.9%' : (value * 100).toFixed(1) + '%';
  }

  // The native journal identifies apps by basename. Do not forward arbitrary display
  // strings, paths or window titles into tooltips, list labels or the exported image.
  const names = {
    '黑海岸终端': '黑海岸终端', 'black-shores-terminal': '黑海岸终端', blackshoresterminal: '黑海岸终端',
    'black-shores-arcade': '内置游乐场', '黑海岸游乐场': '内置游乐场',
    msedge: 'Microsoft Edge', chrome: 'Google Chrome', explorer: '文件资源管理器', notepad: '记事本',
    code: 'Visual Studio Code', devenv: 'Visual Studio', wechat: '微信', weixin: '微信', doubao: '豆包',
    feishu: '飞书', wps: 'WPS 文字', winword: 'Word', powerpnt: 'PowerPoint', windowsterminal: 'Windows 终端',
    cloudmusic: '网易云音乐', bilibili: '哔哩哔哩', obs64: 'OBS Studio', 'cockpit-tools': 'Cockpit Tools',
  };
  const shortNames = {code: 'VS Code', msedge: 'Edge', chrome: 'Chrome', explorer: '资源管理器', windowsterminal: '终端'};
  function identity(item, compact = false) {
    const raw = item?.exe;
    const exe = typeof raw === 'string' && /^[^\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]{1,251}\.exe$/i.test(raw) ? raw : '';
    const base = exe.slice(0, -4), key = base.toLowerCase();
    let label = typeof item?.label === 'string' && item.label.toLowerCase() === key ? item.label : base;
    if (Object.hasOwn(names, key)) label = names[key];
    if (compact && Object.hasOwn(shortNames, key)) label = shortNames[key];
    return {exe, label:label || '未知应用'};
  }
  const compactName = item => identity(item, true).label;

  // The summary and the full list use the same denominator, even during a search.
  function preview(target, data) {
    target.replaceChildren();
    if (!data?.rows?.length || (!data.enabled && target.id === 'hvAppRows')) {
      target.textContent = data?.warning ? '暂时无法读取完整记录。' : !data?.enabled ?
        '统计已关闭，可在「查看全部」中开启。' : '切换到其他应用后，这里会显示使用时长。';
      return;
    }
    for (const item of data.rows.slice(0, 3)) {
      const row = document.createElement('div');
      const name = identity(item, target.id === 'drTop').label, share = ratio(item.seconds, data.total);
      row.innerHTML = '<span></span><i aria-hidden="true"><b></b></i><strong></strong>';
      row.title = [name, duration(item.seconds), percent(share)].join(' · ');
      row.querySelector('span').textContent = name;
      row.querySelector('strong').textContent = duration(item.seconds, true);
      row.querySelector('b').style.width = share * 100 + '%';
      target.append(row);
    }
  }
  let havenTicket = 0;
  async function refreshHaven() {
    const total = document.getElementById('hvAppTotal'), rows = document.getElementById('hvAppRows');
    if (!total || !rows || !document.getElementById('tab-haven')?.classList.contains('active') ||
        document.hidden || document.documentElement.hasAttribute('data-window-hidden')) return;
    const ticket = ++havenTicket;
    const data = await api.report('apps', {period:'day'}).catch(() => null);
    if (ticket !== havenTicket) return;
    if (!data?.rows) { total.textContent = '暂时无法读取'; rows.replaceChildren(); return; }
    total.textContent = data.enabled ? duration(data.total) : '已关闭';
    if (data.enabled) {
      const count = document.createElement('small');
      count.textContent = data.rows.length + ' 款应用';
      total.append(count);
    }
    preview(rows, data);
  }
  window.refreshHavenUsage = refreshHaven;
  window.addEventListener('focus', refreshHaven);
  window.addEventListener('app-usage-changed', refreshHaven);
  setInterval(refreshHaven, 15000);
  refreshHaven();

  let current, rev = 0, ascending = false, saving = false;
  function selectRange(period) {
    for (const button of ranges) button.setAttribute('aria-pressed', String(period === button.dataset.range));
  }
  function empty(title, description, retry) {
    const node = document.createElement('div');
    node.className = 'ua-empty';
    node.setAttribute('role', 'listitem');
    node.innerHTML = '<b></b><p></p>';
    node.querySelector('b').textContent = title;
    node.querySelector('p').textContent = description;
    if (retry) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '重新读取';
      button.onclick = retry;
      node.append(button);
    }
    list.tabIndex = 0;
    list.replaceChildren(node);
  }
  function renderList(preserve = false) {
    const sort = $('uaSort');
    sort.dataset.order = ascending ? 'asc' : 'desc';
    sort.title = ascending ? '当前按时长升序，点击降序排列' : '当前按时长降序，点击升序排列';
    sort.setAttribute('aria-label', '前台时长，' + sort.title);
    if (!current) return;
    const filter = search.value.trim().toLowerCase();
    const active = preserve && list.contains(document.activeElement) ? document.activeElement.dataset.exe : null;
    const scroll = preserve ? list.scrollTop : 0;
    const frag = document.createDocumentFragment();
    let selected;
    // Keep the original time rank when reversing the view or filtering it.
    for (const [index, item] of current.rows.entries()) {
      const {exe, label} = identity(item), {seconds} = item;
      if (filter && ![exe, label, compactName(item)].some(value => value.toLowerCase().includes(filter))) continue;
      const row = document.createElement('div'), share = ratio(seconds, current.total);
      row.className = 'ua-grid ua-row';
      row.tabIndex = -1;
      row.dataset.exe = exe;
      row.setAttribute('role', 'listitem');
      row.innerHTML = '<span></span><div><b></b><small></small></div><div class="ua-part"><i aria-hidden="true"><em></em></i><span></span></div><time></time>';
      row.firstElementChild.textContent = pad(index + 1);
      row.querySelector('b').textContent = label;
      row.querySelector('small').textContent = label === '黑海岸终端' ? '含内置游乐场' : exe;
      row.title = [label, exe, duration(seconds), percent(share)].filter(Boolean).join(' · ');
      row.querySelector('em').style.width = share * 100 + '%';
      row.querySelector('.ua-part span').textContent = percent(share);
      row.querySelector('time').textContent = duration(seconds, true);
      row.querySelector('time').setAttribute('aria-label', duration(seconds));
      if (exe === active) selected = row;
      if (ascending) frag.prepend(row);
      else frag.append(row);
    }
    const count = frag.childElementCount;
    $('uaMatches').textContent = filter ? '应用 · 匹配 ' + count + ' 款' : '应用';
    if (!count) {
      if (filter) empty('没有匹配的应用', '换个关键词，或清空搜索查看全部。');
      else if (current.warning) empty('暂时无法读取记录', '请检查本机存储后重试。', () => read(current.period, current.date));
      else if (!current.enabled) empty('统计已关闭', '在下方开启统计，已有记录会保留。');
      else empty('这段时间还没有记录', '切换到其他应用后，前台时长会显示在这里。');
      return;
    }
    list.tabIndex = -1;
    const start = selected || frag.firstElementChild;
    start.tabIndex = 0;
    list.replaceChildren(frag);
    list.scrollTop = scroll;
    if (active != null) start.focus({preventScroll:true});
  }

  function show(data) {
    const preserve = current?.period === data.period && current.date === data.date;
    current = data;
    const day = $('uaDay');
    day.min = data.min;
    day.max = data.today;
    day.value = data.date;
    day.title = data.period === 'week' ? '选择近七天的截止日期' : '选择统计日期';
    day.setAttribute('aria-label', day.title);
    $('uaPrev').disabled = data.date <= data.min;
    $('uaNext').disabled = data.date >= data.today;
    day.disabled = search.disabled = false;
    $('uaSort').disabled = !data.rows.length;
    $('uaEnabled').disabled = saving;
    if (!saving) $('uaEnabled').checked = data.enabled;
    $('uaStatus').textContent = data.warning ? '部分记录未能读取或保存，请检查本机存储。' :
      !data.enabled ? '统计已关闭，历史记录保留在本机。' : '仅在本机记录前台进程名和时长，锁屏或睡眠时暂停。';
    const total = $('uaTotal');
    total.replaceChildren();
    for (const [digits, unit] of durationParts(data.total)) {
      const value = document.createElement('span');
      value.textContent = digits;
      total.append(value);
      if (unit) total.append(Object.assign(document.createElement('small'), {textContent:unit}));
    }
    total.setAttribute('aria-label', '前台总时长 ' + duration(data.total));
    const dates = data.start === data.date ? data.date : data.start + ' 至 ' + data.date;
    $('uaCount').textContent = dates.replaceAll('-', '.') + '　·　' + data.rows.length + ' 款应用';
    const chart = dialog.querySelector('.ua-distribution');
    chart.hidden = data.rows.length < 4 || !validSeconds(data.total) || !data.total;
    if (!chart.hidden) {
      const top = data.rows.slice(0, 3), stack = chart.querySelector('.ua-stack');
      stack.replaceChildren();
      let sum = 0;
      for (const item of top) {
        const share = ratio(item.seconds, data.total), bar = document.createElement('i');
        sum += share;
        bar.style.width = share * 100 + '%';
        bar.title = compactName(item) + ' · ' + percent(share);
        stack.append(bar);
      }
      chart.querySelector('strong').textContent = percent(sum);
    }
    selectRange(data.period);
    renderList(preserve);
  }
  async function read(period, date) {
    const ticket = ++rev;
    selectRange(period);
    list.setAttribute('aria-busy', 'true');
    $('uaStatus').textContent = '正在读取本机记录…';
    if (!current) empty('正在读取…', '正在汇总前台时长');
    const data = await api.report('apps', {period, date}).catch(() => null);
    if (!dialog.open || ticket !== rev) return;
    list.removeAttribute('aria-busy');
    if (!Array.isArray(data?.rows)) {
      $('uaStatus').textContent = current ? '读取失败，仍显示上次的记录。' : '未能读取本机记录。';
      if (current) { $('uaDay').value = current.date; selectRange(current.period); }
      else empty('暂时无法读取记录', '请稍后重试。', () => read(period, date));
      return;
    }
    show(data);
  }
  function open(data) {
    if (dialog.open) return;
    current = null;
    ascending = false;
    search.value = '';
    $('uaMatches').textContent = '应用';
    $('uaTotal').textContent = '—';
    $('uaTotal').removeAttribute('aria-label');
    $('uaCount').textContent = '';
    $('uaDay').value = '';
    $('uaEnabled').checked = false;
    dialog.querySelector('.ua-distribution').hidden = true;
    for (const control of [search, $('uaPrev'), $('uaNext'), $('uaDay'), $('uaEnabled'), $('uaSort')]) control.disabled = true;
    dialog.showModal();
    if (Array.isArray(data?.rows)) show(data);
    else read('day');
  }
  dialog.addEventListener('close', () => {
    rev++;
    current = null;
    list.removeAttribute('aria-busy');
    list.replaceChildren();
    refreshHaven();
  });
  $('uaClose').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  search.oninput = () => renderList();
  $('uaSort').onclick = () => { ascending = !ascending; renderList(); };
  dialog.addEventListener('keydown', e => {
    if (e.isComposing || e.altKey || e.metaKey) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'f' && !search.disabled) {
      e.preventDefault();
      search.focus();
      search.select();
      return;
    }
    if (e.target === search && e.key === 'Escape' && search.value) {
      e.preventDefault();
      search.value = '';
      renderList();
      return;
    }
    const row = e.target.closest('.ua-row');
    if (!row && !(e.target === search && e.key === 'ArrowDown')) return;
    const target = {ArrowDown:row ? row.nextElementSibling : list.firstElementChild,
      ArrowUp:row?.previousElementSibling, Home:list.firstElementChild, End:list.lastElementChild}[e.key];
    if (!target?.classList?.contains('ua-row')) return;
    e.preventDefault();
    list.querySelector('.ua-row[tabindex="0"]').tabIndex = -1;
    target.tabIndex = 0;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest'});
  });
  $('uaDay').onchange = () => {
    if (!current) return;
    if ($('uaDay').value && $('uaDay').validity.valid) read(current.period, $('uaDay').value);
    else $('uaDay').value = current.date;
  };
  $('uaToday').onclick = () => read(current?.period || 'day');
  for (const button of ranges) button.onclick = () => read(button.dataset.range, current?.date);
  function shift(days) {
    if (!current) return;
    const d = new Date(current.date + 'T12:00');
    d.setDate(d.getDate() + days);
    read(current.period, window.shoreLocalDay(d));
  }
  $('uaPrev').onclick = () => shift(-1);
  $('uaNext').onclick = () => shift(1);
  $('uaEnabled').onchange = async () => {
    const b = $('uaEnabled');
    b.disabled = saving = true;
    const result = await api.update({trackAppUsage:b.checked}).catch(() => null);
    saving = false;
    b.disabled = !current;
    if (!result?.ok) {
      b.checked = !!current?.enabled;
      $('uaStatus').textContent = '设置未能保存，请重试。';
      return;
    }
    if (current) read(current.period, current.date);
    window.dispatchEvent(new Event('app-usage-changed'));
  };
  window.addEventListener('focus', () => {
    if (dialog.open && current) read(current.period, current.date === current.today ? undefined : current.date);
  });
  window.ShoreUsage = {open, preview, duration, durationParts, compactName, ratio, percent};
})();
