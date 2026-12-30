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
 clear(){this.vx=this.vz=0}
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
export function cone(gun:Gun,id:WeaponId,ads:number,scoped:boolean,steady:number,heat:number,moving=0,air=false,crouch=0){
 if(gun.pellets)return gun.spread
 if(id==='rail'&&scoped)return 0
 if(id==='pistol')return gun.spread*steady*(1-.55*ads)*(Math.min(1,heat*2.2)+.55*Math.min(1,moving)+(air?1.5:0))
 if(id==='cannon'&&scoped&&heat<.01&&moving<.04&&!air)return 0
 const travel=handling[id].moving*(Math.min(moving,1)+(air?.75:0))
 const cold=id==='rail'?.8:id==='burst'?.10:id==='rifle'?.14:.30
 const bloom=cold+(1-cold)*clamp(heat*2.2,0,1)
 return gun.spread*steady*(1-.69*ads)*(bloom+travel)*(1-.22*crouch)
}
// A manual correction first cancels outstanding kick. The weapon settles
// only the uncorrected remainder, so dragging down does not double-count.
export function compensate(kick:number,input:number){
 return Math.sign(kick)!==Math.sign(input)?Math.sign(kick)*Math.min(Math.abs(input),Math.abs(kick)):0
}
