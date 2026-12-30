import { Box3, Raycaster, Vector3 } from 'three'
import type {createBot} from './art/actorBots'
import type {Space} from './space'
import {aimRangeAt, reachAt, magnetAt} from './catalog'

export type Target={alive:boolean; model:ReturnType<typeof createBot>}
export type Impact<T>={target:T;head:boolean;point:Vector3;distance:number;assisted:boolean}
export {magnetMeters} from './catalog'
type Cover=Pick<Space,'ray'|'thickness'>
const raycaster=new Raycaster()
const box=new Box3(),a=new Vector3(),b=new Vector3(),c=new Vector3()
const rayPoint=new Vector3(),edgePoint=new Vector3(),toPoint=new Vector3()
const center=new Vector3(),aim=new Vector3()

/** Test posed armor only. The weapon, muzzle and floating rarity marker are outside hitMeshes. */
export function trace<T extends Target>(targets:readonly T[],origin:Vector3,direction:Vector3,
  range:number,cover:Cover,magnet=0,breach=0):Impact<T>[] {
  const hits:Impact<T>[]=[]
  const penetration=reachAt(breach)
  const margin=magnetAt(magnet)
  raycaster.set(origin,direction)
  raycaster.near=.001
  raycaster.far=penetration?range:Math.min(range,cover.ray(origin,direction,range))
  for(const target of targets){
    if(!target.alive||!target.model.root.visible)continue
    const {root,head,hitMeshes}=target.model
    root.updateWorldMatrix(true,true)
    const first=raycaster.intersectObjects(hitMeshes,false)[0]
    if(!first||first.distance>=raycaster.far)continue
    if(penetration&&cover.thickness(origin,direction,first.distance)>penetration)continue
    hits.push({target,head:first.object===head,point:first.point,distance:first.distance,assisted:false})
  }
  // A direct body hit can never be promoted to a headshot by the near-miss perk.
  if(hits.length||!margin)return hits.sort((a,b)=>a.distance-b.distance)

  // For a missed ray the closest point on a triangle projects onto an edge.
  // Compare in world metres so joint scaling, crouch and camera zoom cannot change the bonus.
  let best=margin*margin
  const correction=new Vector3()
  let found=false
  const edge=(p:Vector3,q:Vector3,opposite:Vector3)=>{
    const error=raycaster.ray.distanceSqToSegment(p,q,rayPoint,edgePoint)
    if(error>=best)return
    toPoint.subVectors(edgePoint,origin)
    const len=toPoint.length()
    if(!len||len>range||toPoint.dot(direction)<=0||origin.distanceTo(rayPoint)>=raycaster.far)return
    toPoint.divideScalar(len)
    if(penetration?cover.thickness(origin,toPoint,len)>penetration:cover.ray(origin,toPoint,len)<len-.0001)return
    best=error
    // Nudge a boundary sample a few microns inside this triangle to avoid edge roundoff.
    correction.copy(edgePoint).lerp(opposite,.00001).lerp(p,.00001).lerp(q,.00001)
      .sub(origin).normalize()
    found=true
  }
  for(const target of targets){
    if(!target.alive||!target.model.root.visible)continue
    for(const mesh of target.model.hitMeshes){
      const {geometry:g,matrixWorld:m}=mesh
      if(!g.boundingBox)g.computeBoundingBox()
      box.copy(g.boundingBox!).applyMatrix4(m).expandByScalar(Math.sqrt(best))
      if(!raycaster.ray.intersectsBox(box))continue
      const pos=g.getAttribute('position'),idx=g.index
      const count=idx?idx.count:pos.count
      for(let i=0;i<count;i+=3){
        a.fromBufferAttribute(pos,idx?idx.getX(i):i).applyMatrix4(m)
        b.fromBufferAttribute(pos,idx?idx.getX(i+1):i+1).applyMatrix4(m)
        c.fromBufferAttribute(pos,idx?idx.getX(i+2):i+2).applyMatrix4(m)
        edge(a,b,c);edge(b,c,a);edge(c,a,b)
      }
    }
  }
  if(!found)return []
  // Re-test at the corrected angle. An intervening plate still takes precedence over the helmet.
  const corrected=trace(targets,origin,correction,range,cover,0,breach)
  for(const hit of corrected)hit.assisted=true
  return corrected
}

export function aimPoint(target:Target,head:boolean,out=new Vector3()){
  const model=target.model
  if(head)return model.head.getWorldPosition(out)
  return model.body.localToWorld(out.set(0,.40,0))
}

export function acquire<T extends Target>(targets:readonly T[],origin:Vector3,forward:Vector3,range:number,
  cover:Cover,lock:number,head:boolean,breach=0):T|undefined {
  if(!lock)return
 let nearest=Math.cos(aimRangeAt(lock)*Math.PI/180),result:T|undefined
  for(const target of targets){
    if(!target.alive)continue
    aimPoint(target,head,center)
    aim.subVectors(center,origin)
    const len=aim.length()
    if(!len||len>range)continue
    aim.divideScalar(len)
    const dot=forward.dot(aim)
    if(dot<nearest)continue
    if(breach?cover.thickness(origin,aim,len)>reachAt(breach):cover.ray(origin,aim,len)<len-.001)continue
    nearest=dot;result=target
  }
  return result
}
