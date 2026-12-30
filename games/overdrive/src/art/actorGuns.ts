import * as THREE from 'three'
import {Forge,child,meshOf,clearModel,paint} from './actorForge'
export type WeaponId = 'pistol'|'smg'|'rifle'|'shotgun'|'rail'|'burst'|'cannon'|'lmg'

export const finish = {
  void:0x0b1119, black:0x151d26, rubber:0x222a32, dark:0x303d4a, ink:0x475767,
  steel:0x8197a2, silver:0xb3c4cd, porcelain:0xe4ebe9, white:0xf3f4ee, copper:0xe88b3f,
  brass:0xc49c54, light:0xeaffca, red:0xf4492d
}
const {void:gap,black,rubber,dark,ink,steel,silver,porcelain:white,white:snow,copper,brass,red}=finish
type Spec={code:string;length:number;hand:number;sight:number;mag:number;hs:number;mass:number;top:number;plate:number}
export const specs:Record<WeaponId,Spec>={
  pistol:{code:'P-11',length:222,hand:48,sight:40,mag:22,hs:404,mass:.51,top:26,plate:white},
  smg:{code:'S-12',length:355,hand:210,sight:78,mag:-94,hs:371,mass:.65,top:40,plate:silver},
  rifle:{code:'AR-21',length:565,hand:308,sight:88,mag:-117,hs:373,mass:1,top:46,plate:white},
  shotgun:{code:'SG-4',length:620,hand:338,sight:67,mag:-91,hs:361,mass:1.09,top:37,plate:0xffd59a},
  rail:{code:'R-91',length:805,hand:311,sight:113,mag:-112,hs:385,mass:1.32,top:52,plate:0xc1dae5},
  burst:{code:'B-3',length:465,hand:235,sight:85,mag:141,hs:374,mass:.92,top:43,plate:0xe5e6db},
  cannon:{code:'DM-8',length:667,hand:342,sight:100,mag:-119,hs:379,mass:1.17,top:55,plate:0xe6ac63},
  lmg:{code:'LM-6',length:671,hand:340,sight:106,mag:-106,hs:387,mass:1.35,top:65,plate:0xd4d9d1}
}

function screw(f:Forge,s:number,x:number,y:number,z:number,r=4) {
  f.rod([x*s,y,z],[(x+1.45)*s,y,z],r,gap,8)
  f.rod([(x+1.45)*s,y,z],[(x+1.9)*s,y,z],r*.62,steel,6)
  f.box(s*(x+2),y,z,.3,r*.35,r*.78,dark,0,.68)
}
function slots(f:Forge,s:number,x:number,y:number,z:number,n:number,step:number,h:number,col:number,angle=-.32) {
  for(let k=0;k<n;k++) f.box(x*s,y,z-k*step,2.2,h,step*.52,col,.45,angle)
}
function barrel(f:Forge,a:number,b:number,r:number,col:number,y=0,n=12) {
  f.rod([0,y,-a],[0,y,-b],r,col,n,r,0,.5)
}
function brake(f:Forge,len:number,r:number,c:number,d=56) {
  barrel(f,len-d-22,len-d+7,r*.76,dark)
  barrel(f,len-d-18,len-d-13,r*.87,c)
  f.ring(0,0,-len+d*.5,d,r,r*.54,black,gap,10)
  f.ring(0,0,-len+3,6,r*1.055,r*.6,ink,gap,10)
  for(let s of [-1,1]) {
    for(let k=0;k<3;k++) f.box(s*r*.947,0,-len+12+k*(d-17)/3,r*.12,r*.8,(d-17)/5,gap,1,.22)
  }
}
function rail(f:Forge,y:number,start:number,end:number,w=31) {
  f.box(0,y-2,(start+end)/2,w-4,6,Math.abs(end-start),black,1)
  for(let z=Math.min(start,end)+5;z<Math.max(start,end)-1;z+=10)
    f.box(0,y+1,z,w,5,6,ink,1.2)
}
function grip(f:Forge,c:number,pistol:boolean) {
  const half=pistol?22:20
  f.hull('y',[[-157,half*2,57,0,29,8],[-125,half*2+4,62,0,19,9],[-57,half*2,58,0,4,9],[-17,half*2+4,66,0,2,9]],black)
  f.box(0,-99,39,35,104,14,dark,5,-.21)
  f.box(0,-96,6,42,99,21,rubber,5,-.21)
  for(let s of [-1,1]){
    f.box(s*(half+.2),-102,15,4,86,33,dark,1,-.22)
    for(let i=0;i<8;i++) f.box(s*(half+2.1),-68-i*9,8+i*2,2.4,4.1,30,black,.72,.16)
    screw(f,s,half+2,-137,23,3.7)
    f.box(s*(half+2),-61,5,2,4.5,21,c,.5,-.35)
  }
  // Guard wraps around a real air gap below the firing mechanism.
  f.box(0,-68,-42,25,8,62,black,2)
  f.box(0,-50,-72,25,40,9,dark,3,.22)
  f.box(0,-46,-37,10,23,8,ink,2,.36)
  f.box(0,-57,-44,11,6,14,steel,1.6,-.4)
  f.box(0,-154,26,half*2+6,12,66,rubber,3,-.1)
}

function stock(f:Forge,id:WeaponId,c:number,view:boolean) {
  const compact=id==='smg', thick=id==='lmg'||id==='cannon', bull=id==='burst'
  const start=bull?179:64, end=compact?260:thick?352:325
  const w=thick?68:52
  if(view) {
    if(!bull) {
      f.box(0,-6,81,w,52,56,black,7)
      f.box(0,14,84,w+4,25,56,ink,4)
      f.box(0,14,102,w+5,18,6,c,1)
      f.box(0,14,112,w-8,12,3,rubber,1)
      for(let j=-1;j<=1;j++) f.box(j*9,14,114,5,6,1.5,j===0?c:steel,.4,0,0,-.24,.17)
    }
    return
  }
  if (!bull) {
    f.box(0,-3,start+8,w+3,64,45,dark,8)
    f.box(0,-3,start+17,w+5,66,7,black,2)
  }
  if (compact) {
    for(let s of [-1,1]) {
      f.box(s*19,4,158,11,23,162,steel,3)
      f.box(s*19,4,201,12,24,38,black,3)
    }
    f.box(0,-26,213,36,14,120,dark,4,.74)
    f.box(0,-33,244,37,108,30,ink,6,.03)
  } else {
    f.box(0,-13,(end+start)/2,w*.67,42,end-start-4,black,5)
    f.box(0,-8,(end+start)/2,w*.73,24,end-start-4,steel,4)
    f.panel('x',0,w,[ [bull?172:122,3],[end-20,4],[end-8,-90],[end-37,-92],[bull?164:140,-36] ],dark)
    f.panel('x',0,w+6,[ [bull?170:123,8],[bull?186:161,33],[end-18,33],[end-8,-11],[bull?180:151,-19] ],id==='rail'?white:ink)
    f.box(0,30,bull?252:230,w+5,17,bull?136:154,rubber,6)
    const z=bull?222:168
    for(let s of [-1,1]) {
      f.box(s*(w/2+3),8,z,4,33,12,c,1,-.44)
      f.box(s*(w/2+3),8,z+13,4,33,5,gap,1,-.44)
      screw(f,s,w/2+2,1,end-33,5)
      f.panel('x',s*w*.5,1.2,[[bull?216:194,-26],[end-43,-26],[end-37,-54],[end-52,-56]],black)
    }
  }
  f.box(0,-30,end-10,w+8,133,26,black,7,.058)
  for(let i=0;i<7;i++) f.box(0,14-i*15,end+3,w+3,6,7,rubber,2)
}

function pistolFrame(f:Forge,b:Forge,m:Forge,c:number) {
  grip(f,c,true)
  f.hull('z',[[-191,44,32,0,-19,6],[-149,49,34,0,-20,5],[-68,48,35,0,-20,6],[42,49,29,0,-17,6],[66,38,18,0,-12,5]],dark)
  f.box(0,-35,-138,36,11,92,black,3)
  for(let j=0;j<5;j++) f.box(0,-41,-104-j*17,42,5,9,steel,1)
  f.box(0,-45,-141,34,14,74,rubber,4)
  f.box(0,-44,-177,24,11,8,c,2)
  barrel(f,119,218,13,ink)
  barrel(f,188,209,16,copper)
  f.ring(0,1,-209,26,18,10,black,gap)
  f.ring(0,1,-219,6,18.8,10,steel,gap)
  // Floating slide, ejection port and ribbed extractor.
  b.hull('z',[[-199,47,34,0,5,7],[-181,56,44,0,5,8],[-68,56,44,0,6,8],[56,57,44,0,6,9],[68,51,37,0,5,9]],black)
  b.hull('z',[[-194,47,32,0,6,6],[-180,58,40,0,6,8],[-111,58,40,0,6,8],[-91,58,34,0,3,6]],white)
  b.hull('z',[[-19,58,35,0,4,6],[45,59,40,0,6,8],[60,56,37,0,5,7]],white)
  b.box(0,25,-53,40,8,64,ink,2)
  b.box(0,29,-54,29,3,46,steel,1)
  b.box(0,30,-48,14,2.5,27,dark,.6)
  b.box(0,31.5,-48,6,1.5,12,copper,.45)
  b.box(0,28,4,29,3,31,ink,1)
  b.box(0,29.5,3,23,2,25,black,.5)
  for(let j=0;j<3;j++) b.box(0,30.8,10-j*7,16-j*3,1,3,j===2?c:steel,.3,0,0,0,.25)
  b.box(0,24,-137,25,7,73,white,3)
  b.box(0,28,-119,13,2,25,black,.5)
  b.box(0,29.3,-118,6,1.3,17,c,.4,0,0,0,.44)
  for(let s of [-1,1]) {
    b.box(29*s,-10,-122,2,6,113,c,.5)
    b.box(28*s,-10,-5,3,6,112,c,.6)
    b.box(29.4*s,6,-137,2,20,57,ink,.6)
    b.mark('x',s*30.6,s<0?-158:-116,6,'P-11',12,snow,s)
    slots(b,s,29.8,6,46,6,9,25,black,.38)
    slots(b,s,29.2,5,-165,3,8,20,dark,-.41)
    b.box(s*25.2,2,57,5,22,6,c,1)
    f.box(24.5*s,-25,0,7,11,42,black,2)
    f.box(28*s,-23,7,4,6,19,steel,1)
    screw(f,s,24,-23,-40,4)
    // The open notch leaves the screen centre exactly clear at full ADS.
    b.box(14*s,30,36,13,15,18,black,2)
    b.box(14*s,33,45.7,8,3,1.6,c,.4,0,0,0,.75)
  }
  b.box(0,26,34,40,5,20,dark,1)
  b.box(0,31.4,-178,7,10.8,13,black,1)
  b.box(0,34.3,-171,4,4,1.8,c,.5,0,0,0,1.15)
  b.box(0,5,67,35,27,4,ink,1.5)
  b.box(0,4,69.2,29,21,2,gap,.7)
  b.box(0,0,70.5,17,2,1,steel)
  for(let j=-1;j<=1;j++) b.box(j*6,7,70.7,3.4,j===0?9:6,1.5,c,.4,0,0,-.26,.85)
  for(let s of [-1,1]) {
    b.box(s*20.4,4,68.5,3,18,2,white,.5)
    b.box(s*20.4,-4,69,3,5,2.2,c,.5)
  }
  m.box(0,-102,17,34,121,40,ink,4,-.21)
  m.box(0,-164,29,51,16,68,black,4,-.09)
  m.box(0,-162,29,53,5,66,c,1,-.09)
}

function receiver(f:Forge,bolt:Forge,id:WeaponId,c:number) {
  const p=specs[id],top=p.top
  const bull=id==='burst',heavy=id==='cannon'||id==='lmg'
  const w=heavy?45:id==='smg'?31:id==='rail'?37:34
  const tail=bull?189:72
  grip(f,c,false)
  f.hull('z',[[-192,w*2-6,top+40,0,(top-50)*.5,10],[-160,w*2,top+45,0,(top-45)*.5,8],[tail-18,w*2,top+45,0,(top-45)*.5,10],[tail,w*2-9,top+34,0,(top-45)*.5,7]],black)
  f.box(0,-21,-55,w*2+2,32,203,dark,6)
  f.hull('z',[[-177,w*2+1,top,0,top*.52,8],[-144,w*2+6,top+9,0,top*.48-3,10],[tail-21,w*2+6,top+8,0,top*.48-2,8],[tail-5,w*2,top-1,0,top*.48-3,8]],p.plate)
  f.box(0,top-1,-62,46,10,257,ink,3)
  f.box(0,top+2,-62,41,8,252,black,2)
  f.box(0,top-19,tail-1,w*1.24,31,9,ink,3)
  f.box(0,top-18,tail+4,28,6,2,c,1,0,0,0,.55)
  for(let s of [-1,1]){
    f.box(s*(w+3),12,-69,3,29,134,dark,1)
    f.box(s*(w+4.1),15,-89,3,16,79,black,.65)
    f.mark('x',s*(w+5.84),s<0?-117:-60,15,p.code,13,snow,s)
    f.box(s*(w+3),top-11,-66,2,4,139,c,.7)
    f.box(s*(w+3.3),10,-7,3,28,14,c,.72,-.37)
    f.box(s*(w+3.3),10,5,3,28,5,ink,.72,-.37)
    screw(f,s,w+3,9,-154,5)
    screw(f,s,w+3,10,37,4)
    screw(f,s,w+1,-22,-57)
    f.rod([s*w,-20,-15],[s*(w+7),-20,-15],9,black,10)
    f.box(s*(w+7.2),-17,-23,3,7,23,s===-1?red:steel,.8,-.4)
    f.box(s*(w+1),-18,-111,3,15,34,black,.7)
    slots(f,s,w+3,-18,-99,4,6,9,steel,0)
    if(bull){
      slots(f,s,w+3,15,150,5,11,28,ink,.32)
      f.box(s*(w+3),-20,129,4,18,91,c,1)
    }
  }
  // Sliding bolt rides through a recessed charging channel.
  f.box(-(w+3),top-8,-43,2,11,122,gap,.5)
  bolt.box(-(w+5),top-7,-53,6,7,69,steel,1)
  bolt.box(-(w+14),top-7,-26,23,12,14,black,2)
  bolt.box(-(w+25),top-7,-25,7,17,29,ink,2)
  bolt.box(-(w+29),top-6,-25,2,5,17,c,.5)
  if (id!=='shotgun') rail(f,top+5,-165,63)
}

function magazine(m:Forge,id:WeaponId,c:number) {
  const z=specs[id].mag
  if(id==='lmg'){
    m.box(-7,-111,z,148,157,113,dark,13)
    m.box(-7,-169,z,151,35,116,ink,6)
    m.box(-7,-73,z,153,24,118,black,4)
    m.box(-7,-83,z,154,8,119,c,2)
    for(let s of [-1,1]){
      for(let i=0;i<4;i++) m.box(-7+74*s,-119,z-33+i*22,6,60,10,black,2)
      m.mark('x',-7+77*s,s<0?z-36:z+37,-170,'LM-6',18,snow,s)
    }
    for(let i=0;i<8;i++){
      const t=i/7, x=-52-42*Math.sin(t*2.62),y=12-73*t
      m.rod([x,y,z-34],[x,y,z+26],6.9,brass,8)
      m.rod([x,y,z-47],[x,y,z-34],2,copper,8,5.9)
      m.rod([x,y,z-10],[x,y,z+3],8.1,black,8)
    }
    return
  }
  if(id==='shotgun'){
    m.box(0,-69,z-27,58,79,84,black,6)
    m.box(0,-99,z-27,64,18,87,ink,4)
    for(let i=0;i<3;i++) m.box(0,-54-i*13,z-27,61,5,84,i===0?c:dark,1)
    return
  }
  const w=id==='smg'?36:id==='rail'?65:53
  const d=id==='smg'?50:id==='rail'?98:74
  const a=id==='burst'?-.12:id==='rail'?0:id==='smg'?.16:.29
  const h=id==='rail'?105:id==='smg'?153:135
  const cy=-45-h*.5
  const cz=z-Math.sin(a)*h*.5
  m.box(0,cy,cz,w,h+27,d,dark,5,a)
  m.box(0,cy-h*.43,cz-h*.43*Math.sin(a),w+7,27,d+7,black,4,a)
  m.box(0,cy-h*.37,cz-h*.37*Math.sin(a),w+8,7,d+8,c,1,a)
  for(let s of [-1,1]) {
    for(let i=-1;i<=1;i++) m.box(s*w*.5,cy,cz+d*.24*i,3,h*.59,9,black,.6,a)
    m.box(s*(w*.5+1),cy-2,cz,3,h*.43,5,c,.6,a,0,0,.28)
  }
}

// The eight silhouettes share only the operator controls, receiver mounts and manufacturing details.
function front(f:Forge,slide:Forge,id:WeaponId,c:number) {
  const p=specs[id], len=p.length
  const isShot=id==='shotgun'
  if(id==='rifle'||id==='smg'||id==='burst') {
    const bull=id==='burst',mini=id==='smg'
    const end=mini?265:bull?370:438
    const top=mini?30:bull?42:38
    const half=mini?28:bull?35:32
    barrel(f,141,len-9,mini?12:15,ink)
    barrel(f,end-19,end+28,mini?17:22,black)
    barrel(f,end+21,end+28,mini?18:23,c)
    if(!mini&&!bull) {
      barrel(f,469,497,16,steel)
      barrel(f,487,497,18,black)
    }
    brake(f,len,mini?18:bull?24:21,c,mini?48:bull?63:56)
    const low=bull?-53:-34
    f.hull('z',[[-end-5,half*2-12,top-low-14,0,-1,9],[-end+15,half*2+3,top-low,0,(top+low)/2,10],[-174,half*2+4,top-low+4,0,(top+low)/2,8],[-150,half*2-2,top-low+1,0,(top+low)/2,8]],bull?p.plate:dark)
    f.box(0,low+4,-(end+162)/2,half*2-1,16,end-184,black,4)
    rail(f,top+2,-end+15,-173,28)
    for(let s of [-1,1]) {
      f.box(s*(half+2),4,-(end+154)/2,4,32,end-187,gap,1)
      f.panel('x',s*(half+4),4,[[-end+14,20],[-187,20],[-164,-3],[-187,-17],[-end+28,-17]],bull?ink:p.plate)
      for(let i=0;i<Math.floor((end-197)/30);i++) {
        const z=-end+41+i*30
        f.box(s*(half+6),3,z,3,15,20,black,.8,-.22)
        f.box(s*(half+8),4,z,1.2,5,13,i%3===0?c:steel,.35,-.22)
      }
      f.box(s*(half+2),-15,-188,8,21,10,c,1,.43)
      f.box(s*(half+3),24,-(end+177)/2,3,4,end-205,c,.6)
    }
    if(bull) {
      f.box(0,-65,-156,41,20,205,dark,5,-.04)
      f.box(0,-64,-238,56,47,68,ink,8,.19)
      f.box(0,-74,-202,42,7,89,c,2)
      f.box(0,37,-283,39,9,151,p.plate,2)
    } else if(mini){
      f.box(0,-44,-211,43,35,69,black,6,.16)
      f.box(0,-60,-215,41,8,59,c,2)
    } else {
      f.box(0,-39,-305,44,24,129,rubber,6)
      for(let i=0;i<7;i++) f.box(0,-50,-261-i*15,46,6,8,ink,1)
      f.box(35,-2,-368,24,35,91,black,5)
      f.rod([35,-2,-412],[35,-2,-428],13,steel)
    }
  } else if(isShot) {
    barrel(f,136,len-22,24,ink)
    barrel(f,143,564,19,black,-46)
    barrel(f,453,543,21,steel,-46)
    barrel(f,535,569,23,dark,-46)
    barrel(f,552,558,24,c,-46)
    f.ring(0,0,-len+26,52,29,18,black,gap,12)
    f.ring(0,0,-len+5,10,30,19,steel,gap,12)
    for(let z of [199,478,542]){
      f.box(0,-22,-z,51,91,19,dark,5)
      barrel(f,z-10,z+10,28,black)
    }
    f.box(0,26,-330,23,11,332,dark,3)
    f.box(0,31,-337,16,4,297,c,1)
    for(let j=0;j<11;j++) f.box(0,34,-199-j*25,18,4,6,black,1)
    slide.hull('z',[[-430,53,45,0,-44,8],[-413,76,67,0,-35,11],[-251,76,67,0,-35,11],[-235,56,51,0,-38,7]],dark)
    for(let s of [-1,1]){
      for(let i=0;i<8;i++) slide.box(s*37,-37,-390+i*17,8,50,8,black,2,.13)
      slide.box(s*38,-10,-340,5,6,129,c,1)
      slide.box(s*37,-37,-404,12,45,9,copper,2)
      f.box(s*35,-2,-105,9,43,135,rubber,2)
      for(let i=0;i<4;i++){
        const z=-145+28*i
        f.rod([s*42,-21,z],[s*42,16,z],10.4,i===0?c:red,10)
        f.rod([s*42,16,z],[s*42,29,z],10.6,brass,10)
        f.rod([s*42,28,z],[s*42,32,z],11,steel,10)
      }
      f.box(s*50,-1,-105,7,11,119,black,2)
    }
  } else if(id==='rail') {
    barrel(f,134,776,21,black)
    barrel(f,397,744,11,c)
    f.hull('z',[[-392,53,67,0,2,8],[-353,83,91,0,0,12],[-175,79,92,0,0,11],[-132,63,70,0,-6,11]],ink)
    for(let s of [-1,1]) {
      f.panel('x',s*40,8,[[-376,-19],[-338,35],[-193,35],[-165,10],[-180,-18]],white)
      f.box(s*45,8,-270,3,31,119,black,1)
      for(let j=0;j<7;j++) f.box(s*47,8,-315+j*15,3,19,8,c,.6,-.32,0,0,.6)
      f.box(s*23,0,-566,11,32,433,steel,3)
      f.box(s*29,0,-558,3,7,348,c,.85,0,0,0,.66)
      f.box(0,s*32,-556,39,15,413,ink,4)
    }
    for(let j=0;j<5;j++){
      const z=-386-j*61
      f.ring(0,0,z,31,49,33,black,dark,8)
      f.ring(0,0,z-7,9,50,36,c,c,8,.28)
      f.ring(0,0,z+11,6,50,33,steel,ink,8)
    }
    barrel(f,681,754,43,dark)
    barrel(f,711,719,44,c)
    for(let s of [-1,1]) {
      f.hull('z',[[-805,15,53,s*28,0,5],[-791,25,73,s*30,0,6],[-740,27,76,s*30,0,6],[-701,19,51,s*30,0,5]],white)
      f.box(42*s,0,-767,4,12,44,black,1)
      f.box(45*s,0,-767,2,5,30,c,.7,0,0,0,.53)
    }
    f.ring(0,0,-771,58,21,14,black,gap,12)
    f.ring(0,0,-795,8,22,15,c,dark,12,.65)
  } else if(id==='cannon'){
    // Long free-floating barrel, slim slotted handguard and a compact brake.
    barrel(f,138,622,16,dark)
    f.hull('z',[[-482,54,64,0,-3,7],[-459,67,73,0,-3,8],[-223,68,74,0,-3,8],[-141,81,91,0,-3,10]],ink)
    rail(f,39,-453,-166)
    for(const s of [-1,1]){
      f.box(s*32,-2,-336,6,34,233,p.plate,2)
      slots(f,s,36,0,-247,7,11,29,black,.3)
      f.box(s*34,18,-343,4,4,207,c,1)
    }
    for(const z of [-490,-556,-604])f.ring(0,0,z,12,20,15,steel,black,12)
    barrel(f,609,665,27,black)
    for(let i=0;i<3;i++)f.ring(0,0,-620-i*16,6,28,24,i===2?c:steel,dark,12)
  } else if(id==='lmg') {
    barrel(f,131,len-15,21,dark)
    barrel(f,174,554,37,black)
    barrel(f,195,481,19,steel,-42)
    f.hull('z',[[-491,65,73,0,-2,9],[-437,92,101,0,0,11],[-200,94,110,0,0,11],[-142,71,105,0,0,9]],ink)
    for(let s of [-1,1]) {
      f.box(s*45,7,-320,9,54,238,p.plate,3)
      f.box(s*48,6,-320,8,36,211,black,2)
      slots(f,s,52,6,-234,9,22,27,c,.34)
      f.box(s*42,-34,-375,9,15,193,black,3)
      f.box(s*33,-37,-499,17,21,123,ink,3)
    }
    rail(f,54,-430,-183)
    f.box(0,-52,-327,59,38,137,black,8)
    barrel(f,491,576,29,ink)
    for(let j=0;j<5;j++) barrel(f,495+j*15,501+j*15,32,j===2?c:black)
    barrel(f,586,636,24,steel)
    brake(f,len,34,c,71)
  }
}

function sights(f:Forge,id:WeaponId,c:number) {
  const p=specs[id],y=p.sight
  if(id==='shotgun') {
    f.box(0,45,7,47,18,61,dark,3)
    for(let s of [-1,1]) {
      f.box(s*16,58,21,13,23,26,black,3)
      f.box(s*16,62,35,8,4,2,c,.4,0,0,0,.64)
    }
    f.box(0,35,-542,24,27,29,black,4)
    f.box(0,52,-542,11,24,13,ink,2)
    f.box(0,62,-542,7,7,14,c,2,0,0,0,.75)
    return
  }
  if(id==='rail') {
    for(let z of [17,-137]) {
      f.box(0,67,z,58,26,44,dark,4)
      f.box(0,76,z,37,20,31,black,4)
      f.ring(0,y,z,29,45,33,ink,black,14)
      for(let side of [-1,1]) screw(f,side,29,67,z,6)
    }
    f.ring(0,y,-74,306,38,31,dark,black,24)
    f.ring(0,y,-194,87,47,30,ink,gap,20)
    f.ring(0,y,53,70,45,32,black,gap,24)
    f.ring(0,y,-224,13,48,32,c,dark,24,.19)
    f.ring(0,y,65,5,46,32,c,dark,24,.21)
    f.ring(0,y,92,14,48,33,rubber,gap,24)
    f.ring(0,y,99,2,35,31,steel,dark,24)
    for(let i=0;i<24;i++) {
      const t=i*Math.PI/12
      f.box(Math.sin(t)*44,y+Math.cos(t)*44,43,5,5,31,ink,1,0,0,-t)
    }
    f.rod([0,y+28,-57],[0,y+58,-57],23,black,12)
    f.rod([0,y+50,-57],[0,y+54,-57],24,c,12)
    f.rod([-31,y,-57],[-55,y,-57],19,dark,12)
    f.rod([-52,y,-57],[-58,y,-57],20,silver,12)
    for(let s of [-1,1]){
      f.box(s*21,y,97,20,1.2,1,black)
      f.box(0,y+s*21,97,1.2,20,1,black)
      for(let i=1;i<=3;i++) f.box(s*(11+i*5),y,97,.7,i%2?4:7,1,black)
    }
    return
  }
  const circle=id==='smg'||id==='lmg', large=id==='cannon'
  const z=id==='smg'?-38:id==='burst'?-21:id==='lmg'?-73:-48
  const depth=circle?53:31
  const w=large?37:circle?30:32
  f.box(0,p.top+10,z,49,19,90,black,4)
  f.box(0,p.top+16,z,54,14,66,ink,3)
  f.box(0,y-25,z,w*2,17,depth+8,dark,3)
  f.box(0,y-26,z+depth*.5+5,33,8,4,black,1)
  f.box(0,y-26,z+depth*.5+7.5,19,2,1,c,.4,0,0,0,.5)
  if(circle) {
    f.ring(0,y,z,depth,w,w-7,black,ink,12)
    f.ring(0,y,z+depth*.5-4,8,w+1,w-7,ink,dark,12)
    f.ring(0,y,z-depth*.5+4,6,w+1,w-7,c,black,12,.16)
    for(let s of [-1,1]) f.box(23*s,y,z+depth*.5+1,6,2,1.5,c,.4,0,0,0,.58)
  } else {
    const r=w-4
    for(let s of [-1,1]){
      f.box(s*r,y-3,z,8,47,depth,black,2,0,0,s*-.052)
      f.box(s*(r-4),y+19,z,9,19,depth,dark,2,0,0,s*.79)
      f.box(s*(r-1),y-9,z+depth*.5+.5,3,10,2,c,.6,0,0,0,.4)
    }
    f.box(0,y+25,z,w*2-20,8,depth,black,2)
    f.box(0,y+29,z,28,3,depth-5,c,1)
  }
  for(let s of [-1,1]) {
    f.rod([23*s,p.top+14,z],[34*s,p.top+14,z],8,black,10)
    f.rod([32*s,p.top+14,z],[37*s,p.top+14,z],6,steel,8)
  }
  // Fine etched reticle surrounding the HUD crosshair, with a clear centre.
  for(let s of [-1,1]) f.box(s*11,y,z-4,7,1.05,1.2,c,.25,0,0,0,1)
  f.box(0,y-11,z-4,1.1,7,1,c,.2,0,0,0,1)
}

export type Camo={plate:number;ink:number;accent:number;pattern?:'pulse'|'redline'|'recall'|'stasis'}
// Paint only the receiver panels. The moving slide and magazine keep their
// local coordinates, and hands using the same material keep their own finish.
function etch(mat:THREE.MeshPhongMaterial,camo:Camo){
  const id=camo.pattern!
  const motifs={
    pulse:'length(mod(p+vec2(1.25,0.0),vec2(2.5,2.0))-vec2(1.25,1.0))*2.75',
    redline:'(p.x+.58*p.y)*1.65',
    recall:'(p.x+abs(mod(p.y+1.,2.)-1.)*.85)*1.9',
    stasis:'max(abs(fract((p.x+p.y)*.8)-.5),abs(fract((p.x-p.y)*.8)-.5))*2.3'
  }
  const base=mat.onBeforeCompile
  mat.customProgramCacheKey=()=> 'weapon-finish-'+id
  mat.onBeforeCompile=(s,renderer)=>{
    base.call(mat,s,renderer)
    s.uniforms.plateColor={value:new THREE.Color(camo.plate)}
    s.uniforms.trimColor={value:new THREE.Color(camo.accent)}
    s.vertexShader='varying vec3 vCoat; uniform vec3 plateColor;\n'+s.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vCoat=vec3(position.z,position.y+position.x*.34,1.-step(.001,distance(color.rgb,plateColor)));
    `)
    s.fragmentShader='varying vec3 vCoat; uniform vec3 trimColor;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=vCoat.xy*15.;
      float wave=${motifs[id]};
      float aa=clamp(fwidth(wave),.008,.22);
      float inlay=1.-smoothstep(.065-aa,.065+aa,abs(fract(wave)-.5));
      float panel=1.-smoothstep(.225-aa,.225+aa,abs(fract(wave+.27)-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(1.-panel*.32)+trimColor*inlay*.76,vCoat.z);
    `)
  }
}
// Tint receiver panels and hard edges before the rig, gloves and cases are
// attached. Each gun owns its geometry, so enemy materials remain untouched.
function finishReceiver(root:THREE.Group,camo:Camo){
  const plate=new THREE.Color(camo.plate),inkColor=new THREE.Color(camo.ink),accent=new THREE.Color(camo.accent)
  const inkRGB=new THREE.Color(ink),darkRGB=new THREE.Color(dark)
  const px=new THREE.Color()
  root.traverse(o=>{
    if(!(o instanceof THREE.Mesh))return
    const geo=o.geometry as THREE.BufferGeometry,verts=geo.getAttribute('position'),attr=geo.getAttribute('color')
    for(let i=0;i<attr.count;i++){
      px.fromBufferAttribute(attr,i)
      const v=px.getHex()
      if(v===camo.accent||attr.getX(i)<.015)continue
      const brightness=(px.r+px.g+px.b)/3
      const edge=px.equals(inkRGB)||px.equals(darkRGB)||brightness>.032&&brightness<.14
      if(edge)px.lerp(inkColor,.77)
      else if(brightness>.2&&Math.abs(px.r-px.b)<.48){
        const stripe=Math.abs(Math.sin((verts.getZ(i)+verts.getY(i)*.5)*33))
        if(camo.pattern)px.copy(plate)
        else{
          px.lerp(plate,.84)
          if(stripe>.93)px.lerp(accent,.42)
        }
      }else continue
      attr.setXYZ(i,px.r,px.g,px.b)
    }
  })
}
export function assemble(id:WeaponId,accent:number,view=false,camo?:Camo) {
  const mat=paint(),root=new THREE.Group()
  const main=new Forge(),slide=new Forge(),mag=new Forge(),pump=new Forge()
  if(id==='pistol') pistolFrame(main,slide,mag,accent)
  else {
    receiver(main,slide,id,accent)
    stock(main,id,accent,view)
    front(main,pump,id,accent)
    magazine(mag,id,accent)
    sights(main,id,accent)
  }
  root.name='receiver / '+specs[id].code
  root.add(meshOf(main,mat))
  const bolt=meshOf(slide,mat),clip=meshOf(mag,mat)
  root.add(bolt,clip)
  const fore=child(root)
  if(id==='shotgun') fore.add(meshOf(pump,mat))
  const muzzle=child(root,0,id==='pistol'?1:0,-specs[id].length-1)
  muzzle.name='muzzle'
  if(camo)finishReceiver(root,camo)
  if(camo?.pattern)etch(mat,camo)
  return {root,muzzle,bolt,clip,fore,mat,dispose:()=>clearModel(root,mat)}
}

export function createGun(id:WeaponId,accent:number,camo?:Camo) {
  const {root,dispose}=assemble(id,accent,false,camo)
  return {root,dispose}
}
