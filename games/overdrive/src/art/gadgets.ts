import * as T from 'three'
import {releaseTree} from './world'
import {type Vec,type Space,clamp} from '../space'
import {ordnance} from '../expedition'
import {flight,flightHz} from '../trajectory'
import {strikeSize,strikePattern,strikeHits,warnings,type Strike} from '../tactics'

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
 private signal=ring(1,.03,0x6ceaff,.65)
 private deployedUntil=0
 private heal=new T.Group()
 private field=ring(ordnance[2].radius,.12,0x67ffb0)
 private cross=new T.Group()
 private trail?:Vec[]
 private launchTime=0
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
   this.cross.add(plate(.7,.18,.18,0x75ffbd),plate(.18,.7,.18,0x75ffbd))
   this.heal.add(this.field,this.cross,ring(ordnance[2].radius-.17,.055,0x98fff2,.53))
   this.root.add(this.preview,this.body,this.signal,this.heal)
   this.reset()
 }
 reset(){
   this.preview.visible=this.body.visible=this.signal.visible=this.heal.visible=false
   this.deployedUntil=0;this.repair=undefined;this.trail=undefined;this.previewAt=-1
 }
 get airborne(){return !!this.trail}
 hide(){this.preview.visible=false;this.previewAt=-1}
 predict(origin:Vec,dir:Vec,t:number,kind:number){
   if(t<this.previewAt&&this.tint===kind)return
   this.previewAt=t+1/30;this.tint=kind
   const points=flight(this.space,origin,dir),end=points.at(-1)!,g=ordnance[kind]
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
   this.hide();this.trail=flight(this.space,origin,dir);this.launchTime=t;this.active=kind
   this.stripe.material.color.setHex(ordnance[kind].color)
   this.body.position.copy(this.trail[0]);this.body.visible=true
 }
 update(t:number,eye:Vec){
   let impact:{center:Vec;kind:number}|undefined
   if(this.trail){
     const i=Math.floor((t-this.launchTime)*flightHz)
     if(i>=this.trail.length-1){
       const end=this.trail.at(-1)!,kind=this.active
       this.trail=undefined;this.deployedUntil=t+(kind===2?5:2)
       const floor=this.space.floor(end.x,end.z,end.y+.22)
       this.body.position.set(end.x,floor+.13,end.z);this.body.rotation.set(Math.PI/2,0,0)
       this.signal.position.set(end.x,floor+.035,end.z)
       this.signal.material.color.setHex(ordnance[kind].color)
       this.signal.scale.setScalar(ordnance[kind].radius)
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
   this.signal.visible=this.active!==2&&t<this.deployedUntil
   this.body.visible=!!this.trail||t<this.deployedUntil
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

export const strikeRadius=strikeSize.circle
// Each footprint is assembled once. The two side rails close in on a
// lane, while an annular warning closes only as far as its safe core.
function warningMesh(shape:'circle'|'ring'|'lane'|'cross'){
 const root=new T.Group(),timer=new T.Group()
 const color=0xff5134,amber=0xffba56,ringShape=shape==='ring'
 const glow=new T.MeshBasicMaterial({color:0xff302b,side:T.DoubleSide,transparent:true,opacity:.19,depthWrite:false})
 const floor=new T.Group(),impact=new T.Group()
 const radius=ringShape?strikeSize.outer:strikeRadius
 const minimum=ringShape?strikeSize.inner:0
 const width=shape==='cross'?strikeSize.cross:strikeSize.lane
 const rails:{mesh:T.Mesh;sign:number}[]=[]
 if(shape==='circle'||ringShape){
   const fill=new T.Mesh(new T.RingGeometry(minimum,radius,72),glow)
   fill.rotation.x=-Math.PI/2;floor.add(fill)
   floor.add(ring(radius,.105,color));timer.add(ring(radius,.18,amber))
   if(ringShape)floor.add(ring(minimum+.1,.1,color))
   const line=ring(radius,.042,0xff7755)
   impact.add(line)
 }else{
   const length=strikeSize.halfLength*2
   for(let i=0;i<(shape==='cross'?2:1);i++){
     const zone=new T.Group(),markers=new T.Group(),walls=new T.Group()
     zone.rotation.y=markers.rotation.y=walls.rotation.y=i*Math.PI/2
     const fill=new T.Mesh(new T.PlaneGeometry(width*2,length),glow)
     fill.rotation.x=-Math.PI/2;zone.add(fill)
     for(const sign of [-1,1]){
       const edge=plate(.095,.012,length,color),rail=plate(.085,.014,length,amber)
       edge.position.x=width*sign;zone.add(edge);markers.add(rail);rails.push({mesh:rail,sign})
       const end=plate(width*2,.012,.095,color);end.position.z=sign*length/2;zone.add(end)
       const line=plate(.05,.014,length,0xff7755)
       line.position.x=sign*width;walls.add(line)
     }
     floor.add(zone);timer.add(markers);impact.add(walls)
   }
 }
 root.add(floor,timer,impact);root.visible=false
 return {root,update(remaining:number,trace:number){
   timer.visible=floor.visible=remaining>=0
   impact.visible=trace>0
   if(remaining<0)return
   glow.opacity=.14+.13*(1-remaining)
   if(rails.length)for(const rail of rails)rail.mesh.position.x=width*remaining*rail.sign
   else timer.scale.setScalar(Math.max(.02,(minimum+(radius-minimum)*remaining)/radius))
 }}
}
export class Commander {
 readonly root=new T.Group()
 flashes=true
 private halo=new T.Group()
 private strike=new T.Group()
 private marks={circle:warningMesh('circle'),ring:warningMesh('ring'),lane:warningMesh('lane'),cross:warningMesh('cross')}
 private active=this.marks.circle
 private shape:Strike='circle'
 private zone=-1
 private salvo=0
 private duration=1.55
 private lastShot=-10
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
   for(const mark of Object.values(this.marks))this.strike.add(mark.root)
   this.root.add(this.halo,this.strike)
   this.root.visible=this.strike.visible=false
 }
 start(t:number,zone=-1){
   this.root.visible=true;this.next=t+2.6;this.zone=zone;this.salvo=0
   this.target=undefined;this.strike.visible=false;this.frozenTo=0;this.lastShot=-10
 }
 get warning(){return warnings[this.shape]}
 danger(player:Vec,point=this.target){
   return !!point&&strikeHits(this.shape,player,point,this.strike.rotation.y)
 }
 freeze(t:number,until:number){
   const delta=Math.max(0,until-Math.max(t,this.frozenTo))
   this.frozenTo=Math.max(this.frozenTo,until)
   if(this.target)this.land+=delta
   else this.next+=delta
 }
 eta(t:number){return Math.max(0,this.land-Math.max(t,this.frozenTo))}
 update(t:number,pos:Vec,player:Vec,floor:number,alive:boolean,enraged:boolean,broken=0,shielded=false){
   if(!this.root.visible)return
   this.halo.visible=alive
   this.halo.position.set(pos.x,pos.y+2.14,pos.z)
   this.halo.rotation.y=Math.atan2(player.x-pos.x,player.z-pos.z)
   if(!alive){this.target=undefined;this.root.visible=false;return}
   if(!this.target&&t>=this.next&&t>=this.frozenTo&&!shielded){
     this.shape=strikePattern(this.zone,broken,this.salvo++)
     this.active.root.visible=false
     this.active=this.marks[this.shape==='bar'?'lane':this.shape]
     this.active.root.visible=true
     this.target={x:player.x,y:floor,z:player.z}
     this.duration=(enraged?1.18:1.55)+(this.shape==='cross'?.16:0)
     this.land=t+this.duration
     this.strike.position.set(player.x,floor+.045,player.z);this.strike.visible=true
     this.strike.rotation.y=Math.atan2(pos.x-player.x,pos.z-player.z)+(this.shape==='bar'?Math.PI/2:0)
     this.active.update(1,0)
     return {warning:true,point:this.target}
   }
   if(this.target){
     this.active.update(clamp(this.eta(t)/this.duration,0,1),0)
     if(t>=this.land){
       const point=this.target
       this.target=undefined;this.next=t+(enraged?2.55:4.2);this.lastShot=t
       this.active.update(-1,this.flashes?1:0)
       return {warning:false,point}
     }
   }else{
     const a=clamp((t-this.lastShot)/.38,0,1)
     this.strike.visible=a<1
     if(a<1)this.active.update(-1,this.flashes?1-a:0)
   }
 }
 dispose(){releaseTree(this.root)}
}

