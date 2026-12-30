'use strict';
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');
const execFileAsync = require('node:util').promisify(execFile);
const DISK_FILE = 'sys-disk.json', RESOURCE_FILE = 'sys-resources.json', RESIDUE_FILE = 'sys-residue.json';
const clean = s => String(s || '').replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 220);
const asArray = x => Array.isArray(x) ? x : x ? [x] : [];
const bytes = x => Number.isFinite(+x) && +x >= 0 ? Math.round(+x) : 0;
const norm = p => path.resolve(p).toLowerCase();
const within = (p, root) => norm(p) === norm(root) || norm(p).startsWith(norm(root) + path.sep);
function dateKey(value = Date.now()) {
  const date = new Date(value);
  return [date.getFullYear(), ...[date.getMonth() + 1, date.getDate()].map(x => String(x).padStart(2,'0'))].join('-');
}
function load(file, init) {
  try {
    const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (stored?.version === 2) return stored;
  } catch (e) { if (e.code !== 'ENOENT') throw Error('无法读取本地记录，请检查存储目录。'); }
  return { version: 2, enabled: false, ...init };
}
function save(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(data), 'utf8');
  fs.renameSync(file + '.tmp', file);
}
async function query(exec, script) {
  const prefix = '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); $ErrorActionPreference="Stop"; ';
  const ps = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  try {
    const out = await exec(ps, ['-NoProfile', '-NonInteractive', '-Command', prefix + script],
      { windowsHide:true, timeout:25000, maxBuffer:5 * 1024 * 1024, encoding:'utf8' });
    return JSON.parse(out.stdout.trim());
  } catch { throw Error('Windows 未能读取系统计数或安装记录，请稍后重试。'); }
}

async function drives(exec) {
  const raw = await query(exec, "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { [pscustomobject]@{ root=$_.DeviceID + [char]92; label=$_.VolumeName; total=$_.Size; free=$_.FreeSpace } } | ConvertTo-Json -Compress");
  const list = asArray(raw).map(v => ({root:clean(v.root), label:clean(v.label), total:bytes(v.total), free:bytes(v.free), used:Math.max(0,bytes(v.total)-bytes(v.free))}))
    .filter(d => /^[a-z]:\\$/i.test(d.root) && d.total > 0 && d.free <= d.total);
  if (!list.length) throw Error('没有读取到本机固定磁盘，已保留上次快照。');
  return list;
}
// Bound both parallelism and the total number of filesystem calls. Each folder
// gets its own budget, so a long system tree cannot monopolize the sample.
async function directorySize(root, deadline, budget) {
  const dirs = [{ dir:root, level:0 }];
  let size = 0, seen = 0, partial = false;
  outer: while (dirs.length) {
    const {dir,level} = dirs.shift();
    if (Date.now() >= deadline || budget.remaining <= 0) { partial = true; break; }
    try {
      const stat = await fsp.lstat(dir);
      if (stat.isSymbolicLink() || !stat.isDirectory() || norm(await fsp.realpath(dir)) !== norm(dir)) { partial = true; continue; }
      const stream = await fsp.opendir(dir);
      for await (const entry of stream) {
        if (++seen > 8000 || --budget.remaining < 0 || Date.now() >= deadline) { partial = true; break outer; }
        if (entry.isSymbolicLink()) { partial = true; continue; }
        const file = path.join(dir,entry.name);
        if (entry.isDirectory()) {
          if (level < 6) dirs.push({dir:file,level:level+1});
          else partial = true;
        } else if (entry.isFile()) {
          try {
            const info = await fsp.lstat(file);
            if (info.isFile() && !info.isSymbolicLink()) size += info.size;
            else partial = true;
          } catch { partial = true; }
        }
      }
    } catch { partial = true; }
  }
  return {path:root, bytes:size, partial, seen};
}
async function scanTop(root) {
  const deadline = Date.now() + 5500;
  const budget = { remaining:32000 }, result = [];
  const folders = [];
  try {
    for await (const e of await fsp.opendir(root)) {
      if (folders.length >= 80 || Date.now() >= deadline) break;
      if (e.isDirectory() && !e.isSymbolicLink() && !/^(?:\$|System Volume Information$|Windows$)/i.test(e.name))
        folders.push(path.join(root,e.name));
    }
  } catch { return []; }
  async function worker() {
    while (folders.length && budget.remaining > 0 && Date.now() < deadline) {
      const entry = await directorySize(folders.shift(),deadline,budget);
      if (entry.seen || !entry.partial) result.push(entry);
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  return result.sort((a,b) => b.bytes - a.bytes);
}
function diskView(state, at) {
  const history = Object.entries(state.days).sort(([a],[b]) => a.localeCompare(b)).map(([date,record]) => ({
    date, at:record.at, values:Object.fromEntries(record.drives.map(d => [d.root,d]))
  }));
  return { today:dateKey(at), enabled:!!state.enabled, history, drives:history.length ? Object.values(history.at(-1).values) : [],
    top:state.top || [], growth:state.growth || [], scannedAt:state.scannedAt, comparedAt:state.comparedAt, scanned:!!state.scannedAt };
}
async function diskSnapshot(directory, exec, scan=false, options={}) {
  const at = (options.clock || Date.now)(), file = path.join(directory(), DISK_FILE);
  const list = await drives(exec), top = [];
  if (scan) {
    for (const d of list.slice(0,8)) top.push({ root:d.root, entries:await (options.scanDrive || scanTop)(d.root) });
  }
  const state = load(file, {days:{}});
  state.days[dateKey(at)] = {at,drives:list};
  state.days = Object.fromEntries(Object.entries(state.days).sort(([a],[b]) => a.localeCompare(b)).slice(-120));
  if (scan) {
    const last = new Map((state.top || []).flatMap(g => g.entries.map(x => [norm(x.path),x])));
    state.comparedAt = state.scannedAt;
    state.scannedAt = at;
    state.growth = top.flatMap(g => g.entries.flatMap(x => {
      const prev = last.get(norm(x.path));
      if (!prev || x.partial || prev.partial || x.bytes <= prev.bytes) return [];
      return [{root:g.root, path:x.path, bytes:x.bytes, delta:x.bytes-prev.bytes}];
    })).sort((a,b) => b.delta-a.delta).slice(0,30);
    state.top = top;
  }
  save(file,state);
  return diskView(state,at);
}

const INVENTORY = [
  "$base='Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall';",
  "$keys=@(('HKCU:\\'+$base),('HKLM:\\'+$base),'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall');",
  '$apps=@(foreach($root in $keys){ if(Test-Path -LiteralPath $root){ foreach($sub in (Get-ChildItem -LiteralPath $root)){',
  "$n=$sub.GetValue('DisplayName'); if($n){ [pscustomobject]@{name=$n;version=$sub.GetValue('DisplayVersion');publisher=$sub.GetValue('Publisher');location=$sub.GetValue('InstallLocation')} } } } });",
  'ConvertTo-Json -InputObject $apps -Compress'
].join(' ');
async function inventory(exec, previous=[]) {
  const list = asArray(await query(exec,INVENTORY)).map(x => ({
    name:clean(x.name), version:clean(x.version), publisher:clean(x.publisher), location:clean(x.location)
  })).filter(x => x.name);
  if (!list.length || (previous.length >= 5 && list.length < previous.length * .7))
    throw Error('安装列表不完整或变化过大，已暂停识别并保留上次记录。');
  return list;
}
const shared = /^(?:microsoft|google|apple|adobe|windows|intel|nvidia|amd|mozilla|packages|programs|temp|cache|common files|programdata|application data|users|desktop|downloads|documents|black shores|黑海岸终端|腾讯|百度|网易)$/i;
function safeDirectory(candidate, roots=[process.env.APPDATA,process.env.LOCALAPPDATA]) {
  if (typeof candidate !== 'string' || !path.isAbsolute(candidate) || /^\\\\/.test(candidate) ||
      /(?:^|[\\/])\.\.?(?:[\\/]|$)/.test(candidate) || shared.test(path.basename(candidate))) return false;
  const protectedDirs = [process.env.WINDIR, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], __dirname].filter(Boolean);
  return !protectedDirs.some(p => within(candidate,p) || within(p,candidate)) &&
    roots.filter(Boolean).some(root => path.isAbsolute(root) && norm(path.dirname(candidate)) === norm(root));
}
const compact = name => String(name || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const productName = name => clean(name).replace(/\s+(?:v?\d+(?:\.\d+){1,4}|\((?:x64|x86|64[- ]bit|32[- ]bit)\))$/i,'').trim();
function stillInstalled(app, apps) {
  const key = compact(productName(app.name));
  return !key || apps.some(x => {
    const k = compact(productName(x.name));
    return k && (k === key || k.startsWith(key) || key.startsWith(k) ||
      (app.location && x.location && norm(app.location) === norm(x.location)));
  });
}
function candidateNames(app) {
  const product = productName(app.name);
  const words = product.match(/[\p{L}]{2,}/gu) || [];
  if ((words.length < 2 && !/[\u3400-\u9fff]{4,}/u.test(product)) || product.length < 4 ||
      /[<>:"/\\|?*]|[. ]$/.test(product) || shared.test(product) || compact(product) === compact(app.publisher)) return [];
  return [...new Set([product,product.replace(/[\s_-]+/g,'')])];
}
// Review individual cache/config directories only, never a whole application
// profile. Reject links, executables, user documents and oversized trees.
const residueTypes = /^(?:Cache|Code Cache|GPUCache|ShaderCache|DawnCache|Logs?|Crashpad|Config(?:uration)?|Settings)$/i;
const dataTypes = /\.(?:docx?|xlsx?|pptx?|pdf|rtf|odt|psd|dwg|jpg|jpeg|png|webp|gif|mp[34]|mkv|avi|wav|zip|7z|rar|exe|dll|msi|com|sys|bat|ps1|lnk|cmd|scr|vbs|pfx|pem|key|kdbx)$/i;
async function plainDirectory(dir) {
  const st = await fsp.lstat(dir);
  if (st.isSymbolicLink() || !st.isDirectory() || norm(await fsp.realpath(dir)) !== norm(dir)) throw Error('目录已变化或包含链接。');
  return st;
}
async function inspectCandidate(dir) {
  const rootStat = await plainDirectory(dir), stack = [dir], preview = [];
  let count = 0, size = 0, latest = rootStat.mtimeMs;
  while (stack.length) {
    const current = stack.pop();
    await plainDirectory(current);
    for await (const e of await fsp.opendir(current)) {
      if (++count > 4000 || e.isSymbolicLink() || dataTypes.test(e.name)) throw Error('目录过大，或含链接、程序或个人文件。');
      const item = path.join(current,e.name), st = await fsp.lstat(item);
      if (st.isSymbolicLink()) throw Error('候选目录包含链接。');
      if (st.isDirectory()) stack.push(item);
      else if (st.isFile()) {
        if (st.nlink > 1) throw Error('候选目录包含硬链接。');
        if (preview.length < 4) preview.push(path.relative(dir,item));
        size += st.size;
        if (size > 1024 ** 3) throw Error('候选目录过大。');
      } else throw Error('候选目录包含未知文件。');
      latest = Math.max(latest,st.mtimeMs);
    }
  }
  return { count, bytes:size, preview, signature:[rootStat.dev,rootStat.ino,rootStat.birthtimeMs,latest,count,size].join('|') };
}
async function findResidue(app, roots, current, storeDir) {
  const candidates = [];
  for (const base of roots) for (const leaf of candidateNames(app)) {
    const profile = path.join(base,leaf);
    if (!safeDirectory(profile,roots) || within(storeDir,profile) ||
        current.some(x => x.location && path.isAbsolute(x.location) && within(x.location,profile))) continue;
    try {
      await plainDirectory(base); await plainDirectory(profile);
      for await (const entry of await fsp.opendir(profile)) {
        if (!entry.isDirectory() || entry.isSymbolicLink() || !residueTypes.test(entry.name)) continue;
        const dir = path.join(profile,entry.name);
        try {
          const info = await inspectCandidate(dir);
          candidates.push({ ...app, ...info, paths:[dir], removable:true,
            evidence:'先前有安装记录，本次已消失。完整产品名与应用数据目录一致。' });
        } catch { /* Unverifiable candidates are never offered for recycling. */ }
      }
    } catch { /* Missing, inaccessible and redirected profiles are ineligible. */ }
  }
  return candidates;
}
async function runningUnder(exec, profile, app) {
  const rows = await query(exec, 'ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process | Select-Object Name,ExecutablePath)');
  if (!Array.isArray(rows) || !rows.length) throw Error('无法核实正在运行的程序，已取消操作。');
  return rows.some(p => {
    if (p.ExecutablePath && (within(p.ExecutablePath,profile) || (app.location && path.isAbsolute(app.location) && within(p.ExecutablePath,app.location)))) return true;
    const n = compact(String(p.Name || '').replace(/\.exe$/i,''));
    return n.length >= 4 && compact(productName(app.name)).includes(n);
  });
}
function residueService(file, exec, roots, trash, clock) {
  let allowed = new Map();
  const view = () => {
    const state = load(file(), {apps:[]});
    return {scannedAt:state.scannedAt, installed:state.apps.length, firstScan:!state.scannedAt, items:[]};
  };
  async function scan() {
    allowed.clear();
    const state = load(file(), {apps:[],pending:[]}), current = await inventory(exec,state.apps);
    const firstScan = !state.scannedAt, at = clock();
    const missing = new Map();
    for (const app of [...state.pending,...state.apps]) {
      if (candidateNames(app).length && !stillInstalled(app,current)) missing.set(compact(productName(app.name)),app);
    }
    const found = new Map();
    for (const app of missing.values()) {
      for (const item of await findResidue(app,roots,current,path.dirname(file()))) found.set(item.paths[0],item);
    }
    const pending = [...missing.values()].filter(app => [...found.values()].some(item => item.name === app.name));
    save(file(),{version:2,apps:current,pending,scannedAt:at});
    allowed = found;
    return {firstScan, scannedAt:at, installed:current.length, items:[...found.values()].map(({signature,location,...item}) => item)};
  }
  async function recycle(payload) {
    const list = payload?.paths;
    if (payload?.confirm !== true || !Array.isArray(list) || list.length !== 1 || !allowed.has(list[0]))
      throw Error('请逐项确认最近一次扫描得到的候选目录。');
    const dir = list[0], app = allowed.get(dir), profile = path.dirname(dir);
    allowed.delete(dir);
    const state = load(file(),{apps:[],pending:[]}), current = await inventory(exec,state.apps);
    if (!state.pending.some(x => x.name === app.name) || stillInstalled(app,current)) throw Error('软件已重新安装或记录变化，请重新扫描。');
    if (!safeDirectory(profile,roots) || !residueTypes.test(path.basename(dir)) ||
        !candidateNames(app).includes(path.basename(profile)) || within(path.dirname(file()),profile) ||
        current.some(x => x.location && path.isAbsolute(x.location) && within(x.location,profile)) ||
        await runningUnder(exec,profile,app)) throw Error('软件可能仍在运行，或目录归属已变化。');
    await plainDirectory(path.dirname(profile)); await plainDirectory(profile);
    const info = await inspectCandidate(dir);
    if (info.signature !== app.signature) throw Error('目录内容发生变化，请重新扫描后核对。');
    await trash(dir);
    return { moved:[dir], at:clock() };
  }
  return { view, scan, recycle };
}

const RESOURCE_QUERY = [
  '$self=$PID;',
  '$rows=@(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.IDProcess -gt 0 -and $_.IDProcess -ne $self } | ForEach-Object {',
  '[pscustomobject]@{pid=$_.IDProcess;name=$_.Name;memory=$_.WorkingSetPrivate;cpu=$_.PercentProcessorTime;read=$_.IOReadBytesPersec;write=$_.IOWriteBytesPersec} });',
  '$net=@(); try { $net=@(Get-NetAdapterStatistics | Select-Object Name,ReceivedBytes,SentBytes) } catch {};',
  '$disk=$null; try { $disk=Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk -Filter "Name=\'_Total\'" | Select-Object DiskReadBytesPersec,DiskWriteBytesPersec } catch {};',
  '[pscustomobject]@{rows=$rows;adapters=$net;disk=$disk} | ConvertTo-Json -Depth 4 -Compress'
].join(' ');
let getActive;
function foregroundPid() {
  try {
    if (!getActive) {
      const user = require('koffi').load('user32.dll');
      const fg = user.func('intptr_t __stdcall GetForegroundWindow()');
      const owner = user.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t, _Out_ uint32_t *)');
      getActive = () => { const pid = [0]; owner(fg(),pid); return pid[0]; };
    }
    return getActive();
  } catch { return 0; }
}
function networkDelta(prev, adapters, at) {
  const previous = new Map((prev?.adapters || []).map(x => [x.Name,x]));
  let received=0, sent=0, matches=0;
  for (const adapter of adapters) {
    const before = previous.get(adapter.Name);
    if (!before || adapter.ReceivedBytes < before.ReceivedBytes || adapter.SentBytes < before.SentBytes) continue;
    received += adapter.ReceivedBytes - before.ReceivedBytes;
    sent += adapter.SentBytes - before.SentBytes; matches++;
  }
  return {scope:'本机网卡合计', received:matches ? received : null, sent:matches ? sent : null,
    at, since:matches ? prev.at : null, available:adapters.length > 0, matches};
}
function resourceView(state) {
  const history = state.samples.map(s => s.at);
  const current = state.samples.at(-1) || {rows:[]};
  return {...current, enabled:!!state.enabled, history};
}
async function resourceSnapshot(file, exec, clock, foreground, cores) {
  const fg = foreground(), raw = await query(exec,RESOURCE_QUERY), at = clock();
  const rows = asArray(raw.rows).map(x => ({
    pid:bytes(x.pid),name:clean(x.name), memory:bytes(x.memory),read:bytes(x.read),write:bytes(x.write),
    cpu:Math.min(100,Math.max(0,(Number(x.cpu)||0)/cores))
  })).filter(x => x.pid && x.name && x.pid !== fg).sort((a,b) => b.cpu-a.cpu || b.memory-a.memory);
  if (!rows.length) throw Error('未读取到进程计数，已保留上次记录。');
  const adapters = asArray(raw.adapters).filter(x => x.Name && x.ReceivedBytes != null && x.SentBytes != null)
    .map(x => ({Name:clean(x.Name),ReceivedBytes:bytes(x.ReceivedBytes),SentBytes:bytes(x.SentBytes)}));
  const state = load(file,{samples:[]}), network = networkDelta(state.last,adapters,at);
  const disk = raw.disk ? {read:bytes(raw.disk.DiskReadBytesPersec),write:bytes(raw.disk.DiskWriteBytesPersec)} : null;
  // Preserve the busiest groups across metrics without storing full process lists.
  const pick = score => [...rows].sort((a,b) => score(b)-score(a)).slice(0,25);
  const selected = [...new Set([...rows.slice(0,30),...pick(x => x.memory),...pick(x => x.read+x.write)])];
  selected.sort((a,b) => b.cpu-a.cpu || b.memory-a.memory);
  const sample = {at,network,disk,rows:selected, foregroundExcluded:!!fg, total:rows.length};
  state.last = {at,adapters};
  state.samples = [...state.samples,sample].slice(-168);
  save(file,state);
  return resourceView(state);
}

function createSystemTools({directory,settingsWindow,execFileImpl=execFileAsync,clock=Date.now,
  scanDrive=scanTop, foreground=foregroundPid, cores=os.cpus().length || 1,
  roots=[process.env.APPDATA,process.env.LOCALAPPDATA].filter(Boolean),
  trashItem=dir => require('electron').shell.trashItem(dir)}={}) {
  const root = typeof directory === 'function' ? directory : () => directory || os.tmpdir();
  const file = name => path.join(root(),name);
  const residue = residueService(() => file(RESIDUE_FILE),execFileImpl,[...new Set(roots)],trashItem,clock);
  const disk = () => load(file(DISK_FILE),{days:{}});
  const resources = () => load(file(RESOURCE_FILE),{samples:[]});
  let timer = null;
  const jobs = new Map();
  function exclusive(key,fn) {
    if (jobs.has(key)) return jobs.get(key);
    const job = Promise.resolve().then(fn).finally(() => jobs.delete(key));
    jobs.set(key,job);
    return job;
  }
  async function invoke(op,payload={}) {
    switch (op) {
      case 'disk-view': return diskView(disk(),clock());
      case 'disk-snapshot': {
        if (jobs.has('disk')) {
          const previous = await jobs.get('disk');
          if (!payload.scan || previous.scannedAt === previous.history.at(-1)?.at) return previous;
        }
        return exclusive('disk',() => diskSnapshot(root,execFileImpl,!!payload.scan,{clock,scanDrive}));
      }
      case 'disk-set-enabled':
      case 'resources-set-enabled': {
        const isDisk = op === 'disk-set-enabled', state = isDisk ? disk() : resources();
        state.enabled = payload.enabled === true;
        save(file(isDisk ? DISK_FILE : RESOURCE_FILE),state);
        return {enabled:state.enabled};
      }
      case 'resources-view': {
        const state = resources();
        if (payload.at != null) {
          const sample = state.samples.find(s => s.at === payload.at);
          if (!sample) throw Error('该采样已过期，请刷新列表。');
          return {...sample, enabled:state.enabled, history:state.samples.map(s => s.at)};
        }
        return resourceView(state);
      }
      case 'resources-snapshot':
        return exclusive('resources',() => resourceSnapshot(file(RESOURCE_FILE),execFileImpl,clock,foreground,Math.max(1,cores)));
      case 'residue-view': return residue.view();
      case 'residue-scan':
      case 'residue-trash': {
        if (jobs.has('residue')) throw Error('请等待当前操作完成。');
        return exclusive('residue',() => op === 'residue-scan' ? residue.scan() : residue.recycle(payload));
      }
      default: throw Error('不支持的系统工具操作。');
    }
  }
  async function tick() {
    try {
      const d = disk(), r = resources();
      const tasks = [];
      if (d.enabled && (!d.scannedAt || dateKey(d.scannedAt) !== dateKey(clock())))
        tasks.push(invoke('disk-snapshot',{scan:true}));
      if (r.enabled && (!r.samples.length || clock() - r.samples.at(-1).at >= 295000))
        tasks.push(invoke('resources-snapshot'));
      await Promise.allSettled(tasks);
    } catch { /* Keep previous records and retry on the next tick. */ }
  }
  function start() {
    if (timer) return;
    timer = setInterval(tick,5*60000);
    timer.unref?.();
    void tick();
  }
  function close() { clearInterval(timer); timer=null; }
  return {invoke,start,close};
}
module.exports = {createSystemTools,safeDirectory,dateKey,DISK_FILE,RESOURCE_FILE,diskSnapshot,scanTop};
