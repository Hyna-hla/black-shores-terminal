import * as THREE from 'three'
import {Forge,child,paint,smooth} from './actorForge'
import {finish} from './actorGuns'
export type BotKind='scout'|'soldier'|'heavy'|'sniper'|'boss'
export type BotState={
  dt:number;time:number;move:number;phase:number;pitch:number;kick:number;hit:number;death:number
  flash?:number;side?:number;headHit?:boolean;qualityColor?:number;qualityGlow?:number
}
const {void:gap,black,rubber,dark,ink,steel,porcelain:white}=finish
const tags:Record<BotKind,string>={scout:'01',soldier:'02',heavy:'06',sniper:'09',boss:'X'}
function team(kind:BotKind,ally:boolean) {
  const heavy=kind==='heavy'||kind==='boss', boss=kind==='boss'
  const scout=kind==='scout', sniper=kind==='sniper'
  const body=ally?0x00c9ec:boss?0xf12e3b:sniper?0xf63e57:heavy?0xff4a29:0xff4037
  const shade=ally?0x147aaf:boss?0x8c2038:sniper?0x9e2541:0xbb2231
  const edge=ally?0x86f6ff:boss?0xffb641:heavy?0xff8c46:0xff7857
  const optic=ally?0x71fcff:0xffb011
  const light=ally?0xd9ffff:0xffef9d
  const bulk=heavy?1.12:scout?.91:sniper?.95:1
  const gunLength=sniper?1130:heavy?978:scout?764:889
  return {kind,heavy,boss,scout,sniper,body,shade,edge,optic,light,bulk,gunLength,tag:tags[kind],ally}
}
type Suit=ReturnType<typeof team>

/** Three shells around a recessed optical band. The glowing slit wraps onto the temple. */
function helmet(t:Suit) {
  const {heavy,boss,scout,sniper,body,shade,edge,optic,light}=t
  const f=new Forge()
  const w=heavy?344:scout?292:308
  f.hull('y',[[-161,175,204,0,-10,45],[-112,250,264,0,-15,63],[-21,w-15,295,0,-6,76],[86,w-8,301,0,-4,68],[161,w-49,250,0,9,61],[190,170,170,0,16,42]],rubber)
  // The crown has a swept ridge and a short projecting brow.
  f.hull('y',[[42,w+15,343,0,-17,80],[81,w+21,345,0,-13,78],[161,w-14,285,0,6,62],[211,w-89,204,0,13,45],[226,w-130,169,0,13,39]],body)
  f.hull('y',[[39,w+18,346,0,-18,81],[56,w+19,349,0,-18,82]],shade)
  f.hull('y',[[60,heavy?101:57,351,0,-13,10],[159,heavy?107:63,292,0,6,9],[213,heavy?107:63,207,0,14,10],[231,heavy?103:60,152,0,16,10]],heavy?ink:edge)
  // The black glass sits forward of both forehead and chin plates.
  f.hull('y',[[-57,w-46,322,0,-15,75],[-31,w+2,346,0,-12,73],[32,w+10,351,0,-12,81],[44,w-6,330,0,-12,64]],gap)
  f.hull('y',[[-16,w-4,351,0,-14,74],[9,w+3,355,0,-13,79],[18,w-6,348,0,-13,75]],optic,.61)
  f.box(0,1,-192,heavy?175:151,10,6,light,2,0,0,0,1.28)
  f.panel('z',-193,8,[[-17,15],[17,15],[9,-19],[-9,-19]],light,1.4)
  f.hull('y',[[-171,154,177,0,-60,36],[-127,218,242,0,-52,45],[-84,262,245,0,-49,56],[-53,257,224,0,-44,43]],shade)
  f.panel('z',-169,27,[[-71,-52],[71,-52],[48,-134],[0,-153],[-48,-134]],heavy?ink:dark)
  for(let j=0;j<3;j++) f.box(0,-80-j*17,-184,86-j*10,9,6,gap,1)
  for(let s of [-1,1]) {
    f.box(108*s,-81,-139,52,98,58,body,12,.22,-s*.4,-s*.37)
    f.box(110*s,-79,-171,11,45,9,edge,2,.12,-s*.35,-s*.39)
    const x=w/2
    f.rod([(x-19)*s,-16,14],[(x+22)*s,-16,14],80,black,10,68)
    f.rod([(x+19)*s,-16,14],[(x+34)*s,-16,14],54,body,10,46)
    f.rod([(x+34)*s,-16,14],[(x+36)*s,-16,14],31,ink,8)
    f.rod([(x+36)*s,-16,14],[(x+40)*s,-16,14],17,optic,8,17,.38)
    f.box(102*s,103,-128,37,21,41,shade,4,-.5,.32*s,-.15*s)
    if(scout) {
      f.hull('y',[[4,43,124,s*154,66,12],[128,60,157,s*194,126,13],[211,26,63,s*231,192,9]],body)
      f.hull('y',[[68,45,32,s*182,24,7],[141,53,41,s*202,65,8],[194,24,31,s*224,131,6]],edge)
      f.box(s*62,106,-174,77,22,21,white,4,-.34,s*-.14,s*.39)
      f.box(s*59,138,-149,68,12,15,edge,3,-.34,s*-.14,s*.39)
    } else if(heavy) {
      f.box(s*149,22,55,63,219,172,shade,24,-.11,0,.08*s)
      f.box(s*167,39,41,47,137,159,body,16,-.15)
      for(let j=0;j<3;j++) f.box(s*192,0+j*30,54,7,11,97,dark,1,-.25)
    }
    if(boss) {
      f.hull('y',[[18,79,78,s*160,-46,16],[142,101,96,s*170,21,18],[232,69,73,s*215,66,13],[260,35,42,s*243,84,8]],edge)
      f.hull('y',[[52,26,75,s*164,-64,6],[146,53,72,s*170,-1,9],[220,27,61,s*212,42,6]],dark)
    }
  }
  if(heavy) {
    f.box(0,78,-185,220,53,47,boss?gap:dark,12,-.16)
    f.box(0,75,-208,130,11,7,edge,2)
    f.box(0,-119,-178,164,49,31,body,9,.24)
    f.box(0,-120,-191,83,11,9,black,2)
    if(boss) {
      f.panel('z',-174,38,[[-73,132],[0,212],[73,132],[0,71]],shade)
      f.panel('z',-195,13,[[-52,131],[0,191],[52,131],[0,90]],edge,.26)
      f.panel('z',-202,8,[[-28,131],[0,164],[28,131],[0,112]],black)
      f.box(0,136,-208,9,38,7,light,2,0,0,0,.85)
      for(let s of [-1,1]) {
        f.box(s*63,-93,-200,29,91,16,edge,5,.11,-s*.28,-s*.32)
      }
    }
  }
  if(sniper) {
    f.hull('y',[[60,358,369,0,-4,75],[113,333,375,0,-9,77],[190,278,293,0,13,81],[219,162,212,0,28,50]],shade)
    f.box(0,72,-184,236,28,56,body,7,-.23)
    f.rod([-72,8,-151],[-72,8,-218],58,ink,10,49)
    f.rod([-72,8,-215],[-72,8,-228],39,gap,12)
    f.rod([-72,8,-228],[-72,8,-233],30,optic,12,29,.98)
    f.rod([-72,8,-233],[-72,8,-236],10,light,10,10,1.2)
    f.box(129,76,98,14,231,15,dark,3,.15)
    f.box(129,199,116,17,57,19,edge,3,.15)
  } else if(!heavy&&!scout) {
    f.box(133,75,91,19,194,21,dark,4,.17)
    f.box(133,161,105,23,38,24,edge,3,.17)
  }
  f.box(0,66,154,101,34,19,gap,5)
  f.box(0,66,165,71,15,6,optic,2,0,0,0,.35)
  return f
}

function torso(t:Suit) {
  const {heavy,boss,scout,sniper,body,shade,edge,optic,light,bulk:b}=t
  const f=new Forge()
  f.hull('y',[[45,301*b,222,0,0,52],[184,330*b,241,0,0,55],[371,444*b,304,0,3,69],[522,492*b,313,0,0,82],[594,379*b,245,0,0,62]],rubber)
  for(let i=0;i<3;i++) {
    const y=140+i*49
    f.hull('y',[[y,296*b+i*27,243+i*12,0,-7,47],[y+33,324*b+i*25,267+i*12,0,-10,52]],i===2?shade:dark)
    f.box(0,y+18,-143-i*6,129+i*18,32,28,i===2?body:ink,6,-.08)
  }
  f.hull('y',[[265,387*b,272,0,7,58],[355,474*b,341,0,3,78],[499,512*b,341,0,3,80],[568,457*b,309,0,9,70],[613,335*b,227,0,9,59]],shade)
  f.hull('y',[[298,315*b,273,0,-31,52],[413,448*b,353,0,-11,69],[523,475*b,338,0,-12,66],[584,393*b,268,0,0,53]],body)
  f.rod([0,557,0],[0,724,0],103,black,10,91)
  f.hull('y',[[539,302,259,0,-9,59],[593,349,302,0,-7,66],[617,341,297,0,-6,63]],heavy?dark:ink)
  f.hull('y',[[591,356,305,0,-6,68],[604,354,308,0,-6,68]],edge)
  // V-shaped chest plates and recessed transponder.
  for(let s of [-1,1]){
    f.box(s*113*b,459,-181,184*b,107,44,body,13,-.09,-s*.18,s*.24)
    f.box(s*113*b,428,-204,150*b,17,9,edge,3,0,-s*.18,s*.24)
    f.box(s*113*b,402,-193,156*b,13,13,black,3,0,-s*.18,s*.24)
    f.box(s*183*b,354,-116,47,117,82,ink,11,.17,-s*.52,-s*.28)
    f.box(s*183*b,355,-151,30,73,26,body,5,.22,-s*.52,-s*.28)
    f.rod([s*166*b,507,-6],[s*285*b,507,-6],96,dark,9,81)
    const shoulder=s*283*b
    const half=heavy?130:scout?86:98
    const off=heavy?32:0
    f.hull('y',[[387-off,half*1.53,191,shoulder,4,43],[503,2*half,240,shoulder,0,55],[586+off,half*1.85,202,shoulder-s*15,0,48],[620+off,half*1.25,149,shoulder-s*22,0,40]],body)
    f.box(shoulder,479,-112,half*1.53,55,35,shade,8,.06,0,-s*.09)
    f.box(shoulder,490,-132,half*1.31,17,13,edge,3,.06,0,-s*.09)
    f.box(shoulder+s*half*.83,501,1,22,91,137,dark,5,0,0,-s*.26)
    f.mark('x',shoulder+s*(half*.83+12),s<0?-31:31,503,t.tag,46,white,s)
    if (scout) {
      f.panel('x',shoulder,108,[[12,524],[170,621],[214,577],[117,444],[45,456]],shade)
      f.panel('x',shoulder+s*55,7,[[61,525],[166,597],[184,577],[98,501]],edge)
    }
    if (heavy) {
      const hx=shoulder+s*18
      f.box(hx,543,5,238,189,277,dark,33,0,0,-s*.14)
      f.box(hx,565,2,231,166,289,body,30,0,0,-s*.14)
      f.box(hx,512,-140,179,39,23,black,6,0,0,-s*.14)
      for(let k=-1;k<=1;k++) f.box(hx+k*42,515-k*s*6,-154,24,19,9,edge,2,0,0,.27-s*.13)
      f.box(hx+s*111,573,1,21,96,196,ink,5,0,0,-s*.14)
      if(boss) {
        f.panel('x',hx+s*54,83,[[4,576],[76,784],[178,840],[144,553]],shade)
        f.box(hx+s*95,731,78,9,198,19,edge,2,.39)
        f.rod([hx,615,0],[hx,620,-172],54,black,8)
        f.rod([hx,620,-171],[hx,620,-177],34,optic,10,34,.7)
      }
    }
  }
  f.panel('z',-199,29,[[-63,504],[63,504],[47,388],[0,338],[-47,388]],gap)
  f.panel('z',-216,8,[[-31,472],[31,472],[25,404],[0,378],[-25,404]],optic,.65)
  f.box(0,439,-221,19,49,5,light,2,0,0,0,.81)
  // Rear-pack is modelled separately so flanking reads correctly from every direction.
  f.box(0,399,180,240,307,123,black,25,-.07)
  f.box(0,411,235,174,232,61,shade,15,-.04)
  f.box(0,442,269,123,80,14,ink,4)
  f.mark('z',278,-34,442,t.tag,54,white)
  for(let i=0;i<3;i++) f.box(0,379-i*20,270,101,9,8,i===0?optic:gap,2,0,0,0,i===0?.52:0)
  for(let s of [-1,1]){
    f.box(s*142,422,193,65,261,96,body,12)
    if(heavy) {
      f.rod([s*162,238,205],[s*162,652,205],73,dark,9)
      f.rod([s*162,509,205],[s*162,579,205],77,edge,9)
      f.rod([s*162,598,205],[s*162,658,205],75,body,9)
    }
  }
  if(sniper) {
    f.hull('y',[[544,410,294,0,-17,75],[620,397,366,0,-12,65],[671,358,321,0,-2,64]],shade)
    f.box(-123,540,212,139,258,47,shade,10,-.42,.14,-.27)
    f.box(130,448,219,104,294,39,body,8,-.34,.36,.22)
  }
  return f
}

function pelvis(t:Suit) {
  const f=new Forge(),b=t.bulk
  f.hull('y',[[-91,251*b,181,0,0,32],[-31,355*b,252,0,0,58],[86,358*b,238,0,0,47],[111,326*b,226,0,0,42]],dark)
  f.hull('y',[[25,369*b,273,0,-6,66],[90,374*b,271,0,-6,65]],black)
  f.box(0,52,-145,104,77,39,ink,8)
  f.box(0,52,-168,53,27,13,t.edge,3)
  for(let s of [-1,1]) {
    f.box(s*128*b,39,-121,89,112,61,rubber,9,-.08,-s*.32)
    f.box(s*128*b,68,-150,85,41,22,t.shade,6,-.08,-s*.32)
    f.box(s*179*b,13,24,59,149,123,t.body,10,-.11,0,s*.12)
  }
  return f
}

function thigh(t:Suit,s:number) {
  const f=new Forge(),b=t.bulk
  f.hull('y',[[-403,119*b,133,0,0,35],[-320,154*b,155,0,6,37],[-127,166*b,199,0,6,38],[-14,148*b,162,0,-1,38]],rubber)
  f.hull('y',[[-337,145*b,147,0,-8,36],[-238,166*b,177,0,-13,35],[-94,174*b,194,0,-4,38],[-61,163*b,169,0,1,32]],t.shade)
  f.box(0,-187,-93,109*b,202,45,t.body,15,-.064)
  f.box(s*74*b,-188,-21,27,191,113,dark,8,-.063)
  f.box(s*88*b,-178,-19,12,121,77,t.body,4,-.08)
  f.hull('y',[[-272,174*b,215,0,-8,41],[-231,180*b,219,0,-8,43]],black)
  f.box(0,-253,-121,67,20,13,steel,3)
  return f
}
function shin(t:Suit,s:number) {
  const f=new Forge(),b=t.bulk
  f.rod([-76*b,0,0],[76*b,0,0],69,dark,10)
  f.rod([75*b*s,0,0],[82*b*s,0,0],44,steel,8)
  f.hull('y',[[-416,107*b,132,0,0,28],[-298,116*b,131,0,0,32],[-125,149*b,151,0,9,44],[-39,126*b,111,0,7,31]],black)
  f.hull('y',[[-359,128*b,138,0,0,34],[-291,145*b,155,0,7,35],[-152,163*b,188,0,9,42],[-86,150*b,160,0,3,33]],t.shade)
  f.hull('y',[[-322,77*b,72,0,-46,15],[-209,126*b,88,0,-59,20],[-106,135*b,76,0,-62,22]],t.body)
  f.box(0,-185,-103,59*b,86,13,dark,4,.074)
  f.box(0,-185,-111,12,51,6,t.edge,2,.074)
  f.hull('y',[[-86,97*b,66,0,-69,17],[-18,164*b,69,0,-84,21],[46,141*b,52,0,-78,15],[68,91*b,42,0,-68,11]],t.heavy?t.body:ink)
  f.box(0,-4,-119,83,24,13,t.heavy?dark:t.edge,4)
  f.rod([0,-384,0],[0,-342,0],71,dark,9)
  return f
}
function foot(t:Suit) {
  const f=new Forge(),b=t.bulk
  f.hull('y',[[-91,174*b,288,0,-46,42],[-56,184*b,298,0,-46,41],[-18,167*b,271,0,-41,46],[37,149*b,176,0,-3,36],[66,134*b,147,0,-1,36]],rubber)
  f.hull('y',[[-94,173*b,287,0,-47,37],[-70,181*b,294,0,-46,39]],gap)
  f.hull('y',[[-62,177*b,146,0,-122,36],[-27,165*b,148,0,-122,37],[7,142*b,110,0,-101,34]],ink)
  f.box(0,-5,-93,126*b,39,61,t.shade,9,-.14)
  f.box(0,-35,94,87,34,21,t.body,5)
  return f
}

function upperArm(t:Suit) {
  const f=new Forge(), b=t.bulk
  f.hull('z',[[-342,108*b,103*b,0,0,25],[-215,136*b,136*b,0,0,35],[-63,153*b,142*b,0,0,41],[-7,135*b,128*b,0,0,35]],black)
  f.hull('z',[[-271,137*b,138*b,0,0,29],[-219,147*b,151*b,0,0,34],[-103,157*b,148*b,0,0,36]],t.shade)
  f.hull('z',[[-228,149*b,149*b,0,0,32],[-188,154*b,154*b,0,0,36]],t.body)
  f.rod([0,0,-303],[0,0,-362],64*b,dark,9)
  return f
}
function foreArm(t:Suit) {
  const f=new Forge(),b=t.bulk
  f.hull('z',[[-349,94*b,92*b,0,0,19],[-258,105*b,107*b,0,0,28],[-95,149*b,142*b,0,0,33],[-3,105*b,107*b,0,0,25]],rubber)
  f.hull('z',[[-273,117*b,108*b,0,0,24],[-128,162*b,144*b,0,0,35],[-72,155*b,148*b,0,0,35],[-45,122*b,126*b,0,0,27]],t.body)
  f.hull('z',[[-245,132*b,119*b,0,0,23],[-226,139*b,127*b,0,0,29]],t.edge)
  f.hull('z',[[-314,123*b,116*b,0,0,29],[-269,127*b,120*b,0,0,27]],ink)
  f.box(0,66,-145,61,24,129,dark,5,-.085)
  f.box(0,78,-145,18,9,75,t.optic,3,-.084,0,0,.22)
  return f
}

function fieldGun(t:Suit) {
  const f=new Forge(), length=t.gunLength
  const w=t.heavy?113:86
  f.box(0,0,-296,w,111,375,black,13)
  f.box(0,24,-396,w+11,66,259,ink,9)
  f.box(0,-67,-343,57,123,72,dark,8,-.15)
  f.box(0,-89,-481,w*.76,154,74,rubber,9,.17)
  f.box(0,-143,-493,w*.76+5,22,78,t.edge,4,.17)
  f.box(0,7,-95,82,88,161,dark,10)
  f.box(0,-16,-48,89,156,42,black,7)
  f.rod([0,0,-378],[0,0,-length+52],t.heavy?41:22,steel,10)
  const fore=t.scout?169:t.sniper?259:231
  f.box(0,-6,-470-fore*.5,w,92,fore,ink,11)
  f.box(0,28,-470-fore*.5,w+5,37,fore-10,t.shade,6)
  for(let s of [-1,1]){
    f.box(s*(w*.5+2),27,-368,6,13,129,t.edge,2)
    f.box(s*(w*.5+1),-6,-586,8,34,155,black,3)
    for(let q=0;q<4;q++) f.box(s*(w*.5+6),-6,-528-36*q,4,17,18,steel,1,-.21)
  }
  if(t.heavy) {
    f.rod([-107,-91,-486],[107,-91,-486],92,black,10)
    for(let s of [-1,1]){
      f.rod([s*107,-91,-486],[s*114,-91,-486],71,ink,10)
      f.rod([s*114,-91,-486],[s*116,-91,-486],35,t.edge,10)
    }
    f.rod([0,0,-630],[0,0,-length+47],72,dark,10)
    for(let i=0;i<4;i++) f.rod([0,0,-689-i*53],[0,0,-712-i*53],80,i===3?t.edge:black,10)
  }
  if(t.sniper) {
    f.box(0,69,-310,66,41,145,dark,6)
    f.rod([0,103,-135],[0,103,-490],46,black,12)
    f.rod([0,103,-408],[0,103,-541],59,dark,12)
    f.rod([0,103,-541],[0,103,-546],41,t.optic,12,41,.62)
    for(let i=0;i<4;i++) f.rod([0,0,-732-53*i],[0,0,-752-53*i],39,t.shade,8)
  } else {
    f.box(0,64,-337,69,21,178,dark,4)
    f.box(0,91,-338,53,53,61,black,7)
    f.box(0,94,-366,33,19,11,t.optic,3,0,0,0,.37)
  }
  const r=t.heavy?70:36
  f.ring(0,0,-length+51,102,r,r*.59,black,gap,10)
  f.ring(0,0,-length+24,14,r+3,r*.59,t.edge,black,10)
  // Trigger and support gloves are part of the weapon joint. Arm IK follows them.
  f.box(12,-81,-347,101,113,103,rubber,21,.09)
  f.box(-36,-76,-607,121,99,125,black,22,.16,-.08,.15)
  f.box(-72,-55,-626,61,76,93,dark,12,-.11)
  for(let i=0;i<3;i++) {
    f.box(-33,-49-23*i,-365,34,18,66,dark,4)
    f.box(32,-52,-639+29*i,46,71,24,ink,5,.06,.07,.13)
  }
  return f
}

function parts(t:Suit) {
  return {
    helmet:helmet(t).geometry(),body:torso(t).geometry(),hips:pelvis(t).geometry(),
    thighL:thigh(t,-1).geometry(),thighR:thigh(t,1).geometry(),
    shinL:shin(t,-1).geometry(),shinR:shin(t,1).geometry(),boot:foot(t).geometry(),
    upper:upperArm(t).geometry(),fore:foreArm(t).geometry(),gun:fieldGun(t).geometry()
  }
}
type Parts=ReturnType<typeof parts>
const pool=new Map<string,{parts:Parts;count:number}>()
const armZ=new THREE.Vector3(0,0,-1)
const clamp=(x:number)=>Math.min(1,Math.max(-1,x))

/** Positions are solved in hip space. Two-link legs keep the sole planted through the stance phase. */
export function createBot(kind:BotKind,ally:boolean) {
  const suit=team(kind,ally),key=kind+(ally?'+':'-')
  let cached=pool.get(key)
  if(!cached) {
    cached={parts:parts(suit),count:0}
    pool.set(key,cached)
  }
  cached.count++
  const geo=cached.parts,mat=paint(),helmet=paint()
  const root=new THREE.Group(),hips=child(root),body=child(hips)
  const hitMeshes:THREE.Mesh[]=[]
  root.name=(ally?'ally':'rival')+' / '+kind
  const joint=(parent:THREE.Object3D,g:THREE.BufferGeometry,x=0,y=0,z=0)=>{
    const model=new THREE.Mesh(g,g===geo.helmet?helmet:mat)
    model.position.set(x*.001,y*.001,z*.001)
    // Only static scenery belongs in the one-shot sun shadow map.
    parent.add(model)
    if(g!==geo.gun)hitMeshes.push(model)
    return model
  }
  const waist=joint(hips,geo.hips)
  joint(body,geo.body)
  const head=joint(body,geo.helmet,0,818,-30)
  const shoulder=suit.heavy?145:124
  const aim=joint(body,geo.gun,shoulder,522,0)
  const muzzle=child(aim,0,0,-suit.gunLength-2)
  muzzle.name='muzzle'
  const arms=[-1,1].map(s=>({
    s,upper:joint(body,geo.upper),fore:joint(body,geo.fore),
    anchor:new THREE.Vector3(s*.246*suit.bulk,.514,-.022),
    grip:s<0?new THREE.Vector3(-.071,-.084,-.597):new THREE.Vector3(.027,-.08,-.345)
  }))
  const upper=.409,lower=.414
  const legs=[-1,1].map(s=>{
    const thigh=joint(hips,s<0?geo.thighL:geo.thighR,s*107*suit.bulk)
    const knee=joint(thigh,s<0?geo.shinL:geo.shinR,0,-upper*1000)
    const foot=joint(knee,geo.boot,0,-lower*1000)
    return {s,thigh,knee,foot}
  })
  const dir=new THREE.Vector3(),seg=new THREE.Vector3(),bend=new THREE.Vector3()
  const wrist=new THREE.Vector3(),elbow=new THREE.Vector3(),qualityTint=new THREE.Color()
  const armBone=(bone:THREE.Mesh,a:THREE.Vector3,b:THREE.Vector3)=>{
    seg.subVectors(b,a)
    bone.position.copy(a)
    bone.scale.z=seg.length()/.341
    bone.quaternion.setFromUnitVectors(armZ,seg.normalize())
  }
  function update(state:BotState) {
    const {time,phase,pitch,kick,hit,death}=state
    const drop=smooth(.045,.888,death)
    const fallen=smooth(.7,1,death)
    const stumble=Math.sin(Math.PI*drop)
    const flinch=hit*(1-drop)
    const side=state.side??1
    const snap=state.headHit?1.65:1
    const impulse=kick*(1-drop)
    const speed=state.move*(1-drop)
    const stride=Math.sin(phase),height=Math.sin(phase*2)
    const rest=Math.sin(time*2.4)*.005*(1-speed)*(1-drop)
    const gait=(suit.heavy?.92:suit.scout?1.09:1)
    const bounce=(death>.82?Math.sin((death-.82)*Math.PI/.18):0)*.047
    const hipY=.858-.018*speed-.023*speed*Math.cos(phase*2)+rest-.63*drop+.017*stumble+bounce
    hips.position.set(.022*speed*stride+.065*stumble*side,hipY-.035*flinch,.32*drop+.043*flinch)
    waist.rotation.set(0,-.115*stride*speed,.04*speed*height)
    body.rotation.order='YXZ'
    body.rotation.set(
      -.036-.095*speed+.065*impulse+.19*flinch+1.558*drop+.081*stumble-bounce*2.3,
      .056*stride*speed+(.156*flinch+.18*stumble)*side,
      -.026*height*speed+(-.125*flinch+.21*stumble+.07*fallen)*side
    )
    head.rotation.set(pitch*.61*(1-drop)+.042+.115*speed+.09*impulse+.24*flinch*snap-.27*drop,-.048*speed*stride+.015*Math.sin(time*1.65)+.12*flinch*side*snap,.085*flinch*side+.28*drop)
    aim.position.y=.522+.005*speed*height+.005*Math.sin(time*2.4)-.094*drop
    aim.position.z=.052*impulse+.016*flinch
    aim.rotation.set(
      pitch*(1-drop)+.036+.095*speed+.041*impulse-.025*flinch+.016*speed*height-.18*drop,
      -.056*stride*speed+1.37*smooth(.1,1,drop),.035*speed*stride+.095*flinch-.83*drop
    )
    for(const arm of arms) {
      wrist.copy(arm.grip).applyQuaternion(aim.quaternion).add(aim.position)
      dir.subVectors(wrist,arm.anchor)
      const reach=dir.length()
      dir.multiplyScalar(1/Math.max(.0001,reach))
      bend.set(arm.s*(.58+drop*.67),-1+.72*drop,.08)
      bend.addScaledVector(dir,-bend.dot(dir)).normalize()
      const flex=Math.sqrt(Math.max(.0011,.342*.342-reach*reach*.25))
      elbow.copy(arm.anchor).addScaledVector(dir,reach*.5).addScaledVector(bend,flex)
      armBone(arm.upper,arm.anchor,elbow)
      armBone(arm.fore,elbow,wrist)
    }
    for(const leg of legs) {
      const {s,thigh,knee,foot}=leg
      const swing=Math.max(0,-s*Math.cos(phase))
      const lift=swing*swing*speed
      const ankleZ=s*(.115*(1-speed)*(1-drop)+.28*gait*stride*speed)-(.59+s*.102)*drop
      const ankleY=.094+.128*lift+.094*stumble*(s>0?1:.28)
      const h=hipY-ankleY
      const reach=Math.sqrt(h*h+ankleZ*ankleZ)
      const hipAngle=Math.atan2(-ankleZ,h)+Math.acos(clamp((upper*upper+reach*reach-lower*lower)/(2*upper*Math.max(reach,.001))))
      const kneeAngle=-Math.acos(clamp((reach*reach-upper*upper-lower*lower)/(2*upper*lower)))
      thigh.rotation.set(hipAngle,0,s*(.058*(1-drop)+.153*drop))
      knee.rotation.x=kneeAngle
      foot.rotation.set(-hipAngle-kneeAngle+.16*lift*s*Math.sin(phase)+.62*drop,-s*.106,-s*.04)
    }
    // Keep the dark visor, joints and armour seams readable during bursts.
    const shine=(state.flash??hit)**1.6,glow=state.qualityGlow??0
    qualityTint.set(state.qualityColor??0).multiplyScalar(glow)
    const bodyLight=shine*(state.headHit?.09:.43)
    mat.emissive.setRGB(bodyLight,bodyLight*.67,bodyLight*.52).add(qualityTint)
    const headLight=shine*(state.headHit?.88:.065)
    helmet.emissive.setRGB(headLight,headLight*.51,headLight*.1).add(qualityTint)
  }
  let gone=false
  function dispose() {
    if(gone) return
    gone=true
    mat.dispose();helmet.dispose()
    if(cached&&--cached.count===0) {
      Object.values(cached.parts).forEach(g=>g.dispose())
      pool.delete(key)
    }
  }
  update({dt:0,time:0,move:0,phase:0,pitch:0,kick:0,hit:0,death:0})
  return {root,muzzle,head,body,hitMeshes,joints:{hips,arms,legs},update,dispose}
}



