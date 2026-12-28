import {openPier} from '../../../assets/atlas/pier.js';
const $=id=>document.getElementById(id);
const loadCache=new Map();
function include(name){
  if(!loadCache.has(name))loadCache.set(name,new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src='vendor/'+name+'.js';s.onload=resolve;
    s.onerror=()=>{loadCache.delete(name);reject(Error(name))};document.head.append(s);
  }));
  return loadCache.get(name);
}
const key='black-shores.companion.';
const flag=(id,def=true)=>(localStorage.getItem(key+id)??(def?'1':'0'))==='1';
const set=(id,on)=>localStorage.setItem(key+id,on?'1':'0');
const friendId=()=>localStorage.getItem(key+'friend')==='lucille'?'lucille':'yaya';
const setFriendId=id=>localStorage.setItem(key+'friend',id==='lucille'?'lucille':'yaya');
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
function animateFriend(canvas,small=false,coat='yaya'){
  let sc,ctx,w,h,raf=0,alive=true,visible=true,activePointer=null;
  function fit(){
    const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;
    if(!w||!h)return;
    const pixel=Math.min(devicePixelRatio||1,small?2.5:2);
    canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel);
    ctx=canvas.getContext('2d');ctx.setTransform(pixel,0,0,pixel,0,0);
    const scale=coat==='lucille'
      ?(small?Math.min(w/188,h/176):Math.min(1.62,w/220,h/196))
      :(small?Math.min(w/206,h/190):Math.min(1.56,w/237,h/208));
    sc=new CursorCatScene(w,h,coat,scale,true);
    sc.loop=flag('dance');sc.autoFish=flag('idle');
    sc.input({x:w/2,y:h*.85},performance.now());
    sc.workArea={x:0,y:0,width:w,height:h};
    activePointer=null;
  }
  function tick(t){
    raf=0;
    if(!alive||!visible||document.hidden||!sc)return;
    const state=sc.step(t);
    ctx.clearRect(0,0,w,h);
    sc.drawCat(ctx);if(sc.ball)sc.drawBall(ctx);
    if(canvas.dataset.state!==state)canvas.dataset.state=state;
    raf=requestAnimationFrame(tick);
  }
  function resume(){
    if(document.hidden||!visible||!alive){cancelAnimationFrame(raf);raf=0;return}
    if(!raf)raf=requestAnimationFrame(tick);
  }
  function command(action){
    if(!sc)return;
    const time=performance.now();
    if(coat==='lucille')sc.input({action,x:sc.x,y:sc.y},time);
    else if(action==='fish')sc.input({action,x:sc.x,y:sc.y},time);
    else sc.cat.play(action,time);
  }
  if(!small){
    const send=(e,action)=>{
      const r=canvas.getBoundingClientRect();
      sc.input({action,x:e.clientX-r.left,y:e.clientY-r.top+h*.35},performance.now());
    };
    canvas.onpointerdown=e=>{
      if(!e.isPrimary||activePointer!==null||!sc)return;
      canvas.setPointerCapture(e.pointerId); activePointer=e.pointerId;send(e,'left');
    };
    canvas.onpointermove=e=>{if(e.pointerId===activePointer)send(e)};
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(e.pointerId!==activePointer)return;
      sc.input({action:'up',x:sc.x,y:sc.y},performance.now());activePointer=null;
    };
  }
  const resize=new ResizeObserver(()=>{fit();resume()});
  fit();resize.observe(canvas);document.addEventListener('visibilitychange',resume);resume();
  return {coat,command,visible(on){visible=on;resume()},update(){if(sc){sc.loop=flag('dance');sc.autoFish=flag('idle')}},
    destroy(){alive=false;resize.disconnect();document.removeEventListener('visibilitychange',resume);resume();canvas.remove()}};
}
function overlay(){
  const wrap=$('wrap'),pet=$('pet');
  let player,awake=true,seq=0;
  const syncOverlay=async()=>{
    const token=++seq,on=flag('overlay',false),want=friendId();
    if(!on){
      player?.destroy();player=null;pet.style.visibility='';
      pet.setSuspended?.(!awake);return;
    }
    if(player&&player.coat===want){player.update();return}
    player?.destroy();player=null;
    await Promise.all([include(want+'-data'),include('touch-rig')]);
    if(seq!==token||!flag('overlay',false)||friendId()!==want)return;
    const c=document.createElement('canvas');
    c.id='miniFriend';c.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none';
    wrap.insertBefore(c,$('bubble'));
    const css=document.createElement('style');
    css.textContent='#wrap.choosing #miniFriend{transform:translate(calc(var(--pet-x) - 50%),-36px);max-height:75%;top:12.5%}#wrap.choosing.above #miniFriend{transform:translate(calc(var(--pet-x) - 50%),36px)}';
    if(!document.getElementById('miniFriendCSS')){css.id='miniFriendCSS';document.head.append(css)}
    player=animateFriend(c,true,want);player.visible(awake);
    pet.style.visibility='hidden';pet.setSuspended?.(true);
  };
  window.addEventListener('storage',e=>{if(e.key?.startsWith(key))syncOverlay()});
  return {active:()=>!!player,syncOverlay,visible(on){awake=on;player?.visible(on)},
    tap(){if(!player)return false;player.command(player.coat==='lucille'?'laugh':'cuddle');return true},
    action(kind){
      if(!player)return;
      if(player.coat==='lucille')player.command(kind==='snack'?'dance':'hiss');
      else player.command(kind==='snack'?'tea':'cuddle');
    }};
}
function studio(){
  const host=document.createElement('section');
  host.id='starStudio';host.hidden=true;host.setAttribute('aria-label','星海游乐场');host.setAttribute('role','dialog');host.setAttribute('aria-modal','true');
  document.body.append(host);
  const shell=document.querySelector('.shell'),launcher=$('studioLaunch');
  const sky=()=>{const h=new Date().getHours();return h<5||h>=20?'night':h<8?'dawn':h<17?'day':'dusk'};
  const actions=[
    ['cabin','暖木家园','10 位住户 · 自由布置','M2 11 12 3l10 8M5 10v11h14V10M10 21v-7h4v7'],
    ['blackice','黑冰金花','雨夜牌局 · 六门试炼','M5 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm12 3h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8M10 9l2.5 3-2.5 3-2.5-3Z'],
    ['pachinko','赛博深井弹珠机','深井放珠 · 限珠试炼','M5 3h14v18H5ZM9 8h.01M15 8h.01M12 12h.01M9 16h.01M15 16h.01M12 18v3'],
    ['road','尸潮公路','摇杆移动 · 配件合成','M8 3 3 21m13-18 5 18M12 3v4m0 4v3m0 4v3'],
    ['catomino','猫咪装箱','每日一箱 · 11 道拼图','M3 11 4 3l5 4q3-1 6 0l5-4 1 8v3c0 9-18 9-18 0ZM8 12v1m8-1v1m-5 3h2'],
    ['catomino-pet','猫咪互动版','轻抚 · 旋转 · 装箱','M3 6 12 2l9 4v12l-9 4-9-4ZM3 6l9 4 9-4M12 10v12M8 4l9 4v4'],
    ['wall60','掘壁越狱','60 米巨墙 · 立体探索','M2 5h20v14H2ZM2 10h20M2 15h20M8 5v5m7 0v5m-7 0v4'],
    ['atlas','潮汐群岛','卡带 · 菜圃 · 原游乐场','M2 17q4-4 9 0t11 0M4 12 9 4l5 7 3-4 4 6']
  ];
  let snapshot,friend,game,flight,revision=0,which='',observer,scroll=0;
  const closeBtn='<button type="button" class="studioClose" aria-label="返回主页">×</button>';
  const tune=()=>window.dispatchEvent(new Event('pet-page'));
  function reset(){
    revision++;friend?.destroy();friend=null;
    game?.dispose();game=null;flight?.();flight=null;
    observer?.disconnect();observer=null;
    host.classList.remove('cinema');host.replaceChildren();
  }
  function reveal(view){
    reset();which=view;
    host.dataset.view=view;host.hidden=false;shell.inert=true;
    document.documentElement.classList.add('studio-open');tune();
  }
  function close(){
    reset();which='';host.hidden=true;shell.inert=false;
    document.documentElement.classList.remove('studio-open');tune();
    launcher.focus({preventScroll:true});
  }
  function menu(){
    reveal('home');
    const rev=revision,cur=friendId(),isLuc=cur==='lucille';
    const dockBtns=isLuc
      ?'<button data-motion="laugh">欢笑</button><button data-motion="dance">热舞</button><button data-motion="hiss">哈气</button><button data-motion="nap" class="accent">蜷睡</button>'
      :'<button data-motion="tea">奶茶</button><button data-motion="cuddle">捧脸</button><button data-motion="fish" class="accent">钓鱼</button>';
    host.innerHTML=`<div class="studioScroll">
      <div class="studioTitle"><div><small>BLACK SHORES  /  ARCADE</small><h1>星海游乐场</h1></div>${closeBtn}</div>
      <div class="studioBanner">
        <div class="friendSwitch" role="tablist" aria-label="切换 3D 伴侣">
          <button type="button" role="tab" data-friend="yaya" aria-selected="${!isLuc}">睡衣娅娅</button>
          <button type="button" role="tab" data-friend="lucille" aria-selected="${isLuc}">3D 露希尔</button>
        </div>
        <button class="studioReplay">▷ 灯塔开场</button>
        <canvas id="studioFriend" aria-label="${isLuc?'3D 露希尔，拖动手指带她玩毛线球':'睡衣娅娅，拖动手指带她玩毛线球'}"></canvas>
        <div class="friendDock"><b>${isLuc?'3D 露希尔':'睡衣娅娅'}</b><div>${dockBtns}</div></div>
      </div>
      <div class="studioOptions"><button data-flag="dance">循环跳舞</button><button data-flag="idle">${isLuc?'闲时蜷睡':'闲时钓鱼'}</button>
      <button data-flag="overlay">${isLuc?'悬浮露希尔':'悬浮娅娅'}</button></div>
      <div id="studioNote" role="status">${isLuc?'轻点热舞，拖动玩毛线球。点「哈气」「蜷睡」触发招牌动作。':'轻点跳舞，拖动玩毛线球。点「钓鱼」看娅娅抛竿。'}</div>
      <div class="gameGrid">${actions.map(([id,title,tip,icon])=>`<button data-game="${id}"><svg viewBox="0 0 24 24"><path d="${icon}"/></svg>
       <b>${title}</b><span>${tip}</span></button>`).join('')}</div>
      </div>`;
    const root=host.firstElementChild;
    root.scrollTop=scroll;
    const remember=()=>{scroll=root.scrollTop};
    host.querySelector('.studioClose').onclick=close;
    host.querySelector('.studioReplay').onclick=()=>{remember();opening(false)};
    for(const b of host.querySelectorAll('[data-friend]'))b.onclick=()=>{
      const next=b.dataset.friend;
      if(next===cur)return;
      remember();setFriendId(next);
      if(window.AndroidPet?.isFloatingRunning?.()&&flag('overlay',false)){
        const {activeId,floatSizeDp}=snapshot();window.AndroidPet.startFloatingPet(activeId,floatSizeDp,false);
      }
      menu();
    };
    for(const b of host.querySelectorAll('[data-game]'))b.onclick=()=>{
      remember();const id=b.dataset.game;
      if(id==='atlas'){close();snapshot().openAtlas('map');return}
      launch(id);
    };
    const canvas=$('studioFriend');
    const ready=Promise.all([include(cur+'-data'),include('touch-rig')]).then(()=>{
      if(rev!==revision)return;
      friend=animateFriend(canvas,false,cur);
      observer=new IntersectionObserver(entries=>friend?.visible(entries[0].isIntersecting));
      observer.observe(canvas);
    }).catch(()=>{if(rev===revision)$('studioNote').textContent=(isLuc?'露希尔':'娅娅')+'加载失败，请重新打开游乐场。'});
    for(const b of host.querySelectorAll('[data-motion]'))b.onclick=async()=>{
      await ready;if(rev===revision)friend?.command(b.dataset.motion);
    };
    const android=window.AndroidPet;
    const inUse=()=>!!android?.isFloatingRunning?.();
    for(const b of host.querySelectorAll('[data-flag]')){
      const id=b.dataset.flag;
      const sync=()=>b.setAttribute('aria-pressed',String(id==='overlay'?flag(id,false)&&inUse():flag(id)));
      sync();
      b.onclick=()=>{
        const label=isLuc?'露希尔':'娅娅';
        if(id==='overlay'){
          if(!android?.startFloatingPet){$('studioNote').textContent=`请在安卓应用中开启悬浮${label}。`;return}
          if(!android.canDrawOverlays()){
            $('studioNote').textContent=`允许显示在其他应用上层后，再点一次「悬浮${label}」。`;
            android.requestOverlayPermission();return;
          }
          const on=!(flag(id,false)&&inUse());
          set(id,on);
          const {activeId,floatSizeDp}=snapshot();
          android.startFloatingPet(activeId,floatSizeDp,true);
          $('studioNote').textContent=on?`悬浮窗已切换到${label}。再次点按可换回主宠。`:'悬浮窗已切回主宠。';
          b.setAttribute('aria-pressed',String(on));return;
        }
        set(id,!flag(id));sync();friend?.update();
        if(inUse()&&flag('overlay',false)){
          const {activeId,floatSizeDp}=snapshot();android.startFloatingPet(activeId,floatSizeDp,false);
        }
      };
    }
  }
  function launch(page){
    const entry=actions.find(a=>a[0]===page);
    if(!entry)return;
    const id=page==='catomino-pet'?'catomino':page;
    reveal('game');
    const token=revision;
    const {activeId,residents}=snapshot();
    residents.sort((a,b)=>Number(b.id===activeId)-Number(a.id===activeId));
    const pool=new Map(residents.map(c=>[c.id,c]));
    let jobs=Promise.resolve();
    const queued=new Set();
    const cartridge={id,page,title:entry[1],init:{soundOn:false,juiceOn:true},
      resident(name,send){
        if(!pool.has(name)||queued.has(name))return;
        queued.add(name);
        jobs=jobs.then(async()=>{
          await nextPaint();if(token!==revision)return;
          const an=window.AndroidPet;
          let mesh,pack;
          if(an?.homeMesh){
            const data=atob(an.homeMesh(name));
            if(!data)throw Error('missing home model');
            const bytes=new Uint8Array(data.length);
            for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
            mesh=bytes.buffer;
            pack=JSON.parse(an.loadPack(name));
          }else{
            [mesh,pack]=await Promise.all([fetch('vendor/pier/residents/'+name+'.glb').then(r=>r.arrayBuffer()),fetch('vendor/avatars/'+name+'.json').then(r=>r.json())]);
          }
          if(token!==revision)return;
          send('homeModel',{id:name,mesh,pack},[mesh]);
        }).catch(()=>send('homeModel',{id:name})).finally(()=>queued.delete(name));
      }};
    if(id==='cabin'){
      cartridge.init.residents=residents.map(({id,name,gameName})=>({id,name,gameName}));
      cartridge.init.gentle=matchMedia('(prefers-reduced-motion:reduce)').matches;
    }
    game=openPier({pane:host,scenes:new URL('vendor/scenes/',location.href).href,cartridge,exit:menu});
    const frame=host.querySelector('iframe');
    frame.addEventListener('load',()=>{
      if(id!=='cabin'||token!==revision)return;
      for(const item of residents){
        if(!item.face)continue;
        const image=new Image();
        image.onload=()=>{
          if(token!==revision)return;
          try{
            const c=document.createElement('canvas');c.width=c.height=88;
            c.getContext('2d').drawImage(image,0,0,88,88);
            frame.contentWindow?.postMessage({channel:'black-shores.pier.v1',kind:'homeFace',id:item.id,src:c.toDataURL('image/png')},'*');
          }catch{}
        };
        image.src=item.face;
      }
    });
  }
  async function opening(first){
    reveal('intro');const token=revision;
    const tone=sky();
    host.innerHTML=`<canvas class="capeView"></canvas><div class="capeTitle"><small>BLACK SHORES</small><b>黑海岸终端</b></div><button class="capeEnd">跳过 ›</button>`;
    const canvas=host.querySelector('canvas');
    host.style.setProperty('--island',`url("vendor/${tone}.jpg")`);
    let render,raf=0,stamp=0,time=0,spent=0;
    const end=()=>{if(revision===token)first?close():menu()};
    host.querySelector('button').onclick=end;
    const resize=()=>render?.resize();
    function tick(now){
      raf=0;
      if(document.hidden||token!==revision)return;
      const dt=stamp?Math.min(.08,(now-stamp)/1000):0;stamp=now;
      spent+=dt;
      if(render?.ready||spent>1.75)time+=dt;
      if(render?.ready){render.watch(dt,time);render.render(time)}
      if(time>4.7){end();return}
      raf=requestAnimationFrame(tick);
    }
    const visibility=()=>{cancelAnimationFrame(raf);stamp=0;if(!document.hidden)raf=requestAnimationFrame(tick)};
    window.addEventListener('resize',resize);document.addEventListener('visibilitychange',visibility);
    flight=()=>{window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility);
      cancelAnimationFrame(raf);render?.dispose();host.removeAttribute('data-cape')};
    visibility();
    try{
      window.ShoreSky={palette:()=>({night:+(tone==='night'),dusk:+(tone==='dusk'),dawn:+(tone==='dawn'),weather:'clear'})};
      await Promise.all(['tide-optics','tide-plans'].map(include));await include('tide-cape');
      if(token===revision)render=window.ShoreCape.create(canvas,'normal',false);
    }catch{spent=2}
  }
  launcher.onclick=menu;
  return {connect(fn){
    snapshot=fn;
    if(!flag('seen',false)&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
      set('seen',true);opening(true);
    }
  },back(){if(!which)return false;if(game)game.back();else if(which==='intro')host.querySelector('.capeEnd').click();else close();return true}};
}
window.MobileStudio=$('wrap')?overlay():studio();
