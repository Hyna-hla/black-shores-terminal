'use strict';

(() => {
  const api = window.settingsAPI;
  const dialog = document.createElement('dialog');
  dialog.id = 'reportDialog';
  dialog.setAttribute('aria-labelledby', 'drTitle');
  const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  dialog.innerHTML = `<div class="dr-layout">
    <div class="dr-preview">
      <div class="dr-sheet"><canvas width="1360" height="1150" id="drCard" role="img"></canvas></div>
      <div class="dr-caption"><span>海报预览　·　1360 × 1150</span>
        <button type="button" id="drZoom" aria-label="原尺寸查看海报" title="原尺寸查看海报" aria-pressed="false">${icon('M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6')}<span>原尺寸</span></button>
      </div>
    </div>
    <div class="dr-side">
      <div class="dr-head"><h2 id="drTitle">数字生活报告</h2>
        <button type="button" id="drClose" aria-label="关闭报告">${icon('M6 6l12 12M18 6 6 18')}</button>
      </div>
      <div class="dr-switch" role="group" aria-label="报告范围">
        <button type="button" data-period="day" aria-pressed="true">日报 · 今天</button>
        <button type="button" data-period="week" aria-pressed="false">周报 · 近 7 日</button>
      </div>
      <div class="dr-info">
        <div class="dr-time"><div><b id="drRange"></b><p id="drTime"></p></div><button type="button" id="drRefresh">${icon('M20 11a8 8 0 1 0-2 6M20 4v7h-7')}刷新</button></div>
        <div class="dr-apps"><b>应用时长</b><button type="button" id="drAllApps" aria-haspopup="dialog">查看全部 ›</button></div>
        <strong id="drAppTotal"></strong><div id="drTop"></div>
        <label class="dr-include"><input type="checkbox" id="drIncludeApps">在图片中显示前 3 款应用名称</label>
        <details><summary>统计说明</summary>
          <p id="drInput"></p>
          <p><b>应用</b>按进程名合并前台时长。黑海岸终端包含内置游乐场，外部游戏也会计入应用时长。</p>
          <p><b>游戏</b>游乐场与已识别游戏的前台时间，重叠时段只算一次。</p>
          <p><b>专注</b>按完成日汇总所有伙伴的专注时长。</p>
        </details>
      </div>
      <div class="dr-save">
        <p id="drHint" role="status" aria-live="polite"></p>
        <button type="button" id="drExport" disabled>${icon('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4')}导出 PNG 图片</button>
      </div>
    </div>
  </div>`;
  document.body.append(dialog);
  const $ = id => dialog.querySelector('#' + id);
  const canvas = $('drCard');
  const ctx = canvas.getContext('2d', {alpha:false});
  const periods = [...dialog.querySelectorAll('[data-period]')];
  const usage = window.ShoreUsage;
  const sheet = dialog.querySelector('.dr-sheet');
  let snapshot, companion, midnightTimer, period = 'day', revision = 0, exporting = false;
  const fmt = new Intl.NumberFormat('zh-CN');
  const valid = v => Number.isFinite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
  const n = v => valid(v) ? fmt.format(v) : '—';
  const date = day => day.replaceAll('-', '.');
  const pad = v => String(v).padStart(2, '0');
  const localTime = t => pad(t.getHours()) + ':' + pad(t.getMinutes());
  const font = '"Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  let ink, note, rule, mid, light, track, stock;

  // The same opaque sheet is used for the on-screen proof and the PNG.
  function clearSheet() {
    const css = getComputedStyle(dialog);
    [ink, note, rule, mid, light, track] = ['ink','note','rule','mid','light','track']
      .map(key => css.getPropertyValue('--stat-' + key).trim());
    stock = css.getPropertyValue('--dr-stock').trim();
    ctx.fillStyle = stock;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fontKerning = 'none';
    ctx.textBaseline = 'middle';
  }
  function setFont(size, weight) {
    ctx.font = weight + ' ' + size + 'px ' + font;
  }
  function text(value, x, y, size, color = ink, weight = 500, align = 'left') {
    ctx.fillStyle = color;
    setFont(size, weight);
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }
  function ellipsis(value, width, size, weight) {
    setFont(size, weight);
    if (ctx.measureText(value).width <= width) return value;
    const chars = Array.from(value);
    while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop();
    return chars.join('') + '…';
  }
  // Canvas has no font-variant-numeric option. Give each digit a fixed advance
  // and fit the whole run before drawing, without horizontally squeezing glyphs.
  function number(value, x, y, size, width, align = 'left', color = ink, weight = 600) {
    const glyphs = Array.from(String(value));
    function measure() {
      setFont(size, weight);
      const cell = ctx.measureText('0').width;
      return glyphs.map(ch => /\d/.test(ch) ? cell : ctx.measureText(ch).width);
    }
    let advances = measure();
    let length = advances.reduce((sum, a) => sum + a, 0);
    if (length > width) {
      size = Math.floor(size * width / length);
      advances = measure();
      length = advances.reduce((sum, a) => sum + a, 0);
    }
    if (align === 'right') x -= length;
    if (align === 'center') x -= length / 2;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    glyphs.forEach((ch, i) => {
      ctx.fillText(ch, x + advances[i] / 2, y);
      x += advances[i];
    });
    return x;
  }
  function rect(x, y, w, h, color, radius = 0) {
    if (!(w > 0 && h > 0)) return;
    ctx.fillStyle = color;
    if (!radius) { ctx.fillRect(x, y, w, h); return; }
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }
  function line(y) { rect(76, y, 1208, 2, rule); }
  function appSummary({rows, total, enabled}, include) {
    text('前台总时长', 76, 232, 30, note);
    if (!rows.length) {
      text(enabled ? '暂无应用记录' : '应用统计已关闭', 74, 340, 66, ink, 600);
      text('仅统计应用在前台的时间', 76, 437, 28, note);
      return;
    }
    let x = 70;
    for (const [digits, unit] of usage.durationParts(total)) {
      const end = number(digits, x, 331, 104, x === 70 ? 232 : 133);
      if (unit) text(unit, end + 9, 350, 32, note, 550);
      x = end + 30 + unit.length * 32;
    }
    text('共使用 ' + n(rows.length) + ' 款应用', 76, 437, 29, note);
    const top = rows.slice(0, 3), left = 808, width = 476;
    if (include) {
      for (const [i, item] of top.entries()) {
        const y = 237 + i * 86;
        text(ellipsis(usage.compactName(item), 270, 29, 550), left, y, 29, ink, 550);
        number(usage.duration(item.seconds, true), 1284, y, 29, 188, 'right');
        rect(left, y + 30, width, 7, track, 4);
        rect(left, y + 30, width * usage.ratio(item.seconds, total), 7, ink, 4);
      }
    } else {
      text('前 ' + top.length + ' 款应用占比', left, 232, 30, note);
      const shares = top.map(item => usage.ratio(item.seconds, total));
      number(usage.percent(shares.reduce((sum, v) => sum + v, 0)), left - 3, 331, 78, width);
      rect(left, 426, width, 16, track, 5);
      let offset = 0;
      for (const [i, share] of shares.entries()) {
        const w = Math.min(width - offset, width * share);
        rect(left + offset, 426, w, 16, [ink, mid, light][i], 4);
        if (offset && w > 3) rect(left + offset, 426, 3, 16, stock);
        offset += w;
      }
    }
  }
  function metric(index, label, value, unit) {
    const x = 76 + index * 316;
    if (index) rect(x - 44, 554, 2, 106, rule);
    text(label + (value === '—' ? '' : ' / ' + unit), x, 565, 27, note);
    number(value, x - 2, 637, 55, 255);
  }
  function weekChart(days) {
    text('七日趋势', 76, 782, 34, ink, 600);
    rect(900, 769, 24, 24, ink, 5);
    text('专注', 937, 782, 26, note);
    rect(1040, 769, 24, 24, light, 5);
    text('游戏', 1077, 782, 26, note);
    text('分钟', 1284, 782, 26, note, 500, 'right');
    const bars = days.map(d => [valid(d.focus) ? d.focus : null, valid(d.game) ? d.game / 60000 : null]);
    const peak = Math.max(1, ...bars.flat());
    const step = [1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720].find(t => t * 2 >= peak) || Math.ceil(peak / 2);
    const bottom = 970, height = 130;
    for (let i = 0; i <= 2; i++) {
      const y = bottom - i * height / 2;
      number(n(step * i), 149, y, 23, 78, 'right', note, 500);
      rect(172, y, 1112, 2, rule);
    }
    days.forEach((day, i) => {
      const x = 172 + 1112 * (i + .5) / days.length;
      bars[i].forEach((v, j) => {
        const start = x - 36 + j * 40;
        if (v == null) { rect(start + 6, bottom - 12, 20, 3, note); return; }
        if (!v) return;
        const h = Math.max(2, v * height / (step * 2));
        rect(start, bottom - h, 32, h, j ? light : ink, [6,6,0,0]);
      });
      const today = i === days.length - 1;
      text(today ? '今天' : day.date.slice(5).replace('-', '/'), x, 1008, 25, today ? ink : note, today ? 650 : 500, 'center');
    });
  }
  function dayChart(focus, game) {
    const total = focus + game;
    text('专注与游戏', 76, 782, 34, ink, 600);
    if (focus == null || game == null) {
      text('记录不完整，暂不计算占比', 680, 907, 34, note, 500, 'center');
      return;
    }
    if (!total) {
      text('今天还没有计时记录', 680, 907, 34, note, 500, 'center');
      return;
    }
    text('按两项记录时长之和计算', 1284, 782, 26, note, 500, 'right');
    const share = focus / total;
    rect(76, 861, 24, 24, ink, 5);
    text('专注', 114, 875, 30, note);
    number(usage.percent(share), 203, 872, 51, 234);
    const percent = usage.percent(game / total);
    const start = number(percent, 1284, 872, 51, 234, 'right');
    setFont(51, 600);
    const labelX = start - ctx.measureText(percent).width - 87;
    rect(labelX - 38, 861, 24, 24, light, 5);
    text('游戏', labelX, 875, 30, note);
    const left = Math.round(1208 * share);
    rect(76, 941, left, 38, ink, 7);
    rect(76 + left, 941, 1208 - left, 38, light, 7);
    if (left > 6 && left < 1202) rect(76 + left - 3, 941, 6, 38, stock);
  }
  function imprint(now) {
    line(1046);
    ctx.save();
    ctx.translate(74, 1079);
    ctx.scale(1.45, 1.45);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke(new Path2D('M2 15q3-4 6 0t6 0 6 0M2 20q3-4 6 0t6 0 6 0M7 11l1-6h7l1 6M7 5l4.5-3L16 5'));
    ctx.restore();
    text('黑海岸终端', 126, 1097, 26, ink, 600);
    if (companion) {
      rect(287, 1082, 2, 30, rule);
      ctx.save();
      ctx.beginPath();
      ctx.arc(347, 1096, 28, 0, 2 * Math.PI);
      ctx.clip();
      ctx.filter = 'grayscale(1)';
      const {image} = companion;
      const scale = 56 / Math.max(image.naturalWidth, image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      ctx.drawImage(image, 347 - w / 2, 1096 - h / 2, w, h);
      ctx.restore();
      text('同行伙伴  ' + companion.name, 388, 1097, 25, note);
    }
    text('仅汇总已记录时段   ·   截至 ' + localTime(now), 1284, 1097, 25, note, 500, 'right');
  }

  function drawPoster() {
    clearSheet();
    if (!snapshot) {
      const status = $('drRefresh').disabled ? '正在汇总本机记录…' : '未能读取记录，请刷新重试';
      canvas.setAttribute('aria-label', status);
      text(status, 680, 575, 34, note, 500, 'center');
      return;
    }
    const week = period === 'week';
    const days = week ? snapshot.days : snapshot.days.slice(-1);
    const last = days.at(-1), apps = snapshot.apps[period], now = new Date(snapshot.now);
    const include = $('drIncludeApps').checked && apps.rows.length > 0;
    const total = key => days.some(d => valid(d[key])) ?
      days.reduce((s, d) => s + (valid(d[key]) ? d[key] : 0), 0) : null;
    const keys = total('keys'), clicks = total('clicks'), game = total('game'), focus = total('focus');
    const duration = game == null ? '—' : game > 0 && game < 60000 ? '< 1' : n(Math.floor(game / 60000));
    const label = week ? date(days[0].date) + '  —  ' + date(last.date) :
      date(last.date) + '   星期' + '日一二三四五六'[now.getDay()];
    const heading = week ? '数字生活周报' : '今日数字生活';
    canvas.setAttribute('aria-label', [heading, label, '键盘 ' + n(keys) + ' 次', '鼠标 ' + n(clicks) + ' 次',
      '专注 ' + n(focus) + ' 分钟', '游戏 ' + duration + ' 分钟', '前台总时长 ' + usage.duration(apps.total)].join('，'));
    text(heading, 74, 94, 57, ink, 650);
    text(label, 1284, 98, 30, note, 550, 'right');
    line(166);
    appSummary(apps, include);
    line(495);
    metric(0, '键盘', n(keys), '次');
    metric(1, '鼠标', n(clicks), '次');
    metric(2, '专注', n(focus), '分钟');
    metric(3, '游戏', duration, '分钟');
    line(709);
    if (week) weekChart(days);
    else dayChart(focus, game == null ? null : game / 60000);
    imprint(now);
  }

  function hint(message, bad = false) {
    $('drHint').textContent = message;
    $('drHint').classList.toggle('bad', !!bad);
  }
  function render() {
    drawPoster();
    if (!snapshot) return;
    const week = period === 'week', {days, now} = snapshot;
    const apps = snapshot.apps[period], count = apps.rows.length;
    $('drIncludeApps').disabled = exporting || !count;
    usage.preview($('drTop'), apps);
    $('drAllApps').textContent = count ? '全部 ' + count + ' 款 ›' : '查看全部 ›';
    $('drTime').textContent = '更新于 ' + localTime(new Date(now));
    $('drRange').textContent = (week ? date(days[0].date) + ' – ' : '') + date(days.at(-1).date);
    $('drAppTotal').textContent = count ? usage.duration(apps.total) : '';
    $('drInput').replaceChildren(Object.assign(document.createElement('b'), {textContent:'键鼠'}), document.createTextNode(
      (snapshot.counter ? '计数器已开启。' : '可在「桌面互动」中开启计数器。') +
      (week ? '近七日有 ' + days.filter(d => d.keys != null).length + ' 天记录。' : '只统计开启时段。')));
    if ($('drRefresh').disabled) return;
    if (snapshot.warning) hint('部分记录未能读取或保存。', true);
    else if (week && snapshot.since > days[0].date) hint('游戏时长从 ' + date(snapshot.since) + ' 开始记录。');
    else hint(count && $('drIncludeApps').checked ? '海报将显示前 ' + Math.min(3, count) + ' 款应用的名称。' : '海报已隐藏应用名称。');
    $('drExport').disabled = exporting;
  }
  async function loadCompanion() {
    try {
      const control = window.__BS_CONTROL__, info = control?.getSnapshot();
      const partner = info?.characters.find(c => c.id === info.current.character);
      if (typeof partner?.name !== 'string' || !/^[\p{L}\p{N}·]{1,16}$/u.test(partner.name)) return null;
      const src = await (control.portrait?.(partner) ?? api.getPortrait?.(partner.id));
      if (typeof src !== 'string' || !/^data:image\/(png|webp|jpeg|svg\+xml);base64,/i.test(src)) return null;
      const image = new Image();
      image.src = src;
      await image.decode();
      return {image, name:partner.name};
    } catch { return null; }
  }
  async function refresh() {
    if (exporting || !dialog.open) return;
    const ticket = ++revision;
    clearTimeout(midnightTimer);
    $('drRefresh').disabled = $('drExport').disabled = true;
    sheet.setAttribute('aria-busy', 'true');
    hint('正在读取本机记录…');
    if (!snapshot) drawPoster();
    try {
      const [data, partner] = await Promise.all([api.report('view'), snapshot ? companion : loadCompanion()]);
      if (!dialog.open || ticket !== revision) return;
      if (!Array.isArray(data?.days) || !data.days.length || !Number.isFinite(data.now) ||
          !['day','week'].every(key => Array.isArray(data.apps?.[key]?.rows))) throw Error();
      snapshot = data;
      companion = partner;
      $('drRefresh').disabled = false;
      render();
      const next = new Date(data.now);
      next.setHours(24, 0, 0, 80);
      midnightTimer = setTimeout(refresh, Math.max(100, next.getTime() - Date.now()));
    } catch {
      if (!dialog.open || ticket !== revision) return;
      $('drRefresh').disabled = false;
      if (!snapshot) {
        $('drTime').textContent = '暂无数据';
        drawPoster();
      }
      hint(snapshot ? '刷新失败，仍显示上次的报告。' : '暂时无法读取记录，请稍后刷新。', true);
    } finally {
      if (ticket === revision) {
        sheet.removeAttribute('aria-busy');
        $('drRefresh').disabled = false;
        $('drZoom').disabled = $('drExport').disabled = !snapshot;
      }
    }
  }
  function select(value) {
    period = value;
    for (const button of periods) button.setAttribute('aria-pressed', String(button.dataset.period === period));
    if (snapshot) render();
  }
  document.addEventListener('click', e => {
    const trigger = e.target.closest('[data-open-report]');
    if (!trigger || dialog.open || exporting) return;
    if (trigger.dataset.openReport === 'apps') return usage.open();
    $('drIncludeApps').checked = false;
    $('drTop').replaceChildren();
    $('drRange').textContent = $('drAppTotal').textContent = '';
    $('drAllApps').textContent = '查看全部 ›';
    $('drZoom').disabled = $('drIncludeApps').disabled = true;
    dialog.querySelector('details').open = false;
    dialog.querySelector('.dr-info').scrollTop = 0;
    snapshot = null;
    $('drTime').textContent = '正在更新';
    $('drInput').textContent = '';
    select('day');
    dialog.showModal();
    refresh();
  });
  for (const button of periods) button.onclick = () => select(button.dataset.period);
  $('drAllApps').onclick = () => usage.open(snapshot?.apps[period]);
  $('drIncludeApps').onchange = render;
  window.addEventListener('app-usage-changed', () => { if (dialog.open) refresh(); });
  new MutationObserver(() => {
    if (dialog.open && !exporting) drawPoster();
  }).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme','data-tone']});
  $('drRefresh').onclick = refresh;
  $('drClose').onclick = () => dialog.close();
  function zoom(on) {
    dialog.classList.toggle('dr-zoomed', on);
    const button = $('drZoom');
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? '返回报告' : '原尺寸查看海报';
    button.setAttribute('aria-label', button.title);
    button.querySelector('span').textContent = on ? '返回报告' : '原尺寸';
    if (on) sheet.tabIndex = 0;
    else sheet.removeAttribute('tabindex');
    sheet.scrollTo(0, 0);
    if (dialog.open) (on ? sheet : button).focus({preventScroll:true});
  }
  $('drZoom').onclick = () => zoom(!dialog.classList.contains('dr-zoomed'));
  dialog.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing && dialog.classList.contains('dr-zoomed')) {
      e.preventDefault();
      zoom(false);
    }
  });
  dialog.addEventListener('cancel', e => {
    if (dialog.classList.contains('dr-zoomed')) { e.preventDefault(); zoom(false); }
  });
  dialog.addEventListener('close', () => {
    revision++;
    snapshot = companion = null;
    zoom(false);
    clearTimeout(midnightTimer);
    $('drTop').replaceChildren();
  });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  $('drExport').onclick = async () => {
    if (!snapshot || exporting) return;
    const controls = [...periods, $('drRefresh'), $('drExport'), $('drIncludeApps'), $('drAllApps')];
    const day = snapshot.days.at(-1).date;
    exporting = true;
    controls.forEach(b => b.disabled = true);
    hint('正在生成 PNG 图片…');
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const result = await api.report('export', {bytes, period, date:day});
      if (result?.saved) hint('图片已保存。');
      else if (result?.canceled) hint('已取消导出。');
      else hint('导出失败，请检查保存位置和可用空间。', true);
    } catch { hint('无法生成图片，请重试。', true); }
    finally {
      exporting = false;
      controls.forEach(b => b.disabled = false);
      $('drIncludeApps').disabled = !snapshot?.apps[period].rows.length;
      if (dialog.open) drawPoster();
    }
  };
})();
