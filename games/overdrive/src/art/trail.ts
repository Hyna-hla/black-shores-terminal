import * as T from 'three'
import type {Walk} from '../guidance'
import {flatDist,type Space,type Vec} from '../space'

// One instanced draw, aligned to the floor. The world depth buffer hides
// the continuation behind walls. Drop-offs never get floating crossbars.
export class Waymarks {
  private mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  readonly mesh:T.InstancedMesh<T.BufferGeometry,T.MeshBasicMaterial>
  private prior?:Walk
  private frame=new T.Matrix4()
  constructor(){
    const g=new T.BufferGeometry(),pos:number[]=[],rgb:number[]=[]
    const wedge=(width:number,depth:number,shift:number,c:number)=>{
      const tint=new T.Color(c)
      for(const side of [-1,1]){
        const x=width*side
        pos.push(0,shift,0,x,shift-.24,0,x,shift-.24-depth,0,0,shift,0,x,shift-.24-depth,0,0,shift-depth,0)
        for(let i=0;i<6;i++)rgb.push(tint.r,tint.g,tint.b)
      }
    }
    wedge(.295,.158,.193,0x063844);wedge(.259,.085,.166,0x63fff5)
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    this.mesh=new T.InstancedMesh(g,this.mat,32)
    this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.count=0
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  update(path:Walk|undefined,space:Space,player:Vec,remaining:number,ads:number){
    this.mesh.visible=!!path&&remaining>0&&ads<.85
    if(!this.mesh.visible||!path)return
    this.mat.opacity=.92*Math.min(1,remaining*2.5)*(1-ads)
    if(path===this.prior)return
    this.prior=path
    let n=0
    // Position from the destination backwards, so the ticks stay planted
    // as the player walks toward the next corner.
    const points=path.points
    for(let i=1;i<points.length&&n<32;i++){
      const a=points[i-1],b=points[i],len=flatDist(a,b)
      if(len<.12)continue
      const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len
      for(let left=.53;left<len-.1&&n<32;left+=1.28){
        const x=b.x-left*dx,z=b.z-left*dz,d=Math.hypot(player.x-x,player.z-z)
        if(d>16||d<1.12||i===points.length-1&&left<2.38)continue
        const max=a.y+(b.y-a.y)*(1-left/len)+.38
        const y=space.floor(x,z,max)
        const across=space.floor(x-dz*.28,z+dx*.28,y+.25)-space.floor(x+dz*.28,z-dx*.28,y+.25)
        const along=space.floor(x+dx*.22,z+dz*.22,y+.25)-space.floor(x-dx*.22,z-dz*.22,y+.25)
        if(Math.abs(across)>.38||Math.abs(along)>.31||!space.clear(x,y,z,.15,.2))continue
        this.frame.set(-dz,dx,0,x, across/.56,along/.44,1,y+.04, dx,dz,0,z, 0,0,0,1)
        this.mesh.setMatrixAt(n++,this.frame)
      }
    }
    this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true
  }
  dispose(){this.mesh.dispose();this.mesh.geometry.dispose();this.mat.dispose()}
}
