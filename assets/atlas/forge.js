import G from './tidepack.cjs';
import {relic,rarity,hue,wheel} from './relics.js';
import {mechanical} from './foley.js';
const rate=(G.chance*100)+'%';
const name=i=>G.sets[i.s][0]+' · '+G.gear[i.t][0];
const style=i=>'--gem:'+hue(i)+';--rarity:'+rarity[i.q];
const icon=i=>relic(i,i.t===0?-42:0);
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
function wait(ms){
  return new Promise(resolve=>{
    const end=()=>{clearTimeout(timer);reduce.removeEventListener('change',end);resolve();};
    const timer=setTimeout(end,ms);
    reduce.addEventListener('change',end);
  });
}
const chance=`<span>成功率 <b>${rate}</b>　每次独立判定</span>`;
const ring=wheel();
// The ends of the three rails coincide with the socket centres in core coordinates.
const rails=`<svg class="forgeRails" viewBox="0 0 200 200" aria-hidden="true" fill="none" stroke="currentColor">
  <path d="M100 14 22 150 178 150Z" opacity=".35" stroke-dasharray="1 4"/>
  ${[['M100 14 Q127 59 100 100',113,54],['M22 150 Q47 100 100 100',47,117],['M178 150 Q117 147 100 100',140,142]]
    .map(([d,x,y])=>`<g class="forgeRail"><path d="${d}" stroke-width="5" opacity=".23"/><path d="${d}" stroke-width="1.4"/>
    <path transform="translate(${x} ${y})" d="M0 -6 2 -1 5 0 2 1 0 6 -2 1 -5 0 -2 -1Z" fill="currentColor"/></g>`).join('')}
</svg>`;
const mainStat=i=>G.magnitude(i)+([2,4,6].includes(i.t)?'%':'');
const subStat=i=>G.affix(i)+(i.m>=3?'%':'');
function shattered(i){
  const chip=(polygon,x,y,angle)=>'<div style="clip-path:polygon('+polygon+');translate:'+x+'% '+y+'%;rotate:'+angle+'deg">'+icon(i)+'</div>';
  return '<div class="brokenRelic">'+
    chip('0 0,52% 0,45% 35%,60% 42%,38% 58%,0 46%',-8,-8,-12)+
    chip('53% 0,100% 0,100% 70%,62% 62%,40% 58%,62% 41%,46% 34%',9,-6,12)+
    chip('0 47%,41% 60%,55% 64%,48% 100%,0 100%',-9,9,-6)+
    chip('56% 65%,100% 72%,100% 100%,49% 100%',6,13,15)+'</div>';
}
const btn=(op,label,cl='',disabled=false)=>`<button type="button" data-do="${op}" class="${cl}" ${disabled?'disabled':''}>${label}</button>`;

export function createForge({arena,model,target,commit}){
  let selection=[],session=0,phase='';
  const main=arena.previousElementSibling;
  const options=()=>G.eligible(model(),target()).sort((a,b)=>a.q-b.q||b.id-a.id);
  const reset=()=>{selection=[];phase='';session++;};
  function open(){
    reset();phase='prepare';main.inert=true;arena.hidden=false;render();
    arena.querySelector('[data-do="leaveForge"]').focus({preventScroll:true});
  }
  function render(){
    if(phase!=='prepare')return;
    const i=target(),p=model(),items=options();
    const candidates=items.map(j=>
      `<button class="forgePick" data-do="fuel" data-v="${j.id}" style="${style(j)}">${icon(j)}
        <span>${name(j)}　+${j.plus}<small><b>${G.grades[j.q]}</b><span>${G.gear[j.t][2]} +${mainStat(j)}</span><span>${G.stats[j.m]} +${subStat(j)}</span></small></span>
        <em aria-hidden="true"></em></button>`).join('');
    const old=arena.querySelector('.materialList')?.scrollTop||0;
    const restock=arena.querySelector('[data-do=supply]')?.matches(':focus');
    const after={...i,plus:i.plus+1};
    arena.innerHTML=`<section class="forge" aria-label="强化装备">
     <header><h2>装备强化 <small>RESONANCE FORGE</small></h2>${btn('leaveForge','返回配装　×')}</header>
     <div class="forgeFace" style="${style(i)}">
       <div class="core">${ring}${rails}<div class="subject">${icon(i)}</div><div class="sockets"></div></div>
       <div class="forgeLabel"><small>${G.grades[i.q]}　/　主装备</small><h3>${name(i)}</h3>
       <strong>+${i.plus}　<i>→</i>　+${after.plus}</strong>
       <p><span>${G.gear[i.t][2]}　${mainStat(i)} → ${mainStat(after)}</span><span>${G.stats[i.m]}　${subStat(i)} → ${subStat(after)}</span></p></div>
     </div>
     <section class="materials">
       <header><b>选择 +${i.plus} 装备　<span class="fuelCount" aria-live="polite"></span></b>${btn('fill','自动选材','',!items.length)}</header>
       <p>仅列出仓库内的同阶装备，自动选材优先消耗低品级。</p>
       <div class="materialList">${candidates||`<div>没有 +${i.plus} 的备用装备<br>可卸下同阶装备，或选中主装备后挑战逐层试炼。</div>`}</div>
       <footer><span>晶砂　${p.dust}</span>${btn('supply','换一件 +0 装备　·　'+G.supplyCost+' 晶砂','',p.dust<G.supplyCost)}</footer>
     </section>
     <div class="forgeRisk"><div>${chance}<p>三件材料必定消耗。<strong>失败时主装备也会销毁。</strong></p></div>
       ${btn('ignite','','launch',true)}</div>
    </section>`;
    arena.querySelector('.materialList').scrollTop=old;
    syncCharge(items);
    if(restock)(arena.querySelector('[data-do=supply]:enabled')||arena.querySelector('[data-do=fill]:enabled')||
      arena.querySelector('[data-do=leaveForge]')).focus({preventScroll:true});
  }
  function syncCharge(items){
    const pane=arena.querySelector('.forge'),sockets=pane.querySelector('.sockets');
    const focus=sockets.querySelector(':focus')?.dataset.v;
    const chosen=selection.map(id=>items.find(j=>j.id===id)).filter(Boolean);
    const n=chosen.length,ready=n===G.materials;
    pane.dataset.charge=n;
    pane.querySelectorAll('.forgeRail').forEach((rail,k)=>rail.classList.toggle('lit',k<n));
    sockets.innerHTML=Array.from({length:G.materials},(_,k)=>{
      const j=chosen[k];
      return j?`<button class="fuel occupied" style="${style(j)}" data-do="fuel" data-v="${j.id}" aria-label="移除材料 ${k+1}，${name(j)} +${j.plus}" title="移除 ${name(j)}">${icon(j)}<b>+${j.plus}</b></button>`:
        `<span class="fuel empty">+${target().plus}</span>`;
    }).join('');
    pane.querySelector('.fuelCount').textContent=n+' / '+G.materials;
    pane.querySelector('[data-do=fill]').textContent=n?'清空选择':'自动选材';
    const ignite=pane.querySelector('[data-do=ignite]');
    ignite.disabled=!ready;
    ignite.textContent=ready?'消耗 3 件　·　强化':'还需 '+(G.materials-n)+' 件 +'+target().plus+' 装备';
    for(const pick of pane.querySelectorAll('.forgePick')){
      const pos=selection.indexOf(+pick.dataset.v);
      pick.setAttribute('aria-pressed',String(pos>=0));
      pick.disabled=ready&&pos<0;
      pick.querySelector('em').textContent=pos>=0?pos+1:'+';
    }
    if(focus)pane.querySelector('.forgePick[data-v="'+focus+'"]')?.focus({preventScroll:true});
  }
  function click(op,n){
    if(phase!=='prepare')return;
    if(op==='fuel'){
      if(selection.includes(n))selection=selection.filter(v=>v!==n);
      else if(selection.length<3)selection.push(n);
      mechanical('guide');syncCharge(options());
    }else if(op==='fill'){
      const items=options();
      selection=selection.length?[]:items.slice(0,G.materials).map(i=>i.id);
      mechanical('guide');syncCharge(items);
    }else if(op==='ignite'&&selection.length===3){
      commit('up',target().id,{materials:selection.slice()});
    }
  }
  function ash(item){
    // Project individual fragments of the actual vector silhouette, preserving its colour.
    const art=item.querySelector('svg.relic');
    if(!art)return;
    const layer=document.createElement('div');layer.className='splinters';item.append(layer);
    for(let x=0;x<7;x++)for(let y=0;y<7;y++){
      const frag=art.cloneNode(true);
      const l=x/7*100,t=y/7*100;
      frag.style.clipPath='inset('+t+'% '+(100-l-14.3)+'% '+(100-t-14.3)+'% '+l+'%)';
      frag.style.transformOrigin=(l+7)+'% '+(t+7)+'%';
      layer.append(frag);
      const sign=x-3;
      const fx=frag.animate([{transform:'none',opacity:1},{opacity:1,offset:.26},
        {transform:`translate(${sign*25+24*Math.sin(x*y)}px,${-30-17*(7-y)-Math.random()*90}px) rotate(${sign*51}deg) scale(.04)`,opacity:0}],
        {duration:580+Math.random()*280,delay:18*(x+y),fill:'both',easing:'cubic-bezier(.4,0,.7,.8)'});
      fx.onfinish=()=>frag.remove();
    }
    art.style.opacity='0';
  }
  function converge(core){
    const b=core.getBoundingClientRect();
    for(const cell of core.querySelectorAll('.fuel')){
      const a=cell.getBoundingClientRect();
      const dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+b.height/2-a.y-a.height/2;
      // Tangent offset curls each material around the same centre before it falls in.
      const arc=(along,side,size)=>`translate(${dx*along-dy*side}px,${dy*along+dx*side}px) scale(${size})`;
      cell.animate([{transform:'none'},{transform:arc(-.07,.13,1.09),offset:.27},
        {transform:arc(.21,.36,.93),offset:.54},{transform:arc(.67,.26,.68),opacity:1,offset:.8},
        {transform:arc(1,0,.1),opacity:0}],{duration:690,fill:'forwards',easing:'cubic-bezier(.42,0,.67,.85)'});
    }
  }
  function burst(core,won,level){
    const fx=document.createElement('div');fx.className='forgeBurst';fx.setAttribute('aria-hidden','true');
    fx.innerHTML=won?`<i class="forgeWave"></i><i class="forgeWave"></i><b>+${level}</b>`:
      `<svg class="rift" viewBox="0 0 200 200" fill="none" stroke="#ffdbba" stroke-width="1.6">
        <path d="M116 12 96 58 108 72 87 93 113 108 91 127 98 153 80 190M20 62 68 89 79 83 102 102 144 93 157 105 187 96"/>
        <path d="M96 58 78 49 67 33M144 93 151 67 174 50M91 127 66 135 47 164" stroke-width=".8"/>
      </svg>`;
    const count=won?20:13,unit=core.clientWidth/100;
    for(let k=0;k<count;k++){
      const spark=document.createElement('i');spark.className='forgeMote';
      const a=k*2.4,r=41+(k*17%29);
      spark.style.cssText=`--x:${(Math.cos(a)*r*unit).toFixed(1)}px;--y:${((Math.sin(a)*r-(won?0:17))*unit).toFixed(1)}px;animation-delay:${k%5*23}ms`;
      fx.append(spark);
    }
    core.append(fx);
  }
  async function settle(r){
    const token=++session;
    phase='resolving';
    const pane=arena.querySelector('.forge'),i=r.target;
    if(!pane)return;
    pane.inert=true;
    const hero=pane.querySelector('.subject'),core=pane.querySelector('.core');
    const won=r.success;
    if(!reduce.matches){
      mechanical('feed');
      pane.classList.add('charging');
      converge(core);
      await wait(690);if(token!==session)return;
    }
    if(!reduce.matches){
      mechanical(won?'rise':'shatter');
      core.classList.add(won?'ignited':'sundered');
      burst(core,won,i.plus+1);
      if(!won)ash(hero);
      await wait(won?760:1040);if(token!==session)return;
    }
    phase='settled';
    arena.innerHTML=`<section class="forgeOutcome ${won?'won':'lost'}" role="status" style="${style(i)}">
       <small>装备强化　/　${rate}</small>
       <div class="core">${ring}<div class="subject">${won?icon(i):shattered(i)}</div></div>
       <h2>${won?'强化成功　<b>+'+(i.plus+1)+'</b>':'强化失败'}</h2>
       <p>${name(i)} +${i.plus}${won?' 已升至 +'+(i.plus+1):' 已销毁'}</p>
       <small>3 件 +${i.plus} 材料装备已消耗</small>
       <div>${btn('leaveForge','返回配装','launch')}${won?btn('moreForge','继续强化'):''}</div></section>`;
    arena.querySelector('button').focus({preventScroll:true});
  }
  return {reset,open,render,click,settle,get visible(){return !!phase;}};
}
