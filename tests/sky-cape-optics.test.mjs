import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {withHeadlessPage} from '../tools/lib/chrome-cdp.mjs';

const source=name=>readFileSync(new URL('../apps/desktop/src/'+name,import.meta.url),'utf8');
const edge=['PROGRAMFILES(X86)','PROGRAMFILES','LOCALAPPDATA']
  .map(k=>join(process.env[k]||'','Microsoft/Edge/Application/msedge.exe')).find(existsSync);
const states=[['dawn','clear'],['day','clear'],['dusk','clear'],['night','clear'],['day','rain']];
const finite=args=>args.every(Number.isFinite);

test('ShoreSky | local clock, linear sky stops, reflections and seeded precipitation',()=>{
  const window={};
  runInNewContext(source('tide-sky.js'),{window,Math:Object.assign(Object.create(Math),{
    random(){throw Error('Unseeded weather')}
  })});
  const sky=window.ShoreSky;
  assert.deepEqual(Object.keys(sky).sort(),['fall','field','glints','horizon','moon','palette',
    'playback','precipitation','prefs','rings','setting','veil','weather']);
  const date=m=>new Date(2026,11,31,0,m);
  for(const [minute,name] of [[0,'night'],[220,'night'],[300,'dawn'],[380,'dawn'],[480,'day'],
    [990,'day'],[1080,'dusk'],[1150,'dusk'],[1260,'night'],[1440,'night']]){
    assert.deepEqual(sky.palette('soft',date(minute),'auto','clear'),sky.palette('soft',date(0),name,'clear'));
  }
  for(const weather of ['clear','rain','snow']){
    let previous;
    for(let minute=0;minute<=1440;minute++){
      const c=sky.palette('soft',date(minute),'auto',weather);
      const weights=[c.night,c.dawn,c.dusk,1-c.night-c.dawn-c.dusk];
      assert.ok(weights.every(x=>x>=-1e-12&&x<=1) && finite([c.beam,...c.tower.flat()]));
      const stops=[...c.sky,...c.water,...c.fog,...c.ridges,c.ink,c.fine,c.gold];
      assert.ok(stops.every(v=>/^#[0-9a-f]{6}$/.test(v)));
      const values=stops.slice(0,9).flatMap(s=>s.slice(1).match(/../g).map(v=>parseInt(v,16)));
      if(previous)assert.ok(values.every((v,i)=>Math.abs(previous[i]-v)<=5),weather+' at '+minute);
      previous=values;
    }
  }
  function tint(dusk,night){
    let rgb;
    sky.glints(0,631,2,{dusk,night,dawn:0,weather:'clear'},(...p)=>{assert.ok(finite(p));rgb=p[4]});
    return [rgb>>16,rgb>>8&255,rgb&255];
  }
  for(const [a,b] of [[tint(.2999,0),tint(.3001,0)],[tint(.5001,.4999),tint(.4999,.5001)]]){
    assert.ok(a.every((v,i)=>Math.abs(v-b[i])<=1),'reflection changed colour abruptly');
  }
  for(const [weather,count] of [['rain',429],['snow',465]]){
    function frame(t){
      const marks=[];
      sky.precipitation(1600,t,{weather},()=>{},(...p)=>marks.push(p),()=>{});
      assert.equal(marks.length,count);
      assert.ok(marks.every(finite));
      return marks;
    }
    const first=frame(2.6);
    assert.notDeepEqual(first,frame(2.7));
    assert.deepEqual(first,frame(2.6));
  }
});

// Use the shipping controls, stylesheet order and local plates. The only host
// substitution is resolving the two staged logos directly from their sources.
async function mount(page){
  const html=source('settings.html');
  const section=html.slice(html.indexOf('<div class="section" id="sec-04"'),html.indexOf('<!-- 05 OPTIONAL AI CHAT'));
  const sound=html.match(/<template id="openingSoundToggle">[\s\S]*?<\/template>/)[0];
  const css=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);
  const fixture=`<!doctype html><html data-theme="qinglan" data-tone="soft" data-motion="full">
    <meta charset="utf-8"><link rel="icon" href="data:,"><base href="/apps/desktop/src/">
    <body style="margin:0"><div class="app" data-active="home"><aside class="rail"><div class="coastBrand"></div></aside>
    <div style="display:none"><div id="radio"></div><div id="cove"><div id="companion"></div></div></div>
    <main class="main"><div class="content" id="pages"><section class="tab scroll" id="tab-appearance">
    ${section}</section></div></main></div>${sound}</body></html>`;
  await page.navigate('/assets/actors/pixel-cast.json');
  await page.evaluate(`document.open();document.write(${JSON.stringify(fixture)});document.close();
    window.settingsAPI={onMusic(){},music(){}};
    const imageSrc=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
    Object.defineProperty(HTMLImageElement.prototype,'src',{...imageSrc,set(url){
      imageSrc.set.call(this,({'../vendor/logo.svg':'/assets/shore/logo.svg',
        '../vendor/logo-frost.svg':'/assets/desktop/logo-frost.svg'})[url]??url);
    }});
    window.loadLocal=url=>new Promise((resolve,reject)=>{
      const style=url.endsWith('.css'),tag=document.createElement(style?'link':'script');
      if(style){tag.rel='stylesheet';tag.href=url}else tag.src=url;
      tag.onload=()=>resolve(true);tag.onerror=()=>reject(Error(url));document.head.append(tag);
    });true`);
  for(const name of ['tide-sky.js','tide-cape.css','tide-plans.js','tide-optics.js','tide-cape.js','tide-dawn.js']){
    await page.evaluate('loadLocal("'+name+'")');
  }
  return async()=>{
    await page.evaluate("localStorage.setItem('shore-sky-plane','off')");
    for(const name of ['coast-radio','/assets/desktop/atlas','opening-score','tide-glider']){
      await page.evaluate('loadLocal("'+name+'.js")');
    }
    await page.evaluate(`Shore.install({announce(){}});
      Promise.all(${JSON.stringify(css.filter(v=>!v.endsWith('tide-cape.css')))}.map(loadLocal))`);
  };
}

// Hide during decode and count actual GL operations, timers and frame handles.
async function lifecycle(){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const html=document.documentElement,stage=document.createElement('canvas');
  document.body.append(stage);
  const timers=new Set(),frames=new Set(),calls={};
  const native={setTimeout,clearTimeout,requestAnimationFrame,cancelAnimationFrame};
  const proto=WebGL2RenderingContext.prototype,original={};
  for(const name of ['drawArrays','texImage2D','deleteTexture','deleteProgram']){
    original[name]=proto[name];calls[name]=0;
    proto[name]=function(...args){calls[name]++;return original[name].apply(this,args)};
  }
  const decode=HTMLImageElement.prototype.decode,waiting=[];
  HTMLImageElement.prototype.decode=function(){const job=decode.call(this);waiting.push(job);return job};
  window.setTimeout=(cb,ms)=>{const id=native.setTimeout.call(window,cb,ms);timers.add(id);return id};
  window.clearTimeout=id=>{timers.delete(id);native.clearTimeout.call(window,id)};
  window.requestAnimationFrame=cb=>{const id=native.requestAnimationFrame.call(window,cb);frames.add(id);return id};
  window.cancelAnimationFrame=id=>{frames.delete(id);native.cancelAnimationFrame.call(window,id)};
  const quiet=()=>!timers.size&&!frames.size;
  const hidden=value=>{
    Object.defineProperty(document,'hidden',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  };
  let renderer;
  try{
    html.dataset.windowHidden='';
    localStorage.setItem('shore-sky-light','day');localStorage.setItem('shore-sky-weather','rain');
    renderer=ShoreCape.create(stage,'soft',true);
    check(renderer.cape&&!waiting.length&&quiet(),'hidden start allocated work');
    delete html.dataset.windowHidden;await Promise.resolve();
    check(timers.size===1&&waiting.length===10,'rain should load two sets of five plates');
    hidden(true);
    await Promise.all(waiting);
    await new Promise(resolve=>native.setTimeout.call(window,resolve,0));
    check(!renderer.ready&&quiet()&&!calls.texImage2D&&!calls.drawArrays,'hidden decode uploaded or drew');
    hidden(false);
    check(renderer.ready&&quiet()&&calls.texImage2D===6&&calls.drawArrays===1,'resume did not prepare exactly once');
    const gl=stage.getContext('webgl2'),program=gl.getParameter(gl.CURRENT_PROGRAM);
    const wind=gl.getUniformLocation(program,'capeWind');
    const sample=t=>{renderer.render(t);return [...gl.getUniform(program,wind)]};
    const a=sample(2.10),b=sample(2.11),c=sample(2.67);
    check(a.every((v,i)=>Math.abs(v)<=1&&Math.abs(v-b[i])<.03)&&Math.abs(a[0]-c[0])>.1,'unstable or static wind');
    check(sample(2.10).every((v,i)=>v===a[i]),'seek changed the fold');
    const draws=calls.drawArrays;
    for(const motion of ['off','reduced']){
      html.dataset.motion=motion;await Promise.resolve();
      renderer.render(3);renderer.resize();renderer.watch(.05,1);
      check(!renderer.playback.allowed()&&quiet()&&calls.drawArrays===draws,'motion guard '+motion);
    }
    html.dataset.motion='full';html.dataset.windowHidden='';await Promise.resolve();
    renderer.render(4);
    check(quiet()&&calls.drawArrays===draws,'window-hidden redraw');
    renderer.dispose();renderer.dispose();delete html.dataset.windowHidden;await Promise.resolve();
    hidden(false);renderer.render(3);
    check(!renderer.ready&&quiet()&&calls.drawArrays===draws,'disposed renderer restarted');
    check(calls.deleteTexture===6&&calls.deleteProgram===1&&gl.isContextLost(),'GL handles retained');
    return true;
  }finally{
    renderer?.dispose();stage.remove();delete document.hidden;delete html.dataset.windowHidden;html.dataset.motion='full';
    HTMLImageElement.prototype.decode=decode;Object.assign(window,native);Object.assign(proto,original);
  }
}

// Unlike the screenshot seeks, this goes through the automatic atlas clock.
async function transport(){
  const html=document.documentElement,frames=new Set();
  const request=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
  window.requestAnimationFrame=cb=>{
    const id=request(t=>{frames.delete(id);cb(t)});
    frames.add(id);return id;
  };
  window.cancelAnimationFrame=id=>{frames.delete(id);cancel(id)};
  try{
    ShoreOpening.replay();
    if(!ShoreOpening.isPlaying()||!frames.size)throw Error('Transport did not start');
    html.dataset.windowHidden='';await Promise.resolve();
    if(frames.size||!ShoreOpening.isPlaying())throw Error('Minimize failed to suspend the clock');
    const stamp=ShoreOpening.time;
    await new Promise(request);
    if(ShoreOpening.time!==stamp)throw Error('Hidden clock advanced');
    delete html.dataset.windowHidden;await Promise.resolve();
    if(!frames.size)throw Error('Clock did not resume');
    html.dataset.motion='off';await Promise.resolve();
    if(frames.size||ShoreOpening.isPlaying())throw Error('Motion off left a scheduled frame');
    const root=document.querySelector('#v37-opening');
    if(root)await Promise.all(root.getAnimations().map(a=>a.finished));
    return true;
  }finally{
    window.requestAnimationFrame=request;window.cancelAnimationFrame=cancel;
    delete html.dataset.windowHidden;html.dataset.motion='full';
  }
}

async function opening(light,weather){
  localStorage.setItem('shore-sky-light',light);
  localStorage.setItem('shore-sky-weather',weather);
  ShoreOpening.replay({manual:true});
  const root=document.querySelector('#v37-opening.cape');
  if(!root)throw Error('Cape renderer was replaced by the fallback');
  // Manual seek intentionally has no audio transport. Mount its real button.
  const sound=document.querySelector('#openingSoundToggle').content.firstElementChild.cloneNode(true);
  sound.setAttribute('aria-pressed','true');root.append(sound);
  if(root.dataset.cape!=='ready')await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{observer.disconnect();reject(Error('Plate timeout'))},6000);
    const observer=new MutationObserver(()=>{
      if(root.dataset.cape==='ready'){clearTimeout(timer);observer.disconnect();resolve()}
    });
    observer.observe(root,{attributes:true,attributeFilter:['data-cape']});
  });
  await Promise.all([...root.querySelectorAll('img')].map(image=>image.decode()));
  ShoreOpening.seek(3.1);
  const stage=root.querySelector('canvas'),gl=stage.getContext('webgl2');
  if(gl.getError()!==gl.NO_ERROR)throw Error('GL error after draw');
  const g=document.createElement('canvas').getContext('2d');
  g.canvas.width=288;g.canvas.height=180;g.drawImage(stage,0,0,288,180);
  const pixels=g.getImageData(24,0,221,48).data;
  const rgb=[0,0,0];
  for(let i=0;i<pixels.length;i+=4)for(let j=0;j<3;j++)rgb[j]+=pixels[i+j]*4/pixels.length;
  const skip=root.querySelector('button'),left=sound.getBoundingClientRect(),right=skip.getBoundingClientRect();
  for(const button of [sound,skip]){
    const style=getComputedStyle(button);
    if(style.backgroundImage!=='none'||style.boxShadow!=='none'||!style.fontVariantNumeric.includes('tabular-nums')){
      throw Error('Opening button lost its matte surface or tabular figures');
    }
  }
  if(left.left<0||left.right>=right.left||right.right>innerWidth||left.bottom>innerHeight||right.bottom>innerHeight){
    throw Error('Opening controls overlap or escape the viewport');
  }
  return rgb;
}

// The diagnostic shader emits island, coast and fore-reef coverage in RGB.
// At rest the only moving silhouette should be the free edge of the folds.
function maskMotion(){
  const gl=document.querySelector('#v37-opening canvas').getContext('webgl2');
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  function mask(t){
    ShoreOpening.seek(t);
    const data=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return data;
  }
  const first=mask(3.68),second=mask(4.43);
  let moving=0;
  for(let i=0;i<first.length;i+=4){
    if(first[i]!==second[i]||first[i+1]!==second[i+1])throw Error('Wind moved the architecture');
    if(first[i+2]===second[i+2])continue;
    const x=(i/4%w-w/2)/h,y=1-Math.floor(i/4/w)/h;
    if(x<.38||x>.78||y<.27||y>.655)throw Error('Wind displaced the rocks or the fixed hem');
    moving++;
  }
  return moving;
}

async function controls(theme,tone){
  const html=document.documentElement;
  html.dataset.theme=theme;html.dataset.tone=tone;
  const $=q=>document.querySelector(q);
  $('.app').dataset.active='appearance';
  $('#tab-appearance').classList.add('active');
  $('#sec-04').removeAttribute('data-in');
  for(const row of document.querySelectorAll('#sec-04 .srow:not(.sky-options)'))row.remove();
  $('#weatherCaption').textContent='凌晨 · 晴朗';
  $('#weatherStill').src='./sky-previews/dawn-clear.jpg';
  $('[data-value=clear]').click();
  const dawn=$('[data-value=dawn]');dawn.click();dawn.focus();
  await $('#weatherStill').decode();
  await document.fonts.ready;
  await Promise.all($('#sec-04').getAnimations({subtree:true}).filter(a=>a instanceof CSSTransition).map(a=>a.finished));
}

function layout(){
  const rect=el=>el.getBoundingClientRect();
  const check=(ok,msg)=>{if(!ok)throw Error(msg+' at '+innerWidth)};
  const focus=document.activeElement,ring=getComputedStyle(focus);
  check(focus.dataset.value==='day'&&focus.matches(':focus-visible')&&ring.outlineStyle==='solid'&&
    parseFloat(ring.outlineWidth)>=2,'keyboard focus');
  const preview=rect(document.getElementById('weatherPreview'));
  check(preview.width>140&&preview.right<=innerWidth&&preview.bottom<=innerHeight,'preview bounds');
  const groups=document.querySelectorAll('#sec-04 .sky-switch');
  check(groups.length===4,'control groups');
  for(const group of groups){
    const r=rect(group),style=getComputedStyle(group);
    check(r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,'group bounds');
    check(style.boxShadow==='none'&&parseFloat(style.borderWidth)<=1,'rail decoration');
    check(r.bottom<=preview.top||r.right<=preview.left,'preview overlap');
    const buttons=[...group.querySelectorAll('button')];
    check(buttons.filter(b=>b.getAttribute('aria-pressed')==='true').length===1,'exclusive selection');
    for(const [index,b] of buttons.entries()){
      const box=rect(b),cs=getComputedStyle(b);
      check(b.scrollWidth<=b.clientWidth+1&&box.left>=r.left&&box.right<=r.right&&box.bottom<=r.bottom,'button clipping');
      check(cs.backgroundImage==='none'&&cs.boxShadow==='none'&&cs.fontVariantNumeric.includes('tabular-nums'),'matte controls');
      for(const other of buttons.slice(0,index)){
        const o=rect(other);
        check(o.right<=box.left||o.bottom<=box.top||o.top>=box.bottom,'button overlap');
      }
    }
  }
  return getComputedStyle(document.querySelector('[data-value=dawn]')).backgroundColor;
}

// Default to memory-only captures. Point SKY_CAPE_SHOTS at an existing temporary
// directory when inspecting the full-size PNGs locally.
async function capture(page,name,width,height=900){
  const png=await page.screenshot({x:0,y:0,width,height});
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[width,height]);
  assert.ok(png.length>12000,'empty image '+name);
  if(process.env.SKY_CAPE_SHOTS)writeFileSync(join(process.env.SKY_CAPE_SHOTS,name+'.png'),png);
}

test('Sky, cape and optics | local headless Edge',{timeout:90000},async t=>{
  if(process.platform==='win32')assert.ok(edge,'Microsoft Edge required');
  await withHeadlessPage(async page=>{
    const e=page.evaluate;
    const call=(fn,...args)=>e('('+fn+')(...'+JSON.stringify(args)+')');
    const motion=value=>page.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value}]});
    await motion('no-preference');
    const install=await mount(page);
    assert.deepEqual(await e('Object.keys(ShoreCape).sort()'),['create','flight']);
    assert.equal(await e('typeof ShoreOptics'),'string');
    await t.test('suspend during decode, deterministic wind and idempotent disposal',async()=>{
      assert.equal(await call(lifecycle),true);
    });
    await install();
    await t.test('automatic playback releases the animation frame on minimize and motion off',async()=>{
      assert.equal(await call(transport),true);
    });
    await t.test('five skies and the title transition | 1440 × 900',async()=>{
      const colors={};
      for(const [light,weather] of states){
        const id=weather==='rain'?weather:light;
        colors[id]=await call(opening,light,weather);
        assert.ok(finite(colors[id])&&colors[id][1]>9&&colors[id][1]<245,id+' sky');
        await capture(page,id,1440);
      }
      const {day,night,dawn,dusk,rain}=colors;
      assert.ok(day[1]>dawn[1]&&dawn[1]>night[1]&&day[1]>rain[1],JSON.stringify(colors));
      assert.ok(day[2]>day[0]&&night[2]>night[0]&&dusk[0]>dusk[2]&&dawn[2]>dusk[2],JSON.stringify(colors));
      await e('ShoreOpening.seek(4.48)');
      await capture(page,'transition',1440);
    });
    await t.test('moving hem, fixed cliff and reduced-motion teardown',async()=>{
      await e('ShoreCape.debug=5');
      await call(opening,'day','clear');
      assert.ok(await call(maskMotion)>50,'wind has no visible displacement');
      await capture(page,'coverage',1440);
      await e('delete ShoreCape.debug');
      await motion('reduce');
      await e('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
      assert.equal(await e('ShoreOpening.isPlaying()'),false);
      assert.equal(await e("ShoreCape.create(document.createElement('canvas'),'soft',true).still"),true);
      await motion('no-preference');
      await e('Promise.all(document.getAnimations().filter(a=>a.effect.target?.id==="v37-opening").map(a=>a.finished)).then(()=>true)');
    });
    await t.test('three finishes, real keyboard navigation and viewport bounds',async()=>{
      const paints=new Set();
      for(const width of [1440,1024,850]){
        await page.setViewport(width,900);
        for(const [theme,tone] of [['qinglan','soft'],['paper','soft'],['qinglan','low']]){
          await call(controls,theme,tone);
          for(const type of ['keyDown','keyUp'])await page.send('Input.dispatchKeyEvent',{type,key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
          paints.add(await call(layout));
          await capture(page,theme+'-'+tone+'-'+width,width);
        }
      }
      assert.equal(paints.size,3,'theme colours did not settle');
      await call(opening,'dusk','clear');
      await capture(page,'dusk-850',850);
      await e('ShoreOpening.seek(4.48)');
      await capture(page,'transition-850',850);
      await e('ShoreOpening.skip()');
    });
    await t.test('DPR=1 1.0 floor, high-quality override and progressive watch() past 3.22s',async()=>{
      await e('Promise.all(document.getAnimations().filter(a=>a.effect.target?.id==="v37-opening").map(a=>a.finished)).then(()=>true)');
      const sizes=()=>e(`(()=>{
        const root=[...document.querySelectorAll('#v37-opening.cape')].at(-1);
        const stage=root.querySelector('canvas'),ink=root.querySelector('canvas.cape-ink');
        return {dpr:devicePixelRatio,stage:[stage.width,stage.height],ink:[ink.width,ink.height]};
      })()`);
      await e("localStorage.removeItem('shore-cape-quality')");
      await page.setViewport(1920,1080,1);
      await call(opening,'day','clear');
      assert.deepEqual(await sizes(),{dpr:1,stage:[1920,1080],ink:[1920,1080]});
      await page.setViewport(1280,720,1);
      await call(opening,'day','clear');
      assert.deepEqual(await sizes(),{dpr:1,stage:[1280,720],ink:[1280,720]});
      await e("localStorage.setItem('shore-cape-quality','high')");
      await call(opening,'day','clear');
      assert.deepEqual(await sizes(),{dpr:1,stage:[1664,936],ink:[1728,972]});
      await page.setViewport(1920,1080,1);
      await call(opening,'day','clear');
      assert.deepEqual(await sizes(),{dpr:1,stage:[2496,1404],ink:[2592,1458]});
      await e("localStorage.removeItem('shore-cape-quality')");
      await page.setViewport(1280,720,1.25);
      await call(opening,'day','clear');
      assert.deepEqual(await sizes(),{dpr:1.25,stage:[1664,936],ink:[1728,972]});
      await e('ShoreOpening.skip()');
      await e('Promise.all(document.getAnimations().filter(a=>a.effect.target?.id==="v37-opening").map(a=>a.finished)).then(()=>true)');

      await page.setViewport(1920,1080,1);
      const progression=await e(`(async()=>{
        document.querySelector('.app').dataset.active='home';
        localStorage.removeItem('shore-cape-quality');
        localStorage.setItem('shore-sky-light','day');
        localStorage.setItem('shore-sky-weather','clear');
        const wrap=document.createElement('div'),stage=document.createElement('canvas');
        wrap.append(stage);document.body.append(wrap);
        const renderer=ShoreCape.create(stage,'soft',true);
        try{
          if(!renderer.ready)await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('ready timeout')),6000);
            renderer.onready=()=>{clearTimeout(timer);resolve()};
          });
          const steps=[[stage.width,stage.height]];
          for(let i=0;i<10;i++)renderer.watch(.045,.2);
          steps.push([stage.width,stage.height]);
          // Single burst of 9 slow frames at t=4.5 (>3.22) steps down once and resets slow counter
          for(let i=0;i<9;i++)renderer.watch(.045,4.5);
          steps.push([stage.width,stage.height]);
          // Remaining 5 slow frames complete second progressive step
          for(let i=0;i<5;i++)renderer.watch(.045,4.5);
          steps.push([stage.width,stage.height]);
          // Next 7 slow frames reach 0.72 floor
          for(let i=0;i<7;i++)renderer.watch(.045,5.2);
          steps.push([stage.width,stage.height]);
          // Sustained slow frames never drop below 0.72
          for(let i=0;i<30;i++)renderer.watch(.045,6.0);
          steps.push([stage.width,stage.height]);
          return steps;
        }finally{
          renderer.dispose();wrap.remove();
        }
      })()`);
      assert.deepEqual(progression,[
        [1920,1080],
        [1920,1080],
        [1728,972],
        [1536,864],
        [1382,778],
        [1382,778],
      ]);
      await page.setViewport(1440,900,1);
    });
    assert.deepEqual(await e("performance.getEntriesByType('resource').map(r=>r.name).filter(s=>/^https?:/.test(s)&&new URL(s).origin!==location.origin)"),[]);
    assert.deepEqual(page.logs.filter(s=>/^\[(exception|console\.(error|warning))/.test(s)),[]);
  },{width:1440,height:900,executablePath:edge});
});
