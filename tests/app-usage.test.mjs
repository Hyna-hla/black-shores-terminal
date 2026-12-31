import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { createAppUsage, applicationName, filename } from '../apps/desktop/src/app-usage.cjs';
import { usageView, reportView } from '../apps/desktop/src/digital-report.cjs';
import { createGameWatch } from '../apps/desktop/src/game-watch.cjs';
import { normalizeSettings } from '../apps/desktop/src/settings.cjs';
import { sanitizeSettingsPatch } from '../apps/desktop/src/control.cjs';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const midnight = +new Date(2027,0,1);
function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'bst-usage-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  let time=midnight-1500;
  const options={directory:()=>root,clock:()=>time};
  return {root, file:path.join(root,filename), advance:ms=>time+=ms,create:()=>createAppUsage(options)};
}

test('foreground identity omits paths and shell UI, preserving real Explorer and unknown applications',()=>{
  assert.equal(applicationName('C:\\private\\MSedge.EXE','Chrome_WidgetWin_1'),'msedge.exe');
  assert.equal(applicationName('D:\\folder\\本机编辑器.exe','myWindow'),'本机编辑器.exe');
  assert.equal(applicationName('D:\\Apps\\黑海岸终端.exe','Chrome_WidgetWin_1'),'黑海岸终端.exe');
  assert.equal(applicationName('explorer.exe','CabinetWClass'),'explorer.exe');
  for(const c of ['Progman','WorkerW','Shell_TrayWnd','ForegroundStaging','XamlExplorerHostIslandWindow'])
    assert.equal(applicationName('explorer.exe',c),'');
  for(const p of ['SearchHost.exe','LockApp.exe','TextInputHost.exe','StartMenuExperienceHost.exe','',null,'..','bad.exe:18'])
    assert.equal(applicationName(p,'custom'),'');
  assert.equal(normalizeSettings({},[]).trackAppUsage,true);
  assert.equal(normalizeSettings({trackAppUsage:false},[]).trackAppUsage,false);
  assert.equal(sanitizeSettingsPatch({trackAppUsage:'no'},[]).ok,false);
  assert.equal(sanitizeSettingsPatch({trackAppUsage:false},[]).clean.trackAppUsage,false);
});

test('the same foreground probe feeds every usage sample, but only changed game flags', {skip:process.platform!=='win32'}, async t=>{
  const events=[],samples=[];
  let value={running:false,foregroundGame:false,fullscreen:false,app:'a.exe'};
  const watch=createGameWatch((...args)=>events.push(args),()=>false,()=>async()=>value,app=>samples.push(app));
  t.after(watch.stop);
  watch.start();
  await new Promise(resolve=>setImmediate(resolve));
  value={...value,app:'b.exe'};
  await watch.check();await watch.check();
  value={...value,app:''};await watch.check();
  assert.deepEqual(samples,['a.exe','b.exe','b.exe','']);
  assert.equal(events.length,1);
});

test('per-app clock splits midnight, settles switches and pause edges, drops suspension, long gaps and backwards jumps',t=>{
  const {file,advance,create}=setup(t);
  const meter=create();
  meter.sample('off.exe');meter.flush();assert(!fs.existsSync(file));
  meter.enable(true);
  meter.sample('a.exe');advance(2250);meter.sample('b.exe');
  advance(850);meter.sample('');advance(1000);meter.sample('a.exe');
  advance(450);meter.pause(true);
  advance(300_000);meter.sample('locked.exe');meter.pause(false);
  advance(1500);meter.sample('c.exe');
  advance(90_000);meter.sample('c.exe');advance(-3000);meter.sample('c.exe');
  advance(500);meter.enable(false);advance(1400);meter.sample('off.exe');meter.enable(true);
  advance(600);meter.sample('d.exe');advance(750);meter.flush();
  assert.deepEqual(create().snapshot().days,{
    '2026-12-31':{'a.exe':1.5},'2027-01-01':{'a.exe':1.2,'b.exe':.85,'c.exe':.5,'d.exe':.75},
  });
  assert(!fs.existsSync(file+'.tmp'));
});

test('reports group all apps by day/week with no stale or overlapping game totals',t=>{
  const {root}=setup(t);
  const apps={enabled:true,days:{
    '2026-12-25':{'excluded.exe':900},'2026-12-26':{'code.exe':45,'test.exe':20},
    '2027-01-01':{'code.exe':10,'msedge.exe':30,...Object.fromEntries(Array.from({length:50},(_,i)=>['app'+i+'.exe',1]))},
  }};
  const view=reportView({root,now:midnight,apps,inputs:{},games:{since:'2026-12-30',days:{'2027-01-01':5000}}});
  assert.equal(view.apps.day.total,90);
  assert.equal(view.apps.day.rows[0].label,'Microsoft Edge');
  assert.equal(view.apps.week.rows[0].seconds,55);
  assert.equal(view.apps.week.rows.length,53);
  assert.equal(view.apps.week.total,155);
  assert.equal(view.days.at(-1).game,5000);
  assert.equal(usageView(apps,{date:'2026-12-26'},midnight).total,65);
  const named=usageView({enabled:true,days:{'2027-01-01':{'黑海岸终端.exe':12,'antigravity.exe':8}}},{date:'2027-01-01'},midnight);
  assert.deepEqual(named.rows.map(r=>[r.exe,r.label]),[['黑海岸终端.exe','黑海岸终端'],['antigravity.exe','Antigravity']]);
  for(const date of ['2025-01-01','2027-01-02','2026-02-30','..',{}])
    assert.throws(()=>usageView(apps,{date},midnight),/日期/);
});

test('damaged usage file is never overwritten and normal history expires after 400 local dates',t=>{
  const {file,advance,create}=setup(t);
  fs.writeFileSync(file,'invalid');
  const usage=create();
  usage.enable(true);usage.sample('a.exe');advance(500);usage.flush();
  assert(usage.snapshot().warning);
  assert.equal(fs.readFileSync(file,'utf8'),'invalid');
  fs.writeFileSync(file,JSON.stringify({version:1,days:{'2020-01-01':{'old.exe':77},'2026-12-30':{'app.exe':2}}}));
  assert.deepEqual(create().snapshot().days,{'2026-12-30':{'app.exe':2}});
});

const desktopSource = file => fs.readFileSync(new URL('../apps/desktop/src/' + file, import.meta.url), 'utf8');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => path.join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(fs.existsSync);

test('usage controls stay local, scoped and legible in all three themes', () => {
  const css = desktopSource('app-usage.css');
  for (const rule of ['#usageDialog', 'data-theme=paper', 'data-tone=low', 'color-scheme:dark',
    'font-variant-numeric:tabular-nums', 'prefers-reduced-motion:reduce', 'html[data-motion=off]', ':focus-visible'])
    assert.ok(css.includes(rule), rule);
  assert.doesNotMatch(css, /url\(|gradient\(/i);
  assert.doesNotMatch(desktopSource('app-usage.js'), /https?:\/\/|\.windowTitle\b|\.filePath\b/);
});

test('usage formats precise times and fractions, filters, sorts and navigates without losing the global rank', async () => {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required for Windows UI checks');
  await withHeadlessPage(async ({evaluate, send, logs}) => {
    await evaluate("document.body.innerHTML = '<button id=trigger>Open</button>'");
    await evaluate('window.settingsAPI = {report:() => new Promise(resolve => window.reply = resolve), update:async patch => (window.patch = patch, {ok:false})}');
    await evaluate(desktopSource('local-day.js'));
    await evaluate(desktopSource('app-usage.js'));
    const run = fn => evaluate('(' + fn + ')()');
    const press = async (key, keyCode) => {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', {type, key, windowsVirtualKeyCode:keyCode});
    };
    assert.deepEqual(await run(() => [undefined, null, -1, NaN, Infinity, '12', 0, .01, 1, 60, 61, 3600, 3601, 3661.999]
      .map(v => ShoreUsage.duration(v))), ['—','—','—','—','—','—','0 秒','< 1 秒','1 秒','1 分','1 分 1 秒','1 小时','1 小时 1 秒','1 小时 1 分 1 秒']);
    assert.deepEqual(await run(() => [0, .5, 86399.9, 604800, 3600000000, Number.MAX_SAFE_INTEGER, Number.MAX_VALUE]
      .map(v => ShoreUsage.duration(v, true))), ['00:00:00','< 1 秒','23:59:59','168:00:00','1000000:00:00','2501999792983:36:31','—']);
    assert.deepEqual(await run(() => [0, .0002, .5, .9999, 1].map(ShoreUsage.percent)), ['0%','<0.1%','50.0%','>99.9%','100%']);
    assert.deepEqual(await run(() => [ShoreUsage.ratio(1, 0), ShoreUsage.ratio(NaN, 1), ShoreUsage.ratio(2, 1)]), [0, 0, 1]);
    const view = usageView({enabled:true, days:{'2027-01-01':{
      'code.exe':3601, '黑海岸终端.exe':3600, 'msedge.exe':2400, 'black-shores-arcade.exe':.4, 'empty.exe':0,
    }}}, {}, midnight);
    await evaluate('window.view = ' + JSON.stringify(view));
    await run(() => ShoreUsage.open(view));
    assert.deepEqual(await run(() => [...uaList.querySelectorAll('b')].map(el => el.textContent)),
      ['Visual Studio Code','黑海岸终端','Microsoft Edge','内置游乐场','empty']);
    assert.equal(await run(() => uaList.lastChild.querySelector('em').style.width), '0%');
    await run(() => { uaSort.click(); uaSearch.focus(); uaSearch.value = 'EDGE'; uaSearch.dispatchEvent(new Event('input')); });
    assert.deepEqual(await run(() => [uaList.childElementCount, uaList.firstChild.firstChild.textContent,
      uaList.querySelector('.ua-part span').textContent, uaMatches.textContent]), [1, '03', '25.0%', '应用 · 匹配 1 款']);
    await press('Escape', 27);
    assert.equal(await run(() => usageDialog.open && uaList.firstChild.firstChild.textContent), '05');
    await press('ArrowDown', 40);
    await press('ArrowDown', 40);
    assert.equal(await run(() => document.activeElement.dataset.exe), 'black-shores-arcade.exe');
    await press('End', 35);
    assert.equal(await run(() => document.activeElement.dataset.exe), 'code.exe');
    await press('Home', 36);
    assert.equal(await run(() => document.activeElement.dataset.exe), 'empty.exe');
    await run(() => { uaEnabled.click(); });
    assert.deepEqual(await run(() => [patch, uaEnabled.checked, uaEnabled.disabled]), [{trackAppUsage:false},true,false]);
    // Two out-of-order IPC replies must not revert the last selection.
    await run(() => {
      document.querySelector('[data-range=week]').click();
      window.slow = reply;
      document.querySelector('[data-range=day]').click();
      reply(view);
    });
    await run(() => slow({...view, period:'week', rows:[]}));
    assert.equal(await run(() => uaList.children.length), 5);
    assert.equal(await run(() => uaList.hasAttribute('aria-busy')), false);
    await run(() => { uaPrev.click(); reply(null); });
    assert.deepEqual(await run(() => [uaDay.value, uaList.children.length]), [view.date, 5]);
    assert.match(await run(() => uaStatus.textContent), /读取失败/);
    assert.deepEqual(logs.filter(s => s.startsWith('[exception]')), []);
  }, {executablePath:edge});
});
