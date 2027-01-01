import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {copyFileSync,cpSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildSync} from 'esbuild';
import {withHeadlessPage} from '../tools/lib/chrome-cdp.mjs';
import {stagePet} from '../tools/lib/stage-pet.mjs';
import {writeCommunityCoreBundle} from '../tools/lib/bundle-community-core.mjs';

const repo=fileURLToPath(new URL('../',import.meta.url));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Build the Android shell from this checkout, even when no APK has been staged.
function stageTransport(t){
  const root=mkdtempSync(join(tmpdir(),'tape-transport-'));
  t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}));
  const android=join(repo,'apps/android'),vendor=join(root,'vendor');
  for(const name of ['index.html','pet.css','mobile-studio.css','mobile-avatar.js','records.js','gacha.js']){
    copyFileSync(join(android,'assets',name),join(root,name));
  }
  const {stagedIds}=stagePet(vendor,{repoRoot:repo});
  const thumbs=join(vendor,'thumbs'),index={};
  mkdirSync(thumbs);
  for(const id of stagedIds){
    copyFileSync(join(repo,'tools/character-pipeline/work',id,'flat.png'),join(thumbs,id+'.png'));
    index[id]='vendor/thumbs/'+id+'.png';
  }
  writeFileSync(join(thumbs,'index.json'),JSON.stringify(index));
  writeCommunityCoreBundle(join(vendor,'community-core.js'),{repoRoot:repo});
  cpSync(join(android,'scenes'),join(vendor,'scenes'),{recursive:true});
  for(const name of ['voice-controls.js','theme.css','terminal.css','terminal.js','pet-stage.js']){
    copyFileSync(join(android,'scripts',name),join(vendor,name));
  }
  copyFileSync(join(repo,'apps/desktop/src/motion.js'),join(vendor,'motion.js'));
  buildSync({
    entryPoints:{atlas:join(repo,'assets/atlas/entry.js'),'mobile-studio':join(android,'scripts/mobile-studio.js')},
    bundle:true,outdir:vendor,target:'chrome93',format:'iife',loader:{'.html':'text','.css':'text','.wav':'binary'},
  });
  return root;
}

test('One continuous drag loads a tape only after the mechanical latch closes',async t=>{
  const rootDir=stageTransport(t);
  await withHeadlessPage(async({navigate,evaluate,send,logs})=>{
    const waitUntil=async check=>{
      const deadline=Date.now()+4000;
      while(!(await check())){
        if(Date.now()>deadline)assert.fail('Timed out waiting for '+check);
        await sleep(25);
      }
    };
    await send('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('black-shores.companion.seen','1')"});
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
    // Android suspends the obscured home surface. Its character bridge awaits a
    // real first frame, so check the pending latch before resuming that surface.
    await waitUntil(()=>read(`root.querySelector('#bookcase').dataset.transport==='loaded' ||
      (document.getElementById('pet').suspended && root.querySelector('#bookcase').dataset.transport==='lock' &&
       document.getElementById('pet').rigName===root.querySelector('.handling').dataset.id)`));
    if(await state()==='lock'){
      assert.equal(await owner(),original,'the owner cannot change before the first frame');
      await evaluate("document.getElementById('pet').setSuspended(false)");
    }
    await waitUntil(async()=>await state()==='loaded');
    assert.ok((await owner()).includes(selected));
    assert.equal(await read("root.querySelector('#bookcase').matches('.online.inserted:not(.magnet)')"),true);
    assert.equal(await read("root.querySelector('#bookcase').getAnimations({subtree:true}).some(a=>a.effect.getTiming().iterations===Infinity)"),false);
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
