'use strict';
// Shared by the live arena and the host. One input mask per tick, no wall clock,
// DOM, or random drop rolls. Coordinates describe the floor, height is visual.
const keys = { left:1, right:2, up:4, down:8, attack:16, skill:32, dash:64, burst:128 };
const rooms = ['断桥栈道','雾锁船坞','沉钟台'];
const limit = 100 * 60;
const maxDepth = 24;
const setExtras=['第三段连斩打出远距灼浪','闪避后短暂护身','暴击缩短战技冷却'];
function threats(d){
  return d>=21?'狂暴守港人 · 余震':d>=17?'重甲卫兵 · 余震':
    d>=13?'哨兵倒下后引爆':d>=9?'双翼夹击':d>=5?'守港人携带哨兵':'三个战区';
}
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const distance = (a,b) => Math.hypot(a.x-b.x, (a.y-b.y)*1.27);
const dir = (x,d=1) => Math.sign(x)||d;
const inside = (a,x,y) => a.shape==='line'
  ? Math.abs(x-a.x)<=a.w && Math.abs(y-a.y)<=a.h
  : ((x-a.x)/a.w)**2+((y-a.y)/a.h)**2<=1;
function move(a,dx,dy) {
  a.x=clamp(a.x+dx,57,903);
  a.y=clamp(a.y+dy,0,240);
}
function spawn(s) {
  const d=s.depth-1;
  const hp=(1+.30*d+.027*d*d);
  s.room++;s.wait=0;s.actors=[];s.mines=[];s.streak=0;s.freeze=0;
  Object.assign(s.hero,{x:162,y:121,face:1,inv:24,dash:0,stun:0,action:null});
  s.combo=0;s.since=0;s.last=0;s.buffer={};s.rush=0;
  const add=(kind,x,y,cd)=>{
    const boss=kind===2;
    const max=Math.round([410,308,2240][kind]*hp);
    const armor=boss?Math.round(654*hp):0;
    s.actors.push({kind,id:s.room*10+s.actors.length,x,y,face:-1,
      max,hp:max,armor,guard:armor,broken:0,stun:0,air:0,hurt:0,
      cd,round:0,attack:null,dying:0,travel:0});
  };
  if(s.room===0){add(0,523,91,48);add(0,779,174,96);if(s.depth>=9)add(1,632,29,78);}
  if(s.room===1){add(1,783,54,48);add(0,556,154,48);add(1,682,205,144);}
  if(s.room===2){add(2,709,108,53);if(s.depth>=5)add(1,834,210,123);}
}
function create(build,depth=1) {
  const [atk,def,hp,crit,speed,mult]=build.a;
  const s={
    build,depth,atk,def,crit,speed,mult,
    hero:{max:hp,hp,dashCD:0,skillCD:0,energy:12,shield:0,stride:0,moving:false},
    phase:'play',room:-1,tick:0,elapsed:0,freeze:0,wait:0,roll:0,
    score:{kills:0,perfect:0,breaks:0,hits:0,damage:0,taken:0,best:0,heal:0,gear:0},
    timers:{blade:0,bolt:0,storm:0}, events:[],streak:0
  };
  spawn(s);
  return s;
}
function emit(s,type,a,value=0,tier=0) {
  s.events.push({type,x:a.x,y:a.y,value,tier,tick:s.tick});
}
function gain(h,n) { h.energy=Math.min(100,h.energy+n); }
function damage(s,a,n,type,weight=1) {
  if(a.hp<=0||n<=0)return;
  const h=s.hero,b=s.build,stat=s.score;
  const crit=type!=='反伤' && (s.roll++*37+43)%100<s.crit;
  const bonus=(a.broken?1.65:1)*(a.air?1.24:1)*(s.rush?1.4:1);
  const points=Math.max(1,Math.round(n*bonus*(crit?s.mult/100:1)*80/(84+s.depth*2)));
  const dealt=Math.min(a.hp,points);
  a.hp-=dealt;a.hurt=9;
  stat.damage+=dealt;stat.hits++;
  if(weight===0)stat.gear+=dealt;
  stat.best=Math.max(stat.best,++s.combo);s.since=100;
  gain(h,weight?6:2);
  if(crit&&b.set[2]>=4)h.skillCD=Math.max(0,h.skillCD-18);
  if(a.hp&&a.armor&&!a.broken){
    a.guard=Math.max(0,a.guard-Math.round(points*(weight>1?1.7:1)));
    if(!a.guard){
      a.broken=170;a.attack=null;stat.breaks++;gain(h,18);
      emit(s,'破甲',a,0,3);s.freeze=6;
    }
  }
  if(weight&&a.kind!==2&&a.hp){
    // A launch interrupts a tell. Light attacks alone cannot stun-lock an elite.
    if(weight>1&&(a.kind!==0||s.depth<17||!a.attack)){
      a.air=33;a.attack=null;a.cd=Math.max(26,a.cd);a.stun=24;
    }else if(!a.attack)a.stun=8;
    move(a,h.face*(weight>1?25:7),0);
  }
  emit(s,type,a,dealt,weight>1?3:crit?2:1);
  if(weight>1||crit)s.freeze=Math.max(s.freeze,weight>1?4:2);
  if(!a.hp){
    a.attack=null;a.dying=24;stat.kills++;emit(s,'击破',a,0,2);
    if(a.kind===1&&s.depth>=13)mine(s,a.x,a.y,52);
  }
}
function nearest(s) {
  const h=s.hero;
  let foe,near=Infinity;
  for(const a of s.actors)if(a.hp&&distance(h,a)<near){foe=a;near=distance(h,a);}
  return foe;
}
function strike(s,o) {
  const h=s.hero,b=s.build;
  const ult=o.kind===3,skill=o.kind===2;
  const finisher=o.part===3&&!skill&&!ult;
  const wave=finisher&&b.set[0]>=4;
  const range=ult?1400:skill?289:wave?460:finisher?214:179;
  const width=ult?300:skill?93:66;
  const targets=s.actors.filter(a=>a.hp&&Math.abs(h.y-a.y)<=width&&
    (ult||skill?Math.abs(a.x-h.x)<=range:(a.x-h.x)*h.face>=-53&&(a.x-h.x)*h.face<=range));
  if(wave)emit(s,'灼浪',h,h.face);
  const ratio=ult?5.5:skill?1.68:finisher?2.05:o.part===2?1.18:1;
  emit(s,ult?'终式':skill?'回旋':finisher?'挑空':o.part===2?'反斩':'挥斩',h,h.face);
  for(const a of targets)damage(s,a,s.atk*ratio,ult?'终式伤害':skill?'战技':finisher?'上挑':'普攻',ult||finisher||skill&&o.hits===2?2:1);
  if(!targets.length||ult)return;
  // Equipment fires on connected attacks only. It never clears a room while AFK.
  const procs=[['blade',156,'潮锋'],['bolt',108,'迅弩'],['storm',216,'雷冠']];
  for(const [key,cd,name] of procs){
    if(!b[key]||s.timers[key]>s.elapsed)continue;
    const target=nearest(s);
    if(!target)break;
    s.timers[key]=s.elapsed+cd;
    const group=key==='bolt'?[target]:s.actors.filter(a=>a.hp&&(key==='storm'||distance(target,a)<225));
    for(const a of group){
      emit(s,key,a);
      damage(s,a,b[key]*(key==='storm'?2.7:1.8),name,0);
    }
  }
}
function begin(s,kind) {
  const h=s.hero;
  const enemy=nearest(s);
  if(enemy)h.face=dir(enemy.x-h.x,h.face);
  const part=kind===1?s.streak%3+1:0;
  s.streak=part;
  const span=kind===3?62:kind===2?39:Math.max(11,Math.round((part===3?31:24)*100/s.speed));
  if(kind===2)h.skillCD=228;
  if(kind===3){h.energy=0;h.inv=span+8;emit(s,'蓄势',h);}
  h.action={kind,span,age:0,part,hits:0,
    cues:kind===3?[35]:kind===2?[10,23]:[Math.round(span*.43)]};
}
function heroTick(s,mask) {
  const h=s.hero;
  const dx=!!(mask&2)-!!(mask&1),dy=!!(mask&8)-!!(mask&4);
  const axis=Math.hypot(dx,dy)||1;
  for(const name of ['attack','dash','skill','burst']){
    if((mask&keys[name])&&!(s.last&keys[name]))s.buffer[name]=s.elapsed+10;
  }
  const ready=k=>s.buffer[k]>=s.elapsed;
  for(const k of ['skillCD','dashCD','inv','stun','shield'])if(h[k])h[k]--;
  h.moving=false;
  if(h.stun)return;
  if(ready('dash')&&!h.dashCD&&h.action?.kind!==3){
    delete s.buffer.dash;
    h.dx=dx||dy?dx/axis:h.face;h.dy=dy/axis;
    h.face=dir(h.dx,h.face);h.action=null;h.dash=13;h.dashCD=64;h.inv=21;
    h.flash=false;
    if(s.build.set[1]>=4)h.shield=91;
    emit(s,'闪身',h);
  }
  if(h.dash){move(h,h.dx*15,h.dy*9);h.dash--;return;}
  const cancel=!h.action||h.action.kind===1&&h.action.hits;
  if(cancel&&ready('burst')&&h.energy>=100){
    delete s.buffer.burst;begin(s,3);
  }else if(cancel&&ready('skill')&&!h.skillCD){
    delete s.buffer.skill;begin(s,2);
  }else if(!h.action&&(mask&16||ready('attack'))){
    delete s.buffer.attack;begin(s,1);
  }
  const o=h.action;
  if(o){
    o.age++;
    const target=nearest(s);
    if(o.age<=o.cues[0]&&o.kind!==3&&target){
      const dist=(target.x-h.x)*h.face;
      const speed=o.kind===2?10:4.7;
      if(dist>98&&dist<330)move(h,h.face*speed,0);
    }
    if(o.age===o.cues[o.hits]){o.hits++;strike(s,o);}
    if(o.age>=o.span)h.action=null;
  }
  if((dx||dy)&&(!o||o.kind!==3)){
    const f=o?.kind===1 ? .62 : o?.kind===2 ? .42 : 1;
    if(!o)h.face=dir(dx,h.face);
    move(h,dx/axis*5.7*f,dy/axis*4.45*f);h.moving=true;h.stride+=.23*f;
  }
}
function telegraph(s,a) {
  const h=s.hero,boss=a.kind===2,rage=boss&&(s.depth>=21||a.hp<=a.max*.5);
  const n=a.round++%(rage?4:3);
  const shape=a.kind===1?'line':!boss?'slash':n===0?'crush':n===1?'line':n===2?'slam':'crush';
  const span=({slash:44,line:59,crush:59,slam:71})[shape]-(rage?10:0)-Math.min(9,s.depth-1);
  a.face=dir(h.x-a.x,a.face);
  const box=shape==='line'?[480,h.y,480,boss?55:34]:
    shape==='crush'?[h.x,h.y,163,81]:
    shape==='slam'?[a.x,a.y,311,139]:[a.x+a.face*75,a.y,124,64];
  const [x,y,w,d]=box;
  a.attack={shape,x,y,w,h:d,span,left:span};
  if(boss){
    emit(s,'预警',a);
    if(s.depth>=17&&shape==='crush')mine(s,h.x,h.y,span+30);
  }
}
function mine(s,x,y,span) {
  s.mines.push({kind:3,x,y,attack:{shape:'crush',x,y,w:162,h:85,span,left:span}});
}
function enemyTick(s,a) {
  if(!a.hp&&a.kind!==3){if(a.dying)a.dying--;return;}
  for(const k of ['hurt','stun','air'])if(a[k])a[k]--;
  if(a.broken){
    if(!--a.broken){a.guard=a.armor;a.cd=14;}
    return;
  }
  if(a.stun)return;
  const h=s.hero,stat=s.score,boss=a.kind===2;
  if(a.attack){
    const zone=a.attack;
    if(h.dash&&!h.flash&&zone.left<=12&&(inside(zone,h.x,h.y)||inside(zone,h.x-h.dx*15,h.y-h.dy*9))){
      h.flash=true;s.rush=110;stat.perfect++;gain(h,24);
      h.skillCD=0;h.dashCD=24;emit(s,'极限闪避',h,0,2);
    }
    if(--zone.left>0)return;
    a.attack=null;a.cd=boss?53:a.kind===1?101:70;
    a.swing=16;
    emit(s,zone.shape==='line'?'光束':'砸落',zone,zone.w,2);
    if(h.inv||!inside(zone,h.x,h.y))return;
    const b=s.build;
    const raw=[37,34,78,53][a.kind]*(1+.168*(s.depth-1));
    const hurt=Math.max(1,Math.round(raw*36/(36+s.def)*(b.set[1]>=4?.8:1)*(h.shield ? .52 : 1)));
    stat.taken+=Math.min(hurt,h.hp);h.hp=Math.max(0,h.hp-hurt);
    h.inv=34;h.stun=11;h.action=null;s.combo=0;s.streak=0;
    move(h,dir(h.x-a.x)*28,0);
    emit(s,'受击',h,hurt,2);s.freeze=Math.max(3,s.freeze);
    if(h.hp&&b.thorn&&a.kind!==3)damage(s,a,b.thorn*3,'反伤',0);
    return;
  }
  if(a.swing)a.swing--;
  const dist=h.x-a.x,dy=h.y-a.y;
  a.face=dir(dist,a.face);
  if(a.cd>0)a.cd--;
  const close=Math.abs(dist)<(boss?194:142)&&Math.abs(dy)<53;
  if(!a.cd&&(close||a.kind===1||boss)){telegraph(s,a);return;}
  if(!close&&a.kind!==1){
    const speed=boss?2.12:2.53;
    const d=Math.hypot(dist,dy)||1;
    move(a,Math.abs(dist)>95?dist/d*speed:0,dy/d*speed);a.travel+=.14;
  }
}
function finish(s,win) {s.phase=win?'won':'lost';s.hero.action=null;s.hero.moving=false;}
function step(s,mask=0) {
  if(s.phase!=='play')return;
  s.events.length=0;
  if(++s.tick>=limit){finish(s,false);return;}
  if(s.wait){
    for(const a of s.actors)if(a.dying)a.dying--;
    if(!--s.wait)spawn(s);
    return;
  }
  if(s.freeze){
    // Keep short taps made during impact, even if released before the next animation frame.
    for(const k of ['attack','skill','dash','burst'])if((mask&keys[k])&&!(s.last&keys[k]))s.buffer[k]=s.elapsed+10;
    s.last=mask;s.freeze--;return;
  }
  s.elapsed++;
  if(s.rush)s.rush--;
  if(s.since&&!--s.since){s.combo=0;s.streak=0;}
  heroTick(s,mask);s.last=mask;
  for(const a of s.actors)enemyTick(s,a);
  if(s.mines.length){
    for(const a of s.mines)enemyTick(s,a);
    s.mines=s.mines.filter(a=>a.attack);
  }
  if(!s.hero.hp){finish(s,false);return;}
  if(s.build.heal&&!(s.elapsed%180)){
    const add=Math.min(s.hero.max-s.hero.hp,s.build.heal);
    s.hero.hp+=add;s.score.heal+=add;
    if(add)emit(s,'回复',s.hero,add);
  }
  if(!s.actors.some(a=>a.hp)){
    if(s.room===2)finish(s,true);
    else{s.wait=58;s.hero.action=null;s.hero.moving=false;s.mines=[];}
  }
}
function replay(build,depth,tape) {
  if(!Array.isArray(tape)||!tape.length||tape.length>limit*2||tape.length%2)return null;
  let last=-1;
  for(let i=0;i<tape.length;i+=2){
    const tick=tape[i],mask=tape[i+1];
    if(!Number.isInteger(tick)||tick<=last||tick>=limit||!Number.isInteger(mask)||mask<0||mask>255)return null;
    last=tick;
  }
  const s=create(build,depth);
  let mask=0,p=0;
  while(s.phase==='play'){
    if(tape[p]===s.tick){mask=tape[p+1];p+=2;}
    step(s,mask);
  }
  return p===tape.length?s:null;
}
module.exports={keys,rooms,maxDepth,limit,threats,setExtras,inside,create,step,replay};
