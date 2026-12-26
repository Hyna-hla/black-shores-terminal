'use strict';

// Use the official CLI over its private stdio transport. No port, login URL,
// credential, email address or raw RPC payload is returned to the renderer.
const { spawn } = require('node:child_process');
const { createHmac, randomBytes } = require('node:crypto');
const win = require('./account-windows.cjs');

const flags = ['-c','cli_auth_credentials_store="file"','-c','analytics.enabled=false',
               '-c','check_for_update_on_startup=false'];
const err = code => new Error(code);
// Only compare identities inside this process. Neither a raw email nor the
// session-specific comparison key is a property of the status sent over IPC.
const identitySecret=randomBytes(32), identities=new WeakMap();
function sameAccount(before,after) {
  const key=identities.get(before);
  return !!key && key===identities.get(after);
}
function mask(raw) {
  if (typeof raw !== 'string') return '';
  const m = /^([^@\s]{1,64})@([a-z0-9.-]{1,190})$/i.exec(raw);
  if (!m) return '';
  return Array.from(m[1])[0] + '•••' + (m[1].length>3 ? Array.from(m[1]).at(-1) : '') + '@' + m[2][0] + '•••';
}
function summarize(result) {
  if (result?.account === null) return {state:'out', checked:Date.now()};
  const a = result?.account;
  if (!a || a.type !== 'chatgpt') throw err('MODE');
  const safePlan = /^(free|go|plus|pro|prolite|team|business|enterprise|edu|businessflex|enterpriseflex)$/i;
  const info={state:'in', identity:mask(a.email), plan:safePlan.test(a.planType) ? a.planType : '',checked:Date.now()};
  if (info.identity) {
    const key=createHmac('sha256',identitySecret)
      .update(JSON.stringify([a.email,a.accountId,a.planType])).digest('hex');
    identities.set(info,key);
  }
  return info;
}
function quota(result) {
  const q = result?.rateLimitsByLimitId?.codex || result?.rateLimits;
  const windows = [];
  for (const p of [q?.primary,q?.secondary]) {
    if (!Number.isFinite(p?.usedPercent)) continue;
    windows.push({left:Math.max(0,Math.min(100,100-p.usedPercent)),
      minutes:Number.isInteger(p.windowDurationMins) && p.windowDurationMins>0 ? p.windowDurationMins : 0,
      resets:Number.isSafeInteger(p.resetsAt) && p.resetsAt>0 && p.resetsAt<1e11 ? p.resetsAt*1000 : 0});
  }
  return windows;
}
function official(raw) {
  let url;
  try {url=new URL(raw);} catch {throw err('AUTH_URL');}
  if (url.protocol!=='https:' || url.port || url.username || url.password ||
      !['auth.openai.com','chatgpt.com','auth0.openai.com'].includes(url.hostname)) throw err('AUTH_URL');
  const callback = url.searchParams.get('redirect_uri');
  if (callback && !/^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}\/auth\/callback$/.test(callback)) throw err('AUTH_URL');
  return url.href;
}
async function request({exe,home,cwd,action,signal,openBrowser,progress,spawnChild=spawn}) {
  if (signal?.aborted) throw err('CANCEL');
  const child = spawnChild(exe,[...flags,'app-server'],{cwd,env:win.environment(home),
    windowsHide:true,stdio:['pipe','pipe','ignore'],shell:false});
  let buf = '', serial = 0, closed = false, dead, finished, loginId;
  const pending = new Map();
  function stop(reason) {
    if (dead) return;
    dead = err(reason);
    for (const pair of [...pending.values()]) pair.reject(dead);
  }
  function send(payload) {
    if (dead || closed || child.stdin.destroyed) throw dead || err('RPC');
    child.stdin.write(JSON.stringify(payload)+'\n');
  }
  function invoke(method,params,timeout = 15000) {
    if (dead) return Promise.reject(dead);
    const id = ++serial;
    return new Promise((resolve,reject) => {
      const done = (fn,v) => { clearTimeout(timer); pending.delete(id); fn(v); };
      const timer=setTimeout(()=>done(reject,err(method==='loginWait'?'LOGIN_TIMEOUT':'TIMEOUT')),timeout);
      pending.set(id,{resolve:v=>done(resolve,v),reject:e=>done(reject,e)});
      if (method !== 'loginWait') {
        try {send({method,params,id});} catch(e) {done(reject,e);}
      } else if (finished) pending.get(id).resolve(finished);
    });
  }
  child.once('error',()=>stop('OPEN'));
  child.once('exit',()=>{closed=true;stop('RPC');});
  child.stdin.on('error',()=>stop('RPC'));
  child.stdout.on('error',()=>stop('RPC'));
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk=>{
    buf += chunk;
    if (buf.length>1024*1024) {stop('RPC');buf='';return;}
    let i;
    while ((i=buf.indexOf('\n'))!==-1) {
      const line=buf.slice(0,i); buf=buf.slice(i+1);
      let msg;
      try {msg=JSON.parse(line);} catch {continue;}
      if (msg?.method === 'account/login/completed') {
        finished=msg.params;
        if (loginId && finished?.loginId===loginId) pending.get(serial)?.resolve(finished);
      } else if (!msg?.method && pending.has(msg?.id)) {
        const wait=pending.get(msg.id);
        if (msg.error) wait.reject(err('RPC')); else wait.resolve(msg.result);
      }
    }
  });
  function cancel() {
    try { if (loginId) send({id:0,method:'account/login/cancel',params:{loginId}}); } catch {}
    stop('CANCEL');
  }
  signal?.addEventListener('abort',cancel,{once:true});
  try {
    await invoke('initialize',{clientInfo:{name:'black_shores_terminal',title:'Black Shores Terminal',version:'3.9.2'}});
    send({method:'initialized',params:{}});
    const read = async()=>summarize(await invoke('account/read',{refreshToken:false}));
    let info=await read();
    if (info.state==='out' && action==='login') {
      const auth=await invoke('account/login/start',{type:'chatgpt'});
      if (!auth?.loginId || !auth?.authUrl || auth.type!=='chatgpt') throw err('RPC');
      loginId=auth.loginId;
      await openBrowser(official(auth.authUrl));
      if (dead) throw dead;
      progress();
      const notified=await invoke('loginWait',null,300000);
      if (notified.loginId!==loginId || !notified.success) throw err('LOGIN');
      loginId=null;
      info=await read();
      if (info.state!=='in') throw err('LOGIN');
    }
    if (action==='quota' && info.state==='in') {
      try { info.limits = quota(await invoke('account/rateLimits/read',{},20000)); }
      catch (e) { if (e.message==='CANCEL') throw e; info.limits = []; }
    }
    return info;
  } finally {
    signal?.removeEventListener('abort',cancel);
    if (loginId && !dead) cancel();
    if (!closed) {
      child.stdin.end();
      const timer=setTimeout(()=>{ if (!closed) child.kill(); },1200);
      timer.unref();
      child.once('exit',()=>clearTimeout(timer));
    }
  }
}
module.exports = {request,flags,sameAccount};
