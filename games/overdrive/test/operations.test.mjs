import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles:[bundle]}=await build({
  stdin:{contents:`
    export * from './src/operations'
    export * from './src/profile'
    export * from './src/engagement'
    export {locations,collect,nearestSupply} from './src/art/supplies'
    export {sectors} from './src/catalog'
    export * from './src/routes'
    export * from './src/space'
    export {maps} from './src/maps'
  `,resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,platform:'node',format:'esm',write:false
})
const {Operation,modes,stats,fresh,decode,settleKill,creditKill,newCareer,contractAward,
  buyGun,buyPerk,spent,grantCase,unseal,caseLimit,skins,place,order,Space,Nav,maps,
  Routes,duelPoint,openSpawn,flatDist,above,Slash,bladeContact,Radio,locations,collect,nearestSupply,sectors}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const make=mode=>{const p=fresh();p.ops.mode=mode;return new Operation(p,modes[mode].count||1)}
const save=p=>decode(JSON.stringify(p))
const direct={gun:'rail',direct:true,aimSeconds:.2,ads:true,distance:20,flick:0}
test('existing inventories, tuning and wallet survive migration, malformed optional data is bounded',()=>{
 const p=fresh()
 settleKill(p,50000,true,1);assert.ok(buyGun(p,'smg'));assert.ok(buyPerk(p,'scan'));p.tuning.scan=0
 delete p.ops;delete p.opts.flash
 const q=save(p);assert.equal(q.ops.mode,'duel');assert.equal(q.opts.flash,false)
 assert.equal(q.money,p.money);assert.equal(q.gun,'smg');assert.equal(q.tuning.scan,0)
 assert.equal(q.money+spent(q),p.earned);assert.deepEqual(save(q),q)
 assert.equal(fresh().ops.mode,'duel')
 q.ops={mode:'__proto__',skins:[-1,3,3,77],paint:6,cases:99,dry:999,records:{range:{plays:88},duel:{wins:100,plays:2}}}
 const fixes=save(q).ops
 assert.deepEqual(fixes.skins,[3]);assert.equal(fixes.paint,-1);assert.equal(fixes.dry,caseLimit-1)
 assert.equal(fixes.cases,skins.length-1);assert.equal(fixes.records.duel.wins,2);assert.equal(fixes.records.range,undefined)
 assert.throws(()=>save({...q,money:q.money+1}),/余额/)
})
test('duel and eight-way ties cannot claim a victory, and kills then deaths determine place',()=>{
 const d=make('duel');assert.equal(d.remaining,20);d.step(20)
 const report=d.finish('port');assert.ok(report.draw&&!report.won);assert.equal(report.victory,0);assert.equal(d.drops,0)
 const a=make('clash');assert.equal(a.remaining,45);assert.equal(a.rows.length,8)
 a.frag(1,2);a.frag(0,3)
 assert.equal(a.rank,1);assert.equal(place(a.rows,a.rows[1]),1)
 a.frag(5,0);assert.equal(a.rank,3);assert.equal(order(a.rows)[0].id,1)
 assert.equal(a.finish('port').won,false)
 const tied=make('duel');tied.frag(0,1);tied.frag(1,0)
 assert.ok(tied.finish('port').draw)
})
test('skill rewards respect the opening contract, exclusive aim tags and a combined cap',()=>{
 const op=make('duel'),p=op.profile
 op.frag(0,1,true)
 const x=op.payout(150,1,true,{...direct,last:true,through:true,air:true,spin:true,flick:2,collateral:true})
 assert.ok(x.tags.includes('瞬镜')&&x.tags.includes('回旋射击'))
 assert.ok(!x.tags.includes('盲狙')&&!x.tags.includes('甩枪'))
 assert.equal(x.award,contractAward(300,0));creditKill(p,x.award,true,op.streak)
 op.step(1);op.frag(0,1);assert.equal(op.headRun,1);assert.equal(op.chain,2)
 op.step(2.51);op.frag(0,1,true);assert.equal(op.chain,1);assert.equal(op.headRun,2)
 op.frag(1,0);assert.equal(op.headRun,0);assert.equal(op.streak,0)
 op.frag(0,1)
 const y=op.payout(150,1,false,{...direct,ads:false})
 assert.ok(y.tags.includes('复仇')&&y.tags.includes('盲狙')&&!y.tags.includes('瞬镜'))
 creditKill(p,y.award,false,op.streak)
 assert.equal(op.vendetta,0);const r=op.finish('port')
 assert.equal(r.victory,Math.max(100,Math.round((x.award+y.award)*.2)))
 assert.equal(r.cash,p.money);assert.equal(save(p).earned,r.cash)
 assert.strictEqual(op.finish('port'),r);assert.equal(op.payout(150,1,false,direct).award,0)
 assert.equal(p.ops.records.duel.wins,1);assert.equal(p.ops.records.duel.plays,1)
})
test('a defending player rolls back progress, and a replacement writer starts from zero',()=>{
 const a=make('guard')
 assert.equal(a.remaining,40);assert.equal(a.rows.length,6)
 assert.equal(a.occupy([1,2],false,2),false)
 assert.equal(a.occupy([1,2],true,.8),false);assert.equal(a.writing,1);assert.ok(a.contested)
 a.occupy([2],false,.1);assert.equal(a.writer,2);assert.equal(a.writing,.1)
 assert.equal(a.occupy([],false,1),false);assert.equal(a.writing,0)
 assert.equal(a.occupy([3],false,2.99),false);assert.equal(a.occupy([3],false,.01),true)
})
test('three distinct guard rounds settle once each, flawless pay and no extra match award',()=>{
 const a=make('guard'),p=a.profile
 assert.ok(!a.advanceRound());assert.equal(a.finish('port'),undefined)
 assert.equal(a.closeRound(true,'clear').cash,375);assert.equal(a.closeRound(true,'clear'),undefined)
 assert.equal(a.advanceRound(),true);assert.equal(a.round,2);assert.equal(a.remaining,40)
 a.damaged=true;assert.equal(a.closeRound(false,'breach').cash,0)
 assert.equal(a.advanceRound(),true);assert.equal(a.damaged,false)
 a.damaged=true;assert.equal(a.closeRound(true,'hold').cash,350)
 assert.ok(!a.advanceRound());const r=a.finish('port')
 assert.equal(r.won,true);assert.equal(r.objective,725);assert.equal(r.victory,0)
 assert.equal(save(p).money,725);assert.equal(stats(p).earned,725)
 assert.equal(p.ops.records.guard.plays,1);assert.equal(a.finish('port').cash,725)
})
test('first completion, pity timer, non-duplicate unsealing and collection cap',()=>{
 const c=newCareer()
 assert.ok(grantCase(c,true));assert.ok(!grantCase(c,true))
 for(let n=1;n<caseLimit;n++)assert.equal(grantCase(c,false,1),false)
 assert.ok(grantCase(c,false,1));assert.equal(c.cases,2)
 while(grantCase(c,false,0)){}
 assert.equal(c.cases,skins.length)
 while(c.cases)assert.notEqual(unseal(c,.5),undefined)
 assert.equal(new Set(c.skins).size,skins.length)
 assert.equal(unseal(c),undefined);assert.ok(!grantCase(c,false,0))
})
test('training never pays and never creates a competitive record',()=>{
 const a=make('range'),before=JSON.stringify(a.profile)
 a.frag(0,1,true);assert.equal(a.payout(150,1,true,direct).award,0)
 assert.equal(a.finish('range'),undefined);assert.equal(JSON.stringify(a.profile),before)
})
test('all control points reachable, duel openings have a lane and devices cannot double-trigger',()=>{
 let pads=0,links=0
 for(const m of maps){
   const space=new Space(m),nav=new Nav(space),spawn=space.point(m.a[0])
   const group=[spawn]
   for(let i=0;i<sectors.find(s=>s.id===m.id).count;i++){
     const pt=openSpawn(nav,space.point(m.b[i%m.b.length]),group)
     assert.ok(group.every(member=>flatDist(member,pt)>1.7),m.id+' overlapping spawn '+i)
     group.push(pt)
   }
   const first=duelPoint(nav,spawn,0,true,true)
   assert.ok(first,m.id);assert.ok(!space.occluded(above(spawn,1.55),above(first,1.22)),m.id)
   assert.ok(first.z<=.5,m.id+' enemy opening half '+first.z)
   assert.ok(flatDist(spawn,first)<=27,m.id)
   assert.ok(m.sites.length>=3)
   for(const item of locations(space)){
     const p=item.pos,end=nav.route(spawn,p).at(-1)??spawn
     assert.ok(space.clear(p.x,p.y,p.z)&&flatDist(p,end)<.83&&Math.abs(p.y-end.y)<.7,m.id+' supply')
   }
   for(const s of m.sites.slice(0,3)){
     const point=space.point(s)
     assert.ok(space.clear(point.x,point.y,point.z),m.id)
     const path=[spawn,...nav.route(spawn,point),point]
     assert.ok(path.slice(1).every((step,i)=>nav.canWalk(path[i],step)),m.id+' briefing path to '+s)
     for(const v of m.b){
       const from=space.point(v),end=nav.route(from,point).at(-1)??from
       assert.ok(flatDist(end,point)<.9&&Math.abs(end.y-point.y)<.8,m.id+' / '+v)
     }
   }
   const t=new Routes(m,space),count=m.deco.length
   assert.equal(t.stage(m).deco.length,t.stage(m).deco.length);assert.equal(m.deco.length,count)
   for(const p of t.pads){
     const body={...p.position,vy:0,ground:true};pads++
     assert.ok(t.braced(body));assert.equal(body.vy,0);assert.ok(body.ground)
     assert.match(t.hint(body,0),/架枪/)
     body.ground=false;assert.ok(!t.braced(body))
   }
   for(const g of t.gates.filter((_,i)=>i%2===0)){
     const body={...g.position,vy:0,ground:true};links++
     assert.ok(t.phase(body,10));assert.equal(flatDist(body,g.exit),0);assert.ok(!t.phase(body,11))
     assert.ok(t.phase(body,12));assert.equal(flatDist(body,g.position),0)
   }
 }
 assert.equal(maps.length,10);assert.equal(pads,17);assert.equal(links,5)
})
test('a knife strike has one contact frame, requires line of sight and rewards a rear approach',()=>{
 const o={x:0,y:1.55,z:0},front={x:0,y:0,z:-1}
 const enemy={alive:true,body:{x:0,y:0,z:-1.7},root:{rotation:{y:Math.PI}}}
 const s=new Space({...maps[0],blocks:[]})
 assert.equal(bladeContact([enemy],o,front,s,false).amount,55)
 enemy.root.rotation.y=0;assert.equal(bladeContact([enemy],o,front,s,true).amount,288)
 const wall=new Space({...maps[0],blocks:[{x:0,z:-.8,w:2,d:.1,h:2,base:0}]})
 assert.equal(bladeContact([enemy],o,front,wall,false),undefined)
 enemy.body.z=1;assert.equal(bladeContact([enemy],o,front,s,false),undefined)
 for(const hold of [true,false]){
  const motion=new Slash(0);let hit=0
  for(let i=0;i<110;i++){const r=motion.step(i/100,hold);if(r.strike){hit++;assert.equal(r.heavy,hold)}}
  assert.equal(hit,1)
 }
 const p=fresh();creditKill(p,100,false,1,true);assert.equal(save(p).ops.blade,1)
 assert.equal(p.weaponKills.pistol,undefined)
})
test('reaction cooldown suppresses repeated chatter',()=>{
 const r=new Radio()
 assert.ok(r.react(1,['爆头'],1,1));assert.equal(r.react(2,['穿墙'],2,2),undefined)
 assert.ok(r.react(7,['穿墙'],3,1))
})
test('map locates a ready supply before a nearer depleted one and tracks the next restock',()=>{
 const player={x:0,y:0,z:0}
 const a={pos:{x:1,y:0,z:0},ready:10,heal:true},b={pos:{x:5,y:0,z:0},ready:7,heal:true}
 const c={pos:player,ready:0,heal:false},all=[a,b,c]
 assert.equal(nearestSupply(all,player,1,true),b)
 assert.equal(nearestSupply(all,player,7,true),b)
 assert.equal(nearestSupply(all,player,10,true),a)
 assert.equal(nearestSupply(all,player,1,false),c)
 assert.equal(nearestSupply([c],player,0,true),undefined)
})
test('shared field supplies cannot be consumed at full health, through a wall or twice in one cooldown',()=>{
 const s=new Space(maps[0]),items=locations(s),[med,boost]=items
 assert.equal(collect(items,s,med.pos,3,100,100,0),undefined)
 assert.equal(collect(items,s,med.pos,3,82,100,0).hp,100)
 assert.equal(collect(items,s,med.pos,5,40,100,0),undefined)
 assert.equal(collect(items,s,med.pos,16,40,100,0).hp,72)
 assert.equal(collect(items,{occluded:()=>true},boost.pos,10,100,100,0),undefined)
 assert.equal(collect(items,s,boost.pos,10,100,100,0).boost,15)
 assert.equal(collect(items,s,boost.pos,23,0,100,0),undefined)
})

