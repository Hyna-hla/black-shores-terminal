import test from 'node:test'
import assert from 'node:assert/strict'
import g from '../tools/rules.mjs'
const reload=p=>g.decode(JSON.stringify(p))
const point={x:1,y:0,z:6}
test('link quotes buy each shared prerequisite once, without introducing an invoice or a shortcut',()=>{
 for(const id of g.coreIds){
   const p=g.fresh(),route=g.coreRoute(p,id)
   assert.equal(route.first,'scan')
   p.money=p.earned=route.total
   for(let i=0;i<g.perks.length;i++){
     const {first,goal}=g.coreRoute(p,id)
     if(!first)break
     assert.ok(g.buyPerk(p,first,goal-(p.levels[first]??0)))
   }
   assert.equal(p.money,0)
   p.core=id
   assert.equal(g.activeCore(reload(p)),id)
   const [mod,n]=g.cores[id].need[0]
   p.tuning[mod]=n-1
   assert.equal(g.activeCore(reload(p)),undefined)
   assert.equal(reload(p).core,id)
   assert.equal(g.spent(p),route.total)
 }
})
test('three bounded snapshots persist, follow future upgrades and cannot inject equipment, unlocks, or money',()=>{
 const p=g.fresh()
 p.owned.push('smg');p.gun='smg'
 p.levels={scan:15,magnet:3};p.tuning={scan:10};p.core='pulse'
 p.kits[0]=g.readKit(p,p)
 p.gun='pistol';delete p.core
 p.tuning.scan=0;p.levels.magnet=4
 p.kits[1]={gun:'rail',core:'stasis',tuning:{blast:1}}
 p.kits[2]={gun:'pistol',core:'redline',tuning:{scan:500,lock:50,magnet:0}}
 p.kits[3]=p.kits[0];p.earned=g.spent(p)
 p.livery='stasis';p.mastery={stasis:3,pulse:2}
 const q=reload(p)
 assert.equal(q.livery,undefined);assert.deepEqual(q.mastery,{pulse:2})
 assert.equal(q.kits.length,3);assert.equal(g.applyKit(q,1),false)
 assert.equal(g.applyKit(q,0),true);assert.equal(q.gun,'smg');assert.equal(q.core,'pulse')
 assert.equal(g.effective(q,'magnet'),4);assert.equal(g.effective(q,'scan'),10)
 assert.equal(g.applyKit(q,2),true);assert.equal(q.core,undefined)
 assert.deepEqual(q.tuning,{magnet:0})
 assert.equal(g.spent(q),p.earned);q.money++
 assert.throws(()=>reload(q),/消费记录/)
})
test('an old profile with X on a mouse assist preserves all bindings and assigns a free link key',()=>{
 const p=g.fresh()
 delete p.bindings.KeyX;delete p.mastery;delete p.kits
 p.bindings.AimHead='KeyX';p.bindings.KeyR='KeyZ';p.bindings.Fire='Mouse3'
 const keys=reload(p).bindings
 for(const [id,v] of Object.entries(p.bindings))assert.equal(keys[id],v)
 assert.equal(g.actionFor(keys,keys.KeyX),'KeyX')
 assert.equal(g.actionFor(keys,'KeyX'),'AimHead')
})
test('a loan never advances mastery and formal challenges unlock only the associated paint',()=>{
 for(const id of g.coreIds){
   const p=g.fresh()
   p.levels=g.loan(id);p.core=id;p.ops.mode='range';p.earned=g.spent(p)
   assert.equal(g.awardMark(p,id),0);assert.deepEqual(p.mastery,{})
   p.ops.mode='campaign'
   for(let n=1;n<=3;n++)assert.equal(g.awardMark(p,id),n)
   assert.equal(g.awardMark(p,id),0)
   p.livery=id
   const saved=reload(p)
   assert.equal(saved.livery,id);assert.equal(saved.earned,p.earned)
   assert.equal(saved.ops.skins.length,0);assert.equal(saved.ops.cases,0)
 }
})
test('only one mark per activation, no old anchor kills or cross-kit recovery reset',()=>{
 const d=new g.LinkDrive()
 d.equip('recall');d.anchor(point,1);d.frag(2,false)
 assert.ok(d.returningKill)
 d.anchor({x:7,y:0,z:0},3);assert.deepEqual(d.point,point)
 d.step(4.5,false);assert.ok(!d.armed(4.5));d.anchor(point,5);assert.ok(!d.returningKill)
 assert.ok(d.release(6));d.equip('redline');d.loaded(7)
 assert.ok(!d.armed(7));d.reset();d.loaded(12);assert.ok(!d.armed(12))
 d.loaded(13);assert.ok(d.release(13))
 assert.equal(d.frag(13.5,true),false);assert.equal(d.frag(13.6,false),true)
 assert.equal(d.frag(13.7,true),false)
 for(let i=0;i<16;i++)d.shot(14+i*.03,point,true)
 assert.equal(d.until,17.5)
 d.equip('stasis');d.shot(24,point,true);d.shot(25,point,true)
 assert.ok(d.release(25));d.step(25.1,false)
 assert.equal(d.frag(25.1,true),true);assert.equal(d.frag(25.2,true),false)
})
