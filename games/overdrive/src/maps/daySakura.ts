import { type Builder, type V, random } from './schema'
import { Frame, PI, TAU, cable, frames, stripe, birds } from './dayKit'

const red=0xb9413b, crimson=0x843038, ink=0x303247, plum=0x5a3544, jade=0x36535c, gold=0xeab061, bone=0xffe7ce, cyan=0x95f7e8, leaf=0x607454
const rose=[0xec88ae,0xf4a6be,0xffbdc7,0xf09aaa,0xffced5,0xcf6898,0xe28aaa]

/** Curving hip roof with deep shadow under its raised corners. */
function roof(f:Frame,w:number,d:number,h:number,tiles=8){
  const hw=w/2,hd=d/2,r=Math.max(.07,hw-hd),c=0x323b52
  const q=(v:number,s:number):V=>[v*hw,Math.pow(Math.abs(v),3)*h*.23,s*hd]
  for(const s of [-1,1]){
    for(let j=0;j<tiles;j++){
      const a=j/tiles*2-1,k=(j+1)/tiles*2-1
      const x=q(a,s),z=q(k,s),u:V=[r*a,h,0],e:V=[r*k,h,0]
      f.quad(x,z,e,u,j%2?c:0x3e4659)
      f.line(x,z,.115,c,5)
      f.line([x[0],x[1]-.13,x[2]],[z[0],z[1]-.13,z[2]],.065,gold,5)
      if(tiles>4)f.line(x,u,.049,j%2?0x4c5363:0x263449,5)
    }
    f.tri([s*hw,h*.23,hd],[s*hw,h*.23,-hd],[s*r,h,0],0x28384c)
    f.line([s*hw,h*.23,hd],[s*hw,h*.23,-hd],.105,c)
    for(const k of [-1,1]){
      f.line([s*(hw+.14),h*.23+.06,k*(hd+.1)],[s*r,h+.07,0],.098,ink)
      f.orb(s*(hw+.13),h*.23+.084,k*(hd+.1),.31,.3,.31,gold)
    }
  }
  f.line([-r-.25,h,0],[r+.25,h,0],.149,ink)
  f.box(0,-.11,0,w*.83,.24,d*.81,plum)
  f.box(0,-.31,0,w*.79,.19,d*.77,red)
}

/** Paper lantern with two dark collars, a tassel and thin bamboo ribs. */
function lantern(f:Frame,s:number,c:number,tassel=true) {
  f.cyl(0,.2*s,0,.28*s,.44*s,.4*s,c,9,true)
  f.cyl(0,-.2*s,0,.44*s,.28*s,.4*s,c,9,true)
  for(const j of [-1,1])f.cyl(0,j*.44*s,0,.3*s,.3*s,.126*s,plum,9)
  f.cyl(0,0,0,.45*s,.45*s,.046*s,gold,9)
  if(tassel){
    f.cyl(0,-.68*s,0,.048*s,.099*s,.38*s,red,5)
    f.cyl(0,-.53*s,0,.086*s,.086*s,.067*s,gold,6)
  }
}

function tree(f:Frame,h:number,rnd:()=>number,pink=true){
  const trunk=0x67424a
  const t=f.at(0,0,0,rnd()*TAU), bend=h*(rnd()-.5)*.23
  t.line([0,-.56,0],[bend,h*.31,0],h*.061,trunk,7)
  t.line([bend,h*.31,0],[-bend*.41,h*.58,.22],h*.043,plum,6)
  for(let j=0;j<6;j++){
    const a=j*TAU/6+rnd()*.41,r=h*(.25+rnd()*.13)
    const u=Math.cos(a),v=Math.sin(a),y=h*(.55+rnd()*.31)
    const m:V=[u*r*.6,y*.79,v*r*.62],n:V=[r*u,y,r*v]
    t.line([bend*.43,h*(.32+rnd()*.17),.1],m,h*.032,trunk)
    t.line(m,n,h*.019,trunk,5)
    t.line(m,[n[0]+v*h*.13,y*.91,n[2]-u*h*.14],h*.014,plum,5)
    const x=t.at(...n)
    const shade=(k:number)=>pink?rose[k]:[0x688855,0x648260,0x7e9b52,0x779665,0x9aac70,0x3e6c58,0x96a161][k]
    x.orb(0,-h*.041,0,h*.47,h*.277,h*.457,shade(5))
    x.orb(0,h*.024,0,h*.449,h*.282,h*.459,shade(j%4),1)
    for(let k=0;k<3;k++){
      const a1=a+2.17*k
      x.orb(Math.cos(a1)*h*.153,h*(.055+rnd()*.075),Math.sin(a1)*h*.142,h*(.197+rnd()*.115),h*.166,h*.254,shade(1+Math.floor(rnd()*4)))
    }
  }
  t.orb(0,h*.84,0,h*.54,h*.338,h*.56,pink?rose[3]:leaf,1)
  t.orb(0,h*.95,0,h*.47,h*.23,h*.47,pink?rose[4]:0x98a66e)
}
function torii(f:Frame,sign:string){
  // The red square columns are supplied by gameplay collision blocks.
  for(const j of [-1,1]){
    const x=4.55*j
    f.box(x,.41,0,1.14,.82,1.14,ink)
    f.box(x,.89,0,1.13,.13,1.13,gold)
    f.box(x,4.95,0,1.15,.23,1.16,plum)
    f.box(x,5.22,0,1.39,.38,1.28,crimson)
    f.box(x,5.43,0,1.61,.18,1.42,gold)
    for(const t of [-1,1]){
      f.box(x,2.5,.537*t,.065,2.81,.04,0xe0855f)
      f.box(x,1.39,.545*t,.32,.76,.048,plum)
      f.box(x,1.42,.58*t,.09,.53,.041,cyan,0,true)
      f.box(x,3.83,.61*t,.73,.39,.12,plum)
      f.cyl(x,3.83,.72*t,.111,.111,.33,gold,8)
    }
  }
  f.box(0,4.03,0,12.62,.42,.63,red)
  f.box(0,4.29,0,12.66,.069,.66,gold)
  f.box(0,5.57,0,10.63,.43,1.36,red)
  f.box(0,5.89,0,10.67,.36,1.55,ink)
  f.box(0,6.09,0,10.74,.074,1.57,0x697084)
  for(const i of [-1,1]){
    f.box(i*6.21,5.74,0,1.98,.44,1.36,red,i*.17)
    f.box(i*6.21,6.06,0,2.01,.35,1.55,ink,i*.17)
    f.box(i*6.21,6.26,0,2.06,.074,1.57,0x697084,i*.17)
    f.box(i*7.15,6.22,0,.17,.39,1.59,gold,i*.17)
  }
  f.box(0,4.86,0,1.55,2.26,.71,plum)
  for(const t of [-1,1]){
    f.box(0,4.9,t*.444,1.51,2.1,.17,gold)
    f.box(0,4.9,t*.546,1.35,1.91,.09,ink)
    f.at(0,4.9,t*.604,t>0?0:PI).label(0,0,0,1.08,1.28,sign,bone)
  }
  const wire=cable(f,[-4.41,4.06,.42],[4.41,4.06,.42],.52,.087,0xd6ae76,14)
  for(let i=1;i<=9;i++){
    const p=f.at(...wire(i/10))
    if(i%2===1){
      p.box(-.02,-.164,0,.18,.32,.043,bone,-.15)
      p.box(.032,-.342,0,.17,.256,.04,bone,.52)
    }else{
      p.cyl(0,-.206,0,.062,.132,.4,0xdeab58,6)
      p.cyl(0,-.15,0,.14,.14,.053,red,6)
    }
  }
  for(const s of [-1,1]){
    f.line([s*5.72,4,0],[s*5.72,3.35,0],.045,ink)
    lantern(f.at(s*5.72,2.95,0),.92,0xffb274)
  }
}

function pagoda(f:Frame,levels:number){
  f.box(0,.44,0,13.56,1.7,12.3,0x83878b)
  f.box(0,1.42,0,13.96,.34,12.71,ink)
  for(let i=0;i<levels;i++){
    const w=11.5-i*1.24,d=w*.91,p=f.at(0,1.49+i*3.93,0)
    p.box(0,1.63,0,w,3.24,d,0xf4dcbf)
    p.box(0,1.71,0,w+.15,1.81,d+.13,0x44424c)
    p.box(0,.32,0,w+.51,.68,d+.49,red)
    for(const s of [-1,1]){
      const m=p.at(0,0,s*(d/2+.14))
      for(let k=0;k<=6;k++){
        const x=(k/6-.5)*w
        m.box(x,1.84,0,.21,3.11,.28,red)
        if(k<6)m.box(x+w/12,1.93,-s*.034,w/6-.24,1.42,.071,i%2?0xf3ba79:0xd87f54)
      }
      m.box(0,1.5,0,w,.103,.21,crimson)
      for(let j=0;j<=5;j++)p.box(s*(w/2+.12),1.84,(j/5-.5)*d,.28,3.11,.21,red)
      for(const k of [-1,1])p.box(s*(w/2+.14),2.91,k*d*.44,.69,.17,1.02,gold)
    }
    roof(p.at(0,3.5,0),w+4.33,d+4.04,1.73,i===levels-1?8:6)
  }
  const top=f.at(0,1.49+levels*3.93+1.13,0)
  top.cyl(0,1.98,0,.061,.237,4.81,ink,8)
  for(let j=0;j<7;j++)top.cyl(0,.37*j+.62,0,.87-j*.089,.88-j*.086,.17,gold,10)
  top.orb(0,3.5,0,.64,.98,.64,gold,1)
}
function city(b:Builder,rnd:()=>number) {
  b.box(0,-1.95,0,210,3.34,210,0x87978f)
  for(let i=0;i<50;i++){
    const a=i*TAU/50,r=55+rnd()*32
    const t=new Frame(b,Math.sin(a)*r,0,Math.cos(a)*r,a+PI),w=5+rnd()*9,d=7+rnd()*8,h=9+rnd()*22
    t.box(0,h*.5-1,0,w,h+2,d,i%4===0?0x677487:0x8794ac)
    t.box(0,h*.54,d*.5,w*.77,h*.82,.17,i%3?0x536b88:0x6885a6)
    t.box(0,h+.3,0,w-.84,.75,d-1.73,0x657790)
    for(let j=0;j<6;j++)t.box(0,h*(.19+.122*j),d*.5+.12,w*.8,.49,.14,j%3===1?0xc4bbd0:0x91a8bc)
    if(i%5===2){
      t.cyl(0,h+4.14,0,.07,.3,8.37,0x657991,6)
      t.orb(0,h+8.42,0,.46,.46,.46,red,0,true)
      t.box(-w*.31,h*.51,d*.51+.18,.34,h*.76,.086,cyan,0,true)
    }
  }
  // Distant elevated commuter line curves around the old garden.
  for(const s of [-1,1]){
    const p=new Frame(b,s*39,0,0,-s*(PI/2+.2))
    p.box(0,7.04,0,95,.57,4.21,0x566883)
    p.box(0,7.33,0,95,.19,4.24,0xe7cfba)
    for(let j=0;j<8;j++){
      p.box(-43.75+j*12.5,2.91,0,.92,8.25,2.91,0x8794a6)
      p.box(-43.75+j*12.5,6.26,0,3.21,1.15,3.86,0x66768b)
    }
    for(let j=0;j<3;j++){
      const train=p.at(-7.5+j*10.17,7.51,0)
      train.box(0,1.43,0,10,2.7,3.41,0xe6dfd4)
      train.box(0,.49,0,10.05,.31,3.45,red)
      train.box(0,1.65,0,9.43,1.13,3.51,0x41516b)
      for(let i=-2;i<=2;i++)train.box(i*1.84,1.65,0,.1,1.19,3.57,0xc3c4c7)
    }
  }
}

function wall(f:Frame,l:number){
  f.box(0,.54,0,l,1.67,.91,bone)
  f.box(0,.15,0,l,.47,1.03,0x777580)
  f.box(0,1.31,0,l,.14,1.05,plum)
  f.box(0,1.52,0,l+.13,.26,1.28,ink)
  f.box(0,1.69,0,l+.15,.1,.58,jade)
  const n=Math.ceil(l/4.2)
  for(let i=0;i<=n;i++){
    const x=l*(i/n-.5)
    f.box(x,.73,.47,.22,1.28,.09,crimson)
    f.box(x,1.59,0,.27,.118,1.38,0x677083)
    if(i%3===1){
      f.box(x,1.96,0,.29,.96,.31,ink)
      f.box(x,2.29,0,.56,.67,.58,0xffcb92,0,true)
      f.box(x,2.7,0,.81,.17,.83,ink)
      f.cyl(x,2.89,0,.045,.55,.31,ink,4)
    }
  }
}

/** Low parapets and surviving tea-house eaves. All posts sit inside raised collision. */
function teaSide(f:Frame,txt:string){
  f.box(0,-.12,0,7.64,.24,13.32,plum)
  for(let i=-6;i<=6;i++)f.box(0,.012,i*1.01,7.52,.021,.989,i%2?0xa36a55:0x915a48)
  for(const x of [-3.43,3.43]){
    f.box(x,.029,0,.084,.022,13.17,gold)
    f.box(x-.124,.029,0,.041,.022,13.17,plum)
  }
  const p=f.at(-2.85,1.075,.95)
  p.box(0,.88,0,.18,1.81,3.68,crimson)
  p.box(.12,.87,0,.095,1.44,3.18,bone)
  for(let j=-2;j<=2;j++)p.box(.22,.88,j*.58,.113,1.5,.071,plum)
  p.box(.23,.84,0,.09,.08,3.18,plum)
  p.box(0,1.8,0,1.62,.25,4.31,ink)
  const sign=p.at(.31,1.38,0,PI/2)
  sign.box(0,0,0,2.57,.58,.08,ink)
  sign.label(0,0,.051,1.58,.46,txt,gold)
}

export function dressSakura(b:Builder) {
  const rnd=random(91082)
  city(b,rnd)
  pagoda(new Frame(b,-8.18,0,-34.72,.28),5)
  pagoda(new Frame(b,11.31,0,35.43,PI+.15),3)
  for(const {f,l} of frames(b,.72))wall(f,l+1.49)
  for(const [x,z,h] of [[-20,-26.25,10.4],[4.59,-27.7,10.36],[17.33,-26.35,11.8],[-13,26.97,10.4],[-20.9,25.63,8.7],[.48,26.45,8.97],[21,26.3,10.1]]){
    tree(new Frame(b,x,0,z),h,rnd)
  }
  for(const s of [-1,1]){
    const a=s===1?0:PI
    torii(new Frame(b,0,0,7.18*s,a),s===1?'春':'岚')
    teaSide(new Frame(b,-16.85*s,2.2,1.95*s,a),s===1?'西 茶 亭':'东 茶 亭')
    for(const z of [-17.73,-6.51,5.68,17.46])tree(new Frame(b,26.51*s,0,z),7.8+rnd()*4.33,rnd,z!==-6.51)
    const tea=new Frame(b,26.23*s,0,-1.3*s,-PI/2*s)
    tea.box(0,2.62,-1.2,14.62,5.62,6,bone)
    tea.box(0,3.16,1.72,13.94,3.25,.39,plum)
    for(let j=-5;j<=5;j++)tea.box(j*1.18,3.16,1.99,1.04,3.07,.21,j%2?0xffbd7c:0xf2b080)
    for(let j=-1;j<=1;j++)tea.box(0,3.16+j*.75,2.132,13.98,.083,.18,plum)
    roof(tea.at(0,5.6,-1.2),17.59,8.75,2.58,8)
    for(let j=-2;j<=2;j++)lantern(tea.at(j*3.26,4.43,2.39),1.21,0xff855b)
    // A recessed planted wall. The branches are on top of tall, non-walkable cover.
    const planter=new Frame(b,-12.88*s,3.56,15.6*s,a)
    planter.box(0,.05,0,3.28,.11,3.03,leaf)
    tree(planter.at(0,0,0),5.58,rnd)
    for(let k=0;k<6;k++){
      const v=k*TAU/6
      planter.orb(1.19*Math.cos(v),.25,1.17*Math.sin(v),1.01,.77,.91,k%2?0x517c51:0x8dac5d)
    }
    // Capped walls, flank lighting, bamboo grille.
    for(const [x,z,w,d,h] of [[-7.6,-2.92,4.75,2.1,2.95],[-10.76,-1.45,1.57,5.04,2.94],[9.52,10.68,2.32,6.15,3.3],[4.08,15.72,4.72,1.98,2.8],[21.44,7.17,2.7,2.64,2.75]]){
      const f=new Frame(b,x*s,0,z*s,a)
      f.box(0,.2,0,w+.06,.4,d+.06,0x907778)
      f.box(0,h-.21,0,w+.079,.18,d+.077,plum)
      f.box(0,h-.041,0,w+.34,.164,d+.34,jade)
      f.box(0,h+.062,0,w+.29,.064,d+.29,ink)
      for(const i of [-1,1])for(const j of [-1,1]){
        f.box(i*(w/2-.081),h/2,j*(d/2-.067),.192,h+.04,.186,red)
        f.box(i*(w/2-.081),h-.34,j*(d/2-.067),.208,.086,.208,gold)
      }
      const n=Math.ceil(Math.max(w,d)/.67)
      for(let j=1;j<n;j++){
        if(w>d)f.box(w*(j/n-.5),h+.074,0,.085,.092,d+.39,0x516170)
        else f.box(0,h+.074,d*(j/n-.5),w+.39,.092,.085,0x516170)
      }
    }
    for(const k of [-1,1]){
      const f=new Frame(b,9.52*s,0,10.68*s,k*PI/2)
      f.box(0,1.66,1.187,4.91,2.09,.057,plum)
      f.box(0,1.66,1.223,4.73,1.93,.038,0xcb785a)
      for(let j=-7;j<=7;j++)f.box(j*.317,1.66,1.285,.084,2.02,.13,0x724448)
      for(let j=-1;j<=1;j++)f.box(0,1.66+j*.75,1.366,4.94,.082,.093,plum)
    }
    for(let j=0;j<6;j++){
      const x=6.12+j*.65
      stripe(b,x*s,-1.7*s,.068,1.21,0xab8a77)
    }
    // Paved axis and inlaid borders.
    for(const x of [-2.76,2.76]){
      stripe(b,x,11.47*s,.112,22.84,ink)
      stripe(b,x+.142,11.47*s,.044,22.84,0xd9a165)
    }
    for(let j=0;j<9;j++){
      const z=(j+.5)*2.49*s
      for(const t of [-1,1])stripe(b,t*1.31,z,2.594,2.443,(j+t)%3?0xd0bbaa:0xb6a89f,0,-.001)
    }
    for(let i=0;i<67;i++){
      const x=(rnd()-.5)*44,z=s*(.5+rnd()*21.5)
      b.orb(x,.019,z,.049+rnd()*.096,.022,.093+rnd()*.11,rose[1+Math.floor(rnd()*4)])
    }
  }
  birds(b,rnd,[11,16,-42],10,0x6d5374)
}
