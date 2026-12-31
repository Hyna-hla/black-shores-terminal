import {stampTape,tapeDeck} from './cassette.js';
import {islandOf,islands,seq} from './island-info.js';
import {wheelScroll} from './feedback.js';
import {bindEffects} from './foley.js';
import shelfCSS from './shelf.css';
import cassetteCSS from './cassette.css';
import machineCSS from './machine.css';

export function installShelf({root, desktop, settingsAPI, instruments}) {
  const $=id=>root.getElementById(id);
  const shelf=$('tab-shelf'),row=$('bookcase'),filter=$('collection'),search=$('findRole'),view=$('gridMode');
  const nameOf=c=>c.name.split(' (')[0];
  const active=()=>desktop.page==='shelf';
  let choices=[],index=-1,grid=false,signature,reflection;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const hover=matchMedia('(hover:hover) and (pointer:fine)');
  const motion=()=>!reduced.matches&&!root.host.matches('[data-motion="off"],[data-motion="reduced"]')&&
    !document.documentElement.matches('[data-motion="off"],[data-motion="reduced"]');
  const track=document.createElement('div');
  track.className='books-track';
  row.append(track);
  const stopScroll=wheelScroll(row,false,()=>grid&&motion());
  const seek=$('bookSeek'),ruler=$('indexTrack');
  seek.oninput=()=>{
    const c=choices[Number(seek.value)-1];
    if(c&&c.id!==desktop.selected)desktop.preview(c.id);
  };
  seek.onpointerdown=()=>ruler.classList.add('seeking');
  for(const type of ['pointerup','pointercancel','lostpointercapture','blur']){
    seek.addEventListener(type,()=>{
      const seeking = ruler.classList.contains('seeking');
      ruler.classList.remove('seeking');
      const c = choices[Number(seek.value)-1];
      if(seeking && c && motion() && window.Lettering && root.host?.hasAttribute('desktop')) window.Lettering.name($('bookName'),nameOf(c),30);
    });
  }
  const books=new Map();
  const deck=tapeDeck({root,desktop,row,books,motion,showToast: desktop.showToast});
  const lib=window.ShoreLibrary;
  const tools=lib?.mount({root,islands,islandOf,interrupt:()=>{interrupt();deck.stop()},onChange:show});
  // stageCompanions binds this installer into the pinned Windows shell.
  // The shared Android entry already includes these three stylesheets.
  if(window.ShoreLife?.installShelf===installShelf){
    const style=document.createElement('style');
    style.textContent='@scope (.main) to (.tab:not(#tab-shelf)) {\n'+[shelfCSS,cassetteCSS,machineCSS].join('\n')+'\n}';
    root.append(style);
    // The pinned shell owns the real checkbox. Bind our separate effects
    // bundle once on first enable, without installing a second toggle handler.
    const audio=document.getElementById('uiSounds');
    if(audio){
      const enable=()=>{
        const mirror=document.createElement('input');
        mirror.type='checkbox';
        bindEffects(mirror,true,()=>audio.checked&&active());
      };
      if(audio.checked)enable();
      else audio.addEventListener('change',enable,{once:true});
    }
  }
  // The shared gallery puts its favourite button in the original view slot.
  if(!view.isConnected)root.querySelector('.shelf-tools').append(view);
  view.setAttribute('aria-controls','bookcase');
  row.setAttribute('aria-describedby','deckHint');
  const shelfLabel=row.getAttribute('aria-label');
  function syncMotion(){
    const still=!motion();
    if(still===shelf.hasAttribute('data-still'))return;
    shelf.toggleAttribute('data-still',still);
    if(still){
      stopScroll();
      clearReflection();
      track.style.transform='';
      // A native smooth scroll and the host's WAAPI lettering outlive CSS transitions.
      if(grid)row.scrollTo({top:row.scrollTop,behavior:'instant'});
      for(const title of shelf.querySelectorAll('.ql-title,.ql-name')){
        for(const animation of title.getAnimations({subtree:true})){
          if(animation.effect.getComputedTiming().endTime<Infinity)animation.finish();
        }
      }
    }
    deck.syncMotion();
  }
  // The Windows bundle scopes these sheets to .main. Mirror the host's material
  // preferences inside that boundary, including WebView's document-only theme.
  function syncPreferences(){
    const host=root.host.dataset,html=document.documentElement.dataset;
    shelf.dataset.theme=host.theme||html.theme||'qinglan';
    shelf.dataset.tone=host.tone||html.tone||'soft';
    syncMotion();
  }
  const preferenceObserver=new MutationObserver(syncPreferences);
  for(const el of [root.host,document.documentElement]){
    preferenceObserver.observe(el,{attributes:true,attributeFilter:['data-theme','data-tone','data-motion']});
  }
  reduced.addEventListener('change',syncMotion);
  window.addEventListener('v37-prefs',syncPreferences);
  syncPreferences();
  function makeBook(c,i){
    const btn=document.createElement('button');
    btn.className='volume';
    btn.dataset.id=c.id;
    stampTape(btn,c,i,nameOf(c));
    btn.title=c.name;
    btn.setAttribute('aria-label',nameOf(c));
    const setPortrait=src=>{if(src)for(const photo of btn.querySelectorAll('img'))photo.src=src;};
    const thumb=$('roster').children[i]?.querySelector('img');
    if(thumb?.src)setPortrait(thumb.src);
    else settingsAPI.getPortrait(c.id).then(setPortrait);
    btn.style.setProperty('--landscape','url("'+desktop.scenes+islands[islandOf(c.id)].scene+'")');
    btn.onclick=()=>{
      if(c.id===desktop.selected)grid?deck.inspect():deck.toggle();
      else desktop.preview(c.id);
    };
    track.append(btn);
    books.set(c.id,btn);
  }
  function show(){
    if(!active()||!desktop.snapshot)return;
    const list=desktop.snapshot.characters;
    const key=JSON.stringify(list.map(c=>[c.id,c.name,c.packVersion]));
    if(signature!==key){
      signature=key;
      books.clear();track.replaceChildren();
      list.forEach(makeBook);
    }
    tools?.options(list);
    const query=search.value.trim().toLowerCase();
    choices=lib?list.filter(c=>lib.filter(c)&&lib.matches({...c,name:nameOf(c)})):list.filter(c=>(filter.value==='all'||(filter.value==='custom'?!c.builtin:islandOf(c.id)===+filter.value))&&c.name.toLowerCase().includes(query));
    if(lib?.pending){
      const id=lib.pending;
      lib.pending='';
      if(id!==desktop.selected&&choices.some(c=>c.id===id)){desktop.preview(id);return}
    }
    index=choices.findIndex(c=>c.id===desktop.selected);
    if(index<0&&choices.length){desktop.preview(choices[0].id);return;}
    const n=choices.length;
    const current=desktop.snapshot.current.character;
    const selected=choices[index];
    const isMain=selected?.id===current;
    $('volumes').textContent=n+' 盘';
    $('bookPosition').textContent=n?seq(index)+' / '+seq(n-1):'00 / 00';
    $('bookPosition').setAttribute('aria-label',n?'第 '+(index+1)+' 盘，共 '+n+' 盘':'没有卡带');
    ruler.hidden=n<2||grid;
    if(n>1&&!grid){
      seek.max=n;
      seek.value=index+1;
      seek.setAttribute('aria-valuetext',(index+1)+' / '+n+'，'+nameOf(selected));
      const ratio=index/(n-1);
      const wrapped=n>2&&Math.abs(Number(seek.dataset.last)-index)===n-1;
      ruler.classList.toggle('wrap',wrapped);
      seek.dataset.last=index;
      ruler.style.setProperty('--tick',100/(n-1)+'%');
      $('bookFill').style.transform='scaleX('+ratio+')';
      $('bookMarker').style.transform='translateX('+ratio*100+'%)';
    }
    const label=n?nameOf(selected):'没有找到角色';
    const name=$('bookName');
    name.title=label;
    if(n&&motion()&&!ruler.classList.contains('seeking')&&window.Lettering&&root.host.hasAttribute('desktop')){
      window.Lettering.name(name,label,30);
    }else{
      name.removeAttribute('aria-label');
      name.textContent=label;
    }
    $('collectionID').textContent=n?(grid?'INDEX':'TAPE DECK'):'EMPTY';
    $('deckHint').hidden=!n;
    $('bookLocation').textContent=n?[islands[islandOf(selected.id)].name,selected.builtin?'内置角色':'自定义角色',isMain?'桌面主宠':'预览中'].join('　·　'):'试试其他关键词或驻岛';
    $('bookBack').disabled=$('bookNext').disabled=n<2;
    $('readVolume').disabled=$('useVolume').disabled=!n;
    $('useVolume').replaceChildren(instruments.icon(isMain?'smile':'swap'),isMain?'打个招呼':'设为主宠');
    tools?.focus(selected);
    const wrapped=[];
    for(const c of list){
      const book=books.get(c.id);
      const pos=choices.indexOf(c);
      book.hidden=pos===-1;
      if(pos===-1){
        book.setAttribute('aria-pressed','false');
        book.inert=true;
        book.tabIndex=-1;
        continue;
      }
      let offset=pos-index;
      if(offset>n/2)offset-=n;
      if(offset< -n/2)offset+=n;
      book.classList.toggle('main-pet',c.id===current);
      book.setAttribute('aria-pressed',String(offset===0));
      book.style.setProperty('--offset',offset);
      book.style.setProperty('--distance',Math.abs(offset));
      book.style.setProperty('--side',Math.sign(offset));
      book.style.zIndex=offset===0?20:String(12+offset);
      const near=grid||Math.abs(offset)<=3;
      book.style.visibility=near?'':'hidden';
      book.inert=!near;
      book.tabIndex=offset===0?0:-1;
      if(!grid&&near&&Math.abs(Number(book.dataset.was)-offset)>Math.max(1,n/2)){
        book.style.transition='none';
        wrapped.push(book);
      }
      book.dataset.was=offset;
    }
    // Commit all wrapped volumes in a single layout pass, off the visible ends.
    if(wrapped.length){
      void row.offsetWidth;
      for(const book of wrapped)book.style.removeProperty('transition');
    }
    deck.select(books.get(selected?.id),grid,ruler.classList.contains('seeking'));
    if(grid&&selected)books.get(selected.id).scrollIntoView({block:'nearest',behavior:motion()?'smooth':'instant'});
  }
  function cycle(step){
    const c=choices[(index+step+choices.length)%choices.length];
    if(c)desktop.preview(c.id);
  }
  $('readVolume').onclick=deck.inspect;
  $('useVolume').onclick=()=>{if(choices[index])deck.apply(choices[index]);};
  $('bookBack').onclick=()=>cycle(-1);
  $('bookNext').onclick=()=>cycle(1);
  view.onclick=e=>{
    interrupt();
    stopScroll();
    grid=!grid;
    row.classList.toggle('covers',grid);
    row.setAttribute('aria-label',grid?'卡带封面，方向键选择，回车查看档案':shelfLabel);
    const btn=e.currentTarget;
    btn.setAttribute('aria-pressed',String(grid));
    btn.replaceChildren(instruments.icon(grid?'books':'grid'));
    btn.title=grid?'切换立体带架':'切换封面网格';
    btn.setAttribute('aria-label',btn.title);
    show();
  };
  if(!lib)filter.onchange=search.oninput=show;
  search.addEventListener('keydown',e=>{
    if(e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey||!['ArrowDown','Enter'].includes(e.key))return;
    const target=books.get(choices[index]?.id)||root.querySelector('.deck-clear:not([hidden])');
    if(target){e.preventDefault();target.focus({preventScroll:true});}
  });
  // One moving reflection per selected object. No idle animation loop.
  function clearReflection(){
    reflection?.style.removeProperty('--beam');
    reflection=null;
  }
  row.addEventListener('pointermove',e=>{
    if(grid||swipe||!motion()||e.pointerType==='touch'||!hover.matches)return;
    const target=e.target.closest('.volume[aria-pressed=true]');
    const plane=target?.querySelector(target.matches('.handling')?'.jacket':'.caseFace');
    if(reflection!==plane){
      reflection?.style.removeProperty('--beam');
      reflection=plane;
    }
    if(!plane)return;
    const rect=plane.getBoundingClientRect();
    plane.style.setProperty('--beam',Math.round(100*(e.clientX-rect.left)/rect.width)+'%');
  });
  row.addEventListener('pointerleave',clearReflection);
  let swipe,wheelSum=0,lastWheel=-Infinity,clickUntil=0;
  function cancelGesture(){
    if(swipe?.lift)deck.release(false);
    swipe=null;
    wheelSum=0;
    track.classList.remove('drag');
    track.style.transform='';
  }
  row.addEventListener('pointerdown',e=>{
    if(grid||!e.isPrimary||e.button!==0||!choices.length||swipe)return;
    clickUntil=0;
    const owner=e.target.closest('.volume');
    if(owner&&e.isTrusted)owner.setPointerCapture(e.pointerId);
    swipe={center:!!e.target.closest('.volume[aria-pressed=true]'),x:e.clientX,y:e.clientY,id:e.pointerId,span:Math.min(row.clientWidth*.22,165),time:e.timeStamp};
  });
  row.addEventListener('pointermove',e=>{
    if(!swipe||e.pointerId!==swipe.id)return;
    const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
    if(!swipe.drag){
      if(Math.hypot(dx,dy)<6)return;
      const horizontal=Math.abs(dx)>Math.abs(dy)*1.38;
      // Mouse drags on the selected case belong to the mechanism. On a phone
      // keep a horizontal swipe on a closed case available for browsing.
      const manipulate=swipe.center&&(e.pointerType!=='touch'||!horizontal||row.classList.contains('unboxed'));
      if(!manipulate&&(!horizontal||choices.length<2))return;
      swipe.lift=manipulate;
      swipe.drag=true;
      if(e.isTrusted&&!row.hasPointerCapture(e.pointerId))row.setPointerCapture(e.pointerId);
      if(manipulate)swipe.accepted=deck.grab(swipe);
      else track.classList.add('drag');
    }
    if(swipe.lift){
      if(swipe.accepted)deck.drag(e.clientX,e.clientY);
      return;
    }
    if(motion())track.style.transform='translate3d('+swipe.span*Math.tanh(dx/swipe.span)+'px,0,0)';
  });
  row.addEventListener('pointerup',e=>{
    if(!swipe||e.pointerId!==swipe.id)return;
    if(swipe.lift){
      if(swipe.accepted){
        deck.drag(e.clientX,e.clientY);
        deck.release(true);
      }
      swipe=null;clickUntil=performance.now()+320;return;
    }
    const {x,y,span,time,drag}=swipe;
    const dx=e.clientX-x,dy=e.clientY-y;
    const flick=Math.abs(dx)/Math.max(e.timeStamp-time,1)>.38;
    cancelGesture();
    if(drag)clickUntil=performance.now()+300;
    if(Math.abs(dx)<(flick?15:Math.min(46,span*.34))||Math.abs(dx)<Math.abs(dy)*1.2)return;
    clickUntil=performance.now()+300;
    cycle(-Math.sign(dx));
  });
  row.addEventListener('click',e=>{
    if(e.detail&&performance.now()<clickUntil){e.stopImmediatePropagation();e.preventDefault();}
  },true);
  for(const type of ['pointercancel','lostpointercapture'])row.addEventListener(type,e=>{
    // Touch implicitly captures the cover. Its loss bubbles when the shelf takes over.
    if(e.type==='lostpointercapture'&&e.target!==row)return;
    if(e.pointerId===swipe?.id){
      if(swipe.lift&&e.type==='pointercancel')deck.abort();
      cancelGesture();
    }
  });
  function interrupt(){
    clearReflection();
    if(swipe)clickUntil=performance.now()+340;
    const id=swipe?.id;
    cancelGesture();
    if(id!=null&&row.hasPointerCapture(id))row.releasePointerCapture(id);
  }
  window.addEventListener('blur',interrupt);
  window.addEventListener('keydown',e=>{
    if(!active()||e.key!=='Escape'||e.isComposing||e.composedPath()[0]===search&&search.value)return;
    if(deck.abort()||swipe){
      interrupt();e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  row.onwheel=e=>{
    if(grid||swipe||e.ctrlKey||e.metaKey||choices.length<2)return;
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(!delta)return;
    e.preventDefault();
    const now=performance.now();
    if(now-lastWheel>160||wheelSum*delta<0)wheelSum=0;
    lastWheel=now;
    // One mouse detent is one book. Accumulate small trackpad deltas, never queue a tail.
    const pixels=e.deltaMode?Math.sign(delta)*96:delta;
    wheelSum+=pixels;
    if(Math.abs(wheelSum)>=80){
      wheelSum=Math.abs(pixels)>=80?0:wheelSum%80;
      cycle(Math.sign(delta));
    }
  };
  window.addEventListener('keydown',e=>{
    const target=e.composedPath()[0];
    if(!active()||!choices.length||swipe||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||
       target.matches?.('input,select,textarea,[contenteditable]')||root.querySelector('dialog[open]')||
       (target!==document.body&&target!==root.host&&!target.closest?.('#tab-shelf,.nav-item[data-tab="shelf"]')))return;
    const onTape=row.contains(target);
    let step;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft')step=e.key==='ArrowRight'?1:-1;
    else if(onTape&&(e.key==='Home'||e.key==='End'))step=(e.key==='Home'?0:choices.length-1)-index;
    else if(onTape&&grid&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
      const columns=getComputedStyle(row).gridTemplateColumns.split(' ').length;
      const next=e.key==='ArrowUp'?Math.max(0,index-columns):Math.min(choices.length-1,index+columns);
      step=next-index;
    }else return;
    e.preventDefault();
    if(step)cycle(step);
    if(onTape)books.get(desktop.selected)?.focus({preventScroll:true});
  });
  window.addEventListener('pet-page',()=>{
    if(!active()){interrupt();deck.stop();stopScroll();if(!lib){search.value='';filter.value='all'}}
    else show();
  });
  for(const name of ['pet-snapshot','pet-preview'])window.addEventListener(name,show);
  show();
}
