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
      <p class="tu-busy">正在读取本机用量…</p>
      <div class="tu-body" hidden>
        <div class="tu-kpi"></div>
        <section class="tu-trend">
          <div class="tu-line"><h3>每日趋势</h3><span class="tu-peak"></span></div>
          <div class="tu-plot"></div>
          <p class="tu-undated" hidden></p>
        </section>
        <section class="tu-distribution">
          <div class="tu-line"><h3>Harness 分布</h3><span class="tu-share"></span></div>
          <div class="tu-bar" aria-hidden="true"></div>
          <table class="tu-harness" aria-label="各工具 Token 消耗">
            <thead><tr><th>Harness</th><th>占比</th><th>总 Token</th><th>输入</th><th>输出</th><th>缓存读 / 写</th><th>推理</th><th>会话</th><th>费用 USD</th><th>覆盖</th></tr></thead>
            <tbody></tbody>
          </table>
          <div class="tu-notes"></div>
        </section>
        <div class="tu-bottom">
          <section><div class="tu-line"><h3>模型排行</h3><span>按已知模型统计</span></div>
            <table class="tu-models" aria-label="模型排行"><thead><tr><th>模型</th><th>总 Token</th><th>占总量</th></tr></thead><tbody></tbody></table>
            <p class="tu-empty" hidden>本时段没有带模型名的记录</p>
          </section>
          <section><div class="tu-line"><h3>数据源</h3><span class="tu-connected"></span></div><div class="tu-sources"></div></section>
        </div>
      </div>
    </div>
    <footer><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v2"/></svg>本机只读 · 零凭证读取 · 零外网</footer>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const full = n => n == null ? '—' : n.toLocaleString('en-US');
  const short = n => {
    if (n == null || n < 10000) return full(n);
    const [unit, scale] = n >= 1e12 ? ['T', 1e12] : n >= 1e9 ? ['B', 1e9] : n >= 1e6 ? ['M', 1e6] : ['K', 1e3];
    return Number((n / scale).toFixed(n / scale >= 100 ? 1 : 2)) + unit;
  };
  const usd = n => n == null ? '—' : n > 0 && n < 0.01 ? '<$0.01' :
    '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const share = (n, total) => !total || !n ? '—' : n / total < 0.001 ? '<0.1%' : Number((n / total * 100).toFixed(1)) + '%';
  const md = day => day.slice(5).replace('-', '/');
  const hasData = view => view.harnesses.some(h => h.total || h.coverage === 'inactive' || h.coverage === 'exact');
  let report, pending, range = '7d';

  function metrics(v) {
    const t = v.total;
    const items = [['总 Token', hasData(v) ? t.total : null], ['输入', t.input], ['输出', t.output], ['推理 / 思考', t.reasoning], ['缓存读取', t.cacheRead]];
    if (t.costUsd != null || t.savingsUsd != null) items.push(['估算费用 · USD', t.costUsd]);
    const kpi = $('.tu-kpi');
    kpi.replaceChildren();
    items.forEach(([title, value], i) => {
      const box = make('div');
      const amount = make('strong', '', i === 5 ? usd(value) : !i && value < 1e10 ? full(value) : short(value));
      amount.title = i === 5 ? usd(value) : full(value);
      box.append(make('span', '', title), amount);
      if (i === 5 && t.savingsUsd != null) box.append(make('small', '', '缓存节省 ' + usd(t.savingsUsd)));
      kpi.append(box);
    });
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

  function trend(v) {
    const days = v.hourly || v.daily, last = days.length - 1, plot = $('.tu-plot');
    const label = d => d.hour || (last > 365 ? d.day.slice(2).replaceAll('-', '/') : md(d.day));
    $('.tu-trend h3').textContent = v.hourly ? '今日分时' : '每日趋势';
    const peak = days.reduce((best, d) => d.total > best.total ? d : best);
    $('.tu-peak').textContent = peak.total ? '峰值  ' + label(peak) + '  ·  ' + full(peak.total) : '';
    const note = $('.tu-undated');
    const missing = v.hourly ? v.total.total - days.reduce((sum, d) => sum + d.total, 0) : v.undated;
    note.hidden = !missing;
    note.textContent = v.hourly ? '仅汇总到会话或日期的 ' + full(missing) + ' Token 已计入总量，未分摊到小时。'
      : 'Antigravity 仅提供区间汇总，' + full(missing) + ' Token 已计入总量，未分摊到每日。';
    plot.replaceChildren();
    if (!peak.total) {
      plot.append(make('div', 'tu-nodata', missing ? (v.hourly ? '当前来源没有分时明细' : '当前来源没有逐日明细') : '本时段暂无 Token 记录'));
      return;
    }
    if (!last) {
      plot.append(make('div', 'tu-nodata', label(peak) + '  ·  ' + full(peak.total) + ' Token　仅有一个时间点'));
      return;
    }
    const chart = make('div', 'tu-chart');
    chart.tabIndex = 0;
    chart.setAttribute('role', 'slider');
    chart.setAttribute('aria-label', (v.hourly ? '每小时' : '每日') + ' Token，按左右方向键查看');
    chart.setAttribute('aria-valuemin', '0');
    chart.setAttribute('aria-valuemax', String(last));
    const ys = days.map(d => 120 - d.total / peak.total * 110);
    const path = spline(ys);
    chart.innerHTML = `<svg class="tu-curve" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
      <path class="tu-area" d="${path} L1000 120 H0 Z"/><path class="tu-stroke" vector-effect="non-scaling-stroke" d="${path}"/>
      </svg><i class="tu-end"></i><i class="tu-guide" hidden></i><i class="tu-point" hidden></i><span class="tu-tip" hidden></span>`;
    const x = i => 100 * i / last;
    const place = (el, i) => { el.style.left = x(i) + '%'; el.style.top = ys[i] / 1.2 + '%'; };
    place(chart.querySelector('.tu-end'), last);
    const point = chart.querySelector('.tu-point'), guide = chart.querySelector('.tu-guide'), tip = chart.querySelector('.tu-tip');
    let index = last;
    function show(i, visible = true) {
      index = Math.min(last, Math.max(0, i));
      const d = days[index];
      tip.textContent = (d.hour || d.day) + '  ·  ' + full(d.total) + ' Token';
      chart.setAttribute('aria-valuenow', String(index));
      chart.setAttribute('aria-valuetext', tip.textContent);
      point.hidden = guide.hidden = tip.hidden = !visible;
      if (!visible) return;
      place(point, index);
      guide.style.left = x(index) + '%';
      const half = tip.offsetWidth / 2;
      tip.style.left = Math.max(half, Math.min(chart.clientWidth - half, chart.clientWidth * x(index) / 100)) + 'px';
      tip.style.top = ys[index] < 48 ? 'auto' : '0';
      tip.style.bottom = ys[index] < 48 ? '0' : 'auto';
    }
    show(last, false);
    function pointer(e) {
      const rect = chart.getBoundingClientRect();
      show(Math.round((e.clientX - rect.left) / rect.width * last));
    }
    chart.onpointermove = chart.onpointerdown = pointer;
    chart.onpointerleave = () => show(index, false);
    chart.onfocus = () => show(index);
    chart.onblur = () => show(index, false);
    chart.onkeydown = e => {
      const i = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[e.key];
      if (i != null) { e.preventDefault(); show(i); }
    };
    const axis = make('div', 'tu-axis');
    const ticks = Math.min(last, 6);
    for (let n = 0; n <= ticks; n++) {
      const i = Math.round(n / ticks * last);
      const tick = make('span', '', label(days[i]));
      tick.style.left = x(i) + '%';
      axis.append(tick);
    }
    plot.append(chart, axis);
  }
  const coverage = { exact: '精确', mixed: '精确 + 估算', estimated: '估算', fallback: '索引补录',
    inactive: '本期无记录', empty: '未检测到', stale: '旧快照', missing: '缺少本期汇总', proxy: '代理账本', unavailable: '暂不可用' };
  function distribution(v) {
    const bar = $('.tu-bar'), tbody = $('.tu-harness tbody'), notes = $('.tu-notes');
    const headings = [...$('.tu-harness thead').querySelectorAll('th')].map(th => th.textContent);
    const active = v.harnesses.filter(h => h.total);
    const total = v.total.total;
    $('.tu-share').textContent = active.length ? active.length + ' 个工具有用量' : '暂无用量';
    bar.replaceChildren();
    tbody.replaceChildren();
    notes.replaceChildren();
    const lines = [...v.harnesses];
    if (v.proxy.requests) lines.push({ ...v.proxy, id: 'proxy', name: 'Codex 代理', coverage: 'proxy' });
    for (const [i, h] of lines.entries()) {
      const proxy = h.id === 'proxy', row = make('tr', proxy ? 'tu-ledger' : '');
      const swatch = make('i', 'tu-swatch');
      if (h.total && !proxy) {
        const segment = make('i');
        swatch.style.background = segment.style.background = 'var(--tu-tone' + i + ')';
        segment.style.width = (100 * h.total / total) + '%';
        bar.append(segment);
      }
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
      cell(proxy ? '—' : share(h.total, total));
      for (const key of ['total', 'input', 'output']) cell(h.total ? short(h[key]) : '—', full(h[key]));
      cell(h.cacheRead == null ? '—' : short(h.cacheRead) + ' / ' + short(h.cacheWrite),
        '读取 ' + full(h.cacheRead) + ' · 写入 ' + full(h.cacheWrite));
      cell(short(h.reasoning), full(h.reasoning));
      cell(proxy ? short(h.requests) + ' 次' : h.sessions ? short(h.sessions) : '—');
      cell(usd(h.costUsd));
      const src = report.sources.find(s => s.id === h.id);
      cell(coverage[h.coverage === 'empty' && src?.status === 'unavailable' ? 'unavailable' : h.coverage]);
      tbody.append(row);
    }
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
      detail.append(make('p', '', '精确覆盖 ' + (ag.exactCoveragePercent == null ? '—' : full(ag.exactCoveragePercent) + '%')
        + ' · 活跃 ' + full(ag.activeDays) + ' 天 · ' + full(ag.totalTurns) + ' 轮，其中估算 ' + full(ag.estimated.estimatedTurnCount)
        + ' 轮 · 桌面 ' + full(ag.desktopConversations) + ' / CLI ' + full(ag.cliConversations)
        + ' / Swarm ' + full(ag.swarmConversations) + ' / 子代理 ' + full(ag.subagentConversations) + ' 个会话'));
      notes.append(detail);
    }
    if (hints.length) notes.append(make('p', '', hints.join(' ')));
  }

  function breakdown(v) {
    const models = $('.tu-models tbody');
    models.replaceChildren();
    $('.tu-models').hidden = !v.models.length;
    $('.tu-empty').hidden = !!v.models.length;
    v.models.forEach((model, i) => {
      const row = make('tr'), name = make('th', '', model.name);
      name.scope = 'row';
      name.prepend(make('span', '', String(i + 1).padStart(2, '0')));
      const amount = make('td', '', short(model.total));
      amount.title = full(model.total);
      row.append(name, amount, make('td', '', share(model.total, v.total.total)));
      models.append(row);
    });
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
        else if (s.failed) text += status === 'connected' ? '（部分记录无法读取）' : '（读取失败）';
        list.append(make('span', '', text));
      }
      group.append(list);
      sources.append(group);
    }
  }

  function render() {
    for (const button of dialog.querySelectorAll('[data-window]')) button.setAttribute('aria-pressed', String(button.dataset.window === range));
    if (!report) return;
    const v = report.ranges[range];
    $('.tu-busy').hidden = true;
    $('.tu-body').hidden = false;
    metrics(v);
    trend(v);
    distribution(v);
    breakdown(v);
    $('.tu-time').textContent = '上次扫描 ' + new Date(report.scannedAt).toLocaleTimeString('zh-CN', { hour12: false });
    $('.tu-time').title = new Date(report.scannedAt).toLocaleString('zh-CN');
  }

  function summary() {
    const el = document.getElementById('hvTokenTotal');
    if (!el) return;
    const value = report && hasData(report.ranges.today) ? report.ranges.today.total.total : null;
    el.textContent = value == null ? (report ? '暂无统计' : '暂不可用') : short(value);
    el.title = value == null ? '' : full(value) + ' Token';
  }
  async function refresh(force = false) {
    if (pending) return pending;
    if (!force && report && Date.now() - report.scannedAt < 60000 &&
        window.shoreLocalDay(report.scannedAt) === window.shoreLocalDay()) {
      summary();
      if (dialog.open) render();
      return;
    }
    $('.tu-refresh').disabled = true;
    $('.tu-time').textContent = '正在扫描…';
    $('.tu-error').hidden = true;
    pending = (async () => {
      try {
        const result = await Promise.resolve().then(() => window.settingsAPI.tokenUsage());
        if (!result?.ranges?.today) throw Error();
        report = result;
        if (!report.cache.saved) {
          $('.tu-error').textContent = '用量已读取。本次缓存未能保存，下次将重新扫描。';
          $('.tu-error').hidden = false;
        }
        if (dialog.open) render();
      } catch {
        $('.tu-error').textContent = '暂时无法读取本机用量，请稍后刷新。' + (report ? ' 当前保留上次结果。' : '');
        $('.tu-error').hidden = false;
        $('.tu-time').textContent = '扫描未完成';
        $('.tu-busy').hidden = true;
        if (report && dialog.open) render();
      } finally {
        summary();
        $('.tu-refresh').disabled = false;
        pending = null;
      }
    })();
    return pending;
  }

  function refreshHaven() {
    if (!document.hidden && !document.documentElement.hasAttribute('data-window-hidden') &&
        document.querySelector('#tab-haven.active #hvTokenTotal')) refresh();
  }
  window.refreshHavenTokens = refreshHaven;
  window.addEventListener('focus', refreshHaven);
  document.addEventListener('visibilitychange', refreshHaven);
  document.addEventListener('click', e => {
    const entry = e.target.closest('[data-token-usage]');
    if (!entry) return;
    range = entry.closest('#tab-haven') ? 'today' : '7d';
    if (!dialog.open) dialog.showModal();
    $('.tu-scroll').scrollTop = 0;
    render();
    refresh();
  });
  dialog.addEventListener('keydown', e => e.stopPropagation());
  dialog.addEventListener('click', e => {
    const button = e.target.closest('[data-window]');
    if (button) {
      range = button.dataset.window;
      $('.tu-scroll').scrollTop = 0;
      render();
    } else if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    }
  });
  $('.tu-close').onclick = () => dialog.close();
  $('.tu-refresh').onclick = () => refresh(true);
})();
