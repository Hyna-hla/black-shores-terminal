'use strict';

// Persist only outcome codes and local account IDs. The account store owns
// credentials, human verification URLs and the official per-game dedup ledger.
const fs = require('node:fs');
const path = require('node:path');
const FILE = 'community-calendar.json';
const RETRY_MS = [5 * 60_000, 20 * 60_000];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const complete = s => s === 'SUCCESS' || s === 'ALREADY_DONE';
const signed = code => code?.startsWith('signed') === true;
const again = code => code === 'retry' || code === 'signed-retry';
const pad = value => String(value).padStart(2, '0');
function localDay(ms) {
  const d = new Date(ms);
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
}
function localTime(ms) {
  const d = new Date(ms);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function outcome(row) {
  const detail = row.gameCheckin;
  if (detail?.reason === 'NO_BOUND_ROLE') return 'unbound';
  const roles = detail?.results;
  const confirmed = complete(detail?.status ?? row.status) &&
    (!Array.isArray(roles) || detail?.skipped || roles.some(r => complete(r?.status)));
  const follow = confirmed ? row.forumTasks?.status : row.status;
  const prefix = confirmed ? 'signed-' : '';
  if (follow === 'NEEDS_HUMAN_VERIFICATION') return prefix + 'human';
  if (follow === 'NEEDS_LOGIN') return prefix + 'login';
  if (confirmed && (!follow || complete(follow))) return 'signed';
  return prefix + 'retry';
}

function validConfig(value) {
  return !!value && ['manual', 'startup', 'daily'].includes(value.mode)
    && typeof value.time === 'string' && TIME.test(value.time)
    && typeof value.notify === 'boolean';
}

function streak(days, key, now) {
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);
  if (!days[localDay(cursor)]?.[key]) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days[localDay(cursor)]?.[key]) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function createCalendar({ root, community, startup = false, getRetention = () => null,
  clock = Date.now, changed = () => {}, reward = () => {}, notify = () => {} }) {
  const file = path.join(root, FILE);
  let saved;
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  let config = validConfig(saved?.config) ? saved.config
    : { mode: startup ? 'startup' : 'manual', time: '09:00', notify: true };
  let job = saved?.job;
  if (!DAY.test(job?.date) || !Number.isInteger(job?.attempts) || job.attempts < 1 ||
      job.attempts > RETRY_MS.length + 1 || !Array.isArray(job.pending) || !Number.isFinite(job.retryAt)) job = null;
  let running = false;
  const history = new Map();
  function rowsFor(date) {
    if (!history.has(date)) history.set(date, new Map());
    return history.get(date);
  }
  if (Array.isArray(saved?.history)) {
    for (const item of saved.history.slice(-400)) {
      if (!DAY.test(item?.date) || !Array.isArray(item.entries)) continue;
      for (const pair of item.entries) {
        if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') {
          rowsFor(item.date).set(pair[0], pair[1]);
        }
      }
    }
  }
  // Before this version the ledger knew successful game check-ins only.
  for (const row of Object.values(community.exportState().dedupLedger || {})) {
    if (row?.scope !== 'game:checkins' || !complete(row.status) || !DAY.test(row.localDate) || !row.accountId) continue;
    const entries = rowsFor(row.localDate);
    if (!entries.has(row.accountId)) entries.set(row.accountId, 'signed');
  }
  function trim() {
    if (history.size > 400) {
      for (const key of [...history.keys()].sort().slice(0, -400)) history.delete(key);
    }
  }
  trim();

  function save() {
    trim();
    const serialized = [...history].map(([date, entries]) => ({ date, entries: [...entries] }));
    fs.mkdirSync(root, { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, config, job, history: serialized }), { mode: 0o600, flush: true });
      fs.renameSync(tmp, file);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }

  function configure(next) {
    if (!validConfig(next)) throw new Error('请选择签到方式，时间应为 00:00 至 23:59。');
    const previous = config;
    config = { mode: next.mode, time: next.time, notify: next.notify };
    try { save(); } catch (err) { config = previous; throw err; }
  }

  function collect(rows) {
    let gained = 0;
    for (const row of rows) {
      if (!row?.accountId) continue;
      const date = DAY.test(row.localDate) ? row.localDate : localDay(clock());
      const entries = rowsFor(date);
      const code = outcome(row);
      const before = entries.get(row.accountId);
      if (signed(code) && !signed(before) && date === localDay(clock())) gained++;
      // A later session error cannot undo a verified game stamp.
      entries.set(row.accountId, signed(before) && !signed(code) ? 'signed-' + code : code);
    }
    return gained;
  }

  function manual(action, response) {
    if (!response?.ok) return;
    const rows = ['runAll', 'run-all'].includes(action) ? response.result?.accountResults
      : ['runAccount', 'run-account'].includes(action) ? [response.result]
      : ['resumeAfterHumanVerify', 'resume-after-human-verify'].includes(action) && response.result?.completed
        ? [response.result.accountResult] : null;
    if (!rows?.length) return;
    collect(rows);
    if (job) {
      job.pending = job.pending.filter(id => again(history.get(job.date)?.get(id)));
      if (!job.pending.length) job.retryAt = 0;
    }
    save();
    changed();
  }

  function summary() {
    const now = clock();
    const today = localDay(now);
    const days = {};
    const retention = getRetention();
    for (const d of Array.isArray(retention?.activeDates) ? retention.activeDates : []) {
      if (DAY.test(d) && d <= today) days[d] = { active: true };
    }
    for (const [date, entries] of history) {
      if (date > today) continue;
      const codes = [...entries.values()];
      days[date] = { ...days[date], checked: codes.filter(signed).length,
        human: codes.filter(s => s.endsWith('human')).length,
        login: codes.filter(s => s.endsWith('login')).length,
        unbound: codes.filter(s => s.endsWith('unbound')).length,
        failed: codes.filter(again).length };
    }
    const current = job?.date === today && config.mode !== 'manual' ? job : null;
    const retryAt = current?.retryAt && localDay(current.retryAt) === today ? current.retryAt : 0;
    const activeStreak = Math.max(streak(days, 'active', now),
      retention?.lastActiveDate === today ? Number(retention.streak) || 0 : 0);
    return { config: { ...config }, today, days, activeStreak, checkedStreak: streak(days, 'checked', now),
      running, retryAt, attempts: current?.attempts || 0, accounts: community.snapshot().accounts.length };
  }

  function due(now) {
    const date = localDay(now);
    if (config.mode === 'manual' || running || community.busy()) return false;
    if (job?.date === date) return !!job.retryAt && now >= job.retryAt;
    return config.mode === 'startup' || localTime(now) >= config.time;
  }

  // Called from the desktop heartbeat and immediately on startup / wake.
  // Claim the in-memory lock before yielding so two ticks cannot overlap.
  async function tick() {
    const now = clock();
    if (!due(now)) return false;
    const date = localDay(now);
    const accounts = community.snapshot().accounts;
    if (!accounts.length) return false;
    const retry = job?.date === date;
    const today = history.get(date);
    const ids = accounts.map(a => a.accountId).filter(id => retry ? job.pending.includes(id)
      : !['signed', 'human', 'signed-human'].includes(today?.get(id)));
    const attempts = retry ? job.attempts + 1 : 1;
    running = true;
    const results = [];
    try {
      changed();
      if (ids.length && !retry && ids.length === accounts.length) {
        const batch = await community.handle('runAll').catch(() => null);
        if (batch?.ok) results.push(...batch.result.accountResults);
      } else {
        for (const id of ids) {
          if (config.mode === 'manual' || localDay(clock()) !== date) break;
          const response = await community.handle('runAccount', { accountId: id }).catch(() => null);
          if (response?.ok) results.push(response.result);
        }
      }
      const done = new Set(results.map(r => r.accountId));
      for (const id of ids) {
        if (!done.has(id)) results.push({ accountId: id, status: 'FAILED', localDate: date });
      }
      const gained = collect(results);
      const pending = results.filter(r => again(outcome(r))).map(r => r.accountId);
      const delay = RETRY_MS[attempts - 1];
      const next = clock() + (delay || 0);
      const retryAt = pending.length && delay && localDay(next) === date ? next : 0;
      job = { date, attempts, pending, retryAt };
      save();
      if (gained) reward(gained);
      if (config.notify && config.mode !== 'manual' && results.length) {
        const codes = results.map(outcome);
        const count = key => codes.filter(code => code.endsWith(key)).length;
        const details = ['签到成功 ' + codes.filter(signed).length + '/' + results.length];
        if (count('human')) details.push(count('human') + ' 个待验证');
        if (count('login')) details.push(count('login') + ' 个需登录');
        if (count('unbound')) details.push(count('unbound') + ' 个未绑定角色');
        if (pending.length) details.push(pending.length + ' 个失败' + (retryAt ? '，' + localTime(retryAt) + ' 重试' : '，请手动检查'));
        notify(details.join(' · '));
      }
      return true;
    } finally {
      running = false;
      changed();
    }
  }
  return { summary, configure, manual, tick, due };
}

module.exports = { createCalendar, FILE };
