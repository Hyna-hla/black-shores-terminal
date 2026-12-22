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
  ['锋芒','伤害',9],['轻羽','整体攻速',7],['凝神','暴击率',5],['破势','对蓄力目标增伤',7],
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
// IDs 0..5 and the original affix indices stay stable for existing saves.
// A sweep is the full arc in degrees. Zero means a single, locked target.
const arms=[
  {name:'听澜',type:'弧刀',power:1.12,arc:136,info:'横斩、上挑、踏斩轮换',evo:'每第三轮踏斩伤害提高 55%'},
  {name:'穿云',type:'刺剑',power:1.32,arc:0,info:'并步平刺，集中攻击一个目标',evo:'对首领伤害提高 45%'},
  {name:'碎礁',type:'重剑',power:1.22,arc:90,info:'举剑下劈，重击正面',evo:'延缓敌人出手，保留最后的闪身时机'},
  {name:'流萤',type:'短刀',power:1.27,arc:0,info:'反握抹刃，专攻单体',evo:'目标生命不高于三成时伤害翻倍'},
  {name:'照海',type:'长剑',power:1.10,arc:150,info:'沉肩挑剑，斜切身前',evo:'击中敌人时恢复自身 1% 生命'},
  {name:'回雪',type:'弯刀',power:.89,arc:360,info:'回身旋斩，扫过身边一圈',evo:'每次命中增加 10 点回潮'},
  {name:'断潮',type:'斩马刀',power:1.19,arc:106,info:'跨步压刃，斜劈近敌',evo:'攻击满血目标时伤害提高 65%'},
  {name:'惊鸿',type:'柳叶剑',power:1.14,arc:124,info:'转腕反撩，切向侧前方',evo:'回潮不低于一半时伤害提高 35%'},
  {name:'逆鳞',type:'钩刀',power:1.20,arc:96,info:'屈肘回勾，刃口向内收',evo:'对蓄力中的敌人伤害提高 65%'},
  {name:'霜华',type:'双刃剑',power:.99,arc:224,info:'展臂横扫，兼顾两侧',evo:'身边有两名以上敌人时伤害提高 50%'},
  {name:'斩鲸',type:'厚背刀',power:1.29,arc:62,info:'提膝压步，窄幅劈斩',evo:'对半血以上目标伤害提高 35%'},
  {name:'归燕',type:'护手剑',power:1.17,arc:116,info:'收身格挡后反手削斩',evo:'暴击时伤害额外提高 60%'}
];
const width=360,depth=140,limit=60*180,maxCycle=12;
const melee=44,contact=8,recover=18,evadeCode=32,evadeCooldown=120;
const rush=[2.1,4.1,5.9,6.6,6.5,5.6,4.7,3.4,2.3,1.6,1.1,.6];
const parryWindow=10;
const finishers=['双钳合围','赤羽分爪','破礁重劈','雾翼双斩','鲸尾横扫'];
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
const inReach=(a,b)=>(a.room==null||b.room==null||a.room===b.room)&&dist(a.x,a.y,b.x,b.y)<=melee;
// Room 0 is the landing. 1 and 2 guard the only passage to 6.
// Side rooms are always optional and their exits work in both directions.
const names=['浅滩','木栈桥','关隘','晶窟','旧港','船坞','首领'];
const plans=[
  [[0,1],[1,1],[2,1],[0,0],[1,0],[2,2],[3,1]],
  [[0,2],[1,2],[1,1],[0,1],[1,3],[2,2],[1,0]],
  [[0,0],[1,0],[2,0],[0,1],[1,1],[3,0],[2,1]],
  [[0,1],[1,1],[1,2],[0,2],[1,0],[2,1],[2,2]],
  [[1,2],[1,1],[2,1],[0,2],[0,1],[2,2],[2,0]]
];
const counts=[[2,2,2,2,3,3],[2,3,3,2,3,3],[3,3,3,2,3,3],[3,3,3,3,3,4],[3,3,4,3,3,4]];
const floors=plans.map(plan=>plan.map(([x,y],id)=>{
  const exits=[];
  plan.forEach(([u,v],to)=>{
    const dx=u-x,dy=v-y;
    if(Math.abs(dx)+Math.abs(dy)!==1||Math.max(id,to)===6&&Math.min(id,to)!==2)return;
    exits.push({to,dx,dy,x:dx?dx<0?8:width-8:width/2,y:dy?dy<0?0:depth:depth/2,
      arrow:dx?dx<0?'←':'→':dy<0?'↑':'↓'});
  });
  return {id,name:names[id],x,y,exits};
}));
const floor=s=>floors[s.p.area];
const legacySize=z=>zones[z].foes.length+4;
const size=z=>counts[z].reduce((a,b)=>a+b,10); // nine resources and one boss. At most 30 bits.
const winBit=z=>1<<(size(z)-1);
const cleared=(p,z)=>!!(p.marks[z]&(1<<(p.until[z].length-1)));
function upgrade(p){
  if(p.until[0].length!==legacySize(0))return p;
  // Old resources and guards retain their point IDs. Move the boss bit and timer together.
  p.until=p.until.map((old,z)=>{
    const last=old.length-1,mask=p.marks[z];
    p.marks[z]=(mask&((1<<last)-1))|(mask&(1<<last)?winBit(z):0);
    const timers=Array(size(z)).fill(0);
    timers.splice(0,last,...old.slice(0,last));timers[timers.length-1]=old[last];
    return timers;
  });
  if(p.anchor){
    const [x,y,hp]=p.anchor;
    const room=x>=580&&cleared(p,p.area)?6:Math.min(2,Math.floor(x/200));
    p.anchor=[clamp((x%200)*1.6,24,width-24),y*depth/94,hp,room];
  }
  return p;
}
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
const keys=[...Object.keys(fresh()),'fight'];
function valid(p) {
  const list=(a,n,test)=>Array.isArray(a)&&a.length===n&&Array.from(a).every(test);
  const good=w=>w&&Object.keys(w).length===6&&whole(w.id,1,p.serial)&&whole(w.k,0,arms.length-1)&&whole(w.element,0,3)&&
    whole(w.q,0,3)&&Number.isSafeInteger(w.plus)&&w.plus>=0&&list(w.mods,w.q+1,m=>list(m,2,(x,i)=>i?whole(x,80,120):whole(x,0,11)))&&
    new Set(w.mods.map(m=>m[0])).size===w.mods.length;
  const legacy=p?.until?.[0]?.length===legacySize(0);
  const capacity=legacy?legacySize:size;
  return p&&Object.keys(p).every(k=>keys.includes(k))&&whole(p.area,0,4)&&
    whole(p.cycle,1,maxCycle)&&list(p.boost,4,v=>whole(v,0,Number.MAX_SAFE_INTEGER))&&
    whole(p.seed,0,0xffffffff)&&whole(p.serial,1,1e9)&&whole(p.clock,0,1e12)&&whole(p.saved,0,1e15)&&
    (p.anchor===null||list(p.anchor,legacy?3:4,(v,i)=>i===3?whole(v,0,6):Number.isFinite(v)&&v>=0&&v<=(legacy?[740,94,1]:[width,depth,1])[i]))&&
    list(p.until,5,(a,z)=>list(a,capacity(z),n=>whole(n,0,p.clock+7200)))&&
    list(p.marks,5,(m,i)=>whole(m,0,(1<<capacity(i))-1))&&open(p,p.area)&&p.marks.every((m,i)=>!m||open(p,i))&&
    Array.isArray(p.bag)&&p.bag.length<=maxBag&&p.bag.every(good)&&new Set(p.bag.map(w=>w.id)).size===p.bag.length&&
    list(p.kit,slots(p),id=>!!find(p,id))&&new Set(p.kit).size===p.kit.length&&validFight(p);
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
function cooldown(g,p){
  const speed=p.kit.reduce((total,id)=>total+mod(find(p,id),1),0);
  return Math.max(recover,Math.round(45/(g.speed*(1+speed/100))));
}
const copy=p=>upgrade({...p,boost:p.boost.slice(),kit:p.kit.slice(),marks:p.marks.slice(),until:p.until.map(a=>a.slice()),
  bag:p.bag.map(w=>({...w,mods:w.mods.map(m=>m.slice())}))});
// The pause checkpoint spans a short lock as well as a long boss fight.
// Save identities and frame numbers only. Rebuild powers from the loadout.
function checkpoint(s){
  const h=s.hero;
  return {
    clock:[s.offset+s.tick,s.beat,s.cd,s.period,s.roomLock],
    hero:[h.face,h.charge,h.dash,h.evadeDir,h.evadeCd,h.rest,+h.walking,h.faceLock,h.hurt],
    live:s.local.filter(a=>a.hp).map(a=>[a.i,a.x,a.y,a.hp,a.face,a.cd,a.wind,a.total||0,
      a.swing,a.mode,a.beats,+!!a.slowed,+a.enraged,a.hurt]),
    swings:s.active.map(m=>[m.id,m.i,m.age,m.facing,+m.crowded,m.targets.map(a=>a.i)])
  };
}
function validFight(p){
  if(p.fight===undefined)return true;
  if(!p.anchor||p.anchor.length!==4||!p.fight||Object.keys(p.fight).length!==4)return false;
  const {clock,hero,live,swings}=p.fight;
  const row=(v,limits)=>Array.isArray(v)&&v.length===limits.length&&limits.every((max,i)=>
    max===-1?[1,-1].includes(v[i]):
    max<0?Number.isFinite(v[i])&&v[i]>=0&&v[i]<=-max:whole(v[i],0,max));
  const point=i=>whole(i,0,size(p.area)-1);
  const unique=rows=>new Set(rows.map(a=>a[0])).size===rows.length;
  return row(clock,[1e12,1e12,65,65,12])&&row(hero,[-1,-100,12,16,120,1e12,1,18,14])&&
    Array.isArray(live)&&live.length<=6&&live.every(a=>row(a,[size(p.area)-1,-width,-depth,Number.MAX_SAFE_INTEGER,-1,
      64,52,52,13,2,1e12,1,1,8])&&a[3]&&a[6]<=a[7])&&unique(live)&&
    Array.isArray(swings)&&swings.length<=p.kit.length&&swings.every(m=>Array.isArray(m)&&m.length===6&&
      find(p,m[0])&&point(m[1])&&whole(m[2],1,recover-1)&&[1,-1].includes(m[3])&&whole(m[4],0,1)&&
      Array.isArray(m[5])&&m[5].length<=6&&m[5].includes(m[1])&&m[5].every(point)&&new Set(m[5]).size===m[5].length)&&unique(swings);
}
function resumeFight(s,fight){
  const h=s.hero;
  [s.offset,s.beat,s.cd,s.period,s.roomLock]=fight.clock;
  [h.face,h.charge,h.dash,h.evadeDir,h.evadeCd,h.rest,h.walking,h.faceLock,h.hurt]=fight.hero;
  h.walking=!!h.walking;h.glide=+h.walking;
  for(const [i,x,y,hp,face,cd,wind,total,swing,mode,beats,slowed,enraged,hurt] of fight.live){
    const a=s.enemies[i];
    if(!a.hp||a.room!==s.room)continue;
    Object.assign(a,{x,y,hp:Math.min(a.life,hp),face,cd,wind,total,swing,mode,beats,slowed:!!slowed,enraged:!!enraged,hurt,
      ax:x,ay:y,tx:h.x,ty:h.y});
    if(wind){a.aim=bearing(a,h);a.areas=pattern(a,s.p.area);}
  }
  for(const [slot,[id,i,age,facing,crowded,ids]] of fight.swings.entries()){
    const item=find(s.p,id),target=s.enemies[i];
    if(!item||target.room!==s.room)continue;
    s.active.push({id,i,age,facing,crowded:!!crowded,slot,item,k:item.k,targets:ids.map(j=>s.enemies[j]),
      main:!slot,beat:s.beat,power:damage(s.stats,item),x:target.x,y:target.y,delay:contact,life:recover});
  }
}
function create(build,profile,live=true,at=0){
  const p=profile?copy(profile):fresh();
  if(p.saved>0)p.clock+=clamp(Math.floor((at-p.saved)*.06),0,7200);
  const z=p.area,zone=zones[z],stats=gear(build,p);
  const s={p,build,stats,tick:0,offset:0,end:'',dust:0,events:live?[]:null,
    cd:0,period:cooldown(stats,p),beat:0,active:[],enemies:[],batch:[],totals:{},earned:[0,0,0,0],
    counters:0,counterDamage:0,
    seed:37+p.cycle*301+z*67,hero:{x:74,y:50,face:1,hp:stats.life,charge:0,hurt:0,stride:0,walking:false,rest:0,started:false,
      dash:0,evadeCd:0,glide:0,evadeDir:0,perfect:0,recall:0,faceLock:0}};
  if(p.anchor){
    const [x,y,ratio]=p.anchor;
    Object.assign(s.hero,{x,y,hp:Math.max(1,Math.round(ratio*stats.life)),started:true});
  }
  s.room=p.anchor?.[3]??0;s.hero.room=s.room;s.roomLock=0;
  const curve=scale(z,p.cycle),strong=z||p.cycle>1;
  function add(room,kind,x,y,hp,weak,attr=0,tier=1) {
    const i=s.enemies.length,life=Math.round(hp);
    const boss=kind==='b',shell=kind==='s';
    if(attr===3&&p.boost[3]>=85)attr=1;
    const gain=shell?[0,curve.life,Math.ceil(curve.life/16),Math.min(2+Math.floor(z/2),85-p.boost[3])][attr]:curve.attack*(boss?(strong?45:8):tier);
    const power=shell?0:monsterPower(life,boss);
    s.enemies.push({room,i,kind,shell,boss,x,y,home:x,homeY:y,attr,gain,power,weak,life,hp:p.until[z][i]>p.clock?0:life,face:-1,
      cd:24+i%5*3,wind:0,swing:0,hurt:0,mode:0,beats:0,ax:x,ay:y,tx:x,ty:y,areas:[],enraged:false,walk:0});
  }
  add(0,'s',35,109,curve.mob*.43,2,1);add(1,'s',78,110,curve.mob*.47,2,2);add(2,'s',270,115,curve.mob*.52,2,3);
  const spots=[
    [[145,53],[249,78],[288,26]],
    [[139,40],[244,96],[289,34]],
    [[126,84],[227,26],[301,54],[82,25]],
    [[113,94],[244,64],[296,24]],
    [[140,77],[256,27],[220,109]],
    [[114,96],[246,60],[301,25],[177,30]]
  ];
  for(const [room,n] of counts[z].entries()){
    for(let j=0;j<n;j++){
      const kind=zone.foes[(s.enemies.length-3)%zone.foes.length];
      const [x,y]=spots[room][j];
      const t=room<3?(room+j/(n-1))/3:(room-3+j/(n-1))/5;
      const hp=strong?curve.mob*(1+10*t*t):curve.mob+Math.round(t*46);
      add(room,kind,x,y,hp*(kind==='a'?1.34:1),j===0?zone.weak:kind==='a'?2:kind==='f'?1:0,0,strong?Math.round(1+17*t*t):1);
    }
  }
  for(let room=3;room<=5;room++){
    add(room,'s',74,31,curve.mob*.38,2,1);
    add(room,'s',279,116,curve.mob*.47,2,room===4?3:2);
  }
  add(6,'b',235,70,curve.boss,zone.weak);
  s.local=s.enemies.filter(a=>a.room===s.room);
  if(p.fight){resumeFight(s,p.fight);delete p.fight;}
  return s;
}
const unbeaten=(s,a)=>!a.boss&&!a.shell&&!(s.p.marks[s.p.area]&(1<<a.i));
const remaining=(s,id)=>s.enemies.filter(a=>a.room===id&&unbeaten(s,a)).length;
const left=s=>cleared(s.p,s.p.area)?0:s.enemies.filter(a=>a.room<3&&unbeaten(s,a)).length;
const shielded=(s,a)=>a.boss&&left(s)>0;
function doors(s){
  return floor(s)[s.room].exits.map(d=>({...d,locked:d.to===6?left(s)>0:
    d.to===s.room+1&&d.to<=2&&!cleared(s.p,s.p.area)&&remaining(s,s.room)>0}));
}
function towardDoor(s,to){
  const d=doors(s).find(o=>o.to===to);
  if(!d||d.locked)return 0;
  return heading(d.x-s.hero.x+d.dx*5,d.y-s.hero.y+d.dy*5);
}
const pending=s=>s.active[0]?.age<contact||s.local.some(a=>a.hp&&a.wind);
function cross(s,h,x,y){
  if(h.dash||s.roomLock||h.x>8&&h.x<width-8&&h.y>0&&h.y<depth)return;
  const next=doors(s).find(d=>!d.locked&&d.dx*x+d.dy*y>.45&&
    (d.dx?h.x===d.x&&Math.abs(h.y-d.y)<=22:h.y===d.y&&Math.abs(h.x-d.x)<=29));
  if(!next||pending(s))return;
  s.room=h.room=next.to;s.roomLock=12;
  h.x=next.dx?next.dx>0?27:width-27:width/2;
  h.y=next.dy?next.dy>0?18:depth-18:depth/2;
  s.local=s.enemies.filter(a=>a.room===s.room);
  s.active.length=0;h.faceLock=0;
  emit(s,'room',h.x,h.y,{room:s.room});
}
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
  const k=a.boss&&zones[z].drop>=0?zones[z].drop:roll(p,arms.length);
  const element=a.boss&&first?[1,2,3,0,1][z]:roll(p,4);
  const drop=roll(p,3);
  const w=weapon(p,k,element,q,a.boss||drop===0?s.build.peak||0:drop===1?find(p,p.kit[0]).plus:0);
  if(a.boss&&first&&p.kit.length<slots(p))p.kit.push(w.id);
  emit(s,'found',a.x,a.y,{id:w.id});
}
function finish(s,a){
  const p=s.p,h=s.hero,z=p.area,first=!(p.marks[z]&(1<<a.i));
  p.marks[z]|=1<<a.i;
  if(first&&a.room<3&&!a.shell&&!cleared(p,z)&&!left(s))emit(s,'unlock',a.x,a.y);
  const seconds=a.boss?90:a.shell?38+a.i%3*7:32+a.i%6*2;
  p.until[z][a.i]=p.clock+seconds*60;
  const ore=a.boss?0:a.shell?2:1;
  s.dust+=ore;
  const before=s.stats.life;
  const gain=Math.min(a.gain,(a.attr===3?85:Number.MAX_SAFE_INTEGER)-p.boost[a.attr]);
  p.boost[a.attr]+=gain;s.earned[a.attr]+=gain;
  if(a.attr===3)for(const node of s.enemies)if(node.attr===3&&node.hp){
    if(p.boost[3]>=85){node.attr=1;node.gain=scale(z,p.cycle).life;}
    else node.gain=Math.min(node.gain,85-p.boost[3]);
  }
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
  if(a.attr===3){
    if(s.p.boost[3]>=85){a.attr=1;a.gain=scale(s.p.area,s.p.cycle).life;}
    else a.gain=Math.min(a.gain,85-s.p.boost[3]);
  }
  Object.assign(a,{x:a.home,y:a.homeY,hp:a.life,wind:0,cd:50,swing:0,hurt:0,beats:0,areas:[],enraged:false,walk:0});
  if(a.room===s.room)emit(s,'spawn',a.x,a.y);
}
function heal(s,n){const h=s.hero;h.hp=Math.min(s.stats.life,h.hp+n);}
// Snapshot all contacts first. Reordering slots never gives a weapon earlier
// access to lifesteal, low-life bonuses or a kill. Each node pays only once.
function hit(s,a,w,base,counter=false){
  if(a.hp<=0||a.room!==s.room||shielded(s,a)||(!w&&!inReach(s.hero,a)))return;
  const g=s.stats,k=w?.k??-1,awake=w?.plus>=3,weak=w?.element===a.weak;
  const attr=n=>w?mod(w,n):0;
  const dice=hash(s.seed^Math.imul(s.tick+s.offset,31337)^Math.imul(w?.id||0,9239)^a.i);
  const crit=dice%100<g.crit+attr(2);
  let mult=weak?1.5+attr(5)/100:1;
  if(a.boss)mult*=1+attr(6)/100;
  if(a.wind)mult*=1+attr(3)/100;
  if(k===11&&awake&&crit)mult*=1.60;
  if(a.hp===a.life)mult*=1+attr(11)/100;
  if(a.hp<=.30*a.life)mult*=(k===3&&awake?2:1)+attr(8)/100;
  if((dice>>>12)%100<attr(9))mult*=2;
  if(g.flame&&w?.element===0)mult*=1.28;
  const n=Math.max(1,Math.round(base*mult*(crit?g.bonus+attr(4)/100:1)));
  s.batch.push({a,w,k,n,awake,crit,weak,counter,drain:Math.min(Math.ceil(g.life*.024),Math.round(n*attr(7)/100))+(k===4&&awake&&!a.shell?Math.ceil(g.life*.01):0)});
}
function settle(s){
  if(!s.batch.length)return;
  const targets=new Map();
  s.batch.sort((l,r)=>l.a.i-r.a.i||(l.w?.id||0)-(r.w?.id||0));
  for(const {a,w,k,n,awake,weak,crit,drain,counter} of s.batch){
    // Heavy blades may delay a tell once, never cancel it or move its perfect window.
    if(k===2&&awake&&a.wind>parryWindow&&!a.slowed){
      a.wind+=10;a.total+=10;a.slowed=true;
    }
    if(drain)heal(s,drain);
    if(k===5&&awake)s.hero.charge=Math.min(100,s.hero.charge+10);
    if(w)s.totals[w.id]=(s.totals[w.id]||0)+n;
    if(counter)s.counterDamage+=n;
    const group=targets.get(a)||{n:0,count:0};
    group.n+=n;
    emit(s,'hit',a.x,a.y,{n,k,i:a.i,element:w?.element,weak,crit,counter,boss:a.boss,stack:group.count++,tick:s.tick});
    targets.set(a,group);
  }
  for(const [a,{n}] of targets){
    a.hp=Math.max(0,a.hp-n);a.hurt=8;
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
// One clock, one target and one contact frame for the entire equipped set.
// A swap never clears the current interval or replaces an in-flight swing.
function attack(s){
  const h=s.hero;
  let target,score=Infinity;
  for(const a of s.local){
    if(!a.hp||shielded(s,a)||!inReach(h,a))continue;
    const d=dist(h.x,h.y,a.x,a.y);
    const rank=(a.shell?(d<=16?-120:400):0)+d;
    if(rank<score){score=rank;target=a;}
  }
  if(!target)return;
  s.period=s.cd=cooldown(s.stats,s.p);
  const beat=++s.beat,facing=Math.sign(target.x-h.x)||h.face;
  h.face=facing;h.faceLock=recover;
  // Acquire every primary and sweep contact now. Walking cannot lose a target
  // or bring a new enemy into a swing already in flight.
  const angle=target.x===h.x&&target.y===h.y?(facing>0?0:Math.PI):bearing(h,target);
  const near=s.local.filter(a=>a.hp&&!shielded(s,a)&&inReach(h,a));
  const crowded=near.filter(a=>!a.shell).length>=2;
  for(const [slot,id] of s.p.kit.entries()){
    const item=find(s.p,id),k=item.k;
    const arc=arms[k].arc;
    const targets=near.filter(a=>a===target||(arc&&Math.cos(bearing(h,a)-angle)>=Math.cos(arc*Math.PI/360)));
    s.active.push({k,id,item,slot,targets,crowded,main:!slot,beat,facing,power:damage(s.stats,item),
      x:target.x,y:target.y,i:target.i,delay:contact,age:0,life:recover});
  }
  emit(s,'attack',h.x,h.y,{beat,facing,count:s.p.kit.length});
}
const bearing=(a,b)=>Math.atan2((b.y-a.y)*1.34,b.x-a.x);
function resolve(s){
  const h=s.hero;
  for(const swing of s.active){
    const {item,k,beat,power,targets,crowded}=swing,awake=item.plus>=3;
    for(const a of targets){
      let mult=1;
      if(awake){
        if(k===0&&beat%3===0)mult=1.55;
        if(k===1&&a.boss)mult=1.45;
        if(k===6&&a.hp===a.life)mult=1.65;
        if(k===7&&h.charge>=50)mult=1.35;
        if(k===8&&a.wind)mult=1.65;
        if(k===9&&crowded)mult=1.5;
        if(k===10&&a.hp*2>a.life)mult=1.35;
      }
      hit(s,a,item,power*mult);
    }
  }
}
function recall(s) {
  const h=s.hero;
  h.charge=0;h.recall=22;
  emit(s,'recall',h.x,h.y);
  for(const a of s.local)if(a.hp&&inReach(h,a))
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
// The blade arcs describe the animation. Once acquired, the target stays locked.
function pattern(a,z){
  const angle=bearing(a,{x:a.tx,y:a.ty});
  const sector=(offset,half)=>({x:a.x,y:a.y,angle:angle+offset,half,r:melee});
  if(a.enraged&&a.mode===finisherMode[z]){
    if(z===0)return [sector(-.98,1.04),sector(.98,1.04)];
    if(z===1)return [-1.23,0,1.23].map(t=>sector(t,.47));
    if(z===2)return [sector(0,.79)];
    if(z===3)return [sector(0,1.02),sector(Math.PI,1.02)];
    return [sector(0,Math.PI)];
  }
  return [sector(0,[1.27,.63,.93][a.mode])];
}
const danger=a=>!!a.hp&&a.wind>0;
function evade(s,dir){
  const h=s.hero;
  if(h.evadeCd)return;
  // With no direction held, backstep without turning.
  h.evadeDir=dir||(h.face>0?9:1);
  h.dash=rush.length;h.evadeCd=evadeCooldown;h.hurt=0;
  const [dx,dy]=dirs[h.evadeDir];
  emit(s,'evade',h.x,h.y,{dx,dy});
}
function enemy(s,a){
  if(!a.hp||a.shell)return;
  const h=s.hero,dx=h.x-a.x,dy=h.y-a.y,d=dist(h.x,h.y,a.x,a.y);
  if(a.swing>0)a.swing--;
  if(a.wind>0){
    // Follow the committed strike into contact instead of projecting a ranged hit.
    if(d>melee&&!h.dash){
      const travel=Math.min(d-melee,3.2);
      a.x+=dx/d*travel;a.y+=dy/d*travel;a.walk+=travel*.34;
    }
    a.tx=h.x;a.ty=h.y;a.face=Math.sign(dx)||a.face;
    if(--a.wind>0)return;
    // Rotate the original flourish with the target. A phase change applies next turn.
    const delta=bearing(a,h)-a.aim;
    a.areas=a.areas.map(b=>({...b,x:a.x,y:a.y,angle:b.angle+delta}));
    a.cd=a.enraged?28:a.boss?38:55;a.swing=13;
    emit(s,'strike',a.tx,a.ty,{boss:a.boss,areas:a.areas,mode:a.mode});
    if(h.dash>rush.length-parryWindow){
      h.perfect=18;h.evadeCd=Math.min(h.evadeCd,47);
      h.charge=Math.min(100,h.charge+34);
      if(inReach(h,a)){
        s.counters++;
        emit(s,'counter',a.x,a.y,{from:h.x,row:h.y});
        hit(s,a,null,s.stats.atk*(2+.4*s.p.kit.length)+s.stats.storm,true);
      }else emit(s,'slip',h.x,h.y);
    }else if(!h.dash){
      const g=s.stats,n=incoming(g,a.power);
      h.hp=Math.max(0,h.hp-n);h.hurt=14;h.rest=0;
      emit(s,'hurt',h.x,h.y,{n,side:Math.sign(a.ax-h.x)||h.face});
      if(!h.hp){s.end='lost';s.fatal={boss:a.boss,n};return;}
      if(g.thorn)hit(s,a,null,g.thorn);
    }
    return;
  }
  if(a.swing||d>(a.boss?148:a.i===3?70:111)||shielded(s,a))return;
  a.face=Math.sign(dx)||a.face;
  if(a.cd>0)a.cd--;
  if(!inReach(h,a)){
    const v=(a.boss?.74:a.kind==='c'?.63:.52)*(a.hurt>0?.3:1);
    a.x+=dx/d*v;a.y+=dy/d*v;a.walk+=v*.34;
  }else if(!a.cd){
    a.mode=a.boss?(a.beats+s.p.area)%3:a.kind==='a'?1:a.kind==='f'?2:0;
    a.wind=a.total=a.boss?(a.enraged?38:42):a.kind==='f'?36:33;
    a.beats++;a.slowed=false;
    a.ax=a.x;a.ay=a.y;a.tx=h.x;a.ty=h.y;a.aim=bearing(a,h);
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
  if(h.hurt)h.hurt--;
  if(s.roomLock)s.roomLock--;
  for(const a of s.local)if(a.hurt)a.hurt--;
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
  if((s.tick+s.offset)%60===0)heal(s,s.stats.regen+(h.rest>200?10:0));
  if(s.end)return true;
  if(s.cd>0)s.cd--;
  if(!s.cd)attack(s);
  if(s.active.length){
    const target=s.enemies[s.active[0].i];
    if(target.hp&&s.active[0].age<contact&&Math.abs(target.x-h.x)>4)h.face=Math.sign(target.x-h.x);
    for(const m of s.active){
      m.age++;
      if(target.hp&&m.age<=contact){m.x=target.x;m.y=target.y;m.facing=h.face;}
    }
    if(s.active[0].age===contact)resolve(s);
    if(s.active[0].age>=recover)s.active.length=0;
  }
  settle(s);
  for(const a of s.local){if(s.end)break;enemy(s,a);}
  settle(s);
  if(!s.end)cross(s,h,x,y);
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
    if(s.hero.started){
      p.anchor=[s.hero.x,s.hero.y,s.hero.hp/s.stats.life,s.room];
      p.fight=checkpoint(s);
    }
  }else if(dest===5&&cleared(p,4)&&p.cycle<maxCycle){
    p.cycle++;p.area=0;p.marks.fill(0);for(const times of p.until)times.fill(0);
  }else if(whole(dest,0,4)&&open(p,dest))p.area=dest;
  else if(dest!==-1)return null;
  return s;
}
module.exports={compact,zones,types,arms,colors,gems,mods,strength,mod,signs,attributes,eligible,forged,spareOrder,weapon,roll,copy,scale,find,cooldown,melee,inReach,maxBag,width,depth,limit,maxCycle,valid,damage,slots,next,cleared,open,
  floor,doors,towardDoor,remaining,pending,fresh,create,step,act,replay,heading,shielded,left,winBit,pattern,danger,contact,recover,evadeCode,evadeCooldown,parryWindow,finishers,incoming,gainText};
