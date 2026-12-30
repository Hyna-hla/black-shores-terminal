import { type Builder, type V, random } from './schema'
import { Frame, PI, TAU, ink, led, railing, cable, frames, vent, boltPost, hazard, stripe, chevron, markingRing, lightstand } from './dayKit'

const orange=0xf6702e, blue=0x31546c, white=0xe7edf0, ice=0xabbdce, glass=0x1c405e
const scarlet=0xe4472f, gold=0xffb836

/** Jagged rock strata and broken snow fields rather than a ring of cones. */
function peak(f:Frame,rnd:()=>number,w:number,h:number,steps:number) {
  const tip:V=[(rnd()-.5)*w*.58,h,(rnd()-.5)*w*.36]
  const skirt:V[]=[],ridge:V[]=[],cap:V[]=[]
  for(let i=0;i<steps;i++){
    const angle=TAU*i/steps,a=Math.cos(angle),b=Math.sin(angle),r=w*(.71+rnd()*.38)
    const slant=i%2?.96:.73
    skirt.push([a*r,-3,b*r])
    const t=.24+rnd()*.22
    ridge.push([a*r*(1-t)*slant+tip[0]*t,h*t,b*r*(1-t)*slant+tip[2]*t])
    const k=.45+rnd()*.29
    cap.push([a*r*(1-k)*slant+tip[0]*k,h*k,b*r*(1-k)*slant+tip[2]*k])
  }
  for(let i=0;i<steps;i++){
    const j=(i+1)%steps, c=i%3===1?0x56728a:i%3===2?0x758ea4:0x849cb1
    const t=i%3===1?0xc9dbea:0xeaf2fb
    f.tri(skirt[i],skirt[j],ridge[i],c)
    f.tri(skirt[j],ridge[i],ridge[j],c)
    f.tri(ridge[i],ridge[j],cap[j],i%5?c:t)
    f.tri(ridge[i],cap[i],cap[j],i%4?0x9aabba:white)
    f.tri(cap[i],cap[j],tip,t)
    if(i%3===0){
      const a=cap[i],b=cap[j],low=ridge[j],q:V=[a[0]*.72+b[0]*.28,a[1]*.72+b[1]*.28+.035,a[2]*.72+b[2]*.28]
      f.tri(a,q,[low[0],low[1]+.13,low[2]],white)
    }
  }
}

function pine(f:Frame,h:number) {
  f.cyl(0,.2*h,0,.09,.22,h*.65,0x485568,7)
  for(let j=0;j<3;j++){
    const rad=h*(.204-j*.031)
    f.cyl(0,h*(.36+j*.22),0,.04,rad,h*.46,0x365968,7)
    f.cyl(0,h*(.423+j*.22),0,.025,rad*.94,h*.41,0xe5f0ff,7)
  }
}

function mountains(b:Builder,rnd:()=>number) {
  b.box(0,-1.32,0,197,2.04,197,0xd8e6f0)
  for(let i=0;i<17;i++){
    const a=TAU*i/17,r=64+19*rnd()
    peak(new Frame(b,Math.cos(a)*r,-10,Math.sin(a)*r,a),rnd,29+rnd()*16,38+rnd()*25,10)
  }
  for(let i=0;i<31;i++){
    const a=TAU*i/31,r=42+11*rnd()
    b.orb(Math.cos(a)*r,-6,Math.sin(a)*r,17+rnd()*11,19+rnd()*15,21,0xc5d8e5)
  }
  for(const {f,l} of frames(b,4.7)){
    for(let j=0;j<15;j++){
      const x=(j/14-.5)*(l+6)
      f.orb(x,-.53-rnd(),-1.1,5.2+rnd()*3,3.6+rnd()*1.71,6.2+rnd()*3,0xe7effa)
      const d=1.1+rnd()*10
      if(j%4!==1)pine(f.at(x,-.42,-d),4.42+rnd()*7.4)
    }
  }
}

function radome(f:Frame,r:number) {
  // Triangular radome with staggered panels and distinct latitude seams.
  const n=16, rows=6
  const pt=(i:number,j:number):V=>{
    const a=(i+.5*(j%2))*TAU/n,v=(j/rows)*PI/2
    return [r*Math.sin(a)*Math.cos(v),r*Math.sin(v),r*Math.cos(a)*Math.cos(v)]
  }
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
    const a=pt(i,j),d=pt(i+1,j),k=pt(i+j%2,j+1),l=pt(i+1+j%2,j+1)
    f.tri(a,d,k,(i+j)%3?white:0xcbdce6)
    if(j<rows-1)f.tri(k,d,l,(3*i+j)%5?0xdce8ed:0xb6cfdb)
    for(const m of [a,d])f.line(m,k,.023,0x819eab,4)
    f.line(a,d,.027,0x7792a8,4)
  }
  f.cyl(0,-.05,0,r+.18,r+.2,.37,blue,24)
  f.cyl(0,-.42,0,r+.07,r+.27,.46,orange,24)
}

function arrayBuilding(f:Frame){
  f.cyl(0,3.54,0,7.34,8.1,8.32,0x60768a,16)
  f.cyl(0,1.24,0,8.04,8.07,.68,ink,16)
  f.cyl(0,5.17,0,7.85,7.95,3.09,glass,16)
  f.cyl(0,6.66,0,8.21,8.27,.46,white,16)
  f.cyl(0,3.72,0,8.22,8.09,.36,orange,16)
  for(let i=0;i<16;i++){
    const p=f.at(0,0,0,i*TAU/16)
    p.box(0,5.16,7.91,.12,2.92,.14,ink)
    p.box(0,2.22,8.06,.36,4.27,.36,blue)
    if(i%4===2){
      p.box(0,4.31,8.13,1.08,6.4,.87,orange)
      p.box(0,4.25,8.57,.5,4.64,.065,white)
    }
  }
  radome(f.at(0,7.73,0),7.55)
  const t=f.at(0,0,8.1)
  t.box(0,1.94,.27,6.94,4.11,1.83,ink)
  t.box(0,1.83,1.23,5.83,3.68,.19,ice)
  t.box(0,2.19,1.41,5.85,.61,.19,orange)
  t.box(0,1.85,1.38,.081,3.72,.11,blue)
  t.box(0,4.18,.95,7.54,.33,2.62,orange)
  t.box(0,4.04,2.25,4.62,.14,.12,led,0,true)
  t.box(0,5.28,.21,6.15,1.53,.38,ink)
  t.label(0,5.27,.422,5.6,.88,'ALTA   09',white)
  for(const j of [-1,1])boltPost(f.at(5.21*j,6.61,6.04),1.84,scarlet)
}

/** Radio dish, oriented up off the horizon. A paraboloidal shell rests in a fork mount. */
function dish(f:Frame,r:number,pitch:number) {
  const w=Math.cos(pitch),q=Math.sin(pitch)
  const point=(u:number,v:number,d:number):V=>[u,w*v+q*d,-q*v+w*d]
  const profile=(i:number,t:number):V=>{
    const a=i*TAU/20
    return point(r*t*Math.sin(a),r*t*Math.cos(a),r*.36*t*t)
  }
  const hub=point(0,0,r*.83)
  for(let i=0;i<20;i++){
    const c=i%4===1?0xc8d6df:0xe3edf2,k=profile(i,.48),l=profile(i+1,.48)
    f.tri([0,0,0],k,l,c)
    f.quad(k,l,profile(i+1,1),profile(i,1),c)
    f.line(profile(i,1),profile(i+1,1),.096,orange)
    f.line(k,profile(i,1),.047,0x89a5b5)
    if(i%5===0)f.line(hub,profile(i,.83),.077,ink)
  }
  f.line(point(0,0,r*.72),point(0,0,r*.9),r*.12,blue,10)
  f.line(point(0,0,r*.9),point(0,0,r*.97),r*.094,orange,10)
  f.line(point(0,0,-1.5),point(0,0,.34),r*.26,0x486178,12)
  for(const i of [-1,1]){
    f.line([i*r*.32,-r*.97,-1.1],[i*r*.32,-.55,-.94],.43,orange,5)
    f.line([i*r*.32,-r*.97,-1.1],[i*r*.32,-.68,-4.05],.24,ink,6)
  }
  f.cyl(0,-r-1,-1.8,2.95,3.42,2.18,blue,16)
  f.cyl(0,-r-2.19,-1.8,3.65,3.72,.31,orange,16)
  f.cyl(0,-r-5.35,-1.8,3.32,4.97,6.28,0x8da0ae,16)
}

function mast(f:Frame,h:number){
  const levels=8
  for(let i=0;i<levels;i++){
    const r=(1-i/levels)*.84+.19,t=(1-(i+1)/levels)*.84+.19,y=h*i/levels,z=y+h/levels
    const color=i%2?orange:white
    for(let k=0;k<3;k++){
      const a=k*TAU/3,d=(k+1)*TAU/3
      const p:V=[r*Math.cos(a),y,r*Math.sin(a)]
      f.line(p,[t*Math.cos(a),z,t*Math.sin(a)],.093,color)
      f.line(p,[t*Math.cos(d),z,t*Math.sin(d)],.054,color)
      f.line(p,[r*Math.cos(d),y,r*Math.sin(d)],.078,ink)
    }
    if(i%3===1){
      f.line([-1.5,y,0],[1.51,y,0],.115,ink)
      for(const s of [-1,1])f.box(s*1.53,y+.25,0,.27,2.61,.49,white)
    }
  }
  boltPost(f.at(0,h,0),1.52,0xff3928)
  for(const s of [-1,1])f.line([0,h*.69,0],[s*4.34,0,-2.73],.031,ink)
}

function cableway(f:Frame){
  const wire=cable(f,[-53,18.5,0],[56,23.6,0],8,.068,ink,22)
  cable(f,[-53,18.5,2.45],[56,23.6,2.45],8,.068,ink,22)
  for(const j of [0,1]){
    const x=j?56:-53, y=j?23.6:18.5
    f.cyl(x,y/2,1.2,.54,1.31,y,blue,7)
    f.box(x,y,1.24,1.14,.46,4.03,orange)
  }
  for(const t of [.20,.455,.761]){
    const p=f.at(...wire(t)),c=t===.455?orange:blue
    p.box(0,.05,0,2.2,.19,.32,ink)
    p.line([.22,0,0],[-.46,-1.7,0],.098,ink)
    p.box(0,-1.74,0,3.65,.26,2.93,c)
    p.box(0,-2.8,0,3.41,2.03,2.81,glass)
    p.box(0,-3.62,0,3.53,.98,2.94,c)
    p.box(0,-4.09,0,3.14,.27,2.64,ink)
    for(let j=-1;j<=1;j++)p.box(1.5*j,-2.49,0,.137,1.55,2.87,ink)
    p.box(0,-3.51,1.49,2.97,.13,.05,white)
  }
}

function snowStation(f:Frame,txt:string){
  f.box(0,2.19,-2.06,17.2,5.41,4.08,0x597085)
  f.box(0,5.13,-1.88,17.9,.62,4.64,orange)
  f.box(0,5.54,-1.88,18.06,.26,4.7,white)
  f.box(0,3.74,.02,16.6,1.38,.19,glass)
  for(let j=-6;j<=6;j++)f.box(j*1.32,3.74,.12,.11,1.52,.096,ink)
  f.box(0,1.27,.19,4.26,3.3,.46,ice)
  for(const s of [-1,1]){
    f.box(s*2.21,1.6,.3,.23,3.29,.38,ink)
    vent(f.at(s*5.63,1.6,.085),4.41,1.8,0x839aaf,9)
  }
  f.box(0,2.97,.54,4.92,.37,1.45,ink)
  f.box(0,2.73,1.14,3.43,.13,.15,led,0,true)
  f.box(-4.54,5.15,.55,5.46,1.27,.19,ink)
  f.label(-4.54,5.17,.673,4.92,.75,txt,white)
  railing(f.at(.8,5.71,-.54),15.19,ink,orange)
}

/** Wind direction indicator with alternating textile bands. */
function windsock(f:Frame,h:number) {
  f.cyl(0,h/2,0,.046,.088,h,ink,7)
  for(let i=0;i<6;i++){
    const r=.37-i*.034
    f.line([i*.44,h-i*i*.018,0],[(i+1)*.44,h-(i+1)*(i+1)*.018,0],r,i%2?white:orange,9)
  }
}

export function dressSummit(b:Builder){
  const rnd=random(432567)
  mountains(b,rnd)
  arrayBuilding(new Frame(b,-7.8,0,-35.5,.21))
  dish(new Frame(b,12.4,14.45,-31.9,-.58),6.68,.61)
  dish(new Frame(b,30.4,11.27,8.4,-1.86),4.84,.87)
  dish(new Frame(b,-33.57,11.49,-10.5,1.32),4.54,.63)
  mast(new Frame(b,-18.53,0,-25.96),20.7)
  mast(new Frame(b,6.53,0,28.68),18.4)
  snowStation(new Frame(b,-5.65,0,25.78,PI),'SOUTH  04')
  snowStation(new Frame(b,23.8,0,-9.26,-PI/2),'EAST  02')
  snowStation(new Frame(b,-24.65,0,7.43,PI/2),'WEST  06')
  cableway(new Frame(b,-28.97,0,0,PI/2+.06))
  cableway(new Frame(b,.1,0,36.88,PI-.09))
  for(const {f,l} of frames(b,.24)){
    f.box(0,-.85,0,l+.53,1.89,.51,0x698094)
    f.box(0,.118,0,l+.53,.11,.53,white)
    railing(f,l,blue,orange,3.59)
    for(let i=0;i<6;i++){
      const x=l*((i+.5)/6-.5)
      f.box(x,.67,.048,1.97,.7,.098,blue)
      for(let j=-1;j<=1;j++)f.box(x+j*.55,.66,.111,.24,.53,.041,white,.46)
    }
  }
  for(const s of [-1,1]){
    windsock(new Frame(b,-22.73*s,0,-1.2*s,.34),6.75)
    lightstand(new Frame(b,13.2*s,0,24.5*s,s>0?PI:0),9.6,orange)
    // The central work deck is lit from both sides: the low path remains obvious.
    const f=new Frame(b,8.6,3.08,2.43*s,s>0?0:PI)
    f.box(0,.2,0,6.66,.31,.092,ink)
    f.box(0,.22,.047,4.89,.095,.035,led,0,true)
    for(const j of [-1,1]){
      f.box(j*3.11,.24,.056,.51,.29,.048,orange)
      f.box(j*3.39,-1.48,-.47,.11,2.93,.16,blue)
      f.box(j*3.33,-1.49,-.47,.036,1.8,.12,led,0,true)
    }
    const t=new Frame(b,0,0,4.54*s,s>0?0:PI)
    for(const j of [-1,1]){
      t.box(4.01*j,1.75,0,2.25,3.46,.054,0x49728c)
      t.box(4.01*j,3.34,.057,2.23,.25,.065,orange)
      t.label(4.01*j,2.09,.074,1.53,1.5,'09',white)
      vent(t.at(4.01*j,.61,.072),1.88,.81,blue,5)
      stripe(b,2.79*j,15.93*s,.12,10.85,blue)
      stripe(b,2.97*j,15.93*s,.13,10.85,orange)
    }
    for(const x of [0,16.4]){
      const a=s>0?0:PI
      chevron(b,x,10.98*s,a,2.34,orange)
      chevron(b,x,11.91*s,a,2.34,orange)
      if(x)hazard(new Frame(b,12.85,3.23,4.73*s,a),1.3,.26,ink,gold)
    }
    for(let k=0;k<10;k++){
      stripe(b,-14.67,s*(k*2.07+1.44),1.32,.135,blue)
      stripe(b,-13.89,s*(k*2.07+1.44),.14,.135,orange)
    }
    for(const x of [-20.8,20.8])stripe(b,x,12.3*s,.082,21.4,white)
    stripe(b,8.61,2.04*s,6.74,.13,orange,0,3.551)
    stripe(b,8.61,1.85*s,6.74,.053,white,0,3.551)
    stripe(b,16.2,4.34*s,8.11,.082,blue,0,3.551)
    stripe(b,0,4.14*s,9.74,.097,blue,0,3.551)
    stripe(b,19.89,15.87*s,.12,10.84,orange)
  }
  markingRing(b,0,0,3.35,.13,0x49647e,3.55,24,.81)
  markingRing(b,0,0,3.63,.066,white,3.55,24)
  // The deck number is an orientation mark visible from the antenna walk.
  b.text(0,3.583,0,3.27,2.73,'09',0x49647e,0,-PI/2)
  for(let j=0;j<6;j++){
    const x=5.8+1.12*j
    stripe(b,x,0,.072,3.54,0x3b576b,0,3.558)
    for(const s of [-1,1])stripe(b,x,1.42*s,.23,.26,0xc3dde7,PI/4,3.561)
  }
  // Wind-packed caps on flat cover. Keep the hazard silhouette clear.
  for(const p of b.blocks){
    if(p.dir||p.w>7.5||p.h<1.8)continue
    const y=p.base+p.h
    b.box(p.x,y+.023,p.z,p.w+.068,.066,p.d+.073,white)
    for(let j=0;j<3;j++)b.orb(p.x+(rnd()-.5)*p.w*.67,y+.042,p.z+(rnd()-.5)*p.d*.65,p.w*.44,.116,p.d*.41,0xeff6ff)
    for(const j of [-1,1]){
      const x=p.x+j*(p.w*.5-.39),z=p.z+p.d*.5
      b.orb(x,.022,z,.74+rnd(),.15+rnd()*.15,.65+rnd()*.46,white)
    }
  }
  for(const [x,y,z,a] of [[-9.3,2.19,8.555,0],[-9.3,2.19,4.69,PI],[7.2,1.8,10.11,0],[7.2,1.8,5.43,PI]]){
    const f=new Frame(b,x,y,z,a)
    f.box(0,0,0,3.3,1.43,.057,blue)
    f.box(-1.43,0,.062,.26,1.43,.081,orange)
    f.label(.153,.13,.054,2.32,.76,x<0?'W-6':'E-2',white)
    f.box(.12,-.461,.041,2.36,.079,.066,led,0,true)
  }
}
