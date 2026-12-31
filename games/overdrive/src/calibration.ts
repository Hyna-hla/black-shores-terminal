import {Vector3} from 'three'
import {perks,type WeaponId} from './catalog'
import {effective,type Profile} from './profile'
import type {Vec} from './space'
import {sheetAt} from './maps/range'

// Live only in the training copy. Keep each gun / plate setting in its own
// lane so switching weapons or testing thickness cannot mix two samples.
export class Calibration {
  private lanes=new Map<string,Sample>()
  private readonly equipped:Profile['levels']={}
  readonly limit:number
  private baseline=0
  fitted=false
  sheet=-1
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

type Dot={x:number;y:number;latest:boolean}
function measure(rounds:number,points:Dot[]){
  let diameter=0,width=0,height=0
  for(let i=1;i<points.length;i++)for(let j=0;j<i;j++){
    const a=points[i],b=points[j],dx=a.x-b.x,dy=a.y-b.y
    width=Math.max(width,Math.abs(dx));height=Math.max(height,Math.abs(dy))
    diameter=Math.max(diameter,dx*dx+dy*dy)
  }
  return {rounds,points,diameter:Math.sqrt(diameter),width,height}
}

// Paper groups are physical points, not ideal outgoing angles. Keep the
// on-sheet hits from the last ten shots and discard mismatched distances.
class Sheet {
  private hits:Vec[][]=[]
  gap=0
  plot=measure(0,[])
  print(points:Vec[],gap:number){
    if(Math.abs(gap-this.gap)>.25)this.hits=[]
    if(!this.hits.length)this.gap=gap
    this.hits.push(points)
    if(this.hits.length>10)this.hits.shift()
    const first=this.hits[0][0]
    this.plot=measure(this.hits.length,this.hits.flatMap((round,i)=>round.map(p=>({
      x:100*(first.x-p.x),y:100*(first.y-p.y),latest:i===this.hits.length-1
    }))))
  }
}

export class Sample {
  private sheets=new Map<number,Sheet>()
  sheet(index:number){
    let row=this.sheets.get(index)
    if(!row){row=new Sheet();this.sheets.set(index,row)}
    return row
  }
  print(punches:Vec[],gap:number){
    for(let i=0;i<3;i++){
      const points=punches.filter(p=>sheetAt(p.x,p.y,p.z)===i)
      if(points.length)this.sheet(i).print(points,gap)
    }
  }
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
    if(!forward)return measure(0,[])
    const right=new Vector3(-forward.z,0,forward.x).normalize()
    const up=new Vector3().crossVectors(right,forward)
    const points=this.groups.flatMap((round,i)=>round.map(ray=>{
      const scale=1000/ray.dot(forward)
      return {x:ray.dot(right)*scale,y:-ray.dot(up)*scale,latest:i===this.groups.length-1}
    }))
    return measure(this.groups.length,points)
  }
}
