import * as T from 'three'
import {createGun,type Camo,type WeaponId} from '../art/actorGuns'

/** One reusable, demand-rendered armoury canvas. Repainting the bench does not
 * allocate new WebGL contexts or keep a second animation loop running in play. */
class Bench {
 readonly renderer=new T.WebGLRenderer({alpha:true,antialias:true})
 readonly canvas=this.renderer.domElement
 private scene=new T.Scene()
 private cam=new T.OrthographicCamera(-1,1,.5,-.5,.01,12)
 private pivot=new T.Group()
 private item?:ReturnType<typeof createGun>
 private observer=new ResizeObserver(()=>this.draw())
 private x=0
 private y=0
 constructor(){
   this.renderer.setPixelRatio(Math.min(2,devicePixelRatio))
   this.renderer.setClearColor(0x000000,0)
   this.cam.position.set(0,0,3)
   this.pivot.rotation.order='YXZ'
   const light=new T.DirectionalLight(0xfffae8,2.15)
   light.position.set(-2,4,3)
   const rim=new T.DirectionalLight(0x92eaff,3.25)
   rim.position.set(2,3,-4)
   this.scene.add(this.pivot,new T.HemisphereLight(0xe8f7ff,0x7696b7,1.85),light,rim)
   const c=this.canvas
   c.setAttribute('aria-label','武器预览，拖动旋转，双击复位')
   c.onpointerdown=e=>{this.x=e.clientX;this.y=e.clientY;c.setPointerCapture(e.pointerId)}
   c.onpointermove=e=>{
     if(!c.hasPointerCapture(e.pointerId))return
     this.pivot.rotation.y+=(e.clientX-this.x)*.012
     this.pivot.rotation.x=T.MathUtils.clamp(this.pivot.rotation.x+(e.clientY-this.y)*.009,-1.35,1.35)
     this.x=e.clientX;this.y=e.clientY;this.draw()
   }
   c.ondblclick=()=>this.reset()
 }
 private bounds=new T.Vector3()
 private reset(){
   this.pivot.rotation.set(.13,1.16,-.055,'YXZ');this.draw()
 }
 private draw(){
   if(!this.item||!this.canvas.isConnected)return
   const w=this.canvas.clientWidth,h=this.canvas.clientHeight
   if(!w||!h)return
   this.renderer.setSize(w,h,false)
   const a=w/h,v=Math.max(this.bounds.y*1.55,this.bounds.z*1.14/a,.12)
   Object.assign(this.cam,{left:-v*a/2,right:v*a/2,top:v/2,bottom:-v/2})
   this.cam.updateProjectionMatrix();this.renderer.render(this.scene,this.cam)
 }
 attach(host:HTMLElement,id:WeaponId,accent:number,camo?:Camo){
   this.detach()
   const item=this.item=createGun(id,accent,camo)
   const box=new T.Box3().setFromObject(item.root)
   box.getSize(this.bounds);item.root.position.sub(box.getCenter(new T.Vector3()))
   this.pivot.add(item.root);host.append(this.canvas)
   this.observer.observe(host);this.reset()
 }
 detach(){
   this.observer.disconnect();this.canvas.remove()
   if(!this.item)return
   this.item.root.removeFromParent();this.item.dispose();this.item=undefined
   this.renderer.renderLists.dispose()
 }
}
let bench:Bench|undefined
export function preview(host:HTMLElement,id:WeaponId,accent:number,camo?:Camo){
 try{
   bench??=new Bench()
   bench.attach(host,id,accent,camo)
 }catch(e){
   host.textContent='预览不可用 · 可在靶场试用'
   console.warn('Preview unavailable',e)
 }
}
export function detachPreview(){bench?.detach()}
