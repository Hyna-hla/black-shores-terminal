const ink='#1a1529',boneWhite='#fff5de',ember=['#ff7737','#b42837','#fff4bc']
function inkShape(c,d,fill,stroke=ink,line=6){
 const a=typeof d==='string'?path(d):d
 c.lineJoin='round';c.lineCap='round'
 if(fill){c.fillStyle=fill;c.fill(a)}
 if(stroke&&line){c.strokeStyle=stroke;c.lineWidth=line;c.stroke(a)}
}
function oval(c,x,y,rx,ry,fill,stroke,line=4,ang=0){
 let d=new Path2D();d.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),ang,0,TAU);inkShape(c,d,fill,stroke||null,line)
}
function loc(c,x,y,az,kx,ky,fn){
 c.save();c.translate(x,y);c.rotate(az);c.scale(kx,ky);fn();c.restore()
}
function gradient(c,x1,y1,x2,y2,...colors){
 const g=c.createLinearGradient(x1,y1,x2,y2)
 colors.forEach((col,j)=>g.addColorStop(j/(colors.length-1),col));return g
}
function marks(c,x,y,t,r,col,amount=22){
 if(t<0||t>=1)return
 const z=1-(1-t)**2
 c.save();c.globalAlpha*=(1-t*t)
 for(let i=0;i<amount;i++){
  const q=noise(i+631)*TAU,d=r*(.17+.9*noise(i+32))
  const pt=at([x,y],q/rad,d*z);pt[1]+=88*t*t
  const pt0=at([x,y],q/rad,d*z*(.5+noise(i)*.44));pt0[1]+=88*t*t
  swordTrail(c,pt0,pt,8+17*noise(i+2),col[i%3],1)
 }
 c.restore()
}
function refocus(p,dx,lift){
 p.x+=dx-p.travel;p.travel=dx;p.y-=lift+p.air;p.air=-lift;return p
}
function newScene(c,a,m,u,o){
 const n=a.num,p=sample(a,m,u),J=jointMap(n,p),camera=o.camera!==false
 const fx=o.effects!==false,big=m===3,cinder=n===21,shot=camera&&big
 let s=1,x=878,y=480,cx=500+p.travel*.71,cy=463+p.air*.57,roll=0
 const run=ramp(u,0,.158)*(1-ramp(u,.821,1))
 if(!o.fixed){
  if(m===1||m===2)x-=218*run
  if(big)x-=(cinder?296:332)*run
  if(!cinder&&big&&!shot)x+=195*band(u,.212,.409,.573)
  if(shot){
   if(cinder){
    const face=band(u,.024,.169,.323),near=ramp(u,.32,.423)*(1-ramp(u,.765,.9))
    const stop=band(u,.526,.582,.723),kick=band(u,.721,.759,.836)
    s=1+face*.86-near*.086+stop*.041-kick*.113
    cx=500+p.travel-26*near;cy=463+p.air*.51-71*face+94*near+41*stop
    x+=face*238-near*35-kick*12
    roll=-near*.047+kick*.051
    y+=16*near+37*face+stop*9
   }else{
    const close=band(u,.008,.106,.228)
    const stretch=band(u,.202,.402,.537)
    s=1+close*.59+.22*stretch-.114*band(u,.473,.544,.671)-.079*band(u,.56,.651,.746)+.032*band(u,.677,.703,.777)
    y-=34*close+28*band(u,.635,.698,.794)
    x+=245*stretch
    x+=139*close-158*band(u,.508,.694,.881)
    roll=band(u,.228,.464,.676)*.045-band(u,.645,.693,.768)*.052
    y+=32*close
   }
   const j=cinder?band(u,.55,.566,.61)+band(u,.751,.77,.824):band(u,.68,.695,.765)
   y+=j*15*sin(568*u);x+=j*10*cos(436*u)
  }
 }
 c.save();c.scale(c.canvas.width/W,c.canvas.height/H);c.clearRect(0,0,W,H)
 if(!o.clear){
   c.drawImage(coast(!!o.light),0,0)
   if(big&&fx){if(cinder)foundry(c,u);else supper(c,u)}
 }
 c.save();c.translate(x,y);c.rotate(roll);c.scale(s,s);c.translate(-cx,-cy)
 if(!o.clear){
   if(!cinder&&big&&fx)streetFloor(c,u)
   if(cinder&&big&&fx){
    c.save();c.globalAlpha*=ramp(u,.236,.39)*(1-ramp(u,.825,.94))
    c.fillStyle=gradient(c,0,729,0,1030,"#4f192400","#5b2231a6","#30182af1","#170f20")
    c.fillRect(-730,728,3300,690);c.restore()
   }
   spot(c,p.x,881,244,'#0c0616',.68,.135)
   if(cinder||!p.bat)for(let leg of [J.L,J.R])spot(c,leg.F[0]+12,883,71,'#060818',.8*ramp(leg.F[1],786,838),.15)
 }
 drawActor(c,a,p,{...o,stage:true})
 c.restore()
 if(shot){
  const h=39*run;c.fillStyle='#060914';c.fillRect(0,0,W,h);c.fillRect(0,H-h,W,h)
 }
 c.restore()
 return {pose:p,joints:J}
}
