import {Builder,type Arena,random,type V} from './schema'
import {Frame,PI,TAU,ink,snow,railing,frames,boltPost,chevron,markingRing,stripe,birds,hazard,vent,cable} from './dayKit'
import {zenith} from './expansionZenith'

export function expansionMaps():Arena[]{return [spillway(),zenith()]}

const teal=0x117c83, sea=0x249fb4, leaf=0x327960, vermilion=0xf6663c
const amber=0xffb436, steel=0x496e81, shell=0xc7d8cf, concrete=0xa2b7b3

// The red blade tips and banded towers stay legible through the reservoir haze.
function turbine(f:Frame,h:number,turn:number){
 const radius=h*.44
 f.cyl(0,h*.5,0,.18,.57,h,snow)
 f.cyl(0,h*.14,0,.48,.56,h*.26,teal)
 f.cyl(0,h*.28,0,.48,.49,.38,vermilion)
 f.box(0,h,-.42,1.1,1.16,2.75,snow)
 f.box(0,h-.15,-1.29,1.13,.65,1.19,teal)
 f.orb(0,h,1.09,1.43,1.43,1.83,snow,1)
 f.orb(0,h,1.87,.56,.56,.51,vermilion,1)
 for(let i=0;i<3;i++){
   const a=turn+i*TAU/3,c=Math.cos(a),s=Math.sin(a)
   const p=(r:number,d:number):V=>[radius*(r*c-d*s),h+radius*(r*s+d*c),1.3]
   f.line(p(.02,0),p(.21,0),radius*.017,shell)
   f.quad(p(.13,-.025),p(.19,.069),p(.85,.036),p(.85,.009),snow)
   f.quad(p(.85,.009),p(.85,.036),p(1,.024),p(1,.015),vermilion)
   f.line(p(.18,-.02),p(.85,.009),.036,0xafcec9)
 }
}

function reservoir(b:Builder){
 const rnd=random(96461)
 b.box(0,-3.48,0,210,.43,210,sea)
 for(let i=0;i<125;i++){
   const a=rnd()*TAU,r=25+rnd()*32
   b.box(r*Math.sin(a),-3.256,r*Math.cos(a),.6+rnd()*5,.012,.05+rnd()*.19,i%3?0x83d5db:0x3cbbbf,.19)
 }
 for(let i=0;i<18;i++){
   const angle=TAU*i/18,r=64+rnd()*20
   const f=new Frame(b,r*Math.cos(angle),-5,r*Math.sin(angle),PI*1.5-angle)
   const h=10+rnd()*18
   f.orb(0,0,0,38+rnd()*21,h*2,33,i%3?0x627e75:0x4a8985,1)
   for(let j=0;j<8;j++){
     const z=9+rnd()*3,x=rnd()*20-10,y=h*Math.sqrt(1-(x*x)/400-z*z/272)
     f.cyl(x,y+1,z,.0,1.1+rnd(),4+rnd()*4,j%2?leaf:0x3f705b,5)
   }
 }
 // Recessed water sheets and castellated piers beyond the north rail.
 const dam=new Frame(b,0,-3.4,-32)
 dam.box(0,4,-3,78,9.3,5.7,concrete)
 dam.box(0,8.8,-2,78.2,.5,7.1,ink)
 dam.box(0,9.18,-2,78.5,.28,7.2,shell)
 for(let j=-3;j<=3;j++){
   const f=dam.at(j*9.4,0,0)
   for(const s of [-1,1]){
     f.box(s*4.22,3.9,.43,1.04,9,3.1,concrete)
     f.line([s*4.22,.1,3.8],[s*4.22,7.87,1.3],.65,shell,4)
     f.box(s*4.22,8.28,1.55,1.05,.42,1.03,vermilion)
   }
   f.box(0,7.42,.15,7.73,2.19,.67,steel)
   for(let q=-3;q<=3;q++)f.box(q,7.33,.5,.18,2.08,.29,ink)
   f.box(0,6.19,.5,7.9,.35,.41,amber)
   f.box(0,3.08,.23,7.41,6.1,.46,sea)
   for(let q=0;q<12;q++){
     const x=-3.41+q*.617
     const h=4.4+rnd()*1.86
     f.box(x,h/2,.54,.62,h,.42,[0x72d9df,0xa5ebed,0x69cedd,0xe5ffff][q%4])
     f.line([x,5.92,.75],[x,.1,1.49],.12,0xcef7ef,5)
     f.orb(x,.45+.28*rnd(),1.44+rnd(),1.32,1.5+rnd(),1.83,0xdffaf3)
   }
   f.box(0,9.84,-.33,4.76,1.22,3.18,teal)
   f.box(0,10.53,-.33,5.01,.21,3.38,shell)
   f.label(0,9.85,1.29,2.28,.76,'W • 0'+(j+4),snow)
   boltPost(f.at(1.74,10.6,.82),.53,vermilion)
 }
 railing(dam.at(0,9.32,1.36),76,steel,amber)
 for(const [x,z,h,turn,yaw] of [[-12,-37,24,.38,.18],[18,-49,20,.88,-.28],[-35,-55,19,.11,.15],[-51,-12,23,.62,.98],[38,11,21,.46,-1.19],[21,42,20,.27,2.8],[-22,47,25,.64,3.23]]){
   const f=new Frame(b,x,-3.33,z,yaw)
   f.cyl(0,1.2,0,1.86,2.53,2.65,concrete,10)
   turbine(f.at(0,2.4,0),h,turn)
 }
 birds(b,rnd,[11,10,-32],8)
 birds(b,rnd,[-19,14,32],6)
}

function pumps(f:Frame,label:string){
 f.box(0,1.75,-3.5,14.2,6.5,6.88,shell)
 f.box(0,4.65,-3.28,14.66,.61,7.6,teal)
 f.box(0,5.05,-3.28,14.87,.23,7.77,snow)
 f.box(-2,6.37,-3.4,8.7,2.5,5.4,steel)
 f.box(-2,6.47,-.67,8.44,1.78,.12,0x1b4864)
 for(let i=-2;i<=2;i++)f.box(i*1.67-2,6.4,-.55,.115,1.97,.29,shell)
 f.box(-2,7.69,-3.4,9.35,.32,5.95,snow)
 f.box(-2,7.94,-3.4,9.35,.21,5.95,vermilion)
 f.box(0,2,.08,13.93,3.43,.26,ink)
 for(const s of [-1,1]){
   vent(f.at(4.39*s,2,.25),4.43,3.15,0x428084,9)
   f.cyl(s*2.25,2.1,.41,.19,.19,4.25,amber)
   f.box(s*3.69,4.43,.56,3.45,.11,.23,0xe2ffff,0,true)
 }
 f.label(0,2.38,.32,2.91,1.83,label,snow)
 f.label(0,1.08,.32,3.37,.42,'TURBINE',0x72e3d7)
 boltPost(f.at(-5.31,8.1,-1.37),2.07,vermilion)
 railing(f.at(0,5.16,.4),13.91,steel,amber)
}

function spillway():Arena {
 const b=new Builder({
   id:'spillway',name:'风汐水坝',en:'WIND DAM',
   desc:'风轮越过泄洪闸，两侧泵站的检修台夹住中央引水道。',
   tip:'在中央黄板上朝侧面弹跳，越过台沿抢占泵站。',
   size:[46,40],vista:[[10,7.1,17],[-5,4,-10],60],
   palette:{sky:0x449bd3,horizon:0xd5faf3,fog:0xb9e4e1,sun:0xffebc6,ambient:0xd6f4ff,ground:0x9fb8b8,accent:0xffbe4b,light:[-29,39,26],bounce:0xbadec9},
   a:[[0,16.8],[-6.6,17],[6.6,17],[-14.2,16.3],[14.2,16.3],[-20.6,9.6],[20.6,9.6],[2.4,9.5]],
   b:[[0,-16.8],[6.6,-17],[-6.6,-17],[14.2,-16.3],[-14.2,-16.3],[20.6,-9.6],[-20.6,-9.6],[-2.4,-9.5]],
   sites:[[0,0],[-14,0],[14,0]],
   pickups:[[-20.8,0],[13.8,3.75],[20.8,0],[-13.8,-3.75],[-8.1,11.1],[8.1,-11.1]],
   pads:[[-7,.4,14.6],[7,-.4,14.6]]
 })
 reservoir(b)
 for(const {f,l} of frames(b,.28)){
   f.box(0,-1.93,0,l+.63,3.84,.54,steel)
   f.box(0,-.24,0,l+.64,.2,.61,amber)
   railing(f.at(0,0,0),l,ink,teal,3.25,.98)
   for(const s of [-1,1]){
     const p=f.at(s*(l/2-1.2),0,0)
     p.box(0,.72,0,.63,1.44,.64,shell)
     p.box(0,1.19,0,.64,.22,.65,vermilion)
     boltPost(p.at(0,1.42,0),.57,0x65fff0)
   }
 }
 for(const s of [-1,1]){
   pumps(new Frame(b,s*26,0,0,-s*PI/2),s<0?'01':'02')
   const station=new Frame(b,s*14,0,0,-s*PI/2)
   b.solid(s*14,0,9,12,2.65,shell,'concrete')
   for(const q of [-1,1])b.ramp(s*14,q*8.94,5.5,5.88,2.65,q>0?'-z':'+z',steel)
   b.solid(s*17.37,-s*2.41,2,4.74,2.51,teal,'panel',2.65)
   b.solid(s*10.75,s*3.79,2.19,2.51,1.07,vermilion,'crate',2.65)
   b.solid(s*10.97,-s*4.86,2.6,1.93,1.04,steel,'metal',2.65)
   station.box(0,1.18,4.54,11.8,1.9,.13,teal)
   station.label(0,1.17,4.62,2.79,1.25,s<0?'01':'02',snow)
   for(const sign of [-1,1])vent(station.at(sign*3.85,1.2,4.62),3.23,1.26,steel,4)
   hazard(station.at(0,2.4,4.56),11.97,.31)
   stripe(b,14*s,0,6.9,.16,teal,0,2.65)
   for(const q of [-1,1])chevron(b,s*14,q*5.35,q>0?0:PI,2.18,teal,2.65)
   // Tall cover is staggered. The centre and both outer service alleys remain continuous.
   b.solid(s*5.53,s*6.15,4.82,2.38,2.73,teal,'panel')
   b.solid(s*7.13,s*4.13,1.69,1.63,1.13,amber,'crate')
   b.solid(-s*5.53,s*5.91,2.77,4.22,1.15,steel,'metal')
   b.solid(s*3.5,-s*1.69,1.89,1.95,1.02,vermilion,'crate')
   b.solid(s*4.16,s*13.22,4.27,2.3,2.78,shell,'concrete')
   const intake=new Frame(b,s*4.16,0,s*14.4,s>0?0:PI)
   intake.box(0,.46,0,4.26,.42,.043,teal)
   intake.box(0,.77,0,4.26,.067,.05,vermilion)
   intake.label(-.93,1.81,.035,1.58,.97,'W'+(s>0?'2':'1'),teal)
   vent(intake.at(.89,1.75,.024),1.91,1.29,steel,6)
   const depth=new Frame(b,s*1.995,0,s*13.22,-s*PI/2)
   depth.box(0,1.5,0,2.28,1.99,.05,teal)
   depth.label(.16,1.67,.036,1.35,.55,'DAM',snow)
   depth.label(.15,1.13,.036,1.34,.21,'PUMP • 0'+(s>0?'2':'1'),snow)
   for(let i=0;i<9;i++)depth.box(-.95, .72+.19*i,.046,i%4?.14:.33,.037,.025,i%4?shell:amber)
   depth.box(0,.37,0,2.28,.08,.05,vermilion)
   const stop=new Frame(b,s*5.53,0,s*7.375,s>0?0:PI)
   stop.box(0,1.72,0,4.55,.57,.04,ink)
   stop.label(.38,1.73,.033,2.41,.36,'SPILLWAY',snow)
   for(let i=0;i<3;i++)stop.box(-1.83+i*.28,1.72,.04,.14,.46,.037,amber,-.48)
   stop.box(0,.41,0,4.73,.085,.04,shell)
   b.solid(-s*4.28,s*13.67,3.76,2.38,1.13,teal,'metal')
   b.solid(s*10.22,s*15.5,2.05,4.16,2.76,steel,'panel')
   b.solid(-s*10.23,s*14.85,2.12,3.37,1.17,vermilion,'crate')
   b.solid(s*18.72,s*14.47,3.37,3.34,2.43,teal,'panel')
   b.solid(-s*18.83,s*14.5,3.68,2.83,1.08,amber,'crate')
   b.solid(s*21.78,s*5.3,2.12,2.54,1.21,steel,'metal')
   // Deck paint leads to the pads without disguising their amber launch rings.
   stripe(b,s*1.92,0,.1,39.84,snow)
   stripe(b,s*2.12,0,.12,39.84,teal)
   for(let j=-9;j<=9;j++)stripe(b,s*1.69,j*2,.16,.73,ink)
   for(let j=0;j<3;j++)chevron(b,0,s*(9.4+j*1.36),s>0?0:PI,1.62,snow)
   for(let j=0;j<3;j++)chevron(b,s*(3.4+j*.68),-.4*s,-PI*s/2,1.05,amber)
   const p=new Frame(b,s*17.72,0,20.45,PI)
   p.box(0,3.21,0,.23,6.42,.25,steel)
   p.box(0,5.84,0,3.05,.21,.23,teal)
   boltPost(p.at(0,6.41,0),.68,amber)
 }
 for(let j=-1;j<=1;j++)cable(new Frame(b),[-17.72+j,5.94,20.45],[17.72+j,5.94,20.45],1.59,.038,ink,13)
 markingRing(b,0,0,2.71,.1,snow,0,36,.66)
 return b.done()
}

