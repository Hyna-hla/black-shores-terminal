'use strict';

// This live preview has its own rig and pose. Desktop movement, audio and
// changes of owner all go through the existing main-process APIs.
window.createCompanion = function ({api, update, openPage, showToast, getPortrait, runAction}) {
  const $ = id => document.getElementById(id);
  const pet = $('companion'), stage = $('cove'), strip=$('quickCast');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');
  const gesture = createPetGestures(pet), {icon}=window.Shore;
  const scenes = [['shores.png','黑海岸 · 余晖'],['beacon.png','黑海岸 · 星轨'],['mist.webp','氤柔水境'],['rinascita.jpg','黎那汐塔']];
  const sceneURL = idx => 'url("../vendor/scenes/' + scenes[idx][0] + '")';
  let snapshot, active, displayed, chosen, listKey, lineTimer, turn = 0, dir=1;
  let press, clickTimer, holdTimer;
  const atlasUp = () => document.documentElement.classList.contains('atlas-visible');
  const isHome = () => !document.documentElement.classList.contains('journal-open') && $('tab-home').classList.contains('active') && !atlasUp() && !document.hidden;
  const status = $('shoreLine');
  pet.maxFps = 30;
  pet.unbindTracking();
  function say(text) {
    clearTimeout(lineTimer);
    ShoreInk.replace(status,text);
    stage.querySelector('.quiet-line').textContent = text;
    stage.classList.add('saying');
    lineTimer = setTimeout(()=>{ShoreInk.replace(status,book.link.value?.greet || active?.greet || '');if(shell.classList.contains('immersive'))ShoreInk.shatter(stage.querySelector('.quiet-line'));stage.classList.remove('saying');},2700);
  }
  function act(kind, reply) {
    if(!active) return;
    if (kind === 'cheek') gesture.cheek(1);
    else if(kind === 'cuddle') gesture.cuddle();
    else if(kind === 'snack') gesture.snack();
    else gesture.play(kind);
    book.touch(kind);
    api.action('companion',{clip:kind}).catch(()=>showToast('桌宠暂时无法回应',true));
  }
  function choose(id,direction=1){
    dir=direction;
    chosen=id;
    update({character:id}).then(ok=>{if (!ok && chosen===id) chosen=active.id;});
  }
  function step(delta){
    const chars = snapshot?.characters || [];
    if(!chars.length) return;
    const current=chars.findIndex(c=>c.id===(chosen||active.id));
    choose(chars[(current+delta+chars.length)%chars.length].id,delta);
  }
  $('homeTrial').onclick=()=>openPage('trial');
  const coast=window.Shore.install({announce:msg=>showToast(msg,true),react:act,step});
  const book=window.installShoreBook({
    stage,pet,say,go:openPage,error:msg=>showToast(msg,true),
    scene:()=>[1,0,2,3][Number(localStorage.getItem('shore-scene'))||0],
    resolve:id=>snapshot?.characters.find(c=>c.id===id)?.name,
    ready:id=>displayed?.startsWith(id+':'),
    portrait:id=>api.getPortrait(id),
    react:kind=>api.action('companion',{clip:kind}),
    greet:(line,id)=>{if(active?.id===id&&!stage.classList.contains('saying'))ShoreInk.replace(status,line);}
  });
  let slide,ignoreClick=0;
  function clearSlide(){
    slide=null;
    strip.classList.remove('sliding');
    strip.style.transform='';
  }
  strip.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    ignoreClick=0;
    slide={x:e.clientX,id:e.pointerId};
  };
  strip.onpointermove=e=>{
    if(e.pointerId!==slide?.id)return;
    const dx=e.clientX-slide.x;
    if(!slide.drag){
      if(Math.abs(dx)<8)return;
      slide.drag=true;
      strip.classList.add('sliding');
      strip.setPointerCapture(e.pointerId);
    }
    if(!reduce.matches)strip.style.transform='translateX('+44*Math.tanh(dx/55)+'px)';
  };
  strip.onpointerup=e=>{
    if(slide?.id!==e.pointerId)return;
    const dx=e.clientX-slide.x;
    if(slide.drag)ignoreClick=performance.now()+350;
    clearSlide();
    if(Math.abs(dx)>32)step(dx<0?1:-1);
  };
  strip.onpointercancel=clearSlide;
  strip.addEventListener('click',e=>{
    if(e.detail&&performance.now()<ignoreClick){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  function gallery() {
    const chars=snapshot.characters, count=Math.min(chars.length,5);
    const key=JSON.stringify([active.id,chars.map(c=>[c.id,c.packVersion,c.name])]);
    if(key===listKey) return;
    listKey=key;
    const index=chars.findIndex(c=>c.id===active.id);
    const start=Math.max(0, Math.min(chars.length-count,index-2));
    const focused=strip.contains(document.activeElement);
    strip.replaceChildren();
    chars.slice(start,start+count).forEach((c,i)=>{
      const btn=document.createElement('button'), img=new Image();
      const selected=c.id===active.id;
      btn.setAttribute('aria-pressed',String(selected));
      btn.title=selected? c.name+' · 查看档案':'设为主宠 · '+c.name;
      btn.setAttribute('aria-label',btn.title);
      btn.onclick=()=>selected?openPage('model'):choose(c.id,start+i<index?-1:1);
      img.alt=c.name;
      getPortrait(c).then(src=>{if(src && img.isConnected) img.src=src;});
      btn.append(img);
      strip.append(btn);
      if(focused && selected) btn.focus({preventScroll:true});
    });
  }
  async function render(next){
    if (next) snapshot=next;
    const current=snapshot?.current;
    const isVisible=isHome();
    document.querySelector('.app').classList.toggle('obscured',!isVisible);
    pet.setSuspended(!isVisible);
    if (!isVisible || !current) {++turn;clearPress();clearSlide();return;}
    const c=snapshot.characters.find(i=>i.id===current.character);
    if (!c) return;
    active=c;
    pet.setBreathing(current.ambientIdle!==false,c.id);
    $('petIndex').textContent='N° '+String(snapshot.characters.indexOf(c)+1).padStart(2,'0');
    $('petOrigin').textContent=c.gameName;
    gallery();
    const key=c.id+':'+c.packVersion;
    const revision=++turn;
    if(displayed===key) return;
    clearPress();
    clearTimeout(lineTimer);
    stage.classList.remove('saying');
    ShoreInk.replace($('partnerName'),c.name,dir);
    $('partnerName').title=c.name;
    $('partnerName').classList.toggle('compactName',c.name.length>5);
    ShoreInk.replace(status,c.greet,dir);
    coast.identify(c.id,c.nameEn,dir);
    book.identify(c.id,c.name);
    chosen=c.id;
    const model=await api.getModel(c.id).catch(()=>null);
    if (revision!==turn) return;
    if (!model) {showToast('角色预览加载失败',true);return;}
    // Keep a single replaceable registration even with a large custom roster.
    window.BotAvatar.define('coast-live',model);
    if (!displayed) pet.setAttribute('rig','coast-live');
    displayed=key;
    if(!reduce.matches) gesture.nudge(.04);
  }
  function clearPress() {
    clearTimeout(holdTimer);clearTimeout(clickTimer);clickTimer=0;press=null;
    stage.classList.remove('holding');
  }
  stage.onpointermove = e=>{
    if(!reduce.matches) pet.lookAt?.(e.clientX,e.clientY);
    if(press && e.pointerId===press.id && !press.long) {
      const dx=e.clientX-press.last;
      if(Math.abs(dx)>=9){
        const sign=Math.sign(dx);
        if(press.dir && sign!==press.dir)press.turns++;
        press.dir=sign;press.last=e.clientX;
        if(press.turns>=2){press.long=true;clearTimeout(holdTimer);coast.act('cuddle');}
      }
    }
    if(press && Math.hypot(press.x-e.clientX,press.y-e.clientY)>10) {
      clearTimeout(holdTimer);press.moved=true;
    }
  };
  stage.onpointerleave=()=>pet.rest?.();
  stage.onpointerdown=e=>{
    if (e.button!==0 || !e.isPrimary) return;
    stage.setPointerCapture(e.pointerId);
    press={id:e.pointerId,x:e.clientX,last:e.clientX,y:e.clientY,turns:0,dir:0};
    stage.classList.add('holding');
    holdTimer=setTimeout(()=>{if(press){press.long=true;coast.act('cuddle');}},450);
  };
  stage.onpointercancel=clearPress;
  stage.onpointerup=e=>{
    const p=press; clearTimeout(holdTimer);press=null;
    stage.classList.remove('holding');
    if(!p || p.long)return;
    if(p.moved){
      const dx=e.clientX-p.x;
      if(Math.abs(dx)>Math.max(64,stage.clientWidth*.22) && Math.abs(dx)>Math.abs(e.clientY-p.y)*1.5)step(dx<0?1:-1);
      return;
    }
    if(clickTimer){clearTimeout(clickTimer);clickTimer=0;coast.act('wink');}
    else clickTimer=setTimeout(()=>{clickTimer=0;coast.act('cheek');},232);
  };
  stage.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();coast.act('cuddle');}};
  const shell=document.querySelector('.app'), immerse=$('immerse');
  function quiet(on) {
    shell.classList.toggle('immersive',on);
    for(const selector of ['.rail','.introduction','#bank','#landscape','#shore-key']) document.querySelector(selector).inert=on;
    immerse.setAttribute('aria-pressed',String(on));
    immerse.title=on?'退出沉浸模式 (Esc)':'沉浸模式';
    immerse.setAttribute('aria-label',immerse.title);
    expand(false);
    if(on) stage.focus({preventScroll:true});
  }
  immerse.onclick=()=>quiet(!shell.classList.contains('immersive'));
  $('showFile').onclick=()=>openPage('model');
  $('focusPet').onclick=()=>book.open(1);
  const places=$('scenery'), spot=$('spot'), vista=$('vista');
  function expand(on) {
    places.hidden=!on;
    spot.setAttribute('aria-expanded',String(on));
  }
  function scene(i,animate=true){
    if(!scenes[i])i=0;
    const old=window.Shore.captureScene(vista);
    vista.style.backgroundImage=sceneURL(i);
    spot.innerHTML=icon('scene')+'<span>'+scenes[i][1]+'</span>'+icon('down');
    [...places.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    expand(false);
    localStorage.setItem('shore-scene',String(i));
    if(animate && old)window.Shore.flipScene(vista,old);
  }
  scenes.forEach(([,label],i)=>{
    const b=document.createElement('button');
    b.textContent=label;
    b.style.setProperty('--photo',sceneURL(i));
    b.onclick=()=>{scene(i);spot.focus({preventScroll:true});};
    places.append(b);
  });
  spot.onclick=()=>expand(places.hidden);
  scene(Number(localStorage.getItem('shore-scene')),false);
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#landscape'))expand(false);});
  window.addEventListener('keydown',e=>{
    if(!isHome()||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape' && shell.classList.contains('immersive')){e.preventDefault();quiet(false);immerse.focus();return;}
    if(e.key==='Escape' && !places.hidden){e.preventDefault();expand(false);spot.focus();return;}
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||!places.hidden)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
  });
  window.addEventListener('pet-page',()=>render());
  document.addEventListener('visibilitychange',()=>render());
  return {render,player:coast.player,book};
};
