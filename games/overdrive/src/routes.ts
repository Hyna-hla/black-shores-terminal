import {Builder,type Arena,type P} from './maps/schema'
import {type Vec,type Body,type Nav,Space,flatDist,above,copy,relativeBearing} from './space'

// A 20 second duel needs a firing lane even on the full-size sectors.
// Pick reachable ground with a sightline to the other player's chest.
// Subsequent spawns favour an angle away from the last crosshair.
export function duelPoint(nav:Nav,anchor:Vec,yaw:number,opening=false,enemyHalf=false){
  const {space}=nav,map=space.map,eye=above(anchor,1.55)
  const spawn=space.point(map.b[0])
  if(opening&&map.id==='port')return spawn
  let best:Vec|undefined,bestScore=Infinity
  const angle=opening?0:(Math.random()<.5?1:-1)*(.48+Math.random()*1.15)
  const consider=(p:Vec)=>{
    const dist=flatDist(p,anchor),dy=Math.abs(p.y-anchor.y)
    if(dist<9||dist>25||dy>3.25)return
    const facing=Math.abs(relativeBearing(p,anchor,yaw+angle))
    const score=Math.abs(dist-(opening?18:15))*.7+dy*1.9+facing*5+
      (!opening&&Math.abs(relativeBearing(p,anchor,yaw))<.23?6:0)
    if(score>=bestScore||space.occluded(eye,above(p,1.22))||space.occluded(above(anchor,1.15),above(p,1.34)))return
    if(!nav.canWalk(p,anchor)&&flatDist(nav.route(p,anchor).at(-1)??p,anchor)>1.1)return
    best=p;bestScore=score
  }
  const candidates=enemyHalf?map.b:[...map.a,...map.b]
  for(const p of candidates)consider(space.point(p))
  // Sample one in each handful of adjacent grid points. Fall back to the
  // authored spawn if the player is on an isolated ledge or in the air.
  for(let i=0;i<nav.nodes.length;i+=5){
    const n=nav.nodes[i]
    if(enemyHalf&&n.z>.5)continue
    if(n.edges.length>=5&&n.y<.4)consider(n)
  }
  if(!best&&enemyHalf){
    for(let i=0;i<nav.nodes.length;i+=2){
      const n=nav.nodes[i]
      if(n.z<=.5&&n.edges.length>=5&&n.y>=.4)consider(n)
    }
  }
  return best?copy(best):undefined
}

export type Pad={position:Vec}
// The largest survival rosters outnumber the authored spawn sockets.
// Choose an adjacent walkable tile before making a new opponent visible.
export function openSpawn(nav:Nav,point:Vec,occupied:Vec[]){
  const clear=(p:Vec)=>occupied.every(a=>Math.abs(a.y-p.y)>1.55||flatDist(a,p)>1.75)
  if(clear(point))return point
  const enemySide=point.z<0
  let best:Vec|undefined,cost=Infinity
  for(const n of nav.nodes){
    if(n.edges.length<5||Math.abs(n.y-point.y)>.48)continue
    const d=flatDist(n,point)
    if(d>5.75)continue
    const penalty=enemySide&&n.z>.5?10:0
    const base=d+Math.abs(n.z-point.z)*.44
    if(base>=6.5)continue
    const value=base+penalty
    if(value>=cost||!clear(n)||!nav.canWalk(n,point))continue
    best=n;cost=value
  }
  return best?copy(best):point
}
export type Gate={position:Vec;exit:Vec;id:number}
const blue=0x4dfff5,amber=0xffbf42,ink=0x13293b,rim=0x456375,half=Math.PI/2
export class Routes {
 readonly pads:Pad[]=[]
 readonly gates:Gate[]=[]
 private waitUntil=0
 constructor(map:Arena,space:Space){
   for(const [x,z] of map.pads??[])this.pads.push({position:space.point([x,z])})
   for(const [id,[a,b]] of (map.gates??[]).entries()){
     const link=(p:P,q:P)=>this.gates.push({position:space.point(p),exit:space.point(q),id})
     link(a,b);link(b,a)
   }
 }
 private close(a:Body,b:Vec){return a.ground&&Math.abs(a.y-b.y)<.48&&flatDist(a,b)<1.46}
 braced(a:Body){return this.pads.some(p=>this.close(a,p.position))}
 phase(a:Body,t:number){
   if(t<this.waitUntil)return false
   const gate=this.gates.find(g=>this.close(a,g.position))
   if(!gate)return false
   Object.assign(a,gate.exit,{vy:0,ground:true})
   this.waitUntil=t+1.45
   return true
 }
 hint(a:Body,t:number,crouch='C',portal='Q'){
   if(!a.ground)return ''
   if(this.braced(a))return crouch+'　/　蹲姿架枪 · 后坐降低 30%'
   if(this.gates.some(g=>this.close(a,g.position)))return t<this.waitUntil?'传送冷却 '+(this.waitUntil-t).toFixed(1)+'s':portal+'　/　传送至对侧'
   return ''
 }
 // Static geometry joins the terrain batches. No per-frame objects or fake
 // colliders, and rebuilding a match never appends to the catalogue's arena.
 stage(map:Arena):Arena{
   const b=new Builder(map)
   for(const {position:{x,y,z}} of this.pads){
     const f=y+.055
     b.cyl(x,f,z,1.39,1.46,.095,ink,12)
     b.cyl(x,f+.057,z,1.22,1.26,.035,rim,12)
     b.ring(x,f+.086,z,1.29,.045,amber,half,0,0,true)
     b.ring(x,f+.097,z,1.09,.022,ink,half)
     for(const sign of [-1,1])for(let k=0;k<3;k++)
       b.box(x+sign*.255,f+.115,z-.38+k*.36,.7,.038,.123,amber,-sign*.52,0,0,true)
     for(const sign of [-1,1]){
       b.box(x+sign*1.1,f+.18,z,.15,.32,.8,ink)
       b.box(x+sign*1.1,f+.36,z,.1,.037,.68,amber,0,0,0,true)
     }
   }
   for(const {position:{x,y,z}} of this.gates){
     const f=y+.08
     b.cyl(x,f,z,1.32,1.4,.1,ink,16)
     for(const r of [.73,1.16])b.ring(x,f+.07,z,r,.04,blue,half,0,0,true)
     const a=Math.atan2(-x,-z),s=Math.sin(a),c=Math.cos(a)
     const center=(u:number)=>[x+u*c,z-u*s]
     for(const side of [-1,1]){
       const [xx,zz]=center(side*1.14)
       b.box(xx,f+1.45,zz,.21,2.94,.34,ink,a)
       b.box(xx+s*.18,f+1.42,zz+c*.18,.086,2.45,.027,blue,a,0,0,true)
       b.box(xx,f+.24,zz,.42,.45,.6,rim,a)
       b.box(xx,f+2.76,zz,.39,.32,.53,rim,a)
     }
     b.box(x,f+2.97,z,2.47,.27,.45,ink,a)
     b.box(x+s*.24,f+2.97,z+c*.24,1.49,.057,.05,blue,a,0,0,true)
     b.text(x,f+3.39,z,2.17,.51,'Q   /   LINK',blue,a,0,ink)
   }
   return {...map,deco:map.deco.concat(b.deco)}
 }
}
