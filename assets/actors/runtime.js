const registry=new Map(actors.map(a=>[a.id,a]))
const actions=['idle','attack','skill','ultimate','defeat','victory']
const cue=[null,.435,.541,.665,null,null]
function movement(k){
 const m=typeof k==='number'?k:actions.indexOf(k)
 if(!Number.isInteger(m)||m<0||m>=6)throw RangeError('Unknown motion '+k)
 return m
}
async function load(id,options={}){
 const original=registry.get(id)
 if(!original)throw Error('Unknown actor '+id)
 const a={...original},b=new Image()
 b.src=new URL(a.img,options.base||here).href
 await b.decode();a.bitmap=b
 if(a.num===3)await skyReady
 if(a.num===21||a.num===23)await readyCrab(options.base||here)
 const s=spec(a.num)
 const data=actions.map((key,m)=>{
   const d=duration(a.num,m)
   const custom=a.num===21?cinderCue[m]:a.num===23?[[],[.47],[.222,.367,.506,.64],[.687],[],[]][m]:null
   const events=(custom||((cue[m]===null)?[]:[a.num===3&&m===3?.81:cue[m]])).map(t=>t*d)
   return {key,name:s.names[m],duration:d,contact:events[events.length-1]??null,events}
 })
 function inspect(key,time){
  const m=movement(key),length=data[m].duration
  const finite=Number.isFinite(time)?Math.max(0,time):0
  const ratio=finite/length
  const u=m===0?ratio%1:limits(ratio)
  return {u,m,ended:m>0&&ratio>=1,length,contact:data[m].contact}
 }
 function draw(ctx,key='idle',time=0,options={}){
  if(!a.bitmap)throw Error('Actor released')
  const {m,u,ended,contact}=inspect(key,time)
  const p=sample(a,m,u)
  // Interactive movement is layered onto the idle track before solving the knees and elbows.
  if(m===1&&options.part>1){
    const beat=Math.sin(Math.PI*u)
    if(options.part===2){
      p.tilt-=7*beat;p.head+=5*beat;p.arm[2]+=27*beat;p.arm[3]+=18*beat
      p.feet[0]-=16*beat;p.feet[2]+=13*beat
    }else{
      const up=Math.sin(Math.PI*Math.min(1,u*1.35))
      p.air-=53*up;p.tilt+=(u-.45)*33*beat;p.arm[2]-=27*beat;p.arm[3]-=31*beat
      p.feet[1]-=26*up;p.arm[0]+=24*beat
    }
  }
  if(options.run!==undefined&&m<2){
    const stride=Math.sin(options.run),lift=Math.cos(options.run)
    p.y-=9*Math.abs(lift);p.tilt+=5;p.lag+=7
    for(let i=0;i<2;i++){
      const side=i?-1:1
      p.feet[i*2]+=side*stride*43
      p.feet[i*2+1]-=Math.max(0,side*lift)*39
      p.toe[i]+=side*stride*13
      if(!m)p.arm[i*2]-=side*stride*16
    }
  }
  if(m===0&&options.jump!==undefined){
   const lift=limits(options.jump),squash=(1-lift)**5
   p.y+=21*squash;p.tilt+=4*lift-5*squash;p.head-=5*lift
   p.feet[0]-=20*lift;p.feet[1]-=28*lift;p.feet[2]+=16*lift;p.feet[3]-=56*lift
   p.toe[0]-=11*lift;p.toe[1]+=17*lift
   p.arm[0]+=31*lift;p.arm[2]-=35*lift;p.arm[3]-=19*lift
   p.lag+=6*lift-8*squash;p.curl-=9*lift
  }
  if(m===0&&options.lean){
   const lean=limits(options.lean,-1,1)
   p.tilt+=9*lean;p.head-=5*lean;p.lag-=7*lean;p.curl-=10*lean
   p.arm[0]+=19*lean;p.arm[2]+=15*lean
  }
  // A field controller can author a pose in rig coordinates before IK.
  // The returned hand/foot sockets then use exactly the pose being painted.
  if(options.pose)options.pose(p)
  const {x=0,y=0,height=220,effects=true,bones=false,facing=1}=options
  const scale=height/a.idleHeight,sign=facing===-1?-1:1
  const worldPoint=([xx,yy])=>[x+(xx-500)*sign*scale,y+(yy-886)*scale]
  ctx.save()
  let J
  try{
   ctx.translate(x,y);ctx.scale(sign*scale,scale);ctx.translate(-500,-886)
   if(effects&&m===3)chamber(ctx,a,p,u,jointMap(a.num,p))
   if(effects&&m===2&&a.num===3)swordEffects(ctx,a,p,m,u,jointMap(a.num,p),true)
   J=drawActor(ctx,a,p,{bones,effects})
   if(effects)gestures(ctx,a,p,m,u,J)
  }finally{ctx.restore()}
  return {ended,contact,head:worldPoint(J.head),rightHand:worldPoint(J.R.C),leftHand:worldPoint(J.L.C),tip:worldPoint(source(a.num,J,m,u)),feet:[worldPoint(J.L.F),worldPoint(J.R.F)]}
 }
 function scene(ctx,key='ultimate',time=0,options={}){
  if(!a.bitmap)throw Error('Actor released')
  const {m,u,ended,contact}=inspect(key,time)
  ctx.save()
  try{ctx.resetTransform();renderScene(ctx,a,m,u,options)}
  finally{ctx.restore()}
  return {ended,contact}
 }
 return {id:a.id,name:a.name,motions:data,colors:s.colors,symbol:s.symbol,draw,scene,release(){a.bitmap=null;b.removeAttribute('src')}}
}
// The wind-up, claw sweep and retreat use the same articulated rig as the films.
function enemy(ctx,t,{x,y,height,raise=0,strike=0,hurt=0,fold=0,enter=0}){
 const g=crabIdle(t)
 const s=height/480
 Object.assign(g,{s,x:x+s*(440*enter+37*hurt-97*strike),y:y-s*(184+34*raise-19*strike+17*hurt),
   walk:enter>0?1:0,fold,lift:raise,ouch:hurt,look:raise,shock:strike,
   tilt:.1*raise-.09*strike,angle:.12*raise-.14*strike+.07*hurt,
   gape:.38+.31*raise-.3*strike,slope:.2+.66*raise-.56*strike,
   wrist:[-282+74*raise-147*strike,-48-119*raise+80*strike]})
 g.blink=Math.max(g.blink,hurt)
 paintCrab(ctx,g)
}
// Loaded only when entering the manual expedition. Reuse decoded textures across runs.
let harborRequest
function harborArt(){
 if(!harborRequest)harborRequest=Promise.all(['atlas/harbor.png','atlas/wardens.png'].map(async file=>{
   const img=new Image()
   img.src=new URL(file,here).href
   await img.decode()
   return img
 })).then(([port,wardens])=>({port,wardens})).catch(err=>{harborRequest=null;throw err})
 return harborRequest
}
root.IslandActors=Object.freeze({load,harborArt,roster:actors.map(a=>({id:a.id,name:a.name})),actions,
 coast,enemy,prepareEnemy:()=>readyCrab(here)})
