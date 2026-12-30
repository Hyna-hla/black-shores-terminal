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
      export {arena} from './src/maps'
    `,resolveDir:fileURLToPath(new URL('../',import.meta.url))},platform:'node',format:'esm',bundle:true,outfile:file})
    return await import(pathToFileURL(file).href)
  }finally{rmSync(dir,{recursive:true,force:true})}
}
const {Vector3:V,createBot,trace,aimPoint,acquire,fresh,effective,buyPerk,decode,Space,arena,guns,magnetMeters,stats,settleKill,finishes,contractAward,unlockMap,chooseMap,categories,perks,relativeBearing}=await load()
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
function shoot(targets,x,y,p=fresh(),env=space,o=origin){
  const v=new V(x,y,port.b[0][1]).sub(o).normalize()
  return trace(targets,o,v,guns[p.gun].range,env,tier(p,'magnet'),tier(p,'breach'))[0]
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
  assert.equal(acquire([target],origin,new V(0,0,-1),27,space,tier(p,'lock'),true),undefined)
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
  assert.equal(shoot([target],0,1.24,fresh(),low),undefined)
  assert.equal(shoot([target],0,1.69,fresh(),low)?.head,true)
  const wall=new Space({...port,blocks:[{...block,h:3}]})
  assert.equal(shoot([target],0,1.69,fresh(),wall),undefined)
  assert.equal(shoot([target],.22,1.69,{...fresh(),levels:{magnet:40}},wall),undefined)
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
  assert.equal(shoot([target],.235,1.69,p),undefined)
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

test('first lock rank requires scan 20 and only captures within half a degree',t=>{
  const target=bot(t),p=fresh()
  p.earned=p.money=10_000_000
  assert.ok(buyPerk(p,'scan',19))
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
  assert.equal(look(.4),target)
  assert.equal(look(.6),undefined)
  assert.ok(buyPerk(p,'lock',1))
  assert.equal(look(.9),target)
  assert.equal(look(1.1),undefined)
  p.tuning.lock=0
  assert.equal(look(0),undefined)
})

test('thin cover is charged cumulatively to both the reticle and the bullet',t=>{
  const p=fresh(),target=bot(t)
  p.earned=p.money=10_000_000
  assert.ok(buyPerk(p,'scan',20))
  assert.ok(buyPerk(p,'lock',1))
  const panel=z=>({x:0,z,w:3,d:.07,h:3,base:0})
  const single=new Space({...port,blocks:[panel(-3)]})
  const double=new Space({...port,blocks:[panel(-3),panel(-6)]})
  const sight=aimPoint(target,false).sub(origin).normalize()
  function check(cover,expected){
    const hit=shoot([target],0,1.22,p,cover)
    assert.equal(hit?.target,expected)
    if(hit)assert.ok(!hit.assisted&&!hit.head)
    assert.equal(acquire([target],origin,sight,guns.pistol.range,cover,tier(p,'lock'),false,tier(p,'breach')),expected)
  }
  check(single,undefined)
  assert.ok(buyPerk(p,'breach',1))
  check(single,target)
  check(double,undefined)
  assert.ok(buyPerk(p,'breach',1))
  check(double,target)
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
  assert.equal(near(.005),undefined)
  assert.ok(buyPerk(p,'magnet',1))
  const first=near(.005)
  assert.ok(first?.assisted&&first.head)
  assert.equal(near(.012),undefined)
  assert.ok(buyPerk(p,'magnet',1))
  assert.ok(near(.012)?.assisted)
  assert.equal(near(.021),undefined)
  const wall=new Space({...port,blocks:[{x:0,z:-6,w:3,d:.1,h:3,base:0}]})
  assert.equal(near(.005,wall),undefined)
  p.tuning.magnet=0
  assert.equal(near(.005),undefined)
})
