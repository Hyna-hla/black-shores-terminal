'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Per installation, independent of the character and of exported settings.
function createInputCounts({ directory, today, publish }) {
  const safe = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
  let data, dirty, notifyTimer, writeTimer, dayTimer;
  // Archive only aggregate counts. Keep the renderer snapshot and legacy
  // lifetime totals unchanged. Clearing the counter also clears this history.
  const days = Object.create(null);
  function archive(row) {
    if (!/^\d{4}-\d\d-\d\d$/.test(row?.day) || !(safe(row.keys) || safe(row.clicks))) return;
    days[row.day] = { keys: safe(row.keys), clicks: safe(row.clicks) };
    for (const key of Object.keys(days).sort().slice(0, -14)) delete days[key];
  }
  function read() {
    let old = {};
    try { old = JSON.parse(fs.readFileSync(filename(), 'utf8')) || {}; } catch {}
    const day = today();
    for (const [date, counts] of Object.entries(old.days || {})) archive({ ...counts, day: date });
    if (old.day !== day) archive(old);
    const current = old.day === day ? old : days[day];
    return {
      day,
      keys: safe(current?.keys),
      clicks: safe(current?.clicks),
      totalKeys: safe(old.totalKeys),
      totalClicks: safe(old.totalClicks),
    };
  }
  function filename() { return path.join(directory(), 'pet-input-counts.json'); }
  function snapshot() {
    data ??= read();
    const day = today();
    if (day !== data.day) {
      archive(data);
      Object.assign(data, { day, keys: 0, clicks: 0 }, days[day]);
      dirty = true;
    }
    return { ...data };
  }
  function flush() {
    clearTimeout(writeTimer);
    writeTimer = null;
    if (!dirty) return true;
    try {
      const file = filename();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(Object.keys(days).length ? { ...data, days } : data));
      fs.renameSync(file + '.tmp', file);
      dirty = false;
      return true;
    } catch { return false; }
  }
  function send() {
    clearTimeout(notifyTimer);
    notifyTimer = null;
    publish(snapshot());
  }
  function add(keys, clicks) {
    snapshot();
    data.keys += keys;
    data.totalKeys += keys;
    data.clicks += clicks;
    data.totalClicks += clicks;
    dirty = true;
    notifyTimer ??= setTimeout(send, 55);
    writeTimer ??= setTimeout(flush, 5000);
  }
  function enable(on) {
    if (on && !dayTimer) {
      snapshot();
      dayTimer = setInterval(() => {
        if (data.day !== today()) { send(); flush(); }
      }, 1000);
      dayTimer.unref();
    } else if (!on) {
      clearInterval(dayTimer);
      dayTimer = null;
      clearTimeout(notifyTimer);
      notifyTimer = null;
      flush();
    }
  }
  function clear() {
    for (const day of Object.keys(days)) delete days[day];
    data = { day: today(), keys: 0, clicks: 0, totalKeys: 0, totalClicks: 0 };
    dirty = true;
    send();
    return flush();
  }
  function history() {
    const { day, keys, clicks } = snapshot();
    const result = structuredClone(days);
    if (dayTimer || keys || clicks) result[day] = { keys, clicks };
    return result;
  }
  return { snapshot, enable, add, clear, flush, history };
}

module.exports = { createInputCounts };
