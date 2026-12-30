import {type Vec,type Space,above,distance,flatDist} from './space'
import {ordnance} from './expedition'

// The preview and the live projectile both sample this fixed-step flight.
// Micro-steps keep a thrown capsule from crossing thin props on slow frames.
export const flightHz=90
export function flight(space:Space,origin:Vec,dir:Vec){
 const p={x:origin.x,y:origin.y-.09,z:origin.z},v={x:dir.x*18,y:dir.y*18+3.3,z:dir.z*18}
 const points:Vec[]=[{...p}]
 const radius=.085,step=1/(flightHz*4)
 const clear=()=>space.clear(p.x,p.y-radius,p.z,radius,radius*2)&&p.y>=radius
 if(!clear())p.y=origin.y
 for(let frame=0;frame<360;frame++){
   for(let i=0;i<4;i++){
     v.y-=19*step
     for(const axis of ['x','z','y'] as const){
       const old=p[axis]
       p[axis]+=v[axis]*step
       if(!clear()){
         p[axis]=old
         if(axis==='y'&&v.y<0){points.push({...p});return points}
         v[axis]=0
       }
     }
   }
   points.push({...p})
 }
 return points
}
export function pulseAt(space:Space,origin:Vec,body:Vec,kind:number){
 const center=above(body,.92)
 const d=distance(center,origin),r=ordnance[kind].radius
 if(d>r||space.occluded(above(origin,.06),center))return 0
 return 1
}
export function dangerAt(body:Vec,center:Vec,radius:number){
 return Math.abs(body.y-center.y)<1.9&&flatDist(body,center)<=radius
}

