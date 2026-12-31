import {screen} from './cover'
import {Builder,type Arena} from './schema'

export const wallZ=18,plateSize=3.6
// The shooter looks toward +Z, so A (left) is on the +X side.
export function sheetAt(x:number,y:number,z:number){
  return Math.abs(z-wallZ)<.0001&&Math.abs(x)<1.5*plateSize&&y>=.05&&y<=.05+plateSize?
    Math.floor(1.5-x/plateSize):-1
}

// Flush printed rings. World dimensions stay meaningful through the scope
// and all the ink sits behind the impact stamps, even at a grazing angle.
function plate(b:Builder,x:number,z:number,depth:number){
 const a=z+depth/2+.001,y=1.102
 const accent=depth<.1?0x70efdc:0xffb06e,ink=0x152f40,mark=0x91abb1
 const line=(u:number,v:number,w:number,h:number,c:number)=>b.box(x+u,v,a,w,h,.001,c,0,0,0,true)
 const ring=(r:number,thick:number,c:number)=>{
   const pt=(i:number,s:number):[number,number,number]=>[x+Math.cos(i*Math.PI/24)*s,y+Math.sin(i*Math.PI/24)*s,a+.001]
   for(let i=0;i<48;i++){
     b.tri(pt(i,r),pt(i+1,r),pt(i,r-thick),c,true)
     b.tri(pt(i+1,r),pt(i+1,r-thick),pt(i,r-thick),c,true)
   }
 }
 ring(.303,.012,mark);ring(.203,.009,mark);ring(.103,.014,accent)
 line(0,y,.048,.048,accent)
 for(const s of [-1,1]){
   line(s*.273,y,.232,.012,accent);line(0,y+s*.267,.012,.219,accent)
   line(s*.78,y,.45,.012,mark)
   for(let n=0;n<5;n++)line(s*(.6+n*.1),y,.012,n%2?.048:.09,mark)
   line(s*.985,.37,.084,.36,accent)
   line(s*.872,.697,.31,.021,ink)
   for(let n=0;n<3;n++)line(s*(.74+n*.12),1.431,.074,.032,accent)
 }
 const side=Math.sign(x)
 // Offset the stencil toward the open side of each lane, clear of the
 // rifle's reflex sight when arriving at the firing line.
 b.text(x+side*.45,.39,a+.001,.928,.29,depth<.1?'06 CM':'60 CM',0xe2edf0,0,0,ink)
 for(let i=0;i<8;i++)line(-side*(.15+i*.101),.39,.047,i%2?.151:.225,mark)
}

// An open coastal test quay with three independently moving carriages.
export function rangeMap():Arena{
 const ink=0x172e41,steel=0x425f72,trim=0x9fb4bf,snow=0xdde9ec,signal=0xd4ff36,sea=0x0f7488,orange=0xff8146
 const b=new Builder({
  id:'range',name:'校准靶场',en:'CALIBRATION',desc:'近、中、远三段靶道',tip:'瞄准头盔，对照伤害与弹孔。',
  size:[27,38],palette:{sky:0x3e9fdf,horizon:0xe2f7ff,fog:0xa5ceda,sun:0xffffec,ambient:0xd3edff,ground:0x677d89,accent:signal,light:[-18,44,29]},
  a:[[0,14]],b:[[0,6.5],[-3.6,6.5],[3.6,6.5],[-3.3,-.7],[3.3,-.7],[0,-6],[-7.2,-11],[7.2,-11]],
  sites:[[0,0]],pickups:[],vista:[[9,7,17],[0,0,-2],60]
 })
 // Side lanes compare two known thicknesses with an unobstructed headshot.
 for(const sign of [-1,1]){
   const depth=sign<0?.06:.6,x=sign*3.05,z=7.65
   screen(b,x,z,2.3,depth,0)
   plate(b,x,z,depth)
 }
 const half=Math.PI/2
 b.box(0,-.65,0,60,.65,68,ink)
 b.box(0,-1.85,0,360,.2,360,0x337997)
 for(let i=-4;i<=4;i++){
   const x=i*3
   b.solid(x,-18.25,2.98,1.32,7,i%2===0?steel:ink,'metal')
   b.box(x,4.44,-17.5,2.83,4.26,.12,i%2?sea:steel)
   b.box(x,1.25,-17.48,2.85,.15,.13,signal,0,0,0,true)
   b.box(x,6.65,-17.46,2.79,.12,.1,snow,0,0,0,true)
   for(const d of [-1,1])b.box(x+d*1.38,4.4,-17.43,.06,4.1,.06,trim)
 }
 b.box(0,5.13,-17.24,11.8,2.18,.29,ink)
 b.text(0,5.14,-17.05,10.1,1.13,'B S   /   R A N G E   0 8',signal)
 for(const side of [-1,1]){
   b.solid(side*13.05,0,.88,38,1.1,steel,'metal')
   for(let j=-3;j<=3;j++){
     const z=j*5.5
     b.box(side*13,3.8,z,.86,7.6,.52,ink)
     b.box(side*12.54,4.3,z,.07,3.7,.33,trim)
     b.box(side*12.46,3.8,z,.1,1.5,.15,signal,0,0,0,true)
     b.box(side*13,1.64,z,.25,.2,5.5,ink)
     b.box(side*13,1.62,z,.13,.1,5.45,orange)
     b.line([side*13,7.18,z],[side*9.5,8.55,z],.15,steel)
     if(side===1){
       b.box(0,8.6,z,26.8,.36,.63,steel)
       for(let k=-2;k<=2;k++)b.box(k*4.5,8.37,z,3.47,.1,.22,snow,0,0,0,true)
     }
   }
   for(let j=0;j<8;j++){
     const x=side*(24+Math.cos(j)*5),z=18-j*7
     b.box(x,1.2+j%3,z,4,5+2*(j%3),3.4,j%2?trim:steel)
     b.box(x,3.23+2*(j%3),z,4.1,.32,3.52,sea)
   }
   for(let k=0;k<44;k++)b.box(side*11.4,.026,17-k*.78,.63,.036,.21,orange,.32*side)
   b.solid(side*8.5,13.5,4.8,1.2,.9,steel,'metal')
   b.box(side*8.5,.94,13.5,4.91,.08,1.27,snow)
   b.box(side*8.5,.62,14.13,4.2,.07,.08,signal,0,0,0,true)
   b.box(side*10.1,5,-17.2,3.93,2,.28,ink)
   b.text(side*10.1,5,-16.99,3.16,1.2,side===1?'R  /  04':'L  /  04',snow)
 }
 for(const z of [6.5,-.7,-6,-11]){
   const d=Math.round(14-z)
   b.box(0,.012,z,21,.02,.07,snow)
   for(const side of [-1,1]){
     b.text(side*9.6,.033,z+.83,1.68,.81,d+' M',snow,0,-half,ink)
     b.text(side*12.34,3.62+(d-15)*.087,z,2.97,.91,d+' M',signal,-side*half,0,ink)
   }
 }
 for(const [i,[x,z]] of b.meta.b.entries()){
   const moving=i===3||i===4||i===5
   if(moving)for(const s of [-1,1])b.box(x,.026,z+.27*s,i===5?7:4.35,.04,.08,ink)
   b.ring(x,.03,z,.82,.033,moving?orange:signal,half,0,0,true)
   b.text(x,.024,z+1.4,1.7,.51,'0'+(i+1),snow,0,-half)
 }
 for(const x of [-10.8,10.8,-2.1,2.1])b.box(x,.016,0,.046,.03,36,trim)
 b.box(0,.019,11,22.5,.03,.14,signal)
 // Four metres behind the spawn. Keep the paper flush with the collision
 // face so the physical grouping and the printed scale agree.
 b.solid(0,wallZ+.435,26.8,.87,4.4,ink,'plain')
 b.box(0,4.29,wallZ-.046,26.8,.12,.09,steel)
 for(const s of [-1,1]){
   b.box(s*9.38,1.89,wallZ-.022,7.72,3.64,.043,steel)
   b.box(s*9.4,1.55,wallZ-.055,7.68,.08,.031,sea)
   for(let k=0;k<8;k++)b.box(s*(6.05+k*.94),1.89,wallZ-.06,.036,3.61,.05,ink)
   b.text(s*8.38,2.25,wallZ-.102,3.26,.52,'04 M',snow,Math.PI)
   b.box(s*5.5,1.85,wallZ-.06,.087,3.62,.08,signal,0,0,0,true)
   for(let i=0;i<8;i++)b.box(s*(6.18+.29*i),.58,wallZ-.106,.16,.41,.02,orange,0,.4)
   b.box(s*3.1,.021,14,4.2,.018,.048,signal)
 }
 for(let j=-1;j<=1;j++){
   const x=j*plateSize
   b.box(x,3.73,wallZ-.058,3.34,.045,.083,snow,0,0,0,true)
   b.text(x,4,wallZ-.02,2.84,.29,['C    /    10 CM','B    /    10 CM','A    /    10 CM'][j+1],snow,Math.PI)
   b.box(x,.027,14,.06,.02,.53,snow)
 }
 return b.done()
}
