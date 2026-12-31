'use strict';
(() => {
  const {icon,lowMotion}=window.ShoreHaven;
  const $=id=>document.getElementById(id),html=document.documentElement;
  const planet=()=>window.ShorePlanet;
  const tones=['#ecf2f8','#ffe196','#7ce7ff','#ffb9ce','#b2ffeb','#91ceff','#aebdff','#ffb6de','#ffe4b7'];
  const names=['默认光色','鎏金','冰蓝','粉霞','薄荷','晴空','雾紫','蔷薇','杏桃'];
  const pref='shore-particle-tone',shapePref='shore-particle-shape';
  const looks=$('orbitLooks'),clock=$('astroSvg'),palette=document.createElement('div');
  palette.id='orbitPalette';palette.popover='auto';
  palette.setAttribute('role','group');palette.setAttribute('aria-label','粒子环外观');

  // Two strands, a dotted rim and one star per silhouette.
  const styles={
    mobius:['双环','M36 22C21 0 5 6 5 22s16 22 31 0S67 0 67 22 51 44 36 22Z',
      'M36 22C22 5 10 9 9 21s13 17 27 1S62 5 63 21 50 39 36 22Z',55,8],
    orbit:['星轨','M10 9C18-3 71 20 62 35S1 24 10 9Z',
      'M10 35C1 20 54-3 62 9S18 47 10 35Z',55,7],
    tide:['潮汐','M36 3C44 3 43 11 51 12S60 23 53 27 52 41 42 39 32 34 24 38 11 33 15 26 10 16 19 12 29 14 36 3Z',
      'M36 7C46 0 49 10 48 15S62 28 49 30 43 43 33 37 21 35 18 26 11 18 21 15 26 4 36 7Z',51,12]
  };
  function card([key,[name,line,thread,x,y]]){
    return `<button type="button" data-curve="${key}" aria-label="${name}">
      <svg viewBox="0 0 72 44" aria-hidden="true">
        <defs><linearGradient id="orbit-${key}" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop stop-color="var(--strand)"/><stop offset=".48" stop-color="currentColor"/>
          <stop offset=".82" stop-color="var(--strand)"/><stop offset="1" stop-color="currentColor"/>
        </linearGradient></defs>
        <path class="or-halo" d="${line}"/>
        <path d="${thread}" class="or-thread"/>
        <path stroke="url(#orbit-${key})" d="${line}"/>
        <path d="${line}" class="or-dust" transform="translate(-.6 -2.1)"/>
        <path class="or-star" transform="translate(${x} ${y})" d="M0-5Q.5-.6 4.5 0Q.5.5 0 5Q-.6.5-4.5 0Q-.6-.6 0-5"/>
        <circle cx="14" cy="29" r="1.45"/><circle cx="27" cy="5" r=".9"/><circle cx="62" cy="28" r=".87"/>
      </svg><span>${name}</span></button>`;
  }
  const reset='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7a6.4 6.4 0 1 1-.2 5M4 3v4h4"/></svg>';
  palette.innerHTML=`<div class="or-p-head">${icon('star')}<strong>粒子环外观</strong>
      <button type="button" aria-label="关闭" class="or-p-close">${icon('close')}</button></div>
    <div class="or-p-shapes" role="group" aria-label="轨道形态">${Object.entries(styles).map(card).join('')}</div>
    <div class="or-p-label">星光色<span id="orToneName"></span></div>
    <div class="or-tones" role="group" aria-label="粒子光色">${tones.map((c,i)=>
      `<button type="button" data-tone="${i}" style="--tone:${c}" title="${names[i]}" aria-label="${names[i]}">${i===0?reset:''}</button>`).join('')}</div>
    <p id="orPNote" role="status" aria-atomic="true"></p>`;
  document.body.append(palette);
  const shapes=[...palette.querySelectorAll('[data-curve]')],swatches=[...palette.querySelectorAll('[data-tone]')];
  const note=$('orPNote'),label=$('orToneName');
  const opened=()=>palette.matches(':popover-open');
  let tone=0,shape=localStorage.getItem(shapePref);
  if(!Object.hasOwn(styles,shape))shape='mobius';
  planet()?.setShape?.(shape);
  function applyTone(value){
    tone=Number.isInteger(value)&&tones[value]?value:0;
    planet()?.setStarlight?.(tone?[1,3,5].map(n=>parseInt(tones[tone].slice(n,n+2),16)/255):null);
    palette.style.setProperty('--starlight',tones[tone]);
  }
  applyTone(Number(localStorage.getItem(pref)));
  // Preserve an existing tint on upgrade, until the user chooses another.
  if(localStorage.getItem(pref)==null)window.ShoreHaven.ready.then(v=>{
    if(v?.selected>=0 && localStorage.getItem(pref)==null){applyTone(v.selected+1);paintPalette()}
  });
  function paintPalette(){
    for(const b of shapes)b.setAttribute('aria-pressed',String(b.dataset.curve===shape));
    for(const b of swatches)b.setAttribute('aria-pressed',String(Number(b.dataset.tone)===tone));
    label.textContent=names[tone];
    const state=html.dataset.planet==='off'?'off':clock.matches('[data-clock=paused],[data-clock=active]')?'focus':'ready';
    note.dataset.state=state;
    note.textContent=state==='off'?'粒子已关闭，可在「外观与互动」中开启。':
      state==='focus'?'专注结束后会自动恢复所选外观。':`当前外观　${styles[shape][0]} · ${names[tone]}`;
  }
  function placePalette(){
    if(!opened())return;
    const rect=looks.getBoundingClientRect(),pet=$('petbox').getBoundingClientRect();
    const w=palette.offsetWidth,h=palette.offsetHeight,gap=12;
    const fit=(n,max)=>Math.round(Math.max(gap,Math.min(max-gap,n)));
    // Prefer the trigger side. On small screens leave the pet and gesture strip exposed.
    const right=pet.right+gap+w<=innerWidth-gap;
    const above=rect.top-gap-h>=pet.bottom;
    const x=right?pet.right+gap:above?rect.right-w:pet.left-w-gap;
    const y=looks.parentElement.getBoundingClientRect().top-h-gap;
    palette.style.left=fit(x,innerWidth-w)+'px';
    palette.style.top=fit(y,innerHeight-h)+'px';
  }
  const refresh=new MutationObserver(paintPalette),size=new ResizeObserver(placePalette);
  looks.onpointerdown=e=>e.stopPropagation();
  looks.onkeydown=e=>e.stopPropagation();
  looks.popoverTargetElement=palette;
  looks.addEventListener('click',e=>e.stopPropagation());
  palette.addEventListener('beforetoggle',e=>{
    if(e.newState==='open')palette.style.visibility='hidden';
    else{refresh.disconnect();size.disconnect()}
  });
  palette.addEventListener('toggle',()=>{
    looks.setAttribute('aria-expanded',String(opened()));
    if(!opened())return;
    paintPalette();placePalette();palette.style.removeProperty('visibility');
    refresh.observe(html,{attributes:true,attributeFilter:['data-planet']});
    refresh.observe(clock,{attributes:true,attributeFilter:['data-clock']});
    for(const node of [palette,looks,$('petbox')])size.observe(node);
    if(!lowMotion())palette.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:165,easing:'ease-out'});
    palette.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  });
  function showTone(e){
    const b=e.target.closest('button[data-tone]');
    label.textContent=names[b?.dataset.tone??tone];
  }
  const samples=palette.querySelector('.or-tones');
  samples.addEventListener('pointerover',showTone);
  samples.addEventListener('focusin',showTone);
  samples.addEventListener('pointerleave',()=>{label.textContent=names[tone]});
  samples.addEventListener('focusout',()=>{label.textContent=names[tone]});
  function close(){
    palette.hidePopover();
    looks.focus({preventScroll:true});
  }
  palette.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();close();return}
    const row=shapes.includes(e.target)?shapes:swatches;
    const index=row.indexOf(e.target);
    if(index<0)return;
    let next;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      const other=row===shapes?swatches:shapes;
      next=other.find(b=>b.getAttribute('aria-pressed')==='true');
    }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      next=row[(index+row.length+(e.key==='ArrowLeft'?-1:1))%row.length];
    }else if(e.key==='Home')next=row[0];
    else if(e.key==='End')next=row.at(-1);
    if(next){e.preventDefault();next.focus()}
  });
  palette.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.curve){
      shape=b.dataset.curve;localStorage.setItem(shapePref,shape);
      planet()?.setShape?.(shape);
    }else if(b.dataset.tone!=null){
      applyTone(Number(b.dataset.tone));localStorage.setItem(pref,String(tone));
    }else return close();
    paintPalette();
  });
  window.addEventListener('resize',placePalette);
  window.addEventListener('pet-page',()=>{if(opened())palette.hidePopover()});
})();
