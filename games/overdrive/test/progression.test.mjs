import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles:[bundle]}=await build({
  stdin:{contents:[
    "export * from './src/profile'",
    "export * from './src/catalog'"
  ].join('\n'),resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,platform:'node',format:'esm',write:false
})
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const {fresh,perk,perks,quotePerk,buyPerk,effective,spent,decode}=api

test('every cheat is a ten-step paid ladder with an exponential price ramp',()=>{
  assert.equal(perks.length,22)
  for(const def of perks){
    assert.ok(def.cost.length>=30,`${def.id} keeps enough micro-levels`)
    for(let i=1;i<def.cost.length;i++)assert.ok(def.cost[i]>def.cost[i-1],`${def.id} price step ${i} rises`)
  }
  const lock=perk('lock')
  assert.equal(lock.cost[0],60000)
  assert.equal(lock.cost[1],70800)
  assert.ok(lock.cost[9]>=250000)
})

test('single, ten-step and maximum purchase modes keep the ledger exact',()=>{
  const p=fresh()
  p.earned=p.money=2_500_000
  assert.equal(buyPerk(p,'scan'),true)
  assert.equal(p.levels.scan,1)
  assert.equal(effective(p,'scan'),1)
  const ten=quotePerk(p,'scan',10)
  assert.equal(ten.steps,10)
  assert.equal(buyPerk(p,'scan',10),true)
  assert.equal(p.levels.scan,11)
  const before=p.money
  const max=quotePerk(p,'scan',Infinity)
  assert.ok(max.steps>0)
  assert.equal(buyPerk(p,'scan',Infinity),true)
  assert.ok(p.levels.scan>11)
  assert.equal(p.money,before-max.cost)
  assert.equal(p.earned,2_500_000)
  assert.equal(p.earned,spent(p)+p.money)
  assert.equal(quotePerk(p,'scan',Infinity).steps,0)
  assert.equal(buyPerk(p,'scan',Infinity),false)
  assert.ok(p.money<perk('scan').cost[p.levels.scan])
  assert.deepEqual(decode(JSON.stringify(p)),p)
})

test('pinned targets include unpaid prerequisites, survive reloads and never buy automatically',()=>{
  const p=fresh();p.goal='lock';p.money=p.earned=1_071_428
  const next=api.upgradeGoal(p)
  assert.deepEqual(next,{name:'自瞄 Lv.1',total:1_071_428,gap:0,step:'scan',locked:true})
  assert.ok(buyPerk(p,'scan',29))
  assert.equal(api.upgradeGoal(p).total,p.money)
  assert.ok(buyPerk(p,'scan'))
  const q=decode(JSON.stringify(p))
  assert.equal(q.goal,'lock')
  assert.equal(api.upgradeGoal(q).step,'lock')
  assert.equal(q.levels.lock,undefined)
  assert.ok(buyPerk(q,'lock'))
  assert.equal(q.money,0);assert.equal(api.upgradeGoal(q).gap,70_800)
  q.goal='bounty'
  assert.equal(api.upgradeGoal(q).step,'profit')
})

test('self-aim keeps its front-loaded prerequisite and is never free',()=>{
  const p=fresh();p.money=1_000_000
  assert.equal(quotePerk(p,'lock',1).steps,0,'scan prerequisite is required')
  p.levels.scan=20
  assert.equal(quotePerk(p,'lock',1).steps,0,'distance-only scan cannot unlock aim')
  p.levels.scan=30
  const quote=quotePerk(p,'lock',1)
  assert.equal(quote.cost,60000)
  assert.equal(buyPerk(p,'lock',1),true)
  assert.equal(p.levels.lock,1)
  assert.ok(p.money<1_000_000)
})

test('all micro-levels have distinct effects, prerequisites cost less than downstream unlocks',()=>{
  for(const d of perks){
    assert.equal(d.effects.length,d.cost.length)
    assert.equal(new Set(d.effects.map(t=>t.replace(/^Lv\.\d+\s*/,''))).size,d.cost.length,d.id)
    if(d.req)assert.ok(d.cost[0]>perk(d.req[0]).cost[0],d.id)
  }
  assert.equal(perks.reduce((v,d)=>v+d.cost.length,0),perks.reduce((v,d)=>v+d.effects.length,0))
  assert.ok(perk('magnet').effects[0].includes('0.9 厘米'))
  assert.ok(perk('lock').effects[0].includes('0.65° · 8°/秒'))
  assert.ok(perk('lock').effects.at(-1).includes('360°'))
  assert.equal(api.savedRoundsAt(3.1),1)
  assert.equal(api.savedRoundsAt(3.9),9)
  assert.equal(api.savedRoundsAt(4),10)
  for(let i=1;i<=perk('trigger').cost.length;i++)assert.ok(api.delayAt(i/10)<api.delayAt((i-1)/10))
  assert.equal(api.delayAt(perk('trigger').cost.length/10),0)
  for(const w of api.weapons)for(let i=1;i<=30;i++)
    assert.ok(api.loadTime(w,0,i/10)<api.loadTime(w,0,(i-1)/10),w+' has a benefit even when capacity rounds up')
  for(let i=1;i<=30;i++){
    const a=(i-1)/10,b=i/10
    assert.ok(api.dashCooldownAt(b)<api.dashCooldownAt(a)&&api.strideAt(b)>api.strideAt(a))
  }
})

test('a v2 invoice survives migration, discounted history, new purchases and repeated reloads',()=>{
  const legacy={...fresh(),economy:2,levels:{scan:2,lock:1,magnet:1},tuning:{scan:1,magnet:0},money:1000000,earned:1007200}
  legacy.ops.mode='clash'
  const p=decode(JSON.stringify(legacy))
  assert.deepEqual(p.levels,{scan:20,lock:10,magnet:10})
  assert.equal(p.tuning.scan,10);assert.equal(p.tuning.magnet,0)
  assert.equal(p.ops.mode,'duel');assert.deepEqual(p.ops.field.paid,[])
  assert.equal(spent(p),7200);assert.equal(p.earned,legacy.earned)
  assert.deepEqual(decode(JSON.stringify(p)),p)
  assert.equal(buyPerk(p,'lock'),false)
  assert.equal(p.money,1_000_000)
  p.campaign.cleared=18;p.campaign.ratings=Array(18).fill(2)
  assert.equal(buyPerk(p,'lock'),false,'old ownership remains but new purchases require bone scan')
  const bridge=quotePerk(p,'scan',10).cost
  assert.equal(bridge,846_771)
  p.money+=bridge;p.earned+=bridge
  assert.ok(buyPerk(p,'scan',10));assert.equal(p.tuning.scan,10)
  assert.ok(buyPerk(p,'lock'))
  assert.equal(p.money,700000)
  assert.equal(p.earned,legacy.earned+bridge)
  assert.equal(p.earned-p.money,7200+bridge+300000)
  assert.deepEqual(decode(JSON.stringify(p)),p)
  assert.throws(()=>decode(JSON.stringify({...p,money:p.money+1})),/余额/)
})

test('first v3 magnet invoices retain their paid price without discounting later purchases',()=>{
  const p=decode(JSON.stringify({...fresh(),economy:3,levels:{scan:10,magnet:1},money:100000,earned:100000+705642+30000}))
  assert.equal(p.earlyMagnet,1)
  assert.equal(p.v3Levels.scan,10)
  assert.ok(buyPerk(p,'magnet'))
  assert.equal(p.money,100000-perk('magnet').cost[1])
  assert.deepEqual(decode(JSON.stringify(p)),p)
})

test('scan and kill-reward pricing, 1.1 exponential gain and v3 to v4 migration stay exact',()=>{
  assert.equal(perk('scan').cost[0],1000)
  assert.equal(perk('profit').cost[0],10000)
  assert.equal(perk('profit').req,undefined)
  for(let rank=0;rank<=50;rank++){
    assert.ok(Math.abs(api.gainAt(rank/10)-Math.pow(1.1,rank))<1e-9,'gainAt rank '+rank)
  }
  const p=fresh()
  p.money=p.earned=20000
  assert.ok(buyPerk(p,'scan'))
  assert.ok(buyPerk(p,'profit'))
  assert.equal(p.money,9000)
  assert.equal(spent(p),11000)
  const v3Scan=30000,v3Profit=700000
  const v3Save={...fresh(),economy:3,levels:{scan:1,profit:1},money:50000,earned:50000+v3Scan+v3Profit}
  const migrated=decode(JSON.stringify(v3Save))
  assert.equal(migrated.economy,4)
  assert.deepEqual(migrated.v3Levels,{scan:1,profit:1})
  assert.equal(spent(migrated),v3Scan+v3Profit)
  assert.ok(buyPerk(migrated,'scan'))
  assert.equal(migrated.money,50000-perk('scan').cost[1])
  assert.deepEqual(decode(JSON.stringify(migrated)),migrated)
})

test('all 22 branches can be bought from scratch and still round-trip with exact large balances',()=>{
  const p=fresh();p.money=p.earned=500_000_000_000
  p.campaign.cleared=60;p.campaign.ratings=Array(60).fill(3)
  for(let round=0;round<perks.length;round++)for(const d of perks)buyPerk(p,d.id,Infinity)
  for(const d of perks)assert.equal(p.levels[d.id],d.cost.length,d.id)
  assert.equal(p.money+spent(p),p.earned)
  assert.deepEqual(decode(JSON.stringify(p)),p)
})
