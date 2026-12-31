import type {Arena,Block,P} from './maps/schema'
export interface Vec { x:number;y:number;z:number }
export type Surface={point:Vec;normal:Vec;style:Block['style'];distance:number;edge:number}
export type Body=Vec&{vy:number;ground:boolean}
export const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
export const distance=(a:Vec,b:Vec)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
export const flatDist=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.z-b.z)
export const copy=(a:Vec):Vec=>({x:a.x,y:a.y,z:a.z})
export const above=(a:Vec,y:number):Vec=>({x:a.x,y:a.y+y,z:a.z})
export const at=(o:Vec,d:Vec,t:number):Vec=>({x:o.x+d.x*t,y:o.y+d.y*t,z:o.z+d.z*t})
export const towards=(a:Vec,b:Vec):Vec=>{const t=distance(a,b)||.001;return{x:(b.x-a.x)/t,y:(b.y-a.y)/t,z:(b.z-a.z)/t}}
export const forward=(yaw:number,pitch:number):Vec=>({x:-Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)})
export const turn=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
/** Bearing of a world-space source on the player's screen. */
export const relativeBearing=(source:Vec,camera:Vec,yaw:number)=>
  turn(0,Math.atan2(source.x-camera.x,-(source.z-camera.z))+yaw)
export const yawTo=(a:Vec,b:Vec)=>Math.atan2(a.x-b.x,a.z-b.z)
export const pitchTo=(a:Vec,b:Vec)=>Math.atan2(b.y-a.y,flatDist(a,b))
export const FOOT=.365,HEIGHT=1.87,STEP=.36
const E=.0001
type Zone=Block&{minX:number;maxX:number;minZ:number;maxZ:number;sx:number;sz:number;mid:number}
function zone(b:Block):Zone {
  const {x,z,w,d,base,h,dir}=b
  return {...b,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,
    sx:dir==='+x'?h/w:dir==='-x'?-h/w:0,sz:dir==='+z'?h/d:dir==='-z'?-h/d:0,mid:base+h*(dir?.5:1)}
}
function top(b:Zone,x:number,z:number){
  return b.dir?clamp(b.mid+(x-b.x)*b.sx+(z-b.z)*b.sz,b.base,b.base+b.h):b.mid
}
function touches(b:Zone,x:number,z:number,r:number){
  const u=Math.max(b.minX-x,x-b.maxX,0),v=Math.max(b.minZ-z,z-b.maxZ,0)
  return u*u+v*v<=r*r
}
/** Clip a ray to the four sides, bottom, and the actual sloped top plane of a solid. */
function intersect(b:Zone,o:Vec,d:Vec,max:number,out:number[]){
  let near=0,far=max
  if(Math.abs(d.x)<1e-8){if(o.x<b.minX||o.x>b.maxX)return false}
  else{
    const a=(b.minX-o.x)/d.x,c=(b.maxX-o.x)/d.x
    near=Math.max(near,Math.min(a,c));far=Math.min(far,Math.max(a,c))
    if(near>=far)return false
  }
  if(Math.abs(d.z)<1e-8){if(o.z<b.minZ||o.z>b.maxZ)return false}
  else{
    const a=(b.minZ-o.z)/d.z,c=(b.maxZ-o.z)/d.z
    near=Math.max(near,Math.min(a,c));far=Math.min(far,Math.max(a,c))
    if(near>=far)return false
  }
  if(d.y>1e-8)near=Math.max(near,(b.base-o.y)/d.y)
  else if(d.y< -1e-8)far=Math.min(far,(b.base-o.y)/d.y)
  else if(o.y<b.base)return false
  const diff=b.mid+(o.x-b.x)*b.sx+(o.z-b.z)*b.sz-o.y
  const slope=d.y-b.sx*d.x-b.sz*d.z
  if(slope>1e-8)far=Math.min(far,diff/slope)
  else if(slope< -1e-8)near=Math.max(near,diff/slope)
  else if(diff<0)return false
  if(near+1e-5>=far)return false
  out[0]=near;out[1]=far
  return true
}
export class Space {
  blocks:Zone[]
  private tmp=[0,0]
  private spans:number[]=[]
  private buckets:Zone[][]=[]
  private cols:number
  private rows:number
  halfX:number; halfZ:number
  constructor(public map:Arena){
    this.halfX=map.size[0]/2;this.halfZ=map.size[1]/2
    this.blocks=map.blocks.map(zone)
    this.cols=Math.ceil(map.size[0]/3);this.rows=Math.ceil(map.size[1]/3)
    for(let z=0;z<this.rows;z++)for(let x=0;x<this.cols;x++){
      const a=x*3-this.halfX,b=z*3-this.halfZ
      this.buckets.push(this.blocks.filter(o=>o.minX<a+3.85&&o.maxX>a-.85&&o.minZ<b+3.85&&o.maxZ>b-.85))
    }
  }
  local(x:number,z:number){
    return this.buckets[clamp(Math.floor((x+this.halfX)/3),0,this.cols-1)+clamp(Math.floor((z+this.halfZ)/3),0,this.rows-1)*this.cols]
  }
  floor(x:number,z:number,limit=Infinity,r=0){
    let f=0
    for(const b of this.local(x,z))if(touches(b,x,z,r)){
      const h=top(b,x,z)
      if(h>f&&h<=limit+E)f=h
    }
    return f
  }
  point([x,z]:P):Vec{return{x,y:this.floor(x,z),z}}
  clear(x:number,y:number,z:number,r=FOOT,h=HEIGHT){
    if(Math.abs(x)>this.halfX-r||Math.abs(z)>this.halfZ-r)return false
    for(const b of this.local(x,z))if(b.base<y+h-E&&top(b,x,z)>y+E&&touches(b,x,z,r))return false
    return true
  }
  /** Sliding capsule. Crossings are subdivided so a dash cannot skip thin walls. */
  move(a:Body,dx:number,dz:number,dt:number,gravity:number,r=FOOT,h=HEIGHT){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.115))
    const slide=(x:number,z:number)=>{
      const support=this.floor(x,z,a.y+(a.ground?STEP:.03),r)
      const y=a.ground&&support>=a.y-STEP?support:Math.max(a.y,support)
      if(!this.clear(x,y,z,r,h))return false
      a.x=x;a.z=z;a.y=y
      if(y-support>.03)a.ground=false
      return true
    }
    for(let i=0;i<n;i++){
      const x=clamp(a.x+dx/n,-this.halfX+r,this.halfX-r),z=clamp(a.z+dz/n,-this.halfZ+r,this.halfZ-r)
      if(!slide(x,z)){slide(x,a.z);slide(a.x,z)}
    }
    a.vy-=gravity*dt
    let y=a.y+a.vy*dt
    if(a.vy>0){
      for(const b of this.local(a.x,a.z))if(touches(b,a.x,a.z,r)&&b.base>=a.y+h-E&&b.base<y+h){
        y=b.base-h;a.vy=0
      }
    }
    const f=this.floor(a.x,a.z,a.y+.033,r)
    if(y<=f+E&&a.vy<=0){a.y=f;a.vy=0;a.ground=true}
    else {a.y=y;a.ground=false}
  }
  ray(o:Vec,d:Vec,max=100,contact?:{block?:Zone}){
    let dist=d.y<-.00001?Math.min(max,-o.y/d.y):max
    for(const b of this.blocks){
      if(!intersect(b,o,d,dist,this.tmp))continue
      dist=this.tmp[0]
      if(contact)contact.block=b
    }
    return dist
  }
  surface(o:Vec,d:Vec,max:number):Surface|undefined{
    const contact:{block?:Zone}={}
    const distance=this.ray(o,d,max,contact)
    if(distance>=max||distance<.001)return
    const point=at(o,d,distance),{x,y,z}=point,b=contact.block
    if(!b){
      if(Math.abs(x)>this.halfX||Math.abs(z)>this.halfZ)return
      return {point,normal:{x:0,y:1,z:0},distance,style:'concrete',edge:Infinity}
    }
    const dx=b.w*.5-Math.abs(x-b.x),dz=b.d*.5-Math.abs(z-b.z)
    const dy=Math.min(y-b.base,top(b,x,z)-y)
    let normal:Vec,edge:number
    if(dx<1e-6){normal={x:Math.sign(x-b.x),y:0,z:0};edge=Math.min(dy,dz)}
    else if(dz<1e-6){normal={x:0,y:0,z:Math.sign(z-b.z)};edge=Math.min(dx,dy)}
    else{
      const k=1/Math.hypot(1,b.sx,b.sz)
      normal=y-b.base<1e-6?{x:0,y:-1,z:0}:{x:-b.sx*k,y:k,z:-b.sz*k}
      edge=Math.min(dx,dz)
    }
    return {point,normal,distance,edge,style:b.style}
  }
  occluded(a:Vec,b:Vec){
    const len=distance(a,b)
    if(len<.003)return false
    const d=towards(a,b)
    for(const w of this.blocks)if(intersect(w,a,d,len-.002,this.tmp))return true
    return false
  }
  thickness(o:Vec,d:Vec,len:number){
    // Intersections are ordered by entry distance. Overlapping colliders
    // describe one solid span. Count that material once and skip all air.
    const spans=this.spans
    let count=0
    for(const b of this.blocks){
      if(!intersect(b,o,d,len,this.tmp))continue
      let i=count
      while(i>0&&spans[i-2]>this.tmp[0]){
        spans[i]=spans[i-2];spans[i+1]=spans[i-1];i-=2
      }
      spans[i]=this.tmp[0];spans[i+1]=this.tmp[1];count+=2
    }
    let exit=0,total=0
    for(let i=0;i<count;i+=2){
      const end=spans[i+1]
      if(end>exit){total+=end-Math.max(exit,spans[i]);exit=end}
    }
    return total
  }
}

export interface Node extends Vec {id:number;edges:number[]}
class MinHeap {
  a:number[]=[];d:number[]=[]
  push(id:number,val:number){
    let i=this.a.length
    while(i>0){
      const p=(i-1)>>1
      if(this.d[p]<=val)break
      this.a[i]=this.a[p];this.d[i]=this.d[p];i=p
    }
    this.a[i]=id;this.d[i]=val
  }
  pop(){
    const first=this.a[0],v=this.a.pop()!,cost=this.d.pop()!
    if(!this.a.length)return first
    let i=0
    while(i*2+1<this.a.length){
      let c=i*2+1
      if(c+1<this.a.length&&this.d[c+1]<this.d[c])c++
      if(this.d[c]>=cost)break
      this.d[i]=this.d[c];this.a[i]=this.a[c];i=c
    }
    this.d[i]=cost;this.a[i]=v
    return first
  }
}
export class Nav {
  nodes:Node[]=[]
  private cells:Node[][]=[]
  cols:number;rows:number;unit=.67
  private cost:Float32Array;private from:Int32Array;private closed:Uint8Array
  constructor(public space:Space){
    const r=.405
    const u=this.unit
    this.cols=Math.floor(space.halfX*2/u);this.rows=Math.floor(space.halfZ*2/u)
    for(let iz=0;iz<this.rows;iz++)for(let ix=0;ix<this.cols;ix++){
      const x=(ix-(this.cols-1)/2)*u,z=(iz-(this.rows-1)/2)*u
      const cell:Node[]=[];this.cells.push(cell)
      const heights=[0]
      for(const b of space.local(x,z))if(touches(b,x,z,r))heights.push(top(b,x,z))
      for(const y of heights){
        if(!space.clear(x,y,z,r)||cell.some(a=>Math.abs(a.y-y)<.015))continue
        const node:Node={x,y,z,id:this.nodes.length,edges:[]}
        cell.push(node);this.nodes.push(node)
      }
    }
    const N=this.nodes.length
    this.cost=new Float32Array(N);this.from=new Int32Array(N);this.closed=new Uint8Array(N)
    for(let i=0;i<this.cells.length;i++)for (const a of this.cells[i]){
      for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
        if(!di&&!dj)continue
        const j=i+di+dj*this.cols
        if(!this.cells[j]||Math.abs((j%this.cols)-(i%this.cols))>1)continue
        for(const b of this.cells[j]){
          if(b.y-a.y>.66||a.y-b.y>5.5)continue
          if(this.canWalk(a,b,.38))a.edges.push(b.id)
        }
      }
    }
  }
  nearest(p:Vec){
    const ix=Math.round(p.x/this.unit+(this.cols-1)/2),iz=Math.round(p.z/this.unit+(this.rows-1)/2)
    let best:Node|undefined,dist=Infinity
    for(let ring=0;ring<7;ring++){
      for(let dx=-ring;dx<=ring;dx++)for(let dz=-ring;dz<=ring;dz++){
        if(Math.abs(dx)!==ring&&Math.abs(dz)!==ring)continue
        const cell=this.cells[ix+dx+(iz+dz)*this.cols]
        if(!cell)continue
        for(const n of cell){
          if(!n.edges.length)continue
          const d=(n.x-p.x)**2+(n.z-p.z)**2+2.8*(n.y-p.y)**2
          if(d<dist){dist=d;best=n}
        }
      }
      if(best&&dist<(ring+.45)**2*this.unit*this.unit)break
    }
    return best??this.nodes[0]
  }
  canWalk(a:Vec,b:Vec,r=.39){
    const n=Math.max(2,Math.ceil(flatDist(a,b)/.245))
    let y=a.y
    for(let k=1;k<=n;k++){
      const x=a.x+(b.x-a.x)*k/n,z=a.z+(b.z-a.z)*k/n
      const f=this.space.floor(x,z,y+STEP,r)
      if(!this.space.clear(x,f,z,r))return false
      y=f
    }
    return Math.abs(b.y-y)<.32
  }
  route(start:Vec,goal:Vec,clearance=.39){
    const first=this.nearest(start),end=this.nearest(goal)
    if(!first||!end)return []
    if(first.id===end.id)return [copy(end)]
    const {cost,from,closed,nodes}=this
    cost.fill(Infinity);closed.fill(0)
    const heap=new MinHeap()
    cost[first.id]=0;from[first.id]=-1;heap.push(first.id,0)
    let nearest=first,dist=Infinity
    while(heap.a.length){
      const i=heap.pop()
      if(closed[i])continue
      closed[i]=1
      const cur=nodes[i],toEnd=distance(cur,end)
      if(toEnd<dist){nearest=cur;dist=toEnd}
      if(i===end.id)break
      for(const j of cur.edges){
        if(closed[j])continue
        const next=nodes[j],step=cost[i]+distance(cur,next)
        if(step>=cost[j])continue
        cost[j]=step;from[j]=i
        heap.push(j,step+distance(next,end))
      }
    }
    const raw:Vec[]=[]
    for(let i=nearest.id;i!==-1;i=from[i])raw.push(nodes[i])
    raw.reverse()
    const path:Vec[]=[]
    let cur=start
    for(let i=0;i<raw.length;){
      let j=Math.min(raw.length-1,i+12)
      while(j>i&&!this.canWalk(cur,raw[j],clearance))j--
      cur=raw[j];path.push(copy(cur));i=j+1
    }
    return path
  }
}

