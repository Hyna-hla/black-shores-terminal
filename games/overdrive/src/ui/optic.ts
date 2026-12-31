import {Vector3,type PerspectiveCamera} from 'three'
import {trace,type Target} from '../ballistics'
import type {Space} from '../space'
import {guns} from '../catalog'
import {$} from './lobby'

// Move from the physical eyepiece to its optical image at eye relief.
// The regular custom crosshair still owns the exact centre and hit marker.
export class RailOptic {
  private el=$('rail-optic')
  private rule=this.el.querySelector('path')!
  private meter=this.el.querySelector('b')!
  private zoom=this.el.querySelector('span')!
  private ray=new Vector3()
  private next=0
  private step=0
  constructor(){this.el.hidden=true}
  show(on:boolean){
    if(this.el.hidden===on){
      this.el.hidden=!on
      this.next=0
    }
  }
  present(camera:PerspectiveCamera,base:number,space:Space,enemies:Target[],t:number){
    if(this.el.hidden)return
    const tangent=Math.tan(camera.fov*Math.PI/360)
    // Exactly 10 mrad per division. Use the live vertical field of view,
    // including non-default FOV and portrait windows.
    const step=Math.round(500*innerHeight/Math.min(innerWidth,innerHeight)*.01/tangent*10)/10
    if(this.step!==step){
      this.step=step
      let path='M-377 0H-52 M52 0H377 M0 -377V-100 M0 100V377'
      for(let n=1;n*step<362;n++){
        const v=n*step,r=n%5===0?13:5
        for(const s of [-1,1]){
          if(v>52)path+=` M${s*v} ${-r}v${2*r}`
          if(v>102)path+=` M${-r} ${s*v}h${2*r}`
        }
      }
      this.rule.setAttribute('d',path)
    }
    if(t<this.next)return
    this.next=t+.09
    const origin=camera.position,dir=camera.getWorldDirection(this.ray)
    const range=guns.rail.range
    const hit=trace(enemies,origin,dir,range,space)[0]
    // Range the nearest exposed surface, never a concealed actor.
    const d=hit?.distance??space.ray(origin,dir,range)
    const label=d<range?d.toFixed(1)+' m':'— m'
    if(this.meter.textContent!==label)this.meter.textContent=label
    const power=(Math.tan(base*Math.PI/360)/tangent).toFixed(1)+'×'
    if(this.zoom.textContent!==power)this.zoom.textContent=power
  }
}
