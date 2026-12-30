'use strict';
// Compact orbit around the live pet. The main process continues to own timer and save state.
window.createDial=function(stage,updateZones,play){
 const box=document.getElementById('quick'),api=window.petAPI;
 let page='home',snap=true,basket=null,clock='idle',dx=0,dy=0,visibleSide=0;
 const home=[
   ['home','主页',()=>api.openSettings('home'),'home'],
   ['chat','对话',()=>api.dialAction('chat'),'chat'],
   ['books','角色库',()=>api.openSettings('roster'),'books'],
   ['more','更多',()=>api.showContextMenu(true),'more'],
   ['garden','菜圃',()=>api.openSettings('garden'),'plant'],
   ['heart','互动',()=>show('interact'),'heart',true]
 ];
 const title=()=>clock==='running'?'暂停':clock==='paused'?'继续':'专注';
 function options(){
   if(page==='home')return home;
   if(page==='basket'&&basket)return [
     ...basket.items.map((v,i)=>['crop-'+i,v.name,()=>api.feedCrop(i),'snack',false,v]),
     ['garden','菜圃',()=>api.openSettings('garden'),'plant'],
     ['back','返回',()=>show('interact'),'back',true],
     ['snack','点心',()=>play('snack'),'snack']
   ];
   return [
     ['snack','投喂',()=>basket?show('basket'):play('snack'),'snack',Boolean(basket)],
     ['orbit',title(),()=>api.dialAction('pomo25'),clock==='running'?'pause':clock==='paused'?'play':'timer'],
     ['audio','海浪',()=>api.dialAction('ambient-waves'),'waves'],
     snap?['dock','靠边',()=>api.dialAction('dock'),'dock']:['cheer','应援',()=>play('cheer'),'star'],
     ['back','返回',()=>show('home'),'back',true],
     ['heart','抱抱',()=>play('cuddle'),'heart']
   ];
 }
 function close(){if(box.hidden)return;box.hidden=true;stage.classList.remove('dial');updateZones()}
 function layout(){
   if(box.hidden)return;
   const side=Math.min(innerWidth,innerHeight)*.96;
   const room=visibleSide||Math.min(innerWidth-Math.abs(dx),innerHeight-Math.abs(dy));
   const scale=Math.min(1,(room-6)/side);
   box.style.translate=(dx*.5)+'px '+(dy*.5)+'px';
   box.style.scale=String(scale);
   stage.style.setProperty('--dial-offset',box.style.translate);
   stage.style.setProperty('--dial-scale',String(scale*.84));
   updateZones();
 }
 function show(dest){
   const fromKeys=box.contains(document.activeElement)&&document.activeElement.matches(':focus-visible');
   page=dest;box.dataset.section=page;box.replaceChildren();
   const ring=document.createElementNS('http://www.w3.org/2000/svg','svg');
   ring.setAttribute('viewBox','0 0 400 400');ring.setAttribute('aria-hidden','true');
   ring.innerHTML='<circle cx="200" cy="200" r="145" class="arc-base"/><circle cx="200" cy="200" r="145" class="arc-line"/><circle cx="200" cy="200" r="155" class="arc-ticks"/>'+
   [0,60,120,180,240,300].map((a,i)=>'<g transform="rotate('+a+' 200 200)"><path class="orb-star" d="M200 45Q201 54 209 55Q201 56 200 65Q199 56 191 55Q199 54 200 45Z"/><circle cx="200" cy="55" r="2.8" fill="#fff"/></g>').join('');
   box.append(ring);
   const items=options();
   const arc=document.createElementNS('http://www.w3.org/2000/svg','path');
   arc.setAttribute('d','M164.92 59.31 A145 145 0 0 1 235.08 59.31');
   arc.setAttribute('class','to-glide');ring.append(arc);
   let angle=0;
   function point(i){
     const dest=360*(i+.5)/items.length;
     angle+=((dest-angle+180)%360+360)%360-180;
     arc.style.transform='rotate('+angle+'deg)';arc.style.opacity='1';
   }
   function reset(){
     const target=box.querySelector('button:enabled:hover,button:enabled:focus-visible');
     if(target)point([...box.querySelectorAll('button')].indexOf(target));else arc.style.opacity='0';
   }
   items.forEach(([id,label,handler,icon,sub,stock],i)=>{
     const a=(i+.5)*2*Math.PI/items.length,btn=document.createElement('button');
     btn.type='button';btn.dataset.command=id;
     btn.style.setProperty('--order',i);
     btn.style.left=(50+Math.sin(a)*37.2)+'%';btn.style.top=(50-Math.cos(a)*38.4)+'%';
     const txt=document.createElement('span');txt.className='label';txt.textContent=label;
     const mark=tideIcon(icon);
     if(stock&&window.plantArt?.[i]){mark.setAttribute('viewBox','-44 -46 88 85');mark.innerHTML=window.plantArt[i]}
     btn.append(mark,txt);
     if(stock||id==='garden'&&basket?.ready){
       const n=stock?stock.count:basket.ready;btn.title=stock?label+' · 剩余 '+n+' 份':'菜圃 · '+n+' 块可收获';
       const badge=document.createElement('b');badge.textContent=n>99?'99+':String(n);btn.append(badge);btn.disabled=!!stock&&!n;
     }
     if(id==='orbit')btn.title=clock==='idle'?'开始 25 分钟专注':title()+'专注';
     if(id==='audio')btn.title='播放或关闭海浪声';
     if(id==='more')btn.title='完整桌宠菜单';
     btn.setAttribute('aria-label',btn.title||label);
     btn.onclick=e=>{e.stopPropagation();if(!sub)close();handler()};
     btn.onpointerenter=()=>{if(!btn.disabled)point(i)};
     btn.onfocus=()=>point(i);btn.onpointerleave=btn.onblur=reset;
     box.append(btn)
   });
   layout();if(fromKeys)box.querySelector('button:enabled')?.focus({preventScroll:true})
 }
 box.onpointerdown=e=>e.stopPropagation();
 box.onclick=e=>{if(e.target===box)close()};
 window.addEventListener('blur',close);
 window.addEventListener('resize',layout);
 window.addEventListener('keydown',e=>{
   if(box.hidden)return;
   if(e.key==='Escape'){e.preventDefault();if(page==='home')close();else show(page==='basket'?'interact':'home');return}
   if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Tab'].includes(e.key))return;
   const list=Array.from(box.querySelectorAll('button:enabled')),i=list.indexOf(document.activeElement);
   const step=e.shiftKey||e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1;
   e.preventDefault();list[i<0?0:(i+step+list.length)%list.length]?.focus({preventScroll:true});
 });
 api.onDial((canSnap,stock,off)=>{
   snap=canSnap;basket=stock;dx=Number(off?.dx)||0;dy=Number(off?.dy)||0;visibleSide=Number(off?.room)||0;clock=off?.clock||'idle';
   box.hidden=false;stage.classList.add('dial');show('home');requestAnimationFrame(layout);
 });
 api.onHud(s=>{if(s.clock&&s.clock!==clock){clock=s.clock;if(!box.hidden&&page==='interact')show(page)}});
 return {get visible(){return !box.hidden},element:box,close};
};
