// Shapes are drawn in local coordinates, allowing the wing joints, wheels, pan and liquid trails to move independently.
const sauceRed='#f32836',sauceDark='#941639',sauceCream='#fff0ba',sauceHit=['#ffbf44','#ff273d','#fff3b6']
function relishPose(p,m,u){
 if(m===1)refocus(p,144*band(u,.248,.49,1)-41*band(u,0,.273,.436),29*band(u,.29,.458,.61))
 if(m===2){
   const recoil=[.222,.367,.506,.64].reduce((z,q)=>z+band(u,q,q+.031,q+.11),0)
   refocus(p,-119*band(u,.165,.665,.969)-37*recoil,10*recoil)
   const aimed=ramp(u,.071,.218)*(1-ramp(u,.67,.82))
   p.arm[2]=lerp(p.arm[2],19-7*recoil,aimed);p.arm[3]=lerp(p.arm[3],-3-17*recoil,aimed)
   p.near=true
 }
 if(m===3)refocus(p,96*band(u,.714,.865,.989),69*band(u,.085,.168,.276))
 if(m===0)refocus(p,0,23*band(u,.134,.244,.37))
 const k=[
 [ramp(u,.191,.242)*(1-ramp(u,.739,.796)),500+67*sin(u*TAU*1.68),412-63*cos(u*TAU*2.24),band(u,.247,.48,.736),0],
 [0],[0],
 [ramp(u,.123,.18)*(1-ramp(u,.822,.895)),464-274*band(u,.203,.422,.594)+290*band(u,.522,.634,.878),458-172*band(u,.145,.285,.445)-130*band(u,.408,.652,.833),0,0],
 [ramp(u,.233,.357),499-11*cos(28*u),777-203*band(u,.233,.369,.553)-47*band(u,.541,.609,.718),ramp(u,.512,.696),0],
 [ramp(u,.126,.202)*(1-ramp(u,.532,.67)),500-178*cos(TAU*(u-.14)*1.97),477-112*sin(TAU*(u-.149)*1.11),0,ramp(u,.219,.52)*TAU]
 ][m]
 if(k[0]>0){
  const [mix,x,y,sleep,roll]=k
  p.bat={mix,x:lerp(p.x,x,mix),y:lerp(p.y-141,y,mix),sleep,roll}
 }
 return p
}
function supper(c,u){
 const w=ramp(u,.09,.254)*(1-ramp(u,.815,.947))
 c.save();c.globalAlpha*=w
 c.fillStyle=gradient(c,0,0,0,H,'#241532','#73224a','#de3a42','#ff9a56')
 c.fillRect(0,0,W,H)
 const v=ramp(u,.43,.685)
 loc(c,1090,471,v*.42,1,1,()=>{
  for(let j=0;j<28;j++){
   c.rotate(TAU/28)
   inkShape(c,'M0 0L1970 -117L1970 120Z','#ffc88629',null)
  }
 })
 for(let i=0;i<4;i++){
  let z=(v*1643+u*126)%312
  for(let j=-2;j<11;j++){
   let x=j*239-z*(1+.36*i),y=577+84*i-137*noise(51*i+j+121)
   c.fillStyle=['#993043','#682344','#391d3d','#211c33'][i];c.fillRect(x,y,241,548)
   if(i<2)for(let k=0;k<8;k++){
    c.fillStyle=(k+j)%2?'#ffc26a':'#ffd67c55';c.fillRect(x+34+39*(k%4),y+32+54*Math.floor(k/4),19,22)
   }
  }
 }
 const speed=band(u,.4,.59,.73)
 for(let i=0;i<31;i++){
   let x=noise(i+682)*1990-v*289
   let y=noise(i+143)*982
   swordTrail(c,[x-471,y+122],[x+61,y],7+noise(i)*19,'#fff2ae',speed*.56)
 }
 c.restore()
}
function streetFloor(c,u){
 c.save();c.globalAlpha*=ramp(u,.09,.254)*(1-ramp(u,.815,.947))
 c.fillStyle=gradient(c,0,861,0,1040,"#432238","#26172c","#160f25");c.fillRect(-1570,861,4690,920)
 c.fillStyle="#ffbb7f44"
 for(let i=-5;i<14;i++)c.fillRect(i*196-(ramp(u,.43,.685)*1503%196),924,122,10)
 c.restore()
}
function syrup(c,x,y,w,h,angle=0,scale=1){
 if(scale<.002)return
 loc(c,x,y,angle,w/68*scale,h/87*scale,()=>{
   inkShape(c,'M-5 -92 Q-7 -63 28 -39 C88 5 74 66 16 72 C-48 79 -88 33 -54 -21 Q-25 -49 -5 -92Z',gradient(c,0,-73,0,72,'#ff9455',sauceRed,sauceDark),'#640f31',6)
   inkShape(c,'M-41 6Q-46 -14 -20 -27Q-7 -27 -18 -14Q-33 -5 -29 17Z','#ffe0aa',null)
   oval(c,10,55,26,5,'#ff593a')
 })
}
function splat(c,x,y,q,D=1){
 if(q<=0||q>=1)return
 const z=1-(1-q)**3
 c.save();c.globalAlpha*=1-ramp(q,.53,1)
 for(let i=0;i<24;i++){
  let th=noise(i+134)*3.86-3.52,d=(.21+noise(i+42))*387*D
  const X=x+d*z*cos(th),Y=y+d*z*sin(th)+159*q*q*D
  syrup(c,X,Y,6+15*noise(i+87),17+35*noise(i+21),th+1.57+3*q,D*(1-.49*q))
 }
 c.restore()
}
function batWing(c,side,beat,fold,fill='#39203b'){
 loc(c,side*64,4,side*(beat*.587+fold*1.58),side*(1-.39*fold),1-.31*fold,()=>{
   const tip=.27*cos(beat*3)-.075
   inkShape(c,'M-28 27 Q44 -127 131 -114 L158 -169 L172 -92 Q122 -86 85 -7 L29 57Z',fill,ink,10)
   loc(c,97,-76,tip,1,1,()=>{
    inkShape(c,'M-26 -15Q53 -47 156 -5 Q74 8 100 74 Q25 49 31 117 Q-14 80 -72 126 Q-49 75 -26 -15Z',fill,ink,9)
    inkShape(c,'M-6 4Q37 -21 115 -6Q61 17 77 57Q29 42 18 87Q5 68 -48 99Q-12 53 -6 4Z','#9e213c',null)
    inkShape(c,'M-7 0L19 94 M-7 0 Q54 13 82 58',null,ink,5)
   })
 })
}
function littleBat(c,x,y,t,size,sleep,angle,upside=false){
 const beat=sin(t*25.8)
 const az=angle+sin(t*4)*.061+(upside?Math.PI*sleep:0)
 loc(c,x,y,az,size,size*(1+.048*sin(t*4.7)),()=>{
  for(let side of [-1,1])batWing(c,side,beat*(1-sleep),sleep)
  oval(c,0,51,79,78,'#2e223c',ink,9)
  oval(c,0,59,46,57,'#c33a49',ink,5)
  for(let sign of [-1,1]){
   loc(c,sign*30,111,0,sign,1,()=>inkShape(c,'M-11 -1Q-5 46 28 25L14 13L13 1Z','#daaa94',ink,6))
  }
  inkShape(c,'M-111 -23 Q-142 -77 -117 -129 Q-62 -119 -36 -78Q-5 -97 33 -78Q90 -133 124 -130Q143 -70 108 -23 Q142 62 0 75 Q-130 71 -111 -23Z','#322539',ink,10)
  inkShape(c,'M-107 -107 Q-102 -69 -88 -52L-56 -73Z M106 -107L86 -53L58 -70Z','#ed5358',null)
  inkShape(c,'M0 -82 Q62 -99 100 -38L67 -44L36 -29L20 -47L0 -17L-12 -49Z','#fff0ee',ink,5)
  inkShape(c,'M-24 -74Q-55 -110 -5 -131Q46 -142 43 -106Q13 -122 4 -81Z','#78253a',ink,6)
  inkShape(c,'M56 -61 C25 -82 62 -94 67 -73 C81 -94 104 -72 65 -51Z','#fa2e40',ink,4)
  for(let sign of [-1,1]){
    loc(c,sign*46,8,0,sign,1,()=>{
     if(sleep>.57){inkShape(c,'M-18 1Q0 23 21 -3',null,'#ffe2ce',7)}
     else{oval(c,0,0,14,19,'#ff3547');oval(c,1,-6,5,7,'#fffde7')}
     oval(c,24,21,12,5,'#df5968')
    })
  }
  inkShape(c,'M-22 31L-16 48L-6 37Q0 44 9 37L16 49L24 29',boneWhite,ink,4)
  if(sleep>.01){
   for(let sign of [-1,1])loc(c,sign*66,44,sign*.54,sign*sleep,sleep,()=>{
    inkShape(c,'M42 -34Q-41 52 -97 52Q5 140 38 45Z','#4d3048',ink,8)
    inkShape(c,'M20 3Q-17 59 -73 56',null,'#c83550',6)
   })
  }
 })
}
function pan(c,x,y,ang,s){
 loc(c,x,y,ang,s,s,()=>{
  inkShape(c,'M-16 -13H206L219 20L-26 15Z','#eb413b',ink,9)
  inkShape(c,'M96 -15L125 -15V19H96Z','#ffd686',ink,5)
  oval(c,260,9,130,123,'#5e233a',ink,11);oval(c,256,0,129,121,'#494053',ink,8)
  oval(c,256,0,101,95,'#211d32','#857980',6)
  inkShape(c,'M158 -54Q234 -139 312 -83',null,'#f9e6c8',10)
  inkShape(c,'M217 23Q190 -53 252 -33Q296 -73 304 -14Q325 41 265 56Q217 50 217 23Z','#d92737',ink,6)
  inkShape(c,'M254 -31L220 -57L246 -56L259 -80L269 -54L307 -56L271 -25Z','#91bd50',ink,4)
 })
}
function rotary(c,x,y,k,angle,t){
 loc(c,x,y,angle,k,k,()=>{
  inkShape(c,'M-38 -66L55 -92L106 -58L98 13L32 47L-47 24Z','#a51135',ink,7)
  inkShape(c,'M-6 19L23 4L53 59L31 73L-5 54Z','#791d36',ink)
  for(let j=0;j<5;j++){
   let dy=sin(j*TAU/5+t*26)*25
   loc(c,94,-24+dy,0,1,1,()=>inkShape(c,'M0 -11H156V12H0Z',j%2?'#f24a35':'#bc1934',ink,4))
  }
  oval(c,92,-25,27,59,'#ff463b',ink,7)
  oval(c,235,-23,33,54,'#eb4434',ink,8)
  for(let j=0;j<5;j++){
    const z=j*TAU/5+t*26
    oval(c,239+cos(z)*17,-24+sin(z)*35,8,12,'#531632','#ffbd6a',3)
  }
  oval(c,16,-35,62,70,sauceRed,ink,7)
  inkShape(c,'M12 -82L-33 -112L4 -101L25 -124L32 -98L67 -92L27 -68Z','#8eaa42',ink,5)
  inkShape(c,'M-23 -25Q-27 -56 1 -63',null,'#ffda98',10)
 })
}
function cab(c,x,y,k,az,t,fold,squash=0){
 loc(c,x,y,az,k*(1+.31*squash),k*(1-.58*squash),()=>{
   batWing(c,-1,sin(t*14),fold)
   loc(c,45,-56,-.21,.88,.82,()=>batWing(c,1,.64*sin(t*14),fold))
   inkShape(c,'M-242 74L-246 -96Q-242 -134 -204 -135L57 -135L138 -34L200 -22Q246 -12 246 38L250 97Q-9 138 -239 99Z',gradient(c,0,-149,0,117,'#ff8151','#f73335','#9b113c'),ink,11)
   inkShape(c,'M-52 -106H43L106 -28L-51 -22Z M-201 -108L-80 -108L-80 -23L-201 -23Z',gradient(c,0,-92,0,-8,'#ffebc7','#93cbdd','#473459'),ink,8)
   inkShape(c,'M-17 -91L14 -96L50 -45L17 -45Z M-178 -97H-141L-112 -39H-149Z','#ffffffa4',null)
   inkShape(c,'M-65 -119L-63 72M-47 3H-15 M-234 34L-177 33',null,ink,8)
   inkShape(c,'M121 30L237 23L238 83L127 93Z','#39213c',ink,5)
   inkShape(c,'M138 37L150 65L165 35 M204 32L214 64L230 29',boneWhite,ink,4)
   oval(c,193,-1,39,20,'#fff3b9',ink,7,-.12)
   inkShape(c,'M-258 56L-210 58L-200 85L-259 84Z M97 81L256 69L259 98L103 113Z','#ffc65f',ink,7)
   for(let i of [-140,75]){
     oval(c,i,92,57,57,'#30243e',ink,9)
     oval(c,i,92,32,32,'#dabba4',ink,7)
     loc(c,i,92,t*24,1,1,()=>inkShape(c,'M-22 0H22 M0 -22V22',null,'#594051',7))
   }
   oval(c,-88,-141,65,43,sauceRed,ink,7)
   inkShape(c,'M-94 -164L-135 -192L-96 -186L-76 -211L-68 -180L-44 -165Z','#bad445',ink,6)
   oval(c,-115,-149,15,7,'#ffe0ae')
 })
}
function delivery(c,a,p,u,J){
 const t=u*6.2,draw=band(u,.265,.443,.542),open=ramp(u,.147,.267)*(1-ramp(u,.551,.677))
 const fly=ramp(u,.434,.689),shrink=1-ramp(u,.735,.819)
 const hurt=band(u,.687,.709,.791)
 const loaded=ramp(u,.242,.349)
 const X=lerp(653-231*draw,1276,fly)
 const Y=lerp(464+41*draw,368,ramp(u,.434,.588))+94*limits((u-.596)/.091)**2+232*ramp(u,.687,.711)
 const v=lerp(.61,1.364,fly)*loaded*shrink
 if(open>0){
   const ly=402+34*draw
   c.save();c.globalAlpha*=open
   const bandX=653-282*draw+139*band(u,.451,.517,.581)
   for(let d of [-1,1]){
    const top=[728+d*77,ly-98+d*61]
    curve(c,'#57152c',69,[[728,849],[690,581],top])
    curve(c,sauceRed,54,[[728,849],[690,581],top])
    curve(c,'#ffbc8a',7,[[715,846],[677,584],[top[0]-8,top[1]]])
    syrup(c,...top,38,37,0)
    const dest=[bandX,ly+78]
    curve(c,'#6e0c27',23,[top,[top[0]-24,ly+72],dest])
    curve(c,'#ff6937',12,[top,[top[0]-24,ly+72],dest])
   }
   oval(c,730,858,151,21,sauceDark,ink,3)
   c.restore()
 }
 const arm=J.R.grip
 if(u<.35){
  const first=ramp(u,.013,.113),move=ramp(u,.098,.254)
  syrup(c,lerp(arm[0],631,move),lerp(arm[1]-59,430,move),52,65,-.32,first*(1-loaded)*1.58)
 }
 if(v>.002){
  if(fly>0&&fly<1)for(let j=0;j<7;j++){
   swordTrail(c,[X-676,Y-240+j*77],[X,Y+(j-3)*31],49,'#ff6149',sin(fly*Math.PI))
  }
  cab(c,X,Y+hurt*47,v,-.13+fly*.19+.35*sin(fly*TAU),t,1-ramp(fly,.025,.258),hurt)
 }
 splat(c,1276,803,(u-.687)/.193,1.37)
 marks(c,1276,815,(u-.687)/.143,470,sauceHit,26)
 if(u>.714&&u<.943){
  let q=ramp(u,.745,.938)
  let x=lerp(1276,arm[0],q),y=lerp(816,arm[1]-36,q)-425*sin(Math.PI*q)
  syrup(c,x,y,69+84*(1-q),59+29*q,-sin(q*TAU)*1.2,ramp(u,.714,.804)*(1-ramp(u,.89,.943)))
 }
}
function relishAction(c,a,p,o){
 const m=p.kind,u=p.phase,J=jointMap(23,p),t=duration(23,m)*u
 let k=p.bat?.mix||0
 const fx=o.effects!==false
 let [hx,hy]=at(J.R.C,p.arm[3],27)
 if(m===3&&o.stage&&o.opponent!==false&&u>.36&&u<.844)sceneCrab(c,streetPose(u),o.clear)
 if(m===3&&fx)delivery(c,a,p,u,J)
 if(m===4&&fx){
  const op=ramp(u,.243,.532)
  oval(c,495,865,212*op,27*op,sauceDark)
  for(let j=0;j<6;j++)oval(c,384+j*49,859+6*cos(j),61*op,25*op,sauceRed)
  splat(c,498,829,(u-.513)/.352,.63)
 }
 if(k<1){
   c.save()
   if(k>0){
    c.translate(p.bat.x,p.bat.y);c.scale(1-.66*k,1-.66*k)
    c.translate(-p.x,-p.y+141);c.globalAlpha*=1-ramp(k,.322,.72)
   }
   paintPuppet(c,a,p,o);c.restore()
 }
 if(p.bat){
  const {x,y,sleep,roll}=p.bat
  if(fx)splat(c,x,y,(k-.043)*1.14,.65)
  c.save();c.globalAlpha*=ramp(k,.22,.69)
  if(m===0&&fx&&sleep>0){
   c.save();c.globalAlpha*=sleep
   curve(c,'#8c1837',19,[[x-118,y-154],[x,y-128],[x+118,y-154]])
   curve(c,'#ff4240',8,[[x-118,y-157],[x,y-132],[x+118,y-157]])
   syrup(c,x+84,y-127,14,20,.03);c.restore()
  }
  littleBat(c,x,y,t,k*(m===4?.74:m===3?.76:1.01),sleep,roll,m===0)
  if(sleep>.44&&fx){
   for(let i=0;i<3;i++){
    let q=(t*.71+i/3)%1
    oval(c,x+126+33*q,y-136*q,12*q+3,12*q+3,'#ffe7d879','#fff6d5',2)
   }
  }
  c.restore()
 }
 if(!fx)return J
 if(m===1){
  const form=ramp(u,.083,.227)*(1-ramp(u,.657,.848))
  const sweep=ramp(u,.251,.487)
  const angle=.225-1.03*sweep+1.02*ramp(u,.535,.803)
  if(form>.01){
   c.save();c.globalAlpha*=band(u,.325,.473,.621)
   for(let j=0;j<4;j++){
    c.beginPath();c.arc(hx,hy,245+j*33,angle,angle+1.29);c.strokeStyle=['#f23644','#ffb355','#ffc274','#fff2c7'][j];c.lineWidth=35-j*7;c.stroke()
   }
   c.restore();pan(c,hx,hy,angle,form)
  }
  syrup(c,hx+18,hy-40,51,58,0,(1-form)*band(u,0,.156,.935))
  splat(c,hx+258,hy-137,(u-.451)/.382,.83)
  marks(c,hx+300,hy-180,(u-.46)/.257,230,sauceHit)
 }
 if(m===2){
  const form=ramp(u,.097,.212)*(1-ramp(u,.717,.879))
  if(form>.001)rotary(c,hx,hy,form,p.arm[3]*rad*.77,t)
  syrup(c,hx,hy-58,56,48,0,band(u,0,.106,.226))
  for(let q of [.222,.367,.506,.64]){
   if(u<q||u>q+.228)continue
   let k=limits((u-q)/.201),origin=jointMap(23,sample(a,m,q)).R.C
   const x0=origin[0]+255,y0=origin[1]-46,x=x0+677*k,y=y0-87*sin(k*3.13)
   swordTrail(c,[x0,y0],[x,y],51,sauceRed,1-k,-58)
   syrup(c,x,y,34,65,-1.67+.3*k,1-k**6)
   splat(c,x0,y0,(u-q)*8,.31)
  }
 }
 if(m===5){
  const z=band(u,.057,.504,.953)
  const caught=ramp(u,.562,.834)
  syrup(c,lerp(500+241*sin(u*TAU),hx,caught),lerp(670-539*z,hy-47,caught),55,59,u*9,z)
  marks(c,hx,hy,(u-.798)/.181,143,sauceHit,13)
 }
 return J
}
