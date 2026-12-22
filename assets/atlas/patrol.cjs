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
function scale(z,cycle) {
  const wave=cycle-1;
  // Keep the first five maps' steep jump. Once all six slots are open,
  // continue above the last guardian without running out of safe integers.
  if(wave>0){
    const band=(wave-1)*5+z+1;
    const boss=Math.round(960*225**4*1.11**band);
    return {boss,mob:Math.round(boss*.012),damage:Math.round(86*1.035**band),
      attack:Math.round(205031250*1.064**band),life:Math.round(24*1.033**band)};
  }
  const step=225**Math.max(0,z-1);
  return {boss:Math.round(960*225**z),mob:Math.round(z?2450*step:142),
    damage:Math.round(29*1.36**z),attack:Math.max(1,Math.round(z?18*step:2)),
    life:12+z*6};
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
function compact(n){
  const num=Math.round(n);
  if(num<10000)return String(num);
  for(const [d,u] of [[1e12,'万亿'],[1e8,'亿'],[1e4,'万']])if(num>=d)return Number((num/d).toFixed(num>=d*100?1:2))+u;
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
  return {atk:Math.round(15+attack*.68+p.boost[0]*Math.max(1,attack/55)),guard:armor,life:Math.round(110+life*.91)+p.boost[1],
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
    seed:37+p.cycle*301+z*67,hero:{x:74,y:50,face:1,hp:stats.life,charge:0,inv:0,hurt:0,stride:0,walking:false,rest:0,started:false}};
  if(p.anchor){
    const [x,y,ratio]=p.anchor;
    Object.assign(s.hero,{x,y,hp:Math.max(1,Math.round(ratio*stats.life)),started:true,inv:45});
  }
  const curve=scale(z,p.cycle);
  function add(kind,x,y,hp,weak) {
    const i=s.enemies.length,life=Math.round(hp);
    const boss=kind==='b',shell=kind==='s';
    let attr=shell?1+((i+z)%3):0;
    if(attr===3&&p.boost[3]>=85)attr=1;
    const index=i-3,tier=(z||p.cycle>1)&&index>=0?Math.round(1+17*(index/Math.max(1,zone.foes.length-1))**2):1;
    const gain=shell?[0,curve.life,Math.ceil(curve.life/16),Math.min(2+Math.floor(z/2),85-p.boost[3])][attr]:curve.attack*(boss?(z||p.cycle>1?45:8):tier);
    s.enemies.push({i,kind,shell,boss,x,y,home:x,homeY:y,attr,gain,weak,life,hp:p.until[z][i]>p.clock?0:life,face:-1,
      cd:24+i*3,wind:0,swing:0,hurt:0,mode:0,beats:0,ax:x,ay:y,tx:x,ty:y});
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
  const seconds=a.boss?90:a.shell?38+a.i*7:26+a.i*2;
  p.until[z][a.i]=p.clock+seconds*60;
  const ore=a.boss?0:a.shell?2:1;
  s.dust+=ore;
  const before=s.stats.life;
  p.boost[a.attr]+=a.gain;s.earned[a.attr]+=a.gain;
  s.stats=gear(s.build,p);
  h.hp+=s.stats.life-before;
  if(a.shell)heal(s,22);
  loot(s,a,first);
  if(a.boss){
    s.dust+=first?8+z*3+(p.cycle-1)*2:3;
    s.end='clear';s.first=first;
  }
  emit(s,'break',a.x,a.y,{ore,shell:a.shell,boss:a.boss,attr:a.attr,gain:a.gain});
}
function revive(s,a){
  const wait=s.p.until[s.p.area][a.i]-s.p.clock;
  if(a.hp||wait>0)return;
  if(a.attr===3&&s.p.boost[3]>=85){a.attr=1;a.gain=scale(s.p.area,s.p.cycle).life;}
  Object.assign(a,{x:a.home,y:a.homeY,hp:a.life,wind:0,cd:50,swing:0,hurt:0,beats:0});
  emit(s,'spawn',a.x,a.y);
}
function heal(s,n){const h=s.hero;h.hp=Math.min(s.stats.life,h.hp+n);}
// Snapshot all contacts first. Reordering slots never gives a weapon earlier
// access to lifesteal, low-life bonuses or a kill. Each node pays only once.
function hit(s,a,w,base){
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
  s.batch.push({a,w,k,n,awake,crit,weak,drain:Math.min(Math.ceil(g.life*.024),Math.round(n*attr(7)/100))+(k===4&&awake?5:0)});
}
function settle(s){
  if(!s.batch.length)return;
  const targets=new Map();
  s.batch.sort((l,r)=>l.a.i-r.a.i||(l.w?.id||0)-(r.w?.id||0));
  for(const {a,w,k,n,awake,weak,crit,drain} of s.batch){
    if(k===2&&awake&&a.wind>0){
      if(a.boss)a.wind+=10;else{a.wind=0;a.cd=52;}
    }
    if(drain)heal(s,drain);
    if(k===5&&awake)s.hero.charge=Math.min(100,s.hero.charge+10);
    if(w)s.totals[w.id]=(s.totals[w.id]||0)+n;
    const group=targets.get(a)||{n:0,push:0,count:0};
    group.n+=n;group.push=Math.max(group.push,k===2?8:3);
    emit(s,'hit',a.x,a.y,{n,k,element:w?.element,weak,crit,boss:a.boss,stack:group.count++});
    targets.set(a,group);
  }
  for(const [a,{n,push}] of targets){
    a.hp=Math.max(0,a.hp-n);a.hurt=8;
    if(!a.shell&&!a.boss&&!a.wind)a.x=clamp(a.x+Math.sign(a.x-s.hero.x)*push,18,width-18);
    if(!a.hp)finish(s,a);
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
    const rank=(a.shell?400:0)+(k===3?100*a.hp/a.life:d);
    if(rank<score){score=rank;target=a;}
  }
  if(!target)return;
  const a=target,delay=8,beat=s.hits[id]=(s.hits[id]||0)+1,evo=item.plus>=3;
  const power=damage(s.stats,item);
  s.cd[id]=cooldown(s.stats,item);
  if(id===s.p.kit[0]||!h.walking)h.face=Math.sign(a.x-h.x)||h.face;
  const m={k,id,item,from:h.x,row:h.y,x:a.x,y:a.y,i:a.i,delay,age:0,beat,power,
    wide:k===0&&evo&&beat%3===0,returning:k===1&&evo};
  s.active.push(m);
  emit(s,'attack',h.x,h.y,{k,main:id===s.p.kit[0],delay,beat});
}
function resolve(s,m){
  const {k,x,y,from,row,power,i}=m;
  const target=s.enemies[i];
  const extra=reach(m.item)-arms[k].reach;
  const len=Math.hypot(x-from,y-row)||1,dx=(x-from)/len,dy=(y-row)/len;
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
      if(k===4&&a!==target)emit(s,'jump',a.x,a.y,{from:x,row:y});
    }
  }
}
function recall(s) {
  const h=s.hero;
  h.charge=0;h.inv=Math.max(h.inv,25);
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
function danger(a,x,y){
  if(a.mode===0)return dist(x,y,a.tx,a.ty)<a.radius;
  const vx=a.tx-a.ax,vy=a.ty-a.ay,vv=vx*vx+vy*vy||1;
  const k=clamp(((x-a.ax)*vx+(y-a.ay)*vy)/vv,0,1);
  return dist(x,y,a.ax+vx*k,a.ay+vy*k)<a.radius;
}
function enemy(s,a){
  if(!a.hp||a.shell)return;
  const h=s.hero,dx=h.x-a.x,dy=h.y-a.y,d=dist(h.x,h.y,a.x,a.y);
  if(a.swing>0)a.swing--;
  if(a.wind>0){
    if(--a.wind>0)return;
    if(a.mode===1){a.x=a.tx;a.y=a.ty;}
    a.cd=a.boss?38:55;a.swing=13;
    emit(s,'strike',a.tx,a.ty,{boss:a.boss});
    if(!h.inv&&danger(a,h.x,h.y)){
      const g=s.stats;
      const n=Math.max(4,Math.round(scale(s.p.area,s.p.cycle).damage*(a.boss?1.85:1)*
        45/(45+g.guard)*(g.ward?.80:1)));
      h.hp=Math.max(0,h.hp-n);h.hurt=14;h.inv=23;h.rest=0;
      emit(s,'hurt',h.x,h.y,{n});
      if(!h.hp){s.end='lost';return;}
      if(g.thorn)hit(s,a,null,g.thorn);
    }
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
    a.x+=dx/d*v;a.y+=dy/d*v;
  }else if(!a.cd){
    a.mode=dash?1:bolt?2:0;
    a.radius=(a.boss?32:22)+(a.mode===0?5:-7);
    a.wind=a.total=a.boss?42:ranged?44:33;a.beats++;
    a.ax=a.x;a.ay=a.y;
    const len=dash?Math.max(1,101/Math.max(d,1)):bolt?144/Math.max(d,1):1;
    a.tx=clamp(a.x+dx*len,10,width-10);
    a.ty=clamp(a.y+dy*len,0,depth);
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
  const [x,y]=dirs[input],px=h.x,py=h.y;
  h.x=clamp(h.x+x*1.53*s.stats.pace,8,width-8);h.y=clamp(h.y+y*1.18*s.stats.pace,0,depth);
  if(x>.01||x<-.01)h.face=Math.sign(x);
  const moved=Math.hypot(px-h.x,py-h.y);
  if(moved>.01){
    h.charge=Math.min(100,h.charge+moved*.75);
    h.stride+=moved*.22;
  }
  if(h.walking&&!input&&h.charge>=100)recall(s);
  h.walking=!!input;
  h.rest++;
  if(s.tick%60===0)heal(s,s.stats.regen+(h.rest>200?10:0));
  if(s.end)return true;
  for(const id of s.p.kit)if(s.cd[id]>1)s.cd[id]--;else attack(s,find(s.p,id));
  for(let i=s.active.length-1;i>=0;i--){
    const m=s.active[i];m.age++;
    if(m.age===m.delay||m.returning&&m.age===m.delay+10)resolve(s,m);
    if(m.age>=m.delay+(m.returning?16:10))s.active.splice(i,1);
  }
  settle(s);
  for(const a of s.enemies){if(s.end)break;enemy(s,a);}
  settle(s);
  return true;
}
// Pairs [direction, ticks], [20 + slot, weapon] are the
// complete input journal. Recompute kills, resources and unlocks. The host rolls enhancement separately.
function replay(build,base,tape,dest,at=0){
  if(!Array.isArray(tape)||tape.length%2||tape.length>2*(limit+512))return null;
  const s=create(build,base,false,at);
  let edits=0;
  for(let i=0;i<tape.length;i+=2){
    const op=tape[i],arg=tape[i+1];
    if(whole(op,0,16)){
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
  fresh,create,step,act,replay,heading,shielded,left,winBit};
