const W=1760,H=990
const skies=new Map()
function coast(light){
 if(skies.has(light))return skies.get(light)
 const el=document.createElement('canvas');el.width=W;el.height=H
 const c=el.getContext('2d')
 const gradient=(a,b,colors)=>{
  const g=c.createLinearGradient(0,a,0,b)
  colors.forEach(([y,k])=>g.addColorStop(y,k))
  return g
 }
 c.fillStyle=gradient(0,744,light?[[0,'#82b8da'],[.51,'#b8dfef'],[.85,'#ffe4c8'],[1,'#fcdfa5']]:[[0,'#080e23'],[.44,'#18335c'],[.80,'#50669a'],[.94,'#da9f93'],[1,'#ffdcad']])
 c.fillRect(0,0,W,745)
 spot(c,1186,704,833,light?'#fff8be':'#ffac77',.34,.42)
 if(!light)for(let i=0;i<230;i++){
   let x=noise(i+52)*W,y=noise(i+917)*578
   c.fillStyle='rgba(200,227,247,'+(noise(i)*.76)+')';c.beginPath();c.arc(x,y,.26+1.9*noise(i+43),0,TAU);c.fill()
 }
 function ridge(y,rough,seed,col){
  c.fillStyle=col;c.beginPath();c.moveTo(0,759)
  for(let i=0;i<=180;i++){
   let x=i*10,q=.32+.81*Math.abs(x-963)/984
   c.lineTo(x,y-rough*q*(.48+.27*sin(x*.011+seed)+.11*sin(x*.041+seed)+.14*noise(i+seed)))
  }
  c.lineTo(W,759);c.fill()
 }
 ridge(751,163,6,light?'#adbfcc':'#414e76')
 ridge(761,120,19,light?'#8bacbe':'#2c395e')
 for(let side of [-1,1]){
   c.save();c.translate(side<0?0:W,0);c.scale(-side,1)
   c.fillStyle=light?'#537e99':'#182543'
   c.fill(path(side<0?'M0 421L126 465L181 556L248 594L259 675L384 725L436 751H0Z':'M0 519L145 576L161 648L270 665L322 704L425 745H0Z'))
   for(let j=0;j<18;j++){
     let x=89+203*noise(j+side+21),y=691-21*noise(j+117)-noise(106+j)*57
     if(side<0)y-=Math.max(0,187-x)
     c.fillRect(x,y,25,730-y)
     if(j%3===0){c.fillStyle='#ffe2a3';c.fillRect(x+4,y+8,4,7);c.fillStyle=light?'#537e99':'#182543'}
   }
   c.restore()
 }
 c.fillStyle=gradient(739,990,light?[[0,'#a5d4d9'],[.28,'#6caac3'],[1,'#b5daeb']]:[[0,'#465d8b'],[.28,'#213759'],[1,'#0b1227']]);c.fillRect(0,739,W,251)
 for(let i=0;i<1245;i++){
  let x=noise(i+513)*W,z=noise(i+21)**1.7
  c.fillStyle=Math.abs(x-1194)<noise(i+3)*(299-164*z)?'#ffe7ae55':light?'#f4fcff53':'#9daed327'
  c.fillRect(x,741+z*249,3+noise(i+52)*(39+z*71),.47+z*2.12)
 }
 spot(c,1220,757,449,'#ffc996',.31,.11)
 c.fillStyle=light?'#467899':'#0e1831'
 c.fill(path('M0 764L204 780L300 839L125 850L343 884L613 990H0Z M1760 812L1650 831L1661 862L1402 888L1538 912L1312 990H1760Z'))
 skies.set(light,el);return el
}
function cutIn(c,a,p,u,J){
 let {s,period}=track(a.num,3),[main,sub,white]=s.colors,n=a.num
 const reveal=ramp(u,.157,.213)*(1-ramp(u,.348,.406))
 if(reveal<=.001)return
 const focus=[1,4,5,7,14,15,18,19,21].includes(n),twin=[2,9,11,13,16,22,23].includes(n)
 let t=period*u,k=ramp(u,.155,.41),angle=focus?.032:twin?-.091:[-.107,.076,-.024,.14][n%4]
 let h=reveal*(twin?398:focus?442:291+86*k)
 c.save();c.fillStyle='#070b1c';c.globalAlpha*=reveal;c.fillRect(0,0,W,H);c.restore()
 c.save();c.translate(880,494);c.rotate(angle)
 c.beginPath();c.rect(-1240,-h,2480,2*h);c.clip()
 let g=c.createLinearGradient(-964,-h,964,h)
 g.addColorStop(0,sub);g.addColorStop(.34,'#12112e');g.addColorStop(.8,'#172546');g.addColorStop(1,main)
 c.fillStyle=g;c.fillRect(-1240,-h,2480,2*h)
 let d=n%2?-1:1
 for(let i=0;i<22;i++){
   const X=(i%2?1:-1)*(145+788*noise(i+11))+d*(k-.5)*345
   let Y=-307+614*noise(i+18)
   seal(c,n,X,Y,31+153*noise(i),sin(t+i),i%3===0?.61:.24,t,s.colors)
 }
 let fx=(n%2?1:-1)*(360-106*k)
 spot(c,fx,0,536,sub,.69)
 seal(c,n,fx,0,239+51*k,-.14+.1*k,.84,t,s.colors)
 c.save()
 let z=focus?2.33+.55*k:[2.92,3.37,2.76,3.14][n%4]+.36*k
 c.translate(d*(282-106*k),11+61*k);c.rotate(-angle*.64)
 let [hx,hy]=J.head
 if(focus){
   const weight=.89*(1-ramp(u,.205,.322))
   hx=lerp(hx,J.R.C[0],weight);hy=lerp(hy,J.R.C[1],weight)
 }
 c.scale(z,z);c.translate(-hx-14,-hy+26)
 drawActor(c,a,p)
 c.restore()
 if(twin){
  c.save();c.scale(-d,1);c.beginPath()
  c.moveTo(344,-h);c.lineTo(1024,-h);c.lineTo(1024,h);c.lineTo(190,h);c.closePath();c.clip()
  const bg=c.createLinearGradient(166,-h,814,h);bg.addColorStop(0,sub);bg.addColorStop(1,'#171935')
  c.fillStyle=bg;c.fillRect(160,-h,942,2*h)
  seal(c,n,568,19,341,.28*t,.46,t,s.colors);c.save()
  const alt=sample(a,3,.034+.16*k),aj=jointMap(n,alt)
  c.translate(564,94-131*k);c.scale(-d*1.08,1.08);c.translate(-aj.neck[0],-aj.neck[1])
  drawActor(c,a,alt);c.restore()
  c.strokeStyle=white;c.lineWidth=10;c.stroke();c.restore()
 }
 c.fillStyle=white;c.fillRect(-1210,-h,2420,6);c.fillRect(-1210,h-6,2420,6)
 c.restore()
}
function renderScene(c,a,m,u,opts={}){
 if(a.num===21&&m>=1&&m<=3||a.num===23)return newScene(c,a,m,u,opts)
 const n=a.num,p=sample(a,m,u),{s,period}=track(n,m),[main,sub,white]=s.colors,big=m===3
 const shots=big&&opts.camera!==false,fx=opts.effects!==false
 const bars=shots?band(u,.018,.243,.961):0
 const play=m===0?0:Math.min(ramp(u,0,.16),1-ramp(u,.81,1))
 const burst=shots?band(u,.641,.684,.772):0
 let zoom=1,atX=881,atY=478
 if(m>0&&m<4)atX-=(m===1?129:m===2?188:221)*play
 if(shots&&n!==3){
  zoom=1+.31*band(u,0,.19,.394)-.151*band(u,.331,.5,.822)+.06*burst
  atX+=124*band(u,.075,.31,.481)+burst*13*sin(u*386)
  atY+=burst*8*sin(u*295)
 }
 const J=jointMap(n,p)
 c.save();c.scale(c.canvas.width/W,c.canvas.height/H)
 c.clearRect(0,0,W,H)
 if(!opts.clear){
  c.drawImage(coast(!!opts.light),0,0)
  if(big&&n===3&&fx)mountainAir(c,u)
  const dark=big?band(u,.012,.35,.985)*.79:0
  if(dark>0&&n!==3){
   c.save();c.globalAlpha=dark;c.fillStyle='#070b1e';c.fillRect(0,0,W,H)
   spot(c,983,525,1151,sub,.39,.72);c.restore()
  }
 }
 c.save()
 let cx=500+p.travel*.64,cy=463+p.air*.71
 if(shots&&n===3){
   const k=swordCamera(p,u)
   cx=k.cx;cy=k.cy;atX=k.x;atY=k.y;zoom=k.zoom
 }
 if(opts.fixed){cx=500;cy=463;atX=880;atY=478;zoom=1}
 c.translate(atX,atY);c.scale(zoom,zoom);c.translate(-cx,-cy)
 if(!opts.clear){
   spot(c,p.x,880,288,'#020714',.55+p.air*.002,.125)
   for(let leg of [J.L,J.R])spot(c,leg.F[0]+8,884,91,'#030b1a',.92*ramp(leg.F[1],761,838),.112)
 }
 if(big&&fx)chamber(c,a,p,u,J)
 if(n===3&&m===2&&fx)swordEffects(c,a,p,m,u,J,true)
 if(m===2&&fx)spot(c,p.x,560,489,sub,.54*band(u,0,.434,1))
 if((m===2||big)&&fx&&[6,11,16,17,19,22].includes(n)){
   for(let j=3;j>0;j--){
    let v=u-j*.041/period
    let opacity=(big?band(u,.38,.591,.704):band(u,.212,.45,.582))*.12
    if(v>0&&opacity>.01){c.save();c.globalAlpha*=opacity;let last=sample(a,m,v);last.x-=j*44;last.travel-=j*44;drawActor(c,a,last);c.restore()}
   }
 }
 drawActor(c,a,p,opts)
 if(fx)gestures(c,a,p,m,u,J)
 c.restore()
 if(shots){
  c.fillStyle='#060a16';c.fillRect(0,0,W,bars*54);c.fillRect(0,H-bars*54,W,bars*54)
  if(n===3)swordClose(c,a,p,u,J);else cutIn(c,a,p,u,J)
  if(n===3&&fx)giantBlade(c,a,p,u,opts)
  if(fx&&burst&&n!==3)spot(c,1394,442,855,white,burst*.298)
 }
 c.restore()
 return {pose:p,joints:J}
}
