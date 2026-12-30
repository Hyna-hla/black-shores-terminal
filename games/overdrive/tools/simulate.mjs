// Event simulation. The controller is a statistical player, not a rendered bot.
// Transactions, objective state, prerequisites and all reward math are live rules.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import g from './rules.mjs'
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=')
const out=resolve(arg('out')||fileURLToPath(new URL('../../../proof/arena-balance/',import.meta.url)))
const samples=+(arg('seeds')||9)
assert.ok(Number.isInteger(samples)&&samples>=1&&samples<=100)
const to=(v,n=2)=>+v.toFixed(n)
const dates=[10,30,60,120,180,300,480]
const configs=[
 // Target search/approach seconds, hit probability, manual head share,
 // death probability per contact, desired gun, budget share, perk emphasis.
 ['普通',5.7,.42,.17,.135,'rifle',.20,{stable:2,armor:3,fast:2,power:3,vamp:3,lock:2}],
 ['熟练',2.9,.67,.36,.052,'burst',.25,{stable:2,rate:5,power:4,magnet:2,stride:3}],
 ['爆头高手',3.0,.76,.78,.044,'rail',.34,{breach:6,fast:4,power:3,rate:4,stable:3}],
 ['经济优先',5.1,.46,.21,.117,'rifle',.09,{profit:96,bounty:64,rarity:28,combo:45}],
 ['自动化优先',5.35,.44,.18,.116,'lmg',.11,{lock:95,trigger:65,head:52,breach:28,scan:3}],
 ['武器伤害优先',4.8,.5,.25,.097,'cannon',.57,{power:45,rate:34,clip:15,blast:12,chain:8}]
]
const tiers=g.perks.reduce((n,d)=>n+d.cost.length,0)
const sum=a=>a.reduce((s,v)=>s+v,0)
const inventory=sum(g.weapons.map(id=>g.guns[id].price))+sum(g.sectors.map(m=>m.price))+sum(g.licenses.map(l=>l.price))
const costs=g.perks.map(d=>{
 const first=Math.max(1,...g.perks.map(k=>k.req?.[0]===d.id?k.req[1]:0))
 return {id:d.id,name:d.name,ranks:d.cost.length,required:first,entry:sum(d.cost.slice(0,first)),full:sum(d.cost)}
})
const minimum=inventory+g.research[0]+sum(costs.map(c=>c.entry)),graduate=inventory+g.research[0]+sum(costs.map(c=>c.full))
const profileLevel=(p,id)=>g.effective(p,id)/10
const allOwned=p=>p.owned.length===g.weapons.length&&p.unlocked.length===g.sectors.length&&
 p.ops.field.paid.length===g.licenses.length&&p.ops.field.rank>0&&g.perks.every(d=>(p.levels[d.id]??0)>0)
const countRanks=p=>sum(Object.values(p.levels))
const tick=.25
function simulate(cfg,seed){
 const [name,search,accuracy,manualHead,risk,favorite,gunShare,weights]=cfg
 const p=g.fresh(),rng=g.random(seed),loot=g.random(seed^0x7ab34),steps=[],stats={},unlocks={}
 const l=id=>profileLevel(p,id)
 let t=0,kills=0,deaths=0,lastBuy=0,longest=0,purchases=0,gunCosts=0
 let sites=0,drafts=0,bosses=0,passes=0,bonus=0,shotCash=0,mainGap=0,dividends=0
 const curves=()=>({damage:to(g.damageScaleAt(l('power')),3),rpm:to(g.rateScaleAt(l('rate')),3),
   cone:to(g.aimRangeAt(l('lock')),3),turn:to(g.turnSpeedAt(l('lock'))),head:to(100*g.headChanceAt(l('head')),1),
   triggerMs:l('trigger')?to(g.delayAt(l('trigger'))*1000):null,passive:l('trigger')>=4,
   pierce:to(g.reachAt(l('breach'),p.gun)),wallDamage:to(100*g.retentionAt(l('breach'),p.gun)),
   headMultiplier:to(g.headDamageAt(l('blast')),3),ads:to(g.adsScaleAt(l('chain')),3),armor:to(g.armorAt(l('armor'))*100,1),
   income:to(g.gainAt(l('profit'))*g.bountyGainAt(l('bounty')),3)})
 function checkpoint(){
   if(steps.length>=dates.length||t<dates[steps.length]*60)return
   const v=curves(),w=g.guns[p.gun]
   steps.push({minutes:dates[steps.length],earned:p.earned,wallet:p.money,guns:p.owned.map(id=>g.guns[id].code),
     equipped:w.code,levels:{...p.levels},ranks:countRanks(p),maps:[...p.unlocked],licenses:[...p.ops.field.paid],research:p.ops.field.rank,
     cleared:p.campaign.cleared,leg:p.campaign.checkpoint,patrols:p.campaign.patrols,kills,deaths,...v,
     body:to(w.damage*v.damage,1),mag:g.capacity(p.gun,l('clip')),reload:to(g.loadTime(p.gun,l('fast'),l('clip'))),
     kpm:to(kills*60/t),killPay:shotCash,phasePay:bonus,dividends})
 }
 function shop(){
   const before=p.money
   // Purchase licenses and maps from income when they fit the budget.
   // A held gun may differ from the latest purchase.
   const complete=p.campaign.cleared===60
   for(const id of g.weapons.slice(p.owned.length)){
     if(!complete&&gunCosts+g.guns[id].price>p.earned*gunShare)break
     if(!g.buyGun(p,id))break
     gunCosts+=g.guns[id].price;unlocks[id]=to(t/60)
   }
   p.gun=p.owned.includes(favorite)?favorite:p.owned.includes('rifle')?'rifle':p.owned.at(-1)
   for(const m of g.sectors)if(!p.unlocked.includes(m.id)&&(complete||m.price<=p.earned*.12))g.unlockMap(p,m.id)
   for(const d of g.licenses)if(!g.licensed(p,d.id)&&(complete||d.price<=p.earned*.09))g.purchase(p,d.id)
   if(!p.ops.field.rank&&p.earned>=g.research[0]*10)g.researchGear(p)
   // Weight upstream purchases too. Reserve funds for the best candidate
   // when another low-impact upgrade would delay it.
   for(let n=0;n<tiers;n++){
     let pick,score=Infinity
     for(const d of g.perks){
       let next=d
       if((p.levels[d.id]??0)>=d.cost.length||g.pendingGate(p,d.id))continue
       while(next.req&&(p.levels[next.req[0]]??0)<next.req[1])next=g.perk(next.req[0])
       if(g.pendingGate(p,next.id))continue
       const rank=p.levels[next.id]??0,price=next.cost[rank]
       const weight=(weights[d.id]??1)*(rank===0?1.65:1)
       if(price/weight<score){pick=next;score=price/weight}
     }
     if(!pick||!g.buyPerk(p,pick.id))break
     if(p.levels[pick.id]===1)unlocks[pick.id]=to(t/60)
     if(pick.id==='trigger'&&p.levels.trigger===40)unlocks.auto=to(t/60)
   }
   if(before!==p.money){if(!stats.first)mainGap=Math.max(mainGap,t-lastBuy);purchases++;longest=Math.max(longest,t-lastBuy);lastBuy=t}
   if(!stats.allInitial&&allOwned(p))stats.allInitial=t
   if(!stats.graduated&&countRanks(p)===tiers&&allOwned(p))stats.graduated=t
 }
 function award(o,id,kind,quality,head,shot){
   const base=g.cashFor(kind,head,o.streak,l('profit'),l('combo'),g.qualityGainAt(quality),l('bounty'))
   o.frag(0,id,head)
   if(shot?.device)o.tacticalUntil=o.elapsed+6
   const pay=o.payout(base,id,head,shot,loot())
   g.creditKill(p,pay.award,head,o.streak,!!shot?.blade,p.gun)
   shotCash+=pay.award;kills++
 }
 // One ordinary 20-second duel provides the fifth attainable commission,
 // alongside blade, device assists, headshot and zone accomplishments.
 function duel(){
   p.ops.mode='duel'
   const o=new g.Operation(p,1)
   for(let s=0;s<20;s++){o.step(1);t++;if(s===6||s===16)award(o,1,'soldier',0,false)}
   const r=o.finish('port');bonus+=r.victory
 }
 while((steps.length<dates.length||!stats.graduated||!stats.first)&&t<3600*42){
   if(p.campaign.cleared===1&&!p.ops.records.duel)duel()
   if(p.campaign.cleared===60)p.campaign.selected=g.patrolIndex(p.campaign)
   p.ops.mode='campaign'
   const o=new g.Operation(p,6),c=o.campaign,z=c.spec.zone,map=g.arena(c.spec.map)
   const cover=map.blocks.filter(b=>!b.dir&&b.base<=1.25&&b.h+b.base>1.25).map(b=>Math.min(b.w,b.d))
   let leg=-1,site=-1,point=map.a[0],travel=0,respawn=0,nextShop=t+30,contact=0,enemy,party
   while(!c.done){
     if(t>3600*43)throw Error('stalled '+name+' '+c.spec.index+' '+c.leg)
     if(leg!==c.leg){
       leg=c.leg;party=g.formation(z,c.spec.slot,leg);site=-1;enemy=null
       if(o.run.chosen.length<c.needsDraft){
         o.run.deal(g.random((c.spec.index+1)*97+leg),g.gearFor(p)>=0)
         const priority=['charge','rapid','pierce','stride','shell','pulse','echo','rescue','spark']
         const code=priority.find(k=>o.run.offer.some(d=>d.code===k))
         o.run.choose(o.run.offer.findIndex(d=>d.code===code));drafts++
       }
     }
     if(t>=nextShop){shop();nextShop=t+30}
     if(c.site!==site){
       site=c.site;travel=0
       if(site>=0){
         const dst=map.sites[site]
         travel=(Math.hypot(dst[0]-point[0],dst[1]-point[1])*1.5+3)/(5.8*g.strideAt(l('stride'))*(o.run.has('stride')?1.22:1))
         travel*=.85+rng()*.65;point=dst;sites++
       }
     }
     t+=tick;o.step(tick)
     if(respawn>0){respawn-=tick;if(c.frontier)c.state.seconds+=tick;checkpoint();continue}
     const a=c.assignment
     if(!enemy){
       const boss=c.command,id=boss?6:c.marked&&rng()<.6?c.marked:1+Math.floor(rng()*a.count)
       const kind=g.classes[party[id-1]],quality=boss?3:g.rollQuality(z,l('rarity'),rng())
       const w=g.guns[p.gun]
       const scanned=l('scan')>=g.boneTier
       const aim=scanned?Math.min(1,g.aimRangeAt(l('lock'))/70)*Math.min(1,g.turnSpeedAt(l('lock'))/150):0
       const head=rng()<manualHead+(1-manualHead)*g.headChanceAt(l('head'))*aim
       const hit=Math.min(.98,accuracy+.11*g.steadyAt(l('stable'))+g.magnetAt(l('magnet'))*.24+aim*.28)
       const shotsPerSec=w.rpm/60*g.rateScaleAt(l('rate'))*(o.run.has('rapid')?1.26:1)*(p.gun==='lmg'?1.15:1)
       // Sample chest-high material along a near-normal path. Peek around
       // obstructions when a shot would be blocked or ineffective.
       const depth=cover.length&&rng()<.12?cover[Math.floor(rng()*cover.length)]*1.1:0
       const distance=rng()*Math.min(w.range,30)
       const power=g.wallPower(l('breach'),depth,p.gun),through=depth>0&&power>=.3
       const damage=g.rangePower(p.gun,distance)*(through?power:1)*w.damage*(w.pellets?5:1)*g.damageScaleAt(l('power'))*(o.run.has('charge')?1.35:1)*(head?g.headDamageAt(l('blast'))*(o.run.has('pierce')?1.75:1):1)
       const hp=boss?Math.round((1250+z*460)*g.zoneArmor(map.id)):
         Math.round(Math.round(Math.round(g.troops[kind].hp*(1+quality*.115)*(1+Math.min(.3,z*.045)))*g.zoneArmor(map.id))*a.armor)*(c.marked===id?1.22:1)
       const rounds=Math.ceil(hp/damage)/hit,mag=g.capacity(p.gun,l('clip'))
       const load=rounds/mag*(1-g.savedRoundsAt(l('clip'))/10)*g.loadTime(p.gun,l('fast'),l('clip'))*(o.run.has('rapid')?.65:1)
       const fire=(rounds-1)/shotsPerSec+(w.burst?rounds/3*.19/g.rateScaleAt(l('rate')):0)+load
       const hunt=search*(.32+1.36*rng())*(1-aim*.39)*(l('trigger')>=4?.63:1)/
         (1+.09*l('stride')+.025*l('scan')+(1-g.adsScaleAt(l('chain')))*.15)
       contact=Math.max(1.85/a.count,hunt+fire+(depth&&!through?.6:0)+(aim>0||l('trigger')?g.scanLead:0)+(boss?2*(1.2+2+rng()*3):0))
       const miss=!boss&&rng()<risk*(1+z*.06)*(1-g.armorAt(l('armor')))*(.98-Math.min(.48,g.vampAt(l('vamp'))*.009))*(o.run.has('shell')?.7:1)
       enemy={id,kind,quality,head,miss,boss,through,distance}
     }
     contact-=tick;travel-=tick
     if(contact<=0){
       const {id,kind,quality,head,miss,boss,through,distance}=enemy;enemy=null
       if(miss){
         o.frag(id,0);deaths++;respawn=2.3;checkpoint();continue
       }
       const blade=!boss&&rng()<.018,device=!blade&&!boss&&g.licensed(p,'frag')&&rng()<.043
       award(o,id,kind,quality,head&&!blade,{gun:p.gun,direct:!blade,blade:blade?'背刺':undefined,device,
         ads:true,aimSeconds:rng(),distance,through:through&&!blade,air:rng()<.05,last:rng()<.04,flick:rng()})
       if(boss){bosses++;o.run.bossDown=true}
     }
     if(c.tick(tick,site>=0&&site===c.site&&travel<=0,o.run.bossDown)){
       bonus+=o.completePhase();passes++;shop()
     }
     checkpoint()
   }
   const r=o.finish(map.name);assert.ok(r.won);dividends+=r.campaign.dividend
   if(!stats.first&&p.campaign.cleared===60){
     stats.first=t;stats.mainDividends=dividends;stats.mainEarned=p.earned;stats.mainRanks=countRanks(p);stats.bosses=bosses
     stats.firstStages=passes;stats.atFinish={...p.levels}
   }
   assert.equal(p.earned,p.money+g.spent(p))
   assert.equal(p.earned,shotCash+bonus)
 }
 assert.equal(stats.firstStages,300);assert.equal(stats.bosses,10)
 assert.ok(stats.first>=g.travelFloor()&&stats.allInitial>=g.travelFloor(g.finalAccess))
 assert.ok(stats.graduated>stats.first&&stats.graduated<=t,name+' '+JSON.stringify(stats))
 assert.equal(g.decode(JSON.stringify(p)).money,p.money)
 return {name,seed,...stats,unlocks,steps,sites,drafts,longestGap:to(longest/60),mainGap:to(mainGap/60),purchases}
}
const median=a=>a.slice().sort((u,v)=>u-v)[Math.floor(a.length/2)]
const data={samples,minimum,graduate,tiers,costs,configs,secondsFloor:g.travelFloor(),accessFloor:g.travelFloor(g.finalAccess),runs:[]}
mkdirSync(out,{recursive:true})
for(const cfg of configs){
 const runs=Array.from({length:samples},(_,i)=>simulate(cfg,15173+7919*i))
 const first=median(runs.map(r=>r.first)),typical=runs.find(r=>r.first===first)
 data.runs.push({name:cfg[0],first,minimum:Math.min(...runs.map(r=>r.first)),maximum:Math.max(...runs.map(r=>r.first)),
    initial:median(runs.map(r=>r.allInitial)),graduated:median(runs.map(r=>r.graduated)),typical,runs})
 console.log(cfg[0], 'first/initial/full (h)',[first,median(runs.map(r=>r.allInitial)),median(runs.map(r=>r.graduated))].map(n=>to(n/3600)),
   'auto (min)',typical.unlocks.auto,'longest gap (min)',typical.longestGap,
   'earned at 10m..8h (M)',typical.steps.map(s=>to(s.earned/1e6)),'ranks',typical.steps.map(s=>s.ranks))
}
writeFileSync(join(out,'simulation.json'),JSON.stringify(data,null,2))
console.log('Simulation evidence:',out)
