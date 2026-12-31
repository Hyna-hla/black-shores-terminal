import {stampTape,tapeDeck} from './cassette.js';
import {islandOf,islands,seq} from './island-info.js';
import {wheelScroll} from './feedback.js';


export function installShelf({root, desktop, settingsAPI, instruments}) {
  const $=id=>root.getElementById(id);
  const row=$('bookcase'),filter=$('collection'),search=$('findRole');
  const nameOf=c=>c.name.split(' (')[0];
  const active=()=>desktop.page==='shelf';
  let choices=[],index=-1,grid=false,signature;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const track=document.createElement('div');
  track.className='books-track';
  row.append(track);
  const stopScroll=wheelScroll(row,false,()=>grid);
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
      if(seeking && c && window.Lettering && root.host?.hasAttribute('desktop')) window.Lettering.name($('bookName'),nameOf(c),30);
    });
  }
  const books=new Map();
  const deck=tapeDeck({root,desktop,row,books,showToast: desktop.showToast});
  const lib=window.ShoreLibrary;
  const tools=lib?.mount({root,islands,islandOf,interrupt:()=>{interrupt();deck.stop()},onChange:show});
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
    if(window.Lettering && root.host?.hasAttribute('desktop') && (!n || ruler.classList.contains('seeking'))){
      const name = $('bookName');
      name.removeAttribute('aria-label');
      name.textContent = label;
    }else if(ruler.classList.contains('seeking'))$('bookName').textContent=label;
    else ShoreInk.replace($('bookName'),label);
    $('collectionID').textContent=n?(grid?'INDEX':'TAPE DECK'):'EMPTY';
    $('deckHint').hidden=!n||grid;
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
      if(pos===-1)continue;
      let offset=pos-index;
      if(offset>n/2)offset-=n;
      if(offset< -n/2)offset+=n;
      book.classList.toggle('main-pet',c.id===current);
      book.setAttribute('aria-pressed',String(offset===0));
      book.style.setProperty('--offset',offset);
      book.style.setProperty('--distance',Math.abs(offset));
      book.style.setProperty('--side',Math.sign(offset));
      book.style.zIndex=offset===0?20:String(12+offset);
      book.querySelector('.edition').textContent=(c.builtin?c.name.match(/\((.*)\)$/)?.[1]:null)||nameOf(c);
      book.querySelector('.caseTitle').textContent=book.querySelector('.edition').textContent;
      const near=grid||Math.abs(offset)<=3;
      book.style.visibility=near?'':'hidden';
      book.inert=!near;
      book.tabIndex=near?0:-1;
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
    if(grid&&selected)books.get(selected.id).scrollIntoView({block:'nearest',behavior:reduced.matches?'auto':'smooth'});
  }
  function cycle(step){
    const c=choices[(index+step+choices.length)%choices.length];
    if(c)desktop.preview(c.id);
  }
  $('readVolume').onclick=deck.inspect;
  $('useVolume').onclick=()=>{if(choices[index])deck.apply(choices[index]);};
  $('bookBack').onclick=()=>cycle(-1);
  $('bookNext').onclick=()=>cycle(1);
  if(!lib) $('gridMode').onclick=e=>{
    cancelGesture();
    stopScroll();
    grid=!grid;
    row.classList.toggle('covers',grid);
    const btn=e.currentTarget;
    btn.setAttribute('aria-pressed',String(grid));
    btn.replaceChildren(instruments.icon(grid?'books':'grid'));
    btn.title=grid?'切换立体带架':'切换封面网格';
    btn.setAttribute('aria-label',btn.title);
    show();
  };
  if(!lib)filter.onchange=search.oninput=show;
  // One moving reflection per selected object. No idle animation loop.
  let reflection;
  row.addEventListener('pointermove',e=>{
    if(grid||swipe||reduced.matches||e.pointerType==='touch')return;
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
  row.addEventListener('pointerleave',()=>{reflection?.style.removeProperty('--beam');reflection=null;});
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
    if(!reduced.matches)track.style.transform='translate3d('+swipe.span*Math.tanh(dx/swipe.span)+'px,0,0)';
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
    if(!active()||e.ctrlKey||e.altKey||e.isComposing||e.composedPath()[0].matches?.('input,select'))return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      cycle(e.key==='ArrowRight'?1:-1);
      if(row.contains(e.composedPath()[0]))books.get(desktop.selected)?.focus({preventScroll:true});
    }
  });
  window.addEventListener('pet-page',()=>{
    if(!active()){interrupt();deck.stop();stopScroll();if(!lib){search.value='';filter.value='all'}}
    else show();
  });
  for(const name of ['pet-snapshot','pet-preview'])window.addEventListener(name,show);
  show();
}
