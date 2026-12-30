'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash, randomBytes} = require('node:crypto');
const {validate} = require('./arcade-archive.js');

const FORMAT='black-shores.arcade';
const MAX_BYTES=32*1024*1024;
const idPattern=/^[a-f0-9]{16}$/;
const token=()=>randomBytes(8).toString('hex');
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sorted=obj=>Object.fromEntries(Object.keys(obj).sort().map(k=>[k,obj[k]]));
const fingerprint=data=>sha(sorted(data));
function check(ok,text='存档损坏或版本不受支持') { if (!ok) throw Error(text); }
function validClock(clock) {
  return clock && typeof clock==='object' && !Array.isArray(clock) &&
    Object.keys(clock).length<=64 && Object.entries(clock).every(([id,n])=>idPattern.test(id) && Number.isSafeInteger(n) && n>0);
}
function pack(data,clock={},savedAt=Date.now()) {
  validate(data);
  check(validClock(clock));
  const body={format:FORMAT,version:1,savedAt,clock:sorted(clock),data:sorted(data)};
  return {...body,sha256:sha(body)};
}
function unpack(value) {
  check(value?.format===FORMAT && value.version===1 && Number.isSafeInteger(value.savedAt) &&
    value.savedAt>0 && value.savedAt<=8640000000000000 && validClock(value.clock));
  const checked=pack(value.data,value.clock,value.savedAt);
  check(value.sha256===checked.sha256,'存档校验失败，文件可能尚未同步完整');
  return checked;
}
async function readJSON(file,maxBytes=MAX_BYTES) {
  const f=await fs.open(file,'r');
  try {
    const stat=await f.stat();
    check(stat.isFile() && stat.size>0 && stat.size<=maxBytes,'存档为空或文件过大');
    const raw=await f.readFile('utf8');
    check(Buffer.byteLength(raw)<=maxBytes,'存档文件过大');
    try {return JSON.parse(raw);} catch {throw Error('文件不是完整的 JSON 存档');}
  } finally { await f.close(); }
}
async function atomic(file,value) {
  const raw=JSON.stringify(value);
  check(Buffer.byteLength(raw)<=MAX_BYTES,'存档文件超过 32 MB');
  const tmp=file+'.'+token()+'.tmp';
  const handle=await fs.open(tmp,'wx');
  try {
    try { await handle.writeFile(raw,'utf8'); await handle.sync(); } finally { await handle.close(); }
    await fs.rename(tmp,file);
  } catch (e) {
    await fs.unlink(tmp).catch(()=>{});
    throw e;
  }
}
const covers=(a,b)=>Object.entries(b).every(([id,n])=>(a[id]||0)>=n);
function union(clocks) {
  const out={};
  for (const c of clocks) for (const [id,n] of Object.entries(c)) out[id]=Math.max(n,out[id]||0);
  return out;
}

// Each computer replaces only its own file. Vector clocks distinguish an older
// replica from simultaneous offline edits, independent of wall-clock drift.
function planSync(config,local,peers,choice,revision) {
  const digest=fingerprint(local);
  const localChanged=config.base ? config.base!==digest : !!Object.keys(local).length;
  const ours=config.clock||{};
  // A reset Chromium profile can leave the sync settings intact. Never publish
  // an empty image over the last good cloud copy without an explicit choice.
  const emptyChange=localChanged && !Object.keys(local).length;
  const active=peers.filter(p=>(!covers(ours,p.clock) || emptyChange) &&
    !peers.some(q=>q!==p && covers(q.clock,p.clock) && !covers(p.clock,q.clock)));
  if(emptyChange && !active.length)throw Error('本机进度为空，已暂停写入。请检查云盘，或从备份恢复。');
  const all=union([ours,...active.map(p=>p.clock)]);
  const options=active.map(p=>({...p,digest:fingerprint(p.data)}));
  const revisionNow=sha([digest,ours,peers.map(p=>p.sha256).sort()]);
  const variants=new Set(options.map(p=>p.digest));
  if (localChanged || (config.base && !active.some(p=>covers(p.clock,ours)))) variants.add(digest);
  if (choice) check(revision===revisionNow,'存档已发生变化，请重新检查同步版本');
  if ((variants.size>1 || (options.some(p=>!Object.keys(p.data).length) && Object.keys(local).length)) && !choice) {
    return {kind:'conflict',revision:revisionNow,options:options.map(p=>({
      id:p.sha256,device:p.device.slice(-4),savedAt:p.savedAt,items:Object.keys(p.data)
    }))};
  }
  const selected=choice==='local'?null:choice?options.find(p=>p.sha256===choice):options[0];
  if (choice && choice!=='local') check(!!selected,'所选的存档已变化，请重试');
  const data=selected?.data||local, base=fingerprint(data);
  const publish=!!choice || (localChanged && !options.length) ||
    (options.length>1 && !options.some(p=>covers(p.clock,all)));
  if (publish) all[config.device]=(all[config.device]||0)+1;
  return {kind:base!==digest?'pull':publish?'push':'same',base,clock:all,data,publish};
}

function createArcadeFiles({directory,dialog}) {
  let pending=null, busy=false;
  async function run(op,payload={},parent) {
    const root=directory();
    const configFile=path.join(root,'arcade-sync.json');
    const previous=path.join(root,'arcade-before-restore.json');
    await fs.mkdir(root,{recursive:true});
    const readConfig=async()=>{
      let config;
      try {config=await readJSON(configFile,128*1024);}
      catch(e){if(e.code==='ENOENT')return null;throw e;}
      check(typeof config.folder==='string' && path.isAbsolute(config.folder) &&
        idPattern.test(config.device) && validClock(config.clock) &&
        (!config.base || /^[a-f0-9]{64}$/.test(config.base)),'同步设置损坏，请断开后重新选择文件夹');
      return config;
    };
    if (op==='stop') {
      pending=null;
      await fs.unlink(configFile).catch(e=>{if(e.code!=='ENOENT')throw e;});
      return {kind:'stopped'};
    }
    if (op==='status') {
      const config=await readConfig();
      const prior=await fs.stat(previous).catch(()=>null);
      return {folder:config?.folder||'',device:config?.device?.slice(-4),prior:prior?.mtimeMs||0};
    }
    if (op==='choose') {
      const result=await dialog.showOpenDialog(parent,{
        title:'选择两台电脑都能访问的云盘同步文件夹',properties:['openDirectory','createDirectory']});
      if(result.canceled||!result.filePaths[0])return {kind:'cancel'};
      const folder=result.filePaths[0];
      const old=await readConfig();
      if (old?.folder!==folder) {
        const dataDir=path.join(folder,'BlackShores-Arcade');
        await fs.mkdir(dataDir,{recursive:true});
        await atomic(configFile,{folder,device:token(),clock:{},base:null});
        pending=null;
      }
      return {kind:'chosen',folder};
    }
    if (op==='export') {
      const data=pack(payload.data);
      check(Object.keys(data.data).length,'还没有可备份的游乐场记录');
      const out=await dialog.showSaveDialog(parent,{
        title:'备份全部游乐场存档',defaultPath:'黑海岸-游乐场-'+new Date().toISOString().replaceAll(':','-').slice(0,19)+'.json',
        filters:[{name:'游乐场整包存档',extensions:['json']}]});
      if (out.canceled||!out.filePath) return {kind:'cancel'};
      await atomic(out.filePath,data);
      return {kind:'exported',file:path.basename(out.filePath)};
    }
    if (op==='pick'||op==='previous') {
      let file=previous;
      if (op==='pick') {
        const out=await dialog.showOpenDialog(parent,{title:'选择游乐场整包存档',properties:['openFile'],
          filters:[{name:'游乐场整包存档',extensions:['json']}]});
        if (out.canceled||!out.filePaths[0]) return {kind:'cancel'};
        file=out.filePaths[0];
      }
      const archive=unpack(await readJSON(file));
      if (op==='pick') check(Object.keys(archive.data).length,'不能导入空存档');
      return {kind:'preview',data:archive.data,savedAt:archive.savedAt};
    }
    if (op==='protect') {
      await atomic(previous,pack(payload.data));
      return {kind:'protected'};
    }
    if (op==='commit') {
      check(pending && pending.ticket===payload.ticket && pending.root===root,'同步已中止，请重新检查');
      const {finish}=pending;
      pending=null;
      await finish();
      return {kind:'pulled'};
    }
    if (op!=='sync') throw Error('未知存档操作');
    pending=null;
    const config=await readConfig();
    if(!config)return {kind:'off'};
    const local=validate(payload.data);
    const folder=path.join(config.folder,'BlackShores-Arcade');
    const files=(await fs.readdir(folder)).filter(name=>/^shore-arcade-.*\.json$/i.test(name));
    check(files.length<=64,'同步目录中设备过多，请先检查历史文件');
    const peers=[];
    for (const name of files) {
      const match=/^shore-arcade-([a-f0-9]{16})\.json$/.exec(name);
      check(match,'发现云盘生成的冲突副本，请先将副本移出同步目录，可通过整包恢复查看');
      const full=path.join(folder,name);
      check((await fs.lstat(full)).isFile(),'同步文件类型有误');
      const archive=unpack(await readJSON(full));
      check(archive.clock[match[1]]>0);
      peers.push({...archive,device:match[1]});
    }
    const plan=planSync(config,local,peers,payload.choice,payload.revision);
    if(plan.kind==='conflict')return plan;
    const finish=async()=>{
      if (plan.publish) {
        await atomic(path.join(folder,'shore-arcade-'+config.device+'.json'),pack(plan.data,plan.clock));
      }
      if (config.base!==plan.base || !covers(config.clock,plan.clock))
        await atomic(configFile,{...config,clock:plan.clock,base:plan.base});
    };
    if(plan.kind==='pull') {
      const ticket=token();
      pending={ticket,root,finish};
      return {kind:'pull',data:plan.data,ticket};
    }
    await finish();
    return {kind:plan.kind};
  }
  return async (op,payload,parent)=>{
    if (busy) throw Error('正在处理另一项存档操作，请稍后重试');
    busy=true;
    try {return await run(op,payload,parent);}
    finally {busy=false;}
  };
}
module.exports={createArcadeFiles,pack,unpack,planSync};
