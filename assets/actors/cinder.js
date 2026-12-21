const cinderCue=[[],[.434],[.207,.321,.701],[.557,.758],[],[]]
function cinderPose(p,m,u){
 if(![1,2,3].includes(m))return p
 p.empty=u>(m===1?.095:.07)&&u<(m===1?.915:m===2?.928:.932)
 let box=t=>ramp(u,t,t+.04)
 p.near=true
 if(m===1||m===2){
  const kick=cinderCue[m].slice(0,m===1?1:2).reduce((z,t)=>z+band(u,t-.012,t+.017,t+.07),0)
  const d=m===1?0:216*band(u,.494,.696,.977)
  p.arm[2]-=kick*10;p.arm[3]-=kick*12
  refocus(p,d-27*kick,0)
  p.gun=m===1?box(.094)*(1-box(.839)):box(.065)*(1-box(.401))
  p.blade=m===2?ramp(u,.369,.49)*(1-ramp(u,.789,.917)):0
  if(p.blade>0){
   const a=ramp(u,.493,.694),z=ramp(u,.707,.835)
   p.arm[2]=lerp(p.arm[2],25-22*sin(a*Math.PI),p.blade)
   p.arm[3]=lerp(p.arm[3],-44+64*a+34*z,p.blade)
   p.slash=-66+101*a+16*z
  }
  return p
 }
 refocus(p,58*band(u,.226,.509,.697)+105*band(u,.7,.768,.956),59*band(u,.211,.317,.443)+43*band(u,.716,.773,.886))
 p.alt=u>.207&&u<.901
 p.lid=1-band(u,.089,.177,.221)-band(u,.859,.887,.934)
 p.look=5*band(u,.25,.555,.933)
 p.nod=6*band(u,.329,.536,.888)
 p.lag+=-7*band(u,.211,.29,.393)+7*band(u,.726,.788,.893)
 const w=ramp(u,.315,.428)*(1-ramp(u,.808,.912))
 if(w>.001){
   const slam=ramp(u,.513,.557),ease=band(u,.61,.709,.745)
   const kick=ramp(u,.709,.759)*(1-ramp(u,.792,.865))
   const dx=102+32*slam+64*kick,dy=-78+65*slam-17*ease-33*kick
   p.strike={w,knee:[dx,dy-12],foot:[54+100*slam+135*kick,-14+92*slam-20*ease-113*kick]}
   p.depth=1+w*(.27+.33*slam+.07*kick)
   p.toe[1]=w*(27-36*slam-26*kick+12*ease)
   p.feet[0]=-42*w
  }
 return p
}
function foundry(c,u){
 c.save();c.globalAlpha=ramp(u,.112,.228)*(1-ramp(u,.852,.974))
 let hot=band(u,.451,.596,.872)
 c.fillStyle=gradient(c,0,0,0,990,'#140f1e','#392432','#84362a','#ff9e49');c.fillRect(0,0,1760,990)
 spot(c,609,540,776,'#ff873e',.83);spot(c,1254,731,662,'#ffbc62',.36+hot*.28)
 const travel=51*sin(u*6)
 for(let j=-1;j<8;j++)loc(c,j*308+travel,0,-.03,1,1,()=>{
  inkShape(c,'M0 0V762L45 747L69 281Q183 43 296 299L308 0Z','#1e1724d7',null)
  inkShape(c,'M12 0L48 0L24 755L10 757Z','#513438',null)
  inkShape(c,'M58 254Q186 0 292 257M36 754L68 287',null,'#d4744d8a',5)
  for(let i=1;i<4;i++){c.fillStyle='#1c131d77';c.fillRect(9+i*68,167,8,547)}
 })
 for(let j=0;j<2;j++){
  c.fillStyle=j?'#231524':'#482233'
  for(let i=0;i<28;i++){
   const x=90*i-190+(j?1:-1)*travel
   const h=noise(i+17*j)*173+60
   c.fillRect(x,864-h+j*96,102,299)
  }
 }
 for(let i=0;i<35;i++){
  let ht=937-102*noise(7*i)-80*sin(u*22+i)-235*noise(i+26)
  let x=53*i
  spot(c,x,879,102,'#ff5625',.65,2)
  c.fillStyle=i%2?'#ff88365e':'#ffb13b96';c.beginPath()
  c.moveTo(x-50,996);c.quadraticCurveTo(x+48,851,x+4,ht);c.quadraticCurveTo(x+100,ht+68,x+102,1006);c.fill()
 }
 for(let i=0;i<94;i++){
  let y=1040-((u*1340*(.42+noise(i+37))+noise(i)*1103)%1105),x=noise(i+5)*1838+48*sin(u*16+i)
  oval(c,x,y,2+noise(i+8)*3,6+noise(i+91)*5,'#ffbc62',null,0,.455)
 }
 c.restore()
}
function caseRifle(c,x,y,angle,k){
 loc(c,x,y,angle,k,k,()=>{
   inkShape(c,'M-59 -57L-24 -58L-19 -73H37L46 -59L124 -57L144 -48L219 -46L232 -28L225 -11L132 -8L123 0L58 -1L34 6L23 44L-8 42L-4 -7L-47 -7Z','#303143',ink,8)
   inkShape(c,'M18 -55L130 -52L132 -37L12 -37Z M156 -44L202 -44L201 -30L152 -29Z','#a5afc3',null)
   inkShape(c,'M48 -7L85 -10L100 40L62 47Z','#7b603f')
   inkShape(c,'M115 -57V-7 M212 -52L212 -10 M-38 -53L-31 -20',null,'#edc582',8)
   for(let i=0;i<7;i++)oval(c,28+10*i,-21,2.8,6,'#d9ab77')
   oval(c,10,-36,8,8,'#eac989',ink,3)
 })
}
function chainBlade(c,x,y,angle,k,hot=true){
 loc(c,x,y,angle,k,k,()=>{
  inkShape(c,'M-68 -9H84V9H-68L-81 0Z','#694032',ink,7)
  inkShape(c,'M36 -31L317 -25L402 1L314 29H37Z',hot?'#ad3829':'#525671',ink,8)
  inkShape(c,'M71 -20L329 -12L397 1L307 12H65Z',hot?'#ffac42':'#b8dbe7',null)
  for(let i=0;i<14;i++){
   const q=65+i*19
   loc(c,q,18,0,1,1,()=>inkShape(c,'M0 0L22 0L7 21Z',hot?'#ffde75':'#dbe5ed',ink,3))
  }
  inkShape(c,'M42 -60L70 -2L44 69L28 25L48 0L20 -27Z','#ba7041',ink,6)
  inkShape(c,'M46 0L319 -1L76 9Z','#fff1af',null)
  oval(c,48,0,15,15,'#ffb247',ink,4)
 })
}
function shackles(c,p,u){
 const spread=ramp(u,.19,.35)*(1-ramp(u,.834,.919))
 if(!spread)return
 const lock=band(u,.38,.55,.812)
 c.save();c.globalAlpha*=spread
 for(let i=0;i<7;i++){
  const left=i<3,q=left?i:i-3
  const x0=p.x+(left?-52:68),y0=p.y-118
  const x1=p.x+((left?-1:1)*(443+139*q)+116*sin(11*u+i))*spread
  const y1=p.y-499+q*191+74*sin(15*u+i)
  const bx=x1+(left?-287:296),by=y1-276+229*cos(i*2.47+u*9)-108*lock
  const count=21,rot=(left?.031:.49)*cos(i+u*6)
  let prev=[x0,y0]
  for(let j=1;j<=count;j++){
   let t=j/count,xx=(1-t)**2*x0+2*(1-t)*t*bx+t*t*x1,yy=(1-t)**2*y0+2*(1-t)*t*by+t*t*y1
   const L=Math.hypot(xx-prev[0],yy-prev[1])
   loc(c,(xx+prev[0])*.5,(yy+prev[1])*.5,Math.atan2(yy-prev[1],xx-prev[0]),1,1,()=>{
    oval(c,0,0,L*.65+1,j%2?7:4,null,'#200e1b',9)
    oval(c,0,-1,L*.65+1,j%2?7:4,null,j%3?'#9d502d':'#ee9541',3)
   })
   prev=[xx,yy]
  }
  let theta=Math.atan2(p.y-96-y1,p.x+213-x1)-.22+rot
  spot(c,x1,y1,117,'#ff6727',.77)
  chainBlade(c,x1,y1,theta,(.35+.066*(i%3))*spread,true)
 }
 c.restore()
}
function ashFlash(c,p,u){
 const trans=band(u,.162,.207,.272)+band(u,.847,.901,.955)
 if(!trans)return
 c.save();c.globalAlpha*=trans
 spot(c,p.x,476,665,'#ffe9aa',.83,1.47)
 const r=540*trans
 for(let j=0;j<15;j++){
  const x=p.x+(j-7)*61
  swordTrail(c,[x-203,1038],[x+147,613-r*(1.53+noise(j))],159,'#ffbc57',1,22)
 }
 spot(c,p.x,427,532,'#fff5d9',trans,1.62)
 c.restore()
}
function cinderAction(c,a,p,o){
 const m=p.kind,u=p.phase,J=jointMap(21,p),fx=o.effects!==false
 const alt=p.alt?{...a,variant:true,...a.alt}:a
 const [x,y]=at(J.R.C,p.arm[3],13)
 if(m===3){
  if(fx)shackles(c,p,u)
  if(o.stage&&o.opponent!==false&&u>.328&&u<.863)sceneCrab(c,guardPose(J,p,u),o.clear)
 }
 if(p.gun>.01)caseRifle(c,x,y,p.arm[3]*rad,p.gun)
 if(p.blade>.01)chainBlade(c,x,y,p.slash*rad,p.blade*.9,false)
 paintPuppet(c,alt,p,o)
 if(fx&&m<3){
  const tip=at([x,y],p.arm[3],231);tip[1]-=31
  for(let q of cinderCue[m]){
   if(q>.4&&m===2)continue
   let z=(u-q)/.112
   if(z>=0&&z<1){
    const v=1-z
    spot(c,...tip,119*v,'#ffb14a',.98)
    swordTrail(c,tip,[tip[0]+830*z,tip[1]-105*z],49,'#ffd48f',v)
    seal(c,0,...tip,83*v,.5,v,u,ember)
    marks(c,...tip,z,100,ember,9)
   }
  }
  if(m===2){
   const q=band(u,.52,.699,.866)
   for(let j=0;j<4;j++){
    c.save();c.translate(x,y);c.rotate(-.12+j*.043)
    c.beginPath();c.arc(0,0,321+j*18,-1.43,p.slash*rad)
    c.strokeStyle=['#ffb97f','#f3fffe','#a5cbff','#afdffa'][j];c.lineWidth=4+j*4;c.globalAlpha*=q;c.stroke();c.restore()
   }
   marks(c,x+326,y+110,(u-.69)*7,267,ember)
  }
 }
 if(fx&&m===3){
  ashFlash(c,p,u)
  const impact=solePoint(J,p)
  for(let q of cinderCue[3]){
   let z=(u-q)/.117
   marks(c,...impact,z,q<.7?325:551,ember,35)
   if(z>=0&&z<=1)spot(c,...impact,201,'#ffb755',.78*(1-z))
  }
 }
 return J
}
