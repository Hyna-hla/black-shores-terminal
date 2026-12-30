import P from './patrol.cjs';
import {landscape,block,oval,pixelLine as line} from './patrol-land.js';
import {poseFor,ease,sat} from './patrol-motion.js';
import {swing,tell,effect,crystal,pixelArc} from './patrol-fx.js';
const {sin,cos,round:R,PI}=Math;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ink='#18223c',white='#fff5cf',gold='#ffbf53',foam='#76fceb';
// Local hilt at (0,0). The same silhouettes are used on the rack and the field.
const profiles=[
  'M-2 0 Q-4 -14 3 -24 Q2 -14 3 -4 L2 0Z',
  'M-1.6 0 L0 -26 L1.6 0Z',
  'M-5 0 L-6 -18 L0 -24 L6 -18 L5 0 L0 -3Z',
  'M-2 0 L-4 -11 L3 -18 L2 -4Z',
  'M-2 0 L-2.4 -17 L0 -25 L2.4 -17 L2 0Z',
  'M-3 0 Q-8 -12 7 -23 Q1 -13 3 -3 L1 0Z',
  'M-3 0 L-6 -15 L1 -24 L5 -23 L3 0Z',
  'M-1.4 0 Q-6 -13 2 -24 Q5 -12 1.4 0Z',
  'M-2 0 L-2 -13 Q-8 -17 -4 -23 L-2 -19 L4 -22 Q2 -10 3 -4 L1 0Z',
  'M-2 0 L-4 -6 L-2 -8 L-4 -16 L0 -24 L4 -16 L2 -8 L4 -6 L2 0Z',
  'M-4 0 L-6 -8 L-5 -9 L-6 -13 L-4 -22 L5 -23 L4 -4Z',
  'M-2 0 L-3 -4 L-1 -21 L1 -24 L2 -6 L3 -4 L2 0Z'
];
const shapes=profiles.map(d=>new Path2D(d));
const guard=k=>k===11?'M-5 -1 Q-7 7 0 7 M-5 -1 Q0 1 5 -1':
  k===1||k===7?'M-4 -1 Q0 4 4 -1':'M-5 0 L5 0';
const guards=profiles.map((_,k)=>new Path2D(guard(k)));
export function icon(w){
  return '<svg aria-hidden="true" viewBox="0 0 30 30"><g transform="translate(8 22) rotate(43)" stroke-linejoin="round" stroke-linecap="round"><path d="'+profiles[w.k]+'" fill="'+P.colors[w.element]+'" stroke="#e9fbff" stroke-width="1.25"/><path d="M0 0V7 '+guard(w.k)+'" stroke="#ffd081" stroke-width="2.5" fill="none"/></g></svg>';
}
function blade(c,k,x,y,angle,tint,scale=1){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
  c.lineJoin='round';c.lineCap='round';
  const steel=shapes[k],cross=guards[k];
  c.strokeStyle=ink;c.lineWidth=2.3;c.stroke(steel);c.fillStyle=tint;c.fill(steel);
  c.save();c.clip(steel);
  c.fillStyle='#1b2a4e7a';c.fillRect(-8,-26,8,26);
  c.translate(1,0);c.lineWidth=1.8;c.strokeStyle=white;c.stroke(steel);c.restore();
  if(k===2||k===10||k===9)block(c,0,-17,1,12,'#fff8cb');
  block(c,-2,0,4,7,ink);block(c,-1,1,2,5,gold);
  c.strokeStyle=ink;c.lineWidth=4;c.stroke(cross);
  c.strokeStyle=gold;c.lineWidth=1.9;c.stroke(cross);
  block(c,-1,-1,2,2,white);
  c.restore();
}
function resource(c,a,x,y,t){
  const color=crystal[a.attr];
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
  block(c,x+1,v-3,2,3,'#fff');
  // Each crystal catches the light briefly along one facet.
  const glint=(t*.68+a.i*.371)%1;
  if(glint<.26){
    const reach=1+R(2*sin(glint/.26*PI)),gx=x-4,gy=v-5;
    block(c,gx-reach,gy,reach*2+1,1,white);block(c,gx,gy-reach,1,reach*2+1,white);
    block(c,gx,gy,1,1,'#fff');
  }
}
function fury(c,x,y,t,z,quiet){
  const flame=['#ff6b39','#ff4969','#ff9440','#c870ff','#45dccc'][z];
  const heat=['#ffe590','#ffc16c','#fff3b9','#ffe091','#bcffdb'][z];
  pixelArc(c,x,y,30,6,flame);
  for(let i=0;i<12;i++){
    const step=(i*7+Math.floor(t*18))%12,side=i%2?1:-1;
    const u=x+side*(16+(i*7)%18),v=y-2-R((i%4)*1.5);
    const h=quiet?6:8+(i%3)*4+R(5*sin(step*PI/6));
    block(c,u-2,v-h*.6,5,h*.6,flame);
    block(c,u-1+side,v-h,3,h*.6,flame);
    block(c,u-1,v-h*.47,2,h*.47,heat);
    if(!quiet)block(c,u+side*(step%3),v-h-step*2,2,3,heat);
  }
}
function beast(c,a,x,y,t,z,sub,quiet){
  const f=a.face,boss=a.boss;
  const k=!boss?a.kind:['c','f','a','f','w'][z],phase=sin(t*6+a.i);
  // Flash the actual armour and wing pixels, keeping the face and tell intact.
  const hit=!quiet&&a.hurt>0;
  const rim=hit?'#fffff1':[gold,'#ff8298','#99fcf9','#a89bff','#61efff'][boss?z:k==='f'?1:k==='a'?2:0];
  const tone=hit?(a.hurt>=5?'#fff0cc':'#ffb080'):
    boss?['#d75232','#af2643','#286590','#733ea3','#1754a0'][z]:k==='c'?'#e15238':k==='f'?'#942b5f':'#3372ac';
  const load=a.wind?ease(1-(a.wind-sub)/a.total):0;
  const snap=a.swing?1-ease((13-a.swing+sub)/13):0;
  const recoil=quiet?0:ease(a.hurt/8),step=sin(a.walk);
  const shade='#283355',lift=snap*4-load*3+recoil*2;
  if(boss&&a.enraged&&a.hp)fury(c,x,y,t,z,quiet);
  if(hit){
    const q=1-a.hurt/8;
    for(let j=0;j<6;j++){
      const u=x-f*((boss?15:9)+j*2+q*(8+j*2)),v=y+2-sin(q*PI)*(3+j%3*2);
      block(c,u,v,5-3*q,2,'#bb795a');block(c,u+1,v-1,3-2*q,1,'#fff0bd');
    }
  }
  c.save();c.translate(R(x),R(y));c.scale(f*(boss?1.58:1),boss?1.58:1);
  oval(c,0,0,boss?18:12,3,'#16233f58');
  c.translate(R(5*snap-3*load-4*recoil),-lift+R(phase));
  c.rotate(.16*snap-.09*load-.18*recoil);
  c.scale(1+.09*load-.05*snap,1-.12*load+.12*snap);
  if(k==='c'){
    for(let i=-1;i<=1;i+=2){
      for(let j=0;j<3;j++){
        const u=i*(5+3*j)+R(step*(j%2?2:-2)),v=R(sin(t*11+j)*1.2);
        line(c,u,-8,u+i*3,-6,ink,3);line(c,u+i*3,-6,u+i*5,-2+v,ink,2);
        block(c,u+i*3,-6,2,2,rim);
      }
      const u=i*(14+load*4-snap*6)+snap*6,v=-16+R(phase*2)-load*9+snap*10;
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
      const v=R(phase*5-9*load+11*snap);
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
      block(c,i*(5+step*2)-2,-7,6,7,ink);block(c,i*(5+step*2)-1,-6,4,2,rim);
      oval(c,i*9,-12,6,7,ink);oval(c,i*9,-14,5,4,tone);block(c,i*9-3,-18,6,2,rim);
    }
    block(c,-7,-20,15,14,ink);block(c,-5,-12,11,4,tone);
    oval(c,0,-21,8,7,ink);oval(c,0,-23,7,4,tone);
    block(c,-5,-26,11,2,rim);block(c,0,-20,6,2,white);
    const a1=1.48-1.4*(load+snap);
    const tx=13+cos(a1)*21,ty=-11-sin(a1)*21;
    line(c,10,-10,tx,ty,ink,3);line(c,tx,ty,tx+5*cos(a1),ty-5*sin(a1),rim,2);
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
  if(a.wind){
    const u=boss?-40:-34,col=a.wind<=P.parryWindow?white:'#ff9366';
    block(c,-2,u-1,5,10,ink);block(c,-1,u,3,5,col);block(c,-1,u+6,3,2,col);
    if(a.mode===2)oval(c,8,-11,1+load*4,1+load*4,col);
  }
  c.restore();
}
function threshold(c,x,y,t,locked,tint){
  if(locked){
    block(c,x-12,y-3,25,5,ink);
    for(let j=-10;j<=8;j+=6)line(c,x+j,y,x+j+2,y-2,'#ff985d',2);
    block(c,x-12,y-4,25,1,'#fbd4a0');
    return;
  }
  const phase=(t*.78+.28)%1,span=7+R(phase*10);
  c.save();c.globalAlpha=1-phase*.75;
  block(c,x-span+3,y+3,span*2-5,1,tint);
  block(c,x-span,y+1,3,2,tint);block(c,x+span-2,y+1,3,2,tint);
  block(c,x-span+4,y-1,span*2-7,1,tint);c.restore();
}
function portal(c,x,y,p,t,active,tint){
  oval(c,x,y,17,4,'#12142b44');
  const glow=active?tint:'#ff985d';
  if(active){
    for(let i=-1;i<=1;i++){
      const height=20+R(4*cos(t*2+i*2));
      block(c,x+i*6-2,y-height,5,height,'#65efff25');
      block(c,x+i*6,y-height,1,height,'#b9fff16b');
    }
  }else{
    block(c,x-9,y-28,19,26,'#21304480');
    for(let i=-7;i<=7;i+=7)block(c,x+i-1,y-29,3,26,p[4]);
  }
  for(const sign of [-1,1]){
    const u=x+sign*12;
    block(c,u-2,y-29,5,29,p[4]);block(c,u-2,y-29,1,29,p[9]);
    block(c,u-4,y-6,9,6,p[3]);block(c,u-4,y-6,9,2,p[2]);
    block(c,u-4,y-31,9,4,p[4]);block(c,u-3,y-30,7,2,gold);
  }
  block(c,x-18,y-34,37,4,p[4]);block(c,x-18,y-35,37,2,p[9]);
  for(let i=0;i<5;i++)block(c,x-12+i*2,y-40+i,25-i*4,1,p[4]);
  oval(c,x,y-32,4,4,ink);oval(c,x,y-33,2,2,glow);
  if(active)for(let i=0;i<4;i++)block(c,x+R(8*sin(i*9)),y-(i*9+t*10)%27,1,2,tint);
  threshold(c,x,y,t,!active,tint);
}
// The two short screen cues never move the HUD or change the simulation clock.
function curtain(c,w,h,amount){
  c.save();c.globalAlpha=.56*amount;
  block(c,0,0,w,h,'#0a1b33');
  for(let i=0;i<w;i+=8){
    const depth=R((h*.29+6*sin(i*.1)+3*cos(i*.17))*amount);
    block(c,i,0,8,depth,'#0c324e');block(c,i,h-depth,8,depth,'#0c324e');
    block(c,i,h-depth,8,1,'#8effe2');block(c,i,depth,8,1,'#66cce0');
  }
  c.restore();
}
function edgeFlash(c,w,h,amount){
  for(const x of [0,w])for(const y of [0,h]){
    const dx=x?-1:1,dy=y?-1:1;
    c.save();c.translate(x,y);c.scale(dx,dy);
    for(let i=0;i<9;i++){
      c.globalAlpha=amount*(.46-i*.05);
      block(c,0,i*3,45-i*5,3,foam);
    }
    c.globalAlpha=amount;
    block(c,0,0,42,2,white);block(c,0,0,2,26,white);
    c.restore();
  }
}
const baseHeight=a=>a.shell?26:a.boss?68:a.kind==='a'?32:a.kind==='f'?33:23;
export function renderer(canvas,labels,mini,actor,portrait){
  const practice=!mini;
  const c=canvas.getContext('2d',{alpha:false}),txt=labels.getContext('2d'),map=mini?.getContext('2d');
  const scenery=document.createElement('canvas'),bg=scenery.getContext('2d',{alpha:false});
  let skyTick=-1,skyCam;
  const echo=document.createElement('canvas');
  echo.width=echo.height=96;
  const ghost=echo.getContext('2d'),fx=[];
  let W=0,H=0,land,zone,room,cam=0,cssW,cssH,zoom,ay,ah,trauma=0,etime=0,transition=0,glint=0,dash;
  function camera(x){
    if(W<P.width)return clamp(x-W*.46,-36,P.width+36-W);
    const mid=(P.width-W)/2;
    return mid+Math.max(0,36+mid)*(sat((x-P.width+72)/60)-sat((72-x)/60));
  }
  function size(s){
    cssW=canvas.clientWidth;cssH=canvas.clientHeight;
    const dpr=Math.min(2,devicePixelRatio||1);
    const ideal=Math.max(1,Math.round(Math.min(cssW/226,cssH/261)*dpr));
    const small=cssW>cssH&&cssH<530;
    const scale=small?Math.min(cssH/212,Math.max(1.82,ideal/dpr))*dpr:ideal;
    const w=practice?234:clamp(R(cssW*dpr/scale),192,735),h=practice?158:clamp(R(cssH*dpr/scale),202,614);
    const density=practice?3:Math.min(3,Math.max(2,Math.round(scale)));
    if(w!==W||h!==H||zone!==s.p.area||room!==s.room||canvas.width!==w*density){
      W=scenery.width=w;H=scenery.height=h;
      canvas.width=w*density;canvas.height=h*density;
      c.setTransform(density,0,0,density,0,0);bg.imageSmoothingEnabled=false;zone=s.p.area;
      room=s.room;skyTick=-1;land=landscape(w,h,zone,room);c.imageSmoothingEnabled=false;ay=land.top+8;ah=land.bot-ay-6;
    }
    labels.width=R(cssW*dpr);labels.height=R(cssH*dpr);zoom=labels.width/W;
    txt.setTransform(zoom,0,0,labels.height/H,0,0);
    cam=camera(s.hero.x);
  }
  function event(e,quiet){
    if(e.kind==='room'){
      fx.length=0;trauma=glint=0;dash=null;transition=quiet?0:.24;return;
    }
    if(e.kind==='evade'){dash=quiet?null:{x:e.x,y:e.y,captured:false};return;}
    if(!quiet&&(e.kind==='slip'||e.kind==='counter'))glint=.13;
    if(!quiet){
      const power=e.kind==='break'?(e.boss?1:.50):e.kind==='hurt'?.67:
        e.kind==='counter'?.82:e.kind==='phase'?.68:e.kind==='recall'?.58:
        e.kind==='hit'?(e.k===2?.52:e.crit?.43:e.weak?.31:.14):0;
      trauma=Math.max(trauma,power);
    }
    if(['attack','warn','found','full','unlock'].includes(e.kind))return;
    if(e.kind==='hit'){
      // One label per enemy per tick. Individual damage stays in s.totals.
      const same=fx.find(v=>v.kind==='hit'&&v.i===e.i&&v.tick===e.tick);
      if(same){
        if(e.weak||(!same.weak&&e.crit&&e.element!=null))same.element=e.element;
        if(e.element!=null&&!same.elements.includes(e.element))same.elements.push(e.element);
        same.n+=e.n;same.count++;same.crit||=e.crit;same.weak||=e.weak;same.counter||=e.counter;
        return;
      }
    }
    const span={break:1,hit:.50,hurt:.65,counter:.47,recall:.38,
      slip:.45,phase:.48,spawn:.32,strike:.28}[e.kind]||.4;
    const entry={...e,t:0,span,count:1};
    if(e.kind==='hit')entry.elements=e.element==null?[]:[e.element];
    fx.push(entry);
    if(fx.length>72)fx.shift();
  }
  const sy=y=>ay+y*ah/P.depth;
  function textAt(str,x,y,color=white,px=8){
    txt.font='bold '+px+'px "Microsoft YaHei",sans-serif';txt.strokeStyle='#101d33';txt.lineJoin='round';
    txt.lineWidth=2;txt.textAlign='center';txt.strokeText(str,x,y);txt.fillStyle=color;txt.fillText(str,x,y);
  }
  function paint(s,dt,quiet,shake,sub=0,ending=0){
    etime+=dt;trauma=Math.max(0,trauma-dt*3.9);
    if(quiet){transition=glint=trauma=0;dash=null;}
    const h=s.hero,t=quiet?.5:etime,amp=trauma**2*shake*4;
    if(s.room!==room||s.p.area!==zone)size(s);
    const goal=camera(h.x);
    cam+=(goal-cam)*(quiet?1:1-Math.exp(-dt*11));
    const off=R(cam+amp*sin(t*106)),sx=x=>R(x-off),v=R(amp*sin(t*128));
    const x=sx(h.x),y=R(sy(h.y)),u=practice?60:R(Math.min(62,H*.193,W*.249));
    const unit=ah/P.depth;
    // Hold the lethal contact, then let that last swing finish before
    // starting the victory pose. Ending time never advances the simulation.
    const tail=s.end==='clear'&&s.active.length?.21:0;
    const active=!s.end?s.active:ending<tail?s.active.map(m=>({...m,age:m.age+Math.max(0,ending-.044)*72})).filter(m=>m.age<m.life):[];
    let main;
    for(let i=active.length-1;i>=0;i--)if(active[i].main){main=active[i];break;}
    const face=main?main.facing:h.face;
    c.save();c.translate(0,v);txt.clearRect(0,0,W,H);
    const view=clamp(off+36,0,Math.max(0,P.width+72-W)),tick=quiet?-2:Math.floor(t*12);
    if(tick!==skyTick||view!==skyCam){
      land.paint(bg,view,quiet?0:tick/12,quiet);
      skyTick=tick;skyCam=view;
    }
    c.drawImage(scenery,0,-v,W,H);
    const boxes=[];
    if(!practice){
      for(const door of P.doors(s)){
        const {dx,dy,to,locked,arrow}=door;
        const gx=sx(door.x-dx*9),gy=sy(door.y)+dy*4;
        if(gx<0||gx>=W)continue;
        const tint=locked?'#ffc497':to===6?gold:to>2?foam:white;
        if(dy===1){
          for(let j=0;j<5;j++){
            block(c,gx-18,gy-7+j*3,37,3,ink);
            block(c,gx-17,gy-7+j*3,35,2,land.p[10]);
          }
          for(const side of [-1,1]){
            block(c,gx+side*17-2,gy-8,5,14,land.p[4]);
            block(c,gx+side*17-2,gy-9,5,3,tint);
          }
          threshold(c,gx,gy+3,quiet?0:t,locked,tint);
        }else portal(c,gx,gy,land.p,quiet?0:t,!locked,tint);
        const label=P.floor(s)[to].name;
        // Side gates share a lane with ore. Hang the sign above the lintel,
        // and keep the whole plate clear of floating rewards and life bars.
        const covered=Math.abs(x-gx)<u*.5+18&&y>=gy-19&&y-u<gy+4;
        const ly=R(gy+(dy===1?17:dx||covered?-46:-13)),lx=clamp(gx,20,W-20);
        boxes.push({x:lx,y:ly-2,w:20,h:6});
        block(c,lx-19,ly-8,38,12,'#142335ed');
        textAt((locked?'锁 ':arrow+' ')+label,lx,ly+1,tint,7.5);
      }
    }
    const list=s.local.filter(a=>a.hp&&sx(a.x)>-55&&sx(a.x)<W+55);
    for(const a of s.local)if(!practice&&!a.hp&&sx(a.home)>-20&&sx(a.home)<W+20){
      const ax=sx(a.home),by=sy(a.homeY);
      block(c,ax-1,by-14,2,14,ink);block(c,ax,by-14,10,6,a.shell?'#2c716e':'#87434a');
      const covered=(Math.abs(ax-x)<u*.55&&by>y-u&&by<y+23)||
        list.some(m=>Math.abs(ax-sx(m.x))<(m.boss?52:28)&&by>sy(m.y)-baseHeight(m)&&by<sy(m.y)+23);
      if(!covered)textAt(Math.ceil((s.p.until[zone][a.i]-s.p.clock)/60)+'s',ax,by-17,white,7);
    }

    function perch(i){
      const side=(i%2?-1:1)*face,j=Math.floor(i/2);
      return [x+side*(u*.39+7*j),y-u*.31-j*12+R(sin(t*3+i)*1.5),side*(.36+.12*j)];
    }
    let hand=[x+face*10,y-19];
    const weapon=m=>{
      swing(c,m,{sx,sy,quiet,sub,hand,home:perch(m.slot),floor:y,x,unit},blade);
    };
    for(const e of fx)if(e.kind==='break'&&e.t<.29&&!e.shell){
      const q=sat(e.t/.29);
      c.save();c.globalAlpha=1-ease(q);c.translate(sx(e.x),sy(e.y));
      if(!quiet){c.translate((e.x>h.x?1:-1)*q*10,-sin(q*PI)*8);c.rotate(q*.46);c.scale(1-q*.27,1-q*.67);}
      beast(c,e.body,0,0,t,zone,0,quiet);c.restore();
    }
    function drawHero(ctx,hx,hy){
      if(!actor)return portrait?.(ctx,hx,hy,u,h,main,t,sat(ending/.9),sub);
      const kind=s.end==='lost'?4:s.end==='clear'&&ending>=tail?5:0;
      const elapsed=kind?actor.motions[kind].duration*sat((ending-tail)/1.12):t;
      return actor.draw(ctx,kind,elapsed,{x:hx,y:hy,height:u,facing:face,effects:false,
        pose:kind?null:poseFor(h,main,sub)});
    }
    list.push(h);list.sort((a,b)=>a.y-b.y);
    for(const a of list){
      if(a===h){
        oval(c,x,y,u*.29,3,'#241a3f49');oval(c,x,y,u*.17,2,'#241a3f64');
        if(!quiet&&h.glide&&!s.end)for(let i=0;i<4;i++){
          const q=(h.stride*.21+i*.25)%1;
          c.globalAlpha=(1-q)*h.glide*.83;
          block(c,x-face*(6+q*16),y-q*5,3,1.7,'#ffe2a6');
        }
        c.globalAlpha=1;
        if(h.charge>=100&&!s.end)pixelArc(c,x,y-2,18,8,foam,-PI,0,2);
        if(h.dash&&dash&&!s.end){
          // Cache one actual rig silhouette per dodge. Interpolate only over
          // distance travelled, including backsteps and stops at room edges.
          if(!dash.captured){
            ghost.clearRect(0,0,96,96);
            ghost.save();drawHero(ghost,48,80);ghost.restore();
            ghost.save();ghost.globalCompositeOperation='source-in';
            block(ghost,0,0,96,96,foam);
            ghost.globalCompositeOperation='source-atop';block(ghost,0,66,96,30,gold);
            ghost.restore();dash.captured=true;
          }
          const dx=sx(dash.x)-x,dy=sy(dash.y)-y;
          c.save();
          for(let i=3;i>=1;i--){
            c.globalAlpha=(.50-i*.11)*sat(h.dash/4);
            c.drawImage(echo,x-48+R(dx*i*.24),y-80+R(dy*i*.24));
          }
          c.globalAlpha=.8;
          for(let i=-2;i<=2;i++){
            const k=i%2?.64:.88,px=x+i*4,py=y-u*.35+i*5;
            line(c,px+dx*k,py+dy*k,px+dx*.17,py+dy*.17,i%2?gold:foam);
          }
          c.restore();
        }
        if(!s.end)s.p.kit.forEach((id,i)=>{
          if(active.length)return;
          const item=P.find(s.p,id),[px,py,angle]=perch(i);
          blade(c,item.k,px,py,angle,P.colors[item.element],i?.64:.85);
        });
        for(const m of active)if(!m.main)weapon(m);
        c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='medium';
        const socket=drawHero(c,x,y);
        if(socket)hand=socket.rightHand;
        c.restore();
        // A short invulnerability cue remains readable with motion reduced.
        if(h.dash>0&&!s.end){
          const col=h.hurt?'#ffbc9a':foam;
          c.save();c.globalAlpha=.45+.4*sat(h.dash/12);
          pixelArc(c,x,y-u*.37,u*.44,u*.44,col,.14,1.19,2);
          pixelArc(c,x,y-u*.37,u*.44,u*.44,col,PI-1.19,PI-.14,2);c.restore();
        }
      }else if(a.hp){
        const ax=sx(a.x),by=R(sy(a.y));
        if(a.shell)resource(c,a,ax+(quiet?0:R(a.hurt*.25*sin(a.hurt))),by,quiet?0:t);
        else{
          beast(c,a,ax,by,t,zone,sub,quiet);
          if(P.shielded(s,a)){
            c.save();c.globalAlpha=.82;
            pixelArc(c,ax,by-23,33,33,'#abe7ff',-PI*.94,-PI*.06,2);c.restore();
          }
        }
      }
    }
    for(const m of active)if(m.main)weapon(m);
    // Keep the reward, HP and damage on different rows near a crowded point.
    const compact=!practice&&cssW>cssH&&cssH<=510;
    const ceiling=compact?R(69*H/cssH):6;
    function space(x,y,wide,high){
      const top=high+ceiling,goal=Math.max(top,y);
      function row(u){
        let v=goal;
        for(;;){
          const hit=boxes.find(b=>Math.abs(b.x-u)<wide+b.w+1&&Math.abs(b.y-v)<high+b.h+1);
          if(!hit)return v;
          v=hit.y-hit.h-high-2;
          if(v<top)return null;
        }
      }
      let X=clamp(x,wide+1,W-wide-1),Y=row(X);
      if(Y===null){
        // On a short display try both sides of each occupied row instead
        // of pushing the text up underneath the HUD.
        let distance=Infinity;
        for(const b of boxes)for(const side of [-1,1]){
          const u=b.x+side*(wide+b.w+2);
          if(u<wide+1||u>W-wide-1||Math.abs(x-u)>=distance)continue;
          const v=row(u);
          if(v!==null){distance=Math.abs(x-u);X=u;Y=v;}
        }
      }
      X=R(X);Y=R(Y??goal);
      boxes.push({x:X,y:Y,w:wide,h:high});return [X,Y];
    }
    function jump(str,x,baseline,color,px){
      txt.font='bold '+px+'px "Microsoft YaHei",sans-serif';
      const width=txt.measureText(str).width/2+2,ascent=R(px*.38);
      const [dx,dy]=space(x,baseline-ascent,width,px*.63);
      textAt(str,dx,dy+ascent,color,px);
    }
    for(const a of practice?[]:[h,...list.filter(e=>e!==h&&e.hp>0&&sx(e.x)>0&&sx(e.x)<W)]){
      // The fixed boss bar already carries HP and weakness on short screens.
      if(compact&&a.boss)continue;
      const hero=a===h,len=hero?32:a.boss?42:24;
      const close=!hero&&Math.abs(a.x-h.x)<66&&Math.abs(a.y-h.y)<51;
      const size=hero?u:baseHeight(a)+(a.wind?10:0);
      const yy=R(Math.min(sy(a.y)-size,close?y-u:Infinity)-7);
      const [ax,base]=space(sx(a.x),yy-(hero?0:3),hero?16:23,hero?3:7),by=base+(hero?0:3);
      const life=hero?s.stats.life:a.life;
      block(c,ax-len/2-1,by-1,len+2,5,ink);
      block(c,ax-len/2,by,Math.max(1,len*a.hp/life),3,hero?foam:a.shell?'#8dea8e':'#ff665b');
      if(!hero){
        const lock=P.shielded(s,a);
        const label=lock?'守卫 '+P.left(s):'+'+P.gainText(a.attr,a.gain)+P.attributes[a.attr];
        textAt(label,clamp(ax,21,W-21),by-3,a.shell?'#dbffab':'#fff2c2',7);
        if(!a.shell&&(!lock||a.boss))textAt(P.compact(a.hp),ax,by+3.7,white,6);
        if(!a.shell&&!lock)textAt(P.types[a.weak],ax-len/2-5,by+4,P.colors[a.weak],7);
      }
    }
    for(let j=fx.length-1;j>=0;j--){
      const e=fx[j],k=e.t/e.span;if(k>=1){fx.splice(j,1);continue;}
      e.t+=dt;
      const X=sx(e.x),Y=sy(e.y)-13;
      const tint=e.kind==='hurt'?'#ff9271':e.crit?'#ffe28d':P.colors[e.element]||foam;
      c.globalAlpha=txt.globalAlpha=Math.min(1,(1-k)*3);
      if(e.n){
        const prefix=e.kind==='hurt'?'−':e.weak&&e.crit?'克制暴击 ':e.crit?'暴击 ':e.weak?'克制 ':'';
        const note=prefix+P.compact(e.n)+(e.count>1?' · '+e.count+'击':'');
        const heavy=e.crit||e.counter;
        const px=compact?(heavy?9:8):(heavy?11:9)+(!quiet&&k<.15?1:0);
        const by=Math.min(Y-26,Math.abs(X-x)<72?y-u-17:Infinity);
        jump(note,X+(X>=x?15:-15),by-(quiet?0:16*Math.sqrt(k)),tint,px);
      }
      if(e.kind==='break'){
        e.toX=h.x;e.toY=h.y;
        const by=Math.min(Y-33,Math.abs(X-x)<60?y-u-17:Infinity);
        jump('+'+P.gainText(e.attr,e.gain)+P.attributes[e.attr],X-9,by-(quiet?0:k*19),'#ebff9a',9);
      }
      if(e.kind==='counter'||e.kind==='slip'){
        jump(e.kind==='counter'?'闪身反击':'闪避',X,Y-54-(quiet?0:10*k),foam,10);
      }
      effect(c,e,k,X,Y,sx,sy,unit,quiet);
      c.globalAlpha=txt.globalAlpha=1;
    }
    // The parry cue stays in front of every simultaneous weapon trail.
    if(!s.end){
      const locks=s.local.filter(P.danger).sort((a,b)=>a.wind-b.wind);
      for(let i=locks.length-1;i>=0;i--)tell(c,locks[i],sx,sy,i===0,quiet);
    }
    c.restore();
    if(glint>0){edgeFlash(c,W,H,glint/.13);glint=Math.max(0,glint-dt);}
    if(transition>0){curtain(c,W,H,transition/.24);transition=Math.max(0,transition-dt);}
    if(!practice)drawMap(s,map,mini.width,mini.height,cam,W,t);
  }
  return {paint,size,event,reset(){fx.length=0;trauma=etime=transition=glint=0;dash=null;}};
}
function corners(c,x,y,w,h,n,col){
  for(const dx of [0,1])for(const dy of [0,1]){
    block(c,x+dx*(w-n),y+dy*(h-1),n,1,col);
    block(c,x+dx*(w-1),y+dy*(h-n),1,n,col);
  }
}
function drawMap(s,c,w,h,cam,span,t){
  const mid=R(w*.52),u=(mid-12)/P.width,v=(h-12)/P.depth;
  block(c,0,0,w,h,'#0a1b30');
  block(c,mid,2,1,h-4,'#416376');
  block(c,3,4,mid-6,h-8,'#17384c');
  for(let i=1;i<4;i++)block(c,R(mid*i/4),4,1,h-8,'#25495c');
  block(c,3,h/2,mid-6,1,'#25495c');
  const left=R(clamp(cam,0,P.width)*u)+3,right=R(clamp(cam+span,0,P.width)*u)+9;
  block(c,left,3,right-left,h-6,'#76e9ec18');
  for(const i of [left,right-1])block(c,i,3,1,h-6,'#74bcca');
  for(const j of [3,h-4])block(c,left,j,right-left,1,'#74bcca');
  corners(c,left,3,right-left,h-6,6,'#ecfff7');
  for(const d of P.doors(s)){
    const x=6+d.x*u,y=6+d.y*v;
    block(c,x-2,y-2,5,5,d.locked?'#ff986b':foam);
    if(d.locked)block(c,x-1,y,3,1,ink);
  }
  for(const a of s.local)if(a.hp){
    const r=a.boss?3:2,x=6+a.x*u,y=6+a.y*v;
    block(c,x-r-1,y-r-1,r*2+2,r*2+2,ink);
    block(c,x-r,y-r,r*2,r*2,a.boss?gold:a.shell?'#7dffbf':'#ff7968');
  }
  const x=6+s.hero.x*u,y=6+s.hero.y*v;
  oval(c,x,y,4,4,ink);oval(c,x,y,3,3,white);
  block(c,x+3*s.hero.face-1,y-1,3,2,white);

  // Draw links first. The current frame doesn't obscure a room's original glyph.
  const rooms=P.floor(s),dx=(w-mid-20)/Math.max(...rooms.map(r=>r.x));
  const dy=(h-14)/Math.max(...rooms.map(r=>r.y));
  const X=r=>mid+10+R(r.x*dx),Y=r=>7+R(r.y*dy);
  for(const r of rooms)for(const d of r.exits)if(d.to>r.id){
    const b=rooms[d.to],gate=d.to===6&&P.left(s)>0;
    line(c,X(r),Y(r),X(b),Y(b),gate?'#996253':d.to<=2?'#b4d5dc':'#498f99',2);
  }
  for(const r of rooms){
    const x=X(r),y=Y(r),boss=r.id===6,side=r.id>2&&!boss;
    const clear=!s.enemies.some(a=>a.room===r.id&&!a.shell&&a.hp);
    block(c,x-4,y-4,9,9,'#0a1b30');
    if(clear){
      block(c,x-3,y-3,7,7,'#284463');
      line(c,x-2,y,x-1,y+1,'#abd3dc');line(c,x-1,y+1,x+2,y-2,'#abd3dc');
    }else if(boss){
      block(c,x-3,y,7,3,gold);
      for(let j=-1;j<=1;j++)block(c,x+j*3,y-2-(j===0?1:0),1,3,white);
    }else if(side){
      for(let j=-3;j<=3;j++)block(c,x-3+Math.abs(j),y+j,7-2*Math.abs(j),1,foam);
    }else block(c,x-3,y-3,7,7,'#ff896a');
    if(r.id===s.room){
      const n=sin(t*4)>.25?6:5;
      corners(c,x-n,y-n,2*n+1,2*n+1,4,'#fff6ba');
      block(c,x-1,y-1,3,3,white);
    }
  }
}
