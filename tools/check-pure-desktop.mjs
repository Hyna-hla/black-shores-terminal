import fs from 'node:fs';
import assert from 'node:assert/strict';
import {withHeadlessPage} from './lib/chrome-cdp.mjs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const hosts=JSON.parse(fs.readFileSync('apps/desktop/vendor/roster.json')).characters;
const out='proof/';fs.mkdirSync(out,{recursive:true});
await withHeadlessPage(async({send,evaluate,navigate,logs,setViewport,screenshot})=>{
 await send('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:[
  'window.signal={};window.maskChanges=0;window.errors=[];window.addEventListener("error",e=>errors.push(e.message));',
  'window.petAPI={loadPack:async id=>(await fetch("../vendor/avatars/"+id+".json")).json(),loadSfx:async()=>null,moveMask(){},setHitZones(v){window.zones=v},sendAlphaMask(m){window.mask=m;if(m)maskChanges++},showContextMenu(){window.more=true},dialAction(){},stopDrag(){},startDrag(){},openSettings(){}};',
  'for(const n of "State PlayAction Dial Music Cursor TouchSound BuddyResonance ChatReset ToggleChat Hud Toast BridgeCmd".split(" "))petAPI["on"+n]=cb=>signal[n]=cb;',
  'window.put=(id,size)=>signal.State({character:id,characterName:id,size,packVersion:1,ambientIdle:true,showOrbit:true,followCursor:false,peek:null,chatReady:false,maxFps:30});'
 ].join('\n')});
 await setViewport(422,422);
 await navigate('/apps/desktop/src/index.html');
 try{
 const pick=async (id,size)=>{
   const prev=await evaluate('maskChanges');
   await evaluate('put('+JSON.stringify(id)+','+size+'); true');
   for(let i=0;i<60;i++){
    const result=await evaluate('({changes:maskChanges,rig:pet.getAttribute("rig"),errors,mask:!!window.mask,ornaments:document.querySelectorAll(".shore-weather,.moonFrame,.touchEcho").length})');
    if(result.errors.length)throw Error(JSON.stringify(result.errors));
    assert.equal(result.ornaments,0);
    if(result.changes>prev&&result.mask&&result.rig===id)return;
    await wait(70);
   }
   throw Error('No mask for '+id);
 };
 await pick('lily',220);await wait(260);
 console.log(await evaluate('({name:pet.getAttribute("rig"),motion:pet.breathPeriod,mask:window.mask?.rect,mode:stage.dataset.weather,extra:stage.querySelectorAll(".emote,.moonFrame,.shore-weather,.touchEcho").length})'));
 fs.writeFileSync(out+'lily220.png',await screenshot({x:58,y:58,width:306,height:306}));
 await evaluate('signal.Dial(false,{ready:0,items:[]});true');await wait(400);
 fs.writeFileSync(out+'dial220.png',await screenshot());
 await evaluate("quick.querySelector('[data-command=more]').click();true");
 assert.equal(await evaluate('window.more&&quick.hidden'),true);
 await setViewport(230,230);await evaluate("put('lily',120);true");await wait(320);
 fs.writeFileSync(out+'lily120.png',await screenshot({x:29,y:29,width:172,height:172}));
 await evaluate('signal.Dial(false,{ready:0,items:[]});true');await wait(380);
 fs.writeFileSync(out+'dial120.png',await screenshot());
 await evaluate("quick.querySelector('[data-command=heart]').click();true");
 assert.equal(await evaluate('quick.dataset.section'),'interact');
 await evaluate("for(let i=0;i<2;i++)window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));true");
 assert.equal(await evaluate('quick.hidden'),true);
 await evaluate("signal.PlayAction('cuddle');signal.PlayAction('wink');true");
 await wait(60);
 assert.equal(await evaluate("document.querySelectorAll('.emote,.moonFrame,.touchEcho,.shore-weather').length"),0);
 if(process.argv.includes('--full')){
  const ok=[];
  for (const c of hosts.filter(c=>c.id!=='lily')) {await pick(c.id,120);ok.push(c.id);}
  await pick('lily',120);ok.push('lily');
  assert.equal(ok.length,hosts.length);
  console.log('Loaded all',ok.length,ok.join(','));
 }
 console.log('error events',await evaluate('errors'));
 }finally{if(logs?.length)console.log(JSON.stringify(logs).slice(-850));}
});
