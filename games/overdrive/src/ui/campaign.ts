import {arena} from '../maps'
import {money,sectors} from '../catalog'
import {mission,stageCount,perChapter,rankLabel,sectorCode,clockLabel,legs,fieldRate,type Campaign} from '../campaign'
import {patrolIndex,patrolPrize} from '../campaign'
import {tactic} from '../tactics'
import {chart} from './icons'
import {briefing} from './briefing'

export function campaignPanel(root:HTMLElement,c:Campaign,select:(index:number)=>void){
 const current=mission(c.selected),front=c.selected===c.cleared,complete=c.cleared===stageCount
 const zone=current.zone,place=arena(current.map),plan=tactic(zone),patrol=patrolIndex(c),hunting=patrol===c.selected
 const progress=complete?'全境收复　·　首通 '+clockLabel(c.first):'主线进度　'+c.cleared+' / '+stageCount
 const leg=front?c.checkpoint:0
 const award=Math.round(current.unit*(front?1:.25)*(legs-leg+(current.boss?1:.5)))+(hunting?patrolPrize(c):0)
 root.innerHTML=`<div class="campaign-head">
    <h2>远征航线 <b>${progress}</b></h2>
    <span>${current.boss?'首领招式 · '+plan.boss:plan.title}　·　${hunting?'完成后转战下一张地图':front?'每段首次完成自动存档':'重打保留最高评级'}</span>
    <button type="button" id="open-briefing">战术地图　↗</button>
    ${complete?'<button data-stage="'+patrol+'">巡猎 '+(c.patrols+1)+'　'+mission(patrol).name+' ↗</button>':''}
    ${!complete&&!front?'<button data-stage="'+c.cleared+'">返回当前关 ↗</button>':''}
   </div>
   <div class="campaign-zones">${sectors.map((m,i)=>{
     const open=i*perChapter<=c.cleared,n=Math.min(perChapter,Math.max(0,c.cleared-i*perChapter))
     return `<button data-stage="${Math.min(i*perChapter+perChapter-1,c.cleared)}" ${open?'':'disabled'} aria-pressed="${zone===i}" title="${open?arena(m.id).tip:'通过第 '+(i*perChapter)+' 关后开放'}">
       <i>${sectorCode(i)}</i>${arena(m.id).name}<u style="width:${n/perChapter*100}%"></u></button>`
   }).join('')}</div>
   <div class="campaign-detail">
    <button class="campaign-map" aria-label="查看${place.name}战术地图">${chart(place,'campaign')}<b>${place.en}　↗</b><span>${plan.tip}</span></button>
    <div class="campaign-orders">${Array.from({length:perChapter},(_,i)=>{
      const m=mission(zone*perChapter+i),done=m.index<c.cleared,locked=m.index>c.cleared
      return `<button data-stage="${m.index}" ${locked?'disabled':''} aria-pressed="${m.index===c.selected}" title="${m.plan.join(' → ')}"><small>${sectorCode(m.index)}${m.boss?'　首领':''}</small>
        <b>${m.name}</b><span>${m.index===patrol?'巡猎目标':done?'通关 · '+rankLabel(c.ratings[m.index]):locked?'待解锁':c.checkpoint?'续战 · '+(c.checkpoint+1)+'/5':'当前关'}</span></button>`
    }).join('')}</div>
   </div>
   <div class="campaign-pay"><div>${current.plan.map((name,i)=>'<b class="'+(i===leg?'now':i<leg?'won':'')+'">'+(i<leg?'✓ ':'')+name+'</b>').join('<i>›</i>')}</div>
   <span>${hunting?'巡猎 · 五人强袭':front?'剩余基础任务奖':'重打任务奖 25%'} <strong>+${money(award)}</strong>　·　击杀与支援另计</span></div>`
 for(const b of root.querySelectorAll<HTMLButtonElement>('#open-briefing,.campaign-map'))b.onclick=()=>briefing(place,current,leg,hunting)
 for(const b of root.querySelectorAll<HTMLButtonElement>('[data-stage]'))b.onclick=()=>{
   const index=Number(b.dataset.stage)
   if(index>=0&&index<=Math.min(c.cleared,stageCount-1))select(index)
 }
}
export const freePlayRate=(c:Campaign)=>fieldRate(c.cleared)>1?'远征加成 ×'+fieldRate(c.cleared)+'　·　':''
