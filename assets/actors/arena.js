const actions=['idle','attack','skill','ultimate','defeat','victory']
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
