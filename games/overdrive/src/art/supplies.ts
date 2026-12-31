import * as T from 'three'
import {type Space,type Vec,distance,flatDist,above} from '../space'
import {releaseTree} from './world'

export const restock=13
export type Station={pos:Vec;heal:boolean;ready:number}
export const locations=(s:Space):Station[]=>s.map.pickups.map((p,i)=>({pos:s.point(p),heal:i%2===0,ready:0}))
// A depleted pad must not displace a usable one. When a whole category
// is empty, show the first pad to return instead of an unreachable pickup.
export function nearestSupply(stations:Station[],pos:Vec,time:number,heal:boolean){
 let best:Station|undefined,wait=Infinity,metres=Infinity
 for(const item of stations){
   if(item.heal!==heal)continue
   const delay=Math.max(0,item.ready-time),d=distance(pos,item.pos)
   if(delay<wait||delay===wait&&d<metres){best=item;wait=delay;metres=d}
 }
 return best
}
export function collect(stations:Station[],s:Space,pos:Vec,time:number,hp:number,max:number,boost:number){
 if(hp<=0)return
 const item=stations.find(d=>d.ready<=time&&(d.heal?hp<max:boost<=time)&&Math.abs(pos.y-d.pos.y)<1.1&&
   flatDist(pos,d.pos)<1.19&&!s.occluded(above(pos,.72),above(d.pos,.72)))
 if(!item)return
 item.ready=time+restock
 return {hp:Math.min(max,hp+(item.heal?32:0)),boost:item.heal?boost:time+5,heal:item.heal}
}
export class Supplies {
 readonly root=new T.Group()
 readonly stations:Station[]
 private models:{token:T.Group;ring:T.Mesh<T.RingGeometry,T.MeshBasicMaterial>}[]=[]
 constructor(private space:Space){
   this.stations=locations(space)
   const panel=new T.MeshPhongMaterial({color:0x10273b,shininess:18})
   const backdrop=new T.CylinderGeometry(.59,.64,.09,10)
   const block=new T.BoxGeometry()
   for(const d of this.stations){
     const color=d.heal?0x5cffe2:0xffb83d,light=new T.MeshBasicMaterial({color})
     const pad=new T.Mesh(backdrop,panel),ring=new T.Mesh(new T.RingGeometry(.62,.70,32),light)
     const {x,y,z}=d.pos
     pad.position.set(x,y+.05,z);ring.position.set(x,y+.085,z);ring.rotation.x=-Math.PI/2
     const token=new T.Group()
     token.position.set(x,y+.76,z)
     const rect=(x:number,y:number,z:number,w:number,h:number,depth:number,angle:number,material:T.Material)=>{
       const part=new T.Mesh(block,material)
       part.position.set(x,y,z);part.scale.set(w,h,depth);part.rotation.z=angle;token.add(part)
     }
     rect(0,0,0,.67,.67,.25,Math.PI/4,panel)
     if(d.heal){
       rect(0,0,0,.17,.65,.29,0,light);rect(0,0,0,.65,.17,.29,0,light)
     }else{
       for(const sign of [-1,1])for(const y of [-.115,.09])rect(sign*.117,y,0,.33,.1,.29,-sign*.56,light)
     }
     this.root.add(pad,ring,token);this.models.push({token,ring})
   }
 }
 update(t:number,eye:Vec,animated:boolean){
   for(const [i,d] of this.stations.entries()){
     const {token,ring}=this.models[i]
     token.visible=ring.visible=d.ready<=t
     if(!token.visible)continue
     token.rotation.y=Math.atan2(eye.x-d.pos.x,eye.z-d.pos.z)
     token.position.y=d.pos.y+.77+(animated?.075*Math.sin(i+t*3):0)
   }
 }
 take(pos:Vec,t:number,hp:number,max:number,boost:number){return collect(this.stations,this.space,pos,t,hp,max,boost)}
 refuge(pos:Vec,time:number){
   let best=9,nearest:Vec|undefined
   for(const item of this.stations){
     if(!item.heal||item.ready>time||Math.abs(item.pos.y-pos.y)>1.5)continue
     const d=flatDist(pos,item.pos)
     if(d<best&&!this.space.occluded(above(pos,.94),above(item.pos,.91))){best=d;nearest=item.pos}
   }
   return nearest
 }
 dispose(){releaseTree(this.root)}
}
