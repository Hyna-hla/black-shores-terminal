import {Vector3,type PerspectiveCamera} from 'three'
import {type Vec,distance,relativeBearing,clamp} from '../space'
import {guns,money,playTime,qualityGainAt,weapons,type WeaponId} from '../catalog'
import {aliases,modes,order,place,type Operation,type Result,type Round,type Row,writeTime} from '../operations'
import {$} from './lobby'
import {Radio,recapSeconds,type IncomingDamage} from '../engagement'
import {silhouette} from './icons'
import type {Calibration} from '../calibration'
import {comparison} from './calibration'
import type {Guidance} from '../guidance'
import {tactic,offSight,sniperHold,callTime,orderTime,type Order} from '../tactics'
import {clockLabel,stageCount,supportLimit,supportRate} from '../campaign'

type Unit={alive:boolean;respawn:number;body:Vec;id:number}
type Attacker=Unit&{aimAt:number;aimSpot?:Vec;laserLock:boolean;target:number}
const bearing=(pos:Vec,eye:Vec,yaw:number)=>{
 const a=relativeBearing(pos,eye,yaw),d=Math.abs(a)
 return d<.38?'↑ 正前':d>2.75?'↓ 身后':d<1.8?(a<0?'← 左侧':'右侧 →'):(a<0?'↙ 左后':'右后 ↘')
}
function threat(id:string){
 const root=$(id)
 return {root,title:root.querySelector('b')!,value:root.querySelector('span')!,fill:root.querySelector('i')!}
}
const set=(el:HTMLElement,value:string)=>{if(el.textContent!==value)el.textContent=value}
const point=new Vector3()
const fmt=(v:number)=>Math.max(0,v).toFixed(1)
const codes=['A','B','C']
const script=(id:number)=>aliases[id]??'机兵 '+id
const formatRate=(hits:number,shots:number)=>shots?Math.round(hits/shots*100)+'%':'—'
const badges=(items:[string,number][])=>items.map(([tag,n])=>`<span>${tag} <strong>×${n}</strong></span>`).join('')
function board(rows:Row[],death?:(id:number)=>string){
 return `<div class="score-grid"><div class="score-line labels"><span>名次</span><span>代号</span><span>击杀</span><span>阵亡</span><span>爆头</span></div>${order(rows).map(r=>`<div class="score-line ${!r.id?'mine':''}"><i>${String(place(rows,r)).padStart(2,'0')}</i><b>${r.name} <small>${death?.(r.id)??''}</small></b><strong>${r.kills}</strong><span>${r.deaths}</span><span>${r.heads}</span></div>`).join('')}</div>`
}
function rounds(list:Round[]){
 return `<div class="round-lines">${list.map(r=>`<div class="round-line ${r.win?'held':'lost'}"><b>${codes[r.point-1]}</b><div><strong>${r.perfect?'完美防守':r.win?'守住信标':'防线失守'}</strong><small>${r.reason}　·　击杀 ${r.kills}</small></div><em>${r.cash?'+'+money(r.cash):'—'}</em></div>`).join('')}</div>`
}
export function showReport(r:Result,bank:number,pin?:ReturnType<typeof import('../profile').upgradeGoal>){
 const survival=r.mode==='endless',guard=r.mode==='guard',who=r.rows.find(v=>!v.id)!
 const relay=r.mode==='relay',siege=r.mode==='siege'
 const c=r.campaign
 const outcome=c?(c.first?'全境收复':'任务完成'):relay?(r.won?'接力完成':'接力超时'):siege?(r.won?'突围成功':'突围中断'):survival?'猎场结算':r.draw?'平局':r.won?(guard?'防守成功':'行动胜利'):(guard?'防线失守':'惜败')
 const root=$('report')
 root.hidden=false;root.scrollTop=0
 const lines=(name:string,n:number)=>`<div><span>${name}</span><strong>+${money(n)}</strong></div>`
 const total=r.cash-r.style-r.objective-r.victory
 const progress=relay?`<div class="leg-grid">${weapons.map((id,i)=>`<div class="${r.journey.splits[i]?'cleared':''}"><span>0${i+1}　${guns[id].name}</span><b>${r.journey.splits[i]?r.journey.splits[i].seconds.toFixed(1)+' s':'—'}</b></div>`).join('')}</div>`:
 `<div class="surge-progress">${[1,2,3,4,5].map(n=>`<b class="${n<=r.journey.cleared?'cleared':''}">${n===5?'首领':'0'+n}</b>`).join('')}</div><div class="badge-row">${r.journey.choices.map(s=>'<span>'+s+'</span>').join('')}</div>`
 const table=c?`<div class="surge-progress">${c.plan.map(task=>'<b class="cleared">'+task+'</b>').join('')}</div>
 <div class="task-win">远征 ${c.cleared} / ${stageCount}　·　本关阵亡 ${c.deaths} 次　·　${c.rating} 级${c.first?'　·　首通 '+clockLabel(c.first):''}</div>
 <p class="muted">本次支援 ${c.support} 次。${c.patrol?'巡猎赏金已到账，下一战区已标记。':c.first?'新挑战「巡猎」已开放，沿航线迎战五人强袭。':'整关无阵亡为 S，阵亡 1–3 次为 A。重打保留最高评级。'}</p>`:relay||siege?progress:r.mode==='clash'||r.mode==='duel'?board(r.rows):guard?rounds(r.rounds):`<div class="endless-line"><strong>${who.kills}</strong> 击杀　·　单命爆头最高 ${r.bestHeads} 次</div>`
 const record=survival?'生存时间':'作战时间'
 $('report-content').innerHTML=`<div class="report-title"><div><p class="kicker">AFTER ACTION　/　${modes[r.mode].code}</p><h2>${outcome}<small>${r.reason}</small></h2></div><div class="report-loc">${r.map}　/　${modes[r.mode].name}<br>${record}　<b>${playTime(Math.round(r.time))}</b></div></div>
 <div class="report-metrics">${[['击杀',who.kills],['阵亡',who.deaths],['爆头',who.heads],['命中率',formatRate(r.hits,r.shots)],['最高连杀',r.top],['最高多杀',r.multi>=2?r.multi:'—']].map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
 <div class="report-grid"><div class="report-ranks"><h3>${c?'战区远征':relay?'各段用时':siege?'突围进度':guard?'回合结果':survival?'生存记录':'本局排名'}${r.newTime?'<em>个人最快通关</em>':r.high?'<em>个人击杀新高</em>':''}</h3>${table}
 <div class="badge-row">${badges(r.badges)||'<span>瞄准头盔可造成双倍伤害</span>'}</div>${r.medals.length?'<div class="task-win">完成委托　'+r.medals.join('　·　')+'</div>':''}</div>
 <div class="report-pay"><h3>赏金结算</h3>${lines('击杀与品质',total)}${lines('技巧加成',r.style)}${c?lines('本次任务奖',r.objective-c.dividend)+(c.dividend?lines('收益强化分红',c.dividend):''):guard?lines('守点奖励',r.objective):survival?'':lines('胜利奖励',r.victory)}
 <div class="sum"><span>本局收入</span><b>+${money(r.cash)}</b></div><div class="bank"><span>可用余额</span><strong>${money(bank)}</strong></div>
 ${pin?`<button id="report-goal" class="pin-route"><b>${pin.name}</b><span>${pin.need?'第 '+pin.need+' 关开放':pin.gap?'差 '+money(pin.gap):'赏金已够'} ↗</span></button>`:''}
 ${r.growth?`<div class="task-win">永久击杀赏金 +${r.growth}%　累计 +${r.boost}%</div>`:''}
 ${r.drops?`<button class="reward-case" id="report-case">获得涂装箱 × ${r.drops}　打开 →</button>`:''}</div></div>`
 $('retry').textContent=(c?c.next:'再来一局')+'　空格 ↗'
 $('retry').focus({preventScroll:true})
}
export class MatchHUD {
 private feedItems:{time:number;el:HTMLElement}[]=[]
 private rewardItems:{time:number;el:HTMLElement}[]=[]
 private lastDraw=-10
 private showUntil=0
 private roster=false
 private marker=$('site-pin')
 private review=$('drill-review')
 private routeHint=$('route-hint')
 private grid=$('paper-status')
 paper(gap:number){
   this.grid.hidden=!gap
   if(!gap)return
   set(this.grid.firstElementChild as HTMLElement,'墙距 '+gap.toFixed(1)+' m　每格 10 cm')
   this.grid.classList.toggle('fitted',!!this.bench?.fitted)
   this.grid.lastElementChild!.toggleAttribute('hidden',!this.bench?.count)
 }
 private way=$('walk-hint')
 private needle=this.way.querySelector('i')!
 private directions=this.way.querySelector('b')!
 guide(path:Guidance,pos:Vec,yaw:number,hidden:boolean){
   const route=path.path
   this.way.hidden=!route||hidden
   if(!route||hidden)return
   let corner=1
   while(corner<route.points.length-1&&distance(pos,route.points[corner])<.55)corner++
   this.needle.style.transform='rotate('+relativeBearing(route.points[corner],pos,yaw)+'rad)'
   set(this.directions,path.destination+'　步行约 '+Math.max(1,Math.round(route.metres))+' m')
 }
 route(text:string){this.routeHint.hidden=!text;set(this.routeHint,text)}
 private state=$('match-state')
 private feedRoot=$('feed')
 private info=$('brief-message')
 private enemyPin=$('breach-pin')
 private overlay=$('field-ranking')
 private roundMessage=''
 private units:Unit[]=[]
 private map:string
 private lastWriter=0
 private lastSecond=-10
 private radio=new Radio()
 private radioUntil=0
 private radioLine=$('radio-line')
 private speed=$('field-boost')
 private order=threat('order-call')
 private sight=threat('sniper-alert')
 private fatal=$('last-hit')
 fall(kind:string,source:Vec,camera:PerspectiveCamera,yaw:number,tip:string,damage:ReturnType<IncomingDamage['recap']>){
   const eye=camera.position,angle=relativeBearing(source,eye,yaw)
   const {hits,loss,others,otherLoss}=damage
   const crossfire=others?'另有 '+others+' 人　−'+otherLoss+' HP':''
   this.fatal.style.setProperty('--source',angle+'rad')
   this.fatal.innerHTML=`<div class="fall-dial" aria-hidden="true"><i></i></div>
     <div class="fall-detail">
       <div><strong>${kind}</strong>　${bearing(source,eye,yaw)}　${Math.round(distance(source,eye))} m</div>
       <div class="fall-hits">近 ${recapSeconds} 秒　${hits} 次命中　<em>−${loss} HP</em>${crossfire?'<small>'+crossfire+'</small>':''}</div>
     </div>
     <div class="fall-tip">${tip}</div>`
 }
 threats(camera:PerspectiveCamera,yaw:number,t:number,enemies:Attacker[],rally:Order<Unit>|undefined,hidden:boolean){
   const eye=camera.position,order=this.order,sight=this.sight
   order.root.hidden=hidden||!rally
   if(!hidden&&rally){
     const calling=t<rally.issued,left=(calling?rally.issued:rally.until)-t
     order.root.classList.toggle('issued',!calling)
     set(order.title,bearing(rally.leader.body,eye,yaw)+'　'+rally.order+(calling?'准备':'中'))
     set(order.value,fmt(left)+' s')
     set(order.root.querySelector('small')!,calling?'打头、击杀或干扰紫标抢断':'击杀或干扰紫标解除')
     order.fill.style.transform='scaleX('+clamp(left/(calling?callTime:orderTime),0,1)+')'
   }
   let next:Attacker|undefined,n=0
   if(!hidden)for(const e of enemies){
     if(!e.alive||!e.laserLock||e.target!==0||e.aimAt<=t)continue
     n++
     if(!next||e.aimAt<next.aimAt)next=e
   }
   sight.root.hidden=!next
   if(!next)return
   const left=next.aimAt-t,locked=left<=sniperHold
   const clear=locked&&next.aimSpot&&offSight(next.body,next.aimSpot,eye)
   sight.root.classList.toggle('locked',locked)
   sight.root.classList.toggle('clear',!!clear)
   set(sight.title,bearing(next.body,eye,yaw)+' 狙击'+(n>1?' ×'+n:''))
   set(sight.value,(clear?'已错开':locked?'快横移':'横移或打头')+'　'+fmt(left)+' s')
   sight.fill.style.transform='scaleX('+clamp(left/sniperHold,0,1)+')'
 }
 overdrive(t:number,until:number,counter:boolean){
   this.speed.hidden=t>=until||!$('match-alert').hidden
   if(!this.speed.hidden)set(this.speed,(counter?'抢断成功　':'')+'射速 +25%　'+fmt(until-t)+'s')
 }
 respond(id:number,tags:string[],time:number){
   const o=this.op
   if(!o.profile.opts.chat)return
   const line=this.radio.react(time,tags,o.streak,o.chain)
   if(!line)return
   this.radioLine.innerHTML=`<b>${script(id)}</b>　${line}`
   this.radioUntil=time+3.55
 }
 constructor(private op:Operation,map:string,private bench?:Calibration){
   this.map=map
   this.grid.hidden=this.way.hidden=this.radioLine.hidden=true
   $('hud').dataset.mode=op.mode
   $('sector-name').textContent=map
   $('mode-tag').textContent=op.spec.name
   $('status').textContent=op.mode==='range'?'0 抢断练习　T 重置　Esc 返回':'Tab 计分板　M 地图　P 暂停'
   $('match-alert').hidden=$('field-ranking').hidden=this.marker.hidden=this.enemyPin.hidden=this.info.hidden=true
   $('defend-meter').hidden=op.mode!=='guard'&&!op.campaign
   $('kill-rewards').replaceChildren();this.feedRoot.replaceChildren()
   $('chain-readout').textContent=''
   $('range-strip').replaceChildren()
   $('range-strip').hidden=op.mode!=='range'
   $('lives').hidden=true
   $('mode-tag').hidden=op.mode==='range'
   const instructions={
     campaign:'击杀或占点传输信号　·　爆头或快速连杀提速 20%',
     duel:'击杀领先获胜　·　阵亡后自动重返战场',
     relay:'每把枪击杀 3 人晋级　·　近战和投掷物不晋级',
     siege:'清除整波机兵后选择强化　·　最后击败破潮者',
     guard:'守住 A 点　·　进圈争夺，击倒写入者可打断',
     clash:'青色十字修复装甲　·　金色箭头提高射速',
     endless:'一命挑战　·　击杀即得赏金',
     range:'1 – 8 试枪　·　身后有试射墙　·　按住 Tab 查看弹着'
   }
   this.notice(instructions[op.mode],0,3.4)
 }
 weapon(id:WeaponId,ids:readonly WeaponId[]){
   const gun=guns[id]
   $('weapon-title').textContent=gun.code+'  /  '+gun.name
   $('weapon-outline').innerHTML=silhouette(id)
   if(this.op.mode==='range'){
     $('range-strip').innerHTML=ids.map((key,i)=>`<span class="${key===id?'current':''}"><i>${i+1}</i>${guns[key].name}</span>`).join('')
   }
 }
 table(on:boolean){
   // A press can land between simulation frames. Never expose the old gun,
   // score or target sheet while waiting for this frame's data.
   this.roster=on;this.lastDraw=-10
   if(!on)this.overlay.hidden=true
 }
 private drawTable(t:number,enemies:Unit[],enemyTime:number,respawn:number){
   const o=this.op
   const death=(id:number)=>{
     if(!id)return respawn>t?'重返 '+fmt(respawn-t)+'s':''
     const unit=enemies[id-1]
     return !unit.alive&&Number.isFinite(unit.respawn)?'重返 '+fmt(unit.respawn-enemyTime)+'s':''
   }
   const metric=(name:string,value:string|number)=>`<div><span>${name}</span><strong>${value}</strong></div>`
   const c=o.campaign,techniques=o.techniques
   const detail=c?`<div class="badge-row"><span>本段支援 ${c.support}　·　任务奖 +${Math.round(Math.min(supportLimit,c.support)*supportRate*100)}%</span>${o.run.chosen.map(v=>'<span>'+v.name+(v.code==='rescue'&&o.run.rescued?' · 已用':'')+'</span>').join('')}</div>`:''
   const paired=this.bench&&!o.drill,paper=paired&&this.bench!.sheet>=0
   const table=paired?comparison(this.bench!,o.profile.gun):o.timed?board(o.rows,death):o.mode==='guard'?rounds(o.rounds):o.mode==='relay'?`<div class="leg-grid">${weapons.map((id,i)=>`<div class="${o.run.splits[i]!==undefined?'cleared':''}"><span>0${i+1}　${guns[id].name}</span><b>${o.run.splits[i]!==undefined?'已完成':i===o.run.splits.length?'进行中':'—'}</b></div>`).join('')}</div>`:o.mode==='siege'?`<div class="badge-row">${o.run.chosen.map(c=>'<span>'+c.name+'</span>').join('')}</div>`:''
   const title=c?c.spec.code+'　'+c.spec.name:o.spec.name
   const phase=c?`<div class="phase-track">${c.spec.plan.map((v,i)=>`<span class="${i===c.leg?'active':i<c.leg?'complete':''}">${v}</span>`).join('')}</div><b class="mission-line">${c.objective}</b>`:
     o.mode==='guard'?`<b class="mission-line">第 ${o.round} / 3 轮　·　${o.contested?'争夺中':o.writer?'敌方写入　'+fmt(writeTime-o.writing)+' 秒':'已守住 '+o.wins+' 个信标'}</b>`:
     o.mode==='siege'?`<b class="mission-line">第 ${Math.min(5,o.run.cleared+1)} / 5 波　·　${o.run.wave.name}　剩余 ${enemies.filter(e=>e.alive).length} 人</b>`:''
   const me=o.player,range=o.mode==='range'
   const player=!range&&!o.timed?`<div class="solo-score">
     ${metric('击杀',me.kills)}${metric('阵亡',me.deaths)}${metric('爆头',me.heads)}${metric('最高连杀',o.top)}${metric('已获赏金',money(o.cash+o.objective))}
   </div>`:''
   const stats=range?metric('击杀',me.kills)+metric('爆头',me.heads):o.timed?metric('最高连杀',o.top)+metric('已获赏金',money(o.cash+o.objective)):''
   const clock=o.spec.seconds?'剩余 '+playTime(Math.ceil(o.remaining)):playTime(Math.floor(o.elapsed))
   this.overlay.innerHTML=`<div class="${range?'range-score':'score-sheet'}">
     <div class="table-head"><h2>${paired?'实射对比':'计分板'}${range?'':'<span>'+title+'</span>'}</h2><span>${this.map}　/　${clock}</span></div>
     ${phase}${player}${table}
     ${paper?'':`<div class="field-data">${stats}${metric('命中 / 开火',o.hits+' / '+o.shots)}${metric('命中率',formatRate(o.hits,o.shots))}${metric(range?'直击伤害':'枪械伤害',Number(o.totalDamage.toFixed(1)))}</div>`}
     ${detail}${techniques.length?'<div class="badge-row">'+badges(techniques)+'</div>':''}
     ${range?`<p>${paper?'按靶纸记录最近 10 发，霰弹逐颗统计。墙距变化超过 25 cm 另起一组。试射不计入机兵命中率。':paired?'B 切换配装　·　T 清空记录　·　按枪械分别统计。弹着图记录最近 10 发，转向超过 10° 另起一组。':o.spec.rule}</p>`:''}
   </div>`
   this.overlay.hidden=false
 }
 feed(killer:number,victim:number,head:boolean,t:number){
   const el=document.createElement('div')
   el.className=!killer?'mine':!victim?'danger':''
   el.innerHTML=`<b>${script(killer)}</b><i>${head?'爆头':'击倒'}</i>${script(victim)}`
   this.feedItems.push({time:t+4.5,el});this.feedRoot.append(el)
   if(this.feedItems.length>4)this.feedItems.shift()!.el.remove()
 }
 reward(name:string,award:number,quality:number,tags:string[],t:number,drop:boolean){
   const el=document.createElement('div')
   const extra=tags.slice(0,4).join(' · ')
   el.innerHTML=`<b>+${money(award)}</b><span>${name}${quality?' ×'+qualityGainAt(quality).toFixed(1):''}${extra?'　'+extra:''}</span>${drop?'<em>涂装箱 +1</em>':''}`
   if(tags.includes('爆头'))el.className='gold'
   this.rewardItems.push({time:t+3.1,el});$('kill-rewards').append(el)
   if(this.rewardItems.length>3)this.rewardItems.shift()!.el.remove()
 }
 notice(text:string,t:number,duration=1.65){
   if(t>0&&t<.42&&this.op.mode!=='range')return
   this.info.textContent=text;this.info.hidden=false;this.showUntil=t+duration
 }
 roundEnd(r:Round){
   this.roundMessage=(r.perfect?'完美防守':r.win?'信标已守住':'信标失守')+'　'+r.reason+(r.cash?'　+'+money(r.cash):'')
 }
 point(camera:PerspectiveCamera,site:Vec,yaw:number,label=''){
   const o=this.op,el=this.marker,range=distance(site,camera.position)
   point.set(site.x,site.y+3.73,site.z).project(camera)
   const onScreen=point.z<1&&point.z>-1&&Math.abs(point.x)<.89&&Math.abs(point.y)<.78
   let x=innerWidth*(.5+.5*point.x),y=innerHeight*(.5-.5*point.y)
   const a=relativeBearing(site,camera.position,yaw)
   if(!onScreen){
     x=innerWidth*(.5+Math.sin(a)*.405);y=innerHeight*(.48-Math.cos(a)*.29)
   }
   const marked=label==='悬赏'||label==='首领'
   el.classList.toggle('marked',marked)
   el.classList.toggle('breached',!!o.writer&&!o.contested)
   // Close to a beacon, the ring itself is the marker. Reserve the upper
   // middle for the clock / contest meter and leave a clear sight picture.
   const central=Math.abs(x-innerWidth*.5)<158
   el.hidden=range<3.35||(!label&&onScreen&&range<7.8)||!$('match-alert').hidden||
     (central&&onScreen&&(y<144||Math.abs(y-innerHeight*.5)<53))
   el.style.transform=`translate3d(${Math.round(x)}px,${Math.round(clamp(y,central?143:83,innerHeight-112))}px,0) translate(-50%,-50%)`
   const tag=label||codes[o.round-1]
   const arrow=onScreen?'':Math.abs(a)<.36?'↑ ':Math.abs(a)>2.72?'↓ ':a<0?'← ':'→ '
   set(el,arrow+tag+(marked?'　'+Math.round(range)+' m':this.way.hidden?'　直距 '+Math.round(range)+' m':''))
   const writer=this.units[o.writer-1],pin=this.enemyPin
   pin.hidden=true
   if(writer?.alive&&$('match-alert').hidden){
     point.set(writer.body.x,writer.body.y+2.42,writer.body.z).project(camera)
     if(point.z<1&&point.z>-1&&Math.abs(point.x)<.97&&Math.abs(point.y)<.93){
       pin.hidden=false;set(pin,o.contested?'争夺中 ▼':'写入中 ▼')
       const top=innerHeight*(.5-point.y*.5)
       pin.hidden=top<130
       pin.style.transform=`translate3d(${Math.round(innerWidth*(.5+point.x*.5))}px,${Math.round(top)}px,0) translate(-50%,-100%)`
     }
   }
 }
 refresh(t:number,respawn:number,protect:number,interval:number,tab:boolean,enemyTime:number,enemies:Unit[]){
   const o=this.op,me=o.player,guard=o.mode==='guard',range=o.mode==='range'
   this.units=enemies
   if(this.roster!==tab)this.table(tab)
   if(tab&&t-this.lastDraw>.13){this.lastDraw=t;this.drawTable(t,enemies,enemyTime,respawn)}
   for(const list of [this.feedItems,this.rewardItems])while(list.length&&list[0].time<t)list.shift()!.el.remove()
   this.info.hidden=this.showUntil<=t||!!respawn||!!interval
   this.radioLine.hidden=!o.profile.opts.chat||t>=this.radioUntil||!!respawn||!!interval||!!o.writer
   const alert=$('match-alert'),drill=o.drill
   alert.hidden=!respawn&&!interval&&!drill?.done
   this.fatal.hidden=!respawn
   if(drill?.done){
     if(this.review.hidden){
       this.review.hidden=false
       set($('alert-title'),'抢断练习　/　'+drill.points+' 分')
       const best=Math.min(...drill.results.filter(r=>r.points).map(r=>r.seconds))
       const metric=(value:string,name:string)=>'<div><strong>'+value+'</strong>'+name+'</div>'
       this.review.innerHTML=`<div class="drill-metrics">
           ${metric(drill.successes+' / '+drill.total,'成功抢断')}${metric(String(drill.heads),'头部命中')}
           ${metric(isFinite(best)?best.toFixed(2)+' s':'—','最快抢断')}${metric(String(o.quickLoads),'精准换弹')}
         </div><div class="drill-splits">${drill.results.map((r,i)=>`<div class="${r.head?'head':r.points?'down':''}"><small>${String(i+1).padStart(2,'0')}</small>${r.points||'×'}</div>`).join('')}</div>
         <p>每靶 100 分　·　金色为打头，绿色为击破，× 为超时</p>`
       set($('alert-timer'),'0　再练一次　　 T　自由试枪　　 Esc　返回')
     }
   }else if(!this.review.hidden)this.review.hidden=true
   if(!drill?.done&&!alert.hidden){
     set($('alert-title'),interval?this.roundMessage:script(o.vendetta)+' 击倒了你')
     set($('alert-timer'),(interval?'下一回合：':'重返战场：')+fmt((interval||respawn)-t)+' 秒')
   }
   const lives=$('lives')
   lives.hidden=protect<=t||!!interval||!!respawn
   if(!lives.hidden)set(lives,'重生保护 '+fmt(protect-t)+'s · 开火解除')
   const seconds=Math.ceil(o.remaining)
   if(seconds!==this.lastSecond||!o.spec.seconds){
     this.lastSecond=seconds
     set($('timer'),playTime(o.spec.seconds?seconds:o.elapsed))
     $('timer').classList.toggle('urgent',!!o.spec.seconds&&seconds<=5)
   }
   const c=o.campaign
   const sheet=this.bench?.sheet??-1
   const group=sheet>=0?this.bench!.sample(o.profile.gun).sheet(sheet).plot:undefined
   const headline=c?c.spec.code+'　'+(c.command?'首领 · '+tactic(c.spec.zone).boss:'第 '+(c.leg+1)+' / 5 段　·　'+c.assignment.title+(c.leg<4?' › '+c.spec.plan[c.leg+1]:'')):o.mode==='duel'?'你　'+me.kills+'  /  '+o.rows[1].kills+'　'+o.rows[1].name:
     o.mode==='clash'?'第 '+o.rank+' / 8 名　·　'+me.kills+' 击杀':
     o.mode==='relay'?'第 '+Math.min(8,o.run.splits.length+1)+' / 8 段　·　'+guns[o.run.leg].name+'　'+o.run.legKills+' / 3':
     o.mode==='siege'?'第 '+Math.min(5,o.run.cleared+1)+' / 5 波　·　'+o.run.wave.name+'　·　剩 '+enemies.filter(e=>e.alive).length+' 人':
     guard?'第 '+o.round+' / 3 轮　·　剩 '+enemies.filter(e=>e.alive).length+' 人':
     group?'ABC'[sheet]+' 靶　'+(group.rounds?'近 '+group.rounds+' 发'+(group.points.length>1?'　弹群 '+group.diameter.toFixed(1)+' cm':''):'瞄准靶纸试射'):
     range?'命中 '+o.hits+' / '+o.shots+'　'+formatRate(o.hits,o.shots):me.kills+' 击杀　·　'+me.heads+' 爆头'
   set(this.state,drill?'抢断练习　'+Math.min(drill.total,drill.completed+1)+' / '+drill.total+'　·　'+drill.points+' 分':headline)
   if(range){
     $('defend-meter').hidden=!drill||drill.done
     if(drill&&!drill.done){
       const left=Math.max(0,drill.until-o.elapsed)
       const label=drill.target?'紫标 '+String(drill.target).padStart(2,'0')+'　打头或击破　'+fmt(left)+' s':
         !drill.completed?'准备抢断':drill.last?'抢断成功　+'+drill.last:'超时　·　换靶'
       set($('defend-label'),label)
       $('defend-fill').style.transform='scaleX('+(drill.target?left/callTime:0)+')'
       $('defend-meter').classList.toggle('risk',!!drill.target&&left<.65)
       $('defend-meter').classList.toggle('contested',!drill.target&&drill.last>0)
     }
   }
   const chain=$('chain-readout')
   set(chain,drill?'成功 '+drill.successes+'　·　打头 '+drill.heads+'　·　快换 '+o.quickLoads:range?'击破 '+me.kills+'　·　爆头 '+me.heads+'　·　直击伤害 '+Number(o.totalDamage.toFixed(1)):
     [o.headRun>1?'单命爆头 ×'+o.headRun:'',o.chain>1&&o.elapsed-o.lastKill<2.5?o.chain+' 连击':''].filter(Boolean).join('　'))
   if(c){
     const meter=$('defend-meter'),paused=!c.contact&&!c.linking&&c.ratio<1
     meter.hidden=c.command||!!respawn
     meter.classList.toggle('risk',paused&&c.ratio>0);meter.classList.toggle('contested',c.surge>0)
     const signal=paused?(c.site>=0?'进蓝圈或击杀':c.ratio?'信号中断 · 击杀续接':'击杀接通信号'):c.ratio>=1?'信号就绪':
       '信号 '+Math.floor(c.ratio*100)+'%'+(c.surge>0?' ↑20%':'')+(c.linking?' · 占点中':' · '+Math.ceil(c.contact)+'s')
     set($('defend-label'),c.objective+'　｜　'+signal)
     $('defend-fill').style.transform='scaleX('+c.ratio+')'
   }
   if(guard){
     const meter=$('defend-meter')
     meter.classList.toggle('risk',!!o.writer&&!o.contested);meter.classList.toggle('contested',o.contested)
     set($('defend-label'),codes[o.round-1]+' 点　'+(o.contested?'争夺中 · 写入回退':o.writer?'敌方写入　'+fmt(writeTime-o.writing)+'s':'守住信标　'+o.wins+' / 2'))
     $('defend-fill').style.transform=`scaleX(${o.writing/writeTime})`
     if(this.lastWriter!==o.writer){
       this.lastWriter=o.writer
       if(o.writer&&!o.contested)this.notice('击倒标记目标，或进圈争夺',t)
     }
   }
 }
 dispose(){
   this.review.hidden=true;this.review.replaceChildren()
   this.sight.root.hidden=this.order.root.hidden=true
   this.grid.hidden=this.way.hidden=this.overlay.hidden=true;this.marker.hidden=this.enemyPin.hidden=true
   $('match-alert').hidden=true
   $('hud').removeAttribute('data-mode')
 }
}
