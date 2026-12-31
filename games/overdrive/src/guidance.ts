import {copy,distance,FOOT,type Nav,type Vec} from './space'

export type Walk={points:Vec[];metres:number}

// Nav.route may return a partial route for pursuit. Player guidance may
// only advertise a continuous walk, including both ends of the path.
export function walk(nav:Nav,from:Vec,to:Vec):Walk|undefined {
  const raw=nav.canWalk(from,to,FOOT)?[]:nav.route(from,to,FOOT)
  raw.push(to)
  const points=[copy(from)]
  let metres=0
  for(let i=0;i<raw.length;){
    const here=points.at(-1)!
    let j=raw.length-1
    while(j>=i&&!nav.canWalk(here,raw[j],FOOT))j--
    if(j<i)return
    const next=raw[j]
    metres+=distance(here,next);points.push(copy(next))
    i=j+1
  }
  return {points,metres}
}

// The live map and in-world arrows share one cached route. A new capture
// point or a teleport invalidates it immediately, not at the next timer.
export class Guidance {
  path?:Walk
  target?:Vec
  label=''
  until=0
  private origin?:Vec
  private next=0
  constructor(readonly nav:Nav){}
  get destination(){return this.label.length===1?this.label+' 点':this.label}
  update(time:number,player:Vec,site:Vec|undefined,label:string,mapOpen:boolean,inside:boolean){
    const changed=this.label!==label||!!site!==!!this.target||!!site&&!!this.target&&distance(site,this.target)>.01
    if(changed){
      this.target=site&&copy(site);this.label=label;this.path=undefined
      this.origin=undefined;this.until=time+5
    }
    if(!site||inside){this.path=undefined;this.origin=undefined;return}
    if(mapOpen)this.until=time+5
    if(time>this.until){this.path=undefined;this.origin=undefined;return}
    const delta=this.origin?distance(player,this.origin):Infinity
    if(delta<.34||time<this.next&&delta<2.8)return
    this.next=time+.24
    this.origin=copy(player)
    this.path=walk(this.nav,player,site)
  }
}
