'use strict';
// Simulation shared by the WebView, the desktop host and the offline preview.
// No wall clock, DOM, random loot or client-supplied balances in settlement.
const zones=[
  {name:'风铃岬',boss:'锚爪将',weak:0,drop:1,foes:'cfc'},
  {name:'落霞浦',boss:'赤羽使',weak:1,drop:3,foes:'fcff'},
  {name:'白帆汀',boss:'砾甲王',weak:2,drop:4,foes:'cacc'},
  {name:'星灯峡',boss:'雾巡使',weak:3,drop:5,foes:'acffa'},
  {name:'沉月台',boss:'吞月鲸',weak:0,drop:-1,foes:'afcacf'}
];
const types=['火','水','雷','风'],colors=['#ff9260','#68d5ff','#cc9cff','#8df6ae'];
const gems=['#70edb8','#69cbff','#d3a3ff','#ffd572'];
// Base attack follows maximum HP, including the guard's position and armour.
// Keep it separate from the permanent attack earned on defeat.
const monsterPower=(life,boss)=>Math.max(1,Math.round(life*(boss?54/960:29/142)));
const incoming=(g,power)=>power>0?Math.max(4,Math.round(power*45/(45+g.guard)*(g.ward?.80:1))):0;
function scale(z,cycle) {
  const wave=cycle-1;
  const band=(wave-1)*5+z+1;
  const step=225**Math.max(0,z-1);
  const boss=Math.round(wave?960*225**4*1.11**band:960*225**z);
  const mob=Math.round(wave?boss*.012:z?2450*step:142);
  const attack=Math.round(wave?205031250*1.064**band:z?18*step:2);
  return {boss,mob,damage:monsterPower(mob,false),bossDamage:monsterPower(boss,true),
    attack,life:Math.round(boss/80)};
}
const attributes=['攻击','生命','秒回','移速'],signs=['剑','心','泉','翼'];
const mods=[
  ['锋芒','伤害',9],['轻羽','攻速',7],['凝神','暴击率',5],['锋域','射程',7],
  ['穿心','暴击伤害',19],['逐浪','克制增伤',18],['猎王','对首领增伤',18],
  ['鲸饮','伤害吸血',2],['追猎','残血增伤',23],['双响','追加一次伤害概率',8],
  ['潮涌','回潮额外伤害',35],['破晓','满血目标增伤',47]
];
const hash=x=>{x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0;};
const roll=(p,m)=>{p.seed=(Math.imul(1664525,p.seed)+1013904223)>>>0;return hash(p.seed)%m;};
function addMod(p,w){
  const q=w.q, used=w.mods.map(m=>m[0]);
  const pool=mods.map((_,k)=>k).filter(k=>!used.includes(k)&&k<Math.min(12,5+q*3)&&
    (!q||w.mods.length!==q||k>=q*3));
  if(!pool.length)for(let k=mods.length-1;k>=0;k--)if(!used.includes(k)){pool.push(k);break;}
  const k=pool[roll(p,pool.length)];
  w.mods.push([k,80+roll(p,41)]);
}
function weapon(p,k,element,q,plus=0){
  const w={id:++p.serial,k,element,q,plus,mods:[]};
  while(w.mods.length<=q)addMod(p,w);
  p.bag.push(w);
  return w;
}
const strength=(w,m)=>Math.round(mods[m[0]][2]*(1+.34*w.q+.08*Math.floor(w.plus/4))*m[1]/100);
const mod=(w,n)=>{const m=w.mods.find(pair=>pair[0]===n);return m?strength(w,m):0;};
const find=(p,id)=>p.bag.find(w=>w.id===id);
const maxBag=72;
const arms=[
  {name:'听澜',power:1.12,reach:55,gap:45,info:'弧斩近身目标',evo:'第三斩追加海浪'},
  {name:'穿云',power:1.14,reach:105,gap:74,info:'飞剑沿直线贯穿',evo:'折返时再次命中'},
  {name:'碎礁',power:1.67,reach:53,gap:89,info:'重锤砸向敌群',evo:'打断蓄力，首领减速'},
  {name:'流萤',power:.54,reach:122,gap:33,info:'优先追击残血目标',evo:'低于三成生命时双倍伤害'},
  {name:'照海',power:1.06,reach:80,gap:80,info:'落雷跳至第二个目标',evo:'雷电每次击中恢复生命'},
  {name:'回雪',power:.85,reach:68,gap:51,info:'向身周所有方向旋斩',evo:'旋斩命中加快回潮'}
];
const width=740,depth=94,limit=60*180,maxCycle=12;
// All weapons share a contact tick even if the pose or projectile takes
// a different path. A returning blade has a second, independent hit.
const contact=8,returnTime=10,evadeCode=32,evadeCooldown=120;
const rush=[2.1,4.1,5.9,6.6,6.5,5.6,4.7,3.4,2.3,1.6,1.1,.6];
const parryWindow=10;
const finishers=['双钳合围','赤羽三连','破礁冲锋','雾隙射线','吞月潮环'];
const finisherMode=[0,2,1,2,0];
function compact(n){
  const num=Math.round(n);
  if(num<10000)return String(num);
  for(const [d,u] of [[1e12,'万亿'],[1e8,'亿'],[1e4,'万']])if(num>=d)return Number((num/d).toFixed(num>=d*100?1:2))+u;
}
function gainText(attr,gain){
  const value=attr===2?gain*.25:gain;
  return (value<10000?String(value):compact(value))+(attr===3?'%':'');
}
const whole=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const dist=(x,y,u,v)=>Math.hypot(x-u,(y-v)*1.34);
const size=z=>zones[z].foes.length+4; // three harvestable shells plus a guardian
const winBit=z=>1<<(size(z)-1);
const cleared=(p,z)=>!!(p.marks[z]&winBit(z));
const open=(p,z)=>z===0||((z===1||z===2)&&cleared(p,0))||
  (z===3&&cleared(p,1)&&cleared(p,2))||(z===4&&cleared(p,3));
const slots=p=>p.cycle>1?6:1+zones.reduce((n,_,i)=>n+Number(cleared(p,i)),0);
function next(p){
  return zones.findIndex((_,i)=>open(p,i)&&!cleared(p,i));
}
function fresh(seed=314159){
  const p={area:0,cycle:1,marks:[0,0,0,0,0],boost:[0,0,0,0],kit:[],bag:[],seed,serial:0,
    clock:0,saved:0,anchor:null,until:zones.map((_,z)=>Array(size(z)).fill(0))};
  p.kit.push(weapon(p,0,0,0).id);
  return p;
}
const keys=Object.keys(fresh());
function valid(p) {
  const list=(a,n,test)=>Array.isArray(a)&&a.length===n&&Array.from(a).every(test);
  const good=w=>w&&Object.keys(w).length===6&&whole(w.id,1,p.serial)&&whole(w.k,0,5)&&whole(w.element,0,3)&&
    whole(w.q,0,3)&&Number.isSafeInteger(w.plus)&&w.plus>=0&&list(w.mods,w.q+1,m=>list(m,2,(x,i)=>i?whole(x,80,120):whole(x,0,11)))&&
    new Set(w.mods.map(m=>m[0])).size===w.mods.length;
  return p&&Object.keys(p).every(k=>keys.includes(k))&&whole(p.area,0,4)&&
    whole(p.cycle,1,maxCycle)&&list(p.boost,4,v=>whole(v,0,Number.MAX_SAFE_INTEGER))&&
    whole(p.seed,0,0xffffffff)&&whole(p.serial,1,1e9)&&whole(p.clock,0,1e12)&&whole(p.saved,0,1e15)&&
    (p.anchor===null||list(p.anchor,3,(v,i)=>Number.isFinite(v)&&v>=0&&v<=[width,depth,1][i]))&&
    list(p.until,5,(a,z)=>list(a,size(z),n=>whole(n,0,p.clock+7200)))&&
    list(p.marks,5,(m,i)=>whole(m,0,(1<<size(i))-1))&&open(p,p.area)&&p.marks.every((m,i)=>!m||open(p,i))&&
    Array.isArray(p.bag)&&p.bag.length<=maxBag&&p.bag.every(good)&&new Set(p.bag.map(w=>w.id)).size===p.bag.length&&
    list(p.kit,slots(p),id=>!!find(p,id))&&new Set(p.kit).size===p.kit.length;
}
const eligible=(p,w)=>p.bag.filter(i=>!p.kit.includes(i.id)&&i.id!==w.id&&i.plus===w.plus);
const spareOrder=(a,b)=>a.q-b.q||a.plus-b.plus||a.id-b.id;
function forged(p,forge){
  const {target,consumed,success}=forge;
  const w=find(p,target.id);
  p.bag=p.bag.filter(i=>!consumed.includes(i.id)&&(success||i!==w));
  if(success)w.plus++;
  else {
    const pos=p.kit.indexOf(w.id);
    if(pos!==-1){
      const spare=p.bag.filter(i=>!p.kit.includes(i.id)).sort((a,b)=>spareOrder(b,a))[0];
      // An unarmed account must still be able to farm. Only replace a missing
      // slot with a new basic blade if no owned reserve weapon can fill it.
      p.kit[pos]=(spare||weapon(p,0,0,0)).id;
    }
  }
}
function gear(b,p){
  const [attack,armor,life,crit,speed,bonus]=b.a;
  return {atk:Math.round(15+attack*.68+p.boost[0]*Math.max(1,attack/55)),guard:armor,life:Math.min(Number.MAX_SAFE_INTEGER,Math.round(110+life*.91)+p.boost[1]),
    crit:Math.min(80,crit),speed:clamp(speed/100,.7,2.5),bonus:Math.min(bonus,360)/100,
    regen:2+Math.floor(b.heal/4)+p.boost[2]*.25,pace:1+Math.min(.85,p.boost[3]/100),
    ward:b.set[1]>=4,flame:b.set[0]>=4,thorn:b.thorn,storm:b.storm};
}
function damage(g,w){return Math.round(g.atk*arms[w.k].power*(1+w.plus*.21+w.q*.36)*(1+mod(w,0)/100));}
const cooldown=(g,w)=>Math.max(17,Math.round(arms[w.k].gap/g.speed/(1+mod(w,1)/100)));
const reach=w=>Math.round(arms[w.k].reach*(1+mod(w,3)/100));
const copy=p=>({...p,boost:p.boost.slice(),kit:p.kit.slice(),marks:p.marks.slice(),until:p.until.map(a=>a.slice()),
  bag:p.bag.map(w=>({...w,mods:w.mods.map(m=>m.slice())}))});
function create(build,profile,live=true,at=0){
  const p=profile?copy(profile):fresh();
  if(p.saved>0)p.clock+=clamp(Math.floor((at-p.saved)*.06),0,7200);
  const z=p.area,zone=zones[z],stats=gear(build,p);
  const s={p,build,stats,tick:0,end:'',dust:0,events:live?[]:null,
    cd:{},hits:{},active:[],enemies:[],batch:[],totals:{},earned:[0,0,0,0],
    counters:0,counterDamage:0,
    seed:37+p.cycle*301+z*67,hero:{x:74,y:50,face:1,hp:stats.life,charge:0,inv:0,hurt:0,stride:0,walking:false,rest:0,started:false,
      dash:0,evadeCd:0,glide:0,evadeDir:0,perfect:0,recall:0,faceLock:0}};
  if(p.anchor){
    const [x,y,ratio]=p.anchor;
    Object.assign(s.hero,{x,y,hp:Math.max(1,Math.round(ratio*stats.life)),started:true,inv:45});
  }
  const curve=scale(z,p.cycle);
  function add(kind,x,y,hp,weak) {
    const i=s.enemies.length,life=Math.round(hp);
    const boss=kind==='b',shell=kind==='s';
    // The first fixed node on every island must be farmable for health
    // before the higher-power guards. The other two grant regen and speed.
    let attr=shell?i+1:0;
    if(attr===3&&p.boost[3]>=85)attr=1;
    const index=i-3,tier=(z||p.cycle>1)&&index>=0?Math.round(1+17*(index/Math.max(1,zone.foes.length-1))**2):1;
    const gain=shell?[0,curve.life,Math.ceil(curve.life/16),Math.min(2+Math.floor(z/2),85-p.boost[3])][attr]:curve.attack*(boss?(z||p.cycle>1?45:8):tier);
    const power=shell?0:monsterPower(life,boss);
    s.enemies.push({i,kind,shell,boss,x,y,home:x,homeY:y,attr,gain,power,weak,life,hp:p.until[z][i]>p.clock?0:life,face:-1,
      cd:24+i*3,wind:0,swing:0,hurt:0,mode:0,beats:0,ax:x,ay:y,tx:x,ty:y,areas:[],marked:false,enraged:false,walk:0});
  }
  add('s',164,22,curve.mob*.43,2);add('s',338,78,curve.mob*.47,2);add('s',534,27,curve.mob*.52,2);
  for(let j=0;j<zone.foes.length;j++){
    const kind=zone.foes[j],n=zone.foes.length;
    add(kind,145+j*(353/(n-1)),[53,28,69,43,29,64][j],
      (z||p.cycle>1?curve.mob*(1+10*(j/(zone.foes.length-1))**2):curve.mob+j*23)*(kind==='a'?1.34:1),j%3===0?zone.weak:kind==='a'?2:kind==='f'?1:0);
  }
  add('b',650,48,curve.boss,zone.weak);
  return s;
}
const left=s=>s.enemies.filter(a=>!a.boss&&!a.shell&&!(s.p.marks[s.p.area]&(1<<a.i))).length;
const shielded=(s,a)=>a.boss&&left(s)>0;
function emit(s,kind,x,y,data={}) {if(s.events)s.events.push({kind,x,y,...data});}
function loot(s,a,first){
  const p=s.p,z=p.area;
  if(a.shell||!(a.boss||first&&a.i===3||roll(p,100)<34))return;
  const n=roll(p,100)+z*5+Math.min(30,(p.cycle-1)*4)+(a.boss?18:0);
  const q=n>=111?3:n>=87?2:n>=56||a.boss?1:0;
  if(p.bag.length>=maxBag){
    const spare=p.bag.filter(w=>!p.kit.includes(w.id)).sort((a,b)=>spareOrder(b,a))[0];
    // Never destroy a weapon already owned. Only recycle overflow drops.
    if(!a.boss||!first||p.kit.length>=slots(p)){s.dust+=2+q*3;emit(s,'full',a.x,a.y);return;}
    p.kit.push(spare.id);
    s.dust+=2+q*3;emit(s,'full',a.x,a.y);return;
  }
  const k=a.boss&&zones[z].drop>=0?zones[z].drop:roll(p,6);
  const element=a.boss&&first?[1,2,3,0,1][z]:roll(p,4);
  const drop=roll(p,3);
  const w=weapon(p,k,element,q,a.boss||drop===0?s.build.peak||0:drop===1?find(p,p.kit[0]).plus:0);
  if(a.boss&&first&&p.kit.length<slots(p))p.kit.push(w.id);
  emit(s,'found',a.x,a.y,{id:w.id});
}
function finish(s,a){
  const p=s.p,h=s.hero,z=p.area,first=!(p.marks[z]&(1<<a.i));
  p.marks[z]|=1<<a.i;
  if(first&&!a.boss&&!a.shell&&!left(s))emit(s,'unlock',a.x,a.y);
  const seconds=a.boss?90:a.shell?38+a.i*7:26+a.i*2;
  p.until[z][a.i]=p.clock+seconds*60;
  const ore=a.boss?0:a.shell?2:1;
  s.dust+=ore;
  const before=s.stats.life;
  const gain=Math.min(a.gain,Number.MAX_SAFE_INTEGER-p.boost[a.attr]);
  p.boost[a.attr]+=gain;s.earned[a.attr]+=gain;
  s.stats=gear(s.build,p);
  h.hp+=s.stats.life-before;
  if(a.shell)heal(s,22);
  loot(s,a,first);
  if(a.boss){
    s.dust+=first?8+z*3+(p.cycle-1)*2:3;
    s.end='clear';s.first=first;
  }
  emit(s,'break',a.x,a.y,{ore,shell:a.shell,boss:a.boss,attr:a.attr,gain,body:{...a,wind:0,swing:0,hurt:0}});
}
function revive(s,a){
  const wait=s.p.until[s.p.area][a.i]-s.p.clock;
  if(a.hp||wait>0)return;
  if(a.attr===3&&s.p.boost[3]>=85){a.attr=1;a.gain=scale(s.p.area,s.p.cycle).life;}
  Object.assign(a,{x:a.home,y:a.homeY,hp:a.life,wind:0,cd:50,swing:0,hurt:0,beats:0,areas:[],marked:false,enraged:false,walk:0});
  emit(s,'spawn',a.x,a.y);
}
function heal(s,n){const h=s.hero;h.hp=Math.min(s.stats.life,h.hp+n);}
// Snapshot all contacts first. Reordering slots never gives a weapon earlier
// access to lifesteal, low-life bonuses or a kill. Each node pays only once.
function hit(s,a,w,base,counter=false){
  if(a.hp<=0||shielded(s,a))return;
  const g=s.stats,k=w?.k??-1,awake=w?.plus>=3,weak=w?.element===a.weak;
  const attr=n=>w?mod(w,n):0;
  const dice=hash(s.seed^Math.imul(s.tick,31337)^Math.imul(w?.id||0,9239)^a.i);
  const crit=dice%100<g.crit+attr(2);
  let mult=weak?1.5+attr(5)/100:1;
  if(a.boss)mult*=1+attr(6)/100;
  if(a.hp===a.life)mult*=1+attr(11)/100;
  if(a.hp<=.30*a.life)mult*=(k===3&&awake?2:1)+attr(8)/100;
  if((dice>>>12)%100<attr(9))mult*=2;
  if(g.flame&&w?.element===0)mult*=1.28;
  const n=Math.max(1,Math.round(base*mult*(crit?g.bonus+attr(4)/100:1)));
  s.batch.push({a,w,k,n,awake,crit,weak,counter,drain:Math.min(Math.ceil(g.life*.024),Math.round(n*attr(7)/100))+(k===4&&awake?5:0)});
}
function settle(s){
  if(!s.batch.length)return;
  const targets=new Map();
  s.batch.sort((l,r)=>l.a.i-r.a.i||(l.w?.id||0)-(r.w?.id||0));
  for(const {a,w,k,n,awake,weak,crit,drain,counter} of s.batch){
    if(k===2&&awake&&a.wind>0){
      if(a.boss){
        // Never rewind a committed charge or move the advertised parry window.
        if(a.wind>parryWindow&&!a.slowed){a.wind+=10;a.total+=10;a.slowed=true;}
      }
      else{a.wind=0;a.cd=52;a.marked=false;emit(s,'interrupt',a.x,a.y);}
    }
    if(drain)heal(s,drain);
    if(k===5&&awake)s.hero.charge=Math.min(100,s.hero.charge+10);
    if(w)s.totals[w.id]=(s.totals[w.id]||0)+n;
    if(counter)s.counterDamage+=n;
    const group=targets.get(a)||{n:0,push:0,count:0};
    group.n+=n;group.push=Math.max(group.push,k===2?8:3);
    emit(s,'hit',a.x,a.y,{n,k,i:a.i,element:w?.element,weak,crit,counter,boss:a.boss,stack:group.count++,tick:s.tick});
    targets.set(a,group);
  }
  for(const [a,{n,push}] of targets){
    a.hp=Math.max(0,a.hp-n);a.hurt=8;
    if(!a.shell&&!a.boss&&!a.wind)a.x=clamp(a.x+Math.sign(a.x-s.hero.x)*push,18,width-18);
    if(!a.hp)finish(s,a);
    else if(a.boss&&!a.enraged&&a.hp*2<=a.life){
      a.enraged=true;
      // Finish any telegraphed attack unchanged. Make the first new one
      // the signature move, even if a strong build ends the phase quickly.
      a.beats=(finisherMode[s.p.area]-s.p.area+6)%3;
      emit(s,'phase',a.x,a.y,{move:finishers[s.p.area]});
    }
  }
  s.batch.length=0;
}
function attack(s,item){
  const {k,id}=item,w=arms[k],h=s.hero;
  let target,score=Infinity;
  for(const a of s.enemies){
    if(!a.hp||shielded(s,a))continue;
    const d=dist(h.x,h.y,a.x,a.y);
    if(d>reach(item)+(a.boss?8:0))continue;
    // Stepping onto a crystal explicitly prioritises harvesting it.
    const rank=(a.shell?(d<=16?-120:400):0)+(k===3?100*a.hp/a.life:d);
    if(rank<score){score=rank;target=a;}
  }
  if(!target)return;
  const a=target,delay=contact,beat=s.hits[id]=(s.hits[id]||0)+1,evo=item.plus>=3;
  const power=damage(s.stats,item);
  s.cd[id]=cooldown(s.stats,item);
  const main=id===s.p.kit[0],facing=Math.sign(a.x-h.x)||h.face;
  if(main){h.face=facing;h.faceLock=delay+3;}
  const m={k,id,item,from:h.x,row:h.y,x:a.x,y:a.y,i:a.i,delay,age:0,beat,power,main,facing,
    wide:k===0&&evo&&beat%3===0,returning:k===1&&evo};
  m.life=delay+(m.returning?16:10);
  s.active.push(m);
  emit(s,'attack',h.x,h.y,{k,main,delay,beat,facing});
}
function resolve(s,m){
  const {k,x,y,from,row,power,i}=m;
  const target=s.enemies[i];
  const extra=reach(m.item)-arms[k].reach;
  const len=Math.hypot(x-from,y-row),dx=len?(x-from)/len:m.facing,dy=len?(y-row)/len:0;
  let chain=0;
  for(const a of s.enemies){
    if(!a.hp||shielded(s,a))continue;
    const d=dist(x,y,a.x,a.y),near=dist(from,row,a.x,a.y);
    const along=(a.x-from)*dx+(a.y-row)*dy;
    const across=Math.abs((a.x-from)*dy-(a.y-row)*dx);
    const reaches=[
      near<=(m.wide?106:65)+extra+(a.boss?7:0)&&along>=-12&&across<(m.wide?44:36),
      along>=-10&&along<123+extra&&across<19,
      d<46,
      a===target,
      a===target||(d<68&&chain++===0),
      near<82+extra
    ];
    if(reaches[k]){
      hit(s,a,m.item,power*(m.age>m.delay?.64:1));
      if(k===4&&a!==target)emit(s,'jump',a.x,a.y,{from:x,row:y,element:m.item.element});
    }
  }
}
function recall(s) {
  const h=s.hero;
  h.charge=0;h.inv=Math.max(h.inv,25);h.recall=22;
  emit(s,'recall',h.x,h.y);
  for(const a of s.enemies)if(a.hp&&dist(h.x,h.y,a.x,a.y)<90)
    hit(s,a,null,s.stats.atk*(1.08+.34*s.p.kit.length+s.p.kit.reduce((r,id)=>r+mod(find(s.p,id),10)/100,0))+s.stats.storm);
}
function act(s,op,n){
  const p=s.p,w=find(p,n);
  if(s.end||!w)return false;
  const i=p.kit.indexOf(n);
  if(!whole(op,20,19+p.kit.length))return false;
  const pos=op-20;
  if(i===pos)return false;
  if(i>=0)p.kit[i]=p.kit[pos];
  p.kit[pos]=n;
  return true;
}
// Freeze the geometry at tell time. Rendering, evasion and damage all use
// these same world coordinates, including the safe centre of the whale ring.
function pattern(a,z){
  const {ax,ay,tx,ty,radius:r,mode}=a;
  const disc=(x,y,r,inner=0)=>({x,y,r,inner});
  const ray=(x,y,X,Y,r)=>({x,y,X,Y,r});
  const single=mode===0?disc(tx,ty,r):ray(ax,ay,tx,ty,r);
  if(!a.enraged)return [single];
  const dx=tx-ax,dy=(ty-ay)*1.34,d=Math.hypot(dx,dy),ux=d?dx/d:a.face,uy=d?dy/d:0;
  if(z===0&&mode===0)return [-1,1].map(i=>disc(tx+i*24,ty,29));
  if(z===1&&mode===2)return [-.53,0,.53].map(t=>ray(ax,ay,ax+144*(ux*Math.cos(t)-uy*Math.sin(t)),
    ay+144*(uy*Math.cos(t)+ux*Math.sin(t))/1.34,14));
  if(z===2&&mode===1)return [ray(ax,ay,tx,ty,20),disc(tx,ty,37)];
  if(z===3&&mode===2)return [-1,0,1].map(i=>{
    const x=-uy*41*i,y=ux*41*i/1.34;
    return ray(ax+x,ay+y,tx+x,ty+y,11);
  });
  if(z===4&&mode===0)return [disc(ax,ay,83,26)];
  return [single];
}
function danger(a,x,y){
  return a.areas.some(b=>{
    if(b.X===undefined){
      const d=dist(x,y,b.x,b.y);
      return d>=b.inner&&d<b.r;
    }
    const vx=b.X-b.x,vy=(b.Y-b.y)*1.34;
    const t=clamp(((x-b.x)*vx+(y-b.y)*1.34*vy)/(vx*vx+vy*vy||1),0,1);
    return dist(x,y,b.x+vx*t,b.y+(b.Y-b.y)*t)<b.r;
  });
}
function evade(s,dir){
  const h=s.hero;
  if(h.evadeCd)return;
  // With no direction held, backstep without turning.
  h.evadeDir=dir||(h.face>0?9:1);
  h.dash=rush.length;h.evadeCd=evadeCooldown;h.inv=Math.max(h.inv,rush.length);h.hurt=0;
  for(const a of s.enemies){
    if(a.hp&&a.wind&&a.wind<=parryWindow&&danger(a,h.x,h.y))a.marked=true;
  }
  const [dx,dy]=dirs[h.evadeDir];
  emit(s,'evade',h.x,h.y,{dx,dy});
}
function enemy(s,a){
  if(!a.hp||a.shell)return;
  const h=s.hero,dx=h.x-a.x,dy=h.y-a.y,d=dist(h.x,h.y,a.x,a.y);
  if(a.swing>0)a.swing--;
  if(a.wind>0){
    if(--a.wind>0)return;
    if(a.mode===1){a.x=a.tx;a.y=a.ty;}
    a.cd=a.enraged?28:a.boss?38:55;a.swing=13;
    emit(s,'strike',a.tx,a.ty,{boss:a.boss,areas:a.areas,mode:a.mode});
    const inside=danger(a,h.x,h.y);
    if((a.marked||inside)&&h.dash>0&&h.dash>rush.length-parryWindow){
      h.perfect=18;h.evadeCd=Math.min(h.evadeCd,47);
      h.charge=Math.min(100,h.charge+34);
      s.counters++;
      emit(s,'counter',a.x,a.y,{from:h.x,row:h.y});
      hit(s,a,null,s.stats.atk*(2+.4*s.p.kit.length)+s.stats.storm,true);
    }else if(!h.inv&&inside){
      const g=s.stats,n=incoming(g,a.power);
      h.hp=Math.max(0,h.hp-n);h.hurt=14;h.inv=23;h.rest=0;
      emit(s,'hurt',h.x,h.y,{n,side:Math.sign(a.ax-h.x)||h.face});
      if(!h.hp){s.end='lost';s.fatal={boss:a.boss,n};return;}
      if(g.thorn)hit(s,a,null,g.thorn);
    }
    a.marked=false;
    return;
  }
  if(a.swing||d>(a.boss?148:111)||shielded(s,a))return;
  a.face=Math.sign(dx)||a.face;
  if(a.cd>0)a.cd--;
  const ranged=a.kind==='f',dash=a.kind==='a'||a.boss&&(a.beats+s.p.area)%3===1;
  const bolt=ranged||a.boss&&(a.beats+s.p.area)%3===2;
  const reach=dash?90:bolt?94:a.boss?49:31;
  if(d>reach){
    const v=(a.boss?.74:a.kind==='c'?.63:.52)*(a.hurt>0?.3:1);
    a.x+=dx/d*v;a.y+=dy/d*v;a.walk+=v*.34;
  }else if(!a.cd){
    a.mode=dash?1:bolt?2:0;
    a.radius=(a.boss?32:22)+(a.mode===0?5:-7);
    a.wind=a.total=a.boss?(a.enraged?38:42):ranged?44:33;a.beats++;a.marked=false;a.slowed=false;
    a.ax=a.x;a.ay=a.y;
    const len=dash?Math.max(1,101/Math.max(d,1)):bolt?144/Math.max(d,1):1;
    a.tx=clamp(a.x+(!d&&(dash||bolt)?a.face*(dash?101:144):dx*len),10,width-10);
    a.ty=clamp(a.y+dy*len,0,depth);
    a.areas=pattern(a,s.p.area);
    if(a.boss)emit(s,'warn',a.x,a.y);
  }
}
const dirs=Array.from({length:17},(_,i)=>i?[Math.cos((i-1)*Math.PI/8),Math.sin((i-1)*Math.PI/8)]:[0,0]);
function heading(x,y){return Math.hypot(x,y)<.13?0:1+((Math.round(Math.atan2(y,x)*8/Math.PI)+16)%16);}
function step(s,input){
  if(s.end||s.tick>=limit)return false;
  const h=s.hero;
  s.tick++;s.p.clock++;
  for(const a of s.enemies)if(!a.hp)revive(s,a);
  if(!h.started&&!input)return true;
  h.started=true;
  if(h.inv)h.inv--;if(h.hurt)h.hurt--;
  for(const a of s.enemies)if(a.hurt)a.hurt--;
  for(const k of ['evadeCd','perfect','dash','recall','faceLock'])if(h[k])h[k]--;
  const pressed=input>=evadeCode;
  if(pressed){input-=evadeCode;evade(s,input);}
  const [x,y]=dirs[h.dash?h.evadeDir:input],px=h.x,py=h.y;
  const speed=h.dash?rush[rush.length-h.dash]:1.53*s.stats.pace;
  h.x=clamp(h.x+x*speed,8,width-8);h.y=clamp(h.y+y*speed/1.297,0,depth);
  if(!h.faceLock&&Math.abs(x)>.01&&(!h.dash||input))h.face=Math.sign(x);
  const moved=Math.hypot(px-h.x,py-h.y);
  if(moved>.01){
    h.charge=Math.min(100,h.charge+moved*.75);
    if(!h.dash)h.stride+=moved*.165;
  }
  if(h.walking&&!input&&!h.dash&&h.charge>=100)recall(s);
  h.walking=!h.dash&&moved>.01;
  h.glide=clamp(h.glide+(h.walking?.25:-.20),0,1);
  h.rest++;
  if(s.tick%60===0)heal(s,s.stats.regen+(h.rest>200?10:0));
  if(s.end)return true;
  for(const id of s.p.kit)if(s.cd[id]>1)s.cd[id]--;else attack(s,find(s.p,id));
  for(let i=s.active.length-1;i>=0;i--){
    const m=s.active[i];m.age++;
    if(m.k===3&&m.age<=m.delay){
      const a=s.enemies[m.i];
      if(a.hp){m.x=a.x;m.y=a.y;}
    }
    if(m.age===m.delay||m.returning&&m.age===m.delay+returnTime)resolve(s,m);
    if(m.age>=m.life)s.active.splice(i,1);
  }
  settle(s);
  for(const a of s.enemies){if(s.end)break;enemy(s,a);}
  settle(s);
  return true;
}
// The input journal holds [direction, ticks], [evadeCode + direction, 1]
// and [20 + slot, weapon]. The host rolls enhancement separately.
function replay(build,base,tape,dest,at=0){
  if(!Array.isArray(tape)||tape.length%2||tape.length>2*(limit+512))return null;
  const s=create(build,base,false,at);
  let edits=0;
  for(let i=0;i<tape.length;i+=2){
    const op=tape[i],arg=tape[i+1];
    if(whole(op,0,16)||whole(op,evadeCode,evadeCode+16)){
      if(op>=evadeCode&&(arg!==1||s.tick>=limit))return null;
      if(!whole(arg,1,limit-s.tick))return null;
      for(let j=0;j<arg;j++)if(!step(s,op))return null;
    }else if(++edits>512||!act(s,op,arg))return null;
  }
  const p=s.p;
  p.anchor=null;
  if(dest===-2&&!s.end){
    if(s.hero.started)p.anchor=[s.hero.x,s.hero.y,s.hero.hp/s.stats.life];
  }else if(dest===5&&cleared(p,4)&&p.cycle<maxCycle){
    p.cycle++;p.area=0;p.marks.fill(0);for(const times of p.until)times.fill(0);
  }else if(whole(dest,0,4)&&open(p,dest))p.area=dest;
  else if(dest!==-1)return null;
  return s;
}
module.exports={compact,zones,types,arms,colors,gems,mods,strength,mod,signs,attributes,eligible,forged,spareOrder,weapon,roll,copy,scale,find,cooldown,reach,maxBag,width,depth,limit,maxCycle,valid,damage,slots,next,cleared,open,
  fresh,create,step,act,replay,heading,shielded,left,winBit,pattern,danger,contact,returnTime,evadeCode,evadeCooldown,parryWindow,finishers,incoming,gainText};
