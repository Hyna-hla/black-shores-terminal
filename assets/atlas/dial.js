'use strict';

import {transport, sway} from '../shore/player.js';
import {createInstruments} from './instruments.js';
import {plantArt} from './produce.js';
const instruments = createInstruments(document);
const musicBase = new URL('.', document.currentScript.src).href;
let music, previousRate=0, songState;
window.underlyingGroove = bpm => {
  previousRate=bpm;
  sway(document.getElementById('pet'),songState,bpm);
};
window.petAPI.onMusic((op,value) => {
  music ??= transport(musicBase, info => {
    songState=info;
    sway(document.getElementById('pet'),info,previousRate);
    window.petAPI.reportMusic(info);
  });
  music(op,value);
});
window.duckMusic = () => music?.('duck');
window.stopMusic = () => music?.('stop');
window.plantArt = plantArt;
window.createDial = function createDial(stage, updateZones, play) {
  const api=window.petAPI;
  const dial=document.getElementById('quick');
  const ns='http://www.w3.org/2000/svg';
  const ring=document.createElementNS(ns,'svg');
  ring.setAttribute('viewBox','0 0 400 400');
  ring.setAttribute('aria-hidden','true');
  // 潮汐弧：外弧恒定，内弧自头部向尾部收窄；圆头、尖尾，底部敞开 92°。
  // 扇区宽度不等（.202/.134/.142/.119/.172/.231），按钮落在各自扇区的中线上。
  const SPAN=134, OUTER=174, HEAD=106, TAIL=118;
  const base=deg=>HEAD+(TAIL-HEAD)*(deg+SPAN)/(2*SPAN);
  const taper=deg=>{
    const d=Math.min(deg+SPAN,SPAN-deg);
    if(deg<0)return d>=18?1:Math.sqrt(1-Math.pow(1-d/18,2));
    return d>=22?1:d/22;
  };
  const inner=deg=>OUTER-(OUTER-base(deg))*taper(deg);
  const at=(deg,r)=>{const t=deg*Math.PI/180;return [200+r*Math.sin(t),200-r*Math.cos(t)];};
  const f=n=>n.toFixed(1);
  const shape=(a0,a1,mid)=>{
    const degs=[];
    for(let a=a0;a<a1;a+=3)degs.push(a);
    degs.push(a1);
    const pts=degs.map(a=>at(a-mid,OUTER)).concat(degs.slice().reverse().map(a=>at(a-mid,inner(a))));
    return 'M'+pts.map(p=>f(p[0])+' '+f(p[1])).join('L')+'Z';
  };
  const star=(deg,r,s)=>{
    const [x,y]=at(deg,r),k=s*.16;
    return 'M'+f(x)+' '+f(y-s)+'Q'+f(x+k)+' '+f(y-k)+' '+f(x+s)+' '+f(y)+
      'Q'+f(x+k)+' '+f(y+k)+' '+f(x)+' '+f(y+s)+'Q'+f(x-k)+' '+f(y+k)+' '+f(x-s)+' '+f(y)+
      'Q'+f(x-k)+' '+f(y-k)+' '+f(x)+' '+f(y-s)+'Z';
  };
  const W=[.202,.134,.142,.119,.172,.231];
  const widths=n=>{
    if(n===W.length)return W.slice();
    const out=[];
    for(let i=0;i<n;i++){
      const x=(i+.5)/n*(W.length-1),k=Math.min(W.length-2,Math.floor(x)),t=x-k;
      out.push(W[k]+(W[k+1]-W[k])*t);
    }
    const sum=out.reduce((a,b)=>a+b,0);
    return out.map(v=>v/sum);
  };
  const layout=n=>{
    const w=widths(n),edges=[-SPAN];
    for(let i=0;i<n;i++)edges.push(edges[i]+2*SPAN*w[i]);
    edges[n]=SPAN;
    return {edges,degs:Array.from({length:n},(_,i)=>(edges[i]+edges[i+1])/2)};
  };
  const SCALE=[1.10,1.04,1,.97,.95,.95];
  ring.innerHTML='<defs>'+
    '<linearGradient id="dialTide" x1="0" y1="0" x2="1" y2="0">'+
    '<stop stop-color="#081a2b"/><stop offset=".42" stop-color="#123049"/><stop offset="1" stop-color="#1f5468"/></linearGradient>'+
    '<radialGradient id="dialOver" gradientUnits="userSpaceOnUse" cx="200" cy="200" r="200"><stop offset=".52" stop-color="#28546a"/><stop offset=".8" stop-color="#346980"/><stop offset="1" stop-color="#f5d9a4"/></radialGradient>'+
    '<linearGradient id="dialFoil"><stop stop-color="#a0cbda"/><stop offset=".41" stop-color="#fff0c2"/><stop offset=".78" stop-color="#daa669"/><stop offset="1" stop-color="#fceac0"/></linearGradient></defs>'+
    '<path d="'+shape(-SPAN,SPAN,0)+'" fill="url(#dialTide)"/>'+
    '<path d="'+star(-121,186,7)+star(64,181,4.6)+star(97,184,3.2)+star(122,180,2.2)+'" fill="#ffe5a2"/>';
  const group=document.createElementNS(ns,'g');
  ring.append(group);
  const sectors=[];
  // 弧带由厚到薄 = 由常用到不常用：主页与互动、对话落在厚的一侧，更多落在尖尾。
  const pages=[
    ['home','主页',()=>api.openSettings('home')],
    ['heart','互动',()=>render('interact')],
    ['chat','对话',()=>api.dialAction('chat')],
    ['books','卡带',()=>api.openSettings('shelf')],
    ['garden','菜圃',()=>api.openSettings('garden')],
    ['more','更多',()=>api.showContextMenu(true)],
  ];
  let snap=false, page='home', basket;
  function close(){
    if(dial.hidden)return;
    dial.hidden=true;
    stage.classList.remove('dial');
    updateZones();
  }
  function highlight(i){
    sectors.forEach((s,n)=>s.setAttribute('fill',n===i?'url(#dialOver)':'url(#dialTide)'));
  }
  function build(n){
    const {edges,degs}=layout(n);
    group.replaceChildren();
    sectors.length=0;
    for(let i=0;i<n;i++){
      const mid=(edges[i]+edges[i+1])/2;
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d',shape(edges[i],edges[i+1],mid));
      path.setAttribute('transform','rotate('+f(mid)+' 200 200)');
      path.setAttribute('stroke','url(#dialFoil)');
      path.setAttribute('stroke-width','1.35');
      path.setAttribute('stroke-linejoin','round');
      path.setAttribute('fill','url(#dialTide)');
      group.append(path);
      sectors.push(path);
    }
    return degs;
  }
  function render(next){
    page=next;
    const list=page==='basket'?[
      ...basket.items.map((item,i)=>['crop-'+i,item.name,()=>api.feedCrop(i),item]),
      ['back','返回',()=>render('interact')],
      ['garden','菜圃',()=>api.openSettings('garden')],
      ['snack','小点心',()=>play('snack')],
    ]:page==='interact'?[
      ['snack','投喂',()=>basket?render('basket'):play('snack')],['heart','抱抱',()=>play('cuddle')],
      ['cheer','应援',()=>play('cheer')],['back','返回',()=>render('home')],
      ['moon','小憩',()=>play('doze')],
      snap?['dock','靠边',()=>api.dialAction('dock')]:['star','星星眼',()=>play('starry')],
    ]:pages;
    dial.dataset.section=page;
    dial.replaceChildren(ring);
    const degs=build(list.length);
    highlight(-1);
    list.forEach(([icon,label,action,item],i)=>{
      const btn=document.createElement('button');
      const text=document.createElement('span');
      text.className='label';
      text.textContent=label;
      if(item){
        const svg=document.createElementNS(ns,'svg');
        svg.setAttribute('viewBox','-44 -46 88 85');
        svg.setAttribute('aria-hidden','true');
        svg.innerHTML=plantArt[i];
        btn.append(svg,text);
        btn.title=label+' · 剩余 '+item.count+' 份';
        btn.setAttribute('aria-label',btn.title);
        btn.disabled=!item.count;
      }else btn.append(instruments.icon(icon),text);
      if(item || (icon==='garden' && basket?.ready)){
        const n=item?item.count:basket.ready;
        const badge=document.createElement('b');
        badge.setAttribute('aria-hidden','true');
        badge.textContent=n>99?'99+':n;
        btn.append(badge);
        if(!item){
          btn.title='菜圃 · '+n+' 块可收获';
          btn.setAttribute('aria-label',btn.title);
        }
      }
      btn.dataset.command=icon;
      btn.style.setProperty("--order",i);
      const deg=degs[i],spot=at(deg,(OUTER+inner(deg))/2);
      btn.style.left=(spot[0]/4)+'%';
      btn.style.top=(spot[1]/4)+'%';
      btn.style.setProperty('--scale',list.length===SCALE.length?SCALE[i]:1);
      btn.style.setProperty('--tilt',f(deg*.045)+'deg');
      btn.onfocus=btn.onpointerenter=()=>highlight(btn.disabled?-1:i);
      btn.onpointerleave=()=>highlight(-1);
      sectors[i].onpointerenter=btn.onpointerenter;
      sectors[i].onpointerleave=()=>highlight(-1);
      sectors[i].style.cursor=btn.disabled?'default':'pointer';
      sectors[i].onclick=()=>btn.click();
      btn.onclick=()=>{
        const submenu=icon==='back'||(page==='home'&&icon==='heart')||(page==='interact'&&icon==='snack'&&basket);
        if(!submenu)close();
        action();
      };
      dial.append(btn);
    });
  }
  dial.onpointerdown=e=>e.stopPropagation();
  dial.onclick=e=>{if(e.target===dial)close();};
  window.addEventListener('blur',close);
  window.addEventListener('keydown',e=>{
    if(dial.hidden)return;
    if(e.key==='Escape')return page==='home'?close():render(page==='basket'?'interact':'home');
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const list=[...dial.querySelectorAll('button:enabled')];
    const idx=list.indexOf(document.activeElement);
    const step=['ArrowLeft','ArrowUp'].includes(e.key)?-1:1;
    list[idx<0?0:(idx+step+list.length)%list.length]?.focus();
  });
  api.onDial((edgeSnap,stock)=>{
    snap=edgeSnap;
    basket=stock;
    render('home');
    dial.hidden=false;
    stage.classList.add('dial');
    updateZones();
  });
  return {get visible(){return !dial.hidden;},element:dial,close};
}
