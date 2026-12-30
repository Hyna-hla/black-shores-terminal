import {guns,weapons,perks,perk,sectors,colors,type Mod,type WeaponId} from './catalog'
import {clamp} from './space'
import {storage} from '../../pier'
import {decodeCareer,newCareer,type Career} from './operations'
import {fieldSpend,licensed} from './expedition'
export const initialSight={cross:0,tint:0,dynamic:true,aimColor:'',aimStyle:0,aimLength:6,aimWeight:2,aimGap:6,aimDot:2,aimEdge:0,aimAlpha:10}
export type Options=typeof initialSight&{toggleAim:boolean;sensitivity:number;fov:number;volume:number;quality:number;motion:boolean;weather:boolean;chat:boolean;numbers:boolean;radar:boolean;fps:boolean;invert:boolean;autoReload:boolean;shake:number;flash:boolean}
export const initialOptions:Options={...initialSight,toggleAim:false,sensitivity:1,fov:70,volume:.48,quality:2,motion:true,weather:true,chat:true,numbers:true,radar:true,fps:false,invert:false,autoReload:true,shake:.8,flash:true}
export type History={kills:number;headshots:number;deaths:number;earned:number;best:number;seconds:number}
export const blankHistory=():History=>({kills:0,headshots:0,deaths:0,earned:0,best:0,seconds:0})
export type Profile={
  version:1;economy:3;legacyLevels?:Partial<Record<Mod,number>>;earlyMagnet?:number;money:number;earned:number;gun:WeaponId;owned:WeaponId[];accent:number
  levels:Partial<Record<Mod,number>>;tuning:Partial<Record<Mod,number>>;goal?:Mod;map:string;unlocked:string[];skill:number
  history:Record<string,History>;weaponKills:Partial<Record<WeaponId,number>>;opts:Options;ops:Career
}
export function fresh():Profile{
 return {version:1,economy:3,money:0,earned:0,gun:'pistol',owned:['pistol'],accent:0,levels:{},tuning:{},map:'port',unlocked:['port'],skill:1,history:{},weaponKills:{},opts:{...initialOptions},ops:newCareer()}
}
export const effective=(p:Profile,id:Mod)=>p.tuning[id]??p.levels[id]??0
// A pinned upgrade includes every missing prerequisite, priced once at the
// current rank. Neither stored balance nor manual loadout changes the invoice.
export function upgradeGoal(p:Profile){
 if(!p.goal)return
 const target=perk(p.goal),rank=(p.levels[p.goal]??0)+1
 if(!target||rank>target.cost.length)return
 let step=target,total=target.cost[rank-1]
 const seen=new Set<Mod>([target.id])
 while(step.req){
   const [id,need]=step.req,from=p.levels[id]??0
   if(from>=need)break
   if(seen.has(id))throw Error('强化前置存在循环')
   seen.add(id);step=perk(id)
   total+=step.cost.slice(from,need).reduce((a,b)=>a+b,0)
 }
 return {name:target.name+' Lv.'+rank,total,gap:Math.max(0,total-p.money),step:step.id,locked:step!==target}
}
export function unlockMap(p:Profile,id:string){
 const map=sectors.find(m=>m.id===id)
 if(!map||p.unlocked.includes(id)||p.money<map.price)return false
 p.money-=map.price;p.unlocked.push(id)
 return true
}
export function chooseMap(p:Profile,id:string){
 if(!p.unlocked.includes(id)||!sectors.some(m=>m.id===id))return false
 p.map=id;return true
}
export function buyGun(p:Profile,id:WeaponId){
 if(!weapons.includes(id))return false
 const index=weapons.indexOf(id);if(index>0&&!p.owned.includes(weapons[index-1]))return false
 if(!p.owned.includes(id)){
   if(p.money<guns[id].price)return false
   p.money-=guns[id].price;p.owned.push(id)
 }
 p.gun=id;return true
}
export function quotePerk(p:Profile,id:Mod,count=1){
 const v=p.levels[id]||0,def=perk(id)
 if(!def||(def.req&&(p.levels[def.req[0]]||0)<def.req[1])||v>=def.cost.length)return {from:v,to:v,cost:0,steps:0}
 if(count!==Infinity&&(!Number.isSafeInteger(count)||count<1))return {from:v,to:v,cost:0,steps:0}
 let to=Math.min(def.cost.length,v+count)
 if(count===Infinity){
  let budget=p.money
  to=v
  while(to<def.cost.length&&budget>=def.cost[to]){budget-=def.cost[to];to++}
 }
 const cost=def.cost.slice(v,to).reduce((a,b)=>a+b,0)
 return {from:v,to,cost,steps:to-v}
}
export function buyPerk(p:Profile,id:Mod,count?:number){
 const quote=quotePerk(p,id,count)
 if(!quote.steps||p.money<quote.cost)return false
 p.money-=quote.cost;p.levels[id]=quote.to;delete p.tuning[id]
 if(p.goal===id&&quote.to===perk(id).cost.length)delete p.goal
 return true
}
export function stats(p:Profile){
 const t=blankHistory()
 for(const h of Object.values(p.history)){
  for(const k of ['kills','deaths','headshots','earned','seconds'] as const)t[k]+=h[k]
  t.best=Math.max(h.best,t.best)
 }
 return t
}
// The first 36 career kills are shared across every sector and respawn.
export const openingRate=(priorKills:number)=>.72+.28*clamp(priorKills/35,0,1)
export const contractAward=(base:number,priorKills:number)=>Math.max(1,Math.round(base*openingRate(priorKills)))
export function finishes(p:Profile,h=stats(p)){
 const visited=Object.values(p.history).filter(run=>run.kills>0).length
 const goals:[string,number,number][]=[
   ['初始配色',1,1],['累计击杀',h.kills,3],['爆头击杀',h.headshots,2],
   ['单次连杀',h.best,5],['有击杀的战区',visited,2],['累计击杀',h.kills,36]
 ]
 return colors.map((c,i)=>{
   const [label,count,goal]=goals[i]
   return {...c,label,count:Math.min(count,goal),goal,open:count>=goal||p.accent===i}
 })
}
export function settleKill(p:Profile,base:number,head:boolean,streak:number){
 return creditKill(p,contractAward(base,stats(p).kills),head,streak)
}
export function creditKill(p:Profile,award:number,head:boolean,streak:number,blade=false,weapon:WeaponId|'device'=p.gun){
 const h=p.history[p.map]??=blankHistory()
 const previous=stats(p),before=finishes(p,previous)
 p.money+=award;p.earned+=award
 h.kills++;if(head)h.headshots++
 h.earned+=award;h.best=Math.max(h.best,streak)
 if(blade)p.ops.blade++
 else if(weapon==='device')p.ops.field.explosive++
 else p.weaponKills[weapon]=(p.weaponKills[weapon]??0)+1
 const unlocked=finishes(p).filter((c,i)=>c.open&&!before[i].open)
 return {award,unlocked,kills:previous.kills+1}
}
// Historical invoices use the v2 catalogue. Only newly bought levels use current prices.
const legacyCosts:Record<Mod,number[]>={
 scan:[500,2500,10000,50000,250000],lock:[1000,5000,25000,100000,500000,2000000],head:[2500,12000,60000,300000,1500000],trigger:[3000,15000,75000,400000,2000000],
 magnet:[800,4000,20000,100000],stable:[1000,5000,25000,150000],breach:[5000,25000,150000,750000,4000000],chain:[8000,40000,200000,1000000,5000000],blast:[10000,50000,250000,1500000],
 power:[15000,75000,400000,2000000,10000000],clip:[20000,100000,500000,3000000],fast:[8000,40000,200000],armor:[12000,60000,300000,1500000,8000000],vamp:[18000,90000,450000,2500000],
 rate:[25000,125000,750000,4000000,20000000],stride:[10000,50000,250000],dash:[40000,200000,1000000],clock:[60000,300000,1500000],profit:[80000,400000,2000000,10000000,50000000],combo:[100000,500000,2500000,15000000],
 rarity:[50000,250000,1200000,6000000,30000000],bounty:[100000,500000,2500000,15000000,80000000]
}
const earlyMagnetPrices=[30000,150000,750000,4000000].flatMap(base=>Array.from({length:10},(_,i)=>Math.ceil(base*Math.pow(1.18,i))))
export function spent(p:Profile){
 const inventory=fieldSpend(p)+sectors.reduce((v,m)=>v+(p.unlocked.includes(m.id)?m.price:0),0)+p.owned.reduce((sum,w)=>sum+guns[w].price,0)
 return inventory+perks.reduce((sum,d)=>{
   const old=p.legacyLevels?.[d.id]??0
   const invoiced=legacyCosts[d.id].slice(0,old).reduce((a,b)=>a+Math.ceil(b*1.5),0)
   const early=d.id==='magnet'&&!old?p.earlyMagnet??0:0
   return sum+invoiced+earlyMagnetPrices.slice(0,early).reduce((a,b)=>a+b,0)+d.cost.slice(old*10+early,p.levels[d.id]??0).reduce((a,b)=>a+b,0)
 },0)
}
export function decode(text:string){
 const q=JSON.parse(text)
 if(!q||q.version!==1||!Array.isArray(q.owned)||!q.owned.includes('pistol')||!q.history||!q.levels||!q.opts)throw Error('无法识别这份存档')
 const p=fresh()
 const safe=(v:any,max=1e15,initial=0)=>typeof v==='number'&&Number.isFinite(v)?clamp(Math.round(v),0,max):initial
 p.owned=weapons.filter(id=>q.owned.includes(id))
 if(p.owned.includes(q.gun))p.gun=q.gun
 for(const {id,cost} of perks){
   if(q.levels[id]>0)p.levels[id]=safe(q.levels[id],cost.length)
   if(p.levels[id]&&q.tuning?.[id]!==undefined)p.tuning[id]=safe(q.tuning[id],p.levels[id])
 }
 p.unlocked=sectors.filter(m=>m.price===0||(Array.isArray(q.unlocked)&&q.unlocked.includes(m.id))).map(m=>m.id)
 p.money=safe(q.money)
 for(const map of sectors)if(q.history[map.id]){
   const h=blankHistory()
   for(const key of Object.keys(h) as (keyof History)[])h[key]=safe(q.history[map.id][key])
   p.history[map.id]=h
 }
 for(const id of weapons)if(q.weaponKills?.[id])p.weaponKills[id]=safe(q.weaponKills[id])
 chooseMap(p,q.map)
 if(q.economy!=null&&![1,2,3].includes(q.economy))throw Error('无法识别这份存档的经济版本')
 for(const d of perks){
   const id=d.id,level=p.levels[id]??0
   const old=q.economy===3?safe(q.legacyLevels?.[id],Math.floor(level/10)):Math.min(level,legacyCosts[id].length)
   if(old)(p.legacyLevels??={})[id]=old
   if(q.economy!==3&&old){
     p.levels[id]=old*10
     if(p.tuning[id]!==undefined)p.tuning[id]=Math.min(old,p.tuning[id]!)*10
   }
 }
 p.ops=decodeCareer(q.ops,stats(p).kills>0||p.money>0||safe(q.earned)>0)
 if(q.economy!==3){
   p.ops.field.paid=[];p.ops.field.rank=0
   p.unlocked=p.unlocked.filter(id=>id!=='spillway'&&id!=='zenith')
   if(!p.unlocked.includes(p.map))p.map='port'
 }
 if(!licensed(p,p.ops.mode))p.ops.mode='duel'
 if(perks.some(d=>d.id===q.goal&&(p.levels[d.id]??0)<d.cost.length))p.goal=q.goal
 if(q.economy===3&&q.earlyMagnet)p.earlyMagnet=safe(q.earlyMagnet,p.levels.magnet??0)
 let total=p.money+spent(p)
 // Accept the short-lived first v3 price only if the entire previous invoice matches.
 if(q.economy===3&&safe(q.earned)!==total&&p.levels.magnet&&!p.legacyLevels?.magnet&&!p.earlyMagnet){
   p.earlyMagnet=p.levels.magnet
   total=p.money+spent(p)
 }
 if((q.economy===3||q.economy===2)&&safe(q.earned)!==total)throw Error('余额与消费记录不一致')
 p.earned=total
 p.accent=safe(q.accent,colors.length-1)
 p.skill=safe(q.skill,2,1)
 for(const k of Object.keys(initialOptions) as (keyof Options)[]){
  if(typeof p.opts[k]==='boolean'&&typeof q.opts[k]==='boolean')Object.assign(p.opts,{[k]:q.opts[k]})
 }
 const o=p.opts,qo=q.opts
 const range=(x:any,l:number,r:number,f:number)=>typeof x==='number'&&isFinite(x)?clamp(x,l,r):f
 o.volume=range(qo.volume,0,1,o.volume);o.sensitivity=range(qo.sensitivity,.2,3.5,o.sensitivity)
 o.shake=range(qo.shake,0,1,o.shake)
 o.quality=safe(qo.quality,2,2);o.fov=Math.round(range(qo.fov,55,95,o.fov));o.cross=safe(qo.cross,5);o.tint=safe(qo.tint,5)
 o.aimColor=typeof qo.aimColor==='string'&&/^#[a-f\d]{6}$/i.test(qo.aimColor)?qo.aimColor.toLowerCase():''
 o.aimStyle=safe(qo.aimStyle,2);o.aimLength=safe(qo.aimLength,24,o.aimLength);o.aimGap=safe(qo.aimGap,20,o.aimGap)
 o.aimWeight=Math.max(1,safe(qo.aimWeight,6,o.aimWeight));o.aimAlpha=Math.max(2,safe(qo.aimAlpha,10,o.aimAlpha))
 o.aimEdge=safe(qo.aimEdge,2);o.aimDot=safe(qo.aimDot,8,o.aimDot)
 if(o.aimStyle!==2&&!o.aimLength&&!o.aimDot)o.aimDot=2
 return p
}
const key='overdrive.arena.profile.1'
export class LocalSave {
  status='本地存档'
  private doNotOverwrite=false
  private volatile=false
  private last=''
  load(){
    let s:string|null=null,b:string|null=null
    try{
     s=storage().getItem(key);b=storage().getItem(key+'.bak')
    }catch{this.volatile=true;this.status='临时存档 · 请手动导出'}
    for(const v of [s,b]){
      if(!v)continue
      try{
        const data=decode(v)
        if(v!==s)this.status='已恢复备份'
        else this.last=s
        return data
      }catch{}
    }
    if(s||b){this.doNotOverwrite=true;this.status='存档异常 · 请导入备份'}
    return fresh()
  }
  write(p:Profile,force=false){
    if(this.doNotOverwrite&&!force)return false
    try{
      const json=JSON.stringify(p)
      if(this.last===json)return true
      if(this.last)storage().setItem(key+'.bak',this.last)
      storage().setItem(key,json)
      this.last=json
      if(this.volatile||this.doNotOverwrite)this.status='本地存档'
      this.volatile=false;this.doNotOverwrite=false
      return true
    }catch{this.status='未能保存 · 请手动导出';this.volatile=true;return false}
  }
}



