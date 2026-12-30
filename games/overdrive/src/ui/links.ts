import {hintFor} from '../bindings'
import {guns,perk,money,type Mod} from '../catalog'
import {activeCore,applyKit,coreIds,cores,eligible,liveries,masteryGoal,readKit,type Core} from '../links'
import {coreRoute,effective,type Profile} from '../profile'
import {licensed,licenses} from '../expedition'
import {authorize} from './front'
import {$,confirmChange,say} from './lobby'

const symbols={
 pulse:'<circle cx="32" cy="32" r="5" fill="currentColor"/><path d="M21 21a16 16 0 0 0 0 22m22 0a16 16 0 0 0 0-22M14 14a26 26 0 0 0 0 36m36 0a26 26 0 0 0 0-36M32 5v11m0 32v11"/>',
 redline:'<path d="M9 51l5-23L31 9l1 24-13 18zm22 0 7-23L55 9l-1 24-13 18zM12 41h14m9 0h13M8 57h35"/>',
 recall:'<path d="M28 10 8 29l20 18V36h7c12 0 18 8 20 18 7-25-5-35-27-35z"/><path d="M17 29 28 19m7 9c8 0 14 3 18 9"/>',
 stasis:'<path d="M14 8h36M14 56h36M18 9v8l10 15-10 15v8M46 9v8L36 32l10 15v8M23 19h18M23 48l9-9 9 9zM5 26v12m54-12v12"/>'
}
const glyph=(id:Core)=>`<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round">${symbols[id]}</svg>`
function dial(id:Core){
 const ticks=Array.from({length:56},(_,i)=>`<path transform="rotate(${i*360/56})" d="M0 -79v${i%7?4:10}"/>`).join('')
 return `<div class="core-dial" aria-hidden="true"><svg viewBox="-95 -95 190 190" fill="none" stroke="currentColor">
    <circle r="62" opacity=".27"/><circle r="87" stroke-dasharray="1 6" opacity=".75"/>
    <g class="dial-ticks" stroke-width="1.6">${ticks}</g>
    <g stroke-width="3"><circle r="69" stroke-dasharray="55 53.38" transform="rotate(-33)"/><circle r="49" stroke-dasharray="6 71" stroke-width="5"/></g>
    <path d="M0 -93 5 -85H-5ZM0 93 5 85H-5Z" fill="currentColor"/>
    <path d="M-92 0h24m136 0h24" stroke-width="2"/>
    </svg>${glyph(id)}</div>`
}
export function drawLinks(body:HTMLElement,p:Profile,id:Core,save:()=>void,playing:boolean,trial:(id:Core)=>void,
 locate:(id:Mod)=>void,refresh:(id:Core,focus:string)=>void){
 const key=hintFor(p.bindings,'KeyX'),def=cores[id],selected=p.core===id,active=activeCore(p),allowed=eligible(p,id)
 const route=coreRoute(p,id),range=licensed(p,'range'),cost=licenses.find(d=>d.id==='range')!.price
 const reward=liveries[id],marks=p.mastery[id]??0
 const menu=coreIds.map((name,i)=>{
   const d=cores[name],owned=eligible(p,name,true)
   return `<button data-core="${name}" style="--link:${d.color}" aria-pressed="${id===name}">${glyph(name)}
     <span><small>0${i+1}　/　${d.role}</small><b>${d.name}</b></span>
     <em>${active===name?'已装配':p.core===name?'已暂停':owned?'可装配':'未解锁'}</em></button>`
 }).join('')
 const needs=def.need.map(([mod,n])=>{
   const v=effective(p,mod),owned=p.levels[mod]??0
   return `<button data-need="${mod}" class="${v>=n?'met':''}" title="查看${perk(mod).name}"><b>${perk(mod).name}</b>
     <span>${v>=n?'✓ Lv.'+v+'　需 '+n:owned>=n?'已调低 · 需 Lv.'+n:'Lv.'+v+' / '+n}　↗</span><i style="width:${Math.min(100,v/n*100)}%"></i></button>`
 }).join('')
 const credits=route.first?`含前置共 ${money(route.total)}　${route.gate?'需过第 '+route.gate+' 关':route.total>p.money?'还差 '+money(route.total-p.money):'赏金已够'}`:
   !allowed?'实战等级不足，启用后仅补到所需等级。':playing?'切换核心会清空充能，保留冷却。':'同时可装配 1 枚核心，切换免费。'
 const equip=route.first?'前往'+perk(route.first).name+' Lv.'+route.goal+' ↗':!allowed?'启用所需等级并装配':selected?'卸下核心':'装配核心'
 const slots=p.kits.map((kit,i)=>{
   const title=kit?(kit.core?cores[kit.core].name:'无联动')+' · '+guns[kit.gun].code:'空方案'
   const edits=kit?Object.keys(kit.tuning).length:0
   const text=kit?edits?edits+' 项手动设定':'跟随已购等级':'保存当前配装'
   return `<div class="kit"><strong>0${i+1}</strong><div><b>${title}</b><small>${text}</small></div>
     ${kit?`<button data-apply="${i}">套用</button>`:''}<button data-store="${i}">${kit?'覆盖':'保存'}</button></div>`
 }).join('')
 body.innerHTML=`<section class="link-bench" style="--link:${def.color}"><nav aria-label="联动核心">${menu}</nav>
  <div class="link-display"><div class="core-art"><small>LINK　/　0${coreIds.indexOf(id)+1}</small>${dial(id)}<b>${def.name}</b>
  <span>${def.role}　·　冷却 ${def.cool} 秒</span></div>
  <div class="link-spec"><div class="link-recipe">${needs}</div>
  <div class="core-trigger"><b>${def.prime}</b><span><kbd>${key}</kbd>${def.action}</span></div>
  <p>${def.tip}</p>
  <div class="link-goal"><span>涂装　<b>${reward.name}</b>　${marks===masteryGoal?'已解锁':marks+' / '+masteryGoal}</span>${reward.goal}</div>
  <small>${credits}</small>
  <div class="link-actions"><button id="equip-core" class="${selected&&allowed?'remove':''}">${equip}</button>
  ${selected&&!allowed?'<button id="clear-core">卸下</button>':''}
  ${playing?'':`<button id="trial-core">${range?'试用核心与涂装':'解锁靶场 · '+money(cost)}</button>`}</div></div></div></section>
  <div class="kit-label"><b>配装方案</b><span>保存当前枪械、已装配核心和实战等级。未调低的强化随购买升级。</span></div>
  <div class="kit-row">${slots}</div>`
 for(const b of body.querySelectorAll<HTMLButtonElement>('[data-core]'))b.onclick=()=>refresh(b.dataset.core as Core,`[data-core="${b.dataset.core}"]`)
 for(const b of body.querySelectorAll<HTMLButtonElement>('[data-need]'))b.onclick=()=>locate(b.dataset.need as Mod)
 function remove(){delete p.core;save();refresh(id,'#equip-core');say('已卸下'+def.name)}
 if(selected&&!allowed)$('clear-core').onclick=remove
 $('equip-core').onclick=()=>{
   if(route.first){locate(route.first);return}
   if(selected&&allowed){remove();return}
   if(!eligible(p,id,true))return
   for(const [mod,n] of def.need)if(effective(p,mod)<n){
     if(p.levels[mod]===n)delete p.tuning[mod]
     else p.tuning[mod]=n
   }
   p.core=id;save();refresh(id,'#equip-core');say('已装配'+def.name+'　·　充能后按 '+key)
 }
 if(!playing)$('trial-core').onclick=async()=>{
   if(!range){
     if(!await authorize(p,'range'))return
     save()
   }
   trial(id)
 }
 for(const b of body.querySelectorAll<HTMLButtonElement>('[data-store]'))b.onclick=async()=>{
   const i=Number(b.dataset.store)
   if(p.kits[i]&&!await confirmChange('覆盖方案 0'+(i+1),'用当前已装配的枪械、联动核心和实战等级替换这一栏。','确认覆盖'))return
   p.kits[i]=readKit(p,p);save();refresh(id,`[data-store="${i}"]`);say('配装方案 0'+(i+1)+' 已保存')
 }
 for(const b of body.querySelectorAll<HTMLButtonElement>('[data-apply]'))b.onclick=()=>{
   const i=Number(b.dataset.apply)
   if(applyKit(p,i)){save();refresh(p.core??id,`[data-apply="${i}"]`);say('已套用方案 0'+(i+1))}
 }
}
