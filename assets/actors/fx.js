// Vector effects live in actor space. No random state, so stepping backwards yields the same frame.
const noise=i=>{let x=Math.sin(73.13*i+17.71)*21375.719;return x-Math.floor(x)}
const paths=new Map()
function path(d){if(!paths.has(d))paths.set(d,new Path2D(d));return paths.get(d)}
function spot(c,x,y,r,color,opacity=1,aspect=1){
 if(r<=0||opacity<.001)return
 c.save();c.translate(x,y);c.scale(1,aspect);c.globalAlpha*=limits(opacity)
 const g=c.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,color);g.addColorStop(.35,color+'85');g.addColorStop(1,color+'00')
 c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore()
}
function curve(c,color,size,points){
 c.beginPath();c.moveTo(...points[0]);if(points.length===4)c.bezierCurveTo(...points[1],...points[2],...points[3]);else c.quadraticCurveTo(...points[1],...points[2]);c.strokeStyle=color;c.lineWidth=size;c.stroke()
}
function seal(c,n,x,y,h,angle,alpha,t,palette){
 if(h<.7||alpha<.003)return
 const [a,b,w]=palette
 c.save();c.translate(x,y);c.rotate(angle);c.scale(h/100,h/100);c.globalAlpha*=limits(alpha);c.lineJoin='round';c.lineCap='round'
 const paint=(d,fill,stroke,width=3)=>{let p=path(d);if(fill){c.fillStyle=fill;c.fill(p)}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}}
 const loop=(count,draw)=>{for(let k=0;k<count;k++){c.save();c.rotate(k*TAU/count);draw(k);c.restore()}}
 const grad=c.createLinearGradient(0,-94,0,94);grad.addColorStop(0,w);grad.addColorStop(.45,a);grad.addColorStop(1,b)
 const star='M0 -98 Q7 -9 72 0 Q7 8 0 98 Q-8 7 -72 0 Q-8 -7 0 -98Z',core='M0 -45L20 0L0 45L-20 0Z'
 const petal='M0 7 Q-45 -32 0 -99 Q45 -32 0 7Z',heart='M0 77 C-173 -50 -40 -116 0 -49 C40 -116 173 -50 0 77Z'
 const feather='M-88 91 Q-61 -105 93 -93 Q82 -55 47 -19 L73 -29 Q44 15 12 18 L38 17 Q-10 62 -88 91Z'
 switch(n){
 case 1:
  for(let side of [-1,1]){
   c.save();c.scale(side*(.8+.2*cos(t*16)),1)
   paint('M0 -3 Q21 -79 98 -90 Q112 -25 37 4 Q10 8 0 -3Z',grad,w,4)
   paint('M3 1 Q84 -21 64 42 L79 73 Q43 90 3 1Z',b,a,5)
   paint('M5 0 Q48 -40 84 -77 M34 -15 L80 -30 M4 5 Q53 18 57 58 M1 -12 Q1 -37 26 -44',null,w)
   paint('M24 -22 Q37 -84 78 -75Z',w)
   c.restore()
  }paint('M0 -22 Q11 0 0 54 Q-11 0 0 -22',w);break
 case 2:case 22:
  paint(heart,grad,w,4)
  if(n===2){paint('M-43 -3 L-97 -57 L-87 -9 L-62 6 L-82 6 L-47 34Z',w);paint('M43 -3 L97 -57 L87 -9 L62 6 L82 6 L47 34Z',w)}
  else paint('M-81 63 L63 -50 M2 -41 L79 -71 L45 5 M-47 32 L-94 40 M-47 32 L-64 78',null,w,11)
  paint('M-46 -39 Q-26 -56 -15 -34',null,'#ffffff',8);break
 case 3:
  paint('M-102 20 C-106 -34 -55 -9 -54 -39 C-53 -85 32 -92 30 -29 C70 -61 111 -20 93 12 C69 59 -10 26 -5 67 C-48 53 -93 59 -102 20Z',grad,w,4)
  paint('M-84 16 Q-64 37 -34 9 C30 -36 3 -69 -18 -42 C-39 -14 15 8 53 -12 Q77 -23 78 2',null,b,7);break
 case 4:case 12:case 17:case 21:
  loop(n===4?6:n===21?8:5,k=>{
    paint(n===4?petal:n===17?'M0 2 C-71 -42 -29 -124 0 -71 C29 -124 71 -42 0 2Z':'M0 4 C-85 -61 -2 -123 32 -75 Q55 -31 0 4Z',k%2?grad:a,w,3)
    paint('M0 -14 L-3 -58 L3 -16',w)
  })
  loop(6,()=>paint('M0 0 L-7 -32 L8 -32Z',w));paint(core,b,w);break
 case 5:
  paint('M-25 -46 Q-68 -93 0 -99 Q68 -93 25 -46 L97 -25 L80 19 L47 5 L73 70 L25 57 L15 97 L-15 97 L-25 57 L-73 70 L-47 5 L-80 19 L-97 -25Z',grad,w)
  paint('M0 -24 L23 9 L0 30 L-23 9Z',b);break
 case 6:case 7:case 19:
  paint(n===6?'M-104 60 Q-24 53 112 -82 Q46 38 -104 60':'M-107 16 L13 -34 L100 -87 L52 4 L-57 48 L-112 76Z',grad,w,4)
  paint('M-87 54 L54 -24 L12 12',w)
  if(n===19)paint('M-57 18 L-47 -67 L-32 -34 L19 -109 L6 -33Z',a);break
 case 8:
  paint('M-62 100 Q-113 -3 46 -86 L-9 -79 L-23 -98 L16 -99 L92 -61 L59 -51 L80 -6 L44 -38 Q-20 -5 -28 45 L19 21 L-32 80Z',grad,w)
  paint(star,w);break
 case 9:
  paint('M47 -97 C-57 -69 -47 66 77 61 C-3 162 -168 -34 47 -97Z',grad,w)
  paint(core,w);break
 case 10:
  paint(star,grad,w,4);paint(core,w)
  paint('M-107 23 C-117 -6 73 -55 104 -28 C115 -2 -67 55 -107 23Z',null,w,5)
  paint('M-15 -15L0 0L15 -15L0 35Z',b);break
 case 11:
  paint('M0 0 C-131 80 -94 -85 0 -37 C111 -85 111 83 0 0 L-37 101 L-52 66 L-79 79Z',grad,w,5)
  paint('M0 0 L31 96 L53 55 L78 73 L44 4Z',a,w);paint(core,w,b,6);break
 case 13:
  for(let k of [-1,1]){c.save();c.scale(k,1);paint('M25 82 C151 -12 12 -34 67 -101 C-4 -63 86 -15 12 0 L32 15 Q67 28 25 82Z',grad,w);c.restore()}
  paint(core,w);break
 case 14:
  paint('M-95 -30 L83 -64 L83 36 L-95 72Z',grad,w)
  paint('M-69 -34 L-69 64 M-8 -48 L-8 54 M49 -61 L49 43',null,b,12)
  paint('M-84 -33 L-84 23 M-22 -46 L-22 10 M34 -57 L34 -2',null,'#25264f',17);break
 case 15:case 20:
  paint(n===20?feather:'M-78 84 Q-94 -83 88 -93 Q86 75 -78 84Z',grad,w)
  paint('M-99 100 Q-58 35 76 -79 M-31 21 L-26 -32 M-11 1 L39 -7',null,w,5);break
 case 16:
  paint('M-93 -54 H-69 V-77 H-22 V-54 H22 V-77 H69 V-54 H93 V-7 H69 V18 H44 V41 H21 V66 H-21 V41 H-44 V18 H-69 V-7 H-93Z',grad,w,4)
  paint('M-64 -47H-37V-24H-64Z',w);break
 case 18:
  paint('M0 108 Q-12 8 -2 -75',null,w,7)
  for(let k=0;k<6;k++){c.save();c.translate(-5,62-k*21);c.scale(k%2?1:-1,1);paint('M0 0 Q61 -4 54 -62 Q10 -59 0 0Z',k<2?b:grad,w);c.restore()}
  paint('M0 -31 Q-34 -68 1 -111 Q30 -72 0 -31',grad,w);break
 case 23:
  paint('M-47 39 L-47 -75 L71 -95 L71 18 Q68 51 25 44 C-17 38 10 -6 54 4 L54 -56 L-29 -43 L-29 50 Q-39 90 -77 77 C-110 59 -77 24 -47 39Z',grad,w)
  break
 default:paint(star,grad);break
 }
 c.restore()
}
function gestures(c,a,p,m,u,J){
 if(a.num===21&&m>=1&&m<=3||a.num===23)return
 if(a.num===3){
  return swordEffects(c,a,p,m,u,J,false)
 }
 const n=a.num,{s,period}=track(n,m),pal=s.colors,[main,sub,w]=pal,t=period*u
 const [x,y]=source(n,J,m,u)
 if(!m)return
 if(m===4||m===5){
  const op=band(u,.15,.46,.97)
  for(let i=0;i<(m===4?5:8);i++){
   const r=noise(i+n*7),v=limits((u-.11-.17*noise(i))*1.34)
   const X=p.x+(i%2?-1:1)*(187+201*r+34*sin(t*4+i))
   const Y=m===4?243+613*v+68*r:738-v*(483+301*r)
   seal(c,n,X,Y,24+24*noise(i),v*2.3+i,op*.79,t,pal)
  }
  if(m===5)spot(c,p.x,868,309,main,op*.61,.13)
  return
 }
 const big=m===3,hit=big?.665:m===1?.435:.541
 const charge=band(u,big?.32:.04,hit-.061,hit+.035)
 const burst=band(u,hit-.04,hit+.029,big?.90:.966)
 const z=ramp(u,hit-.054,big?.863:.907)
 let h=big?131:m===2?81:42
 if(charge>0){
  const clear=limits((Math.hypot(x-J.head[0],y-J.head[1])-107)/121)
  c.save();c.globalAlpha*=.04+.96*clear
  spot(c,x,y,h*1.71,main,charge*.8)
  seal(c,n,x,y,.53*h+charge*h*.24,t*1.17,charge*.91,t,pal)
  for(let j=0;j<8;j++){
   let q=TAU*j/8+t,dist=49+(1-charge)*89
   seal(c,0,x+cos(q)*dist,y+sin(q)*dist,7+j*1.6,q,charge,t,pal)
  }
  c.restore()
 }
 if(burst<.001)return
 // Emit once from the sampled strike. Returning the arm no longer pulls the projectile back.
 const origin=jointMap(n,sample(a,m,hit)),[ox,oy]=source(n,origin,m,hit)
 let shots=m===1?1:m===2?3:5
 let slash=[6,7,11,17,19].includes(n)
 if(slash){
  const sweep=[]
  for(let j=0;j<15;j++){
   let q=lerp(hit-.202,Math.min(u,hit+.055),j/14),tmp=jointMap(n,sample(a,m,q))
   const [X,Y]=source(n,tmp,m,q)
   sweep.push([X,Y])
  }
  c.save();c.globalAlpha*=burst*.82;c.beginPath()
  sweep.forEach(([x1,y1])=>c.lineTo(x1,y1))
  c.lineJoin='round';c.lineCap='round';c.strokeStyle=main+'77';c.lineWidth=h*.59;c.stroke()
  c.strokeStyle=w;c.lineWidth=h*.088;c.stroke();c.restore()
 }
 for(let j=0;j<shots;j++){
  const k=j-(shots-1)*.5,Z=limits(z*(1-.12*Math.abs(k)))
  const range=(big?837:m===1?411:653),phase=sin(Z*Math.PI)
  let end=ox+Z*range,up=oy+k*Z*108-103*phase
  const wav=phase*(100+15*j)*sin(Z*TAU+j)
  if([1,3,5,8,12,15,17,20,21].includes(n))up+=wav-47*phase
  if([2,9,10,22].includes(n))up+=91*phase*cos(Z*TAU*1.33+j)
  if(n===16){end=ox+Math.round(Z*12)*range/12;up=oy+66*Math.round((up-oy)/66)}
  if(n===18||n===7||n===19){up=832-257*phase-k*58}
  if(n===14||n===23)up=oy+k*86*Z+105*phase*cos(Z*TAU*1.68+j)
  const size=h*(1-.19*Math.abs(k)),op=burst*(j===0||k===0?1:.74)
  c.save();c.globalAlpha*=op
  const from=[ox,oy],mid=[ox+(end-ox)*.52,lerp(oy,up,.52)+k*84-phase*105],to=[end,up]
  if(n!==16){
   curve(c,main+'61',size*.49,[from,mid,to]);curve(c,w,size*.092,[from,mid,to])
  }
  spot(c,end,up,size*1.76,main,.59)
  seal(c,n,end,up,size,slash?-.21:sin(t*5+j)*.45,1,t,pal)
  c.restore()
 }
 let radius=(big?397:m===1?153:238)*(1-(1-z)**3)
 spot(c,ox,oy,h*2.6,main,burst*.64)
 for(let i=0;i<(big?52:18);i++){
  let q=(noise(i+n)*2-1)*2.38,r=radius*(1.4*noise(i+73)+.31)
  let px=ox+r*cos(q),py=oy+r*sin(q)+92*z*z
  seal(c,i%6?0:n,px,py,(i%6?14:31)*(big?1.36:.79)*noise(i+12),q+z,burst,t,pal)
 }
}
function source(n,J,m,u){
 if(n===3)return J.sword.tip
 if(n===11&&m!==5)return J.R.F
 if(n===18)return [J.R.grip[0],870]
 if(n===14||n===2||n===22)return [lerp(J.L.grip[0],J.R.grip[0],.66),lerp(J.L.grip[1],J.R.grip[1],.66)]
 if(n===13)return [J.head[0],J.head[1]-269]
 if(n===10&&m===3&&u<.4)return [J.head[0],J.head[1]-306]
 return J.R.grip
}
function chamber(c,a,p,u,J){
 if([21,23].includes(a.num))return
 if(a.num===3)return swordEffects(c,a,p,3,u,J,true)
 const n=a.num,{s,period}=track(n,3),pal=s.colors,[main,sub,white]=pal
 let t=u*period,appear=ramp(u,.364,.56),release=ramp(u,.59,.733),fade=1-ramp(u,.74,.964)
 let X=p.x,Y=p.y-155,F=872,alpha=appear*fade
 if(!alpha)return
 let big=185+210*appear+69*release
 c.save();c.globalAlpha*=alpha
 const mark=(x,y,h,angle=0,opa=1,id=n)=>seal(c,id,x,y,h,angle,opa,t,pal)
 const line=(col,width,P,Q,R,T)=>curve(c,col,width,T?[P,Q,R,T]:[P,Q,R])
 function spray(id,len,rise,lateral,dir=1){
  for(let i=0;i<len;i++){
   const k=noise(i+7),z=(u-.32)*1.95+(noise(2*i)-.5)*.54
   const v=z*rise+80*sin(z*8+i),x=(k-.44)*lateral+92*sin(z*6+i)
   mark(X+x,F-v*dir,13+45*noise(i+23),sin(t*3+i)*.67,limits(z*7)*.82,id)
  }
 }
 spot(c,X,Y,900,sub,.61)
 if(n===1){
  const spread=limits(appear*(1-.40*band(u,.485,.55,.64))+.12*release)
  c.save();c.translate(X,Y);c.scale(spread,1);mark(0,0,422+41*release,-.066,.71);c.restore()
  for(let i=0;i<19;i++){
   const z=limits((u-.33)*2.2-.32*noise(i)),theta=z*4.3+noise(i+7)
   mark(X+(i%2?1:-1)*(162+z*643+100*sin(theta+i)),848-z*706+131*cos(i+theta),24+noise(i+50)*60,(i%2?1:-1)*z*.77,.9)
  }
 }else if(n===2||n===22){
  for(let j=0;j<3;j++){
   let k=limits((u-.36-j*.059)*3.3)
   mark(X+440*k-(n===2?334:159),Y-150+108*sin(4*k+j),big*(1.14-j*.28)*(.58+k*.62),-.18+j*.19,.44+k*.23)
  }
  if(n===22)for(let j=0;j<2;j++){
   let h=release*1000,x=X-110+h,y=Y-50+(j?1:-1)*h*.30
   line(white,8,[X,Y],[X+273,Y],[x,y]);mark(x,y,101,j?.14:-.33)
  }
 }else if(n===8){
  for(let dir of [-1,1])for(let i=0;i<14;i++){
   let z=i/14,q=z*2.71*appear+.16,rad=396+86*release
   mark(X+dir*rad*sin(q),454+rad*cos(q),62+z*58,-dir*q*1.24,.88)
  }
  for(let i=0;i<7;i++)mark(X-224+i*74,264-86*appear+38*cos(i*1.4),47+24*(i%2),i*.16-.48,.95,0)
 }else if(n===13){
  for(let k=0;k<2;k++){
   let q=t*2.54+k*Math.PI,r=352-release*272
   for(let i=0;i<23;i++){
    let v=q-i*.091
    mark(X+r*cos(v),451+r*sin(v),113-4.4*i,v+2.4,1-i/23)
   }
  }
  mark(X,454,release*393,.08,release*.67)
 }else if(n===3){
  for(let side of [-1,1]){
   for(let i=0;i<3;i++){
    const z=limits((u-.338)*3.9-i*.076),w=(335+release*224+i*54)*side,h=890*z
    let from=[X+side*(221+i*70),910],to=[X+w*(.37+release*.84),948-h]
    line(i===0?sub+'ad':main+'70',68-i*20,from,[X+1.7*w,740],[X-w*.45,345],to)
    line(white,4,from,[X+1.7*w,740],[X-w*.45,345],to)
    mark(...to,166-i*24,side*(.37-i*.44),.9)
   }
  }
  mark(X,404,big,.16*sin(t*3),.53)
 }else if([4,12,17,21].includes(n)){
  for(let j=0;j<6;j++){
   const theta=TAU*j/6+u*(n===17?3:1.3)
   let rr=(189+release*216)*(n===21?1.38:1)
   if(n===21){
    c.save();c.translate(X+cos(theta)*rr,448+sin(theta)*rr*.69);c.rotate(theta)
    c.fillStyle=main+'47';c.strokeStyle=white;c.lineWidth=3
    c.fill(path('M-69 0L0 -184L69 0L0 184Z'));c.stroke(path('M-69 0L0 -184L69 0L0 184Z'));c.restore()
   }
   mark(X+cos(theta)*rr,477+sin(theta)*rr*.73,98+36*cos(t*2+j),theta,.86)
  }
  mark(X,482,big,t*.49,.77)
  spray(n,21,775,1672)
 }else if(n===5){
  for(let j=0;j<3;j++)for(let i=0;i<12;i++){
   let x=i*189+(j%2?-1:1)*(u-.55)*591-567
   mark(X+x-505,194+j*273+117*sin(i*.59+t+j),124-j*16,.23*cos(i+t),.9-j*.24)
  }
 }else if(n===6){
  for(let i=0;i<8;i++){
   let x=X+(i-3.5)*191+(1-release)*543,y=541+(i%2)*170
   c.save();c.translate(x,y);c.rotate(i%2?.834:1.04);c.scale(.57,1.46)
   mark(0,0,321+(i%2)*118,-1,.81);c.restore()
  }
 }else if([7,19].includes(n)){
  let base=X+210,hit=band(u,.526,.691,.938)
  for(let i=0;i<18;i++){
   let q=noise(i+9),x=base+(i%2?1:-1)*q*1099
   let h=hit*(970-400*q)*(.5+.65*noise(i+31))
   c.save();c.translate(x,893);c.rotate(n===6?.73:(q-.5)*.41)
   const g=c.createLinearGradient(0,0,0,-h);g.addColorStop(0,white);g.addColorStop(.29,main);g.addColorStop(1,sub+'00')
   c.fillStyle=g;c.beginPath();c.moveTo(-42,0);c.lineTo(0,-h);c.lineTo(40,-h*.31);c.lineTo(111,0);c.fill();c.restore()
   mark(x,830-h*.8,44+61*q,-.87+.43*sin(i+t),hit)
  }
  mark(base+67,411,big*1.4,n===6?-1:2.08,.69)
 }else if(n===9){
  mark(X-71,449,435,-.1,.87)
  for(let j=0;j<5;j++){
   let k=(j-2)*126,dx=X+325+release*514
   mark(dx,453+k,100-j*7,-.53,.98)
   line(white,6,[X-58,451],[X+183,453+k],[dx,453+k])
  }
 }else if(n===11){
  for(let dir of [-1,1]){
   for(let i=0;i<46;i++){
    let q=i*.216+t*3,dx=i*42-955
    mark(X+dx,441+dir*(210*sin(q)+108*cos(q*2))-dx*.18,42+14*sin(q),dir*q,.75)
   }
  }
  mark(X+324,450,142+91*release,t*1.1,.93)
 }else if(n===10){
  for(let j=0;j<3;j++){
   c.save();c.translate(X,461);c.rotate((-1+j)*.61+.35*cos(t+j))
   let rx=471+103*j-release*120,ry=158+42*j
   c.beginPath();c.ellipse(0,0,rx,ry,0,0,TAU)
   c.strokeStyle=j===1?white:main;c.lineWidth=5+j*2;c.stroke()
   for(let i=0;i<5;i++){
    let theta=TAU*i/5+t*(1.05+.35*j)
    mark(rx*cos(theta),ry*sin(theta),i?42:92,theta*.54)
   }
   c.restore()
  }
  mark(X,436,big*.82,t*.42,.65)
 }else if(n===14||n===15||n===23){
  for(let j=0;j<6;j++){
   const y=511+j*50+193*sin(t*3+j*.18)
   line(j%2?main:white,4,[X-1200,y+40],[X-500,2*y-834],[X+500,206],[X+1200,y+57])
  }
  for(let i=-12;i<=12;i++){
   const offset=t*3+(i*.43)+(n===23&&i<0?-4*t:0),h=325+251*cos(offset),xx=X+i*93
   if(n===14){
    c.save();c.translate(xx,F);c.rotate(-.13);c.globalAlpha*=.5
    c.fillStyle=i%7===1||i%7===3||i%7===4?sub:white;c.fillRect(-37,-h,74,h)
    c.restore()
   }
   mark(xx,640-h*.74+143*sin(offset),52+31*sin(offset),cos(offset)*.36,.95)
  }
 }else if(n===16){
  for(let j=0;j<174;j++){
   const v=noise(j+22),dx=((j%17)-8)*97,y=90+96*Math.floor(j/17)
   let xx=X+dx+(1-release)*Math.floor(v*5)*84
   c.fillStyle=v>.73?white:v>.6?sub:main+'66';c.globalAlpha=alpha*limits(.55+.5*sin(t*8+j))
   c.fillRect(xx,y,33+42*v,28+47*v)
  }
  c.globalAlpha=alpha;mark(X+297,416,260+81*release,-.07,.91)
 }else if(n===18){
  for(let j=0;j<34;j++){
   let x=X-1150+j*69,k=limits((u-.389)*4.8-.42*j/34),h=k*(209+153*noise(j+7))
   mark(x,F-h*.68,h,.17+.29*sin(t*3-j*.2),.88)
  }
  spray(15,16,806,1978)
 }else if(n===20){
  for(let i=0;i<19;i++){
   let z=(u-.32)*1.49+noise(i+19)*.67,x=(noise(i+7)-.51)*1752+184*sin(z*7+i)
   mark(X+x,889*z-201,58+194*noise(i),z*2.8+i,.75)
  }
 }
 c.restore()
}
