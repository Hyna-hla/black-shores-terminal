import {guns,weapons,type WeaponId} from './catalog'
import {stats,type Profile} from './profile'
import {clamp} from './space'

export const ordnance=[
 {id:'frag',name:'声诱器',color:0xffad46,price:750000,need:0,radius:5.6,cooldown:12,hint:'引导附近守卫转向装置，实墙阻隔。对首领无效。'},
 {id:'emp',name:'干扰器',color:0x6ceaff,price:9000000,need:2,radius:7.5,cooldown:15,hint:'让机兵停火 3 秒，首领只停顿 1 秒。不会造成伤害。'},
 {id:'repair',name:'修复罐',color:0x72ffb7,price:54000000,need:5,radius:4.3,cooldown:18,hint:'展开 5 秒修复区。留在圈内，每秒恢复 12 HP。'}
] as const
export const licenses=[
 {id:'range',name:'校准靶场',price:80000,need:0},
 {id:'guard',name:'据点防守',price:180000,need:0},
 {id:'clash',name:'八人死斗',price:480000,need:0},
 {id:'endless',name:'无尽猎场',price:1500000,need:0},
 {id:'relay',name:'枪械接力',price:3000000,need:0},{id:'siege',name:'破潮突围',price:120000000,need:0},...ordnance] as const
export type License=typeof licenses[number]['id']
export type FieldRecord={rank:number;paid:License[];gear:number;explosive:number;bestWave:number;bestLeg:number;bestRelay:number;bestSiege:number;perfect:number;cleared:number}
export function fieldRecord(data?:Partial<FieldRecord>):FieldRecord{
 const take=(value:unknown,limit=1e8)=>typeof value==='number'&&isFinite(value)?clamp(Math.floor(value),0,limit):0
 return {rank:take(data?.rank,5),paid:licenses.filter(g=>Array.isArray(data?.paid)&&data.paid.includes(g.id)).map(g=>g.id),gear:take(data?.gear,2),explosive:take(data?.explosive),bestWave:take(data?.bestWave,5),bestLeg:take(data?.bestLeg,8),
  bestRelay:take(data?.bestRelay,80000),bestSiege:take(data?.bestSiege),perfect:take(data?.perfect),cleared:take(data?.cleared)}
}
export function commissions(p:Profile){
 const f=p.ops.field,r=p.ops.records,h=stats(p)
 const entries:[string,string,number,number][]=[
  ['首战告捷','赢得限时单挑',r.duel?.wins??0,1],['一击中的','爆头击杀',h.headshots,3],['战术配合','装备生效后 6 秒内击杀',f.explosive,2],
  ['寸步不让','无伤守住一个信标',f.perfect,1],['锋刃出鞘','近战击杀',p.ops.blade,2],['八面迎敌','夺得死斗第一',r.clash?.wins??0,1],
  ['紧追不舍','单局完成接力段数',f.bestLeg,4],['全枪制霸','完成枪械接力',r.relay?.wins??0,1],['斩浪','单局通过突围波数',f.bestWave,3],
  ['击破重围','击败首领并完成突围',f.cleared,1],['猎场常客','无尽单局击杀',r.endless?.best??0,8],
  ['全域作战','有击杀的战区',Object.values(p.history).filter(s=>s.kills>0).length,3]
 ]
 return entries.map(([name,desc,count,goal])=>({name,desc,count:Math.min(count,goal),goal,done:count>=goal}))
}
export const honors=(p:Profile)=>commissions(p).filter(c=>c.done).length
export const ownedGear=(p:Profile)=>ordnance.flatMap((g,i)=>p.ops.field.paid.includes(g.id)?[i]:[])
export const gearFor=(p:Profile)=>{const ids=ownedGear(p);return ids.includes(p.ops.field.gear)?p.ops.field.gear:ids[0]??-1}
export const licensed=(p:Profile,id:string)=>id==='duel'||id==='campaign'||licenses.some(d=>d.id===id&&p.ops.field.paid.includes(d.id))
export const research=[6000000,36000000,216000000,1296000000,7776000000]
export const rewardPercent=[0,10,20,35,50,70]
// Each victory advances the next run. A cash upgrade cannot replace the wins.
export const veteran=(p:Profile)=>Math.min(10,p.ops.records.relay?.wins??0)*2+Math.min(10,p.ops.field.cleared)*5
export const weaponTech=(rank:number)=>({cooldown:1-rank*.08,lure:2+rank*.4,heal:6+2*rank,extraStun:rank*.35,reward:rewardPercent[rank]})
export function researchGear(p:Profile){
 const level=p.ops.field.rank,cost=research[level]
 if(!cost||!ownedGear(p).length||honors(p)<(level+1)*2||p.money<cost)return false
 p.money-=cost;p.ops.field.rank++;return true
}
export const fieldSpend=(p:Profile)=>research.slice(0,p.ops.field.rank).reduce((a,b)=>a+b,0)+licenses.reduce((n,g)=>n+(p.ops.field.paid.includes(g.id)?g.price:0),0)
export function purchase(p:Profile,id:License){
 const spec=licenses.find(d=>d.id===id)
 if(!spec||licensed(p,id)||p.money<spec.price||honors(p)<spec.need)return false
 p.money-=spec.price;p.ops.field.paid.push(id)
 p.ops.field.paid=licenses.filter(d=>p.ops.field.paid.includes(d.id)).map(d=>d.id)
 return true
}
export const drafts=[
 {code:'charge',name:'穿甲弹芯',desc:'枪械直击伤害提高 35%。',symbol:'✦'},
 {code:'rapid',name:'急速供弹',desc:'射速提高 26%，装填时间缩短 35%。',symbol:'»'},
 {code:'pulse',name:'逆流修复',desc:'每次击杀恢复 17 HP。',symbol:'+'},
 {code:'shell',name:'偏转装甲',desc:'子弹和首领狙击伤害降低 30%。',symbol:'◇'},
 {code:'spark',name:'快速部署',desc:'战术装备冷却减半，方便连续压制和换位。',symbol:'✹'},
 {code:'stride',name:'踏浪',desc:'跑动加快 22%，跳跃更高，适合突围抢点。',symbol:'↑'},
 {code:'echo',name:'回响弹匣',desc:'每次击杀补满当前弹匣，取消换弹。',symbol:'↻'},
 {code:'pierce',name:'瞄准弱点',desc:'当前爆头伤害再提高 75%。',symbol:'◎'},
 {code:'rescue',name:'应急电源',desc:'本场首次致命伤害改为恢复 60 HP，并保护 2 秒。',symbol:'✚'},
 {code:'bounty',name:'悬赏增幅',desc:'本场击杀敌人赏金提高 45%。',symbol:'$'}
] as const
export type Draft=typeof drafts[number]
export const waves=[
 {name:'前哨',count:5,armor:2.2},
 {name:'合围',count:7,armor:2.65},
 {name:'猎手',count:9,armor:3.25},
 {name:'重装阵线',count:11,armor:3.85},
 {name:'破潮者',count:9,armor:4.25}
] as const
export const stamp=(sec:number)=>sec.toFixed(1)+' 秒'
export const relayHint=(gun:WeaponId)=>gun==='shotgun'?'贴近至 10 米内':gun==='rail'?'按右键开镜消除散布':gun==='smg'?'靠近至 16 米内':gun==='cannon'?'停步开镜，点射头部':'直击击杀即可换枪'
export class Expedition {
 legKills=0
 broken=0
 locked=false
 capture=0
 shieldFloor(max:number){return Math.round(max*Math.max(0,2-this.broken)/3)}
 breakShield(inside:boolean,dt:number){
   if(!this.locked)return false
   this.capture=clamp(this.capture+(inside?dt:-dt*.55),0,1.2)
   if(this.capture<1.2-1e-6)return false
   this.locked=false;this.capture=0;this.broken++
   return true
 }
 splits:number[]=[]
 chosen:Draft[]=[]
 offer:Draft[]=[]
 cleared=0
 rescued=false
 bossDown=false
 get wave(){return waves[Math.min(waves.length-1,this.cleared)]}
 get finalWave(){return this.cleared===waves.length-1}
 get leg(){return weapons[Math.min(this.splits.length,weapons.length-1)]}
 get complete(){return this.splits.length===weapons.length}
 has(code:Draft['code']){return this.chosen.some(v=>v.code===code)}
 promote(id:WeaponId,time:number){
   if(this.complete||this.leg!==id)return false
   this.legKills++
   if(this.legKills<3)return false
   this.legKills=0;this.splits.push(time)
   return true
 }
 finishWave(roll=Math.random,hasGear=true){
   if(this.offer.length||this.cleared>=waves.length)return false
   if(this.finalWave&&!this.bossDown)return false
   this.cleared++
   if(this.cleared<waves.length){
     this.deal(roll,hasGear)
   }
   return true
 }
 deal(roll:()=>number,hasGear:boolean){
   if(this.offer.length)return
   const pool=drafts.filter(d=>!this.has(d.code)&&(hasGear||d.code!=='spark'))
   for(let i=0;i<3;i++)this.offer.push(pool.splice(Math.min(pool.length-1,Math.floor(roll()*pool.length)),1)[0])
 }
 choose(index:number){
   const pick=this.offer[index]
   if(!pick)return
   this.offer=[];this.chosen.push(pick)
   return pick
 }
 summary(){
   return {splits:this.splits.map((t,i)=>({name:guns[weapons[i]].name,seconds:t-(this.splits[i-1]??0)})),
    cleared:this.cleared,choices:this.chosen.map(d=>d.name)}
 }
}

