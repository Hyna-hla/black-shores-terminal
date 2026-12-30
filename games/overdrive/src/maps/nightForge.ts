import { Builder, random, type Arena, type V } from './schema'
import { Face, arrows, braces, cable, dash, disc, fence, mast, paint, parking, pipe, q, stripe, tau, warning } from './nightKit'

const ink=0x151c25,dark=0x252c35,metal=0x536273,edge=0x9aabb2,hot=0xff6a32,amber=0xffbf52,lava=0xff3b1f,smoke=0x343d48,warningC=0xf2cf45
const deckY=2.46

function furnace(b:Builder,x:number,z:number,scale:number){
  const f=new Face(b,x,0,z,0)
  b.solid(x,z,6.72*scale,6.72*scale,5.4*scale,dark,'metal')
  b.box(x,5.53*scale,z,7.14*scale,.23*scale,7.14*scale,edge)
  b.cyl(x,5.74*scale,z,2.75*scale,2.96*scale,.44*scale,metal,16)
  b.cyl(x,5.94*scale,z,2.58*scale,2.58*scale,.12*scale,hot,16,0,0,0,true)
  b.cyl(x,6.08*scale,z,1.99*scale,2.31*scale,.34*scale,lava,16)
  b.cyl(x,6.31*scale,z,1.67*scale,1.67*scale,.06*scale,hot,16,0,0,0,true)
  for(let i=0;i<8;i++){
    const a=tau*i/8
    b.box(x+Math.sin(a)*2.51*scale,6.35*scale,z+Math.cos(a)*2.51*scale,.28*scale,.42*scale,.73*scale,metal,a)
  }
  b.cyl(x,9.32*scale,z,2.14*scale,2.37*scale,7.17*scale,smoke,12)
  for(let i=0;i<5;i++){
    const a=i*tau/5
    b.line([x+Math.sin(a)*2.2*scale,7.08*scale,z+Math.cos(a)*2.2*scale],
      [x+Math.sin(a)*2.2*scale,15.99*scale,z+Math.cos(a)*2.2*scale],.092*scale,edge)
  }
  for(const y of [7.22,8.91,10.58,12.29,14.01,15.78]){
    b.cyl(x,y,z,2.26*scale,2.26*scale,.115*scale,edge,12)
  }
  b.cyl(x,16.12*scale,z,1.74*scale,1.97*scale,.58*scale,dark,12)
  b.cyl(x,16.44*scale,z,1.18*scale,.78*scale,.53*scale,smoke,12)
  for(let i=0;i<4;i++){
    b.cyl(x+(i-1.5)*.63*scale,16.77*scale,z,.21*scale,.21*scale,1.14*scale,hot,10)
    b.orb(x+(i-1.5)*.63*scale,17.38*scale,z,.33*scale,.33*scale,.33*scale,hot,1,true)
  }
  const rng=random(7231+Math.round(x*10))
  for(let i=0;i<12;i++){
    const a=rng()*tau,r=1.4+rng()*3.3
    b.orb(x+Math.sin(a)*r*scale,18.9*scale+rng()*8,z+Math.cos(a)*r*scale,.43+rng()*.62,.43+rng()*.62,.43+rng()*.62,smoke,1,true)
  }
}

function lavaFall(b:Builder,x:number,z:number,h:number,w:number){
  b.box(x,h*.48,z,w,h,.62,lava)
  for(let i=0;i<14;i++){
    const px=x+(i/13-.5)*w
    b.line([px,.13,z-.34],[px+(i%3-.9)*.27,h,z-.34],.085+(i%4)*.028,hot,5,true)
    for(let k=0;k<2;k++){
      const y=.32+k*h*.37
      b.orb(px+(k-.5)*.12,y,z-.67,.15,.38,.13,hot,1,true)
    }
  }
  b.box(x,h+.11,z,w+.22,.18,.98,amber)
}

function quarry(b:Builder){
  const rnd=random(9446)
  const rock=[0x463a3b,0x5e4240,0x744844,0x3a3337,0x8a4f42]
  for(let i=0;i<31;i++){
    const a=tau*(i+.2*rnd())/31,dx=Math.sin(a),dz=Math.cos(a),r=(26+rnd()*8)/Math.max(Math.abs(dx),Math.abs(dz))
    const x=dx*r,z=dz*r,h=4+rnd()*16,w=3.4+rnd()*5.8,d=3.2+rnd()*5.2
    b.orb(x,h*.36-1,z,w,h,d,rock[i%rock.length],1)
    if(i%3===0)b.line([x-w*.3,0,z+d*.3],[x+w*.39,h*.84,z-d*.32],.13,0xa15a49)
    if(i%4===1)b.box(x,h*.87,z,w*.88,.25,d*.88,hot,0,0,0,true)
  }
  for(let i=0;i<8;i++){
    const x=-25+i*7.1,z=-27+(i%3)*2.7,h=11+rnd()*8
    b.box(x,h*.5,z,4.8,h,3.8,0x463b3a)
    for(let j=0;j<3;j++)b.box(x+(j-1)*1.31,h*.6,z-1.96,.17,h*.55,.13,hot,0,0,0,true)
  }
}

function excavator(b:Builder,x:number,z:number,s:number,rot:number){
  const f=new Face(b,x,0,z,rot)
  b.box(x,2.1*s,z,4.1*s,4.2*s,3.45*s,metal)
  b.box(x,4.2*s,z,3.49*s,.28*s,3.02*s,edge)
  for(const side of [-1,1]){
    f.panel(side*1.47*s,2.44*s,.1,1.17*s,1.32*s,.11*s,hot,true)
    f.panel(side*1.47*s,2.7*s,.17,.8*s,.73*s,.08*s,0x272d34)
  }
  b.cyl(x,4.47*s,z,1.74*s,1.92*s,.46*s,smoke,12)
  b.cyl(x,4.74*s,z,1.18*s,1.3*s,.67*s,hot,12)
  b.line(f.p(0,4.86*s,-1.35*s),f.p(0,8.57*s,-1.35*s),.29*s,metal)
  b.line(f.p(1.06*s,4.91*s,-1.15*s),f.p(3.42*s,7.99*s,-1.15*s),.29*s,edge)
  b.line(f.p(-1.06*s,4.91*s,-1.15*s),f.p(-.53*s,7.3*s,-1.15*s),.2*s,edge)
  b.box(...f.p(0,8.55*s,-1.26*s),3.77*s,.42*s,1.54*s,metal,rot)
  b.box(...f.p(0,8.72*s,-1.26*s),3.54*s,.11*s,1.31*s,warningC,rot,0,0,true)
  b.box(...f.p(0,8.84*s,-1.26*s),2.66*s,.16*s,1.47*s,hot,rot)
  for(let i=-2;i<=2;i++)b.box(...f.p(i*.47*s,8.98*s,-1.26*s),.19*s,.27*s,.8*s,edge,rot)
  for(const side of [-1,1]){
    b.cyl(...f.p(side*1.62*s,-.42*s,1.02*s),.7*s,.76*s,.49*s,dark,10,rot,q)
    b.cyl(...f.p(side*1.62*s,-.39*s,1.29*s),.62*s,.62*s,.06*s,hot,10,0,0,0,true)
    b.cyl(...f.p(side*1.62*s,-.42*s,-1.31*s),.7*s,.76*s,.49*s,dark,10,rot,q)
    b.cyl(...f.p(side*1.62*s,-.39*s,-1.58*s),.62*s,.62*s,.06*s,hot,10,0,0,0,true)
  }
}

function smelter(b:Builder){
  for(const x of [-11.2,11.2]){
    b.solid(x,-12.2,6.54,7.28,5.24,metal,'metal')
    b.box(x,5.39,-12.2,6.84,.22,7.58,edge)
    b.cyl(x,5.62,-12.2,2.67,2.77,.46,dark,14)
    b.cyl(x,5.88,-12.2,2.36,2.36,.13,hot,14,0,0,0,true)
    b.cyl(x,6.03,-12.2,1.51,1.82,.33,lava,14)
    b.cyl(x,6.24,-12.2,1.24,1.24,.06,hot,14,0,0,0,true)
    b.box(x,8.7,-12.2,5.8,.34,5.67,dark)
    for(const z of [-14.27,-10.13]){
      b.box(x,10.11,z,2.11,2.74,.25,hot)
      for(let i=0;i<4;i++)b.box(x+(i-1.5)*.46,10.11,z-.14,.16,2.35,.058,amber,0,0,0,true)
    }
    b.cyl(x,10.89,-12.2,2.03,2.35,7.34,smoke,12)
    for(let y=11.2;y<18;y+=1.42)b.cyl(x,y,-12.2,2.13,2.13,.11,edge,12)
    b.cyl(x,18.32,-12.2,1.34,1.7,.58,dark,12)
  }
  for(const x of [-11.2,11.2])for(const side of [-1,1]){
    pipe(b,[x+side*2.68,6.13,-12.21],[x+side*2.68,13.12,-12.21],.17,hot,edge,true)
    pipe(b,[x+side*2.68,13.12,-12.21],[x+side*4.35,13.12,-12.21],.17,hot,edge,true)
    pipe(b,[x+side*4.35,13.12,-12.21],[x+side*4.35,18.12,-12.21],.17,hot,edge,true)
  }
}

function ventTower(b:Builder,x:number,z:number,rotate:number){
  const f=new Face(b,x,0,z,rotate)
  b.solid(x,z,4.72,4.72,3.87,0x424c57,'panel')
  b.box(x,3.98,z,4.98,.22,4.98,edge)
  b.box(x,4.1,z,3.88,.17,3.88,warningC,rotate,0,0,true)
  for(const side of [-1,1]){
    f.panel(side*1.57,1.66,.07,1.29,1.78,.095,ink)
    f.panel(side*1.57,2.01,.15,1.08,.48,.05,hot,true)
    f.panel(side*1.57,1.28,.15,1.08,.13,.05,edge)
  }
  for(const side of [-1,1]){
    b.cyl(...f.p(side*1.57,4.74,.04),.71,.79,.88,metal,10,rotate,q)
    b.cyl(...f.p(side*1.57,5.29,.04),.52,.52,.07,hot,10,0,0,0,true)
  }
  b.cyl(x,6.12,z,1.39,1.72,3.88,smoke,12)
  for(let y=6.43;y<9.95;y+=.77)b.cyl(x,y,z,1.52,1.52,.10,edge,12)
  b.cyl(x,10.2,z,1.01,1.3,.43,dark,12)
  b.cyl(x,10.53,z,.76,.76,.18,hot,12,0,0,0,true)
  for(let y=10.75;y<14;y+=.7){
    b.cyl(x,y,z,.31,.31,.12,edge,8)
    b.orb(x,y+.17,z,.34,.34,.34,hot,1,true)
  }
}

function conveyor(b:Builder){
  const y=5.78
  b.box(0,y,5.18,42.7,.63,3.42,metal)
  b.box(0,y+.36,5.18,42.94,.12,3.67,edge)
  for(let i=-18;i<19;i+=1.35){
    b.cyl(i,y+.62,5.18,.18,.18,3.45,smoke,10,0,0,q)
    b.box(i,y+.81,5.18,1.1,.09,3.67,warningC,0,0,0,true)
  }
  b.box(0,8.04,5.18,42.88,.26,3.69,dark)
  for(const side of [-1,1]){
    fence(b,[-21.13,y+1.34,5.18+side*1.91],[21.13,y+1.34,5.18+side*1.91],ink,hot,3.4,.83)
  }
  for(const i of [-1,1])for(const x of [-17.8,-8.9,0,8.9,17.8]){
    const z=5.18+i*3.04
    b.box(x,8.39,z,1.36,.12,.89,hot,0,0,0,true)
  }
}

function gantries(b:Builder){
  for(const side of [-1,1]){
    const x=side*16.75
    b.box(x,7.8,5.18,3.65,.61,3.75,edge)
    b.box(x,8.75,5.18,3.31,1.37,3.44,metal)
    b.box(x,9.54,5.18,2.85,.18,3.01,warningC)
    for(const s of [-1,1]){
      b.box(x+s*1.39,12.14,5.18,.21,6.87,3.2,metal)
      b.box(x+s*1.51,12.14,5.18,.1,6.55,2.94,hot,0,0,0,true)
    }
    b.box(x,15.42,5.18,5.29,.43,3.27,metal)
    b.box(x,15.72,5.18,5.54,.09,3.47,warningC,0,0,0,true)
    for(const s of [-1,1]){
      pipe(b,[x+s*2.27,8.95,5.18],[x+s*5.92,14.64,5.18],.21,edge,metal)
      pipe(b,[x+s*5.92,14.64,5.18],[x+s*5.92,18.2,5.18],.18,hot,metal)
    }
    const f=new Face(b,x,0,3.24,side>0?0:Math.PI)
    f.label(0,9.82,.07,3.02,.57,side>0?'MOLTEN  /  C':'炉芯  /  C',warningC)
    f.panel(0,8.99,.07,3.43,.092,.062,hot,true)
  }
  for(const side of [-1,1]){
    b.box(side*7.08,4.52,10.21,3.12,.19,3.76,edge)
    b.box(side*7.08,4.9,10.21,2.82,.56,3.41,metal)
    for(const s of [-1,1]){
      b.box(side*7.08,7.47,10.21+s*1.47,.2,5.2,.18,hot,0,0,0,true)
      b.box(side*8.31,7.48,10.21+s*1.47,2.26,.21,.15,edge)
    }
    b.box(side*7.08,10.24,10.21,3.11,.28,3.73,warningC)
    b.box(side*7.08,10.47,10.21,3.24,.11,3.88,hot,0,0,0,true)
  }
}

function bridge(b:Builder){
  b.solid(0,0,11.2,15.15,deckY,metal,'metal')
  for(const side of [-1,1]){
    b.ramp(0,side*10.5,4.82,5.85,deckY,side>0?'-z':'+z',edge)
    b.ramp(side*8.715,0,6.23,4.83,deckY,side>0?'-x':'+x',edge)
    for(const t of [-1,1]){
      b.solid(4.62*side,t*3.99,2.55,2.14,1.2,0x676f77,'crate',deckY)
      b.solid(7.51*side,t*1.2,2.12,1.64,1.16,0xc8793d,'crate')
      b.solid(3.11*side,t*10.95,2.81,3.11,2.38,0x515a63,'cargo')
      b.solid(18.06*side,t*3.12,2.39,2.61,1.19,0x695d55,'crate')
      stripe(b,[4.45*side,t*4.82],[4.45*side,t*17.82],.14,warningC,deckY)
      dash(b,[4.12*side,t*4.85],[4.12*side,t*17.82],9,.093,edge,deckY)
    }
    warning(b,[-2.53*side,side*6.57],[2.53*side,side*6.57],12,hot,deckY,.31)
    arrows(b,0,side*9.67,0,-side,1.63,warningC,deckY,3)
    parking(b,side*8.99,side*12.4,4.55,4.1,edge,deckY)
    for(const t of [-1,1]){
      fence(b,[side*2.48,deckY,t*7.57],[side*5.59,deckY,t*7.57],dark,hot,3.6,1.05)
      fence(b,[side*5.59,deckY,t*7.57],[side*5.59,deckY,t*18.42],dark,hot,3.6,1.05)
    }
  }
  for(const side of [-1,1]){
    b.solid(side*7.66,0,3.06,15.1,1.02,dark,'metal')
    b.box(side*7.66,1.21,0,3.34,.28,15.36,warningC)
    for(let k=-2;k<=2;k++)b.box(side*7.66,1.43,k*2.68,2.84,.10,1.73,hot,0,0,0,true)
  }
  disc(b,0,0,deckY+.01,3.47,ink,34)
  disc(b,0,0,deckY+.029,3.27,metal,34)
  b.text(0,deckY+.1,0,3.93,2.72,'CORE',warningC,0,-q)
  for(let i=0;i<24;i++){
    const a=tau*i/24
    stripe(b,[Math.sin(a)*2.87,Math.cos(a)*2.87],[Math.sin(a)*3.31,Math.cos(a)*3.31],.13,i%3===0?hot:edge,deckY+.075)
  }
}

function vaults(b:Builder){
  for(const side of [-1,1]){
    const x=side*20.85,z=side*10.8
    b.solid(x,z,5.3,4.9,5.12,metal,'panel')
    const f=new Face(b,x,0,z,side>0?Math.PI:0)
    f.panel(0,2.42,.12,4.64,3.82,.14,ink)
    f.hatch(0,.03,.24,3.27,3.59,edge,hot)
    f.label(0,4.57,.3,3.52,.64,side>0?'FURNACE  EAST':'熔芯  WEST',amber)
    f.panel(0,5.13,.1,4.92,.15,.19,warningC,true)
    for(const t of [-1,1]){
      pipe(b,[x+t*1.72,1.1,z-side*2.47],[x+t*1.72,5.45,z-side*2.47],.17,hot,edge)
    }
    b.box(x,6.32,z,5.67,.34,5.27,edge)
    b.cyl(x,6.54,z,1.95,2.21,2.31,smoke,12)
    b.cyl(x,7.69,z,1.79,1.79,.16,hot,12,0,0,0,true)
    b.cyl(x,7.82,z,1.44,1.67,.27,lava,12)
  }
}

function furnaceDetails(b:Builder){
  const rng=random(18342)
  for(let i=0;i<150;i++){
    const side=i%2?1:-1,x=side*(3.8+rng()*18.2),z=-18.9+rng()*37.8
    if(Math.abs(x)<7.5&&Math.abs(z)<8)continue
    const w=.08+rng()*.26,d=.06+rng()*.2,c=i%5===0?hot:i%3===0?warningC:edge
    paint(b,x,z,w,d,c,.013+i*.00007)
    if(i%7===0)b.orb(x+(rng()-.5)*.42,.2+rng()*1.4,z+(rng()-.5)*.42,.08,.08,.08,c,0,true)
  }
  for(const x of [-21.2,-14.2,-7.2,0,7.2,14.2,21.2])for(const z of [-18.4,-12.2,-5.4,0,5.4,12.2,18.4]){
    b.box(x,.08,z,.11,.047,.11,hot,0,0,0,true)
    b.box(x+.31,.08,z,.072,.043,.072,warningC,0,0,0,true)
  }
  for(const x of [-19,-12,-5,5,12,19])for(const z of [-19,19]){
    b.cyl(x,.43,z,.21,.21,.11,edge,10)
    b.cyl(x,.5,z,.11,.11,.041,hot,10,0,0,0,true)
  }
}

export function nightForge():Arena{
  const b=new Builder({
    id:'forge',name:'熔芯工厂',en:'CORE FORGE',
    desc:'熔岩瀑布切开炼厂，中央桥下藏着两层反打路线。',
    tip:'桥上抢高点，桥下沿炉管穿插再打侧翼。',
    size:[48,42],
    palette:{
      sky:0x1e2126,horizon:0x583d39,fog:0x4a3c3e,sun:0xffb273,ambient:0xffd5b0,ground:0x55575d,
      accent:hot,light:[-22,36,17],bounce:0x71565a,power:2.61,fill:1.46,
    },
    vista:[[12.5,9.38,18.26],[1.88,4.18,-5.27],58],
    a:[[0,17.27],[-5.61,18.32],[6.28,17.54],[-18.54,14.17],[16.1,7.5],[0,12.6]],
    b:[[0,-17.27],[5.61,-18.32],[-6.28,-17.54],[18.54,-14.17],[-16.1,-7.5],[0,-12.6]],
    sites:[[0,0],[-13.15,3.3],[13.15,-3.3]],
    pickups:[[-11.39,-6.37],[12.44,8.32],[-7.49,15.54],[7.37,-16.42],[-20.07,4.2],[20.07,-4.2]],
    pads:[[18.2,-10.1,14.8],[-18.2,10.1,14.8]],
    gates:[[[-19.93,-17.23],[19.93,17.23]]],
  })
  quarry(b)
  furnace(b,-15.2,13.4,.78)
  furnace(b,15.4,12.5,.66)
  smelter(b)
  ventTower(b,-15.7,-.43,0)
  ventTower(b,15.6,-.43,Math.PI)
  excavator(b,-17.63,-11.62,.78,.18)
  excavator(b,18.54,-11.42,.62,-.18)
  conveyor(b)
  gantries(b)
  bridge(b)
  vaults(b)
  lavaFall(b,-22.43,-.06,13.76,2.82)
  lavaFall(b,22.43,-.06,10.34,2.64)
  furnaceDetails(b)
  for(const s of [-1,1]){
    b.solid(s*23.27,0,1.31,40.1,1.61,dark,'metal')
    b.box(s*23.55,.9,0,.42,1.73,41,warningC,0,0,0,true)
    b.solid(0,s*20.37,45.7,1.31,1.61,dark,'metal')
    b.box(0,.9,s*20.58,45.7,1.73,.42,warningC,0,0,0,true)
    b.line([s*22.74,5.11,-19.74],[s*22.74,5.11,19.74],.15,edge)
    b.line([-22.74,5.11,s*19.86],[22.74,5.11,s*19.86],.15,edge)
    for(let k=-2;k<=2;k++){
      const x=k*9.17,z=s*19.27
      b.box(x,.92,z,2.08,1.78,1.12,metal)
      b.box(x,1.89,z,1.57,.11,.81,hot,0,0,0,true)
      b.cyl(x,3.27,z,.091,.15,2.48,edge,7)
      b.orb(x,4.56,z,.26,.26,.26,hot,1,true)
    }
  }
  return b.done()
}

