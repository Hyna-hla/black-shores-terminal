import type {Profile} from '../profile'
import {money} from '../catalog'
import {gearFor,ordnance,commissions,honors,licenses,purchase,licensed,research,researchGear,weaponTech,veteran,type License} from '../expedition'
import type {Operation} from '../operations'
import {type Vec} from '../space'
import {type Commander,strikeRadius} from '../art/gadgets'
import {dangerAt} from '../trajectory'
import {$,say,confirmChange} from './lobby'

export async function authorize(p:Profile,id:License){
 const item=licenses.find(d=>d.id===id)
 if(!item)return false
 if(licensed(p,id))return true
 const count=honors(p)
 if(count<item.need){say('还需完成 '+(item.need-count)+' 项战术委托');return false}
 if(p.money<item.price){say('解锁'+item.name+'还差 '+money(item.price-p.money));return false}
 const isRelay=id==='relay'
 const reward=isRelay?'八把枪各完成三次有效击杀，每胜永久增加 2% 击杀赏金，前 10 胜生效。配枪仅当局可用。':id==='siege'?'挑战五波机兵与首领，每次通关永久增加 5% 击杀赏金，前 10 胜生效。':id==='range'?'可在靶场借用全套武器，训练不发赏金，不解锁实战武器。':id==='guard'?'守住三轮信标中的两轮即可获胜。':id==='clash'?'与七名机兵混战 45 秒，争夺击杀榜第一。':id==='endless'?'单命挑战连杀纪录，击杀赏金即时到账。':''
 if(!await confirmChange('解锁'+item.name,reward+'永久解锁需要 '+money(item.price)+' 赏金，确认后余额为 '+money(p.money-item.price)+'。','购买并选择'))return false
 return purchase(p,id)
}
const strong=(str:string)=>'<b>'+str+'</b>'
const symbols=[
 '<path d="m21 8 4 5m-8 1 8-6 4 5-7 6M8 13l10 12M5 19l7 9M12 9l10 12M5 19l3-6 5-4 7 2 5 8-3 5-8 4-6-2z"/>',
 '<path d="M15 3 6 18h9l-1 11 12-17h-9l2-9Zm-9 4-3 4m23 13 3-4"/>',
 '<path d="M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z"/>'
]
export function fieldPanel(p:Profile,save:()=>void){
 const dialog=$<HTMLDialogElement>('commissions')
 const render=()=>{
   const list=commissions(p),n=honors(p),gear=gearFor(p),level=p.ops.field.rank,tech=weaponTech(level),price=research[level]
   const summary=(rank:number)=>{
     const t=weaponTech(rank)
     return '伤害 ×'+t.force+'　冷却 −'+Math.round((1-t.cooldown)*100)+'%　协同赏金 +'+t.reward+'%'
   }
   const notes=['中心 '+165*tech.force+' 伤害，随距离衰减，掩体可挡住爆炸。','造成 '+35*tech.force+' 伤害，瘫痪机兵 '+(3+tech.extraStun).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')+' 秒，首领停顿 1 秒。','在落点建立 5 秒修复区，每秒恢复 '+2*tech.heal+' HP。']
   dialog.innerHTML=`<div class="panel-head"><h2>战术委托</h2><span>赏金　<b>${money(p.money)}</b></span><button id="field-back">关闭　×</button></div>
     <div class="field-head"><b>战术装备</b><span>按住 G 查看落点，松开投掷。H 切换已购装备，共享冷却。</span></div>
     <div class="gear-row">${ordnance.map((g,i)=>{
       const open=licensed(p,g.id),active=gear===i,lock=g.need>n
       return `<div class="gear-card ${active?'chosen':''}" style="--gear:#${g.color.toString(16).padStart(6,'0')}">
         <div><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">${symbols[i]}</svg><b>${g.name}</b><small>${+(g.cooldown*tech.cooldown).toFixed(2)} 秒冷却</small></div>
         <p>${notes[i]}</p><button data-gear="${i}" ${active||!open&&lock?'disabled':''}>${active?'已装备':open?'切换装备':(lock?'完成 '+g.need+' 项委托　':'购买　')+money(g.price)}</button></div>`
     }).join('')}</div>
     <div class="research"><div><b>战术精研　Lv.${level} / 5</b><span>${summary(level)}</span><p>投掷命中或有效治疗后的 6 秒获得额外赏金。${price?'下一级　'+summary(level+1):'已完成全部精研。'}</p></div>
       <button id="research" ${!price||gear<0||n<(level+1)*2?'disabled':''}>${!price?'已满级':(gear<0?'先购买装备':n<(level+1)*2?'需 '+(level+1)*2+' 项委托':'提升精研')+'<br>'+money(price)}</button></div>
     <div class="field-head"><b>常驻委托　${n} / ${list.length}</b><span>接力 ${Math.min(10,p.ops.records.relay?.wins??0)}/10 胜 × 2%　·　突围 ${Math.min(10,p.ops.field.cleared)}/10 胜 × 5%　·　永久击杀赏金 +${veteran(p)}%</span></div>
     <div class="task-row">${list.map((c,i)=>`<div class="task ${c.done?'achieved':''}"><i>${c.done?'✓':String(i+1).padStart(2,'0')}</i><span>${strong(c.name)}<small>${c.desc}</small></span><em>${c.count} / ${c.goal}</em><u style="width:${100*c.count/c.goal}%"></u></div>`).join('')}</div>`
   $('field-back').onclick=()=>dialog.close()
   $('research').onclick=async()=>{
     if(p.money<price){$('research').textContent='还差 '+money(price-p.money);return}
     if(!await confirmChange('精研至 Lv.'+(level+1),summary(level+1)+'。花费 '+money(price)+' 赏金，剩余 '+money(p.money-price)+'。','确认精研'))return
     if(researchGear(p)){save();render()}
   }
   for(const b of dialog.querySelectorAll<HTMLButtonElement>('[data-gear]'))b.onclick=async()=>{
     const i=Number(b.dataset.gear),item=ordnance[i]
     if(!licensed(p,item.id)&&p.money<item.price){
       b.textContent='还差 '+money(item.price-p.money)
       return
     }
     if(!await authorize(p,item.id))return
     p.ops.field.gear=i;save();render()
   }
 }
 render();dialog.showModal()
}

const set=(el:HTMLElement,s:string)=>{if(el.textContent!==s)el.textContent=s}
export class FrontHUD {
 private gauge=$('gadget-readout')
 private guide=$('throw-guide')
 private boss=$('boss-banner')
 private evasion=$('boss-evade')
 private cards=$('draft')
 private cache=''
 private bar=this.boss.querySelector('i')!
 private value=this.boss.querySelector('span')!
 refresh(o:Operation,gear:number,t:number,ready:number,throwing:boolean,unit:{alive:boolean;hp:number;maxHp?:number}|undefined,chief:Commander|undefined,etime:number,player:Vec){
   this.gauge.hidden=gear<0
   this.guide.hidden=!throwing
   if(gear>=0){
     const g=ordnance[gear],remain=ready-t
     this.gauge.style.setProperty('--device','#'+g.color.toString(16).padStart(6,'0'))
     const state=throwing?'预瞄中':remain>0?remain.toFixed(1)+' s':'就绪'
     const bonus=o.tacticalUntil>o.elapsed?'　协同 +'+weaponTech(o.profile.ops.field.rank).reward+'% '+(o.tacticalUntil-o.elapsed).toFixed(1)+'s':''
     const next=`<kbd>G</kbd><b>${g.name}</b><span>${state}${bonus}</span>`
     if(this.cache!==next){this.gauge.innerHTML=next;this.cache=next}
     if(throwing)set(this.guide,'松开 G 投掷　·　'+g.name+'　/　半径 '+g.radius+' 米')
   }
   const show=!!chief&&o.run.finalWave&&unit?.alive
   this.boss.hidden=!show;this.evasion.hidden=!show||!chief?.target
   if(!show||!unit||!chief)return
   const hp=Math.ceil(unit.hp),max=unit.maxHp??hp
   this.boss.classList.toggle('shielded',o.run.locked)
   set(this.value,o.run.locked?'蓝圈破盾　'+Math.floor(100*o.run.capture/1.2)+'%':(hp<max/2?'暴走　':'')+hp+' / '+max)
   this.bar.style.transform='scaleX('+Math.max(0,hp/max)+')'
   if(chief.target){
     const danger=dangerAt(player,chief.target,strikeRadius)
     this.evasion.classList.toggle('safe',!danger)
     set(this.evasion,(danger?'轰击将至　移出红圈':'已离开打击区')+'　'+chief.eta(etime).toFixed(1)+' s')
   }
 }
 draft(op:Operation,hp:number){
   const r=op.run
   this.cards.innerHTML=`<article><div class="draft-meta">BREAKOUT　 /　WAVE 0${r.cleared} <span>生命　${hp} → ${Math.min(100,hp+32)}</span></div>
   <h2>第 ${r.cleared} 波清除 <em>选择本场强化</em></h2>
   <p>下一波　${r.wave.name}　·　${r.wave.count} 名机兵　/　恢复 32 HP，补满弹匣和投掷物</p>
   <div>${r.offer.map((d,i)=>`<button data-draft="${i}"><kbd>${i+1}</kbd><i>${d.symbol}</i><b>${d.name}</b><span>${d.desc}</span></button>`).join('')}</div>
   <footer>点击卡片或按数字键 1 – 3 继续　·　选择期间战局暂停${r.chosen.length?'<br>已装配　'+r.chosen.map(c=>c.name).join('　/　'):''}</footer></article>`
   this.cards.hidden=false
 }
 dismiss(){this.cards.hidden=true;this.cards.replaceChildren()}
 dispose(){
   this.dismiss()
   this.gauge.hidden=this.guide.hidden=this.evasion.hidden=this.boss.hidden=true
 }
}
