import P from './patrol.cjs';
import {block,oval,pixelLine as line} from './patrol-land.js';
import {sat,ease} from './patrol-motion.js';
const {sin,cos,PI,hypot}=Math;
const white='#fff9e2',ink='#231f38',cyan='#7cfff7';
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
function zap(c,x,y,X,Y,col,f){
  const dx=X-x,dy=Y-y,l=hypot(dx,dy)||1;
  let px=x,py=y;
  for(let i=1;i<=8;i++){
    const e=i===8?0:sin(f*2+i*7.92)*5;
    const u=x+dx*i/8+dy*e/l,v=y+dy*i/8-dx*e/l;
    trail(c,px,py,u,v,col,3);trail(c,px,py,u,v,white,.9);px=u;py=v;
  }
}
export function flight(c,m,frame,blade){
  const {sx,sy,quiet,sub,t,hand,home,floor}=frame;
  const {k,delay,main}=m;
  const age=m.age+sub,after=age-delay,hit=after>=0;
  const [hx,hy]=home;
  const hold=main?ease(age/3)*(1-ease((age-m.life+5)/5)):0;
  const ax=hx+(hand[0]-hx)*hold,ay=hy+(hand[1]-hy)*hold;
  const O=sx(m.from),Q=sy(m.row)-15,X=sx(m.x),Y=sy(m.y)-12;
  const dx=X-O,dy=Y-Q,r=Math.max(15,hypot(dx,dy)),dir=m.facing;
  const theta=Math.atan2(dy,dx||dir*.001);
  const clr=P.colors[m.item.element],evo=m.item.plus>=3;
  const a=Math.atan2(Y-ay,X-ax),power=main?1:.79;
  const release=ease((age-3)/5),easeOut=ease(after/9);
  c.save();
  c.globalAlpha*=(main?1:.78)*(quiet?.72:1);
  if(k===0){
    const beat=(m.beat-1)%3,sign=beat===1?-dir:dir;
    const sweep=ease((age-4)/5);
    // Cross the locked aim on the damage tick, with overshoot on both sides.
    const ang=theta+sign*(-1.28+1.58*sweep+.57*ease(after/4));
    const radius=Math.max(25,r+3),end=ang-sign*(sweep*1.79+.16);
    if(age>=4){
      c.save();c.globalAlpha*=1-ease(after/8);
      ribbon(c,O,Q,radius,radius,end,ang,(beat===2?10:7)*power,clr);
      if(!quiet)ribbon(c,O,Q,radius+4,radius+4,end+.56*sign,ang,1.75,clr);
      if(m.wide){
        const d=46+59*ease((age-5)/4);
        ribbon(c,O,Q,d,d*.68,theta-1.01,theta+1.01,10,cyan);
      }
      c.restore();
    }
    const aim=Math.atan2(Y-ay,Math.max(15,Math.abs(X-ax)));
    const reach=power*(1+.23*sin(ease(age/15)*PI));
    const limit=Math.asin(sat((floor-ay+1)/(22*reach)));
    const local=beat===1?.52+(.62*aim-1.12)*sweep-.49*ease(after/4):
      -1.21+(1.45+.6*aim)*sweep+.24*ease(after/3);
    const wrist=Math.min(limit,local);
    const tilt=dir*(PI/2+wrist);
    blade(c,k,ax,ay,tilt+(home[2]-tilt)*ease((age-13)/5),clr,reach);
  }else if(k===1){
    // The reverse sweep must still be visible across the targets on the second hit.
    const back=m.returning?ease((after-P.returnTime+4)/6):0;
    const L=128+P.reach(m.item)-P.arms[k].reach;
    const range=Math.max(r,L*hypot(dx,dy)/Math.max(12,hypot(m.x-m.from,m.y-m.row)));
    const q=ease((age-4)/4)*(1-back);
    const bx=ax+dir*18*back,by=ay+6*back;
    const u=bx+(O+cos(theta)*range-bx)*q,v=by+(Q+sin(theta)*range-by)*q;
    if(!m.returning&&hit)c.globalAlpha*=1-ease(after/6);
    if(m.returning&&after>P.returnTime)c.globalAlpha*=1-ease((after-P.returnTime)/5);
    const start=Math.max(0,q-.34);
    if(q>0){
      const tail=hit&&m.returning?Math.min(1,q+.36):start;
      const tx=bx+(O+cos(theta)*range-bx)*tail,ty=by+(Q+sin(theta)*range-by)*tail;
      trail(c,tx,ty,u,v,clr,4*power);trail(c,tx,ty,u,v,white,1);
      if(!quiet&&Math.abs(after)<4)trail(c,ax,ay,u,v,clr+'a0',1.8);
      if(m.returning&&Math.abs(after-P.returnTime)<2)trail(c,ax,ay,O+cos(theta)*range,Q+sin(theta)*range,clr,1.6);
    }
    const angle=theta+PI/2+(m.returning?dir*PI*ease(after/3):0);
    const turn=Math.atan2(sin(home[2]-angle),cos(home[2]-angle));
    blade(c,k,u,v,angle+turn*ease((after-P.returnTime)/3),clr,power);
  }else if(k===2){
    const pull=ease(age/5),slam=ease((age-5)/3);
    const x=ax+(X-ax)*pull,y=ay+(Y-ay)*pull-39*pull+27*slam;
    if(hit){
      const p=ease(after/10);
      c.save();c.globalAlpha*=1-p;
      ribbon(c,X,Y+9,6+p*40,3+p*14,0,2*PI,5,clr);
      for(let i=0;i<9;i++){
        const d=(i-4)*(3+6*p);
        block(c,X+d,Y+8-sin(p*PI)*(9+i%4*4),3,4,i%3?clr:ink);
      }
      c.restore();
    }
    blade(c,k,x+(hx-x)*easeOut,y+(hy-y)*easeOut,dir*(.9*(1-slam)-PI*slam+easeOut*PI),clr,1.2*power);
  }else if(k===3){
    const draw=ease(age/4),release=ease((age-4)/4);
    // Keep the drawn string and nock below the eye line.
    const u=ax+5*cos(a),v=main?Math.max(ay+2*sin(a),floor-21):ay+2*sin(a);
    c.save();c.translate(u,v);c.rotate(a);c.scale(power,power);
    for(let sign of [-1,1]){
      trail(c,0,0,-4,sign*9,ink,4);trail(c,-4,sign*9,-10,sign*13,ink,3);
      trail(c,0,0,-4,sign*9,clr,2.2);trail(c,-4,sign*9,-10,sign*13,clr,1.6);
      trail(c,-10,sign*13,-10-7*draw*(1-release),0,white,.85);
    }
    c.restore();
    if(after<3){
      c.globalAlpha*=1-ease(after/3);
      const xx=u+(X-u)*release,yy=v+(Y-v)*release;
      const length=15+10*release;
      trail(c,xx-length*cos(a),yy-length*sin(a),xx,yy,clr,2.5);
      trail(c,xx-length*cos(a),yy-length*sin(a),xx,yy,white,.85);
      for(let i of [-1,1])trail(c,xx,yy,xx-5*cos(a+i*.45),yy-5*sin(a+i*.45),white,1.6);
    }
  }else if(k===4){
    const q=ease(age/6);
    const xx=ax+(X-ax)*q,yy=ay+(Y-ay-35)*q;
    if(hit)c.globalAlpha*=1-ease(after/8);
    blade(c,k,xx,yy,0,clr,power);
    if(age>=5){
      ribbon(c,X,Y,18,6,0,2*PI,3,clr);
      zap(c,xx,yy,X,Y-36*(1-ease((age-5)/3)),clr,Math.floor(age*.5));
      if(hit&&!quiet)zap(c,X+14,Y-30,X,Y,white,age);
    }
  }else{
    const q=sat((age-1)/15),d=21+sin(q*PI)*41,rot=dir*(q*PI*2.5-.32)+theta;
    c.globalAlpha*=1-ease(after/9);
    ribbon(c,O,Q,d,d*.58,rot-dir*3.1,rot,6*power,clr);
    ribbon(c,O,Q,d,d*.58,rot+PI-dir*3.1,rot+PI,5*power,clr);
    for(const sign of [-1,1]){
      const x=O+sign*cos(rot)*d,y=Q+sign*sin(rot)*d*.58;
      blade(c,k,x,y,rot+sign*age*.65,clr,power*.67);
    }
  }
  if(!quiet&&evo&&age<5)flash(c,ax,ay,3+sin(t*8),clr);
  c.restore();
}

export function tell(c,a,sx,sy,unit,quiet){
  const q=sat(1-a.wind/a.total);
  const hot=a.wind<=P.parryWindow,stroke=hot?'#fff5be':'#ffb190';
  c.save();c.translate(0,sy(0));c.scale(1,unit/1.34);
  for(const b of a.areas){
    const x=sx(b.x),y=b.y*1.34;
    if(b.X===undefined){
      const ring=(r,fill,edge,w)=>{
        c.beginPath();c.arc(x,y,r,0,PI*2);
        if(b.inner){c.moveTo(x+b.inner,y);c.arc(x,y,b.inner,0,PI*2);}
        if(fill){c.fillStyle=fill;c.fill('evenodd');}
        c.strokeStyle=edge;c.lineWidth=w;c.stroke();
      };
      ring(b.r,hot?'#ed2a37a2':'#cf142a62','#9e1430',2);
      ring(Math.max(1,b.inner+(b.r-b.inner)*q),null,stroke,hot?2:1.2);
      for(let i=0;i<6;i++){
        const t=i*PI/3;
        trail(c,x+cos(t)*b.r,y+sin(t)*b.r,x+cos(t)*(b.r-4),y+sin(t)*(b.r-4),stroke,1.4);
      }
    }else{
      const X=sx(b.X),Y=b.Y*1.34;
      trail(c,x,y,X,Y,'#971732a6',b.r*2+1);
      trail(c,x,y,X,Y,hot?'#f04434c9':'#fc6746a0',Math.max(.1,b.r*2*q));
      const ang=Math.atan2(Y-y,X-x);
      for(let j=0;j<3;j++){
        const p=.12+((j*.32+(quiet?0:q*.67))%.84);
        const A=x+(X-x)*p,B=y+(Y-y)*p;
        for(let i of [-1,1])trail(c,A,B,A-5*cos(ang+i*.7),B-5*sin(ang+i*.7),stroke,1.65);
      }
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
      if(b.X!==undefined){
        trail(c,sx(b.x),b.y*1.34,sx(b.X),b.Y*1.34,'#ff6d40',8*(1-q)+2);
        trail(c,sx(b.x),b.y*1.34,sx(b.X),b.Y*1.34,white,2);
      }else{
        const r=b.inner+(b.r-b.inner)*(.36+.64*q);
        ribbon(c,sx(b.x),b.y*1.34,r,r,-PI,PI,7,'#ff7841');
      }
    }
    c.restore();
  }
  if(e.kind==='jump')zap(c,sx(e.from),sy(e.row)-15,X,Y,tint,Math.round(k*10));
  if(e.kind==='evade')for(let i=0;i<4;i++)trail(c,X-6,Y-7+i*4,X+e.dx*ease(k)*31,Y-7+i*4+e.dy*ease(k)*21,cyan,1.3);
  if(e.kind==='recall'||e.kind==='phase'||e.kind==='spawn'){
    const r=(e.kind==='spawn'?18:90)*Math.sqrt(k),t=k*PI*1.35;
    for(let j=0;j<2;j++)ribbon(c,X,Y+12,r,r*unit/1.34,t+j*PI,t+j*PI+3,5,e.kind==='phase'?'#ff994d':cyan);
  }
  if(e.kind==='counter'){
    const f=sx(e.from),r=sy(e.row)-18;
    trail(c,f,r,X,Y,'#31bfb7',8*(1-k)+1);trail(c,f,r,X,Y,white,2);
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
  if(quiet||k>.56||!['hit','hurt','break','interrupt'].includes(e.kind))return;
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
