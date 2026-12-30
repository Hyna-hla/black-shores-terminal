import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import watch from '../apps/desktop/src/game-watch.cjs';
import updates from '../apps/desktop/src/release-update.cjs';
import github from '../apps/desktop/src/github.cjs';
import prefs from '../apps/desktop/src/settings.cjs';
const {candidate,installerName,verifyFile,download,createUpdater}=updates;
const {classify}=watch;

test('fullscreen distinguishes exclusive, borderless, windowed, background, presentations and own windows',()=>{
  const active=(item)=>classify({external:true,quns:5,...item});
  const yes={running:true,foregroundGame:true,fullscreen:true};
  assert.deepEqual(active({quns:3}),yes);
  assert.deepEqual(active({image:'D:\\Gaming\\GenshinImpact.exe',covers:true}),yes);
  assert.deepEqual(active({image:'D:\\SteamLibrary\\steamapps\\common\\Any\\game.exe',covers:true}),yes);
  assert.deepEqual(active({windowClass:'UnityWndClass',covers:true}),yes);
  assert.deepEqual(active({image:'NTЕ-Game-Win64-Shipping.exe',covers:false}),{...yes,fullscreen:false});
  assert.deepEqual(active({background:true}),{...yes,foregroundGame:false,fullscreen:false});
  for (const quns of [2,4]) assert.deepEqual(active({quns,covers:true,image:'msedge.exe'}),{running:true,foregroundGame:false,fullscreen:false});
  assert.deepEqual(active({external:false,quns:3,covers:true}),{running:false,foregroundGame:false,fullscreen:false});
  const p=prefs.normalizeSettings({},[{id:'a'}]);assert.equal(p.pauseFullscreen,true);assert.equal(p.autoUpdate,false);
});

test('watcher emits foreground transitions without an intervening process exit, drops stale async results', {skip:process.platform!=='win32'},async()=>{
  const events=[];let finish;
  const w=watch.createGameWatch((...e)=>events.push(e),()=>false,()=>()=>new Promise(ok=>{finish=ok}));
  const wait=()=>new Promise(ok=>setImmediate(ok));
  const result={running:true,foregroundGame:true,fullscreen:true};
  w.start();finish(result);await wait();
  void w.check();finish({...result,fullscreen:false});await wait();
  void w.check();w.stop();finish(result);await wait();
  assert.deepEqual(events,[[true,true,true],[true,false,true]]);
});

const bytes=Buffer.alloc(4096,42);
const hash=createHash('sha256').update(bytes).digest('hex');
const asset={name:installerName('3.16.0'),size:bytes.length,digest:'sha256:'+hash,id:53,state:'uploaded'};
const release={tag_name:'v3.16.0',assets:[asset]};
const item=candidate(release,'3.15.0');

test('release selection only accepts matching, stable, newer Windows x64 installers with API digest',async()=>{
  assert.equal(item.hash,hash);
  for (const row of [{draft:true},{prerelease:true},{tag_name:'v3.16.0-beta'},{tag_name:'4.0.0'},
    ...[{digest:''},{size:-1},{id:'52'},{name:'android.apk'},{name:'../update.exe'}].map(delta=>({assets:[{...asset,...delta}]}))])
    assert.equal(candidate({...release,...row},'3.15.0'),null);
  assert.equal(candidate(release,'3.16.0'),null);
  assert.equal(candidate(release,'4.1.0'),null);
  const result=await github.check('3.15.0',async p=>p?release:{stargazers_count:5});
  assert(result.installer && result.newer);assert.equal(result.size,bytes.length);
  const fallback=await github.check('3.15.0',async p=>{
    if(p==='/releases/latest')throw Object.assign(Error(),{status:404});
    return p?[{name:'v3.17.0'}]:{};
  });
  assert.equal(fallback.source,'tag');assert.equal(fallback.installer,false);
});
async function getFolder(t){
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'shore-updates-'));
  t.after(()=>fs.rm(folder,{recursive:true,force:true}));return folder;
}
const signal=()=>new AbortController().signal;
test('incomplete, oversized, tampered and cancelled downloads never become runnable',async t=>{
  const folder=await getFolder(t);
  for(const bad of [Buffer.alloc(15),Buffer.alloc(4200),Buffer.alloc(bytes.length)]){
    await assert.rejects(download(item,folder,null,signal(),async()=>Readable.from([bad])));
    assert.deepEqual(await fs.readdir(folder),[]);
  }
  const abort=new AbortController();abort.abort();
  await assert.rejects(download(item,folder,null,abort.signal,async()=>Readable.from([bytes])));
  assert.deepEqual(await fs.readdir(folder),[]);
  let finished;
  const file=await download(item,folder,n=>finished=n,signal(),async url=>{
    assert.equal(url,'https://api.github.com/repos/Hyna-hla/black-shores-terminal/releases/assets/53');
    return Readable.from([bytes.subarray(0,100),bytes.subarray(100)]);
  });
  assert(await verifyFile(file,item));assert.equal(finished,100);
});
test('optional unattended update installs on exit, rechecks disk, and cannot execute in a portable directory',async t=>{
  const folder=await getFolder(t);
  const actions=[];let on=true, downloads=0;
  const options={folder,installed:true,version:'3.15.0',read:async()=>release,enabled:()=>on,
    send:()=>{},notify:()=>{},quit:()=>actions.push('quit'),run:async(_file,restart)=>actions.push(restart),
    fetch:(...args)=>{downloads++;return download(...args,async()=>Readable.from([bytes]));}};
  let u=createUpdater(options);
  assert.equal((await u.check(true)).phase,'ready');assert.deepEqual(actions,[]);
  await u.shutdown();assert.deepEqual(actions,[false]);
  u=createUpdater(options);await u.handle('download');assert.equal(downloads,1);
  await fs.writeFile(path.join(folder,item.name),Buffer.alloc(bytes.length));
  assert.equal((await u.handle('install')).ok,false);assert.deepEqual(actions,[false]);
  on=false;await u.handle('download');await u.shutdown();assert.deepEqual(actions,[false]);
  assert.equal((await u.handle('install')).ok,true);assert.deepEqual(actions,[false,true,'quit']);
  const portable=createUpdater({...options,installed:false});
  assert.equal((await portable.handle('download')).phase,'idle');assert.equal((await portable.handle('install')).ok,false);
});
