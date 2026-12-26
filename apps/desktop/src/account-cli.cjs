'use strict';

const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const path = require('node:path');

function claudeStatus(val,config) {
  if (val.configDirectory && path.resolve(val.configDirectory).toLowerCase()!==path.resolve(config).toLowerCase()) throw new Error('SHARED');
  if (val.loggedIn===false || val.authMethod==='none') return {state:'out',checked:Date.now()};
  if (val.loggedIn!==true || val.authMethod!=='claude.ai') throw new Error('CLI_STATE');
  const plan=/^(pro|max|team|enterprise|free)$/i.test(val.subscriptionType)?val.subscriptionType:'';
  return {state:'in',identity:'Claude',plan,checked:Date.now()};
}
function agyUsage(val) {
  if(val.status!=='SUCCESS'||val.command?.name!=='usage') throw new Error('CLI_STATE');
  const limits=[];
  for(const g of val.command.data?.groups||[]) {
    for(const q of g.buckets||[]) {
      if (q.disabled||!Number.isFinite(q.remaining_fraction))continue;
      const resets=Date.parse(q.reset_time);
      const caption=String(q.name||g.name||'').trim();
      limits.push({title:/^[\p{L}\d ._+()/-]{1,38}$/u.test(caption)?caption:'模型组 '+(limits.length+1),
        left:Math.max(0,Math.min(100,q.remaining_fraction*100)),
        minutes:0,resets:Number.isFinite(resets)?resets:0});
    }
  }
  if(!limits.length)throw new Error('CLI_STATE');
  return {state:'in',identity:'Antigravity',checked:Date.now(),quotaAt:Date.now(),limits:limits.slice(0,20)};
}
async function readClient(id,exe,env,cwd,signal) {
  if(id!=='claude'&&id!=='agy')throw new Error('BAD');
  const args=id==='claude'?['auth','status']:['usage','--json'];
  try {
    const options={env,cwd,signal,windowsHide:true,timeout:18000,maxBuffer:256*1024};
    const text=await run(exe,args,options).then(r=>r.stdout,e=>{
      if(id==='claude'&&e.code===1&&e.stdout)return e.stdout;
      throw e;
    });
    const json=JSON.parse(text);
    return id==='claude'?claudeStatus(json,env.CLAUDE_CONFIG_DIR):agyUsage(json);
  } catch (e) {
    if(signal?.aborted)throw new Error('CANCEL');
    throw new Error(e.message==='SHARED'?'SHARED':'CLI_STATE');
  }
}

module.exports={readClient,agyUsage,claudeStatus};
