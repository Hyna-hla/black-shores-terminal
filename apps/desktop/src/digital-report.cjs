'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { keyDay } = require('./local-day.js');
const { gardenPath } = require('./garden.cjs');

const filename = 'tide-game-days.json';
const validDay = day => /^\d{4}-\d\d-\d\d$/.test(day);
const safe = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;

// Merge overlapping foreground signals into one clock. Never infer time
// from the interval between process launches or count suspended time.
function createGameClock({ directory, clock = Date.now }) {
  let data, last, timer, dirty = false, bad = false, paused = false, foreground = false;
  const running = new Set();
  const file = () => path.join(directory(), filename);
  function start() {
    if (data) return;
    const date = keyDay(clock());
    data = { since: date, days: {} };
    try {
      const saved = JSON.parse(fs.readFileSync(file(), 'utf8'));
      if (!validDay(saved?.since) || !saved.days || typeof saved.days !== 'object' ||
          Array.isArray(saved.days) || !Object.entries(saved.days).every(([d, n]) => validDay(d) && n === safe(n))) throw Error();
      data = saved;
    } catch (e) {
      if (e.code !== 'ENOENT') { bad = true; return; }
      dirty = true;
      write();
    }
  }
  function write() {
    if (bad || !dirty) return;
    try {
      const target = file();
      fs.mkdirSync(path.dirname(target), {recursive:true});
      fs.writeFileSync(target + '.tmp', JSON.stringify(data));
      fs.renameSync(target + '.tmp', target);
      dirty = false;
    } catch { /* Retry after the next sample. */ }
  }
  function sample(now) {
    if (last == null) return;
    let t = last;
    last = now;
    if (now - t > 90_000 || now <= t) return;
    while (t < now) {
      const d = keyDay(t);
      const midnight = new Date(t);
      midnight.setHours(24, 0, 0, 0);
      const end = Math.min(now, midnight.getTime());
      data.days[d] = safe(data.days[d]) + end - t;
      t = end;
    }
    for (const date of Object.keys(data.days).sort().slice(0, -14)) delete data.days[date];
    dirty = true;
  }
  function flush() { sample(clock()); write(); }
  function update() {
    const active = !paused && (running.has('external') || (foreground && running.size > 0));
    if (active === (last != null)) return;
    if (active) {
      start();
      last = clock();
      timer = setInterval(flush, 30_000);
      timer.unref();
    } else {
      clearInterval(timer);
      flush();
      last = null;
    }
  }
  function set(source, active) {
    if (active) running.add(source);
    else running.delete(source);
    update();
  }
  function resetWindow() {
    foreground = false;
    running.delete('arcade');
    update();
  }
  return {
    start, set, flush, resetWindow,
    isPlaying: () => last != null,
    focus(on) { foreground = on; update(); },
    pause(on) { paused = on; update(); },
    snapshot() { start(); flush(); return { ...data, warning: bad || dirty }; },
  };
}

const displayNames = {
  msedge:'Microsoft Edge', chrome:'Google Chrome', firefox:'Firefox', brave:'Brave',
  explorer:'文件资源管理器', notepad:'记事本', code:'Visual Studio Code', devenv:'Visual Studio',
  wechat:'微信', weixin:'微信', qq:'QQ', tim:'TIM', codex:'Codex', chatgpt:'ChatGPT',
  doubao:'豆包', feishu:'飞书', wps:'WPS 文字', winword:'Word', excel:'Excel', powerpnt:'PowerPoint',
  photoshop:'Photoshop', windowsterminal:'Windows 终端', steam:'Steam', cloudmusic:'网易云音乐',
  bilibili:'哔哩哔哩', obs64:'OBS Studio', discord:'Discord', unity:'Unity',
  '黑海岸终端':'黑海岸终端', antigravity:'Antigravity', 'cockpit-tools':'Cockpit Tools',
  gemini:'Gemini', claude:'Claude', cursor:'Cursor', windsurf:'Windsurf',
  trae:'Trae', opencode:'OpenCode', codebuddy:'CodeBuddy', kiro:'Kiro',
};
function usageView(apps, {period='day', date} = {}, now=Date.now()) {
  const today = keyDay(now);
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate()-399);
  const min = keyDay(cutoff);
  const end = date ?? today;
  if (typeof end !== 'string' || !validDay(end) || end > today || end < min ||
      keyDay(end+'T12:00') !== end || !['day','week'].includes(period)) throw Error('日期无效');
  const cursor = new Date(end+'T12:00');
  const totals = new Map();
  let start=end, activeDays=0, total=0;
  for (let i=0; i<(period==='day'?1:7) && keyDay(cursor)>=min; i++) {
    start=keyDay(cursor);
    const list=Object.entries(apps?.days?.[start] || {});
    if (list.length) activeDays++;
    for (const [exe,s] of list) {
      const ms=Math.round(s*1000);
      totals.set(exe,(totals.get(exe)||0)+ms);
      total+=ms;
    }
    cursor.setDate(cursor.getDate()-1);
  }
  const rows=Array.from(totals,([exe,ms])=>{
    const key=exe.slice(0,-4);
    return {exe,label:Object.hasOwn(displayNames,key)?displayNames[key]:key,seconds:ms/1000};
  }).sort((a,b)=>b.seconds-a.seconds || a.exe.localeCompare(b.exe));
  return {period,date:end,today,min,start,activeDays,rows,total:total/1000,enabled:!!apps?.enabled,warning:!!apps?.warning};
}

function reportView({ root, now = Date.now(), inputs, games, haven, counter, apps }) {
  let people = [], journalError = false;
  try {
    const garden = JSON.parse(fs.readFileSync(gardenPath(root), 'utf8'));
    people = Object.values(garden?.journey?.people || {});
  } catch (e) { journalError = e.code !== 'ENOENT'; }
  const days = Array.from({length:7}, (_, i) => {
    const at = new Date(now);
    at.setDate(at.getDate() + i - 6);
    const date = keyDay(at);
    const input = inputs[date];
    // A completed session appears in both journals. Count it once, using
    // the per-companion journal, with the station as an older-save fallback.
    const minutes = people.reduce((sum, person) => sum + safe(person?.week?.[date]), 0);
    const local = safe(haven?.focus.find(row => row.date === date)?.focus);
    return {
      date, keys: input ? safe(input.keys) : null, clicks: input ? safe(input.clicks) : null,
      focus: Math.max(minutes, local), game: date >= games.since ? safe(games.days[date]) : null,
    };
  });
  return {
    days, now, counter: !!counter, since: games.since,
    apps: { day: usageView(apps,{period:'day'},now), week: usageView(apps,{period:'week'},now) },
    warning: !!(games.warning || journalError || haven?.failed || apps?.warning),
  };
}

async function exportImage(parent, dialog, payload) {
  const { bytes, period } = payload || {};
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > 8 * 1024 * 1024 || bytes.byteLength < 33 ||
      !['day','week'].includes(period) || !validDay(payload.date)) throw Error('报告图片无效');
  const png = Buffer.from(bytes);
  if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
      png.readUInt32BE(16) !== 1360 || png.readUInt32BE(20) !== 1150) throw Error('报告图片无效');
  const name = period === 'day' ? '日报' : '周报';
  const result = await dialog.showSaveDialog(parent, {
    title: '导出数字生活' + name,
    defaultPath: '黑海岸-数字生活' + name + '-' + payload.date + '.png',
    filters: [{ name:'PNG 图片', extensions:['png'] }],
  });
  if (result.canceled || !result.filePath) return { canceled:true };
  await fs.promises.writeFile(result.filePath, png);
  return { saved:true };
}

module.exports = { createGameClock, reportView, usageView, exportImage, filename };
