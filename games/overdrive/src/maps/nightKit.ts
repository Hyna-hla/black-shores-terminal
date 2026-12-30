import { Builder, type P, type V } from './schema'

export const tau=Math.PI*2, q=Math.PI/2
export const paint=(b:Builder,x:number,z:number,w:number,d:number,c:number,y=0,a=0,lit=false)=>
  b.box(x,y+.008,z,w,.012,d,c,a,0,0,lit)

/** Utility for local detailing of walls, light boxes and storefronts.
 *  All positions are measured from the face centre at floor level. */
export class Face {
  constructor(public b:Builder, public x:number, public y:number, public z:number, public yaw=0){}
  p(x:number,y:number,z:number):V {
    const s=Math.sin(this.yaw), c=Math.cos(this.yaw)
    return [this.x+x*c+z*s,this.y+y,this.z+z*c-x*s]
  }
  panel(x:number,y:number,z:number,w:number,h:number,d:number,c:number,g=false,rot=0){
    this.b.box(...this.p(x,y,z),w,h,d,c,this.yaw,rot,0,g)
  }
  bar(a:V,b:V,r:number,c:number,g=false,n=6){
    this.b.line(this.p(...a),this.p(...b),r,c,n,g)
  }
  arc(x:number,y:number,z:number,r:number,t:number,c:number,g=false){
    this.b.ring(...this.p(x,y,z),r,t,c,0,this.yaw,0,g)
  }
  label(x:number,y:number,z:number,w:number,h:number,word:string,c:number,bg?:number){
    this.b.text(...this.p(x,y,z),w,h,word,c,this.yaw,0,bg)
  }
  display(x:number,y:number,z:number,w:number,h:number,c:number,bg:number,word:string){
    this.panel(x,y,z,w+.21,h+.21,.15,0x142133)
    this.panel(x,y,z+.085,w+.08,h+.08,.04,c,true)
    this.panel(x,y,z+.12,w,h,.04,bg)
    this.label(x,y,z+.16,w*.91,h*.86,word,c)
  }
  vent(x:number,y:number,z:number,w:number,h:number,rows=5,frame=0x556476){
    this.panel(x,y,z,w+.13,h+.14,.08,frame)
    this.panel(x,y,z+.052,w,h,.05,0x152334)
    for(let i=0;i<rows;i++) this.panel(x,y+h*((i+.5)/rows-.5),z+.1,w-.035,h*.39/rows,.085,frame)
  }
  /** Recessed pressure door outside the playable footprint. */
  hatch(x:number,y:number,z:number,w:number,h:number,body:number,accent:number){
    this.panel(x,y+h*.5,z,w+.38,h+.26,.19,0x152130)
    for(const s of [-1,1]){
      this.panel(x+s*w*.249,y+h*.5,z+.103,w*.482,h-.13,.10,body)
      this.panel(x+s*w*.249,y+h*.67,z+.18,w*.365,h*.19,.078,0x172434)
      this.panel(x+s*w*.249,y+h*.73,z+.227,w*.31,.046,.035,accent,true)
      this.panel(x+s*w*.249,y+h*.29,z+.178,w*.365,.08,.052,0x243448)
      this.panel(x+s*(w*.5+.12),y+h*.48,z+.185,.089,h*.84,.1,accent,true)
    }
    this.panel(x,y+h+.06,z+.13,w*.6,.13,.13,accent,true)
  }
}

export function stripe(b:Builder,a:P,d:P,width:number,c:number,y=0,lit=false){
  const [x,z]=a, dx=d[0]-x,dz=d[1]-z
  paint(b,x+dx*.5,z+dz*.5,width,Math.hypot(dx,dz),c,y,Math.atan2(dx,dz),lit)
}

export function dash(b:Builder,a:P,d:P,count:number,width:number,c:number,y=0,duty=.58){
  const dx=(d[0]-a[0])/count,dz=(d[1]-a[1])/count
  for(let i=0;i<count;i++){
    const f=i+(1-duty)*.5, e=f+duty
    stripe(b,[a[0]+dx*f,a[1]+dz*f],[a[0]+dx*e,a[1]+dz*e],width,c,y)
  }
}

/** A painted double arrow. Direction is in the XZ plane. */
export function arrows(b:Builder,x:number,z:number,dx:number,dz:number,size:number,c:number,y=0,count=2){
  const unit=1/Math.hypot(dx,dz),u=dx*unit*size,v=dz*unit*size
  for(let i=0;i<count;i++){
    const x0=x+i*u*.43,z0=z+i*v*.43
    for(const s of [-1,1]) stripe(b,[x0+s*v*.42-u*.31,z0-s*u*.42-v*.31],[x0,z0],size*.12,c,y)
  }
}

/** A floor circle, with clearance between paint and colliders. */
export function disc(b:Builder,x:number,z:number,y:number,r:number,c:number,segments=24){
  b.cyl(x,y+.007,z,r,r,.011,c,segments)
}

/** Edge cables follow the profile of the ramp or bridge below. */
export function fence(b:Builder,a:V,d:V,c:number,light:number,spacing=3.4,height=1.12){
  const span=Math.hypot(a[0]-d[0],a[2]-d[2]),n=Math.max(1,Math.ceil(span/spacing))
  const p=(t:number,h:number):V=>[a[0]+(d[0]-a[0])*t,a[1]+(d[1]-a[1])*t+h,a[2]+(d[2]-a[2])*t]
  for(let i=0;i<=n;i++){
    const pos=p(i/n,height*.49)
    b.box(...pos,.126,height,.126,c)
    if(i%2===0)b.box(...p(i/n,height-.14),.141,.12,.141,light,0,0,0,true)
  }
  b.line(p(0,height),p(1,height),.071,c)
  b.line(p(0,height*.48),p(1,height*.48),.029,c)
  b.line(p(0,.105),p(1,.105),.113,c)
  b.line(p(0,.208),p(1,.208),.025,light,5,true)
}

/** Pipes alternate painted sleeves and darker compression fittings. */
export function pipe(b:Builder,a:V,d:V,r:number,c:number,sleeve=0x334050,g=false){
  b.line(a,d,r,c,10,g)
  const n=Math.max(1,Math.round(Math.hypot(a[0]-d[0],a[1]-d[1],a[2]-d[2])/(r*9+.75)))
  const p=(t:number):V=>[a[0]+t*(d[0]-a[0]),a[1]+t*(d[1]-a[1]),a[2]+t*(d[2]-a[2])]
  for(let i=0;i<n;i++)b.line(p((i+.42)/n),p((i+.49)/n),r*1.18,sleeve,10)
}

export function cable(b:Builder,a:V,d:V,sag:number,r:number,c:number,pieces=7,lit=false){
  const p=(t:number):V=>[a[0]+t*(d[0]-a[0]),a[1]+t*(d[1]-a[1])-4*sag*t*(1-t),a[2]+t*(d[2]-a[2])]
  for(let i=0;i<pieces;i++) b.line(p(i/pieces),p((i+1)/pieces),r,c,5,lit)
  return p
}

export function braces(b:Builder,a:V,d:V,depth:number,n:number,color:number,r=.067){
  const p=(i:number,y:number):V=>[a[0]+(d[0]-a[0])*i/n,a[1]+y+(d[1]-a[1])*i/n,a[2]+(d[2]-a[2])*i/n]
  b.line(a,d,r*1.8,color)
  b.line(p(0,depth),p(n,depth),r*1.8,color)
  for(let i=0;i<n;i++) b.line(p(i,i%2?depth:0),p(i+1,i%2?0:depth),r,color)
}

export function mast(b:Builder,x:number,y:number,z:number,h:number,c:number,lamp=0xff4b66){
  b.cyl(x,y+h*.5,z,.046,.132,h,c,7)
  for(let i=0;i<3;i++){
    b.box(x,y+h*(.48+.13*i),z,h*(.26-.04*i),.046,.07,c)
  }
  b.orb(x,y+h,z,.17,.21,.17,lamp,0,true)
}

/** North and south pavement arrival lines with broken terminal markings. */
export function parking(b:Builder,x:number,z:number,width:number,depth:number,c:number,y=0){
  for(const s of [-1,1]) {
    stripe(b,[x+width*.5*s,z-depth*.5],[x+width*.5*s,z+depth*.5],.09,c,y)
    for(const t of [-1,1])stripe(b,[x+width*.5*s,z+depth*.5*t],[x+width*.26*s,z+depth*.5*t],.09,c,y)
  }
}

/** Repeated oblique paint used only at exposed deck edges. */
export function warning(b:Builder,a:P,d:P,n:number,c:number,y=0,size=.36){
  const len=Math.hypot(d[0]-a[0],d[1]-a[1]),dx=(d[0]-a[0])/len,dz=(d[1]-a[1])/len
  for(let i=0;i<n;i++){
    const t=(i+.5)/n,x=a[0]+dx*t*len,z=a[1]+dz*t*len
    stripe(b,[x-dz*size*.5-dx*size*.29,z+dx*size*.5-dz*size*.29],
      [x+dz*size*.5+dx*size*.29,z-dx*size*.5+dz*size*.29],len/n*.41,c,y)
  }
}
