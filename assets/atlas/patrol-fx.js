import P from './patrol.cjs';
import {block,oval} from './patrol-land.js';
import {sat,ease} from './patrol-motion.js';
const {sin,cos,PI}=Math;
const white='#fff9e2',cyan='#7cfff7';
export function trail(c,x,y,X,Y,tint,width=2){
  c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);
  c.strokeStyle=tint;c.lineWidth=width;c.stroke();
}
function ribbon(c,x,y,rx,ry,a,b,w,col){
  // A tapered outer edge and a narrow hot core share the same swept tip.
  for(const core of [false,true]){
    c.beginPath();
    for(let i=0;i<=20;i++){
      const t=i/20,theta=a+t*(b-a),r=core?-.6:0;
      c.lineTo(x+(rx+r)*cos(theta),y+(ry+r)*sin(theta));
    }
    for(let i=20;i>=0;i--){
      const t=i/20,theta=a+t*(b-a),r=(core?.6:0)+w*(core?.34:1)*Math.sin(Math.PI*t*.85)*t**.38;
      c.lineTo(x+(rx-r)*cos(theta),y+(ry-r)*sin(theta));
    }
    c.closePath();c.fillStyle=core?white:col;c.fill();
  }
}
function flash(c,x,y,d,color){
  if(d<.5)return;
  block(c,x-d,y-1,2*d+1,3,color);block(c,x-1,y-d,3,2*d+1,color);
  block(c,x-d*.74,y,1+d*1.48,1,white);block(c,x,y-d*.74,1,1+d*1.48,white);
  block(c,x-1,y-1,3,3,white);
}
// Weapons turn around the hand or a close flank socket. Nothing is launched.
const paths=[
  [-1.16,.16,.45],[-.16,0,-.05],[-1.48,.22,.62],[.54,-.18,-.85],
  [.63,-.39,-1.28],[-1.36,.04,.55],[-1.35,.12,.51],[.38,-.14,-1.02],
  [-.69,.21,.56],[-1.02,-.04,.45],[-1.48,.18,.52],[.58,-.18,-.66]
];
const shortest=(a,b,t)=>a+Math.atan2(sin(b-a),cos(b-a))*t;
export function swing(c,m,frame,blade){
  const {sx,sy,quiet,sub,hand,home,floor,x,unit}=frame;
  const {k,delay,main,slot}=m;
  const age=m.age+sub,after=age-delay,dir=m.facing;
  const [hx,hy,homeAngle]=home;
  const gather=ease(age/4),cut=ease((age-4)/4),over=ease(after/3);
  const settle=ease((age-11)/(m.life-11)),hold=gather*(1-settle);
  const facing=k===0?(m.beat-1)%3:0;
  const [start,impact,end]=facing===1?[.59,-.34,-1.09]:facing===2?[-1.39,.24,.55]:paths[k];
  // Secondary hilts fan out at the lead shoulder, with all tips closing
  // towards the target on the same frame. Keep the hand and face visible.
  const fan=(slot%2?-1:1)*Math.ceil(slot/2);
  const gripX=main?hand[0]:x+dir*(13+Math.abs(fan)*1.7);
  const gripY=main?hand[1]:floor-18+fan*5.6;
  const ax=hx+(gripX-hx)*hold,ay=hy+(gripY-hy)*hold;
  const clr=P.colors[m.item.element],spec=P.arms[k],wide=spec.arc===360;
  const reach=main?1.04+cut*.12:.92;
  const limit=Math.asin(sat((floor-ay+1)/(26*reach)));
  const aim=Math.atan2(sy(m.y)-12-ay,Math.max(8,Math.abs(sx(m.x)-ax)));
  const contact=main?impact*.22+Math.max(-.65,Math.min(.59,aim))*.83:
    Math.atan2(sy(m.y)-floor,Math.max(12,Math.abs(sx(m.x)-x)))*.56-.04*fan;
  const local=start+(contact-start)*cut+(end-contact)*over;
  const angle=dir*(PI/2+Math.min(limit,local));
  const turn=shortest(homeAngle,angle,hold);
  c.save();c.globalAlpha*=main?1:.82;
  if(age>4&&after<7){
    c.save();c.globalAlpha*=(1-ease(after/7))*(main?1:.5)*(quiet?.48:1);
    const radius=Math.min(P.melee-1,Math.max(23,Math.hypot(sx(m.x)-x,sy(m.y)-floor)+2));
    const origin=floor-14;
    if(wide){
      const a=dir*((age-4)*.54-.5);
      for(const t of [a,a+PI])ribbon(c,x,origin,Math.max(20,cut*radius),Math.max(9,cut*radius*unit/1.34),t-dir*2.76,t,main?5:2,clr);
    }else if(!spec.arc){
      // A thrust leaves a narrow highlight along the steel itself.
      trail(c,ax,ay,ax+sin(turn)*23*reach,ay-cos(turn)*23*reach,clr,4);
    }else{
      const down=start<impact?1:-1;
      const point=dir>0?0:PI,sweep=Math.min(1.55,spec.arc*PI/360);
      const tilt=Math.atan2(sy(m.y)-floor,Math.max(10,Math.abs(sx(m.x)-x)));
      const base=point+dir*(tilt-down*sweep);
      const tip=point+dir*(tilt+down*(sweep*(cut-1)+over*.85));
      ribbon(c,x,origin,radius,radius*.73,base,tip,main?(k===2||k===10?9:6):2.4,clr);
      if(main&&!quiet)ribbon(c,x,origin,radius-4,radius*.73-3,base,tip,1.5,white);
    }
    c.restore();
  }
  blade(c,k,ax,ay,turn,clr,reach*(main?.84+.16*gather:.89));
  if(!quiet&&m.item.plus>=3&&age<5)flash(c,ax,ay,2.5,clr);
  c.restore();
}

// An individual wind-up marker on each attacker, one timing ring on the target.
export function tell(c,a,sx,sy,first){
  const q=sat(1-a.wind/a.total),hot=a.wind<=P.parryWindow;
  const tint=hot?white:'#ff6449',x=sx(a.tx),y=sy(a.ty),u=sx(a.x),v=sy(a.y);
  c.save();
  const size=hot?6:4;
  for(const side of [-1,1]){
    trail(c,u+side*size,v+4,u,v+8,'#651830',4);
    trail(c,u+side*size,v+4,u,v+8,tint,2);
  }
  if(first){
    const r=hot?15:15+12*(1-q);
    for(const [color,line] of [['#591328',4],[tint,hot?2.6:1.8]]){
      c.beginPath();c.ellipse(x,y+1,r,r*.43,0,-PI/2,-PI/2+2*PI*(hot?1:.14+.86*q));
      c.strokeStyle=color;c.lineWidth=line;c.stroke();
    }
    for(const sign of [-1,1]){
      const tip=x+sign*(r+2);
      for(const dir of [-1,1])trail(c,tip,y+1,tip+sign*4,y+1+dir*3,tint,2);
    }
  }
  c.restore();
}
export function effect(c,e,k,X,Y,sx,sy,unit,quiet){
  const tint=e.kind==='hurt'?'#ff725f':e.kind==='break'?'#ffc669':P.colors[e.element]||cyan;
  if(e.kind==='strike'){
    const q=ease(k*2);
    c.save();c.translate(0,sy(0));c.scale(1,unit/1.34);c.globalAlpha*=1-q*.85;
    for(const b of e.areas){
      const r=b.r*(.72+.28*q);
      ribbon(c,sx(b.x),b.y*1.34,r,r,b.angle-b.half,b.angle+b.half,7,'#ff7841');
    }
    c.restore();
  }
  if(e.kind==='evade')for(let i=0;i<4;i++)trail(c,X-6,Y-7+i*4,X+e.dx*ease(k)*31,Y-7+i*4+e.dy*ease(k)*21,cyan,1.3);
  if(e.kind==='recall'||e.kind==='phase'||e.kind==='spawn'){
    const r=(e.kind==='spawn'?18:P.melee)*Math.sqrt(k),t=k*PI*1.35;
    for(let j=0;j<2;j++)ribbon(c,X,Y+12,r,r*unit/1.34,t+j*PI,t+j*PI+3,5,e.kind==='phase'?'#ff994d':cyan);
  }
  if(e.kind==='counter'){
    const f=sx(e.from),r=sy(e.row)-15,angle=Math.atan2(Y-r,X-f);
    const radius=Math.min(P.melee,Math.max(16,Math.hypot(X-f,Y-r)));
    ribbon(c,f,r,radius,radius,angle-1.2,angle+1.15,7*(1-k),cyan);
    if(!quiet)flash(c,X,Y,14*(1-k),cyan);
  }
  if(e.kind==='break'){
    const q=ease(Math.min(1,k*1.9));
    for(let i=-1;i<=1;i++){
      const tx=X+(sx(e.toX)-X)*q+sin(q*PI)*i*11;
      const ty=Y+(sy(e.toY)-17-Y)*q-sin(q*PI)*(25+i*8);
      if(q<1)flash(c,tx,ty,3-i*.7,tint);
    }
  }
  if(quiet||k>.56||!['hit','hurt','break'].includes(e.kind))return;
  const impact=1-k/.56;
  if(k<.27)flash(c,X,Y,(e.crit?13:e.count>1?10:7)*impact,tint);
  for(let j=0;j<(e.kind==='break'?13:6);j++){
    const angle=j*2.4+e.x,r=(e.boss||e.kind==='break'?62:41)*k;
    const x=X+cos(angle)*r,y=Y+sin(angle)*r+33*k*k;
    const col=j%3?tint:white;
    if(e.element===0)block(c,x,y-16*k,2,2+impact*4,col);
    else if(e.element===1)oval(c,x,y,1,1+impact,col);
    else if(e.element===2)trail(c,x,y,x+3,y-4*impact,col,1.5);
    else if(e.element===3)ribbon(c,x,y,6,3,angle,angle+2.5,2,col);
    else block(c,x,y,2+j%2,2,col);
  }
}
