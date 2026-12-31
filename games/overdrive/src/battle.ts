import * as T from 'three'
import {pier} from '../../pier'
import {deployment} from './campaign'
import {hintFor} from './bindings'
import {armorAt,steadyAt,headChanceAt,rollQuality} from './catalog'
import {InputWindow,ReloadCycle,Travel,compensate,cone,shotTime,handling,lookScale,during} from './handling'
import {boneTier,scanRangeAt,drawScaleAt,adsScaleAt,headDamageAt,rangePower,penetrationLabel} from './catalog'
import {BoneScanner} from './sensors'
import {Calibration} from './calibration'
import {makeWorld} from './art/world'
import {createViewWeapon,createBlade} from './art/actorView'
import {specs} from './art/actorGuns'
import {Slash,bladeContact,IncomingDamage} from './engagement'
import {createBot} from './art/actorBots'
import {Space,Nav,type Body,clamp,distance,flatDist,yawTo,pitchTo,turn} from './space'
import {arena} from './maps'
import {sheetAt,rangeMap,wallZ} from './maps/range'
import {weapons,zoneArmor,liveries,type WeaponId} from './catalog'
import {Operation,modes,skins,siteRadius,writeTime,aliases,type Attack} from './operations'
import {Beacon,OrderMark} from './art/beacon'
import {ContactShadows} from './art/contact'
import {ImpactMarks} from './art/impacts'
import {Supplies} from './art/supplies'
import {MatchHUD} from './ui/match'
import {above,type Vec,relativeBearing} from './space'
import {Routes,duelPoint,openSpawn} from './routes'
import {Guidance} from './guidance'
import {Waymarks} from './art/trail'
import {FieldMap} from './ui/fieldMap'
import {guns,sectors,classes,money,cashFor,capacity,loadTime,qualityGainAt,troops,turnSpeedAt,delayAt,damageScaleAt,rateScaleAt,strideAt,dashCooldownAt,savedRoundsAt,vampAt,clockDurationAt,colors,type Mod,type Kind} from './catalog'
import {blankHistory,effective,creditKill,type Profile} from './profile'
import {acquire,aimPoint,trace,visibleAim,readCover,type CoverReading,type Impact} from './ballistics'
import {$,say} from './ui/lobby'
import {HUD} from './ui/hud'
import {RailOptic} from './ui/optic'
import {AudioBus} from './audio'
import {Gadgets,Commander} from './art/gadgets'
import {pulseAt} from './trajectory'
import {formation,tactic,flank,refuge,pace,callRally,callTime,orderTime,boostTime,sniperHold,offSight,intercepts,InterceptDrill,type Order,type Rally} from './tactics'
import {random} from './maps/schema'
import {gearFor,ownedGear,ordnance,relayHint,weaponTech} from './expedition'
import {FrontHUD} from './ui/front'

export type Controls={keys:Set<string>;left:boolean;right:boolean}
type Enemy={
  stunned:number;lure?:{until:number;point:Vec};id:number;target:number;think:number;born:number;down:number;fireKick:number;burstSide:number;turnUntil:number;pitch:number;origin:Vec
  root:T.Group;model:ReturnType<typeof createBot>;body:Body;kind:Kind;hp:number;alive:boolean
  nextShot:number;aimAt:number;hit:number;flash:number;headHit:boolean;kick:T.Vector3;quality:number;color:number
  marker:T.Mesh<T.SphereGeometry,T.MeshBasicMaterial>;respawn:number;waypoint?:{x:number;z:number};routeAt:number
  laser?:T.Line<T.BufferGeometry,T.LineBasicMaterial>;laserLock:boolean;aimSpot?:Vec;boostUntil?:number;maxHp?:number
  plan?:{next:number;goal?:Vec;withdrew:boolean;retiring:boolean}
}
const rarity=[0x95a6b3,0x42ff73,0x45a9ff,0xffc83d,0xff4350]
const health=[1.16,1.38,1.72,2.35,3.2]
const tracerLife=.09
// Only continuous, non-combat holds can cross a respawn. These are action
// IDs after remapping, so custom physical keys work exactly like WASD.
const respawnHolds=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'ShiftLeft','ShiftRight','KeyC','ControlLeft','ControlRight','Tab'])
type Tracer={line:T.Line<T.BufferGeometry,T.LineBasicMaterial>;until:number;life:number;velocity?:T.Vector3}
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
  readonly camera=new T.PerspectiveCamera(78,1,.04,260)
  readonly map
  private readonly space:Space
  private readonly nav:Nav
  private readonly routes:Routes
  private readonly guide?:Guidance
  private readonly arrows?:Waymarks
  private readonly fieldMap?:FieldMap
  private mapOpen=false
  private readonly world:ReturnType<typeof makeWorld>
  private readonly contacts:ContactShadows
  private readonly marks=new ImpactMarks()
  private readonly hud:HUD
  private readonly optic=new RailOptic()
  private readonly enemies:Enemy[]=[]
  private readonly tracers:Tracer[]=[]
  private readonly spareTracers:Tracer[]=[]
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
  private loading?:ReloadCycle
  private reloadIntent?:{gun:WeaponId;until:number}
  private fireAt=0
  private chamber:Partial<Record<WeaponId,number>>={}
  private tap=new InputWindow(.115)
  private jump=new InputWindow(.12)
  private travel=new Travel()
  private freshPointer=true
  private groundGrace=-1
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
  private readonly orderMark?:OrderMark
  private readonly supplies?:Supplies
  private boostUntil=0
  private counterBoost=false
  private site:Vec={x:0,y:0,z:0}
  private respawnAt=0
  private incoming=new IncomingDamage()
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
  private pendingGun?:WeaponId
  private redirectAt=0
  private tuck=0
  private gesture:{at:number;angle:number}[]=[]
  private rounds:Partial<Record<WeaponId,number>>={}
  private lastAlert=-99
  private lastTick=-1
  private training:boolean
  private readonly bench?:Calibration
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
  private eyeCrouch=0
  private ads=0
  private shake=0
  private focusPulse=0
  private dashUntil=0
  private dashReady=0
  private canJumpAgain=false
  private slowUntil=0
  private slowReady=0
  private scanner=new BoneScanner()
  private reading?:CoverReading
  private scanAt=0
  private lockTarget?:Enemy
  private lockHead=false
  private lockRolls=new WeakMap<Enemy,{chance:number;until:number}>()
  private trigger?:Enemy
  private triggerAt=0
  private lastHeld=-1
  private fireWarmup=0
  private f=0
  private r=0
  private stepDistance=0
  private gait=0
  private pace=0
  private lookX=0
  private lookY=0
  private landing=0
  private juice=true
  private difficulty=1
  private readonly orderRoll=random(Date.now()>>>0)
  private rally?:Order<Enemy>
  private lastOrder?:Rally
  private rallyAt=0
  private rallyKills=0
  hp=100
  constructor(p:Profile,input:Controls,save:()=>void){
    this.training=p.ops.mode==='range'
    // Never hand a real profile to the firing range, including its record,
    // inventory and economy. Range switches are deliberately ephemeral.
    this.profile=this.training?structuredClone(p):p
    p=this.profile
    this.controls=input;this.save=save
    const mapId=deployment(p)
    this.map=this.training?rangeMap():arena(mapId)
    this.history=p.history[mapId]??=blankHistory()
    const sector=sectors.find(m=>m.id===mapId)!
    const count=modes[p.ops.mode].count||sector.count
    this.op=new Operation(p,count)
    this.gear=gearFor(p)
    const zone=sectors.indexOf(sector)
    this.difficulty=1+Math.min(.3,zone*.045)
    if(this.training)this.bench=new Calibration(p)
    this.space=new Space(this.map);this.nav=new Nav(this.space)
    this.routes=new Routes(this.map,this.space)
    this.gadgets=new Gadgets(this.space);this.scene.add(this.gadgets.root)
    if(this.op.mode==='siege'||this.op.campaign?.spec.boss){this.boss=new Commander();this.scene.add(this.boss.root)}
    this.world=makeWorld(this.routes.stage(this.map),p.opts.quality)
    this.contacts=new ContactShadows(count);this.scene.add(this.contacts.mesh,this.marks.mesh)
    this.scene.fog=this.world.scene.fog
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
    if(this.op.campaign||this.op.mode==='guard'||this.op.mode==='siege'){
      this.guide=new Guidance(this.nav)
      this.arrows=new Waymarks()
      this.scene.add(this.arrows.mesh)
    }
    if(!this.training)this.fieldMap=new FieldMap(this.map,this.guide)
    this.status=new MatchHUD(this.op,this.map.name,this.bench)
    this.hud.tally(0,p.money)
    if(this.op.campaign||this.training){
      this.orderMark=new OrderMark();this.scene.add(this.orderMark.root)
    }
    if(this.op.mode==='guard'||this.op.mode==='siege'||this.op.campaign){
      this.beacon=new Beacon();this.scene.add(this.beacon.root)
      this.positionSite();this.beacon.root.visible=this.op.mode==='guard'
    }
    if(['clash','relay','siege','campaign'].includes(this.op.mode)){
      this.supplies=new Supplies(this.space);this.scene.add(this.supplies.root)
    }
    this.resize()
    const c=this.op.campaign
    const pool=c?formation(c.spec.zone,c.spec.slot,c.leg):(this.training?'ssscclhs':this.op.mode==='guard'?'scscl':this.op.mode==='clash'?'scshlsc':this.op.mode==='relay'?'scsc':this.op.mode==='siege'?'sccslh':sector.pool)
    for(let i=0;i<count;i++){
      const kind=classes[pool[i%pool.length]],root=new T.Group(),model=createBot(i===5&&this.op.campaign?.spec.boss?'boss':kind,false)
      const marker=new T.Mesh(new T.SphereGeometry(.084,8,6),new T.MeshBasicMaterial({transparent:true,opacity:.88}))
      root.add(model.root,marker);this.scene.add(root)
      const enemy:Enemy={stunned:0,id:i+1,target:0,think:0,born:0,down:0,fireKick:0,burstSide:i%2?1:-1,turnUntil:0,pitch:0,origin:{x:0,y:0,z:0},root,model,kind,marker,body:{x:0,y:0,z:0,vy:0,ground:true},hp:0,alive:true,nextShot:0,aimAt:0,hit:0,flash:0,headHit:false,kick:new T.Vector3(),quality:0,color:0,respawn:0,routeAt:0,laserLock:false}
      this.enemies.push(enemy)
      if(this.op.campaign)continue
      this.spawn(enemy,i)
      enemy.nextShot+=i*(this.op.mode==='endless'?.5:.08)
    }
    if(this.op.campaign){this.faceCenter();this.campaignStart(true)}
    else if(this.op.mode==='guard')this.placeDefender()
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
  private get aimingAtPaper(){return (this.bench?.sheet??-1)>=0}
  private get comparing(){return !!this.bench&&!this.op.drill&&this.controls.keys.has('Tab')}
  get choosing(){return this.op.run.offer.length>0}
  hideTable(){this.status.table(false)}
  get inBreak(){return this.interval>0||this.respawnAt>0||!!this.op.run.offer.length||!!this.op.drill?.done}
  get finished(){return !!this.op.result}
  private makeWeapon(){
    const p=this.profile,paint=p.livery?liveries[p.livery]:skins[p.ops.paint]
    return createViewWeapon(this.gun,paint?.accent??colors[p.accent].value,paint)
  }
  private finishId(){return this.profile.livery??this.profile.accent+'/'+this.profile.ops.paint}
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
    const mode=this.op.mode
    const points=(mode==='clash'?[...this.map.a,...this.map.b]:exclude?this.map.b:this.map.a).map(v=>this.space.point(v))
    const duel=mode==='duel'
    if(duel&&others[0]){
      const pt=duelPoint(this.nav,others[0],exclude?this.yaw:this.enemies[0].root.rotation.y,false,!!exclude)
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
    return rollQuality(sectors.findIndex(m=>m.id===this.map.id),this.level('rarity'))
  }
  private spawn(e:Enemy,index:number){
    this.scanner.forget(e);this.lockRolls.delete(e)
    if(this.lockTarget===e){this.lockTarget=undefined;this.lockHead=false}
    if(this.trigger===e)this.trigger=undefined
    const mode=this.op.mode
    let point=mode==='clash'||mode==='campaign'||(mode==='duel'||mode==='relay')&&this.enemyTime>0?this.respawnPoint(e):
      (mode==='duel'?duelPoint(this.nav,this.player,this.yaw,true,true):undefined)??this.space.point(this.map.b[index%this.map.b.length])
    if(mode==='campaign'&&index===0&&this.enemyTime===0)
      point=duelPoint(this.nav,this.player,this.yaw,true,true)??point
    if(mode==='endless'||mode==='siege'||mode==='campaign'){
      const occupied=this.enemies.filter(other=>other!==e&&other.alive).map(other=>other.body)
      point=openSpawn(this.nav,point,[this.player,...occupied])
    }
    if(mode==='duel'&&this.enemyTime>0&&this.hp>0){
      const a=relativeBearing(point,this.player,this.yaw)
      const side=Math.abs(a)<.38?'正前方':Math.abs(a)>2.68?'正后方':(a<0?'左':'右')+(Math.abs(a)>1.72?'后方':'侧')
      this.status.notice('对手重返　·　'+side,this.time,1.25)
    }
    Object.assign(e.body,point,{ground:true,vy:0})
    e.lure=undefined;e.origin=point;e.born=this.enemyTime;e.target=0;e.think=0;e.down=0;e.pitch=0;e.fireKick=0
    e.quality=this.training?0:this.tier();e.color=this.training?(e.id>=4&&e.id<=6?0xff8044:0x60ffff):rarity[e.quality]
    // Timed rooms keep the value of rare targets, with a smaller armour
    // spread than survival so a single roll cannot consume a short round.
    const scale=mode==='endless'?health[e.quality]:1+e.quality*.115
    e.hp=this.training?100:Math.round(troops[e.kind].hp*scale*this.difficulty*(mode==='guard'?.88:1))
    e.hp=Math.round(e.hp*zoneArmor(this.map.id))
    if(mode==='siege'){
      e.hp=Math.round(e.hp*this.op.run.wave.armor)
      if(this.op.bossStage&&e.id===6){
        e.hp=Math.round(5800*this.difficulty*zoneArmor(this.map.id));e.color=0xff7030;e.quality=2
      }
    }
    const c=this.op.campaign
    if(c){
      e.plan={next:this.enemyTime+.24+e.id*.13,withdrew:false,retiring:false}
      e.hp=Math.round(e.hp*c.assignment.armor)
      if(c.command&&e.id===6){
        e.hp=Math.round((1250+c.spec.zone*460)*zoneArmor(this.map.id))
        e.color=0xff7030;e.quality=3
      }else if(c.marked===e.id)e.hp=Math.round(e.hp*1.22)
    }
    e.maxHp=e.hp;e.boostUntil=0;e.stunned=0
    e.alive=true;e.hit=e.flash=0;e.headHit=false;e.kick.setScalar(0)
    e.nextShot=this.enemyTime+(mode==='guard'?1.25:mode==='clash'?.8:1.5);e.aimAt=0;e.waypoint=undefined;e.routeAt=0;e.laserLock=false
    this.clearLaser(e);e.root.visible=true
    e.root.position.copy(point);e.root.rotation.y=yawTo(e.body,this.player)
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
      this.tap.clear();this.lastHeld=-1
      this.rounds[this.equipped]=this.ammo
      this.equipped=this.gun;this.ammo=this.rounds[this.gun]??this.capacity()
      this.loading=undefined
      this.serial=this.weaponKick=this.burst=this.fireWarmup=this.inspectUntil=0
      this.recoilPitch=this.recoilYaw=this.ads=0;this.lockTarget=this.trigger=undefined
      this.swapUntil=this.time+handling[this.gun].draw*drawScaleAt(this.level('chain'))
      this.fireAt=Math.max(this.swapUntil,this.chamber[this.gun]??0)
      this.aimStart=this.controls.right?this.swapUntil:-99
    }
    this.ammo=Math.min(this.ammo,this.capacity())
    if(this.level('clip')>=4){this.ammo=this.capacity();this.cancelReload()}
    if(!this.level('clock'))this.slowUntil=0
    if(!this.level('dash')){this.dashUntil=0;this.canJumpAgain=false}
    this.hud.configure(p.opts)
    this.audio.volume(p.opts.volume)
    this.status.weapon(this.gun,this.training||this.op.mode==='relay'?weapons:p.owned)
    const keys=p.bindings
    $('dash-capsule').querySelector('b')!.textContent=hintFor(keys,'ShiftLeft')+' 推进'
    $('clock-capsule').querySelector('b')!.textContent=hintFor(keys,'KeyE')+' 超频'
    if(this.bench){
      const rank=p.levels.breach??0
      const fitted=this.bench.fitted
      const data=fitted?'当前配装 · '+this.bench.count+' 项':'基础枪械'
      $('status').textContent=this.op.drill?'0 重练　T 自由试枪　Esc 返回':'0 抢断练习　T 重置　Esc 返回'
      const hint=$('hint')
      hint.dataset.compact=(this.op.drill?'抢断练习':(fitted?'当前配装':'基础枪械')+'　B 切换')+'　'+(fitted?'':'9 ')+'穿墙 Lv.'+rank+(this.op.drill?'　T 返回':'　Tab 对比')
      hint.textContent=(this.op.drill?'抢断练习':data+'　B 切换')+'　'+(fitted?'':'9 ')+'穿墙 Lv.'+rank+
        (rank?' · '+penetrationLabel(rank/10,this.gun):'')+(this.op.drill?'　T 自由试枪':'　Tab 对比　'+hintFor(keys,'KeyF')+' 检视')
      if(this.comparing)this.status.table(true)
    }else $('hint').textContent=
      this.op.mode==='relay'?'自动换枪　'+hintFor(keys,'KeyG')+' 投掷　'+hintFor(keys,'KeyR')+' 装填　Tab 计分板':
      hintFor(keys,'Aim')+' 瞄准　'+hintFor(keys,'KeyR')+' 换弹　'+hintFor(keys,'KeyV')+' 近战　B 强化'+
      ((this.level('lock')||this.level('trigger'))&&this.level('scan')<boneTier?'　自动辅助暂停 · 需透视 Lv.30':keys.AimHead?'　'+hintFor(keys,'AimHead')+' 锁头':this.level('clock')?'　'+hintFor(keys,'KeyE')+' 子弹时间':'')
    this.hud.tally(this.op.streak,p.money,this.level('combo'))
  }
  switchWeapon(index:number,relative=false){
    if(this.inBreak||this.finished||this.swing||this.throwing||this.comparing)return
    if(this.op.mode==='relay'){this.status.notice('接力中按击杀顺序自动换枪',this.time,.8);return}
    const p=this.profile,ids=this.training?weapons:weapons.filter(id=>p.owned.includes(id))
    const to=relative?ids[(ids.indexOf(this.pendingGun??p.gun)+index+ids.length)%ids.length]:ids[index]
    if(!to)return
    // Coalesce a wheel burst into the last valid selection. Redirection
    // always pays the final weapon's draw time and its own chamber lock.
    if(this.reloadIntent?.gun!==to)this.reloadIntent=undefined
    this.pendingGun=to===p.gun?undefined:to
    this.drawPending()
  }
  private drawPending(){
    if(!this.pendingGun||this.time<this.redirectAt)return
    this.profile.gun=this.pendingGun
    this.pendingGun=undefined;this.redirectAt=this.time+.072
    this.syncEquipment()
    if(!this.training)this.save()
    this.audio.reloadStart()
  }
  aim(value:boolean){
    if(this.inBreak||this.finished||this.swing)return
    if(value&&!this.controls.right){this.aimStart=this.time;this.inspectUntil=0}
    this.controls.right=value
    if(!value&&this.level('trigger')<3)this.trigger=undefined
  }
  clear(respawning=false){
    this.mapOpen=false;this.fieldMap?.hide()
    this.scanner.clear();this.lockHead=false
    this.pendingGun=undefined;this.reloadIntent=undefined;this.redirectAt=0
    const keys=this.controls.keys
    if(respawning){
      for(const key of keys)if(!respawnHolds.has(key))keys.delete(key)
    }else keys.clear()
    this.controls.left=this.controls.right=false
    this.tap.clear();this.jump.clear();this.groundGrace=-1
    this.travel.clear();this.lookX=this.lookY=this.landing=this.pace=this.stepDistance=0;this.freshPointer=true
    this.throwing=false;this.gadgets.hide()
    this.swing=this.bladePose=undefined
    if(this.blade)this.blade.root.visible=false
    this.burst=0;this.trigger=this.lockTarget=undefined;this.gesture.length=0
    if(!keys.has('Tab'))this.status.table(false)
  }
  look(dx:number,dy:number){
    if(this.inBreak||this.finished||this.comparing||!Number.isFinite(dx)||!Number.isFinite(dy))return
    // Pointer-lock can report one oversized delta when the cursor is captured.
    // Reject that spike so the first frame cannot throw the camera to the floor or sky.
    const limit=this.freshPointer?480:4096
    this.freshPointer=false
    if(Math.abs(dx)>limit||Math.abs(dy)>limit)return
    const o=this.profile.opts,s=lookScale(o.sensitivity,this.camera.fov,o.fov)
    if(dx){
      const last=this.gesture.at(-1)
      if(last?.at===this.time)last.angle+=dx*s
      else this.gesture.push({at:this.time,angle:dx*s})
      if(this.gesture.length>1600)this.gesture.shift()
    }
    const x=-dx*s,y=-dy*s*(o.invert?-1:1)
    this.lookX=clamp(this.lookX+x*3,-1,1)
    this.lookY=clamp(this.lookY+y*3,-1,1)
    const cx=compensate(this.recoilYaw,x),cy=compensate(this.recoilPitch,y)
    this.recoilYaw-=cx;this.recoilPitch-=cy
    this.yaw=wrapAngle(this.yaw+x+cx)
    this.pitch=clamp(this.pitch+y+cy,-maxPitch,maxPitch)
    // Include every pointer delta received before a click, even between frames.
    this.camera.rotation.set(this.pitch+this.recoilPitch,this.yaw+this.recoilYaw,this.camera.rotation.z,'YXZ')
  }
  key(code:string){
    if(this.op.run.offer.length){
      if(/^Digit[1-3]$/.test(code))this.selectDraft(+code.slice(-1)-1)
      return
    }
    if(this.training&&(code==='KeyT'||code==='Digit0')){this.resetRange(code==='Digit0');return}
    if(this.op.drill?.done)return
    if(code==='KeyM'){
      if(this.fieldMap&&!this.finished){
        this.mapOpen=!this.mapOpen
        if(!this.mapOpen)this.fieldMap.hide()
      }
      return
    }
    if(code==='Tab'){
      this.fieldMap?.hide()
      if(this.comparing){this.tap.clear();this.trigger=undefined}
      this.status.table(true);return
    }
    if(this.inBreak||this.finished)return
    if(code==='KeyB'&&this.bench){
      if(this.op.drill){this.status.notice('按 T 返回自由试枪后再切换配装',this.time,1.3);return}
      if(!this.bench.count){this.status.notice('尚未启用强化，返回大厅装配后即可对比',this.time,1.6);return}
      if(this.swing||this.throwing)return
      this.bench.select(!this.bench.fitted)
      this.resetTuning()
      this.gadgets.reset();this.deviceReady=0
      this.enemyTime=0
      for(const e of this.enemies)this.spawn(e,e.id-1)
      this.status.notice((this.bench.fitted?'已套用当前配装':'已切回基础枪械')+'　·　按住 Tab 对比',this.time,1.25)
      return
    }
    if(code==='Digit9'&&this.bench){
      if(this.bench.fitted){this.status.notice('当前配装沿用实战等级，按 B 切回基础枪械可调穿墙',this.time,1.6);return}
      if(!this.bench.limit){this.status.notice('需要先购买穿墙强化',this.time,1.2);return}
      const rank=this.bench.cycle()
      this.syncEquipment()
      this.status.notice(rank?'穿墙 Lv.'+rank+'　'+guns[this.gun].code+'　'+penetrationLabel(rank/10,this.gun):'穿墙关闭',this.time,1.6)
      return
    }
    if(this.comparing)return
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
    if(code==='KeyF'&&!this.loading&&!this.controls.right&&!this.controls.left&&!this.swing)this.inspectUntil=this.time+1.3
    if(code==='KeyR'&&!this.throwing){
      if(this.swing||this.pendingGun){
        // A quick wheel flick may still be resolving its last detent. Only
        // reload the requested gun, and never carry a press across a long wind-up.
        this.reloadIntent={gun:this.pendingGun??this.gun,until:this.time+.14}
        this.tap.clear()
      }else if(!this.loading)this.reload()
      else if(this.loading.tap(this.time)){
        this.fireAt=this.loading.end
        this.audio.snapLoad()
      }
      return
    }
    const dash=this.level('dash'),slow=this.level('clock')
    if(code==='KeyQ'&&this.routes.phase(this.player,this.time)){
      this.faceCenter();this.lockTarget=this.trigger=undefined;this.gesture.length=0
      this.travel.clear()
      this.dashUntil=0;this.audio.shift();this.status.notice('传送完成',this.time,.8)
      this.updateCamera(0);return
    }
    if(code==='Space'){this.jump.press(this.time);this.tryJump()}
    if(code==='KeyC'||code.startsWith('Control')){
      const keys=this.controls.keys
      if((keys.has('ShiftLeft')||keys.has('ShiftRight'))&&this.player.ground&&this.time>=this.dashUntil&&this.travel.slide(this.time)){
        this.inspectUntil=0;this.audio.slide()
      }
    }
    if(code.startsWith('Shift')&&dash&&this.time>=this.dashReady){
      this.travel.stopSlide()
      this.dashUntil=this.time+.16;this.dashReady=this.time+dashCooldownAt(dash)
      this.audio.dash()
    }
    if(code==='KeyE'&&slow){
      if(this.time<this.slowReady){say('子弹时间冷却中 · '+Math.ceil(this.slowReady-this.time)+' 秒');return}
      const baseSlow=clockDurationAt(slow)
      this.slowUntil=this.time+baseSlow;this.slowReady=this.time+22
      this.audio.shift()
    }
  }
  private tryJump(at=this.time){
    const p=this.player
    if(!this.jump.pending(at))return
    const ground=p.ground||this.time<=this.groundGrace
    if(!ground&&!this.canJumpAgain)return
    this.jump.clear();this.groundGrace=-1
    this.travel.stopSlide()
    this.canJumpAgain=ground&&this.level('dash')>=2
    p.vy=this.op.run.has('stride')?7.45:6.25;p.ground=false
    this.audio.jump()
  }
  private move(dt:number){
    const p=this.player,k=this.controls.keys
    const wasGround=p.ground,beforeX=p.x,beforeZ=p.z,beforeY=p.y,vy=p.vy
    if(k.has('KeyS')||k.has('ArrowDown'))this.travel.stopSlide()
    const sliding=this.travel.sliding
    if(sliding||k.has('ControlLeft')||k.has('ControlRight')||k.has('KeyC'))this.crouch=Math.min(1,this.crouch+dt/(sliding?.085:.13))
    else if(this.space.clear(p.x,p.y,p.z,.365,1.87))this.crouch=Math.max(0,this.crouch-dt/.16)
    const dash=during(this.dashUntil,this.time,dt),run=k.has('ShiftLeft')||k.has('ShiftRight')
    this.f=Number(k.has('KeyW')||k.has('ArrowUp'))-Number(k.has('KeyS')||k.has('ArrowDown'))
    this.r=Number(k.has('KeyD')||k.has('ArrowRight'))-Number(k.has('KeyA')||k.has('ArrowLeft'))
    const strideScale=strideAt(this.level('stride'))*(this.op.run.has('stride')?1.22:1)
    const scale=strideScale*(1-this.crouch*.34)
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw),d=scale/(Math.hypot(this.f,this.r)||1)
    const x=(-s*this.f+c*this.r)*d,z=(-c*this.f-s*this.r)*d,h=1.87-.79*this.crouch
    if(dash){
      const idle=!this.f&&!this.r
      this.travel.step(this.space,p,dash,18*(idle?-s*d:x),18*(idle?-c*d:z),h,true)
    }
    const speed=run?8.2:5.8
    const coast=sliding?this.travel.coast(this.space,p,dt-dash,h,strideScale):0
    this.travel.step(this.space,p,dt-dash-coast,x*speed,z*speed,h)
    if(wasGround&&!p.ground&&p.vy<=0)this.groundGrace=this.time+.085
    if(!wasGround&&p.ground){
      this.landing=Math.min(1,Math.abs(vy)/6)
      this.audio.land()
      const contact=clamp((vy+Math.sqrt(Math.max(0,vy*vy+36*(beforeY-p.y))))/18,0,dt)
      this.tryJump(this.time-dt+contact)
    }
    const moved=Math.hypot(p.x-beforeX,p.z-beforeZ)
    this.travel.running(p.x-beforeX,p.z-beforeZ,!sliding&&!dash&&run&&this.f>0&&p.ground&&this.crouch<.1)
    const walking=!sliding&&p.ground&&moved>.001&&Math.hypot(this.f,this.r)>0
    this.pace=T.MathUtils.damp(this.pace,walking?Math.min(1,moved/(dt*6)):0,18,dt)
    if(walking){
      this.stepDistance+=moved
      const stride=this.crouch>.55?2.35:run?3.05:2.85
      this.gait+=moved*Math.PI/stride
      if(this.stepDistance>=stride){this.stepDistance-=stride;this.audio.step(this.crouch>.55)}
    }else this.stepDistance=0
  }
  private updateCamera(dt:number){
    const {camera,player:p,profile,controls}=this
    const g=guns[this.gun],level=this.level('lock'),head=this.level('head')
    const feel=handling[this.gun]
    this.recoilPitch*=Math.exp(-dt*feel.recovery);this.recoilYaw*=Math.exp(-dt*18)
    const warm=during(this.lastHeld+.135,this.time,dt)
    this.fireWarmup=Math.max(0,this.fireWarmup-.16*warm-3.5*(dt-warm))
    this.weaponKick=Math.max(0,this.weaponKick-dt*(this.focusPulse>0?2.4:7));this.shake=Math.max(0,this.shake-dt*5)
    const raise=feel.ads*adsScaleAt(this.level('chain'))
    const sight=controls.right&&!this.throwing&&!this.swing&&this.swapUntil<=this.time+raise&&
      (!this.loading||this.loading.end-this.time<=Math.min(raise,this.loading.duration*.14))
    this.ads=T.MathUtils.damp(this.ads,sight?1:0,Math.LN10/(sight?raise:.085),dt)
    const fov=profile.opts.fov*(1-(1-g.zoom)*this.ads)
    if(Math.abs(fov-camera.fov)>.001){camera.fov=fov;camera.updateProjectionMatrix()}
    const trauma=this.juice&&profile.opts.motion?this.shake*this.shake*profile.opts.shake:0
    this.eyeCrouch=dt>0?T.MathUtils.damp(this.eyeCrouch,this.crouch,14,dt):this.crouch
    camera.position.set(p.x,p.y+1.55-.42*this.eyeCrouch,p.z)
    const binds=profile.bindings,headHeld=head>0&&controls.keys.has('AimHead')
    const useHead=head>0&&(!binds.AimHead||headHeld)
    const auto=this.level('trigger')>=4&&(!binds.AutoTrigger||controls.keys.has('AutoTrigger'))
    if(this.bench){
      // Deactivate scanning before auto-aim gets a turn. Merely hiding its
      // overlay lets a confirmed off-screen contact pull aim off the paper.
      const eye=camera.position,ray=axis.set(0,0,-1).applyEuler(
        camera.rotation.set(this.pitch+this.recoilPitch,this.yaw+this.recoilYaw,0,'YXZ'))
      const d=(wallZ-eye.z)/ray.z
      const paper=this.op.drill||ray.z<=0?-1:sheetAt(eye.x+d*ray.x,eye.y+d*ray.y,wallZ)
      this.bench.sheet=paper>=0&&this.space.ray(eye,ray,d)>=d-.001?paper:-1
    }
    const sensor=this.aimingAtPaper?0:this.level('scan')
    this.turningToHead=false
    if(sensor<boneTier)this.scanner.clear()
    const tracking=sensor>=boneTier&&!this.throwing&&!this.swing&&level>0&&(headHeld||
      (binds.AimTrack?controls.keys.has('AimTrack'):controls.right||auto))
    if(tracking){
      const breach=this.level('breach'),scan=scanRangeAt(sensor)
      axis.set(-Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),-Math.cos(this.yaw)*Math.cos(this.pitch))
      const target=acquire(this.enemies,camera.position,axis,g.range,this.space,level,false,breach,this.lockTarget,scan,
        useHead?e=>this.chooseHead(e,head):false,e=>this.scanner.ready(e,'body',camera.position,sensor,this.time),this.gun)
      this.lockHead=!!target&&useHead&&this.chooseHead(target,head)
      this.wantsHead=useHead
      this.lockTarget=target
      if(target){
        aimPoint(target,this.lockHead,assist)
        const helmet=this.lockHead&&visibleAim(camera.position,assist,g.range,this.space,breach,scan,this.gun)
        if(this.lockHead&&!helmet)aimPoint(target,false,assist)
        const max=turnSpeedAt(level)*d2r*dt
        const y=turn(this.yaw,yawTo(camera.position,assist)),x=pitchTo(camera.position,assist)-this.pitch
        const step=Math.min(1,max/(Math.hypot(y,x)||.001))
        this.turningToHead=helmet&&step<1&&Math.abs(this.pitch+x)<=maxPitch
        this.yaw=wrapAngle(this.yaw+y*step);this.pitch=clamp(this.pitch+x*step,-maxPitch,maxPitch)
      }else if(sensor>=5&&level>=3&&!this.scanner.scanningBody){
        // An edge pose can guide a turn, never select a hitbox or fire.
        // Stop short of the reticle. The new on-screen pose must confirm.
        const edge=acquire(this.enemies,camera.position,axis,g.range,this.space,level,false,breach,undefined,scan,false,
          e=>this.scanner.ready(e,'edge',camera.position,sensor,this.time),this.gun)
        if(edge){
          aimPoint(edge,false,assist)
          const y=turn(this.yaw,yawTo(camera.position,assist)),x=pitchTo(camera.position,assist)-this.pitch
          const angle=Math.hypot(y,x),margin=Math.min(7,camera.fov*.16)*d2r
          const step=Math.min(turnSpeedAt(level)*d2r*dt,Math.max(0,angle-margin))/Math.max(angle,.001)
          this.yaw=wrapAngle(this.yaw+y*step);this.pitch=clamp(this.pitch+x*step,-maxPitch,maxPitch)
        }
      }
    }else{this.lockTarget=undefined;this.lockHead=false}
    // Keep the horizon permanently level to reduce motion sickness.
    // Hit trauma applies only a subtle vertical pitch nudge without Z-axis roll.
    const jolt=trauma>0?-trauma*.006:0
    camera.rotation.set(this.pitch+this.recoilPitch+jolt,this.yaw+this.recoilYaw,0,'YXZ')
    camera.updateMatrixWorld()
  }
  private turningToHead=false
  private wantsHead=false
  private chooseHead(e:Enemy,head:number){
    if(this.wantsHead&&this.lockTarget===e)return this.lockHead
    let roll=this.lockRolls.get(e)
    if(!roll||roll.until<=this.time){
      roll={chance:Math.random(),until:this.time+.45}
      this.lockRolls.set(e,roll)
    }
    return roll.chance<headChanceAt(head)
  }
  private dispersion(){
    const k=this.controls.keys
    const run=(k.has('ShiftLeft')||k.has('ShiftRight'))&&this.crouch<.3
    const move=this.travel.sliding?1.85:Math.hypot(this.f,this.r)*(run?1.8:1)
    return cone(guns[this.gun],this.gun,this.ads,this.controls.right,1-steadyAt(this.level('stable')),this.fireWarmup,
      move,!this.player.ground,this.crouch)
  }
  private updateView(dt:number){
    const {time:t,profile:p}=this
    const reloading=!!this.loading
    const progress=this.loading?.progress(t)??0
    this.hud.reload(t,this.loading,this.inBreak||this.throwing||!!this.swing)
    const motion=p.opts.motion&&this.juice?1:0
    const slide=this.travel.pose*motion*(1-this.ads)
    const spec=specs[this.gun],reach=(spec.hs+spec.length)*.001+.1
    const clearance=motion&&this.ads<.98&&this.inspectUntil<=t?
      this.space.ray(this.camera.position,axis.set(.12,-.15,-1).normalize().applyQuaternion(this.camera.quaternion),reach):reach
    const near=clamp((reach-clearance)/Math.max(.28,reach-.42),0,1)
    this.tuck=T.MathUtils.damp(this.tuck,near,near>this.tuck?24:15,dt)
    this.lookX*=Math.exp(-dt*12);this.lookY*=Math.exp(-dt*12);this.landing*=Math.exp(-dt*15)
    this.weapon.update({dt,time:t,move:motion*this.pace,phase:this.gait,ads:this.ads,kick:this.weaponKick*(motion?1:.22),
      reload:progress,swap:clamp((this.swapUntil-t)/(handling[this.gun].draw*drawScaleAt(this.level('chain'))),0,1)**2,
      swayX:(this.r*this.pace+this.lookX)*motion,swayY:(this.f*this.pace+this.lookY+this.landing*2)*motion,
      air:this.player.ground?0:motion,serial:this.serial,cycle:this.weaponKick,roll:this.recoilYaw*.35*motion-slide*.26,slide,cover:this.tuck*motion})
    if(this.inspectUntil>t){
      const n=1-(this.inspectUntil-t)/1.3,u=Math.sin(Math.PI*n)**2,root=this.weapon.root
      root.position.x-=u*.098;root.position.y+=u*.062;root.position.z-=u*.061
      root.rotation.y+=u*(.82+.15*Math.sin(n*5));root.rotation.z+=u*.48;root.rotation.x+=u*.14
    }
    const scoped=this.gun==='rail'&&this.ads>=.86&&!this.inBreak&&this.hp>0&&!this.throwing&&!this.swing
    this.optic.show(scoped)
    this.weapon.root.visible=this.hp>0&&!this.interval&&!scoped
    if(this.blade&&this.bladePose){
      const amount=this.blade.update(this.bladePose)
      this.weapon.root.position.y-=amount*.52;this.weapon.root.rotation.x-=amount*.6
      if(amount>.8)this.weapon.root.visible=false
    }
    if(this.throwing)this.gadgets.predict(this.camera.position,this.camera.getWorldDirection(axis),t,this.gear)
    const leader=this.enemies[5]
    this.front.refresh(this.op,this.gear,t,this.deviceReady,this.throwing,leader,this.boss,this.enemyTime,this.player)
    const tab=this.controls.keys.has('Tab')
    const site=this.beacon?.root.visible&&!this.inBreak?this.site:undefined
    const inside=!!site&&this.player.ground&&this.inSite(this.player)
    if(this.guide){
      const label=!site?'':this.op.run.locked?'破盾点':'ABC'[this.op.campaign?.site??this.op.round-1]??'目标'
      this.guide.update(t,this.player,site,label,this.mapOpen,inside)
      this.arrows!.update(this.guide.path,this.space,this.player,this.guide.until-t,this.ads)
      this.status.guide(this.guide,this.player,this.yaw,this.mapOpen||tab||this.ads>.55||this.hp<=0)
    }
    // Tab temporarily covers a pinned map. Releasing it restores the live
    // position without treating a scoreboard check as a route request.
    if(this.mapOpen&&!tab&&this.fieldMap?.due(t)){
      const level=this.level('scan')
      const contacts=level<boneTier?[]:this.enemies.filter(e=>this.scanner.ready(e,'body',this.camera.position,level,t)).map(e=>e.body)
      this.fieldMap.show(this.op,t,this.player,this.yaw,inside,this.supplies?.stations,contacts)
    }
    if(this.bench)this.status.paper(this.aimingAtPaper?wallZ-this.camera.position.z:0)
    this.status.refresh(this.time,this.respawnAt,this.immunity,this.interval,tab,this.enemyTime,this.enemies)
    this.status.threats(this.camera,this.yaw,this.enemyTime,this.enemies,this.rally,this.inBreak||this.hp<=0)
    const officer=this.rally?.leader??this.enemies[(this.op.drill?.target??0)-1]
    this.orderMark?.track(this.camera,officer?.alive&&!this.inBreak?officer.body:undefined)
    this.supplies?.update(t,this.player,this.juice&&p.opts.motion)
    this.status.overdrive(t,this.boostUntil,this.counterBoost)
    this.status.route(this.inBreak?'':this.swing?'':this.routes.hint(this.player,t,hintFor(p.bindings,'KeyC'),hintFor(p.bindings,'KeyQ'))||
      (this.enemies.some(e=>e.alive&&flatDist(e.body,this.player)<2.35&&
        Math.abs(relativeBearing(e.body,this.player,this.yaw))<.7&&
        Math.abs(e.body.y-this.player.y)<1.3&&!this.space.occluded(this.camera.position,above(e.body,1.15)))?hintFor(p.bindings,'KeyV')+'　轻击　/　长按重击':''))
    if(this.beacon?.root.visible){
      const {campaign:c,run,writing}=this.op
      const ratio=run.locked?run.capture/1.2:!c?writing/writeTime:
        c.assignment.kind==='k'&&c.side<0?c.score/c.assignment.quota:c.capture/2
      this.beacon.update(t,!!this.op.writer,this.op.contested,this.juice&&p.opts.motion,ratio)
      this.status.point(this.camera,this.site,this.yaw,this.op.run.locked?'破盾点':this.op.campaign?('ABC'[this.op.campaign.site]+' 点'):'')
    }else if(this.op.campaign){
      const c=this.op.campaign,target=this.enemies[(c.command?6:c.marked)-1]
      if(target?.alive)this.status.point(this.camera,target.body,this.yaw,c.command?'首领':'悬赏')
      else $('site-pin').hidden=true
    }else $('site-pin').hidden=true
    this.hud.spread(this.dispersion(),this.camera.fov)
    $('ammo').classList.toggle('reserve',!reloading&&this.level('clip')<4&&this.ammo<=Math.ceil(this.capacity()*.2))
    const label=reloading?'装填 '+Math.round(progress*100)+'%':this.level('clip')>=4?'∞':this.ammo+' / '+this.capacity()
    const stance=this.hp<=0?'等待重返':this.travel.sliding?'滑铲中':!this.player.ground?'腾空':
      this.crouch>.55?this.routes.braced(this.player)?'蹲姿架枪':'蹲姿':
      this.travel.canSlide(t)?'疾跑　'+hintFor(p.bindings,'KeyC')+' 滑铲':this.hp<=30?'装甲危急':'装甲'
    this.hud.readout(stance,reloading?progress:this.level('clip')>=4?1:this.ammo/this.capacity(),reloading)
    this.hud.update(t,this.hp,label,this.controls.right,this.juice&&p.opts.flash,this.yaw)
    this.hud.tactical(t,this.level('dash'),this.level('clock'),this.dashReady,this.dashUntil,this.slowReady,this.slowUntil,this.juice)
    this.marks.mesh.visible=this.juice||!!this.bench
    this.contacts.place(this.enemies,this.space)
    this.world.weather(t,p.opts.weather&&this.juice)
  }
  // Publish once per displayed frame, after all catch-up ticks and the WebGL pass.
  presentScan(){
    const {camera,space,time,gun}=this,sensor=this.aimingAtPaper?0:this.level('scan')
    this.optic.present(camera,this.profile.opts.fov,space,this.enemies,time)
    if(sensor<boneTier||this.ads<.72||this.inBreak||!this.controls.right){
      this.reading=undefined;this.scanAt=0
    }else if(time>=this.scanAt){
      this.scanAt=time+.08
      this.reading=readCover(this.enemies,camera.position,camera.getWorldDirection(axis),guns[gun].range,space,gun,this.level('breach'),
        e=>this.scanner.ready(e,'body',camera.position,sensor,time))
    }
    this.hud.scan(camera,this.enemies,sensor,this.yaw,this.op.writer,this.scanner,time,this.lockTarget,this.rally?.leader.id,this.orderMark?.top(camera),this.reading)
  }
  private reload(at=this.time){
    if(this.swing||this.throwing||this.loading||this.ammo>=this.capacity()||this.level('clip')>=4)return
    this.inspectUntil=0;this.burst=0;this.trigger=undefined
    const duration=loadTime(this.gun,this.level('fast'),this.level('clip'))*(this.op.run.has('rapid')?.65:1)
    this.loading=new ReloadCycle(at,duration,this.fireAt)
    this.fireAt=Math.max(this.loading.end,this.fireAt)
    this.audio.reloadStart()
  }
  private cancelReload(){
    if(!this.loading)return
    this.fireAt=Math.max(this.time,this.loading.fireFloor)
    this.loading=undefined
  }
  private autoFire(){
    const level=this.level('trigger')
    if(!level||this.level('scan')<boneTier||(this.profile.bindings.AutoTrigger&&!this.controls.keys.has('AutoTrigger'))||
       (!this.controls.right&&level<3)||this.loading||this.throwing||this.time<this.swapUntil){
      this.trigger=undefined;return false
    }
    const g=guns[this.gun],breach=this.level('breach')
    const hit=trace(this.enemies,this.camera.position,this.camera.getWorldDirection(axis),g.range,this.space,0,breach,this.gun)[0]
    if(hit&&(!this.scanner.ready(hit.target,'body',this.camera.position,this.level('scan'),this.time)||
       hit.distance>scanRangeAt(this.level('scan')))){
      this.trigger=undefined;return false
    }
    if(hit?.target!==this.trigger){this.trigger=hit?.target;this.triggerAt=this.time+delayAt(level)}
    // Keep the reaction clock running, but don't spend the round on a
    // chest crossed during a confirmed upward sweep. Manual fire stays live.
    return !!hit&&this.time+1e-8>=this.triggerAt&&(!this.turningToHead||hit.target===this.lockTarget&&hit.head)
  }
  pressFire(){
    // Buffer a tap in the final recovery of a slash, reload or draw animation.
    if(this.hp>0&&!this.inBreak&&!this.finished&&!this.throwing&&!this.comparing){
      this.trigger=this.reloadIntent=undefined
      this.tap.press(this.time);this.shoot()
    }
  }
  private drawBlade(){
    if(this.swing||this.time<this.bladeReady||this.time<this.swapUntil)return
    if(!this.blade){
      const p=this.profile
      this.blade=createBlade(p.livery?liveries[p.livery].accent:skins[p.ops.paint]?.accent??colors[p.accent].value)
      this.camera.add(this.blade.root)
    }
    this.swing=new Slash(this.time);this.bladeReady=this.time+.43
    this.cancelReload()
    this.tap.clear()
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
    const before=hit.actor.hp
    this.damage(hit.actor,hit.amount,false,shot)
    const dealt=before-Math.max(0,hit.actor.hp)
    if(!dealt){this.hud.blocked(this.time);return}
    this.hud.hit(this.time,false,dealt,false,hit.actor.hp/hit.actor.maxHp!)
    if(this.training)this.op.totalDamage+=dealt
    this.status.notice(tag+'　'+Math.round(dealt),this.time,.68)
    if(this.juice&&this.profile.opts.motion)this.shake=Math.min(1,this.shake+(hit.back?.36:p.heavy?.24:.12))
  }
  private shoot(dt=0){
    const {time:t,profile:p,camera}=this,id=this.gun,g=guns[id]
    if(this.swing||this.throwing||t+1e-8<this.fireAt||this.loading||this.op.run.complete)return
    if(!this.ammo){if(p.opts.autoReload)this.reload();else if(t>=this.emptyWarn){this.emptyWarn=t+2;this.status.notice('弹匣已空　·　按 '+hintFor(p.bindings,'KeyR')+' 装填',t,1.8)}return}
    this.tap.clear();this.inspectUntil=this.immunity=0
    const flick=Math.abs(this.gesture.reduce((a,b)=>a+(t-b.at<=.2?b.angle:0),0))
    const spin=Math.abs(this.gesture.reduce((a,b)=>a+b.angle,0))>=330*d2r
    const at=shotTime(t,this.fireAt,dt),late=Math.max(0,t-at)
    const consecutive=at-this.lastHeld<.26
    this.lastHeld=at
    this.fireWarmup=consecutive?Math.min(1,this.fireWarmup+.06):0
    const rpm=g.rpm*rateScaleAt(this.level('rate'))*(this.op.run.has('rapid')?1.26:1)*(id==='lmg'?1+.3*this.fireWarmup:1)*(t<this.boostUntil?1.25:1)
    this.fireAt=at+60/rpm
    if(g.burst){
      if(!this.burst)this.burst=g.burst
      if(!--this.burst)this.fireAt+=.19/rateScaleAt(this.level('rate'))
    }
    this.chamber[id]=this.fireAt
    this.savedTenths+=savedRoundsAt(this.level('clip'))
    if(this.savedTenths>=10)this.savedTenths-=10
    else this.ammo--
    this.audio.playerShot(id,this.ammo>0&&this.ammo<=Math.ceil(this.capacity()*.15)&&this.level('clip')<4)
    const braced=this.crouch>.8&&this.routes.braced(this.player)
    const stable=(1-steadyAt(this.level('stable')))*(braced?.7:1),breach=this.level('breach'),magnet=this.level('magnet')
    const damage=g.damage*damageScaleAt(this.level('power'))*(this.op.run.has('charge')?1.35:1)
    // Read the centre of the current view before adding recoil for the next frame.
    // The starting pistol is precise. Other weapons retain their advertised firing patterns.
    camera.getWorldDirection(axis)
    right.set(1,0,0).applyQuaternion(camera.quaternion)
    up.set(0,1,0).applyQuaternion(camera.quaternion)
    const muzzle=this.juice?this.weapon.muzzle.getWorldPosition(new T.Vector3()):null
    if(muzzle){
      // A visible trail starts on the camera side of nearby cover, even
      // when the view model is longer than the available physical space.
      const ray=vec.subVectors(muzzle,camera.position),length=ray.length()
      if(length>.001){
        ray.divideScalar(length)
        const wall=this.space.ray(camera.position,ray,length)
        if(wall<length)muzzle.copy(camera.position).addScaledVector(ray,Math.max(.055,wall-.045))
      }
    }
    const flash=muzzle&&p.opts.flash
    if(flash)this.trailTimed(muzzle,muzzle.clone().addScaledVector(axis,g.kick>.05?.34:.20),0xffd56a,.039)
    const spread=this.dispersion()
    const round=this.bench&&!this.op.drill?[] as T.Vector3[]:undefined
    let punches:Vec[]|undefined
    const struck=g.pellets||id==='rail'?new Set<Enemy>():undefined
    let impact:Impact<Enemy>|undefined,total=0,directKills=0,shielded=false,connected=0,headPellets=0
    for(let i=0;i<(g.pellets??1);i++){
      const dir=axis.clone()
      if(spread){
        const a=i*2.39996+this.serial*1.3,r=g.pellets?spread*Math.sqrt(i/(g.pellets-1)):spread*Math.sqrt(Math.random())
        dir.addScaledVector(right,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r).normalize()
      }
      round?.push(dir)
      const hits=trace(this.enemies,camera.position,dir,g.range,this.space,magnet,breach,id)
      for(const h of hits){
        if(!h.target.alive)continue
        const amount=damage*rangePower(id,h.distance)*h.power*(h.head?headDamageAt(this.level('blast'))*(this.op.run.has('pierce')?1.75:1):1)
        const shot:Attack={gun:id,direct:true,air:!this.player.ground,ads:this.controls.right,aimSeconds:t-this.aimStart,
          last:!this.ammo&&this.level('clip')<4,flick,spin,distance:h.distance,through:h.thickness>0,collateral:id==='rail'&&directKills>0}
        const before=h.target.hp
        this.damage(h.target,amount,h.head,shot)
        const dealt=before-Math.max(0,h.target.hp)
        if(dealt<=0){shielded=true;if(id!=='rail')break;continue}
        const kill=!h.target.alive
        // A later non-lethal pellet must not erase the actual finishing hit.
        if(!impact||kill&&(!directKills||h.head)||!directKills&&h.head)impact=h
        if(kill)directKills++
        struck?.add(h.target);connected++;total+=dealt
        if(h.head&&g.pellets)headPellets++
        if(id!=='rail')break
      }
      const rail=id==='rail',hit=rail?hits.at(-1):hits[0]
      if((muzzle||round||i===0)&&(!hit||hit.thickness)){
        const path=hit?.assisted?vec.subVectors(hit.point,camera.position).normalize():dir
        const wall=this.space.surface(camera.position,path,hit?.distance??g.range)
        if(wall){
          const p=wall.point
          const paper=round&&sheetAt(p.x,p.y,p.z)>=0
          if(paper)(punches??=[]).push(p)
          if(muzzle||paper)this.marks.add(wall,id,path,paper?this.bench!.fitted:undefined)
          if(!i)this.audio.impact(wall.style,wall.distance,!!hit)
        }
        if(!hit&&muzzle&&(!g.pellets||i%3===0)){
          const point=camera.position.clone().addScaledVector(path,wall?Math.max(0,wall.distance-.01):g.range)
          this.trailTimed(muzzle,point,rail?0x72faff:0xffedb4,rail?.08:.055)
          if(flash&&!i&&wall&&wall.distance<45)this.spark(point,false,false)
        }
      }
      if(hit&&muzzle&&(!g.pellets||i%3===0)){
        this.trailTimed(muzzle,hit.point,hit.head?0xffd36e:rail?0x72faff:0xffedb4,(rail||hit.head)?.08:.055)
        if(flash&&!i&&hit.distance<45)this.spark(hit.point,hit.head,true)
      }
    }
    if(round&&punches&&!impact)this.bench!.sample(id).print(punches,wallZ-camera.position.z)
    else{
      this.op.shots++
      if(round)this.bench!.sample(id).record(round,total)
    }
    this.serial++
    this.weaponKick=Math.min(1,this.weaponKick+.72)
    const kick=g.kick*stable*(1-.22*this.crouch)
    this.recoilPitch=Math.min(g.kick*1.65,this.recoilPitch+kick*(this.controls.right?.46:.72)*Math.exp(-late*handling[id].recovery))
    this.recoilYaw+=Math.sin(this.serial*2.4)*kick*.115*Math.exp(-late*18)
    camera.rotation.set(this.pitch+this.recoilPitch,this.yaw+this.recoilYaw,camera.rotation.z,'YXZ')
    if(impact){
      this.op.hits++;this.op.totalDamage+=total
      this.hud.hit(t,impact.head,total,impact.assisted,impact.target.hp/impact.target.maxHp!,impact.thickness,impact.power,
        struck?.size,directKills,g.pellets?connected:0,g.pellets,headPellets)
      this.audio.hitMarker(impact.head)
      if(this.juice&&p.opts.motion)this.focusPulse=Math.max(this.focusPulse,impact.head?.043:.023)
    }else if(shielded)this.hud.blocked(t)
    else this.hud.miss()
    if(this.promote){
      this.promote=false
      if(this.op.run.promote(id,this.op.elapsed)){
        this.hp=Math.min(100,this.hp+20);this.audio.promotion()
        if(this.op.run.complete){this.finish();return}
        this.syncEquipment()
        this.status.notice(guns[this.gun].name+'　·　'+relayHint(this.gun),t,2.15)
      }else{
        this.status.notice('本段 '+this.op.run.legKills+' / 3　·　再击杀 '+(3-this.op.run.legKills)+' 人',t,.82)
        if(!this.ammo&&p.opts.autoReload)this.reload(at)
      }
    }else if(!this.ammo&&p.opts.autoReload)this.reload(at)
  }
  private down(e:Enemy){
    this.scanner.forget(e)
    e.alive=false;e.down=this.enemyTime
    const delay=this.op.campaign?(this.op.campaign.command&&e.id===6?Infinity:1.85-e.quality*.09):this.training?.92:this.op.mode==='guard'||this.op.mode==='siege'?Infinity:this.op.mode==='duel'?1.15:this.op.mode==='clash'?2:1.5
    e.respawn=this.enemyTime+delay;e.marker.visible=false
    this.clearLaser(e)
    if(this.lockTarget===e){this.lockTarget=undefined;this.lockHead=false}
    if(this.trigger===e)this.trigger=undefined
    if(this.op.writer===e.id){this.op.writer=0;this.op.writing=0;this.op.contested=false;this.status.notice('写入已打断',this.time)}
  }
  private damage(e:Enemy,value:number,head:boolean,shot?:Attack){
    if(!e.alive)return
    if(e.id===6&&this.op.bossStage){
      const run=this.op.run
      if(run.locked)return
      const floor=run.shieldFloor(e.maxHp!)
      if(floor>0&&e.hp-value<=floor){
        e.hp=floor;this.engageShield();return
      }
    }
    e.hp-=value;e.hit=1;e.flash=1;e.headHit=head
    e.kick.subVectors(e.root.position,this.camera.position).setY(0).normalize().multiplyScalar(.16)
    if(head&&e.kind==='sniper'&&e.target===0&&e.laserLock&&e.aimAt>this.enemyTime){
      this.holdFire(e,1.6)
      this.op.counters++
      this.status.notice('反狙成功　·　红线已解除',this.time,1.05)
    }
    if(this.op.drill?.hit(this.op.elapsed,e.id,head,e.hp<=0)){
      this.op.interceptions++
      e.root.visible=e.marker.visible=false
      this.audio.promotion()
    }
    if(this.rally?.leader===e&&(e.hp<=0||intercepts(this.enemyTime,this.rally.issued,head,false))){
      if(e.hp>0)this.holdFire(e,1.6)
      this.endRally(this.enemyTime)
    }
    if(e.hp>0){
      if(!this.training&&this.op.mode==='clash'&&e.target!==0&&this.time>=this.immunity&&Math.random()<.68){
        this.changeTarget(e,0);e.think=this.enemyTime+.85
      }
      return
    }
    this.down(e);this.hud.kill(head,this.time)
    const p=this.profile,op=this.op
    const rawAward=Math.round(cashFor(e.kind,head,op.streak,this.level('profit'),this.level('combo'),qualityGainAt(e.quality),this.level('bounty'))*(op.run.has('bounty')?1.45:1))
    op.frag(0,e.id,head)
    this.audio.kill(head);this.audio.streak(op.streak)
    if(this.training){
      this.hud.tally(op.streak,0)
      if(!op.drill)this.status.notice('靶标 '+String(e.id).padStart(2,'0')+'　'+(head?'爆头':'击破'),this.time)
      return
    }
    if(op.mode==='relay'&&shot?.direct)this.promote=true
    if(op.bossStage&&e.id===6)op.run.bossDown=true
    if(op.run.has('echo')&&this.hp>0&&!this.respawnAt){
      this.ammo=this.capacity()
      this.cancelReload()
    }
    const pay=op.payout(rawAward,e.id,head,shot)
    const {award,unlocked,kills}=creditKill(p,pay.award,head,op.streak,!!shot?.blade,this.gun)
    pier?.progress(head?'head':'kill')
    if(this.hp>0&&!this.respawnAt)this.hp=Math.min(100,this.hp+vampAt(this.level('vamp'))+(op.run.has('pulse')?17:0))
    if(this.level('clock')>=2)this.slowReady-=2
    if(this.level('clock')>=3&&this.slowUntil>this.time)this.slowUntil++
    this.hud.tally(op.streak,p.money,this.level('combo'))
    if(op.mode==='clash')this.status.feed(0,e.id,head,this.time)
    const label=op.bossStage&&e.id===6?'破潮者':(op.mode==='clash'?aliases[e.id]+' · ':'')+troops[e.kind].name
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
  }
  private ribbonTimeout=0
  private trail(from:T.Vector3,to:T.Vector3,color:number){
    if(!this.juice)return
    this.trailTimed(from,to,color,tracerLife)
  }
  private trailTimed(from:T.Vector3,to:T.Vector3,color:number,life:number,velocity?:T.Vector3){
    // At maximum RPM a fresh geometry and material per spark would churn
    // hundreds of GPU resources per second. Recycle the oldest effect first.
    let effect=this.spareTracers.pop()??(this.tracers.length>=64?this.tracers.shift():undefined)
    if(!effect){
      const material=new T.LineBasicMaterial({transparent:true,depthWrite:false})
      const line=new T.Line(new T.BufferGeometry(),material)
      this.scene.add(line);effect={line,until:0,life}
    }
    const {line}=effect
    line.geometry.setFromPoints([from,to]);line.geometry.computeBoundingSphere()
    line.visible=true;line.material.color.setHex(color);line.material.opacity=.82
    effect.life=life;effect.until=this.time+life;effect.velocity=velocity
    line.position.set(0,0,0)
    this.tracers.push(effect)
  }
  private spark(point:T.Vector3,head:boolean,armor:boolean){
    const motion=this.profile.opts.motion
    for(let i=0;i<(head?7:armor?5:3);i++){
      const angle=i*2.4+this.serial*1.83
      const speed=(head?2.45:1.72)+Math.sin(angle*4)*.73
      const v=right.clone().multiplyScalar(Math.cos(angle)*speed)
        .addScaledVector(up,Math.sin(angle)*speed+.68).addScaledVector(axis,-.8)
      const color=!i?0xffffff:head?0xffce4a:armor?0xff8146:0xffd89e
      this.trailTimed(point,point.clone().addScaledVector(v,.043),color,motion?.097+.021*(i%4):.064,motion?v:undefined)
    }
  }
  private clearLaser(e:Enemy){
    if(!e.laser)return
    e.laser.removeFromParent();e.laser.geometry.dispose();e.laser.material.dispose();e.laser=undefined
  }
  private holdFire(e:Enemy,delay:number){
    e.nextShot=Math.max(e.nextShot,this.enemyTime+delay)
    e.aimAt=0;e.laserLock=false;e.aimSpot=undefined
    this.clearLaser(e)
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
    const locked=e.aimAt-this.enemyTime<=sniperHold
    e.laser.material.color.setHex(locked?0xff2335:0xff763e)
    e.laser.material.opacity=locked?1:.38+p*.4
  }
  private expireTracers(all=false){
    for(let i=this.tracers.length-1;i>=0;i--){
      const effect=this.tracers[i],{line,until,life}=effect
      if(!all&&until>this.time){
        if(effect.velocity){
          const age=life-(until-this.time)
          line.position.copy(effect.velocity).multiplyScalar(age)
          line.position.y-=6.5*age*age
        }
        line.material.opacity=.82*(until-this.time)/life
        continue
      }
      line.visible=false;this.spareTracers.push(effect)
      this.tracers.splice(i,1)
    }
    if(all){
      for(const {line} of this.spareTracers){
        line.removeFromParent();line.geometry.dispose();line.material.dispose()
      }
      this.spareTracers.length=0
    }
  }
  private shotBy(e:Enemy,accurate=true){
    const o=aimPoint(e,false),to=this.camera.position
    if(this.space.occluded(o,to))return
    this.audio.enemyShot(e.kind,Math.max(.35,1/(1+distance(o,to)*.035)),this.pan(e.body))
    const spot=e.aimSpot??to
    // Cover always breaks the wind-up. A lateral step during a sniper's
    // final lock also beats the shot, even if the accuracy roll succeeded.
    const moved=e.kind==='sniper'?offSight(e.body,spot,to):distance(spot,to)>.84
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
    const damage=troops[e.kind].damage*(1+e.quality*.12)*(1-armorAt(this.level('armor')))
    this.trail(e.model.muzzle.getWorldPosition(vec),to,e.color)
    this.wound(e,damage,o)
  }
  private wound(e:Enemy,amount:number,origin:Vec){
    if(this.hp<=0||this.time<this.immunity)return
    const before=this.hp
    this.hp=Math.max(0,before-Math.max(1,amount*(this.op.run.has('shell')?.7:1)))
    this.op.damaged=true
    this.shake=Math.min(1,this.shake+.21)
    if(this.op.returns)this.incoming.record(this.time,e.id,before,this.hp)
    this.hud.hurt(this.time,before,this.hp)
    this.audio.hurt(this.pan(origin))
    this.hud.damageDirection(this.time,origin,this.camera,this.yaw,this.juice,before-this.hp)
    if(!this.hp&&this.op.run.has('rescue')&&!this.op.run.rescued){
      this.op.run.rescued=true;this.hp=60;this.immunity=this.time+2;this.incoming.clear()
      if(this.op.campaign?.frontier){this.op.campaign.state.rescued=true;this.save()}
      this.audio.promotion();this.status.notice('应急电源已消耗　·　恢复 60 HP',this.time,2)
      return
    }
    if(this.hp<=0){
      this.history.deaths++
      this.op.frag(e.id,0)
      this.clear(this.op.returns);this.save()
      if(this.op.returns){
        this.respawnAt=this.time+(this.op.mode==='duel'?1.65:2.3)
        const boss=e.id===6&&this.op.bossStage
        const advice={scout:'后撤拉开距离，贴身可用近战',soldier:'利用掩体，换侧探头',heavy:'绕开正面火力，优先瞄头',sniper:'红线锁定时横移或打头'}
        this.status.fall(boss?'首领':troops[e.kind].name,origin,this.camera,this.yaw,boss?'离开红区，进蓝圈破盾':advice[e.kind],this.incoming.recap(e.id))
        this.status.feed(e.id,0,false,this.time)
        this.hud.tally(0,this.profile.money,this.level('combo'))
        this.weapon.root.visible=false
      }
    }
  }
  private mark(e:Enemy){
    const leader=this.rally?.leader===e||this.op.drill?.target===e.id,marked=this.op.campaign?.marked===e.id
    const stunned=e.stunned>this.enemyTime
    e.marker.visible=e.alive&&(!leader||stunned)
    e.marker.material.color.setHex(stunned?0x4defff:leader?0xd083ff:marked?0xffbf42:e.color)
    e.marker.scale.setScalar(stunned?1.7:marked?1.8:1+e.quality*.14)
  }
  private pose(e:Enemy,dt:number,moving:boolean){
    const death=e.alive?0:clamp((this.enemyTime-e.down)/.44,0,1)
    e.root.visible=e.alive||this.enemyTime-e.down<.82
    if(!e.root.visible)return
    if(e.alive)this.mark(e)
    e.model.update({dt,time:this.enemyTime,move:moving?1:0,phase:this.enemyTime*5.2+e.id*.71,pitch:e.pitch,kick:e.fireKick,hit:e.hit,
      flash:this.juice&&this.profile.opts.flash?e.flash:0,headHit:e.headHit,death,qualityColor:e.color,qualityGlow:.077+e.quality*.037})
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
    if(t>=e.routeAt){
      // At a tight corner the nearest nav node can be our current position.
      // Select a useful leg rather than steering back onto that same node.
      e.waypoint=this.nav.canWalk(a,to)?to:this.nav.route(a,to).find(point=>flatDist(a,point)>.105)
      e.routeAt=t+.28+(e.id%3)*.041
    }
    const wp=e.waypoint
    if(!wp){this.space.move(a,0,0,dt,18);return false}
    const x=wp.x-a.x,z=wp.z-a.z,n=Math.hypot(x,z)
    if(n<.022){e.waypoint=undefined;e.routeAt=0;this.space.move(a,0,0,dt,18);return false}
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
  private endRally(t:number){
    const {leader,order,issued,until}=this.rally!
    this.rally=undefined
    this.mark(leader)
    // An abandoned flank must not outlive the call that selected it.
    for(const e of this.enemies){
      if(!e.plan||e.plan.retiring)continue
      e.plan.goal=undefined;e.plan.next=e.routeAt=0
    }
    if(t>=until||this.hp<=0)return
    if(t<issued){
      this.op.interceptions++
      this.counterBoost=true
      this.boostUntil=Math.max(this.boostUntil,this.time+boostTime)
      this.audio.promotion()
      this.status.notice('抢断'+order+'　·　射速 +25%　'+boostTime+' 秒',this.time,1.65)
    }else this.status.notice('指挥中断　·　敌方'+order+'解除',this.time,1.2)
  }
  private rallyOrder(t:number){
    const c=this.op.campaign!
    if(c.command||c.spec.index===0&&c.leg===0)return
    if(this.rally){
      const {leader,order,issued,until}=this.rally
      if(leader.alive&&leader.stunned<=t&&t<until)return t>=issued?order:undefined
      this.endRally(t)
    }
    if(t<this.rallyAt||this.op.player.kills<this.rallyKills||this.hp<=0)return
    // Only call from a clear line of sight. Never add a
    // spawn, interrupt an active sniper warning or steal the bounty target.
    let leader:Enemy|undefined
    let best=-Infinity
    for(const e of this.enemies){
      if(!e.alive||e.stunned>t||e.id===c.marked||e.laserLock||(e.lure&&e.lure.until>t))continue
      if(this.space.occluded(above(e.body,1.5),this.camera.position))continue
      const score=e.quality-flatDist(this.player,e.body)*.03
      if(score>best){leader=e;best=score}
    }
    if(!leader){this.rallyAt=t+.35;return}
    const order=callRally(this.orderRoll(),this.lastOrder)
    const issued=t+callTime
    this.lastOrder=order;this.rally={leader,order,issued,until:issued+orderTime}
    this.rallyAt=t+22+this.orderRoll()*8;this.rallyKills=this.op.player.kills+5
    this.holdFire(leader,callTime)
    this.mark(leader)
    this.audio.orderCall(this.pan(leader.body))
  }
  private squadMove(e:Enemy,d:number,covered:boolean,order?:Rally){
    const c=this.op.campaign!,t=this.enemyTime,plan=e.plan!,p=this.player
    if(c.command&&e.id===6)return
    const {post,wing}=tactic(c.spec.zone)
    const sniper=e.kind==='sniper'
    const forced=sniper&&d<7.5
    const hit=e.hit>0&&e.hp<e.maxHp!*(e.quality>=3?.72:.44)
    if(!plan.withdrew&&(hit||forced)&&!(post==='bridge'&&e.kind==='heavy')){
      plan.withdrew=true
      const cover=refuge(this.nav,e.body,p,forced||e.quality>=3)
      if(cover){
        plan.goal=cover;plan.next=t+1.65;plan.retiring=true;e.routeAt=0
      }
    }
    if(t<plan.next)return plan.goal
    if(plan.goal)e.routeAt=0
    plan.goal=undefined;plan.retiring=false;plan.next=t+1.25+(e.id%3)*.19
    if(order==='冲锋'||sniper)return
    // One blocking unit takes the shortest route to the objective,
    // leaving the remainder of the team free to pursue or flank.
    if(c.site>=0&&flatDist(p,this.site)<14&&
       (post==='rail'&&e.kind==='heavy'||post==='dam'&&e.id===1)){
      if(!this.inSite(e.body))plan.goal=this.site
      return plan.goal
    }
    if(e.id===2&&(post==='gate'||post==='dock'||post==='roof')){
      const door=this.routes.gates.find(g=>flatDist(p,g.position)<6.5)
      if(door&&flatDist(e.body,door.exit)<16)return plan.goal=door.exit
    }
    if(post==='dam'&&e.id===2){
      const pad=this.routes.pads.find(a=>flatDist(p,a.position)<8)
      if(pad&&flatDist(e.body,pad.position)<12)return plan.goal=pad.position
    }
    // Every attack has a direct pursuer. Other units commit to a flank
    // only when a teammate can cover, or on an explicit pincer order.
    if(d>6&&e.id!==1&&(order==='包抄'||covered&&(e.kind==='scout'||e.id%2===0))){
      const side=(e.id+c.leg)%2?1:-1
      plan.goal=flank(this.nav,e.body,p,side,wing)
    }
    return plan.goal
  }
  private ai(dt:number){
    const p=this.player,t=this.enemyTime,op=this.op,guard=op.mode==='guard',clash=op.mode==='clash'
    op.drill?.tick(op.elapsed)
    const c=op.campaign,region=c&&tactic(c.spec.zone),order=c&&this.rallyOrder(t)
    const support=c&&this.enemies.find(e=>e.alive&&e.stunned<=t&&(e.aimAt>t||e.fireKick>.08))
    const pressure=op.campaign?.assignment.pressure??(op.mode==='relay'?.85:op.mode==='siege'?.78+.048*op.run.cleared:guard?1+(op.round-1)*.115:op.mode==='duel'?(this.enemies[0].kind==='scout'?1.26:1.1):1)
    for(const e of this.enemies){
      if(op.drill){
        if(e.id!==op.drill.target){
          e.alive=e.root.visible=e.marker.visible=false
          continue
        }
        if(!e.alive){this.spawn(e,e.id-1);this.audio.orderCall(this.pan(e.body))}
      }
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
        continue
      }else if(e.stunned)e.stunned=0
      if(e.lure&&t<e.lure.until){
        e.aimAt=0;e.laserLock=false;this.clearLaser(e)
        const bait=e.lure.point
        const moving=flatDist(e.body,bait)>1.8&&this.advance(e,bait,troops[e.kind].speed*.87,dt)
        e.root.position.copy(e.body);e.root.rotation.y=yawTo(e.body,bait)
        this.pose(e,dt,moving);continue
      }
      this.selectTarget(e)
      const foe=e.target>0?this.enemies[e.target-1]:undefined
      const vacant=e.target<0||(!foe&&this.hp<=0)
      if(vacant){e.aimAt=0;this.clearLaser(e);this.pose(e,dt,false);continue}
      const target=foe?.body??p,eye=foe?above(target,1.24):this.camera.position
      const d=flatDist(e.body,target),troop=troops[e.kind]
      const blocked=this.space.occluded(above(e.body,1.26),eye)
      const covered=!!support&&support!==e
      const speed=troop.speed*this.difficulty*(1+e.quality*.05)*pressure*
        (c?pace(c.spec.zone,e.kind,e.hp<e.maxHp!*.5,covered,order):1)
      const range=troop.range*(clash?1.24:guard?1.06:1)
      const preferred=e.kind==='sniper'?region?.sniper??15:e.kind==='scout'?3.6:order==='冲锋'?3.8:6.8
      const siteDist=flatDist(e.body,this.site)
      const inSite=guard&&this.inSite(e.body)
      let moving=false
      // Front runners commit to the point. The two covering units can fire
      // from outside, then take over if the breach team falls.
      const pushing=guard&&(e.id<=3||op.remaining<27||!this.enemies.slice(0,3).some(a=>a.alive))
      const scavenge=clash||region?.post==='station'&&e.id!==6&&e.hp<e.maxHp!*.42
      const recover=scavenge&&this.supplies&&e.hp<(e.maxHp??100)*.42?this.supplies.refuge(e.body,this.time):undefined
      const move=c&&!recover?this.squadMove(e,d,covered,order):undefined
      if(recover){
        moving=this.advance(e,recover,speed*1.06,dt)
      }else if(move&&flatDist(e.body,move)>.35){
        moving=this.advance(e,move,speed,dt)
      }else if(move&&e.plan?.retiring){
        this.space.move(e.body,0,0,dt,18)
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
      if(scavenge&&this.supplies){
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
      if(e.aimSpot&&e.aimAt-t>(e.kind==='sniper'?sniperHold:.065))Object.assign(e.aimSpot,{x:eye.x,y:eye.y,z:eye.z})
      if(!foe&&e.kind==='sniper'&&!e.laserLock){e.laserLock=true;this.audio.sniperLock()}
      if(!foe)this.laser(e,false)
      if(t>=e.aimAt){
        const accuracy=clamp(troop.aim*(.84+this.difficulty*.08+e.quality*.025)*clamp(1-d/range*.28,.62,1)*pressure*(guard?.81:1),.18,.97)
        e.nextShot=t+troop.interval*(1+Math.random()*.35)/pressure*(this.time<(e.boostUntil??0)?.8:1);e.aimAt=0;e.fireKick=1
        if(order==='齐射')e.nextShot=t+(e.nextShot-t)*.71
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
    this.reloadIntent=undefined
    this.throwing=true;this.controls.right=false;this.inspectUntil=this.burst=0
  }
  releaseThrow(){
    if(!this.throwing||this.inBreak||this.finished||this.hp<=0||this.gear<0)return
    this.throwing=false
    this.immunity=0
    this.gadgets.launch(this.camera.position,this.camera.getWorldDirection(axis),this.time,this.gear)
    this.deviceReady=this.time+(this.training?2.6:ordnance[this.gear].cooldown*weaponTech(this.profile.ops.field.rank).cooldown*(this.op.run.has('spark')?.5:1))
    this.fireAt=Math.max(this.fireAt,this.time+.18)
    if(this.loading)this.loading.fireFloor=Math.max(this.loading.fireFloor,this.time+.18)
    this.audio.throwDevice()
  }
  private tickGadget(){
    const tech=weaponTech(this.profile.ops.field.rank)
    const t=this.time,impact=this.gadgets.update(t,this.player)
    if(impact){
      const {center,kind}=impact
      this.audio.deploy()
      if(kind!==2){
        let n=0
        for(const e of this.enemies){
          if(!e.alive||!pulseAt(this.space,center,e.body,kind))continue
          const chief=this.op.bossStage&&e.id===6
          if(kind===0){
            if(chief)continue
            e.lure={until:this.enemyTime+tech.lure,point:center}
            e.waypoint=undefined;e.routeAt=0
          }else{
            e.stunned=this.enemyTime+(chief?1:3+tech.extraStun)
            if(chief)this.boss?.freeze(this.enemyTime,e.stunned)
          }
          e.aimAt=0;e.laserLock=false;this.clearLaser(e);n++
        }
        if(n){
          this.op.tacticalUntil=this.op.elapsed+6
          this.status.notice((kind?'干扰生效':'诱导转向')+'　× '+n,t,1.25)
        }else this.status.notice('装置落地 · 范围内无有效目标',t,1)
      }else this.status.notice('进入绿色修复区　·　每秒恢复 '+(2*tech.heal)+' HP',t,2.15)
    }
    const heal=this.gadgets.repair
    if(heal&&heal.next<=t){
      heal.next+=.5
      if(this.hp>0&&pulseAt(this.space,heal.center,this.player,2)){
        if(this.hp<100)this.op.tacticalUntil=this.op.elapsed+6
        this.hp=Math.min(100,this.hp+tech.heal)
      }
    }
  }
  private beaconSite=-1
  private supportPaid=0
  private campaignBeacon(){
    const c=this.op.campaign!
    this.beaconSite=c.site
    this.beacon!.root.visible=c.site>=0
    if(c.site>=0){
      this.site=this.space.point(this.map.sites[c.site])
      this.beacon!.place(this.site)
    }else $('site-pin').hidden=true
  }
  private campaignStart(initial=false){
    const o=this.op,c=o.campaign!,r=o.run
    if(!initial){
      this.hp=Math.min(100,this.hp+32)
      this.ammo=this.capacity();this.loading=undefined;this.burst=this.fireAt=this.deviceReady=0
      this.gadgets.reset();this.trigger=this.lockTarget=undefined
    }
    this.immunity=this.time+1.5
    for(const e of this.enemies){
      e.alive=false;e.down=-10;e.respawn=Infinity;e.marker.visible=e.root.visible=false
      this.clearLaser(e)
    }
    this.campaignBeacon()
    this.rally=undefined;this.rallyAt=this.enemyTime+13;this.rallyKills=o.player.kills+4
    // Rotate the five existing meshes into the new formation. Physical
    // hitboxes and weapons follow the kind; target IDs remain stable.
    const pool=formation(c.spec.zone,c.spec.slot,c.leg)
    for(let i=0;i<5;i++){
      const e=this.enemies[i],want=classes[pool[i]]
      if(e.kind===want)continue
      const reserve=this.enemies.find((a,k)=>k>i&&k<5&&a.kind===want)!
      const model=e.model
      e.model=reserve.model;reserve.model=model
      reserve.kind=e.kind;e.kind=want
      e.root.add(e.model.root);reserve.root.add(reserve.model.root)
    }
    for(const e of this.enemies){
      if(c.command?e.id!==6&&e.id>1+Math.floor(c.spec.zone/4):e.id>c.assignment.count)continue
      this.spawn(e,e.id-1)
      e.nextShot+=e.id*.15
    }
    if(c.command){
      this.boss!.start(this.enemyTime,c.spec.zone)
      this.status.notice(tactic(c.spec.zone).boss+'　·　避开红区，进蓝圈破盾',this.time,3)
    }else{
      if(initial&&!c.leg){
        const opener=this.enemies[0].body
        this.yaw=yawTo(this.player,opener);this.pitch=pitchTo(above(this.player,1.55),above(opener,1.32))
      }
      if(initial)this.status.notice(!c.spec.index&&!c.leg?'击杀续接 7 秒　·　爆头或快杀提速 20%':c.spec.code+'　'+c.spec.name+'　·　'+tactic(c.spec.zone).title,this.time,2.65)
      if(r.chosen.length<c.needsDraft){
        // The same checkpoint deals the same three cards after reopening.
        let seed=(c.spec.index+1)*97+c.leg
        r.deal(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),this.gear>=0)
        this.clear();this.front.draft(o,this.hp)
      }
    }
    this.hud.tally(o.streak,this.profile.money,this.level('combo'))
  }
  private resolveCampaign(dt:number){
    const o=this.op,c=o.campaign!,command=c.command
    if(this.respawnAt||this.hp<=0){if(c.frontier)c.state.seconds+=dt;return}
    if(!command&&this.beaconSite!==c.site)this.campaignBeacon()
    const ready=c.tick(dt,this.player.ground&&this.inSite(this.player),o.run.bossDown)
    if(c.totalSupport>this.supportPaid){
      const gain=Math.min(100-this.hp,(c.totalSupport-this.supportPaid)*8)
      this.hp+=gain;this.supportPaid=c.totalSupport
      this.status.notice('支援完成　·　提速 20%'+(gain?'　修复 '+Math.ceil(gain)+' HP':'')+(c.support<=3?'　任务奖 +6%':''),this.time,1.45)
    }
    if(c.command&&!command){this.campaignStart();return}
    if(ready){
      const cash=o.completePhase()
      if(c.done){this.audio.promotion();this.finish();return}
      this.audio.round(true)
      this.campaignStart()
      this.status.notice('第 '+c.leg+' 段完成　+'+money(cash)+'　·　'+c.objective,this.time,3.1)
      this.save()
    }else if(!command&&this.beaconSite!==c.site){
      this.audio.promotion();this.campaignBeacon()
      if(!c.support&&c.ratio<1)this.status.notice(c.side>=0?'目标完成　·　支援可提速并修复装甲':'接线成功　·　前往 '+'ABC'[c.site]+' 点',this.time)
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
    this.status.notice(run.finalWave?'首领「破潮者」　·　离开红圈避开狙击':'第 '+(stage+1)+' 波　·　'+run.wave.name+'　/　清除全部机兵',this.time,2.4)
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
    if(!this.op.bossStage||!this.boss)return
    const e=this.enemies[5],p=this.player,r=this.op.run
    this.boss.flashes=this.juice&&this.profile.opts.flash
    if(r.locked&&r.breakShield(this.inSite(p)&&p.ground,dt)){
      this.beacon!.root.visible=false
      $('site-pin').hidden=true
      this.audio.promotion()
      this.status.notice('护盾瓦解　·　现在攻击破潮者',this.time,1.4)
    }
    const action=this.boss.update(this.enemyTime,e.body,p,this.space.floor(p.x,p.z,p.y+.25),e.alive,e.hp<e.maxHp!*.5,r.broken,!!this.op.campaign&&r.locked)
    if(!action)return
    if(action.warning){this.audio.warning(true);return}
    const muzzle=aimPoint(e,false),hit=this.boss.danger(p,action.point)
    const target=hit?this.camera.position:new T.Vector3(action.point.x,action.point.y+.8,action.point.z)
    const path=target.clone().sub(muzzle),len=path.length()
    const wall=this.space.ray(muzzle,path.normalize(),len)
    this.trail(muzzle,muzzle.clone().addScaledVector(path,wall),0xff8f66)
    this.audio.enemyShot('sniper',.95,this.pan(e.body))
    if(this.time<this.immunity)return
    if(hit&&wall>=len-.002){
      this.wound(e,38,e.body)
      this.status.notice('狙击命中　·　'+this.boss.warning,this.time,1.5)
    }else this.status.notice('已避开狙击',this.time,.84)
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
    this.front.dismiss();this.audio.promotion()
    const c=this.op.campaign
    if(c){
      if(c.frontier)c.state.picks=this.op.run.chosen.map(d=>d.code)
      this.status.notice('已装配 '+pick.name+'　·　'+c.objective,this.time,2.4)
      this.save();return
    }
    this.waveStart()
  }
  private resetPlayer(){
    this.clear(this.respawnAt>0);this.incoming.clear()
    this.hp=100;this.immunity=this.time+1.35;this.respawnAt=0
    this.ammo=this.capacity();this.rounds={};this.chamber={};this.boostUntil=0;this.counterBoost=false
    this.loading=undefined
    this.fireAt=this.swapUntil=this.inspectUntil=this.slowUntil=this.dashUntil=0
    this.weaponKick=this.fireWarmup=this.recoilYaw=this.recoilPitch=this.ads=this.crouch=this.eyeCrouch=this.shake=this.f=this.r=this.focusPulse=this.tuck=0
    this.canJumpAgain=false;this.lastHeld=-1;this.hud.miss(true);this.hud.reload(this.time,undefined,true)
    this.hud.tally(0,this.profile.money,this.level('combo'))
    this.updateCamera(0)
  }
  private resetTuning(){
    // Preserve pose and held aim for an A/B comparison. A new magazine must
    // never inherit a queued burst, lock or cooldown from the previous kit.
    this.loading=undefined;this.rounds={};this.chamber={};this.tap.clear()
    this.serial=this.savedTenths=this.burst=this.fireAt=this.swapUntil=this.redirectAt=0
    this.pendingGun=this.reloadIntent=undefined
    this.lastHeld=-1;this.ammo=this.capacity()
    this.fireWarmup=this.weaponKick=this.recoilYaw=this.recoilPitch=0
    this.dashReady=this.slowReady=this.dashUntil=this.slowUntil=0
    this.canJumpAgain=this.lockHead=false;this.trigger=this.lockTarget=undefined
    this.lockRolls=new WeakMap();this.scanner.clear()
    this.hud.miss(true);this.hud.reload(this.time,undefined,true)
    this.syncEquipment();this.updateCamera(0)
  }
  private resetRange(practice=false){
    const facePaper=!practice&&!this.op.drill&&this.bench!.sheet>=0
    if(practice)this.bench!.select(false)
    this.bench?.clear()
    this.resetPlayer();this.gadgets.reset();this.deviceReady=0
    const o=this.op
    o.resetLife();o.shots=o.hits=o.quickLoads=o.interceptions=o.totalDamage=o.top=o.bestHeads=o.multi=o.elapsed=0
    this.bladeReady=0;this.travel.reset();this.expireTracers(true);this.marks.clear()
    o.drill=practice?new InterceptDrill():undefined
    this.resetTuning()
    for(const r of o.rows){r.kills=r.deaths=r.heads=0}
    Object.assign(this.player,this.space.point(this.map.a[0]),{ground:true,vy:0})
    this.yaw=facePaper?Math.PI:0;this.pitch=this.immunity=this.enemyTime=0
    this.updateCamera(0)
    for(const e of this.enemies){
      if(!practice)this.spawn(e,e.id-1)
      else{e.alive=e.root.visible=e.marker.visible=false;e.down=-10;e.respawn=Infinity}
    }
    this.status.notice(practice?'每靶 2.6 秒　·　打头或击破，越快分越高':'靶位与训练记录已重置',this.time,1.9)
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
    if(this.op.drill?.done||this.comparing){this.updateView(0);return}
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
      if(this.pendingGun&&!this.swing&&!this.throwing)this.drawPending()
      if(this.loading&&this.time+1e-8>=this.loading.end){
        if(this.loading.saved>0){
          this.op.quickLoads++
          this.hud.loaded(this.time,this.loading.saved)
        }
        this.loading=undefined;this.ammo=this.capacity();this.audio.reloadEnd()
      }
      this.move(dt);this.updateCamera(dt)
      const gift=this.supplies?.take(this.player,this.time,this.hp,100,this.boostUntil)
      if(gift){
        if(!gift.heal)this.counterBoost=false
        this.status.notice(gift.heal?'修复　+'+(gift.hp-this.hp)+' HP':'超频　·　射速提升 25%',this.time,1.4)
        this.boostUntil=gift.boost;this.hp=gift.hp;this.audio.shift()
      }
    }
    const step=dt-.7*during(this.slowUntil,this.time,dt)
    this.enemyTime+=step
    this.tickGadget()
    this.ai(step)
    if(this.boss&&this.hp>0)this.tickBoss(dt)
    if(!this.respawnAt&&this.hp>0&&this.swing)this.slash()
    if(this.reloadIntent&&this.time>this.reloadIntent.until)this.reloadIntent=undefined
    if(!this.respawnAt&&this.hp>0&&!this.swing&&!op.drill?.done){
      if(this.reloadIntent&&!this.pendingGun){
        if(this.reloadIntent.gun===this.gun)this.reload()
        this.reloadIntent=undefined
      }
      for(let n=0;n<2;n++){
        // A queued tap expires against the instant the chamber became ready,
        // even when a long frame straddles both readiness and expiry.
        const buffered=this.tap.pending(Math.max(this.time-dt,this.fireAt))
        if(!(this.controls.left||this.controls.keys.has('Enter')||this.burst||buffered||this.autoFire()))break
        const previous=this.serial
        this.shoot(dt)
        if(this.fireAt>this.time+1e-8||this.serial===previous||this.finished||op.drill?.done)break
      }
    }
    if(op.campaign)this.resolveCampaign(dt)
    else if(op.mode==='guard')this.resolveGuard(step)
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
    this.beacon?.dispose();this.orderMark?.dispose();this.supplies?.dispose();this.blade?.dispose();this.status.dispose();this.hud.dispose()
    this.fieldMap?.dispose();this.arrows?.dispose();this.contacts.dispose();this.marks.dispose();this.weapon.dispose();this.world.dispose();this.scene.clear()
    this.audio.dispose()
  }
}
