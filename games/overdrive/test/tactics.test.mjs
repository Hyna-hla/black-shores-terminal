import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles:[bundle]}=await build({
  stdin:{contents:[
    "export * from './src/tactics'",
    "export {Group,Vector3,Color} from 'three'",
    "export {Battle} from './src/battle'",
    "export {BoneScanner} from './src/sensors'",
    "export {fresh} from './src/profile'",
    "export {classes} from './src/catalog'",
    "export {phase} from './src/campaign'",
    "export {Operation} from './src/operations'",
    "export {Commander} from './src/art/gadgets'",
    "export {maps} from './src/maps'",
    "export {random} from './src/maps/schema'",
    "export {Routes} from './src/routes'",
    "export {Guidance,walk} from './src/guidance'",
    "export * from './src/space'"
  ].join('\n'),resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,platform:'node',format:'esm',write:false,footer:{js:'//# sourceURL=overdrive-tactics.mjs'}
})
const {tactic,formation,flank,refuge,callRally,callTime,orderTime,boostTime,offSight,InterceptDrill,Group,Vector3,Color,Battle,BoneScanner,fresh,classes,phase,Operation,Commander,
  maps,random,Routes,Space,Nav,Guidance,walk,flatDist,above,strikeHits,strikeSize}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))

// Exercise production spawn, roster rotation, marker and navigation logic
// without creating a renderer, a DOM or a save. Only mesh animation, audio
// and the HUD are stubbed. Never hand Three.js objects to assertion diffs.
function fixture(zone,slot,space,nav){
  const profile=fresh(),map=maps[zone]
  profile.ops.mode='campaign';profile.campaign.selected=profile.campaign.cleared=6*zone+slot
  const op=new Operation(profile,6),pool=formation(zone,slot,0)
  op.run.chosen=[{},{}]
  const enemies=[...pool].map((code,index)=>{
    const root=new Group(),model={root:new Group(),kind:classes[code],update(){}}
    const marker=new Group();marker.material={color:new Color()}
    root.add(model.root,marker)
    return {root,model,marker,id:index+1,kind:model.kind,body:{},kick:new Vector3(),burstSide:index%2?1:-1,turnUntil:0}
  })
  const player={...space.point(map.a[0]),ground:true,vy:0}
  return Object.assign(Object.create(Battle.prototype),{
    profile,map,op,space,nav,enemies,player,scanner:new BoneScanner(),lockRolls:new WeakMap(),routes:new Routes(map,space),status:{notice(){}},hud:{tally(){}},
    hp:100,difficulty:1,time:1,enemyTime:1,yaw:0,boostUntil:0,audio:{orderCall(){},promotion(){}},orderRoll:random(162),camera:{position:above(player,1.55)},
    campaignBeacon(){this.site=space.point(map.sites[Math.max(0,op.campaign.site)])}
  })
}

test('the routes shown on the tactical map can actually be walked from spawn, a site or either end of a gate',()=>{
  for(const map of maps){
    const space=new Space(map),nav=new Nav(space)
    const sites=map.sites.slice(0,3).map(p=>space.point(p))
    const origins=[space.point(map.a[0]),...sites,...(map.gates??[]).flat().map(p=>space.point(p))]
    for(const from of origins)for(const to of sites){
      if(flatDist(from,to)<.01)continue
      const route=walk(nav,from,to)
      assert.ok(route&&route.metres>=flatDist(from,to)-.001,map.id+' incomplete route')
      const a={...from,ground:true,vy:0}
      for(const p of route.points.slice(1)){
        const budget=Math.ceil(flatDist(a,p)/.05)+90
        for(let i=0;i<budget;i++){
          const gap=flatDist(a,p),k=Math.min(1,.05/(gap||1))
          if(gap<.005&&Math.abs(a.y-p.y)<.1)break
          space.move(a,(p.x-a.x)*k,(p.z-a.z)*k,1/120,18)
        }
        assert.ok(flatDist(a,p)<.08&&Math.abs(a.y-p.y)<.1,map.id+' blocked at '+JSON.stringify(p))
      }
      assert.ok(flatDist(a,to)<.08)
    }
  }
})

test('waymarks expire, reopen with the map, reroute across a gate immediately and clear on arrival',()=>{
  const map=maps.find(m=>m.id==='sakura'),space=new Space(map),guide=new Guidance(new Nav(space))
  const [start,exit]=map.gates[0].map(p=>space.point(p)),goal=space.point(map.sites[2])
  guide.update(0,start,goal,'C',false,false)
  assert.deepEqual(guide.path.points[0],start)
  guide.update(.02,exit,goal,'C',false,false)
  assert.deepEqual(guide.path.points[0],exit)
  guide.update(5.1,exit,goal,'C',false,false);assert.equal(guide.path,undefined)
  guide.update(5.2,exit,goal,'C',true,false);assert.ok(guide.path)
  guide.update(5.3,goal,goal,'C',false,true);assert.equal(guide.path,undefined)
  guide.update(5.4,start,undefined,'',false,false);assert.equal(guide.target,undefined)
})

test('all 300 campaign deployments keep physical rigs, targets and reserves in sync',()=>{
  const original=Math.random
  Math.random=random(418)
  try{
    for(let zone=0;zone<maps.length;zone++){
      const space=new Space(maps[zone]),nav=new Nav(space)
      for(let slot=0;slot<6;slot++){
        const battle=fixture(zone,slot,space,nav),c=battle.op.campaign
        const originalRigs=new Set(battle.enemies.map(e=>e.model))
        for(let leg=0;leg<5;leg++){
          c.leg=leg;c.assignment=phase(c.spec.index,leg)
          battle.campaignStart(true)
          const alive=battle.enemies.filter(e=>e.alive),pool=formation(zone,slot,leg)
          assert.equal(alive.length,c.assignment.count)
          assert.equal(battle.enemies[5].alive,false)
          assert.ok(!c.marked||battle.enemies[c.marked-1].alive)
          assert.equal(new Set(battle.enemies.map(e=>e.model)).size,6)
          for(const e of battle.enemies){
            assert.equal(e.kind,classes[pool[e.id-1]])
            assert.equal(e.model.kind,e.kind)
            assert.ok(originalRigs.has(e.model)&&e.model.root.parent===e.root)
          }
          for(const e of alive){
            assert.ok(e.hp>0)
            assert.ok(flatDist(e.body,battle.player)>1.7)
            assert.ok(space.clear(e.body.x,e.body.y,e.body.z))
          }
          if(slot===5&&leg===4){
            battle.immunity=Infinity
            for(let i=0;i<120;i++){
              battle.enemyTime+=1/30;battle.time+=1/30;battle.ai(1/30)
            }
            assert.ok(alive.some(e=>flatDist(e.body,e.origin)>1),maps[zone].id+' stalled opening')
            for(const e of alive)assert.ok(space.clear(e.body.x,e.body.y,e.body.z),maps[zone].id+' blocked move')
            c.command=true;battle.boss={start(){}}
            battle.campaignStart(true)
            assert.ok(battle.enemies[5].alive)
            assert.equal(battle.enemies[5].kind,'heavy')
            assert.equal(battle.enemies.filter(e=>e.alive).length,2+Math.floor(zone/4))
          }
        }
      }
    }
  }finally{Math.random=original}
})

function squad(){
  const space=new Space({...maps[1],blocks:[]}),b=fixture(1,2,space,new Nav(space)),c=b.op.campaign
  b.campaignStart(true)
  assert.ok(c.marked)
  b.op.player.kills=6
  return b
}
test('rally windup uses an exposed non-bounty unit, then orders start and expire on enemy time',()=>{
  const b=squad(),c=b.op.campaign
  const old=b.enemies.map(e=>[e.hp,e.quality,!!e.alive])
  assert.equal(b.rallyOrder(2),undefined)
  b.space.occluded=()=>true
  assert.equal(b.rallyOrder(19),undefined);assert.equal(b.rally,undefined)
  b.space.occluded=()=>false
  b.enemyTime=20
  assert.equal(b.rallyOrder(20),undefined)
  const {leader,issued,until,order}=b.rally
  assert.equal(issued,20+callTime);assert.equal(until,issued+orderTime)
  assert.notEqual(leader.id,c.marked)
  assert.equal(leader.marker.material.color.getHex(),0xd083ff)
  assert.deepEqual(b.enemies.map(e=>[e.hp,e.quality,!!e.alive]),old)
  assert.equal(b.rallyOrder(issued-.001),undefined)
  assert.equal(b.rallyOrder(issued),order)
  b.enemyTime=issued;b.damage(leader,1,true)
  assert.equal(b.rallyOrder(until-.01),order)
  assert.equal(b.rallyOrder(until),undefined)
  assert.equal(leader.marker.material.color.getHex(),leader.color)
  b.op.player.kills=20
  b.rallyOrder(60)
  assert.notEqual(b.rally.order,order)
  b.rally.leader.alive=false
  assert.equal(b.rallyOrder(64),undefined)
  assert.equal(b.op.interceptions,0)
  for(const r of [0,.4,.8,1])assert.notEqual(callRally(r,'冲锋'),'冲锋')
})

test('a head hit, kill or EMP during the call cancels it once and refreshes, never stacks, the supply buff',()=>{
  for(const how of ['head','down','emp']){
    const b=squad()
    b.time=27;b.enemyTime=20;b.rallyOrder(20)
    const leader=b.rally.leader
    b.damage(leader,1,false)
    assert.ok(b.rally)
    b.enemyTime=21;b.time=30;b.boostUntil=34
    if(how==='head')b.damage(leader,1,true)
    if(how==='down')leader.alive=false
    if(how==='emp')leader.stunned=24
    assert.equal(b.rallyOrder(21),undefined)
    assert.equal(b.rally,undefined)
    assert.equal(b.op.interceptions,1);assert.equal(b.boostUntil,30+boostTime)
    b.rallyOrder(22)
    assert.equal(b.op.interceptions,1);assert.equal(b.profile.money,0)
    assert.equal(b.op.campaign.charge,0)
  }
})

test('sniper lock uses perpendicular displacement and one real head hit interrupts even a surviving sniper',()=>{
  const shooter={x:0,y:0,z:12},eye={x:0,y:1.55,z:0}
  assert.equal(offSight(shooter,eye,{...eye,z:2}),false)
  assert.equal(offSight(shooter,eye,{...eye,x:.84}),false)
  assert.equal(offSight(shooter,eye,{...eye,x:-.85}),true)
  assert.equal(offSight(shooter,eye,{...eye,y:2.5}),true)
  assert.equal(offSight({...shooter,x:12},eye,{...eye,x:2,z:2}),false)
  const b=squad(),e=b.enemies[0]
  Object.assign(e,{kind:'sniper',laserLock:true,aimAt:b.enemyTime+.25,target:0})
  b.damage(e,1,false);assert.equal(e.laserLock,true)
  b.damage(e,1,true);assert.equal(e.alive,true);assert.equal(e.laserLock,false)
  assert.equal(e.aimAt,0);assert.ok(e.nextShot>=b.enemyTime+1.6)
  b.damage(e,1,true);assert.equal(b.op.counters,1)
})

test('twelve drill targets accept only the active one, count a head once and finish on misses too',()=>{
  const d=new InterceptDrill()
  d.tick(.4);assert.equal(d.target,0)
  d.tick(.6);assert.equal(d.target,1)
  assert.equal(d.hit(.75,2,true,true),false)
  assert.equal(d.hit(.75,1,false,false),false)
  assert.ok(d.hit(.75,1,true,false));assert.equal(d.hit(.75,1,true,true),false)
  assert.equal(d.last,99);assert.equal(d.heads,1)
  d.tick(.9);assert.equal(d.target,0)
  d.tick(1.3);assert.ok(d.hit(1.3+callTime/2,d.target,false,true))
  assert.equal(d.last,73)
  d.tick(3.5);assert.ok(d.target)
  assert.equal(d.hit(d.until,d.target,true,true),false)
  for(let t=4;t<=41;t+=.01)d.tick(t)
  assert.equal(d.done,true);assert.equal(d.completed,12)
  assert.equal(d.successes,2);assert.equal(d.points,172);assert.equal(d.target,0)
})

test('flank routes use opposite, walkable sides and retreats must actually break line of sight',()=>{
  const body={x:0,y:0,z:8},target={x:0,y:0,z:-5}
  const open=new Nav(new Space({...maps[0],blocks:[]}))
  const a=flank(open,body,target,1,4),b=flank(open,body,target,-1,4)
  assert.ok(a.x*b.x<0&&open.canWalk(body,a)&&open.canWalk(body,b))
  assert.equal(!!refuge(open,body,target),false)
  assert.ok(flatDist(refuge(open,body,target,true),target)>flatDist(body,target)+2)
  const cover=new Nav(new Space({...maps[0],blocks:[{x:1.65,z:5,w:1.32,d:1,h:2.8,base:0}]}))
  const hide=refuge(cover,body,target)
  assert.ok(hide&&cover.canWalk(body,hide))
  assert.ok(cover.space.occluded(above(hide,1.26),above(target,1.42)))
})

test('boss footprints match their warning at impact across decks, rotations and safe centres',()=>{
  const center={x:0,y:0,z:0},p=(x,z,y=0)=>({x,y,z})
  const hit=(kind,body,yaw=0)=>strikeHits(kind,body,center,yaw)
  assert.ok(hit('circle',p(0,strikeSize.circle))&&!hit('circle',p(0,strikeSize.circle+.001)))
  assert.ok(!hit('ring',center)&&hit('ring',p(3,0))&&!hit('ring',p(6,0)))
  assert.ok(hit('lane',p(0,8))&&!hit('lane',p(3,0)))
  assert.ok(!hit('bar',p(0,8),Math.PI/2)&&hit('bar',p(3,0),Math.PI/2))
  assert.ok(hit('cross',p(0,8))&&hit('cross',p(7,0))&&!hit('cross',p(2,2)))
  assert.ok(!hit('cross',p(0,11))&&!hit('cross',p(1,0,2)))
  const boss=new Commander(),seen=new Set()
  try{
    for(let zone=0;zone<10;zone++)for(let broken=0;broken<=2;broken++){
      boss.start(0,zone)
      assert.equal(!!boss.update(3,p(0,12),center,0,true,false,broken,true),false)
      assert.ok(boss.update(4,p(0,12),center,0,true,false,broken,false)?.warning)
      seen.add(boss.warning)
      const point=p(.5,4),danger=boss.danger(point)
      const eta=boss.eta(4)
      assert.ok(eta>=1.18)
      // Later movement and a change in health phase cannot rotate, resize
      // or re-target an attack after its warning.
      assert.equal(!!boss.update(4+eta-.02,p(9,0),point,0,true,true,2),false)
      const impact=boss.update(4+eta+.01,p(9,0),point,0,true,true,2)
      assert.equal(impact.warning,false)
      assert.equal(boss.danger(point,impact.point),danger)
      assert.equal(boss.danger(point),false)
    }
    assert.equal(seen.size,5)
    assert.equal(new Set(maps.map((_,z)=>tactic(z).boss)).size,10)
  }finally{boss.dispose()}
})
