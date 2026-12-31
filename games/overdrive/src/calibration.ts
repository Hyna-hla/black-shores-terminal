import {Vector3} from 'three'
import {perks,type WeaponId} from './catalog'
import {effective,type Profile} from './profile'

// Live only in the training copy. Keep each gun / plate setting in its own
// lane so switching weapons or testing thickness cannot mix two samples.
export class Calibration {
  private lanes=new Map<string,Sample>()
  private readonly equipped:Profile['levels']={}
  readonly limit:number
  private baseline=0
  fitted=false
  constructor(private profile:Profile){
    this.limit=profile.levels.breach??0
    for(const {id} of perks){
      const rank=effective(profile,id)
      if(rank)this.equipped[id]=rank
    }
    profile.tuning={}
    this.select(false)
  }
  get count(){return Object.keys(this.equipped).length}
  get rank(){return this.baseline}
  get fittedRank(){return this.equipped.breach??0}
  select(fitted:boolean){
    this.fitted=fitted
    this.profile.levels=fitted?{...this.equipped}:{breach:this.baseline}
  }
  cycle(){
    const n=this.baseline
    this.baseline=n>=this.limit?0:Math.min(this.limit,!n?1:10+10*Math.floor(n/10))
    this.select(false)
    return this.baseline
  }
  clear(){this.lanes.clear()}
  sample(gun:WeaponId,fitted=this.fitted){
    const id=gun+'-'+(fitted?'kit':this.baseline)
    let row=this.lanes.get(id)
    if(!row){row=new Sample();this.lanes.set(id,row)}
    return row
  }
}

export class Sample {
  hits=0;shots=0;damage=0
  private groups:Vector3[][]=[]
  record(round:Vector3[],damage:number){
    this.shots++;this.damage+=damage
    if(damage>0)this.hits++
    // Changing lanes starts a new plot but keeps the cumulative hit rate.
    if(this.groups.length&&round[0].dot(this.groups[0][0])<Math.cos(Math.PI/18))this.groups=[]
    this.groups.push(round)
    if(this.groups.length>10)this.groups.shift()
  }
  plot(){
    // Project actual outgoing rays, including recoil, player correction and
    // every pellet, onto a plane 10 m from the first shot. Units are cm.
    const forward=this.groups[0]?.[0]
    if(!forward)return {rounds:0,points:[],diameter:0}
    const right=new Vector3(-forward.z,0,forward.x).normalize()
    const up=new Vector3().crossVectors(right,forward)
    const points=this.groups.flatMap((round,i)=>round.map(ray=>{
      const scale=1000/ray.dot(forward)
      return {x:ray.dot(right)*scale,y:-ray.dot(up)*scale,latest:i===this.groups.length-1}
    }))
    let diameter=0
    for(let i=1;i<points.length;i++)for(let j=0;j<i;j++){
      const a=points[i],b=points[j]
      diameter=Math.max(diameter,(a.x-b.x)**2+(a.y-b.y)**2)
    }
    return {rounds:this.groups.length,points,diameter:Math.sqrt(diameter)}
  }
}
