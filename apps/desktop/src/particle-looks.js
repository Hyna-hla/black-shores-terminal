'use strict';
(() => {
  const {icon}=window.ShoreHaven;
  const $=id=>document.getElementById(id),html=document.documentElement;
  const planet=()=>window.ShorePlanet;
  const tones=['#ecf2f8','#ffe196','#7ce7ff','#ffb9ce','#b2ffeb','#91ceff','#aebdff','#ffb6de','#ffe4b7'];
  const names=['默认光色','鎏金','冰蓝','粉霞','薄荷','晴空','雾紫','蔷薇','杏桃'];
  const pref='shore-particle-tone',shapePref='shore-particle-shape';
  const looks=$('orbitLooks'),clock=$('astroSvg'),palette=document.createElement('div');
  palette.id='orbitPalette';palette.popover='auto';
  palette.setAttribute('role','group');palette.setAttribute('aria-label','粒子环外观');

  // Keep the diagrams legible without tinting the whole control.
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
        <defs><linearGradient id="orbit-${key}" x2="100%" y2="100%">
          <stop stop-color="currentColor"/><stop offset="1" stop-color="var(--strand)"/>
        </linearGradient></defs>
        <path d="${thread}" class="or-thread"/>
        <path stroke="url(#orbit-${key})" d="${line}"/>
        <path d="${line}" class="or-dust" transform="translate(-.6 -2.1)"/>
        <path class="or-star" transform="translate(${x} ${y})" d="M0-5Q.5-.6 4.5 0Q.5.5 0 5Q-.6.5-4.5 0Q-.6-.6 0-5"/>
        <circle cx="14" cy="29" r="1.45"/><circle cx="27" cy="5" r=".9"/><circle cx="62" cy="28" r=".87"/>
      </svg><span>${name}</span></button>`;
  }
  const reset='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7a6.4 6.4 0 1 1-.2 5M4 3v4h4"/></svg>';
  palette.innerHTML=`<div class="or-p-head">${icon('star')}<strong>粒子环外观</strong>
      <p id="orPNote" role="status" aria-atomic="true"></p>
      <button type="button" aria-label="关闭" class="or-p-close">${icon('close')}</button></div>
    <div class="or-p-shapes" role="group" aria-label="轨道形态">${Object.entries(styles).map(card).join('')}</div>
    <div class="or-p-label">星光色<span id="orToneName"></span><span class="or-index" aria-hidden="true"></span></div>
    <div class="or-tones" role="group" aria-label="粒子光色">${tones.map((c,i)=>
      `<button type="button" data-tone="${i}" style="--tone:${c}" title="${names[i]}" aria-label="${names[i]}">${i===0?reset:''}</button>`).join('')}</div>`;
  document.body.append(palette);
  const shapes=[...palette.querySelectorAll('[data-curve]')],swatches=[...palette.querySelectorAll('[data-tone]')];
  const note=$('orPNote'),label=$('orToneName'),counter=palette.querySelector('.or-index');
  const opened=()=>palette.matches(':popover-open');
  let tone=0,shape=localStorage.getItem(shapePref),openOnTones=false;
  const chosenShape=()=>shapes.find(b=>b.dataset.curve===shape);
  const focusSelection=()=>(openOnTones?swatches[tone]:chosenShape()).focus({preventScroll:true});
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
  function describe(value){
    label.textContent=names[value];
    counter.textContent=String(value+1).padStart(2,'0')+' / '+String(tones.length).padStart(2,'0');
  }
  function mark(row,selected){
    for(const b of row){
      b.setAttribute('aria-pressed',String(b===selected));
      b.tabIndex=b===selected?0:-1;
    }
  }
  function paintPalette(){
    mark(shapes,chosenShape());
    mark(swatches,swatches[tone]);
    describe(tone);
    const state=html.dataset.planet==='off'?'off':clock.matches('[data-clock=paused],[data-clock=active]')?'focus':'ready';
    note.dataset.state=state;
    note.textContent=state==='off'?'粒子已关闭，可在「外观与互动」中开启。':
      state==='focus'?'专注结束后会自动恢复所选外观。':`${styles[shape][0]} · ${names[tone]}`;
  }
  function placePalette(){
    if(!opened())return;
    const hint=looks.parentElement.getBoundingClientRect(),pet=$('petbox').getBoundingClientRect();
    const hero=document.querySelector('#tab-home .hero-l')?.getBoundingClientRect();
    const top=document.querySelector('.app header.top')?.getBoundingClientRect().bottom||0;
    const rail=document.querySelector('.app .rail')?.getBoundingClientRect().right||0;
    const bubble=$('careBubble')?.getBoundingClientRect();
    const w=palette.offsetWidth,h=palette.offsetHeight,gap=8;
    const fit=(v,lo,hi)=>Math.round(Math.max(lo,Math.min(hi,v)));
    const right=innerWidth-gap-w,left=Math.min(right,rail+gap);
    const anchor=hint.left+(hint.width-w)/2;
    // Dock above the trigger when the space below the pet is clear. Short
    // windows have a wider uninterrupted strip above the companion instead.
    const bottom=hint.top-gap-h;
    const start=hero?.bottom>bottom-gap?hero.right+gap:left;
    const below=bottom>=pet.bottom+gap && start<=right && !(bubble?.height && bubble.bottom>bottom-gap);
    const x=fit(anchor,below?start:left,right);
    const y=below?bottom:top+gap;
    palette.style.left=x+'px';
    palette.style.top=fit(y,gap,innerHeight-h-gap)+'px';
  }
  const refresh=new MutationObserver(paintPalette),size=new ResizeObserver(placePalette);
  looks.onpointerdown=e=>e.stopPropagation();
  looks.onkeydown=e=>{
    e.stopPropagation();
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      openOnTones=e.key==='ArrowUp';
      if(!opened())palette.showPopover({source:looks});
      else focusSelection();
    }else if(e.key==='Escape'&&opened()){e.preventDefault();close()}
  };
  looks.popoverTargetElement=palette;
  looks.addEventListener('click',e=>e.stopPropagation());
  palette.addEventListener('beforetoggle',e=>{
    if(e.newState==='open')palette.style.visibility='hidden';
    else{refresh.disconnect();size.disconnect();openOnTones=false}
  });
  palette.addEventListener('toggle',()=>{
    looks.setAttribute('aria-expanded',String(opened()));
    if(!opened())return;
    paintPalette();placePalette();palette.style.removeProperty('visibility');
    refresh.observe(html,{attributes:true,attributeFilter:['data-planet']});
    refresh.observe(clock,{attributes:true,attributeFilter:['data-clock']});
    for(const node of [palette,looks,$('petbox'),$('careBubble'),document.querySelector('#tab-home .hero-l')]){
      if(node)size.observe(node);
    }
    focusSelection();
  });
  function showTone(e){
    const b=e.target.closest('button[data-tone]');
    describe(b?Number(b.dataset.tone):tone);
  }
  const samples=palette.querySelector('.or-tones');
  samples.addEventListener('pointerover',showTone);
  samples.addEventListener('focusin',showTone);
  samples.addEventListener('pointerleave',()=>describe(tone));
  samples.addEventListener('focusout',()=>describe(tone));
  function close(){
    palette.hidePopover();
    looks.focus({preventScroll:true});
  }
  palette.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(e.key==='Enter'&&e.target.matches('button')){
      e.preventDefault();
      if(!e.repeat)e.target.click();
      return;
    }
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
    if(next){
      e.preventDefault();
      for(const b of next.parentElement.children)b.tabIndex=b===next?0:-1;
      next.focus({preventScroll:true});
    }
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
