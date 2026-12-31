import {dishes,favorite} from './kitchen.cjs';
import {plotAction,bedsPerIsland} from './farm.cjs';
import {islands} from './island-info.js';
import {plantArt} from './produce.js';
import {charmSVG,plate} from '../shore/keepsakes.js';
import css from './supper.css';

// Both shells announce the journal before selecting its page. The Windows
// shell is pinned, so mount the same sheet here without replacing its book API.
window.addEventListener('pet-page', function mountMail() {
  const host=document.getElementById('shore-book'), root=host?.shadowRoot;
  if(!root)return;
  window.removeEventListener('pet-page',mountMail);
  const style=document.createElement('style');
  style.textContent=css;
  root.append(style);
  const media=matchMedia('(prefers-reduced-motion:reduce)');
  const page=root.getElementById('page');
  function syncMailMotion(){
    if(host.dataset.view!=='2'||host.hidden)return;
    if(!media.matches && ![host,document.documentElement].some(el=>el.matches('[data-motion=off],[data-motion=reduced]')))return;
    // The journal's entry cue uses Web Animations even when CSS is still.
    page.querySelector('.v37-book-tiles')?.remove();
    for(const animation of page.getAnimations())animation.cancel();
    for(const animation of root.getElementById('who').getAnimations({subtree:true}))animation.finish();
  }
  const observer=new MutationObserver(syncMailMotion);
  observer.observe(host,{attributeFilter:['data-view','data-motion']});
  observer.observe(document.documentElement,{attributeFilter:['data-motion']});
  media.addEventListener('change',syncMailMotion);
});

const pad=n=>String(n).padStart(2,'0');
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s};

const postmark=`<svg class="postmark" viewBox="0 0 92 52" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <g transform="translate(64 26) rotate(-12)">
    <circle r="23" stroke-width="1.6"/><circle r="20" stroke-dasharray="1 2.2"/>
    <path stroke-width="1.5" d="M-4 6Q-17-2-10-7Q-8-13-4-10Q0-16 4-10Q9-12 10-7Q17-2 4 6Z M0-11V5M-8-7-3 5M8-7 3 5M-11 10q3-2 6 0t6 0t6 0t5 0"/>
  </g>
  <path d="M2 23q6-5 13 0t14 0t14 0M2 28q6-5 13 0t14 0t14 0M2 33q6-5 13 0t14 0t14 0" stroke-width="1.4"/>
</svg>`;
const aroma=`<svg class="aroma" viewBox="0 0 100 78" aria-hidden="true" fill="none" stroke-linecap="round">
  <g class="steam" stroke="#fffef0" stroke-width="3.2">
    <path d="M37 35C45 26 27 22 37 12M51 31C62 18 40 16 52 3M65 34C72 25 59 22 66 15"/>
  </g>
  <g class="spice" fill="#ffd764" stroke="#c67825" stroke-width=".65">
    <path d="M16 22Q17 31 23 31Q17 32 16 40Q15 32 9 31Q15 31 16 22ZM82 8Q83 16 89 17Q83 18 82 25Q81 18 75 17Q81 16 82 8Z"/>
    <circle cx="25" cy="12" r="2"/><circle cx="89" cy="38" r="2.4"/><circle cx="72" cy="6" r="1.7"/>
  </g>
</svg>`;
const coast=`<svg class="gift-coast" viewBox="0 0 144 82" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">
  <circle cx="91" cy="36" r="16" fill="#ffe09a" stroke="none"/>
  <path d="M74 36a17 17 0 1 1 34 0M91 10v4m13-1-2 4m12 4-4 3M78 13l2 4m-13 4 4 3M62 36h58M80 40h21m-16 4h13M27 24q6-1 9 4 1-6 7-7M48 13q4 0 6 3 2-4 5-4"/>
  <path d="M3 60Q31 33 70 52T145 38M1 66Q29 40 70 57T145 45M19 60q20-8 43 0t32 7m0-9q23 1 51-25M42 78Q60 61 90 71t55-15M85 77q35 13 60-12"/>
</svg>`;

// Decide a single next step. Use mature ingredients first, plant missing types
// in parallel and never replace a planted bed or silently spend food.
function nextStep(g,i,site,now){
  const need=dishes[i].need;
  const tasks=[];
  const seq=g.plots.map((_,k)=>(site*bedsPerIsland+k)%g.plots.length);
  const empty=seq.find(k=>!g.plots[k]);
  for(const [j,n] of need.entries()){
    if(n<=g.stock[j])continue;
    let existing=false;
    for(const k of seq){
      const p=g.plots[k];
      if(p?.crop!==j)continue;
      existing=true;
      const op=plotAction(p,now);
      tasks.push({op,k,j,due:(p.watered||0)+g.crops[j].ms});
    }
    if(!existing)tasks.push({op:empty==null?'full':'plant',j,k:empty});
  }
  const weight={harvest:0,water:1,plant:2,grow:3,full:4};
  return tasks.sort((a,b)=>weight[a.op]-weight[b.op]||(a.op==='grow'?a.due-b.due:0))[0];
}

export function kitchen({root,act,selectBed,syncMotion,motionAllowed}){
  const $=id=>root.getElementById(id);
  const style=document.createElement('style');style.textContent=css;root.append(style);
  const open=document.createElement('button');open.id='kitchenOpen';open.type='button';
  open.setAttribute('aria-haspopup','dialog');
  open.setAttribute('aria-controls','supper');
  open.setAttribute('aria-expanded','false');
  open.innerHTML='<span></span><span><strong>伙伴厨房</strong><small></small></span><b aria-hidden="true"></b>';
  $('gardenPet').after(open);
  const dlg=document.createElement('dialog');dlg.id='supper';
  dlg.setAttribute('aria-labelledby','supperTitle');
  dlg.innerHTML='<form method="dialog"><button class="dismiss" aria-label="关闭厨房">×</button></form>'+
    '<header><small>海角晚餐 &nbsp; / &nbsp; SUPPER</small><h2 id="supperTitle">伙伴厨房</h2><b id="collectionCount"></b></header>'+
    '<section class="note"><img alt=""><div><strong></strong><p></p></div>'+postmark+'</section>'+
    '<div id="cookbook" role="group" aria-label="选择料理">'+dishes.map((d,i)=>'<button type="button" data-meal="'+i+'"><span class="platter">'+plate(i)+aroma+'</span><b>'+d.name+'</b><small><span>偏爱</span><span></span></small></button>').join('')+'</div>'+
    '<div id="recipeCosts" role="group" aria-label="食材库存与所需数量"></div><section id="returnGift"><i></i><span><small></small><strong></strong><p></p></span>'+coast+'</section>'+
    '<div class="supperTip" role="status"></div><div class="supperActions"><button type="button" id="seeBeds">看菜地</button><button type="button" id="makeMeal"></button></div>';
  root.append(dlg);
  const note=dlg.querySelector('.note'),cards=[...$('cookbook').children],gift=$('returnGift');
  const action=$('makeMeal'),tip=dlg.querySelector('.supperTip');
  let owner='',index=0,last='',next,role,current,site=0,busy=false,chosen=false,timer;
  function paint(){
    clearTimeout(timer);
    if(!role||!current||document.hidden)return;
    const name=role.name.split(' (')[0],g=current;
    const [fav,letter]=favorite(owner);
    const {wear=-1,made=0}=g.kitchen?.[owner]||{};
    const earned=j=>!!(made&(1<<j));
    const count=dishes.filter((_,i)=>earned(i)).length;
    const d=dishes[index],owned=earned(index);
    const now=Date.now(),task=owned?null:nextStep(g,index,site,now);
    const mealReady=!owned&&!task;
    const active=wear===index;
    const lead=chosen&&!owned?index:wear>=0?wear:fav;
    const suffix=wear>=0&&!(!owned&&chosen)?dishes[wear].power:mealReady?'食材已齐 · '+d.name:
      (chosen?'备料中 · ':'想吃 · ')+dishes[lead].name;
    if(open.dataset.icon!==String(lead)){
      open.firstChild.innerHTML=charmSVG(lead);
      open.dataset.icon=String(lead);
    }
    text(open.querySelector('small'),suffix);
    text(open.querySelector('strong'),wear>=0?'伙伴厨房 · '+dishes[wear].gift:'伙伴厨房');
    open.toggleAttribute('data-ready',mealReady);
    if(!dlg.open)return;
    const key=[owner,wear,made,index,...g.stock].join('.');
    if(key!==last){
      last=key;
      if($('gardenFace').src&&!$('gardenFace').hidden)note.querySelector('img').src=$('gardenFace').src;
      text($('collectionCount'),'回礼 '+count+' / 3');
      dlg.toggleAttribute('data-owned',owned);
      note.classList.toggle('postcard',owned&&index===fav);
      text(note.querySelector('strong'),name+(owned&&index===fav?'的回信':''));
      text(note.querySelector('p'),owned?(fav===index?letter:d.line):
        index===fav?'今天想吃'+d.name+'。做好了，我们一起尝尝吧。':'我们一起尝尝这道'+d.name+'吧。');
      for(const [j,card] of cards.entries()){
        card.setAttribute('aria-pressed',String(index===j));
        const ready=!earned(j)&&dishes[j].need.every((n,k)=>g.stock[k]>=n);
        card.toggleAttribute('data-ready',ready);
        card.dataset.state=wear===j?'worn':earned(j)?'received':'new';
        const [preference,status]=card.querySelector('small').children;
        preference.hidden=fav!==j;
        text(status,wear===j?'佩戴中':earned(j)?'已收到':ready?'可制作':fav===j?'':'待品尝');
      }
      $('recipeCosts').hidden=owned;
      $('recipeCosts').innerHTML=owned?'':d.need.map((n,j)=>n?
        '<span class="'+(g.stock[j]>=n?'enough':'')+'"><svg aria-hidden="true" viewBox="-46 -47 92 87">'+plantArt[j]+'</svg>'+g.crops[j].name+' <b>'+g.stock[j]+' / '+n+'</b></span>':'').join('');
      gift.toggleAttribute('data-worn',active);
      gift.querySelector('i').innerHTML=charmSVG(index);
      text(gift.querySelector('small'),active?'正在佩戴':owned?'已收到的回礼':'首次分享的回礼');
      text(gift.querySelector('strong'),d.gift);
      text(gift.querySelector('p'),d.power);
    }else if(!note.querySelector('img').src&&$('gardenFace').src&&!$('gardenFace').hidden)note.querySelector('img').src=$('gardenFace').src;
    const btn=$('seeBeds');
    let message='',caption='';
    next=null;
    if(owned){
      message=active?'换回这位伙伴时，仍会戴着这件回礼。':'可以随时换戴，不再消耗食材。';
      caption=active?'收起回礼':'佩戴'+d.gift;
      next={op:'wear',slot:owner,crop:active?-1:index};
    }else if(mealReady){
      message='消耗上方食材，分享后自动佩戴回礼。';
      caption='做好并分享';next={op:'serve',slot:owner,crop:index};
    }else{
      const {op,k,j,due}=task;
      if(op==='full'){
        caption='暂无空地';message='各岛都种满了，先收获一块地吧。';
      }else{
        const place=islands[Math.floor(k/bedsPerIsland)].name+' · '+pad(k%bedsPerIsland+1)+' 号地';
        const crop=g.crops[j].name;
        if(op==='grow'){
          const sec=Math.max(1,Math.ceil((due-now)/1000));
          message=place+' · '+crop+'正在生长';
          caption=Math.floor(sec/60)+':'+pad(sec%60)+' 后收获';
          timer=setTimeout(paint,Math.min(1000,Math.max(1,due-now)));
        }else{
          caption=({plant:'播种',water:'浇水',harvest:'收获'})[op]+' · '+crop;
          message=place+(op==='plant'?' · 只种一块空地':'');
          next={op,slot:k,crop:j};
        }
      }
    }
    action.disabled=!next||busy;
    action.toggleAttribute('data-ready',mealReady);
    text(action,caption);
    text(btn,task?'看菜地':'回菜圃');
    text(tip,message);
  }
  const endServing=()=>dlg.removeAttribute('data-serving');
  gift.addEventListener('animationend',e=>{if(e.animationName==='gift-glaze')endServing()});
  cards.forEach((card,i)=>card.onclick=()=>{
    if(busy)return;
    if(index!==i)endServing();
    chosen=true;index=i;paint();
  });
  open.onclick=()=>{
    if(!owner||dlg.open)return;
    const p=current.kitchen?.[owner];
    if(!chosen)index=p?.wear>=0?p.wear:favorite(owner)[0];
    dlg.showModal();open.setAttribute('aria-expanded','true');syncMotion();last='';paint();
  };
  dlg.onclick=e=>{
    if(e.target!==dlg)return;
    const r=dlg.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
  };
  dlg.addEventListener('close',()=>{
    open.setAttribute('aria-expanded',String(dlg.open));
    endServing();syncMotion();paint();
  });
  document.addEventListener('visibilitychange',paint);
  dlg.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();dlg.close()}};
  open.onkeydown=e=>{if(e.key==='Enter')e.stopPropagation()};
  $('seeBeds').onclick=()=>{
    const task=nextStep(current,index,site,Date.now());
    if(task&&task.k!=null&&!((current.kitchen?.[owner]?.made||0)&(1<<index)))selectBed(task.k,task.j);
    dlg.close();
  };
  action.onclick=async()=>{
    if(busy||!next)return;
    const {op,slot,crop}=next,id=owner;
    busy=true;action.disabled=true;chosen=true;
    let problem='';
    try{
      if(typeof slot==='number')selectBed(slot,crop);
      const result=await act(op,slot,crop);
      if(owner!==id)return;
      // The receipt is already painted. Release the controls immediately.
      if(result?.served&&dlg.open&&index===crop&&motionAllowed())dlg.setAttribute('data-serving','');
      if(!result)problem='暂时没能保存，请稍后再试。';
      else if(result.error)problem=result.error;
    }finally{
      busy=false;
      paint();
      if(problem&&owner===id&&dlg.open)text(tip,problem);
    }
  };
  window.addEventListener('pet-page',()=>{if(dlg.open&&window.OmniAtlas?.page!=='garden')dlg.close()});
  $('gardenFace').addEventListener('load',()=>{if(dlg.open)note.querySelector('img').src=$('gardenFace').src});
  return (g,c,i)=>{
    if(!c)return;
    if(c.id!==owner){
      if(dlg.open)dlg.close();
      owner=c.id;chosen=false;last='';
      note.querySelector('img').removeAttribute('src');
      const wear=g.kitchen?.[owner]?.wear;
      index=wear>=0?wear:favorite(owner)[0];
    }
    current=g;role=c;site=i;paint();
  };
}

