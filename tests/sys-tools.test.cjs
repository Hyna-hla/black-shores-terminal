'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createSystemTools,safeDirectory,dateKey} = require('../apps/desktop/src/sys-tools.cjs');
const host = {name:'Existing Program',publisher:'Example'};
const app = {name:'Example Widget',publisher:'Sample',version:'1.0'};
const fake = data => ({stdout:JSON.stringify(data)});

test('system tools keep the three local palettes, numeric alignment and keyboard affordances', () => {
  const css = fs.readFileSync(path.join(__dirname,'../apps/desktop/src/sys-tools.css'),'utf8');
  assert.match(css, /#tab-tools:has\(\.sys-tool\)/);
  assert.match(css, /color-scheme:\s*light/); // qinglan
  assert.match(css, /\[data-theme=paper\]/);
  assert.match(css, /\[data-tone=low\]:not\(\[data-theme=paper\]\)/);
  assert.match(css, /color-scheme:\s*dark/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
  assert.match(css, /input:focus-visible\s*\+\s*i/);
  assert.match(css, /:is\(button, select, summary\):focus-visible/);
  const calm = fs.readFileSync(path.join(__dirname,'../apps/desktop/src/v38-spatial.css'),'utf8').split('@layer shore-calm {')[1];
  assert.match(calm, /\.sys-tool[\s\S]*transition-duration: var\(--d-fade-calm\)/);
  assert.doesNotMatch(css, /transition:\s*none\s*!important/);
  assert.doesNotMatch(css, /gradient\(|drop-shadow\(|url\(/i);
});

test('system renderer keeps the settings bridge, opt-in controls and explicit recycle confirmation', () => {
  const read = name => fs.readFileSync(path.join(__dirname,'../apps/desktop/src',name),'utf8');
  const js = read('sys-tools.js');
  assert.match(read('settings-preload.cjs'), /tools:.*ipcRenderer\.invoke\('settings:tools',kind,op,payload\)/);
  assert.match(js, /window\.settingsAPI\.tools\(scope,op,payload/);
  assert.match(js, /return \{render,leave\}/);
  for (const id of ['sysDiskRefresh','sysDiskScan','sysDiskEnabled','sysResidueScan','sysResourceRefresh',
    'sysAppNetwork','sysResourceEnabled','sysTime','sysSort']) assert.ok(js.includes(id),id);
  for (const op of ['disk-snapshot','disk-set-enabled','residue-view','residue-scan','residue-trash',
    'resources-view','resources-snapshot','resources-set-enabled','app-network']) assert.ok(js.includes("'" + op + "'"),op);
  assert.match(js, /window\.confirm\([\s\S]*?'residue-trash',\{paths:x\.paths,confirm:true\}/);
  assert.match(js, /role="status" aria-live="polite"/);
  assert.doesNotMatch(js, /ipcRenderer|require\(|\.innerHTML\s*=\s*(error|response)\./);
});

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'bs-sys-test-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const roots = [path.join(dir,'Local')];
  const candidate = path.join(roots[0],app.name,'Cache');
  fs.mkdirSync(candidate,{recursive:true});
  fs.writeFileSync(path.join(candidate,'data_0'),'test');
  const data = {apps:[host,app], moved:[], running:[{Name:'test-worker.exe',ExecutablePath:path.join(dir,'other.exe')}], calls:0};
  const tools = createSystemTools({directory:() => path.join(dir,'store'),roots,trashItem:async file => data.moved.push(file),
    execFileImpl:async (_,args) => {data.calls++;return fake(args.at(-1).includes('Win32_Process') ? data.running : data.apps);}});
  t.after(tools.close);
  return {dir,roots,candidate,data,tools};
}
test('capacity-only refresh preserves directory snapshots, local date, and true comparable growth',async t => {
  const {dir} = fixture(t);
  let at = +new Date(2026,11,28,0,15), used = 650;
  const tools = createSystemTools({directory:() => dir,clock:() => at,
    execFileImpl:async () => fake({root:'C:\\',total:1000,free:1000-used}),
    scanDrive:async () => [{path:'C:\\Apps',bytes:used,partial:false},{path:'C:\\Partial',bytes:used,partial:true}]});
  const first = await tools.invoke('disk-snapshot',{scan:true});
  assert.equal(first.today,'2026-12-28'); assert.equal(first.drives[0].used,650);
  assert.deepEqual(first.growth,[]); assert.equal(first.comparedAt,undefined);
  at = +new Date(2026,11,29,0,30); used += 60;
  const second = await tools.invoke('disk-snapshot');
  assert.equal(second.history.length,2); assert.equal(second.top[0].entries[0].bytes,650);
  assert.deepEqual(Object.keys(second.history[0].values),['C:\\']);
  const third = await tools.invoke('disk-snapshot',{scan:true});
  assert.equal(third.growth.length,1); assert.equal(third.growth[0].delta,60);
  used += 10;
  const fourth = await tools.invoke('disk-snapshot',{scan:true});
  assert.equal(fourth.growth[0].delta,10);
  assert.equal(dateKey(at),'2026-12-29');
});
test('background sampling is opt-in and daily disk scan runs at most once per local day',async t => {
  const {dir} = fixture(t); let clock=+new Date(2026,11,23,23,59), calls=0;
  const options = {directory:() => dir,clock:() => clock,execFileImpl:async () => fake({root:'D:\\',total:5000,free:3700}),scanDrive:async () => {calls++;return [];}};
  async function restart() {
    const svc = createSystemTools(options);
    svc.start(); await new Promise(resolve => setImmediate(resolve)); svc.close();
  }
  await restart(); assert.equal(calls,0);
  await createSystemTools(options).invoke('disk-set-enabled',{enabled:true});
  await restart(); await restart(); assert.equal(calls,1);
  clock += 120000; await restart(); assert.equal(calls,2);
});
test('resources use percent of machine CPU, byte rates, per-adapter deltas and timestamped history',async t => {
  const {dir} = fixture(t); let at=100000, n=0;
  const tools = createSystemTools({directory:() => dir,clock:()=>at,cores:8,foreground:()=>99,
    execFileImpl:async () => fake({
      rows:[{pid:99,name:'foreground',cpu:100},{pid:101,name:'Widget',memory:200,cpu:200,read:1234,write:5678}],
      adapters:[{Name:'A',ReceivedBytes:1000+n,SentBytes:500+n*2},{Name:'B',ReceivedBytes:70-n,SentBytes:100}],
      disk:{DiskReadBytesPersec:700,DiskWriteBytesPersec:10}
    })});
  assert.equal((await tools.invoke('resources-view')).enabled,false);
  await tools.invoke('resources-set-enabled',{enabled:true});
  const one = await tools.invoke('resources-snapshot');
  assert.equal(one.rows.length,1);assert.equal(one.rows[0].cpu,25);assert.equal(one.rows[0].read,1234);
  assert.equal(one.disk.read,700);assert.equal(one.network.received,null);
  at+=300000;n=50;
  const two = await tools.invoke('resources-snapshot');
  assert.equal(two.enabled,true);assert.equal(two.history.length,2);
  assert.equal(two.network.received,50);assert.equal(two.network.sent,100);assert.equal(two.network.matches,1);
  const older=await tools.invoke('resources-view',{at:one.at});assert.equal(older.network.since,null);
  await tools.invoke('resources-set-enabled',{enabled:false});
  assert.equal((await tools.invoke('resources-view')).enabled,false);
});
test('manual baseline, exact product association and explicit single-path recycle',async t => {
  const {roots,candidate,data,tools}=fixture(t);
  assert.equal((await tools.invoke('residue-view')).firstScan,true);assert.equal(data.calls,0);
  assert.equal(safeDirectory(path.join(roots[0],'Microsoft'),roots),false);
  assert.equal(safeDirectory(path.join(roots[0],'Google'),roots),false);
  assert.equal(safeDirectory(path.join(roots[0],'Other','Untrusted'),roots),false);
  assert.equal(safeDirectory('C:\\Windows\\System32',roots),false);
  const first = await tools.invoke('residue-scan');assert.equal(first.firstScan,true);assert.deepEqual(first.items,[]);
  assert.deepEqual((await tools.invoke('residue-scan')).items,[]);
  data.apps=[host];
  const next = await tools.invoke('residue-scan');assert.equal(next.items.length,1);assert.deepEqual(next.items[0].paths,[candidate]);
  assert.deepEqual(next.items[0].preview,['data_0']); assert.equal(next.items[0].bytes,4);
  await assert.rejects(tools.invoke('residue-trash',{paths:[candidate]}),/逐项/);
  await assert.rejects(tools.invoke('residue-trash',{paths:[candidate,candidate],confirm:true}),/逐项/);
  await assert.rejects(tools.invoke('residue-trash',{paths:[path.join(candidate,'..')],confirm:true}),/逐项/);
  await tools.invoke('residue-trash',{paths:[candidate],confirm:true});
  assert.deepEqual(data.moved,[candidate]);assert.equal(fs.existsSync(candidate),true);
  await assert.rejects(tools.invoke('residue-trash',{paths:[candidate],confirm:true}),/逐项/);
});
test('empty inventory, reinstallation, running software and changed content block recycling',async t => {
  const {candidate,data,tools}=fixture(t);
  await tools.invoke('residue-scan');data.apps=[];
  await assert.rejects(tools.invoke('residue-scan'),/不完整/);
  const scan=async()=>{data.apps=[host];assert.equal((await tools.invoke('residue-scan')).items.length,1);};
  const trash=()=>tools.invoke('residue-trash',{paths:[candidate],confirm:true});
  await scan(); data.apps=[host,{...app,version:'2.0'}];await assert.rejects(trash(),/重新安装/);
  await scan(); data.running.push({Name:'ExampleWidget.exe'});await assert.rejects(trash(),/仍在运行/);
  data.running.pop(); await scan();fs.writeFileSync(path.join(candidate,'new_data'),'modified');await assert.rejects(trash(),/变化/);
  fs.writeFileSync(path.join(candidate,'photo.jpg'),'synthetic');
  assert.deepEqual((await tools.invoke('residue-scan')).items,[]);assert.deepEqual(data.moved,[]);
});
test('single word, publisher directory and unrelated caches never become removable',async t => {
  const {roots,data,tools}=fixture(t);
  const apps = [{name:'Onlyword'},{name:'Example Other'},{name:'Google'},{name:'Vendor Shared',publisher:'Vendor Shared'}];
  for (const name of ['Onlyword','Example','Google','Vendor Shared']) fs.mkdirSync(path.join(roots[0],name,'Cache'),{recursive:true});
  data.apps = [host,...apps,...Array.from({length:12},(_,i) => ({name:'Keep App '+i}))];
  await tools.invoke('residue-scan');data.apps = data.apps.filter(x => !apps.includes(x));
  assert.deepEqual((await tools.invoke('residue-scan')).items,[]);
});

test('directory sampler counts nested files, skips junction targets and labels incomplete trees',async t => {
  const {dir}=fixture(t);
  const root=path.join(dir,'volume'), child=path.join(root,'Games','Games A'), outside=path.join(dir,'elsewhere');
  fs.mkdirSync(child,{recursive:true});fs.mkdirSync(outside);
  fs.writeFileSync(path.join(child,'data.bin'),'123456');
  fs.writeFileSync(path.join(outside,'must-not-count.bin'),'123456789');
  fs.symlinkSync(outside,path.join(child,'alias'),process.platform==='win32'?'junction':'dir');
  const rows=await require('../apps/desktop/src/sys-tools.cjs').scanTop(root);
  assert.equal(rows.length,1);assert.equal(rows[0].bytes,6);assert.equal(rows[0].partial,true);
  assert.equal(rows[0].path,path.join(root,'Games'));
});
