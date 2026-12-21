// 清宵的灵剑有独立握点、剑尖和飞行轨迹。坐标与角色骨架一致。
function bladeMotion(J,p){
 const u=p.phase,m=p.kind
 let [hx,hy]=at(J.L.C,J.L.palm,24)
 let x=hx,y=hy,deg=-15,scale=1
 function to(xx,yy,d,sz,k){
  x=lerp(x,xx,k);y=lerp(y,yy,k);deg=lerp(deg,d,k);scale=lerp(scale,sz,k)
 }
 if(m===0)deg+=2.2*sin(u*TAU)
 if(m===1){
  let hit=ramp(u,.185,.454)*(1-ramp(u,.526,.955))
  deg-=40*band(u,0,.209,.448)
  to(p.x+167,587,102,1.14,hit)
 }
 if(m===2){
  deg-=22*band(u,.068,.21,.38)
  to(p.x-275,p.y-46,-8,.91,band(u,.112,.319,.533))
  to(p.x+226,p.y-138,79,1.06,ramp(u,.355,.559)*(1-ramp(u,.608,.971)))
 }
 if(m===3){
  deg+=8*band(u,0,.133,.29)
  // Lift out of the hand, flatten into flight under the soles, then wheel back by the outside.
  const ride=ramp(u,.285,.432)*(1-ramp(u,.829,.951))
  const spin=band(u,.266,.341,.45),home=band(u,.825,.89,.951)
  to(500+p.travel-223,890+p.air-6,87,1.57,ride)
  x-=327*sin(Math.PI*ride)
  y-=spin*37+home*21
  deg-=spin*12
 }
 if(m===4){
  deg-=74*ramp(u,.207,.504)
  y+=41*ramp(u,.286,.563)
 }
 if(m===5){
  deg-=24*band(u,.066,.33,.52);deg+=12*band(u,.318,.586,.96)
 }
 return {x,y,deg,scale,tip:at([x,y],deg-90,425*scale)}
}
function swordSprite(c,a,x,y,deg,scale,alpha=1,wide=1){
 if(alpha<=.001||scale<=.001)return
 c.save();c.translate(x,y);c.rotate(deg*rad);c.scale(scale*wide,scale)
 c.globalAlpha*=limits(alpha);c.drawImage(a.bitmap,...a.parts.sword.rect,-48,-429,96,500);c.restore()
}
const frost=['#affff8','#4b98fc','#fff4c9']
function bladeGleam(c,x,y,size,v,t){
 spot(c,x,y,size*1.43,'#65faff',v*.64)
 seal(c,0,x,y,size,.14+t*.29,v,t,frost)
}
function swordTrail(c,start,end,w,color,alpha,lean=0){
 if(alpha<.002)return
 c.save();c.translate(...start)
 const dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy)
 c.rotate(Math.atan2(dy,dx));c.globalAlpha*=limits(alpha)
 let g=c.createLinearGradient(0,0,Math.max(len,1),0)
 g.addColorStop(0,color+'00');g.addColorStop(.68,color+'ad');g.addColorStop(1,'#ffffff')
 c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*.65,lean-w*.65,len,0);c.quadraticCurveTo(len*.56,lean+w*.78,0,0)
 c.fillStyle=g;c.fill()
 curve(c,'#e5ffff',Math.max(1.8,w*.057),[[len*.09,0],[len*.59,lean*.84],[len,0]])
 c.restore()
}
function flyingSword(c,a,X,Y,D,S,alpha,trail=0,wide=1){
 const tip=at([X,Y],D-90,425*S)
 if(trail){
  let end=at([X,Y],D+90,trail*S)
  swordTrail(c,end,[X,Y],54*S,'#58e9ff',alpha*.8)
 }
 swordSprite(c,a,X,Y,D,S,alpha,wide)
 return tip
}
function bladeFan(c,a,p,u){
 const open=ramp(u,.258,.40),gone=1-ramp(u,.48,.587)
 if(open*gone<.001)return
 const t=u*5.8
 c.save()
 c.translate(p.x,434+p.air*.6)
 const turn=sin((u-.34)*8)
 for(let row=0;row<=1;row++){
  const N=row?6:11
  for(let j=-N;j<=N;j++){
   const order=(Math.abs(j)/N)
   const v=ramp(u,.234+order*.065,.347+order*.065)
   const th=j/N*(99+turn*18)*(.75+.25*v)+turn*8
   let S=(row?1.12:.9)*(.31+v*.69)
   const radius=(row?252:449)*(.88+.12*v)
   const [x,y]=at([0,0],th-90,radius)
   const [tx,ty]=flyingSword(c,a,x,y,th+9*turn,S,gone*v*(row?1:.52),130,row?1.23:.92)
   if(row&&j%2===0)bladeGleam(c,tx,ty,37,band(u,.325,.409,.485),t)
  }
 }
 c.restore()
}
function splitMountain(c,a,p,u,fx){
 const x=500+p.travel+624,y=849
 const join=ramp(u,.61,.733),gather=ramp(u,.595,.658)*(1-ramp(u,.71,.743))
 if(gather>.001){
  for(let i=0;i<12;i++){
   const q=u*20+TAU*i/12
   const R=618*(1-join)+38
   const X=x+96+cos(q)*R,Y=235+sin(q)*R*.53
   const d=180+Math.atan2(Y-233,X-x-96)/rad+90
   flyingSword(c,a,X,Y,d,.48-.25*join,gather,244)
  }
  bladeGleam(c,x+96,235,52+join*164,gather,u*5.8)
 }
 const v=ramp(u,.694,.775),flash=band(u,.754,.776,.832),tail=1-ramp(u,.825,.91)
 if(!fx||v*tail<.0002)return
 const k=18.5,dir=180+k
 const [X,Y]=at([x,y],dir+90,1025+(1-v*v)*1081-86*v)
 const width=86+flash*245
 swordTrail(c,[x+535,-724],[x,y],width,'#68fff4',v*tail)
 spot(c,x+114,374,471,'#86e9ff',v*tail*.49,1.94)
 flyingSword(c,a,X,Y,dir,2.4,tail,660,1.61)
 if(u<.758)return
 const r=ramp(u,.756,.883)
 for(let j=0;j<3;j++){
  c.save()
  c.translate(x,y);c.scale(1,.16+j*.044)
  c.lineWidth=16-j*4;c.strokeStyle=j===2?'#efffff':'#8bfffa'
  c.globalAlpha*=tail*(1-.21*j)
  c.beginPath();c.ellipse(0,0,(1033-202*j)*r,(557-140*j)*r,0,0,TAU);c.stroke()
  c.restore()
 }
 for(let i=0;i<28;i++){
  const sign=i%2?-1:1,w=noise(i)*1102,ht=(.18+.82*noise(i+59))*825
  let X=x+sign*w*r,Y=y-ht*(1.7*r-1.21*r*r)
  swordTrail(c,[x,y],[X,Y],9+noise(i+7)*24,'#92fbff',tail,(-36-i)*sign)
  seal(c,0,X,Y,17+26*noise(i+28),toss(i),tail,u*5.8,frost)
 }
 function toss(i){return i*.94+u*5}
 for(let d of [1,-1]){
  c.save();c.translate(x,y);c.scale(d,1)
  for(let j=0;j<4;j++){
   let reach=(1384-j*126)*r
   swordTrail(c,[-50,-18],[reach,-60-j*74],72-j*9,'#a2fdf6',tail,-35-r*172)
  }
  c.restore()
 }
 spot(c,x,y,457,'#e3fffc',flash);spot(c,x,y,1156,'#bcfff5',flash*.9,.108)
}
// Three waves leave the sword array on different depth planes.
function swordVolley(c,a,p,u){
 const t=u*5.8,fade=ramp(u,.496,.564)*(1-ramp(u,.724,.795))
 if(fade<.001)return
 const target=[500+p.travel+655,846]
 for(let j=0;j<37;j++){
  let begin=.487+.118*noise(3*j)+Math.floor(j/13)*.036
  let q=limits((u-begin)/(.117+.053*noise(j+99)))
  let alpha=ramp(q,0,.13)*(1-ramp(q,.84,1))*fade
  if(alpha<.001)continue
  let theta=111+64*noise(j+2),depth=.24+.69*noise(j+1)
  const x=target[0]+(noise(j+38)-.5)*655,y=target[1]-153*noise(j+41)
  const [hx,hy]=at([x,y],theta+90,425*depth+1784*(1-q*q))
  const [tx,ty]=flyingSword(c,a,hx,hy,theta,depth,alpha,1213,1.25)
  if(j%3===0)bladeGleam(c,tx,ty,39,alpha,t)
 }
}
function swordEffects(c,a,p,m,u,J,behind){
 const sw=J.sword,t=u*duration(3,m)
 if(m===3){
  if(behind){
   bladeFan(c,a,p,u)
   if(u<.667)swordVolley(c,a,p,u)
   if(u>.67&&u<.868)splitMountain(c,a,p,u,true)
   let rush=band(u,.367,.538,.785)
   if(rush>0)for(let i=0;i<4;i++){
    swordTrail(c,[sw.x-1356,sw.y+42+24*i],[sw.x+204,sw.y+12+6*i],31-i*6,'#73efff',rush*(1-i*.17),21-35*i)
   }
  }else{
   const fire=band(u,.397,.512,.699)
   bladeGleam(c,...sw.tip,65,fire,t)
   if(u>.51&&u<.736){
    const q=ramp(u,.59,.679),alpha=band(u,.51,.623,.737)
    swordTrail(c,J.R.grip,[J.R.grip[0]+584*q,J.R.grip[1]+153*q],18,'#bbfcff',alpha)
    bladeGleam(c,...J.R.grip,65,alpha,t)
   }
   bladeGleam(c,sw.x,sw.y,55,band(u,.891,.949,.991),t)
  }
  return
 }
 if(m===1&&!behind||m===2&&!behind){
  const op=band(u,.18,m===1?.445:.53,.765)
  const points=[]
  for(let i=0;i<=16;i++)points.push(jointMap(3,sample(a,m,Math.max(0,u-(16-i)*.009))).sword.tip)
  c.save();c.globalAlpha*=op
  c.beginPath();points.forEach(pt=>c.lineTo(...pt));c.lineJoin='round'
  c.strokeStyle='#4fcffc65';c.lineWidth=39;c.stroke();c.strokeStyle='#e1ffff';c.lineWidth=6;c.stroke()
  c.restore()
  bladeGleam(c,...sw.tip,79,op,t)
  if(m===1)swordTrail(c,[sw.x,sw.y],at(sw.tip,sw.deg-90,242),67,'#99ffff',band(u,.386,.462,.659))
 }
 if(m===2&&behind){
  for(let j of [-1,1]){
   let run=ramp(u,.276+j*.038,.684+j*.038)
   let x=500+p.travel-282+1085*run,y=495+j*(163-82*run)
   let d=lerp(43+4*j,90-14*j,ramp(u,.155,.44))
   const op=ramp(u,.082,.22)*(1-ramp(u,.597,.797))
   flyingSword(c,a,x,y,d,.77,op,516)
  }
 }
 if(m===5&&!behind)bladeGleam(c,...sw.tip,64,band(u,.381,.554,.771),t)
}
function mountainAir(c,u){
 const opacity=ramp(u,.095,.197)*(1-ramp(u,.845,.982))
 if(opacity<=0)return
 c.save()
 c.globalAlpha=opacity
 const flight=ramp(u,.413,.734),crash=band(u,.735,.795,.905),summon=band(u,.224,.431,.629)
 const sky=c.createLinearGradient(0,0,0,990)
 sky.addColorStop(0,'#071433');sky.addColorStop(.37,'#194c78');sky.addColorStop(.74,'#82c4d1');sky.addColorStop(1,'#e1f9ff')
 c.fillStyle=sky;c.fillRect(0,0,1760,990)
 spot(c,1123-142*flight,573,762,'#d6fff2',.45)
 for(let i=0;i<117;i++){
   let x=(noise(i+17)*2050+1904-flight*131)%1904-30
   let y=noise(i+581)*576
   seal(c,0,x,y,1+noise(i+31)*6,0,.79,u,frost)
 }
 for(let j=0;j<3;j++){
  const scale=[.63,.94,1.34][j]
  const move=flight*[300,810,1620][j]+u*139*scale
  for(let i=0;i<16;i++){
   let X=i*310-210-move+noise(i+27)*174
   if(X>2060||X< -450)continue
   let r=noise(i*77+133*j),peak=531+132*j-r*(166+84*j)+summon*86
   if(j===2&&X>266&&X<1300)peak+=180
   let w=82+65*noise(j*37+11*i)
   c.save();c.translate(X,peak);c.scale(scale,scale)
   const g=c.createLinearGradient(0,0,0,615)
   g.addColorStop(0,['#4379a1','#2a6088','#113053'][j]);g.addColorStop(.82,'#284e7655');g.addColorStop(1,'#a3dee000')
   c.fillStyle=g;c.beginPath()
   for(let [x,y] of [[-1.65,636],[-1.2,388],[-1,354],[-.8,122],[-.61,112],[-.48,41],[-.41,9],[-.22,0],[.35,-9],[.52,29],[.68,166],[.9,193],[1.2,400],[1.5,636]])c.lineTo(x*w,y)
   c.closePath();c.fill()
   c.save();c.clip()
   for(let z=0;z<7;z++){
    const b=(noise(63*i+z*7+j)-.49)*w*1.8
    c.fillStyle=z%2?'#0c264036':'#baf0fc28';c.beginPath()
    c.moveTo(b,-8);c.lineTo(b+17,144);c.lineTo(b-10,257+z*34);c.lineTo(b-11,69);c.fill()
   }
   c.restore()
   c.strokeStyle='#9ee3ed89';c.lineWidth=2
   c.beginPath();c.moveTo(-.4*w,9);c.lineTo(.34*w,-9);c.lineTo(.51*w,33);c.lineTo(.67*w,165);c.stroke()
   if(r>.39){
    const mist=c.createLinearGradient(0,0,0,334)
    mist.addColorStop(0,'#e4fffcd6');mist.addColorStop(1,'#d2ffff00')
    c.fillStyle=mist;c.fillRect(.09*w,-4,4,354);c.fillRect(.16*w,-6,1.6,286)
   }
   c.restore()
  }
  for(let j2=0;j2<17;j2++){
   let X=j2*157-(move*.71%1009)-113
   let Y=592+j*188+noise(j2+8)*63
   spot(c,X+crash*(X>1194?254:-206),Y,408,'#bef2f5',.45,.18)
  }
 }
 // Peaks and cirrus move at different speeds while she crosses on the sword.
 const rush=band(u,.412,.553,.703)
 for(let i=0;i<16;i++){
  const x=1900-((noise(i+11)*2271+flight*3564)%2127)
  const y=i%2?56+noise(i)*99:817+noise(i)*177
  swordTrail(c,[x-673,y+94],[x+126,y-35],noise(i+301)*33+6,'#dafffe',rush*.52,42)
 }
 c.restore()
}
function swordClose(c,a,p,u,J){
 const visible=ramp(u,.104,.136)*(1-ramp(u,.247,.282))
 if(!visible)return
 const q=ramp(u,.104,.282)
 c.save();c.globalAlpha*=visible
 const g=c.createLinearGradient(0,0,1600,620);g.addColorStop(0,'#08152e');g.addColorStop(.52,'#143b6c');g.addColorStop(1,'#54d0e2')
 c.fillStyle=g;c.fillRect(0,0,W,H)
 spot(c,1455,466,553,'#cbfff9',.41)
 // The hand directs the blade along the near plane. Keep the face and forehead mark in focus.
 c.save()
 const z=3.68+.67*q
 c.translate(682+118*q,531);c.scale(z,z);c.rotate(-.057)
 c.translate(-J.head[0],-J.head[1]+46)
 drawActor(c,a,p);c.restore()
 let sweep=ramp(u,.126,.231),X=249+1108*sweep
 const light=band(u,.142,.197,.267)
 spot(c,X,441,131,'#89ffff',light*.94,6)
 swordSprite(c,a,X,1356-233*q,8-19*q,4.42,1,1.64)
 spot(c,X+20,542,400,'#e2ffff',light*.74,.043)
 bladeGleam(c,X-29,665-416*q,117,light,u*5.8)
 if(u>.18){
  const tw=band(u,.18,.203,.239)
  for(let dx of [-49,49])bladeGleam(c,682+118*q+(dx+3)*z,531+44*z,39,tw,u*5.8)
 }
 c.fillStyle='#050d20';c.fillRect(0,0,W,85);c.fillRect(0,901,W,89)
 c.restore()
}
function swordCamera(p,u){
 const open=ramp(u,.026,.158)*(1-ramp(u,.207,.282))
 const fan=band(u,.24,.397,.545)
 const fly=band(u,.418,.563,.717)
 const fall=ramp(u,.566,.704)*(1-ramp(u,.822,.992))
 const shake=band(u,.759,.784,.828)
 return {x:881-fly*288-fall*355+sin(u*450)*14*shake,
 y:480+open*96+fan*67+fly*9+shake*cos(u*362)*13,
 zoom:1+.192*open-.381*fan+.052*fly-.158*fall,
 cx:500+p.travel,cy:463+p.air*.86}
}
// Giant blade reveal. The far plane, sword bevel, pressure front and the rider occupy separate depth planes.
const vaporCache=new Map()
const skyReady=typeof skyPlates==='undefined'?Promise.resolve():Promise.all(skyPlates.map(async (src,i)=>{
 const img=new Image();img.src=src
 try{await img.decode();vaporCache.set(i,img)}catch{}
}))
function vapor(index){
 if(vaporCache.has(index))return vaporCache.get(index)
 let el=document.createElement('canvas');el.width=752;el.height=324
 let ctx=el.getContext('2d')
 const img=ctx.createImageData(752,324),a=img.data
 const table=Float32Array.from({length:65536},(_,i)=>noise(i+index*203))
 function n(x,y){
  const i=Math.floor(x),j=Math.floor(y)*256,u=smooth(x-i),v=smooth(y-Math.floor(y)),z=i+j
  return lerp(lerp(table[z&65535],table[(z+1)&65535],u),lerp(table[(z+256)&65535],table[(z+257)&65535],u),v)
 }
 for(let y=0;y<324;y++)for(let x=0;x<752;x++){
  let xx=x/111,yy=y/113,amp=.55,s=0,hi=0
  let X=xx+.75*n(xx*1.91,yy),Y=yy+.46*n(xx+11,yy+34)
  for(let j=0;j<6;j++){
   const q=n(X,Y);s+=amp*q;hi+=amp*n(X,Y+.04*(1<<j))
   X=X*2.06+17;Y=Y*2.09+12;amp*=.52
  }
  let d=((x-376)/379)**2+((y-172)/164)**2
  const op=ramp(s-d*.39,.096,.519)*(1-ramp(d,.52,1))
  const v=limits(.48+(hi-s)*4.2+s*.49-y/366)
  const z=(y*752+x)*4
  a[z]=6+111*v*v;a[z+1]=24+174*v*v;a[z+2]=40+178*v*v;a[z+3]=op*254
 }
 ctx.putImageData(img,0,0)
 vaporCache.set(index,el)
 return el
}
function cloudBank(c,k,x,y,w,h,alpha){
 c.save();c.globalAlpha*=limits(alpha);c.drawImage(vapor(k),x-w/2,y-h/2,w,h);c.restore()
}
function giantBlade(c,a,p,u,o){
 const fill=ramp(u,.462,.533)*(1-ramp(u,.868,.925))
 if(fill<=.001)return
 const t=ramp(u,.482,.685),surge=ramp(u,.729,.841),shine=band(u,.683,.749,.832)
 const shiver=band(u,.785,.813,.874)
 const tx=lerp(1151,420,t)-740*surge,ty=lerp(480,241,t)-208*surge
 const size=.39+.61*t+surge*.59,motion=u*2081+surge*941
 const riderX=1110+344*(1-t)-490*surge,riderY=545+74*(1-t)-110*surge+17*sin(u*59)
 c.save();c.globalAlpha*=fill
 c.fillStyle=gradient(c,0,84,0,950,'#040e1a','#092032','#1a465f','#347492','#0b253d');c.fillRect(0,0,1760,990)
 c.translate(shiver*11*sin(u*699),shiver*8*cos(u*511))
 for(let i=0;i<8;i++){
  const x=(i*447+motion*.22)%3016-590,y=147+103*sin(5*i)
  cloudBank(c,i%3,x,y,1416,671,.28)
 }
 spot(c,1061,601,824,'#7ce7fa',.39,.55)
 for(let i=0;i<6;i++){
  const x=(i*526+motion*.26)%3161-683
  cloudBank(c,i%3,x,736+102*sin(5*i),1193,329,.54)
 }
 // Tip, ridge, cutting edge and recessed steel. The vanishing point remains at the tip.
 c.save();c.translate(tx,ty);c.scale(size,size)
 inkShape(c,'M0 0Q556 47 1940 688L1600 1720Q543 682 0 0Z',gradient(c,0,0,951,870,'#a7e7fa','#416880','#112638','#154361','#093255'),'#77aab7',3)
 inkShape(c,'M0 0Q765 95 1780 604L1596 605Q706 176 114 68Z',gradient(c,212,7,537,305,'#c7e8ed','#7a9baa','#3b6579','#85b6bb','#1c3e54'),'#b3e6ee',1.8)
 inkShape(c,'M0 0L142 77Q1283 1614 1814 1539L1295 1981Q390 488 0 0Z',gradient(c,76,124,427,618,'#668599','#2a485b','#0a1d31','#274a64'),'#6d9dab',1.8)
 inkShape(c,'M115 65Q975 233 1864 693L1465 1441Q608 683 115 65Z',gradient(c,172,100,177,694,'#081324','#0a243b','#1b456b','#0b2646'),null)
 inkShape(c,'M120 68Q821 219 1715 634L1500 587Q752 248 153 99Z','#030e1fbc',null)
 inkShape(c,'M118 66 Q826 198 1630 609 M136 88L833 872',null,'#80b5c3',2.5)
 inkShape(c,'M13 6L148 79L120 67L443 460',null,'#c8f8f3',1.7)
 inkShape(c,'M55 7 Q574 89 1187 344',null,'#f0ffff8f',2)
 for(let j=0;j<10;j++){
  let q=noise(j+83)*.86+.14
  curve(c,'#d1fdff18',1+q*1.6,[[74,40],[563+102*q,119+194*q],[1846,731+544*q]])
 }
 spot(c,600,384,557,'#17b9fd',.44,.41)
 spot(c,855,520,523,'#349bff',.54,.53)
 for(let i=0;i<18;i++){
   let j=noise(i),k=noise(38+i)
   let dx=(motion*(.47+j*.17)+361*k)%1322
   let from=[169+dx,106+dx*.347+87*j]
   let to=[from[0]+398+299*k,from[1]+95+83*k]
   swordTrail(c,to,from,2+4*k,'#75cffe',.14+.23*j,77*sin(8*u+i))
 }
 // A band of vapour rolls around the blade as it crosses the cloud deck.
 for(let i=0;i<15;i++){
   const d=417+i*4+u*86
   curve(c,'#98e9ff37',i%4===0?5:1,[[d-55,53+i],[d+157,220],[d+146,531],[d+32,732]])
 }
 c.restore()
 for(let i=0;i<6;i++){
  const x=1185+267*(i%3)+motion*.115-149+158*sin(i*3)
  cloudBank(c,i%3,x+119,394+121*(i%4)+71*sin(93*i+2*u),1004,359,.48+(i%2)*.14)
 }
 spot(c,tx,ty,198,'#bffcff',.68+shine*.32,.042)
 spot(c,tx,ty,48+shine*61,'#67c0ff',.97)
 spot(c,tx,ty,23,'#ffffff',1,.26)
 seal(c,0,tx,ty,12+22*shine,0,1,u,frost)
 const small=.066+(1-t)*.324+.051*surge
 for(let i=0;i<23;i++){
  const d=i*4.6+u*28
  const xx=riderX+693+191*noise(i)
  const yy=riderY+160+55*sin(d)
  curve(c,i%6?'#5ad2ff80':'#e1ffffc6',i%6?2.4:4,[[riderX+139*small,riderY+305*small],[riderX+136,riderY+96+sin(d)*38],[riderX+421,yy+68*sin(d)],[xx,yy]])
 }
 spot(c,riderX,riderY,111,'#8ff9fd',.81)
 spot(c,riderX+244,riderY+123,381,'#258dff',.52,.24)
 c.save();c.translate(riderX,riderY);c.rotate(-.168);c.scale(-small,small);c.translate(-p.x,-p.y+94)
 const q={...p,kind:3,phase:.622,head:6,tilt:18,arm:[159,177,19,-24]}
 drawActor(c,a,q);c.restore()
 for(let i=0;i<7;i++){
  const X=(i*534+motion*.72)%3028-618
  cloudBank(c,i%3,X,847+95*sin(i*4+u*6),1385,488,.67)
 }
 cloudBank(c,1,1669+129*surge,578,826,578,.69)
 if(surge>.006){
  spot(c,590,488,1266,'#adfbff',shiver*.88,.24)
  for(let i=0;i<15;i++){
   const x=noise(i+4)*2143-100,y=noise(i+380)*931
   swordTrail(c,[x+1494,y+419],[x-414,y-201],3+noise(i)*12,'#e3feff',shiver*.85)
  }
 }
 c.fillStyle='#03080f'
 c.fillRect(0,-12,W,132);c.fillRect(0,870,W,137)
 c.restore()
}
