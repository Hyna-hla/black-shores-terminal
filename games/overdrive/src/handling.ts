import type {Gun,WeaponId} from './catalog'
import {clamp,type Body,type Space} from './space'

// Seconds to 90% ADS, draw time, moving spread, and recoil recovery (s⁻¹).
export const handling={
 pistol: {ads:.078,draw:.18,moving:.10,recovery:19},
 smg:    {ads:.084,draw:.20,moving:.14,recovery:17},
 rifle:  {ads:.112,draw:.24,moving:.46,recovery:15},
 shotgun:{ads:.106,draw:.26,moving:0,recovery:12},
 burst:  {ads:.119,draw:.25,moving:.34,recovery:17},
 rail:   {ads:.174,draw:.33,moving:.88,recovery:10},
 lmg:    {ads:.155,draw:.32,moving:.76,recovery:13},
 cannon: {ads:.144,draw:.30,moving:.48,recovery:11}
} as const satisfies Record<WeaponId,{ads:number;draw:number;moving:number;recovery:number}>

// Match the number of pixels moved near the reticle across different optics.
export const lookScale=(sensitivity:number,fov:number,base:number)=>
 .0016*sensitivity*Math.tan(fov*Math.PI/360)/Math.tan(base*Math.PI/360)

export const during=(end:number,now:number,dt:number)=>clamp(end-now+dt,0,dt)

// Carry only the fraction of this step by which the previous shot was late.
// An idle trigger or an interrupted reload must never accumulate a salvo.
export const shotTime=(now:number,ready:number,dt:number)=>
 ready>0&&now-ready<=dt+1e-7?ready:now

// Integrate each axis over the actual time slice. Ground movement has no
// input lag. Air control preserves takeoff momentum through a short turn.
export class Travel{
 private vx=0
 private vz=0
 private runUp=0
 private ready=0
 private glideX=0
 private glideZ=0
 private elapsed=.5
 get sliding(){return this.elapsed<.5}
 get pose(){return this.sliding?Math.sin(this.elapsed*Math.PI*2):0}
 canSlide(t:number){return !this.sliding&&this.runUp>=1&&t>=this.ready}
 clear(){this.vx=this.vz=0;this.stopSlide()}
 reset(){this.clear();this.ready=0}
 stopSlide(){this.runUp=0;this.elapsed=.5}
 running(dx:number,dz:number,eligible:boolean){
   if(this.sliding)return
   const moved=Math.hypot(dx,dz)
   if(!eligible||moved<.001){this.runUp=0;return}
   this.runUp+=moved
   this.glideX=dx/moved;this.glideZ=dz/moved
 }
 slide(t:number){
   if(!this.canSlide(t))return false
   this.runUp=this.elapsed=0;this.ready=t+1.35
   return true
 }
 coast(space:Space,p:Body,dt:number,height:number,scale:number){
   const slice=Math.min(dt,.5-this.elapsed)
   if(slice<=0)return 0
   // Integrate linear friction over the slice, including the last partial frame.
   const dist=(11.8-13.2*(this.elapsed+slice*.5))*scale*slice
   const x=p.x,z=p.z
   this.step(space,p,slice,this.glideX*dist/slice,this.glideZ*dist/slice,height)
   this.elapsed+=slice
   if(!p.ground||Math.hypot(p.x-x,p.z-z)<dist*.35)this.stopSlide()
   return slice
 }
 step(space:Space,p:Body,dt:number,x:number,z:number,height:number,dashing=false){
   if(dt<=0)return
   const decay=p.ground||dashing?0:Math.exp(-dt*14)
   const glide=p.ground||dashing?0:(1-decay)/14
   const dx=x*dt+(this.vx-x)*glide,dz=z*dt+(this.vz-z)*glide
   this.vx=x+(this.vx-x)*decay;this.vz=z+(this.vz-z)*decay
   // Space.move applies end-of-step gravity. Sample the middle of the
   // parabolic arc instead and retain any floor/ceiling collision response.
   const halfGravity=9*dt
   p.vy+=halfGravity
   space.move(p,dx,dz,dt,18,.365,height)
   if(!p.ground&&p.vy!==0)p.vy-=halfGravity
   if(dashing)this.clear()
 }
}

export class InputWindow{
 private until=-1
 constructor(private seconds:number){}
 press(t:number){this.until=t+this.seconds}
 pending(t:number){return t<=this.until+1e-8}
 clear(){this.until=-1}
}

// A second press can shorten the return stroke. The weapon's existing
// cycle, draw and gadget locks are independent of magazine insertion.
export class ReloadCycle {
 readonly open:number
 readonly close:number
 readonly timed:boolean
 end:number
 private pressed?:number
 constructor(readonly start:number,readonly duration:number,public fireFloor:number){
   this.end=start+duration
   const half=clamp(duration*.11,.09,.16)
   this.open=start+duration*.56-half
   this.close=start+duration*.56+half
   this.timed=duration>=.55&&fireFloor<=this.end-.08
 }
 get saved(){return this.start+this.duration-this.end}
 state(t:number){
   if(this.saved>0)return 'snap'
   if(this.pressed!==undefined&&this.pressed<this.open)return 'early'
   return t<this.open?'wait':t<=this.close?'ready':'late'
 }
 tap(t:number){
   if(!this.timed||this.pressed!==undefined||t>=this.end)return false
   this.pressed=t
   if(this.state(t)!=='ready')return false
   if(this.fireFloor>this.end-.08)return false
   this.end=Math.max(this.fireFloor,t+Math.min(.14,this.duration*.11))
   return true
 }
 progress(t:number){
   const linear=clamp((t-this.start)/this.duration,0,1)
   if(this.pressed===undefined||!this.saved||t<this.pressed)return linear
   // Keep hands and magazine continuous on the frame of the second press.
   const fraction=(this.pressed-this.start)/this.duration
   return fraction+(1-fraction)*clamp((t-this.pressed)/(this.end-this.pressed),0,1)
 }
}
export function cone(gun:Gun,id:WeaponId,ads:number,scoped:boolean,steady:number,heat:number,moving=0,air=false,crouch=0){
 if(gun.pellets)return gun.spread
 if(id==='rail'&&scoped)return 0
 if(id==='pistol'){
  const speed=Math.min(2,Math.max(0,moving))
  const movePenalty=speed>0?(.018*Math.min(1,speed)+.024*Math.max(0,speed-1))*(1-.25*crouch):0
  const airPenalty=air?.055:0
  const bloom=gun.spread*2.6*Math.min(1,heat*2.2)
  return steady*(1-.45*ads)*(bloom+movePenalty+airPenalty)
 }
 if(id==='cannon'&&scoped&&heat<.01&&moving<.04&&!air)return 0
 const travel=handling[id].moving*(Math.min(moving,1.65)+(air?.75:0))
 const cold=id==='rail'?.8:id==='burst'?.10:id==='rifle'?.14:.30
 const bloom=cold+(1-cold)*clamp(heat*2.2,0,1)
 return gun.spread*steady*(1-.69*ads)*(bloom+travel)*(1-.22*crouch)
}
// A manual correction first cancels outstanding kick. The weapon settles
// only the uncorrected remainder, so dragging down does not double-count.
export function compensate(kick:number,input:number){
 return Math.sign(kick)!==Math.sign(input)?Math.sign(kick)*Math.min(Math.abs(input),Math.abs(kick)):0
}
