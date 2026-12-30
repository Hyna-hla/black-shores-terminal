import {Matrix4,Vector3,type PerspectiveCamera,type Object3D} from 'three'
import {aimPoint,type Target} from '../ballistics'
import type {Projection} from '../sensors'

// Read the same articulated joints used by the bullet meshes. The edge
// thumbnail uses hip space so a target behind the camera never projects
// through the near plane or covers the crosshair.
const local=new Matrix4(),v=new Vector3(),head=new Vector3(),chest=new Vector3()
const inView=(p:Vector3)=>p.z> -1&&p.z<1&&Math.abs(p.x)<.998&&Math.abs(p.y)<.998
const px=(n:number)=>Math.round(n*10)/10
export function drawSkeleton(path:SVGPathElement,e:Target,camera:PerspectiveCamera,full:boolean,
                             width:number,height:number,index:number):Projection|undefined{
 const {root,body,head:helmet,joints:{hips,arms,legs}}=e.model
 head.setFromMatrixPosition(helmet.matrixWorld).project(camera)
 aimPoint(e,false,chest).project(camera)
 const edge=!inView(chest)&&!inView(head)
 if(edge&&!full)return
 let cx=0,cy=0,right=false
 if(edge){
   v.setFromMatrixPosition(hips.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
   right=v.x>=0
   cx=right?width-30:30
   cy=height*.52+(index%2?1:-1)*Math.ceil(index/2)*Math.min(35,height*.05)
   local.copy(root.matrixWorld).invert()
 }
 const pos=(bone:Object3D,x=0,y=0,z=0)=>{
   v.set(x,y,z).applyMatrix4(bone.matrixWorld)
   if(edge){
     v.applyMatrix4(local)
     return px(cx+v.x*16)+' '+px(cy+(1-v.y)*16)
   }
   v.project(camera)
   return px((.5+v.x*.5)*width)+' '+px((.5-v.y*.5)*height)
 }
 const neck=pos(body,0,.53,0),pelvis=pos(hips),skull=pos(helmet)
 let d='M'+skull+'L'+neck+'L'+pelvis
 for(const a of arms)d+='M'+neck+'L'+pos(a.upper)+'L'+pos(a.fore)+'L'+pos(a.fore,0,0,-.341)
 for(const l of legs)d+='M'+pelvis+'L'+pos(l.thigh)+'L'+pos(l.knee)+'L'+pos(l.foot)
 if(edge){
   const dir=right?1:-1
   d+='M'+(cx+dir*10)+' '+(cy-5)+'l'+(dir*5)+' 5l'+(-dir*5)+' 5'
 }
 const radius=edge?2.5:Math.min(13,Math.max(2.5,px(height*.058*camera.projectionMatrix.elements[5]/
   Math.max(.1,camera.position.distanceTo(v.setFromMatrixPosition(helmet.matrixWorld))))))
 d+='M'+skull+'m-'+radius+' 0a'+radius+' '+radius+' 0 1 0 '+2*radius+' 0a'+radius+' '+radius+' 0 1 0 -'+2*radius+' 0'
 if(/NaN|Infinity/.test(d))return
 path.setAttribute('d',d)
 return edge?'edge':'body'
}
