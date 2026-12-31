import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {withHeadlessPage} from '../tools/lib/chrome-cdp.mjs';
import {actorBundle} from '../tools/lib/stage-atlas.mjs';
import {CHARACTER_IDS} from '../packages/roster/src/index.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const src=file=>readFileSync(join(root,'apps/desktop/src',file+'.js'),'utf8');
const edge=['PROGRAMFILES(X86)','PROGRAMFILES','LOCALAPPDATA']
  .map(key=>join(process.env[key]||'','Microsoft/Edge/Application/msedge.exe')).find(existsSync);

// This function runs in a real dedicated worker, before ShoreHarbor is present.
function lightProbe(url){
  if(typeof window!=='undefined'||typeof document!=='undefined')throw Error('Expected a worker');
  Math.random=()=>{throw Error('Ambient RNG used by sky')};
  importScripts(url);
  const L=self.ShoreLight,w=1024,h=652;
  const context=()=>new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
  const g=context(),night={night:1,dawn:0,dusk:0,weather:'clear'};
  const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const pixels=ctx=>ctx.getImageData(0,0,w,h).data;
  // Flat noise isolates point sources from cloud edges and the galaxy's fine detail.
  let samples=0;
  const noise=()=>{samples++;return .5};
  function sky(weather,weight=1,ctx=g){
    ctx.fillStyle='#0d1624';ctx.fillRect(0,0,w,h);
    L.firmament(ctx,w,{...night,night:weight,weather},noise);
    return pixels(ctx);
  }
  const clear=sky('clear'),count=samples;
  const cached=same(clear,sky('clear'))&&samples===count;
  const cloudy=sky('cloudy'),rain=sky('rain');
  sky('clear',0);
  const repeated=same(clear,sky('clear'))&&same(clear,sky('clear',1,context()));
  let peaks=0,aligned=0;
  for(let y=4;y<300;y++)for(let x=4;x<w-4;x++){
    const i=(y*w+x)*4+1;
    const contrast=p=>p[i]-(p[i-12]+p[i+12]+p[i-12*w]+p[i+12*w])*.25;
    const a=contrast(clear),b=contrast(cloudy),c=contrast(rain);
    if(a>33){peaks++;if(a>b&&b>c&&c>0)aligned++}
  }

  const frame=g.createImageData(520,510),p=frame.data;
  for(let i=3;i<p.length;i+=4)p[i]=(i>>2)%256;
  const i=(490*520+500)*4;
  p.set([100,85,110,158],i);
  const original=p.slice(),back=L.strata(frame);
  const rock=back===p&&p[i]<55;
  L.illuminate(frame,{...night,weather:'rain'});
  const lit=p[i]!==p[i+2];
  const alpha=p.every((value,j)=>j%4!==3||value===original[j]);

  function cone(weather,reverse=false){
    g.clearRect(0,0,w,h);
    g.fillStyle=L.beam(g,reverse?480:0,260,reverse?-480:480,{...night,weather});
    g.fillRect(0,0,480,322);
    return pixels(g);
  }
  const ray=cone('clear'),wet=cone('rain'),mirror=cone('rain',true);
  const value=(data,x,y)=>data[4*(y*w+x)+3];
  const beam=same(ray,cone('clear'))&&!same(ray,wet)&&value(wet,120,235)>value(wet,360,186)
    &&value(wet,120,235)>value(wet,120,196)&&Math.abs(value(wet,120,235)-value(mirror,359,235))<3;
  g.clearRect(0,0,w,h);g.translate(w/2,0);
  L.scatter(g,w,1.2,night,.51,1);
  const scatter=pixels(g).some((v,j)=>j%4===3&&v>30);
  L.veil(g,w,2.4,night);
  const veil=value(pixels(g),w/2,48)>180&&g.globalAlpha===1&&g.globalCompositeOperation==='source-over';
  postMessage({api:Object.keys(L).sort(),cached,repeated,peaks,aligned,rock,lit,alpha,beam,scatter,veil});
}

async function workerChecks(probe){
  const script=URL.createObjectURL(new Blob([probe],{type:'text/javascript'}));
  function job(url,colors){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(url);
      worker.onerror=e=>{worker.terminate();reject(Error(e.message))};
      worker.onmessage=({data})=>{worker.terminate();data.error?reject(Error(data.error)):resolve(data)};
      if(colors)worker.postMessage({colors,width:512});
    });
  }
  try{
    const result=await job(script);
    // Exercise the shipping importScripts + transfer path too. Weather may
    // recolour the sky, but cannot advance the independent foreground reef RNG.
    const prepaint=(time,weather)=>job('/apps/desktop/src/tide-prepaint.js',ShoreSky.palette('soft',new Date(0),time,weather));
    const {images:a}=await prepaint('night','clear'),{images:b}=await prepaint('night','rain');
    const {images:d}=await prepaint('day','clear');
    result.reefs=a.near.data.every((v,i)=>v===b.near.data[i]&&(i%4!==3||v===d.near.data[i]));
    result.weather=a.far.data.some((v,i)=>v!==b.far.data[i]);
    return result;
  }finally{URL.revokeObjectURL(script)}
}

async function mount(page){
  await page.navigate('/assets/actors/pixel-cast.json');
  await page.evaluate(`document.open();document.write('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><body style="margin:0"><div class="app"><div class="coastBrand"></div><div id="radio"></div><div id="cove"><div id="companion"></div></div></div><canvas id="proof"></canvas>');document.close();
    window.settingsAPI={onMusic(){},music(){}};
    window.showFrame=(source,w,h)=>{
      const dst=document.getElementById('proof');
      dst.style.cssText='position:fixed;inset:0;z-index:2147483647;display:block;width:'+w+'px;height:'+h+'px';
      dst.width=w;dst.height=h;dst.getContext('2d').drawImage(source,0,0,w,h);
    };true`);
  for(const name of ['tide-sky','tide-light','tide-harbor','tide-order','tide-camera'])await page.evaluate(src(name));
}

// Set TIDE_ART_SHOTS to an existing temporary directory for manual PNG inspection.
async function capture(page,name,width,height){
  const png=await page.screenshot({x:0,y:0,width,height});
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[width,height]);
  assert.ok(png.length>12000,'blank capture '+name);
  if(process.env.TIDE_ART_SHOTS)writeFileSync(join(process.env.TIDE_ART_SHOTS,name+'.png'),png);
}

async function opening(time,weather){
  localStorage.setItem('shore-sky-light',time);
  localStorage.setItem('shore-sky-weather',weather);
  ShoreOpening.replay({manual:true});ShoreOpening.seek(1.14);
  const scene=[...document.querySelectorAll('#v37-opening canvas')].at(-1);
  showFrame(scene,1152,648);
  const g=document.querySelector('#proof').getContext('2d');
  const p=g.getImageData(0,0,1152,648).data;
  let clipped=0,sky=0;
  for(let i=0;i<p.length;i+=4){
    if(Math.min(p[i],p[i+1],p[i+2])>=250)clipped++;
    if(i<1152*128*4)sky+=p[i+1];
  }
  ShoreOpening.skip();
  return {sky:sky/(1152*128),clipped:clipped/(1152*648)};
}

async function cameraProbe(roster){
  const api=IslandActors;
  const cast=await Promise.all([...api.roster,...api.bonusSkins].map(a=>api.load(a.id)));
  const actors=new Map(cast.map(a=>[a.id,a]));
  const {port,wardens}=await api.harborArt();
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  // Canvas normally ignores non-finite input, so an absence of exceptions alone is insufficient.
  const proto=CanvasRenderingContext2D.prototype;
  for(const name of ['translate','rotate','scale','setTransform','moveTo','lineTo','arc','ellipse','fillRect',
    'drawImage','createLinearGradient','createRadialGradient','fillText','strokeText']){
    const draw=proto[name];
    proto[name]=function(...args){
      check(!args.some(x=>typeof x==='number'&&!Number.isFinite(x)),name+' received non-finite coordinates');
      return draw.apply(this,args);
    };
  }
  const cv=document.createElement('canvas');
  cv.style.cssText='position:absolute;left:0;top:0;width:960px;height:540px';
  document.body.append(cv);
  const g=cv.getContext('2d',{alpha:false}),draw=g.drawImage.bind(g);
  let sprite,feet,still=false,cinematic;
  g.drawImage=(image,...args)=>{
    if(image instanceof HTMLCanvasElement&&image.height===100){
      sprite=image;feet=args[1]+args[3]*.84;
    }
    if(image instanceof HTMLCanvasElement&&image.width===cv.width&&image.height===cv.height)cinematic=image;
    draw(image,...args);
  };
  const hero=id=>({id,cls:'swift',name:id,col:actors.get(id)?.colors[0]});
  const options={actors,skin:'character_accent',heroes:[hero('shorekeeper'),hero('denia')],
    reduce:()=>still,shake:()=>true,
    land(ctx,w,h){ctx.drawImage(port,0,0,port.width,845,0,0,w,h)},
    enemy(ctx,{kind,x,y,h}){
      const cell=kind===1?5:kind===2?0:3;
      ctx.drawImage(wardens,cell%3*512,Math.floor(cell/3)*512,512,512,x-h*.5,y-h,h,h);
    }};
  const lens=TideCamera.create(cv,options),s=TideOrder.setup({...options,floor:8});
  const markers=s.enemies.map(()=>document.createElement('button'));
  const idle=t=>lens.render(s,s.party[0],null,t,1/30,markers,true);
  check(Object.keys(TideCamera).join()==='create'&&Object.keys(lens).sort().join()==='dispose,render,resize','camera contract');
  const contact=document.createElement('canvas'),ink=contact.getContext('2d');
  const ids=[...new Set([...actors.keys(),...roster]),'custom','__proto__'];
  contact.width=1280;contact.height=160*Math.ceil(ids.length/8);
  ink.imageSmoothingEnabled=false;ink.font='13px Consolas';
  // One custom sheet has no cinematic method, the other has no loaded sprite.
  actors.set('__proto__',{draw:actors.get('rover-female').draw,colors:['#75ceba','#428378']});
  const unique=new Set();
  for(const [i,id] of ids.entries()){
    s.party[0].hero=hero(id);
    idle(.375);
    const first=sprite,y0=feet,cell=first.getContext('2d');
    const sample=(y,height)=>cell.getImageData(0,y,first.width,height).data;
    const crown=sample(0,34),boots=sample(78,12),start=sample(48,28);
    if(id==='__proto__'){
      const face=cell.getImageData(65,35,14,10).data;
      check(!face.some((v,j)=>j%4===0&&v>195&&face[j+1]>115&&face[j+2]<200),'exposed face under custom hair');
    }
    const same=(a,b)=>a.every((v,j)=>v===b[j]);
    idle(1.375);
    const next=sprite.getContext('2d'),part=(y,height)=>next.getImageData(0,y,sprite.width,height).data;
    check(same(crown,part(0,34))&&same(boots,part(78,12)),id+' crown or boots shifted');
    check(!same(start,part(48,28))&&Math.abs(feet-y0)<1e-5,id+' secondary motion or foot pivot');
    idle(2.375);
    check(sprite===first,id+' failed to reuse cyclic pose');
    unique.add(first.toDataURL());
    const x=i%8*160,y=Math.floor(i/8)*160;
    ink.fillStyle=i%2?'#223752':'#1d304b';ink.fillRect(x,y,160,160);
    ink.drawImage(first,32,12,80,74,x,y,160,148);
    ink.fillStyle='#d9e8ff';ink.fillText(id,x+6,y+155);
  }
  check(unique.size===ids.length,'distinct packs shared a fallback pose');
  check(markers.every(m=>[m.style.left,m.style.top,m.style.getPropertyValue('--body')].every(v=>Number.isFinite(parseFloat(v)))),'marker position');
  showFrame(contact,contact.width,contact.height);
  const old=sprite;
  options.skin='none';idle(.375);
  check(sprite!==old&&old.width<=1,'skin replacement retained stale pose');
  options.skin='shore_cyan';
  function action(command,u){
    const enemy=command==='enemy';
    s.enemies[0].at=enemy?-1:55;
    s.party[0].energy=100;
    const a={...TideOrder.plan(s,command),u,contact:command==='r'?.67:.5};
    if(u>=a.contact)a.hits=TideOrder.hit(s,a);
    lens.render(s,s.party[0],a,1.35,1/60,markers,false);
  }
  action('r',.26); // A custom actor may have draw but no scene or motions.
  s.party[0].hero=hero('shorekeeper');
  action('r',.33);
  check(cinematic?.width===cv.width,'burst missing');
  cv.style.width='832px';cv.style.height='468px';lens.resize();
  check(cinematic.width<=1,'resize retained cinematic');
  action('q',.4);action('q',.53);action('enemy',.54);
  still=true;
  idle(.1);const reduced=sprite,anchor=feet;idle(1.54);
  check(sprite===reduced&&feet===anchor,'reduced motion drift');
  still=false;
  const views=[];
  for(const id of ['shorekeeper','rover-female-hooded','phoebe','custom']){
    s.party[0].hero=hero(id);idle(.65);
    const shot=document.createElement('canvas');shot.width=cv.width;shot.height=cv.height;
    shot.getContext('2d').drawImage(cv,0,0);views.push(shot);
  }
  window.showBattle=()=>{
    const result=document.createElement('canvas');result.width=1280;result.height=720;
    views.forEach((im,i)=>result.getContext('2d').drawImage(im,i%2*640,Math.floor(i/2)*360,640,360));
    showFrame(result,1280,720);
  };
  lens.dispose();lens.dispose();lens.resize();idle(2);
  check(sprite.width<=1,'dispose retained a pose');
  cv.remove();cast.forEach(actor=>actor.release());
  return {count:ids.length,rows:contact.height,playable:api.roster.length};
}

test('ShoreLight and TideCamera | headless Edge',{timeout:90000},async t=>{
  if(process.platform==='win32')assert.ok(edge,'local Microsoft Edge required');
  await withHeadlessPage(async page=>{
    await mount(page);
    const e=page.evaluate;
    await t.test('dedicated Worker | all six APIs, reproducible stars, weather isolation, prepaint transfer',async()=>{
      const probe='('+lightProbe+')('+JSON.stringify(page.baseUrl+'/apps/desktop/src/tide-light.js')+')';
      const result=await e('('+workerChecks+')('+JSON.stringify(probe)+')');
      assert.deepEqual(result.api,['beam','firmament','illuminate','scatter','strata','veil']);
      for(const key of ['cached','repeated','rock','lit','alpha','beam','scatter','veil','reefs','weather'])assert.ok(result[key],key);
      assert.ok(result.peaks>60&&result.aligned/result.peaks>.9,JSON.stringify(result));
    });
    await t.test('production lighthouse | clear galaxy, dusk mist and rain beam',async()=>{
      await e(src('coast-radio'));
      await e(`new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src='/assets/desktop/atlas.js';
        script.onload=()=>resolve(true);script.onerror=reject;document.head.append(script);
      })`);
      await e('Shore.install({announce(){}});true');
      const brightness=[];
      for(const [time,weather] of [['night','clear'],['dusk','clear'],['night','rain']]){
        const stats=await e('('+opening+')("'+time+'","'+weather+'")');
        assert.ok(stats.clipped<.002,'highlight clipping '+time+' '+weather);
        brightness.push(stats.sky);
        await capture(page,time+'-'+weather,1152,648);
      }
      assert.ok(brightness[1]>brightness[0]&&brightness[0]>brightness[2]&&brightness[2]>8,String(brightness));
    });
    await t.test('back poses | all actors, roster-only and custom IDs, contact, burst, resize, disposal',async()=>{
      await page.setViewport(1280,960);
      await e(actorBundle(root).program);
      const stats=await e('('+cameraProbe+')('+JSON.stringify(CHARACTER_IDS)+')');
      assert.equal(stats.playable,26);
      assert.equal(stats.count,CHARACTER_IDS.length+5);
      await capture(page,'fittings',1280,stats.rows);
      await e('showBattle()');
      await capture(page,'battle',1280,720);
    });
    assert.deepEqual(page.logs.filter(line=>/^\[(exception|console\.error)/.test(line)),[]);
  },{width:1280,height:720,executablePath:edge});
});
