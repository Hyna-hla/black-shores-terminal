import * as T from 'three'
import {siteRadius} from '../operations'
import type {Vec} from '../space'
import {releaseTree} from './world'

// A world-space marker, depth tested against the same walls as the officer.
// The tip sits above the helmet even when the player is right beside it.
export class OrderMark {
 readonly root=new T.Group()
 private edge=new T.Vector3()
 top(camera:T.PerspectiveCamera){
   if(!this.root.visible)return Infinity
   this.edge.set(0,.48,0).applyMatrix4(this.root.matrixWorld).project(camera)
   return (.5-this.edge.y*.5)*innerHeight
 }
 constructor(){
   const chevron=(size:number,depth:number,color:number,z:number)=>{
     const path=new T.Shape()
     path.moveTo(-size,depth);path.lineTo(0,depth-.24);path.lineTo(size,depth)
     path.lineTo(size,-depth);path.lineTo(0,-depth-.24);path.lineTo(-size,-depth);path.closePath()
     const geometry=new T.ShapeGeometry(path)
     const material=new T.MeshBasicMaterial({color,side:T.DoubleSide})
     for(const y of [.31,-.07]){
       const mesh=new T.Mesh(geometry,material)
       mesh.position.set(0,y,z);this.root.add(mesh)
     }
   }
   chevron(.53,.17,0x271435,0)
   chevron(.48,.112,0xc05aff,.012)
   chevron(.38,.04,0xffecff,.024)
   this.root.visible=false
 }
 track(camera:T.PerspectiveCamera,body?:Vec){
   this.root.visible=!!body
   if(!body)return
   const p=this.root.position.set(body.x,body.y+2.04,body.z)
   const span=p.distanceTo(camera.position)*2*Math.tan(camera.fov*Math.PI/360)
   const size=T.MathUtils.clamp(span*31/innerHeight,.16,.84)
   p.y+=size*.5
   this.root.scale.setScalar(size)
   this.root.quaternion.copy(camera.quaternion)
 }
 dispose(){releaseTree(this.root)}
}

export class Beacon {
 readonly root=new T.Group()
 private accent=new T.MeshBasicMaterial({color:0x64fcff,transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide})
 private ghost=new T.MeshBasicMaterial({color:0x64fcff,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide})
 private crown=new T.Group()
 private prism=new T.Group()
 private progress=new T.RingGeometry(siteRadius-.33,siteRadius-.17,96,1,Math.PI/2)
 constructor(){
   const mesh=(geo:T.BufferGeometry,mat:T.Material,parent=this.root)=>{
     const m=new T.Mesh(geo,mat);parent.add(m);return m
   }
   const ring=(r:number,w:number,y:number)=>{
     const m=mesh(new T.RingGeometry(r-w,r,64),this.accent)
     m.rotation.x=-Math.PI/2;m.position.y=y
   }
   ring(siteRadius,.085,.085);ring(.73,.04,.1)
   const track=mesh(new T.RingGeometry(siteRadius-.33,siteRadius-.17,96),this.ghost)
   track.rotation.x=-Math.PI/2;track.position.y=.083
   const arc=mesh(this.progress,this.accent)
   arc.rotation.x=-Math.PI/2;arc.position.y=.092
   this.progress.setDrawRange(0,0)
   const band=mesh(new T.CylinderGeometry(siteRadius,siteRadius,.39,64,1,true),this.ghost)
   band.position.y=.205
   const core=mesh(new T.CylinderGeometry(.045,.15,2.74,12,1,true),this.ghost)
   core.position.y=1.37
   this.root.add(this.crown,this.prism)
   for(let i=0;i<12;i++){
     const a=i*Math.PI/6
     const dash=mesh(new T.BoxGeometry(.09,.045,i%3===0?.42:.21),this.accent,this.crown)
     dash.position.set(Math.sin(a)*2.23,.105,Math.cos(a)*2.23);dash.rotation.y=a
   }
   for(const s of [-1,1]){
     const shard=mesh(new T.ConeGeometry(.18,.22,4),this.accent,this.prism)
     shard.position.y=s*.135;shard.rotation.x=s===1?0:Math.PI
   }
 }
 place(point:Vec){this.root.position.copy(point)}
 update(t:number,danger:boolean,contested:boolean,animated:boolean,ratio:number){
   this.progress.setDrawRange(0,6*Math.round(T.MathUtils.clamp(ratio,0,1)*96))
   const c=contested?0xffdd61:danger?0xff554d:0x59fbff
   this.accent.color.setHex(c);this.ghost.color.setHex(c)
   this.prism.position.y=2.87+(animated?.105*Math.sin(t*2.6):0)
   this.prism.rotation.y=animated?t*1.45:0
   this.crown.rotation.y=animated?t*(danger?-.86:.24):0
   this.ghost.opacity=danger?.17:.095
 }
 dispose(){releaseTree(this.root)}
}
