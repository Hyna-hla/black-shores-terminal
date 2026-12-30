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
     export * from './src/sensors'
     export {LinkDrive} from './src/links'
     export * from './src/catalog'
     export {Battle} from './src/battle'
     export {fresh} from './src/profile'
     export {Space} from './src/space'
     export {BoxGeometry,Mesh,PerspectiveCamera,Vector3,Group} from 'three'
   `},platform:'node',format:'esm',bundle:true,outfile:file})
   return await import(pathToFileURL(file).href)
 }finally{rmSync(dir,{recursive:true,force:true})}
}
const {Battle,Space,BoneScanner,LinkDrive,InputWindow,ReloadCycle,Travel,Mesh,BoxGeometry,PerspectiveCamera,Vector3,Group,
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
  op:{mode:'range',run:{offer:[],has:()=>false},spec:{},shots:0,hits:0,totalDamage:0,quickLoads:0,step:noop,links:new Map()},
  drive:new LinkDrive(),linkMarker:silent,
  controls:{keys:new Set(),left:false,right:false},player:{x:0,y:0,z:0,vy:0,ground:true},
  audio:silent,hud:silent,status:silent,ai:noop,updateView:noop,tickGadget:noop,routes:{braced:()=>false},
  hp:100,scanner:new BoneScanner(),travel:new Travel(),freshPointer:true,lockRolls:new WeakMap(),chamber:{},gesture:[],tracers:[],spareTracers:[],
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
test('redline charges per shot, banks a perfect reload and affects the live firing cone and cadence',()=>{
 const pellets=scene('shotgun')
 pellets.drive.equip('redline');pellets.pressFire()
 assert.equal(pellets.drive.charge,1)
 pellets.drive.loaded(0);pellets.key('KeyX')
 near(pellets.dispersion(),guns.shotgun.spread)
 const b=scene('rifle',{stable:10,fast:1})
 b.drive.equip('redline')
 b.pressFire();advance(b,.15,60)
 b.enemies[0].root.position.x=30;b.pressFire()
 assert.equal(b.drive.charge,0)
 b.enemies[0].root.position.x=0
 b.key('KeyR');advance(b,b.loading.duration*.56,120);b.key('KeyR')
 advance(b,.7,120)
 assert.equal(b.op.quickLoads,1);assert.ok(b.drive.armed(b.time))
 b.pressFire();assert.ok(b.ammo<b.capacity())
 const cone=b.dispersion(),ready=b.fireAt
 b.key('KeyX');near(b.dispersion(),cone*.25)
 assert.equal(b.ammo,b.capacity());near(b.fireAt,ready)
 advance(b,.2,60);b.pressFire()
 near(b.fireAt-b.time,60/guns.rifle.rpm/1.3)
 assert.equal(b.op.links.get('redline'),1)
 b.key('KeyX');assert.equal(b.ammo,b.capacity()-1)
})
test('pulse checks cover, immunity, and actual impact, and cancels aim without applying further damage',()=>{
 const b=scene(),e=b.enemies[0]
 Object.assign(e,{id:1,body:{x:0,y:0,z:-5},nextShot:0,aimAt:1,laserLock:true,stunned:0})
 b.drive.equip('pulse');b.pressFire()
 const hp=e.hp
 const enemy=(id,x,z)=>({id,body:{x,y:0,z},alive:true,nextShot:0,stunned:0})
 const nearTarget=enemy(2,-3,-5),behind=enemy(3,3,-5),far=enemy(4,0,-14),boss=enemy(6,0,-7)
 b.enemies.push(nearTarget,behind,far,boss)
 b.space=new Space({size:[32,32],blocks:[{x:1.5,z:-5,w:.12,d:2,h:3,base:0}]})
 b.op.bossStage=true;b.key('KeyX')
 assert.equal(e.stunned,1.8);assert.equal(e.hp,hp);assert.ok(!e.laserLock)
 assert.equal(nearTarget.stunned,1.8)
 for(const target of [behind,far,boss])assert.equal(target.stunned,0)
})
test('recall retains orientation, health, ammunition and cooldown, and will not return into an occupied anchor',()=>{
 const b=scene('pistol',{stride:20,dash:1})
 const e=b.enemies[0];e.body={x:0,y:0,z:0}
 b.drive.equip('recall');b.key('ShiftLeft')
 advance(b,.28,120)
 assert.ok(b.player.z<-3)
 b.hp=35;b.ammo=2;b.yaw=1
 b.key('KeyX');assert.ok(b.drive.armed(b.time));assert.ok(b.player.z<-3)
 e.body.z=-6;b.key('KeyX')
 near(b.player.z,0);near(b.yaw,1);assert.equal(b.hp,35);assert.equal(b.ammo,2)
 assert.ok(b.dashReady>b.time);assert.equal(b.op.links.get('recall'),1)
})
test('stasis halts the enemy clock only while stationary, firing and jumping unfreeze it',()=>{
 for(const hz of [30,60,144]){
   const b=scene()
   b.pose=noop;b.drive.equip('stasis')
   b.enemies[0].model.head=b.enemies[0].model.hitMeshes[0]
   b.pressFire();advance(b,.3,hz);b.pressFire()
   assert.ok(b.drive.armed(b.time))
   b.key('KeyX');const before=b.enemyTime
   advance(b,.5,hz);near(b.enemyTime,before)
   b.pressFire();advance(b,.5,hz);near(b.enemyTime-before,.36,.025)
   assert.equal(b.drive.frozen,true)
   b.key('Space');advance(b,.2,hz)
   assert.equal(b.drive.frozen,false)
   advance(b,4,hz);assert.equal(b.drive.frozen,false)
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
 const spread=(id,heat,move)=>cone(guns[id],id,0,false,1,heat,move)
 assert.equal(spread('pistol',0,0),0)
 assert.ok(spread('pistol',0,1)>0&&spread('pistol',.4,0)>0)
 assert.ok(spread('rifle',0,0)<spread('rifle',.4,0))
 assert.ok(spread('smg',0,1)-spread('smg',0,0)<spread('rifle',0,1)-spread('rifle',0,0))
 assert.equal(cone(guns.rail,'rail',1,true,1,1,1,true),0)
 assert.equal(cone(guns.shotgun,'shotgun',1,true,0,0),guns.shotgun.spread)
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
