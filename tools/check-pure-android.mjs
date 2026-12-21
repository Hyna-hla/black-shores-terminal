import fs from 'node:fs';
import assert from 'node:assert/strict';
import {withHeadlessPage} from './lib/chrome-cdp.mjs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const out='proof/';fs.mkdirSync(out,{recursive:true});
await withHeadlessPage(async({send,evaluate,navigate,logs,setViewport,screenshot})=>{
 await send('Page.addScriptToEvaluateOnNewDocument',{source:[
   'window.errors=[];window.addEventListener("error",e=>errors.push(e.message));window.androidPack={};window.closes=0;',
   'window.AndroidOverlay={closeMenu(){closes++},loadPack:id=>androidPack[id],listCustomPacks:()=>"[]",selectCharacter(){},playCry(){}};'
 ].join('\n')});
 await send('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
 await setViewport(189,189);
 await navigate('/apps/android/assets/overlay.html');
 try{
 await evaluate("(async()=>{for (const id of ['lily','denia'])androidPack[id]=await (await fetch('vendor/avatars/'+id+'.json')).text();__applyOverlayConfig('lily',150,0);return true})()");
 await wait(760);
 const info=await evaluate("({id:pet.getAttribute('rig'),size:pet.offsetWidth,mode:wrap.dataset.weather,extra:document.querySelectorAll('.moonFrame,.shore-weather,.touchEcho,.emote').length,errors})");
 console.log(info); assert.equal(info.id,'lily');assert.equal(info.extra,0);assert.equal(info.mode,'plain');
 fs.writeFileSync(out+'mobile.png',await screenshot());
 for(const [size,w,h,x,above,action] of [[150,272,261,165,false,'cuddle'],[100,272,198,65,true,'snack'],[260,328,360,164,false,'clock'],[150,272,261,133,true,'close']]){
  const normal=Math.round(size*1.26);
  await setViewport(normal,normal);
  await evaluate('__applyOverlayConfig("lily",'+size+',0);true');
  await wait(100);
  await setViewport(w,h);
  await evaluate('__menu('+above+','+x+');true');await wait(230);
  const data=await evaluate('(()=>{const b=pet.getBoundingClientRect(),menu=miniMenu.getBoundingClientRect();return {first:b.top,last:b.bottom,x:(b.left+b.right)/2,mt:menu.top,mb:menu.bottom,min:Math.min(...[...miniMenu.children].map(btn=>Math.min(btn.offsetWidth,btn.offsetHeight))),labels:miniMenu.innerText,visible:!miniMenu.hidden,errors}})()');
  console.log(size,w,h,x,above,action,data.first,data.last,data.mt,data.mb,data.min,data.labels.replaceAll('\n','/'));
  assert.ok(data.visible&&data.min>=48&&Math.abs(data.x-x)<=1);
  assert.ok(above?data.first>data.mb:data.last<data.mt);
  if(action==='cuddle'||action==='snack')fs.writeFileSync(out+'mobile-'+action+'.png',await screenshot());
  await evaluate("document.querySelector('[data-act="+action+"]').click();true");await wait(70);
  assert.equal(await evaluate("miniMenu.hidden&&!wrap.classList.contains('choosing')"),true);
  await setViewport(normal,normal);
  await wait(100);
  assert.equal(await evaluate('pet.offsetWidth'),size);
 }
 await evaluate('__tapReact();__nextCharacter();true');await wait(450);
 assert.equal(await evaluate("pet.getAttribute('rig')"),'denia');
 await evaluate('__setEdgePeek(1);__setEdgePeek(0);__screen(false);__screen(true);true');
 await wait(200);
 console.log('Menu dismissals',await evaluate('closes'));
 assert.equal(await evaluate('closes'),4);
 assert.deepEqual(await evaluate('errors'),[]);
 }finally{if(logs?.length)console.log(JSON.stringify(logs).slice(-850));}
});
