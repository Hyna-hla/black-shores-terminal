import {Vector3} from 'three'
import {aimPoint,type Target} from './ballistics'
import {boneTier,scanLead,scanRangeAt} from './catalog'

export type Projection='body'|'edge'
type Contact={kind:Projection;since:number;last:number;confirmed:boolean}
const skull=new Vector3()

// Only the HUD may publish a contact, after drawing its articulated pose.
// Physics substeps cannot promote it. A reused enemy rig starts from zero.
export class BoneScanner{
 private tracks=new Map<Target,Contact>()
 clear(){this.tracks.clear()}
 get scanningBody(){
   for(const t of this.tracks.values())if(t.kind==='body'&&!t.confirmed)return true
   return false
 }
 forget(e:Target){this.tracks.delete(e)}
 presented(e:Target,kind:Projection,time:number){
   const old=this.tracks.get(e)
   if(!old||old.kind!==kind||time-old.last>.26||time<old.last){
     this.tracks.set(e,{kind,since:time,last:time,confirmed:false})
     return false
   }
   old.last=time
   old.confirmed=time-old.since+1e-8>=scanLead
   return old.confirmed
 }
 ready(e:Target,kind:Projection,origin:Vector3,level:number,time:number){
   const track=this.tracks.get(e)
   if(!track)return false
   if(!e.alive||!e.model.root.visible||e.model.root.parent?.visible===false||
      level<boneTier||time-track.last>.26||time<track.last||
      (track.kind==='edge'&&level<5)||origin.distanceTo(aimPoint(e,true,skull))>scanRangeAt(level)){
     this.forget(e);return false
   }
   return track.kind===kind&&track.confirmed
 }
}
