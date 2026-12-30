// Each strip owns its pixels. Bake the slow layers once on resize or island change.
import P from './patrol.cjs';
const {floor:F,round:R,sin,cos}=Math;
export const palettes=[
  // upper sky, haze, far/near rock, trees and leaf light, sand, path, shade, sea, deep, sun
  '388bcb a3e6ef 72aac4 427f9b 10434c 176963 47a967 99ce62 f6d18c ffe4a7 d89968 3cacae 133d68 fff6bd',
  'c85862 ffdb9d d77d68 974463 542942 9d2c37 e24d28 ff982e ed9a59 ffc476 ac5451 a14a54 3b294f fff2b0',
  '75b4db fde5de 969dcc 646aa5 322e67 704687 d875a5 ffbbcf e6c7c1 ffe9cf b1839c 659fbc 163363 ffffea',
  '19204f 928cc1 515084 373568 192546 183c60 466ba0 8dacdc 898aa6 c4adc0 635674 366894 10243e ffe891',
  '171c4a 7fbcca 477992 275072 171c44 154567 177485 4bc6b6 719caa 96cabe 49668d 256984 0c1d42 c8ffff'
].map(s=>s.split(' ').map(x=>'#'+x));
function blend(a,b,k){
  let color='#';
  for(const i of [1,3,5])color+=R(parseInt(a.slice(i,i+2),16)*(1-k)+parseInt(b.slice(i,i+2),16)*k).toString(16).padStart(2,'0');
  return color;
}
function ramp(c,w,top,height,a,b,steps=22){
  for(let i=0;i<steps;i++){
    const y=F(i*height/steps);
    c.fillStyle=blend(a,b,i/(steps-1));c.fillRect(0,top+y,w,F((i+1)*height/steps)-y);
  }
}
export function block(c,x,y,w,h,col){
  if(col)c.fillStyle=col;
  c.fillRect(R(x),R(y),R(w),R(h));
}
export function oval(c,x,y,w,h,col){
  w=R(w);h=Math.max(1,R(h));x=R(x);y=R(y);c.fillStyle=col;
  for(let j=-h;j<=h;j++){
    const half=F(Math.sqrt(1-(j*j)/(h*h))*w);
    c.fillRect(x-half,y+j,1+half*2,1);
  }
}
export function pixelLine(c,x,y,u,v,col,d=1){
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))));
  c.fillStyle=col;for(let i=0;i<=n;i++)c.fillRect(R(x+(u-x)*i/n),R(y+(v-y)*i/n),d,d);
}
function make(w,h){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const g=canvas.getContext('2d');g.imageSmoothingEnabled=false;return g;
}
function random(seed){
  return (n=1)=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)*n;
}
function tree(c,x,y,h,p,r,thin=false){
  const [,,,,dark,low,mid,lit]=p;
  const wood=blend(dark,'#4a262a',.42),bark=blend(wood,mid,.35);
  const side=r()>.5?1:-1,dx=side*h*.13;
  const trunk=(a,b,u,v,d)=>{
    pixelLine(c,a,b,u,v,wood,d);pixelLine(c,a,b,u,v,bark,Math.max(1,F(d/3)));
  };
  oval(c,x,y,h*.26,3,dark);
  trunk(x-3,y-6,x+dx-2,y-h*.37,F(h*.095));trunk(x+dx,y-h*.37,x-dx*.3,y-h*.73,F(h*.059));
  const branches=thin?4:8;
  for(let i=0;i<branches;i++){
    const j=i/branches,dir=i%2===0?-1:1;
    const xx=x+dir*(.45-j*.25)*h+r(h*.13),yy=y-h*(.49+j*.46)+r(h*.08);
    trunk(x+dx*(.99-j*1.28),y-h*(.32+j*.32),xx,yy,Math.max(2,F(h*.043)));
    const scale=thin?.7:1;
    const w=h*(.17+r(.14))*scale,b=h*(.105+r(.104))*scale;
    oval(c,xx,yy,w,b,dark);
    for(let k=0;k<18;k++){
      const a=r(6.28),u=xx+cos(a)*w*r(1.24),v=yy+sin(a)*b*r(1.15);
      const size=2+r(w*.36),tone=(v-yy)/b+(u-xx)/w*.25+r(.88);
      oval(c,u,v,size,size*.70,tone>.95?dark:low);
      if(tone<.91)oval(c,u-1,v-2,size*.88,size*.54,mid);
      if(tone<.29)oval(c,u-2,v-3,size*.66,size*.37,lit);
    }
    for(let k=0;k<42;k++){
      const u=r(2)-1,v=r(2)-1;
      block(c,xx+u*w*1.32,yy+v*b*1.3,2+r(3),1+r(1.5),v>.34?low:v>.01?mid:lit);
    }
  }
}
function tower(c,x,y,h,p,r,night){
  const stone=blend(p[9],p[3],.36),shadow=blend(p[3],p[4],.40),ink=p[4];
  const roof=(v,w)=>{
    for(let i=0;i<10;i++){
      const d=R(w*(.32+.68*(i/9)**1.8));
      block(c,x-d,v-10+i,d*2+1,1,i===9?ink:i%3?shadow:p[3]);
    }
    pixelLine(c,x-w-3,v-3,x-w+1,v-1,ink,2);
    pixelLine(c,x+w+2,v-3,x+w-1,v-1,ink,2);
    block(c,x-w,v,2*w+1,1,p[10]);
  };
  for(let i=0;i<h-13;i++){
    const w=R(5+i/h*5);
    block(c,x-w,y-h+13+i,w*2+1,1,shadow);block(c,x-w,y-h+13+i,w*.86,1,stone);
    if(i%10===0)block(c,x-w,y-h+13+i,w*2+1,1,ink);
    if(i%14<4)block(c,x-2,y-h+13+i,3,1,ink);
  }
  for(let i=0;i<(night?3:1);i++){
    const v=y-h+11+i*13;
    block(c,x-8-i,v,17+i*2,9,ink);
    block(c,x-6-i,v+2,13+i*2,5,p[13]);block(c,x-2,v,1,8,ink);block(c,x+4,v,1,8,ink);
    roof(v,14+i*3);block(c,x-10-i*3,v+8,21+i*6,2,ink);
  }
  pixelLine(c,x,y-h,x,y-h-10,ink);
  for(let i=0;i<14;i++)block(c,x+i+1,y-h-10+sin(i*.45),1,5-i*.26,night?p[13]:'#dc5536');
  for(let k=0;k<7;k++){
    const u=x+13+k*12,v=y-6-r(10);
    block(c,u,v,13,y-v+6,shadow);block(c,u,v,5,y-v+6,stone);
    block(c,u-1,v-2,16,3,ink);block(c,u+7,v+3,3,3,p[13]);
  }
}
function ridge(c,w,base,height,p,r,phase,front){
  let delta=0;
  for(let x=0;x<w;x++){
    delta=delta*.87+r(3)-1.5;
    const y=F(base-height*(.48+.22*sin(.046*x+phase)+.19*cos(x*.022)+.075*sin(x*.116)+.06*cos(x*.21))+delta);
    const light=sin(.046*x+phase+.8)>.42;
    block(c,x,y,1,base-y,light?blend(p[2],p[1],front?.1:.44):front?p[3]:p[2]);
    if(front){
      if(r()>.56)block(c,x,y+r(7),1,r(18),p[2]);
      block(c,x,base-5-r(8),1,16,blend(p[3],p[4],.32));
    }
  }
}
function grove(c,w,base,p,r,z){
  for(let x=0;x<w;x+=2){
    const y=base-6+4*sin(x*.068)-r(4);
    block(c,x,y,2,base-y,p[4]);
    block(c,x,y-3,2,r(5)+3,p[5]);
    if(r()>.3)block(c,x,y-4,2,r(3)+1,p[6]);
  }
  for(let x=0;x<w;x+=16+r(34)){
    const y=base-2,h=12+r(22);
    pixelLine(c,x,y,x,y-h,p[4],2);
    for(let i=0;i<6;i++){
      const v=y-h+i*h*.128;
      oval(c,x,v,1+i*1.35,2+i*.26,p[5]);block(c,x-i,v-2,i+3,2,p[6]);
    }
  }
  for(let x=-7;x<w+40;x+=160+r(84))tree(c,x,base-2,52+r(36)+z*3,p,r);
}
function stone(c,x,y,n,p){
  oval(c,x,y,n,2,p[4]);
  oval(c,x,y-n*.32,n*.88,n*.48,p[3]);oval(c,x-2,y-n*.6,n*.63,n*.27,p[2]);
  block(c,x-n*.48,y-n*.75,n*.64,1,blend(p[1],p[9],.58));
}
function shore(c,w,top,bot,p,r){
  const h=bot-top;
  ramp(c,w,top,h,p[8],p[10],10);
  for(let j=0;j<w*h/26;j++){
    const v=r(h),x=r(w);
    block(c,x,top+v,2+r(12),1+r(1),blend(v<h*.4?p[8]:p[10],p[r()>.5?9:10],r(.65)));
  }
  for(let x=0;x<w;x++){
    const y=top+8+sin(x*.039)*6+cos(x*.097)*3+r(4);
    block(c,x,top,1,y-top,p[6]);block(c,x,y,1,r(2)+1,p[7]);
    const low=bot-6+sin(x*.072)*4-r(4);
    block(c,x,low,1,bot-low,p[5]);block(c,x,low-2,1,r(5),p[6]);
    const bottom=bot+4+4*sin(x*.052)+r(1.5);
    block(c,x,bot,1,bottom-bot,p[4]);
    block(c,x,bottom,1,r(1.3)+1,blend(p[1],p[13],.45));
  }
  for(let n=0;n<w/3;n++){
    const x=r(w),bottom=r()>.45;
    const v=bottom?bot-3+sin(x*.072)*4-r(4):top+3+sin(x*.039)*5;
    const h=1+r(7);
    pixelLine(c,x,v,x-2,v-h,bottom?p[4]:p[5],2);
    pixelLine(c,x,v,x+2,v-h,p[7]);
    if(r()>.68){block(c,x+2,v-h-1,2,2,r()>.66?p[13]:'#fff6eb');block(c,x+1,v-h,1,1,p[10]);}
  }
  for(let x=4;x<w;x+=48+r(42))stone(c,x,bot-1,4+r(9),p);
}
// Paint landmarks into the stationary shore once per room, below combat sprites.
function landmark(g,w,top,bot,p,r,room){
  if(!room)return;
  const mid=R(w/2);
  if([1,4,5].includes(room)){
    // The bridge crosses the whole field. In port the boards are only on the quays.
    const y1=room===5?bot-20:top+3,y2=room===4?top+21:bot-1;
    for(let y=y1;y<y2;y+=6)for(let x=-R(r(27));x<w;x+=33){
      const length=32;
      block(g,x,y,length,5,blend(p[10],p[8],.38+r(.25)));
      block(g,x,y,length,1,p[8]);block(g,x+1,y+2,1,1,p[10]);
      block(g,x+4+r(7),y+3,7+r(10),1,blend(p[10],p[8],.31));
    }
    for(let x=13;x<w;x+=43){
      block(g,x-3,y1-11,6,15,p[4]);block(g,x-2,y1-9,2,12,p[3]);block(g,x-4,y1-12,8,3,p[9]);
      block(g,x-4,y1-7,8,2,p[10]);
      if(x+43<w)for(let j=0;j<43;j++)block(g,x+j,y1-7+sin(j/43*Math.PI)*4,1,2,p[4]);
    }
    if(room===4||room===5)for(const x of [mid-116,mid+100]){
      const mast=room===4?43:56;
      block(g,x,top-mast,3,mast,p[4]);
      for(let y=4;y<mast-7;y++){
        const n=R((y-3)*.61);
        block(g,x+4,top-mast+y,n,1,y%13===0?p[10]:p[9]);
        block(g,x-n*.6,top-mast+y,n*.6,1,p[3]);
      }
      block(g,x+2,top-mast,10,4,'#ed6042');
    }
  }else if(room===3){
    for(let j=0;j<22;j++){
      const x=R(r(w)),h=R(8+r(27)),tilt=r()-.5;
      const hue=j%3?'#69dbce':'#85c2ef';
      for(let y=0;y<h;y++){
        const u=x+tilt*y,n=Math.max(1,Math.min(5,(h-y)*.58));
        block(g,u-n,top-y,n*2,1,blend(p[3],hue,.32));
        block(g,u-n,top-y,n,1,hue);block(g,u-n,top-y,1,1,'#ccfff6');
      }
    }
  }else{
    for(const sign of [-1,1])for(let j=0;j<3;j++){
      const x=mid+sign*(62+j*48),h=(room===6?50:32)-j*7;
      block(g,x-7,top-h,15,h,p[4]);block(g,x-5,top-h,8,h,p[3]);block(g,x-5,top-h,2,h,p[2]);
      for(const y of [top-6,top-h,top-h+5]){
        block(g,x-9,y,19,4,p[4]);block(g,x-8,y,17,1,p[9]);
      }
      block(g,x-4,top-h+9,9,h-16,room===6?'#aa3841':p[5]);
      oval(g,x,top-h+15,2,3,p[13]);oval(g,x,top-h-4,4,5,'#ef753b');oval(g,x,top-h-3,2,3,p[13]);
    }
  }
}
export function landscape(w,h,area,room=0){
  const accent=[0,2,1,4,1,3,3][room],mix=[0,.13,.16,.44,.26,.21,.35][room];
  const p=palettes[area].map((col,i)=>blend(col,palettes[accent][i],mix)),r=random(7471+area*364+room*953);
  const top=R(h*(w<h?.358:.374)),bot=R(h*(w<h?.682:.735)),horizon=top-20;
  const night=area>2,sky=make(w,h),far=make(w+156,h),near=make(w+344,h),trees=make(w+540,h),ground=make(Math.max(w,P.width+72)+24,h);
  const sunX=R(w*(area%2?.27:.62)),sunY=R(top*.57);
  ramp(sky,w,0,top,p[0],p[1],29);
  if(night)for(let j=0;j<w/2;j++)block(sky,r(w),r(horizon),1,1,r()>.7?p[13]:p[2]);
  const rad=R(Math.min(22,top*.147));
  for(let i=9;i>=0;i--){
    sky.globalAlpha=i?.042:1;oval(sky,sunX,sunY,rad+3*i,rad+3*i,p[13]);
  }
  if(area===3)oval(sky,sunX+6,sunY-4,rad-2,rad-2,blend(p[0],p[1],.53));
  for(let i=0;i<w/41;i++){
    const x=r(w+60)-30,y=r(horizon*.97);
    if(i>0&&Math.abs(x+24-sunX)<rad*1.6&&Math.abs(y-sunY)<rad*.8)continue;
    const white=blend(p[1],p[13],night?.08:.67);
    for(let t=0;t<9;t++){
      const u=x+r(54),b=r(12)+2;
      oval(sky,u,y-b*.34,b*1.65,b,white);
      oval(sky,u+4,y,b*1.62,b*.65,p[1]);
    }
    block(sky,x-19,y+2,89,2,white);
  }
  ridge(far,w+156,horizon+3,horizon*.65,p,r,2+area,false);
  ridge(near,w+344,horizon+3,horizon*.48,p,r,4+area,true);
  const quay=R(top-6);
  ramp(near,w+344,horizon,20,p[2],p[11],5);
  for(let x=0;x<w+344;x+=24+r(31)){
    const v=horizon+r(11);
    pixelLine(near,x,v,x,v-11,p[3]);
    for(let k=0;k<9;k++)block(near,x-k,v-10+k,k,1,p[13]);
    block(near,x-7,v,13,2,p[3]);
  }
  for(let x=R(w*.21);x<w+360;x+=226+r(100))tower(near,x,quay-11,R(Math.min(top*.50,72)),p,r,night||area===1);
  grove(trees,w+540,top+2,p,r,area);
  shore(ground,ground.canvas.width,top,bot,p,r);
  landmark(ground,Math.max(P.width+72,w),top,bot,p,r,room);
  ramp(sky,w,bot,h-bot,p[11],p[12],24);
  const mirror=make(w,h);
  // Draw a few repeatable marks over the baked planes. Coordinates here are
  // landscape pixels; none of the clocks or seeds belongs to the simulation.
  const wrap=(x,span)=>x-Math.floor(x/span)*span;
  const motes=Array.from({length:Math.ceil(w*.16)},()=>[r(w),r(1),r(1),r(6.28)]);
  const air=Array.from({length:Math.max(12,Math.ceil(w/16))},()=>[r(w),r(1),r(1),r(6.28)]);
  const reflection=blend(p[1],p[13],.58);
  function skyLife(c,cam,t){
    if(area===0){
      for(let i=0;i<3;i++){
        const x=R(wrap(w*.43+i*18+t*4.8-cam*.09,w+64)-24);
        const y=R(horizon*.35+sin(i*1.8)*7+sin(t*.7+i)*1.5),wing=R(sin(t*3+i*.6)*2);
        for(const side of [-1,1]){
          pixelLine(c,x,y,x+2*side,y-1,p[4]);
          pixelLine(c,x+2*side,y-1,x+(i?4:5)*side,y-wing,p[4]);
        }
        block(c,x,y+1,2,1,p[13]);
      }
    }else if(area===4){
      // Layer two folded curtains. Long horizontal steps follow the lower
      // hem, and each fold turns brighter where its projected width narrows.
      for(let band=0;band<2;band++){
        for(let x=-4;x<w+4;x+=4){
          const u=x+cam*.08,tide=t*.16+band*1.8;
          const fold=sin(u*.032+tide),crest=cos(u*.015-tide);
          const y=R(horizon*(.24+.16*band)+fold*3+crest*7);
          const len=5+R(5*(1+sin(u*.057+tide)));
          c.globalAlpha=.07+.05*(fold+1);
          block(c,x,y-len,4,len,'#3dd9b9');
          c.globalAlpha=.1+.08*(fold+1);
          block(c,x,y-len*.42,4,len*.42,p[7]);
          if(x%12===0)block(c,x,y-len-3,1,len+3,'#7de5d1');
          c.globalAlpha=.21+.15*(crest+1);
          block(c,x,y,4,1,'#a1f1dc');
        }
      }
      c.globalAlpha=1;
    }else if(area===2){
      c.globalAlpha=.24+.05*sin(t*.65);
      for(let j=0;j<4;j++){
        const x=sunX+(j-2)*15-cam*.06,y=sunY+7+j*3;
        block(c,x-13,y,23+j*3,1,'#ffd7b7');block(c,x+15,y-1,6,1,p[13]);
      }
      c.globalAlpha=1;
    }
  }
  function islandAir(c,cam,t,quiet){
    // On the daytime islands the wind moves seaward. In the evening the
    // lights hover close to the banks and leave the middle of the lane free.
    const step=quiet?2:1;
    for(let i=0;i<air.length;i+=step){
      const [origin,depth,size,phase]=air[i];
      const travel=wrap(origin+t*(4+size*3)-cam*.48,w+24)-12;
      const wave=sin(t*(.65+size*.3)+phase);
      if(area===0){
        const y=top+3+depth*8+wave*2;
        c.globalAlpha=.42+.22*wave;
        block(c,travel,y,2+R(size*3),1,p[13]);
        if(size>.65)block(c,travel+5,y-1,2,1,p[1]);
      }else if(area===1){
        const ember=i%4===0;
        const height=horizon+14;
        const y=ember?top-wrap(height*depth+t*(5+size*3),height):
          wrap(depth*height+t*(1+size),height)-2;
        c.globalAlpha=(ember?.78:.54)+.17*wave;
        block(c,travel+wave*(ember?3:1),y,ember?2:3,1,ember?'#ffc667':'#ffe2a4');
        if(ember)block(c,travel+wave*3,y+1,1,2,'#f5854c');
      }else if(area===2){
        const y=wrap(depth*(top+25)+t*(4+size*3),top+25)-5;
        const x=travel+wave*(3+size*5);
        const edge=cos(t*1.9+phase);
        c.globalAlpha=.88;
        block(c,x,y,edge>.25?3:2,edge<-.3?2:1,'#ffe1ed');
        block(c,x+(edge>0?1:-1),y+1,2,1,'#e17da1');
        if(size>.6)block(c,x+(edge>0?2:-1),y-1,2,1,'#ffbcd4');
      }else if(area===3){
        const y=top-18+depth*25+wave*4;
        const x=wrap(origin+wave*5-cam*.58,w+16)-8,blink=.5+.5*cos(t*2+phase);
        c.globalAlpha=.13+.27*blink;block(c,x-1,y-1,4,3,'#72c8fc');
        c.globalAlpha=.4+.55*blink;block(c,x,y,2,1,'#b5faff');
        if(blink>.85)block(c,x,y-1,1,3,'#e7ffff');
      }else{
        const rise=wrap(depth*(top+10)+t*(2+size*3),top+10);
        const x=wrap(origin+wave*4-cam*.39,w+12)-6,y=top+6-rise;
        c.globalAlpha=.44+.23*wave;
        block(c,x,y,2,2,'#87efce');
        if(size>.55){block(c,x+1,y,2,1,'#d6fff1');block(c,x,y+3,1,1,p[7]);}
      }
    }
    c.globalAlpha=1;
    if(area===3){
      // Broad, broken strips collect along the distant bank.
      for(let j=0;j<6;j++){
        const x=wrap(w/5*j+t*(1+j*.22)-cam*.31,w+88)-44,y=top+3+sin(j*2.7+t*.3)*4;
        c.globalAlpha=.15;block(c,x,y,38+(j%3)*8,2,'#9cbede');
        c.globalAlpha=.11;block(c,x+6,y-2,21+(j%3)*6,2,'#b5d1df');
        block(c,x-8,y+2,57+(j%3)*8,2,'#99b8e1');
      }
      c.globalAlpha=1;
    }
  }
  function paint(c,cam,time,quiet){
    const t=quiet?0:time,wind=t*.78;
    c.drawImage(sky.canvas,0,0);skyLife(c,cam,t);
    c.drawImage(far.canvas,-R(cam*.18),0);
    c.drawImage(near.canvas,-R(cam*.38),0);
    // Ripple bands end at the grove, so their light stays on the far water.
    for(let j=0;j<air.length;j++){
      const [origin,depth,size,phase]=air[j];
      const x=wrap(origin+t*(1+size)-cam*.38,w),y=horizon+2+depth*11;
      c.globalAlpha=.20+.19*(1+sin(t*1.4+phase));
      block(c,x,y,3+size*8,1,reflection);
    }
    c.globalAlpha=1;
    c.drawImage(trees.canvas,-R(cam*.68),0);
    c.drawImage(ground.canvas,-R(cam),0);
    // Horizontally displace short reflected bands, retaining the local shoreline.
    mirror.drawImage(c.canvas,0,0);c.globalAlpha=.30;
    for(let j=0;j<h-bot-7;j+=2){
      const u=R(sin(j*.5+wind*2)*3);
      c.drawImage(mirror.canvas,0,bot-4-F(j*.78),w,2,u,bot+7+j,w,2);
    }
    for(let j=0;j<motes.length;j++){
      const [x,y,a,q]=motes[j];
      const u=wrap(x+wind*3-cam*.57,w),v=bot+9+y*(h-bot-10);
      const glint=sin(2*wind+q);
      c.globalAlpha=.18+.20*(1+glint);block(c,u,v,2+a*9,1,reflection);
      if(area===0&&j%8===0&&glint>.66){
        c.globalAlpha=.45+(glint-.66);
        block(c,u+2,v-1,1,3,p[13]);block(c,u,v,5,1,p[13]);
      }
    }
    c.globalAlpha=1;
    islandAir(c,cam,t,quiet);
  }
  return {paint,top,bot,p};
}
