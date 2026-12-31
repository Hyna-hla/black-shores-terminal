import * as T from 'three'
import type {Surface,Vec} from '../space'
import type {WeaponId} from '../catalog'

const limit=144
const zAxis=new T.Vector3(0,0,1)
// One low-poly crater with a broken, bevelled lip. It lies in the tangent
// plane, so walking past it or scoping back in keeps it on the same face.
function crater(){
  const pos:number[]=[],colors:number[]=[]
  const color=new T.Color()
  const vertex=(i:number,r:number,c:number)=>{
    const a=i*Math.PI/7
    pos.push(r*Math.cos(a),r*Math.sin(a),0)
    color.setHex(c);colors.push(color.r,color.g,color.b)
  }
  const rim=[.87,.68,.81,.89,.66,.76,1,.76,.85,.71,.96,.85,.66,.82]
  for(let i=0;i<14;i++){
    const a=rim[i],b=rim[(i+1)%14]
    const lip=i%3===1?0x7d8d98:i<7?0xebf2f6:0xb1c1c6
    vertex(i,0,0x03070c);vertex(i,a*.58,0x101a25);vertex(i+1,b*.58,0x17202d)
    vertex(i,a*.58,0x374554);vertex(i,a,lip);vertex(i+1,b,lip)
    vertex(i,a*.58,0x182633);vertex(i+1,b,lip);vertex(i+1,b*.58,0x283541)
    if(i%3===0){
      vertex(i,a*.9,lip);vertex(i+.48,1,0xa1acb2);vertex(i+.64,b*.8,0x334458)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return g
}
export class ImpactMarks {
  readonly mesh=new T.InstancedMesh(crater(),new T.MeshBasicMaterial({
    vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }),limit)
  private index=0
  private stamp=new T.Object3D()
  private normal=new T.Vector3()
  private glance=new T.Vector3()
  private tint=new T.Color()
  constructor(){
    // Draw after the opaque environment so its depth buffer clips the
    // stamps even if the material was allocated before the world.
    this.mesh.renderOrder=4
    this.mesh.count=0;this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.name='impact marks'
  }
  add(hit:Surface,id:WeaponId,ray?:Vec,paper?:boolean){
    const radius=Math.min(hit.edge,id==='rail'?.046:id==='shotgun'?.022:id==='cannon'?.039:.03)
    if(radius<.007)return
    const m=this.stamp,n=this.normal.copy(hit.normal)
    m.position.copy(hit.point).addScaledVector(n,.0035)
    m.quaternion.setFromUnitVectors(n,zAxis)
    const angle=ray?this.glance.copy(ray).applyQuaternion(m.quaternion):undefined
    m.quaternion.invert()
    // A grazing round cuts a longer groove in the direction of travel.
    // Clamp its entire footprint to the face, including the far lip.
    const grazing=angle&&Math.abs(angle.z)<.82
    m.rotateZ(grazing?Math.atan2(angle.y,angle.x):this.index*2.39996)
    const major=grazing?Math.min(hit.edge,radius*1.9,radius/Math.abs(angle.z)):radius
    m.scale.set(major,radius,1)
    m.updateMatrix()
    this.mesh.setMatrixAt(this.index,m.matrix)
    const color=paper!==undefined?(paper?0x00eaff:0xff6728):
      hit.style==='glass'?0xacf9ff:hit.style==='crate'?0xffcc84:0xffffff
    this.mesh.setColorAt(this.index,this.tint.setHex(color))
    this.index=(this.index+1)%limit
    this.mesh.count=Math.min(limit,this.mesh.count+1)
    this.mesh.instanceMatrix.needsUpdate=true
    this.mesh.instanceColor!.needsUpdate=true
  }
  clear(){this.index=this.mesh.count=0}
  dispose(){this.mesh.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose()}
}
