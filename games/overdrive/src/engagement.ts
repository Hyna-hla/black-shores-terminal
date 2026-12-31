import {above,flatDist,relativeBearing,type Vec,type Space} from './space'

type Opponent={alive:boolean;body:Vec;root:{rotation:{y:number}}}
export function bladeContact<T extends Opponent>(actors:T[],origin:Vec,front:Vec,space:Space,heavy:boolean){
  let chosen:{actor:T;back:boolean;amount:number;distance:number}|undefined
  let closest=Infinity
  for(const actor of actors){
    if(!actor.alive)continue
    const point=above(actor.body,1.18)
    const x=point.x-origin.x,y=point.y-origin.y,z=point.z-origin.z,d=Math.hypot(x,y,z)
    const flat=flatDist(origin,point)
    if(d>(heavy?2.4:2.15)||Math.abs(y)>1.69||flat<.015)continue
    const dot=(x*front.x+z*front.z+y*front.y)/d
    // At arm's length the camera is often above the contact surface.
    const horizontal=(x*front.x+z*front.z)/(flat*Math.max(.01,Math.hypot(front.x,front.z)))
    if(horizontal<(heavy?.85:.69)||dot<(flat<.8?.31:heavy?.78:.62)||space.occluded(origin,point))continue
    const cost=d+(1-dot)*1.2
    if(cost>=closest)continue
    const back=Math.abs(relativeBearing(origin,actor.body,actor.root.rotation.y))>2.21
    closest=cost;chosen={actor,back,amount:(heavy?96:55)*(back?3:1),distance:d}
  }
  return chosen
}

// The strike and its animation run on the same pausable simulation clock.
export class Slash {
  heavy=false
  private released=Infinity
  private landed=false
  constructor(private since:number){}
  step(t:number,held:boolean){
    const age=t-this.since
    if(this.released===Infinity&&(!held||age>=.29)){
      this.heavy=age>=.29
      this.released=Math.max(this.since+.085,t)
    }
    const span=t-this.released,impact=this.heavy?.145:.103
    const strike=span>=impact&&!this.landed
    if(strike)this.landed=true
    const end=this.heavy?.51:.354
    return {strike,done:span>=end,heavy:this.heavy,wind:Math.min(1,age/.11),drive:Math.max(0,Math.min(1,span/(impact*1.6))),
       recover:Math.max(0,Math.min(1,(span-impact*1.57)/(end-impact*1.57)))}
  }
}

// Count health actually removed on the HUD, after mitigation and overkill.
export const recapSeconds=6
export class IncomingDamage {
  private recent:{at:number;id:number;loss:number}[]=[]
  record(at:number,id:number,before:number,after:number){
    while(this.recent.length&&this.recent[0].at<at-recapSeconds)this.recent.shift()
    this.recent.push({at,id,loss:Math.ceil(before)-Math.ceil(after)})
  }
  recap(killer:number){
    const others=new Set<number>()
    let hits=0,loss=0,otherLoss=0
    for(const hit of this.recent){
      if(hit.id===killer){hits++;loss+=hit.loss}
      else{others.add(hit.id);otherLoss+=hit.loss}
    }
    return {hits,loss,others:others.size,otherLoss}
  }
  clear(){this.recent.length=0}
}

// Offline radio chatter responds to events only. It never changes target
// selection, reward rolls or the player's progression.
export class Radio {
  private heat=0
  private previous=0
  private next=0
  private recent=''
  react(t:number,tags:string[],streak:number,chain:number){
    this.heat*=Math.pow(.5,(t-this.previous)/35)
    this.previous=t
    this.heat+=.18+(tags.includes('爆头')?.42:0)+Math.min(1.3,(chain-1)*.34)+
      (tags.includes('穿墙')?1.55:0)+(tags.includes('回旋射击')?1.2:0)+(streak>5?.48:0)
    if(t<this.next)return
    const reply=tags.includes('背刺')?'后路没封住。':tags.includes('穿墙')?'连这堵墙也挡不住？':
      tags.includes('一枪多杀')?'别站成一条线！':tags.includes('瞬镜')?'我才刚露头。':
      tags.includes('复仇')?'这下扯平了。':tags.includes('最后一发')?'就差你换弹那一下。':
      tags.includes('回旋射击')?'转了一圈还能打中？':this.heat>=8?'频道过载，换路走！':
      this.heat>=4?'压住侧翼，别再单走。':streak>=3?'连着三次了，换个角度。':
      tags.includes('爆头')?'好枪。':chain>=2?'转火真快。':''
    if(!reply||this.recent===reply)return
    this.next=t+5;this.recent=reply
    return reply
  }
}

