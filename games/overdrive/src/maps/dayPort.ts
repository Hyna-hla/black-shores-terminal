import { type Builder, type V, random } from './schema'
import { Frame, PI, TAU, ink, snow, led, sunny, railing, cable, frames, birds, vent, boltPost, hazard, stripe, chevron, markingRing, lightstand } from './dayKit'

const vermilion=0xe5632a, teal=0x277c92, paper=0xe9e3d6, glass=0x245270, blue=0x356e90

function palm(f:Frame,h:number,rnd:()=>number) {
  const lean=.14*h*(rnd()>.5?1:-1)
  let last:V=[0,-.7,0]
  for(let i=1;i<=7;i++){
    const t=i/7,next:V=[lean*t*t,h*t,0]
    f.line(last,next,.26-.115*t,i%2?0x99613e:0x845235,7)
    last=next
  }
  const top=f.at(lean,h,0)
  for(let j=0;j<12;j++){
    const leaf=top.at(0,0,0,j*2.401)
    const length=(.29+rnd()*.15)*h, rise=(j%3)*.56, droop=j%3===0?-1.6:-.7
    const c=[0x367c48,0x54954c,0x6fa647,0x2b8760][j%4]
    const inner:V=[length*.43,rise+.4,0],outer:V=[length,rise+droop,.04]
    for(const sign of [-1,1]){
      const edge:V=[length*.5,rise+.14,.52*sign]
      leaf.tri([0,0,0],inner,edge,c)
      leaf.tri(inner,outer,edge,c)
    }
  }
  for(let i=0;i<3;i++)top.orb(.2*Math.cos(i*2.1),-.12,.2*Math.sin(i*2.1),.41,.52,.42,0x826032)
}

function crane(f:Frame) {
  const steel=0x3b596b,gold=0xffac1a,burnished=0xd98b1a
  // Splayed, braced legs, gantry, moving rail and seaward counterweight.
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      f.box(3.25*s,.25,2.9*t,2.27,.96,1.43,ink)
      f.box(3.25*s,1.15,2.9*t,1.53,1.69,1.22,burnished)
      f.line([3.25*s,1.42,2.9*t],[1.42*s,11.56,1.75*t],.58,gold,4)
      f.line([3.25*s,1.48,2.9*t],[2.72*s,4.45,2.54*t],.615,steel,4)
      f.line([s*2.64,4.94,t*2.37],[0,8.75,t*2.08],.15,burnished,5)
    }
    f.box(0,8.7,2.08*s,4.35,.34,.46,gold)
    f.box(-6.65,12.13,s*1.33,33.5,.63,.51,gold)
    f.box(-6.65,13.84,s*1.33,33.5,.27,.37,gold)
    for(let i=0;i<17;i++){
      const x=-23.16+i*1.943
      f.line([x,i%2?13.77:12.29,s*1.34],[x+1.943,i%2?12.29:13.77,s*1.34],.125,burnished,5)
    }
    f.line([-2.14,13.71,1.32*s],[.25,20,1.32*s],.31,gold,4)
    f.line([4.21,13.76,1.32*s],[.25,20,1.32*s],.35,gold,4)
    for(const x of [-22.4,-15.2,-8.2,9.5])f.line([.25,19.86,1.32*s],[x,13.83,1.32*s],.059,steel)
  }
  f.box(.14,20.06,0,.92,.58,3.4,gold)
  f.box(-6.65,11.9,0,33.5,.16,2.31,steel)
  f.box(7.75,12.3,0,4.45,3.16,3.48,ink)
  for(let i=0;i<5;i++)f.box(6.1+i*.81,12.44,0,.73,3.04,3.63,0xb9c6c8)
  f.box(7.95,12.42,1.92,3.94,.55,.11,vermilion)
  f.box(-2.45,10.59,0,3.26,2.63,3.44,snow)
  f.box(-2.45,10.88,0,3.39,1.49,3.49,glass)
  for(const x of [-4.03,-3,-1.9,-.93])f.box(x,10.87,1.78,.094,1.51,.11,ink)
  f.box(-2.45,9.55,0,3.64,.38,3.86,gold)
  f.label(-2.44,9.98,1.742,2.12,.33,'P O R T',ink)
  f.box(-10.14,12.96,1.64,6.85,1.45,.15,gold)
  f.label(-10.14,12.96,1.728,5.17,.88,'H - 07',ink)
  for(const x of [-23.1,.14,9.6])boltPost(f.at(x,x===.14?20.35:13.9,0),.43,0xff4b31)
  // The suspended parcel hangs well above all playable routes.
  const lift=f.at(-16.87,0,0)
  lift.box(0,11.83,0,3.13,.78,3.35,ink)
  for(const i of [-1,1])for(const j of [-1,1]){
    lift.line([i*1.05,11.67,j*1.14],[i*2.43,9.05,j*.95],.041,ink)
    lift.box(i*2.42,7.88,j*.99,.095,2.26,.09,ink)
  }
  lift.box(0,9.06,0,5.22,.29,2.24,gold)
  lift.box(0,7.9,0,4.87,2.05,2,teal)
  for(const s of [-1,1]){
    for(let i=-9;i<=9;i++)lift.box(i*.24,7.88,s*1.014,.085,1.87,.04,0x1d6178)
    lift.box(0,7.88,s*1.059,2.8,1.05,.031,paper)
    for(let i=-1;i<=1;i++)lift.box(i*.57,7.88,s*1.083,.36,.74,.033,vermilion,-.37)
    lift.box(0,6.92,s*1.014,4.9,.11,.14,ink)
  }
  hazard(lift.at(0,9.05,1.14),4.94,.25)
}

function terminal(f:Frame,num:string,accent:number,tower:boolean) {
  const night=0x1f394a
  f.box(0,2,-3.39,18,5.7,6.7,paper)
  f.box(0,.37,-.06,18,.68,.21,0x627b89)
  f.box(0,4.81,-3.07,18.46,.33,7.71,ink)
  f.box(0,5.24,-3,18.9,.57,7.96,accent)
  f.box(0,5.56,-3,18.93,.088,8.04,snow)
  f.box(0,6.74,-3.5,16.16,2.48,5.94,glass)
  for(let i=-5;i<=5;i++){
    f.box(i*1.58,6.74,-.47,.105,2.48,.16,night)
    f.box(i*1.58+.78,7.59,-.49,1.39,.25,.124,0x3e7292)
  }
  f.box(0,8,-3.5,17.05,.25,6.8,snow)
  f.box(0,8.19,-3.5,16.24,.14,6.16,blue)
  for(let i=0;i<3;i++){
    const x=-5.7+i*5.68
    f.box(x,2.1,0,4.72,4.24,.16,night)
    f.box(x,1.9,.06,4.24,3.78,.18,i===1?0x90a8af:0xaeb8b3)
    for(let j=0;j<10;j++)f.box(x,.27+.35*j,.166,4.24,.021,.025,0x6c858d)
    f.box(x,2.54,.173,4.24,.44,.02,accent)
    f.box(x,4.21,.33,4.97,.19,1.12,accent)
    f.box(x,4.07,.66,2.23,.09,.14,snow,0,true)
    for(const s of [-1,1]){
      f.box(x+s*2.29,1.85,.13,.2,3.7,.21,ink)
      f.box(x+s*2.29,.56,.24,.21,1.12,.13,sunny)
      f.box(x+s*2.29,3.6,.26,.1,.27,.056,led,0,true)
    }
  }
  f.box(-5.75,5.1,.84,4.95,4.35,.44,accent)
  f.box(-5.75,5.13,1.086,4.64,4.03,.07,paper)
  f.label(-5.77,5.37,1.14,3.88,2.6,num,accent)
  f.label(-5.77,3.53,1.14,3.62,.38,'D O C K',ink)
  f.box(3.24,5.29,1.02,7.68,.93,.11,ink)
  f.label(3.24,5.29,1.11,6.03,.59,'SUNLINE',snow)
  for(const j of [-1,1])f.box(3.24+3.47*j,5.29,1.1,.21,.52,.07,accent,-.37)
  f.box(5.77,8.95,-3.7,3.64,1.58,2.36,0x92a5ab)
  vent(f.at(5.77,8.95,-2.5),3.11,1.12,ink,6)
  railing(f.at(2.9,8.26,-.61),10.43,ink,accent)
  if(!tower)return
  const t=f.at(-5.1,8.25,-4.85)
  t.box(0,2.15,0,4.73,4.74,4.22,paper)
  t.box(-1.47,2.04,0,1.3,4.54,4.37,accent)
  t.box(0,4.2,0,6.8,.44,5.88,ink)
  t.box(0,4.64,0,6.96,.64,6.06,paper)
  t.box(0,6,0,6.12,2.33,5.47,glass)
  for(let i=-3;i<=3;i++)t.box(i,6,2.76,.07,2.31,.13,ink)
  for(let i=-2;i<=2;i++)for(const j of [-1,1])t.box(3.09*j,6,i,.14,2.31,.07,ink)
  t.box(0,7.29,0,7.06,.31,6.26,paper)
  t.box(0,7.61,0,7.25,.33,6.43,accent)
  t.cyl(0,8.09,0,1.2,1.25,.84,ink)
  t.orb(0,8.68,0,2.46,1.97,2.46,snow,1)
  boltPost(t.at(-2.35,7.68,1.71),4.12,0xff6548)
  boltPost(t.at(1.91,7.68,1.38),2.24,0xff6548)
  for(let j=0;j<3;j++)t.box(-2.35,10.12+j*.44,1.71,1.64-.31*j,.052,.08,ink)
}

function containerShip(f:Frame,rnd:()=>number) {
  const paints=[teal,vermilion,ink,0x9ca9a7,0x4a9caa,0xe4ae44]
  f.box(0,-.15,0,39,5.54,10.5,0x223d54)
  f.box(0,-1.31,0,39.35,1.08,10.58,0xbb4b33)
  for(const s of [-1,1]){
    f.quad([19.5,-2,s*5.25],[26,-2,0],[29.84,3.9,0],[19.5,2.62,s*5.25],0x24445b)
    f.tri([19.5,2.62,s*5.25],[29.84,3.9,0],[19.5,2.62,-s*5.25],0xaab2ac)
    f.line([19.5,2.64,s*5.25],[29.84,3.9,0],.13,paper)
  }
  f.box(0,2.58,0,39.23,.34,10.82,paper)
  f.box(0,1.76,5.27,39,.18,.12,0xf69b28)
  f.label(-7,1.13,5.31,7.8,.82,'FREIGHT  72',snow)
  for(let i=0;i<5;i++)for(let j=0;j<3;j++){
    const n=1+Math.floor(rnd()*2.35),p=f.at(-7.67+i*5.9,2.77,-3.06+j*3.12)
    for(let k=0;k<n;k++){
      p.box(0,1.15+2.35*k,0,5.76,2.29,2.97,paints[Math.floor(rnd()*paints.length)]!)
      for(const s of [-1,1])p.box(s*2.71,1.15+2.35*k,1.505,.092,2.2,.044,ink)
    }
  }
  const t=f.at(-15.28,2.69,0)
  t.box(0,4.42,0,7.26,8.85,8.71,snow)
  for(let i=0;i<3;i++){
    for(let j=0;j<4;j++) t.box(-2.41+j*1.47,1.35+i*2.18,4.4,1.12,.82,.17,glass)
    t.box(0,2.31+i*2.18,0,7.55,.17,8.98,0x7c9ba6)
  }
  t.box(0,7.73,0,7.98,1.52,10.11,glass)
  t.box(0,8.61,0,8.38,.21,10.52,paper)
  t.cyl(-1.5,10.45,-1,1.5,1.5,3.63,vermilion)
  t.cyl(-1.5,12.37,-1,1.6,1.6,.57,ink)
  t.cyl(1,10.54,1.5,.1,.24,3.91,ink)
  t.box(1,12.6,1.5,3.36,.25,.24,paper)
  railing(f.at(-15.12,2.77,5.35),8.31,ink,paper)
  railing(f.at(4.66,2.77,5.35),29.22,ink,paper)
}

function coast(b:Builder,rnd:()=>number) {
  b.box(0,-2.45,0,222,.5,222,0x249aae)
  for(let i=0;i<175;i++){
    const a=rnd()*TAU,r=21+rnd()*58,x=r*Math.sin(a),z=r*Math.cos(a)
    b.box(x,-2.182,z,.45+rnd()*4.76,.014,.065+rnd()*.25,rnd()>.54?0x89d3d2:0x4ebabf,.11)
  }
  // White houses set against distant basalt islands.
  for(let i=0;i<11;i++){
    const a=i*TAU/11+.16, r=53+rnd()*31, h=9+rnd()*14, x=r*Math.cos(a),z=r*Math.sin(a)
    const island=new Frame(b,x,-6.1,z,-a-PI/2)
    island.orb(0,0,0,43,h*2,42,0x7c9b88,1)
    for(let j=0;j<14;j++){
      const xx=((j%5)-2)*5.15+(rnd()-.5),zz=1.5+Math.floor(j/5)*5+rnd()
      const top=h*Math.sqrt(1-(xx*xx+zz*zz)/420)
      const p=island.at(xx,top-1.8,zz)
      const roof=2.64+rnd()*2.28
      p.box(0,roof*.5-3,0,4.36,roof+6,3.74,paper)
      p.box(0,roof+.15,0,4.57,.39,4.02,j%4?0xc46f4a:0x3a8eb2)
      for(const u of [-1,1])p.box(u,roof-1.2,1.93,.91,.98,.14,blue)
      if(j%3)p.cyl(2.68,1.91,1.18,.06,.99,7+rnd()*3,0x3d7865,6)
    }
  }
  for(let i=0;i<4;i++){
    const p=new Frame(b,-57+i*8,3,-46-i*5,.49)
    p.cyl(0,10,0,.26,.79,26,snow)
    p.orb(0,23,0,2,2,2,paper,1)
    for(let j=0;j<3;j++){
      const a=i*.93+TAU*j/3, x=Math.cos(a),y=Math.sin(a)
      p.tri([0,23,.82],[x*3-y*.87,23+y*3+x*.87,.82],[x*10.6,23+y*10.6,.82],snow)
    }
  }
  birds(b,rnd,[-20,12,-34],8)
  birds(b,rnd,[16,16,41],6)
  // A chain of channel markers in the pass.
  for(let i=0;i<7;i++){
    const f=new Frame(b,-23-rnd()*7,-2.1,-36+i*12)
    f.cyl(0,.24,0,.78,1.04,.61,vermilion)
    f.cyl(0,.92,0,.46,.69,.96,paper)
    f.cyl(0,1.39,0,.51,.51,.46,vermilion)
    boltPost(f.at(0,1.61,0),.99,0xff502e)
  }
}

export function dressPort(b:Builder){
  const rnd=random(7417)
  coast(b,rnd)
  // Each extension continues below sea level. The rear gantry stands on the outer pier.
  for(const s of [-1,1]){
    const f=new Frame(b,0,0,-s*23.85,s>0?0:PI)
    f.box(0,-.38,0,33.1,.65,11.8,0x768891)
    f.box(0,-.065,0,33.28,.08,11.9,0xbac1b9)
    for(let j=-5;j<=5;j++){
      f.cyl(j*3.17,-1.73,3.85,.53,.72,3.09,ink,8)
      f.box(j*3.17,-.33,5.96,1.4,.34,.15,j%2?sunny:ink)
    }
    railing(f.at(0,0,-5.8),32.8,ink,sunny)
  }
  b.box(14,-.35,-26.12,14.6,.65,14.5,0x8c9d9f)
  for(const x of [10,15,20])for(const z of [-31,-24,-20])b.cyl(x,-1.51,z,.63,.74,2.74,ink,8)
  b.box(-18.3,-.39,0,4.8,.63,36.19,0x8c9d9f)
  for(let k=0;k<9;k++)b.cyl(-18.4,-1.51,-16+4*k,.56,.62,2.7,ink,8)
  containerShip(new Frame(b,31,0,2,-PI/2+.145),rnd)
  crane(new Frame(b,13.4,0,-25.3,.63))
  terminal(new Frame(b,-4.41,0,-19.75),'07',vermilion,true)
  terminal(new Frame(b,3.23,0,19.78,PI),'08',teal,false)
  for(const [x,z,h] of [[-15.88,-19.77,8.8],[-19.68,-11.42,7.1],[-18.11,10.1,9.3],[-20.51,13.21,6.84],[16.83,18.75,8.52],[17.72,-16.47,8.04],[-9.48,19.97,7.09]]) {
    const f=new Frame(b,x,0,z)
    f.cyl(0,-.87,0,1.75,1.44,2.9,0x9ea89f)
    f.cyl(0,.65,0,1.83,1.83,.27,paper)
    palm(f,h,rnd)
  }
  for(const {f,l} of frames(b,.21)){
    f.box(0,-1.47,0,l+.54,2.92,.43,0x4b6777)
    f.box(0,-.18,0,l+.47,.42,.61,paper)
    railing(f,l,ink,sunny,2.77)
    for(let k=0;k<l/4;k++){
      const x=-l*.5+1.5+k*4
      f.box(x,.01,.055,1.03,.16,.41,ink)
      f.box(x,.18,.06,.27,.4,.31,ink)
      f.box(x,.38,.06,.49,.08,.35,sunny)
    }
  }
  for(const s of [-1,1]){
    lightstand(new Frame(b,16.48*s,0,-7.42*s,-s*PI/2),9.46,vermilion)
    // Contrasting direction-of-flow markings and parcel lane dividers.
    stripe(b,1.75*s,0,.073,34.49,paper)
    stripe(b,1.95*s,0,.12,34.49,0xffc136)
    stripe(b,15.42*s,0,.14,35.68,sunny)
    stripe(b,0,s*17.55,30.87,.14,sunny)
    for(let k=0;k<9;k++){
      stripe(b,1.5*s,-15.8+k*3.95,.17,1.35,paper)
      stripe(b,14.39*s,-15.8+k*3.95,1.42,.13,paper)
    }
    for(const z of [7.25,8.33,9.41])chevron(b,0,s*z,s>0?0:PI,1.84,paper)
    for(const x of [-13.5,-6.71,6.84,13.47])stripe(b,x,16.13*s,4.62,.07,paper)
    for(let k=0;k<11;k++)stripe(b,10.99*s,(-6.11+k*1.21),.13,.58,sunny)
    stripe(b,-12.65,4.7*s,5.48,.18,sunny,0,2.4)
    b.text(-12.27,2.44,3.1*s,2.5,.62,'H - 07',ink,0,-PI/2)
  }
  markingRing(b,0,0,3.26,.11,paper,.016,32,.76)
  for(const [x,y,z,ry,txt] of [[-6.05,1.78,6.08,0,'07'],[5.4,1.69,7.33,0,'AIR'],[5.4,1.69,4.36,PI,'AIR'],[-5.1,1.73,-4.98,0,'JET'],[7.6,1.77,.39,0,'08']] as [number,number,number,number,string][]){
    const f=new Frame(b,x,y,z,ry)
    f.box(0,0,0,1.92,.87,.03,ink)
    f.box(0,.056,.021,1.82,.656,.018,paper)
    f.label(0,.056,.035,txt.length>2?1.44:.96,.51,txt,ink)
    f.label(-.28,-.352,.028,1.18,.093,'S U N L I N E',paper)
    for(let i=0;i<3;i++)f.box(.53+i*.13,-.352,.024,.065,.1,.014,sunny,-.39)
  }
  // Slender triangular flags hung across the seaward corners.
  const p=new Frame(b)
  for(const s of [-1,1]){
    const wire=cable(p,[16.47*s,8.5,-7.42*s],[8.8*s,8.39,-18.98*s],1.26,.021,ink,12)
    for(let i=0;i<15;i++){
      const a=wire((i+.12)/15),d=wire((i+.87)/15),e=wire((i+.51)/15)
      e[1]-=.77
      p.tri(a,d,e,[vermilion,paper,teal,sunny][i%4])
    }
  }
}
