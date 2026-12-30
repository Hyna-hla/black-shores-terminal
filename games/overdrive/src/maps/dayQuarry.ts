import { type Builder, type V, random } from './schema'
import { Frame, PI, TAU, ink, snow, led, railing, cable, frames, birds, vent, boltPost, hazard, stripe, lightstand } from './dayKit'

const gold=0xec9a2b, light=0xfcb93b, hot=0xc45732, steel=0x46515a, charcoal=0x323b44, stone=0x804534, teal=0x37797a
const band=[0xa85236,0xc27046,0xad563d,0xc47049,0xe39b61,0xb56140,0xc17350,0xa8503c]

/** A broken succession of caprock, steep face and scree apron. */
function butte(f:Frame,rnd:()=>number,w:number,h:number){
  const n=6+Math.floor(rnd()*3),angles:number[]=[],shape:number[]=[]
  for(let i=0;i<n;i++){
    angles.push(TAU*(i+(rnd()-.5)*.23)/n)
    shape.push(.85+rnd()*.24)
  }
  const type=Math.floor(rnd()*3),lean=rnd()*.15-.075,high= .5+rnd()*.4
  const rings:V[][]=[]
  const layers=[[0,1.57],[.29,1],[.38,.86],[.72,.76],[.765,.705],[.89,.65],[.922,.73],[1,.64]]
  for(const [t,r] of layers){
    const ring:V[]=[]
    for(let i=0;i<n;i++){
      const factor=shape[i]*w*r,a=angles[i]
      ring.push([Math.cos(a)*factor+t*lean*h,h*(t+.019*(rnd()-.5)),Math.sin(a)*factor*high])
    }
    rings.push(ring)
  }
  for(let j=0;j<n;j++){
    const k=(j+1)%n
    for(let i=0;i<rings.length-1;i++){
      const a=rings[i],b=rings[i+1],col=i===3||i===5?0xdf9461:band[(i+type)%8]
      f.quad(a[j],a[k],b[k],b[j],col)
    }
    f.tri(rings[7][j],rings[7][k],[lean*h,h,0],0xe49d69)
  }
}
function desert(b:Builder,rnd:()=>number) {
  b.box(0,-2.53,0,214,4.92,216,0xc58759)
  for(let i=0;i<21;i++){
    const a=TAU*i/21,r=57+rnd()*24,h=18+rnd()*20
    butte(new Frame(b,r*Math.sin(a),-4,r*Math.cos(a),a+.7),rnd,10+rnd()*11,h)
    if(i%3===2)butte(new Frame(b,(r-6)*Math.sin(a+.18),-2,(r-6)*Math.cos(a+.18),a),rnd,5.56,h*.84)
  }
  for(const {f,l} of frames(b,7.8)){
    for(let i=0;i<11;i++){
      const x=(i/10-.5)*l
      f.orb(x,-1.4,-rnd()*4,7+rnd()*8,5+rnd()*7,8+rnd()*5,i%2?0xad6046:0xb96a45)
      f.orb(x,.07,3.3+rnd()*2.1,3.8+rnd()*2.44,1.6+rnd()*2.64,3.69,band[i%8])
      if(i%3!==0)continue
      const p=f.at(x+rnd()*2,0,4.85,rnd()*TAU),h=2.1+rnd()*3.51
      p.cyl(0,h/2,0,.19,.29,h,0x5b7757,7)
      p.orb(0,h,0,.38,.43,.38,0x789658)
      for(const s of [-1,1]){
        const y=h*(.29+rnd()*.21)
        p.line([0,y,0],[s*.78,y+.24,0],.175,0x587958)
        p.line([s*.78,y+.24,0],[s*.78,y+1.37,0],.149,0x799560)
        p.orb(s*.78,y+1.37,0,.29,.34,.29,0x799560)
      }
    }
  }
  birds(b,rnd,[16,23,-46],7,0x724b39)
}

/** Long lattice beams, with a local XY angle and solid lower return belt. */
function conveyor(f:Frame,x1:number,y1:number,x2:number,y2:number,h:number,d:number,c:number) {
  const angle=Math.atan2(y2-y1,x2-x1),len=Math.hypot(y2-y1,x2-x1)
  const pt=(k:number,v:number,z:number):V=>[x1+(x2-x1)*k-v*Math.sin(angle),y1+(y2-y1)*k+v*Math.cos(angle),z]
  f.box((x1+x2)*.5,(y1+y2)*.5,0,len,.27,d*.91,ink,angle)
  for(const s of [-1,1]){
    const z=d*s*.5,n=Math.ceil(len/(h*.96))
    for(const j of [-1,1])f.line(pt(0,h*.46*j,z),pt(1,h*.46*j,z),.21,c,4)
    for(let i=0;i<n;i++){
      const t=i/n,m=(i+1)/n,v=i%2?h*.46:-h*.46
      f.line(pt(t,v,z),pt(m,-v,z),.124,c,4)
      f.line(pt(t,-h*.46,z),pt(t,h*.46,z),.083,steel,4)
      if(s===1)f.line(pt(t,-h*.46,-z),pt(t,-h*.46,z),.11,ink,5)
    }
  }
}
function excavator(f:Frame) {
  const wheel=f.at(-12.64,13.27,0)
  // Wheel axle, inner radial ribs, cutting buckets and carbide teeth.
  for(const j of [-1,1]){
    wheel.ring(0,0,j*1.57,8.66,.41,gold)
    wheel.ring(0,0,j*1.55,7.34,.24,charcoal)
    wheel.ring(0,0,j*1.56,3.41,.28,gold)
    for(let i=0;i<15;i++){
      const ang=i*TAU/15,a=(i+.44)*TAU/15
      const point=(r:number,t=ang,z=j*1.57):V=>[Math.cos(t)*r,Math.sin(t)*r,z]
      wheel.line(point(1.67),point(8.72),.24,i%3===1?light:gold,4)
      wheel.line(point(3.57),point(7.25,ang+TAU/15),.12,steel,5)
      wheel.line(point(7.34),point(8.57,a),.118,gold,5)
      if(j>0){
        wheel.box(...point(9.48,ang,0),1.94,1.74,3.98,charcoal,ang-.23)
        wheel.box(...point(9.7,ang+.054,0),2.14,.26,4.12,0x8d654c,ang-.23)
        wheel.box(...point(10.36,ang-.016,0),.41,1.93,4.03,steel,ang-.23)
        for(const k of [-1,0,1])wheel.box(...point(10.88,ang+.016,k*1.45),.76,.58,.55,gold,ang+.22)
        for(const s of [-1,1])wheel.box(...point(9.48,ang,2.015*s),1.12,.41,.14,light,ang-.31)
      }
    }
    wheel.ring(0,0,j*2.17,1.98,.24,light)
    wheel.ring(0,0,j*2.36,1.43,.16,ink)
    for(let i=0;i<8;i++)wheel.orb(Math.cos(i*PI/4)*1.77,Math.sin(i*PI/4)*1.77,j*2.37,.26,.26,.27,snow)
  }
  wheel.line([0,0,-2.36],[0,0,2.36],1.93,0x775241,16)
  wheel.line([0,0,-2.68],[0,0,2.68],1.18,steel,16)
  conveyor(f.at(0,0,-4.15),-12.64,13.27,13.29,8.52,3.38,3.52,gold)
  conveyor(f.at(0,0,-4.15),14.64,10.74,34.92,16.38,2.56,3.38,steel)
  wheel.line([0,0,-5.02],[0,0,-1.93],1.37,ink,16)
  const base=f.at(13.24,0,-4.15)
  for(const s of [-1,1]){
    const m=base.at(0,0,s*3.59)
    m.box(0,1.84,0,14.74,3.63,3.39,ink)
    m.box(0,1.91,0,15.36,2.46,3.64,steel)
    m.box(0,1.77,0,13.94,2.27,3.67,0x292f36)
    for(let j=0;j<7;j++){
      const x=-6.12+j*2.04
      m.line([x,1.66,-1.91],[x,1.66,1.91],.89,0x746254,9)
      m.line([x,1.66,-1.99],[x,1.66,1.99],.49,light,8)
    }
    m.box(0,3.61,0,15.39,.38,3.78,light)
    for(let j=0;j<17;j++)m.box((j-8)*.86,3.21,0,.25,.33,3.55,0x262e37)
  }
  base.cyl(0,4.72,0,5.42,6.18,2.04,steel,14)
  base.cyl(0,5.94,0,5.9,5.57,.82,gold,14)
  base.box(0,7.56,0,13.79,2.8,9.25,charcoal)
  base.box(0,9.06,0,15.07,.59,10.86,light)
  base.box(2.49,11.23,0,8.14,4.3,8.21,0xc3712d)
  base.box(2.49,13.45,0,8.67,.25,8.73,light)
  base.box(-4.55,11.5,2.08,4.28,4.23,4.24,0xdddccf)
  base.box(-4.55,11.89,2.08,4.43,2.58,4.32,0x274657)
  for(let j=-1;j<=1;j++)base.box(-4.55+j*1.36,11.89,4.28,.12,2.62,.16,steel)
  base.box(-4.55,13.63,2.08,4.91,.34,4.76,light)
  base.box(2.41,11.46,4.17,7.44,2.63,.21,ink)
  base.label(2.46,11.45,4.31,6.46,1.65,'M - 08',snow)
  vent(base.at(6.62,11.45,0,PI/2),6.42,2.22,steel,7)
  for(const s of [-1,1]){
    base.cyl(5.1,15.2,s*2.72,.56,.64,3.56,ink,9)
    base.cyl(5.1,16.97,s*2.72,.7,.75,.51,steel,9)
    base.line([-3,9.26,1.49*s],[.71,24.34,1.38*s],.44,light,4)
    base.line([.71,24.34,1.38*s],[8.12,9.24,1.49*s],.36,gold,4)
    for(let i=0;i<4;i++){
      base.line([-1.13+.46*i,16.31+2.14*i,s*1.47],[4.61-.96*i,16.31+2.14*i,s*1.47],.12,gold)
    }
    for(const x of [-22.22,-13.87,-8.29,17.52])base.line([x,x>0?15.5:10.11-x*.174,s*1.47],[.71,24.18,s*1.38],.067,ink)
  }
  base.box(.74,24.45,0,1.46,.82,3.36,gold)
  boltPost(base.at(.76,24.82,0),1.22,0xff5329)
  railing(base.at(0,9.38,5.31),14.63,ink,light,1.77)
  hazard(base.at(0,7.28,4.73),12.97,.77)
  // Counterweight at the tail of the belt.
  base.box(20.99,16.46,0,6.22,4.93,5.65,steel)
  for(let j=0;j<4;j++)base.box(18.74+j*1.54,16.51,0,1.4,5.06,5.73,0x8c8c7f)
  base.box(20.99,17.28,0,6.58,.42,5.89,gold)
}

function headframe(f:Frame,h:number) {
  for(const s of [-1,1]){
    for(const j of [-1,1])f.line([j*4.9,0,s*3.7],[j*1.37,h,s*1.6],.39,steel,4)
    for(let j=1;j<=5;j++){
      const v=j/5,l=4.9-v*3.53,z=s*(3.7-v*2.1),y=h*v
      f.line([-l,y,z],[l,y,z],.16,hot,4)
      f.line([-l-.7,y-h/5,z+s*.42],[l,y,z],.18,steel,4)
      f.line([l+.7,y-h/5,z+s*.42],[-l,y,z],.18,steel,4)
    }
    f.ring(0,h,s*1.38,2.48,.2,light)
    for(let j=0;j<4;j++){
      const a=j*PI/4
      f.line([2.48*Math.cos(a),h+2.48*Math.sin(a),s*1.38],[-2.48*Math.cos(a),h-2.48*Math.sin(a),s*1.38],.1,ink)
    }
  }
  f.line([0,h,-1.77],[0,h,1.77],.49,steel,9)
  f.box(0,h-2.6,0,8.06,.39,6.46,gold)
  railing(f.at(0,h-2.4,3.13),7.96,ink,light,1.59)
}
function oreCable(f:Frame){
  headframe(f.at(-33,0,0),14.45)
  headframe(f.at(34,0,0),21.21)
  for(const s of [-1,1]){
    const wire=cable(f,[-33,16.88,1.38*s],[34,23.64,1.38*s],6.14,.074,ink,24)
    for(let j=0;j<3;j++){
      const p=f.at(...wire(.14+j*.298+(s===1?.13:0)))
      p.box(0,0,0,1.51,.29,.31,ink)
      for(const k of [-1,1])p.line([0,-.12,0],[k*1.05,-1.96,0],.092,steel)
      p.box(0,-2,0,3.31,.29,2.06,ink)
      p.box(0,-2.76,0,2.93,1.31,1.91,gold)
      p.box(0,-3.52,0,2.47,.36,1.66,steel)
      for(const x of [-1,0,1])p.box(x*.88,-2.74,0,.086,1.31,2.01,hot)
      for(let k=0;k<4;k++)p.orb(-.83+k*.58,-1.96,0,1.1,.99,1.53,stone)
    }
  }
}

function train(f:Frame,id:string,rnd:()=>number){
  // The wagon is built into one solid hit volume. Wheel relief stays inside a 6cm lip.
  for(const s of [-1,1]){
    const p=f.at(1.65*s,0,0,PI/2*s)
    p.box(0,1.61,0,6.45,1.57,.073,teal)
    p.box(0,2.36,.014,6.57,.16,.14,gold)
    p.box(0,.8,.014,6.55,.18,.15,ink)
    for(let j=-3;j<=3;j++)p.box(j*1.037,1.58,.052,.117,1.49,.11,0x2b5157)
    for(const j of [-1,1])for(const k of [1.62,2.55]){
      p.line([k*j,.43,-.1],[k*j,.43,.064],.417,0x242832,12)
      p.line([k*j,.43,.07],[k*j,.43,.091],.294,0x7e8176,10)
      p.line([k*j,.43,.093],[k*j,.43,.114],.157,ink,10)
    }
    p.box(0,1.57,.145,2.61,.79,.04,snow)
    p.label(0,1.57,.18,2.31,.49,id,ink)
    const t=f.at(0,0,s*3.238,s===1?0:PI)
    t.box(0,1.51,0,3.21,1.76,.1,teal)
    hazard(t.at(0,.85,.073),3.25,.29)
    t.box(0,2.34,.085,3.37,.18,.16,gold)
    for(const i of [-1,1]){
      t.box(i*1.32,1.56,.104,.112,1.84,.14,ink)
      t.box(i*1.03,.41,.09,.45,.36,.16,ink)
      t.box(i*1.03,.41,.178,.29,.23,.034,0xff6c45,0,true)
    }
    t.label(0,1.61,.065,1.87,.86,id.slice(-2),snow)
  }
  for(let j=0;j<14;j++)f.orb((rnd()-.5)*2.31,2.41,-2.64+j*.39,1.06+rnd()*.69,.27+rnd()*.24,1.16,j%2?0x975947:0x595353)
}
function hopper(f:Frame) {
  for(let k=-1;k<=1;k++){
    const p=f.at(k*5.13,0,0)
    for(const s of [-1,1])for(const d of [-1,1])p.box(s*1.75,3.1,d*1.75,.26,6.2,.26,ink)
    p.cyl(0,4.75,0,2.37,.47,2.7,steel,9)
    p.cyl(0,8.76,0,2.37,2.37,5.34,0x9b866b,9)
    p.cyl(0,8.78,0,2.41,2.41,.85,hot,9)
    p.cyl(0,11.89,0,.8,2.43,.94,steel,9)
    p.cyl(0,12.47,0,.86,.86,.37,gold,9)
  }
  f.box(0,12.81,0,18.51,.29,2.06,steel)
  railing(f.at(0,12.95,1),18.31,ink,light,2.06)
  f.box(0,6.16,2.4,15.66,.33,2.11,steel)
  railing(f.at(0,6.33,3.39),15.46,ink,gold,2.05)
}

export function dressQuarry(b:Builder) {
  const rnd=random(617803)
  desert(b,rnd)
  excavator(new Frame(b,-.24,0,-38.12,-.13))
  oreCable(new Frame(b,-34.9,0,.13,PI/2))
  hopper(new Frame(b,31.87,0,5.51,-PI/2))
  hopper(new Frame(b,-9.37,0,32.62,PI))
  conveyor(new Frame(b,33.88,0,0,PI/2),-29.6,7.74,30.1,16.25,3.36,3.3,steel)
  for(let i=0;i<5;i++){
    const f=new Frame(b,33.88,0,26-i*13,PI/2),h=8.3+i*1.84
    for(const k of [-1,1])f.line([0,0,k*2.71],[0,h,k*1.57],.32,steel,4)
    f.box(0,h-.46,0,4.62,.51,5.32,gold)
  }
  for(const {f,l} of frames(b,.23)){
    f.box(0,.16,0,l+.53,.69,.49,0x796354)
    f.box(0,.54,0,l+.39,.09,.53,light)
    railing(f.at(0,.53,0),l,steel,ink,3.36,.89)
    for(let i=0;i<8;i++){
      const x=l*((i+.5)/8-.5)
      f.box(x,.83,0,.27,1.63,.35,hot)
      f.box(x,1.44,0,.31,.15,.41,light)
    }
  }
  for(const s of [-1,1]){
    lightstand(new Frame(b,s*25.12,0,s*26.51,s>0?PI:0),10.21,gold)
    lightstand(new Frame(b,26.55*s,0,s*-11.44,s>0?-PI/2:PI/2),10.91,hot)
    for(let j=0;j<35;j++){
      const z=s*(.36+j*.74)
      stripe(b,0,z,3.47,.236,0x795341,0,.007)
      for(const j of [-1,1])stripe(b,1.15*j,z,.35,.24,0x4b4949,0,.015)
    }
    for(const x of [-1.16,1.16]){
      stripe(b,x,s*12.96,.18,25.94,steel,0,.022)
      stripe(b,x,s*12.96,.105,25.94,0xb8afa0,0,.03)
    }
    train(new Frame(b,0,0,9.91*s),s>0?'LC-17':'LC-28',rnd)
    for(const z of [3,4.11,5.22,14.05,15.22,16.33]){
      stripe(b,s*2.18,s*z,.132,.56,0xf5c176)
      stripe(b,-s*2.18,s*z,.132,.56,0xf5c176)
    }
  }
  // A service catwalk leaves the mine shelf and passes over a playable trench.
  for(const s of [-1,1]){
    const f=new Frame(b,-22.3,3.22,-3.82+1.98*s,s>0?0:PI)
    f.box(0,.24,0,7.26,.32,.056,ink)
    f.box(0,.24,.042,4.27,.122,.051,led,0,true)
    for(const j of [-1,1])f.box(j*2.88,.24,.044,.97,.17,.047,light)
    stripe(b,-22.3,-3.82+1.7*s,7.16,.155,light,0,3.8)
  }
  for(const [x,z,h,w,rot,name] of [[-12.52,4.06,3.8,12.3,0,'MINE  08'],[9.54,3.37,2.7,11.62,-PI/2,'LIFT  02'],[14.33,9.22,2.7,9.5,0,'LIFT  02']] as [number,number,number,number,number,string][]){
    const f=new Frame(b,x,h,z,rot)
    f.box(0,-.24,0,w,.44,.079,steel)
    f.box(0,-.13,.064,w,.103,.076,light)
    for(let j=0;j<4;j++){
      const u=w*((j+.5)/4-.5)
      f.box(u,-.26,.086,.083,.41,.09,ink)
    }
    if(rot===0){
      const p=f.at(x<0?4.45:-2.44,-1.27,.07)
      p.box(0,0,0,3.21,1.13,.11,ink)
      p.label(0,0,.074,2.83,.71,name,snow)
    }
  }
  for(const p of b.blocks){
    if(p.style!=='stone'||p.h<1.8||p.base>0||p.w>10)continue
    // Local strata make these read as cut sandstone retaining blocks.
    for(const h of [.13,.59,.76,.87])b.box(p.x,p.h*h,p.z,p.w+.052,.084+rnd()*.11,p.d+.049,h===.59?0x88412b:0xd7804e)
    for(let k=0;k<4;k++)b.orb(p.x+(rnd()-.5)*p.w*.75,p.h+.03,p.z+(rnd()-.5)*p.d*.71,p.w*.24,.11+rnd()*.21,p.d*.29,0xd6905d)
  }
  for(let i=0;i<120;i++){
    const x=(rnd()-.5)*51.81,z=(rnd()-.5)*51.81
    if(Math.abs(x)<2.3)continue
    b.orb(x,.014,z,.092+rnd()*.19,.032+rnd()*.046,.13+rnd()*.23,rnd()>.44?0x995839:0xcf985a)
  }
}
