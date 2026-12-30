import * as T from 'three'
import type {Space,Body} from '../space'

// Dynamic feet must never appear in the arena's cached directional shadow.
// One instanced draw follows live bodies, including on sloping walkways.
export class ContactShadows {
  readonly mesh
  private matrix=new T.Matrix4()
  constructor(count:number){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`
        varying vec2 local;
        void main(){
          local=position.xy*2.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 local;
        void main(){
          float r=dot(local,local);
          float a=1.-smoothstep(.05,1.,r);
          gl_FragColor=vec4(.011,.023,.046,.52*a*a);
          #include <colorspace_fragment>
        }`
    })
    this.mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,count)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled=false
    this.mesh.count=0
  }
  place(enemies:{body:Body;alive:boolean;kind:string}[],space:Space){
    let i=0
    for(const e of enemies){
      if(!e.alive)continue
      const {x,y,z}=e.body,base=space.floor(x,z,y+.1)
      if(y-base>.46)continue
      const dx=space.floor(x+.1,z,base+.15)-space.floor(x-.1,z,base+.15)
      const dz=space.floor(x,z+.1,base+.15)-space.floor(x,z-.1,base+.15)
      const r=(e.kind==='boss'?1.9:e.kind==='heavy'?1.58:1.36)*(1-(y-base)*.45)
      this.matrix.set(r,0,0,x,Math.abs(dx)<.27?dx*5*r:0,Math.abs(dz)<.27?dz*4*r:0,1,base+.036,0,r*.8,0,z,0,0,0,1)
      this.mesh.setMatrixAt(i++,this.matrix)
    }
    this.mesh.count=i
    if(i)this.mesh.instanceMatrix.needsUpdate=true
  }
  dispose(){this.mesh.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose()}
}
