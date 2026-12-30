import { Builder, random, type Arena, type V } from './schema'
import { Face, arrows, braces, dash, disc, fence, mast, paint, parking, pipe, q, stripe, tau, warning } from './nightKit'

const hull=0xd8e5e9,ice=0x9eb3c7,frame=0x34465d,deep=0x1b273e,panel=0x566980
const solar=0xffb231,beacon=0x52f3ff,cobalt=0x3866b1,height=2.6

/** The planet is built from latitude bands. Its several rings share a single tilted plane. */
function ringsOfIona(b:Builder){
  const x=-10.6,y=17.9,z=-77,r=17.97
  const lat=[
    [-1,0xb3535e],[-.913,0xd46654],[-.843,0xf0986b],[-.77,0xe68361],[-.661,0xe7785a],
    [-.595,0xffb376],[-.52,0xf29469],[-.49,0xe27658],[-.45,0xf9915d],[-.414,0xe98769],
    [-.32,0xd86954],[-.273,0xf08c5f],[-.213,0xffb176],[-.175,0xffcd93],[-.107,0xffb278],
    [-.032,0xf59468],[.04,0xffac71],[.12,0xffbb7c],[.148,0xf7a466],[.2,0xe2895c],
    [.25,0xe46850],[.327,0xdf5e50],[.361,0xfe8753],[.425,0xff9b65],[.526,0xffb06f],
    [.57,0xffcd8f],[.636,0xffbc85],[.68,0xffaa75],[.75,0xf08d5f],[.817,0xffae72],
    [.873,0xffc67d],[.92,0xffca94],[.965,0xffd9a2],[1,0],
  ]
  for(let j=1;j<lat.length;j++){
    const [a,c]=lat[j-1],t=lat[j][0]
    b.cyl(x,y+r*(a+t)*.5,z,r*Math.sqrt(1-t*t),r*Math.sqrt(1-a*a),r*(t-a),c,56)
  }
  const slant=.281,tilt=.261,ca=Math.cos(slant),sa=Math.sin(slant)
  const point=(rad:number,t:number):V=>{
    const u=rad*Math.cos(t),v=rad*Math.sin(t)
    return [x+u*ca-v*sa*Math.sin(tilt),y+u*sa+v*ca*Math.sin(tilt),z-v*Math.cos(tilt)]
  }
  for(const [ri,ro,c] of [[21,21.45,0xca8174],[22.2,24.55,0xe69979],[24.65,26.93,0xffd698],
    [26.99,28.7,0xffb276],[29.7,30.68,0xffd39a],[31.6,31.98,0xd99175],[33.12,33.31,0xdaa084]]){
    for(let i=0;i<56;i++){
      const a=tau*i/56,d=tau*(i+1)/56
      b.tri(point(ri,a),point(ro,a),point(ro,d),c,true)
      b.tri(point(ri,a),point(ro,d),point(ri,d),c,true)
    }
  }
  b.orb(26.1,21.2,-66,5.8,5.8,5.8,0x9da2c2,3)
  b.orb(-39.4,26.4,-60,1.98,1.98,1.98,0xd2d3db,2)
  const rnd=random(441)
  for(let i=0;i<83;i++){
    const p=point(35+rnd()*4,tau*rnd()),size=.1+.49*rnd()
    b.orb(p[0],p[1]+(rnd()-.5)*2.24,p[2],size*1.4,size,size*.86,0xd2af8e)
  }
}

/** Each array has a central rotary joint and separate photovoltaic tiles. */
function solarWing(b:Builder,x:number,y:number,z:number,yaw:number,s:number){
  const f=new Face(b,x,y,z,yaw)
  f.bar([-8.12*s,0,0],[8.12*s,0,0],.145*s,frame)
  for(const side of [-1,1]){
    f.panel(side*4.68*s,0,0,s*7.07,s*3.37,s*.115,ice)
    for(let i=0;i<5;i++)for(let j=0;j<3;j++){
      const u=(1.905+i*1.39)*side
      f.panel(u*s,(j-1)*1.075*s,.02*s,1.336*s,1.018*s,.157*s,(i+j)%3===0?0x2c5593:0x264079)
    }
    f.panel(4.68*s*side,0,.138*s,.064*s,3.31*s,.071*s,hull)
    f.bar([.15*side*s,0,.11*s],[1.63*side*s,1.44*s,.11*s],.054*s,ice)
    f.bar([.15*side*s,0,.11*s],[1.63*side*s,-1.44*s,.11*s],.054*s,ice)
    f.panel(.83*side*s,0,.02*s,.36*s,.68*s,.67*s,solar)
  }
  b.cyl(x,y,z,s*.61,s*.61,s*1.91,hull,10)
  b.cyl(x,y+s*.65,z,s*.65,s*.65,s*.13,solar,10)
  b.cyl(x,y-s*.65,z,s*.65,s*.65,s*.13,frame,10)
}

function satellite(b:Builder,x:number,y:number,z:number,yaw:number,s:number){
  solarWing(b,x,y,z,yaw,s)
  mast(b,x,y+s*.94,z,s*1.92,ice)
  b.cyl(x,y-s*1.03,z,s*.44,s*.34,s*.54,solar,8)
  b.cyl(x,y-s*1.44,z,s*.26,s*.6,s*.45,deep,10)
  b.cyl(x,y-s*1.69,z,s*.55,s*.55,s*.071,beacon,10,0,0,0,true)
}

function transferStation(b:Builder){
  const x=10,y=8.6,z=53
  b.line([x-23,y,z],[x+23,y,z],.82,panel,10)
  for(let k=-2;k<=2;k++){
    const px=x+9.73*k
    b.cyl(px,y,z,2.47,2.47,6.8,hull,12,0,0,q)
    for(const s of [-1,1]){
      b.cyl(px+2.82*s,y,z,2.57,2.57,.64,s>0?solar:cobalt,12,0,0,q)
      b.cyl(px+3.46*s,y,z,1.68,1.68,.36,frame,12,0,0,q)
    }
    b.cyl(px,y+2.45,z,.67,.75,2.4,frame)
    if(k%2===0)solarWing(b,px,y+5.78,z,Math.PI+.08,1.18)
    else{
      b.ring(px,y,z,6.18,.81,hull,0,q-.21)
      b.ring(px,y,z,6.88,.11,beacon,0,q-.21,0,true)
    }
  }
  satellite(b,32.8,13.6,-35.7,-.64,1.12)
  satellite(b,-42.6,7.18,-9.16,1.16,.97)
  satellite(b,-29.7,15.3,32.4,2.64,.62)
  satellite(b,52.33,22.77,16.4,-1.93,.48)

  // An offset segment of the station's curved orbital tether.
  const n=25,r=85,ox=46,oz=28,oy=-45
  for(let j=0;j<n;j++){
    const a=.085+j*.083,t=a+.083
    const at=(angle:number,w:number):V=>[ox+(r+w)*Math.cos(angle),oy+(r+w)*Math.sin(angle),oz+Math.cos(angle)*23]
    for(const u of [0,2.4])b.line(at(a,u),at(t,u),.35,frame,6)
    b.line(at(a,0),at(t,2.4),.18,ice,5)
    b.line(at(a,2.4),at(t,0),.16,panel,5)
    if(j%2===1)b.line(at(a,1.2),at(t,1.2),.093,beacon,5,true)
  }
}

function lab(b:Builder,sign:number){
  const x=-15.82,z=sign*7.98,w=7.68,d=4.64,h=3.88
  b.solid(x,z,w,d,h,hull,'plain')
  b.box(x,.22,z,w+.08,.41,d+.12,frame)
  b.box(x,h-.22,z,w+.074,.27,d+.08,panel)
  b.box(x,h-.47,z,w+.09,.18,d+.09,sign<0?cobalt:solar)
  for(const s of [-1,1]){
    const f=new Face(b,x,0,z+s*d*.5,s<0?Math.PI:0)
    f.hatch(-1.85,.03,.072,2.53,2.92,panel,beacon)
    f.panel(1.51,2.04,.072,3.77,1.2,.128,deep)
    for(let j=-1;j<=1;j++) {
      f.panel(1.51+j*1.18,2.07,.15,1.03,.885,.099,0x355879)
      f.panel(1.51+j*1.18,2.42,.214,.88,.068,.046,beacon,true)
    }
    f.label(1.46,.97,.092,3.23,.48,sign<0?'LAB   /   01':'LAB   /   02',frame)
    for(const t of [-1,1])f.panel(3.73*t,1.88,.093,.153,3.67,.18,ice)
    const g=new Face(b,x+s*w*.5,0,z,s*q)
    g.vent(0,1.39,.069,3.72,1.11,7,panel)
    g.label(0,2.72,.065,3.61,.67,sign<0?'北区  A':'南区  B',deep)
  }
  b.box(x,h+.12,z,w*.91,.24,d*.87,ice)
  for(let i=-1;i<=1;i++){
    pipe(b,[x-2.94,h+.36,z+i*.63],[x+2.96,h+.36,z+i*.63],.17,i===0?solar:hull)
  }
  if(sign<0){
    b.cyl(x,h+.86,z,.46,.82,.95,frame,10)
    b.cyl(x,h+1.74,z,1.76,.57,.82,ice,16,0,0,-.26)
    b.cyl(x+.12,h+2.16,z,1.66,1.66,.069,hull,16,0,0,-.26)
    b.line([x,h+1.81,z],[x+.46,h+3.64,z],.085,frame)
    b.orb(x+.46,h+3.64,z,.31,.31,.31,solar,1,true)
  }else{
    mast(b,x+1.72,h+.43,z,3.74,frame)
    b.box(x-1.53,h+.92,z,1.8,1.19,2.76,panel)
    b.box(x-1.53,h+1.59,z,1.8,.15,2.76,hull)
  }
}

/** A small two-engine tug held in a maintenance gantry over the right lane. */
function shuttle(b:Builder,x:number,y:number,z:number){
  b.cyl(x,y,z,1.12,1.31,4.05,hull,10,q)
  b.cyl(x,y,z+2.83,.31,1.12,1.65,hull,10,q)
  b.cyl(x,y,z+3.705,.21,.34,.24,solar,10,q)
  b.cyl(x,y,z-2.12,1.39,1.33,.39,panel,10,q)
  b.cyl(x,y,z-.63,1.29,1.31,.44,solar,10,q)
  b.orb(x,y+.62,z+1.37,1.96,1.78,3.24,deep,2)
  b.orb(x,y+.89,z+1.49,1.78,1.41,2.85,0x346589,2)
  for(const s of [-1,1]){
    const p=(a:number,h:number,d:number):V=>[x+s*a,y+h,z+d]
    b.tri(p(.89,0,1.63),p(4.26,.24,-1.18),p(4.12,.24,-2.28),hull)
    b.tri(p(.89,0,1.63),p(4.12,.24,-2.28),p(.81,0,-1.88),ice)
    b.line(p(4.12,.24,-2.28),p(4.26,.24,-1.18),.14,solar)
    b.line(p(.95,0,1.57),p(4.26,.24,-1.18),.083,panel)
    b.tri(p(1.16,.34,-.67),p(1.73,1.99,-2.74),p(1.27,.26,-2.83),cobalt)
    b.line(p(1.73,1.99,-2.74),p(1.16,.34,-.67),.083,hull)
    b.cyl(...p(2.55,-.09,-.67),.493,.67,2.55,hull,10,q)
    b.cyl(...p(2.55,-.09,.49),.51,.51,.31,solar,10,q)
    b.cyl(...p(2.55,-.09,.72),.39,.49,.23,deep,10,q)
    b.cyl(...p(2.55,-.09,.85),.29,.29,.04,beacon,10,q,0,0,true)
    b.cyl(...p(2.55,-.09,-2.23),.62,.55,.64,frame,10,q)
    b.cyl(...p(2.55,-.09,-2.59),.46,.46,.08,beacon,10,q,0,0,true)
    b.line(p(1.25,.26,-1.7),p(1.92,3.39,-1.93),.044,deep)
    b.line(p(1.03,.23,1.19),p(1.92,3.39,1.69),.044,deep)
  }
}

function gantry(b:Builder){
  const x=16.72
  for(const s of [-1,1]){
    const z=s*7.56
    b.solid(x,z,3.94,3.99,2.29,ice,'panel')
    b.solid(x,z,1.94,1.94,6.62,frame,'plain',2.29)
    b.box(x,2.55,z,2.43,.52,2.43,solar)
    b.box(x,8.67,z,2.43,.54,2.43,solar)
    for(const t of [-1,1]){
      b.box(x+t*.89,5.67,z, .24,5.63,2.02,panel)
      b.box(x+t*.98,5.65,z,.15,5.51,.21,beacon,0,0,0,true)
      b.box(x,5.58,z+t*.989,1.41,5.42,.067,solar)
      const f=new Face(b,x,0,z+t*2.008,t<0?Math.PI:0)
      f.label(0,1.3,.043,2.68,.52,'DOCK  3',deep)
      f.panel(0,.64,.068,2.76,.084,.08,beacon,true)
      const west=new Face(b,x+t*1.974,0,z,t*q)
      west.vent(0,1.14,.032,2.62,.93,6,frame)
    }
    b.box(x,9.13,z,5.04,.5,2.33,panel)
    b.box(x,9.39,z,5.21,.18,2.41,solar)
    b.box(x,8.63,z-s*1.81,3.59,.67,1.3,frame)
    mast(b,x-.51,9.52,z,1.4,ice)
    braces(b,[x+s*1.94,9.52,-7.58],[x+s*1.94,9.52,7.58],1.19,14,solar,.101)
    b.line([x+s*1.94,9.25,-7.57],[x+s*1.94,9.25,7.57],.15,frame)
    b.line([x+s*1.94,9.14,-7.57],[x+s*1.94,9.14,7.57],.069,beacon,5,true)
  }
  for(const t of [-1,1]){
    b.box(x,9.49,t*1.76,4.5,.55,.68,ice)
    b.box(x,9.83,t*1.76,4.87,.18,.72,cobalt)
  }
  shuttle(b,x,5.92,0)
}

function deck(b:Builder){
  b.solid(0,0,12,9,height,0x75869d,'panel')
  for(const s of [-1,1]){
    b.ramp(0,s*7.1,5.4,5.2,height,s<0?'+z':'-z',ice)
    b.ramp(8.75*s,-1.31*s,5.5,3.74,height,s<0?'+x':'-x',ice)
    arrows(b,0,11.83*s,0,-s,1.74,0x354b68,.002,3)
    for(const t of [-1,1]){
      const x=4.56*s,z=3.47*t
      b.solid(x,z,2.29,1.66,1.14,0xc3ced9,'crate',height)
      const f=new Face(b,4.37*s,0,t*4.5,t<0?Math.PI:0)
      f.panel(0,1.43,.039,2.81,1.21,.053,deep)
      f.label(0,1.44,.102,2.36,.72,'04',hull)
      f.panel(0,.49,.081,2.24,.112,.11,solar,true)
      b.box(6.028*s,1.31,t*3.88,.085,2.25,.72,solar)
    }
    warning(b,[-2.57,s*4.28],[2.57,s*4.28],12,solar,height+.012,.3)
    warning(b,[s*5.71,-1.31*s-1.65],[s*5.71,-1.31*s+1.65],8,solar,height+.012,.3)
    b.solid(s*7.92,11.87*s,3.21,2.51,2.36,0x456696,'cargo')
    b.solid(-s*7.23,11.15*s,2.64,4.06,1.18,0xa7b7c5,'cargo')
    b.solid(s*21.92,-.84*s,2.28,3.12,1.22,0x8397ac,'crate')
    b.solid(s*22.16,6.48*s,1.76,2.35,1.89,0xc78336,'crate')
    for(const t of [-1,1]){
      stripe(b,[s*3.04,t*4.62],[s*3.04,t*18.87],.15,deep)
      stripe(b,[s*3.31,t*4.62],[s*3.31,t*18.87],.09,hull)
      dash(b,[s*3.61,t*4.62],[s*3.61,t*18.87],9,.13,solar)
      parking(b,s*7.62,t*11.6,5.27,6.6,0x536981)
      dash(b,[s*11.9,t*3.31],[s*23.8,t*3.31],12,.114,0x324664)
    }
  }
  disc(b,0,0,height+.01,3.41,deep,36)
  disc(b,0,0,height+.029,3.23,ice,36)
  disc(b,0,0,height+.049,3.14,0x586d88,36)
  b.text(0,height+.098,0,3.58,2.72,'04',hull,0,-q)
  for(let j=0;j<20;j++) {
    const a=tau*j/20
    paint(b,Math.sin(a)*2.89,Math.cos(a)*2.89,.12,.31,j%5===0?solar:hull,height+.074,a)
  }
}

export function nightOrbit():Arena {
  const b=new Builder({
    id:'orbit',name:'环星船坞',en:'IONA DOCK',
    desc:'四面坡道通往中层甲板，星环下方悬着太空拖船。',
    tip:'从坡顶俯射两翼，遇到追兵就用传送门绕后。',
    size:[48,38],
    palette:{
      sky:0x060a21,horizon:0x152248,fog:0x273867,sun:0xffedd6,ambient:0xcadfff,
      ground:0x98a6b7,accent:solar,light:[-27,34,18],bounce:0x7789b5,power:2.44,fill:1.82,
    },
    vista:[[10.82,7.95,17.42],[3.68,3.82,-8.51],57],
    a:[[0,15.84],[-8.53,16.65],[8.5,16.65],[-20.45,13.7],[17.96,14.75],[4.71,11.62]],
    b:[[0,-15.84],[8.53,-16.65],[-8.5,-16.65],[20.45,-13.7],[-17.96,-14.75],[-4.71,-11.62]],
    sites:[[0,0],[-16.36,0],[16.72,0]],
    pickups:[[-15.89,12.62],[12.44,-4.16],[16.57,-13.33],[-10.73,4.54],[3.95,-15.46],[-3.95,15.46]],
    pads:[[6.91,5.94,14.8],[-6.91,-5.94,14.8]],
    gates:[[[-21.54,-14.11],[21.54,14.11]]],
  })
  ringsOfIona(b)
  transferStation(b)
  lab(b,-1)
  lab(b,1)
  gantry(b)
  deck(b)
  for(const s of [-1,1]){
    fence(b,[-23.94,0,s*18.94],[23.94,0,s*18.94],frame,beacon,4.05)
    fence(b,[s*23.94,0,-18.94],[s*23.94,0,18.94],frame,beacon,3.9)
    b.box(0,-.61,s*19.44,49.53,1.18,.92,frame)
    b.box(s*24.46,-.61,0,.94,1.18,39.88,frame)
    for(let k=-2;k<=2;k++){
      const x=k*9.37
      b.box(x,-.27,19.67*s,2.29,1.55,1.26,ice)
      b.box(x,.56,19.67*s,1.75,.12,.92,deep)
      b.box(x,.65,19.67*s,1.06,.07,.43,beacon,0,0,0,true)
      if(Math.abs(k)===2){
        b.cyl(x,2.65,19.77*s,.107,.19,4.02,frame,7)
        b.cyl(x,4.62,19.77*s,.24,.24,.21,solar,7)
        b.orb(x,4.84,19.77*s,.29,.27,.29,0xff6547,1,true)
      }
    }
    for(let i=0;i<2;i++){
      const x=25.6*s,z=(i===1?1:-1)*10.67
      b.cyl(x,-.73,z,1.28,1.65,3.63,panel,12)
      b.cyl(x,1.17,z,1.32,1.32,.23,solar,12)
      b.cyl(x,1.91,z,.94,1.17,1.47,hull,12)
      b.cyl(x,2.72,z,.45,.72,.35,deep,12)
      if(i===1){mast(b,x,2.87,z,4.55,frame);continue}
      b.cyl(x,4.49,z,.16,.19,3.18,panel,8)
      solarWing(b,x,6.61,z,-q*s,.73)
    }
  }
  return b.done()
}
