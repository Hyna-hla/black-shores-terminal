import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const dir=mkdtempSync(join(tmpdir(),'overdrive-spec-')),file=join(dir,'game.mjs')
async function load(){
  try{
    await build({stdin:{contents:`
      export {Vector3,PerspectiveCamera} from 'three'
      export {createBot} from './src/art/actorBots'
      export * from './src/ballistics'
      export * from './src/profile'
      export * from './src/catalog'
      export {Space,relativeBearing} from './src/space'
      export {ImpactMarks} from './src/art/impacts'
      export {Calibration} from './src/calibration'
      export {rangeMap,sheetAt} from './src/maps/range'
      export {arena} from './src/maps'
    `,resolveDir:fileURLToPath(new URL('../',import.meta.url))},platform:'node',format:'esm',bundle:true,outfile:file})
    return await import(pathToFileURL(file).href)
  }finally{rmSync(dir,{recursive:true,force:true})}
}
const {Vector3:V,Calibration,rangeMap,sheetAt,ImpactMarks,createBot,trace,aimPoint,acquire,readCover,fresh,effective,buyPerk,decode,Space,arena,guns,magnetMeters,stats,settleKill,finishes,contractAward,unlockMap,chooseMap,categories,perks,relativeBearing,wallPower,reachAt,retentionAt,visibleAim,weapons,rangePower}=await load()
test('every penetration rank improves finite depth and retained damage, including the capstone',()=>{
 for(const gun of weapons)for(let i=1;i<=50;i++){
   const level=i/10,prior=(i-1)/10,depth=reachAt(level,gun)
   assert.ok(depth>reachAt(prior,gun)&&retentionAt(level,gun)>retentionAt(prior,gun))
   assert.equal(wallPower(level,0,gun),1)
   assert.ok(wallPower(level,depth,gun)>0)
   assert.ok(wallPower(level,depth,gun)<=wallPower(level,depth/2,gun))
   assert.ok(wallPower(level,depth/2,gun)<=retentionAt(level,gun))
   assert.equal(wallPower(level,depth+.0001,gun),0)
   assert.ok(wallPower(level,.06,gun)>wallPower(prior,.06,gun))
 }
 assert.ok(wallPower(.1,.06,'pistol')<.04)
 assert.ok(wallPower(.1,.06,'rail')<.1);assert.equal(wallPower(.1,.081,'rail'),0)
 assert.equal(rangePower('pistol',27)*26,19)
 assert.equal(wallPower(5,12),1);assert.equal(wallPower(5,12.001),0)
})
test('overlap is counted once, air excluded and oblique material limits automatic aim',()=>{
 const o=new V(0,1.5,0),flat=new V(0,0,-1)
 const screen=(z,d)=>({x:0,z,w:64,d,h:3,base:0})
 const space=new Space({size:[80,80],blocks:[screen(-7,.06),screen(-2,.06),screen(-2.02,.06)]})
 assert.ok(Math.abs(space.thickness(o,flat,12)-.14)<1e-6)
 assert.ok(Math.abs(space.thickness(o,new V(.6,0,-.8),12)-.175)<1e-6)
 assert.ok(visibleAim(o,new V(0,1.5,-9),40,space,.2,40))
 assert.equal(visibleAim(o,new V(6.75,1.5,-9),40,space,.2,40),false)
 const deep=new Space({size:[80,80],blocks:[screen(-6,7),screen(-16,5.01)]})
 assert.equal(visibleAim(o,new V(0,1.5,-21),40,deep,5,40),false)
})
test('all perks have one of the four tactical categories',()=>{
 assert.equal(categories.length,4)
 assert.equal(perks.length,22)
 assert.deepEqual(new Set(perks.map(p=>p.category)),new Set([0,1,2,3]))
 for(const category of [0,1,2,3])assert.ok(perks.some(p=>p.category===category))
})
test('damage direction bearing follows yaw and wraps at the rear seam',()=>{
 const camera={x:0,y:1.5,z:0}
 assert.ok(Math.abs(relativeBearing({x:0,y:1.5,z:-10},camera,0))<1e-9)
 assert.ok(Math.abs(relativeBearing({x:10,y:1.5,z:0},camera,0)-Math.PI/2)<1e-9)
 assert.ok(Math.abs(relativeBearing({x:0,y:1.5,z:10},camera,Math.PI))<1e-9)
 assert.ok(relativeBearing({x:-10,y:1.5,z:0},camera,0)<=-Math.PI/2)
})
test('career payout survives purchases, sector changes and reloads without scaling with wallet size',()=>{
 let p=fresh()
 assert.equal(settleKill(p,150,false,1).award,108)
 assert.equal(settleKill(p,150,true,2).award,109)
 assert.deepEqual(settleKill(p,150,true,3).unlocked.map(c=>c.name),['熔岩橙','冰河蓝'])
 p.accent=2
 assert.equal(buyPerk(p,'scan',1),false)
 for(let i=3;i<15;i++)settleKill(p,5000,false,i+1)
 assert.ok(buyPerk(p,'scan',1))
 assert.ok(unlockMap(p,'neon')&&chooseMap(p,'neon'))
 p=decode(JSON.stringify(p))
 assert.equal(p.accent,2)
 assert.equal(settleKill(p,150,false,1).award,contractAward(150,15))
 assert.ok(finishes(p)[4].open)
 for(let i=16;i<35;i++)settleKill(p,150,false,1)
 assert.equal(stats(p).kills,35)
 assert.equal(finishes(p)[5].open,false)
 assert.equal(settleKill(p,150,false,1).award,150)
 assert.ok(finishes(decode(JSON.stringify(p))).every(s=>s.open))
 assert.equal(settleKill(p,2400,false,1).award,2400)
})
const port=arena('port'),space=new Space(port)
const origin=new V(port.a[0][0],1.55,port.a[0][1])
function bot(t,kind='soldier',z=port.b[0][1]){
  const model=createBot(kind,false)
  model.root.position.set(0,0,z)
  model.root.rotation.y=Math.PI
  t.after(()=>model.dispose())
  return {model,alive:true}
}
// Profiles record individual ranks. Ballistics uses ten ranks per full tier.
const tier=(p,id)=>effective(p,id)/10
// Keep Three.js's cyclic scene graph out of assertion diffs, including failures.
const same=(actual,expected,label)=>assert.equal(actual===expected,true,label)
function shoot(targets,x,y,p=fresh(),env=space,o=origin){
  const v=new V(x,y,port.b[0][1]).sub(o).normalize()
  return trace(targets,o,v,guns[p.gun].range,env,tier(p,'magnet'),tier(p,'breach'),p.gun)[0]
}

test('fresh P-11 on Port: empty space next to helmet, above it, between legs and beside shoulders stays empty',t=>{
  const p=fresh(),target=bot(t)
  assert.deepEqual(p.levels,{})
  assert.equal(p.gun,'pistol')
  assert.equal(p.map,'port')
  for(const [x,y] of [[.22,1.69],[-.22,1.69],[.42,1.63],[0,1.97],[0,2.12],[0,.29],[.54,1.2],[-.7,1.2]]){
    assert.equal(!!shoot([target],x,y,p),false,'unexpected hit '+x+','+y)
  }
  for(const [x,y,head] of [[0,1.69,true],[.12,1.7,true],[0,1.25,false],[.295,1.36,false],[.14,.29,false]]){
    assert.equal(shoot([target],x,y,p)?.head,head,'wrong zone '+x+','+y)
  }
  same(acquire([target],origin,new V(0,0,-1),27,space,tier(p,'lock'),true),undefined)
})

test('four enemy types track animated helmets and flinch offsets, even shooting downward',t=>{
  for(const kind of ['soldier','heavy','scout','sniper']){
    const target=bot(t,kind),o=new V(0,3.5,6)
    for(const phase of [0,.84,1.57,3.3,5.2]){
      target.model.root.position.x=phase*.47
      target.model.root.rotation.y=phase
      target.model.update({time:phase,phase,move:1,dt:.016,pitch:.08,kick:.1,hit:.6,death:0})
      const dir=aimPoint(target,true).sub(o).normalize()
      assert.ok(dir.y<0)
      assert.equal(trace([target],o,dir,27,space)[0]?.head,true,kind+' phase '+phase)
    }
  }
})

test('line of sight is checked on the actual bullet path, including a partially exposed helmet',t=>{
  const target=bot(t),block={x:0,z:-8,w:4,d:.6,h:1.5,base:0}
  const low=new Space({...port,blocks:[block]})
  same(shoot([target],0,1.24,fresh(),low),undefined)
  assert.equal(shoot([target],0,1.69,fresh(),low)?.head,true)
  const wall=new Space({...port,blocks:[{...block,h:3}]})
  same(shoot([target],0,1.69,fresh(),wall),undefined)
  same(shoot([target],.22,1.69,{...fresh(),levels:{magnet:40}},wall),undefined)
})

test('a confirmed exposed helmet can be acquired without a visible chest, never through a solid wall',t=>{
  const target=bot(t),block={x:0,z:-8,w:4,d:.6,h:1.56,base:0}
  const low=new Space({...port,blocks:[block]}),high=new Space({...port,blocks:[{...block,h:3}]})
  const sight=aimPoint(target,true).sub(origin).normalize()
  const probe=(cover,rolled,ready=true)=>acquire([target],origin,sight,27,cover,3,false,0,undefined,27,()=>rolled,()=>ready,'pistol')
  same(probe(low,false),undefined,'body-only tracking')
  same(probe(low,true,false),undefined,'no confirmed skeleton')
  same(probe(low,true),target,'first lock on exposed helmet')
  same(probe(high,true),undefined,'both points covered')
  const measure=(gun,ready=true)=>readCover([target],origin,sight,27,high,gun,2,()=>ready)
  same(measure('rifle',false),undefined,'no unauthorised return')
  assert.equal(measure('pistol').power,0)
  assert.ok(measure('rifle').depth>.6,'oblique path exceeds the nominal depth')
  assert.equal(measure('rifle').power,trace([target],origin,sight,27,high,0,2,'rifle')[0].power)
})

test('the training plots preserve tuning and include every outgoing pellet on one 10 m plane',()=>{
  const p=fresh();p.levels={breach:45,stable:40,scan:30};p.tuning={stable:0,breach:14}
  const before=JSON.stringify(p),bench=new Calibration(structuredClone(p))
  const aim=x=>new V(x,0,-1).normalize()
  const a=bench.sample('rifle')
  a.record([aim(0)],0);a.record([aim(.01)],30)
  assert.deepEqual([a.hits,a.shots,a.damage],[1,2,30])
  assert.ok(Math.abs(a.plot().diameter-10)<1e-7)
  bench.select(true);assert.equal(bench.count,2);assert.equal(bench.fittedRank,14)
  assert.equal(bench.sample('rifle').shots,0)
  const sg=bench.sample('shotgun')
  for(let i=0;i<13;i++)sg.record(Array.from({length:9},(_,j)=>aim((j-4)*.01)),15)
  assert.equal(sg.plot().points.length,90)
  assert.equal(sg.plot().points.filter(p=>p.latest).length,9)
  sg.record([aim(.35)],10);assert.equal(sg.plot().rounds,1);assert.equal(sg.shots,14)
  bench.select(false);assert.equal(bench.sample('rifle').shots,2)
  assert.deepEqual(Array.from({length:7},()=>bench.cycle()),[1,10,20,30,40,45,0])
  bench.clear();assert.equal(bench.sample('rifle').shots,0)
  assert.equal(JSON.stringify(p),before)
})

test('physical target sheets preserve each pellet and separate distance, paper, weapon, kit and enemy statistics',()=>{
  const map=rangeMap(),space=new Space(map),eye=new V(0,1.55,map.a[0][1])
  const hit=space.surface(eye,new V(0,0,1),30)
  assert.ok(Math.abs(hit.distance-4)<1e-6)
  const {z}=hit.point,point=(x,y)=>({x,y,z})
  assert.deepEqual([3.6,0,-3.6,-6].map(x=>sheetAt(x,1.55,z)),[0,1,2,-1])
  const bench=new Calibration(fresh()),s=bench.sample('shotgun')
  s.print([point(0,1),point(-.03,1.04),point(3.6,1),point(-3.6,1)],4)
  const p=s.sheet(1).plot
  assert.ok(Math.abs(p.diameter-5)<1e-6&&Math.abs(p.width-3)<1e-6&&Math.abs(p.height-4)<1e-6)
  assert.ok(p.points[1].x>0&&p.points[1].y<0)
  assert.equal(s.sheet(0).plot.points.length,1);assert.equal(s.sheet(2).plot.points.length,1)
  for(let i=0;i<12;i++)s.print(Array.from({length:9},(_,j)=>point(j*.01,1+i*.01)),4.25)
  assert.equal(s.sheet(1).plot.points.length,90)
  assert.equal(s.sheet(1).plot.points.filter(p=>p.latest).length,9)
  s.print([point(0,1)],4.26)
  assert.equal(s.sheet(1).plot.points.length,1)
  assert.equal(s.shots,0);assert.equal(s.plot().rounds,0)
  assert.equal(bench.sample('rail').sheet(1).plot.rounds,0)
  assert.equal(bench.sample('shotgun',true).sheet(1).plot.rounds,0)
  bench.clear();assert.equal(bench.sample('shotgun').sheet(1).plot.rounds,0)
})

test('surface marks use the first face, slope normal, physical edge and a bounded draw pool',()=>{
  const map=new Space({...port,blocks:[{x:0,z:0,w:4,d:4,h:2,base:0,style:'metal',dir:'+x'}]})
  const side=map.surface(new V(4,.75,0),new V(-1,0,0),10)
  assert.equal(side.point.x,2);assert.equal(side.distance,2);assert.equal(side.normal.x,1)
  const roof=map.surface(new V(0,4,0),new V(0,-1,0),10)
  assert.equal(roof.point.y,1);assert.ok(Math.abs(roof.normal.y-2/Math.sqrt(5))<1e-8)
  assert.equal(map.surface(new V(4,4,4),new V(0,1,0),10),undefined)
  const stamps=new ImpactMarks()
  stamps.add({...side,edge:0},'rail');assert.equal(stamps.mesh.count,0)
  for(let i=0;i<2000;i++)stamps.add(roof,'shotgun')
  assert.equal(stamps.mesh.count,stamps.mesh.instanceMatrix.count)
  stamps.clear();assert.equal(stamps.mesh.count,0)
  let freed=0
  for(const part of [stamps.mesh,stamps.mesh.material,stamps.mesh.geometry])part.addEventListener('dispose',()=>freed++)
  stamps.dispose();assert.equal(freed,3)
})

test('nearest living model wins independently of spawn order and range',t=>{
  const back=bot(t),front=bot(t,'soldier',-3)
  assert.equal(shoot([back,front],0,1.22)?.target===front,true)
  front.alive=false
  assert.equal(shoot([back,front],0,1.22)?.target===back,true)
  back.model.root.position.z=-19
  assert.equal(!!shoot([back],0,1.22),false)
})

test('magnet is opt-in and follows its four advertised margins without upgrading torso hits',t=>{
  const target=bot(t),p=fresh()
  p.earned=p.money=150_000_000
  assert.equal(buyPerk(p,'magnet',1),false)
  assert.ok(buyPerk(p,'scan',10))
  same(shoot([target],.235,1.69,p),undefined)
  for(const margin of magnetMeters.slice(1)){
    assert.ok(buyPerk(p,'magnet',10))
    // Probe above the crown. Far to the side a shoulder is closer than the helmet.
    const h=shoot([target],0,1.905+margin-.025,p)
    assert.ok(h?.head&&h.assisted,'expected assisted head at '+margin)
    assert.equal(!!shoot([target],0,1.905+margin+.03,p),false,'outside '+margin)
    const chest=shoot([target],0,1.31,p)
    assert.equal(chest?.head,false)
    assert.equal(chest?.assisted,false)
  }
  assert.equal(effective(decode(JSON.stringify(p)),'magnet'),40)
})

test('first two lock ranks need scan 30 and enforce 0.65° and 1.133° half-cones',t=>{
  const target=bot(t),p=fresh()
  p.earned=p.money=25_000_000
  assert.ok(buyPerk(p,'scan',29))
  const blocked=p.money
  assert.equal(buyPerk(p,'lock',1),false)
  assert.equal(p.money,blocked)
  assert.ok(buyPerk(p,'scan',1))
  const before=p.money
  assert.ok(buyPerk(p,'lock',1))
  assert.equal(before-p.money,60_000)
  const sight=aimPoint(target,false).sub(origin).normalize()
  const look=degrees=>acquire([target],origin,sight.clone().applyAxisAngle(new V(0,1,0),degrees*Math.PI/180),
    guns.pistol.range,space,tier(p,'lock'),false)
  same(acquire([target],origin,sight,guns.pistol.range,space,.1,false,0,undefined,1),undefined,'clear sight beyond the scanner is still ineligible')
  same(look(.64),target,'rank 1 inner edge')
  same(look(.66),undefined,'rank 1 outer edge')
  assert.ok(buyPerk(p,'lock',1))
  same(look(1.12),target,'rank 2 inner edge')
  same(look(1.15),undefined,'rank 2 outer edge')
  p.tuning.lock=0
  same(look(0),undefined)
})

test('thin cover is charged cumulatively to both the reticle and the bullet',t=>{
  const p=fresh(),target=bot(t)
  p.earned=p.money=25_000_000
  assert.ok(buyPerk(p,'scan',30))
  assert.ok(buyPerk(p,'lock',1))
  const panel=z=>({x:0,z,w:3,d:.037,h:3,base:0})
  const single=new Space({...port,blocks:[panel(-3)]})
  const double=new Space({...port,blocks:[panel(-3),panel(-6)]})
  const sight=aimPoint(target,false).sub(origin).normalize()
  function check(cover,expected){
    const hit=shoot([target],0,1.22,p,cover)
    same(hit?.target,expected,'bullet through '+cover.blocks.length+' panels')
    if(hit)assert.ok(!hit.assisted&&!hit.head)
    same(acquire([target],origin,sight,guns.pistol.range,cover,tier(p,'lock'),false,tier(p,'breach'),undefined,27,false,undefined,p.gun),expected,'lock through '+cover.blocks.length+' panels')
  }
  check(single,undefined)
  assert.ok(buyPerk(p,'breach',1))
  check(single,target)
  check(new Space({...port,blocks:[{...panel(-3),d:.06}]}),target)
  check(double,undefined)
  const tooDeep=new Space({...port,blocks:[{...panel(-3),d:.081}]})
  check(tooDeep,undefined)
  same(acquire([target],origin,sight,27,single,.1,false,.1,undefined,0),undefined,'no blind lock with scan switched off')
  same(acquire([target],origin,sight,27,single,.1,false,.1,undefined,27),target,'visible via active scanner')
  assert.ok(buyPerk(p,'breach',1))
  check(double,target)
  check(new Space({...port,blocks:[{...panel(-3),d:.09},{...panel(-6),d:.071}]}),undefined)
  const rifleWall=new Space({...port,blocks:[{...panel(-3),d:1.2}]})
  same(acquire([target],origin,sight,27,rifleWall,6,false,5,undefined,27,false,undefined,'pistol'),undefined)
  same(acquire([target],origin,sight,27,rifleWall,6,false,5,undefined,27,false,undefined,'rail'),target)
  p.tuning.breach=1
  check(double,undefined)
})

test('magnet ranks one and two add millimetres at the helmet rim without overriding cover',t=>{
  const target=bot(t),p=fresh()
  p.earned=p.money=5_000_000
  assert.ok(buyPerk(p,'scan',10))
  // Locate the rendered helmet edge independently of the assist calculation.
  let low=1.69,high=2
  for(let i=0;i<18;i++){
    const y=(low+high)/2
    if(shoot([target],0,y,p))low=y
    else high=y
  }
  const near=(metres,cover=space)=>shoot([target],0,high+metres,p,cover)
  same(near(.005),undefined)
  assert.ok(buyPerk(p,'magnet',1))
  const first=near(.008)
  assert.ok(first?.assisted&&first.head)
  same(near(.0105),undefined,'rank 1 stops at 9 mm')
  assert.ok(buyPerk(p,'magnet',1))
  assert.ok(near(.016)?.assisted)
  same(near(.018),undefined,'rank 2 stops below 17 mm')
  const wall=new Space({...port,blocks:[{x:0,z:-6,w:3,d:.1,h:3,base:0}]})
  same(near(.005,wall),undefined)
  p.tuning.magnet=0
  same(near(.005),undefined)
})

test('lock bias resists jitter without widening the cone or sticking to invisible targets',t=>{
  const held=bot(t),other=bot(t)
  const eye=aimPoint(held,false),forward=eye.clone().sub(origin).normalize()
  const offset=degrees=>Math.tan(degrees*Math.PI/180)*eye.distanceTo(origin)
  const lock=()=>acquire([other,held],origin,forward,27,space,1,false,0,held)
  held.model.root.position.x=offset(.54)
  other.model.root.position.x=offset(.42)
  same(lock(),held,'retain current target during a small crossing')
  held.model.root.position.x=offset(1.5)
  same(lock(),other,'switch to a clearly better solution')
  other.alive=false
  held.model.root.position.x=offset(5.06)
  same(lock(),undefined,'rank 10 does not retain a target outside 5 degrees')
  held.model.root.position.x=0
  held.model.root.visible=false
  same(lock(),undefined,'hidden models are never eligible')
  held.model.root.visible=true
  same(acquire([held],origin,forward.clone().negate(),27,space,6,false),held,'capstone can turn all the way around')
})
