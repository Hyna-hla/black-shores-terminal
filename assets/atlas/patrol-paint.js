import P from './patrol.cjs';
import {landscape,block,oval,pixelLine as line} from './patrol-land.js';
const {sin,cos,round:R,PI}=Math;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ink='#18223c',white='#fff5cf',gold='#ffbf53',foam='#76fceb';
const outlines=['M5 21L8 14L22 2L19 10L10 17Z','M5 19L7 13L22 2L15 17L10 18Z','M4 20L15 9M7 8L11 3L22 13L17 18Z','M3 21L19 5M5 4Q22 4 20 20L5 4M14 5L21 3L19 10','M4 20L14 10M7 8L15 2L22 9L14 16Z','M4 16L9 4L19 3L23 12L15 21Z M9 14L15 16L18 10L12 8Z'];
export function icon(w){
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+outlines[w.k]+'" fill="'+P.colors[w.element]+'" fill-rule="evenodd" stroke="#eafaff" stroke-width="1.2" stroke-linejoin="round"/><path d="M3 21L8 16M4 13L11 20" stroke="#f5ba63" stroke-width="2.6"/></svg>';
}
function blade(c,k,x,y,angle,tint,scale=1){
  c.save();c.translate(R(x),R(y));c.rotate(angle);c.scale(scale,scale);
  block(c,-1,-3,3,11,ink);block(c,0,1,1,6,gold);
  if(k===2){
    block(c,-7,-17,15,9,ink);block(c,-6,-16,13,6,tint);block(c,-4,-15,7,4,ink);block(c,-7,-17,3,2,white);
  }else if(k===3){
    for(let j=-9;j<=9;j++){
      const v=R(-9-j*j*.065);
      block(c,j,v,1,2,tint);block(c,j,-13,1,1,white);
    }
    block(c,0,-16,1,16,tint);
  }else if(k===4||k===5){
    const n=k===4?4:7;
    for(let i=0;i<n;i++){
      const a=i/n*2*PI,b=(i+1)/n*2*PI;
      line(c,sin(a)*7,-10+cos(a)*7,sin(b)*7,-10+cos(b)*7,ink,3);
      line(c,sin(a)*7,-10+cos(a)*7,sin(b)*7,-10+cos(b)*7,tint,2);
    }
    block(c,-1,-12,3,5,white);block(c,-2,-11,5,2,white);
  }else{
    const n=k===1?3:2;
    block(c,-n,-18,2*n+1,18,ink);
    for(let i=0;i<19;i++){
      const z=R(n*Math.min(1,(19-i)/6)),u=k===0?R(i*i*.009):0;
      block(c,-z+u,-i-2,z*2+1,1,ink);block(c,-z+u,-i-2,z*2,1,tint);block(c,-z+u,-i-2,1,1,white);
    }
    block(c,-4,-1,9,2,gold);
  }
  c.restore();
}
function resource(c,a,x,y,t){
  const color=['','#ff6664','#74f6bd','#91daff'][a.attr];
  x=R(x);y=R(y);
  oval(c,x,y,11,3,'#182e484c');
  for(const sign of [-1,1]){
    line(c,x,y-3,x+sign*9,y-13,ink,2);
    for(let i=0;i<3;i++){
      oval(c,x+sign*(8-i*2),y-3-i*3,5,3,'#165458');
      oval(c,x+sign*(9-i*2),y-4-i*3,4,1,'#49bd91');
      block(c,x+sign*(10-i*2),y-6-i*3,3,1,white);
    }
  }
  const v=y-15+R(1.3*sin(t*2.6+a.i));
  for(let i=-8;i<=8;i++){
    const w=R((8-Math.abs(i))*.7);
    block(c,x-w-1,v+i,2*w+3,1,ink);block(c,x-w,v+i,2*w+1,1,color);
    block(c,x-w,v+i,w,1,i<0?white:'#fff5');
  }
  block(c,x+1,v-3,2,3,'#fff');block(c,x-6,v-9,1,5,white);block(c,x-8,v-7,5,1,white);
}
function beast(c,a,x,y,t,z){
  const f=a.face,boss=a.boss;
  const k=!boss?a.kind:['c','f','a','f','w'][z],phase=sin(t*6+a.i);
  const rim=[gold,'#ff8298','#99fcf9','#a89bff','#61efff'][boss?z:k==='f'?1:k==='a'?2:0];
  const tone=boss?['#d75232','#af2643','#286590','#733ea3','#1754a0'][z]:k==='c'?'#e15238':k==='f'?'#942b5f':'#3372ac';
  const shade='#283355',lift=a.swing?4:a.wind?-2:0;
  c.save();c.translate(R(x),R(y));c.scale(f*(boss?1.58:1),boss?1.58:1);
  oval(c,0,0,boss?18:12,3,'#16233f58');
  c.translate(a.swing?4:a.wind?-2:0,-lift+R(phase));
  if(k==='c'){
    for(let i=-1;i<=1;i+=2){
      for(let j=0;j<3;j++){
        const u=i*(5+3*j),v=R(sin(t*11+j)*1.2);
        line(c,u,-8,u+i*3,-6,ink,3);line(c,u+i*3,-6,u+i*5,-2+v,ink,2);
        block(c,u+i*3,-6,2,2,rim);
      }
      const u=i*14,v=-16+R(phase*2)-lift;
      line(c,i*6,-8,u,v,ink,4);oval(c,u,v,6,6,ink);oval(c,u,v-1,5,4,tone);
      block(c,u-3,v-5,7,2,rim);block(c,u-i*5-1,v-2,7,2,ink);block(c,u-2,v-4,2,1,white);
    }
    oval(c,0,-10,12,10,ink);oval(c,0,-12,11,7,tone);oval(c,0,-15,9,4,rim);
    block(c,-6,-17,7,2,white);
    block(c,-8,-12,16,6,ink);
    for(const i of [-1,1]){line(c,i*4,-9,i*7,-11,white,2);block(c,i*8,-16,2,3,tone);}
  }else if(k==='f'){
    c.translate(0,-6+R(phase*2));
    for(const i of [-1,1]){
      const v=R(phase*5);
      for(let j=0;j<3;j++){
        line(c,0,-9+j*2,i*(19-3*j),-17+v+j*6,ink,4);
        line(c,0,-10+j*2,i*(19-3*j),-17+v+j*6,j===0?rim:tone,2);
      }
    }
    oval(c,0,-8,7,10,ink);oval(c,0,-11,6,6,tone);
    line(c,-6,-15,1,-21,rim,2);line(c,1,-21,7,-14,rim,2);
    block(c,-7,-11,13,5,ink);block(c,0,-10,4,2,white);
    block(c,0,-1,2,3,rim);
  }else if(k==='a'){
    for(const i of [-1,1]){
      block(c,i*5-2,-7,6,7,ink);block(c,i*5-1,-6,4,2,rim);
      oval(c,i*9,-12,6,7,ink);oval(c,i*9,-14,5,4,tone);block(c,i*9-3,-18,6,2,rim);
    }
    block(c,-7,-20,15,14,ink);block(c,-5,-12,11,4,tone);
    oval(c,0,-21,8,7,ink);oval(c,0,-23,7,4,tone);
    block(c,-5,-26,11,2,rim);block(c,0,-20,6,2,white);
    line(c,14,-1,16,-27,ink,2);line(c,16,-26,18,-31,rim,2);
  }else{
    c.translate(0,-12+R(3*phase));
    for(let i=-1;i<=1;i+=2)line(c,-12,-8,-26,-8+i*9+phase*3,shade,5);
    oval(c,3,-8,21,13,ink);oval(c,3,-8,20,11,tone);oval(c,3,-12,18,6,rim);
    oval(c,7,-3,14,5,shade);block(c,9,-9,13,5,ink);line(c,12,-6,18,-9,white,2);
    line(c,2,-5,-8,4,ink,5);line(c,2,-5,-9,4,rim,2);
    for(let i=0;i<4;i++)line(c,i*4,-3,i*4,0,white);
  }
  if(boss){
    const v=k==='a'?-31:k==='f'?-34:k==='w'?-38:-26;
    for(let j=-5;j<=5;j++)block(c,j,v-Math.abs(j)*.7,1,4+Math.abs(j)*.7,gold);
    block(c,-1,v-3,3,5,white);block(c,-5,v+3,11,1,ink);
  }
  if(a.wind){block(c,-1,-36,3,7,white);block(c,-1,-27,3,2,white);}
  c.restore();
}
function portal(c,x,y,p,t,active){
  oval(c,x,y,17,4,'#12142b44');
  const glow=active?foam:p[10];
  if(active)for(let i=-10;i<=10;i+=2)block(c,x+i,y-30+R(sin(i+t*3)*2),2,30,'#65efff55');
  for(const sign of [-1,1]){
    const u=x+sign*12;
    block(c,u-2,y-29,5,29,p[4]);block(c,u-2,y-29,1,29,p[9]);
    block(c,u-4,y-6,9,6,p[3]);block(c,u-4,y-6,9,2,p[2]);
    block(c,u-4,y-31,9,4,p[4]);block(c,u-3,y-30,7,2,gold);
  }
  block(c,x-18,y-34,37,4,p[4]);block(c,x-18,y-35,37,2,p[9]);
  for(let i=0;i<5;i++)block(c,x-12+i*2,y-40+i,25-i*4,1,p[4]);
  oval(c,x,y-32,4,4,ink);oval(c,x,y-33,2,2,glow);
  if(active)for(let i=0;i<7;i++)block(c,x+R(8*sin(i*9)),y-(i*14+t*16)%30,2,3,foam);
}
function stroke(c,color,w=1){c.strokeStyle=color;c.lineWidth=w;c.stroke();}
function arc(c,x,y,r,color,from=0,to=PI*2,w=1){
  c.beginPath();c.arc(x,y,r,from,to);stroke(c,color,w);
}
const baseHeight=a=>a.shell?26:a.boss?68:a.kind==='a'?32:a.kind==='f'?33:23;
export function renderer(canvas,labels,mini,actor,portrait){
  const c=canvas.getContext('2d',{alpha:false}),txt=labels.getContext('2d'),map=mini.getContext('2d');
  const scenery=document.createElement('canvas'),bg=scenery.getContext('2d',{alpha:false});
  const puppet=document.createElement('canvas');
  puppet.width=320;puppet.height=280;
  const doll=puppet.getContext('2d');
  doll.imageSmoothingEnabled=true;doll.imageSmoothingQuality='medium';
  const fx=[];let W=0,H=0,land,zone,cam=0,cssW,cssH,zoom,ay,ah,pose=0,poseBeat=1,trauma=0,etime=0;
  function size(s){
    cssW=canvas.clientWidth;cssH=canvas.clientHeight;
    const dpr=Math.min(2,devicePixelRatio||1);
    const ideal=Math.max(1,Math.round(Math.min(cssW/226,cssH/261)*dpr));
    const small=cssW>cssH&&cssH<530;
    const scale=small?Math.min(cssH/212,Math.max(1.82,ideal/dpr))*dpr:ideal;
    const w=clamp(R(cssW*dpr/scale),192,735),h=clamp(R(cssH*dpr/scale),202,614);
    const density=Math.min(3,Math.max(2,Math.round(scale)));
    if(w!==W||h!==H||zone!==s.p.area||canvas.width!==w*density){
      W=scenery.width=w;H=scenery.height=h;
      canvas.width=w*density;canvas.height=h*density;
      c.setTransform(density,0,0,density,0,0);bg.imageSmoothingEnabled=false;zone=s.p.area;
      land=landscape(w,h,zone);c.imageSmoothingEnabled=false;ay=land.top+8;ah=land.bot-ay-6;
    }
    labels.width=R(cssW*dpr);labels.height=R(cssH*dpr);zoom=labels.width/W;
    txt.setTransform(zoom,0,0,labels.height/H,0,0);
    cam=clamp(s.hero.x-W*.40,0,P.width-W);
  }
  function event(e,quiet){
    if(e.kind==='attack'&&e.main){pose=.365;poseBeat=e.beat;}
    if(e.kind==='hurt'||e.kind==='break'||e.kind==='recall')trauma=quiet?0:Math.max(trauma,e.boss?.95:.61);
    if(['attack','warn','found','full'].includes(e.kind))return;
    fx.push({...e,t:0,span:e.kind==='break'?1.08:e.kind==='hit'||e.kind==='hurt'?.59:.4});
    if(fx.length>86)fx.shift();
  }
  const sy=y=>ay+y*ah/P.depth;
  function textAt(str,x,y,color=white,px=8){
    txt.font='bold '+px+'px "Microsoft YaHei",sans-serif';txt.strokeStyle='#101d33';txt.lineJoin='round';
    txt.lineWidth=2;txt.textAlign='center';txt.strokeText(str,x,y);txt.fillStyle=color;txt.fillText(str,x,y);
  }
  function paint(s,dt,quiet,shake){
    etime+=dt;pose=Math.max(0,pose-dt);trauma=Math.max(0,trauma-dt*3.6);
    const h=s.hero,t=etime,amp=trauma**2*shake*4;
    const goal=clamp(h.x-W*.4,0,P.width-W);
    cam+=(goal-cam)*(quiet?1:1-Math.exp(-dt*11));
    const off=R(cam+amp*sin(t*106)),sx=x=>R(x-off),v=R(amp*sin(t*128));
    const x=sx(h.x),y=R(sy(h.y)),u=R(Math.min(52,H*.17,W*.236));
    c.save();c.translate(0,v);txt.clearRect(0,0,W,H);
    land.paint(bg,off,quiet?0:t,quiet);
    c.drawImage(scenery,0,-v,W,H);
    portal(c,sx(21),sy(50),land.p,t,s.p.area>0);portal(c,sx(716),sy(50),land.p,t,P.cleared(s.p,zone));
    const list=s.enemies.filter(a=>sx(a.x)>-50&&sx(a.x)<W+50);
    for(const a of s.enemies)if(!a.hp&&sx(a.home)>-20&&sx(a.home)<W+20){
      const ax=sx(a.home),by=sy(a.homeY);
      block(c,ax-1,by-14,2,14,ink);block(c,ax,by-14,10,6,a.shell?'#2c716e':'#87434a');
      textAt(Math.ceil((s.p.until[zone][a.i]-s.p.clock)/60)+'s',ax,by-17,white,7);
    }
    for(const a of list)if(a.hp&&a.wind){
      c.save();c.translate(0,ay);c.scale(1,ah/P.depth/1.34);
      const i=1-a.wind/a.total,U=sx(a.tx),V=a.ty*1.34;
      if(!a.mode){
        c.fillStyle='#fc3c2b62';c.beginPath();c.arc(U,V,a.radius,0,PI*2);c.fill();
        arc(c,U,V,a.radius,'#a42032',0,PI*2,2);arc(c,U,V,a.radius*i,white,0,PI*2,1.5);
      }else{
        c.lineCap='round';c.beginPath();c.moveTo(sx(a.ax),a.ay*1.34);c.lineTo(U,V);
        stroke(c,'#b4273caa',a.radius*2);stroke(c,'#fd9d58ad',a.radius*2*i);stroke(c,white,1.3);
      }
      c.restore();
    }
    list.push(h);list.sort((a,b)=>a.y-b.y);
    for(const a of list){
      if(a===h){
        oval(c,x,y,13,3,'#1f193a64');
        if(h.charge>=100)arc(c,x,y-2,18,foam,-PI,0,1.6);
        s.p.kit.forEach((id,i)=>{
          if(s.active.some(m=>m.id===id))return;
          const item=P.find(s.p,id),side=(i%2?1:-1)*h.face;
          const j=Math.floor(i/2);
          const ry=y-u*.31-j*8+R(sin(t*3+i)*2);
          blade(c,item.k,x+side*(u*.44+4*j),ry,side*(.24+.16*j),P.colors[item.element],.76);
        });
        if(actor){
          const k=s.end==='lost'?4:s.end==='clear'?5:pose>0?1:0;
          const time=k===1?actor.motions[1].duration*(1-pose/.365):s.end?Math.min(t,1):t;
          doll.clearRect(0,0,320,280);
          actor.draw(doll,k,time,{x:160,y:210,height:u*3,facing:h.face,part:1+(poseBeat-1)%3,effects:false,
            lean:h.hurt?-.87:h.walking?.5:0,run:h.walking?h.stride:undefined});
          c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
          c.drawImage(puppet,x-53,y-70,106,93);c.imageSmoothingEnabled=false;
        }else if(portrait){
          const w=R(u*portrait.width/portrait.height);
          c.save();c.translate(x,y+R(sin(t*4)*2)-5);c.scale(h.face,1);
          c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(portrait,-R(w/2),-u,w,u);c.restore();
        }
      }else if(a.hp){
        const ax=sx(a.x),by=R(sy(a.y));
        if(a.shell)resource(c,a,ax,by,t);
        else beast(c,a,ax+R(sin(a.hurt*1.2)*a.hurt*.27),by,t,zone);
      }
    }
    for(const m of s.active){
      const i=s.p.kit.indexOf(m.id),start=x+h.face*(i%2?16:-16),row=y-u*.45;
      const end=sx(m.x),target=sy(m.y)-10;
      const q=clamp(m.age/m.delay,0,1),k=m.k,clr=P.colors[m.item.element];
      const back=clamp((m.age-m.delay)/(m.returning?10:9),0,1),phase=q-back;
      const U=start+(end-start)*phase,V=row+(target-row)*phase-11*sin(PI*phase);
      const a=Math.atan2(target-row,end-start);
      if(k===0||k===5){
        const theta=k===0?a-1.5+q*3:t+q*PI*2,r=k===5?38:m.wide?59:31;
        c.globalAlpha=1-back;
        arc(c,x,row,r,clr,theta-1.45,theta,3);arc(c,x,row,r+1,white,theta-1,theta);
        blade(c,k,x+cos(theta)*r*.56,row+sin(theta)*r*.56,theta+PI/2,clr);
        c.globalAlpha=1;
      }else if(k===4){
        for(let i=0;i<5;i++)line(c,end+(i%2?4:-3),target-55+i*11,end+(i%2?-3:4),target-44+i*11,clr,2);
        blade(c,k,end,target-10,0,clr);
      }else{
        line(c,start,row,U,V,clr);blade(c,k,U,V,k===2?PI*q:a+PI/2,clr);
      }
    }
    // Keep the reward, HP and damage on different rows near a crowded point.
    const boxes=[];
    function space(x,y,wide,high){
      const X=clamp(x,wide+1,W-wide-1);
      let Y=y;
      for(let step=0;step<10;step++){
        const hit=boxes.find(b=>Math.abs(b.x-X)<wide+b.w+1&&Math.abs(b.y-Y)<high+b.h+1);
        if(!hit)break;
        if(step===4||Y<55){Y=y; x=X+(X<W*.5?1:-1)*(wide+16);break;}
        Y=hit.y-hit.h-high-1;
      }
      const U=clamp(x,wide+1,W-wide-1);
      boxes.push({x:U,y:Y,w:wide,h:high});return [R(U),R(Y)];
    }
    for(const a of [h,...list.filter(e=>e!==h&&e.hp>0&&sx(e.x)>0&&sx(e.x)<W)]){
      const hero=a===h,len=hero?32:a.boss?42:24;
      const yy=R(sy(a.y)-(hero?u:baseHeight(a))-7);
      const [ax,base]=space(sx(a.x),yy-(hero?0:3),hero?16:23,hero?3:7),by=base+(hero?0:3);
      const life=hero?s.stats.life:a.life;
      block(c,ax-len/2-1,by-1,len+2,5,ink);
      block(c,ax-len/2,by,Math.max(1,len*a.hp/life),3,hero?foam:a.shell?'#8dea8e':'#ff665b');
      if(!hero){
        const lock=P.shielded(s,a);
        const label=lock?'守卫 '+P.left(s):'+'+(a.attr===2?a.gain*.25:P.compact(a.gain))+(a.attr===3?'%':'')+P.attributes[a.attr];
        textAt(label,clamp(ax,21,W-21),by-3,a.shell?'#dbffab':'#fff2c2',7);
        if(!a.shell&&(!lock||a.boss))textAt(P.compact(a.hp),ax,by+3.7,white,6);
        if(!a.shell&&!lock)textAt(P.types[a.weak],ax-len/2-5,by+4,P.colors[a.weak],7);
      }
    }
    for(let j=fx.length-1;j>=0;j--){
      const e=fx[j],k=e.t/e.span;if(k>=1){fx.splice(j,1);continue;}
      e.t+=dt;
      const X=sx(e.x),Y=sy(e.y)-13;
      const tint=e.kind==='hurt'?'#ff695b':e.kind==='break'?gold:P.colors[e.element]||foam;
      c.globalAlpha=txt.globalAlpha=Math.min(1,(1-k)*3);
      if(e.n){
        const offset=e.stack||0;
        const [dx,dy]=space(X+sin(offset*2)*16+(X>=x?14:-14),Y-19-19*Math.sqrt(k)-offset*10,14,5);
        textAt((e.crit?'✦':'')+P.compact(e.n),dx,dy,tint,(e.crit?11:9)+(!quiet&&k<.15?2:0));
      }
      if(e.kind==='break'){
        const [dx,dy]=space(X-9,Y-32-k*23,25,5);
        textAt('+'+(e.attr===2?e.gain*.25:P.compact(e.gain))+(e.attr===3?'%':'')+P.attributes[e.attr],dx,dy,'#ebff9a',9);
      }
      if(!quiet&&e.kind==='recall'){arc(c,X,Y,85*Math.sqrt(k),foam,0,PI*2,2);arc(c,X,Y,64*Math.sqrt(k),white);}
      if(!quiet&&e.kind==='strike')arc(c,X,Y+10,k*23,'#ff9358',0,PI*2,2);
      if(e.kind==='jump')line(c,sx(e.from),sy(e.row)-15,X,Y,tint,2);
      if(!quiet&&k<.55)for(let b=0;b<7;b++){
        const a=b*2.4+e.x,rad=(e.boss||e.kind==='break'?54:25)*k;
        block(c,X+cos(a)*rad,Y+sin(a)*rad+28*k*k,2+b%2,2,b%2?white:tint);
      }
      c.globalAlpha=txt.globalAlpha=1;
    }
    c.restore();
    drawMap(s,map,mini.width,mini.height,cam,W);
  }
  return {paint,size,event,reset(){fx.length=0;trauma=pose=etime=0;}};
}
function drawMap(s,c,w,h,cam,span){
  c.clearRect(0,0,w,h);const u=(w-10)/P.width,v=(h-10)/P.depth;
  block(c,4,4,w-8,h-8,'#22435a');block(c,4,5,w-8,3,'#367f80');
  block(c,4,h-8,w-8,3,'#397f80');
  c.strokeStyle='#ffda88';c.lineWidth=1.5;c.strokeRect(4+R(cam*u),3,R(span*u),h-6);
  for(const a of s.enemies)if(a.hp){
    const r=a.boss?4:2;block(c,5+a.x*u-r,5+a.y*v-r,r*2,r*2,a.boss?gold:a.shell?'#7dffbf':'#ff7968');
  }
  const x=5+s.hero.x*u,y=5+s.hero.y*v;
  oval(c,x,y,4,4,ink);oval(c,x,y,3,3,white);
}
