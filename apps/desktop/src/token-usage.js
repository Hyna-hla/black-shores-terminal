'use strict';

(() => {
  const dialog = document.createElement('dialog');
  dialog.id = 'tokenUsageDialog';
  dialog.setAttribute('aria-labelledby', 'tuTitle');
  dialog.innerHTML = `
    <header class="tu-head">
      <div class="tu-title"><h2 id="tuTitle">Token 统计</h2><span class="tu-time" role="status"></span></div>
      <div class="tu-ranges" role="group" aria-label="统计范围">
        <button type="button" data-window="today">今日</button><button type="button" data-window="7d" aria-pressed="true">近 7 天</button>
        <button type="button" data-window="30d">近 30 天</button><button type="button" data-window="all">全部</button>
      </div>
      <button type="button" class="tu-refresh"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0-1.6 7M20 4v6h-6"/></svg>刷新</button>
      <button type="button" class="tu-close" aria-label="关闭 Token 统计"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </header>
    <div class="tu-scroll" tabindex="0" aria-label="用量详情">
      <p class="tu-error" role="alert" hidden></p>
      <p class="tu-busy" role="status">正在读取本机用量…</p>
      <div class="tu-body" hidden>
        <p class="tu-notice" role="status" hidden></p>
        <section class="tu-kpi" aria-label="用量摘要"></section>
        <section class="tu-trend">
          <div class="tu-line"><h3>每日趋势</h3><span class="tu-peak"></span></div>
          <div class="tu-plot"></div>
          <p class="tu-undated" hidden></p>
        </section>
        <section class="tu-distribution">
          <div class="tu-line"><h3>Harness 分布</h3><span class="tu-share"></span></div>
          <div class="tu-bar"></div>
          <table class="tu-harness" aria-label="各工具 Token 消耗">
            <thead><tr><th data-sort="name">Harness</th><th data-sort="share">占比</th><th data-sort="total">总 Token</th><th data-sort="input">输入</th><th data-sort="output">输出</th><th data-sort="cacheRead">缓存读 / 写</th><th data-sort="reasoning">推理</th><th data-sort="sessions">会话</th><th data-sort="costUsd">费用 USD</th><th>覆盖</th></tr></thead>
            <tbody></tbody>
          </table>
          <div class="tu-notes"></div>
        </section>
        <div class="tu-bottom">
          <section><div class="tu-line"><h3>模型排行</h3><span>用量前 10 · 仅已知模型</span></div>
            <table class="tu-models" aria-label="模型排行"><thead><tr><th data-sort="name">模型</th><th data-sort="total">总 Token</th><th data-sort="share">占总量</th></tr></thead><tbody></tbody></table>
            <p class="tu-empty" hidden>本时段没有带模型名的记录</p>
          </section>
          <section><div class="tu-line"><h3>数据源</h3><span class="tu-connected"></span></div><div class="tu-sources"></div></section>
        </div>
      </div>
    </div>
    <footer>
      <span class="tu-privacy"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v2"/></svg>本机只读 · 仅导出汇总</span>
      <span class="tu-feedback" role="status" aria-live="polite"></span>
      <div class="tu-actions" role="group" aria-label="导出当前范围的脱敏统计">
        <button type="button" data-export="copy" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8h12v13H8zM15 5V3H4v13h1"/></svg>复制汇总</button>
        <button type="button" data-export="json" disabled>导出 JSON</button>
        <button type="button" data-export="csv" disabled>导出 CSV</button>
      </div>
    </footer>
    <div class="tu-tip" role="tooltip" id="tuTip" aria-hidden="true"></div>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  const full = n => valid(n) ? n.toLocaleString('en-US') : '—';
  const short = n => {
    if (!valid(n) || n < 10000) return full(n);
    const [unit, scale] = n >= 1e12 ? ['T', 1e12] : n >= 1e9 ? ['B', 1e9] : n >= 1e6 ? ['M', 1e6] : ['K', 1e3];
    return Number((n / scale).toFixed(n / scale >= 100 ? 1 : 2)) + unit;
  };
  const usd = n => !Number.isFinite(n) || n < 0 ? '—' : n > 0 && n < 0.01 ? '<$0.01' :
    '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const compactUsd = n => n >= 10000 && valid(Math.round(n)) ? '$' + short(Math.round(n)) : usd(n);
  const percent = n => !Number.isFinite(n) || n < 0 || n > 1 ? '—' :
    n > 0 && n < .001 ? '<0.1%' : Number((n * 100).toFixed(1)) + '%';
  const share = (n, total) => valid(n) && total > 0 ? percent(n / total) : '—';
  const md = day => day.slice(5).replace('-', '/');
  const hasData = view => view.harnesses.some(h => h.total || h.coverage === 'inactive' || h.coverage === 'exact');
  const windowNames = { today: '今日', '7d': '近 7 天', '30d': '近 30 天', all: '全部' };
  const tools = { codex: 'Codex', claude: 'Claude Code', opencode: 'OpenCode', gemini: 'Gemini CLI', antigravity: 'Antigravity' };
  let report, pending, range = '7d', lastManual = -Infinity, failed = false;

  function metrics(v) {
    const t = v.total, rates = v.metrics || {};
    const kpi = $('.tu-kpi');
    kpi.replaceChildren();
    function stat(label, value, precise, caption, title) {
      const card = make('div'), amount = make('strong', '', value);
      amount.title = precise;
      if (title) card.title = title;
      card.append(make('span', '', label), amount);
      if (caption) card.append(make('small', '', caption));
      kpi.append(card);
      return card;
    }
    const n = hasData(v) ? t.total : null;
    const hero = stat('总 Token', n < 1e9 ? full(n) : short(n), full(n));
    const change = report.todayVsWeek;
    const label = Number.isFinite(change) ? (change > 0 ? '+' : change < 0 ? '−' : '') +
      (Math.abs(change) > 0 && Math.abs(change) < .001 ? '<0.1' : Number(Math.abs(change * 100).toFixed(1))) + '%' : '—';
    const delta = make('small', 'tu-delta', '今日较 7 日均值 ');
    delta.append(make('b', '', label));
    delta.title = '按含今日的近 7 个自然日计算。来源不完整或均值为零时不作比较。';
    hero.append(delta);
    stat('输入 Token', short(t.input), full(t.input), '缓存写入 ' + short(t.cacheWrite));
    stat('输出 Token', short(t.output), full(t.output), '会话 ' + (hasData(v) && v.harnesses.every(h => !h.total || valid(h.sessions))
      ? short(v.harnesses.reduce((sum, h) => sum + (h.sessions || 0), 0)) : '—'));
    stat('缓存命中率', percent(rates.cacheHitRate), percent(rates.cacheHitRate), '读取 ' + short(t.cacheRead),
      '缓存读取 ÷ 输入。仅统计同时提供两项计数的记录。');
    stat('推理输出占比', percent(rates.reasoningShare), percent(rates.reasoningShare), '推理 ' + short(t.reasoning),
      '推理 ÷ 含推理的输出。仅统计提供推理明细的记录。');
    if (t.costUsd != null || t.savingsUsd != null) {
      stat('估算费用 · USD', compactUsd(t.costUsd), usd(t.costUsd), '节省 ' + compactUsd(t.savingsUsd));
    }
  }

  // Uniformly spaced monotone Hermite interpolation. A local extremum has
  // zero tangent. Bounding both Bézier controls also bounds the whole segment.
  function spline(y) {
    const dx = 1000 / (y.length - 1);
    const slope = y.slice(1).map((v, i) => v - y[i]);
    const tangent = y.map((_, i) => {
      if (i === 0) return slope[0];
      if (i === y.length - 1) return slope[i - 1];
      const a = slope[i - 1], b = slope[i];
      return a * b <= 0 ? 0 : 2 * a * b / (a + b);
    });
    let d = 'M0 ' + y[0];
    for (let i = 1; i < y.length; i++) {
      const a = y[i - 1], b = y[i];
      const clamp = n => Math.max(Math.min(a, b), Math.min(Math.max(a, b), n));
      d += ' C' + ((i - 2 / 3) * dx) + ' ' + clamp(a + tangent[i - 1] / 3)
        + ' ' + ((i - 1 / 3) * dx) + ' ' + clamp(b - tangent[i] / 3) + ' ' + (i * dx) + ' ' + b;
    }
    return d;
  }

  const tip = $('.tu-tip'), scroll = $('.tu-scroll');
  const labels = ['输入', '输出', '缓存读取', '缓存写入', '推理', 'Harness', '主要模型'];
  const dateSlot = make('span', 'tu-date'), totalSlot = make('strong'), grid = make('div', 'tu-values');
  tip.append(dateSlot, totalSlot, grid);
  // Each field uses one clipped strip. Overlapping grid cells reserve the
  // tallest wrapped value, so one step always equals one full cell height.
  const slots = [dateSlot, totalSlot, ...labels.map(label => {
    const field = make('div'), value = make('b');
    field.append(make('span', '', label), value);
    grid.append(field);
    return value;
  })].map(element => {
    const track = make('span', 'tu-track');
    element.append(track);
    return { track, values: new Map() };
  });
  function reading({ x, y, date, row }) {
    const total = full(row.total) + ' Token';
    const details = [full(row.input), full(row.output), full(row.cacheRead), full(row.cacheWrite),
      full(row.reasoning), row.topHarness || '—', row.topModel || '—'];
    const cells = [date, total, ...details].map((text, i) => {
      const { track, values } = slots[i];
      if (!values.has(text)) {
        const cell = make('span', 'tu-value', text), offset = values.size * 100;
        cell.style.translate = '0 ' + offset + '%';
        cell.setAttribute('aria-hidden', 'true');
        track.append(cell);
        values.set(text, { cell, translate: '0 ' + -offset + '%' });
      }
      return values.get(text);
    });
    return { x, y, cells, text: [date, total, ...labels.map((label, i) => label + ' ' + details[i])].join('，') };
  }

  let activeChart, activeCells = [];
  const charts = new Map();
  function measureCharts() {
    if (!dialog.open || !charts.size) return;
    const parent = dialog.getBoundingClientRect(), body = scroll.getBoundingClientRect();
    const size = tip.getBoundingClientRect();
    for (const [chart, layout] of charts) layout.rect = chart.getBoundingClientRect();
    for (const layout of charts.values()) layout.update(parent, body, size);
  }
  const chartResize = new ResizeObserver(() => {
    // Transparent overlays still contribute to scrollable overflow on shrink.
    if (!activeChart) tip.style.removeProperty('translate');
    measureCharts();
  });
  function hideTip() {
    if (!activeChart) return;
    activeChart.classList.remove('tu-inspecting', 'tu-gliding');
    activeChart.removeAttribute('aria-describedby');
    tip.setAttribute('aria-hidden', 'true');
    activeChart = null;
  }
  function resetCharts() {
    hideTip();
    chartResize.disconnect();
    charts.clear();
    activeCells = [];
    for (const { track, values } of slots) {
      track.replaceChildren();
      values.clear();
    }
  }
  function inspect(chart, label, length, getPoint, nearest, initial = 0) {
    const guide = make('i', 'tu-guide'), point = make('i', 'tu-point');
    const band = chart.classList.contains('tu-stack');
    const readings = Array.from({ length }, (_, i) => reading(getPoint(i)));
    chart.append(guide, point);
    chart.tabIndex = 0;
    chart.setAttribute('role', 'slider');
    chart.setAttribute('aria-label', label + '，用左右方向键查看，Home 和 End 跳至首尾');
    chart.setAttribute('aria-valuemin', '0');
    chart.setAttribute('aria-valuemax', String(length - 1));
    let index;
    const bounds = { update: updateBounds };
    function updateBounds(parent, body, { width: w, height: h }) {
      const { rect } = bounds;
      const top = band ? (rect.top - h - 8 >= body.top ? rect.top - h - 8 : rect.bottom + 8)
        : rect.top + Math.min((rect.height - h) / 2, rect.height - h + 9);
      bounds.parent = parent;
      bounds.w = w;
      bounds.top = Math.max(8, Math.min(parent.height - h - 8,
        Math.max(body.top + 4, Math.min(body.bottom - h - 4, top)) - parent.top));
      position();
    }
    function position() {
      const { x, y } = readings[index], { rect, parent, w, top } = bounds;
      const dx = rect.width * x;
      point.style.setProperty('--tu-px', dx + 'px');
      point.style.setProperty('--tu-py', rect.height * y + 'px');
      guide.style.setProperty('--tu-px', dx + 'px');
      if (activeChart !== chart) return;
      const px = rect.left - parent.left + dx;
      const left = band ? px - w / 2 : px + 17 + w < parent.width - 12 ? px + 17 : px - w - 17;
      tip.style.translate = Math.max(12, Math.min(parent.width - w - 12, left)) + 'px ' + top + 'px';
    }
    charts.set(chart, bounds);
    chartResize.observe(chart);
    function select(i, show = true) {
      const next = Math.max(0, Math.min(length - 1, i));
      if (next === index && chart === activeChart) return;
      index = next;
      const { cells, text } = readings[index];
      chart.setAttribute('aria-valuenow', String(index));
      chart.setAttribute('aria-valuetext', text);
      if (!show) return;
      // Fade in at the first sample, then glide between selected samples.
      if (activeChart === chart) chart.classList.add('tu-gliding');
      else {
        hideTip();
        activeChart = chart;
        chart.classList.add('tu-inspecting');
        chart.setAttribute('aria-describedby', tip.id);
        tip.setAttribute('aria-hidden', 'false');
      }
      cells.forEach(({ cell, translate }, n) => {
        if (cell === activeCells[n]?.cell) return;
        activeCells[n]?.cell.setAttribute('aria-hidden', 'true');
        cell.removeAttribute('aria-hidden');
        slots[n].track.style.translate = translate;
      });
      activeCells = cells;
      position();
    }
    select(initial, false);
    function move(e) {
      const { rect } = bounds;
      if (rect?.width) select(nearest(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))));
    }
    chart.onpointerenter = e => { measureCharts(); move(e); };
    chart.onpointermove = chart.onpointerdown = move;
    chart.onfocus = () => { measureCharts(); select(index); };
    chart.onblur = chart.onpointercancel = () => { if (activeChart === chart) hideTip(); };
    chart.onpointerleave = () => { if (!chart.matches(':focus-visible')) chart.onblur(); };
    chart.onkeydown = e => {
      const i = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowDown: index - 1, ArrowUp: index + 1,
        Home: 0, End: length - 1 }[e.key];
      if (i != null) { e.preventDefault(); select(i); }
    };
  }
  scroll.addEventListener('scroll', () => { hideTip(); measureCharts(); }, { passive: true });
  // A centered dialog can move without changing any observed dimensions.
  window.addEventListener('resize', measureCharts);
  dialog.addEventListener('close', () => { if (!dialog.open) resetCharts(); });

  function trend(v) {
    const days = v.hourly || v.daily, last = days.length - 1, plot = $('.tu-plot');
    const label = d => d.hour || (last > 365 ? d.day.slice(2).replaceAll('-', '/') : md(d.day));
    $('.tu-trend h3').textContent = v.hourly ? '今日分时' : '每日趋势';
    const peak = days.reduce((best, d) => d.total > best.total ? d : best, { total: 0 });
    $('.tu-peak').textContent = peak.total ? '峰值  ' + label(peak) + '  ·  ' + full(peak.total) : '';
    const note = $('.tu-undated');
    const missing = v.hourly ? v.total.total - days.reduce((sum, d) => sum + d.total, 0) : v.undated;
    note.hidden = !(missing > 0);
    note.textContent = v.hourly ? '另有 ' + full(missing) + ' Token 只汇总到会话或日期，未分摊到小时。'
      : 'Antigravity 仅提供区间汇总，另有 ' + full(missing) + ' Token 未分摊到每日。';
    plot.replaceChildren();
    if (!peak.total) {
      plot.append(make('div', 'tu-nodata', missing ? (v.hourly ? '当前来源没有分时明细' : '当前来源没有逐日明细') :
        hasData(v) ? '本时段暂无 Token 记录' : '暂无可用的本机用量，使用支持的工具后可刷新查看。'));
      return;
    }
    const chart = make('div', 'tu-chart'), scale = make('div', 'tu-scale');
    const step = 10 ** Math.max(0, Math.floor(Math.log10(peak.total)) - 1);
    const ceiling = Math.ceil(peak.total / (step * 2)) * step * 2;
    const ys = days.map(d => 120 - d.total / ceiling * 120);
    const x = i => last ? i / last : .5;
    for (const n of [ceiling, ceiling / 2, 0]) scale.append(make('span', '', short(n)));
    const path = last ? spline(ys) : 'M500 ' + ys[0];
    chart.innerHTML = '<svg class="tu-curve" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><linearGradient id="tuAreaGradient" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="var(--tu-ink)" stop-opacity=".1"/>' +
      '<stop offset="1" stop-color="var(--tu-ink)" stop-opacity="0"/></linearGradient></defs>' +
      '<path class="tu-grid" d="M0 0H1000 M0 60H1000 M0 120H1000" vector-effect="non-scaling-stroke"/>' +
      (last ? '<path class="tu-area" fill="url(#tuAreaGradient)" d="' + path + ' L1000 120 H0 Z"/>' : '') +
      '<path class="tu-stroke" vector-effect="non-scaling-stroke" d="' + path + '"/></svg>';
    for (let i = last <= 7 ? 0 : last; i <= last; i++) {
      const dot = make('i', i === last ? 'tu-end' : 'tu-sample');
      dot.style.left = 100 * x(i) + '%';
      dot.style.top = ys[i] / 1.2 + '%';
      chart.append(dot);
    }
    inspect(chart, v.hourly ? '每小时 Token' : '每日 Token', days.length, i => {
      const d = days[i], key = d.hour || d.day;
      return { x: x(i), y: ys[i] / 120, date: d.hour ? v.daily[0].day + ' ' + d.hour : d.day,
        row: { ...v.breakdown?.[key], total: d.total } };
    }, fraction => Math.round(fraction * last), last);
    const axis = make('div', 'tu-axis');
    const ticks = Math.min(last, 6);
    for (let n = 0; n <= ticks; n++) {
      const i = ticks ? Math.round(n / ticks * last) : 0;
      const tick = make('span', '', label(days[i]));
      tick.style.left = x(i) * 100 + '%';
      axis.append(tick);
    }
    plot.append(scale, chart, axis);
  }

  function segments(v, active) {
    const bar = $('.tu-bar');
    bar.replaceChildren();
    bar.hidden = !active.length;
    if (!active.length) return;
    const chart = make('div', 'tu-stack');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    let start = 0;
    const parts = active.map((h, i) => {
      const width = h.total / v.total.total;
      const rect = document.createElementNS(svg.namespaceURI, 'rect');
      rect.setAttribute('x', start * 100 + '%');
      rect.setAttribute('width', width * 100 + '%');
      rect.setAttribute('height', '100%');
      rect.setAttribute('fill', 'var(--tu-tone' + i + ')');
      svg.append(rect);
      start += width;
      return { x: start - width / 2, end: start };
    });
    chart.append(svg);
    const first = v.daily[0]?.day, last = v.daily.at(-1)?.day;
    const date = first === last ? first : first + ' — ' + last;
    inspect(chart, 'Harness 分布', active.length, i => ({
      x: parts[i].x, y: .5, date, row: { ...active[i], topHarness: active[i].name }
    }), x => {
      const i = parts.findIndex(p => x < p.end);
      return i === -1 ? parts.length - 1 : i;
    });
    bar.append(chart);
  }

  const sortState = new Map();
  for (const table of dialog.querySelectorAll('table')) {
    sortState.set(table, { key: 'total', dir: -1 });
    for (const th of table.querySelectorAll('[data-sort]')) {
      const button = make('button', '', th.textContent);
      button.type = 'button';
      th.scope = 'col';
      button.append(make('i'));
      th.replaceChildren(button);
      button.onclick = () => {
        if (!report) return;
        const order = sortState.get(table), key = th.dataset.sort;
        order.dir = order.key === key ? -order.dir : key === 'name' ? 1 : -1;
        order.key = key;
        const v = report.ranges[range];
        if (table.matches('.tu-harness')) harnessRows(v);
        else modelRows(v);
      };
    }
  }
  const collator = new Intl.Collator('zh-CN', { numeric: true });
  function sorted(table, rows) {
    const { key, dir } = sortState.get(table);
    for (const th of table.querySelectorAll('[data-sort]')) {
      if (th.dataset.sort === key) th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
      th.firstChild.title = '按' + th.textContent + (th.dataset.sort === key ? dir === 1 ? '降序' : '升序' : th.dataset.sort === 'name' ? '升序' : '降序');
    }
    const field = key === 'share' ? 'total' : key;
    return [...rows].sort((a, b) => {
      if (field === 'name') return dir * collator.compare(a.name, b.name);
      const l = a.total || a.coverage === 'inactive' ? a[field] : null;
      const r = b.total || b.coverage === 'inactive' ? b[field] : null;
      if (l == null || r == null) return Number(l == null) - Number(r == null);
      return dir * (l - r);
    });
  }
  const coverage = { exact: '精确', mixed: '精确 + 估算', estimated: '估算', fallback: '索引补录',
    inactive: '本期无记录', empty: '未检测到', stale: '旧快照', missing: '缺少本期汇总', proxy: '代理账本', unavailable: '暂不可用' };
  function harnessRows(v) {
    const table = $('.tu-harness'), tbody = table.tBodies[0];
    const headings = [...table.tHead.rows[0].cells].map(th => th.textContent);
    const active = v.harnesses.filter(h => h.total);
    const lines = sorted(table, v.harnesses);
    tbody.replaceChildren();
    // A proxy request ledger is always pinned below the billed sources.
    if (v.proxy.requests) lines.push({ ...v.proxy, id: 'proxy', name: 'Codex 代理', coverage: 'proxy' });
    for (const h of lines) {
      const proxy = h.id === 'proxy', row = make('tr', proxy ? 'tu-ledger' : '');
      const swatch = make('i', 'tu-swatch');
      if (h.total && !proxy) swatch.style.background = 'var(--tu-tone' + active.indexOf(h) + ')';
      const name = make('th', '', h.name);
      name.scope = 'row';
      name.prepend(swatch);
      row.append(name);
      function cell(text, title) {
        const td = make('td', '', text);
        td.dataset.label = headings[row.cells.length];
        if (title) td.title = title;
        row.append(td);
      }
      const known = h.total || ['inactive', 'exact'].includes(h.coverage);
      cell(proxy || !known ? '—' : share(h.total, v.total.total));
      for (const key of ['total', 'input', 'output']) cell(known ? short(h[key]) : '—', known ? full(h[key]) : '');
      cell(h.cacheRead == null && h.cacheWrite == null ? '—' : short(h.cacheRead) + ' / ' + short(h.cacheWrite),
        '读取 ' + full(h.cacheRead) + ' · 写入 ' + full(h.cacheWrite));
      cell(short(h.reasoning), full(h.reasoning));
      cell(proxy ? short(h.requests) + ' 次' : known ? short(h.sessions) : '—');
      cell(compactUsd(h.costUsd), usd(h.costUsd));
      const src = report.sources.find(s => s.id === h.id);
      cell(coverage[h.coverage === 'empty' && src?.status === 'unavailable' ? 'unavailable' : h.coverage] || '—');
      tbody.append(row);
    }
  }

  function distribution(v) {
    const notes = $('.tu-notes'), lines = v.harnesses, total = v.total.total;
    const active = lines.filter(h => h.total);
    $('.tu-share').textContent = active.length ? active.length + ' 个工具有用量' : '暂无用量';
    segments(v, active);
    harnessRows(v);
    notes.replaceChildren();
    const hints = [];
    if (v.proxy.requests) hints.push('代理账本按请求另列，不计入总量和费用。');
    const fallback = lines.find(h => h.fallbackSessions)?.fallbackSessions;
    if (fallback || lines.some(h => h.id === 'opencode' && h.sessions)) {
      const labels = [];
      if (fallback) labels.push('Codex 索引补录的 ' + fallback + ' 个会话');
      if (lines.some(h => h.id === 'opencode' && h.sessions)) labels.push('OpenCode 会话');
      hints.push(labels.join('与') + '按最后活跃日归入统计。');
    }
    if (v.total.costUsd != null && v.total.pricedTokens < total) hints.push('费用仅含提供估价的记录。');
    const ag = v.antigravity;
    if (ag) {
      const stale = lines.find(h => h.id === 'antigravity').coverage === 'stale';
      const title = 'Antigravity · ' + ag.day + (stale ? ' 的旧快照，未计入本期' :
        ' · 精确 ' + full(ag.exact.totalTokens) + ' / 估算 ' + full(ag.estimated.totalTokens) + ' Token');
      const detail = make('details');
      detail.append(make('summary', '', title));
      if (stale) detail.append(make('p', '', '快照用量　精确 ' + full(ag.exact.totalTokens) + ' / 估算 ' + full(ag.estimated.totalTokens) + ' Token'));
      detail.append(make('p', '', '精确覆盖 ' + (ag.exactCoveragePercent == null ? '—' : ag.exactCoveragePercent + '%')
        + ' · 活跃 ' + full(ag.activeDays) + ' 天 · ' + full(ag.totalTurns) + ' 轮，其中估算 ' + full(ag.estimated.estimatedTurnCount)
        + ' 轮 · 桌面 ' + full(ag.desktopConversations) + ' / CLI ' + full(ag.cliConversations)
        + ' / Swarm ' + full(ag.swarmConversations) + ' / 子代理 ' + full(ag.subagentConversations) + ' 个会话'));
      notes.append(detail);
    }
    if (hints.length) notes.append(make('p', '', hints.join(' ')));
  }

  function modelRows(v) {
    const table = $('.tu-models'), models = table.tBodies[0];
    models.replaceChildren();
    table.hidden = !v.models.length;
    $('.tu-empty').hidden = !!v.models.length;
    sorted(table, v.models).forEach(model => {
      const row = make('tr'), name = make('th', '', model.name);
      name.scope = 'row';
      name.prepend(make('span', '', String(v.models.indexOf(model) + 1).padStart(2, '0')));
      const amount = make('td', '', short(model.total));
      amount.title = full(model.total);
      row.append(name, amount, make('td', '', share(model.total, v.total.total)));
      models.append(row);
    });
  }

  const issues = { permission: '无读取权限', invalid: '部分记录损坏或格式不支持', limit: '记录过多，已停止读取' };
  function breakdown(v) {
    modelRows(v);
    const sources = $('.tu-sources');
    sources.replaceChildren();
    const connected = report.sources.filter(s => s.status === 'connected').length;
    $('.tu-connected').textContent = connected + ' / ' + report.sources.length + ' 已接入';
    for (const [status, label] of [['connected', '已接入'], ['unavailable', '暂不可用'], ['empty', '未检测到']]) {
      const items = report.sources.filter(s => s.status === status);
      if (!items.length) continue;
      const group = make('div', 'tu-source-' + status);
      group.append(make('strong', '', label));
      const list = make('div');
      for (const s of items) {
        let text = s.name;
        if (s.note) text += '（' + s.note + '）';
        if (s.failed) text += '（' + (issues[s.problem] || '部分记录无法读取') + '）';
        list.append(make('span', '', text));
      }
      group.append(list);
      sources.append(group);
    }
  }

  // Rebuild the export from a closed list of aggregate columns. Never serialize
  // the IPC report, source diagnostics, storage metadata, or arbitrary labels.
  const columns = ['total', 'input', 'output', 'cacheRead', 'cacheWrite', 'reasoning'];
  function counts(row) {
    return Object.fromEntries(columns.map(k => [k, valid(row[k]) ? row[k] : null]));
  }
  function safeModel(name) {
    return typeof name === 'string' && name.length <= 96 &&
      /^(?:[a-z0-9][\w.-]{0,31}\/)?[a-z0-9][\w.:-]*$/i.test(name) &&
      !/(?:sk-|gh[pousr]_|github_pat_|AIza|eyJ|xox[baprs]-|AKIA|api[_-]?key|oauth|bearer|cookie|password|secret|token\b|token_|[a-z\d]{32}|\.\.|^(?:users?|home|private|tmp|var|etc|root|documents|desktop|appdata)\/|\.(?:jsonl?|db|sqlite|log|txt|pem|key)$)/i.test(name);
  }
  function exportText(v, csv) {
    const total = counts(v.total);
    if (!hasData(v)) total.total = null;
    const harnesses = Object.fromEntries(v.harnesses.filter(h => Object.hasOwn(tools, h.id) &&
      (h.total || ['inactive', 'exact'].includes(h.coverage))).map(h => [h.id, counts(h)]));
    const models = v.models.filter(m => safeModel(m.name)).map(m => ({ name: m.name, ...counts(m) }));
    if (!csv) return JSON.stringify({ total, harnesses, models }, null, 2);
    // All variable strings match safeModel or a fixed tool ID. No leading
    // spreadsheet formulas, delimiters, line breaks or free-form fields.
    const row = (kind, name, data) => [kind, name, ...columns.map(key => data[key])].join(',');
    return [['group', 'name', ...columns].join(','), row('total', '', total),
      ...Object.entries(harnesses).map(([id, h]) => row('harness', id, h)),
      ...models.map(m => row('model', m.name, m))].join('\r\n') + '\r\n';
  }
  let feedbackTimer;
  function feedback(text) {
    clearTimeout(feedbackTimer);
    $('.tu-feedback').textContent = text;
    if (text) feedbackTimer = setTimeout(() => feedback(''), 3500);
  }
  async function exportUsage(format) {
    if (!report) return;
    const copy = format === 'copy', csv = format === 'csv';
    try {
      const content = exportText(report.ranges[range], csv);
      if (copy) {
        await navigator.clipboard.writeText(content);
        feedback('已复制汇总 JSON');
      } else {
        const url = URL.createObjectURL(new Blob([content], { type: csv ? 'text/csv;charset=utf-8' : 'application/json' }));
        const link = make('a');
        try {
          link.download = 'token-usage-' + range + '.' + format;
          link.href = url;
          dialog.append(link);
          link.click();
          feedback('已请求导出 ' + format.toUpperCase());
        } finally {
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      }
    } catch { feedback(copy ? '复制失败，可导出 JSON' : '导出失败，请重试'); }
  }

  function render() {
    resetCharts();
    for (const button of dialog.querySelectorAll('[data-window]')) button.setAttribute('aria-pressed', String(button.dataset.window === range));
    if (!report) return;
    const v = report.ranges[range];
    $('.tu-busy').hidden = true;
    $('.tu-body').hidden = false;
    const damaged = report.sources.filter(s => s.failed);
    const notices = [];
    if (damaged.length) {
      const reason = damaged.some(s => s.problem === 'permission') ? '部分目录没有读取权限' :
        damaged.some(s => s.problem === 'limit') ? '部分日志超过扫描上限' : '部分日志无法读取';
      notices.push(reason + '，已保留可用统计。详情见数据源。');
    }
    if (!report.cache.saved) notices.push('缓存未保存，下次会重新扫描。');
    const note = $('.tu-notice');
    note.hidden = !notices.length;
    note.textContent = notices.join(' ');
    metrics(v);
    trend(v);
    distribution(v);
    breakdown(v);
    for (const el of [dialog, scroll, tip]) chartResize.observe(el);
    for (const button of dialog.querySelectorAll('[data-export]')) button.disabled = !hasData(v);
    const scanned = new Date(report.scannedAt);
    $('.tu-time').textContent = '更新于 ' + scanned.toLocaleTimeString('zh-CN', { hour12: false });
    $('.tu-time').title = scanned.toLocaleString('zh-CN');
  }

  function summary() {
    const today = report?.ranges.today;
    const value = today && hasData(today) ? today.total.total : null;
    const text = value == null ? (report ? '暂无记录' : failed ? '暂不可用' : '读取中…') : short(value);
    const title = (value == null ? text : '今日 ' + full(value) + ' Token') + (failed && report ? ' · 上次结果' : '');
    const el = document.getElementById('hvTokenTotal');
    if (el) {
      el.textContent = text;
      el.title = title;
      el.classList.toggle('tu-muted', value == null);
    }
    const account = document.querySelector('#tab-accounts .ac-title [data-token-usage]');
    if (account) {
      let badge = account.querySelector('.tu-badge');
      if (!badge) {
        badge = make('span', 'tu-badge');
        account.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 15V9m5 6V4m5 11V7m4 8H2"/></svg>');
        account.append(badge);
      }
      badge.textContent = value == null ? text : '今日 ' + text;
      account.title = title + ' · 打开近 7 天统计';
    }
  }
  function refresh(force = false) {
    if (pending) return pending;
    if (force) {
      if (performance.now() - lastManual < 750) return;
      lastManual = performance.now();
    } else if (report && !failed && Date.now() - report.scannedAt < 60000 &&
        window.shoreLocalDay(report.scannedAt) === window.shoreLocalDay()) {
      summary();
      return;
    }
    $('.tu-refresh').disabled = true;
    $('.tu-scroll').setAttribute('aria-busy', 'true');
    $('.tu-time').textContent = '正在扫描…';
    $('.tu-error').hidden = true;
    $('.tu-busy').hidden = !!report;
    pending = (async () => {
      try {
        const result = await Promise.resolve().then(() => window.settingsAPI.tokenUsage());
        if (!result?.cache || !Number.isFinite(result.scannedAt) || !Array.isArray(result.sources) ||
            !Object.keys(windowNames).every(key => {
              const v = result.ranges?.[key];
              return v?.total && v.proxy && Array.isArray(v.daily) && v.daily.length && Array.isArray(v.harnesses) && Array.isArray(v.models);
            })) throw Error();
        report = result;
        failed = false;
        if (dialog.open) render();
      } catch {
        failed = true;
        $('.tu-error').textContent = '暂时无法读取本机用量，请稍后刷新。' + (report ? ' 已保留上次结果。' : '');
        $('.tu-error').hidden = false;
        $('.tu-time').textContent = '扫描未完成';
        $('.tu-busy').hidden = true;
      } finally {
        $('.tu-refresh').disabled = false;
        $('.tu-scroll').removeAttribute('aria-busy');
        pending = null;
        summary();
      }
    })();
    return pending;
  }

  function refreshVisible() {
    if (!document.hidden && !document.documentElement.hasAttribute('data-window-hidden') &&
        document.querySelector('#tab-haven.active #hvTokenTotal, #tab-accounts.active [data-token-usage]')) refresh();
  }
  window.refreshHavenTokens = refreshVisible;
  window.addEventListener('focus', refreshVisible);
  document.addEventListener('visibilitychange', refreshVisible);
  const accounts = document.getElementById('tab-accounts');
  if (accounts) new MutationObserver(refreshVisible).observe(accounts, { attributes: true, attributeFilter: ['class'] });
  refreshVisible();
  document.addEventListener('click', e => {
    const entry = e.target.closest('[data-token-usage]');
    if (!entry) return;
    range = entry.closest('#tab-haven') ? 'today' : '7d';
    if (!dialog.open) dialog.showModal();
    $('[data-window="' + range + '"]').focus({ preventScroll: true });
    $('.tu-scroll').scrollTop = 0;
    feedback('');
    render();
    refresh();
  });
  dialog.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' && activeChart) { e.preventDefault(); hideTip(); }
  });
  dialog.addEventListener('click', e => {
    const button = e.target.closest('[data-window]'), action = e.target.closest('[data-export]');
    if (button) {
      range = button.dataset.window;
      $('.tu-scroll').scrollTop = 0;
      feedback('');
      render();
    } else if (action) exportUsage(action.dataset.export);
    else if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    }
  });
  $('.tu-close').onclick = () => dialog.close();
  $('.tu-refresh').onclick = () => refresh(true);
})();
