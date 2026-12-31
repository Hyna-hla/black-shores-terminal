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
