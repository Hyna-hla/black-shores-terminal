// One opponent, independent of the playable roster. Time is sampled, never accumulated.
const crabRects={
 shell:[4,4,819,496],
 body:[870,6,562,371],
 pincer:[4,506,655,289],
 jaw:[730,506,469,163],
 toe:[1340,506,173,255],
 eye:[1240,814,216,169],
 thigh:[354,814,335,158],
 arm:[4,814,299,136]
}
const crabAtlas=new Image()
let pendingCrab
function readyCrab(base=document.baseURI){
 if(!pendingCrab){
  crabAtlas.src=new URL('atlas/tide-crab.webp',base).href
  pendingCrab=crabAtlas.decode().catch(err=>{pendingCrab=null;throw err})
 }
 return pendingCrab
}
function crabIdle(t=0){
 const breath=sin(t*3.9)
 return {x:0,y:0,s:1,angle:0,t,walk:0,fold:0,ouch:0,shock:0,tilt:0,look:0,
   blink:band(t%3.4,2.05,2.139,2.23),lift:0,bob:4*breath,recoil:0,turn:0,
   wrist:[-314,-33+10*breath],slope:.22+.04*breath,gape:.44-.087*breath}
}
function paintCrab(c,p,capture){
 const {x,y,s,t,angle,walk,fold,shock,ouch,tilt,look,lift,bob,recoil}=p
 const mirror=(k,sign)=>sign===1?k:'far-'+k
 function part(k,name,px,py,w,h,ax=.5,ay=.5,r=0){
  loc(c,px,py,r,w/crabRects[k][2],h/crabRects[k][3],()=>{
   const rect=crabRects[k],dx=-ax*rect[2],dy=-ay*rect[3]
   if(capture)capture(k,name,c.getTransform().translate(dx,dy).toFloat64Array(),rect)
   c.drawImage(crabAtlas,...rect,dx,dy,rect[2],rect[3])
  })
 }
 function beam(k,name,a,b,d){
  const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)
  const w=l+.75*d
  part(k,name,a[0],a[1],w,d,.36*d/w,.5,Math.atan2(dy,dx))
 }
 // The front and back legs are phased in alternating tripods. Fold the knees before hiding the toes.
 function legs(side){
  for(let i=2;i>=0;i--){
   const fl=side<0?-1:1
   const phase=t*19+i*2.16+(fl<0?Math.PI:0)
   const a=[-11+fl*(49+i*21),52+5*i]
   const b=[-25+fl*(116+i*63)+walk*19*sin(phase),96-7*i+walk*11*cos(phase)]
   const tip=[b[0]+fl*(30+10*i)+walk*22*sin(phase),184-7*i-bob-walk*21*Math.max(0,cos(phase))]
   let dx=tip[0]-b[0],dy=tip[1]-b[1],d=Math.hypot(dx,dy)
   const joint='leg'+(side<0?'L':'R')+(i+1)
   beam('thigh',joint+'-base',a,b,58-i*4)
   part('toe',joint+'-tip',...b,-fl*(74-i*4),d*1.34,.69,.24,Math.atan2(dy,dx)-Math.PI*.5+.42*fl)
  }
 }
 function claw(top,slope,opening,k,sign,origin){
  const wrist=at(top,slope/rad,321*k)
  const end=at(wrist,slope/rad+90,124*k)
  const dx=end[0]-origin[0],dy=end[1]-origin[1]
  const d=Math.max(1,Math.hypot(dx,dy)),bend=limits(112-.223*d,25,89)*(sign===1?1:.57)
  const elbow=[(origin[0]+end[0])*.5+dy/d*bend,(origin[1]+end[1])*.5-dx/d*bend]
  beam('arm',mirror('upper',sign),origin,elbow,sign===1?83:54)
  beam('arm',mirror('fore',sign),elbow,end,sign===1?76:52)
  loc(c,...top,slope,k,k,()=>{
   part('jaw',mirror('jaw',sign),172,198,469,163,.87,.44,-opening)
   part('pincer',mirror('pincer',sign),-298,-22,655,289,0,0)
  })
 }
 loc(c,x,y,angle,s,s,()=>{
  const shellX=105-101*fold+9*recoil, shellY=-81+76*fold+6*sin(t*3.9-.62)
  const shellTilt=-.064+.032*sin(t*3.9-.33)+tilt-.15*ouch
  part('shell','shell',shellX,shellY,610-87*fold,387-48*fold,.5,.5,shellTilt+p.turn)
  if(fold>.9999)return
  const pull=ramp(fold,0,.66),hide=ramp(fold,.41,.985),duck=ramp(fold,.22,.93)
  const reach=1-.28*pull
  loc(c,-80*duck+139*hide,32*duck,0,reach,reach,()=>{
   if(pull<1)loc(c,-9*pull,-23*pull,0,1-.79*pull,1-.73*pull,()=>{
    legs(-1);legs(1)
   })
   if(pull<1)loc(c,0,0,0,-1,1,()=>{
    claw([-227+201*pull,-41-41*lift+7*sin(6*t)+95*pull],.59+lift*.4+.12*cos(t*5)+pull,.39+.19*sin(t*8),.322-.151*pull,-1,[-24,26])
   })
   // The eyelids and cheeks lead the shell's recoil by a few frames.
   loc(c,-67+23*ouch,6-13*look+13*ouch,look*.151-ouch*.102,1+.036*ouch,1-.065*ouch,()=>{
    part('body','body',0,0,357,235)
    for(let j of [-1,1]){
     let xx=-10+j*51-6*look,yy=-22-16*look+5*ouch
     const k=1-p.blink
     if(k>.126)part('eye',j===1?'eyeR':'eyeL',xx,yy,j*(83+5*shock),(63+13*shock)*k,.5,.5,-j*.11*shock)
     else inkShape(c,'M'+(xx-31)+' '+(yy-4*j)+'q30 '+(ouch>0?18:-15)+' 62 0',null,'#ffdc89',7)
    }
   })
   if(duck<1)claw([p.wrist[0]+201*pull,p.wrist[1]+83*pull],p.slope-.63*pull,p.gape-.26*pull,.566-.261*duck,1,[32,60])
  })
  // Use the actual lip of the illustrated shell as an occluder.
  if(fold>.28)loc(c,shellX,shellY,shellTilt,(610-87*fold)/819,(387-48*fold)/496,()=>{
   c.translate(-409.5,-248)
   const mask=new Path2D('M0 0H819V496H0Z M102 474Q30 388 43 325Q59 246 121 241C218 229 331 359 301 476Q215 422 102 474Z')
   c.save();c.clip(mask,'evenodd');c.globalAlpha*=ramp(fold,.28,.625)
   c.drawImage(crabAtlas,...crabRects.shell,0,0,819,496)
   c.restore()
   if(hide>0){
    c.globalAlpha*=ramp(hide,.17,.948)
    c.drawImage(crabAtlas,...crabRects.shell,0,0,819,496)
   }
  })
 })
}
// Anchor the upper claw at the sole of the actual shoe, including its animated perspective.
function solePoint(j,p){
 const shoe=at(j.R.F,p.toe[1],94*p.depth*.20)
 return at(shoe,p.toe[1]+90,66*p.depth*.70)
}
function guardPose(j,actor,u){
 const t=u*6,g=crabIdle(t),enter=ramp(u,.331,.455),raise=ramp(u,.382,.512)
 const press=band(u,.543,.563,.643),relax=band(u,.621,.699,.74)
 const kick=ramp(u,.709,.758),exit=limits((u-.758)/.103)
 const hit=band(u,.743,.764,.836),lock=ramp(u,.535,.554)
 const shoe=solePoint(j,actor)
 const travel=825*(1-enter)+309*(1-enter)**4+300*exit**3
 g.x=1147+travel+47*press-61*relax+200*kick+exit*826
 g.y=744+52*(1-enter)+35*press-14*relax-45*kick-179*sin(exit*Math.PI)+86*exit
 g.s=.97+.089*raise
 g.angle=-.036+.068*press-.040*relax+.13*kick+exit*1.29
 g.walk=1-enter;g.ouch=press+hit;g.lift=raise-.54*press;g.look=raise*.77
 g.tilt=.15*band(u,.557,.594,.676)-.114*relax+.19*kick
 g.recoil=press+kick
 g.blink=band(u,.536,.559,.647)+ramp(u,.742,.758)
 const braced=[lerp(949,817,raise),lerp(844,804,raise)]
 const leadX=lerp(braced[0]+travel,shoe[0],lock)+exit*948+300*exit**3
 const leadY=lerp(braced[1],shoe[1]+4,lock)-202*sin(exit*3.14159)+146*exit
 const dx=(leadX-g.x)/g.s,dy=(leadY-g.y)/g.s
 g.wrist=[cos(g.angle)*dx+sin(g.angle)*dy,cos(g.angle)*dy-sin(g.angle)*dx]
 g.slope=lerp(.12*raise+.058,actor.toe[1]*rad+.045,lock)-g.angle+.91*exit
 g.gape=.37+.1*raise-.15*lock-.16*press+.15*hit
 return g
}
function streetPose(u){
 const g=crabIdle(6.2*u),enter=ramp(u,.363,.522),watch=ramp(u,.503,.603)
 const flinch=band(u,.575,.615,.658),fold=ramp(u,.596,.672)
 const knock=limits((u-.687)/.156),crush=band(u,.685,.703,.748)
 const step=1-enter
 g.x=1298+603*step-53*watch+109*flinch+knock*697+235*knock**3
 g.y=764+7*step*cos(124*u)-27*flinch+14*crush-499*sin(knock*Math.PI)+84*knock
 g.s=.62-.022*crush
 g.walk=step;g.shock=watch;g.lift=watch;g.look=watch;g.ouch=crush
 g.blink=ramp(u,.607,.632);g.tilt=-.19*watch+.11*flinch
 g.wrist=[-289+27*watch,-24-62*flinch+step*13*cos(96*u)]
 g.slope=.29+.34*watch
 g.gape=.43+.27*flinch
 g.angle=-.028+.028*step*cos(u*96)-.139*flinch
 g.turn=7.7*knock
 g.fold=fold
 return g
}
function sceneCrab(c,g,clear){
 if(!clear){
  const z=limits(1-(754-g.y)/536)
  spot(c,g.x,g.s>.8?942:882,456*g.s*z,'#060b1a',.89*z,.18)
  spot(c,g.x-159*g.s,g.s>.8?947:883,235*g.s*z,'#080714',.69*z,.15)
 }
 paintCrab(c,g)
}
