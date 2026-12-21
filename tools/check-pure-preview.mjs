import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {withHeadlessPage} from './lib/chrome-cdp.mjs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await withHeadlessPage(async ({send,setViewport,navigate,evaluate,screenshot,logs})=>{
 await setViewport(850,580);
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"window.err=[];window.addEventListener('error',e=>err.push(e.message));window.addEventListener('unhandledrejection',e=>err.push(String(e.reason)))"});
 await navigate('about:blank');
 await send('Page.navigate',{url:pathToFileURL('proof/莉莉与伙伴-离线预览.html').href});
 await wait(1250);
 console.log(await evaluate('({id:pet.getAttribute("rig"),list:who.length,loaded:!!pet.tex,err})'));
 fs.writeFileSync('proof/desk.png',await screenshot());
 try{
 assert.equal(await evaluate('pet.getAttribute("rig")'),'lily');
 await evaluate("artView.click();true");await wait(160);
 assert.equal(await evaluate("!refined.hidden&&refined.naturalWidth>1000&&pet.suspended"),true);
 fs.writeFileSync('proof/art.png',await screenshot());
 await evaluate("rigView.click();true");await wait(160);
 assert.equal(await evaluate("refined.hidden&&!pet.suspended"),true);
 await evaluate('document.querySelector("[data-size=\\"120\\"]").click();theme.click();next.click();true');
 await setViewport(360,690);await wait(520);
 fs.writeFileSync('proof/mobile-preview.png',await screenshot());
 assert.equal(await evaluate('pet.getAttribute("rig")'),'denia');
 assert.equal(await evaluate('pet.offsetWidth'),120);
 await evaluate('prev.click();hide.click();true');await wait(260);
 assert.equal(await evaluate('document.body.classList.contains("bare")'),true);
 await evaluate("scene.click();true");
 assert.equal(await evaluate('document.body.classList.contains("bare")'),false);
 await evaluate("artView.click();true");await wait(100);
 fs.writeFileSync('proof/art120.png',await screenshot());
 await evaluate("rigView.click();true");await wait(100);
 const p=await evaluate('(()=>{const r=pet.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
 for(const ms of [75,580]){await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});await wait(ms);await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});}
 console.log(await evaluate("({held,turn,w:document.body.scrollWidth,h:document.body.scrollHeight,err})"));
 assert.equal(await evaluate('held&&turn===1'),true);
 assert.deepEqual(await evaluate('err'),[]);
 } finally{if(logs?.length)console.log(JSON.stringify(logs).slice(0,530))}
});
