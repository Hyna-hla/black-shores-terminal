import './ink.js';
import {harmonic} from './harmonic.js';
import {captureScene,flipScene} from './flip.js';
import flipCSS from './flip.css';
import {enamel} from './jewels.js';
import jewelsCSS from './jewels.css';
import {mountPlayer} from './player.js';
import {playEffect} from '../atlas/foley.js';
import {tableau, contact} from './tide.js';
import tideCSS from './tide.css';
import shared from './coast.css';
import desktopCSS from './desktop.css';
import mobileCSS from './mobile.css';

const paths = {
  play:'M8 4.9v14.2l11-7.1Z', pause:'M7 5h3v14H7zM14 5h3v14h-3z', skip:'M5.5 5.5v13L16 12zM18 5.5v13',
  close:'M6 6l12 12M18 6 6 18', volume:'M3 9h4l5-4v14l-5-4H3ZM16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14',
  home:'M2 12h3l7-9 7 9h3M6 10v10h12V10M12 10v6m-3-3h6',
  scene:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 13 5-5 4 4 5-7 4 5M10 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  left:'M14.5 5 8 12l6.5 7',right:'M9.5 5 16 12l-6.5 7', down:'M6 9l6 6 6-6',
  cuddle:'M12 20S2 14 2 8.6A5.2 5.2 0 0 1 12 6.5a5.2 5.2 0 0 1 10 2.1c0 5.4-10 11.4-10 11.4ZM6 8.7c0-1 1-1.7 1.9-1.7',
  cheek:'M10 12V6a1.7 1.7 0 0 1 3.4 0v4l4 .8a4 4 0 0 1 3.2 4.3l-.4 3.1A3.4 3.4 0 0 1 17 21h-5a4 4 0 0 1-3-1.3l-4.2-5a1.8 1.8 0 0 1 2.5-2.5L10 14V9M5 4 3 3m3 5-3 1M8 2 7 1m10 5 2-2',
  snack:'M12 8c-3-3-9-1.1-9 4.2 0 4.7 4.8 9.9 7.4 8.8.9-.4 2.3-.4 3.2 0 2.6 1.1 7.4-4.1 7.4-8.8C21 6.9 15 5 12 8Zm0 0c-.2-3.7 1.2-6 5-6-.6 3.5-1.8 4.8-5 5M7 13q0-2 2-2.5',
  starry:'M10 3c1.5 7 2.2 7.5 8.5 9-6.3 1.5-7 2-8.5 9-1.5-7-2-7.5-8-9 6-1.5 6.5-2 8-9Zm9-1v6m-3-3h6m-2 11v5m-2.5-2.5h5',
  garden:'M12 21v-8Q12 3 22 3q0 10-10 10ZM12 18Q2 17 2 7q9 0 10 9m1-4 4-4M4 21h16',
  map:'M12 2v3m0 14v3M2 12h3m14 0h3M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 16l2-6 6-2-2 6Z',
};
const icon = name => '<svg class="coastIcon '+name+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
export const seal = '<svg class="seal" viewBox="0 0 48 46" aria-hidden="true"><g fill="currentColor"><path d="M24 1c-1 11-3 16-12 20 9 1 11 5 12 16 1-11 3-15 12-16C27 17 25 12 24 1Z"/><path d="M3 5q12 6 15 11L7 13l11 7Q5 21 3 5Zm42 0Q33 11 30 16l11-3-11 7Q43 21 45 5ZM2 21q16 0 18 6 1 7-12 13 7-8 7-12-6 1-13-7Zm44 0q-16 0-18 6-1 7 12 13-7-8-7-12 6 1 13-7Z"/><path d="m24 37 2 4-2 4-2-4Z"/></g></svg>';
const brand = seal+'<span>黑海岸终端<small>BLACK SHORES</small></span>';
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const $ = id => document.getElementById(id);
const verbs = [['cuddle','摸摸头'],['cheek','戳脸'],['snack','投喂'],['starry','星星眼']];
const feedback = {cuddle:'再摸一下，好吗？',cheek:'被你发现啦。',snack:'唔，好吃！',starry:'看，星星落下来了。',wink:'收到你的心意了。'};
function arrival(el,dir) {
  el.getAnimations().filter(a=>a.id==='arrival').forEach(a=>a.cancel());
  if(reduced.matches)return;
  const a=el.animate([{opacity:.38,translate:(dir*13)+'px 5px'},{opacity:1,translate:'0 0'}],
    {duration:295,easing:'cubic-bezier(.16,.75,.22,1)'});
  a.id='arrival';
}
function burst(stage,kind) {
  if(reduced.matches)return;
  stage.querySelectorAll('.starlit').forEach(el=>el.remove());
  for(let i=0;i<5;i++){
    const box=document.createElement('span');
    box.className='starlit';
    box.setAttribute('aria-hidden','true');
    box.innerHTML=icon(i%2===0 && ['cuddle','snack'].includes(kind)?kind:'starry');
    const sign=i%2===0?1:-1;
    box.style.left=(50+sign*(21+i*2))+'%';
    box.style.top=(46-i*6)+'%';
    stage.append(box);
    const x=(15+i*3)*sign;
    const a=box.animate([{opacity:0,transform:'scale(.5)'},{opacity:1,offset:.22},
      {opacity:0,transform:'translate('+x+'px,-55px) rotate('+sign*20+'deg) scale(1.18)'}],
      {duration:720,delay:i*47,easing:'cubic-bezier(.15,.7,.35,1)'});
    a.onfinish=()=>box.remove();
  }
}
const base = new URL('.',document.currentScript.src).href;
function install(options) {
  const desktop=!!window.settingsAPI;
  const css=document.createElement('style');
  enamel(document.documentElement);
  css.textContent=shared+tideCSS+flipCSS+jewelsCSS+(desktop?desktopCSS:mobileCSS);
  document.head.append(css);
  const mark=document.querySelector('.coastBrand');
  mark.innerHTML=brand;
  const player=mountPlayer($('radio'),base,icon,options.announce);
  const stage=$(desktop?'cove':'stage');
  // The ring follows this page's own theme, not the OS one: the desktop home is
  // always dark, the Android home can be light.
  stage.dataset.surface=document.documentElement.dataset.theme==='light'?'light':'dark';
  const art=tableau(stage);
  const accent=harmonic(document.querySelector('.soundSigil'));
  const pet=$(desktop?'companion':'pet');
  const hover=matchMedia('(hover:hover) and (pointer:fine)');
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0) return;
    contact(stage,e.clientX,e.clientY);
  });
  stage.addEventListener('pointermove',e=>{
    if(reduced.matches || !(hover.matches || e.buttons)) return;
    const box=stage.getBoundingClientRect();
    const x=(e.clientX-box.left)/box.width-.5, y=(e.clientY-box.top)/box.height-.5;
    art.drift(Math.round(-18*x),Math.round(-14*y));
  });
  const settle=()=>art.drift(0,0);
  for(const type of ['pointerleave','pointerup','pointercancel'])stage.addEventListener(type,settle);
  stage.addEventListener('tidal-reply',e=>{art.pulse(e.detail);accent();});
  const touch=$('touchKeys');
  for(const [action,label] of verbs){
    const btn=document.createElement('button');
    btn.type='button';
    btn.dataset.gesture=action;
    btn.innerHTML=icon(action)+'<span>'+label+'</span>';
    btn.onclick=()=>act(action);
    touch.append(btn);
  }
  function act(kind) {
    options.react(kind,feedback[kind]);
    accent();
    if(desktop || kind==='starry')art.pulse(kind);
    burst(stage,kind);
  }
  const travel=dir=>{options.step(dir);window.petHaptic?.('tick');};
  for(const [id,dir] of [['priorPet',-1],['nextPet',1]]) {
    const b=$(id);
    b.innerHTML=icon(dir<0?'left':'right');
    b.onclick=()=>travel(dir);
  }
  if(!desktop){
    for(const [name,file] of Object.entries({map:'mist.webp',shelf:'beacon.png',garden:'rinascita.jpg'})) {
      document.documentElement.style.setProperty('--shore-'+name,'url("'+base+'scenes/'+file+'")');
    }
    for(const name of ['map','garden']) $('jump-'+name).firstChild.innerHTML=icon(name);
    $('stageScene').firstElementChild.innerHTML=icon('scene');
    $('stageScene').firstElementChild.className='location';
    const ready=()=>document.querySelector('.shell').classList.toggle('obscured',document.documentElement.classList.contains('atlas-visible'));
    window.addEventListener('pet-page',ready);
    document.addEventListener('visibilitychange',ready);
  }
  let previous;
  function identify(id,name,dir=1){
    if(!desktop) pet.setBreathing(true,id);
    $('petRoman').textContent=name||'Companion';
    if(previous && previous!==id) {
      playEffect('turn');
      arrival(pet,dir);
      art.pulse('turn');
      arrival($('petRoman'),dir);
      accent();
    }
    previous=id;
  }
  return {act,identify,player,art};
}
window.Shore={install,icon,burst,captureScene,flipScene};
