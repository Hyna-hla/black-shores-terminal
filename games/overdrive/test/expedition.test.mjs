import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles:[bundle]}=await build({
  stdin:{contents:[
    "export * from './src/expedition'",
    "export * from './src/operations'",
    "export * from './src/profile'",
    "export * from './src/catalog'",
    "export * from './src/trajectory'",
    "export {Commander} from './src/art/gadgets'",
    "export {maps} from './src/maps'",
    "export * from './src/space'"
  ].join('\n'),resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,platform:'node',format:'esm',write:false
})
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const {fresh,decode,spent,purchase,researchGear,fieldSpend,honors,licensed,unlockMap,
  Expedition,Operation,weapons,modes,weaponTech,veteran,flight,Space,Commander,maps}=api

function reconcile(p){p.earned=p.money+spent(p);return p}
function richProfile(){
  const p=fresh()
  p.money=2_000_000_000
  p.earned=p.money
  return p
}

test('licensed modes, paid maps and gear never arrive as free inventory',()=>{
  const p=fresh()
  assert.deepEqual(Object.keys(modes).filter(id=>licensed(p,id)),['campaign','duel'])
  for(const spec of api.licenses){
    assert.ok(spec.price>0)
    assert.equal(purchase(p,spec.id),false)
    assert.equal(licensed(p,spec.id),false)
    if(spec.need===0){
      const buyer=fresh()
      buyer.earned=buyer.money=spec.price-1
      assert.equal(purchase(buyer,spec.id),false)
      buyer.earned++;buyer.money++
      assert.ok(purchase(buyer,spec.id))
      assert.equal(buyer.money,0)
      assert.ok(licensed(decode(JSON.stringify(buyer)),spec.id))
    }
  }
  assert.equal(p.unlocked.includes('spillway'),false)
  assert.equal(unlockMap(p,'spillway'),false)
  assert.equal(licensed(p,'relay'),false)
  assert.equal(licensed(p,'siege'),false)
  assert.deepEqual(p.ops.field.paid,[])
  const rich=richProfile()
  assert.ok(unlockMap(rich,'spillway'))
  assert.equal(rich.unlocked.filter(id=>id==='spillway').length,1)
  assert.equal(unlockMap(rich,'spillway'),false,'map unlock is not charged twice')
  assert.ok(purchase(rich,'relay'))
  assert.equal(purchase(rich,'relay'),false,'duplicate license charged once')
  assert.equal(purchase(rich,'emp'),false,'commission-gated gear is not gifted')
  assert.equal(licensed(rich,'relay'),true)
  assert.equal(licensed(rich,'emp'),false)
  assert.ok(rich.money<2_000_000_000)
})

test('commission gate, research payment and save reload preserve one balance',()=>{
  const p=richProfile()
  p.ops.field.paid=['frag']
  p.ops.records.relay={plays:1,wins:1,best:0,bestPay:0}
  p.ops.records.duel={plays:1,wins:1,best:1,bestPay:1}
  p.ops.blade=2
  p.ops.field.perfect=1
  p.history.port={kills:3,headshots:3,deaths:0,earned:3,best:5,seconds:0}
  assert.ok(honors(p)>=2)
  const before=p.money
  assert.ok(researchGear(p))
  assert.equal(p.ops.field.rank,1)
  assert.ok(p.money<before)
  assert.ok(researchGear(p),'a paid research tier can advance to the next tier')
  assert.equal(p.ops.field.rank,2)
  reconcile(p)
  const q=decode(JSON.stringify(p))
  assert.equal(q.ops.field.rank,2)
  assert.deepEqual(q.ops.field.paid,['frag'])
  assert.equal(q.money,p.money)
  assert.equal(q.earned,p.earned)
  assert.equal(q.money+fieldSpend(q),q.earned)
  assert.equal(researchGear(q),false,'reloaded profile cannot buy past the available commission tier')
})

test('relay requires three valid kills for each weapon and rejects wrong order',()=>{
  const run=new Expedition()
  assert.equal(run.promote('smg',1),false)
  assert.equal(run.leg,'pistol')
  let clock=0
  for(const id of weapons){
    assert.equal(run.leg,id)
    assert.equal(run.promote(id,clock+.1),false)
    assert.equal(run.promote(id,clock+.2),false)
    assert.equal(run.promote(id,clock+.3),true)
    assert.equal(run.legKills,0)
    clock+=1
  }
  assert.equal(run.complete,true)
  assert.equal(run.splits.length,8)
  assert.equal(run.promote('pistol',clock),false,'completed relay cannot add a ninth leg')
  assert.ok(run.summary().splits.every((s)=>s.seconds>.29&&s.seconds<1.01))
})

test('breakout offers three distinct drafts, needs the boss, and caps permanent returns',()=>{
  const run=new Expedition()
  const chosen=[]
  for(let wave=0;wave<4;wave++){
    assert.equal(run.finishWave(()=>.01,true),true)
    assert.equal(run.offer.length,3)
    assert.equal(new Set(run.offer.map(x=>x.code)).size,3)
    chosen.push(run.choose(0).code)
    assert.equal(run.offer.length,0)
  }
  assert.equal(run.cleared,4)
  assert.equal(run.finishWave(()=>.01,true),false,'final wave cannot clear before boss')
  run.bossDown=true
  assert.equal(run.finishWave(()=>.01,true),true)
  assert.equal(run.cleared,5)
  assert.equal(new Set(chosen).size,chosen.length)
  assert.equal(run.finishWave(()=>.01,true),false,'cleared breakout cannot advance again')
  assert.ok(api.drafts.some(d=>d.code==='bounty'&&d.name==='悬赏增幅'))
  const shield=new Expedition()
  shield.locked=true
  assert.equal(shield.breakShield(true,.6),false)
  assert.equal(shield.breakShield(true,.6),true)
  assert.equal(shield.broken,1)
  assert.equal(shield.shieldFloor(790),263)
  shield.locked=true
  assert.equal(shield.breakShield(true,1.2),true,'the second shield needs its own EMP/hold phase')
  assert.equal(shield.broken,2)
  assert.equal(shield.shieldFloor(790),0)
  const p=richProfile()
  p.ops.records.relay={plays:10,wins:10,best:0,bestPay:0}
  p.ops.field.cleared=10
  assert.equal(veteran(p),70,'permanent return is capped per track')
  assert.deepEqual(weaponTech(5),{cooldown:.6,lure:4,heal:16,extraStun:1.75,reward:70})
})

test('boss strike freeze postpones both warning resolution and next strike',()=>{
  const boss=new Commander(),pos={x:0,y:0,z:0},player={x:2,y:0,z:2}
  boss.start(0)
  assert.equal(boss.update(2.59,pos,player,0,true,false),undefined)
  assert.ok(boss.update(2.6,pos,player,0,true,false)?.warning)
  const before=boss.eta(2.6)
  boss.freeze(2.7,3.7)
  assert.ok(boss.eta(3.7)>1.4&&boss.eta(3.7)<1.5)
  assert.equal(boss.update(4.15,pos,player,0,true,false),undefined)
  const impact=boss.update(5.15,pos,player,0,true,false)
  assert.ok(impact&&!impact.warning)
  assert.ok(boss.eta(5.15)===0)
})

test('a deployed device slides down walls, stops at the floor and cannot affect targets through cover',()=>{
  const space=new Space({size:[40,40],blocks:[{x:0,z:-2,w:10,d:.06,h:6,base:0}]})
  const points=flight(space,{x:0,y:1.6,z:0},{x:0,y:0,z:-1}),end=points.at(-1)
  assert.ok(end.y<.12&&end.z>-2&&end.z<-1.75)
  for(let i=1;i<points.length;i++)assert.ok(points[i].z<=points[i-1].z)
  for(const kind of [0,1,2]){
    assert.equal(api.pulseAt(space,end,{x:0,y:0,z:-3},kind),0)
    assert.equal(api.pulseAt(space,end,{x:0,y:0,z:-1},kind),1)
  }
})
test('high repair toss uses a landing point instead of an airborne impact',()=>{
  const map=maps[0],space=new Space(map),start=space.point(map.a[0])
  const origin={x:start.x,y:start.y+1.55,z:start.z}
  const points=flight(space,origin,{x:0,y:.96,z:-.28})
  const end=points.at(-1)
  const floor=space.floor(end.x,end.z,end.y+.25)
  assert.ok(points.length>20)
  assert.ok(Math.abs(end.y-floor)<.31,'repair ended at y='+end.y+', floor='+floor)
  assert.ok(space.clear(end.x,floor,end.z,.085,.17))
})

test('range remains non-economic while normal mode still records kills',()=>{
  const p=fresh(),before=JSON.stringify(p)
  const range=new Operation({...p,ops:{...p.ops,mode:'range'}},1)
  range.frag(0,1,true)
  assert.equal(range.payout(500,1,true,undefined).award,0)
  assert.equal(range.finish('校准平台'),undefined)
  assert.equal(JSON.stringify(p),before)
  const normal=new Operation(p,modes.duel.count)
  normal.frag(0,1,true)
  assert.ok(normal.payout(500,1,true,undefined).award>0)
})
