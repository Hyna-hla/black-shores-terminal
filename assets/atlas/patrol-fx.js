import P from './patrol.cjs';
import {block,oval,pixelLine as line} from './patrol-land.js';
import {sat,ease} from './patrol-motion.js';
const {sin,cos,PI,round:R}=Math;
const white='#fff9e2',cyan='#7cfff7',gold='#ffcb62',ink='#431e36';
export const crystal=['#ffc669','#ff7976','#74f6bd','#91daff'];

// Sample in logical landscape pixels, even when the display canvas is 3x.
export function pixelArc(c,x,y,rx,ry,color,a=0,b=2*PI,width=1){
  const steps=Math.ceil(Math.max(rx,ry)*Math.abs(b-a)*1.3);
  if(!steps)return;
  c.fillStyle=color;
  for(let i=0;i<=steps;i++){
    const angle=a+(b-a)*i/steps;
    c.fillRect(R(x+rx*cos(angle)),R(y+ry*sin(angle)),width,width);
  }
}
function ribbon(c,x,y,rx,ry,a,b,w,col){
  // Lay down a tapered blade of colour, then a continuous white cutting edge.
  const steps=Math.ceil(Math.max(rx,ry)*Math.abs(b-a)*1.3);
  if(!steps||w<.5)return;
  c.fillStyle=col;
  for(let i=0;i<=steps;i++){
    const t=i/steps,theta=a+t*(b-a),dx=cos(theta),dy=sin(theta);
    const width=w*sin(PI*t*.85)*t**.38;
    for(let j=0;j<width;j++)c.fillRect(R(x+(rx-j)*dx),R(y+(ry-j)*dy),1,1);
  }
  pixelArc(c,x,y,rx,ry,white,a+(b-a)*.28,b);
}
function flash(c,x,y,d,color){
  const r=R(d);
  if(r<1)return;
  block(c,x-r,y-1,2*r+1,3,color);block(c,x-1,y-r,3,2*r+1,color);
  block(c,x-r-1,y,2*r+3,1,white);block(c,x,y-r-1,1,2*r+3,white);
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
      const tx=ax+sin(turn)*23*reach,ty=ay-cos(turn)*23*reach;
      line(c,ax-1,ay-1,tx-1,ty-1,clr,3);line(c,ax,ay,tx,ty,white);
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

// One target ring for the earliest attack, even when several enemies lock on.
export function tell(c,a,sx,sy,first,quiet){
  const hot=a.wind<=P.parryWindow,q=sat(1-a.wind/a.total);
  const tint=hot?gold:'#ff6846',x=sx(a.tx),y=R(sy(a.ty))+1,u=sx(a.x),v=R(sy(a.y));
  for(const side of [-1,1]){
    line(c,u+side*5-1,v+3,u-1,v+7,ink,4);
    line(c,u+side*5,v+4,u,v+8,hot?white:tint,2);
  }
  if(!first)return;
  const opening=hot&&!quiet?(a.wind-1)/(P.parryWindow-1):0;
  const r=hot?12+R(5*opening):quiet?22:17+R(10*(1-q));
  const end=-PI/2+2*PI*(hot?1:.14+.86*q);
  pixelArc(c,x-1,y-1,r,r*.44,ink,-PI/2,end,4);
  pixelArc(c,x,y,r,r*.44,tint,-PI/2,end,2);
  if(hot)pixelArc(c,x,y,r,r*.44,white);
  for(const side of [-1,1]){
    const tip=x+side*(r+2);
    for(const d of [-1,1])line(c,tip,y,tip+side*4,y+d*3,tint,2);
    if(hot){
      const mark=y+side*R(r*.44+2);
      block(c,x-1,mark+(side<0?-4:0),3,5,ink);
      block(c,x,mark+(side<0?-3:0),1,4,white);
    }
  }
  if(hot)flash(c,x,y,3+7*opening**3,gold);
}

function fracture(c,e,k,X,Y,tx,ty){
  const color=crystal[e.attr],shards=e.shell?14:7;
  if(k<.42){
    const p=k/.42;
    for(let i=0;i<shards;i++){
      const angle=i*2.4+e.x,r=(11+i%4*5)*(1-(1-p)**3);
      const x=X+cos(angle)*r,y=Y+sin(angle)*r*.65-9*p+19*p*p;
      const h=R((i%3+2)*(1-p));
      if(h<1)continue;
      // Two facets and a bright broken edge, separated before the pickup flies.
      block(c,x-1,y-h,2,h*2,color);block(c,x,y-h-1,1,h+1,white);
      block(c,x-2,y-1,4,1,i%3?color:white);
    }
  }
  for(let i=-1;i<=1;i++){
    const q=sat((k-.07-(i+1)*.045)/.49);
    if(!q||q>=1)continue;
    for(let j=5;j>=0;j--){
      const p=Math.max(0,q-.034*j),f=ease(p),arc=sin(PI*p);
      const x=X+(tx-X)*f+i*arc*12,y=Y+(ty-Y)*f-arc*(23+i*7);
      if(j)block(c,x,y,j>2?1:2,1,j>2?color:white);
      else flash(c,x,y,2+arc,color);
    }
  }
}

function impact(c,e,k,X,Y){
  const heavy=e.weak||e.crit,base=P.colors[e.element]||cyan;
  const tint=e.kind==='hurt'?'#ff725f':base;
  const p=sat(k/.57),fade=1-p,spread=1-fade**3;
  if(heavy){
    const radius=5+spread*(e.crit?22:15);
    c.save();c.globalAlpha*=fade;
    for(let i=0;i<4;i++){
      const angle=i*PI/2+spread*.45;
      pixelArc(c,X,Y,radius,radius*.79,tint,angle,angle+1.17,2);
      if(e.crit)pixelArc(c,X,Y,radius+4,radius*.79+3,gold,angle+.42,angle+1.27);
    }
    c.restore();
    if(p<.5){
      const r=R((e.crit?23:16)*(1-2*p));
      line(c,X-r,Y+r*.65,X+r,Y-r*.65,tint,3);
      line(c,X-r-1,Y+r*.65,X+r+1,Y-r*.65,white);
      if(e.crit)line(c,X-r*.6,Y-r*.5,X+r*.6,Y+r*.5,gold,2);
    }
  }
  if(p<.48)flash(c,X,Y,(e.crit?14:e.weak?10:e.count>1?8:5)*(1-p*1.8),e.crit?gold:tint);
  const count=e.crit?12:e.weak?9:6;
  for(let j=0;j<count;j++){
    const angle=j*2.4+e.x,r=(heavy?22:14)*(1+j%3*.22)*spread;
    const x=X+cos(angle)*r,y=Y+sin(angle)*r*.77+8*p*p;
    const element=e.elements?.length?e.elements[j%e.elements.length]:e.element;
    const col=j%4===0?(e.crit?gold:white):P.colors[element]||tint;
    if(element===0)block(c,x,y-9*p,1+j%2,1+fade*4,col);
    else if(element===1)oval(c,x,y,1,1+fade,col);
    else if(element===2){
      line(c,x-2,y+3*fade,x+1,y,col);line(c,x-1,y,x+2,y-3*fade,col);
    }else if(element===3)pixelArc(c,x,y,5,3,col,angle,angle+2*fade);
    else block(c,x,y,1+j%2,2,col);
  }
}

export function effect(c,e,k,X,Y,sx,sy,unit,quiet){
  if(quiet)return; // Keep targeting, poses, labels and health readable without bursts.
  if(e.kind==='strike'){
    const q=ease(k*2);
    c.save();c.globalAlpha*=1-q*.85;
    for(const b of e.areas){
      const r=b.r*(.72+.28*q);
      ribbon(c,sx(b.x),sy(b.y),r,r*unit/1.34,b.angle-b.half,b.angle+b.half,7,'#ff7841');
    }
    c.restore();
  }else if(e.kind==='phase'){
    const fade=1-k,r=12+65*(1-fade**3);
    c.save();c.globalAlpha*=fade;
    pixelArc(c,X,Y+13,r,r*.29,'#ff7642',0,2*PI,3);
    pixelArc(c,X,Y+13,r+3,r*.29+2,'#ffe092');
    for(let i=0;i<15;i++){
      const angle=i*2.4,x=X+cos(angle)*r,y=Y+13+sin(angle)*r*.29;
      const rise=(5+i%4*4)*sin(k*PI);
      block(c,x,y-rise,2,2+5*fade,i%2?gold:'#ff8350');
      block(c,x+1,y-rise,1,2,white);
    }
    c.restore();
  }else if(e.kind==='recall'||e.kind==='spawn'){
    const r=(e.kind==='spawn'?18:P.melee)*Math.sqrt(k),t=k*PI*1.35;
    for(let j=0;j<2;j++)ribbon(c,X,Y+12,r,r*unit/1.34,t+j*PI,t+j*PI+3,5,cyan);
  }else if(e.kind==='counter'){
    const x=sx(e.from),y=sy(e.row)-15,angle=Math.atan2(Y-y,X-x);
    const r=Math.min(P.melee,Math.max(15,Math.hypot(X-x,Y-y))),dir=X<x?-1:1;
    const tip=angle+dir*(.28+1.24*ease(k*3.5)),fade=1-ease(k*1.5);
    ribbon(c,x,y,r+5,r+5,tip-dir*2.3,tip,8*fade,cyan);
    ribbon(c,x,y,r-1,r-1,tip-dir*1.8,tip,3*fade,gold);
    if(k<.28)flash(c,X,Y,14*(1-k/.28),cyan);
  }else if(e.kind==='slip'){
    const r=11+19*ease(k);
    for(const a of [0,PI])ribbon(c,X,Y,r,r*.63,a+k*3,a+k*3+2.25,4*(1-k),cyan);
  }else if(e.kind==='break')fracture(c,e,k,X,Y,sx(e.toX),sy(e.toY)-17);
  else if((e.kind==='hit'||e.kind==='hurt')&&k<.57)impact(c,e,k,X,Y);
}
