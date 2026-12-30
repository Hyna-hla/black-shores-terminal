import {dishes,favorite} from './kitchen.cjs';
import {plotAction,bedsPerIsland} from './farm.cjs';
import {islands} from './islands.js';
import {plantArt} from './produce.js';
import {charmSVG,plate} from '../shore/keepsakes.js';
import css from './supper.css';

const pad=n=>String(n).padStart(2,'0');
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s};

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

export function kitchen({root,act,selectBed}){
  const $=id=>root.getElementById(id);
  const style=document.createElement('style');style.textContent=css;root.append(style);
  const open=document.createElement('button');open.id='kitchenOpen';open.type='button';
  open.setAttribute('aria-haspopup','dialog');
  open.innerHTML='<span></span><span><strong>伙伴厨房</strong><small></small></span><b>›</b>';
  $('gardenPet').after(open);
  const dlg=document.createElement('dialog');dlg.id='supper';
  dlg.setAttribute('aria-labelledby','supperTitle');
  dlg.innerHTML='<form method="dialog"><button class="dismiss" aria-label="关闭厨房">×</button></form>'+
    '<header><small>BLACK SHORES &nbsp; / &nbsp; KITCHEN</small><h2 id="supperTitle">伙伴厨房</h2><b id="collectionCount"></b></header>'+
    '<section class="note"><img alt=""><div><strong></strong><p></p></div></section>'+
    '<div id="cookbook" role="group" aria-label="选择料理">'+dishes.map((d,i)=>'<button type="button" data-meal="'+i+'">'+plate(i)+'<b>'+d.name+'</b><small></small></button>').join('')+'</div>'+
    '<div id="recipeCosts"></div><section id="returnGift"><i></i><span><small></small><strong></strong><p></p></span></section>'+
    '<div class="supperTip" role="status"></div><div class="supperActions"><button type="button" id="seeBeds">看菜地</button><button type="button" id="makeMeal"></button></div>';
  root.append(dlg);
  const note=dlg.querySelector('.note'),cards=[...$('cookbook').children],gift=$('returnGift');
  const action=$('makeMeal'),tip=dlg.querySelector('.supperTip');
  let owner='',index=0,last='',next,role,current,site=0,busy=false,chosen=false,timer;
  function paint(){
    clearTimeout(timer);
    if(!role||!current)return;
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
    const suffix=wear>=0&&!(!owned&&chosen)?dishes[wear].power:mealReady?'食材齐了，去做'+d.name:
      (chosen?'备料中 · ':'想吃 · ')+dishes[lead].name;
    if(open.dataset.icon!==String(lead)){
      open.firstChild.innerHTML=charmSVG(lead);
      open.dataset.icon=String(lead);
    }
    text(open.querySelector('small'),suffix);
    text(open.querySelector('strong'),wear>=0?'伙伴厨房 · '+dishes[wear].gift:'伙伴厨房');
    if(!dlg.open)return;
    const key=[owner,wear,made,index,...g.stock].join('.');
    if(key!==last){
      last=key;
      if($('gardenFace').src&&!$('gardenFace').hidden)note.querySelector('img').src=$('gardenFace').src;
      text($('collectionCount'),'回礼 '+count+' / 3');
      text(note.querySelector('strong'),name+(owned&&index===fav?'的回信':''));
      text(note.querySelector('p'),owned?(fav===index?letter:d.line):
        index===fav?'今天想吃'+d.name+'。做好了，我们一起尝尝吧。':'我们一起尝尝这道'+d.name+'吧。');
      for(const [j,card] of cards.entries()){
        card.setAttribute('aria-pressed',String(index===j));
        text(card.querySelector('small'),[fav===j?'偏爱':'',wear===j?'佩戴中':earned(j)?'已收到':''].filter(Boolean).join(' · ')||'待品尝');
      }
      $('recipeCosts').hidden=owned;
      $('recipeCosts').innerHTML=owned?'':d.need.map((n,j)=>n?
        '<span class="'+(g.stock[j]>=n?'enough':'')+'"><svg viewBox="-46 -47 92 87">'+plantArt[j]+'</svg>'+g.crops[j].name+' <b>'+g.stock[j]+' / '+n+'</b></span>':'').join('');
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
    text(action,caption);
    text(btn,task?'看菜地':'回菜圃');
    text(tip,message);
  }
  cards.forEach((card,i)=>card.onclick=()=>{if(!busy){chosen=true;index=i;paint()}});
  open.onclick=()=>{
    if(!owner||dlg.open)return;
    const p=current.kitchen?.[owner];
    if(!chosen)index=p?.wear>=0?p.wear:favorite(owner)[0];
    dlg.showModal();last='';paint();
  };
  dlg.onclick=e=>{
    if(e.target!==dlg)return;
    const r=dlg.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
  };
  dlg.addEventListener('close',()=>{clearTimeout(timer);paint()});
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
      if(result?.served&&dlg.open&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
        gift.animate([{transform:'scale(.94)'},{transform:'scale(1.025)',offset:.55},{transform:'none'}],{duration:450});
        gift.querySelector('i').animate([{transform:'rotate(-18deg)'},{transform:'rotate(16deg)'},{transform:'none'}],{duration:480});
      }
      if(result?.served)await new Promise(resolve=>setTimeout(resolve,450));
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

