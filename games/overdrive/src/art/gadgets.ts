import * as T from 'three'
import {releaseTree} from './world'
import {type Vec,type Space,clamp} from '../space'
import {ordnance} from '../expedition'
import {flight,flightHz} from '../trajectory'

function ring(radius:number,width:number,color:number,opacity=1){
 const r=new T.Mesh(new T.RingGeometry(radius-width,radius,72),new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthWrite:false}))
 r.rotation.x=-Math.PI/2
 return r
}
function plate(w:number,h:number,d:number,color:number){
 return new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}))
}
export class Gadgets {
 readonly root=new T.Group()
 private preview=new T.Group()
 private path:T.Mesh<T.SphereGeometry,T.MeshBasicMaterial>[]=[]
 private footprint=ring(.55,.065,0xffad46)
 private marker=ring(.9,.07,0xffad46)
 private body=new T.Group()
 private shell=new T.Mesh(new T.IcosahedronGeometry(.135,1),new T.MeshPhongMaterial({color:0x1a202d,shininess:38}))
 private stripe=new T.Mesh(new T.TorusGeometry(.133,.031,8,16),new T.MeshBasicMaterial({color:0xffba40}))
 private burst=new T.Group()
 private wave=ring(1,.045,0xffffff,.98)
 private orb=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0xffba40,transparent:true,wireframe:true,depthWrite:false}))
 private rays:T.Mesh<T.BoxGeometry,T.MeshBasicMaterial>[]=[]
 private heal=new T.Group()
 private field=ring(ordnance[2].radius,.12,0x67ffb0)
 private cross=new T.Group()
 private trail?:Vec[]
 private launchTime=0
 private explosion=-10
 private active=0
 private previewAt=-1
 private tint=-1
 repair?:{center:Vec;until:number;next:number}
 constructor(private space:Space){
   const bead=new T.SphereGeometry(.049,5,4),glow=new T.MeshBasicMaterial({color:0xffb845})
   for(let i=0;i<20;i++){
     const dot=new T.Mesh(bead,glow)
     this.path.push(dot);this.preview.add(dot)
   }
   this.preview.add(this.footprint,this.marker)
   this.body.add(this.shell,this.stripe)
   this.burst.add(this.wave,this.orb)
   for(let i=0;i<22;i++){
     const ray=plate(.038,.038,.36,0xffce8c)
     this.rays.push(ray);this.burst.add(ray)
   }
   this.cross.add(plate(.7,.18,.18,0x75ffbd),plate(.18,.7,.18,0x75ffbd))
   this.heal.add(this.field,this.cross,ring(ordnance[2].radius-.17,.055,0x98fff2,.53))
   this.root.add(this.preview,this.body,this.burst,this.heal)
   this.reset()
 }
 reset(){
   this.preview.visible=this.body.visible=this.burst.visible=this.heal.visible=false
   this.explosion=-10;this.repair=undefined;this.trail=undefined;this.previewAt=-1
 }
 get airborne(){return !!this.trail}
 hide(){this.preview.visible=false;this.previewAt=-1}
 predict(origin:Vec,dir:Vec,t:number,kind:number){
   if(t<this.previewAt&&this.tint===kind)return
   this.previewAt=t+1/30;this.tint=kind
   const points=flight(this.space,origin,dir,kind===2),end=points.at(-1)!,g=ordnance[kind]
   this.path[0].material.color.setHex(g.color)
   this.path.forEach((d,i)=>{d.position.copy(points[Math.round((points.length-1)*(i+1)/20)]);d.scale.setScalar(.72+i*.039)})
   const floor=this.space.floor(end.x,end.z,end.y+.21)
   for(const d of [this.footprint,this.marker]){
     d.position.set(end.x,floor+.04,end.z);d.material.color.setHex(g.color)
   }
   this.marker.scale.setScalar(g.radius/.9);this.marker.material.opacity=.61
   this.preview.visible=true
 }
 launch(origin:Vec,dir:Vec,t:number,kind:number){
   this.hide();this.trail=flight(this.space,origin,dir,kind===2);this.launchTime=t;this.active=kind
   this.stripe.material.color.setHex(ordnance[kind].color)
   this.body.position.copy(this.trail[0]);this.body.visible=true
 }
 update(t:number,eye:Vec,motion:boolean){
   let impact:{center:Vec;kind:number}|undefined
   if(this.trail){
     const i=Math.floor((t-this.launchTime)*flightHz)
     if(i>=this.trail.length-1){
       const end=this.trail.at(-1)!,kind=this.active
       this.body.visible=false;this.trail=undefined;this.explosion=t
       this.burst.position.copy(end);this.burst.position.y+=.09
       this.wave.material.color.setHex(ordnance[kind].color);this.orb.material.color.copy(this.wave.material.color)
       for(const ray of this.rays)ray.material.color.copy(this.wave.material.color)
       if(kind===2){
         this.repair={center:end,until:t+5,next:t}
         this.heal.position.set(end.x,this.space.floor(end.x,end.z,end.y+.22)+.04,end.z)
       }
       impact={center:end,kind}
     }else{
       this.body.position.copy(this.trail[Math.max(0,i)])
       this.body.rotation.set(t*10,t*2.1,t*3.5)
     }
   }
   const u=clamp((t-this.explosion)/.44,0,1)
   this.burst.visible=u<1
   if(u<1){
     const r=ordnance[this.active].radius*(1-(1-u)**3)
     this.wave.scale.setScalar(Math.max(.03,r));this.wave.material.opacity=1-u
     this.orb.scale.setScalar(.3+r*.55);this.orb.material.opacity=motion?.26*(1-u):0
     this.rays.forEach((ray,i)=>{
       ray.visible=motion
       const a=i*2.4,reach=(.36+(i%7)/13)*r
       ray.position.set(Math.sin(a)*reach,Math.sin(u*3.14)*(.2+i%6*.34),Math.cos(a)*reach)
       ray.rotation.y=a;ray.rotation.x=-.25+u*.44;ray.scale.setScalar(1-u)
     })
   }
   if(this.repair&&t>=this.repair.until)this.repair=undefined
   this.heal.visible=!!this.repair
   if(this.repair){
     this.field.material.opacity=.69+Math.cos(t*7)*.24
     this.cross.position.y=.82;this.cross.rotation.y=Math.atan2(eye.x-this.heal.position.x,eye.z-this.heal.position.z)
   }
   return impact
 }
 dispose(){releaseTree(this.root)}
}

export const strikeRadius=3.45
export class Commander {
 readonly root=new T.Group()
 private halo=new T.Group()
 private strike=new T.Group()
 private edge=ring(strikeRadius,.105,0xff5134)
 private timer=ring(strikeRadius,.18,0xffba56)
 private glow=ring(strikeRadius,strikeRadius,0xff302b,.19)
 private column=new T.Mesh(new T.CylinderGeometry(strikeRadius,strikeRadius,7,48,1,true),new T.MeshBasicMaterial({color:0xff6639,transparent:true,side:T.DoubleSide,depthWrite:false}))
 private boom=-10
 private next=0
 private land=0
 private frozenTo=0
 target?:Vec
 constructor(){
   const hoop=new T.Mesh(new T.TorusGeometry(.5,.032,6,36),new T.MeshBasicMaterial({color:0xff953d}))
   this.halo.add(hoop)
   for(let i=0;i<6;i++){
     const p=plate(.11,.22,.04,0xffcf58),a=i*Math.PI/3
     p.position.set(Math.sin(a)*.5,Math.cos(a)*.5,0);p.rotation.z=-a
     this.halo.add(p)
   }
   for(const s of [-1,1]){
     const shoulder=plate(.19,.53,.23,0x39212b),stripe=plate(.12,.34,.24,0xff693c)
     shoulder.position.set(.47*s,-.78,0);stripe.position.copy(shoulder.position)
     shoulder.rotation.z=stripe.rotation.z=-s*.36
     this.halo.add(shoulder,stripe)
   }
   this.column.position.y=3.5
   this.strike.add(this.edge,this.glow,this.timer,this.column);this.root.add(this.halo,this.strike)
   this.root.visible=this.strike.visible=false
 }
 start(t:number){this.root.visible=true;this.next=t+2.6}
 freeze(t:number,until:number){
   const delta=Math.max(0,until-Math.max(t,this.frozenTo))
   this.frozenTo=Math.max(this.frozenTo,until)
   if(this.target)this.land+=delta
   else this.next+=delta
 }
 eta(t:number){return Math.max(0,this.land-Math.max(t,this.frozenTo))}
 update(t:number,pos:Vec,player:Vec,floor:number,alive:boolean,enraged:boolean){
   if(!this.root.visible)return
   this.halo.visible=alive
   this.halo.position.set(pos.x,pos.y+2.14,pos.z)
   this.halo.rotation.y=Math.atan2(player.x-pos.x,player.z-pos.z)
   if(!alive){this.target=undefined;this.root.visible=false;return}
   if(!this.target&&t>=this.next&&t>=this.frozenTo){
     this.target={x:player.x,y:floor,z:player.z}
     this.land=t+(enraged?1.18:1.55)
     this.strike.position.set(player.x,floor+.045,player.z);this.strike.visible=true
     this.column.visible=false;this.glow.visible=this.timer.visible=true
     return {warning:true,point:this.target}
   }
   if(this.target){
     const f=this.eta(t)/(enraged?1.18:1.55)
     this.timer.scale.setScalar(Math.max(.02,f));this.glow.material.opacity=.12+.17*(1-f)
     if(t>=this.land){
       const point=this.target
       this.target=undefined;this.next=t+(enraged?2.55:4.2);this.boom=t
       this.column.visible=true;this.column.material.opacity=.42;this.timer.visible=this.glow.visible=false
       return {warning:false,point}
     }
   }else{
     const a=clamp((t-this.boom)/.38,0,1)
     this.strike.visible=a<1;this.column.material.opacity=.42*(1-a)
   }
 }
 dispose(){releaseTree(this.root)}
}

