(() => {
  'use strict';
  const api = window.communityAPI;
  const $ = id => document.getElementById(id);
  if (!api?.calendar || !$('communityCalendar')) return;
  const pad = value => String(value).padStart(2, '0');
  const dayKey = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  const asDate = key => new Date(key + 'T12:00:00');
  let model, selected, month, dirty = false, saving = false, revision = 0;
  let midnight, saved = false;
  const saveLabel = $('ckSave').textContent;
  $('ckSave').setAttribute('aria-live', 'polite');
  $('ckMonth').setAttribute('aria-description', '回到今天');
  $('ckDays').setAttribute('role', 'group');
  $('ckDays').setAttribute('aria-description', '用方向键按天或按周查看，Home 和 End 跳到本月首尾。');

  function describe(key) {
    const d = model.days[key] || {};
    const labels = [];
    if (d.active) labels.push('到访终端');
    if (d.checked) labels.push(d.checked + ' 个账号已签到');
    if (d.human) labels.push(d.human + ' 个待验证');
    if (d.login) labels.push(d.login + ' 个需登录');
    if (d.unbound) labels.push(d.unbound + ' 个未绑定角色');
    if (d.failed) labels.push(d.failed + ' 个待重试');
    if (key > model.today) return '尚未到来';
    return labels.join(' · ') || (key === model.today ? '暂无今日记录' : '未记录活动');
  }

  function choose(key, focus = false) {
    selected = key;
    for (const cell of $('ckDays').querySelectorAll('button')) {
      const pressed = cell.dataset.date === key;
      cell.setAttribute('aria-pressed', String(pressed));
      cell.tabIndex = pressed ? 0 : -1;
      if (pressed && focus) cell.focus();
    }
    const date = asDate(key);
    const label = document.createElement('time');
    label.dateTime = key;
    label.textContent = (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日';
    const detail = document.createElement('span');
    detail.textContent = describe(key);
    $('ckDetail').replaceChildren(label, detail);
    $('ckDetail').classList.toggle('ck-today', key === model.today);
  }

  function drawMonth() {
    const current = model.today.slice(0, 7);
    const earliest = Object.keys(model.days).sort()[0] || model.today;
    const first = asDate(month + '-01');
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    $('ckMonth').textContent = first.getFullYear() + ' 年 ' + (first.getMonth() + 1) + ' 月';
    $('ckNext').disabled = month >= current;
    const limit = asDate(model.today);
    limit.setMonth(limit.getMonth() - 12, 1);
    $('ckPrev').disabled = month <= [earliest.slice(0,7), dayKey(limit).slice(0,7)].sort()[0];
    const restoreFocus = $('ckDays').contains(document.activeElement);
    const list = document.createDocumentFragment();
    for (const day of '一二三四五六日') {
      const head = document.createElement('span');
      head.textContent = day;
      list.append(head);
    }
    for (let i = 1; i <= count; i++) {
      const key = month + '-' + pad(i);
      const record = model.days[key] || {};
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'ck-day';
      cell.dataset.date = key;
      cell.textContent = String(i);
      cell.disabled = key > model.today;
      cell.title = key + '　' + describe(key);
      cell.setAttribute('aria-label', cell.title);
      if (i === 1) cell.style.gridColumnStart = String(offset + 1);
      if (key === model.today) cell.setAttribute('aria-current', 'date');
      if (record.active) cell.classList.add('ck-active');
      if (record.checked) cell.classList.add('ck-signed');
      const issue = record.human || record.login || record.unbound || record.failed;
      function stamp(className, text) {
        const marker = document.createElement('i');
        marker.className = className;
        marker.textContent = text;
        marker.setAttribute('aria-hidden', 'true');
        cell.append(marker);
      }
      if (record.checked) stamp('ck-tick', '✓');
      if (issue) stamp('ck-alert', '!');
      list.append(cell);
    }
    $('ckDays').replaceChildren(list);
    if (!selected || selected.slice(0,7) !== month) selected = month === current ? model.today : month + '-01';
    choose(selected, restoreFocus);
  }

  $('ckDays').addEventListener('click', event => {
    const cell = event.target.closest('.ck-day:enabled');
    if (cell) choose(cell.dataset.date);
  });
  $('ckDays').addEventListener('keydown', event => {
    if (!event.target.matches('.ck-day') || event.altKey || event.ctrlKey || event.metaKey) return;
    const steps = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7 };
    const cells = [...$('ckDays').querySelectorAll('.ck-day:enabled')];
    const index = cells.indexOf(event.target);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? cells.length - 1 : index + steps[event.key];
    if (!Number.isInteger(target)) return;
    event.preventDefault();
    if (cells[target]) choose(cells[target].dataset.date, true);
  });

  function shiftMonth(amount) {
    const d = asDate(month + '-01');
    d.setMonth(d.getMonth() + amount);
    month = dayKey(d).slice(0,7);
    drawMonth();
  }
  function syncInputs() {
    const mode = $('ckMode').value;
    $('ckMode').disabled = saving;
    $('ckTime').disabled = saving || mode !== 'daily';
    $('ckNotify').disabled = saving || mode === 'manual';
    $('ckSave').disabled = saving || !dirty;
    $('ckPlan').setAttribute('aria-busy', String(saving));
    $('ckSave').textContent = saving ? '保存中…' : saved ? '已保存' : saveLabel;
    $('ckSave').classList.toggle('ck-saved', saved);
  }
  function status() {
    const { mode, time } = model.config;
    const retry = new Date(model.retryAt);
    const plan = mode === 'manual' ? '仅手动签到' : mode === 'startup' ? '启动后每日签到' : '每天 ' + time + ' 签到';
    const state = model.running ? '正在签到…' : !model.accounts ? '待添加账号'
      : model.retryAt ? pad(retry.getHours()) + ':' + pad(retry.getMinutes()) + ' 重试'
      : mode !== 'manual' && model.attempts ? '今日已执行' : '';
    $('ckStatus').textContent = [plan, state].filter(Boolean).join(' · ');
    $('ckStatus').dataset.state = model.running ? 'running' : model.retryAt || !model.accounts ? 'waiting' : 'ready';
    $('ckHint').textContent = mode === 'manual' ? '每日有账号签到即记一天。同行天数按终端活跃记录计算。'
      : '终端运行时按本机时间执行，当天错过会补签。失败后隔 5、20 分钟各重试一次，验证需手动完成。';
  }

  async function refresh(config) {
    const token = ++revision;
    try {
      const response = await api.calendar(config);
      if (token !== revision) return;
      if (!response?.ok) throw new Error(response?.error || '未能读取签到记录');
      if (!month || (model?.today !== response.today && selected === model?.today)) {
        selected = response.today;
        month = selected.slice(0, 7);
      }
      model = response;
      if (config) { dirty = false; saved = true; }
      if (!dirty) {
        $('ckMode').value = model.config.mode;
        $('ckTime').value = model.config.time;
        $('ckNotify').checked = model.config.notify;
      }
      $('ckSigned').textContent = model.checkedStreak;
      $('ckActive').textContent = model.activeStreak;
      $('ckSigned').closest('.ck-figures').classList.toggle('ck-long', Math.max(model.checkedStreak, model.activeStreak) >= 100);
      status();
      drawMonth();
      clearTimeout(midnight);
      const tomorrow = new Date();
      tomorrow.setHours(24,0,1,0);
      midnight = setTimeout(refreshVisible, Math.max(1000, tomorrow - Date.now()));
    } catch (error) {
      saved = false;
      $('ckStatus').textContent = error.message || '未能保存签到计划';
      $('ckStatus').dataset.state = 'error';
      fold(false);
    } finally {
      if (config) saving = false;
      syncInputs();
    }
  }

  function refreshVisible() {
    if (!saving && !document.hidden && $('tab-community').classList.contains('active')) refresh();
  }
  $('ckPrev').onclick = () => model && shiftMonth(-1);
  $('ckNext').onclick = () => model && shiftMonth(1);
  $('ckMonth').onclick = () => {
    if (!model) return;
    selected = model.today;
    month = selected.slice(0,7);
    drawMonth();
  };
  function fold(collapsed) {
    $('ckSpread').inert = collapsed;
    $('ckSpread').hidden = collapsed;
    $('ckFold').setAttribute('aria-expanded', String(!collapsed));
  }
  $('ckFold').onclick = () => fold(!$('ckSpread').hidden);
  $('ckPlan').oninput = () => {
    dirty = true;
    saved = false;
    syncInputs();
  };
  $('ckPlan').onsubmit = event => {
    event.preventDefault();
    if (!dirty || saving) return;
    saving = true;
    syncInputs();
    refresh({ mode: $('ckMode').value, time: $('ckTime').value || model?.config.time || '09:00',
      notify: $('ckNotify').checked }).then(() => {
        if (model?.running) refreshVisible();
      });
  };
  api.onCalendarChanged(refreshVisible);
  window.settingsAPI.onRetentionChanged(refreshVisible);
  window.addEventListener('pet-page', refreshVisible);
  document.addEventListener('visibilitychange', refreshVisible);
  new MutationObserver(refreshVisible).observe($('tab-community'), { attributes:true, attributeFilter:['class'] });
  new MutationObserver(refreshVisible).observe($('communityGrid'), { childList:true });
  syncInputs();
  refreshVisible();
})();
