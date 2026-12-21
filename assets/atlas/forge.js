import G from './tidepack.cjs';
import {relic,rarity,hue,wheel} from './relics.js';
import {mechanical} from './foley.js';
const rate=(G.chance*100)+'%';
const name=i=>G.sets[i.s][0]+' · '+G.gear[i.t][0];
const style=i=>'--gem:'+hue(i)+';--rarity:'+rarity[i.q];
const icon=i=>relic(i,i.t===0?-42:0);
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const chance=`<span>成功率 <b>${rate}</b>　每次独立判定</span>`;
const ring=wheel();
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
    const chosen=selection.map(n=>items.find(it=>it.id===n)).filter(Boolean);
    const n=chosen.length;
    const sockets=Array.from({length:3},(_,k)=>{
      const j=chosen[k];
      return j?`<button class="fuel occupied" style="${style(j)}" data-do="fuel" data-v="${j.id}" title="移除 ${name(j)}">${icon(j)}<b>+${j.plus}</b></button>`:
        `<span class="fuel empty">+${i.plus}</span>`;
    }).join('');
    const candidates=items.map(j=>{
      const pos=selection.indexOf(j.id);
      return `<button class="forgePick" data-do="fuel" data-v="${j.id}" aria-pressed="${pos>=0}" style="${style(j)}" ${pos<0&&n===3?'disabled':''}>${icon(j)}<span>${name(j)}　+${j.plus}<small>${G.grades[j.q]}　${G.gear[j.t][2]} +${mainStat(j)}　${G.stats[j.m]} +${subStat(j)}</small></span><em>${pos>=0?pos+1:'+'}</em></button>`;
    }).join('');
    const old=arena.querySelector('.materialList')?.scrollTop||0;
    const after={...i,plus:i.plus+1};
    arena.innerHTML=`<section class="forge" aria-label="强化装备">
     <header><h2>装备强化 <small>RESONANCE FORGE</small></h2>${btn('leaveForge','返回配装　×')}</header>
     <div class="forgeFace" style="${style(i)}">
       <div class="core">${ring}<div class="subject">${icon(i)}</div>${sockets}</div>
       <div class="forgeLabel"><small>${G.grades[i.q]}　/　主装备</small><h3>${name(i)}</h3>
       <strong>+${i.plus}　<i>→</i>　+${after.plus}</strong>
       <p>${G.gear[i.t][2]}　${mainStat(i)} → ${mainStat(after)}　·　${G.stats[i.m]}　${subStat(i)} → ${subStat(after)}</p></div>
     </div>
     <section class="materials">
       <header><b>选择 +${i.plus} 装备　${n} / 3</b>${btn('fill',n?'清空选择':'自动选材','',!n&&items.length===0)}</header>
       <p>只显示仓库内的同阶装备。自动选材优先使用低品级。</p>
       <div class="materialList">${candidates||`<div>没有 +${i.plus} 的备用装备<br>可卸下同阶装备，或选中主装备后挑战逐层试炼。</div>`}</div>
       <footer><span>晶砂　${p.dust}</span>${btn('supply','换一件 +0 装备　·　'+G.supplyCost+' 晶砂','',p.dust<G.supplyCost)}</footer>
     </section>
     <div class="forgeRisk"><div>${chance}<p>三件材料必定消耗。失败时主装备也会销毁。</p></div>
       ${btn('ignite',n===3?'消耗 3 件　·　强化':'还需 '+(3-n)+' 件 +'+i.plus+' 装备','launch',n!==3)}</div>
    </section>`;
    arena.querySelector('.materialList').scrollTop=old;
  }
  function click(op,n){
    if(phase!=='prepare')return;
    if(op==='fuel'){
      if(selection.includes(n))selection=selection.filter(v=>v!==n);
      else if(selection.length<3)selection.push(n);
      mechanical('guide');render();
    }else if(op==='fill'){
      selection=selection.length?[]:options().slice(0,G.materials).map(i=>i.id);
      mechanical('guide');render();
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
      for(const cell of pane.querySelectorAll('.fuel')){
        const a=cell.getBoundingClientRect(),b=core.getBoundingClientRect();
        const dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+b.height/2-a.y-a.height/2;
        cell.animate([{translate:'0',scale:1},{translate:(-dx*.12)+'px '+(-dy*.12)+'px',offset:.36},
          {translate:dx+'px '+dy+'px',scale:.08,opacity:.1}],{duration:710,easing:'ease-in',fill:'forwards'});
      }
      await wait(690);if(token!==session)return;
      mechanical(won?'rise':'shatter');
      core.classList.add(won?'ignited':'sundered');
      if(!won)ash(hero);
      await wait(won?700:1040);if(token!==session)return;
    }
    phase='settled';
    arena.innerHTML=`<section class="forgeOutcome ${won?'won':'lost'}" role="status" style="${style(i)}">
       <small>装备强化　/　${rate}</small>
       <div class="core">${ring}<div class="subject">${won?icon(i):shattered(i)}</div></div>
       <h2>${won?'强化成功　+'+(i.plus+1):'强化失败'}</h2>
       <p>${name(i)} +${i.plus}${won?' 已升至 +'+(i.plus+1):' 已销毁'}</p>
       <small>3 件 +${i.plus} 材料装备已消耗</small>
       <div>${btn('leaveForge','返回配装','launch')}${won?btn('moreForge','继续强化'):''}</div></section>`;
    arena.querySelector('button').focus({preventScroll:true});
  }
  return {reset,open,render,click,settle,get visible(){return !!phase;}};
}
