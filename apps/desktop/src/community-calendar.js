(() => {
  'use strict';
  const api = window.communityAPI;
  const $ = id => document.getElementById(id);
  if (!api?.calendar || !$('communityCalendar')) return;
  const pad = value => String(value).padStart(2, '0');
  const dayKey = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  const asDate = key => new Date(key + 'T12:00:00');
  let model, selected, cursor, firstMonth, trackingSince, dirty = false, saving = false, revision = 0;
  let midnight, saved = false;
  const saveLabel = $('ckSave').textContent;
  $('ckSave').setAttribute('aria-live', 'polite');
  $('ckMonth').setAttribute('aria-description', '回到今天');
  $('ckDays').setAttribute('role', 'group');
  $('ckDays').setAttribute('aria-description', '方向键按天或按周预览，Enter 选定，Esc 返回已选日期。Home 和 End 到本月首尾，Page Up 和 Page Down 翻月。');

  function stamp(kind) {
    const mark = document.createElement('i');
    mark.className = 'ck-' + kind;
    mark.setAttribute('aria-hidden', 'true');
    if (kind === 'alert') mark.textContent = '!';
    return mark;
  }
  const legend = $('communityCalendar').querySelector('.ck-month > span');
  legend.replaceChildren();
  for (const [kind, label] of [['tick','已签'], ['miss','漏签'], ['pending','待签'], ['dot','同行'], ['alert','待处理']]) {
    const item = document.createElement('span');
    item.append(stamp(kind), label);
    if (kind === 'miss') item.title = '从首次有签到记录起，过去未记录签到的日期';
    legend.append(item);
  }

  // A terminal visit alone is not evidence that check-in was ever set up.
  function dayState(key, record, today, since, accounts) {
    if (key > today) return '';
    if (record.checked) return 'signed';
    if (record.human || record.login || record.unbound || record.failed) return 'issue';
    if (key === today) return accounts ? 'pending' : '';
    return since && key >= since ? 'missed' : '';
  }

  function describe(key) {
    const d = model.days[key] || {};
    const state = dayState(key, d, model.today, trackingSince, model.accounts);
    const labels = [];
    if (d.checked) labels.push(d.checked + ' 个账号已签到');
    if (state === 'pending') labels.push(model.running ? '正在签到' : '待签到');
    if (state === 'missed') labels.push('未记录签到');
    if (d.human) labels.push(d.human + ' 个待验证');
    if (d.login) labels.push(d.login + ' 个需登录');
    if (d.unbound) labels.push(d.unbound + ' 个未绑定角色');
    if (d.failed) labels.push(d.failed + (key === model.today && model.retryAt ? ' 个待重试' : ' 个签到失败'));
    if (d.active) labels.push('到访终端');
    if (key > model.today) return '尚未到来';
    return labels.join(' · ') || (key === model.today ? '暂无今日记录' : '未记录活动');
  }

  // Roving focus previews a day. Enter, Space or click commits it without running check-in.
  function showDay(key, focus = false) {
    cursor = key;
    for (const cell of $('ckDays').querySelectorAll('button')) {
      cell.setAttribute('aria-pressed', String(cell.dataset.date === selected));
      cell.tabIndex = cell.dataset.date === key ? 0 : -1;
      if (cell.tabIndex === 0 && focus) cell.focus();
    }
    const date = asDate(key);
    const label = document.createElement('time');
    label.dateTime = key;
    label.textContent = (key === model.today ? '今天 · ' : '') + (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日';
    const detail = document.createElement('span');
    detail.textContent = describe(key);
    $('ckDetail').replaceChildren(label, detail);
    if (key !== selected) {
      const hint = document.createElement('small');
      hint.textContent = 'Enter 选定';
      $('ckDetail').append(hint);
    }
    $('ckDetail').classList.toggle('ck-today', key === model.today);
  }

  function drawMonth() {
    const month = cursor.slice(0, 7);
    const first = asDate(month + '-01');
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    $('ckMonth').textContent = first.getFullYear() + ' 年 ' + (first.getMonth() + 1) + ' 月';
    $('ckNext').disabled = month >= model.today.slice(0, 7);
    $('ckPrev').disabled = month <= firstMonth;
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
      const state = dayState(key, record, model.today, trackingSince, model.accounts);
      if (state) cell.classList.add('ck-' + state);
      const marks = document.createElement('span');
      marks.className = 'ck-marks';
      if (record.checked) marks.append(stamp('tick'));
      if (state === 'missed') marks.append(stamp('miss'));
      if (state === 'pending') marks.append(stamp('pending'));
      if (record.active) {
        cell.classList.add('ck-active');
        marks.append(stamp('dot'));
      }
      if (record.human || record.login || record.unbound || record.failed) marks.append(stamp('alert'));
      cell.append(marks);
      list.append(cell);
    }
    $('ckDays').replaceChildren(list);
    showDay(cursor, restoreFocus);
  }

  function nextDate(key, action, minimum, today) {
    const day = asDate(key);
    const steps = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7 };
    if (Object.hasOwn(steps, action)) day.setDate(day.getDate() + steps[action]);
    else if (action === 'Home') day.setDate(1);
    else if (action === 'End') day.setMonth(day.getMonth() + 1, 0);
    else if (action === 'PageUp' || action === 'PageDown') {
      const date = day.getDate();
      day.setMonth(day.getMonth() + (action === 'PageUp' ? -1 : 1), 1);
      const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
      day.setDate(Math.min(date, last));
    } else return null;
    const target = dayKey(day);
    return target < minimum ? minimum : target > today ? today : target;
  }

  $('ckDays').addEventListener('click', event => {
    const cell = event.target.closest('.ck-day:enabled');
    if (cell) {
      selected = cell.dataset.date;
      showDay(selected);
    }
  });
  $('ckDays').addEventListener('keydown', event => {
    if (!event.target.matches('.ck-day:enabled') || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.target.dataset.date;
    const action = event.key;
    const commit = action === 'Enter' || action === ' ';
    const target = commit ? key : action === 'Escape' ? selected : nextDate(key, action, firstMonth + '-01', model.today);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    if (commit) selected = key;
    if (target.slice(0, 7) === key.slice(0, 7)) showDay(target, true);
    else {
      cursor = target;
      drawMonth();
    }
  });
  $('ckDays').addEventListener('focusout', event => {
    if (cursor === selected || $('ckDays').contains(event.relatedTarget)) return;
    // A month redraw also removes the focused cell. Let its replacement take focus first.
    queueMicrotask(() => {
      if ($('ckDays').contains(document.activeElement) || cursor === selected) return;
      if (cursor.slice(0, 7) === selected.slice(0, 7)) showDay(selected);
      else {
        cursor = selected;
        drawMonth();
      }
    });
  });

  function shiftMonth(action) {
    selected = cursor = nextDate(cursor, action, firstMonth + '-01', model.today);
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
      const dates = Object.keys(response.days).sort();
      trackingSince = dates.find(key => Object.hasOwn(response.days[key], 'checked'));
      const limit = asDate(response.today);
      limit.setMonth(limit.getMonth() - 12, 1);
      firstMonth = [dates[0] || response.today, dayKey(limit)].sort()[0].slice(0, 7);
      if (!selected || selected > response.today || selected.slice(0, 7) < firstMonth ||
          (model?.today !== response.today && selected === model?.today)) {
        selected = cursor = response.today;
      }
      if (cursor > response.today || cursor.slice(0, 7) < firstMonth) cursor = selected;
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
  $('ckPrev').onclick = () => model && shiftMonth('PageUp');
  $('ckNext').onclick = () => model && shiftMonth('PageDown');
  $('ckMonth').onclick = () => {
    if (!model) return;
    selected = cursor = model.today;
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
