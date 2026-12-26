import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {withHeadlessPage} from '../tools/lib/chrome-cdp.mjs';

const rootDir=fileURLToPath(new URL('../apps/android/assets/',import.meta.url));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('One continuous drag loads a tape only after the mechanical latch closes',async()=>{
  await withHeadlessPage(async({navigate,evaluate,send,logs})=>{
    const waitUntil=async check=>{
      const deadline=Date.now()+4000;
      while(!(await check())){
        if(Date.now()>deadline)assert.fail('Timed out waiting for '+check);
        await sleep(25);
      }
    };
    await navigate('/index.html');
    await waitUntil(()=>evaluate("!!document.documentElement.dataset.pet"));
    await evaluate("document.querySelector('#toolbox').click();document.querySelector('[data-atlas=shelf]').click()");
    const read=expr=>evaluate('(() => { const root=document.querySelector("#omni-atlas")?.shadowRoot;return '+expr+';})()');
    const state=()=>read("root?.querySelector('#bookcase')?.dataset.transport");
    const owner=()=>read("root.querySelector('#currentPet').textContent");
    const center=selector=>read("((b)=>({x:b.x+b.width/2,y:b.y+b.height/2}))(root.querySelector('"+selector+"').getBoundingClientRect())");
    const pointer=(type,p)=>send('Input.dispatchMouseEvent',{type,...p,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:type==='mouseMoved'?0:1});
    await waitUntil(async()=>await state()==='boxed');
    const original=await owner();
    await read("root.querySelector('#bookNext').click()");
    await sleep(730);
    const selected=await read("root.querySelector('#bookName').textContent");
    assert.ok(!original.includes(selected));
    const grip=await center('.volume[aria-pressed=true] .caseFace');
    const pull=async dy=>{
      await pointer('mousePressed',grip);
      await pointer('mouseMoved',{x:grip.x,y:grip.y-dy});
    };
    await pull(18);
    await pointer('mouseReleased',{x:grip.x,y:grip.y-18});
    await waitUntil(async()=>await state()==='boxed');
    assert.equal(await owner(),original);
    await pull(85);
    await waitUntil(async()=>await state()==='hand');
    const inlet=await center('.deckSocket');
    await pointer('mouseMoved',inlet);
    await pointer('mouseMoved',{x:grip.x-120,y:grip.y});
    await sleep(330);
    assert.equal(await state(),'hand','a fast pass through the guides must not load');
    await pointer('mouseMoved',inlet);
    await waitUntil(async()=>['align','feed','lock'].includes(await state()));
    assert.equal(await owner(),original,'arming the magnet cannot change the pet');
    await waitUntil(async()=>await state()==='loaded');
    assert.ok((await owner()).includes(selected));
    await pointer('mouseReleased',inlet);
    await sleep(160);
    assert.equal(await state(),'loaded','release after capture must not eject the tape');
    assert.deepEqual(logs,[]);
  },{rootDir,width:1120,height:730,deviceScaleFactor:1});
});
