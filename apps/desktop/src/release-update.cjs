'use strict';
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { request, parseVersion } = require('./github.cjs');

const API = 'https://api.github.com/repos/Hyna-hla/black-shores-terminal/releases/assets/';
const CDN = new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com','github-releases.githubusercontent.com']);
function installerName(version) { return 'BlackShores-Terminal-v'+version+'-Windows-x64-Setup.exe'; }
function candidate(release,current) {
  if (!release || release.draft || release.prerelease || !/^v?\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(release.tag_name)) return null;
  const prev=parseVersion(current), next=parseVersion(release.tag_name);
  if (!next || !prev) return null;
  const changed=next.findIndex((v,i)=>v!==prev[i]);
  if (changed<0 || next[changed]<prev[changed]) return null;
  const version=next.join('.'),name=installerName(version);
  const a=release.assets?.find?.(a=>a?.name===name);
  if (!a || a.state!=='uploaded' || !Number.isSafeInteger(a.id) || a.id<=0 ||
      !Number.isSafeInteger(a.size) || a.size<1024 || a.size>1800*1024*1024 ||
      !/^sha256:[0-9a-f]{64}$/i.test(a.digest)) return null;
  return {version, name, id:a.id, size:a.size, hash:a.digest.slice(7).toLowerCase()};
}
function getStream(url,signal,redirects=0) {
  return new Promise((resolve,reject)=>{
    const req=https.get(url,{signal,timeout:30000,headers:{'User-Agent':'BlackShores-Desktop',Accept:'application/octet-stream'}},res=>{
      if(res.statusCode===200){resolve(res);return;}
      res.destroy();
      if(redirects<3 && [301,302,303,307,308].includes(res.statusCode)){
        try{
          const to=new URL(res.headers.location,url);
          if(to.protocol==='https:' && !to.username && !to.password && !to.port && CDN.has(to.hostname)){
            resolve(getStream(to,signal,redirects+1));return;
          }
        }catch{}
      }
      reject(Error('下载地址无效或不可用'));
    });
    req.on('timeout',()=>req.destroy(Error('连接超时')));
    req.on('error',reject);
  });
}
async function verifyStream(source,target,asset,progress,signal){
  const hash=crypto.createHash('sha256');
  let received=0, percent=-1;
  const meter=new Transform({transform(chunk,_enc,cb){
    received+=chunk.length;
    if(received>asset.size)return cb(Error('安装包过大'));
    hash.update(chunk);
    const n=Math.floor(received/asset.size*100);
    if(percent!==n){percent=n;progress?.(n);}
    cb(null,chunk);
  }});
  await pipeline(source,meter,target,{signal});
  if(received!==asset.size || hash.digest('hex')!==asset.hash)throw Error('安装包校验失败');
}
async function download(asset,folder,progress,signal,open=getStream){
  await fs.promises.mkdir(folder,{recursive:true});
  const file=path.join(folder,asset.name),part=file+'.part';
  await fs.promises.rm(part,{force:true});
  try {
    const res=await open(API+asset.id,signal);
    await verifyStream(res,fs.createWriteStream(part,{flags:'wx'}),asset,progress,signal);
    await fs.promises.rename(part,file);
    return file;
  } finally {await fs.promises.rm(part,{force:true}).catch(()=>{});}
}
async function verifyFile(file,asset) {
  const input=await fs.promises.lstat(file);
  if(!input.isFile()||input.size!==asset.size)return false;
  const hash=crypto.createHash('sha256');
  for await(const data of fs.createReadStream(file))hash.update(data);
  return hash.digest('hex')===asset.hash;
}
function launch(file,restart){
  return new Promise((resolve,reject)=>{
    const args=['/S','/UPDATE'];
    if(restart)args.push('/RELAUNCH');
    const installer=spawn(file,args,{cwd:path.dirname(file),stdio:'ignore',windowsHide:true,detached:true});
    installer.once('error',reject);
    installer.once('spawn',()=>{installer.unref();resolve();});
  });
}

function createUpdater({version,folder,installed,enabled,send,notify,quit,read=request,fetch=download,run=launch}){
  let state={phase:'idle',installed}, ready, task, controller, startTimer, interval, launching=false;
  const publish=(phase,extras={})=>{state={phase,installed,...extras};send(state);return state;};
  async function check(auto=false,manualDownload=false){
    if(task)return task;
    if(!installed||launching)return state;
    const abort=controller=new AbortController();
    task=(async()=>{
      publish('checking');
      const latest=await read('/releases/latest',version,AbortSignal.any([abort.signal,AbortSignal.timeout(12000)]));
      if(abort.signal.aborted)return publish('idle');
      const asset=candidate(latest,version);
      if(!asset){ready=null;return publish('unavailable');}
      const detail={version:asset.version,size:asset.size};
      if(auto&&!enabled())return publish('idle');
      if(!manualDownload&&!auto&&!ready)return publish('available',detail);
      const file=path.join(folder,asset.name);
      ready=null;
      if(!await verifyFile(file,asset).catch(()=>false)){
        publish('downloading',{...detail,percent:0});
        await fetch(asset,folder,n=>publish('downloading',{...detail,percent:n}),abort.signal);
      }
      if(abort.signal.aborted)return publish('idle');
      ready={file,asset};
      if(auto)notify(asset.version);
      return publish('ready',detail);
    })().catch(()=>publish(abort.signal.aborted?'idle':'failed')).finally(()=>{task=null;controller=null;});
    return task;
  }
  function configure(){
    clearInterval(interval);clearTimeout(startTimer);
    if(!installed||!enabled()){controller?.abort(); return;}
    const tick=()=>{if(!ready && enabled())void check(true);};
    startTimer=setTimeout(tick,20000);
    interval=setInterval(tick,6*3600000);
    startTimer.unref();interval.unref();
  }
  async function install(restart){
    if(!ready||task||launching)return false;
    launching=true;
    try{
      const {file,asset}=ready;
      publish('verifying',{version:asset.version});
      if(!await verifyFile(file,asset))throw Error('校验失败');
      await run(file,restart);
      ready=null;
      if(restart)quit();
      return true;
    }catch {ready=null;launching=false;publish('failed');return false;}
  }
  async function handle(op){
    if(op==='update-state')return state;
    if(op==='download')return check(false,true);
    if(op==='cancel'){controller?.abort();return state;}
    if(op==='install')return {ok:await install(true)};
    return {ok:false};
  }
  async function shutdown(){
    clearInterval(interval);clearTimeout(startTimer);controller?.abort();
    if(enabled()&&ready&&!launching)await install(false);
  }
  async function start(){
    if(!installed)return;
    try{
      for(const item of await fs.promises.readdir(folder,{withFileTypes:true})){
        const m=/^BlackShores-Terminal-v(\d+\.\d+\.\d+)-Windows-x64-Setup\.exe(\.part)?$/.exec(item.name);
        if(item.isFile()&&m&&(m[2]||m[1]===version))await fs.promises.unlink(path.join(folder,item.name));
      }
    }catch{}
    configure();
  }
  return {start,check,configure,shutdown,handle};
}
module.exports={candidate,installerName,download,verifyFile,createUpdater};
