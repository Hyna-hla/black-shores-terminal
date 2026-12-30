'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { keyDay } = require('./local-day.js');
const filename = 'app-usage.json';
const ignored = new Set([
  'startmenuexperiencehost.exe','shellexperiencehost.exe','searchhost.exe','searchapp.exe',
  'textinputhost.exe','lockapp.exe','logonui.exe','dwm.exe','sihost.exe','runtimebroker.exe',
  'applicationframehost.exe','screensaver.exe','gamebarftserver.exe','shellexperiencehostbroker.exe',
  'shelldisplay.exe','shellhost.exe','widgets.exe','ctfmon.exe','taskhostw.exe','winlogon.exe'
]);

const validExe = exe => /^[^\\/:*?"<>|\x00-\x1f]{1,251}\.exe$/.test(exe) && exe === exe.toLowerCase();

// Only the image basename leaves the native probe. Explorer includes both real
// File Explorer windows and the always-present desktop/taskbar shell.
function applicationName(image, windowClass) {
  if (!image || typeof image !== 'string') return '';
  const exe = path.win32.basename(image).toLowerCase();
  if (!validExe(exe) || ignored.has(exe)) return '';
  if (exe === 'explorer.exe' && !/^(CabinetWClass|ExploreWClass)$/i.test(windowClass)) return '';
  return exe;
}

function createAppUsage({ directory, clock = Date.now }) {
  let days, enabled = false, paused = false, bad = false, dirty = false, failed = false;
  let previous = '', last, writtenAt = 0, cutoffDay;
  const file = () => path.join(directory(), filename);
  function trim(now) {
    if (cutoffDay === keyDay(now)) return;
    cutoffDay = keyDay(now);
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 399);
    const min = keyDay(cutoff);
    for (const date of Object.keys(days)) {
      if (date < min) { delete days[date]; dirty = true; }
    }
  }
  function load() {
    if (days) return;
    days = {};
    try {
      const saved = JSON.parse(fs.readFileSync(file(),'utf8'));
      if (saved?.version !== 1 || !saved.days || typeof saved.days !== 'object' || Array.isArray(saved.days)) throw Error();
      for (const [date, list] of Object.entries(saved.days)) {
        if (!/^\d{4}-\d\d-\d\d$/.test(date) || !list || typeof list !== 'object' || Array.isArray(list)) throw Error();
        for (const [exe, seconds] of Object.entries(list)) {
          if (!validExe(exe) || !Number.isFinite(seconds) || seconds < 0) throw Error();
        }
      }
      days = saved.days;
    } catch (e) {
      bad = e.code !== 'ENOENT';
    }
    writtenAt = clock();
    trim(writtenAt);
  }
  function write(now) {
    if (!dirty || bad) return;
    writtenAt = now;
    try {
      const target = file();
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target+'.tmp', JSON.stringify({version:1,days}));
      fs.renameSync(target+'.tmp',target);
      dirty = false;
    } catch { /* Keep the unsaved interval in memory and retry later. */ }
  }
  // Charge the elapsed span to the previous app, including its last interval
  // before a switch. Discard stalls, wall-clock jumps and the first span after wake.
  function settle(now) {
    let from = last;
    last = now;
    if (!previous || from == null || now <= from || now-from > 10000) return;
    trim(now);
    while (from < now) {
      const date = keyDay(from), midnight = new Date(from);
      midnight.setHours(24,0,0,0);
      const end = Math.min(now, midnight.getTime());
      const row = days[date] ??= {};
      // Save seconds with millisecond resolution so sub-second app switches
      // do not get rounded away and a weekly report can round just once.
      row[previous] = (Math.round((row[previous] || 0)*1000) + (end-from))/1000;
      dirty = true;
      from = end;
    }
  }
  function sample(exe) {
    if (!enabled || paused) return;
    const now = clock();
    settle(now);
    failed = typeof exe !== 'string';
    previous = !failed && validExe(exe) ? exe : '';
    if (now-writtenAt >= 30000 || now < writtenAt) write(now);
  }
  function flush() {
    const now = clock();
    if (enabled && !paused) settle(now);
    write(now);
  }
  function reset() { flush(); previous = ''; last = undefined; }
  function enable(on) {
    if (enabled === !!on) return;
    reset();
    enabled = !!on;
    if (enabled) load();
  }
  function pause(on) {
    if (paused === !!on) return;
    reset();
    paused = !!on;
  }
  function snapshot() {
    load();
    flush();
    // IPC callers select only the week or day requested, never the full journal.
    return { days, enabled, warning: bad || dirty || (enabled && failed) };
  }
  return { sample, enable, pause, flush, snapshot };
}
module.exports = { createAppUsage, applicationName, filename };
