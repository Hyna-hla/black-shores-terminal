import {sectors,zonePay} from './catalog'
import {clamp} from './space'
import type {Profile} from './profile'
import type {Draft} from './expedition'

// Deployment does not buy or change the free-play map.
const orders=[
 ['靠岸信号','吊桥接电','货场点名','西堤换防','截断航道','潮门守卫'],
 ['沿街追踪','天桥争夺','霓虹盲区','屋顶接线','巷口伏击','午夜清场'],
 ['雪线以北','双塔送电','瞄准镜下','风雪过境','高地反击','白峰静默'],
 ['樱庭来客','回廊连灯','追影茶台','庭院合围','穿门交火','落樱封印'],
 ['沿轨推进','矿井重启','矿道追猎','高台接应','铁道突击','矿脉心跳'],
 ['下潜指令','深水回传','暗舱追猎','标本回收','减压走廊','深蓝回声'],
 ['入坞航线','环轨接力','舷侧猎手','舱桥易手','星环穿梭','封闭船闸'],
 ['炉前列阵','管线抢修','熔芯清单','钢桥换岗','炉火交叉','过载停机'],
 ['逆流而上','泵站通电','溢洪追缉','侧翼拦截','越坝强攻','开闸时刻'],
 ['天台降落','暮光阵列','塔顶标记','最后一跳','群星压境','终局破晓']
] as const
export const legs=5,perChapter=6,stageCount=orders.length*perChapter
const routes=['skphs','rksrp','hpshk','krhkr','pshrp','rhksb'] as const
const tasks={s:'歼灭',k:'驻守',h:'悬赏',r:'接线',p:'压制',b:'决战'} as const
type Task=keyof typeof tasks
export const sectorCode=(i:number)=>String(i+1).padStart(2,'0')
export const sprint=1.2
export function mission(index:number){
 const zone=Math.floor(index/perChapter),slot=index%perChapter
 const map=sectors[zone].id,route=routes[slot],name=orders[zone][slot]
 const sequence=[route[0],...Array.from({length:3},(_,j)=>route[1+(j+zone)%3]),route[4]] as Task[]
 const unit=Math.round(180*1.172**index)*100
 return {index,zone,slot,map,name,sequence,unit,boss:slot===5,
   code:sectorCode(zone)+'-'+(slot+1),plan:sequence.map(k=>tasks[k])}
}
export function phase(index:number,leg:number,patrol=false){
 const m=mission(index),kind=m.sequence[leg],z=m.zone
 const quota=kind==='k'?12+z:kind==='r'?3:kind==='h'?2+Math.floor(z/3):
   kind==='p'?9+z:5+Math.floor(z*.8)+Math.floor(leg/2)
 const charge=56+4*z+2*m.slot+[-6,0,-3,2,7][leg]
 const count=Math.min(5,2+Math.floor((z+1)/3)+(leg===4||m.slot===4?1:0))
 const extra=patrol&&(kind==='h'||kind==='p'||kind==='s')?4:0
 return {kind,title:tasks[kind],quota:quota+extra,charge,count:patrol?5:count,site:(z+leg+2*m.slot)%3,
   mark:1+(index+leg)%count,armor:1+z*.055+leg*.025,pressure:.76+z*.018+leg*.022+(patrol?.16:0)}
}
export type Campaign={
 cleared:number;selected:number;checkpoint:number;picks:Draft['code'][];deaths:number
 seconds:number;first:number;ratings:number[];patrols:number;rescued:boolean
}
export function campaignState(v?:Partial<Campaign>,known:readonly Draft[]=[]):Campaign{
 const integer=(x:unknown,max:number)=>typeof x==='number'&&isFinite(x)?clamp(Math.floor(x),0,max):0
 const cleared=integer(v?.cleared,stageCount),last=Math.min(cleared,stageCount-1)
 const checkpoint=cleared===stageCount?0:integer(v?.checkpoint,legs-1)
 const picks=Array.isArray(v?.picks)?[...new Set(v.picks.filter(code=>known.some(d=>d.code===code)))].slice(0,Math.floor(checkpoint/2)):[]
 const seconds=typeof v?.seconds==='number'&&isFinite(v.seconds)?clamp(v.seconds,0,1e9):0
 return {cleared,selected:v?.selected===undefined?last:integer(v.selected,last),checkpoint,picks,
   patrols:cleared===stageCount?integer(v?.patrols,1e7):0,rescued:picks.includes('rescue')&&v?.rescued===true,
   deaths:integer(v?.deaths,1e7),seconds,first:cleared===stageCount?integer(v?.first,Math.ceil(seconds)):0,
   ratings:Array.from({length:cleared},(_,i)=>Math.max(1,integer(v?.ratings?.[i],3)))}
}
export const deployment=(p:Profile)=>p.ops.mode==='campaign'?mission(p.campaign.selected).map:p.map
export const clockLabel=(seconds:number)=>Math.floor(seconds/3600)+'时'+String(Math.floor(seconds/60)%60).padStart(2,'0')+'分'
export const grade=(deaths:number)=>deaths===0?3:deaths<=3?2:1
export const rankLabel=(n:number)=>['—','B','A','S'][n]
// 17 and 60 are coprime. Every route is visited once before any repeat.
export const patrolIndex=(c:Campaign)=>c.cleared===stageCount?(c.patrols*17+5)%stageCount:-1
export const patrolPrize=(c:Campaign)=>Math.round(mission(stageCount-1).unit*(1.25+Math.min(5,c.patrols*.1)))
export const signalWindow=7
export const supportRate=.06
export const supportLimit=3
export const travelFloor=(n=stageCount)=>Array.from({length:n},(_,i)=>
 Array.from({length:legs},(_,l)=>phase(i,l).charge).reduce((a,b)=>a+b,0)
).reduce((a,b)=>a+b,0)/sprint
// Advance the rate with the frontier. Free play keeps its map multiplier.
export function contractRate(index:number){
 const m=mission(index)
 // Keep the late campaign's rising contract premium in the objective pool.
 // More enemies, faster kills and four income branches already scale each frag.
 return m.unit/(7800*(1+m.index*.05)*(1+(m.index/30)**4)*zonePay(m.map))
}
export function fieldRate(cleared:number){
 return cleared?Math.max(1,Math.round(contractRate(cleared-1)*zonePay(mission(cleared-1).map)*.32*10)/10):1
}
export function contractIncome(base:number,scale:number){
 const multiple=base/50000
 return scale*(multiple<=1?base:50000*(1+Math.log(multiple)))
}
export class CampaignRun {
 readonly spec
 readonly frontier:boolean
 leg:number
 charge=0
 score=0
 contact=0
 linking=false
 surge=0
 capture=0
 deaths:number
 command=false
 done=false
 bonus=0
 support=0
 supportKills=0
 totalSupport=0
 readonly patrol:boolean
 assignment
 private ready=false
 constructor(readonly state:Campaign){
   this.spec=mission(state.selected)
   this.frontier=state.selected===state.cleared
   this.patrol=state.selected===patrolIndex(state)
   this.leg=this.frontier?state.checkpoint:0
   this.deaths=this.frontier?state.deaths:0
   this.assignment=this.deploy()
 }
 private deploy(){
   return phase(this.spec.index,this.leg,this.patrol)
 }
 get needsDraft(){return Math.floor(this.leg/2)}
 get ratio(){return this.charge/this.assignment.charge}
 get side(){
   if(this.score<this.assignment.quota||this.command||this.done||this.ratio>=1)return -1
   return (this.spec.index+this.leg+this.support)%3
 }
 get marked(){
   const a=this.assignment
   if(a.kind==='h'&&this.score<a.quota)return 1+(a.mark-1+this.score)%a.count
   return this.side===0?1+(a.mark+this.support)%a.count:0
 }
 get site(){
   const a=this.assignment
   if(this.side===2)return (a.site+1+Math.floor(this.support/3))%3
   return (a.kind==='r'||a.kind==='k')&&this.score<a.quota?(a.site+(a.kind==='r'?this.score:0))%3:-1
 }
 get objective(){
   const {kind,quota}=this.assignment,n=Math.min(quota,Math.floor(this.score))+' / '+quota
   if(this.command)return '击破首领 · 蓝圈破盾，避开红区'
   if(this.side>=0){
     const task=this.side===0?'击破标记':this.side===1?'爆头或快杀':'占领 '+'ABC'[this.site]+' 点 '+Math.floor(this.capture/2*100)+'%'
     return '支援 · '+task+' 或击杀 '+this.supportKills+'/3'
   }
   if(this.score>=quota)return '目标完成'
   if(kind==='r')return 'ABC'[this.site]+' 点接线 '+n+'　'+Math.floor(this.capture/2*100)+'%'
   if(kind==='k')return '驻守 '+'ABC'[this.site]+' 点 '+n+' 秒'
   if(kind==='h')return '击杀标记目标 '+n
   if(kind==='p')return '压制 '+n+' 分 · 爆头或快杀 +2'
   return '击杀 '+n
 }
 kill(id:number,head:boolean,chain:number){
   if(this.done||this.command)return
   const a=this.assignment,style=head||chain>=2
   const marked=id===this.marked
   this.contact=signalWindow
   if(style||marked)this.surge=4
   if(this.side>=0){
     if(++this.supportKills===3||marked||(this.side===1&&style))this.assist()
     return
   }
   if(a.kind==='p')this.score+=style?2:1
   else if(a.kind==='s'||a.kind==='b'||id===this.marked)this.score++
   this.score=Math.min(this.score,a.quota)
 }
 private assist(){
   this.totalSupport++;this.support++;this.supportKills=this.capture=0
   this.surge=5;this.contact=signalWindow
 }
 die(){
   this.deaths++;this.surge=this.contact=this.capture=0
   if(this.frontier)this.state.deaths=this.deaths
 }
 // Only live, engaged simulation time transmits. Integrate partial seconds
 // exactly so frame rate and pausing cannot change the speed ceiling.
 tick(dt:number,inside:boolean,bossDown:boolean){
   if(this.done||this.ready)return false
   if(this.frontier)this.state.seconds+=dt
   if(this.command)return this.ready=bossDown
   const a=this.assignment,site=this.site,side=this.side
   // Standing on the current link is useful only while actually capturing it.
   const linking=this.linking=inside&&site>=0
   const active=linking?dt:Math.min(dt,this.contact)
   this.charge=Math.min(a.charge,this.charge+active+Math.min(active,this.surge)*(sprint-1))
   this.contact=Math.max(0,this.contact-dt);this.surge=Math.max(0,this.surge-dt)
   if(site>=0){
     if(side<0&&a.kind==='k'&&inside)this.score=Math.min(a.quota,this.score+dt)
     if(side===2||a.kind==='r'){
       this.capture=inside?Math.min(2,this.capture+dt):Math.max(0,this.capture-dt)
       if(this.capture>=2-1e-7){
         if(side===2)this.assist()
         else{this.score++;this.capture=0;this.contact=signalWindow;this.surge=4}
       }
     }
   }
   if(this.charge<a.charge-1e-7||this.score<a.quota-1e-7)return false
   if(a.kind==='b'){this.command=true;return false}
   return this.ready=true
 }
 // One transition owns both checkpoint and pay. Replays cannot consume
 // the frontier checkpoint and can only improve the mission's best grade.
 advance(){
   if(!this.ready||this.done)return 0
   this.ready=false
   const s=this.state,i=this.spec.index,final=this.leg===legs-1
   const amount=Math.round(this.spec.unit*(this.frontier?1:.25)*((final?(this.spec.boss?2:1.5):1)+supportRate*Math.min(this.support,supportLimit)))
     +(final&&this.patrol?patrolPrize(s):0)
   this.bonus+=amount
   if(final){
     this.done=true
     s.ratings[i]=Math.max(s.ratings[i]??0,grade(this.deaths))
     if(this.frontier){
       s.cleared++;s.selected=Math.min(s.cleared,stageCount-1)
       s.checkpoint=s.deaths=0;s.picks=[];s.rescued=false
       if(s.cleared===stageCount)s.first=Math.ceil(s.seconds)
     }
     if(this.patrol){s.patrols++;s.selected=patrolIndex(s)}
   }else{
     this.leg++;this.assignment=this.deploy();this.linking=false
     this.score=this.charge=this.surge=this.capture=this.contact=this.support=this.supportKills=0
     if(this.frontier)s.checkpoint=this.leg
   }
   return amount
 }
}
