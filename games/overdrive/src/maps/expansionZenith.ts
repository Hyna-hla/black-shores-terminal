import {Builder,type Arena,type V,random} from './schema'
import {Frame,PI,TAU,railing,frames,boltPost,chevron,markingRing,stripe,vent} from './dayKit'

const basalt=0x383d62, carbon=0x212845, lilac=0xadb6cd, silver=0xd6dfeb, frost=0x83edff
const plum=0x625281, copper=0xcb7152, gold=0xffb052, blue=0x51669c, ember=0xff694e

// Paraboloid panels share a local basis with the feed mast. Its outline changes
// from a full dish over the entry to a narrow crescent on the eastern flank.
function antenna(f:Frame,r:number,tilt:number,tag:string){
 const h=r*1.33,c=Math.cos(tilt),s=Math.sin(tilt)
 const p=(t:number,a:number,offset=0):V=>{
   const x=t*Math.cos(a),y=t*Math.sin(a),z=.33*t*t+offset
   return [r*x,h+r*(y*c+z*s),r*(z*c-y*s)]
 }
 f.cyl(0,.19*r,0,.27*r,.42*r,.67*r,basalt,12)
 f.cyl(0,.44*r,0,.33*r,.33*r,.26*r,lilac,12)
 f.cyl(0,.59*r,0,.32*r,.33*r,.06*r,gold,12)
 f.cyl(0,.69*r,0,.21*r,.23*r,.16*r,blue,12)
 f.label(0,.435*r,.337*r,.35*r,.138*r,tag,carbon)
 for(const sign of [-1,1]){
   f.line([sign*.2*r,.67*r,.09*r],[sign*.28*r,h-.08*r,-.15*r],.064*r,basalt,6)
   f.line([sign*.2*r,.67*r,-.19*r],[sign*.28*r,h-.08*r,-.15*r],.043*r,silver,6)
   f.line([sign*.28*r,h-.08*r,-.15*r],p(0,0,-.12),.085*r,copper,12)
 }
 const feed=p(0,0,.87)
 for(let i=0;i<20;i++){
   const a=TAU*i/20,d=TAU*(i+1)/20
   for(let j=0;j<3;j++){
     const inner=j/3,outer=(j+1)/3,col=[silver,0xc1cce1,0xe7e4db,0xb1c0db][(j+i)%4]
     f.tri(p(inner,a),p(outer,a),p(outer,d),col)
     if(j)f.tri(p(inner,a),p(outer,d),p(inner,d),col)
     f.line(p(outer,a,-.008),p(outer,d,-.008),j===2?.015*r:.006*r,j===2?carbon:blue,5)
     f.line(p(inner,a,-.006),p(outer,a,-.006),.007*r,blue,4)
   }
   f.line(p(.994,a,.015),p(.994,d,.015),.009*r,i%5===0?gold:frost,5,true)
   if(i%2===0)f.line(p(0,0,-.13),p(1,a,-.03),.012*r,basalt,5)
   if(i%5===0)f.line(p(.92,a),feed,.017*r,carbon,5)
 }
 f.line(p(0,0,.77),feed,.07*r,copper,10)
 f.orb(...feed,.14*r,.14*r,.14*r,gold,1,true)
 f.orb(...p(0,0,.017),.14*r,.14*r,.14*r,basalt,1)
 f.orb(...p(0,0,.059),.095*r,.095*r,.095*r,frost,1,true)
}

// Two roof halves follow the same meridians so the gap reads as an open shutter.
function observatory(f:Frame){
 f.cyl(0,1.83,0,6.71,7.47,6.8,basalt,20)
 f.cyl(0,3.9,0,6.99,6.99,1.54,blue,20)
 f.cyl(0,5.2,0,7.23,7.23,.47,lilac,20)
 f.cyl(0,5.55,0,6.86,6.86,.16,gold,20,true)
 for(let i=0;i<20;i++){
   const p=f.at(0,0,0,(i+.5)*TAU/20)
   p.box(0,3.88,6.87,1.87,1.03,.16,carbon)
   p.box(0,4.22,6.96,1.57,.19,.05,i%5?frost:gold,0,true)
 }
 const point=(u:number,v:number,sign:number):V=>[sign*(.84+5.82*Math.sin(v)),5.63+5.83*Math.cos(v)*Math.sin(u),5.83*Math.cos(v)*Math.cos(u)]
 for(const side of [-1,1]){
   for(let j=0;j<5;j++){
     const a=j*PI/10,d=(j+1)*PI/10
     for(let k=0;k<14;k++){
       const u=k*PI/14,v=(k+1)*PI/14
       const col=k%5===0?lilac:silver
       f.tri(point(u,a,side),point(v,a,side),point(u,d,side),col)
       if(j<4)f.tri(point(v,a,side),point(v,d,side),point(u,d,side),col)
       if(j===0)f.line(point(u,a,side),point(v,a,side),.14,blue)
     }
   }
 }
 f.line([0,5.28,0],[0,9.41,6.64],.76,basalt,10)
 f.line([0,8.55,5.23],[0,9.17,6.24],.79,gold,10)
 f.line([0,9.4,6.62],[0,9.48,6.76],.59,0x65e5e8,10,true)
}

function highlands(b:Builder){
 const rnd=random(7039)
 b.box(0,-6.3,0,204,.5,204,0x54436b)
 for(let i=0;i<28;i++){
   const a=TAU*i/28,r=52+rnd()*38
   const x=Math.cos(a)*r,z=Math.sin(a)*r,h=8+rnd()*15
   b.cyl(x,h*.5-7,z,3+rnd()*4,12+rnd()*13,h,[0x56517b,0x655277,0x78566e][i%3],6)
   b.cyl(x,0,z,7,13,11,0x4f496d,7)
 }
 // Evening sky, a thin crescent and an original seven-star navigation figure.
 const moon=new Frame(b,18,22,-62,-.26)
 for(let i=0;i<26;i++){
   const a=(i/26-.5)*PI,d=((i+1)/26-.5)*PI
   const tip=(t:number,k:number):V=>[4.54*k*Math.cos(t),4.54*Math.sin(t),0]
   moon.quad(tip(a,.44),tip(a,1),tip(d,1),tip(d,.44),0xffedc6,true)
 }
 for(let i=0;i<150;i++){
   const a=rnd()*TAU,y=15+rnd()*44,r=60+rnd()*29,w=.05+rnd()*.15
   b.orb(Math.cos(a)*r,y,Math.sin(a)*r,w,w,w,i%5?0xfff6de:frost,0,true)
 }
 const stars:V[]=[[-23,18,-45],[-20,20,-45],[-15,19,-45],[-12,21,-45],[-9,20,-45],[-5,21,-45],[-3,24,-45]]
 for(const [i,p] of stars.entries()){
   if(i)b.line(stars[i-1],p,.018,0xd5c9e3,4,true)
   b.orb(...p,.33,.33,.33,0xfff6cd,1,true)
 }
 antenna(new Frame(b,-5.6,-.47,-32,.55),10.1,.61,'Z / 09')
 antenna(new Frame(b,34,-.4,1,-1.86),7.4,.74,'Z / 21')
 antenna(new Frame(b,-29,-.4,14,1.88),6.8,.43,'Z / 03')
 antenna(new Frame(b,-8,-.4,40,2.39),8.1,.76,'Z / 12')
 observatory(new Frame(b,13,-.82,-31,-.66))
 observatory(new Frame(b,18,-.44,34,-2.33))
 for(const {f,l} of frames(b,.31)){
   f.box(0,-2.74,0,l+.7,5.47,.68,basalt)
   railing(f,l,carbon,lilac,3.28,.89)
   for(let j=-2;j<=2;j++){
     const p=f.at(j*l*.19,0,0)
     p.box(0,.53,0,.54,1.13,.54,blue)
     p.box(0,.87,0,.57,.14,.57,frost,0,true)
     if(Math.abs(j)===2)boltPost(p.at(0,1.1,0),2,ember)
   }
 }
 // Angled solar panels stand just outside the western and eastern rails.
 for(const s of [-1,1])for(let i=0;i<4;i++){
   const f=new Frame(b,s*24.9,0,-15+i*9.5,-s*PI/2)
   f.cyl(0,.28,0,.17,.31,3.5,carbon)
   f.box(0,1.93,0,7.42,.24,4.44,carbon)
   for(let j=-2;j<=2;j++)for(const q of [-1,1]){
     f.box(j*1.46,2.09,q*1.064,1.4,.09,2,blue)
     f.box(j*1.46,2.145,q*1.064,1.42,.028,.045,lilac)
   }
   f.box(0,1.89,2.24,6.34,.065,.06,gold,0,true)
 }
}

export function zenith():Arena {
 const b=new Builder({
   id:'zenith',name:'暮星天台',en:'DUSK ARRAY',
   desc:'高原观测站进入暮光。天线阵列之下，斜角传送门连通两条盲侧通道。',
   tip:'从外圈传送到对角，绕到观测塔背面后再压回中路。',
   size:[42,44],vista:[[-8.3,6.33,16],[2,6.2,-11],63],
   palette:{sky:0x272858,horizon:0xff9f85,fog:0xb48ca6,sun:0xffba88,ambient:0xd7d7ff,ground:0x697093,accent:0xffba58,light:[-38,23,-21],bounce:0xc3a9ce,power:2.53,fill:2.13},
   a:[[0,18.1],[-7.9,19.5],[8.2,19],[-15.5,19.1],[16.7,18.8],[-18.7,8.92],[18.7,9.52],[-1.65,10.3]],
   b:[[0,-18.1],[7.9,-19.5],[-8.2,-19],[15.5,-19.1],[-16.7,-18.8],[18.7,-8.92],[-18.7,-9.52],[1.65,-10.3]],
   sites:[[0,0],[-12,-2],[12,2]],
   pickups:[[-8.39,9.44],[12,-1.64],[8.39,-9.44],[-12,1.64],[18.57,0],[-18.57,0]],
   gates:[[[-17.55,14.03],[17.55,-14.03]]]
 })
 highlands(b)
 for(const s of [-1,1]){
   const front=s>0?copper:blue,side=s>0?gold:frost
   b.solid(s*12,s*2,8.6,12.2,2.35,basalt,'metal')
   for(const t of [-1,1])b.ramp(s*12,s*2+t*8.66,4.4,5.12,2.35,t>0?'-z':'+z',blue)
   b.solid(s*15.37,s*4.8,1.82,4.3,2.32,front,'panel',2.35)
   b.solid(s*9.11,-s*2.93,2.51,2.14,.98,lilac,'metal',2.35)
   b.solid(s*9.17,s*6.49,2.42,2.11,1.09,front,'crate',2.35)
   const f=new Frame(b,s*12,0,s*2,-s*PI/2)
   f.box(0,1.31,4.34,11.78,1.56,.12,front)
   f.label(0,1.3,4.42,3.15,.95,s>0?'E / 02':'W / 01',silver)
   for(const q of [-1,1])vent(f.at(q*3.89,1.22,4.46),3.16,.91,basalt,5)
   f.box(0,2.21,4.36,11.94,.054,.08,side,0,true)
   markingRing(b,12*s,s*2,2.69,.072,side,2.35,32,.76)
   // Offset equipment bays interrupt both diagonals while leaving a narrow
   // centre lane, with an elbow to escape the centre via either flank.
   b.solid(s*3.58,s*5.83,4.19,2.41,3.05,lilac,'panel')
   b.solid(s*5.42,s*3.9,1.84,1.57,2.29,front,'panel')
   b.solid(-s*4.66,s*2.71,2.52,2.19,1.07,plum,'metal')
   b.solid(-s*5.12,s*8.3,2.31,4.47,2.53,front,'panel')
   const cabinet=new Frame(b,-s*3.935,0,s*8.3,s*PI/2)
   cabinet.box(0,1.4,0,4.21,1.48,.045,carbon)
   const dots:V[]=[[-1.84,1.12,.054],[-1.36,1.74,.054],[-.49,1.41,.054],[.07,1.88,.054],[.83,1.36,.054],[1.34,1.42,.054],[1.77,1.07,.054]]
   for(const [i,dot] of dots.entries()){
     cabinet.orb(...dot,.125,.125,.125,side,1,true)
     if(i)cabinet.line(dots[i-1],dot,.013,silver,4,true)
   }
   cabinet.box(0,.37,0,4.38,.11,.052,side,0,true)
   const face=new Frame(b,-s*5.12,0,s*10.565,s>0?0:PI)
   face.label(0,1.77,.035,1.56,.69,s>0?'03':'09',silver)
   vent(face.at(0,.88,.05),1.91,.56,basalt,4)
   face.box(0,2.28,.035,2.11,.06,.04,side,0,true)
   b.solid(s*4.9,s*10.9,3.05,2.19,1.08,basalt,'crate')
   b.solid(s*6.63,s*15.83,5.72,2.28,2.46,plum,'metal')
   b.solid(-s*4.1,s*15.86,3.00,2.36,1.05,lilac,'metal')
   b.solid(s*15.91,s*13.75,3.48,2.65,2.3,blue,'panel')
   b.solid(-s*12.29,s*14.21,3.81,2.53,2.95,front,'panel')
   b.solid(-s*19.61,s*4.64,2.29,2.44,1.08,lilac,'crate')
   b.solid(s*19.46,s*4.4,2.82,2.8,2.22,plum,'panel')
   const bay=new Frame(b,s*3.58,0,s*7.09,s>0?0:PI)
   bay.box(0,1.63,0,3.94,2.06,.1,carbon)
   bay.label(0,1.98,.075,3.36,.79,'ZENITH',silver)
   bay.label(0,1.18,.076,2.82,.35,'OBSERVATORY',side)
   bay.box(0,2.78,0,3.68,.061,.18,side,0,true)
   const relay=new Frame(b,-17.55*s,0,14.03*s,s>0?0:PI)
   for(let j=0;j<3;j++)chevron(b,-17.55*s,s*(10.12+j*.83),s>0?PI:0,1.35,frost)
   for(let j=0;j<5;j++)relay.box(-1.61,.018,j*.79-1.62,.1,.012,.58,frost,0,true)
   stripe(b,s*.96,s*12.7,.067,17.59,gold)
   for(let i=0;i<9;i++)stripe(b,s*.84,s*(5.67+1.81*i),.35,.065,silver)
   for(const sign of [-1,1])chevron(b,12*s,s*2+sign*5.34,sign>0?0:PI,1.56,side,2.35)
 }
 for(const r of [2.73,3.3])markingRing(b,0,0,r,.073,r<3?gold:lilac,0,56,r<3?.82:.99)
 for(let i=0;i<40;i++){
   const t=i*TAU/40
   stripe(b,3.04*Math.sin(t),3.04*Math.cos(t),.067,i%5?.19:.36,i%5?silver:gold,t)
 }
 for(const j of [-1,1])for(const k of [-1,1]){
   stripe(b,5.4*j,.19*k,3.6,.085,k===j?lilac:gold)
 }
 return b.done()
}

