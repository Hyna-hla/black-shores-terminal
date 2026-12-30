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
const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const out=t=>1-(1-t)**3;
const wrap=t=>t-Math.floor(t);
function surface(w,h,staticTexture=false){
  const el=document.createElement('canvas');
  el.width=w;el.height=h;
  return el.getContext('2d',staticTexture?{willReadFrequently:true}:undefined);
}
function arc(c,x,y,w,h,start,end,col,line=1,rotation=0){
  c.beginPath();c.ellipse(x,y,w,h,rotation,start,end);
  c.lineWidth=line;c.strokeStyle=col;c.stroke();
}
function wash(c,w,h,col,opacity){
  c.save();c.globalAlpha=opacity;c.fillStyle=col;c.fillRect(0,0,w,h);c.restore();
}
// A small seamless bank of backlit mist shared by both parallax layers.
// Generate once, never read back pixels from the live arena.
function fogBank(){
  const g=surface(512,96,true),data=g.createImageData(512,96);
  for(let y=0;y<96;y++)for(let x=0;x<512;x++){
    const u=x*tau/512,v=y/96,d=v-.53+.09*sin(3*u)+.055*sin(7*u+v*4);
    const ridge=Math.exp(-d*d*17)*(.6+.16*cos(4*u-v*7)+.12*sin(11*u+v*5)+.07*cos(19*u-9*v));
    const i=(y*512+x)*4;
    data.data[i]=179;data.data[i+1]=235;data.data[i+2]=255;
    data.data[i+3]=255*ridge*sin(v*Math.PI);
  }
  g.putImageData(data,0,0);
  return g.canvas;
}
function mist(c,tile,w,y,height,offset,opacity){
  const width=Math.max(Math.ceil(w),Math.ceil(height*4.8)),dx=Math.round(width*wrap(offset));
  c.save();c.globalAlpha=opacity;
  c.drawImage(tile,dx-width,y-height/2,width,height);
  c.drawImage(tile,dx,y-height/2,width,height);
  c.restore();
}
// Project lights from their painted coordinates; the horizon stays at the same
// ground plane even when a phone crops the wreck or the bell tower.
function scenery({c,w,h},{port},room) {
  const sw=clamp(w/h*port.height,[615,735,610][room],[1310,1190,1660][room]);
  const start=room===0?0:room===1?807-sw*.5:port.width-sw;
  const split=Math.round(h*.478);
  let skyH=clamp(Math.round(split*sw/w),[255,236,308][room],461);
  // Keep the moon round and fully in frame on wide, shallow stages.
  const moon=room===0&&skyH<461;
  if(start<540&&skyH<461)skyH=Math.min(345,skyH);
  const px=x=>(x-start)*w/sw,py=y=>split+(y-461)*split/skyH;
  c.drawImage(port,start,461-skyH,sw,skyH,0,0,w,split);
  c.drawImage(port,start,461,sw,384,0,split,w,h-split);
  const grade=[
    ['#0410379e','#0824564d','#3385b123','#041d3b45','#030d24aa'],
    ['#071b36c9','#07506478','#3ca4aa57','#06304264','#030f23b8'],
    ['#240d33ac','#6c333753','#cd663036','#40193465','#160e25ba']
  ];
  c.fillStyle=grad(c,0,h,grade[room]);c.fillRect(0,0,w,h);
  const lightX=px(moon?367:[496,495,1534][room]);
  const lightY=moon?split*.22:py([60,285,304][room]);
  if(room===0){
    const radius=moon?Math.min(w*.043,h*.058):42*w/sw;
    glow(c,lightX,lightY,radius*3.8,'#a1d5ff80');
    glow(c,lightX,lightY,radius*1.6,'#c7ecff89');
    if(moon){
      c.save();c.beginPath();c.arc(lightX,lightY,radius,0,tau);c.clip();
      c.drawImage(port,455,20,82,82,lightX-radius,lightY-radius,radius*2,radius*2);
      c.fillStyle='#cfeeff88';c.fillRect(lightX-radius,lightY-radius,radius*2,radius*2);
      c.restore();
    }
  }
  if(room===2){
    // Broken shafts descend from the lip of the bell, behind all telegraphs.
    c.save();c.beginPath();c.rect(0,lightY,w,h);c.clip();
    const rays=grad(c,lightY,h*.49,['#ffe2aa58','#ffc66c26','#ffa45a00']);
    for(let i=0;i<8;i++){
      const x=lightX+(i-3.5)*w*.014,dx=w*(i*.047-.266+.023*sin(i*17));
      const width=w*(.011+.027*wrap(i*.37));
      poly(c,[x,lightY,x+width*.17,lightY,x+dx+width,lightY+h*.48,x+dx,lightY+h*.48],rays);
      c.save();c.translate(x,lightY);c.rotate(-Math.atan2(dx,h*.48));
      c.scale(1,h*.47/width);glow(c,0,width*.24,width,'#ffce7655');c.restore();
    }
    c.restore();
    glow(c,lightX,lightY,h*.35,'#ffad5379');
    oval(c,lightX-w*.085,h*.59,w*.22,h*.04,'#ffaf4710');
  }
  const shade=c.createRadialGradient(w*.5,h*.52,w*.17,w*.5,h*.52,Math.hypot(w,h)*.56);
  shade.addColorStop(0,'#020b2300');shade.addColorStop(1,'#04091f81');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  return {lightX,lightY,water:py(414),split,beacons:[495,775,815,1015].map((x,i)=>[px(x),py([285,368,372,219][i])])};
}
function atmosphere(c,w,h,room,scene,{fog,lights},t,rage,reduced){
  const {lightX:x,lightY:y,water,split}=scene;
  const bell=room===2,bridge=room===1;
  c.save();
  if(!bell){
    mist(c,fog,w,water-h*.02,h*(bridge?.29:.18),.4+t*.013,bridge?.63:.34);
    mist(c,fog,w,split+h*.021,h*.12,.8-t*.021,bridge?.46:.21);
    if(bridge){
      mist(c,fog,w,water-h*.16,h*.24,t*.009,.32);
      for(let i=0;i<scene.beacons.length;i++){
        const [bx,by]=scene.beacons[i],pulse=.5+.5*sin(t*2.2-i*.64);
        if(i===0){
          const dy=h*(.065+.041*sin(t*.57));
          c.save();c.translate(bx,by);c.rotate(Math.atan2(dy,w*.41));
          lights.beacon(c,0,-h*.055,w*.41,h*.11);c.restore();
        }
        glow(c,bx,by,(.028+pulse*.055)*h,'#50fffeba');
        star(c,bx,by,h*(.013+.032*pulse),h*.013,'#eaffff');
      }
    }
  }else{
    const breath=.5+.5*sin(t*1.9);
    glow(c,x,y,h*(.21+breath*.05),rage?'#ff6d2989':'#ffcc6362');
    star(c,x,y,h*(.09+.045*breath),h*.011,'#ffedb4ba');
  }
  // Flecks of reflected light on the water, kept above the stone quay.
  const shine=bell?'#ffe89c':bridge?'#9cffff':'#d3f4ff';
  c.fillStyle=shine;
  for(let i=0;i<36;i++){
    const f=wrap(i*.38197),dx=sin(i*13.67)*(.025+f*.087);
    const xx=(i%4?x:w*wrap(i*.137))+w*dx+w*.009*sin(t*1.6+i);
    c.globalAlpha=.30+.25*sin(t*2.7+i*5.8);
    c.fillRect(xx,water+f*(split-water-3),w*(.003+.014*wrap(i*.73)),1+f);
  }
  if(!reduced){
    const count=bell?(rage?63:33):19;
    for(let i=0;i<count;i++){
      const p=wrap(i*.618+t*(.055+.05*wrap(i*.37))*(rage?1.65:1));
      const xx=w*wrap(i*.413+.024*sin(i+t*1.23)+(bell?-.055*p:t*.021));
      const yy=h*(bell?.95-p*.85:.58-.26*p+.031*sin(i+t));
      const r=clamp(h/470,.7,1.65)*(.6+wrap(i*.63));
      c.globalAlpha=.92*sin(Math.PI*p);
      if(i%5===0)glow(c,xx,yy,r*5,bell?'#ff722acc':'#66eaffbb');
      if(bell)poly(c,[xx-r,yy+r,xx+r*.55,yy-r*2.6,xx+r,yy,xx,yy+r*1.45],i%3?gold:'#ff7b3c');
      else star(c,xx,yy,r*1.5,r*1.8,shine);
    }
  }
  c.restore();
}
function passage(c,w,h,{fog,lights},progress,bell){
  const fade=sin(progress*Math.PI);
  wash(c,w,h,'#09172f',fade*.64);
  mist(c,fog,w,h*(.85-.71*progress),h*.95,progress*.35,fade*.88);
  c.save();
  c.transform(1,0,-.32,1,w*(1.95*progress-.35),0);
  c.globalAlpha=fade;
  (bell?lights.sun:lights.tide)(c,-w*.4,0,w*.67,h);
  c.fillStyle=bell?gold:ice;c.fillRect(0,0,1.6,h);c.fillRect(6,0,.6,h);
  c.restore();
}

// A half-resolution alpha stencil makes the flash follow the armor, weapon and hand.
function armorMask(sheet){
  const g=surface(768,512,true);
  g.drawImage(sheet,0,0,768,512);
  g.globalCompositeOperation='source-in';g.fillStyle='#fffbe9';g.fillRect(0,0,768,512);
  return g.canvas;
}
function enemy(c,a,t,sheet,mask,rage,reduced,ending) {
  const boss=a.kind===2,drone=a.kind===1;
  const warm=a.attack?1-a.attack.left/a.attack.span:0;
  const strike=((a.swing||0)/16)**2;
  const step=sin(a.travel);
  const rest=a.broken?1:0;
  const hurt=reduced?0:a.hp?a.hurt/9:clamp((a.dying-ending-15)/9);
  const flash=clamp((hurt-.56)*2.1);
  const sprite=(i,x,y,w,h)=>{
    const u=i%3,v=Math.floor(i/3);
    c.drawImage(sheet,u*512,v*512,512,512,x,y,w,h);
    if(flash){
      c.save();c.globalAlpha*=flash;
      c.drawImage(mask,u*256,v*256,256,256,x,y,w,h);c.restore();
    }
  };
  c.save();
  const squash=1-hurt*.11*cos((1-hurt)*tau);
  c.scale(-a.face*squash,1/squash);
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
    glow(c,0,-50,78,rage?'#ff752982':'#ffb44839');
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
    arc(c,-15,-98,28,6,0,tau,'#adfaff85',1.1,-.14);
    for(let j=0;j<3;j++){
      const angle=t*4+j*tau/3;
      const x=-15+28*cos(angle),y=-98+6*sin(angle)-4*cos(angle);
      arc(c,-15,-98,28,6,angle-1,angle,j===1?gold:ice,1.6,-.14);
      star(c,x,y,4,7,j===1?gold:'#e9ffff');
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
  c.save();
  if(h.inv&&!dashing&&!reduced)c.globalAlpha=.85+.1*cos(s.tick*.3);
  if(actor){
    const m=actor.motions[k];
    let time=ending?ending/60:reduced&&!h.moving?0:s.elapsed/60;
    if(o){
      // Map the authored contact to the simulation's final strike. Keep wind-up and follow-through.
      const event=o.cues[o.cues.length-1];
      time=o.age<=event?m.contact*o.age/event:
        m.contact+(m.duration-m.contact)*(o.age-event)/(o.span-event);
    }
    actor.draw(c,k,time,{x,y,height:size,facing:h.face,part:o?.part,run:h.moving?h.stride:undefined,
      lean:dashing?1:h.stun?-.85:h.moving?.55:0,effects:!reduced&&k!==3});
  }else{
    const wave=reduced?0:sin(s.elapsed*.067);
    c.translate(x,y-size*(.56+.035*wave));c.rotate((dashing?.28:o?.14:.035*wave)*h.face);
    star(c,0,size*.36,size*.17,size*.28,ice);
    if(portrait)c.drawImage(portrait,-size*.5,-size*.5,size,size);
    else{oval(c,0,0,size*.31,size*.31,ink,gold,3);star(c,0,0,size*.23,size*.3,ice);}
  }
  c.restore();
}

// Tint one authored dash pose. Stamp it at real floor samples, including diagonals.
function dashPose(actor,portrait){
  const g=surface(320,240,true);
  if(actor)actor.draw(g,0,0,{x:160,y:200,height:160,facing:1,lean:1,effects:false});
  else if(portrait)g.drawImage(portrait,80,30,160,160);
  else star(g,160,110,40,62,ice);
  g.globalCompositeOperation='source-atop';
  g.fillStyle=grad(g,0,220,['#e8ffffdd','#30ffe4b5','#009effea']);g.fillRect(0,0,320,240);
  return g.canvas;
}
function echo(c,e,age,x,y,size,pose,ux,uy){
  const f=age/12;
  if(f>=1)return;
  const scale=size*(.90+e.y/1250)/160;
  c.save();c.translate(x,y);c.scale(scale,scale);
  c.globalAlpha=.52*(1-f)**1.5;
  c.save();c.scale(e.face,1);c.drawImage(pose,-160,-200);c.restore();
  c.rotate(Math.atan2(e.dy*uy*9,e.dx*ux*15));
  const d=18+76*f;
  c.globalAlpha=.9*(1-f);
  for(let i=0;i<5;i++){
    const yy=-(i*7+5)*(.7+f)+7*sin(i+e.tick);
    poly(c,[-d,yy,18-d*.35,yy-i*.6-1,53,yy-3,0,yy+1],i%2?ice:'#c6ffffa6');
    if(i<3)star(c,-d*.76,yy,4,1.8,'#edffff');
  }
  c.restore();
}
function weakSpot(c,x,y,r,t){
  c.save();c.translate(x,y);
  glow(c,0,-r*.42,r*.7,'#6affed77');
  oval(c,0,0,r*.54,r*.10,'#7ffff030',ice,1.5);
  for(let i=0;i<6;i++){
    const a=i*tau/6+t*1.9;
    arc(c,0,0,r*.62,r*.14,a,a+.71,i%2?gold:'#cefffc',2);
    const dx=r*.57*cos(a),dy=r*.13*sin(a);
    poly(c,[dx-3,dy,dx,dy-r*(.08+.04*sin(a*2)),dx+3,dy],i%2?'#fff3b4a0':'#7dfdfdb0');
  }
  c.restore();
}
// Only the inner charge indicator moves. The perimeter is always the hit test.
function zone(c,z,{sx,sy,ux,uy,reduced}){
  const t=1-z.left/z.span,inner=z.left<=12,line=z.shape==='line';
  const w=z.w*ux,h=z.h*uy,col=inner?'#ffdf69':'#ff5d43',core=inner?'#fffbd2':'#ffb08e';
  const flash=inner&&!reduced?(z.left/12)**2:0;
  c.save();c.translate(sx(z.x),sy(z.y));
  function edge(scale,stroke,weight,fill){
    c.beginPath();
    if(line)c.rect(-w,-h*scale,w*2,h*2*scale);
    else c.ellipse(0,0,w*scale,h*scale,0,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=weight;c.strokeStyle=stroke;c.stroke();}
  }
  edge(1,'#32102dba',inner?7:5,inner?'#ec701254':'#bd153654');
  edge(t,inner?'#ffe075ad':'#ff755cba',1.6,inner?'#ffb72c50':'#ff493844');
  edge(1,col,inner?4.5+flash*3:2.7);
  if(!reduced){
    c.save();c.setLineDash([line?34:18,line?66:32]);c.lineDashOffset=-t*215;
    edge(1,core,inner?2.8:1.7);c.restore();
  }
  if(inner){
    edge(1,core,1.65);
    if(!reduced)edge(.24+z.left/16,'#ffffc8be',2);
    // Inward-facing brackets and the star stay visible at both ends of a lane.
    for(const sign of [-1,1]){
      const d=sign*(line?w*.76:w*(reduced?.75:.68+.16*z.left/12));
      poly(c,[d+sign*9,-7,d,0,d+sign*9,7],null,core,2.4);
      const xx=line?sign*w*.56:sign*w,yy=line?-h:0;
      if(flash)glow(c,xx,yy,16+flash*21,'#ffb725b5');
      star(c,xx,yy,8+flash*24,12+flash*31,'#fffde1');
    }
  }
  c.restore();
}
function dust(c,age,x,y,r){
  if(age>=18)return;
  const t=age/18;
  c.save();c.translate(x,y);c.globalAlpha=1-t;
  for(let i=0;i<7;i++){
    const dx=(i-3)*r*.13*out(t),dy=-r*t*(.06+.1*sin(i*4)**2);
    oval(c,dx,dy,r*(.05+t*.12),r*(.025+t*.07),'#b5daeb50');
  }
  arc(c,0,0,r*(.14+.5*out(t)),r*(.033+.06*t),.05,3.1,'#d0faffb3',1.5);
  c.restore();
}
function cracks(c,age,x,y,w,h){
  if(age>=42)return;
  const t=age/42;
  c.save();c.translate(x,y);c.globalAlpha=clamp((1-t)*1.55);
  oval(c,0,0,w*.81,h*.72,'#270d2380');
  for(let i=0;i<10;i++){
    const a=i*2.4,dx=cos(a)*w*(.8+.15*sin(i*57)),dy=sin(a)*h*.93;
    const p=[0,0,dx*.32,dy*.36,dx*.49+dy*.16,dy*.4-dx*.034,dx*.56,dy*.66,dx,dy];
    poly(c,p,null,'#2c1425',5);
    poly(c,p,null,t<.4?'#ffbf56':'#ec653d',2.3*(1-t));
  }
  c.restore();
}
const damageKinds=new Set(['上挑','普攻','终式伤害','战技','潮锋','迅弩','雷冠','反伤','回复','受击']);
const colors={受击:'#ff8c78',回复:'#99ffac',战技:'#92fff9',潮锋:'#72ebff',迅弩:'#a9faff',雷冠:'#d2abff',反伤:'#ffadbf'};
function impact(c,e,age,r){
  if(age>=17||e.type==='回复')return;
  const t=age/17,heavy=e.tier>=2,power=heavy?1:.68;
  const tint=e.type==='受击'?red:heavy?gold:colors[e.type]||ice;
  c.save();c.scale(e.direction,1);c.globalAlpha=(1-t)**1.4;
  const radius=r*power*(.065+.29*out(t));
  glow(c,0,0,radius,tint+'ac');
  arc(c,0,0,radius,radius*.9,-.89,1.8,tint,2.5*(1-t));
  arc(c,0,0,radius,radius*.9,2,4.51,'#fffcce',1.5*(1-t));
  star(c,0,0,r*power*.29*(1-t),r*power*.19*(1-t),'#faffff');
  for(let i=0;i<(heavy?12:7);i++){
    const a=(i%4===0?Math.PI:0)+1.23*sin(i*4.13+e.tick);
    const d=r*power*(.05+(.25+.35*wrap(i*.38))*out(t));
    const l=r*power*(.03+.16*(1-t)*wrap(i*.61));
    c.save();c.translate(d*cos(a),d*sin(a)+r*t*t*.27);c.rotate(a+t*(i%3?0:5));
    if(i%3===0)poly(c,[-l*.4,-2,l*.5,-4,l,0,0,4],i%2?'#e69959':'#7395b5','#fff1bf',.75);
    else poly(c,[-l,0,l*.3,-1.7,l*.65,0,l*.35,1.7],i%2?tint:'#fffde3');
    c.restore();
  }
  c.restore();
}
function resonance(c,t,r,broken){
  const col=broken?gold:ice;
  c.save();c.globalAlpha=(1-t)**1.6;
  for(let i=0;i<2;i++){
    const p=clamp((t-i*.10)*1.12),d=r*(.11+out(p)*(broken?1.15:1.52));
    if(!p)continue;
    const h=d*(i?.42:.78);
    oval(c,0,0,d,h,i?null:'#a5fff820',i?ice:col,5*(1-p));
    oval(c,0,0,d*.97,h*.97,null,'#e8ffff',1.4);
    for(let j=0;j<8;j++){
      const a=j*tau/8+.27*i;
      arc(c,0,0,d*1.05,h*1.05,a,a+.35,col,1.6);
    }
  }
  for(let i=0;i<(broken?24:12);i++){
    const a=i*2.4,d=r*(.22+out(t)*(.46+.82*wrap(i*.57))),l=r*(.032+.06*wrap(i*.36));
    c.save();c.translate(d*cos(a),d*sin(a)*.78+(broken?r*t*t:0));c.rotate(a+t*5);
    if(broken)poly(c,[-l,0,l*.23,-l*.31,l,l*.08,l*.08,l*.37],i%2?gold:'#65dfff','#fff9d4',1);
    else star(c,0,0,l*.82,l*.2,'#d5ffff');
    c.restore();
  }
  c.restore();
}
function sweep(c,e,t,r,lights){
  const spin=e.type==='回旋',lift=e.type==='挑空',back=e.type==='反斩',heavy=spin||lift;
  const col=heavy?gold:ice;
  c.scale(e.value||e.direction,back?-1:1);
  c.rotate(spin?-.14:lift?-.65-t*.83:.43-t*.52);
  c.scale(r,r);
  if(spin){
    for(let i=0;i<3;i++){
      const a=t*3.8+i*2.1;
      arc(c,0,0,1.23,.34,a,a+1.85,'#ffaf4966',.087);
      arc(c,0,0,1.24,.34,a+.25,a+1.85,col,.036);
      arc(c,0,0,1.25,.35,a+.58,a+1.85,'#fffef1',.014);
      star(c,1.24*cos(a+1.85),.34*sin(a+1.85),.055,.085,'#fff8cf');
    }
    return;
  }
  c.scale(1/250,1/250);
  c.drawImage(heavy?lights.goldBlade:lights.iceBlade,-140,-148);
}
// Bake each tapered blade and its two fading wakes once, in local coordinates.
function bladeTexture(col){
  const c=surface(480,320,true);
  c.translate(140,148);c.scale(250,250);
  const tail=c.createLinearGradient(-.4,0,1,0);
  tail.addColorStop(0,col+'00');tail.addColorStop(.65,col+'88');tail.addColorStop(1,col);
  for(let i=2;i>=0;i--){
    c.save();c.rotate(.1*i);c.scale(1-i*.064,1-i*.028);c.globalAlpha*=i?.24:1;
    c.beginPath();c.moveTo(-.46,-.26);
    c.bezierCurveTo(.41,-.71,1.86,-.12,.43,.52);
    c.bezierCurveTo(1.43,-.05,.51,-.49,-.46,-.26);
    c.fillStyle=tail;c.fill();
    if(!i){
      c.beginPath();c.moveTo(-.27,-.33);c.bezierCurveTo(.56,-.62,1.76,-.09,.44,.514);
      c.lineWidth=.016;c.strokeStyle='#fffefa';c.stroke();
      c.beginPath();c.moveTo(.32,.55);c.bezierCurveTo(1.82,.02,.82,-.42,.14,-.47);
      c.lineWidth=.006;c.strokeStyle=col;c.stroke();
    }
    c.restore();
  }
  return c.canvas;
}
function finisher(c,t,r,w,face,lights){
  c.save();c.scale(face,1);c.rotate(-.23);
  const reach=w*1.2,thick=r*(.02+.25*(1-t)**3);
  lights.slash(c,-reach,-thick,reach*2,thick*2);
  poly(c,[-reach,0,0,-thick*.4,reach,0,0,thick*.4],'#ffffec');
  for(let i=0;i<5;i++){
    const dy=(i-2.1)*r*(.05+.08*t);
    poly(c,[-reach,dy*1.6,0,dy-1,reach,dy*.6,0,dy+1.5],i%2?gold:'#ffefaaad');
  }
  for(let i=0;i<34;i++){
    const x=(wrap(i*.613)-.5)*reach*1.65,y=r*(.04+.75*out(t))*sin(i*6.72);
    const l=r*(.02+.052*wrap(i*.41))*(1-t);
    star(c,x,y,l,l*1.65,i%2?gold:'#fffef2');
  }
  c.restore();
}
function attackFx(c,e,age,{sx,sy,size:r,ux,uy,w,lights}){
  const kind=e.type,x=sx(e.x),y=sy(e.y);
  if(damageKinds.has(kind)){
    c.save();c.translate(x,y-r*.51);impact(c,e,age,r);c.restore();return;
  }
  const time=kind==='终式'?29:kind==='极限闪避'||kind==='破甲'?35:kind==='击破'?32:16;
  if(age>=time)return;
  const t=age/time;
  c.save();c.translate(x,y-r*.51);c.globalAlpha=1-t;
  if(kind==='破甲'||kind==='极限闪避'){
    resonance(c,t,r,kind==='破甲');
  }else if(kind==='击破'){
    for(let i=0;i<14;i++){
      const d=r*(.11+t*1.18),a=2.392*i,l=r*.044*(1-t);
      star(c,d*cos(a),d*sin(a)+r*t*t,l,l*1.9,i%2?gold:ice);
    }
  }else if(kind==='挥斩'||kind==='反斩'||kind==='回旋'||kind==='挑空'||kind==='blade'){
    sweep(c,e,t,r,lights);
  }else if(kind==='灼浪'){
    c.scale(e.value,1);
    const reach=460*ux;
    for(let i=0;i<3;i++){
      c.save();c.translate(0,r*(.12-i*.1));c.rotate(-.07+i*.047);
      const h=r*(.26-i*.074)*(1-t*.65);
      poly(c,[0,0,reach*.52,-h*.46,reach,-h,reach*.86,-h*.19,reach,h*.45,reach*.34,h*.25],['#ff60299c',gold,'#fffbd3'][i]);
      c.restore();
    }
    for(let i=0;i<9;i++)star(c,reach*wrap(i*.37+t*.63),r*.26*sin(i*5),r*.05,2,gold);
  }else if(kind==='bolt'||kind==='storm'){
    if(kind==='storm')c.rotate(1.52);
    else c.scale(e.direction,1);
    const p=[-r*1.6,0,-r*.57,-6,-r*.63,6,0,0];
    poly(c,p,null,kind==='storm'?'#c09cff':'#70faff',7);
    poly(c,p,null,'#f6ffff',2);
  }else if(kind==='终式'){
    finisher(c,t,r,w,e.value,lights);
  }else if(kind==='砸落'||kind==='光束'){
    c.translate(0,r*.51);
    const reach=e.value*ux;
    if(kind==='光束'){
      const height=r*(.05+.29*(1-t)**2);
      lights.beam(c,-reach,-height,2*reach,height*2);
      poly(c,[-reach,0,0,-height*.23,reach,0,0,height*.23],'#fffddd');
      for(const sign of [-1,1])poly(c,[-reach,sign*height*.64,reach,sign*height*.64],null,'#ffb882',1.6);
    }else{
      const rx=reach*(.32+.72*out(t)),ry=e.value*uy*.48*(.32+.72*out(t));
      oval(c,0,0,rx,ry,'#ff683329','#ff9554',4*(1-t));
      oval(c,0,0,rx*.9,ry*.9,null,'#ffeeb1',1.7);
      glow(c,0,0,r*.65,'#ff6d2dba');
      for(let i=-3;i<=3;i++){
        const dx=reach*i*.22,l=r*(.72-.14*Math.abs(i))*(1-t);
        poly(c,[dx-9,0,dx*1.23,-l,dx+10,0],red);
        poly(c,[dx-4,0,dx*1.17,-l*.74,dx+4,0],'#fff2bb');
      }
    }
  }
  c.restore();
}
function popScale(age,reduced){
  if(reduced||age>=11)return 1;
  return age<4?.7+.145*age:1+.28*(1-out((age-4)/7));
}
// Give the latest hit the nearest slot. Older numbers float up around it.
// Reserve space for the boss meter and the resonance / dodge banner first.
function labels(c,events,now,{sx,sy,size:r,w,h,reduced,lights},boss,combo){
  const used=[];
  if(boss)used.push({x:w/2,y:0,rx:Math.min(w*.39,280),ry:h*.03+(h<300?37:52)});
  if(combo>=2)used.push({x:w*.09,y:h*(w<h?.155:.094),rx:Math.max(w*.09,53),ry:clamp(w*.022,18,38)});
  for(let i=events.length-1;i>=0;i--){
    const e=events[i];
    const age=now-e.tick,breaks=e.type==='破甲';
    if(age>=40||(!breaks&&e.type!=='极限闪避'))continue;
    const p=age/40,pop=popScale(age,reduced);
    const n=clamp(r*.147,15,30),col=breaks?gold:ice;
    const y=h*((w<h||h<300 ? .32 : .242)-(reduced?0:out(p)*.028));
    used.push({x:w/2,y,rx:n*3.3,ry:n*1.08});
    c.save();c.globalAlpha=clamp((1-p)*4);
    c.translate(w*.5,y);c.scale(pop,pop);
    lights.ribbon(c,-n*5,-n,n*10,1.7*n);
    for(const sign of [-1,1]){
      star(c,sign*n*2.7,-n*.2,n*.25,n*.41,col);
      poly(c,[sign*n*3.05,-n*.2,sign*n*4.6,-n*.2],null,col,1);
    }
    text(c,breaks?'沉钟共振':e.type,0,n*.18,n,col);
    c.restore();
    break;
  }
  for(let i=events.length-1;i>=0;i--){
    const e=events[i],age=now-e.tick,kind=e.type;
    if(age>=40||!damageKinds.has(kind))continue;
    const p=age/40,drift=reduced?0:out(p),pop=popScale(age,reduced);
    const heavy=e.tier===3,crit=e.tier===2&&kind!=='受击';
    const col=colors[kind]||((heavy||crit)?gold:'#f6fbff');
    const n=clamp(r*.128,13,24)*(heavy?1.33:crit?1.16:1);
    const prefix=kind==='受击'?'−':kind==='回复'?'+':kind==='普攻'?'':kind==='终式伤害'?'终式 ':kind+' ';
    const rx=n*(.38*String(e.value).length+(prefix.length>1 ? 1.52 : prefix ? .59 : .22)),ry=n*.68+1;
    const anchor=sx(e.x)+(e.slot%3-1)*r*.11,top=sy(e.y)-r*(1.09+.46*drift);
    let x,y;
    for(const shift of [0,1,-1,2,-2]){
      x=clamp(anchor+shift*(rx*2+4),rx,w-rx);y=top;
      // Every conflict moves the candidate strictly above the previous box.
      let hit;
      while((hit=used.find(b=>Math.abs(b.x-x)<b.rx+rx&&Math.abs(b.y-y)<b.ry+ry)))
        y=hit.y-hit.ry-ry-1;
      if(y>=ry)break;
    }
    if(y<ry)continue;
    used.push({x,y,rx,ry});
    c.save();c.globalAlpha=clamp((1-p)*4);
    c.translate(x,y);c.scale(pop,pop);
    if(heavy||crit)c.transform(1,0,-.115,1,0,0);
    text(c,prefix+e.value,0,n*.35,n,col);
    c.restore();
  }
}
// Envelope time is the presentation clock (including hit-stop), never s.elapsed.
// Coalescing simultaneous targets prevents a crowd from multiplying camera travel.
function camera(c,events,now,w,h){
  let trauma=0;
  for(const e of events){
    const age=now-e.tick;
    if(age>=20)continue;
    let peak=0;
    if(e.type==='破甲'||e.type==='终式')peak=.98;
    else if(e.type==='受击')peak=.87;
    else if(e.type==='战技'||e.type==='上挑'||(e.type==='砸落'&&e.value>162))peak=.61;
    else if(damageKinds.has(e.type)&&e.type!=='回复')peak=e.tier>1 ? .46 : .32;
    trauma=Math.max(trauma,peak-age*.05);
  }
  if(!trauma)return;
  const k=trauma*trauma,d=k*Math.min(w,h)*.013,zoom=1+k*.036;
  const x=d*(.72*sin(now*1.48)+.28*sin(now*2.37)),y=d*.72*cos(now*1.85);
  c.translate(w*.5+x,h*.5+y);c.scale(zoom,zoom);c.translate(-w*.5,-h*.5);
}
// Bake the three edge colors and the soft profiles for the curtain and strikes
// into one small sheet. Only their size, placement and opacity change in battle.
function lightSheet(){
  const g=surface(384,288,true);
  const tile=(x,y,w,h)=>(c,dx,dy,dw,dh)=>c.drawImage(g.canvas,x,y,w,h,dx,dy,dw,dh);
  function edge(x,shade){
    const gradient=g.createRadialGradient(x+64,64,36,x+64,64,88);
    gradient.addColorStop(0,shade+'00');gradient.addColorStop(.48,shade+'43');gradient.addColorStop(1,shade);
    g.fillStyle=gradient;g.fillRect(x,0,128,128);
    // Leave a texel of padding so bilinear sampling cannot pick up the next tint.
    return tile(x+1,1,126,126);
  }
  function band(y,color,center=.59){
    const gradient=g.createLinearGradient(32,0,384,0);
    gradient.addColorStop(0,color.slice(0,7)+'00');gradient.addColorStop(center,color);gradient.addColorStop(1,color.slice(0,7)+'00');
    g.fillStyle=gradient;g.fillRect(32,y,352,16);
    return tile(32,y+2,352,12);
  }
  function streak(x,colors){
    g.fillStyle=grad(g,160,128,colors);g.fillRect(x,160,16,128);
    return tile(x+2,160,12,128);
  }
  const beam=g.createLinearGradient(32,0,384,0);
  beam.addColorStop(0,'#bcfbff90');beam.addColorStop(1,'#7affff00');
  poly(g,[32,212,384,178,384,252,32,218],beam);
  return {
    heat:edge(0,'#ed3619'),hurt:edge(128,'#ff1a39'),dodge:edge(256,'#39deff'),
    tide:band(128,'#99fff982'),sun:band(144,'#ffd68076'),ribbon:band(160,'#041126d9',.5),
    slash:streak(0,['#ff9b2000','#ffb027bc','#fffcce','#ffc838b3','#ffb82b00']),
    beam:streak(16,['#fb554400','#ef3526cc','#ffb678','#fe5234b0','#fc4d2d00']),
    beacon:tile(32,177,352,76),goldBlade:bladeTexture(gold),iceBlade:bladeTexture(ice)
  };
}
function vignette(c,w,h,paint,alpha){
  if(alpha<=0)return;
  c.save();c.globalAlpha=alpha;paint(c,0,0,w,h);c.restore();
}
function chargeLight(c,hro,{sx,sy,w,h,size:r,reduced}){
  const o=hro.action;
  if(o?.kind!==3)return;
  const x=sx(hro.x),y=sy(hro.y)-r*.55;
  const amount=reduced?.3:clamp(Math.min(o.age/13,(o.span-o.age)/21));
  wash(c,w,h,'#040619',amount*.76);
  c.save();c.globalAlpha=amount;
  glow(c,x,y,r*1.82,'#26efd880');
  if(!reduced){
    const f=clamp(o.age/o.cues[0]);
    for(let i=0;i<12;i++){
      const a=i*2.4+f,d=r*(1.29-f)*(1+wrap(i*.68));
      star(c,x+d*cos(a),y+d*sin(a),r*.023,r*.066,i%3?gold:ice);
    }
    const length=r*f*1.2;
    c.translate(x,y);c.rotate(-.23*hro.face);star(c,0,0,length,r*.041,'#ffe9a5dd');
  }
  c.restore();
}
export function prepareHarborArt(api,actor,portrait){
  return {...api,fog:fogBank(),mask:armorMask(api.wardens),pose:dashPose(actor,portrait),lights:lightSheet()};
}
export function harborRenderer(canvas,api,actor,portrait) {
  const plate=surface(1,1,true),{fog,mask,pose,lights}=api;
  let room=-1,scene,entry=-Infinity;
  return function draw(s,events,reduced,ending=0,subframe=0){
    const ctx=fitCanvas(canvas,1800);if(!ctx)return;
    const {c,w,h}=ctx,now=s.tick+ending+subframe;
    if(room!==s.room&&room>=0)entry=s.tick;
    const resized=canvas.width!==plate.canvas.width||canvas.height!==plate.canvas.height;
    if(room!==s.room||resized){
      room=s.room;
      if(resized){plate.canvas.width=canvas.width;plate.canvas.height=canvas.height;}
      plate.imageSmoothingQuality='high';
      plate.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      scene=scenery({c:plate,w,h},api,room);
    }
    const margin=w<h?.075:.045;
    const ux=w*(1-2*margin)/960,uy=h*.374/240;
    const sx=x=>w*margin+ux*x,sy=y=>h*.535+uy*y;
    const size=Math.min(h*.326,w*(w<h?.252:.176));
    const view={sx,sy,ux,uy,size,w,h,reduced,lights};
    const hro=s.hero,t=reduced?0:now/60,boss=s.actors.find(a=>a.kind===2);
    const rage=boss&&boss.hp>0&&(s.depth>=21||boss.hp<=boss.max/2);
    c.save();
    if(!reduced)camera(c,events,now,w,h);
    c.drawImage(plate.canvas,0,0,w,h);
    atmosphere(c,w,h,room,scene,api,t,rage,reduced);
    if(rage)vignette(c,w,h,lights.heat,reduced?.3:.46+.12*sin(t*4));
    chargeLight(c,hro,view);
    let hurt=0,dodge=0;
    if(!reduced)for(const e of events){
      const age=now-e.tick;
      if(e.type==='受击')hurt=Math.max(hurt,1-age/21);
      if(e.type==='极限闪避')dodge=Math.max(dodge,1-age/31);
      if(e.type==='终式'&&!hro.action&&age<21)wash(c,w,h,'#040619',.72*(1-age/21));
      if(e.type==='砸落'&&e.value>162)cracks(c,age,sx(e.x),sy(e.y),e.value*ux,e.value*uy*.48);
      if(e.type==='落地')dust(c,age,sx(e.x),sy(e.y),size);
    }
    for(const a of s.actors)if(a.attack)zone(c,a.attack,view);
    for(const a of s.mines)if(a.attack)zone(c,a.attack,view);
    if(!reduced)for(const e of events)if(e.type==='残影'&&now-e.tick<12){
      echo(c,e,now-e.tick,sx(e.x),sy(e.y),size,pose,ux,uy);
    }
    const bodies=[hro,...s.actors.filter(a=>a.hp||a.dying)].sort((a,b)=>a.y-b.y);
    for(const a of bodies){
      const hero=a===hro,warden=a.kind===2;
      const x=sx(a.x),y=sy(a.y),z=size*(.90+a.y/1250)*(hero?1:warden?1.34:a.kind===1?.68:.79);
      oval(c,x,y,z*.4,z*.067,'#0408179e',hero?ice:null,1.6);
      if(hero){
        arc(c,x,y,z*.44,z*.082,.15,1.8,'#befffeae',1.3);
        arc(c,x,y,z*.44,z*.082,3.28,4.94,'#befffeae',1.3);
        drawHero(c,s,actor,portrait,x,y,z,reduced,ending);
        star(c,x,y-z*1.086,5,8,ice);
        continue;
      }
      const lift=a.air?sin(Math.PI*a.air/34)*size*.37:0;
      if(a.broken&&a.hp)weakSpot(c,x,y,z,t);
      c.save();c.translate(x,y-lift);c.scale(z/100,z/100);
      if(!a.hp){c.globalAlpha=clamp((a.dying-ending)/24);if(!reduced)c.rotate((1-a.dying/24)*a.face*-.84);}
      enemy(c,a,t,api.wardens,mask,rage,reduced,ending);
      c.restore();
      if(a.hp&&!warden){
        const wy=y-lift-z*1.12,ww=Math.max(33,z*.64);
        c.fillStyle=ink;c.fillRect(x-ww*.5-1,wy-1,ww+2,6);
        c.fillStyle=red;c.fillRect(x-ww*.5,wy,ww*a.hp/a.max,4);
      }
      if(a.attack)text(c,'!',x,y-lift-z*1.16-(warden?0:7),Math.max(16,z*.19),a.attack.left<=12?gold:red);
    }
    if(!reduced)for(const e of events)attackFx(c,e,now-e.tick,view);
    oval(c,sx(hro.x),sy(hro.y),4.5,2.4,ice);
    c.restore();
    vignette(c,w,h,lights.hurt,hurt*.84);
    vignette(c,w,h,lights.dodge,dodge*.82);
    if(events.length)labels(c,events,now,view,boss,s.combo);
    if(!reduced){
      const pass=s.wait?(16-s.wait+subframe)/36:(now-entry+16)/36;
      if(pass>0&&pass<1)passage(c,w,h,api,pass,s.wait?room===1:room===2);
    }
  };
}
