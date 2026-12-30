import * as T from 'three'
import {pier} from '../../pier'
import {makeWorld} from './art/world'
import {createViewWeapon,createBlade} from './art/actorView'
import {Slash,bladeContact} from './engagement'
import {createBot} from './art/actorBots'
import {Space,Nav,type Body,clamp,distance,flatDist,yawTo,pitchTo,turn} from './space'
import {arena} from './maps'
import {rangeMap} from './maps/range'
import {weapons,zoneArmor,type WeaponId} from './catalog'
import {Operation,modes,skins,siteRadius,aliases,type Attack} from './operations'
import {Beacon} from './art/beacon'
import {Supplies} from './art/supplies'
import {MatchHUD} from './ui/match'
import {above,type Vec,relativeBearing} from './space'
import {Routes,duelPoint,openSpawn} from './routes'
import {guns,sectors,classes,money,cashFor,capacity,loadTime,qualityGainAt,troops,turnSpeedAt,delayAt,damageScaleAt,rateScaleAt,strideAt,dashCooldownAt,chainDamageAt,chainTargetsAt,savedRoundsAt,vampAt,blastRadiusAt,blastDamageAt,clockDurationAt,colors,type Mod,type Kind} from './catalog'
import {blankHistory,effective,creditKill,type Profile} from './profile'
import {acquire,aimPoint,trace,type Impact} from './ballistics'
import {$,say} from './ui/lobby'
import {HUD} from './ui/hud'
import {AudioBus} from './audio'
import {Gadgets,Commander,strikeRadius} from './art/gadgets'
import {dangerAt,pulseAt} from './trajectory'
import {gearFor,ownedGear,ordnance,relayHint,weaponTech} from './expedition'
import {FrontHUD} from './ui/front'

export type Controls={keys:Set<string>;left:boolean;right:boolean}
type Enemy={
  stunned:number;id:number;target:number;think:number;born:number;down:number;fireKick:number;burstSide:number;turnUntil:number;pitch:number;origin:Vec
  root:T.Group;model:ReturnType<typeof createBot>;body:Body;kind:Kind;hp:number;alive:boolean
  nextShot:number;aimAt:number;hit:number;flash:number;headHit:boolean;kick:T.Vector3;quality:number;color:number
  marker:T.Mesh<T.SphereGeometry,T.MeshBasicMaterial>;respawn:number;waypoint?:{x:number;z:number};routeAt:number
  laser?:T.Line<T.BufferGeometry,T.LineBasicMaterial>;laserLock:boolean;aimSpot?:Vec;boostUntil?:number;maxHp?:number
}
const rarity=[0x95a6b3,0x42ff73,0x45a9ff,0xffc83d,0xff4350]
const health=[1.16,1.38,1.72,2.35,3.2]
const tracerLife=.09
const vec=new T.Vector3(),axis=new T.Vector3(),assist=new T.Vector3()
const right=new T.Vector3(),up=new T.Vector3()
const d2r=Math.PI/180
const maxPitch=1.22
const wrapAngle=(v:number)=>{
  const full=Math.PI*2
  v%=full
  return v>Math.PI?v-full:v<-Math.PI?v+full:v
}
export class Battle {
  readonly scene=new T.Scene()
  readonly camera=new T.PerspectiveCamera(70,1,.04,260)
  readonly map
  private readonly space:Space
  private readonly nav:Nav
  private readonly routes:Routes
  private readonly world:ReturnType<typeof makeWorld>
  private readonly hud:HUD
  private readonly enemies:Enemy[]=[]
  private readonly tracers:{line:T.Line<T.BufferGeometry,T.LineBasicMaterial>;until:number}[]=[]
  private readonly player:Body
  private readonly history
  private readonly controls
  private readonly profile:Profile
  private readonly save
  private readonly audio=new AudioBus()
  private weapon:ReturnType<typeof createViewWeapon>
  private equipped
  private finishKey:string
  private ammo=0
  private savedTenths=0
  private reloadStart=0
  private reloadEnd=0
  private fireAt=0
  private serial=0
  private burst=0
  readonly op:Operation
  private readonly status:MatchHUD
  private readonly front=new FrontHUD()
  private readonly gadgets:Gadgets
  private readonly boss?:Commander
  private throwing=false
  private deviceReady=0
  private gear=0
  private promote=false
  private get gun(){return this.op.mode==='relay'?this.op.run.leg:this.profile.gun}
  private readonly beacon?:Beacon
  private readonly supplies?:Supplies
  private boostUntil=0
  private site:Vec={x:0,y:0,z:0}
  private respawnAt=0
  private immunity=0
  private interval=0
  private aimStart=-99
  private inspectUntil=0
  private blade?:ReturnType<typeof createBlade>
  private swing?:Slash
  private bladePose?:ReturnType<Slash['step']>
  private bladeReady=0
  private emptyWarn=0
  private swapUntil=0
  private gesture:{at:number;angle:number}[]=[]
  private rounds:Partial<Record<WeaponId,number>>={}
  private lastAlert=-99
  private lastTick=-1
  private training:boolean
  private lastDrop=0
  private time=0
  private enemyTime=0
  private uncredited=0
  private yaw=0
  private pitch=0
  private recoilPitch=0
  private recoilYaw=0
  private weaponKick=0
  private crouch=0
  private ads=0
  private shake=0
  private focusPulse=0
  private dashUntil=0
  private dashReady=0
  private canJumpAgain=false
  private slowUntil=0
  private slowReady=0
  private lockTarget?:Enemy
  private lockHead=false
  private trigger?:Enemy
  private triggerAt=0
  private lastHeld=0
  private fireWarmup=0
  private f=0
  private r=0
  private stepDistance=0
  private wasGround=true
  private juice=true
  private difficulty=1
  hp=100
  constructor(p:Profile,input:Controls,save:()=>void){
    this.training=p.ops.mode==='range'
    // Never hand a real profile to the firing range, including its record,
    // inventory and economy. Range switches are deliberately ephemeral.
    this.profile=this.training?structuredClone(p):p
    p=this.profile
    this.controls=input;this.save=save
    this.map=this.training?rangeMap():arena(p.map)
    this.history=p.history[p.map]??=blankHistory()
    const sector=sectors.find(m=>m.id===p.map)!
    const count=modes[p.ops.mode].count||sector.count
    this.op=new Operation(p,count)
    this.gear=gearFor(p)
    const zone=sectors.indexOf(sector)
    this.difficulty=1+Math.min(.3,zone*.045)
    if(this.training){p.levels={};p.tuning={}}
    this.space=new Space(this.map);this.nav=new Nav(this.space)
    this.routes=new Routes(this.map,this.space)
    this.gadgets=new Gadgets(this.space);this.scene.add(this.gadgets.root)
    if(this.op.mode==='siege'){this.boss=new Commander();this.scene.add(this.boss.root)}
    this.world=makeWorld(this.routes.stage(this.map),p.opts.quality)
    this.scene.add(this.world.scene,this.camera)
    this.player={...this.space.point(this.map.a[0]),vy:0,ground:true}
    // A level camera at 1.55 m lines up with a running soldier's chin on the
    // opening lane. Rest on the upper chest at spawn, then leave aim to the player.
    if(this.map.id==='port')this.pitch=-.014
    this.weapon=this.makeWeapon()
    this.camera.add(this.weapon.root)
    this.equipped=this.gun
    this.finishKey=this.finishId()
    this.ammo=this.capacity()
    this.hud=new HUD(this.map.name,count,p)
    this.status=new MatchHUD(this.op,this.map.name)
    this.hud.tally(0,p.money)
    if(this.op.mode==='guard'||this.op.mode==='siege'){
      this.beacon=new Beacon();this.scene.add(this.beacon.root)
      this.positionSite();this.beacon.root.visible=this.op.mode==='guard'
    }
    if(['clash','relay','siege'].includes(this.op.mode)){
      this.supplies=new Supplies(this.space);this.scene.add(this.supplies.root)
    }
    this.resize()
    const pool=this.training?'ssscclhs':this.op.mode==='guard'?'scscl':this.op.mode==='clash'?'scshlsc':this.op.mode==='relay'?'scsc':this.op.mode==='siege'?'sccslh':sector.pool
    for(let i=0;i<count;i++){
      const kind=classes[pool[i%pool.length]],root=new T.Group(),model=createBot(kind,false)
      const marker=new T.Mesh(new T.SphereGeometry(.084,8,6),new T.MeshBasicMaterial({transparent:true,opacity:.88}))
      root.add(model.root,marker);this.scene.add(root)
      const enemy:Enemy={stunned:0,id:i+1,target:0,think:0,born:0,down:0,fireKick:0,burstSide:i%2?1:-1,turnUntil:0,pitch:0,origin:{x:0,y:0,z:0},root,model,kind,marker,body:{x:0,y:0,z:0,vy:0,ground:true},hp:0,alive:true,nextShot:0,aimAt:0,hit:0,flash:0,headHit:false,kick:new T.Vector3(),quality:0,color:0,respawn:0,routeAt:0,laserLock:false}
      this.enemies.push(enemy)
      this.spawn(enemy,i)
      enemy.nextShot+=i*(this.op.mode==='endless'?.5:.08)
    }
    if(this.op.mode==='guard')this.placeDefender()
    else if(this.op.mode==='siege')this.waveStart(true)
    else if(this.op.mode==='relay'||this.op.mode==='clash')this.faceCenter()
    else if(this.op.mode==='duel'&&this.map.id!=='port'){
      const opponent=this.enemies[0].body
      this.yaw=yawTo(this.player,opponent)
      this.pitch=pitchTo(above(this.player,1.55),above(opponent,1.28))
    }
    this.syncEquipment()
    this.updateCamera(0);this.updateView(0)
    this.camera.updateMatrixWorld()
  }
  get isRange(){return this.training}
  get choosing(){return this.op.run.offer.length>0}
  hideTable(){this.status.table(false)}
  get inBreak(){return this.interval>0||this.respawnAt>0||!!this.op.run.offer.length}
  get finished(){return !!this.op.result}
  private makeWeapon(){
    const p=this.profile,paint=skins[p.ops.paint]
    return createViewWeapon(this.gun,paint?.accent??colors[p.accent].value,paint)
  }
  private finishId(){return this.profile.accent+'/'+this.profile.ops.paint}
  private positionSite(){
    this.site=this.space.point(this.map.sites[this.op.round-1])
    this.beacon?.place(this.site)
  }
  private placeDefender(){
    const {site,player}=this
    // Begin close enough to contest immediately, with the point and the
    // incoming lanes in the same view. Avoid a different storey on bridges.
    const spots=this.nav.nodes.filter(n=>Math.abs(n.y-site.y)<.55&&n.z>site.z+1.35&&n.z<site.z+6&&Math.abs(n.x-site.x)<3.6)
    const score=(n:Vec)=>Math.abs(n.x-site.x)+Math.abs((n.z-site.z)-4.5)+
      (this.space.occluded(above(n,1.5),above(site,1))?20:0)
    spots.sort((a,b)=>score(a)-score(b))
    const pt=spots[0]??site
    Object.assign(player,{x:pt.x,y:pt.y,z:pt.z,vy:0,ground:true})
    this.yaw=yawTo(player,{...site,z:site.z-4,x:site.x*.88});this.pitch=-.055
    this.immunity=this.time+1.15
  }
  private faceCenter(){
    this.yaw=yawTo(this.player,this.space.point(this.map.sites[0]));this.pitch=-.028
  }
  private respawnPoint(exclude?:Enemy){
    const others=this.enemies.filter(e=>e!==exclude&&e.alive).map(e=>e.body)
    if(exclude&&this.hp>0)others.push(this.player)
    const points=[...this.map.a,...this.map.b].map(v=>this.space.point(v))
    const duel=this.op.mode==='duel'
    if(duel&&others[0]){
      const pt=duelPoint(this.nav,others[0],exclude?this.yaw:this.enemies[0].root.rotation.y)
      if(pt)return pt
    }
    let score=-Infinity,choice=points[0]
    for(const pos of points){
      if(!this.space.clear(pos.x,pos.y,pos.z))continue
      let near=99,exposed=0
      for(const r of others){
        const d=distance(pos,r);near=Math.min(near,d)
        if(!this.space.occluded(above(pos,1.32),above(r,1.32)))exposed++
      }
      const s=duel?Math.min(near,14)-Math.abs(near-16)*.52+(exposed?3:0)+Math.random()*3:
        Math.min(near,17)-exposed*1.8+Math.random()*3
      if(s>score){score=s;choice=pos}
    }
    return choice
  }
  private level(id:Mod){return effective(this.profile,id)/10}
  private capacity(){return capacity(this.gun,this.level('clip'))}
  private tier(){
    const i=sectors.findIndex(m=>m.id===this.map.id),l=this.level('rarity'),r=Math.random()
    const red=Math.min(.16,.008+i*.003+l*.02),gold=Math.min(.3,.03+i*.006+l*.035)
    const blue=Math.min(.5,.11+i*.012+l*.05),green=Math.min(.75,.28+i*.02+l*.08)
    return r<red?4:r<red+gold?3:r<red+gold+blue?2:r<red+gold+blue+green?1:0
  }
  private spawn(e:Enemy,index:number){
    const mode=this.op.mode
    let point=mode==='clash'||(mode==='duel'||mode==='relay')&&this.enemyTime>0?this.respawnPoint(e):
      (mode==='duel'?duelPoint(this.nav,this.player,this.yaw,true):undefined)??this.space.point(this.map.b[index%this.map.b.length])
    if(mode==='endless'||mode==='siege'){
      const occupied=this.enemies.filter(other=>other!==e&&other.alive).map(other=>other.body)
      point=openSpawn(this.nav,point,[this.player,...occupied])
    }
    if(mode==='duel'&&this.enemyTime>0&&this.hp>0){
      const a=relativeBearing(point,this.player,this.yaw)
      const side=Math.abs(a)<.38?'正前方':Math.abs(a)>2.68?'正后方':(a<0?'左':'右')+(Math.abs(a)>1.72?'后方':'侧')
      this.status.notice('对手重返　·　'+side,this.time,1.25)
    }
    Object.assign(e.body,point,{ground:true,vy:0})
    e.origin=point;e.born=this.enemyTime;e.target=0;e.think=0;e.down=0;e.pitch=0;e.fireKick=0
    e.quality=this.training?0:this.tier();e.color=this.training?(e.id>=4&&e.id<=6?0xff8044:0x60ffff):rarity[e.quality]
    // Timed rooms keep the value of rare targets, with a smaller armour
    // spread than survival so a single roll cannot consume a short round.
    const scale=mode==='endless'?health[e.quality]:1+e.quality*.115
    e.hp=this.training?100:Math.round(troops[e.kind].hp*scale*this.difficulty*(mode==='guard'?.88:1))
    e.hp=Math.round(e.hp*zoneArmor(this.map.id))
    if(mode==='siege'){
      e.hp=Math.round(e.hp*this.op.run.wave.armor)
      if(this.op.run.finalWave&&e.id===6){
        e.hp=Math.round(5800*this.difficulty*zoneArmor(this.map.id));e.color=0xff7030;e.quality=2
      }
    }
    e.maxHp=e.hp;e.boostUntil=0;e.stunned=0
    e.alive=true;e.hit=e.flash=0;e.headHit=false;e.kick.setScalar(0)
    e.nextShot=this.enemyTime+(mode==='guard'?1.25:mode==='clash'?.8:1.5);e.aimAt=0;e.waypoint=undefined;e.routeAt=0;e.laserLock=false
    this.clearLaser(e);e.root.visible=true
    e.root.position.copy(point);e.root.rotation.y=yawTo(e.body,this.player)
    e.marker.material.color.setHex(e.color);e.marker.scale.setScalar(1+e.quality*.14)
    e.marker.visible=true;e.marker.position.y=2.12
    this.pose(e,0,false)
  }
  resize(){
    this.camera.aspect=innerWidth/Math.max(1,innerHeight)
    this.camera.updateProjectionMatrix()
  }
  unlockAudio(){this.audio.unlock()}
  syncEquipment(){
    const p=this.profile
    const changed=this.gun!==this.equipped
    if(changed||this.finishId()!==this.finishKey){
      if(this.blade){this.blade.root.removeFromParent();this.blade.dispose();this.blade=undefined}
      this.weapon.root.removeFromParent();this.weapon.dispose()
      this.weapon=this.makeWeapon()
      this.camera.add(this.weapon.root)
      this.finishKey=this.finishId()
    }
    if(changed){
      this.rounds[this.equipped]=this.ammo
      this.equipped=this.gun;this.ammo=this.rounds[this.gun]??this.capacity()
      this.reloadEnd=this.serial=this.weaponKick=this.burst=this.fireWarmup=this.inspectUntil=0
      this.recoilPitch=this.recoilYaw=this.ads=0;this.lockTarget=this.trigger=undefined
      this.fireAt=this.swapUntil=this.time+.27
      this.aimStart=-99
    }
    this.ammo=Math.min(this.ammo,this.capacity())
    if(this.level('clip')>=4){this.ammo=this.capacity();this.reloadEnd=0}
    if(!this.level('clock'))this.slowUntil=0
    if(!this.level('dash')){this.dashUntil=0;this.canJumpAgain=false}
    this.hud.configure(p.opts)
    this.audio.volume(p.opts.volume)
    this.status.weapon(this.gun,this.training||this.op.mode==='relay'?weapons:p.owned)
    $('hint').textContent=this.training?'1 – 8 / 滚轮 试枪　T 重置　F 检视　Esc 返回':
      this.op.mode==='relay'?'自动换枪　G 投掷　R 装填　Tab 进度':'右键瞄准　R 换弹　V 近战　B 强化'+(this.level('clock')?'　E 子弹时间':'')
    this.hud.tally(this.op.streak,p.money,this.level('combo'))
  }
  switchWeapon(index:number,relative=false){
    if(this.inBreak||this.finished||this.swing||this.throwing||this.time<this.swapUntil)return
    if(this.op.mode==='relay'){this.status.notice('接力中按击杀顺序自动换枪',this.time,.8);return}
    const p=this.profile,ids=this.training?weapons:weapons.filter(id=>p.owned.includes(id))
    const to=relative?ids[(ids.indexOf(p.gun)+index+ids.length)%ids.length]:ids[index]
    if(!to||p.gun===to)return
    p.gun=to;this.syncEquipment()
    if(!this.training)this.save()
    this.audio.reloadStart()
  }
  aim(value:boolean){
    if(this.inBreak||this.finished||this.swing)return
    if(value&&!this.controls.right){this.aimStart=this.time;this.inspectUntil=0}
    this.controls.right=value
  }
  clear(){
    this.controls.keys.clear();this.controls.left=this.controls.right=false
    this.throwing=false;this.gadgets.hide()
    this.swing=this.bladePose=undefined
    if(this.blade)this.blade.root.visible=false
    this.burst=0;this.trigger=this.lockTarget=undefined;this.gesture.length=0;this.status.table(false)
  }
  look(dx:number,dy:number){
    if(this.inBreak||this.finished||!Number.isFinite(dx)||!Number.isFinite(dy))return
    // Pointer-lock can report one oversized delta when the cursor is captured.
    // Reject that spike so the first frame cannot throw the camera to the floor or sky.
    if(Math.abs(dx)>480||Math.abs(dy)>480)return
    const o=this.profile.opts,s=.0016*o.sensitivity*this.camera.fov/o.fov
    dx=clamp(dx,-240,240);dy=clamp(dy,-240,240)
    if(dx){
      this.gesture.push({at:this.time,angle:dx*s})
      if(this.gesture.length>1600)this.gesture.shift()
    }
    this.yaw=wrapAngle(this.yaw-dx*s)
    this.pitch=clamp(this.pitch-dy*s*(o.invert?-1:1),-maxPitch,maxPitch)
  }
  key(code:string){
    if(this.op.run.offer.length){
      if(/^Digit[1-3]$/.test(code))this.selectDraft(+code.slice(-1)-1)
      return
    }
    if(code==='Tab'){this.status.table(true);return}
    if(this.inBreak||this.finished)return
    if(code==='KeyT'&&this.training){this.resetRange();return}
    if(code==='KeyG'){this.prime();return}
    if(code==='KeyH'&&!this.throwing){
      const ids=ownedGear(this.profile)
      if(ids.length<2){this.status.notice(ids.length?'只有一种已购投掷物':'到大厅「战术委托」购买投掷物',this.time);return}
      this.gear=ids[(ids.indexOf(this.gear)+1)%ids.length];this.profile.ops.field.gear=this.gear
      this.status.notice(ordnance[this.gear].name+'　·　'+ordnance[this.gear].hint,this.time,2.4)
      if(!this.training)this.save()
      return
    }
    if(code==='KeyV'&&!this.throwing){this.drawBlade();return}
    if(/^Digit[1-8]$/.test(code)){this.switchWeapon(Number(code.slice(-1))-1);return}
    if(code==='KeyF'&&!this.reloadEnd&&!this.controls.right&&!this.controls.left&&!this.swing)this.inspectUntil=this.time+1.3
    if(code==='KeyR')this.reload()
    const dash=this.level('dash'),slow=this.level('clock')
    if(code==='KeyQ'&&this.routes.phase(this.player,this.time)){
      this.faceCenter();this.lockTarget=this.trigger=undefined;this.gesture.length=0
      this.dashUntil=0;this.audio.shift();this.status.notice('传送完成',this.time,.8)
      this.updateCamera(0);return
    }
    if(code==='Space'&&this.routes.launch(this.player)){
      this.canJumpAgain=dash>=2;this.audio.jump();this.audio.shift()
      this.status.notice('弹射升空',this.time,.7);return
    }
    if(code==='Space'&&(this.player.ground||this.canJumpAgain)){
      this.canJumpAgain=this.player.ground&&dash>=2
      this.player.vy=this.op.run.has('stride')?7.45:6.25;this.player.ground=false
      this.audio.jump()
    }
    if(code.startsWith('Shift')&&dash&&this.time>=this.dashReady){
      this.dashUntil=this.time+.16;this.dashReady=this.time+dashCooldownAt(dash)
    }
    if(code==='KeyE'&&slow){
      if(this.time<this.slowReady){say('子弹时间冷却中 · '+Math.ceil(this.slowReady-this.time)+' 秒');return}
      const baseSlow=clockDurationAt(slow)
      this.slowUntil=this.time+baseSlow;this.slowReady=this.time+22
      this.audio.shift()
    }
  }
  private move(dt:number){
    const p=this.player,k=this.controls.keys
    const wasGround=p.ground,beforeX=p.x,beforeZ=p.z
    if(k.has('ControlLeft')||k.has('ControlRight')||k.has('KeyC'))this.crouch=Math.min(1,this.crouch+dt/.13)
    else if(this.space.clear(p.x,p.y,p.z,.365,1.87))this.crouch=Math.max(0,this.crouch-dt/.16)
    const dash=this.time<this.dashUntil,run=k.has('ShiftLeft')||k.has('ShiftRight')
    this.f=Number(k.has('KeyW')||k.has('ArrowUp'))-Number(k.has('KeyS')||k.has('ArrowDown'))
    this.r=Number(k.has('KeyD')||k.has('ArrowRight'))-Number(k.has('KeyA')||k.has('ArrowLeft'))
    if(dash&&!this.f&&!this.r)this.f=1
    const speed=(dash?18:run?8.2:5.8)*strideAt(this.level('stride'))*(1-this.crouch*.34)*(this.op.run.has('stride')?1.22:1)
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw),d=speed*dt/(Math.hypot(this.f,this.r)||1)
    this.space.move(p,(-s*this.f+c*this.r)*d,(-c*this.f-s*this.r)*d,dt,18,.365,1.87-.79*this.crouch)
    if(!wasGround&&p.ground)this.audio.land()
    const moved=Math.hypot(p.x-beforeX,p.z-beforeZ)
    if(p.ground&&moved>.001&&Math.hypot(this.f,this.r)>0){
      this.stepDistance+=moved
      const stride=this.crouch>.55?2.35:run?3.05:2.85
      if(this.stepDistance>=stride){this.stepDistance-=stride;this.audio.step(this.crouch>.55)}
    }else if(!p.ground||moved<=.001)this.stepDistance=0
    this.wasGround=p.ground
  }
  private updateCamera(dt:number){
    const {camera,player:p,profile,controls}=this
    const g=guns[this.gun],level=this.level('lock'),head=this.level('head')
    this.recoilPitch*=Math.exp(-dt*11);this.recoilYaw*=Math.exp(-dt*14)
    this.weaponKick=Math.max(0,this.weaponKick-dt*(this.focusPulse>0?2.4:7));this.shake=Math.max(0,this.shake-dt*5)
    this.ads=T.MathUtils.damp(this.ads,controls.right?1:0,18,dt)
    const fov=profile.opts.fov*(1-(1-g.zoom)*this.ads)
    if(Math.abs(fov-camera.fov)>.001){camera.fov=fov;camera.updateProjectionMatrix()}
    const trauma=this.juice&&profile.opts.motion?this.shake*this.shake*profile.opts.shake:0
    camera.position.set(p.x,p.y+1.55-.47*this.crouch+Math.sin(this.time*97)*.004*trauma,p.z)
    const tracking=!this.throwing&&!this.swing&&level>0&&(controls.right||this.level('trigger')>=4)
    if(tracking){
      axis.set(0,0,-1).applyEuler(new T.Euler(this.pitch,this.yaw,0,'YXZ'))
      const target=acquire(this.enemies,camera.position,axis,g.range,this.space,level,false,this.level('breach'))
      if(target!==this.lockTarget){
        this.lockTarget=target
        this.lockHead=!!head&&Math.random()<head/5
      }
      if(target){
        aimPoint(target,this.lockHead,assist)
        const max=turnSpeedAt(level)*d2r*dt
        const y=turn(this.yaw,yawTo(camera.position,assist)),x=pitchTo(camera.position,assist)-this.pitch
        const step=Math.min(1,max/(Math.hypot(y,x)||.001))
        this.yaw=wrapAngle(this.yaw+y*step);this.pitch=clamp(this.pitch+x*step,-maxPitch,maxPitch)
      }
    }else this.lockTarget=undefined
    camera.rotation.set(this.pitch+this.recoilPitch+Math.sin(this.time*97)*.004*trauma,
      this.yaw+this.recoilYaw+Math.sin(this.time*79)*.006*trauma,0,'YXZ')
    camera.updateMatrixWorld()
  }
  private updateView(dt:number){
    const {time:t,profile:p}=this
    const reloading=this.reloadEnd>0
    const progress=reloading?clamp((t-this.reloadStart)/(this.reloadEnd-this.reloadStart),0,1):0
    const motion=p.opts.motion?1:0
    this.weapon.update({dt,time:t,move:motion*Math.min(1,Math.hypot(this.f,this.r)),phase:t*5,ads:this.ads,kick:this.weaponKick,
      reload:progress,swap:clamp((this.swapUntil-t)/.27,0,1)**2,swayX:this.r*motion,swayY:this.f*motion,air:this.player.ground?0:motion,serial:this.serial,cycle:this.weaponKick,roll:this.recoilYaw*.35})
    if(this.inspectUntil>t){
      const n=1-(this.inspectUntil-t)/1.3,u=Math.sin(Math.PI*n)**2,root=this.weapon.root
      root.position.x-=u*.098;root.position.y+=u*.062;root.position.z-=u*.061
      root.rotation.y+=u*(.82+.15*Math.sin(n*5));root.rotation.z+=u*.48;root.rotation.x+=u*.14
    }
    this.weapon.root.visible=this.hp>0&&!this.interval
    if(this.blade&&this.bladePose){
      const amount=this.blade.update(this.bladePose)
      this.weapon.root.position.y-=amount*.52;this.weapon.root.rotation.x-=amount*.6
      if(amount>.8)this.weapon.root.visible=false
    }
    if(this.throwing)this.gadgets.predict(this.camera.position,this.camera.getWorldDirection(axis),t,this.gear)
    const leader=this.enemies[5]
    this.front.refresh(this.op,this.gear,t,this.deviceReady,this.throwing,leader,this.boss,this.enemyTime,this.player)
    this.status.refresh(this.time,this.respawnAt,this.immunity,this.interval,this.controls.keys.has('Tab'),this.enemyTime,this.enemies)
    this.supplies?.update(t,this.player,this.juice&&p.opts.motion)
    this.status.overdrive(t,this.boostUntil)
    this.status.route(this.inBreak?'':this.swing?'':this.routes.hint(this.player,t)||
      (this.enemies.some(e=>e.alive&&flatDist(e.body,this.player)<2.35&&
        Math.abs(relativeBearing(e.body,this.player,this.yaw))<.7&&
        Math.abs(e.body.y-this.player.y)<1.3&&!this.space.occluded(this.camera.position,above(e.body,1.15)))?'V　轻击　/　长按重击':''))
    if(this.beacon?.root.visible){
      this.beacon.update(t,!!this.op.writer,this.op.contested,this.juice&&p.opts.motion)
      this.status.point(this.camera,this.site,this.yaw,this.op.run.locked?'破盾点':'')
    }
    this.hud.spread(this.gun==='pistol'?0:guns[this.gun].spread*(1-this.level('stable')*.25)*(1-this.ads*.65)*(this.weaponKick+.28),this.camera.fov)
    const label=reloading?'装填 '+Math.round(progress*100)+'%':this.level('clip')>=4?'∞':this.ammo+' / '+this.capacity()
    this.hud.update(t,this.hp,label,this.controls.right,this.juice&&p.opts.flash,this.yaw)
    this.hud.tactical(t,this.level('dash'),this.level('clock'),this.dashReady,this.dashUntil,this.slowReady,this.slowUntil,this.juice)
    this.hud.scan(this.camera,this.enemies,this.level('scan'),this.yaw,this.op.writer)
    this.world.weather(t,p.opts.weather&&this.juice)
  }
  private reload(){
    if(this.swing||this.reloadEnd||this.ammo>=this.capacity()||this.level('clip')>=4)return
    this.inspectUntil=0;this.reloadStart=this.time;this.burst=0
    this.reloadEnd=this.time+loadTime(this.gun,this.level('fast'))*(this.op.run.has('rapid')?.65:1)
    this.fireAt=this.reloadEnd
    this.audio.reloadStart()
  }
  private autoFire(){
    const level=this.level('trigger')
    if(!level||(!this.controls.right&&level<3)||this.reloadEnd)return false
    const g=guns[this.gun]
    const hit=trace(this.enemies,this.camera.position,this.camera.getWorldDirection(axis),g.range,this.space,0,this.level('breach'))[0]
    if(hit?.target!==this.trigger){this.trigger=hit?.target;this.triggerAt=this.time+delayAt(level)}
    return !!hit&&this.time>=this.triggerAt
  }
  pressFire(){
    // A tap belongs to the last presented pose, before the next movement / AI tick.
    // Held and automatic fire are handled once per simulation step below.
    if(this.hp>0&&!this.inBreak&&!this.finished)this.shoot()
  }
  private drawBlade(){
    if(this.swing||this.time<this.bladeReady||this.time<this.swapUntil)return
    if(!this.blade){
      this.blade=createBlade(skins[this.profile.ops.paint]?.accent??colors[this.profile.accent].value)
      this.camera.add(this.blade.root)
    }
    this.swing=new Slash(this.time);this.bladeReady=this.time+.43
    if(this.reloadEnd){this.reloadEnd=0;this.fireAt=this.time}
    this.burst=this.inspectUntil=this.immunity=0;this.controls.right=false
    this.trigger=this.lockTarget=undefined
  }
  private slash(){
    const p=this.bladePose=this.swing!.step(this.time,this.controls.keys.has('KeyV'))
    if(p.done){
      this.swing=this.bladePose=undefined;this.blade!.root.visible=false;return
    }
    if(!p.strike)return
    this.bladeReady=this.time+(p.heavy?.365:.24)
    const hit=bladeContact(this.enemies,this.camera.position,this.camera.getWorldDirection(axis),this.space,p.heavy)
    this.audio.blade(!!hit,p.heavy)
    if(!hit){this.hud.miss();return}
    const tag=hit.back?'背刺':p.heavy?'重击':'轻击'
    const shot:Attack={gun:this.gun,direct:false,blade:tag,ads:false,aimSeconds:0,air:false,last:false,distance:hit.distance,flick:0,through:false,collateral:false}
    this.damage(hit.actor,hit.amount,false,shot)
    this.hud.hit(this.time,false,hit.amount,false)
    if(this.training)this.op.totalDamage+=hit.amount
    this.status.notice(tag+'　'+hit.amount,this.time,.68)
    if(this.juice&&this.profile.opts.motion)this.shake+=p.heavy?.2:.1
  }
  private shoot(){
    const {time:t,profile:p,camera}=this,id=this.gun,g=guns[id]
    if(this.swing||this.throwing||t<this.fireAt||this.reloadEnd||this.op.run.complete)return
    if(!this.ammo){if(p.opts.autoReload)this.reload();else if(t>=this.emptyWarn){this.emptyWarn=t+2;this.status.notice('弹匣已空　·　按 R 装填',t,1.8)}return}
    this.inspectUntil=this.immunity=0
    this.op.shots++
    const flick=Math.abs(this.gesture.reduce((a,b)=>a+(t-b.at<=.2?b.angle:0),0))
    const spin=Math.abs(this.gesture.reduce((a,b)=>a+b.angle,0))>=330*d2r
    const consecutive=t-this.lastHeld<.26
    this.lastHeld=t
    this.fireWarmup=consecutive?Math.min(1,this.fireWarmup+.06):0
    const rpm=g.rpm*rateScaleAt(this.level('rate'))*(this.op.run.has('rapid')?1.26:1)*(id==='lmg'?1+.3*this.fireWarmup:1)*(t<this.boostUntil?1.25:1)
    this.fireAt=t+60/rpm
    if(g.burst){
      if(!this.burst)this.burst=g.burst
      if(!--this.burst)this.fireAt+=.19/rateScaleAt(this.level('rate'))
    }
    this.savedTenths+=savedRoundsAt(this.level('clip'))
    if(this.savedTenths>=10)this.savedTenths-=10
    else this.ammo--
    this.audio.playerShot(id)
    const stable=1-this.level('stable')*.25,breach=this.level('breach'),magnet=this.level('magnet')
    const damage=g.damage*damageScaleAt(this.level('power'))*(this.op.run.has('charge')?1.35:1)
    // Read the centre of the current view before adding recoil for the next frame.
    // The starting pistol is precise. Other weapons retain their advertised firing patterns.
    camera.getWorldDirection(axis)
    right.set(1,0,0).applyQuaternion(camera.quaternion)
    up.set(0,1,0).applyQuaternion(camera.quaternion)
    // Splash damage reuses vec, so retain an independent origin for every pellet.
    const muzzle=this.juice?this.weapon.muzzle.getWorldPosition(new T.Vector3()):null
    if(muzzle)this.trailTimed(muzzle,muzzle.clone().addScaledVector(axis,.34),0xffd56a,.045)
    const spread=g.pellets?g.spread:id==='pistol'||(id==='rail'&&this.controls.right)?0:
      g.spread*stable*(1-.65*this.ads)*(consecutive?1:.35)
    let impact:Impact<Enemy>|undefined,total=0,directKills=0
    for(let i=0;i<(g.pellets??1);i++){
      const dir=axis.clone()
      if(spread){
        const a=i*2.39996+this.serial*1.3,r=g.pellets?spread*Math.sqrt(i/(g.pellets-1)):spread*Math.sqrt(Math.random())
        dir.addScaledVector(right,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r).normalize()
      }
      const hits=trace(this.enemies,camera.position,dir,g.range,this.space,magnet,breach)
      for(const h of hits){
        if(!h.target.alive)continue
        const amount=damage*(h.head?(this.op.run.has('pierce')?3.5:2):1)
        const shot:Attack={gun:id,direct:true,air:!this.player.ground,ads:this.controls.right,aimSeconds:t-this.aimStart,
          last:!this.ammo&&this.level('clip')<4,flick,spin,distance:h.distance,through:!!breach&&this.space.occluded(camera.position,h.point),collateral:id==='rail'&&directKills>0}
        this.damage(h.target,amount,h.head,shot)
        if(!h.target.alive)directKills++
        total+=amount
        if(!impact||h.head)impact=h
        if(this.level('chain'))this.chain(h.target,amount)
        if(id!=='rail')break
      }
      if(g.radius||muzzle){
        const hit=hits[0]
        const point=hit?.point??camera.position.clone().addScaledVector(dir,Math.max(0,this.space.ray(camera.position,dir,g.range)-.01))
        if(g.radius)this.splash(point,g.radius,damage,hit?.target,true)
        if(muzzle){
          const rail=id==='rail'
          this.trailTimed(muzzle,point,hit?.head?0xffd36e:rail?0x72faff:0xffedb4,(rail||hit?.head) ? .08 : .055)
          this.spark(point,hit?.head?0xffd46a:0xff8b56)
        }
      }
    }
    this.serial++
    this.weaponKick=Math.min(1,this.weaponKick+.72)
    this.recoilPitch+=g.kick*stable*(this.controls.right?.54:.82)
    this.recoilYaw+=(Math.random()-.5)*g.kick*stable*.3
    if(impact){
      this.op.hits++;this.op.totalDamage+=Math.round(total)
      this.hud.hit(t,impact.head,total,impact.assisted)
      this.audio.hitMarker(impact.head)
      if(this.juice&&p.opts.motion)this.focusPulse=Math.max(this.focusPulse,impact.head?.043:.023)
    }else this.hud.miss()
    if(this.promote){
      this.promote=false
      if(this.op.run.promote(id,this.op.elapsed)){
        this.hp=Math.min(100,this.hp+20);this.audio.promotion()
        if(this.op.run.complete){this.finish();return}
        this.syncEquipment()
        this.status.notice(guns[this.gun].name+'　·　'+relayHint(this.gun),t,2.15)
      }else{
        this.status.notice('本段 '+this.op.run.legKills+' / 3　·　再击杀 '+(3-this.op.run.legKills)+' 人',t,.82)
        if(!this.ammo&&p.opts.autoReload)this.reload()
      }
    }else if(!this.ammo&&p.opts.autoReload)this.reload()
  }
  private chain(first:Enemy,damage:number){
    const lv=this.level('chain'),visited=new Set([first])
    let from=first
    for(let i=0;i<chainTargetsAt(lv);i++){
      let nearest:Enemy|undefined,best=12
      for(const e of this.enemies){
        if(!e.alive||visited.has(e))continue
        const d=distance(e.body,from.body)
        if(d<best){nearest=e;best=d}
      }
      if(!nearest)break
      visited.add(nearest)
      this.trail(aimPoint(from,false),aimPoint(nearest,false),0x68faff)
      damage*=chainDamageAt(lv)
      this.damage(nearest,damage,false);from=nearest
    }
  }
  private splash(point:T.Vector3,radius:number,damage:number,direct?:Enemy,projectile=false){
    for(const e of this.enemies){
      if(!e.alive||e===direct)continue
      const d=aimPoint(e,false,vec).distanceTo(point)
      if(d<radius){
        this.damage(e,damage*(1-d/radius),false)
        if(!e.alive&&projectile&&this.op.mode==='relay')this.promote=true
      }
    }
  }
  private down(e:Enemy){
    e.alive=false;e.down=this.enemyTime
    const delay=this.training?.92:this.op.mode==='guard'||this.op.mode==='siege'?Infinity:this.op.mode==='duel'?1.15:this.op.mode==='clash'?2:1.5
    e.respawn=this.enemyTime+delay;e.marker.visible=false
    this.clearLaser(e)
    if(this.lockTarget===e)this.lockTarget=undefined
    if(this.trigger===e)this.trigger=undefined
    if(this.op.writer===e.id){this.op.writer=0;this.op.writing=0;this.op.contested=false;this.status.notice('写入已打断',this.time)}
  }
  private damage(e:Enemy,value:number,head:boolean,shot?:Attack){
    if(!e.alive)return
    if(e.id===6&&this.op.run.finalWave){
      const run=this.op.run
      if(run.locked)return
      const floor=run.shieldFloor(e.maxHp!)
      if(floor>0&&e.hp-value<=floor){
        e.hp=floor;this.engageShield();return
      }
    }
    e.hp-=value;e.hit=1;e.flash=1;e.headHit=head
    e.kick.subVectors(e.root.position,this.camera.position).setY(0).normalize().multiplyScalar(.16)
    if(e.hp>0){
      if(!this.training&&this.op.mode==='clash'&&e.target!==0&&this.time>=this.immunity&&Math.random()<.68){
        this.changeTarget(e,0);e.think=this.enemyTime+.85
      }
      return
    }
    this.down(e);this.hud.kill(head)
    const p=this.profile,op=this.op
    const rawAward=cashFor(e.kind,head,op.streak,this.level('profit'),this.level('combo'),qualityGainAt(e.quality),this.level('bounty'))
    op.frag(0,e.id,head)
    this.audio.kill(head);this.audio.streak(op.streak)
    if(this.training){
      this.hud.tally(op.streak,0)
      this.status.notice('靶标 '+String(e.id).padStart(2,'0')+'　'+(head?'爆头':'击破'),this.time)
      return
    }
    if(op.mode==='relay'&&shot?.direct)this.promote=true
    if(op.mode==='siege'&&op.run.finalWave&&e.id===6)op.run.bossDown=true
    if(op.run.has('echo')&&this.hp>0&&!this.respawnAt){
      this.ammo=this.capacity()
      if(this.reloadEnd){this.reloadEnd=0;this.fireAt=this.time}
    }
    const pay=op.payout(rawAward,e.id,head,shot)
    const {award,unlocked,kills}=creditKill(p,pay.award,head,op.streak,!!shot?.blade,shot?.device?'device':this.gun)
    pier?.progress(head?'head':'kill')
    if(this.hp>0&&!this.respawnAt)this.hp=Math.min(100,this.hp+vampAt(this.level('vamp'))+(op.run.has('pulse')?17:0))
    if(this.level('clock')>=2)this.slowReady-=2
    if(this.level('clock')>=3&&this.slowUntil>this.time)this.slowUntil++
    this.hud.tally(op.streak,p.money,this.level('combo'))
    if(op.mode==='clash')this.status.feed(0,e.id,head,this.time)
    const label=op.mode==='siege'&&op.run.finalWave&&e.id===6?'破潮者':(op.mode==='clash'?aliases[e.id]+' · ':'')+troops[e.kind].name
    this.status.reward(label,award,e.quality,pay.tags,this.time,op.drops>this.lastDrop)
    this.status.respond(e.id,pay.tags,this.time)
    this.lastDrop=op.drops
    this.save()
    if(unlocked.length){
      const ribbon=$('finish-earned')
      ribbon.textContent='解锁涂装　'+unlocked.map(c=>c.name).join(' / ')+(kills===36?'　·　全额赏金':'　·　B 装备')
      ribbon.style.setProperty('--accent','#'+unlocked[0].value.toString(16).padStart(6,'0'))
      ribbon.classList.add('show')
      clearTimeout(this.ribbonTimeout)
      this.ribbonTimeout=window.setTimeout(()=>ribbon.classList.remove('show'),3300)
    }
    const blast=this.level('blast')
    if(blast)this.splash(aimPoint(e,false),blastRadiusAt(blast),blastDamageAt(blast))
  }
  private ribbonTimeout=0
  private trail(from:T.Vector3,to:T.Vector3,color:number){
    if(!this.juice)return
    this.trailTimed(from,to,color,tracerLife)
  }
  private trailTimed(from:T.Vector3,to:T.Vector3,color:number,life:number){
    const line=new T.Line(new T.BufferGeometry().setFromPoints([from,to]),new T.LineBasicMaterial({color,transparent:true,opacity:.85}))
    this.scene.add(line)
    this.tracers.push({line,until:this.time+life})
  }
  private spark(point:T.Vector3,color:number){
    const basis=right.clone().multiplyScalar(.07),vertical=up.clone().multiplyScalar(.07)
    this.trailTimed(point.clone().sub(basis),point.clone().add(basis),color,.08)
    this.trailTimed(point.clone().sub(vertical),point.clone().add(vertical),color,.08)
    this.trailTimed(point,point.clone().addScaledVector(axis,.12),0xffffff,.06)
  }
  private clearLaser(e:Enemy){
    if(!e.laser)return
    e.laser.removeFromParent();e.laser.geometry.dispose();e.laser.material.dispose();e.laser=undefined
  }
  private laser(e:Enemy,blocked:boolean){
    if(e.kind!=='sniper'||!e.alive||!e.aimAt||blocked){this.clearLaser(e);return}
    const muzzle=e.model.muzzle.getWorldPosition(vec)
    // Keep the telegraph just off centre so it reads as a line entering the view.
    const dir=this.camera.getWorldDirection(axis)
    right.set(1,0,0).applyQuaternion(this.camera.quaternion)
    const to=new T.Vector3().copy(e.aimSpot??this.camera.position).addScaledVector(dir,2.5).addScaledVector(right,.22)
    if(!e.laser){
      const material=new T.LineBasicMaterial({color:0xff3348,transparent:true,opacity:.55,depthTest:false})
      e.laser=new T.Line(new T.BufferGeometry(),material);e.laser.renderOrder=30;this.scene.add(e.laser)
    }
    e.laser.geometry.setFromPoints([muzzle,to])
    const wind=Math.max(.05,troops[e.kind].windup*(1+e.quality*.08))
    const p=clamp(1-(e.aimAt-this.enemyTime)/wind,0,1)
    e.laser.material.opacity=.34+p*.62
  }
  private expireTracers(all=false){
    for(let i=this.tracers.length-1;i>=0;i--){
      const {line,until}=this.tracers[i]
      if(!all&&until>this.time)continue
      line.removeFromParent();line.geometry.dispose();line.material.dispose()
      this.tracers.splice(i,1)
    }
  }
  private shotBy(e:Enemy,accurate=true){
    const o=aimPoint(e,false),to=this.camera.position
    if(this.space.occluded(o,to))return
    this.audio.enemyShot(e.kind,1,this.pan(e.body))
    const spot=e.aimSpot??to
    // Cover always breaks the wind-up. A lateral step during a sniper's
    // final lock also beats the shot, even if the accuracy roll succeeded.
    const moved=distance(spot,to)>.84
    if(!accurate||moved||this.time<this.immunity||this.hp<=0){
      if(this.juice){
        const miss=new T.Vector3().copy(spot)
        if(!moved){
          const s=(e.id%2?1:-1)*.82
          miss.x+=Math.cos(this.yaw)*s;miss.z-=Math.sin(this.yaw)*s;miss.y+=.16
        }
        this.trail(e.model.muzzle.getWorldPosition(vec),miss,0xffbd88)
      }
      return
    }
    const damage=troops[e.kind].damage*(1+e.quality*.12)*(1-this.level('armor')*.1)
    this.trail(e.model.muzzle.getWorldPosition(vec),to,e.color)
    this.wound(e,damage,o)
  }
  private wound(e:Enemy,amount:number,origin:Vec){
    if(this.hp<=0||this.time<this.immunity)return
    this.hp=Math.max(0,this.hp-Math.max(1,amount*(this.op.run.has('shell')?.7:1)))
    this.op.damaged=true
    this.shake=Math.min(1,this.shake+.21)
    this.hud.hurt(this.time)
    this.audio.hurt()
    this.hud.damageDirection(this.time,origin,this.camera,this.yaw,this.juice)
    if(!this.hp&&this.op.run.has('rescue')&&!this.op.run.rescued){
      this.op.run.rescued=true;this.hp=60;this.immunity=this.time+2
      this.audio.promotion();this.status.notice('应急电源已消耗　·　恢复 60 HP',this.time,2)
      return
    }
    if(this.hp<=0){
      this.history.deaths++
      this.op.frag(e.id,0)
      this.clear();this.save()
      if(this.op.returns){
        this.respawnAt=this.time+(this.op.mode==='duel'?1.65:2.3)
        this.status.feed(e.id,0,false,this.time)
        this.hud.tally(0,this.profile.money,this.level('combo'))
        this.weapon.root.visible=false
      }
    }
  }
  private pose(e:Enemy,dt:number,moving:boolean){
    const death=e.alive?0:clamp((this.enemyTime-e.down)/.44,0,1)
    e.root.visible=e.alive||this.enemyTime-e.down<.82
    e.model.update({dt,time:this.enemyTime,move:moving?1:0,phase:this.enemyTime*5.2+e.id*.71,pitch:e.pitch,kick:e.fireKick,hit:e.hit,
      flash:this.juice&&this.profile.opts.flash?e.flash:0,headHit:e.headHit,death,qualityColor:e.color,qualityGlow:.18+e.quality*.07})
  }
  private changeTarget(e:Enemy,id:number){
    if(e.target===id)return
    e.target=id;e.aimAt=0;e.laserLock=false;e.waypoint=undefined;e.routeAt=0
    this.clearLaser(e)
  }
  private selectTarget(e:Enemy){
    if(this.op.mode!=='clash')return
    const t=this.enemyTime
    const current=e.target?this.enemies[e.target-1]?.alive:this.hp>0&&this.time>=this.immunity
    if(current&&t<e.think)return
    let best=Infinity,id=-1
    const eye=above(e.body,1.27)
    const evaluate=(candidate:number,body:Vec)=>{
      const d=distance(e.body,body)
      const hidden=this.space.occluded(eye,above(body,1.22))
      const weight=d+(hidden?14:0)-(e.target===candidate?3.5:0)
      if(weight<best){best=weight;id=candidate}
    }
    if(this.hp>0&&this.time>=this.immunity)evaluate(0,this.player)
    for(const bot of this.enemies)if(bot!==e&&bot.alive&&t-bot.born>.5)evaluate(bot.id,bot.body)
    this.changeTarget(e,id)
    e.think=t+.32+e.id*.015
  }
  private botShot(e:Enemy,other:Enemy,accurate:boolean){
    if(!other.alive)return
    const from=aimPoint(e,false),to=aimPoint(other,false)
    if(this.space.occluded(from,to))return
    if(flatDist(e.body,this.player)<18)this.audio.enemyShot(e.kind,.44,this.pan(e.body))
    const head=accurate&&Math.random()<.14
    if(!accurate){to.x+=(e.burstSide||1)*.76;to.y+=.38}
    else if(head)aimPoint(other,true,to)
    this.trail(e.model.muzzle.getWorldPosition(vec),to,0xffc493)
    if(!accurate)return
    other.hp-=troops[e.kind].damage*(head?2:1)*(1+e.quality*.12)*1.45
    other.hit=.65;other.flash=.58;other.headHit=head
    if(other.hp<=0){
      this.down(other)
      this.op.frag(e.id,other.id,head)
      this.status.feed(e.id,other.id,head,this.time)
    }
  }
  private advance(e:Enemy,to:Vec,speed:number,dt:number){
    const a=e.body,t=this.enemyTime
    if(t>=e.routeAt||!e.waypoint){
      // At a tight corner the nearest nav node can be our current position.
      // Select a useful leg rather than steering back onto that same node.
      e.waypoint=this.nav.canWalk(a,to)?to:this.nav.route(a,to).find(point=>flatDist(a,point)>.105)
      e.routeAt=t+.28+(e.id%3)*.041
    }
    const wp=e.waypoint
    if(!wp){this.space.move(a,0,0,dt,18);return false}
    const x=wp.x-a.x,z=wp.z-a.z,n=Math.hypot(x,z)
    if(n<.022){e.waypoint=undefined;this.space.move(a,0,0,dt,18);return false}
    const step=Math.min(n,speed*dt)/n,ax=a.x,az=a.z
    this.space.move(a,x*step,z*step,dt,18)
    return Math.hypot(a.x-ax,a.z-az)>.001
  }
  private strafe(e:Enemy,target:Vec,speed:number,dt:number){
    const a=e.body,t=this.enemyTime
    if(t>=e.turnUntil){e.burstSide*=-1;e.turnUntil=t+.62+Math.random()*.87}
    const angle=yawTo(a,target),mag=e.burstSide*dt*speed
    const dx=Math.cos(angle)*mag,dz=-Math.sin(angle)*mag
    if(!this.nav.canWalk(a,{x:a.x+dx*4,y:a.y,z:a.z+dz*4})){
      e.burstSide*=-1;e.turnUntil=t+.48;return false
    }
    this.space.move(a,dx,dz,dt,18)
    return true
  }
  private spaceOut(e:Enemy,dt:number){
    const p=e.body
    if(!p.ground||e.id===this.op.writer)return
    let x=0,z=0
    for(const other of this.enemies){
      if(other===e||!other.alive||Math.abs(other.body.y-p.y)>.84)continue
      const dx=p.x-other.body.x,dz=p.z-other.body.z,sq=dx*dx+dz*dz
      if(sq>.84*.84)continue
      if(sq<.0001){x+=e.id>other.id?1:-1;continue}
      const distance=Math.sqrt(sq),weight=(.84-distance)/distance
      x+=dx*weight;z+=dz*weight
    }
    if(!x&&!z)return
    const factor=Math.min(.45,dt*9,dt*2.25/Math.hypot(x,z))
    const aim={x:p.x+x*factor,y:p.y,z:p.z+z*factor}
    if(this.nav.canWalk(p,aim))this.space.move(p,x*factor,z*factor,0,18)
  }
  private ai(dt:number){
    const p=this.player,t=this.enemyTime,op=this.op,guard=op.mode==='guard',clash=op.mode==='clash'
    const pressure=op.mode==='relay'?.85:op.mode==='siege'?.78+.048*op.run.cleared:guard?1+(op.round-1)*.115:op.mode==='duel'?(this.enemies[0].kind==='scout'?1.26:1.1):1
    for(const e of this.enemies){
      e.hit=Math.max(0,e.hit-dt*8);e.flash=Math.max(0,e.flash-dt*6)
      e.fireKick=Math.max(0,e.fireKick-dt*6.3)
      e.kick.multiplyScalar(Math.exp(-dt*16))
      if(!e.alive){
        if(t>=e.respawn)this.spawn(e,this.training?e.id-1:Math.floor(Math.random()*this.map.b.length))
        else this.pose(e,dt,false)
        continue
      }
      if(this.training){
        const rail=e.id>=4&&e.id<=6
        if(rail)e.body.x=e.origin.x+Math.sin(t*(e.id===6?1.26:1.04)+e.id*2.21)*(e.id===6?3.15:1.86)
        e.root.position.copy(e.body).add(e.kick)
        e.root.rotation.y=yawTo(e.body,p);this.pose(e,dt,rail);continue
      }
      if(e.stunned>t){
        e.aimAt=0;e.laserLock=false;this.clearLaser(e);this.pose(e,dt,false)
        e.marker.material.color.setHex(0x4defff);e.marker.scale.setScalar(1.7+.4*Math.sin(t*16))
        continue
      }else if(e.stunned){
        e.stunned=0;e.marker.material.color.setHex(e.color);e.marker.scale.setScalar(1+e.quality*.14)
      }
      this.selectTarget(e)
      const foe=e.target>0?this.enemies[e.target-1]:undefined
      const vacant=e.target<0||(!foe&&this.hp<=0)
      if(vacant){e.aimAt=0;this.clearLaser(e);this.pose(e,dt,false);continue}
      const target=foe?.body??p,eye=foe?above(target,1.24):this.camera.position
      const d=flatDist(e.body,target),troop=troops[e.kind]
      const blocked=this.space.occluded(above(e.body,1.26),eye)
      const speed=troop.speed*this.difficulty*(1+e.quality*.05)*pressure
      const range=troop.range*(clash?1.24:guard?1.06:1)
      const preferred=e.kind==='sniper'?15:e.kind==='scout'?3.6:6.8
      const siteDist=flatDist(e.body,this.site)
      const inSite=guard&&this.inSite(e.body)
      let moving=false
      // Front runners commit to the point. The two covering units can fire
      // from outside, then take over if the breach team falls.
      const pushing=guard&&(e.id<=3||op.remaining<27||!this.enemies.slice(0,3).some(a=>a.alive))
      const recover=clash&&this.supplies&&e.hp<(e.maxHp??100)*.42?this.supplies.refuge(e.body,this.time):undefined
      if(recover){
        moving=this.advance(e,recover,speed*1.06,dt)
      }else if(guard&&pushing&&!inSite){
        moving=this.advance(e,this.site,speed*(e.id===2?.81:.86),dt)
      }else if(guard&&inSite){
        if(op.writer!==e.id&&siteDist>1.28)moving=this.advance(e,this.site,speed*.42,dt)
        else this.space.move(e.body,0,0,dt,18)
      }else if(d>preferred||blocked){
        moving=this.advance(e,guard&&blocked?this.site:target,speed,dt)
      }else if(e.kind!=='sniper'&&t-e.born>1.28){
        moving=this.strafe(e,target,speed*(clash?.46:.34),dt)
      }else this.space.move(e.body,0,0,dt,18)
      if(this.enemies.length>1)this.spaceOut(e,dt)
      e.root.position.copy(e.body).add(e.kick)
      if(clash&&this.supplies){
        const gift=this.supplies.take(e.body,this.time,e.hp,e.maxHp!,e.boostUntil!)
        if(gift){e.hp=gift.hp;e.boostUntil=gift.boost;e.routeAt=0}
      }
      const facing=yawTo(e.body,target),diff=turn(e.root.rotation.y,facing)
      e.root.rotation.y+=clamp(diff,-dt*5.9,dt*5.9)
      e.pitch=clamp(pitchTo(above(e.body,1.3),eye),-.65,.65)
      e.marker.position.y=2.12+Math.sin(t*3+e.body.x)*.035
      this.pose(e,dt,moving)
      const canFire=!blocked&&d<=range&&Math.abs(diff)<.46&&(foe||this.time>=this.immunity)&&(!guard||op.writer!==e.id)
      if(!canFire||t<e.nextShot){
        e.aimAt=0;e.laserLock=false;this.clearLaser(e);continue
      }
      if(!e.aimAt){
        e.aimAt=t+troop.windup*(1+e.quality*.08)/pressure
        e.aimSpot={x:eye.x,y:eye.y,z:eye.z}
      }
      if(e.aimSpot&&e.aimAt-t>(e.kind==='sniper'?.29:.065))Object.assign(e.aimSpot,{x:eye.x,y:eye.y,z:eye.z})
      if(!foe&&e.kind==='sniper'&&!e.laserLock){e.laserLock=true;this.audio.sniperLock()}
      if(!foe)this.laser(e,false)
      if(t>=e.aimAt){
        const accuracy=clamp(troop.aim*(.84+this.difficulty*.08+e.quality*.025)*clamp(1-d/range*.28,.62,1)*pressure*(guard?.81:1),.18,.97)
        e.nextShot=t+troop.interval*(1+Math.random()*.35)/pressure*(this.time<(e.boostUntil??0)?.8:1);e.aimAt=0;e.fireKick=1
        e.laserLock=false;this.clearLaser(e)
        if(foe)this.botShot(e,foe,Math.random()<accuracy)
        else this.shotBy(e,Math.random()<accuracy)
        if(!this.hp&&!op.returns)break
      }
    }
  }
  private inSite(v:Vec){
    return Math.abs(v.y-this.site.y)<1.24&&flatDist(v,this.site)<=siteRadius
  }
  private pan(pos:Vec){
    return Math.sin(relativeBearing(pos,this.player,this.yaw))
  }
  private prime(){
    if(this.gear<0){this.status.notice('投掷物未购买　·　返回大厅查看战术委托',this.time);return}
    if(this.swing||this.throwing||this.hp<=0||this.gadgets.airborne)return
    if(this.time<this.deviceReady){
      this.status.notice('投掷冷却　'+(this.deviceReady-this.time).toFixed(1)+' 秒',this.time,.75);return
    }
    this.throwing=true;this.controls.right=false;this.inspectUntil=this.burst=0
  }
  releaseThrow(){
    if(!this.throwing||this.inBreak||this.finished||this.hp<=0||this.gear<0)return
    this.throwing=false
    this.immunity=0
    this.gadgets.launch(this.camera.position,this.camera.getWorldDirection(axis),this.time,this.gear)
    this.deviceReady=this.time+(this.training?2.6:ordnance[this.gear].cooldown*weaponTech(this.profile.ops.field.rank).cooldown*(this.op.run.has('spark')?.5:1))
    this.fireAt=Math.max(this.fireAt,this.time+.18)
    this.audio.throwGrenade()
  }
  private tickGadget(){
    const tech=weaponTech(this.profile.ops.field.rank)
    const t=this.time,impact=this.gadgets.update(t,this.player,this.juice&&this.profile.opts.motion)
    if(impact){
      const {center,kind}=impact
      this.audio.blast(this.pan(center),Math.max(.28,1-flatDist(this.player,center)/42)*(kind===2?.4:1))
      if(kind!==2){
        let sum=0,n=0
        for(const e of this.enemies){
          if(!e.alive)continue
          const damage=pulseAt(this.space,center,e.body,kind)*tech.force*(this.op.run.has('spark')?1.5:1)
          if(!damage)continue
          if(tech.reward)this.op.tacticalUntil=this.op.elapsed+6
          if(kind===1){
            const chief=this.op.run.finalWave&&e.id===6
            e.stunned=this.enemyTime+(chief?1:3+tech.extraStun)
            if(chief)this.boss?.freeze(this.enemyTime,e.stunned)
            e.aimAt=0;e.laserLock=false;this.clearLaser(e)
          }
          this.damage(e,damage,false,{gun:this.gun,direct:false,device:true,ads:false,aimSeconds:0,air:false,last:false,distance:0,flick:0,through:false,collateral:false})
          sum+=damage;n++
        }
        if(n){
          this.hud.hit(t,false,sum,false);this.audio.hitMarker(false)
          this.status.notice((kind?'电磁压制':'破片命中')+'　× '+n,t,1.25)
        }
        if(this.juice&&this.profile.opts.motion)this.shake=Math.min(1,this.shake+Math.max(0,.45-distance(this.player,center)*.035))
      }else this.status.notice('进入绿色修复区　·　每秒恢复 12 HP',t,2.15)
    }
    const heal=this.gadgets.repair
    if(heal&&heal.next<=t){
      heal.next+=.5
      if(this.hp>0&&pulseAt(this.space,heal.center,this.player,2)){
        if(this.hp<100&&tech.reward)this.op.tacticalUntil=this.op.elapsed+6
        this.hp=Math.min(100,this.hp+tech.heal)
      }
    }
  }
  private waveStart(initial=false){
    const run=this.op.run,stage=run.cleared
    if(!initial){
      const hp=Math.min(100,this.hp+32)
      this.resetPlayer();this.hp=hp
    }
    this.immunity=this.time+1.5;this.gadgets.reset();this.deviceReady=0;this.expireTracers(true)
    this.op.resetLife()
    for(const e of this.enemies){
      e.alive=false;e.down=-10;e.respawn=Infinity;e.marker.visible=e.root.visible=false
      this.clearLaser(e)
    }
    // Changing the entry lane each wave makes holding one angle less reliable.
    const points=this.map.b.map(pt=>this.space.point(pt))
    for(const e of this.enemies){
      if(e.id>run.wave.count)continue
      const index=(e.id-1+stage*2)%points.length
      this.spawn(e,index)
      if(flatDist(e.body,this.player)<6.5){
        const origin=this.respawnPoint(e)
        Object.assign(e.body,origin);e.root.position.copy(origin);e.root.rotation.y=yawTo(e.body,this.player)
      }
      e.nextShot+=e.id*.14
    }
    if(initial)this.faceCenter()
    this.hud.tally(0,this.profile.money,this.level('combo'))
    if(run.finalWave)this.boss!.start(this.enemyTime)
    this.status.notice(run.finalWave?'首领「破潮者」　·　离开红圈避开轰击':'第 '+(stage+1)+' 波　·　'+run.wave.name+'　/　清除全部机兵',this.time,2.4)
  }
  private engageShield(){
    const r=this.op.run
    r.locked=true;r.capture=0
    const slots=this.map.sites.slice(0,3).map(p=>this.space.point(p))
    const score=(s:Vec)=>Math.abs(distance(s,this.player)-9)+(flatDist(s,this.player)<4.6?50:0)+(r.broken&&flatDist(s,this.site)<1?35:0)
    this.site=slots.sort((a,b)=>score(a)-score(b))[0]
    this.beacon!.root.visible=true;this.beacon!.place(this.site)
    this.audio.warning(true)
    this.status.notice('首领护盾已展开　·　前往蓝色信标',this.time,2)
  }
  private tickBoss(dt:number){
    if(!this.op.run.finalWave||!this.boss)return
    const e=this.enemies[5],p=this.player,r=this.op.run
    if(r.locked&&r.breakShield(this.inSite(p)&&p.ground,dt)){
      this.beacon!.root.visible=false
      $('site-pin').hidden=true
      this.audio.promotion()
      this.status.notice('护盾瓦解　·　现在攻击破潮者',this.time,1.4)
    }
    const action=this.boss.update(this.enemyTime,e.body,p,this.space.floor(p.x,p.z,p.y+.25),e.alive,e.hp<e.maxHp!*.5)
    if(!action)return
    if(action.warning){this.audio.warning(true);return}
    this.audio.blast(this.pan(action.point),.83)
    if(dangerAt(p,action.point,strikeRadius)){
      this.wound(e,38,action.point)
      this.status.notice('轰击命中　·　下次横移出圈',this.time,1.5)
    }else this.status.notice('已避开轰击',this.time,.84)
  }
  private resolveWave(){
    if(this.hp<=0){this.finish();return}
    if(this.enemies.some(e=>e.alive))return
    const run=this.op.run
    if(!run.finishWave(Math.random,this.gear>=0))return
    if(run.cleared===5){this.audio.promotion();this.finish();return}
    this.clear();this.audio.round(true)
    this.front.draft(this.op,this.hp)
    this.save()
  }
  private selectDraft(index:number){
    const pick=this.op.run.choose(index)
    if(!pick)return
    this.front.dismiss();this.audio.promotion();this.waveStart()
  }
  private resetPlayer(){
    this.clear();this.hp=100;this.immunity=this.time+1.35;this.respawnAt=0
    this.ammo=this.capacity();this.rounds={};this.boostUntil=0
    this.reloadEnd=this.fireAt=this.swapUntil=this.inspectUntil=this.slowUntil=this.dashUntil=0
    this.weaponKick=this.fireWarmup=this.recoilYaw=this.recoilPitch=this.ads=this.crouch=this.shake=this.f=this.r=this.focusPulse=0
    this.canJumpAgain=false;this.hud.miss()
    this.hud.tally(0,this.profile.money,this.level('combo'))
    this.updateCamera(0)
  }
  private resetRange(){
    this.resetPlayer();this.gadgets.reset();this.deviceReady=0
    const o=this.op
    o.resetLife();o.shots=o.hits=o.totalDamage=o.top=o.bestHeads=o.multi=o.elapsed=0
    for(const r of o.rows){r.kills=r.deaths=r.heads=0}
    Object.assign(this.player,this.space.point(this.map.a[0]),{ground:true,vy:0})
    this.yaw=this.pitch=this.immunity=this.enemyTime=0
    this.updateCamera(0)
    for(const e of this.enemies)this.spawn(e,e.id-1)
    this.status.notice('靶位与训练记录已重置',this.time)
  }
  private resolveGuard(dt:number){
    const o=this.op
    const inside=this.enemies.filter(e=>e.alive&&e.stunned<=this.enemyTime&&this.inSite(e.body)).map(e=>e.id)
    const active=this.enemies.filter(e=>e.alive).length
    const breach=o.occupy(inside,this.inSite(this.player)&&this.hp>0,dt)
    if(o.writer&&!o.contested&&this.time-this.lastAlert>.51){
      this.audio.warning(o.writing>2);this.lastAlert=this.time
    }
    if(this.hp>0&&active>0&&!breach&&o.remaining>0)return
    const win=this.hp>0&&!breach
    const reason=!this.hp?'守卫阵亡':breach?'信标被夺':!active?'进攻组全灭':'守至倒计时结束'
    const r=o.closeRound(win,reason)
    if(!r)return
    this.clear()
    this.status.roundEnd(r)
    this.audio.round(win)
    if(o.round===3){this.finish();return}
    this.interval=this.time+2.35
    this.save()
  }
  private nextRound(){
    if(!this.op.advanceRound())return
    this.interval=0;this.positionSite();this.placeDefender()
    this.gadgets.reset();this.deviceReady=0
    this.resetPlayer()
    this.expireTracers(true)
    for(const e of this.enemies){
      this.spawn(e,(e.id+this.op.round-2)%this.map.b.length)
      e.nextShot+=e.id*.13
    }
    this.status.notice('第 '+this.op.round+' 回合 · 保护 '+String.fromCharCode(64+this.op.round)+' 点',this.time)
  }
  private finish(){
    if(this.op.result)return
    const r=this.op.finish(this.map.name)
    if(r){this.clear();this.save()}
  }
  tick(dt:number,juice:boolean,sound=true){
    if(this.finished||this.op.run.offer.length)return
    this.juice=juice;this.audio.setEnabled(sound);this.time+=dt
    while(this.gesture.length&&this.time-this.gesture[0].at>1.5)this.gesture.shift()
    this.expireTracers()
    if(this.interval){
      if(this.time>=this.interval)this.nextRound()
      this.updateView(dt);return
    }
    const op=this.op
    if(op.spec.seconds)dt=Math.min(dt,op.remaining)
    op.step(dt)
    if(!this.training){
      this.uncredited+=dt
      if(this.uncredited>=1){this.history.seconds++;this.uncredited--}
    }
    if(this.respawnAt&&this.time>=this.respawnAt){
      Object.assign(this.player,this.respawnPoint(),{ground:true,vy:0})
      if(op.mode==='duel'&&this.enemies[0].alive){this.yaw=yawTo(this.player,this.enemies[0].body);this.pitch=-.02}
      else this.faceCenter()
      this.resetPlayer()
    }
    if(!this.respawnAt){
      if(this.reloadEnd&&this.time>=this.reloadEnd){this.reloadEnd=0;this.ammo=this.capacity();this.audio.reloadEnd()}
      this.move(dt);this.updateCamera(dt)
      const gift=this.supplies?.take(this.player,this.time,this.hp,100,this.boostUntil)
      if(gift){
        this.status.notice(gift.heal?'修复　+'+(gift.hp-this.hp)+' HP':'超频　·　射速提升 25%',this.time,1.4)
        this.boostUntil=gift.boost;this.hp=gift.hp;this.audio.shift()
      }
    }
    const step=this.time<this.slowUntil?dt*.3:dt
    this.enemyTime+=step
    this.tickGadget()
    this.ai(step)
    if(this.boss&&this.hp>0)this.tickBoss(dt)
    if(!this.respawnAt&&this.hp>0&&this.swing)this.slash()
    else if(!this.respawnAt&&this.hp>0&&(this.controls.left||this.controls.keys.has('Enter')||this.burst||this.autoFire()))this.shoot()
    if(op.mode==='guard')this.resolveGuard(step)
    else if(op.mode==='siege')this.resolveWave()
    else if((op.returns&&op.remaining<=1e-6)||(op.mode==='endless'&&this.hp<=0))this.finish()
    const second=Math.ceil(op.remaining)
    if(!this.finished&&second>0&&second<=5&&second!==this.lastTick&&!op.writer)this.audio.warning(false)
    this.lastTick=second
    this.focusPulse=Math.max(0,this.focusPulse-dt)
    this.updateView(dt)
  }
  dispose(){
    clearTimeout(this.ribbonTimeout)
    $('finish-earned').classList.remove('show')
    this.clear();this.expireTracers(true)
    for(const e of this.enemies){
      this.clearLaser(e)
      e.model.dispose();e.marker.geometry.dispose();e.marker.material.dispose()
    }
    this.front.dispose();this.boss?.dispose();this.gadgets.dispose()
    this.beacon?.dispose();this.supplies?.dispose();this.blade?.dispose();this.status.dispose();this.hud.dispose()
    this.weapon.dispose();this.world.dispose();this.scene.clear()
    this.audio.dispose()
  }
}
