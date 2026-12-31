import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdtempSync,rmSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'

const root=fileURLToPath(new URL('../',import.meta.url))
async function load(){
 const dir=mkdtempSync(join(root,'node_modules/handling-')),file=join(dir,'spec.mjs')
 try{
   await build({stdin:{resolveDir:root,contents:`
     export * from './src/handling'
     export {IncomingDamage} from './src/engagement'
     export * from './src/sensors'
     export * from './src/catalog'
     export {Battle} from './src/battle'
     export {fresh} from './src/profile'
     export {Space} from './src/space'
     export {BoxGeometry,Mesh,PerspectiveCamera,Vector3,Group} from 'three'
   `},platform:'node',format:'esm',bundle:true,outfile:file})
   return await import(pathToFileURL(file).href)
 }finally{rmSync(dir,{recursive:true,force:true})}
}
const {Battle,Space,BoneScanner,InputWindow,ReloadCycle,Travel,IncomingDamage,Mesh,BoxGeometry,PerspectiveCamera,Vector3,Group,
 guns,handling,weapons,fresh,capacity,cone,lookScale,delayAt}=await load()
const rates=[24,30,45,60,90,144,240]
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}, tolerance ${e}`)
const noop=()=>{}
const silent=new Proxy({},{get:()=>noop})
const space=new Space({size:[32,32],blocks:[]})
const geometry=new BoxGeometry(4,4,.4)

// Run the shipped Battle.tick, move, camera, trigger, trace, damage and
// reload code. The target is a stationary plate covering the entire cone.
// Rendering, AI, drop rolls, sound and persistence do not take part.
function scene(gun='pistol',levels={}){
 const profile=fresh();profile.gun=gun;profile.levels=levels
 const root=new Group(),plate=new Mesh(geometry)
 root.position.set(0,1.15,-5);root.add(plate)
 const enemy={root,alive:true,hp:1e7,maxHp:1e7,kick:new Vector3(),model:{root,body:root,head:new Group(),hitMeshes:[plate]}}
 const b=Object.create(Battle.prototype)
 Object.assign(b,{profile,space,camera:new PerspectiveCamera(70,1,.04,260),enemies:[enemy],training:true,
  op:{mode:'range',run:{offer:[],has:()=>false},spec:{},shots:0,hits:0,totalDamage:0,quickLoads:0,step:noop},
  controls:{keys:new Set(),left:false,right:false},player:{x:0,y:0,z:0,vy:0,ground:true},
  audio:silent,hud:silent,status:silent,ai:noop,updateView:noop,tickGadget:noop,routes:{braced:()=>false},
  hp:100,incoming:new IncomingDamage(),scanner:new BoneScanner(),travel:new Travel(),freshPointer:true,lockRolls:new WeakMap(),chamber:{},gesture:[],tracers:[],spareTracers:[],
  tap:new InputWindow(.115),jump:new InputWindow(.12),lastHeld:-1,groundGrace:-1,
  ammo:capacity(gun,(levels.clip??0)/10),time:0,enemyTime:0,fireAt:0,swapUntil:0,slowUntil:0,boostUntil:0,
  serial:0,burst:0,savedTenths:0,crouch:0,ads:0,yaw:0,pitch:0,recoilYaw:0,recoilPitch:0,shake:0,
  f:0,r:0,stepDistance:0,gait:0,pace:0,lookX:0,lookY:0,landing:0,weaponKick:0,fireWarmup:0,focusPulse:0,dashUntil:0,dashReady:0,juice:false})
 b.updateCamera(0)
 return b
}
test('live shots lose damage after cover and cannot exceed 12 metres, even with every aiming perk',()=>{
 const hit=(rank,depth,id='pistol',z=-5)=>{
   const b=scene(id,{breach:rank,magnet:40,chain:50,blast:40})
   b.enemies[0].root.position.z=z
   b.aim(true) // Zero the angle. An unscoped rifle ray crosses more than 12 m of material.
   b.space=new Space({size:[60,60],blocks:depth?[{x:0,z:z/2,w:5,d:depth,h:3,base:0}]:[]})
   b.pressFire()
   return 1e7-b.enemies[0].hp
 }
 near(hit(0,0),26);near(hit(0,.06),0);near(hit(1,.06),26*.045*(1-.35*.955*6/7));near(hit(1,.071),0)
 near(hit(10,.60),0);near(hit(50,.901),0);near(hit(50,.9),26*.45*(1-.35*.55))
 near(hit(50,12,'pistol',-18),0);near(hit(0,0,'pistol',-18.2),22.5)
 near(hit(50,12,'rail',-18),128);near(hit(50,12.01,'rail',-18),0)
})
test('the marksman rifle at full handling and headshot rank hits only the first body on the ray',()=>{
 const b=scene('cannon',{chain:50,blast:40,stable:40})
 const neighbor=scene().enemies[0],behind=scene().enemies[0]
 neighbor.root.position.x=2.3;behind.root.position.z=-8
 b.enemies.push(neighbor,behind);b.pressFire()
 near(1e7-b.enemies[0].hp,guns.cannon.damage);near(neighbor.hp,1e7);near(behind.hp,1e7)
})
test('lures and jammers change enemy behaviour without removing health',()=>{
 for(const kind of [0,1]){
   const b=scene(),e=b.enemies[0]
   e.body={x:0,y:0,z:-2};e.id=2;e.alive=true
   b.clearLaser=noop;b.op.elapsed=10
   b.gadgets={update:()=>({center:{x:0,y:.1,z:-1},kind})}
   Battle.prototype.tickGadget.call(b)
   assert.equal(e.hp,1e7);assert.equal(b.op.tacticalUntil,16)
   if(kind===0)assert.ok(e.lure.until>=2)
   else assert.equal(e.stunned,3)
 }
})
function advance(b,seconds,hz){
 const frames=seconds*hz
 for(let f=0;f<Math.round(frames);f++){
   let dt=1/hz
   do{
     const step=Math.min(1/45,dt)
     b.tick(step,false,false)
     dt-=step
   }while(dt>.00001)
 }
}
test('recent hits report actual HP, group crossfire and discard damage before rescue or respawn',()=>{
 const b=scene(),origin={x:4,y:1,z:-5},hit=(time,id,n)=>{
   b.time=time;b.wound({id,kind:'scout'},n,origin)
 }
 let recap
 Object.assign(b,{immunity:0,history:{deaths:0},weapon:{root:new Group()},gadgets:silent,save:noop,
   status:{notice:noop,table:noop,feed:noop,fall:(...args)=>{recap=args.at(-1)}}})
 Object.assign(b.op,{returns:true,frag:noop})
 b.op.run.has=key=>key==='shell'||key==='rescue'
 hit(0,5,200);assert.equal(b.hp,60)
 hit(1,4,40);assert.equal(b.hp,60)
 hit(3,1,10);hit(10,2,10.5);hit(11,3,11);hit(12,2,13);hit(13,3,400)
 assert.deepEqual(recap,{hits:2,loss:37,others:1,otherLoss:16})
 b.resetPlayer()
 hit(15,1,200)
 assert.deepEqual(recap,{hits:1,loss:100,others:0,otherLoss:0})
})
test('respawn carries live movement and scoreboard holds without replaying attacks, aim or queued taps',()=>{
 for(const hz of [24,60,144]){
   const b=scene('rifle')
   const origin={x:0,y:0,z:-9},target={id:1,kind:'soldier'}
   Object.assign(b,{time:3,immunity:0,history:{deaths:0},weapon:{root:new Group()},gadgets:silent,save:noop,
     respawnPoint:()=>({x:0,y:0,z:0}),faceCenter:noop,mapOpen:true})
   Object.assign(b.op,{mode:'clash',returns:true,remaining:33,frag:noop})
   const input=b.controls
   input.keys=new Set(['KeyW','ShiftLeft','Tab','KeyV','Enter','KeyR','KeyG','Space'])
   input.left=input.right=true
   b.wound(target,200,origin)
   assert.equal(b.mapOpen,false)
   assert.deepEqual([...input.keys],['KeyW','ShiftLeft','Tab'])
   advance(b,2,hz)
   // A changed direction during the countdown must also take effect.
   input.keys.delete('KeyW');input.keys.add('KeyD')
   input.keys.add('Enter');input.left=true
   b.pressFire()
   advance(b,.5,hz)
   assert.equal(b.hp,100)
   assert.deepEqual([...input.keys],['ShiftLeft','Tab','KeyD'])
   assert.ok(b.player.x>.6);near(b.player.z,0)
   assert.equal(input.left||input.right,false)
   assert.equal(b.op.shots,0)
   b.clear()
   const x=b.player.x
   advance(b,.25,hz)
   near(b.player.x,x);assert.equal(input.keys.size,0)
 }
})
test('sprint slides coast along the approach vector across frame rates and keep the weapon live',()=>{
 for(const hz of rates){
   const b=scene()
   b.controls.keys.add('KeyW');b.controls.keys.add('ShiftLeft')
   b.key('KeyC');assert.equal(b.travel.sliding,false)
   advance(b,1,hz)
   const z=b.player.z
   b.key('KeyC');assert.equal(b.travel.sliding,true)
   b.controls.keys.clear();b.yaw=Math.PI/2
   b.pressFire();assert.equal(b.op.shots,1)
   advance(b,1,hz)
   near(b.player.x,0);near(z-b.player.z,4.25)
   assert.ok(!b.travel.sliding&&b.player.ground);near(b.crouch,0)
 }
})
test('slide respects a thin wall and a low opening, with jump and reverse exits',()=>{
 for(const exit of ['ceiling','wall','jump','back']){
   const b=scene()
   b.controls.keys.add('KeyW');b.controls.keys.add('ShiftLeft')
   advance(b,.25,60)
   if(exit==='wall'||exit==='ceiling')b.space=new Space({size:[32,32],blocks:[
     {x:0,z:-6,w:4,d:exit==='wall'?.04:3,h:2,base:exit==='wall'?0:1.22}
   ]})
   b.key('ControlLeft');assert.ok(b.travel.sliding)
   if(exit==='jump')b.key('Space')
   if(exit==='back')b.controls.keys.add('KeyS')
   advance(b,1/60,60)
   if(exit==='jump'||exit==='back'){assert.ok(!b.travel.sliding);continue}
   b.controls.keys.clear();advance(b,.7,60)
   if(exit==='wall')assert.ok(b.player.z>-5.64&&b.player.z<-5.4)
   else {assert.ok(b.player.z<-6);near(b.crouch,1)}
   assert.ok(!b.travel.sliding)
 }
})
function shoot(gun,hz,boost=false){
 const b=scene(gun,boost?{rate:50,clip:40,stable:40}:{})
 if(boost){b.boostUntil=31;b.op.run.has=code=>code==='rapid'}
 b.controls.left=true;b.pressFire()
 advance(b,30,hz)
 const {hits,shots,totalDamage}=b.op
 assert.equal(hits,shots,`${gun} at ${hz} Hz`)
 assert.equal(totalDamage,shots*guns[gun].damage*(guns[gun].pellets??1))
 assert.equal(1e7-b.enemies[0].hp,totalDamage)
 return shots
}

test('30 seconds of live fire at 24–240 FPS keeps eight guns, reloads and hit damage in sync',t=>{
 for(const gun of weapons){
   const shots=rates.map(hz=>shoot(gun,hz))
   assert.ok(Math.min(...shots)>10&&Math.max(...shots)-Math.min(...shots)<=1,gun+' '+shots)
   t.diagnostic(gun+' '+shots.join('/'))
 }
 const extreme=rates.map(hz=>shoot('lmg',hz,true))
 assert.ok(Math.min(...extreme)>2200&&Math.max(...extreme)-Math.min(...extreme)<=1,String(extreme))
 t.diagnostic('max LMG + rapid + supply '+extreme.join('/'))
})
test('dash distance, diagonal speed, air steering, jumping and partial slow-time ticks do not drift',()=>{
 for(const hz of rates){
   const b=scene('pistol',{dash:10})
   b.controls.keys.add('KeyW');b.controls.keys.add('KeyD');b.key('ShiftLeft')
   b.slowUntil=.317
   advance(b,1,hz)
   near(b.enemyTime,1-.7*.317)
   near(b.player.x,-b.player.z)
   near(Math.hypot(b.player.x,b.player.z),18*.16+5.8*.84)
   b.controls.keys.clear()
   const stopped=b.player.x
   advance(b,1,hz);near(b.player.x,stopped)
   b.key('Space');b.controls.keys.add('KeyD')
   advance(b,.5,hz%2?hz*2:hz)
   near(b.player.y,6.25*.5-9*.25)
   near(b.player.x-stopped,5.8*(.5-(1-Math.exp(-7))/14))
   for(let i=0;i<4;i++)b.tick(.020,false,false)
   b.key('Space')
   advance(b,1/3,hz)
   assert.ok(b.player.y>.55&&b.player.vy>0,'jump buffered 114 ms before contact, '+hz+' Hz')
 }
})
test('a late reload follows a slash or final wheel selection, while a later shot wins the buffer',()=>{
 for(const hz of [24,60,144]){
   const slash=()=>{
     const b=scene()
     b.ammo=4;b.enemies=[];b.blade={root:new Group()}
     b.key('KeyV')
     return b
   }
   const late=slash()
   advance(late,.34,hz);late.key('KeyR')
   assert.equal(late.loading,undefined)
   advance(late,.2,hz)
   assert.ok(late.loading);assert.equal(late.ammo,4);assert.equal(late.op.quickLoads,0)
   const early=slash()
   advance(early,.12,hz);early.key('KeyR');advance(early,.52,hz)
   assert.equal(early.loading,undefined)
   const attack=slash()
   advance(attack,.36,hz);attack.key('KeyR');attack.pressFire();advance(attack,.25,hz)
   assert.equal(attack.op.shots,1);assert.equal(attack.loading,undefined)
   const wheel=scene()
   wheel.syncEquipment=()=>{wheel.ammo=3;wheel.fireAt=wheel.swapUntil=wheel.time+.22}
   wheel.switchWeapon(1,true);wheel.switchWeapon(1,true)
   const final=wheel.pendingGun
   assert.ok(final);wheel.key('KeyR');assert.equal(wheel.loading,undefined)
   advance(wheel,.15,hz)
   assert.equal(wheel.profile.gun,final);assert.ok(wheel.loading)
   assert.ok(wheel.loading.fireFloor>=wheel.swapUntil)
 }
})
test('short taps queue once at the end of a reload, expire early, and three-round groups complete on release',()=>{
 for(const hz of rates){
   const b=scene();b.ammo=5;b.reload()
   b.pressFire();advance(b,1,hz)
   assert.equal(b.op.shots,0)
   b.tick(.015,false,false);b.pressFire()
   advance(b,1,hz)
   assert.equal(b.op.shots,1)
   assert.equal(b.ammo,11)
   const group=scene('burst');group.pressFire()
   advance(group,1,hz);assert.equal(group.op.shots,3)
   group.controls.left=true;group.tick(.001,false,false)
   assert.equal(group.op.shots,4,'no backlog after an idle trigger')
 }
})
test('one precision tap shortens a real manual or empty-mag reload without skipping the next shot lock',()=>{
 for(const hz of rates){
   for(const auto of [true,false]){
     const b=scene()
     b.ammo=auto?1:5
     if(auto)b.pressFire()
     else b.key('KeyR')
     const load=b.loading,until=load.end
     advance(b,.56*until,hz)
     const before=load.progress(b.time)
     b.key('KeyR')
     near(load.progress(b.time),before)
     assert.ok(load.end<until-.2)
     const at=load.end
     b.key('KeyR');near(load.end,at)
     b.pressFire();b.tick(.046,false,false)
     assert.equal(b.op.shots,Number(auto))
     b.pressFire()
     advance(b,.28,hz)
     assert.equal(b.op.quickLoads,1);assert.equal(b.ammo,11)
     assert.equal(b.op.shots,1+Number(auto))
   }
 }
 const b=scene('rail')
 b.pressFire();b.key('KeyR')
 const load=b.loading
 b.time=load.open
 b.key('KeyR')
 assert.ok(b.fireAt>=b.chamber.rail)
 assert.ok(load.saved>0)
 b.cancelReload()
 assert.equal(b.op.quickLoads,0);assert.equal(b.ammo,guns.rail.mag-1)
 const fast=new ReloadCycle(1,.32,1)
 assert.equal(fast.timed,false);assert.equal(fast.tap(1.17),false)
 const gated=new ReloadCycle(2,.85,3)
 assert.equal(gated.tap(2.49),false)
 for(const d of [-.001,0,.001]){
   for(const edge of ['open','close']){
     const l=new ReloadCycle(4,1.4,4)
     const t=l[edge]+d
     const ok=edge==='open'?d>=0:d<=0
     assert.equal(l.tap(t),ok)
     assert.equal(l.tap(l.close),false)
     if(!ok)near(l.end,5.4)
     near(l.progress(l.end),1)
   }
 }
})
test('pointer deltas take effect before click, recoil compensation and ADS use optical scale',()=>{
 const b=scene()
 b.look(700,0);near(b.yaw,0)
 b.look(320,0);near(b.yaw,-.512)
 b.pressFire();assert.equal(b.op.hits,0,'tap used the last mouse delta')
 b.look(-320,b.recoilPitch/.0016);near(b.recoilPitch,0);near(b.pitch,0)
 b.aim(true);b.updateCamera(handling.pistol.ads);near(b.ads,.9)
 near(lookScale(1,22,70)/Math.tan(11*Math.PI/180),lookScale(1,70,70)/Math.tan(35*Math.PI/180))
 const spread=(id,heat,move,air=false)=>cone(guns[id],id,0,false,1,heat,move,air)
 assert.equal(spread('pistol',0,0),0)
 const pWalk=spread('pistol',0,1),pRun=spread('pistol',0,1.8),pAir=spread('pistol',0,1.8,true)
 assert.ok(pWalk>=.015,`pistol walk spread ${pWalk}`)
 assert.ok(pRun>pWalk*1.6,`pistol sprint spread ${pRun} vs walk ${pWalk}`)
 assert.ok(pAir>pRun,`pistol air spread ${pAir} vs sprint ${pRun}`)
 assert.ok(spread('pistol',.4,0)>0)
 assert.ok(spread('rifle',0,0)<spread('rifle',.4,0))
 assert.ok(spread('smg',0,1)-spread('smg',0,0)<spread('rifle',0,1)-spread('rifle',0,0))
 assert.equal(cone(guns.rail,'rail',1,true,1,1,1,true),0)
 assert.equal(cone(guns.shotgun,'shotgun',1,true,0,0),guns.shotgun.spread)
 b.profile.opts.shake=1;b.profile.opts.motion=true;b.juice=true;b.shake=1
 b.updateCamera(.016)
 assert.equal(b.camera.rotation.z,0,'horizon roll stays locked at zero')
})
function showPose(b,kind='body',seconds=.15){
 const start=b.time
 for(let f=0;f<=Math.ceil(seconds*60);f++){
   b.time=start+Math.min(seconds,f/60)
   b.scanner.presented(b.enemies[0],kind,b.time)
 }
}
test('no lock or automatic trigger before rendered bones, after a range exit, or with scan turned down',()=>{
 const b=scene('pistol',{scan:30,lock:60,head:50,trigger:50}),e=b.enemies[0]
 e.model.head.position.set(0,1.7,-5)
 b.controls.keys.add('AimHead')
 const check=ready=>{
   b.updateCamera(.01)
   assert.equal(b.lockTarget===e,ready);assert.equal(b.lockHead,ready)
   assert.equal(b.autoFire(),ready)
 }
 check(false)
 showPose(b,'body',.1);check(false)
 b.time+=.05;check(false) // simulation time alone never confirms an unseen pose
 b.scanner.presented(e,'body',b.time);check(true)
 b.profile.tuning.scan=29;check(false)
 b.profile.tuning.scan=30;check(false)
 showPose(b);check(true)
 e.model.head.position.z=-29.1;check(false)
 e.model.head.position.z=-5;check(false)
 showPose(b);check(true)
 b.scanner.forget(e);check(false)
 b.profile.tuning.scan=0;showPose(b);check(false)
})
test('a slow confirmed head sweep holds automatic fire across the chest but leaves a manual tap live',()=>{
 const b=scene('rifle',{scan:30,lock:10,head:50,trigger:50,stable:40})
 b.enemies[0].model.head.position.set(0,1.88,-5)
 showPose(b)
 b.updateCamera(.01);assert.equal(b.lockHead,true);assert.equal(b.autoFire(),false)
 b.pressFire();assert.equal(b.op.shots,1)
 b.updateCamera(.12);assert.equal(b.autoFire(),true)
})

test('trigger needs uninterrupted exposure, starts tracking at 40 and fires without delay at 50',()=>{
 const b=scene('pistol',{trigger:1,scan:30})
 showPose(b)
 assert.ok(delayAt(.1)>.42)
 assert.equal(b.autoFire(),false)
 b.aim(true);assert.equal(b.autoFire(),false)
 showPose(b,'body',delayAt(.1)-.001);assert.equal(b.autoFire(),false)
 b.aim(false);showPose(b,'body',1);b.aim(true)
 assert.equal(b.autoFire(),false,'ADS release resets reaction')
 showPose(b,'body',delayAt(.1))
 assert.equal(b.autoFire(),true)
 b.enemies[0].alive=false;assert.equal(b.autoFire(),false)
 b.enemies[0].alive=true;assert.equal(b.autoFire(),false,'new contact')
 b.aim(false);b.profile.levels.trigger=30
 assert.equal(b.autoFire(),false)
 b.time+=delayAt(3);assert.equal(b.autoFire(),true)
 b.trigger=undefined;b.profile.levels.trigger=40
 assert.equal(b.autoFire(),false)
 b.time+=.022;assert.equal(b.autoFire(),true)
 b.trigger=undefined;b.profile.levels.trigger=50
 assert.equal(b.autoFire(),true)
 b.space=new Space({size:[32,32],blocks:[{x:0,z:-2,w:3,d:.06,h:3,base:0}]})
 b.profile.levels.breach=1;b.profile.levels.scan=0
 assert.equal(b.autoFire(),false,'no automatic blind shot')
 b.profile.levels.scan=20;assert.equal(b.autoFire(),false)
 b.profile.levels.scan=30;showPose(b);assert.equal(b.autoFire(),true)
})
test('aim assistance respects turning speed, activation level and manual tuning',()=>{
 const b=scene('pistol',{lock:1,trigger:39,scan:30}),rad=Math.PI/180
 showPose(b)
 b.enemies[0].root.position.x=-5*Math.tan(.55*rad)
 b.updateCamera(.025);near(b.yaw,0)
 b.aim(true);b.updateCamera(.025);near(b.yaw/rad,.2)
 b.updateCamera(.025);near(b.yaw/rad,.4)
 b.updateCamera(.025);near(b.yaw/rad,.55)
 b.aim(false);b.profile.levels.trigger=40;b.profile.levels.lock=60
 b.enemies[0].root.position.set(5,1.15,5)
 b.profile.levels.scan=50;showPose(b,'edge')
 b.updateCamera(1/240);near(b.yaw/rad,-128)
 assert.equal(!!b.lockTarget,false,'edge pose only guides the turn')
 showPose(b,'body',.05);b.updateCamera(1/240);near(b.yaw/rad,-128)
 showPose(b);b.updateCamera(1/240);near(b.yaw/rad,-135)
 b.profile.tuning.lock=0;b.enemies[0].root.position.set(0,1.15,-5)
 b.updateCamera(1/60);near(b.yaw/rad,-135)
})
test('dedicated head, tracking and trigger holds release independently and never grant unowned abilities',()=>{
 const b=scene('pistol',{lock:60,head:50,trigger:50,scan:30})
 showPose(b)
 const keys=b.profile.bindings
 keys.AimHead='ControlLeft';keys.AimTrack='Mouse3';keys.AutoTrigger='Mouse4'
 b.enemies[0].model.head.position.set(0,1.8,-5)
 b.aim(true);b.updateCamera(.05)
 assert.equal(!!b.lockTarget,false);assert.equal(b.autoFire(),false)
 b.controls.keys.add('AimTrack');b.updateCamera(.05)
 assert.equal(!!b.lockTarget,true);assert.equal(b.lockHead,false)
 b.controls.keys.add('AimHead');b.updateCamera(.05)
 assert.equal(b.lockHead,true);assert.ok(b.pitch>0)
 b.controls.keys.delete('AimHead');b.updateCamera(.05)
 assert.equal(b.lockHead,false);near(b.pitch,0)
 b.controls.keys.add('AutoTrigger');assert.equal(b.autoFire(),true)
 b.controls.keys.clear();b.updateCamera(.05)
 assert.equal(!!b.lockTarget,false);assert.equal(b.autoFire(),false)
 b.aim(false);b.controls.keys.add('AimHead');b.updateCamera(.05)
 assert.equal(b.lockHead,true)
 b.profile.tuning.head=0;b.updateCamera(.05)
 assert.equal(!!b.lockTarget,false);assert.equal(b.lockHead,false)
})
test('three minutes of maximum-rate effects stay bounded and release every Three.js resource on exit',t=>{
 const b=scene('lmg',{rate:50,clip:40,stable:40})
 b.scene=new Group();b.weapon={muzzle:new Group()};b.juice=true
 b.boostUntil=181;b.op.run.has=code=>code==='rapid';b.controls.left=true;b.pressFire()
 for(let i=0;i<180*60;i++)b.tick(1/60,true,false)
 const peak=b.scene.children.length
 assert.ok(b.op.shots>13000&&peak>0&&peak<=64)
 const from=new Vector3(),to=new Vector3(9,0,0)
 for(let i=0;i<150;i++)b.trailTimed(from,to,0xff0000,.04)
 assert.equal(b.tracers.length,64)
 assert.equal(b.scene.children.length,64)
 let disposed=0
 for(const line of b.scene.children){
   near(line.geometry.boundingSphere.center.x,4.5)
   for(const part of [line.geometry,line.material])part.addEventListener('dispose',()=>disposed++)
 }
 b.controls.left=false
 for(let i=0;i<10;i++)b.tick(1/60,true,false)
 assert.equal(b.tracers.length,0)
 assert.ok(b.scene.children.every(line=>!line.visible))
 b.expireTracers(true);assert.equal(disposed,128);assert.equal(b.scene.children.length,0)
 assert.equal(b.spareTracers.length,0)
 t.diagnostic(b.op.shots+' rounds, '+peak+' tracer objects before saturation')
})
