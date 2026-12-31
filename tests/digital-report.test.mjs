import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createInputCounts } from '../apps/desktop/src/input-counts.cjs';
import { createHaven, empty, filename as havenFilename } from '../apps/desktop/src/haven.cjs';
import { createGameClock, reportView, exportImage, filename } from '../apps/desktop/src/digital-report.cjs';
import { keyDay } from '../apps/desktop/src/local-day.js';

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
