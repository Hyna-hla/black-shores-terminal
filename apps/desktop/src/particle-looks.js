'use strict';
(() => {
  const {icon,lowMotion}=window.ShoreHaven;
  const $=id=>document.getElementById(id),html=document.documentElement;
  const planet=()=>window.ShorePlanet;
  const tones=['#ecf2f8','#ffe196','#7ce7ff','#ffb9ce','#b2ffeb','#91ceff','#aebdff','#ffb6de','#ffe4b7'];
  const names=['默认光色','鎏金','冰蓝','粉霞','薄荷','晴空','雾紫','蔷薇','杏桃'];
  const pref='shore-particle-tone';
  let tone=Number(localStorage.getItem(pref)) || 0;
  function applyTone(value){
    tone=Number.isInteger(value) && tones[value] ? value : 0;
    planet()?.setStarlight?.(tone?[1,3,5].map(n=>parseInt(tones[tone].slice(n,n+2),16)/255):null);
  }
  applyTone(tone);
  // Preserve an existing tint on upgrade, until the user chooses another.
  if(localStorage.getItem(pref)==null)window.ShoreHaven.ready.then(v=>{
    if(v?.selected>=0 && localStorage.getItem(pref)==null){applyTone(v.selected+1);paintPalette()}
  });
  const looks=$('orbitLooks'),palette=document.createElement('div');
  palette.id='orbitPalette';palette.popover='auto';
  palette.setAttribute('role','group');palette.setAttribute('aria-label','粒子环外观');
  const styles={
    mobius:['双环','<path d="M32 20C16-1 3 8 4 20s15 18 28 0S60 8 60 20 48 41 32 20Z"/><path d="M31 23C17 5 9 9 9 19s12 14 21 0S55 7 55 19 47 33 34 17"/>'],
    orbit:['星轨','<path d="M9 8C19-3 65 20 54 32S-1 20 9 8Z"/><path d="M9 32C19 43 65 20 54 8S-1 20 9 32Z"/>'],
    tide:['潮汐','<path d="M32 3Q38 2 41 10Q59 13 47 24Q49 39 32 33Q15 39 17 24Q5 13 23 10Q26 2 32 3Z"/><path d="M32 7Q52 1 45 16Q57 28 40 29Q32 41 24 29Q7 28 19 16Q12 1 32 7Z"/>']
  };
  let shape=localStorage.getItem('shore-particle-shape');
  if(!Object.hasOwn(styles,shape))shape='mobius';
  planet()?.setShape?.(shape);
  palette.innerHTML=`<div class="or-p-head"><strong>粒子环外观</strong><button aria-label="关闭" class="or-p-close">${icon('close')}</button></div>
    <div class="or-p-shapes">${Object.entries(styles).map(([key,[name,picture]])=>`<button data-curve="${key}"><svg viewBox="0 0 64 40" aria-hidden="true">${picture}</svg>${name}</button>`).join('')}</div>
    <div class="or-tones" aria-label="粒子光色">${tones.map((c,i)=>'<button data-tone="'+i+'" style="--tone:'+c+'" title="'+names[i]+'" aria-label="'+names[i]+'">'+(i===0?'↺':'')+'</button>').join('')}</div><p id="orPNote" hidden></p>`;
  document.body.append(palette);
  function paintPalette(){
    for(const button of palette.querySelectorAll('[data-curve]'))button.setAttribute('aria-pressed',String(button.dataset.curve===shape));
    for(const b of palette.querySelectorAll('[data-tone]'))b.setAttribute('aria-pressed',String(Number(b.dataset.tone)===tone));
    const p=$('orPNote');
    p.textContent=html.dataset.planet==='off'?'当前粒子已关闭，可在「外观与互动」中开启。':$('astroSvg').matches('[data-clock=paused],[data-clock=active]')?'专注结束后会自动恢复所选外观。':'';
    p.hidden=!p.textContent;
  }
  function placePalette(){
    if(!palette.matches(':popover-open'))return;
    const rect=looks.getBoundingClientRect(),pet=$('petbox').getBoundingClientRect();
    const left=Math.max(14,Math.min(innerWidth-316,pet.left-palette.offsetWidth-28));
    const top=Math.max(14,Math.min(innerHeight-palette.offsetHeight-14,rect.bottom-palette.offsetHeight));
    palette.style.left=left+'px';palette.style.top=top+'px';
  }
  looks.onpointerdown=e=>e.stopPropagation();
  looks.onkeydown=e=>e.stopPropagation();
  looks.popoverTargetElement=palette;
  palette.addEventListener('toggle',()=>{
    const visible=palette.matches(':popover-open');looks.setAttribute('aria-expanded',String(visible));
    if(!visible)return;
    paintPalette();placePalette();
    if(!lowMotion())palette.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:160,easing:'ease-out'});
    palette.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  });
  looks.addEventListener('click',e=>e.stopPropagation());
  palette.addEventListener('beforetoggle',e=>{if(e.newState==='open')paintPalette()});
  palette.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      const buttons=[...e.target.parentElement.querySelectorAll('button')];
      buttons[(buttons.indexOf(e.target)+(e.key==='ArrowLeft'?buttons.length-1:1))%buttons.length]?.focus();
    }
  });
  palette.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.curve){
      shape=b.dataset.curve;localStorage.setItem('shore-particle-shape',shape);
      planet()?.setShape?.(shape);paintPalette();return;
    }
    if (b.dataset.tone!=null) {
      applyTone(Number(b.dataset.tone));localStorage.setItem(pref,String(tone));paintPalette();return;
    }
    palette.hidePopover();
    looks.focus({preventScroll:true});
  });
  window.addEventListener('resize',placePalette);
  window.addEventListener('pet-page',()=>{if(palette.matches(':popover-open'))palette.hidePopover()});
})();
