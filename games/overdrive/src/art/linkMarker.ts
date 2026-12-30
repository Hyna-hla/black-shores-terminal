import * as T from 'three'
import {cores,type LinkDrive} from '../links'
import type {Vec} from '../space'
import {releaseTree} from './world'

// Marks live in world space, so a pillar can hide the anchor or pulse.
export class LinkMarker{
 readonly root=new T.Group()
 private ring=new T.Group()
 private reticle=new T.Group()
 private wave=new T.Group()
 private edge=new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide})
 private shade=new T.MeshBasicMaterial({color:0x092535,transparent:true,depthWrite:false,side:T.DoubleSide})
 private echo=-10
 private radius=0
 constructor(){
   this.root.add(this.ring,this.reticle,this.wave);this.root.visible=false
   const arc=(parent:T.Group,inner:number,outer:number,start:number,angle:number,stroke=this.edge)=>{
     const mesh=new T.Mesh(new T.RingGeometry(inner,outer,Math.ceil(60*angle/6.28),1,start,angle),stroke)
     parent.add(mesh)
   }
   arc(this.ring,.88,1.02,0,2*Math.PI,this.shade)
   arc(this.ring,.93,.97,0,2*Math.PI)
   for(let i=0;i<4;i++){
     const a=i*Math.PI/2
     arc(this.ring,.71,.78,a,.92)
     arc(this.ring,1.01,1.16,a,.08)
     arc(this.reticle,.75,1.12,a+.25,1.05,this.shade)
     arc(this.reticle,.86,1,a+.29,.97)
   }
   // Tilted meridians keep the pulse legible when fired at eye height.
   for(const angle of [-.65,.65]){
     const meridian=new T.Group()
     meridian.rotation.x=angle
     arc(meridian,.99,1.007,0,Math.PI*2)
     this.wave.add(meridian)
   }
   this.ring.rotation.x=-Math.PI/2
 }
 burst(p:Vec,t:number,color:string,radius:number){
   this.root.position.set(p.x,p.y,p.z)
   this.edge.color.set(color);this.echo=t;this.radius=radius
 }
 clear(){this.root.visible=false;this.echo=-10}
 update(d:LinkDrive,t:number,camera:T.PerspectiveCamera,motion:boolean){
   const p=d.point,age=t-this.echo
   this.root.visible=!!p||motion&&age>=0&&age<.56
   if(!this.root.visible)return
   const anchor=d.id==='recall'
   this.reticle.visible=!!p
   this.wave.visible=!p
   if(p){
     this.edge.color.set(cores[d.id!].color)
     this.root.position.set(p.x,p.y+(anchor?.06:0),p.z)
     this.reticle.position.y=anchor?1:.84
     this.reticle.quaternion.copy(camera.quaternion)
     this.reticle.scale.setScalar(Math.min(.38,.103+camera.position.distanceTo(this.root.position)*.004))
   }
   const u=p?0:Math.min(1,age/.56)
   this.edge.opacity=.94*(1-u*u);this.shade.opacity=.57*(1-u)
   this.ring.scale.setScalar(p?(anchor?.7:.46):.35+(this.radius-.35)*(1-(1-u)**2))
   this.wave.scale.copy(this.ring.scale)
   this.ring.rotation.z=motion?t*1.7:0
 }
 dispose(){releaseTree(this.root)}
}
