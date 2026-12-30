import {above,clamp,copy,flatDist,type Nav,type Vec} from './space'
import type {Kind} from './catalog'

// The letters in a squad refer to existing, preloaded models. The sixth
// socket is reserved for the commander and never joins a normal rotation.
export type Strike='circle'|'lane'|'bar'|'cross'|'ring'
type Plan={
  title:string;tip:string;boss:string;squad:string
  attack:readonly [Strike,Strike,Strike]
  wing:number;sniper:number;post:'cargo'|'street'|'ridge'|'gate'|'rail'|'station'|'dock'|'bridge'|'dam'|'roof'
}
const plans:readonly Plan[]=[
  {title:'货台交叉火力',tip:'一人压中路，一人绕货箱。先截住近身游骑兵。',boss:'潮门落锚',squad:'scssh',
    attack:['circle','circle','lane'],wing:3.4,sniper:14,post:'cargo'},
  {title:'街巷夹击',tip:'游骑兵从两翼提速包抄。退上天桥拉开距离。',boss:'霓虹封街',squad:'ccssl',
    attack:['bar','lane','bar'],wing:6.8,sniper:15,post:'street'},
  {title:'雪线狙击',tip:'狙击手会退回远端架枪。沿雪道靠近，红线锁定后横移。',boss:'雪崩射线',squad:'lsclh',
    attack:['lane','lane','cross'],wing:4.2,sniper:20,post:'ridge'},
  {title:'回廊伏兵',tip:'侧翼小队会封堵传送门出口。过门前清掉附近守卫。',boss:'回廊花环',squad:'csclh',
    attack:['ring','circle','ring'],wing:5.6,sniper:15,post:'gate'},
  {title:'铁轨重列',tip:'重装兵直扑蓝圈，副手从铁轨两侧压上。优先处理前排。',boss:'矿道横断',squad:'hhcsl',
    attack:['bar','bar','cross'],wing:5.1,sniper:16,post:'rail'},
  {title:'深舱救援',tip:'受伤机兵会争抢修复站。用标本舱遮挡，切断撤退路线。',boss:'深海回压',squad:'shlcs',
    attack:['ring','bar','circle'],wing:4.8,sniper:16,post:'station'},
  {title:'舷侧追猎',tip:'狙击手掩护游骑兵突进。躲开红线后，留意传送门一侧。',boss:'双轨对撞',squad:'lchcs',
    attack:['lane','ring','cross'],wing:7.5,sniper:18,post:'dock'},
  {title:'炉桥强攻',tip:'负伤重装兵会加速压上。从桥下绕过他们的火力线。',boss:'熔芯裂隙',squad:'hschl',
    attack:['cross','circle','bar'],wing:4.6,sniper:14,post:'bridge'},
  {title:'泵站封锁',tip:'前排抢占信标，侧翼卡住架枪位。借高差越过封锁。',boss:'溢洪截流',squad:'shclh',
    attack:['bar','cross','ring'],wing:6.6,sniper:18,post:'dam'},
  {title:'天台轮防',tip:'外圈伏兵和狙击组轮换进攻。击破紫标指挥官解除协同。',boss:'暮星矩阵',squad:'hlcsh',
    attack:['cross','ring','lane'],wing:7.8,sniper:19,post:'roof'}
]
export const tactic=(zone:number)=>plans[zone]??plans[0]
export function formation(zone:number,slot:number,leg:number){
  const squad=tactic(zone).squad
  // Rotate the front pair, then bring the reserves forward. This keeps
  // the underlying rig set constant without exceeding the phase cap.
  const start=([0,1,3,2,4,0][slot]+[0,2,4,1,3][leg])%5
  const order=slot%2? [0,2,1,4,3]:[0,1,2,3,4]
  return order.map(i=>squad[(start+i)%5]).join('')+'h'
}

export type Rally='冲锋'|'包抄'|'齐射'
export type Order<T>={leader:T;order:Rally;issued:number;until:number}
export const callTime=2.6,orderTime=8.5,boostTime=5
// The same deadline and qualifying hits apply on the quay and in a live call.
export const intercepts=(now:number,issued:number,head:boolean,down:boolean)=>
  now<issued&&(head||down)

// Fixed order so runs with different weapons are directly comparable.
// Only the current target is exposed. A miss never blocks the next one.
const lanes=[1,2,3,4,1,5,2,6,3,5,4,6]
export class InterceptDrill {
  readonly total=lanes.length
  target=0
  readonly results:{points:number;head:boolean;seconds:number}[]=[]
  get completed(){return this.results.length}
  successes=0
  heads=0
  points=0
  until=0
  last=0
  private next=.6
  get done(){return this.completed===this.total}
  tick(t:number){
    if(this.done)return
    if(this.target&&t>=this.until)this.resolve(this.until,0)
    if(!this.target&&!this.done&&t>=this.next){
      this.target=lanes[this.completed]
      this.until=t+callTime
    }
  }
  hit(t:number,id:number,head:boolean,down:boolean){
    if(!this.target||id!==this.target||!intercepts(t,this.until,head,down))return false
    this.successes++
    if(head)this.heads++
    const speed=Math.round(25*clamp((this.until-t)/callTime,0,1))
    this.resolve(t,60+(head?15:0)+speed,head)
    return true
  }
  private resolve(t:number,points:number,head=false){
    this.last=points;this.points+=points
    this.results.push({points,head,seconds:t-this.until+callTime})
    this.target=0;this.next=t+.48
  }
}
export const sniperHold=.32
// Movement along the shot cannot evade it. Measure the offset across
// the locked firing lane and the change in eye height in the same plane.
export function offSight(shooter:Vec,spot:Vec,eye:Vec){
  const x=spot.x-shooter.x,z=spot.z-shooter.z
  const side=((eye.x-spot.x)*z-(eye.z-spot.z)*x)/Math.max(.001,Math.hypot(x,z))
  return Math.hypot(side,eye.y-spot.y)>.84
}
const signals:Rally[]=['冲锋','包抄','齐射']
export function callRally(roll:number,last?:Rally){
  // Vary tactical orders without consuming a reward roll or granting
  // additional paid kills. No consecutive repetitions.
  const choices=signals.filter(q=>q!==last)
  return choices[Math.min(choices.length-1,Math.floor(roll*choices.length))]
}

export function pace(zone:number,kind:Kind,wounded:boolean,covered:boolean,rally?:Rally){
  const post=tactic(zone).post
  if(rally==='冲锋')return 1.26
  if(kind==='scout'&&(post==='roof'||covered&&(post==='street'||post==='dock')))return 1.19
  if(kind==='heavy'&&wounded&&post==='bridge')return 1.32
  return 1
}

// A flanker pursues a point on the player's near side, never a mirror of
// their live input. The caller commits to that point for a short interval.
export function flank(nav:Nav,body:Vec,target:Vec,side:number,width:number){
  const d=flatDist(body,target)
  if(d<6)return
  const x=(body.x-target.x)/d,z=(body.z-target.z)/d
  const near=Math.min(4,d*.4)
  for(const offset of [width,width*.58]){
    const n=nav.nearest({x:target.x+x*near+side*z*offset,y:target.y,z:target.z+z*near-side*x*offset})
    if(!n||Math.abs(n.y-target.y)>2.7||flatDist(n,body)<1.1||flatDist(n,body)>d+1.5)continue
    // The nearest point can be a disconnected ledge. Advance only to a
    // locally reachable approach; conventional pursuit handles fallback.
    if(nav.canWalk(body,n))return copy(n)
  }
}
// Bounded local probes, only on the first low-health hit of a life.
// Require real line-of-sight cover and a walkable escape path, on the
// current deck. Snipers under pressure can also backpedal in open lanes.
export function refuge(nav:Nav,body:Vec,target:Vec,backstep=false){
  const d=flatDist(body,target)
  if(d<.1)return
  const x=(body.x-target.x)/d,z=(body.z-target.z)/d,eye=above(target,1.42)
  let exit:Vec|undefined
  for(const [back,side] of [[1.4,2.3],[1.4,-2.3],[.3,3.7],[.3,-3.7],[3.6,0],[3.2,2.5],[3.2,-2.5]]){
    const n=nav.nearest({x:body.x+x*back+z*side,y:body.y,z:body.z+z*back-x*side})
    if(!n||Math.abs(n.y-body.y)>.8||flatDist(n,body)<1.15||!nav.canWalk(body,n))continue
    if(nav.space.occluded(above(n,1.26),eye))return copy(n)
    if(backstep&&flatDist(n,target)>d+2)exit=n
  }
  return exit&&copy(exit)
}

// The same dimensions drive both the warning meshes and the impact test.
export const strikeSize={circle:3.45,inner:2.15,outer:5.8,halfLength:10,lane:1.95,cross:1.45}
export const warnings:Record<Strike,string>={
  circle:'狙击锁定　移出红圈',lane:'纵向封锁　撤出红带',bar:'横向封锁　越过红带',
  cross:'十字封锁　斜向闪避',ring:'环形封锁　退入圆心或离开外环'
}
export function strikePattern(zone:number,broken:number,salvo:number):Strike{
  if(zone<0)return 'circle'
  const pattern=tactic(zone).attack
  return pattern[(Math.min(2,broken)+(salvo%2&&broken===2?1:0))%3]
}
export function strikeHits(shape:Strike,body:Vec,center:Vec,yaw:number){
  if(Math.abs(body.y-center.y)>=1.9)return false
  const dims=strikeSize,dx=body.x-center.x,dz=body.z-center.z
  if(shape==='circle')return Math.hypot(dx,dz)<=dims.circle
  if(shape==='ring'){
    const radius=Math.hypot(dx,dz)
    return radius>=dims.inner&&radius<=dims.outer
  }
  const x=Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw))
  const z=Math.abs(dx*Math.sin(yaw)+dz*Math.cos(yaw))
  if(shape==='cross')return Math.min(x,z)<=dims.cross&&Math.max(x,z)<=dims.halfLength
  return x<=dims.lane&&z<=dims.halfLength
}
