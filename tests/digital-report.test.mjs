import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createInputCounts } from '../apps/desktop/src/input-counts.cjs';
import { createHaven, empty, filename as havenFilename } from '../apps/desktop/src/haven.cjs';
import { createGameClock, reportView, exportImage, filename } from '../apps/desktop/src/digital-report.cjs';
import { keyDay } from '../apps/desktop/src/local-day.js';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'bst-report-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return { root, directory:()=>root };
}
test('daily input archives survive midnight, reload, legacy migration and clearing', t=>{
  const {root, directory}=setup(t);
  let date='2026-12-30';
  fs.writeFileSync(path.join(root,'pet-input-counts.json'), JSON.stringify({
    day:'2026-12-29',keys:200,clicks:9,totalKeys:201,totalClicks:12,
  }));
  const create=()=>createInputCounts({directory,today:()=>date,publish(){}});
  const counts=create();
  counts.add(90,5);
  date='2026-12-31';
  counts.add(50,3);
  counts.enable(false);
  const restored=create();
  assert.deepEqual(restored.history(),{
    '2026-12-29':{keys:200,clicks:9},'2026-12-30':{keys:90,clicks:5},'2026-12-31':{keys:50,clicks:3},
  });
  assert.equal(restored.snapshot().totalKeys,341);
  assert.equal(restored.clear(),true);
  assert.deepEqual(create().history(),{});
});
test('foreground clock splits midnight, merges game sources and excludes suspension or stale observations', t=>{
  const {directory}=setup(t);
  let time=new Date(2026,11,31,23,59,50).getTime();
  const clock=()=>time;
  const games=createGameClock({directory,clock});
  games.start();
  games.set('arcade',true);
  time+=3000;
  games.focus(true);
  time+=5000;
  games.set('external',true);
  time+=9000;
  games.focus(false);
  time+=3000;
  games.set('external',false);
  time+=480_000;
  games.focus(true);
  time+=7000;
  games.pause(true);
  time+=3_600_000;
  games.pause(false);
  time+=4000;
  games.resetWindow();
  games.focus(true);
  games.set('arcade',true);
  time+=5000;
  games.set('arcade',false);
  games.resetWindow();
  games.set('external',true);
  time+=6_000_000;
  games.set('external',false);
  assert.deepEqual(createGameClock({directory,clock}).snapshot().days,{
    '2026-12-31':7000,'2027-01-01':26000,
  });
});
test('report deduplicates companion focus and preserves old saves without exposing retired game results',t=>{
  const {root,directory}=setup(t);
  const now=new Date(2027,0,3,9,5).getTime();
  const today=keyDay(now);
  const saved=empty();
  saved.todayRuns['2026-12-31']={stars:2,score:970,at:now-3*86400000};
  saved.records[1]={stars:3,score:1880,at:now};
  saved.collection=['daily']; saved.selected=1;
  fs.writeFileSync(path.join(root,havenFilename), JSON.stringify(saved));
  fs.writeFileSync(path.join(root,'omni-islands.json'),JSON.stringify({journey:{people:{
    a:{week:{[today]:25,'2026-12-31':45}},b:{week:{[today]:50}},
  }}}));
  const haven=createHaven({directory,clock:()=>now});
  haven.act('focus',{minutes:25});
  haven.act('focus',{minutes:50});
  assert.throws(()=>haven.act('result',{}));
  haven.close();
  const stored=JSON.parse(fs.readFileSync(path.join(root,havenFilename)));
  assert.deepEqual(stored.records,saved.records);
  assert.deepEqual(stored.todayRuns,saved.todayRuns);
  assert.ok(stored.collection.includes('daily'));
  const restored=createHaven({directory,clock:()=>now});
  const summary=restored.report();
  restored.close();
  assert.equal(summary.scores,undefined);
  const report=reportView({root,now,inputs:{},games:{since:'2027-01-03',days:{[today]:14000}},haven:summary});
  assert.equal(report.days.length,7);
  assert.equal(report.days[0].date,'2026-12-28');
  assert.equal(report.days[3].score,undefined);
  assert.equal(report.days[3].focus,45);
  assert.equal(report.days[3].game,null);
  assert.deepEqual(report.days.at(-1),{
    date:today,keys:null,clicks:null,focus:75,game:14000,
  });
});
test('invalid game history is preserved and reported as unavailable for saving',t=>{
  const {root,directory}=setup(t);
  const target=path.join(root,filename);
  fs.writeFileSync(target,'damaged');
  const games=createGameClock({directory});
  games.set('external',true);
  games.set('external',false);
  assert.equal(games.snapshot().warning,true);
  assert.equal(fs.readFileSync(target,'utf8'),'damaged');
});
test('PNG export checks the rendered dimensions before opening the save dialog and handles cancellation',async t=>{
  const {root}=setup(t);
  const png=Buffer.alloc(38);
  Buffer.from('89504e470d0a1a0a','hex').copy(png);
  const payload={bytes:png,period:'week',date:'2026-12-28'};
  let called=0;
  const destination=path.join(root,'report.png');
  const dialog={showSaveDialog:async(_parent,options)=>{
    assert.match(options.defaultPath,/周报-2026-12-28\.png$/);
    called++;
    return called===1?{canceled:true}:{filePath:destination};
  }};
  await assert.rejects(exportImage(null,dialog,payload),/图片无效/);
  assert.equal(called,0);
  png.writeUInt32BE(1360,16);png.writeUInt32BE(1150,20);
  assert.deepEqual(await exportImage(null,dialog,payload),{canceled:true});
  assert.equal(fs.existsSync(destination),false);
  assert.deepEqual(await exportImage(null,dialog,payload),{saved:true});
  assert.deepEqual(fs.readFileSync(destination),png);
});

const src = name => fs.readFileSync(new URL('../apps/desktop/src/' + name, import.meta.url), 'utf8');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => path.join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(fs.existsSync);

test('report themes, motion and focus stay local to the preview and its controls', () => {
  const css = src('digital-report.css'), js = src('digital-report.js');
  for (const rule of ['#reportDialog', 'data-theme=paper', 'data-tone=low', 'font-variant-numeric:tabular-nums',
    'prefers-reduced-motion:reduce', 'html[data-motion=off]', ':focus-visible']) assert.ok(css.includes(rule), rule);
  assert.doesNotMatch(css, /url\(|gradient\(/i);
  assert.doesNotMatch(js, /https?:\/\/|\.windowTitle\b|\.filePath\b|createRadialGradient|shadowBlur/);
});

function sampleReport(root) {
  const now = +new Date(2026, 11, 31, 18, 42);
  const apps = {enabled:true, days:{}}, inputs = {}, games = {since:'2026-12-25', days:{}}, haven = {focus:[]};
  for (let i = 0; i < 7; i++) {
    const date = '2026-12-' + (25 + i);
    games.days[date] = [12, 48, 67, 23, 0, 61, 38][i] * 60000;
    haven.focus.push({date, focus:[50, 25, 125, 75, 150, 50, 100][i]});
    inputs[date] = {keys:4102 + 731 * i, clicks:1290 + 147 * i};
    apps.days[date] = {
      'code.exe':8023 + i * 74, 'msedge.exe':5079, '黑海岸终端.exe':3289, 'weixin.exe':1850, 'explorer.exe':1291,
      '非常长的本地应用名称用于检查省略和悬浮时显示全称的桌面程序.exe':620, 'notepad.exe':74, 'empty.exe':0,
    };
  }
  const result = reportView({root, now, inputs, games, haven, counter:true, apps});
  for (const group of Object.values(result.apps)) {
    group.rows[0].label = 'private-window-caption — contract.pdf';
    group.rows[0].windowTitle = 'private-window-caption';
    group.rows[1].filePath = 'C:\\private-folder\\personal.exe';
    group.rows[1].label = group.rows[1].filePath;
    group.rows.at(-1).exe = 'D:\\private-folder\\private-binary.exe';
  }
  return result;
}

// Only local renderer sources, synthetic stats and an in-memory save target reach Edge.
function mockSettings(data) {
  window.data = data;
  Date.now = () => data.now;
  window.settingsAPI = {
    report: async (op, args) => {
      if (op === 'view') return window.data;
      if (op === 'apps') return window.data.apps[args.period];
      if (op !== 'export') throw Error('Unexpected report operation');
      const {bytes, period, date} = args;
      const decoded = await createImageBitmap(new Blob([bytes], {type:'image/png'}));
      // PNG encoders can choose different compression. Compare the decoded pixels.
      const {width, height} = decoded;
      const copy = new OffscreenCanvas(width, height).getContext('2d');
      copy.drawImage(decoded, 0, 0);
      const pixels = copy.getImageData(0, 0, width, height).data;
      const preview = drCard.getContext('2d').getImageData(0, 0, width, height).data;
      window.saved = [period, date, width, height, bytes instanceof Uint8Array && bytes.byteLength < 8 * 1024 * 1024 &&
        pixels.every((v, i) => v === preview[i])];
      decoded.close();
      return {saved:true};
    },
  };
  window.__BS_CONTROL__ = {getSnapshot:() => ({characters:[{id:'mock',name:'小潮'}],current:{character:'mock'}}),
    portrait:async () => 'file:///private-folder/private-photo.png'};
  window.framesReady = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const proto = CanvasRenderingContext2D.prototype;
  const {fillText, fillRect} = proto;
  proto.fillRect = function (...args) {
    if (args[2] === 1360 && args[3] === 1150) window.printed = [];
    return fillRect.apply(this, args);
  };
  proto.fillText = function (value, ...args) {
    window.printed.push(String(value));
    return fillText.call(this, value, ...args);
  };
}

function inspectDialogs() {
  const dialog = usageDialog.open ? usageDialog : reportDialog;
  const failures = [];
  const name = el => el.id || el.className || el.tagName;
  const box = dialog.getBoundingClientRect();
  if (box.left < 0 || box.top < 0 || box.bottom > innerHeight || box.right > innerWidth) failures.push('offscreen');
  for (const el of dialog.querySelectorAll('div,button,time,summary,label,input,strong,canvas')) {
    if (!el.getClientRects().length || el.matches('.dr-zoomed .dr-sheet,input')) continue;
    if (el.scrollWidth > el.clientWidth + 1) failures.push('overflow ' + name(el));
    if (el.scrollHeight > el.clientHeight + 1 && !el.matches('#uaList,.dr-info'))
      failures.push('clipped ' + name(el));
  }
  if (!usageDialog.open && !dialog.classList.contains('dr-zoomed')) {
    const info = dialog.querySelector('.dr-info');
    if (info.scrollHeight > info.clientHeight + 1 && !dialog.querySelector('details').open) failures.push('side panel clipped');
    const r = drCard.getBoundingClientRect();
    if (Math.abs(r.width / r.height - 1360 / 1150) > .001 || r.width < 400) failures.push('poster sizing');
  }
  const targets = usageDialog.open ? '#uaTotal,.ua-row time,.ua-part span' : '#drRange,#drAppTotal,#drTop strong';
  for (const el of dialog.querySelectorAll(targets)) {
    if (!getComputedStyle(el).fontVariantNumeric.includes('tabular-nums')) failures.push('proportional ' + name(el));
  }
  if (document.documentElement.dataset.motion === 'off' && getComputedStyle(dialog.querySelector('button')).transitionDuration !== '0s')
    failures.push('motion enabled');
  if (usageDialog.open) {
    const bottom = uaList.getBoundingClientRect().bottom;
    for (const row of uaList.querySelectorAll('.ua-row')) {
      const box = row.getBoundingClientRect();
      if (box.top < bottom - 1 && box.bottom > bottom + 1) failures.push('partial row ' + row.dataset.exe);
    }
  }
  return failures;
}

test('headless Edge checks the three palettes, narrow dialogs, redacted posters and exact PNG handoff', async t => {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required for Windows screenshots');
  const {root} = setup(t);
  const shots = process.env.USAGE_REPORT_SHOTS_DIR;
  await withHeadlessPage(async ({evaluate, send, screenshot, setViewport, logs}) => {
    const run = fn => evaluate('(' + fn + ')()');
    const css = ['shore-ui.css','coast-desktop.css','haven.css','app-usage.css','digital-report.css'].map(src).join('\n');
    await run(() => {
      document.documentElement.lang = 'zh-CN';
      document.documentElement.dataset.motion = 'off';
      document.body.innerHTML = '<button id="openReport" data-open-report hidden></button><button id="openUsage" data-open-report="apps" hidden></button>';
    });
    await evaluate('document.head.append(Object.assign(document.createElement("style"), {textContent:' +
      JSON.stringify('*{box-sizing:border-box;margin:0;padding:0}body{background:var(--tide-chrome)}' + css) + '}))');
    await evaluate('(' + mockSettings + ')(' + JSON.stringify(sampleReport(root)) + ')');
    for (const file of ['local-day.js','app-usage.js','digital-report.js']) await evaluate(src(file));
    const capture = async name => {
      await run(() => framesReady());
      const png = await screenshot();
      const [width, height] = await run(() => [innerWidth, innerHeight]);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
      if (shots) {
        fs.mkdirSync(shots, {recursive:true});
        fs.writeFileSync(path.join(shots, name + '.png'), png);
      }
      assert.deepEqual(await run(inspectDialogs), [], name);
      assert.doesNotMatch(await run(() => [usageDialog.outerHTML, reportDialog.outerHTML, printed.join('')].join('\n')),
        /private-folder|private-window-caption|private-binary|contract\.pdf|NaN|undefined|Infinity/);
    };
    const close = async id => evaluate('new Promise(resolve => {const d = document.getElementById("' + id +
      '"); d.addEventListener("close", () => resolve(), {once:true}); d.close()})');
    const colors = new Set();
    for (const [width, height, theme, tone, period] of [
      [1440,900,'qinglan','soft','day'], [1440,900,'paper','soft','week'], [1440,900,'qinglan','low','week'],
      [1024,720,'qinglan','soft','week'], [850,660,'paper','soft','day'],
    ]) {
      await setViewport(width, height);
      const suffix = width + '-' + (tone === 'low' ? tone : theme);
      await evaluate('Object.assign(document.documentElement.dataset, ' + JSON.stringify({theme,tone}) + '); openReport.click()');
      await run(() => framesReady());
      await evaluate('document.querySelector("[data-period=' + period + ']").click()');
      assert.equal(await run(() => drExport.disabled || drIncludeApps.checked), false);
      assert.doesNotMatch(await run(() => printed.join('')), /VS Code|Edge|private-/);
      if (theme === 'paper') {
        await run(() => drIncludeApps.click());
        assert.match(await run(() => printed.join('')), /VS Code/);
      }
      colors.add(await run(() => [...drCard.getContext('2d').getImageData(0,0,1,1).data].join(',')));
      await capture('report-' + suffix);
      if (width === 850) {
        await run(() => drZoom.click());
        assert.deepEqual(await run(() => [drCard.clientWidth, drCard.clientHeight, document.activeElement.className]),
          [1360, 1150, 'dr-sheet']);
        await capture('report-original-' + suffix);
        await send('Input.dispatchKeyEvent', {type:'keyDown', key:'Escape', windowsVirtualKeyCode:27});
        await send('Input.dispatchKeyEvent', {type:'keyUp', key:'Escape', windowsVirtualKeyCode:27});
        await run(() => framesReady());
        assert.deepEqual(await run(() => [reportDialog.open, reportDialog.className, document.activeElement.id]), [true, '', 'drZoom']);
      }
      if (width === 1440) {
        await run(async () => {
          window.saved = null;
          drExport.click();
          for (let i = 0; i < 100 && drExport.disabled; i++) await framesReady();
        });
        assert.deepEqual(await run(() => saved), [period, '2026-12-31', 1360, 1150, true]);
      }
      await run(() => drAllApps.click());
      assert.equal(await run(() => document.querySelector('#usageDialog [aria-pressed=true]').dataset.range), period);
      await capture('usage-' + suffix);
      assert.equal(await run(() => {
        const label = uaList.children[5].querySelector('b');
        return label.scrollWidth > label.clientWidth && label.closest('.ua-row').title.includes(label.textContent);
      }), true);
      await close('usageDialog');
      await close('reportDialog');
    }
    assert.equal(colors.size, 3);
    await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await run(() => {
      document.documentElement.dataset.motion = 'full';
      openUsage.click();
    });
    assert.equal(await run(() => getComputedStyle(uaSort).transitionDuration), '0s');
    await run(() => { uaSearch.value = 'no-match'; uaSearch.dispatchEvent(new Event('input')); });
    assert.match(await run(() => uaList.textContent), /没有匹配/);
    await capture('usage-empty');
    await close('usageDialog');
    await run(() => {
      data.apps.day = {...data.apps.day, rows:[], total:0, enabled:false};
      Object.assign(data.days.at(-1), {focus:0, game:null, keys:null, clicks:null});
      openReport.click();
    });
    await run(() => framesReady());
    assert.equal(await run(() => getComputedStyle(drExport).transitionDuration), '0s');
    assert.equal(await run(() => drIncludeApps.disabled && !drExport.disabled), true);
    assert.match(await run(() => printed.join('')), /应用统计已关闭/);
    assert.match(await run(() => printed.join('')), /记录不完整/);
    await capture('report-empty');
    // Changing theme while open must repaint the actual sheet, not only the surrounding UI.
    const background = () => [...drCard.getContext('2d').getImageData(0,0,1,1).data];
    const before = await run(background);
    await run(() => { Object.assign(document.documentElement.dataset, {theme:'qinglan', tone:'low'}); });
    assert.notDeepEqual(await run(background), before);
    await close('reportDialog');
    await run(() => {
      window.originalAPI = settingsAPI.report;
      settingsAPI.report = () => new Promise(resolve => window.finishRead = resolve);
      openReport.click();
    });
    assert.equal(await run(() => drExport.disabled && drZoom.disabled && drRefresh.disabled), true);
    await capture('report-loading');
    await run(() => finishRead({error:'C:\\private-folder\\failure'}));
    await run(() => framesReady());
    assert.equal(await run(() => !drRefresh.disabled && drExport.disabled && !drHint.textContent.includes('private-folder')), true);
    await run(() => { settingsAPI.report = originalAPI; drRefresh.click(); });
    await run(() => framesReady());
    assert.equal(await run(() => drExport.disabled), false);
    assert.deepEqual(await run(() => performance.getEntriesByType('resource').map(e => e.name)), []);
    assert.deepEqual(logs.filter(s => s.startsWith('[exception]')), []);
  }, {executablePath:edge, width:1440, height:900});
});
