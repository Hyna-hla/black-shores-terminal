import { type Builder, type V } from './schema'

export const PI=Math.PI, TAU=2*PI
export const snow=0xf3f3e8, ink=0x253b4c, sunny=0xffb21e, led=0x83edff

/** Small, local construction plane. The observer is on its positive z side. */
export class Frame {
  private cos:number
  private sin:number
  constructor(public b:Builder, public x=0,public y=0,public z=0,public yaw=0) {
    this.cos=Math.cos(yaw);this.sin=Math.sin(yaw)
  }
  p(x:number,y:number,z:number):V{return [this.x+this.cos*x+this.sin*z,this.y+y,this.z-this.sin*x+this.cos*z]}
  at(x:number,y:number,z:number,a=0){return new Frame(this.b,...this.p(x,y,z),this.yaw+a)}
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rz=0,glow=false){this.b.box(...this.p(x,y,z),w,h,d,c,this.yaw,rz,0,glow)}
  line(a:V,d:V,r:number,c:number,n=6,glow=false){this.b.line(this.p(...a),this.p(...d),r,c,n,glow)}
  cyl(x:number,y:number,z:number,t:number,r:number,h:number,c:number,n=12,glow=false){this.b.cyl(...this.p(x,y,z),t,r,h,c,n,0,this.yaw,0,glow)}
  orb(x:number,y:number,z:number,w:number,h:number,d:number,c:number,detail=0,glow=false){this.b.orb(...this.p(x,y,z),w,h,d,c,detail,glow)}
  ring(x:number,y:number,z:number,r:number,t:number,c:number,glow=false){this.b.ring(...this.p(x,y,z),r,t,c,0,this.yaw,0,glow)}
  label(x:number,y:number,z:number,w:number,h:number,str:string,c:number,bg?:number){this.b.text(...this.p(x,y,z),w,h,str,c,this.yaw,0,bg)}
  tri(a:V,d:V,e:V,c:number,glow=false){this.b.tri(this.p(...a),this.p(...d),this.p(...e),c,glow)}
  quad(a:V,d:V,e:V,f:V,c:number,glow=false){this.tri(a,d,e,c,glow);this.tri(a,e,f,c,glow)}
}

export function frames(b:Builder,out=0) {
  const [w,d]=b.meta.size
  return [
    {f:new Frame(b,0,0,-d/2-out),l:w},
    {f:new Frame(b,w/2+out,0,0,-PI/2),l:d},
    {f:new Frame(b,0,0,d/2+out,PI),l:w},
    {f:new Frame(b,-w/2-out,0,0,PI/2),l:d},
  ]
}

export function railing(f:Frame,l:number,body:number,trim:number,step=3.1,h=1.06) {
  const n=Math.ceil(l/step)
  f.box(0,h,0,l+.08,.083,.1,trim)
  f.box(0,h*.52,0,l,.043,.054,body)
  for(let i=0;i<=n;i++){
    const x=l*(i/n-.5)
    f.box(x,h*.48,0,.09,h,.09,body)
    f.box(x,.09,0,.2,.18,.18,body)
  }
}

export function vent(f:Frame,w:number,h:number,c:number,n=7) {
  f.box(0,0,0,w,h,.06,ink)
  for(let j=0;j<n;j++)f.box(0,h*((j+.5)/n-.5),.036,w-.12,.5*h/n,.09,c)
}

export function cable(f:Frame,a:V,d:V,sag:number,r=.027,c=ink,parts=8) {
  const point=(t:number):V=>[a[0]+(d[0]-a[0])*t,a[1]+(d[1]-a[1])*t-4*sag*t*(1-t),a[2]+(d[2]-a[2])*t]
  for(let i=0;i<parts;i++) f.line(point(i/parts),point((i+1)/parts),r,c,5)
  return point
}

/** Paint on the deck. Y separation avoids coplanar intersections with the ground mesh. */
export function stripe(b:Builder,x:number,z:number,w:number,d:number,c:number,a=0,y=0){
  b.box(x,y+.009,z,w,.012,d,c,a)
}
export function chevron(b:Builder,x:number,z:number,a:number,w:number,c:number,y=0){
  for(const s of [-1,1])stripe(b,x+s*w*.242*Math.cos(a),z-s*w*.242*Math.sin(a),w*.57,w*.123,c,a-s*.48,y)
}
export function markingRing(b:Builder,x:number,z:number,r:number,t:number,c:number,y=0,n=24,dash=.98){
  for(let i=0;i<n;i++){
    const a=i*TAU/n
    stripe(b,x+Math.sin(a)*r,z+Math.cos(a)*r,Math.tan(PI/n)*r*2*dash,t,c,a,y)
  }
}
export function boltPost(f:Frame,y:number,c:number) {
  f.cyl(0,y/2,0,.074,.12,y,ink,8)
  f.cyl(0,y,0,.13,.13,.32,c,8,true)
  f.cyl(0,y+.18,0,.15,.15,.047,ink,8)
}

export function hazard(f:Frame,len:number,h:number,base=ink,c=sunny) {
  f.box(0,0,0,len,h,.042,base)
  const n=Math.max(2,Math.floor(len/(h*.86)))
  for(let i=0;i<n;i++)f.box((i+.5-n/2)*len/n,0,.026,.35*len/n,h*.98,.018,c,-.52)
}

/** Loose flocks in the far field break straight industrial silhouettes. */
export function birds(b:Builder,rnd:()=>number,p:V,n:number,c=0x496178){
  for(let j=0;j<n;j++){
    const f=new Frame(b,p[0]+(rnd()-.5)*18,p[1]+rnd()*5,p[2]+(rnd()-.5)*7,rnd()*.8-.4)
    const r=.35+rnd()*.58
    for(const s of [-1,1])f.tri([0,0,0],[s*r*.52,r*.39,.04],[s*r,r*.23,0],c)
  }
}

/** Bolt-on floodlight banks. Use outside the playable edge or on an inaccessible roof. */
export function lightstand(f:Frame,height:number,color:number,width=2.8) {
  f.cyl(0,height/2,0,.09,.18,height,ink,8)
  f.cyl(0,height*.18,0,.195,.215,height*.36,color,8)
  f.cyl(0,.29,0,.23,.37,.58,ink,8)
  f.box(0,height-.39,0,width+.2,.19,.25,ink)
  f.box(0,height,0,width,.72,.29,ink)
  for(let j=0;j<4;j++){
    const x=(j-1.5)*width*.25
    f.box(x,height,.15,width*.216,.56,.08,0x607283)
    f.box(x,height,.20,width*.191,.47,.038,0xfff5d5,0,true)
  }
  f.box(0,height+.36,0,width+.11,.08,.43,color)
}
