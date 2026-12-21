import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const dir=path.resolve('proof/electron-profile');fs.mkdirSync(dir,{recursive:true});
const exe=path.resolve('apps/desktop/release/黑海岸终端-win32-x64/黑海岸终端.exe');
const profile=fs.mkdtempSync(path.join(dir,'session-'));
const conf={character:'lily',size:220,bridgeEnabled:false,sfxMute:true,showOrbit:true,lockedClickThrough:false,followCursor:false};
fs.writeFileSync(path.join(profile,'omni-pet-settings.json'),JSON.stringify(conf));
const child=spawn(exe,['--user-data-dir='+profile,'--remote-debugging-port=0','--disable-background-networking','--mute-audio','--no-first-run'],{windowsHide:true,stdio:['ignore','ignore','pipe'],env:{...process.env,APPDATA:profile,LOCALAPPDATA:profile}});
let log='';child.stderr.on('data',d=>log+=d.toString());
let sock;
try{
 const portFile=path.join(profile,'DevToolsActivePort');
 let port;
 for(let i=0;i<90;i++){
  if(child.exitCode!==null)throw Error('Exited '+child.exitCode);
  port=log.match(/DevTools listening on ws:\/\/127.0.0.1:(\d+)/)?.[1]||(fs.existsSync(portFile)&&fs.readFileSync(portFile,'utf8').split('\n')[0]);
  if(port)break;
  await wait(100);
 }
 if(!port)throw Error('no port');
 let page;
 for(let i=0;i<80;i++){
   const list=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
   page=list.find(t=>t.type==='page'&&t.url.endsWith('/src/index.html'));if(page)break;await wait(100);
 }
 if(!page)throw Error('No pet page');
 sock=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{sock.onopen=resolve;sock.onerror=reject});
 let i=0,pend=new Map(),errors=[];
 sock.onmessage=({data})=>{
  const m=JSON.parse(data);
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails?.exception?.description);
  if(!pend.has(m.id))return;
  const cb=pend.get(m.id);pend.delete(m.id);cb(m);
 };
 const call=(method,params={})=>new Promise((resolve,reject)=>{
   const id=++i;
   const d=setTimeout(()=>reject(Error('timeout '+method)),8000);
   pend.set(id,m=>{clearTimeout(d);m.error?reject(Error(JSON.stringify(m.error))):resolve(m.result);});
   sock.send(JSON.stringify({id,method,params}));
 });
 const run=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value};
 await call('Runtime.enable');
 await wait(1450);
 const state=await run('({id:pet.getAttribute("rig"),width:pet.offsetWidth,window:innerWidth,period:pet.breathPeriod,sky:stage.dataset.weather,decorations:document.querySelectorAll(".moonFrame,.shore-weather,.emote,.touchEcho").length,hud:getComputedStyle(hud).display,hasDial:!quick.hidden,transparent:getComputedStyle(document.body).backgroundColor})');
 console.log('Windows portable release',state);
 assert.equal(state.id,'lily');assert.equal(state.decorations,0);assert.ok(!state.hasDial);
 await run("window.dispatchEvent(new MouseEvent('contextmenu',{button:2,bubbles:true}));true");await wait(500);
 const labels=await run('Array.from(quick.querySelectorAll("button .label")).filter(n=>n.offsetWidth&&n.offsetHeight).map(n=>n.textContent)');
 console.log('Labels',labels);assert.deepEqual(labels,['主页','互动','对话','卡带','菜圃','更多']);
 await run("quick.querySelector('[data-command=heart]').click();true");await wait(120);assert.equal(await run("quick.dataset.section"),"interact");
 await run("quick.querySelector('[data-command=heart]').click();true");await wait(260);
 assert.equal(await run("quick.hidden&&document.querySelectorAll('.moonFrame,.shore-weather,.emote,.touchEcho').length===0"),true);
 await run("window.dispatchEvent(new MouseEvent('contextmenu',{button:2,bubbles:true}));true");await wait(250);await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));true");
 assert.equal(await run('quick.hidden'),true);
 assert.deepEqual(errors,[]);
 console.log('Interaction, ESC, no stray elements, clean');
}catch(e){console.error(log.slice(-450));throw e}
finally{sock?.close();if(child.exitCode===null)child.kill();await wait(500);}
