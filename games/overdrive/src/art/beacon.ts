import * as T from 'three'
import {siteRadius} from '../operations'
import type {Vec} from '../space'
import {releaseTree} from './world'

export class Beacon {
 readonly root=new T.Group()
 private accent=new T.MeshBasicMaterial({color:0x64fcff,transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide})
 private ghost=new T.MeshBasicMaterial({color:0x64fcff,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide})
 private crown=new T.Group()
 private prism=new T.Group()
 constructor(){
   const mesh=(geo:T.BufferGeometry,mat:T.Material,parent=this.root)=>{
     const m=new T.Mesh(geo,mat);parent.add(m);return m
   }
   const ring=(r:number,w:number,y:number)=>{
     const m=mesh(new T.RingGeometry(r-w,r,64),this.accent)
     m.rotation.x=-Math.PI/2;m.position.y=y
   }
   ring(siteRadius,.085,.085);ring(.73,.04,.1)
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
 update(t:number,danger:boolean,contested:boolean,animated:boolean){
   const c=contested?0xffdd61:danger?0xff554d:0x59fbff
   this.accent.color.setHex(c);this.ghost.color.setHex(c)
   this.prism.position.y=2.87+(animated?.105*Math.sin(t*2.6):0)
   this.prism.rotation.y=animated?t*1.45:0
   this.crown.rotation.y=animated?t*(danger?-.86:.24):0
   this.ghost.opacity=danger?.17:.095
 }
 dispose(){releaseTree(this.root)}
}
