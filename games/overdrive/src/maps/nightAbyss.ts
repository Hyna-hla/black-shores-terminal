import { Builder, random, type Arena, type V } from './schema'
import { Face, arrows, dash, disc, fence, paint, pipe, q, stripe, tau, warning } from './nightKit'

const ceramic=0xc3dde1,trim=0x89aebc,slate=0x365768,ink=0x16354d,sea=0x177587
const light=0x6fffe3,amber=0xffaf48,pearl=0xebf5df,deckY=2.68

/** A whale shark, built as a series of elliptical cross sections. */
function shark(b:Builder){
  const f=new Face(b,1.61,10.54,-36.5,.29)
  // Local X along the spine, Y/Z for the tail curve, then vertical/horizontal radius.
  const spine=[
    [-11.17,-.11,0,.11,.64],[-10.86,.01,0,.79,2.02],[-10.23,.14,0,1.48,2.79],
    [-8.83,.24,0,2.09,3.28],[-6.24,.21,.01,2.55,3.4],[-3.13,.11,.04,2.67,3.17],
    [.03,0,.23,2.31,2.52],[3,.11,.57,1.87,2.02],[5.56,.34,1.1,1.45,1.42],
    [8.27,.66,.92,1.01,.91],[10.71,.83,-.27,.67,.57],[12.1,.92,-1.29,.51,.4],
    [12.67,.95,-1.63,.41,.31],
  ]
  const angular=16
  const pos=(j:number,a:number,out=0):V=>{
    const [x,y,z,r,h]=spine[j]
    return f.p(x,y+(r+out)*Math.sin(a),z+(h+out)*Math.cos(a))
  }
  for(let j=0;j<spine.length-1;j++)for(let k=0;k<angular;k++){
    const a=tau*k/angular,d=tau*(k+1)/angular,u=Math.sin((a+d)/2)
    const c=u<-.38?0xa3d2d2:u<0?0x4a919e:u<.6?0x2a6175:0x214f69
    const p=pos(j,a),q=pos(j,d),r=pos(j+1,a),s=pos(j+1,d)
    b.tri(p,q,s,c)
    b.tri(s,r,p,c)
  }
  const tri=(a:V,d:V,t:V,c:number)=>b.tri(f.p(...a),f.p(...d),f.p(...t),c)
  const upper:V=[12.11,1.18,-1.32],v:V=[13.16,.89,-1.91],high:V=[16.38,6.12,-3.15]
  const low:V=[15.74,-2.76,-3.21],u:V=[12.02,.51,-1.23],notch:V=[13.88,.96,-2.28]
  tri(upper,v,high,0x2e697a)
  tri(high,v,notch,0x2b5a71)
  tri(v,notch,low,0x417f88)
  tri(u,v,low,0x528b98)
  tri(upper,v,u,0x2a647a)
  tri([-1.65,2.21,.01],[1.41,5.17,.07],[2.85,1.75,.59],0x23526c)
  tri([5.23,1.51,1.03],[6.79,2.83,1.02],[7.29,1.42,1.08],0x29576c)
  for(const side of [-1,1]){
    const a:V=[-5.94,-.36,side*2.89],tip:V=[.84,-3.72,side*7.44],back:V=[-2.11,-1.18,side*2.53]
    tri(a,tip,[-2.31,-1.43,side*5.75],0x285e73)
    tri(a,back,tip,0x397487)
    tri([4.21,-.68,side*1.33],[6.77,-1.49,side*3.38],[6.17,-.75,side*.86],0x417e8f)
    for(let k=0;k<5;k++){
      const x=-7.64+k*.43
      f.bar([x,.32,side*3.38],[x+.15,-.95,side*3.02],.071,0x11324b,false)
    }
    b.orb(...f.p(-9.48,.34,side*3.02),.42,.43,.42,0x1a2b3b,1)
    b.orb(...f.p(-9.51,.42,side*3.18),.16,.16,.16,0xefffff,0,true)
    f.bar([-11.16,-.09,0],[-10.9,-.11,side*1.85],.101,0x1b4052)
    f.bar([-10.9,-.11,side*1.85],[-10.11,-.08,side*2.74],.094,0x1b4052)
  }
  const rng=random(42071)
  for(let j=2;j<10;j++){
    const [x0]=spine[j],dx=spine[j+1][0]-x0
    for(let k=0;k<Math.ceil(dx/.65);k++)for(let i=0;i<4;i++){
      const t=(k+.29+.32*rng())/Math.ceil(dx/.65),a=.14+.34*i+.12*rng()
      const v0=pos(j,a,.032),v1=pos(j+1,a,.032)
      const loc=v0.map((n,k)=>n+(v1[k]-n)*t) as V
      const r=.129+.118*rng()
      b.orb(...loc,r*1.02,r,r,0xb2e6df,0,true)
    }
  }
}

function fish(b:Builder,c:V,length:number,angle:number,col:number){
  const f=new Face(b,...c,angle)
  const p=(x:number,y:number,z=0)=>f.p(length*x,length*y,length*z)
  b.orb(...p(0,0),length*.86,length*.32,length*.44,col,0)
  b.tri(p(.25,0),p(.69,.23),p(.59,-.227),col)
  b.tri(p(-.15,.09),p(.18,.101),p(.093,.251),col)
  if(length>1.09)b.orb(...p(-.27,.036,.123),.067,.069,.063,ink,0)
}

function garden(b:Builder){
  const rnd=random(6152)
  const reef=[0xf47c62,0xffae72,0xc066a7,0xd985b7,0x6fccaa]
  // The rocks and living reef remain outside the observation glass.
  for(let k=0;k<46;k++){
    const angle=tau*(k+.3*rnd())/46,dx=Math.cos(angle),dz=Math.sin(angle)
    const radius=(26.2+rnd()*3.14)/Math.max(Math.abs(dx),Math.abs(dz))
    const x=dx*radius,z=dz*radius,y=-1.87+rnd()*1.95
    const h=2.73+rnd()*3.59
    b.orb(x,y-h*.47,z,5.17+rnd()*4.53,h,5.76+rnd()*4.83,k%2?0x244c5a:0x30616b,1)
    if(k%3===0){
      for(let n=0;n<4;n++){
        const v=rnd()*3.2+1.03,px=x+(rnd()-.5)*4,pz=z+(rnd()-.5)*3,c=reef[(k+n)%5]
        b.cyl(px,y+v*.44,pz,.31,.22,v,c,8)
        b.cyl(px,y+v*.94,pz,.27,.27,.047,0x493951,8)
      }
    }else if(k%3===1){
      for(let n=0;n<3;n++){
        const a=x+1.45*(n-1),c=reef[(k+n)%5],d=.77+rnd()*1.07
        const u:V=[a,y+d,z],w:V=[a-.31,y+d*1.7,z+.14]
        b.line([a-.17,y-.21,z],u,.183,c)
        b.line(u,w,.134,c)
        b.line(w,[a+.36,y+d*1.97,z+.39],.097,c)
        for(const s of [-1,1]){
          const v:V=[a+.59*s,y+d*1.17,z+s*.21]
          b.line(u,v,.117,c)
          b.line(v,[a+.91*s,y+d*1.53,z+s*.24],.1,c)
        }
      }
    }else{
      for(let j=0;j<6;j++){
        const xx=x+(rnd()-.5)*4,zz=z+(rnd()-.5)*4,v=2.33+6.89*rnd(),w=.16+.25*rnd()
        const s=rnd()>.5?1:-1,c=j%2?0x217c71:0x28997e
        b.tri([xx-w,y-.58,zz],[xx+w,y-.58,zz],[xx+s*.57+w,y+v*.57,zz+.43],c)
        b.tri([xx-w,y-.58,zz],[xx+s*.57-w,y+v*.57,zz+.43],[xx+s*.57+w,y+v*.57,zz+.43],c)
        b.tri([xx+s*.57+w,y+v*.57,zz+.43],[xx+s*.57-w,y+v*.57,zz+.43],[xx-.38*s,y+v,zz-.19],c)
      }
    }
    if(k%4===0)for(let j=0;j<8;j++){
      const s=.075+.18*rnd()
      b.orb(x+(rnd()-.5)*1.3,y+2.28+6.37*rnd(),z+(rnd()-.5),s,s,s,0x8adad6,0,true)
    }
  }
  for(let i=0;i<19;i++){
    const a=i*tau/19,r=46+rnd()*24,h=rnd()*20+8
    b.orb(Math.sin(a)*r,-8.2,Math.cos(a)*r,12+rnd()*17,2*h,18+rnd()*11,0x1a435a,1)
  }
  for(const [x,y,z,a,number,c] of [
    [-15,5.88,-28.7,-.47,21,0xffbe61],[11.52,7.38,-33.9,.36,18,0x93e4dc],
    [2.5,12.37,27.2,2.8,23,0xa1efce],[-32.2,8.33,2.8,1.04,19,0xf9ae68],
    [31.4,5.2,-11.69,-1.41,17,0x9ce4dc],[31.4,15.2,8.69,-1.41,12,0xfbbd68],
  ]){
    for(let j=0;j<number;j++){
      const off=(rnd()-.5)*13
      fish(b,[x+Math.cos(a)*off+(rnd()-.5)*2.31,y+(rnd()-.5)*3.91+off*.139,z-Math.sin(a)*off+(rnd()-.5)*3],
        .52+rnd()*.79,a+(rnd()-.5)*.5,c)
    }
  }
}

function bathyscaphe(b:Builder,x:number,y:number,z:number,yaw:number){
  const f=new Face(b,x,y,z,yaw)
  b.orb(x,y,z,6.33,4.21,5.76,0xf3ad44,2)
  f.bar([0,0,1.04],[0,0,2.79],1.67,ink,false,18)
  f.bar([0,0,2.79],[0,0,3.21],1.49,trim,false,18)
  b.orb(...f.p(0,0,3.21),2.73,2.61,2.29,0x0f5266,2)
  f.arc(0,0,3.313,1.41,.093,light,true)
  f.bar([0,1.8,0],[0,2.82,0],.88,slate)
  f.bar([0,2.82,0],[0,3.02,0],.94,amber)
  f.bar([0,3.01,.23],[0,4.03,.23],.11,ink)
  b.orb(...f.p(0,4.03,.23),.36,.36,.36,0xff5762,1,true)
  for(const s of [-1,1]){
    f.bar([s*2.91,0,-1.85],[s*2.91,0,1.12],.74,0xf29939,false,12)
    f.bar([s*2.91,0,1.12],[s*2.91,0,1.42],.64,ink,false,12)
    f.bar([s*2.91,0,1.42],[s*2.91,0,1.47],.46,0xffefad,true,12)
    f.bar([s*1.96,-1.34,-1.08],[s*1.96,-2.46,-1.6],.16,ink)
    f.bar([s*1.96,-1.34,.89],[s*1.96,-2.46,1.27],.16,ink)
    f.bar([s*1.96,-2.46,-2.08],[s*1.96,-2.46,1.87],.24,slate)
    f.bar([s*1.96,-2.46,1.87],[s*1.96,-2.24,2.27],.24,slate)
  }
  f.bar([-2.65,-1.05,1.18],[-3.37,-2.75,1.82],.21,amber)
  f.bar([-3.37,-2.75,1.82],[-2.61,-3.71,2.61],.18,trim)
  for(const s of [-1,1]) f.bar([-2.61,-3.71,2.61],[-2.61+s*.42,-4.2,2.8],.14,slate)
}

function windows(b:Builder){
  // Only the frame is opaque. All marine life is in full 3D outside the lab.
  for(const s of [-1,1]){
    const x=s*23.41
    for(const z of [-22,-11,0,11,22]){
      b.box(x,6.81,z,.75,14.63,.72,slate)
      b.box(x-s*.38,6.83,z,.08,12.9,.35,trim)
      b.box(x-s*.43,7.74,z,.049,8.52,.092,light,0,0,0,true)
      for(const y of [1.74,11.24,13.46])b.box(x,y,z,.96,.61,1.08,ink)
    }
    b.box(x,13.87,0,.92,1.01,45.8,ink)
    b.box(x-s*.471,13.62,0,.071,.131,45.8,light,0,0,0,true)
    b.box(0,14.07,s*22.46,47.84,.89,1.06,slate)
    b.box(0,13.63,s*22.46,47.84,.071,1.11,light,0,0,0,true)
    for(const t of [-1,1]){
      const xx=t*15.58
      b.box(xx,7,s*22.38,.67,14.22,.72,slate)
      b.box(xx,7,s*22.031,.27,13.75,.082,trim)
      b.box(xx,10.93,s*21.989,.111,5,.051,light,0,0,0,true)
      b.line([s*23.41,10.24,t*22.37],[s*18.83,13.93,t*22.37],.33,ink)
      b.line([s*23.41,10.24,t*11],[s*17.39,15.72,t*11],.38,slate)
      b.line([s*17.39,15.72,t*11],[s*10.32,17.89,t*11],.31,slate)
      b.line([s*10.32,17.89,t*11],[0,18.47,t*11],.32,slate)
      b.line([s*17.39,15.33,t*11],[s*10.32,17.5,t*11],.079,light,6,true)
    }
    fence(b,[s*22.94,0,-21.96],[s*22.94,0,21.96],ink,light,3.75,1.13)
    const deckSide=-s
    const pos=(x:number,y:number):V=>[x*deckSide,y,21.94*s]
    fence(b,pos(-22.94,0),pos(-4,0),slate,light)
    fence(b,pos(-4,deckY),pos(16,deckY),slate,light)
    fence(b,pos(16,0),pos(22.94,0),slate,light)
    const door=new Face(b,-s*8.67,deckY,s*22.87,s>0?Math.PI:0)
    door.panel(0,2.08,-.41,6.75,4.54,1.62,slate)
    door.hatch(0,0,.43,3.42,3.17,trim,light)
    door.label(0,3.79,.46,5.62,.53,s>0?'深潜舱  /  SOUTH':'深潜舱  /  NORTH',pearl)
    door.panel(0,4.39,-.25,7.14,.15,1.97,ink)
  }
}

/** Glass pressure vessels with an illuminated jellyfish cross-section and bubble columns. */
function specimen(b:Builder,x:number,z:number,s:number){
  const c=s>0?0x78fff1:0xf6a4e4,tint=s>0?0x167b8c:0x336485
  b.solid(x,z,5.6,5.6,1.17,ceramic,'panel')
  b.solid(x,z,4.95,4.95,3.7,tint,'plain',1.17)
  b.solid(x,z,5.55,5.55,.58,slate,'metal',4.87)
  b.box(x,1.23,z,5.31,.11,5.31,ink)
  b.box(x,4.77,z,5.39,.21,5.39,ink)
  b.box(x,4.61,z,5.19,.095,5.19,c,0,0,0,true)
  b.box(x,1.38,z,5.19,.071,5.19,c,0,0,0,true)
  for(let i=0;i<4;i++){
    const yaw=i*q
    const f=new Face(b,x+Math.sin(yaw)*2.475,0,z+Math.cos(yaw)*2.475,yaw)
    for(const j of [-1,1]){
      f.panel(j*2.42,3.01,.017,.21,3.47,.245,slate)
      f.panel(j*2.34,3,.113,.05,3.1,.048,trim)
      f.panel(j*2.14,3.06,.056,.073,2.94,.039,0x66b8c9)
    }
    f.panel(0,.597,.37,3.66,.63,.11,ink)
    f.label(0,.61,.45,3.18,.396,s>0?'AQUA   /   17':'AQUA   /   29',c)
    if(i%2===0){
      const px=(a:number,y:number):V=>f.p(a,y,.087)
      for(let j=0;j<11;j++){
        const u=Math.PI*j/11,v=Math.PI*(j+1)/11
        b.tri(px(0,3.22),px(Math.cos(u)*1.06,3.24+Math.sin(u)*.86),px(Math.cos(v)*1.06,3.24+Math.sin(v)*.86),c,true)
      }
      for(let k=0;k<6;k++){
        const a=(k-2.5)*.326,h=.87+Math.sin(k*1.8)*.29
        f.bar([a,3.27,.104],[a+.16,2.99,.104],.058,c,true)
        f.bar([a+.16,2.99,.104],[a-.03,2.69,.104],.058,c,true)
        f.bar([a-.03,2.69,.104],[a+.09,2.87-h,.104],.051,c,true)
      }
      for(let j=0;j<6;j++)f.arc((j%2?1:-1)*(1.39+.38*Math.sin(j*1.51)),1.91+j*.393,.086,.07+.044*(j%3),.019,c,true)
    }else{
      f.label(0,3.06,.074,3.23,1.08,'−840 m',c)
      for(let k=0;k<7;k++) f.panel((k-3)*.475,2.1,.069,.17,k%3===0?.32:.163,.053,c,true)
    }
  }
  b.cyl(x,5.51,z,2.09,2.27,.154,trim,16)
  b.cyl(x,5.594,z,1.86,1.96,.058,ink,16)
  b.cyl(x,5.65,z,.42,.42,.15,trim,12)
  for(let j=0;j<8;j++){
    const a=tau*j/8
    b.box(x+Math.sin(a)*1.04,5.66,z+Math.cos(a)*1.04,.49,.062,1.31,slate,a+.23)
  }
}

function utilityBay(b:Builder,s:number){
  const x=s*17.54,z=s*5.93
  b.solid(x,z,3.6,3.85,2.83,trim,'panel')
  const f=new Face(b,x-s*1.8,0,z,-s*q)
  f.hatch(0,.04,.044,2.52,2.34,slate,amber)
  for(const t of [-1,1]){
    const g=new Face(b,x,0,z+t*1.925,t>0?0:Math.PI)
    g.vent(0,1.03,.056,2.71,1.08,7,slate)
    g.panel(0,2.19,.08,3.11,.61,.09,ink)
    g.label(0,2.19,.14,2.82,.43,'O₂   RESERVE',amber)
    b.cyl(x+t*.8,3.24,z,.562,.562,.92,ceramic,10)
    b.cyl(x+t*.8,3.57,z,.573,.573,.14,amber,10)
    b.cyl(x+t*.8,3.77,z,.29,.42,.18,ink,10)
    pipe(b,[x+t*.8,3.94,z],[x+t*.8,4.43,z],.131,amber,ink)
    pipe(b,[x+t*.8,4.43,z],[x-s*3.29,4.43,z],.135,t===1?amber:trim,ink)
  }
  pipe(b,[x-s*3.29,4.43,z],[x-s*6.3,5.89,s*2.26],.16,ceramic,ink)
  pipe(b,[x-s*6.3,5.89,s*2.26],[x-s*7.37,5.89,s*2.26],.16,ceramic,ink)
  pipe(b,[x-s*7.37,5.89,s*2.26],[x-s*7.37,5.39,s*2.26],.16,ceramic,ink)
}

function decks(b:Builder){
  for(const s of [-1,1]){
    b.solid(-6*s,17*s,20,10,deckY,0x779ba9,'metal')
    b.ramp(-1.78*s,9.12*s,5.15,5.76,deckY,s>0?'+z':'-z',trim)
    b.ramp(-12.35*s,9.12*s,4.68,5.76,deckY,s>0?'+z':'-z',trim)
    b.ramp(6.82*s,16.42*s,5.64,4.94,deckY,s>0?'-x':'+x',trim)
    b.solid(-7.42*s,13.63*s,2.82,2.2,1.09,0x176a7b,'crate',deckY)
    b.solid(2.49*s,15.17*s,1.73,2.54,1.99,0xb97b44,'cargo',deckY)
    b.solid(16.68*s,-5.79*s,2.47,3.21,1.19,0x59909d,'cargo')
    b.solid(12.76*s,12.19*s,2.77,2.81,2.42,0x287589,'crate')
    b.solid(4.81*s,-4.29*s,2.57,1.44,1.19,0xd68e48,'crate')
    utilityBay(b,s)
    specimen(b,8.2*s,1.92*s,s)
    const facade=new Face(b,-7.14*s,0,11.99*s,s>0?Math.PI:0)
    facade.panel(0,1.28,.08,4.55,1.61,.14,slate)
    facade.label(0,1.4,.184,3.93,.73,s>0?'南舱   S':'北舱   N',pearl)
    facade.panel(0,.77,.179,3.21,.084,.061,light,true)
    for(const x of [-1.78,-12.35]){
      warning(b,[(x-2.07)*s,12.24*s],[(x+2.07)*s,12.24*s],10,pearl,deckY,.25)
      arrows(b,x*s,13.86*s,0,-s,1.29,0xbad8dd,deckY,2)
    }
    warning(b,[3.74*s,14.17*s],[3.74*s,18.66*s],11,light,deckY,.3)
    stripe(b,[-15.57*s,20.47*s],[3.48*s,20.47*s],.12,pearl,deckY)
    dash(b,[-15.57*s,20.17*s],[3.48*s,20.17*s],17,.095,0x425965,deckY)
    stripe(b,[s*14.39,-20.83],[s*14.39,20.83],.121,0x91bdc1)
    dash(b,[s*14.07,-20.83],[s*14.07,20.83],28,.071,0x8eaeb1)
    stripe(b,[s*3.26,-3.07],[s*3.26,3.07],.095,pearl)
    dash(b,[s*21.47,-21.16],[s*21.47,21.16],22,.16,0x82cabb)
    arrows(b,s*18.46,s*12.36,0,-s,1.69,0x8fcac5)
    const ringX=s*17.36,ringZ=-s*.61
    disc(b,ringX,ringZ,0,2.32,ink)
    disc(b,ringX,ringZ,.02,2.14,trim)
    disc(b,ringX,ringZ,.04,1.98,slate)
    for(let i=-3;i<=3;i++){
      paint(b,ringX+i*.45,ringZ,.19,Math.sqrt(3.59-i*i*.2025)*1.76,ink,.06)
    }
  }
}

export function nightAbyss():Arena{
  const b=new Builder({
    id:'abyss',name:'深蓝观测站',en:'BLUE TRENCH',
    desc:'鲸鲨游过穹顶，两座错位高台夹着双排标本舱。',
    tip:'在标本舱后避开对面高台，再从外圈切入。',
    size:[46,44],
    palette:{
      sky:0x74e7df,horizon:0x094865,fog:0x08647a,sun:0xe2fffa,ambient:0xadeff1,ground:0x658796,
      accent:light,light:[-13,42,13],bounce:0x5399ad,power:2.21,fill:2.28,
    },
    vista:[[13.44,7.76,19.48],[-.88,3.58,-3.34],57],
    a:[[0,18.06],[-5.42,19.03],[-12.91,17.53],[11.33,18.52],[18.38,11.26],[-19.64,11.36]],
    b:[[0,-18.06],[5.42,-19.03],[12.91,-17.53],[-11.33,-18.52],[-18.38,-11.26],[19.64,-11.36]],
    sites:[[0,0],[-17.52,.68],[17.52,-.68]],
    pickups:[[-11.33,-8.42],[10.97,8.18],[-7.39,16.82],[7.39,-16.82],[-19.54,2.36],[19.54,-2.36]],
    pads:[[17.75,-9.33,14.4],[-17.75,9.33,14.4]],
    gates:[[[-18.95,-17.9],[18.95,17.9]]],
  })
  garden(b)
  shark(b)
  bathyscaphe(b,32.16,8.86,4.11,-1.34)
  bathyscaphe(b,-32.3,6.98,-14,1.13)
  windows(b)
  decks(b)
  return b.done()
}
