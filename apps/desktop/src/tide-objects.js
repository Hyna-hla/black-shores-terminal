'use strict';
// Gesture surfaces for the home window. Only explicit commits call the application's existing commands.
window.TideObjects=(()=>{
  const pi=Math.PI,TAU=pi*2;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const mod=(n,l)=>(n%l+l)%l;
  const pad=n=>String(n).padStart(2,'0');
  const $=(sel,r=document)=>r.querySelector(sel);
  const $$=(sel,r=document)=>[...r.querySelectorAll(sel)];
  const el=(tag,cls,content)=>{
    const n=document.createElement(tag);n.className=cls;if(content)n.innerHTML=content;
    if(tag==='button')n.type='button';return n;
  };
  const paths={
    disc:'M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22m0 8a3 3 0 1 0 0 6 3 3 0 1 0 0-6M5 12a7 7 0 0 1 7-7m7 7a7 7 0 0 1-7 7',
    close:'M6 6l12 12M6 18L18 6',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
    confirm:'M4 12l5 5L20 6',flip:'M17 3l4 4-4 4M21 7h-9a7 7 0 1 0 0 14h6',
    spin:'M20 11a8 8 0 1 0-2 7M20 4v7h-7',
    pause:'M8 5v14m8 0V5',play:'M7 4l12 8-12 8Z',
    swipe:'M5 8l-4 4 4 4m14-8 4 4-4 4M9 8v8m6-8v8'
  };
  const icon=k=>'<svg class="to-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
  const button=(k,label,cls='')=>'<button type="button" class="to-'+k+' '+cls+'" aria-label="'+label+'" title="'+label+'">'+icon(k)+'</button>';
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const off=()=>media.matches||document.documentElement.dataset.motion==='off'||!!window.ShoreKinetics?.isReduced?.();
  const hidden=()=>document.hidden||document.documentElement.hasAttribute('data-window-hidden');
  const stops=new Set();
  function stopAll(){for(const stop of stops)stop()}
  window.addEventListener('blur',stopAll);
  document.addEventListener('visibilitychange',()=>{if(hidden())stopAll()});
  function drag(surface,events){
    let p=null;
    function move(e,now){
      const gap=now-p.t;
      p.dt=clamp(gap/1000,.004,.08);p.idle=gap>80;p.t=now;
      p.x=e.clientX;p.y=e.clientY;p.dx=p.x-p.x0;p.dy=p.y-p.y0;
      if(Math.hypot(p.dx,p.dy)>4)p.moved=true;
      // Only recent travel can contribute to a flick, including after a pause.
      const samples=p.samples;
      while(samples.length&&now-samples[0].t>80)samples.shift();
      samples.push({t:now,x:p.x});
      p.v=(p.x-samples[0].x)*1000/Math.max(8,now-samples[0].t);
      events.move(p);
    }
    function finish(e,abort=false){
      if(!p||e&&e.pointerId!==p.id)return;
      const now=performance.now();
      if(!abort&&e&&(e.clientX!==p.x||e.clientY!==p.y))move(e,now);
      const prev=p;p=null;
      prev.held=now-prev.start;prev.gap=now-prev.t;
      const fade=clamp((100-prev.gap)/84,0,1);
      prev.release=fade*fade*(3-2*fade);
      prev.v*=prev.release;
      surface.classList.remove('to-held');
      if(surface.hasPointerCapture(prev.id))surface.releasePointerCapture(prev.id);
      events.end(prev,abort);
    }
    const cancel=()=>finish(null,true);
    stops.add(cancel);
    surface.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary||p)return;
      const now=performance.now();
      p={id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:now,start:now,v:0,dx:0,dy:0,target:e.target,moved:false,rect:surface.getBoundingClientRect()};
      p.samples=[{t:now,x:p.x}];
      if(events.start?.(p)===false){p=null;return}
      if(surface.hasPointerCapture(e.pointerId)===false&&e.isTrusted)surface.setPointerCapture(e.pointerId);
      surface.classList.add('to-held');e.preventDefault();
    });
    surface.addEventListener('pointermove',e=>{
      if(!p||p.id!==e.pointerId)return;
      if(e.clientX!==p.x||e.clientY!==p.y)move(e,performance.now());
    });
    surface.addEventListener('pointerup',e=>finish(e));
    for(const event of ['lostpointercapture','pointercancel'])surface.addEventListener(event,e=>finish(e,true));
    surface.addEventListener('dragstart',e=>e.preventDefault());
    return cancel;
  }
  function spring(q,target,dt){
    if(off()){q.x=target;q.v=0;return false}
    while(dt>0){const h=Math.min(dt,.007);q.v+=((target-q.x)*151-18*q.v)*h;q.x+=q.v*h;dt-=h}
    if(Math.abs(q.v)+Math.abs(q.x-target)<.003){q.x=target;q.v=0;return false}
    return true;
  }
  function animate(step){
    let raf=0,prev=0;
    function stop(){cancelAnimationFrame(raf);raf=prev=0}
    function frame(t){
      const dt=prev?Math.min(.056,(t-prev)/1000):1/60;
      prev=t;raf=0;
      if(!hidden()&&step(dt))raf=requestAnimationFrame(frame);else prev=0;
    }
    return {run(){if(!raf&&!hidden())raf=requestAnimationFrame(frame)},stop};
  }
  function radio(o){
    const d=$('dialog.musicSheet');
    if(!d||d.querySelector('.to-turntable'))return;
    d.classList.add('to-radio');
    const tracks=$$('.song',d),table=el('section','to-turntable',
      '<div class="to-plinth"><button type="button" class="to-vinyl" aria-label="拨动唱片，轻点换向">'+
      '<span class="to-grooves"></span><span class="to-print"><span class="to-stamp"><i></i><b>BLACK SHORES　/　01</b></span><em></em></span>'+
      '<span class="to-sheen"></span><span class="to-hole"></span></button><div class="to-needle"><i></i></div></div>'+
      '<div class="to-drive">'+button('spin','改变旋转方向')+'<span></span><button type="button" class="to-motor" aria-pressed="false">自转</button></div>');
    $('.musicHead',d).after(table);
    const studio=el('section','to-studio','<small>COAST RADIO</small><strong></strong><div class="to-eq"></div>');
    d.append(studio);
    for(const n of [...tracks,$('.timeline',d),$('.syncDance',d),$('.trackGain',d)])studio.append(n);
    const controls=el('div','to-mix',button('prev','上一首')+button('play','播放配乐')+button('next','下一首'));
    $('.timeline',d).after(controls);
    for(let i=0;i<57;i++){
      const a=el('i','');a.style.height=(12+75*Math.abs(Math.sin(i*.38)*Math.cos(i*.171)))+'%';a.style.animationDelay=(-i*.137)+'s';$('.to-eq',studio).append(a);
    }
    const plate=$('.to-vinyl',d),label=$('.to-print',d),motor=$('.to-motor',d),hint=$('.to-drive span',d),play=$('.to-play',d);
    const host=$('#radio');
    let at=0,omega=0,direction=1,held=false,auto=null,playing=false,track=-1;
    const baseline=()=>auto??playing;
    const idleRate=()=>baseline()?direction*.74:0;
    const paint=()=>label.style.transform='rotate('+at+'rad)';
    let lastStatus='';
    function status(){
      const text=held?'按住停盘':Math.abs(omega)>.82?(direction<0?'逆时针滑转':'顺时针滑转'):baseline()&&!off()?(direction<0?'逆时针旋转':'顺时针旋转'):'轻点换向 · 拖动拨盘';
      const key=text+'|'+baseline()+'|'+off();
      if(key===lastStatus)return;
      lastStatus=key;hint.textContent=text;
      motor.setAttribute('aria-pressed',String(baseline()&&!off()));motor.disabled=off();
      motor.title=off()?'已减弱动效':baseline()?'停止唱片自转':'让唱片自转';
    }
    const motion=animate(dt=>{
      if(held||!d.open)return false;
      if(off()){omega=0;status();return false}
      const dest=idleRate(),k=1.63,fast=Math.abs(omega)>.82;
      const decay=Math.exp(-dt*k);
      at=mod(at+dest*dt+(omega-dest)*(1-decay)/k,TAU);
      omega=dest+(omega-dest)*decay;
      if(Math.abs(omega-dest)<.013)omega=dest;
      paint();
      if(fast!==(Math.abs(omega)>.82))status();
      return omega!==0;
    });
    function sync(){
      if(!d.open)return;
      const id=Math.max(0,tracks.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
      if(id!==track){
        track=id;$('.to-stamp i',table).style.backgroundImage=$('i',tracks[id]).style.backgroundImage;
        $('.to-stamp b',table).textContent='BLACK SHORES　/　'+pad(id+1);
        $('strong',studio).textContent=$('b',tracks[id]).textContent;
        d.dataset.track=id;
      }
      playing=host.classList.contains('playing');
      const tip=playing?'暂停配乐':'播放配乐';
      if(play.title!==tip||!play.dataset.ready){
        play.title=tip;play.setAttribute('aria-label',tip);play.innerHTML=icon(playing?'pause':'play');play.dataset.ready='1';
      }
      d.classList.toggle('to-on-air',playing&&!off());
      status();
      if(!held&&!off()&&(baseline()||omega))motion.run();
    }
    function reverse(){
      direction*=-1;
      if(off()){at+=direction*pi/3;paint()}else{omega=direction*7;motion.run()}
      status();
    }
    function angle(p){
      const x=(p.x-p.rect.left)/p.rect.width-.5,y=(p.y-p.rect.top)/p.rect.height-.5;
      return x*x+y*y<.0025?null:Math.atan2(y,x);
    }
    const cancel=drag(plate,{
      start(p){p.a=angle(p);p.dir=direction;held=true;motion.stop();omega=0;status()},
      move(p){
        const a=angle(p);
        if(p.idle)omega=0;
        if(a!==null&&p.a!==null&&p.moved){
          const delta=Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a));
          if(Math.abs(delta)>.0004){
            const v=clamp(delta/p.dt,-23,23);
            omega=v*omega<0?v:.6*v+.4*omega;direction=Math.sign(v);at+=delta;paint();
          }
        }else if(a===null)omega=0;
        p.a=a;
      },
      end(p,abort){
        held=false;
        if(!abort&&!p.moved&&p.held<246){reverse();return}
        if(abort){direction=p.dir;omega=0}
        omega=off()?0:omega*p.release;
        if(d.open)motion.run();status();
      }
    });
    plate.onclick=e=>{if(e.detail===0)reverse()};
    $('.to-spin',table).onclick=reverse;
    motor.onclick=()=>{auto=!baseline();omega=idleRate();status();motion.run()};
    play.onclick=()=>$('.playToggle',host).click();
    $('.to-next',controls).onclick=()=>$('.skipTrack',host).click();
    $('.to-prev',controls).onclick=()=>tracks[mod(track-1,tracks.length)]?.click();
    window.CoastRadio.mount(d,studio,tracks);
    const observer=new MutationObserver(sync);
    observer.observe(host,{attributes:true,attributeFilter:['class']});
    tracks.forEach(t=>observer.observe(t,{attributes:true,attributeFilter:['aria-pressed']}));
    observer.observe(d,{attributes:true,attributeFilter:['open']});
    d.addEventListener('close',()=>{cancel();motion.stop();held=false;omega=0;auto=null});
    document.addEventListener('visibilitychange',sync);media.addEventListener('change',sync);
    new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion','data-window-hidden']});
  }

  function records(o){
    const launch=el('button','to-library',icon('disc')+'<span>唱片</span>');
    launch.id='toCast';launch.title='展开角色唱片，拖动浏览';launch.setAttribute('aria-haspopup','dialog');
    $('#bank').insertBefore(launch,$('#radio'));
    const d=el('dialog','to-collection',
      '<div class="to-header"><h2>角色唱片</h2><span class="to-number"></span>'+button('close','关闭')+'</div>'+
      '<div class="to-stage"><div class="to-trails"></div><div class="to-stack"></div><i></i></div>'+
      '<div class="to-selection">'+button('prev','上一位')+'<div aria-live="polite"><strong></strong><small></small></div>'+button('next','下一位')+'</div>'+
      '<div class="to-foot"><span>'+icon('swipe')+'横拖浏览 · 松手定位</span><button type="button" class="to-assign"></button></div>');
    d.setAttribute('aria-label','选择主宠');document.body.append(d);
    const stack=$('.to-stack',d),label=$('strong',d),desc=$('small',d),confirm=$('.to-assign',d);
    const q={x:0,v:0};
    let goal=0,selected=-1,chars=[],slots=[],generation=0,anchor='',n=0,sign=1,touching=false;
    let spacing=50;
    function measure(){
      if(!d.open)return;
      spacing=Math.max(50,stack.clientWidth*.151);paint();
    }
    const motion=animate(dt=>{const running=spring(q,goal,dt);paint();return d.open&&!touching&&running});
    function syncConfirm(){
      const current=chars[selected]?.id===anchor;
      const locked=touching||selected!==mod(goal,n)||current;
      if(confirm.disabled!==locked)confirm.disabled=locked;
      const mode=current?'current':'choose';
      if(confirm.dataset.mode!==mode){
        confirm.dataset.mode=mode;
        confirm.innerHTML=current?icon('confirm')+'当前主宠':'设为主宠'+icon('next');
      }
    }
    function assign(slot,id){
      const c=chars[id],old=slot.dataset.id;
      if(old===c.id)return;
      slot.dataset.id=c.id;slot.dataset.idx=id;slot.title=c.name;
      const img=$('img',slot);
      img.removeAttribute('src');img.hidden=true;
      $('small',slot).textContent=pad(id+1);
      const current=generation;
      const ready=src=>{
        if(generation===current&&slot.dataset.id===c.id&&src){img.src=src;img.hidden=false}
      };
      const src=$('#quickCast button[data-id="'+CSS.escape(c.id)+'"] img')?.getAttribute('src');
      if(src)ready(src);else o.getPortrait(c).then(ready);
    }
    function paint(){
      if(!n||!d.open)return;
      const center=Math.round(q.x),id=mod(center,n);
      if(selected!==id){
        selected=id;
        const c=chars[id];
        label.textContent=c.name;desc.textContent=c.nameEn||c.id.replaceAll('-',' ').toUpperCase();
        $('.to-number',d).textContent=pad(id+1)+'　/　'+pad(n);
        syncConfirm();
      }
      const step=spacing;
      for(let i=0;i<slots.length;i++){
        // Keep overlapping portraits mounted. Only the incoming edge changes its source.
        const index=center+i-Math.floor(slots.length/2),slot=slots[mod(index,slots.length)];
        const j=mod(index,n),v=index-q.x,a=Math.abs(v),near=Math.exp(-a*1.23);
        assign(slot,j);
        const x=step*(v*.81+Math.tanh(v)*.39),y=(1-near)*22+Math.min(a*a*1.6,15);
        const tilt=-Math.tanh(v)*51;
        slot.style.transform='translate(-50%,-50%) translate3d('+x+'px,'+y+'px,0) rotateY('+tilt+'deg) rotateZ('+(v*8)+'deg) scale('+(0.628+.372*near)+')';
        slot.style.opacity=String(clamp(1.45-a*.33,0,1));
        slot.style.zIndex=String(600-Math.round(a*100));
        slot.style.setProperty('--veil',Math.min(.56,.27*a));
        slot.style.setProperty('--shine',(42+Math.tanh(v)*42)+'%');
        $('.to-sleeve',slot).style.transform='rotate('+(-v*19)+'deg)';
      }
    }
    function go(x,v=0,snap=false){
      if(n<2)return;
      goal=x;sign=Math.sign(goal-q.x)||sign;q.v=v;
      syncConfirm();
      if(off()||snap){q.x=goal;q.v=0;motion.stop();paint()}else motion.run();
    }
    function nearest(index){return Math.round(q.x+mod(index-q.x+n/2,n)-n/2)}
    function step(dir){if(!touching)go(goal+dir)}
    const cancel=drag(stack,{
      start(p){
        if(n<2)return false;
        motion.stop();touching=true;p.origin=q.x;p.goal=goal;p.index=p.target.closest('.to-record')?.dataset.idx;
        q.v=0;syncConfirm();
      },
      move(p){
        if(!p.moved)return;
        q.x=p.origin-p.dx/spacing;paint();
      },
      end(p,abort){
        touching=false;
        if(abort){go(p.goal);return}
        if(!p.moved&&p.index!=null){
          go(nearest(Number(p.index)));return;
        }
        const gain=clamp((Math.abs(p.dx)-8)/(spacing*.18),0,1);
        const velocity=off()?0:clamp(-p.v/spacing,-18,18)*gain;
        go(Math.round(q.x+velocity*.105),velocity);
      }
    });
    let lastWheel=0;
    stack.addEventListener('wheel',e=>{
      e.preventDefault();
      const now=performance.now(),v=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if(touching||!v||now-lastWheel<110)return;
      lastWheel=now;step(Math.sign(v));
    },{passive:false});
    function open(){
      if(d.open)return;
      const snap=o.snapshot();chars=snap?.characters||[];n=chars.length;
      if(!n)return;
      const key=snap.current.character;
      anchor=key;selected=-1;goal=q.x=Math.max(0,chars.findIndex(c=>c.id===key));q.v=0;generation++;
      slots=Array.from({length:Math.min(n,9)},()=>el('div','to-record','<div class="to-sleeve"><div><img alt="" draggable="false"><small></small></div></div><i></i>'));
      stack.replaceChildren(...slots);
      d.showModal();measure();$('.to-next',d).focus({preventScroll:true});
    }
    launch.onclick=open;
    $('.to-prev',d).onclick=()=>step(-1);$('.to-next',d).onclick=()=>step(1);
    $('.to-close',d).onclick=()=>d.close();
    d.addEventListener('click',e=>{
      if(e.target!==d)return;
      const r=d.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
    });
    confirm.onclick=()=>{
      if(touching||confirm.disabled||!d.open||selected!==mod(goal,n))return;
      const c=chars[selected];if(!c)return;
      d.close();
      if(o.snapshot()?.characters.some(h=>h.id===c.id)&&o.snapshot().current.character!==c.id)o.choose(c.id,sign);
    };
    d.onkeydown=e=>{
      if(e.key==='Escape'){e.stopPropagation();return}
      const dir={ArrowLeft:-1,ArrowRight:1}[e.key];
      if(dir){e.stopPropagation();e.preventDefault();step(dir)}
      if(e.key==='Home'||e.key==='End'){
        e.preventDefault();if(touching)return;
        const target=nearest(e.key==='Home'?0:n-1);
        go(target,0,Math.abs(target-q.x)>3);
      }
    };
    d.onclose=()=>{generation++;cancel();motion.stop();stack.replaceChildren();chars=slots=[];n=0};
    new ResizeObserver(measure).observe(stack);
    new MutationObserver(()=>{if(d.open&&!o.isHome())d.close()}).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-window-hidden']});
    new MutationObserver(()=>{if(d.open&&!o.isHome())d.close()}).observe($('#tab-home'),{attributes:true,attributeFilter:['class']});
  }

  function sceneCards(o){
    const panel=$('#scenery'),items=[...panel.children],n=items.length;
    const deck=el('section','to-scene',
      '<div class="to-scenic" tabindex="0" role="group" aria-label="左右拖动或按方向键预览场景">'+
      '<div class="to-flip"><div class="to-sky"></div><div class="to-sky back"></div></div></div>'+
      '<div class="to-pick">'+button('prev','上一景')+'<div><strong></strong><span></span></div>'+button('next','下一景')+'<button type="button" class="to-use">应用</button></div>');
    panel.prepend(deck);
    const stage=$('.to-scenic',deck),flipper=$('.to-flip',deck),faces=$$('.to-sky',deck),use=$('.to-use',deck);
    const current=()=>Math.max(0,items.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
    const ringIndex=7;
    items[ringIndex]?.classList.add('is-mobius');
    items.forEach((b,i)=>{ b.title='直接应用 · '+o.scenes[i][1] });
    const caption=$('.to-pick span',deck);
    const q={x:0,v:0};
    let goal=0,shown=-1,request=0,touching=false,loading=false;
    const motion=animate(dt=>{const running=spring(q,goal,dt);paint();return running&&!panel.hidden&&!touching});
    function syncUse(){
      const active=shown===current();
      const text=loading?'加载中':active?'使用中':'应用';
      const locked=loading||touching||active||shown!==mod(goal,n);
      if(use.textContent!==text)use.textContent=text;
      if(use.disabled!==locked)use.disabled=locked;
    }
    function paint(){
      const left=Math.floor(q.x),near=mod(Math.round(q.x),n);
      const k=off()?0:q.x-left;
      for(let i=0;i<2;i++){
        const id=off()?near:mod(left+i,n),f=faces[i];
        if(f.dataset.id===String(id))continue;
        f.dataset.id=id;
        f.style.backgroundImage=o.sceneURL(id);
        f.classList.toggle('is-mobius',id===ringIndex);
      }
      flipper.style.transform='rotateY('+(-180*k)+'deg)';
      deck.style.setProperty('--travel',Math.sin(Math.PI*k));
      if(near!==shown){
        shown=near;
        $('strong',deck).textContent=o.scenes[near][1];
        const still=near===ringIndex&&document.documentElement.dataset.planet==='off';
        caption.textContent=pad(near+1)+' / '+pad(n)+'　'+(still?'粒子已关闭':'左右拖动预览');
        caption.title=still?'可在外观与互动 → 界面主题中开启粒子':'拖动画面或按方向键浏览，点击下方缩略图可直接应用';
        items.forEach((it,j)=>it.classList.toggle('to-browse',j===near));
      }
      syncUse();
    }
    function go(target,v=0){
      if(loading){request++;loading=false}
      goal=target;q.v=v;
      if(off()){q.x=goal;q.v=0;paint()}else{syncUse();motion.run()}
    }
    function position(){
      if(panel.hidden)return;
      const home=$('#tab-home').getBoundingClientRect();
      const target=$('#landscape').getBoundingClientRect();
      const rect=panel.getBoundingClientRect(),margin=Math.max(12,home.width*.03);
      const x=Math.max(10,home.left+margin),y=Math.max(10,target.bottom+12);
      const root=panel.offsetParent?.getBoundingClientRect()||{left:0,top:0};
      const s=panel.offsetParent?.scrollLeft||0;
      panel.style.setProperty('--scene-x',Math.round(x-root.left+s)+'px');
      panel.style.setProperty('--scene-y',Math.round(Math.min(y,innerHeight-rect.height-12)-root.top)+'px');
    }
    async function apply(id){
      if(id===current()){o.close();return}
      const rev=++request;loading=true;paint();
      try{
        const image=new Image();image.src=o.sceneFile(id);await image.decode();
        if(rev!==request||panel.hidden||hidden())return;
        o.commit(id);
      }catch{
        if(rev!==request||panel.hidden)return;
        o.toast('场景加载失败，已保留原景',true);
        go(current());
      }finally{if(rev===request){loading=false;paint()}}
    }
    const cancel=drag(stage,{
      start(p){stage.focus({preventScroll:true});motion.stop();touching=true;p.base=q.x;p.goal=goal;q.v=0;request++;loading=false;paint()},
      move(p){if(!p.moved)return;q.x=p.base-p.dx/(p.rect.width*.72);paint()},
      end(p,abort){touching=false;go(abort?p.goal:Math.round(q.x),abort?0:clamp(-p.v/p.rect.width,-1.6,1.6))}
    });
    items.forEach((b,i)=>{b.onclick=()=>apply(i)});
    $('.to-prev',deck).onclick=()=>go(goal-1);$('.to-next',deck).onclick=()=>go(goal+1);
    use.onclick=()=>{if(!use.disabled)return apply(shown)};
    stage.onkeydown=e=>{
      const dir={ArrowLeft:-1,ArrowRight:1}[e.key];
      if(dir){e.preventDefault();e.stopPropagation();go(goal+dir)}
      if(e.key==='Enter'&&!use.disabled){e.preventDefault();apply(shown)}
    };
    window.addEventListener('resize',position);
    new MutationObserver(()=>{
      request++;loading=false;cancel();motion.stop();
      if(panel.hidden)return;
      shown=-1;goal=q.x=current();q.v=0;
      paint();position();
    }).observe(panel,{attributes:true,attributeFilter:['hidden']});
    stops.add(()=>{if(!panel.hidden)o.close(false)});
  }

  function weekly(){
    const wrapper=$('#v38DrawerContracts');
    if(!wrapper)return;
    const history=el('section','to-week','<div class="to-week-head"><b>近七日到访</b><small>拖动纸签查看记录</small></div>');
    $('#v38FullContracts').after(history);
    const rows=[];
    let dateKey='';
    for(let i=0;i<7;i++){
      const row=el('button','to-day','<b></b><small></small><span class="to-line"><span class="to-ribbon"><em></em></span><i></i></span>');
      history.append(row);
      const line=$('.to-line',row),q={x:.18,v:0};
      let goal=.18;
      function render(){
        line.style.setProperty('--at',clamp(q.x,.1,1)*100+'%');
        row.setAttribute('aria-expanded',String(q.x>=.68));
        row.classList.toggle('to-unroll',q.x>.65);
      }
      const motion=animate(dt=>{const run=spring(q,goal,dt);render();return run&&!wrapper.hidden});
      function set(v,snap=false){
        goal=v;
        if(off()||snap){motion.stop();q.x=v;q.v=0;render()}else motion.run();
      }
      function toggle(){set(goal>.65?.2:.975)}
      const cancel=drag(row,{
        start(p){motion.stop();p.base=q.x;p.width=line.clientWidth;p.goal=goal;q.v=0},
        move(p){if(!p.moved)return;q.x=clamp(p.base+p.dx/p.width,.14,.975);render()},
        end(p,abort){if(abort)set(p.goal);else if(!p.moved)toggle();else set(q.x>.56?.975:.2)}
      });
      row.onclick=e=>{if(e.detail===0)toggle()};
      row.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();set(e.key==='ArrowLeft'?.2:.975)}};
      rows.push({row,set,cancel,stop:motion.stop});
    }
    const key=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
    function fill(reset=false){
      if(wrapper.hidden){for(const r of rows){r.cancel();r.stop()}return}
      const today=new Date(),todayKey=key(today);
      if(!reset&&dateKey===todayKey)return;
      dateKey=todayKey;
      const dates=new Set(window.ShoreRetention?.getState?.()?.activeDates||[]);
      rows.forEach(({row,set},i)=>{
        const day=new Date(today.getFullYear(),today.getMonth(),today.getDate()-6+i,12);
        const here=dates.has(key(day)),label=here?'有到访记录':'暂无记录';
        const when=i===6?'今天':'周'+'日一二三四五六'[day.getDay()];
        $('b',row).textContent=pad(day.getMonth()+1)+' / '+pad(day.getDate());
        $('small',row).textContent=when;
        $('em',row).textContent=label;
        row.dataset.visited=here;row.setAttribute('aria-label',key(day)+' '+when+'，'+label);
        set(i===6?.975:.18+i*.046,true);
      });
    }
    let midnight=0;
    function schedule(){
      clearTimeout(midnight);
      if(wrapper.hidden)return;
      const d=new Date();d.setHours(24,0,0,120);
      midnight=setTimeout(()=>{fill();schedule()},Math.max(1000,d-Date.now()));
    }
    new MutationObserver(()=>{fill(true);schedule()}).observe(wrapper,{attributes:true,attributeFilter:['hidden']});
    document.addEventListener('visibilitychange',()=>{if(!hidden()){fill();schedule()}});
    window.addEventListener('focus',()=>fill());
  }

  function cartridges(){
    let bound;
    function bind(){
      const root=$('#omni-atlas')?.shadowRoot;
      if(!root||bound===root)return;
      bound=root;
      const style=el('style','to-hull');
      style.textContent=[
        '#bookcase .to-grip .caseFace,#bookcase .to-grip .jacket{will-change:rotate;rotate:var(--to-axis,1 0 0 0deg)}',
        '#bookcase .to-grip :is(.caseFace,.jacket):before{pointer-events:none}',
        '#bookcase .to-glint{position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:7;mix-blend-mode:screen;background:linear-gradient(115deg,transparent calc(var(--glint-x) - 23%),#99e9ff24 calc(var(--glint-x) - 11%),#fff5cf5e var(--glint-x),#b5e5ff22 calc(var(--glint-x) + 8%),transparent calc(var(--glint-x) + 28%));opacity:var(--glint-alpha,0)}',
        '#bookcase .to-grip .winder i{rotate:var(--reel,0deg)}'
      ].join('\n');root.append(style);
      let p=null,active=null,tail=0;
      const purge=()=>{
        if(!active)return;
        cancelAnimationFrame(tail);tail=0;
        active.classList.remove('to-grip');for(const k of ['--glint-x','--glint-alpha','--to-axis','--reel'])active.style.removeProperty(k);
        $$('.to-glint',active).forEach(n=>n.remove());active=null;p=null;
      };
      const free=()=>!['align','feed','lock','loaded'].includes($('#bookcase',root)?.dataset.transport);
      function apply(tilt,roll,shine){
        if(!active||!free()||off()){purge();return}
        const r=Math.hypot(tilt,roll)||.001;
        active.style.setProperty('--to-axis',(-roll/r)+' '+(tilt/r)+' 0 '+Math.min(10,r)+'deg');
        active.style.setProperty('--glint-x',clamp(50+tilt*6+roll*3,-20,120)+'%');
        active.style.setProperty('--glint-alpha',String(shine));
      }
      root.addEventListener('pointerdown',e=>{
        if(!e.isPrimary||e.button!==0||off())return;
        const v=e.target.closest?.('#bookcase .volume');
        if(!v||v.disabled||!free())return;
        purge();active=v;
        const c=v.querySelector(v.matches('.handling')?'.jacket':'.caseFace')||v;
        const rect=c.getBoundingClientRect();if(!rect.width||!rect.height){purge();return}
        v.classList.add('to-grip');
        for(const side of $$('.caseFace,.jacket',v))side.append(el('span','to-glint'));
        const x=clamp((e.clientX-rect.left)/rect.width-.5,-.55,.55),y=clamp((e.clientY-rect.top)/rect.height-.5,-.55,.55);
        p={id:e.pointerId,a:x*16,b:y*14,x:e.clientX,y:e.clientY,u:x*16,v:y*14};
        apply(p.a,p.b,.97);
      },true);
      root.addEventListener('pointermove',e=>{
        if(!p||p.id!==e.pointerId)return;
        const dx=e.clientX-p.x,dy=e.clientY-p.y;
        p.u=clamp(p.a+dx*.071,-10,10);p.v=clamp(p.b+dy*.061,-9,9);
        active.style.setProperty('--reel',(dx+dy)*.86+'deg');apply(p.u,p.v,.9);
      },true);
      root.addEventListener('pointerup',e=>{
        if(!p||p.id!==e.pointerId)return;
        const release=p;p=null;
        const start=performance.now();
        const settle=now=>{
          if(!active||!active.isConnected||!free()||now-start>390||off()){purge();return}
          const t=(now-start)/1000,k=Math.cos(t*16)*Math.exp(-t*9.5);
          apply(release.u*k,release.v*k,Math.max(0,1-t*3.1));
          tail=requestAnimationFrame(settle);
        };
        tail=requestAnimationFrame(settle);
      },true);
      root.addEventListener('pointercancel',purge,true);
      root.addEventListener('keydown',e=>{if(e.key==='Escape')purge()},true);
      const deck=$('#bookcase',root);
      if(deck)new MutationObserver(()=>{if(active&&!free())purge()}).observe(deck,{attributes:true,attributeFilter:['data-transport']});
      stops.add(purge);
    }
    bind();
    new MutationObserver(bind).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    document.addEventListener('pointerover',e=>{if(!bound&&e.target?.id==='omni-atlas')bind()},true);
  }
  function install(o){
    sceneCards(o);records(o);radio(o);weekly();cartridges();
  }
  return {install};
})();
