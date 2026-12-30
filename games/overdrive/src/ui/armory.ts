import {penetrationLabel,damageScaleAt,rateScaleAt,categories,guns,weapons,colors,perks,perk,money,capacity,loadTime,liveries,liveryIds,type Livery,type WeaponId,type Mod} from '../catalog'
import {buyGun,buyPerk,dividend,dividendPct,incomeMods,quotePerk,effective,finishes,upgradeGoal,pendingGate,applyKit,readKit,type Profile} from '../profile'
import {skins} from '../operations'
import {preview,detachPreview} from './viewer'
import {hex,options} from './panels'
import {$,say,confirmChange} from './lobby'

type Section='boost'|'gun'|'loadout'
export function createArmory(read:()=>Profile,save:()=>void,close:()=>void,playing:()=>boolean){
 const shop=$('shop')
 let category=-1,tab:Section='boost',pick:WeaponId='pistol'
 const nav=(id:Section,label:string,count:string)=>`<button data-tab="${id}" aria-pressed="${tab===id}">${label}<em>${count}</em></button>`
 function render(keep=false,focus=''){
  const p=read(),gun=guns[p.gun],equipped=perks.filter(d=>p.levels[d.id])
  const active=equipped.filter(d=>effective(p,d.id)>0).length
  const scroll=keep?shop.scrollTop:0
  detachPreview()
  shop.innerHTML=`<div class="shop-head"><div><b>强化中心</b><small>${playing()?'对局已暂停 · 关闭后继续战斗':'购买后即时保存　/　按 B 返回'}</small></div><span>赏金 <strong>${money(p.money)}</strong></span><button id="bench-settings" class="secondary">作战设置</button><button class="primary" id="close-shop">${playing()?'继续战斗':'返回大厅'}</button></div>
   <div class="shop-tabs">${nav('boost','战斗强化',equipped.length+'/'+perks.length)}${nav('gun','武器与涂装',p.owned.length+'/'+weapons.length)}${nav('loadout','强化装配',active+' 启用')}</div>
   <div class="armory-banner"><b>${gun.code} · ${gun.name}</b><span>${gun.description}</span><em>${magazine(p)}</em></div>
   <div id="bench-page"></div>`
  shop.classList.remove('hidden')
  const body=$('bench-page')
  $('close-shop').onclick=close
  $('bench-settings').onclick=()=>options(p,save)
  for(const b of shop.querySelectorAll<HTMLButtonElement>('[data-tab]'))b.onclick=()=>{tab=b.dataset.tab as Section;pick=p.gun;render()}
  if(tab==='boost')upgrades(body,p)
  if(tab==='gun')arsenal(body,p)
  if(tab==='loadout')loadout(body,p)
  shop.scrollTop=scroll
  const target=focus?shop.querySelector<HTMLButtonElement>(focus):null
  if(target&&!target.disabled)target.focus({preventScroll:true})
  else $('close-shop').focus({preventScroll:true})
 }
 let batch=1,availableOnly=false
 const applied=effective
 const magazine=(p:Profile)=>applied(p,'clip')>=40?'无限弹药':capacity(p.gun,applied(p,'clip')/10)+' 发　/　换弹 '+loadTime(p.gun,applied(p,'fast')/10,applied(p,'clip')/10).toFixed(2)+' 秒'
 const describe=(d:typeof perks[number],lv:number)=>lv?d.id==='breach'?penetrationLabel(lv/10,read().gun):d.effects[lv-1]?.replace(/^Lv\.\d+\s*/,'')??'—':'已关闭'
 function upgrades(body:HTMLElement,p:Profile){
  const locked=(d:typeof perks[number])=>!!pendingGate(p,d.id)||!!d.req&&(p.levels[d.req[0]]??0)<d.req[1]
  const eligible=(d:typeof perks[number])=>{
   const q=quotePerk(p,d.id,batch)
   return !!q.steps&&q.cost<=p.money
  }
  const filters=(i:number,name:string)=>{
   const pool=perks.filter(d=>i<0||d.category===i)
   return `<button data-category="${i}" aria-pressed="${i===category}">${name} <em>${pool.filter(d=>!!p.levels[d.id]).length}/${pool.length}</em></button>`
  }
  const pool=perks.filter(d=>category===-1||d.category===category),pin=upgradeGoal(p)
  const visible=pool.filter(d=>!availableOnly||eligible(d)).sort((a,b)=>Number(locked(a))-Number(locked(b)))
  const mode=(n:number,label:string)=>`<button data-count="${Number.isFinite(n)?n:'max'}" aria-pressed="${batch===n}">${label}</button>`
  body.innerHTML=`<div class="level-panel"><div class="category-tabs">${filters(-1,'全部')}${categories.map((s,i)=>filters(i,s)).join('')}</div>
   <div class="level-bar"><div class="level-batch" role="group" aria-label="购买级数">${mode(1,'单级')}${mode(10,'十级')}${mode(Infinity,'最大')}</div>
   <span>${batch===1?'点击价格直接升级。':batch===10?'一次升 10 级，接近上限时补满。':'按余额计算这项强化能升的最高等级。'}${batch===1?'':'付款前可确认总价。'}</span>
   <label><input id="level-filter" type="checkbox" ${availableOnly?'checked':''}>仅可购买 <em>${pool.filter(eligible).length}</em></label></div>
   ${pin?`<button class="pin-route" data-jump="${pin.step}"><b>追踪　${pin.name}</b><span>${pin.need?'需过第 '+pin.need+' 关，':''}${pin.locked?'含前置，':''}共需 ${money(pin.total)}　·　${pin.gap?'还差 '+money(pin.gap):'赏金已够'}</span><strong>前往${perk(pin.step).name} ↗</strong></button>`:''}</div>
   <div class="level-list">${visible.map(d=>{
    const lv=p.levels[d.id]??0,max=d.cost.length,req=d.req,seal=locked(d),atMax=lv>=max
    const current=applied(p,d.id),q=quotePerk(p,d.id,batch)
    const to=atMax?max:q.steps?q.to:Math.min(max,lv+(batch===10?10:1))
    const price=q.steps?q.cost:d.cost.slice(lv,to).reduce((sum,v)=>sum+v,0)
    const able=!seal&&!atMax&&q.steps>0&&price<=p.money
    const node=Math.min(max,10*(Math.floor(lv/10)+1))
    const prerequisite=req?perk(req[0]).name+' Lv.'+req[1]:''
    const gate=pendingGate(p,d.id)
    const action=gate?'通过远征第 '+gate+' 关':seal?'需 '+prerequisite:atMax?'已满级':able?'升 '+q.steps+' 级 ↗':'还差 '+money(Math.max(0,price-p.money))
    const next=atMax?describe(d,max):describe(d,to)
    const tag=atMax?'满级效果':!seal&&batch===Infinity&&!q.steps?'下一级':'升至 '+to+' 级'
    return `<article data-perk-card="${d.id}" class="level-card ${lv?'owned':''} ${seal?'sealed':''} ${able?'affordable':''}">
      <div class="level-card-head"><b>${d.name}</b>${atMax?'<span>已满级</span>':`<button data-pin="${d.id}" class="level-pin" aria-pressed="${p.goal===d.id}" aria-label="追踪${d.name}的下一级">${p.goal===d.id?'★ 已追踪':'☆ 追踪'}</button>`}<em>Lv. <strong>${lv}</strong> / ${max}</em></div>
      <div class="level-meter" aria-hidden="true" style="--progress:${100*lv/max}%;--after:${100*to/max}%;--node:${1000/max}%"></div>
      <div class="level-effects"><div><small>实战 ${current?'Lv.'+current:lv?'· 已关闭':'· 未购买'}</small><strong>${current?describe(d,current):lv?'已停用':'无强化'}</strong></div><b>→</b><div><small>${tag}</small><strong>${next}</strong></div></div>
      <p class="level-hint">${d.id==='breach'?guns[p.gun].code+' · ':''}${d.hint}${incomeMods.includes(d.id)?' 远征首通或巡猎胜利另返实战等级投入的 '+dividendPct+'%（当前 +'+money(dividend(p,d.id))+'）。':''}</p>
      <div class="level-node">${atMax?'已完成全部阶段':`<b>Lv.${node}</b>${describe(d,node)}<span>还需 ${money(d.cost.slice(lv,node).reduce((sum,v)=>sum+v,0))}</span>`}</div>
      <div class="level-bottom">${req&&(p.levels[req[0]]??0)<req[1]?`<button class="level-jump" data-jump="${req[0]}">查看前置　↗</button>`:''}
       <button data-perk="${d.id}" class="level-buy" ${seal||atMax?'disabled':''} aria-label="${d.name} ${action} ${atMax?'':money(price)}">
       <span>${action}</span>${!atMax?`<b>${money(price)}</b>`:''}</button></div>
     </article>`
   }).join('')}</div>${visible.length?'':'<div class="empty-rack"><h3>这个分类暂时没有可购买的强化</h3><p>可切换到单级购买，或查看解锁条件和差额。</p><button class="secondary" id="all-levels">查看全部条件</button></div>'}`
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-category]'))b.onclick=()=>{category=Number(b.dataset.category);render(false,`[data-category="${category}"]`)}
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-count]'))b.onclick=()=>{
   batch=b.dataset.count==='max'?Infinity:Number(b.dataset.count)
   render(true,`[data-count="${b.dataset.count}"]`)
  }
  $<HTMLInputElement>('level-filter').onchange=()=>{availableOnly=!availableOnly;render(false,'#level-filter')}
  const reset=body.querySelector<HTMLButtonElement>('#all-levels')
  if(reset)reset.onclick=()=>{availableOnly=false;render(false,'#level-filter')}
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-pin]'))b.onclick=()=>{
   const id=b.dataset.pin as Mod
   if(p.goal===id)delete p.goal
   else p.goal=id
   save();render(true,`[data-pin="${id}"]`)
   say(p.goal?'已追踪'+perk(id).name+'，大厅与战报会显示赏金差额':'已取消追踪')
  }
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-jump]'))b.onclick=()=>{
   const id=b.dataset.jump as Mod
   availableOnly=false;category=perk(id).category??-1;render(false)
   const card=$('bench-page').querySelector<HTMLElement>(`[data-perk-card="${id}"]`)!
   card.scrollIntoView({block:'center'})
   card.classList.add('located')
   card.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true})
  }
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-perk]'))b.onclick=async()=>{
   const id=b.dataset.perk as Mod,d=perk(id),count=batch,q=quotePerk(p,id,count)
   if(!q.steps||q.cost>p.money){
    const gap=(q.steps?q.cost:d.cost[q.from])-p.money
    say(gap>0?'还差 '+money(gap)+' 赏金':'请先完成前置强化');return
   }
   const balance=p.money
   if(count!==1&&!await confirmChange('确认升级　'+d.name,`Lv.${q.from} → Lv.${q.to}　共 ${q.steps} 级\n${describe(d,q.to)}\n支付 ${money(q.cost)}　余额 ${money(balance-q.cost)}`,'确认升级'))return
   if(p!==read()||balance!==p.money||q.from!==(p.levels[id]??0)||!buyPerk(p,id,count)){say('强化状态已变化，请重新选择');render(true);return}
   save();render(true,`[data-perk="${id}"]`);say(d.name+' 已购 Lv.'+p.levels[id]+(p.tuning[id]!==undefined?'　实战保持 Lv.'+effective(p,id):'')+'　−'+money(q.cost))
  }
 }
 function loadout(body:HTMLElement,p:Profile){
  const known=perks.filter(d=>p.levels[d.id])
  const slots=p.kits.map((kit,i)=>{
   const edits=kit?Object.keys(kit.tuning).length:0
   const title=kit?guns[kit.gun].code+' · '+guns[kit.gun].name:'空方案'
   const text=kit?edits?edits+' 项手动设定':'跟随已购等级':'保存当前配装'
   return `<div class="kit"><strong>0${i+1}</strong><div><b>${title}</b><small>${text}</small></div>
     ${kit?`<button data-apply="${i}">套用</button>`:''}<button data-store="${i}">${kit?'覆盖':'保存'}</button></div>`
  }).join('')
  body.innerHTML=`<div class="kit-row">${slots}</div>
   <div class="loadout-head"><p>调低或关闭会保留购买记录。自瞄、锁头和自动扳机需要实战透视 Lv.30，并先显示骨骼。</p><button data-preset="manual">手动瞄准</button><button data-preset="off">全部关闭</button><button data-preset="on">全部启用</button></div>
   <div class="loadout-list">${known.map(d=>{
    const lv=applied(p,d.id),owned=p.levels[d.id]!
    return `<div class="loader" data-load="${d.id}">
     <div class="load-name"><b>${d.name}</b><small>${describe(d,lv)}</small></div>
     <output data-level-value="${d.id}">Lv.${lv} / ${owned}</output>
     <button role="switch" aria-checked="${!!lv}" aria-label="使用${d.name}" data-enable="${d.id}"><i></i></button>
     <div class="load-track"><button data-adjust="-1" aria-label="调低${d.name}">−</button><input type="range" min="0" max="${owned}" value="${lv}" data-level="${d.id}" aria-label="${d.name} 实战等级"><button data-adjust="1" aria-label="调高${d.name}">＋</button></div>
     </div>`
   }).join('')}</div>${known.length?'':'<div class="empty-rack"><h3>尚未购买强化</h3><p>击倒机兵获取赏金，在战斗强化中购买第一项「透视」。</p><button id="browse" class="primary">查看强化</button></div>'}`
  const tune=(id:Mod,lv:number)=>{if(lv===p.levels[id])delete p.tuning[id];else p.tuning[id]=lv}
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-store]'))b.onclick=async()=>{
   const i=Number(b.dataset.store)
   if(p.kits[i]&&!await confirmChange('覆盖方案 0'+(i+1),'用当前枪械和实战等级替换这一栏。','确认覆盖'))return
   p.kits[i]=readKit(p,p);save();render(true,`[data-store="${i}"]`);say('配装方案 0'+(i+1)+' 已保存')
  }
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-apply]'))b.onclick=()=>{
   const i=Number(b.dataset.apply)
   if(applyKit(p,i)){save();render(true,`[data-apply="${i}"]`);say('已套用方案 0'+(i+1))}
  }
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-preset]'))b.onclick=()=>{
   if(!known.length)return
   for(const d of known){
    if(b.dataset.preset==='manual'&&!['lock','trigger','magnet','head'].includes(d.id))continue
    tune(d.id,b.dataset.preset==='on'?p.levels[d.id]!:0)
   }
   save();render(true,`[data-preset="${b.dataset.preset}"]`)
  }
  for(const row of body.querySelectorAll<HTMLElement>('[data-load]')){
   const id=row.dataset.load as Mod,owned=p.levels[id]!,d=perk(id)
   const slider=row.querySelector<HTMLInputElement>('[data-level]')!,power=row.querySelector<HTMLButtonElement>('[data-enable]')!
   const steps=row.querySelectorAll<HTMLButtonElement>('[data-adjust]')
   let previous=applied(p,id)||owned
   function set(level:number,store:boolean){
    const v=Math.max(0,Math.min(owned,Math.round(level)))
    if(v)previous=v
    tune(id,v);slider.value=String(v)
    row.querySelector('output')!.textContent='Lv.'+v+' / '+owned
    row.querySelector('small')!.textContent=describe(d,v)
    power.setAttribute('aria-checked',String(!!v))
    steps[0].disabled=!v;steps[1].disabled=v===owned
    shop.querySelector('[data-tab="loadout"] em')!.textContent=known.filter(t=>applied(p,t.id)>0).length+' 启用'
    shop.querySelector('.armory-banner em')!.textContent=magazine(p)
    if(store)save()
   }
   slider.oninput=()=>set(slider.valueAsNumber,false)
   slider.onchange=()=>set(slider.valueAsNumber,true)
   power.onclick=()=>set(applied(p,id)?0:previous,true)
   for(const b of steps)b.onclick=()=>set(applied(p,id)+Number(b.dataset.adjust),true)
   steps[0].disabled=!applied(p,id);steps[1].disabled=applied(p,id)===owned
  }
  const browse=body.querySelector<HTMLButtonElement>('#browse')
  if(browse)browse.onclick=()=>{tab='boost';category=-1;availableOnly=false;render()}
 }
 function arsenal(body:HTMLElement,p:Profile){
  const gun=guns[pick],own=p.owned.includes(pick),current=p.gun===pick
  const idx=weapons.indexOf(pick),prev=weapons[idx-1]
  const locked=!own&&!!prev&&!p.owned.includes(prev)
  const label=current?'正在使用':own?'装备':locked?'先解锁 '+guns[prev].name:p.money<gun.price?'还差 '+money(gun.price-p.money):'购买并装备　'+money(gun.price)
  const paint=p.livery?liveries[p.livery]:skins[p.ops.paint],paints=finishes(p)
  const clip=applied(p,'clip')/10,rate=rateScaleAt(applied(p,'rate')/10),power=damageScaleAt(applied(p,'power')/10)
  const stats=[['实战伤害',+(gun.damage*power).toFixed(1)+(gun.pellets?' × '+gun.pellets:'')],['射速',Math.round(gun.rpm*rate)+' RPM'],['弹匣',clip>=4?'∞':capacity(pick,clip)+' 发'],['换弹',clip>=4?'无需换弹':loadTime(pick,applied(p,'fast')/10,clip).toFixed(2)+' s'],['射程',gun.range+' m'],['击杀',p.weaponKills[pick]??0]]
  body.innerHTML=`<div class="weapon-bench"><div class="gun-list">${weapons.map((id,i)=>`<button data-gun="${id}" aria-pressed="${pick===id}"><span>0${i+1}</span><b>${guns[id].name}</b><small>${id===p.gun?'已装备':p.owned.includes(id)?guns[id].code:money(guns[id].price)}</small></button>`).join('')}</div>
   <div id="gun-preview" class="turntable"><small>${gun.code}　/　${gun.type}</small><b>${paint?.name??paints[p.accent].name}</b><em>拖动旋转　·　双击复位</em></div>
   <div class="gun-spec"><h2>${gun.name}</h2><p>${gun.description}<br>穿墙${applied(p,'breach')?'实战 '+penetrationLabel(applied(p,'breach')/10,pick):'满级 '+penetrationLabel(5,pick)}</p><div>${stats.map(([k,v])=>`<span>${k}<b>${v}</b></span>`).join('')}</div><button id="take-gun" class="primary" ${current||locked?'disabled':''}>${label}</button></div></div>
   <h3>图案涂装 <small>适用于全部枪械</small></h3>
   <div class="finish-grid patterns">${liveryIds.map(id=>{
     const c=liveries[id]
     return `<button data-livery="${id}" class="swatch" aria-pressed="${id===p.livery}" style="--accent:${hex(c.accent)}">
       <i style="background:linear-gradient(115deg,${hex(c.ink)} 28%,${hex(c.plate)} 28% 68%,var(--accent) 68%)"></i><b>${c.name}</b>
       <small>${p.livery===id?'已装备':'点击装备'}</small></button>`
   }).join('')}</div>
   <h3>战绩涂装 <small>${paints.filter(s=>s.open).length} / ${paints.length}　·　颜色适用于所有枪械</small></h3><div class="finish-grid">${paints.map((s,i)=>`<button data-finish="${i}" class="swatch" style="--accent:${hex(s.value)}" aria-pressed="${!paint&&i===p.accent}" ${s.open?'':'disabled'}><i></i><b>${s.name}</b><small>${s.open?(!paint&&i===p.accent?'已装备':'点击装备'):s.label+' '+s.count+'/'+s.goal}</small></button>`).join('')}</div>
   ${p.ops.skins.length?`<h3>补给涂装 <small>${p.ops.skins.length} / ${skins.length}</small></h3><div class="finish-grid">${p.ops.skins.map(i=>`<button class="swatch" data-loot="${i}" aria-pressed="${p.ops.paint===i}" style="--accent:${hex(skins[i].accent)}"><i style="background:linear-gradient(115deg,${hex(skins[i].ink)} 28%,${hex(skins[i].plate)} 28% 68%,var(--accent) 68%)"></i><b>${skins[i].name}</b><small>${p.ops.paint===i?'已装备':'点击装备'}</small></button>`).join('')}</div>`:''}`
  preview($('gun-preview'),pick,paint?.accent??colors[p.accent].value,paint)
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-gun]'))b.onclick=()=>{pick=b.dataset.gun as WeaponId;render(true,`[data-gun="${pick}"]`)}
  $('take-gun').onclick=()=>{
    if(!own&&p.money<gun.price){say('还差 '+money(gun.price-p.money)+' 赏金');return}
    if(buyGun(p,pick)){save();render(true);say('已装备 '+gun.name)}
  }
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-livery]'))b.onclick=()=>{
    const id=b.dataset.livery as Livery
    p.livery=id;p.ops.paint=-1
    save();render(true,`[data-livery="${id}"]`);say('已装备'+liveries[id].name)
  }
  for(const b of body.querySelectorAll<HTMLButtonElement>('[data-finish],[data-loot]'))b.onclick=()=>{
    if(b.dataset.finish!==undefined){const i=Number(b.dataset.finish);if(!paints[i]?.open)return;p.accent=i;p.ops.paint=-1}
    else{const i=Number(b.dataset.loot);if(!p.ops.skins.includes(i))return;p.ops.paint=i}
    delete p.livery;save();render(true);say('已更换枪械涂装')
  }
 }
 return {show:(section?:Section)=>{tab=section??'boost';category=-1;batch=1;availableOnly=false;pick=read().gun;render()},hide:()=>{detachPreview();shop.classList.add('hidden')}}
}
