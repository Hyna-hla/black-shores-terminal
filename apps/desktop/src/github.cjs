'use strict';
const https = require('node:https');
const repo = 'https://github.com/Hyna-hla/black-shores-terminal';
const api = 'https://api.github.com/repos/Hyna-hla/black-shores-terminal';
const links = Object.freeze({ repo, star:repo, releases:repo+'/releases', latest:repo+'/releases/latest', issues:repo+'/issues' });

function request(path, version, signal) {
  return new Promise((resolve,reject)=>{
    const req=https.get(api+path,{
      signal, timeout:6500,
      headers:{'User-Agent':'BlackShores-Terminal/'+version, Accept:'application/vnd.github+json'}
    },res=>{
      // Never follow Location, including on a renamed or transferred repository.
      if(res.statusCode!==200){
        reject(Object.assign(new Error('GitHub status'),{status:res.statusCode}));
        res.destroy();return;
      }
      let length=0;
      const chunks=[];
      res.on('error',reject);
      res.on('data',chunk=>{
        length+=chunk.length;
        if(length>256*1024){res.destroy(new Error('Response too large'));return}
        chunks.push(chunk);
      });
      res.on('end',()=>{
        try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}
        catch(e){reject(e)}
      });
    });
    req.on('timeout',()=>req.destroy(new Error('Timeout')));
    req.on('error',reject);
  });
}
function parseVersion(tag){
  const m=typeof tag==='string'&&/^v?(\d{1,8})\.(\d{1,8})\.(\d{1,8})(?:[-+][0-9a-z.-]+)?$/i.exec(tag.trim());
  return m?m.slice(1,4).map(Number):null;
}
async function check(version,get=request){
  const signal=AbortSignal.timeout(6500);
  const read=path=>get(path,version,signal);
  const latest=async()=>{
    try{
      const r=await read('/releases/latest');
      return {tag:r.tag_name,date:r.published_at,notes:r.body,source:'release',installer:require('./release-update.cjs').candidate(r,version)};
    }catch(e){
      if(e.status!==404)throw e;
      const tags=await read('/tags?per_page=1');
      if(!Array.isArray(tags))throw Error('Unexpected tags');
      return {tag:tags[0]?.name,source:tags.length?'tag':'empty'};
    }
  };
  const [meta,release]=await Promise.allSettled([read(''),latest()]);
  const count=meta.value?.stargazers_count;
  const stars=Number.isSafeInteger(count)&&count>=0?count:null;
  if(release.status!=='fulfilled')return {ok:false,stars};
  const {tag,date,notes,source,installer}=release.value;
  if(source==='empty')return {ok:meta.status==='fulfilled',stars,source};
  const local=parseVersion(version),remote=parseVersion(tag);
  if(!remote||!local)return {ok:false,stars,reason:'version'};
  const diff=remote.findIndex((v,i)=>v!==local[i]);
  return {ok:true,stars,source,installer:!!installer,size:installer?.size,remoteVersion:remote.join('.'),newer:diff>=0&&remote[diff]>local[diff],
    publishedAt:typeof date==='string'&&Number.isFinite(Date.parse(date))?date:null,
    notes:typeof notes==='string'?notes.replace(/\r/g,'').trim().slice(0,640):''};
}
function createGithub(shell,version){
  let pending;
  return async function github(op,payload){
    if(op==='open'){
      const target=typeof payload==='string'?payload:payload?.target;
      if(typeof target!=='string'||!Object.hasOwn(links,target))return {ok:false};
      try{await shell.openExternal(links[target]);return {ok:true}}catch{return {ok:false}}
    }
    if(op!=='check')return {ok:false};
    pending??=check(version()).catch(()=>({ok:false})).finally(()=>{pending=null});
    return pending;
  };
}
module.exports={createGithub,check,request,parseVersion};
