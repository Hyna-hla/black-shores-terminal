import { Builder, random, type Arena, type V } from './schema'
import { Face, arrows, cable, dash, fence, mast, paint, parking, pipe, q, stripe, tau, warning } from './nightKit'

const ink=0x182339, steel=0x465975, pale=0xa8bddd, pink=0xff568d, blue=0x61efff, amber=0xffb954
const marketY=3.65

function waterTank(b:Builder,x:number,y:number,z:number,r:number){
  for(const i of [-1,1])for(const j of [-1,1]){
    b.box(x+r*.57*i,y+.47,z+r*.57*j,.12,.94,.12,ink)
    b.line([x+r*.57*i,y+.06,z+r*.57*j],[x-r*.57*i,y+.85,z+r*.57*j],.045,steel)
  }
  const h=r*1.77
  b.cyl(x,y+.84+h*.5,z,r,r,h,0x7991a4,14)
  for(const t of [0,.22,.72,.97])b.cyl(x,y+.84+h*t,z,r*1.04,r*1.04,.092,steel,14)
  b.cyl(x,y+.84+h+.23,z,.15,r*1.12,.5,0x33405c,14)
  b.cyl(x,y+.84+h+.56,z,.16,.16,.18,ink)
  pipe(b,[x+r*.72,y+.11,z+r*.72],[x+r*.72,y+h+.9,z+r*.72],.076,0xabbccc)
}

function dispenser(b:Builder,x:number,z:number,ry:number,tint:number){
  b.solid(x,z,2.36,1.32,2.44,ink,'plain')
  const f=new Face(b,x,0,z+Math.cos(ry)*.66,ry)
  for(let i=0;i<2;i++){
    const u=i===0?-.58:.58,c=i===0?tint:0xe9efff
    f.panel(u,1.23,.022,1.12,2.36,.083,i===0?0x32455e:0xb04760)
    f.panel(u,1.67,.075,.95,1.16,.08,0x172837)
    f.panel(u,2.32,.094,.94,.085,.06,c,true)
    for(let r=0;r<3;r++)for(let j=0;j<5;j++){
      f.panel(u+(j-2)*.172,1.31+r*.34,.124,.12,.225,.035,[0x6fdeff,0xffddae,0xff7785,0x9ffbc0][(r+i+j)%4],true)
    }
    f.panel(u,.36,.083,.76,.31,.09,ink)
    f.panel(u,.56,.119,.76,.044,.06,c,true)
    f.panel(u+.29,.89,.084,.22,.26,.08,0x28334c)
    f.panel(u+.29,.91,.14,.13,.075,.04,blue,true)
  }
}

function lantern(b:Builder,x:number,y:number,z:number,size:number,c:number){
  b.orb(x,y,z,size,size*1.33,size,c,1,true)
  for(const s of [-1,1]){
    b.cyl(x,y+s*.609*size,z,.24*size,.24*size,.11*size,ink,8)
    b.cyl(x,y+s*.43*size,z,.378*size,.378*size,.034*size,0xaf384b,8)
  }
}

/** A roof sized, ceramic beckoning cat acts as the north-side landmark. */
function lucky(b:Builder,x:number,y:number,z:number){
  const ivory=0xffefd9,blush=0xff8c86,black=0x321f38
  const o=(a:number,h:number,d:number,w:number,v:number,l:number,c:number)=>b.orb(x+a,y+h,z+d,w,v,l,c,2)
  b.cyl(x,y+.08,z,3.68,3.94,.34,ink,28)
  b.cyl(x,y+.29,z,3.49,3.64,.13,pink,28,0,0,0,true)
  o(0,2.15,0,4.4,4.15,3.42,ivory)
  o(0,4.76,0,5.48,4.51,4.18,ivory)
  o(0,2.78,.17,4.41,.6,3.85,0xcc304e)
  for(const s of [-1,1]){
    o(s*1.41,.83,1.01,1.75,1.12,1.75,ivory)
    b.cyl(x+s*1.67,y+6.35,z+.12,.07,1.29,2.57,ivory,5,0,0,-.25*s)
    b.tri([x+s*.93,y+5.98,z+1.28],[x+s*1.94,y+7.32,z+.37],[x+s*2.52,y+5.73,z+1],blush)
    o(s*1.48,4.36,1.72,.83,.4,.22,blush)
    b.line([x+s*.49,y+4.98,z+2.13],[x+s*.99,y+5.35,z+1.98],.117,black)
    b.line([x+s*.99,y+5.35,z+1.98],[x+s*1.44,y+4.98,z+1.84],.117,black)
    for(let i=0;i<2;i++)
      b.line([x+s*1.58,y+4.18-i*.26,z+1.55],[x+s*2.62,y+4.23-i*.53,z+1.11],.053,black)
    b.line([x,y+4.49,z+2.135],[x+s*.32,y+4.2,z+2.15],.083,black)
    b.line([x+s*.32,y+4.2,z+2.15],[x+s*.62,y+4.38,z+2.078],.087,black)
  }
  o(0,4.61,2.08,.42,.28,.28,0xa93b4b)
  o(0,2.54,2,.93,.97,.72,amber)
  o(.02,2.32,2.36,.18,.2,.1,black)
  o(2.51,2.87,.49,1.54,3.88,1.64,ivory)
  o(2.73,4.18,1.38,1.71,1.85,1.55,ivory)
  o(2.76,4.2,2.11,.82,.75,.18,blush)
  for(let k=-1;k<=1;k++)o(2.74+k*.412,4.71-.12*Math.abs(k),2.05,.23,.26,.15,blush)
  o(-1.54,1.96,1.02,1.87,2.16,1.55,ivory)
  b.ring(x,y+3.97,z-1.87,5.22,.156,pink,0,0,0,true)
  b.ring(x,y+3.97,z-1.87,5.67,.052,0xffb77f,0,0,0,true)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    b.line([x+Math.cos(a)*6,y+3.97+Math.sin(a)*6,z-1.87],
      [x+Math.cos(a)*6.54,y+3.97+Math.sin(a)*6.54,z-1.87],.102,pink,6,true)
  }
}

function skyline(b:Builder){
  const rng=random(702883)
  const neon=[0x69deff,0xf572bc,0xffc16f,0x9787ff,0x64a5ff]
  for(let j=0;j<49;j++){
    const a=tau*((j+.2*rng())/49),s=Math.sin(a),c=Math.cos(a)
    const r=(31+(j%2)*17+rng()*10)/Math.max(Math.abs(s),Math.abs(c))
    const x=s*r,z=c*r,w=5+8*rng(),d=5+5*rng(),h=7+27*rng()
    const tint=neon[j%neon.length],body=[0x223454,0x2b3759,0x2f3561,0x212848][j%4]
    b.box(x,h/2-7.5,z,w,h+15,d,body)
    b.box(x,h+.6,z,w*.72,1.18,d*.79,0x35476a)
    if(j%3===1)mast(b,x,h+1.18,z,3+rng()*5,ink)
    const alongX=Math.abs(x)>Math.abs(z)
    const f=alongX?new Face(b,x-Math.sign(x)*w*.5,0,z,-Math.sign(x)*q):
      new Face(b,x,0,z-Math.sign(z)*d*.5,z>0?Math.PI:0)
    const faceW=alongX?d:w, floors=Math.min(11,Math.ceil(h/2))
    for(let k=0;k<floors;k++){
      const y=h-1.2-k*2.1
      if(j%4===0)f.panel(0,y,.04,faceW*.82,.47,.11,k%3===0?tint:0x48597c,k%3===0)
      else for(let t=-1;t<=1;t++){
        if(rng()<.35) continue
        f.panel(t*faceW*.282,y,.032,faceW*.21,.52,.092,rng()<.3?tint:0x485f90,rng()<.55)
      }
    }
    if(j%3!==1){
      f.panel(-faceW*.443,h*.51,.085,.102,h*.97,.165,tint,true)
      f.panel(0,h-.19,.085,faceW*.96,.13,.165,tint,true)
    }
  }
  // A lattice antenna breaks the western skyline above the elevated lane.
  const tx=-31,tz=-26
  for(const i of [-1,1])for(const j of [-1,1]){
    b.line([tx+3.66*i,-2,tz+3.66*j],[tx+.24*i,31,tz+.24*j],.19,0xb2475c)
    for(let k=0;k<9;k++){
      const d=3.66-.38*k
      b.line([tx+d*i,-2+k*3.62,tz+d*j],[tx-(d-.38)*i,1.62+k*3.62,tz+(d-.38)*j],.073,k%2?pink:steel,5,k%2===1)
    }
  }
  for(const y of [12,19,27]){
    b.cyl(tx,y,tz,2.8,2.1,.89,ink,10)
    b.cyl(tx,y+.5,tz,2.87,2.87,.12,pink,10,0,0,0,true)
  }
  mast(b,tx,30,tz,7,pale)
}

function facades(b:Builder){
  const shops=[
    {x:0,z:-25.1,rot:0,w:17,h:6.95,body:0x483157,tint:pink,title:'招财夜市',sub:'LUCKY  /  24 H'},
    {x:-15,z:-25.4,rot:0,w:11.7,h:9.7,body:0x2a4160,tint:blue,title:'清凉冰室',sub:'ICE & SODA'},
    {x:14.6,z:-25.7,rot:0,w:10.4,h:12.2,body:0x2d3255,tint:amber,title:'云舟旅馆',sub:'YUNZHOU'},
    {x:-12.9,z:25.6,rot:Math.PI,w:13.2,h:13.8,body:0x334360,tint:0xae8dff,title:'电子街',sub:'ELECTRIC'},
    {x:3,z:25.4,rot:Math.PI,w:15.7,h:7.55,body:0x244564,tint:0x69ffda,title:'晚风便利店',sub:'LATE MART'},
    {x:-24.3,z:9.9,rot:q,w:13.6,h:11.3,body:0x293552,tint:amber,title:'深夜放映',sub:'CINEMA'},
    {x:24.6,z:-10.5,rot:-q,w:16,h:13.4,body:0x243c5c,tint:pink,title:'爱心电玩',sub:'PULSE'},
    {x:24.7,z:13.9,rot:-q,w:11.8,h:7.8,body:0x3a385d,tint:blue,title:'麦田唱片',sub:'VINYL'},
  ]
  for(let i=0;i<shops.length;i++){
    const {x,z,rot,w,h,body,tint,title,sub}=shops[i]
    const f=new Face(b,x+Math.sin(rot)*3.12,0,z+Math.cos(rot)*3.12,rot)
    f.panel(0,h*.5-3,-3.12,w,h+6,6.24,body)
    f.panel(0,h-.11,-3.12,w+.24,.26,6.58,ink)
    f.panel(0,h-.29,.145,w,.082,.13,tint,true)
    f.panel(0,1.78,.046,w-.34,3.39,.13,ink)
    const n=Math.floor(w/1.7)
    for(let k=0;k<n;k++){
      const cx=(k-(n-1)/2)*(w-.5)/n
      f.panel(cx,1.8,.129,(w-.8)/n-.106,2.98,.123,k%3===0?0x585477:0x30506a)
      f.panel(cx,2.53,.203,(w-.8)/n-.11,.075,.05,tint,true)
      f.panel(cx,.72,.203,(w-.8)/n-.11,.076,.05,0x142332)
      if(h>8.5){
        f.panel(cx,7.48,.026,(w-.8)/n-.18,1.82,.13,0x182945)
        f.panel(cx,7.86,.111,(w-.8)/n-.24,.193,.082,k%2===1?tint:0x586586,k%2===1)
      }
    }
    f.panel(0,3.63,.32,w+.1,.23,.83,0x4e576a)
    f.display(-w*.145,4.97,.116,w*.59,1.98,tint,0x1c253f,title)
    f.label(w*.302,4.86,.21,w*.243,.75,sub,0xfff3dc)
    if(h>9.4)f.vent(w*.28,9.03,.06,w*.32,.72)
    if(i%2===1)waterTank(b,x,h+.06,z,1.39+i*.05)
    if(i===0)lucky(b,x,h+.04,z+.55)
    if(i===6||i===3){
      const ox=-w*.31
      f.panel(ox,h-2.65,.59,2.26,6.18,.81,0x16263b)
      for(let k=0;k<3;k++)f.display(ox,h-.78-1.85*k,1.04,1.76,1.59,tint,0x4b2e56,title[k])
    }
  }
}

function ramen(b:Builder){
  const x=-8.9,z=-1.9
  b.solid(x,z,5.8,6,4.55,0x773b4d,'plain')
  const f=new Face(b,x,0,1.1)
  f.panel(0,1.36,.039,5.35,2.55,.118,ink)
  for(let i=0;i<5;i++){
    const px=-2.04+i*1.02
    f.panel(px,1.34,.112,.92,2.26,.064,0x73534e)
    for(let j=0;j<3;j++)f.panel(px,.98+j*.48,.16,.78,.386,.056,i%2?0xffb967:0xffd28c,true)
  }
  for(const s of [-1,1])f.panel(s*2.76,2.11,.081,.22,4.26,.21,ink)
  f.panel(0,2.58,.27,5.97,.23,.73,0x2f2637)
  f.panel(0,2.69,.54,6.06,.057,.18,amber,true)
  f.display(0,3.51,.121,5.13,1.23,amber,0x7a2537,'七号拉面')
  f.panel(0,4.47,.04,6.09,.21,.41,ink)
  for(let k=0;k<7;k++){
    const px=(k-3)*.758
    f.panel(px,2.232,.44,.68,.5,.043,k%2===0?0xb33843:0xe9d7b7)
    if(k===0||k===6)lantern(b,x+px,1.79,1.57,.424,0xff8155)
  }
  const e=new Face(b,-6,0,z,q)
  e.panel(0,2.38,.067,5.67,3.62,.14,0x2b2438)
  e.arc(0,2.41,.17,1.48,.065,pink,true)
  e.panel(0,2.2,.23,2.16,.096,.093,amber,true)
  for(const s of [-1,1]){
    e.bar([s*1.04,2.2,.244],[s*.44,1.44,.244],.064,amber,true)
    e.bar([s*.51,2.47,.244],[s*.29,2.91,.244],.049,0xfffbd5,true)
    e.bar([s*.29,2.91,.244],[s*.45,3.34,.244],.049,0xfffbd5,true)
  }
  e.panel(0,1.44,.23,.92,.094,.078,amber,true)
  const w=new Face(b,-11.8,0,z,-q)
  w.vent(0,1.65,.045,3.64,1.28,7)
  w.label(0,3.25,.08,4.26,.68,'RAMEN   07',0xffc582)
  b.box(x,4.59,z,6.03,.15,6.14,ink)
  waterTank(b,x-1.07,4.68,z-.26,1.34)
  mast(b,-6.5,4.67,-4.1,3.8,steel)
  b.box(x+1.56,5.14,z+.38,1.63,.91,2.26,0x6b7992)
  new Face(b,x+1.56,4.7,z+1.51).vent(0,.4,.063,1.25,.54,4,steel)
}

function arcade(b:Builder){
  const x=7.85,z=.46
  b.solid(x,z,4.3,4.96,3.57,0x313962,'plain')
  for(const i of [-1,1]){
    const f=new Face(b,x,0,z+i*2.48,i>0?0:Math.PI)
    f.hatch(0,0,.017,2.64,2.39,0x425779,blue)
    f.display(0,2.973,.11,3.79,.66,blue,0x203045,'街机 · 电玩')
  }
  const f=new Face(b,5.7,0,z,-q)
  f.panel(0,1.77,.08,4.67,3.19,.17,0x112744)
  f.display(0,2.53,.24,3.95,1.01,0xd29cff,0x282352,'COMBO !')
  for(let k=0;k<8;k++) {
    const h=.26+.89*(.5+.5*Math.sin(k*1.67))
    f.panel((k-3.5)*.48,.51+h*.5,.18,.29,h,.076,k%3===0?blue:pink,true)
  }
  const e=new Face(b,10,0,z,q)
  e.vent(0,1.38,.03,3.86,1.63,8)
  e.label(0,2.8,.09,3.56,.49,'ARCADE',blue)
  b.box(x,3.619,z,4.59,.12,5.16,ink)
  b.box(x,3.711,z,4.43,.074,5.11,blue,0,0,0,true)
  // Oversized joystick, visible from the flanking route.
  b.cyl(x,3.9,z,1.41,1.59,.32,ink,12)
  b.cyl(x,4.1,z,1.17,1.37,.13,0x947aff,12,0,0,0,true)
  b.line([x,4.09,z],[x+.56,5.53,z-.25],.183,pale)
  b.orb(x+.58,5.61,z-.25,1.39,1.39,1.39,pink,2,true)
  b.orb(x+.39,5.98,z+.21,.37,.37,.35,0xffebde,1,true)
}

export function nightMarket():Arena{
  const b=new Builder({
    id:'neon',name:'霓虹天街',en:'NIGHT MARKET',
    desc:'高架步道横跨夜市，店铺之间藏着近身战路线。',
    tip:'从两侧斜坡上天桥，留意拉面店旁的弹跳板。',
    size:[40,42],
    palette:{
      sky:0x101536,horizon:0x70488a,fog:0x505297,sun:0xffd5ec,ambient:0xccdbff,
      ground:0x485572,accent:0x5ff6ff,light:[-24,34,14],bounce:0x7b739f,power:1.72,fill:1.92,
    },
    vista:[[13.3,7.96,15.78],[-2.85,3.25,-4.6],59],
    a:[[0,17.65],[-6.5,17.4],[6.7,17.6],[-14.2,17.7],[15.4,17.8],[9,11]],
    b:[[0,-17.75],[-7.6,-17.5],[7.6,-17.4],[-15.3,-18.5],[15.3,-17.5],[-8.8,-10.8]],
    sites:[[0,.2],[-17.25,1.1],[16.5,-.3]],
    pickups:[[-10.25,6.8],[0,-6.4],[10.35,-5],[15.8,5.3],[-17.85,-4.92],[6,-15.7]],
    pads:[[-11.9,-9.6,14.8],[10.4,5.7,14.8]],
  })
  skyline(b)
  facades(b)
  // Both escalator banks connect to a single suspended walk under which guns can fire.
  for(const s of [-1,1]){
    const w=s<0?5.6:7,x=s*(20-w*.5),edge=s*19.92,glow=s<0?pink:blue
    b.solid(x,0,w,16,marketY,0x435371,'metal')
    for(const t of [-1,1]){
      b.ramp(x,t*11.26,w,6.52,marketY,t<0?'+z':'-z',0x61738a)
      fence(b,[edge,marketY,t*8],[edge,0,t*14.52],ink,glow,2.4)
      fence(b,[edge,0,t*14.52],[edge,0,t*20.93],ink,glow,3.3)
      for(const k of [-1,1]){
        const lineX=x+k*(w*.5-.23)
        b.line([lineX,.057,t*14.46],[lineX,marketY+.045,t*8],.052,glow,5,true)
      }
      arrows(b,x,t*15.83,0,-t,1.48,0x97a7bb,0,2)
      fence(b,[s*19.95,0,t*20.94],[0,0,t*20.94],ink,t<0?pink:blue,3.9)
    }
    fence(b,[edge,marketY,-8],[edge,marketY,8],ink,glow,2.9)
    for(const d of [-1,1])stripe(b,[x+d*(w*.5-.22),-7.99],[x+d*(w*.5-.22),7.99],.097,glow,marketY,true)
    for(const z of [6.51,-4.91])warning(b,[x-w*.43,z],[x+w*.43,z],11,0x9eafcb,marketY)
    const innerX=x-s*w*.5
    for(const z of [-3.65,.38,4.63]){
      const f=new Face(b,innerX,0,z,-s*q)
      f.vent(0,1.68,.027,2.8,1.53,7,0x556988)
      f.panel(0,2.97,.05,3.41,.08,.086,glow,true)
    }
  }
  b.solid(-.7,-6.4,27.4,2.76,.47,0x374460,'metal',3.18)
  for(const s of [-1,1]){
    const z=-6.4+s*1.389
    b.box(-.7,3.42,z,27.4,.28,.057,ink)
    b.box(-.7,3.57,z+s*.05,27.4,.061,.036,pink,0,0,0,true)
    b.box(-.7,3.27,z+s*.05,27.4,.051,.032,blue,0,0,0,true)
    stripe(b,[-14.4,-6.4+1.26*s],[13,-6.4+1.26*s],.074,pale,marketY)
    dash(b,[-14.2,-6.4+.94*s],[12.8,-6.4+.94*s],20,.112,0xc1c5df,marketY)
  }
  for(let k=0;k<9;k++)b.box(-12.5+k*2.9,3.145,-6.4,1.27,.051,.17,0xb5edff,0,0,0,true)
  ramen(b)
  arcade(b)
  b.solid(-8.8,11.87,3.45,2.04,1.16,0x67748b,'crate')
  b.solid(4.72,10.28,3.56,3.37,2.22,0x427593,'cargo')
  b.solid(-3.62,6.96,3.11,1.23,1.18,0x80647a,'crate')
  b.solid(8.2,-11.2,4.22,2.58,1.18,0x54728f,'cargo')
  b.solid(-4.13,-11.91,3.87,2.68,2.27,0x96576b,'cargo')
  b.solid(3.79,-9.25,2.34,1.64,1.27,0x877386,'crate')
  dispenser(b,11.2,14.7,Math.PI,blue)
  dispenser(b,-11.6,-15.89,0,pink)
  // Bright boxes on the bridge exits frame the long sightline without closing it.
  b.solid(14.07,3.84,1.75,1.88,1.21,0x53678d,'crate',marketY)
  b.solid(-15.52,-3.49,1.66,1.95,1.15,0x906577,'crate',marketY)
  for(const s of [-1,1]){
    stripe(b,[s*2.1,-19.9],[s*2.1,19.9],.087,0xb1b0c1)
    dash(b,[s*1.82,-19.9],[s*1.82,19.9],22,.089,0x8595b3)
    dash(b,[-13.4,s*4.95],[12.6,s*4.95],25,.085,0x7c95b0)
    for(let i=-3;i<=3;i++)paint(b,i*.527,s*13.86,.305,1.84,0x8797b0)
    parking(b,s*9.42,s*8.2,5.03,7.95,0x8e96b1)
    arrows(b,0,s*10.57,0,-s,1.78,0xa7a7c0,.004,2)
  }
  // Wet asphalt picks up short streaks of each nearby sign.
  const rng=random(885)
  for(const [x,z,c] of [[-8,2,0x936677],[6,3.25,0x466f97],[-4,-19.9,0x6a517b],[4,13.5,0x475f84],[-12,-15,0x895e7f]]){
    for(let i=0;i<21;i++)paint(b,x+(rng()-.5)*4.1,z+rng()*3.94,.08+rng()*.58,.046+rng()*.19,c,.017+i*.00011)
  }
  for(let j=0;j<2;j++){
    const a:V=j===0?[-6.41,6.62,-3.86]:[-17.73,9.4,7.76]
    const d:V=j===0?[9.43,6.61,-1.66]:[-6.92,6.44,.67]
    b.line([a[0],j===0?4.6:marketY,a[2]],a,.059,steel)
    b.line([d[0],j===0?3.67:4.6,d[2]],d,.06,steel)
    const sample=cable(b,a,d,1.15,.036,ink,12)
    for(let i=1;i<12;i++){
      const [x,y,z]=sample(i/12)
      lantern(b,x,y-.29,z,.438,i%3?0xff6d6a:0xffcc73)
    }
  }
  cable(b,[-23,12.4,16],[-19.8,11.37,-4.2],2.14,.055,ink)
  cable(b,[23.6,11.1,-16.6],[21.4,8.7,16.8],1.7,.044,ink)
  return b.done()
}
