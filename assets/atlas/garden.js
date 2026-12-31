import {islands, seq, clamp} from './island-info.js';

import { plotAction, bedsPerIsland, rowMix } from './farm.cjs';
import { nextGardenSite, gardenChanged } from './garden-watch.js';
import { plantArt } from './produce.js';
import { kitchen } from './supper.js';
import { playEffect } from './foley.js';
import css from './garden.css';

// A separate SVG above the soil works with both the enamel trays and the
// desktop greenhouse, where the planter and ripe fruit are painted images.
const glint='<path d="M0-14Q1-2 10 0Q1 1 0 14Q-1 1-10 0Q-1-2 0-14Z"/>';
const drop='<path fill="#7be1f6" stroke="#dffffc" stroke-width="1.6" d="M0-12Q12 4 0 6Q-12 4 0-12Z"/><path d="M-3 0q0 3 3 3" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round"/>';
const flourishes={
  sow:`<g transform="translate(100 80)">
    <g class="kernel"><path fill="#ffdf88" stroke="#a45f2c" stroke-width="1.8" d="M-8 2Q-12-12 11-8Q10 8-4 6Z"/><path d="M-5-2Q-2-6 5-5" fill="none" stroke="#fff7c9" stroke-width="3"/></g>
    <g fill="#ffce8c" class="loam"><circle cx="-22" cy="1" r="4"/><circle cx="-34" cy="-8" r="2"/><circle cx="-11" cy="-7" r="2.5"/><circle fill="#c27946" cx="-30" cy="4" r="3"/></g>
    <g fill="#ffe3a1" class="loam far"><circle cx="18" cy="-4" r="3.5"/><circle cx="35" cy="0" r="2.5"/><circle cx="28" cy="-12" r="2"/></g>
  </g>`,
  soak:`<g transform="translate(100 81)">
    <g class="wet-soil"><ellipse rx="77" ry="24" fill="#4acbde" opacity=".36"/><path d="M-80 4C-66 36 64 39 82 5M-60-12Q-49-18-32-19" fill="none" stroke="#b6fbff" stroke-width="3" stroke-linecap="round"/></g>
    <g class="rain">${drop}</g><g class="rain second">${drop}</g><g class="rain third">${drop}</g>
    <g fill="none" stroke="#d1ffff" stroke-width="2.3"><ellipse class="ripple" rx="62" ry="18"/><ellipse class="ripple echo" rx="43" ry="13"/></g>
  </g>`,
  dew:`<g transform="translate(101 54)">
    <g class="aurora" fill="#ffedad">${glint}<g transform="translate(-23 9) scale(.55)" fill="#c3fffb">${glint}</g></g>
    <g class="pearl">${drop}<circle cx="23" cy="-11" r="3" fill="#ffe685"/><circle cx="-19" cy="14" r="2.5" fill="#beffff"/></g>
  </g>`,
  happy:`<g transform="translate(31 72)" fill="#ffc659" class="joy">${glint}<g transform="translate(137 -21) scale(.72)">${glint}</g>
    <circle cx="16" cy="22" r="6" fill="#ffe7ae" stroke="#fff"/><circle cx="124" cy="-45" r="7" fill="#ffaf9d" stroke="#fff"/></g>`,
  ripe:`<g transform="translate(146 39)" fill="#fff3b0">${glint}<g transform="translate(16 12) scale(.5)" fill="#fff">${glint}</g></g>`,
};
const islandMarks=[
  'M2 12q4-4 9 0t11 0M2 17q4-4 9 0t11 0M6 8a6 6 0 0 1 12 0',
  'M12 2v14H3ZM15 6l6 10h-6ZM2 19q10 5 20 0',
  'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9ZM19 2v6m-3-3h6',
];

export function installGarden({root, desktop, settingsAPI, instruments, effectPlayer=playEffect}) {
  // Windows binds this installer into a pinned shell without rebuilding entry.js.
  const style=document.createElement('style');
  style.textContent=css;
  root.append(style);
  const $=id=>root.getElementById(id);
  const beds=$('beds'), seeds=$('seeds'), sites=$('gardenSites');
  const tab=$('tab-garden'),terrace=$('terrace');
  seeds.insertAdjacentHTML('beforebegin','<div class="seed-head" aria-hidden="true"><span>种子</span><span>库存</span></div>');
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
      ${leaves}${stage===3?'<g class="ripe-crop">'+plant+'</g>':plant}</svg>`;
  }
  function time(ms){
    const n=Math.ceil(ms/1000);
    return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  }
  const batch=[...$('gardenBatch').children];
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const stillMode='[data-motion=off],[data-motion=reduced]';
  const motionAllowed=()=>desktop.page==='garden'&&!document.hidden&&!reduced.matches&&
    !window.ShoreKinetics?.isReduced?.()&&!document.documentElement.matches(stillMode)&&!root.host.matches(stillMode);
  const moving=()=>motionAllowed()&&!$('supper').open;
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
    if(!before || !after || !moving())return;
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
    if(!flight.length)return;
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
  function syncMotion(){
    const dlg=$('supper'),still=!motionAllowed();
    dlg.toggleAttribute('data-still',still);
    if(still)dlg.removeAttribute('data-serving');
    const paused=still||dlg.open;
    if(tab.hasAttribute('data-still')===paused)return;
    tab.toggleAttribute('data-still',paused);
    if(paused){
      clearFlights();
      tab.querySelectorAll('.garden-fx').forEach(el=>el.remove());
      tab.getAnimations({subtree:true}).forEach(a=>a.cancel());
    }
    refresh();
  }
  function flourish(target,kind,delay=0){
    const layer=document.createElement('i');
    layer.className='garden-fx '+kind;
    layer.setAttribute('aria-hidden','true');
    layer.style.setProperty('--lag',delay+'ms');
    layer.innerHTML='<svg viewBox="0 0 200 146">'+flourishes[kind]+'</svg>';
    layer.onanimationend=e=>{if(e.target===layer)layer.remove()};
    target.append(layer);
  }
  function tend(before,after){
    if(!before||!moving()||!['plant','water'].includes(after.effect))return;
    const start=site*bedsPerIsland;
    const dew=(after.studio?.dew??0)>(before.studio?.dew??0);
    let order=0;
    for(let row=start;row<start+bedsPerIsland;row+=3){
      const plots=after.plots.slice(row,row+3);
      let watered=false;
      for(const [j,p] of plots.entries()){
        const prev=before.plots[row+j],bed=beds.children[row+j-start];
        if(!p||prev?.watered!=null)continue;
        if(prev&&p.watered==null)continue;
        const delay=order++*38;
        if(!prev)flourish(bed,'sow',delay);
        // The windmill can plant and water in the same save operation.
        if(p.watered!=null){
          watered=true;
          flourish(bed,'soak',delay+(prev?0:210));
        }
      }
      if(dew&&watered&&plots.every(p=>p?.watered!=null)&&new Set(plots.map(p=>p.crop)).size===3){
        for(let j=0;j<3;j++)flourish(beds.children[row+j-start],'dew',360+j*85);
      }
    }
    if(dew)($('hasten')||$('gardenStatus')).animate([
      {transform:'scale(1)'},{transform:'scale(1.055)',opacity:.72,offset:.36},{transform:'scale(1)'}
    ],{duration:510,delay:340,easing:'ease-out'});
  }
  function grow(btn,plot,cfg,progress,left){
    const fill=btn.querySelector('.growth');
    if(!fill)return;
    const old=growth.get(fill);
    if(old?.start===plot.watered && old.effect.playState!=='idle' && moving() &&
       Math.abs((old.effect.currentTime||0)-(cfg.ms-left))<120)return;
    old?.effect.cancel();
    growth.delete(fill);
    fill.style.transform='scaleX('+progress+')';
    if(!moving()||!fill.animate)return;
    const effect=fill.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
      {duration:cfg.ms,easing:'linear',fill:'forwards'});
    effect.currentTime=Math.max(0,cfg.ms-left);
    growth.set(fill,{start:plot.watered,effect});
  }
  const setText=(el,text)=>{ if(el.textContent!==String(text)) el.textContent=text; };
  let portraitKey,replyTimer,noticeTimer,notice='',queuedRead=false;

  const supper=kitchen({root,act,syncMotion,motionAllowed,selectBed(slot,crop){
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
    if(moving()){
      const portrait=$('gardenFace').parentElement;
      portrait.querySelector('.happy')?.remove();
      flourish(portrait,'happy');
      $('gardenFace').animate([{transform:'none'},{transform:'translateY(-5px) rotate(-6deg) scale(1.07)',offset:.36},
        {transform:'translateY(1px) rotate(2deg)',offset:.7},{transform:'none'}],{duration:420,easing:'ease-out'});
    }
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
        if(stage===3)btn.insertAdjacentHTML('beforeend','<i class="ripe-light" aria-hidden="true"><svg viewBox="0 0 200 146">'+flourishes.ripe+'</svg></i>');
        if(changed&&moving())btn.firstChild.animate([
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
    const switched=site!==i;
    if(switched){
      clearFlights();
      beds.querySelectorAll('.garden-fx').forEach(el=>el.remove());
    }
    site=i;
    if(garden)supper(garden,roleNow(),site);
    announce('');
    if(switched||!terrace.hasAttribute('data-site')){
      const view='url("'+desktop.scenes+islands[i].scene+'")';
      terrace.style.setProperty('--view',view);
      terrace.dataset.site=String(i);
      const scenery=document.createElement('div');
      scenery.className='island-scene';
      scenery.setAttribute('aria-hidden','true');
      scenery.style.setProperty('--view',view);
      scenery.dataset.site=String(i);
      const old=terrace.querySelector('.island-scene');
      terrace.prepend(scenery);
      if(old&&moving()){
        const fade=old.animate([{opacity:1},{opacity:0}],{duration:280,easing:'ease-out'});
        fade.onfinish=fade.oncancel=()=>old.remove();
        sites.children[i]?.querySelector('.island-name').animate([
          {transform:'translateY(4px)',opacity:.5},{transform:'none',opacity:1}],{duration:210,easing:'ease-out'});
      }else old?.remove();
    }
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
      btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" class="symbol"><path d="'+islandMarks[i]+'"/></svg><span class="island-name">'+s.name+'</span><b></b>';
      btn.onclick=()=>{visit(i);window.dispatchEvent(new CustomEvent('garden-site',{detail:i}));};
      sites.append(btn);
    });
    for(let i=0;i<bedsPerIsland;i++){
      const btn=document.createElement('button');
      btn.style.setProperty('--phase',-(i*1.73%4.9)+'s');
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
      if(location===site)tend(previous,result);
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
    syncMotion();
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
  reduced.addEventListener('change',syncMotion);
  window.addEventListener('v37-prefs',syncMotion);
  const preferences=new MutationObserver(syncMotion);
  for(const target of [document.documentElement,root.host]){
    preferences.observe(target,{attributes:true,attributeFilter:['data-motion']});
  }
  sync();
}
