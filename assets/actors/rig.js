// 1000 unit rig. Left and right are screen sides. Angles clockwise from +X.
// [eye centre %X,%Y, width,height], [back X centre,Y top,width,height],
// [neck fraction, costume width,height], [stance, torso tilt, head tilt, LU,LL,RU,RL]
const Fit = [null,
[[60,74,441,424],[0,-296,338,335],[.60,266,260],[71,-5,5,133,150,48,-22]],
[[46,74,451,431],[76,-352,371,429],[.54,269,231],[82,-3,-5,126,162,66,123]],
[[59,72,457,438],[-33,-345,422,445],[.55,275,287],[73,4,-6,114,144,48,-35]],
[[63,63,466,447],[-31,-313,407,433],[.51,246,275],[43,-3,9,113,15,65,164]],
[[52,71,437,442],[0,-324,369,383],[.57,285,271],[41,5,-9,132,112,49,62]],
[[57,72,408,410],[-21,-320,346,408],[.54,229,239],[98,7,-8,137,171,56,-26]],
[[63,82,388,373],[-27,-327,336,319],[.51,199,215],[111,3,-6,126,114,56,-29]],
[[46,53,456,469],[8,-281,461,445],[.50,249,295],[38,-4,6,112,105,50,63]],
[[56,69,485,438],[-26,-340,435,479],[.56,260,278],[88,5,-4,128,167,46,13]],
[[60,64,403,358],[-26,-277,361,367],[.56,248,271],[73,0,7,122,146,37,-40]],
[[54,64,482,460],[-26,-291,419,385],[.55,276,255],[91,4,-7,123,135,58,-26]],
[[59,70,424,428],[0,-303,417,438],[.59,235,241],[57,9,-11,139,162,75,208]],
[[54,63,450,416],[-40,-301,391,431],[.55,234,255],[88,0,-3,114,4,68,186]],
[[57,52,436,446],[-8,-267,381,422],[.51,206,288],[31,-1,3,106,34,70,148]],
[[62,62,393,394],[-14,-284,338,327],[.50,240,297],[29,2,11,110,114,81,110]],
[[57,78,404,418],[0,-316,359,322],[.53,218,211],[71,5,-7,149,46,42,144]],
[[57,80,411,413],[-29,-278,363,356],[.49,239,230],[109,10,-7,133,170,62,29]],
[[57,69,470,439],[-64,-296,356,477],[.52,222,308],[63,-2,5,121,10,56,172]],
[[60,67,411,411],[-22,-283,390,396],[.48,217,253],[92,-3,0,120,116,54,32]],
[[58,68,457,456],[0,-316,410,426],[.52,245,275],[75,5,5,128,111,61,48]],
[[60,70,448,430],[-14,-308,400,411],[.53,238,260],[34,0,-5,114,25,69,162]],
[[57,68,457,450],[-31,-305,415,433],[.51,233,247],[79,-4,7,143,47,45,136]],
[[58,65,464,455],[3,-348,397,411],[.46,230,264],[87,2,-6,136,148,65,38]]
]
const rad=Math.PI/180,turn=(a,b)=>((b-a+900)%360)-180
const at=([x,y],angle,length)=>[x+Math.cos(rad*angle)*length,y+Math.sin(rad*angle)*length]
const lerp=(a,b,t)=>a+(b-a)*t
const limits=(x,min=0,max=1)=>Math.min(max,Math.max(min,x))
const smooth=x=>{x=limits(x);return x*x*(3-2*x)}
const ramp=(t,a,b)=>smooth((t-a)/(b-a))
function world(p,x,y){
 const a=rad*p.tilt
 return [p.x+x*Math.cos(a)-y*Math.sin(a),p.y+x*Math.sin(a)+y*Math.cos(a)]
}
const Segments={
 upper:[.733,.231,.256,.745,48], fore:[.17,.646,.843,.36,44],
 thighL:[.705,.221,.293,.8,65], thighR:[.298,.212,.676,.775,65],
 calf:[.526,.212,.457,.819,55]
}
const corrections={
 2:{fore:[.156,.572,.838,.367,61]},3:{fore:[.172,.681,.81,.33,50]},
 5:{fore:[.184,.701,.798,.266,64]},6:{thighR:[.287,.231,.724,.753,68]},
 7:{calf:[.479,.199,.462,.783,66]},13:{upper:[.735,.235,.295,.741,53]},
 16:{upper:[.795,.181,.232,.794,57]},19:{upper:[.749,.214,.403,.744,58]},
 20:{upper:[.844,.334,.19,.699,59]},21:{upper:[.792,.664,.234,.304,53]},23:{fore:[.226,.672,.794,.338,77]}
}
const handProps={1:[102,92,.17,.79,8],2:[57,51,.83,.82,139],3:[74,82,.162,.855,40],4:[96,107,.159,.70,10],10:[83,56,.18,.75,14],19:[227,140,.14,.8,31],21:[126,135,.19,.67,7]}
function jointMap(n,p){
 const neck=world(p,0,-156),head=world(p,10,-211), joints={neck,head}
 for(let j=0;j<=1;j++){
  let side=j?'R':'L',sign=j?1:-1, A=world(p,sign*53,-126)
  let B=at(A,p.arm[2*j],72),C=at(B,p.arm[2*j+1],78)
  let palm=p.arm[2*j+1]+p.wrist[j]
  // Stop the long blade at ground contact and turn the wrist out during a kneel.
  if(j&&n===19){
    const down=turn(0,palm),limit=Math.asin(limits((876-C[1])/229,0,1))/rad
    palm=down>limit&&down<170?limit:down
  }
  const H=world(p,sign*40,-4),F=[500+p.travel+sign*Fit[n][3][0]+p.feet[j*2],836+p.feet[2*j+1]+p.air]
  let dx=F[0]-H[0],dy=F[1]-H[1],dist=Math.hypot(dx,dy)
  // Two equal links. Keep the ankle locked on the floor, bias the knee towards travel.
  let bend=Math.sqrt(Math.max(0,86.8*86.8-dist*dist/4))
  const K=[(F[0]+H[0])*.5+bend*dy/dist,(F[1]+H[1])*.5-bend*dx/dist]
  if(n===21&&j&&p.strike)for(let l=0;l<2;l++){
   K[l]=lerp(K[l],H[l]+p.strike.knee[l],p.strike.w)
   F[l]=lerp(F[l],H[l]+p.strike.foot[l],p.strike.w)
  }
  const held=heldAngle(n,j,palm)
  const grip=n===19&&j?at(C,held,223):at(C,held+([1,3,4,21].includes(n)&&j?-46:0),j&&handProps[n]?72:43)
  joints[side]={A,B,C,palm,H,K,F,grip}
 }
 if(n===3)joints.sword=bladeMotion(joints,p)
 return joints
}
function heldAngle(n,j,d){
 if(!j)return d
 if(n===21)return -14+18*Math.sin(d*rad)
 if(n===4)return -8+22*Math.sin(d*rad)
 if(n===3)return -9+31*Math.sin(d*rad)
 if(n===1)return Math.sin(d*rad)*29
 return d
}
function drawActor(c,a,p,opt={}){
 if(a.num===21&&p.kind>=1&&p.kind<=3)return cinderAction(c,a,p,opt)
 if(a.num===23)return relishAction(c,a,p,opt)
 return paintPuppet(c,a,p,opt)
}
function paintPuppet(c,a,p,opt={}){
 const n=a.num,[front,bk,torso]=a.variant?[[60,70,451,431],[-17,-311,427,450],[.48,217,249]]:Fit[n],J=jointMap(n,p),{neck,head}=J, parts=a.parts
 const save=()=>c.save(),restore=()=>c.restore()
 function draw(k,x,y,w,h){
  const q=parts[k];if(q)c.drawImage(a.bitmap,...q.rect,x,y,w,h)
 }
 function pivot(k,x,y,ax,ay,w,h,theta){
  save();c.translate(x,y);c.rotate(theta*rad);draw(k,-w*ax,-h*ay,w,h);restore()
 }
 function link(k,A,B,config){
  let [ax,ay,bx,by,d]=config
  const r=parts[k],sx=(bx-ax)*r.width,sy=(by-ay)*r.height
  const dx=B[0]-A[0],dy=B[1]-A[1]
  const long=Math.hypot(dx,dy)/Math.hypot(sx,sy)
  const short=(k.endsWith('R')&&(k.startsWith('thigh')||k.startsWith('calf'))?p.depth||1:1)*d/(Math.min(r.height,r.width)*(k.startsWith('calf')?.81:k.startsWith('thigh')?.68:k.startsWith('fore')?.76:.66))
  save();c.translate(...A);c.rotate(Math.atan2(dy,dx));c.scale(long,short);c.rotate(-Math.atan2(sy,sx))
  draw(k,-ax*r.width,-ay*r.height,r.width,r.height);restore()
 }
 const seg=k=>corrections[n]?.[k]||Segments[k]
 function leg(k,j){
  let {H,K,F}=J[k]
  link('thigh'+k,H,K,seg('thigh'+k));link('calf'+k,K,F,seg('calf'))
  const w=[7,19,21,23].includes(n)?94:88
  const perspective=j?(p.depth||1):1
  pivot('foot'+k,...F,.36,.237,w*perspective,66*perspective,p.toe[j])
 }
 function arm(k,j,handOnly=false){
  const {A,B,C,palm}=J[k]
  if(!handOnly){link('upper'+k,A,B,seg('upper'));link('fore'+k,B,C,seg('fore'))}
  if(n===3&&j===0&&!handOnly)return
  if(j&&n===21&&(p.empty||a.variant)){
   pivot(a.variant?'handR':'handL',...C,.2,.54,57,47,Math.min(145,Math.max(-68,palm)));return
  }
  const [w,h,x,y,t]=(j&&handProps[n])||[58,45,.2,.59,8]
  pivot('hand'+k,...C,x,y,w,h,heldAngle(n,j,palm)+t)
 }
 function headFrame(){
  save();c.translate(...neck);c.rotate(rad*(p.head+p.tilt));c.scale(1.106,1.106)
 }
 function headBack(){
  headFrame()
  let [cx,top,w,h]=bk
  pivot('back',cx,top+h*.35,.5,.35,w,h,p.lag)
  if(parts.halo)pivot('halo',6,-336+p.float,.5,.5,288,103,p.lag*1.4)
  restore()
 }
 function headFront(){
  headFrame()
  const [cx,cy,w,h]=front
  const x=15-w*cx/100,y=-54-h*cy/100
  draw('face',-98,-201,228,208)
  for(const [key,[base,ax,ay]] of Object.entries(a.cuts)){
   let r=parts[key],u=parts[base],sx=w/u.width,sy=h/u.height
   const X=x+(r.source[0]-u.source[0]+r.width*ax)*sx,Y=y+(r.source[1]-u.source[1]+r.height*ay)*sy
   pivot(key,X,Y,ax,ay,r.width*sx,r.height*sy,p.fringe+(key==='ahoge'?p.curl:p.lag*(key.endsWith('L')?.85:1.05)))
  }
  function eye(s){
   let sign=s==='L'?-1:1,xx=15+sign*49+p.look,yy=-54+p.nod
   if(p.lid>.13){
    let eh=49*p.lid
    draw('eye'+s,xx-31,yy-eh*.5,62,eh)
   }else{
    c.beginPath();c.moveTo(xx-23,yy+1);c.quadraticCurveTo(xx,yy+(p.smile?-23:14),xx+23,yy)
    c.strokeStyle='#39253b';c.lineWidth=6;c.lineCap='round';c.stroke()
   }
  }
  eye('L');eye('R')
  pivot('front',15,-137,cx/100,(-137-y)/h,w,h,p.fringe)
  if(n===10){save();c.globalAlpha*=.71;eye('L');restore()}
  restore()
 }
 headBack()
 const behindBlade=n===3&&(p.sheathed||(p.kind===3&&p.phase>.305&&p.phase<.935)||
   (p.kind===2&&p.phase>.29&&p.phase<.926)||(p.kind===1&&p.phase>.25&&p.phase<.87))
 if(behindBlade){
  const sw=J.sword
  pivot('sword',sw.x,sw.y,.5,.858,96*sw.scale,500*sw.scale,sw.deg)
 }
 leg('L',0);if(!p.strike)leg('R',1)
 if(p.behind)arm('L',0)
 pivot('body',...neck,torso[0],.076,torso[1],torso[2],p.tilt)
 if(!p.behind&&n!==23&&n!==14)arm('L',0)
 if(!p.near)arm('R',1)
 headFront()
 if(n===3){
  const sw=J.sword
  if(!behindBlade)pivot('sword',sw.x,sw.y,.5,.858,96*sw.scale,500*sw.scale,sw.deg)
  arm('L',0,true)
 }
 if(n===23||n===14)arm('L',0)
 if(p.near)arm('R',1)
 if(p.strike)leg('R',1)
 if(opt.bones){
  c.strokeStyle='#81ffe9';c.fillStyle='#23495a';c.lineWidth=3
  for(const id of ['L','R']){
   const j=J[id]
   for(const chain of [[j.H,j.K,j.F],[j.A,j.B,j.C,j.grip],[neck,j.A,j.H,neck]]){
    c.beginPath();for(const pt of chain)c.lineTo(...pt);c.stroke()
    for(const pt of chain){c.beginPath();c.arc(...pt,7,0,Math.PI*2);c.fill();c.stroke()}
   }
  }
 }
 return J
}
