import P from './patrol.cjs';
import {landscape,block,oval,pixelLine as line} from './patrol-land.js';
import {poseFor,ease,sat} from './patrol-motion.js';
import {swing,tell,effect,trail} from './patrol-fx.js';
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
  if(k===2||k===10||k===9)trail(c,0,-5,0,-17,'#fff8cb',1);
  trail(c,0,0,0,6,ink,3.7);trail(c,0,1,0,6,gold,1.35);
  c.strokeStyle=ink;c.lineWidth=4;c.stroke(cross);
  c.strokeStyle=gold;c.lineWidth=1.9;c.stroke(cross);
  block(c,-1,-1,2,2,white);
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
function beast(c,a,x,y,t,z,sub=0){
  const f=a.face,boss=a.boss;
  const k=!boss?a.kind:['c','f','a','f','w'][z],phase=sin(t*6+a.i);
  const rim=[gold,'#ff8298','#99fcf9','#a89bff','#61efff'][boss?z:k==='f'?1:k==='a'?2:0];
  const tone=boss?['#d75232','#af2643','#286590','#733ea3','#1754a0'][z]:k==='c'?'#e15238':k==='f'?'#942b5f':'#3372ac';
  const load=a.wind?ease(1-(a.wind-sub)/a.total):0;
  const snap=a.swing?1-ease((13-a.swing+sub)/13):0;
  const recoil=ease(a.hurt/8),step=sin(a.walk);
  const shade='#283355',lift=snap*4-load*3+recoil*2;
  c.save();c.translate(R(x),R(y));c.scale(f*(boss?1.58:1),boss?1.58:1);
  oval(c,0,0,boss?18:12,3,'#16233f58');
  c.translate(R(5*snap-3*load-4*recoil),-lift+R(phase));
  c.rotate(.16*snap-.09*load-.18*recoil);
  c.scale(1+.09*load-.05*snap,1-.12*load+.12*snap);
  if(boss&&a.enraged){
    for(let j=-2;j<=2;j++){
      const w=3+((j+3)*13+t*14)%17;
      block(c,j*6-1,-7-w,3,5,j%2?'#ff863e':'#ffe596');
    }
  }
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
  const practice=!mini;
  const c=canvas.getContext('2d',{alpha:false}),txt=labels.getContext('2d'),map=mini?.getContext('2d');
  const scenery=document.createElement('canvas'),bg=scenery.getContext('2d',{alpha:false});
  const fx=[];let W=0,H=0,land,zone,room,cam=0,cssW,cssH,zoom,ay,ah,trauma=0,etime=0;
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
      room=s.room;land=landscape(w,h,zone,room);c.imageSmoothingEnabled=false;ay=land.top+8;ah=land.bot-ay-6;
    }
    labels.width=R(cssW*dpr);labels.height=R(cssH*dpr);zoom=labels.width/W;
    txt.setTransform(zoom,0,0,labels.height/H,0,0);
    cam=camera(s.hero.x);
  }
  function event(e,quiet){
    if(e.kind==='room'){fx.length=0;trauma=0;return;}
    if(!quiet){
      const power=e.kind==='break'?(e.boss?1:.50):e.kind==='hurt'?.67:
        e.kind==='counter'?.82:e.kind==='recall'?.58:e.kind==='hit'?(e.k===2?.52:e.crit?.32:.14):0;
      trauma=Math.max(trauma,power);
    }
    if(['attack','warn','found','full','unlock'].includes(e.kind))return;
    if(e.kind==='hit'){
      // One label per enemy per tick. Individual damage stays in s.totals.
      const same=fx.find(v=>v.kind==='hit'&&v.i===e.i&&v.tick===e.tick);
      if(same){same.n+=e.n;same.count++;same.crit||=e.crit;same.weak||=e.weak;return;}
    }
    const span={break:1,hit:.50,hurt:.65,counter:.56,recall:.38,evade:.19,
      slip:.45,phase:.48,spawn:.32,strike:.28}[e.kind]||.4;
    fx.push({...e,t:0,span,count:1});
    if(fx.length>72)fx.shift();
  }
  const sy=y=>ay+y*ah/P.depth;
  function textAt(str,x,y,color=white,px=8){
    txt.font='bold '+px+'px "Microsoft YaHei",sans-serif';txt.strokeStyle='#101d33';txt.lineJoin='round';
    txt.lineWidth=2;txt.textAlign='center';txt.strokeText(str,x,y);txt.fillStyle=color;txt.fillText(str,x,y);
  }
  function paint(s,dt,quiet,shake,sub=0,ending=0){
    etime+=dt;trauma=Math.max(0,trauma-dt*3.9);
    const h=s.hero,t=etime,amp=quiet?0:trauma**2*shake*4;
    if(s.room!==room)size(s);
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
    land.paint(bg,clamp(off+36,0,Math.max(0,P.width+72-W)),quiet?0:t,quiet);
    c.drawImage(scenery,0,-v,W,H);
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
        }else portal(c,gx,gy,land.p,quiet?0:t,!locked);
        const label=P.floor(s)[to].name;
        const covered=Math.abs(x-gx)<u*.55&&y>=gy-19&&y-u<gy;
        const ly=covered&&dy!==1?gy+15:gy+(dy===1?17:-13),lx=clamp(gx,20,W-20);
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
      beast(c,e.body,0,0,t,zone);c.restore();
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
        if(h.charge>=100&&!s.end)arc(c,x,y-2,18,foam,-PI,0,1.6);
        if(h.dash&&!quiet){
          const angle=(h.evadeDir-1)*PI/8;
          for(let j=-2;j<=2;j++){
            const d=24+(j%2?14:0),dy=y-u*.4+j*5;
            trail(c,x-cos(angle)*d,dy-sin(angle)*d*unit*.77,x,dy,j%2?foam:'#fff8dbab',1.4);
          }
        }
        if(!s.end)s.p.kit.forEach((id,i)=>{
          if(active.length)return;
          const item=P.find(s.p,id),[px,py,angle]=perch(i);
          blade(c,item.k,px,py,angle,P.colors[item.element],i?.64:.85);
        });
        for(const m of active)if(!m.main)weapon(m);
        c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='medium';
        if(actor){
          const kind=s.end==='lost'?4:s.end==='clear'&&ending>=tail?5:0;
          const elapsed=kind?actor.motions[kind].duration*sat((ending-tail)/1.12):t;
          const socket=actor.draw(c,kind,elapsed,{x,y,height:u,facing:face,effects:false,
            pose:kind?null:poseFor(h,main,sub)});
          hand=socket.rightHand;
        }else if(portrait)hand=portrait(c,x,y,u,h,main,t,sat(ending/.9),sub).rightHand;
        c.restore();
        // A short invulnerability cue remains readable with motion reduced.
        if(h.dash>0&&!s.end){
          const col=h.hurt?'#ffbc9a':foam;
          c.save();c.globalAlpha=.45+.4*sat(h.dash/12);
          arc(c,x,y-u*.37,u*.44,col,.14,1.19,1.7);
          arc(c,x,y-u*.37,u*.44,col,PI-1.19,PI-.14,1.7);c.restore();
        }
      }else if(a.hp){
        const ax=sx(a.x),by=R(sy(a.y));
        if(a.shell)resource(c,a,ax+R(a.hurt*.25*sin(a.hurt)),by,t);
        else{
          beast(c,a,ax,by,t,zone,sub);
          if(P.shielded(s,a)){
            c.save();c.globalAlpha=.82;
            arc(c,ax,by-23,33,'#abe7ff',-PI*.94,-PI*.06,1.4);c.restore();
          }
        }
      }
    }
    for(const m of active)if(m.main)weapon(m);
    if(!s.end){
      const locks=s.local.filter(P.danger).sort((a,b)=>a.wind-b.wind);
      for(const a of locks)tell(c,a,sx,sy,a===locks[0]);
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
    for(const a of practice?[]:[h,...list.filter(e=>e!==h&&e.hp>0&&sx(e.x)>0&&sx(e.x)<W)]){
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
      const tint=e.kind==='hurt'?'#ff9271':e.kind==='break'?gold:e.count>1?'#ffec95':P.colors[e.element]||foam;
      c.globalAlpha=txt.globalAlpha=Math.min(1,(1-k)*3);
      if(e.n){
        const note=(e.kind==='hurt'?'−':e.crit?'✦':'')+P.compact(e.n)+(e.count>1?' · '+e.count+'击':'');
        const width=Math.max(12,note.length*3.5+2);
        const by=Math.min(Y-26,Math.abs(X-x)<72?y-u-17:Infinity);
        const [dx,dy]=space(X+(X>=x?15:-15),Math.max(14,by-16*Math.sqrt(k)),width,6);
        // The number is already the sum, the small badge counts contacts.
        textAt(note,dx,dy,tint,(e.crit||e.counter?11:9)+(!quiet&&k<.15?1:0));
      }
      if(e.kind==='break'){
        e.toX=h.x;e.toY=h.y;
        const [dx,dy]=space(X-9,Y-33-k*19,25,5);
        textAt('+'+P.gainText(e.attr,e.gain)+P.attributes[e.attr],dx,dy,'#ebff9a',9);
      }
      if(e.kind==='counter'||e.kind==='slip'){
        const [dx,dy]=space(X,Y-54-10*k,22,6);
        textAt(e.kind==='counter'?'闪身反击':'闪避',dx,dy,foam,10);
      }
      effect(c,e,k,X,Y,sx,sy,unit,quiet);
      c.globalAlpha=txt.globalAlpha=1;
    }
    c.restore();
    if(!practice)drawMap(s,map,mini.width,mini.height,cam,W);
  }
  return {paint,size,event,reset(){fx.length=0;trauma=etime=0;}};
}
function drawMap(s,c,w,h,cam,span){
  // Local radar on the left and the island's connected rooms on the right.
  c.clearRect(0,0,w,h);
  const mid=R(w*.52),u=(mid-10)/P.width,v=(h-10)/P.depth;
  block(c,3,4,mid-6,h-8,'#22435a');
  c.strokeStyle='#7dabb6';c.lineWidth=1;
  c.strokeRect(4+R(clamp(cam,0,P.width)*u),3,R((clamp(cam+span,0,P.width)-clamp(cam,0,P.width))*u),h-6);
  for(const d of P.doors(s))block(c,3+d.x*u,3+d.y*v,5,5,d.locked?'#ef997e':foam);
  for(const a of s.local)if(a.hp){
    const r=a.boss?4:2;block(c,5+a.x*u-r,5+a.y*v-r,r*2,r*2,a.boss?gold:a.shell?'#7dffbf':'#ff7968');
  }
  const x=5+s.hero.x*u,y=5+s.hero.y*v;
  oval(c,x,y,4,4,ink);oval(c,x,y,3,3,white);
  const rooms=P.floor(s);
  const dx=(w-mid-22)/Math.max(...rooms.map(r=>r.x)),dy=(h-12)/Math.max(...rooms.map(r=>r.y));
  const X=r=>mid+13+r.x*dx,Y=r=>6+r.y*dy;
  for(const r of rooms)for(const d of r.exits)if(d.to>r.id){
    const b=rooms[d.to];line(c,X(r),Y(r),X(b),Y(b),'#7694a3',2);
  }
  for(const r of rooms){
    const here=s.room===r.id,side=r.id>2,n=here?4:3;
    const tint=here?white:r.id===6?gold:side?foam:P.remaining(s,r.id)?'#fa8e7d':'#7394a9';
    block(c,X(r)-n-1,Y(r)-n-1,n*2+3,n*2+3,ink);
    block(c,X(r)-n,Y(r)-n,n*2+1,n*2+1,tint);
    if(here)block(c,X(r)-1,Y(r)-1,3,3,ink);
  }
}
