'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Per installation, independent of the character and of exported settings.
function createInputCounts({ directory, today, publish }) {
  const safe = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
  let data, dirty, notifyTimer, writeTimer, dayTimer;
  function read() {
    let old = {};
    try { old = JSON.parse(fs.readFileSync(filename(), 'utf8')) || {}; } catch {}
    return {
      day: today(),
      keys: old.day === today() ? safe(old.keys) : 0,
      clicks: old.day === today() ? safe(old.clicks) : 0,
      totalKeys: safe(old.totalKeys),
      totalClicks: safe(old.totalClicks),
    };
  }
  function filename() { return path.join(directory(), 'pet-input-counts.json'); }
  function snapshot() {
    data ??= read();
    const day = today();
    if (day !== data.day) {
      Object.assign(data, { day, keys: 0, clicks: 0 });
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
      fs.writeFileSync(file + '.tmp', JSON.stringify(data));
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
    data = { day: today(), keys: 0, clicks: 0, totalKeys: 0, totalClicks: 0 };
    dirty = true;
    send();
    return flush();
  }
  return { snapshot, enable, add, clear, flush };
}

module.exports = { createInputCounts };
