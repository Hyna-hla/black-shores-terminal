import {above,copy,distance,type Space,type Vec} from './space'
import {perks,type Mod,type WeaponId} from './catalog'
import type {Profile} from './profile'

export const cores={
 pulse:{name:'断路脉冲',role:'控场',color:'#62e7fa',need:[['scan',10],['magnet',1]],cool:8,window:4,
   prime:'枪弹命中，标记落点 4 秒',action:'封锁周边 6 米',tip:'让落点附近无遮挡的机兵停火 1.8 秒。命中头部扩大至 9 米，可抢断号令。首领免疫。'},
 redline:{name:'红线弹仓',role:'压制',color:'#ffad66',need:[['stable',10],['fast',1]],cool:11,window:0,
   prime:'连续命中 3 枪，或精准换弹',action:'补满弹匣，进入超速',tip:'2.4 秒内射速提高 30%，后坐和散布减少 75%。打头续 0.35 秒，最长 4.5 秒。霰弹保留扇面。'},
 recall:{name:'折返锚点',role:'机动',color:'#bcfa70',need:[['stride',20],['dash',1]],cool:7,window:3.5,
   prime:'地面推进或滑铲，留下起点',action:'3.5 秒内回到起点',tip:'冲出掩体吸引火力，再原路撤回。保留当前朝向、血量和弹药。起点被占用时可等空位再按。'},
 stasis:{name:'静止时域',role:'狙击',color:'#c7acff',need:[['clock',1],['blast',1]],cool:16,window:0,
   prime:'累计 2 枪命中头部',action:'开启 5 秒时域',tip:'站定时冻结敌人，可自由转动视角。移动、腾空时解除冻结，开火后解冻 0.36 秒。任务照常计时。'}
} as const
export type Core=keyof typeof cores
export const coreIds=Object.keys(cores) as Core[]
export const isCore=(id:unknown):id is Core=>typeof id==='string'&&Object.hasOwn(cores,id)
export const masteryGoal=3
export const liveries={
 pulse:{name:'海沟声呐',goal:'一次封锁至少 3 名机兵',plate:0x147b93,ink:0x092937,accent:0x7cfff3,pattern:'pulse'},
 redline:{name:'熔核切线',goal:'一次超速期间用枪击倒 2 名机兵',plate:0xbc3424,ink:0x31151c,accent:0xffcd62,pattern:'redline'},
 recall:{name:'逆向航标',goal:'留锚后用枪击倒机兵并折返至少 3 米',plate:0x477333,ink:0x152a28,accent:0xd1ff5f,pattern:'recall'},
 stasis:{name:'暮光刻度',goal:'敌人冻结时一枪爆头击杀',plate:0x6652b9,ink:0x211940,accent:0xf6cdff,pattern:'stasis'}
} as const
export function awardMark(p:Profile,id:Core){
 if(p.ops.mode==='range'||id!==activeCore(p))return 0
 const n=p.mastery[id]??0
 if(n>=masteryGoal)return 0
 return p.mastery[id]=n+1
}
export type Kit={gun:WeaponId;core?:Core;tuning:Profile['tuning']}
export function eligible(p:Profile,id:Core,owned=false){
 return cores[id].need.every(([key,n])=>(p.levels[key]??0)>=n&&(owned||(p.tuning[key]??p.levels[key]??0)>=n))
}
export function activeCore(p:Profile){
 return p.core&&eligible(p,p.core)?p.core:undefined
}
// Only overrides are stored. Untouched perks continue to follow purchases.
export function readKit(p:Profile,v:unknown):Kit|null{
 if(!v||typeof v!=='object')return null
 const k=v as Kit
 if(!p.owned.includes(k.gun)||!k.tuning||typeof k.tuning!=='object')return null
 const kit:Kit={gun:k.gun,tuning:{}}
 if(isCore(k.core)&&eligible(p,k.core,true))kit.core=k.core
 for(const {id} of perks){
   const rank=k.tuning[id],own=p.levels[id]
   if(own&&rank!==undefined&&Number.isInteger(rank)&&rank>=0&&rank<=own)kit.tuning[id]=rank
 }
 return kit
}
export function applyKit(p:Profile,index:number){
 const kit=readKit(p,p.kits[index])
 if(!kit)return false
 p.gun=kit.gun;p.tuning=kit.tuning
 if(kit.core)p.core=kit.core
 else delete p.core
 return true
}
export function loan(id?:Core,breach=0){
 const levels:Partial<Record<Mod,number>>=breach?{breach}:{}
 if(id)for(const [key,n] of cores[id].need)levels[key]=n
 return levels
}

export function inPulse(space:Space,point:Vec,body:Vec,radius:number){
 const target=above(body,1.15)
 return distance(point,target)<=radius&&!space.occluded(point,target)
}

// Local battle clock only. A shared recovery deadline survives gear changes,
// so changing presets or toggling their prerequisites cannot bypass a cooldown.
export class LinkDrive{
 id?:Core
 charge=0
 point?:Vec
 radius=6
 deadline=0
 until=0
 ready=0
 private duration=0
 private cap=0
 private flow=0
 private kills=0
 private scored=false
 frozen=false
 get need(){return this.id==='redline'?3:this.id==='stasis'?2:1}
 get recovery(){return this.duration}
 equip(id?:Core){
   if(id!==this.id){this.reset();this.id=id}
 }
 reset(full=false){
   this.charge=this.until=this.deadline=this.flow=this.cap=0
   this.kills=0;this.scored=false
   this.point=undefined;this.frozen=false
   if(full)this.ready=this.duration=0
 }
 active(id:Core,t:number){return this.id===id&&this.until>t}
 armed(t:number){
   return !!this.id&&t>=this.ready&&this.charge>=this.need&&(!this.deadline||this.deadline>t)
 }
 private mark(p:Vec,t:number){
   this.point=copy(p);this.deadline=t+cores[this.id!].window;this.charge=1
 }
 anchor(p:Vec,t:number){
   if(this.id==='recall'&&t>=this.ready&&!this.armed(t)){
     this.kills=0;this.mark(p,t)
   }
 }
 // Count gun kills only. No splash, devices, respawns or melee can supply a mark.
 frag(t:number,head:boolean){
   if(this.id==='recall'&&this.armed(t))this.kills++
   if(this.scored)return false
   const double=this.active('redline',t)&&++this.kills>=2
   const frozenHead=this.active('stasis',t)&&head&&this.frozen&&t>=this.flow
   if(double||frozenHead){
     this.scored=true
     return true
   }
   return false
 }
 get returningKill(){return this.kills>0}
 loaded(t:number){if(this.id==='redline'&&t>=this.ready)this.charge=this.need}
 // One event per discharge, including multi-pellet and multi-target weapons.
 shot(t:number,point?:Vec,head=false){
   if(!this.id)return
   if(this.active('stasis',t))this.flow=t+.36
   if(this.active('redline',t)&&head)this.until=Math.min(this.cap,this.until+.35)
   if(t<this.ready||this.armed(t)&&this.id!=='pulse')return
   if(this.id==='pulse'&&point){
     this.mark(point,t);this.radius=head?9:6
   }
   if(this.id==='redline')this.charge=point?Math.min(this.need,this.charge+1):0
   if(this.id==='stasis'&&head)this.charge=Math.min(this.need,this.charge+1)
 }
 release(t:number){
   if(!this.id||!this.armed(t))return false
   this.kills=0;this.scored=false
   this.duration=cores[this.id].cool;this.ready=t+this.duration
   this.until=t+(this.id==='redline'?2.4:this.id==='stasis'?5:0)
   this.cap=t+4.5
   this.point=undefined;this.deadline=this.charge=0
   return true
 }
 step(t:number,moving:boolean){
   if(this.deadline&&t>=this.deadline){this.charge=this.deadline=0;this.point=undefined}
   this.frozen=this.active('stasis',t)&&!moving&&t>=this.flow
   return this.frozen
 }
}
