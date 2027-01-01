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
    disc:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM5.5 12A6.5 6.5 0 0 1 12 5.5M18.5 12a6.5 6.5 0 0 1-6.5 6.5',
    close:'M6 6l12 12M6 18L18 6',prev:'M15 5.5 8.5 12l6.5 6.5',next:'M9 5.5 15.5 12 9 18.5',
    confirm:'M4 12.5l5 5L20 6.5',spin:'M20 10a8.25 8.25 0 1 0-1.5 7M20 4v6h-6',
    pause:'M8.5 5.5v13m7 0v-13',play:'M7.5 5v14l11-7Z',
    swipe:'M6 8l-4 4 4 4m12-8 4 4-4 4M9.5 7v10m5-10v10'
  };
  const icon=k=>'<svg class="to-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
  const button=(k,label,cls='')=>'<button type="button" class="to-'+k+' '+cls+'" aria-label="'+label+'" title="'+label+'">'+icon(k)+'</button>';
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.documentElement;
  const off=()=>media.matches||root.dataset.motion==='off'||root.dataset.motion==='reduced'||!!window.ShoreKinetics?.isReduced?.();
  const hidden=()=>document.hidden||root.hasAttribute('data-window-hidden')||root.hasAttribute('data-game-paused');
  let blurred=false;
  const paused=()=>blurred||hidden();
  const still=()=>paused()||off();
  const captures=new Set(),stops=new Set(),refresh=new Set();
  // A hidden document may never deliver the next frame. Cancel captures first,
  // settle each preview synchronously, then refresh only visible controls.
  function syncMotion(){
    root.toggleAttribute('data-tide-paused',paused());
    if(still()){
      for(const cancel of captures)cancel();
      for(const stop of stops)stop();
    }
    for(const sync of refresh)sync();
  }
  window.addEventListener('blur',()=>{blurred=true;syncMotion()});
  window.addEventListener('focus',()=>{blurred=false;syncMotion()});
  document.addEventListener('visibilitychange',syncMotion);
  media.addEventListener('change',syncMotion);
  new MutationObserver(syncMotion).observe(root,{attributes:true,attributeFilter:['data-motion','data-window-hidden','data-game-paused']});
  const plainKey=e=>!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey;
  const arrow=e=>({ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1})[e.key];
  function consume(e){e.preventDefault();e.stopPropagation()}
  function drag(surface,events){
    let p=null;
    function move(e,now){
      const gap=now-p.t;
      p.dt=clamp(gap/1000,.004,.08);p.idle=gap>80;p.t=now;
      p.x=e.clientX;p.y=e.clientY;p.dx=p.x-p.x0;p.dy=p.y-p.y0;
      if(!p.moved&&Math.hypot(p.dx,p.dy)>5){
        p.moved=true;
        p.vertical=!events.radial&&Math.abs(p.dy)>Math.abs(p.dx);
      }
      // Only recent travel can contribute to a flick, including after a pause.
      const samples=p.samples;
      while(samples.length&&now-samples[0].t>80)samples.shift();
      samples.push({t:now,x:p.x});
      p.v=(p.x-samples[0].x)*1000/Math.max(8,now-samples[0].t);
      if(!p.vertical)events.move(p);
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
      events.end(prev,abort||prev.vertical||paused());
    }
    const cancel=()=>finish(null,true);
    captures.add(cancel);
    surface.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary||p||paused())return;
      const now=performance.now();
      p={id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:now,start:now,v:0,dx:0,dy:0,target:e.target,moved:false,rect:surface.getBoundingClientRect()};
      p.samples=[{t:now,x:p.x}];
      if(events.start?.(p)===false){p=null;return}
      if(e.isTrusted&&!surface.hasPointerCapture(e.pointerId))surface.setPointerCapture(e.pointerId);
      surface.classList.add('to-held');e.preventDefault();
    });
    surface.addEventListener('pointermove',e=>{
      if(!p||p.id!==e.pointerId||paused())return;
      if(e.clientX!==p.x||e.clientY!==p.y)move(e,performance.now());
    });
    surface.addEventListener('pointerup',e=>finish(e));
    for(const event of ['lostpointercapture','pointercancel'])surface.addEventListener(event,e=>finish(e,true));
    surface.addEventListener('dragstart',e=>e.preventDefault());
    return cancel;
  }
  // Project only deliberate horizontal travel. A quick flick can advance a
  // few records, but can't carry a scene past the next detent.
  function release(p,x,span,limit){
    const gain=clamp((Math.abs(p.dx)-6)/(span*.18),0,1);
    const v=off()?0:clamp(-p.v/span,-limit,limit)*gain;
    const target=Math.round(x+v*.105),distance=target-x;
    return [target,v*distance>0?Math.sign(v)*Math.min(Math.abs(v),Math.abs(distance)*14):0];
  }
  function spring(q,target,dt){
    // Closed-form damped spring, in slots/second. Same response at 60 and 120 Hz.
    const dx=q.x-target,decay=Math.exp(-16*dt),c=Math.cos(10*dt),s=Math.sin(10*dt)/10;
    q.x=target+decay*(dx*c+(q.v+16*dx)*s);
    q.v=decay*(q.v*c-(356*dx+16*q.v)*s);
    if(Math.abs(q.v)<.025&&Math.abs(q.x-target)<.002){q.x=target;q.v=0;return false}
    return true;
  }
  function animate(step,settle){
    let raf=0,prev=0;
    function stop(){if(raf)cancelAnimationFrame(raf);raf=prev=0}
    function snap(){stop();settle()}
    stops.add(()=>{if(raf)snap()});
    function frame(t){
      if(still()){snap();return}
      const dt=clamp((t-prev)/1000,0,.1);
      prev=t;raf=0;
      if(step(dt,t))raf=requestAnimationFrame(frame);else prev=0;
    }
    return {run(){
      if(still()){snap();return}
      if(!raf){prev=performance.now();raf=requestAnimationFrame(frame)}
    },stop,snap};
  }
  function slider(q,goal,paint){
    return animate(dt=>{
      const running=spring(q,goal(),dt);
      paint();return running;
    },()=>{q.x=goal();q.v=0;paint()});
  }
  function radio(o){
    const d=$('dialog.musicSheet');
    if(!d||d.querySelector('.to-turntable'))return;
    d.classList.add('to-radio');
    const tracks=$$('.song',d),table=el('section','to-turntable',
      '<div class="to-plinth"><button type="button" class="to-vinyl" aria-label="拨动唱片，左右键选方向，回车换向" aria-keyshortcuts="ArrowLeft ArrowRight Enter">'+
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
    const vinyl=window.CoastRadio.vinyl;
    let at=0,omega=0,direction=1,held=false,auto=null,playing=false,track=-1;
    let turn=null,manual=false;
    const baseline=()=>auto??playing;
    const idleRate=()=>baseline()?direction*vinyl.omega0:0;
    const paint=()=>label.style.transform='rotate('+at+'rad)';
    function steer(on){
      manual=on&&playing&&!still();
      vinyl.drive(manual?omega:null);
    }
    let lastStatus='';
    function status(){
      const text=held?'按住停盘':Math.abs(omega)>.82?(direction<0?'逆时针滑转':'顺时针滑转'):baseline()&&!still()?(direction<0?'逆时针旋转':'顺时针旋转'):'轻点换向 · 拖动拨盘';
      const key=text+'|'+baseline()+'|'+still()+'|'+off();
      if(key===lastStatus)return;
      lastStatus=key;hint.textContent=text;
      motor.setAttribute('aria-pressed',String(baseline()&&!still()));motor.disabled=off();
      motor.title=off()?'已减弱动效':baseline()?'停止唱片自转':'让唱片自转';
    }
    const motion=animate((dt,t)=>{
      if(held||!d.open)return false;
      const dest=idleRate(),k=vinyl.k,fast=Math.abs(omega)>.82;
      if(turn){
        // The owner's timestamp may arrive just after the IPC state update.
        const elapsed=(t-vinyl.startedAt(playing,turn.start))/1000;
        const state=vinyl.rotation(turn.from,dest,elapsed,turn.duration);
        at=mod(turn.angle+state.angle,TAU);
        omega=state.omega;
        if(elapsed>=turn.duration)turn=null;
      }else{
        const decay=Math.exp(-dt*k);
        at=mod(at+dest*dt+(omega-dest)*(1-decay)/k,TAU);
        omega=dest+(omega-dest)*decay;
        if(Math.abs(omega-dest)<.013)omega=dest;
        if(manual)steer(omega!==dest);
      }
      paint();
      if(fast!==(Math.abs(omega)>.82))status();
      return omega!==0||dest!==0;
    },()=>{turn=null;omega=0;steer(false);status()});
    function sync(){
      if(!d.open){motion.stop();return}
      const id=Math.max(0,tracks.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
      if(id!==track){
        track=id;$('.to-stamp i',table).style.backgroundImage=$('i',tracks[id]).style.backgroundImage;
        $('.to-stamp b',table).textContent='BLACK SHORES　/　'+pad(id+1);
        $('strong',studio).textContent=$('b',tracks[id]).textContent;
        d.dataset.track=id;
      }
      const next=host.classList.contains('playing');
      if(playing!==next){
        playing=next;
        steer(false);
        if(!held&&auto===null&&!still()){
          turn={from:omega,angle:at,duration:playing?vinyl.up:vinyl.down,start:performance.now()};
        }
      }
      const tip=playing?'暂停配乐':'播放配乐';
      if(play.title!==tip||!play.dataset.ready){
        play.title=tip;play.setAttribute('aria-label',tip);play.innerHTML=icon(playing?'pause':'play');play.dataset.ready='1';
      }
      d.classList.toggle('to-on-air',playing&&!still());
      status();
      if(!held&&!still()&&(baseline()||omega))motion.run();
    }
    function spin(dir){
      if(held||paused()||!d.open)return;
      direction=dir;
      turn=null;
      if(off()){at=mod(at+direction*pi/6,TAU);paint()}else{omega=direction*5;steer(true);motion.run()}
      status();
    }
    const reverse=()=>spin(-direction);
    function angle(p){
      const x=(p.x-p.rect.left)/p.rect.width-.5,y=(p.y-p.rect.top)/p.rect.height-.5;
      return x*x+y*y<.0025?null:Math.atan2(y,x);
    }
    const cancel=drag(plate,{
      radial:true,
      start(p){p.a=angle(p);p.dir=direction;held=true;turn=null;motion.stop();omega=0;steer(true);status()},
      move(p){
        const a=angle(p);
        if(p.idle)omega=0;
        if(a!==null&&p.a!==null&&p.moved){
          const delta=Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a));
          if(Math.abs(delta)>.0004){
            const v=clamp(delta/p.dt,-15,15);
            const weight=1-Math.exp(-p.dt*52);
            omega=v*omega<0?v:omega+(v-omega)*weight;direction=Math.sign(v);at+=delta;paint();
          }
        }else if(a===null)omega=0;
        p.a=a;
        steer(true);
      },
      end(p,abort){
        held=false;
        if(!abort&&!p.moved&&p.held<246){reverse();return}
        if(abort){direction=p.dir;omega=0}
        omega=off()?0:omega*p.release;
        steer(!abort&&omega!==idleRate());
        if(d.open&&(baseline()||omega)&&!still())motion.run();status();
      }
    });
    plate.onclick=e=>{if(e.detail===0)reverse()};
    plate.onkeydown=e=>{
      if(!plainKey(e))return;
      if(arrow(e)){consume(e);spin(arrow(e))}
      if(e.repeat&&e.key==='Enter')consume(e);
    };
    $('.to-spin',table).onclick=reverse;
    motor.onclick=()=>{if(held||still())return;turn=null;steer(false);auto=!baseline();omega=idleRate();status();if(omega)motion.run();else motion.stop()};
    play.onclick=()=>$('.playToggle',host).click();
    $('.to-next',controls).onclick=()=>$('.skipTrack',host).click();
    $('.to-prev',controls).onclick=()=>tracks[mod(track-1,tracks.length)]?.click();
    window.CoastRadio.mount(d,studio,tracks);
    const observer=new MutationObserver(sync);
    observer.observe(host,{attributes:true,attributeFilter:['class']});
    tracks.forEach(t=>observer.observe(t,{attributes:true,attributeFilter:['aria-pressed']}));
    observer.observe(d,{attributes:true,attributeFilter:['open']});
    d.addEventListener('close',()=>{cancel();motion.stop();turn=null;steer(false);held=false;omega=0;auto=null;d.classList.remove('to-on-air')});
    refresh.add(sync);
  }

  function records(o){
    const launch=el('button','to-library',icon('disc')+'<span>唱片</span>');
    launch.id='toCast';launch.title='展开角色唱片，拖动浏览';launch.setAttribute('aria-haspopup','dialog');
    $('#bank').insertBefore(launch,$('#radio'));
    const d=el('dialog','to-collection',
      '<div class="to-header"><h2>角色唱片</h2><span class="to-number"></span>'+button('close','关闭')+'</div>'+
      '<div class="to-stage"><div class="to-stack" tabindex="0" role="group" aria-label="方向键浏览，回车设为主宠，Esc 关闭" aria-keyshortcuts="ArrowLeft ArrowRight Home End Enter Escape"></div></div>'+
      '<div class="to-selection">'+button('prev','上一位')+'<div aria-live="polite"><strong></strong><small></small></div>'+button('next','下一位')+'</div>'+
      '<div class="to-foot"><span>'+icon('swipe')+'拖动或用方向键浏览 · 回车确认</span><button type="button" class="to-assign"></button></div>');
    d.setAttribute('aria-label','选择主宠');document.body.append(d);
    const stack=$('.to-stack',d),label=$('strong',d),desc=$('small',d),confirm=$('.to-assign',d);
    const q={x:0,v:0};
    let goal=0,selected=-1,chars=[],slots=[],generation=0,anchor='',n=0,sign=1,touching=false;
    let spacing=50;
    function measure(){
      if(!d.open)return;
      spacing=Math.max(50,stack.clientWidth*.151);paint();
    }
    const motion=slider(q,()=>goal,paint);
    function syncConfirm(){
      const current=chars[selected]?.id===anchor;
      const locked=touching||q.x!==goal||selected!==mod(goal,n)||current;
      if(locked&&document.activeElement===confirm)stack.focus({preventScroll:true});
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
      }
      syncConfirm();
      const step=spacing;
      for(let i=0;i<slots.length;i++){
        // Keep overlapping portraits mounted. Only the incoming edge changes its source.
        const index=center+i-Math.floor(slots.length/2),slot=slots[mod(index,slots.length)];
        const j=mod(index,n),v=index-q.x,a=Math.abs(v),near=Math.exp(-a*1.23);
        assign(slot,j);
        slot.classList.toggle('is-front',index===center);
        const x=step*(v*.81+Math.tanh(v)*.39),y=(1-near)*22+Math.min(a*a*1.6,15);
        const tilt=-Math.tanh(v)*51;
        slot.style.transform='translate(-50%,-50%) translate3d('+x+'px,'+y+'px,0) rotateY('+tilt+'deg) rotateZ('+(v*8)+'deg) scale('+(0.628+.372*near)+')';
        slot.style.opacity=String(clamp(1.45-a*.33,0,1));
        slot.style.zIndex=String(600-Math.round(a*100));
        slot.lastElementChild.style.opacity=String(Math.min(.55,.23*a));
        $('.to-sleeve',slot).style.transform='rotate('+(-v*19)+'deg)';
      }
    }
    function go(x,v=0,snap=false){
      if(n<2||!d.open)return;
      sign=Math.sign(x-goal)||sign;goal=x;q.v=v;
      syncConfirm();
      if(snap||q.x===goal)motion.snap();else motion.run();
    }
    function nearest(index){return Math.round(q.x+mod(index-q.x+n/2,n)-n/2)}
    function step(dir){if(!touching&&!paused())go(goal+dir)}
    const cancel=drag(stack,{
      start(p){
        if(n<2)return false;
        stack.focus({preventScroll:true});
        motion.stop();touching=true;p.origin=q.x;p.goal=goal;p.index=p.target.closest('.to-record')?.dataset.idx;
        q.v=0;syncConfirm();
      },
      move(p){
        if(!p.moved)return;
        const x=p.origin-p.dx/spacing;
        q.x=off()?Math.round(x):x-.03*Math.sin(TAU*x);paint();
      },
      end(p,abort){
        touching=false;
        if(abort){go(p.goal);return}
        if(!p.moved&&p.index!=null){
          go(nearest(Number(p.index)));return;
        }
        go(...release(p,q.x,spacing,14));
      }
    });
    let lastWheel=-Infinity;
    stack.addEventListener('wheel',e=>{
      e.preventDefault();
      const now=performance.now(),v=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if(touching||!v||e.ctrlKey||now-lastWheel<110)return;
      lastWheel=now;step(Math.sign(v));
    },{passive:false});
    function open(){
      if(d.open||paused()||!o.isHome())return;
      const snap=o.snapshot();chars=snap?.characters||[];n=chars.length;
      if(!n)return;
      const key=snap.current.character;
      anchor=key;selected=-1;goal=q.x=Math.max(0,chars.findIndex(c=>c.id===key));q.v=0;generation++;
      slots=Array.from({length:Math.min(n,9)},()=>el('div','to-record','<div class="to-sleeve"><div><img alt="" draggable="false"><small></small></div></div><i></i>'));
      stack.replaceChildren(...slots);
      d.showModal();measure();stack.focus({preventScroll:true});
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
      if(paused()||!o.isHome()||touching||confirm.disabled||!d.open||q.x!==goal||selected!==mod(goal,n))return;
      const c=chars[selected];if(!c)return;
      const live=o.snapshot();
      d.close();
      if(live?.characters.some(h=>h.id===c.id)&&live.current.character!==c.id)o.choose(c.id,sign);
    };
    d.onkeydown=e=>{
      if(!plainKey(e))return;
      if(e.key==='Escape'){consume(e);cancel();d.close();return}
      if(arrow(e)){consume(e);step(arrow(e));return}
      if((e.key==='Enter'||e.key===' ')&&(e.target===stack||e.repeat)){
        consume(e);if(!e.repeat)confirm.click();return;
      }
      if(e.key==='Home'||e.key==='End'){
        consume(e);if(touching||paused())return;
        const target=nearest(e.key==='Home'?0:n-1);
        go(target,0,Math.abs(target-q.x)>3);
      }
    };
    d.onclose=()=>{if(d.open)return;generation++;cancel();motion.stop();stack.replaceChildren();chars=slots=[];n=0};
    new ResizeObserver(measure).observe(stack);
    new MutationObserver(()=>{if(d.open&&!o.isHome())d.close()}).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-window-hidden']});
    new MutationObserver(()=>{if(d.open&&!o.isHome())d.close()}).observe($('#tab-home'),{attributes:true,attributeFilter:['class']});
  }

  function sceneCards(o){
    const panel=$('#scenery'),items=[...panel.children],n=items.length;
    if(!n)return;
    const deck=el('section','to-scene',
      '<div class="to-scenic" tabindex="0" role="group" aria-label="方向键预览场景，回车应用，Esc 关闭" aria-keyshortcuts="ArrowLeft ArrowRight Home End Enter Escape">'+
      '<div class="to-flip"><div class="to-sky"></div><div class="to-sky back"></div></div></div>'+
      '<div class="to-pick">'+button('prev','上一景')+'<div aria-live="polite"><strong></strong><span></span></div>'+button('next','下一景')+'<button type="button" class="to-use">应用</button></div>');
    panel.prepend(deck);
    const stage=$('.to-scenic',deck),flipper=$('.to-flip',deck),faces=$$('.to-sky',deck),use=$('.to-use',deck);
    const current=()=>Math.max(0,items.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
    const ringIndex=7;
    items[ringIndex]?.classList.add('is-mobius');
    items.forEach((b,i)=>{ b.title='直接应用 · '+o.scenes[i][1] });
    const caption=$('.to-pick span',deck);
    const q={x:0,v:0};
    let goal=0,shown=-1,request=0,touching=false,loading=false;
    const motion=slider(q,()=>goal,paint);
    function syncUse(){
      const active=shown===current();
      const text=loading?'加载中':active?'使用中':'应用';
      const locked=loading||touching||active||q.x!==goal||shown!==mod(goal,n);
      // Disabling a focused button sends focus outside the host popover.
      if(locked&&document.activeElement===use)stage.focus({preventScroll:true});
      if(use.textContent!==text)use.textContent=text;
      if(use.disabled!==locked)use.disabled=locked;
    }
    function paint(){
      if(panel.hidden)return;
      const left=Math.floor(q.x),near=mod(Math.round(q.x),n);
      const instant=still(),k=instant?0:q.x-left;
      for(let i=0;i<2;i++){
        const id=instant?near:mod(left+i,n),f=faces[i];
        if(f.dataset.id===String(id))continue;
        f.dataset.id=id;
        f.style.backgroundImage=o.sceneURL(id);
        f.classList.toggle('is-mobius',id===ringIndex);
      }
      flipper.style.transform='rotateY('+(-180*k)+'deg)';
      if(near!==shown){
        shown=near;
        $('strong',deck).textContent=o.scenes[near][1];
        const staticField=near===ringIndex&&root.dataset.planet==='off';
        caption.textContent=pad(near+1)+' / '+pad(n)+'　'+(staticField?'粒子已关闭':'← → 预览 · 回车应用');
        caption.title=staticField?'可在外观与互动 → 界面主题中开启粒子':'拖动画面或按方向键浏览，点击下方缩略图可直接应用';
        items.forEach((it,j)=>it.classList.toggle('to-browse',j===near));
      }
      syncUse();
    }
    function go(target,v=0){
      if(touching||panel.hidden)return;
      if(loading){request++;loading=false}
      goal=target;q.v=v;
      if(q.x===goal||Math.abs(q.x-goal)>2)motion.snap();
      else{syncUse();motion.run()}
    }
    function position(){
      if(panel.hidden)return;
      const home=$('#tab-home').getBoundingClientRect();
      const target=$('#landscape').getBoundingClientRect();
      const width=panel.offsetWidth,height=panel.offsetHeight;
      const x=clamp(target.left+(target.width-width)/2,home.left+10,innerWidth-width-10);
      const y=Math.max(10,target.bottom+10);
      const root=panel.offsetParent?.getBoundingClientRect()||{left:0,top:0};
      const s=panel.offsetParent?.scrollLeft||0;
      panel.style.setProperty('--scene-x',Math.round(x-root.left+s)+'px');
      panel.style.setProperty('--scene-y',Math.round(Math.min(y,innerHeight-height-12)-root.top)+'px');
    }
    async function apply(id){
      if(paused()||panel.hidden||touching||!o.isHome()||loading)return;
      if(id===current()){o.close();return}
      const rev=++request;loading=true;goal=id;motion.snap();
      try{
        const image=new Image();image.src=o.sceneFile(id);await image.decode();
        if(rev!==request||panel.hidden||paused()||!o.isHome())return;
        o.commit(id);
      }catch{
        if(rev!==request||panel.hidden||paused()||!o.isHome())return;
        o.toast('场景加载失败，已保留原景',true);
        go(current());
      }finally{if(rev===request){loading=false;paint()}}
    }
    const cancel=drag(stage,{
      start(p){stage.focus({preventScroll:true});motion.stop();touching=true;p.base=q.x;p.goal=goal;q.v=0;request++;loading=false;paint()},
      move(p){
        if(!p.moved)return;
        const x=p.base-p.dx/(p.rect.width*.72);
        q.x=off()?Math.round(x):x-.035*Math.sin(TAU*x);paint();
      },
      end(p,abort){
        touching=false;
        if(abort||!p.moved)go(p.goal);
        else go(...release(p,q.x,p.rect.width*.72,3.4));
      }
    });
    items.forEach((b,i)=>{b.onclick=()=>apply(i)});
    $('.to-prev',deck).onclick=()=>go(goal-1);$('.to-next',deck).onclick=()=>go(goal+1);
    use.onclick=()=>{if(!use.disabled)return apply(shown)};
    panel.addEventListener('keydown',e=>{
      if(!plainKey(e)||panel.hidden)return;
      if(e.key==='Escape'){consume(e);cancel();request++;loading=false;o.close();return}
      if(e.key==='Enter'&&e.repeat){consume(e);return}
      if(!deck.contains(e.target)||paused())return; // The host owns the thumbnail grid.
      if(arrow(e)){consume(e);go(goal+arrow(e));return}
      if(e.key==='Home'||e.key==='End'){consume(e);go(e.key==='Home'?0:n-1);return}
      if(e.target===stage&&(e.key==='Enter'||e.key===' ')){consume(e);if(!e.repeat)use.click()}
    });
    window.addEventListener('resize',position);
    new MutationObserver(()=>{
      request++;loading=false;cancel();motion.stop();
      if(panel.hidden)return;
      shown=-1;goal=q.x=current();q.v=0;
      paint();position();
    }).observe(panel,{attributes:true,attributeFilter:['hidden']});
    stops.add(()=>{
      for(const animation of panel.getAnimations())animation.cancel();
      if(!paused())return;
      request++;loading=false;
      if(!panel.hidden)o.close(false);
    });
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
      const line=$('.to-line',row),handle=$('i',line),ribbon=$('.to-ribbon',line),q={x:.18,v:0};
      let goal=.18;
      function render(){
        const amount=clamp(q.x,.1,1);
        ribbon.style.clipPath='inset(0 '+(100-amount*100)+'% 0 0 round 6px)';
        handle.style.transform='translateX('+((amount-1)*100)+'%)';
        const expanded=q.x>=.68;
        if(row.getAttribute('aria-expanded')!==String(expanded)){
          row.setAttribute('aria-expanded',String(expanded));
          row.classList.toggle('to-unroll',expanded);
        }
      }
      const motion=slider(q,()=>goal,render);
      function set(v,snap=false){
        goal=v;
        if(snap||wrapper.hidden||q.x===goal)motion.snap();else motion.run();
      }
      function toggle(){set(goal>.65?.2:.975)}
      const cancel=drag(row,{
        start(p){motion.stop();p.base=q.x;p.width=Math.max(1,line.clientWidth);p.goal=goal;q.v=0},
        move(p){
          if(!p.moved)return;
          const x=p.base+p.dx/p.width;
          q.x=clamp(x,.16,.975)+.024*Math.tanh((x-clamp(x,.16,.975))*8);render();
        },
        end(p,abort){
          if(abort)set(p.goal);
          else if(!p.moved)toggle();
          else set(q.x+(off()?0:clamp(p.v/p.width,-2,2)*.08)>.56?.975:.2);
        }
      });
      row.onclick=e=>{if(e.detail===0&&!paused())toggle()};
      row.onkeydown=e=>{
        if(!plainKey(e))return;
        if(e.key==='Escape'&&(goal>.65||row.classList.contains('to-held'))){consume(e);cancel();set(.2);return}
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){consume(e);cancel();set(e.key==='ArrowLeft'?.2:.975)}
        if(e.key==='ArrowUp'||e.key==='ArrowDown'){consume(e);rows[mod(i+arrow(e),7)].row.focus()}
        if(e.key==='Enter'&&e.repeat)consume(e);
      };
      rows.push({row,set,cancel,stop:motion.snap});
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
      if(wrapper.hidden||paused())return;
      const d=new Date();d.setHours(24,0,0,120);
      midnight=setTimeout(()=>{fill();schedule()},Math.max(1000,d-Date.now()));
    }
    new MutationObserver(()=>{fill(true);schedule()}).observe(wrapper,{attributes:true,attributeFilter:['hidden']});
    refresh.add(()=>{if(!paused())fill();schedule()});
    fill();schedule();
  }

  function cartridges(){
    let bound,unbind;
    function bind(){
      const root=$('#omni-atlas')?.shadowRoot;
      if(!root||bound===root)return;
      unbind?.();
      bound=root;
      const style=el('style','to-hull');
      style.textContent=[
        '#bookcase .to-grip .caseFace,#bookcase .to-grip .jacket{rotate:var(--to-axis,1 0 0 0deg)}',
        '#bookcase .to-grip :is(.caseFace,.jacket):before{pointer-events:none}',
        '#bookcase .to-glint{position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:7;background:linear-gradient(115deg,transparent calc(var(--glint-x) - 24%),#ffffff30 var(--glint-x),transparent calc(var(--glint-x) + 24%));opacity:var(--glint-alpha,0)}',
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
        if(!active||!free()||still()){purge();return}
        const r=Math.hypot(tilt,roll)||.001;
        active.style.setProperty('--to-axis',(-roll/r)+' '+(tilt/r)+' 0 '+Math.min(10,r)+'deg');
        active.style.setProperty('--glint-x',clamp(50+tilt*6+roll*3,-20,120)+'%');
        active.style.setProperty('--glint-alpha',String(shine));
      }
      root.addEventListener('pointerdown',e=>{
        if(!e.isPrimary||e.button!==0||still())return;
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
          if(!active||!active.isConnected||!free()||now-start>340||still()){purge();return}
          const t=Math.max(0,now-start)/1000,k=Math.cos(t*12)*Math.exp(-t*14);
          apply(release.u*k,release.v*k,Math.max(0,1-t*3.1));
          tail=requestAnimationFrame(settle);
        };
        tail=requestAnimationFrame(settle);
      },true);
      root.addEventListener('pointercancel',purge,true);
      root.addEventListener('lostpointercapture',e=>{if(p?.id===e.pointerId)purge()},true);
      root.addEventListener('keydown',e=>{if(e.key==='Escape')purge()},true);
      const deck=$('#bookcase',root);
      if(deck)new MutationObserver(()=>{if(active&&!free())purge()}).observe(deck,{attributes:true,attributeFilter:['data-transport']});
      stops.add(purge);
      unbind=()=>{purge();stops.delete(purge)};
    }
    bind();
    new MutationObserver(bind).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    document.addEventListener('pointerover',e=>{if(!bound&&e.target?.id==='omni-atlas')bind()},true);
  }
  function install(o){
    sceneCards(o);records(o);radio(o);weekly();cartridges();
    syncMotion();
  }
  return {install};
})();
