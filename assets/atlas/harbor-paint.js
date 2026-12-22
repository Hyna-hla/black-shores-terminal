import {fitCanvas} from './players.js';

const gold='#ffdd97', ice='#82ffe9', ink='#071429', red='#ff785d';
const tau=Math.PI*2, {sin,cos}=Math;
function poly(c,p,fill,stroke,width=1) {
  c.beginPath();for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function oval(c,x,y,w,h,color,stroke,l=1) {
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
  if(color){c.fillStyle=color;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=l;c.stroke();}
}
function glow(c,x,y,r,col) {
  const fill=c.createRadialGradient(x,y,0,x,y,r);
  fill.addColorStop(0,col);fill.addColorStop(1,col.slice(0,7)+'00');
  oval(c,x,y,r,r,fill);
}
function grad(c,y,h,colors) {
  const g=c.createLinearGradient(0,y,0,y+h);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  return g;
}
function text(c,v,x,y,size,col,align='center') {
  c.textAlign=align;c.font='bold '+size+'px "Microsoft YaHei UI",sans-serif';
  c.lineWidth=3.5;c.lineJoin='round';c.strokeStyle='#0a1533df';c.strokeText(v,x,y);
  c.fillStyle=col;c.fillText(v,x,y);
}
function star(c,x,y,w,h,col){
  poly(c,[x-w,y,x-w*.18,y-h*.16,x,y-h,x+w*.18,y-h*.16,x+w,y,x+w*.18,y+h*.16,x,y+h,x-w*.18,y+h*.16],col);
}
// The three areas frame the wreck, the fogbound viaduct and finally the bell.
// Keep the quay at the same ground plane in landscape and portrait.
function scenery({c,w,h},{port},room) {
  const scale=[.8,.68,1][room];
  const sw=Math.min(port.width*scale,Math.max(w/h*port.height,port.width*.29));
  const start=(port.width-sw)*[0,.46,1][room];
  const split=Math.round(h*.478);
  const skyH=Math.min(461,Math.round(split*sw/w));
  c.drawImage(port,start,461-skyH,sw,skyH,0,0,w,split);
  c.drawImage(port,start,461,sw,384,0,split,w,h-split);
  if(room===1){
    c.fillStyle=grad(c,0,h,['#0e146f24','#77ddd040','#04183153']);
    c.fillRect(0,0,w,h);
  }
  if(room===2){
    c.fillStyle=grad(c,0,h,['#430c503e','#9f361e39','#330c373c']);
    c.fillRect(0,0,w,h);
    glow(c,w*.82,h*.31,h*.4,'#ff994948');
  }
  c.fillStyle=grad(c,0,h,['#04162d80','#0c25481a','#081b3325','#08142689']);
  c.fillRect(0,0,w,h);
}
function enemy(c,a,t,sheet) {
  const boss=a.kind===2,drone=a.kind===1;
  const warm=a.attack?1-a.attack.left/a.attack.span:0;
  const strike=((a.swing||0)/16)**2;
  const step=sin(a.travel);
  const rest=a.broken?1:0;
  const hurt=a.hurt/9;
  const sprite=(i,x,y,w,h)=>c.drawImage(sheet,(i%3)*512,Math.floor(i/3)*512,512,512,x,y,w,h);
  c.save();c.scale(-a.face,1);
  if(drone){
    c.translate(0,-58+7*sin(t*3+a.id)+hurt*4);
    c.rotate(.08*sin(t*3)-.17*strike);
    sprite(5,-57,-56,114,114);
    glow(c,-11,-14,12+warm*23,'#ea71ff93');
    if(warm)star(c,-11,-14,7+warm*25,3+warm*9,'#fffacc');
    c.restore();return;
  }
  // Plant boots on the deck. The sword or bell and gauntlet turn about the hand,
  // independently from the chest recoil and the downward break pose.
  const ready=warm*warm*(3-2*warm);
  c.translate(hurt*5-strike*9, 3*Math.abs(step)+1.3*sin(t*3+a.id));
  c.rotate(.075*ready+.075*hurt-.09*strike-.18*rest+.028*step);
  if(boss&&!rest){
    const enrage=a.hp<=a.max/2;
    glow(c,0,-50,78,enrage?'#ff752982':'#ffb44839');
  }
  sprite(boss?0:3,-52,-103,106,106);
  const x=boss?-28:-24, y=boss?-38:-29;
  const gripX=x-5*strike-2*ready,gripY=y-5*ready+4*strike;
  c.save();c.translate(gripX,gripY);
  c.rotate((boss?-.55:-.94)+ready*1.04-strike*(boss?1.3:1.06)-rest*1.14);
  const l=boss?91:80;
  sprite(boss?1:4,-l*.5,-l*.813,l,l);
  if(warm)glow(c,0,-l*.61,18+warm*18,'#ff923888');
  c.restore();
  c.save();c.translate(gripX,gripY);c.rotate(.24+ready*.2);
  sprite(2,-13,-15,31,31);c.restore();
  if(rest){
    for(let j=0;j<3;j++){
      const angle=t*5+j*tau/3;
      star(c,-18+21*cos(angle),-102+4*sin(angle),3,6,ice);
    }
  }else if(warm){
    star(c,-16,-66,5+warm*15,3+warm*6,'#fffacc');
  }
  c.restore();
}
function drawHero(c,s,actor,portrait,x,y,size,reduced,ending) {
  const h=s.hero,o=h.action,dashing=h.dash>0;
  const k=ending?(s.phase==='won'?5:4):o?.kind||0;
  if(h.shield||s.rush)oval(c,x,y-size*.45,size*.48,size*.54,'#4fffff1b',ice,2);
  if(dashing&&!reduced){
    for(let i=0;i<6;i++) {
      const yy=y-size*(.17+.104*i);
      poly(c,[x,yy,x-size*h.dx*(.7+.27*sin(i)),yy-size*h.dy*.55,x,yy+4],i%2?ice:'#ebfeffab');
    }
  }
  c.save();
  if(h.inv&&!dashing&&!reduced)c.globalAlpha=.83+.15*cos(s.tick);
  if(actor){
    const m=actor.motions[k];
    let time=ending?ending/60:s.elapsed/60;
    if(o){
      // Map the authored contact to the simulation's final strike. Keep wind-up and follow-through.
      const event=o.cues[o.cues.length-1];
      time=o.age<=event?m.contact*o.age/event:
        m.contact+(m.duration-m.contact)*(o.age-event)/(o.span-event);
    }
    actor.draw(c,k,time,{x,y,height:size,facing:h.face,part:o?.part,run:h.moving?h.stride:undefined,
      lean:dashing?1:h.stun?-.85:h.moving?.55:0,effects:!reduced&&k!==3});
  }else{
    const wave=sin(s.elapsed*.067);
    c.translate(x,y-size*(.56+.035*wave));c.rotate((dashing?.28:o?.14:.035*wave)*h.face);
    star(c,0,size*.36,size*.17,size*.28,ice);
    if(portrait)c.drawImage(portrait,-size*.5,-size*.5,size,size);
    else{oval(c,0,0,size*.31,size*.31,ink,gold,3);star(c,0,0,size*.23,size*.3,ice);}
  }
  c.restore();
}
function zone(c,a,sx,sy,ux,uy) {
  const z=a.attack,t=1-z.left/z.span;
  const inner=z.left<=12;
  const x=sx(z.x),y=sy(z.y),w=z.w*ux,h=z.h*uy;
  c.save();c.translate(x,y);
  const col=inner?'#ffdd95':'#ff684f';
  if(z.shape==='line'){
    c.fillStyle=inner?'#ff531b87':'#fc42344a';c.fillRect(-w,-h,w*2,h*2);
    c.fillStyle='#ff755488';c.fillRect(-w,-h*t,w*2,h*t*2);
    for(const k of [-1,1])poly(c,[-w,k*h,w,k*h],null,col,2.5);
  }else{
    oval(c,0,0,w,h,'#f2453959',col,2.5);
    oval(c,0,0,t*w,t*h,'#ff571a56',col,1);
  }
  c.restore();
}
function fx(c,s,e,index,sx,sy,size,reduced,ending) {
  const age=s.tick-e.tick+ending, t=age/38;
  if(t>=1)return;
  const x=sx(e.x),y=sy(e.y)-size*.51,kind=e.type;
  c.save();c.translate(x,y);c.globalAlpha=Math.min(1,(1-t)*3);
  if(['上挑','普攻','终式伤害','战技','潮锋','迅弩','雷冠','反伤','回复','受击'].includes(kind)){
    const col=kind==='受击'?'#ff8268':kind==='回复'?'#96ffac':e.tier>1?gold:kind==='普攻'?'#fff':ice;
    if(age<11&&!reduced){
      for(let i=0;i<6+e.tier*2;i++){
        c.save();c.rotate(i*2.392+e.tick*.5);
        const d=size*.035*age;
        poly(c,[d,0,d+3,-2,d+size*(.13+.06*sin(i)+e.tier*.04),1,d,2],col);
        c.restore();
      }
    }
    const n=Math.max(13,Math.min(24,size*.15))*(e.tier>1?1.25:1);
    const prefix=kind==='回复'?'+':kind==='受击'?'−':e.tier===1&&kind!=='普攻'?kind+' ':'';
    text(c,prefix+e.value,Math.sin(index*2.32)*.18*size,-size*(.5+t*.6)-n*(index%3)*.69,n,col);
  }else if(kind==='击破'){
    if(!reduced)for(let i=0;i<14;i++){
      const d=size*(.11+t*1.18),a=2.392*i,r=size*.044*(1-t);
      star(c,d*cos(a),d*sin(a)+size*t*t,r,r*1.9,i%2?gold:ice);
    }
  }else if(kind==='破甲'||kind==='极限闪避'){
    text(c,kind,0,-size*(.86+t*.3),Math.max(15,size*.15),ice);
  }else if(!reduced&&age<16){
    c.globalAlpha=1-age/16;
    if(['挥斩','反斩','回旋','挑空','blade'].includes(kind)){
      const heavy=kind!=='挥斩'&&kind!=='反斩';
      c.scale(kind==='blade'?1:e.value,kind==='反斩'?-1:1);c.rotate((kind==='挑空'?-.8:.36)-age*.03);
      c.beginPath();
      c.moveTo(-size*.34,-size*.29);
      c.bezierCurveTo(size*.52,-size*.63,size*1.87,0,size*.4,size*.41);
      c.bezierCurveTo(size*1.48,0,size*.4,-size*.48,-size*.34,-size*.29);
      c.fillStyle=heavy?gold:ice;c.fill();
    }else if(kind==='灼浪'){
      c.scale(e.value,1);
      const reach=sx(460)-sx(0);
      poly(c,[0,0,reach,-size*.22,reach*.7,0,reach,size*.08],gold);
      poly(c,[0,0,reach,-size*.04,reach*.75,size*.12],red);
    }else if(kind==='bolt'||kind==='storm'){
      const top=kind==='storm';
      poly(c,[top?8:-size*1.25,top?-size*2:0,12,-3,-6,8],top?'#c9aaff':ice);
    }else if(kind==='终式'){
      c.rotate(-.16);poly(c,[-2300,2,0,-size*.32,2300,0,0,size*.28],gold);
      poly(c,[-2300,0,0,-size*.12,2300,1,0,size*.13],'#fffefa');
    }else if(kind==='砸落'||kind==='光束'){
      c.translate(0,size*.5);glow(c,0,0,size*.5,'#ff680099');
      if(kind==='光束')poly(c,[-2000,0,0,-size*.36,2000,0,0,0],'#ff886c');
      else for(let i=-2;i<=2;i++)poly(c,[i*size*.29,0,i*size*.37,-size*(.58-.2*Math.abs(i)),i*size*.29+12,0],red);
    }
  }
  c.restore();
}
export function harborRenderer(canvas,api,actor,portrait) {
  const plate=document.createElement('canvas');
  let room=-1;
  return function draw(s,events,reduced,ending=0){
    const ctx=fitCanvas(canvas,1800);if(!ctx)return;
    const {c,w,h}=ctx;
    c.imageSmoothingQuality="high";
    if(room!==s.room||canvas.width!==plate.width||canvas.height!==plate.height){
      room=s.room;plate.width=canvas.width;plate.height=canvas.height;
      const pen=plate.getContext('2d');pen.imageSmoothingQuality='high';
      pen.setTransform(plate.width/w,0,0,plate.height/h,0,0);
      scenery({c:pen,w,h},api,room);
    }
    const margin=w<h?.075:.045;
    const ux=w*(1-2*margin)/960,uy=h*.374/240;
    const sx=x=>w*margin+ux*x,sy=y=>h*.535+uy*y;
    const size=Math.min(h*.326,w*(w<h?.252:.176));
    const hro=s.hero, t=s.tick/60;
    c.save();
    if(!reduced&&s.freeze)c.translate(sin(s.tick*2.4)*s.freeze*.75,cos(s.tick*1.8)*s.freeze*.43);
    c.drawImage(plate,0,0,w,h);
    if(hro.action?.kind===3){
      c.fillStyle='#0a102b7d';c.fillRect(0,0,w,h);
      glow(c,sx(hro.x),sy(hro.y)-size*.55,size*1.9,'#17fdda91');
    }
    for(const a of [...s.actors,...s.mines])if(a.attack)zone(c,a,sx,sy,ux,uy);
    const bodies=[hro,...s.actors.filter(a=>a.hp||a.dying)].sort((a,b)=>a.y-b.y);
    for(const a of bodies){
      const hero=a===hro,boss=a.kind===2;
      const x=sx(a.x),y=sy(a.y),z=size*(.90+a.y/1250)*(hero?1:boss?1.34:a.kind===1?.68:.79);
      oval(c,x,y,z*.4,z*.067,'#0408179e',hero?ice:null,1.6);
      if(hero){
        drawHero(c,s,actor,portrait,x,y,z,reduced,ending);
        star(c,x,y-z*1.086,5,8,ice);
        continue;
      }
      const lift=a.air?sin(Math.PI*a.air/34)*size*.37:0;
      c.save();c.translate(x,y-lift);c.scale(z/100,z/100);
      if(!a.hp){c.globalAlpha=Math.max(0,(a.dying-ending)/24);c.rotate((1-a.dying/24)*a.face*-.84);}
      enemy(c,a,t,api.wardens);
      c.restore();
      if(a.hp&&!boss){
        const wy=y-lift-z*1.12,ww=Math.max(33,z*.64);
        c.fillStyle=ink;c.fillRect(x-ww*.5-1,wy-1,ww+2,6);
        c.fillStyle=red;c.fillRect(x-ww*.5,wy,ww*a.hp/a.max,4);
      }
      if(a.attack)text(c,'!',x,y-lift-z*1.16,Math.max(16,z*.19),a.attack.left<13?gold:red);
    }
    // Draw the player's actual ground point above sprites in crowded fights.
    oval(c,sx(hro.x),sy(hro.y),4.5,2.4,ice);
    events.forEach(e=>fx(c,s,e,e.slot,sx,sy,size,reduced,ending));
    c.restore();
  };
}
