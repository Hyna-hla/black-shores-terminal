import {islands, seq, clamp} from './islands.js';

import { plotAction, bedsPerIsland, rowMix } from './farm.cjs';
import { nextGardenSite, gardenChanged } from './garden-watch.js';
import { plantArt } from './produce.js';
import { kitchen } from './supper.js';
import { playEffect } from './foley.js';

export function installGarden({root, desktop, settingsAPI, instruments, effectPlayer=playEffect}) {
  const $=id=>root.getElementById(id);
  const beds=$('beds'), seeds=$('seeds'), sites=$('gardenSites');
  let site=0,chosen=0,garden,timer,pending=false;
  const sprout=`<path class="v37-stem" d="M0 9V-12" stroke="#417437" stroke-width="4" stroke-linecap="round"/>
    <path class="v37-stem" fill="#6fb52f" d="M0 -6Q-27 -3 -26 -26Q-3 -28 0 -6"/>
    <path class="v37-stem" fill="#b0df45" d="M0 -9Q30 -10 24 -32Q1 -33 0 -9"/>
    <path class="v37-stem" d="M-18 -21L0 -7L16 -25" fill="none" stroke="#438441" stroke-width="2"/>`;
  // Curved enamel trays. Prefix every paint server with the slot so partially
  // grown plots never borrow the gradients of another bed.
  const leaves=Array.from({length:17},(_,i)=>{
    const t=.25+i*.178,x=100+77*Math.cos(t),y=87-24*Math.sin(t);
    return '<g transform="translate('+x+' '+y+') rotate('+(i%2?-29:32)+') scale('+(.68+(i%4)*.13)+')">'+
      '<path d="M0 4Q-9-4-1-17Q7-8 0 4Z" fill="'+(i%2?'#80c8a5':'#3d9c91')+'"/>'+
      (i%4===0?'<path d="M0 -18q9 -4 5 3q-1 7-6 2q-7 3-5-3q-1-5 4-4q2-5 2 2" fill="#fff4cf"/><circle cy="-17" r="2" fill="#ffc056"/>':'')+
      '</g>';
  }).join('');
  function drawBed(plot,stage,i){
    const crop=plot?.crop;
    let plant='';
    if(!plot)plant='<path d="M100 74v19M90 84h20" fill="none" stroke="#ffe5bb" stroke-width="4"/>';
    else if(!stage)plant='<path d="M78 88q-3 -10 8 -5q2 9 -8 5M109 81q-3 -10 8 -5q2 9 -8 5M98 92q-3 -10 8 -5q2 9 -8 5" fill="#ffdf82"/>';
    else plant=[-1,1,0].map((n,i)=>`<g transform="translate(${100+n*39} ${i===2?89:77}) scale(${i===2?1:.74})">
      <ellipse cy="6" rx="23" ry="6" fill="#281b35" opacity=".36"/>
      <g class="${stage===3?'v37-mature':'v37-sprout'}" transform="translate(0 ${stage===3?-19:0}) scale(${[0,.5,1,.94][stage]})">${stage===3?plantArt[crop]:sprout}</g></g>`).join('');
    const id='tray'+i;
    return `<svg viewBox="0 0 200 146" aria-hidden="true">
      <defs>
        <linearGradient id="${id}Side"><stop stop-color="#426a83"/><stop offset=".35" stop-color="#c0e2e0"/><stop offset=".64" stop-color="#80aec0"/><stop offset="1" stop-color="#24485e"/></linearGradient>
        <linearGradient id="${id}Soil" x2=".1" y2="1"><stop stop-color="${stage?'#392737':'#613d41'}"/><stop offset="1" stop-color="${stage?'#68463d':'#ae7450'}"/></linearGradient>
        <linearGradient id="${id}Rim"><stop stop-color="#dea765"/><stop offset=".5" stop-color="#ffedc6"/><stop offset="1" stop-color="#dea764"/></linearGradient>
      </defs>
      <ellipse cx="100" cy="116" rx="64" ry="14" fill="#071629" opacity=".4"/>
      <path d="M13 83L21 103C35 137 165 137 179 103L187 83Z" fill="url(#${id}Side)" stroke="#183d54" stroke-width="2"/>
      <path d="M20 97C40 131 160 131 180 97" fill="none" stroke="#fff0c2" stroke-width="2.4"/>
      <ellipse cx="100" cy="83" rx="87" ry="31" fill="url(#${id}Rim)" stroke="#ffebc6" stroke-width="2"/>
      <ellipse cx="100" cy="81" rx="80" ry="26" fill="#55423a" stroke="#bd824b" stroke-width="1.8"/>
      <ellipse cx="100" cy="84" rx="79" ry="24" fill="url(#${id}Soil)"/>
      <path d="M42 80Q68 67 90 69M110 96Q134 96 154 87M63 90q8 3 14 3" fill="none" stroke-linecap="round" stroke="#e8af7e" stroke-opacity=".6" stroke-width="3" stroke-dasharray="3 8 6 5"/>
      ${leaves}${plant}</svg>`;
  }
  function time(ms){
    const n=Math.ceil(ms/1000);
    return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  }
  const batch=[...$('gardenBatch').children];
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const growth=new WeakMap();
  const mix=document.createElement('button');
  mix.type='button';mix.id='mixRow';
  mix.innerHTML='<i aria-hidden="true"><i></i><i></i><i></i></i><span></span><b>浇水得 1 滴晨露</b>';
  mix.onclick=()=>{ if(!mix.hidden&&!pending)act('plantMix',Number(mix.dataset.first)); };
  function syncMix() {
    const tools=$('dewBar') || $('gardenStatus').parentElement;
    if (mix.parentElement!==tools) tools.insertBefore(mix,$('fieldNotice')||$('gardenStatus'));
    const start=site*bedsPerIsland;
    const picks=[start,start+3].map(first=>({first,plan:rowMix(garden.plots,first)}))
      .filter(row=>row.plan).map(row=>({...row,count:row.plan.filter(c=>c!=null).length}))
      .sort((a,b)=>a.count-b.count);
    const row=picks[0];
    mix.hidden=!row;
    if(!row)return;
    const empty=row.count===3;
    mix.dataset.first=String(row.first);
    const label=empty?'三色播种':'补齐三色';
    setText(mix.querySelector('span'),label+' · '+(row.first===start?'01–03':'04–06'));
    const tip=row.plan.flatMap((c,i)=>c==null?[]:[seq(row.first-start+i)+' 号地种'+garden.crops[c].name]).join('，');
    mix.title=tip+'。同一排浇齐水可得 1 滴晨露';
    mix.setAttribute('aria-label',label+'，'+mix.title);
  }
  const flights=new Set();
  function clearFlights(){
    for(const icon of flights){icon.getAnimations().forEach(a=>a.cancel());icon.remove()}
    flights.clear();
  }
  // Use the previous bed contents and the committed stock deltas. The selected
  // seed only affects planting and feeding. It is not the crop being harvested.
  function collect(before,after,slot,all){
    if(!before || !after || desktop.page!=='garden'||document.hidden || $('supper')?.open)return;
    const base=site*bedsPerIsland;
    const last=all?base+bedsPerIsland:slot+1;
    const flight=[], totals=new Map();
    for(let i=all?base:slot;i<last;i++){
      const p=before.plots[i];
      if(!p||after.plots[i]||i<base||i>=base+bedsPerIsland)continue;
      const gain=after.stock[p.crop]-before.stock[p.crop];
      if(gain<=0)continue;
      const target=seeds.children[p.crop]?.querySelector('b');
      const from=beds.children[i-base]?.getBoundingClientRect(),to=target?.getBoundingClientRect();
      if(!from?.width||!to?.width)continue;
      totals.set(p.crop,target);
      flight.push({from,to,crop:p.crop});
    }
    if(!flight.length||reduced.matches||window.ShoreKinetics?.isReduced?.()||
       ['off','reduced'].includes(document.documentElement.dataset.motion))return;
    const host=document.body, delays=new Map();
    for(const [i,{from,to,crop}] of flight.entries()){
      const icon=document.createElement('span'),delay=i*36;
      icon.dataset.harvest=String(crop);icon.setAttribute('aria-hidden','true');
      const size=Math.min(56,Math.max(29,from.width*.31));
      const x=from.left+(from.width-size)*.5,y=from.top+from.height*.38-size*.5;
      const dx=to.left+(to.width-size)*.5-x,dy=to.top+(to.height-size)*.5-y;
      const lift=Math.min(94,Math.max(0,Math.min(y,to.top)-9),Math.hypot(dx,dy)*.24);
      icon.style.cssText='position:fixed;pointer-events:none;z-index:2147483100;display:block;filter:drop-shadow(0 3px 3px #2b1c174f);width:'+size+'px;height:'+size+'px;left:'+x+'px;top:'+y+'px;';
      if(window.settingsAPI)icon.style.background='url("./landscapes/'+['radish','wheat','pumpkin'][crop]+'.png") center/contain no-repeat';
      else icon.innerHTML='<svg viewBox="-44 -46 88 85" width="100%" height="100%">'+plantArt[crop]+'</svg>';
      host.append(icon);flights.add(icon);
      const frames=Array.from({length:19},(_,i)=>{
        const t=i/18,hop=4*t*(1-t);
        return {offset:t,opacity:Math.min(1,8*(1-t)),transform:'translate3d('+dx*t+'px,'+(dy*t-lift*hop)+'px,0) rotate('+((crop===1?-17:13)*hop)+'deg) scale('+(1+.17*hop-.6*t*t)+')'};
      });
      const effect=icon.animate(frames,{duration:444,delay,easing:'cubic-bezier(.25,.52,.54,1)',fill:'both'});
      const done=()=>{flights.delete(icon);icon.remove()};
      effect.finished.then(done,done);
      delays.set(crop,delay);
    }
    for(const [i,el] of totals){
      el.animate([{transform:'scale(1)'},{transform:'scale(1.24)',offset:.32},{transform:'scale(1)'}],
        {duration:226,delay:delays.get(i)+312,easing:'cubic-bezier(.23,1,.32,1)'});
    }
  }
  window.addEventListener('resize',clearFlights);
  window.addEventListener('pet-page',clearFlights);
  document.addEventListener('visibilitychange',clearFlights);
  function grow(btn,plot,cfg,progress,left){
    const fill=btn.querySelector('.growth');
    if(!fill)return;
    const old=growth.get(fill);
    if(old?.start===plot.watered && !reduced.matches &&
       Math.abs((old.effect.currentTime||0)-(cfg.ms-left))<120)return;
    old?.effect.cancel();
    growth.delete(fill);
    fill.style.transform='scaleX('+progress+')';
    if(reduced.matches||!fill.animate)return;
    const effect=fill.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
      {duration:cfg.ms,easing:'linear',fill:'forwards'});
    effect.currentTime=Math.max(0,cfg.ms-left);
    growth.set(fill,{start:plot.watered,effect});
  }
  const setText=(el,text)=>{ if(el.textContent!==String(text)) el.textContent=text; };
  let portraitKey,replyTimer,noticeTimer,notice='',queuedRead=false;

  const supper=kitchen({root,act,selectBed(slot,crop){
    chosen=crop;
    visit(Math.floor(slot/bedsPerIsland));
    window.dispatchEvent(new CustomEvent('garden-site',{detail:site}));
  }});
  const roleNow=()=>desktop.snapshot?.characters.find(c=>c.id===desktop.snapshot.current.character);
  function updatePet(){
    const snapshot=desktop.snapshot;
    const role=snapshot?.characters.find(c=>c.id===snapshot.current.character);
    if(!role)return;
    const key=JSON.stringify([role.id, role.packVersion]);
    if(key!==portraitKey){
      portraitKey=key;
      const face=$('gardenFace');
      face.hidden=true;
      $('tasteMark').hidden=true;
      $('tasteReply').textContent='';
      $('gardenName').textContent=role.name.split(' (')[0];
      settingsAPI.getPortrait(role.id).then(src=>{
        if(portraitKey!==key||!src)return;
        face.src=src;
        face.hidden=false;
      });
    }
    supper(garden,role,site);
    const counts=garden.tastings?.[role.id];
    const tasted=Array.isArray(counts)?counts:[0,0,0];
    const types=tasted.filter(Boolean).length,total=tasted.reduce((sum,n)=>sum+n,0);
    setText($('tasteLog'),'尝过 '+types+'/3 种 · 共 '+total+' 份');
    for(const [i,btn] of [...seeds.children].entries()){
      btn.querySelector('.tasted').hidden=!tasted[i];
      const cfg=garden.crops[i];
      btn.title=cfg.name+' · 库存 '+garden.stock[i]+' 份 · '+$('gardenName').textContent+'尝过 '+tasted[i]+' 份';
      btn.setAttribute('aria-label',btn.title+' · '+time(cfg.ms)+' 后收成 '+cfg.yield+' 份');
    }
  }
  function reply(crop,note){
    clearTimeout(replyTimer);
    $('tasteMark').hidden=false;
    $('tasteReply').textContent=note||['好脆！还带一点甜。','麦香暖烘烘的。','甜得像一勺蜂蜜！'][crop];
    replyTimer=setTimeout(()=>{
      $('tasteReply').textContent='';
      $('tasteMark').hidden=true;
    },3000);
  }
  function refresh(){
    clearTimeout(timer);
    if(!garden||desktop.page!=='garden'||document.hidden)return;
    syncMix();
    const perk=garden.kitchen?.[desktop.snapshot?.current.character]?.wear;
    const now=Date.now(),counts={plant:0,water:0,harvest:0,grow:0};
    let next=Infinity;
    for(const [i,btn] of [...beds.children].entries()){
      const p=garden.plots[site*bedsPerIsland+i],cfg=garden.crops[p?.crop??chosen];
      const progress=p?.watered==null?0:clamp((now-p.watered)/cfg.ms,0,1);
      const stage=p?.watered==null?0:progress>=1?3:progress>.4?2:1;
      const action=plotAction(p,now);
      counts[action]++;
      const left=action==='grow'?p.watered+cfg.ms-now:0;
      if(left)next=Math.min(next,left);
      const caption={plant:'播种',water:'浇水',harvest:'收获',grow:time(left)}[action];
      const key=[action,stage,p?.crop].join('/');
      if(key!==btn.dataset.art){
        btn.dataset.art=key;
        btn.dataset.action=action;
        const changed=btn.dataset.rendered==='yes';
        btn.dataset.rendered='yes';
        btn.innerHTML=drawBed(p,stage,i)+'<span><b>'+seq(i)+'</b><em></em></span>';
        if(action==='grow')btn.lastChild.insertAdjacentHTML('afterbegin','<i class="growth" aria-hidden="true"></i>');
        if(action==='water')btn.lastChild.insertBefore(instruments.icon('water'),btn.lastChild.lastChild);
        if(changed&&!reduced.matches)btn.firstChild.animate([
          {transform:'translateY(4px) scale(.96)',opacity:.7},{transform:'translateY(-2px) scale(1.015)',offset:.65},
          {transform:'none',opacity:1}],{duration:230,delay:i*14,easing:'ease-out'});
      }
      setText(btn.querySelector('em'),caption);
      btn.setAttribute('aria-label',seq(i)+' '+cfg.name+' '+caption);
      btn.title=cfg.name+' · '+caption;
      if(action==='grow')grow(btn,p,cfg,progress,left);
    }
    for(const [i,btn] of [...seeds.children].entries()){
      btn.setAttribute('aria-pressed',String(chosen===i));
      const cfg=garden.crops[i];
      setText(btn.querySelector('b'),'×'+garden.stock[i]);
      setText(btn.querySelector('small'),time(cfg.ms*(perk===2 ? .7 : 1))+' · 收成 '+(cfg.yield+Number(perk===1))+' 份');
      btn.setAttribute('aria-label',cfg.name+'，库存 '+garden.stock[i]+' 份，'+btn.querySelector('small').textContent);
    }
    let wake=Infinity;
    for(const [i,btn] of [...sites.children].entries()){
      btn.setAttribute('aria-pressed',String(i===site));
      let n=0;
      for(const p of garden.plots.slice(i*bedsPerIsland,(i+1)*bedsPerIsland)){
        const action=plotAction(p,now);
        if(action==='harvest')n++;
        if(action==='grow')wake=Math.min(wake,p.watered+garden.crops[p.crop].ms-now);
      }
      setText(btn.querySelector('b'),n||'');
      btn.setAttribute('aria-label',islands[i].name+'，'+n+' 块可收获');
    }
    for(const btn of batch){
      const op=btn.dataset.batch,n=counts[op];
      btn.disabled=!n;
      setText(btn.querySelector('b'),n);
      const verb={plant:'播种'+garden.crops[chosen].name,water:'浇水',harvest:'收获'}[op];
      btn.title='本岛批量'+verb+' · '+n+' 块';
      btn.setAttribute('aria-label',btn.title);
    }
    $('feedCrop').disabled=!garden.stock[chosen];
    setText($('feedCrop').querySelector('span'),'投喂'+garden.crops[chosen].name);
    const hint=counts.harvest?'有 '+counts.harvest+' 块成熟了，收获后可以投喂':
      counts.water?'还有 '+counts.water+' 块待浇水，浇水后离线也会生长':
      next<Infinity?'下一批将在 '+time(next)+' 后成熟':'点空地单独播种，或用下方按钮批量照料本岛';
    setText($('gardenStatus'),notice||hint);
    // No idle polling. Only the visible island needs a second-by-second countdown.
    if(Number.isFinite(wake))timer=setTimeout(refresh,Math.min(wake,next<Infinity?1000:Infinity));
  }
  function announce(message){
    clearTimeout(noticeTimer);
    notice=message;
    $('gardenStatus').setAttribute('aria-live',message?'polite':'off');
    if(message)noticeTimer=setTimeout(()=>{announce('');refresh();},2300);
  }
  function visit(i){
    if(site!==i)clearFlights();
    site=i;
    if(garden)supper(garden,roleNow(),site);
    announce('');
    $('terrace').style.setProperty('--view','url("'+desktop.scenes+islands[i].scene+'")');
    refresh();
  }
  function setup(){
    garden.crops.forEach((c,i)=>{
      const btn=document.createElement('button');
      btn.innerHTML='<svg viewBox="-44 -46 88 85" aria-hidden="true">'+plantArt[i]+'</svg><span>'+c.name+
        '<small>'+time(c.ms)+' · 收成 '+c.yield+' 份</small></span><b></b><i class="tasted" hidden></i>';
      btn.lastChild.append(instruments.icon('check'));
      btn.onclick=()=>{chosen=i;announce('');refresh();};
      seeds.append(btn);
    });
    islands.forEach((s,i)=>{
      const btn=document.createElement('button');
      btn.append(s.name,document.createElement('b'));
      btn.onclick=()=>{visit(i);window.dispatchEvent(new CustomEvent('garden-site',{detail:i}));};
      sites.append(btn);
    });
    for(let i=0;i<bedsPerIsland;i++){
      const btn=document.createElement('button');
      btn.onclick=()=>{
        const action=btn.dataset.action;
        if(action==='grow'){announce(btn.title+' 后成熟');refresh();return;}
        act(action,site*bedsPerIsland+i);
      };
      beds.append(btn);
    }
    for(const button of batch)button.onclick=()=>act(button.dataset.batch+'All',site);
    $('feedCrop').onclick=()=>act('feed',roleNow()?.id);
  }
  async function act(op,slot,item=chosen){
    if(pending){if(op==='read')queuedRead=true;return;}
    pending=true;
    const crop=item,location=site,who=roleNow()?.id;
    try{
      const result=await settingsAPI.garden(op,slot,crop);
      if(result?.error){desktop.showToast(result.error,true);return result;}
      if(!result)throw Error();
      const init=!garden, previous=garden;
      garden=result;
      gardenChanged(garden);
      if(init)setup();
      updatePet();
      if(result.fed&&roleNow()?.id===who)reply(crop,result.note);
      if(result.effect&&desktop.page==='garden')effectPlayer(result.effect);
      if(result.effect==='harvest'&&location===site)collect(previous,result,slot,op==='harvestAll');
      if(result.message&&location===site&&who===roleNow()?.id)announce(result.message);
      refresh();
      return result;
    }catch{desktop.showToast('无法读写菜圃存档，请检查数据目录',true);}
    finally{
      pending=false;
      if(queuedRead){queuedRead=false;syncInventory();}
    }
  }
  function syncInventory(){
    if(desktop.page==='garden'&&!document.hidden)act('read');
  }
  function sync(){
    clearTimeout(timer);
    if(desktop.page!=='garden'||document.hidden||!desktop.snapshot)return;
    const current=Number($('tab-map').dataset.island||0);
    visit(nextGardenSite(current));
    if(current!==site)window.dispatchEvent(new CustomEvent('garden-site',{detail:site}));
    syncInventory();
  }
  settingsAPI.onGardenChange?.(syncInventory);
  window.addEventListener('pet-snapshot',()=>{if(garden&&desktop.page==='garden'){updatePet();refresh()}});
  window.addEventListener('pet-page',sync);
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',refresh);
  sync();
}
