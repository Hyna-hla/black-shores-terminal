import {fitCanvas} from './players.js';
import {leap,plate,aim,warning} from './challenge.js';
const clamp=x=>Math.max(0,Math.min(1,x)),sine=Math.sin;
const amber='#ffe1a0',teal='#8effeb',coral='#ff9076';
function text(c,str,x,y,px,color='#fff',align='center'){
 c.save();c.textAlign=align;c.textBaseline='middle';c.font='bold '+px+'px "Microsoft YaHei UI",sans-serif';
 c.lineJoin='round';c.lineWidth=Math.max(2,px*.19);c.strokeStyle='#0b183ee0';c.strokeText(str,x,y);
 c.fillStyle=color;c.fillText(str,x,y);c.restore();
}
function shape(c,points,fill,stroke,line=1.5){
 c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}
 if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke();}
}
function oval(c,x,y,w,h,col){
 c.beginPath();c.ellipse(x,y,w,h,0,0,2*Math.PI);c.fillStyle=col;c.fill();
}
function shadow(c,x,y,r){
 oval(c,x,y,r,r*.145,'#07132c8f');oval(c,x,y,.6*r,r*.079,'#040e20bd');
}
function burst(c,x,y,r,age,col){
 if(age<0||age>.38)return;
 const k=age/.38;
 c.save();c.translate(x,y);c.globalAlpha=1-k*k;
 for(let j=0;j<10;j++){
  c.rotate(2.4);let d=r*(.1+.45*Math.sqrt(k)),end=r*(.46+.41*Math.sqrt(k))*(1+.21*sine(j*7));
  shape(c,[[d,0],[d+2,-.038*r],[end,0],[d+2,.038*r]],j%3?col:'#fff');
 }
 c.restore();
}
function gem(c,x,y,r,col){
 shape(c,[[x-r,y],[x-r*.23,y-r*.26],[x,y-1.35*r],[x+r*.23,y-r*.26],[x+r,y],[x+r*.23,y+r*.26],[x,y+1.35*r],[x-r*.23,y+r*.26]],col);
}
function sky(api,c,w,h,light){
 const bg=api.coast(light),horizon=h*.67;
 c.drawImage(bg,0,0,bg.width,740,0,0,w,horizon);
 c.drawImage(bg,0,740,bg.width,bg.height-740,0,horizon,w,h-horizon);
}
export function lobby(canvas,api,actors,mode,t){
 const ctx=fitCanvas(canvas,1200);if(!ctx)return;
 const {c,w,h}=ctx;
 sky(api,c,w,h,mode===1);
 const dual=!mode;
 const height=Math.min(h*.675,w*(dual?.49:.76));
 const base=h*.853;
 for(let i=0;i<(dual?2:1);i++){
   const a=actors[i];if(!a)continue;
   const x=w*(dual?(i?.695:.305):.5);
   shadow(c,x,base,height*.33);a.draw(c,0,t+i*1.42,{height,x,y:base});
 }
}
function defend(ctx,api,s,actors,reduce){
 const {c,w,h}=ctx;
 sky(api,c,w,h,false);
 const t=s.t,high=warning(s),lift=high?clamp(1-(s.smash-t)/1.95):s.parry?1:0;
 const age=t-s.hit,claw=t-s.hitSelf;
 const hurt=clamp(1-age/.31),swing=clamp(1-claw/.37);
 const size=Math.min(h*.53,w*.31);
 const y=h*.82,x=w*.808;
 const near=w/h<1.15;
 const enemyH=Math.min(w*(.177+s.wave*.022),size*(.65+s.wave*.11));
 const ey=y-.43*enemyH;
 if(!reduce){c.save();c.translate(hurt*3*sine(79*t),swing*4*sine(71*t));}
 if(s.phase!=='gap'){
   const enter=reduce?0:clamp(1-(s.t-s.at)/.64)**2;
   shadow(c,x+enter*enemyH,y,enemyH*.79);
   api.enemy(c,t,{x,y,height:enemyH,raise:lift,strike:swing,hurt,enter});
   if(high||s.parry){
     const d=enemyH*.62,px=x-w*.05,py=ey-d*1.09;
     text(c,s.parry?'截击':'!',px,py,Math.min(w*.063,36),s.parry?teal:coral);
   }
 }
 const slots=s.heroes.map((a,i)=>({
   i,x:w*(.169+i*.274+(a.cell%3-1)*.028),
   y:y+h*((Math.floor(a.cell/3)-1)*.047+(i?.023:-.045)),
 })).sort((a,b)=>a.y-b.y);
 if(near)slots[0].y-=Math.min(h*.035,size*.18);
 for(const {i,x:px,y:py} of slots){
  const a=actors[i],o=s.heroes[i].action;
  const k=s.phase==='gap'?0:o?.k||0;
  const local=k?o.age:t+i*.874;
  const l=k?clamp(local/o.m.duration):0;
  const contact=k?o.m.events[0]/o.m.duration:.47;
  const dash=k&&i&&!reduce&&['qingxiao','rover-female','rover-male','sigrika','surtr','feiying','hutao','denia','silver-wolf'].includes(a.id)?
    w*.081*Math.pow(sine(Math.PI*clamp(l/(contact*2))),2):0;
  const bx=px+dash-(reduce?0:swing*size*.071);
  const ht=size*(i?1:.94);
  shadow(c,bx,py,ht*.35);
  const j=a.draw(c,k,local,{x:bx,y:py,height:ht,effects:!reduce});
  // Connect a ranged release to the target, with the impact at the same simulation tick.
  if(k&&!reduce){
    const cue=o.m.events[o.step],f=1-(cue-local)/.29;
    if(f>=0&&f<1){
     const [sx,sy]=j.tip;
     const dx=sx+(x-sx)*f,dy=sy+(ey-sy)*f-Math.sin(Math.PI*f)*.067*h;
     c.strokeStyle=a.colors[0];c.lineWidth=size*.013;c.beginPath();
     c.moveTo(dx-(dx-sx)*.29,dy-(dy-sy)*.29);c.lineTo(dx,dy);c.stroke();
     gem(c,dx,dy,size*.041,a.colors[2]);
    }
  }
 }
 if(!reduce){
  burst(c,x,ey,enemyH*.67,age,s.vulnerable>s.t?teal:amber);
  burst(c,w*.37,y-size*.4,size*.42,claw,coral);
  c.restore();
 }
 s.floaters.forEach((p,j)=>{
   const u=clamp((t-p.t)/.89), ally=p.ally;
   c.save();c.globalAlpha=clamp((1-u)*4);
   const xx=ally?w*(.22+p.i*.17):x+w*.075*((j%3)-1);
   const yy=(ally?y-size*.89:ey-enemyH*.19)-size*(.37*u+.156*(j%3));
   text(c,String(p.value),xx,yy,Math.min(38,Math.max(15,size*(p.kind>1?.145:.101))),ally?(p.i?coral:teal):p.kind?amber:'#cff0ff');
   c.restore();
 });
}
function sailing({c,w,h},api,s,a){
 sky(api,c,w,h,true);
 const span=Math.min(w*.97,h*1.54),middle=w/2;
 const y=h*.81,start=h*.085;
 const project=z=>span*(.33+.67*z);
 const coord=(i,z)=>middle+(i-1)*project(z)/3;
 const at=z=>start+(y-start)*z;
 for(let i=0;i<3;i++){
  const l=i-.5,r=i+.5;
  shape(c,[[coord(l,0),start],[coord(r,0),start],[coord(r,1.28),at(1.28)],[coord(l,1.28),at(1.28)]],
   i===s.target?'#12669099':'#0b294990','#d1fcff8c',1.2);
 }
 for(let n=Math.min(s.row+4,s.rows.length-1);n>=s.row;n--){
  const z=1-(s.rows[n].t-s.t)/3.35;if(z<0)continue;
  const width=project(z)*.288,ht=Math.min(h*.115,width*.52);
  for(const [i,val] of s.rows[n].gates.entries()){
   const x=coord(i,z),py=at(z);
   const good=['+','×'].includes(val[0]),col=good?teal:coral;
   if(val==='·'){text(c,'—',x,py-ht*.5,ht*.54);continue;}
   const edge=width*.49;
   shape(c,[[x-edge,py],[x-edge*.92,py-ht*.92],[x-edge*.78,py-ht],[x+edge*.78,py-ht],[x+edge*.92,py-ht*.92],[x+edge,py]],
    good?'#0a595bf2':'#80233bed',col,1.5);
   text(c,val,x,py-.52*ht,Math.max(11,ht*.65),col);
  }
 }
 const px=coord(s.lane,1),r=Math.min(span*.18,h*.215),py=y+h*.084;
 const drift=(s.target-s.lane)*.12;
 c.save();c.translate(px,py);c.rotate(drift);
 shape(c,[[-r,.15*r],[-.58*r,-.2*r],[0,-.33*r],[.58*r,-.2*r],[r,.15*r],[.32*r,.09*r],[0,.24*r],[-.32*r,.09*r]],'#315a82',amber,2);
 shape(c,[[-.89*r,.108*r],[0,-.18*r],[.89*r,.108*r],[0,.05*r]],'#9dfffb');
 a.draw(c,0,s.t,{x:0,y:r*.019,height:r*1.35,lean:s.target-s.lane,effects:false});
 c.restore();
 for(let j=0;j<Math.min(6,Math.ceil(s.cargo/15));j++){
   const d=j%2?-1:1;
   gem(c,px+d*r*(.5+.13*Math.floor(j/2)),py+r*(.28+.082*j),r*.069,amber);
 }
 burst(c,px,py-r*.57,r,s.t-s.hit,s.good?teal:coral);
}
function climbing({c,w,h},api,s,a){
 sky(api,c,w,h,false);
 const x=w*.46,base=h*.825,ht=Math.min(h*.31,w*.32),rise=h*.21;
 const t=s.t,dy=s.good?clamp(1-(t-s.last)/.29)**2:0;
 const wall=x-ht*.74,ground=base-dy*rise;
 const tint=aim(s)==='准'?teal:aim(s)==='挡'?coral:amber;
 const pillar=c.createLinearGradient(wall-ht,0,wall,0);
 pillar.addColorStop(0,'#0a1f3cd9');pillar.addColorStop(1,'#385571');
 c.fillStyle=pillar;c.fillRect(0,0,wall,h);
 for(let j=-1;j<=4;j++){
   const tY=ground-j*rise;
   c.fillStyle='#0a1e35';c.fillRect(0,tY,wall+4,6);
   c.fillStyle='#689bb7';c.fillRect(0,tY,wall+3,1);
   if(j+s.floor>=0&&j+s.floor<13)text(c,String(j+s.floor).padStart(2,'0'),wall-25,tY-14,15,j===1?amber:'#b8dee9');
 }
 function blade(left,y,col){
   const len=ht*1.43;
   shape(c,[[left,y],[left+.37*len,y-6],[left+len,y-6],[left+len,y+8],[left+.38*len,y+8]],'#22587b',col);
   shape(c,[[left,y],[left+.38*len,y-6],[left+len,y-6],[left+len, y-2]],'#fcf4cc');
   shape(c,[[left+len,y-12],[left+len+8,y-12],[left+len+8,y+13],[left+len,y+13]],amber);
 }
 for(let j=0;j<=Math.min(2,s.floor);j++)blade(wall-6,ground+j*rise,amber);
 const slot=ground-rise;
 const armor=plate(s);
 if(armor!==null){
  const py=slot+rise*armor*.8;
  shape(c,[[wall-9,py-19],[wall+9,py-15],[wall+9,py+15],[wall-9,py+19]],'#902e43',coral);
 }
 c.save();c.setLineDash([6,7]);c.strokeStyle=tint;c.beginPath();c.moveTo(wall,slot);c.lineTo(w,slot);c.stroke();c.restore();
 if(s.blade)blade(wall+(w-wall)*clamp(1-(t-s.blade.t)/.21),slot,tint);
 const y=ground-rise*1.83*leap(s);
 shadow(c,x,ground,ht*.4);
 a.draw(c,0,t,{x,y,height:ht,jump:leap(s),effects:false});
 burst(c,x,slot+(s.good?rise:0),ht*.52,t-s.last,s.good?amber:coral);
 gem(c,w*.897,slot,ht*.123,tint);
}
export function field(canvas,api,s,actors,reduce){
 if(s.film){
  const width=Math.min(1440,Math.ceil(canvas.clientWidth*Math.min(devicePixelRatio,2)/16)*16);
  if(canvas.width!==width||canvas.height!==width*9/16){canvas.width=width;canvas.height=width*9/16;}
  actors[s.film.i].scene(canvas.getContext('2d'),3,s.film.time);
  return;
 }
 const ctx=fitCanvas(canvas);if(!ctx)return;
 if(!s.mode)defend(ctx,api,s,actors,reduce);
 else if(s.mode===1)sailing(ctx,api,s,actors[0]);
 else climbing(ctx,api,s,actors[0]);
}
export function curtain(canvas,actors,won,t){
 const ctx=fitCanvas(canvas,990);if(!ctx)return;
 const {c,w,h}=ctx;
 actors.forEach((a,i)=>{
   const x=w*(i+.5)/actors.length,size=Math.min(w/actors.length*.84,h*.855);
   shadow(c,x,h*.932,size*.38);a.draw(c,won?5:4,t,{x,y:h*.932,height:size});
 });
}
