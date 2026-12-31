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
    const depth=()=>read(`[...root.querySelectorAll('.volume[aria-pressed=true] :is(.caseHull,.carriage),.oldTape,.oldTape .carriage')]
      .filter(el=>{
        const css=getComputedStyle(el);
        return css.transformStyle!=='preserve-3d'||css.opacity!=='1'||css.filter!=='none'||
          !['visible','clip'].includes(css.overflow);
      }).map(el=>el.className)`);
    assert.deepEqual(await depth(),[],'the faces must stay in the same 3D space');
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
    assert.deepEqual(await depth(),[],'ejecting the previous tape must not flatten either carriage');
    const inlet=await center('.deckSocket');
    await pointer('mouseMoved',inlet);
    await pointer('mouseMoved',{x:grip.x-120,y:grip.y});
    await sleep(330);
    assert.equal(await state(),'hand','a fast pass through the guides must not load');
    await pointer('mouseMoved',inlet);
    await waitUntil(async()=>['align','feed','lock'].includes(await state()));
    assert.equal(await read("root.querySelector('#bookcase').matches('.magnet:not(.online)')"),true);
    assert.equal(await owner(),original,'arming the magnet cannot change the pet');
    await waitUntil(async()=>await state()==='loaded');
    assert.ok((await owner()).includes(selected));
    assert.equal(await read("root.querySelector('#bookcase').matches('.online.inserted:not(.magnet)')"),true);
    await pointer('mouseReleased',inlet);
    await sleep(160);
    assert.equal(await state(),'loaded','release after capture must not eject the tape');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await waitUntil(()=>read("root.getElementById('tab-shelf').hasAttribute('data-still')"));
    assert.equal(await read("root.getElementById('bookcase').getAnimations({subtree:true}).length"),0);
    assert.equal(await state(),'loaded','a motion preference change must leave the tape seated');
    await read("root.getElementById('gridMode').click()");
    await read("root.querySelector('.volume[aria-pressed=true]').focus()");
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End'});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End'});
    assert.equal(await read("root.activeElement===root.querySelector('.volume:last-child[aria-pressed=true]')"),true);
    await read(`(()=>{const input=root.getElementById('findRole');input.value=${JSON.stringify(selected)};
      input.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    assert.equal(await read("root.querySelectorAll('.volume[aria-pressed=true]').length"),1);
    assert.equal(await read("root.querySelector('.volume[aria-pressed=true]').hidden"),false);
    assert.ok((await owner()).includes(selected),'previewing and filtering cannot replace the loaded pet');
    assert.deepEqual(logs,[]);
  },{rootDir,width:1120,height:730,deviceScaleFactor:1});
});
