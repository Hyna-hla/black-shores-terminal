// The three offline modes run on a fixed clock. No inventory writes or renderer-owned loot.
export const games=[
 ['双人守潮','两人迎击三波寄居蟹。亮红时用技能打断，终潮选一人施放大招。'],
 ['逐风航线','点航道或左右换道。收集星火，避开红门。抵达灯塔时至少带回 40 枚。'],
 ['弹刃登塔','看准起跳时机，亮青色时架起下一层。避开滑动护板，连续登上 12 层。']
];
export const charms=[['潮锋','相邻角色伤害 +18%'],['回音','相邻角色技能冷却 −25%'],['息铃','相邻角色施技时回复 6 点']];
export const perks=[['重整','恢复 45 点耐久，上限增加 15'],['破潮','全队伤害提高 24%'],['共振','技能冷却缩短 30%，立即就绪']];
export const waves=[['探滩',410,6,22],['断堤',720,8,30],['终潮',1380,10,38]];
export const classes={
  break:['破甲', '易伤延长 2 秒',16,89,7.6,370],
  cure:['守护', '回复 13 点耐久',13,72,7.8,335],
  fast:['速攻', '短冷却，擅长打断',14,76,5.35,347],
  power:['强击','单次伤害高',17,116,8.7,434],
  relay:['协奏','同伴冷却缩短 2 秒',15,80,6.7,356],
};
const roleGroups={
  break:'qingxiao cartethyia iuno silver-wolf cinderella', cure:'shorekeeper lily shu morpheus',
  fast:'denia rover-female sigrika feiying elyms', power:'rover-male hutao surtr lacrimosa',
  relay:'aemeath mornye si sakiko mutsumi'
};
export function job(id){return Object.keys(roleGroups).find(k=>roleGroups[k].split(' ').includes(id))||'power';}
export function linked(a,b){return Math.abs(a%3-b%3)+Math.abs(Math.floor(a/3)-Math.floor(b/3))===1;}
export function position(team,from,to){
 if(from<0||from>2||!Number.isInteger(to)||to<0||to>8)return;
 const other=team.indexOf(to);
 if(other!==-1)team[other]=team[from];
 team[from]=to;
}
export function ticket(mode){
 return {mode,t:0,phase:'play',score:0,won:false,notice:'',until:0,sequence:0};
}
function note(s,msg,length=.95){
 s.notice=msg;s.until=s.t+length;s.sequence++;
}
function finish(s,win){
 s.phase='over';s.won=win;s.finished=s.t;
}
// The party is local to this match. Never import account inventory or character levels.
export function combat(actors,grid,charm,hard=false){
 const s={...ticket(0),wave:0,hp:156,capacity:156,hard,shattered:0,boost:-1,film:null,hit:-10,hitSelf:-10,
  floaters:[],heroes:actors.map(({id,motions},i)=>{
   const type=job(id),[, ,base,power,cool,burst]=classes[type],gift=linked(grid[i],grid[2])?charm:-1;
   return {id,motions,type,base,power,cool:cool*(gift===1?.75:1),burst,gift,cell:grid[i],
    normal:1+grid[i]%3*.065,special:1+(2-grid[i]%3)*.065,
    mult:gift===0?1.18:1,cd:0,next:0,action:null,damage:0};
  })};
 spawn(s);return s;
}
function spawn(s){
 s.at=s.t;s.life=s.max=Math.round(waves[s.wave][1]*(s.hard?1.34:1));s.smash=s.t+5.1;s.bite=s.t+2.5;
 s.vulnerable=0;s.hit=-10;s.parry=false;s.phase='play';s.floaters=[];
 s.heroes.forEach((a,i)=>{a.next=s.t+.6+i*.49;a.action=null;
 });
 note(s,['守住堤岸','巨钳蓄力时用技能打断','两人共用一次大招'][s.wave],2.1);
}
export const warning=s=>s.smash-s.t<=1.95&&!s.parry&&s.phase==='play';
export function pick(s,n){
 if(s.phase!=='pick'||!perks[n])return;
 s.boost=n;
 if(n===0){s.capacity+=15;s.hp=Math.min(s.capacity,s.hp+45);}
 for(const a of s.heroes){
   if(n===1)a.mult*=1.24;
   if(n===2){a.cool*=.7;a.cd=0;}
 }
 s.wave++;spawn(s);
}
function next(s){
 if(s.wave===2){
   s.score=Math.round(1000+s.hp*5+s.shattered*90+Math.max(0,90-s.t)*10);
   finish(s,true);
 }else if(s.wave===1){s.phase='pick';}
 else {s.phase='gap';s.resume=s.t+1.25;note(s,'第一波击退',1.25);}
}
function heal(s,v){
 const n=Math.min(s.capacity-s.hp,v);
 if(n>0){s.hp+=n;s.floaters.push({t:s.t,value:'+'+n,i:0,ally:true});}
}
function hit(s,i,n,kind){
 const a=s.heroes[i];
 const force=a.mult*(kind===1?a.normal:a.special);
 const damage=Math.min(s.life,Math.round(n*force*(s.vulnerable>s.t?1.35:1)));
 if(!damage)return;
 a.damage+=damage;s.life-=damage;s.hit=s.t;
 s.floaters.push({t:s.t,value:damage,i,kind});
}
function wind(s,i,k){
 const a=s.heroes[i],m=a.motions[k];
 a.action={k,age:0,step:0,m,rate:k===1?1.18:1.34};
 a.next=s.t+(k===1?1.1:1.75);
}
export function cast(s,i,ult=false){
 const a=s.heroes[i];
 if(!a||s.phase!=='play'||s.film||s.life<=0)return false;
 if(ult){
  if(s.wave!==2||s.used)return false;
  s.used=true;s.film={i,time:0,m:a.motions[3],dealt:false};
  return true;
 }
 if(a.cd>s.t||a.action?.k===2)return false;
 a.cd=s.t+a.cool;wind(s,i,2);
 if(warning(s)){s.parry=true;a.action.parry=true;}
 return true;
}
// The battle clock is stationary for the full shot. Both skip and playback cross the same cue.
export function project(s,dt,skip=false){
 const f=s.film;
 if(!f)return;
 f.time=skip?f.m.duration:Math.min(f.time+dt,f.m.duration);
 if(!f.dealt&&f.time>=f.m.contact){
   f.dealt=true;const a=s.heroes[f.i];hit(s,f.i,a.burst,3);
   if(a.type==='cure')heal(s,34);
   note(s,f.m.name);
 }
 if(f.time>=f.m.duration){s.film=null;if(!s.life)next(s);}
}
function connect(s,i,o){
 const a=s.heroes[i],skill=o.k===2;
 if(skill&&o.step===0){
   if(o.parry){
    s.parry=false;s.shattered++;s.smash=s.t+6.55;s.vulnerable=s.t+2.65;s.bite=s.t+2.5;
    note(s,'打断成功  ·  伤害 +35%',1.6);
   }
   if(a.type==='break')s.vulnerable=Math.max(s.t,s.vulnerable)+2;
   if(a.type==='cure')heal(s,13);
   if(a.type==='relay')s.heroes[1-i].cd-=2;
   if(a.gift===2)heal(s,6);
 }
 hit(s,i,skill?a.power/o.m.events.length:a.base,o.k);
 o.step++;
}
export function defend(s,dt){
 if(s.film){project(s,dt);return;}
 if(s.phase==='gap'){s.t+=dt;if(s.t>=s.resume){s.wave++;spawn(s);}return;}
 if(s.phase!=='play')return;
 s.t+=dt;
 while(s.floaters[0]?.t<s.t-.89)s.floaters.shift();
 for(let i=0;i<2;i++){
  const a=s.heroes[i];
  if(!a.action&&s.t>=a.next)wind(s,i,1);
  const o=a.action;
  if(!o)continue;
  o.age+=dt*o.rate;
  while(o.step<o.m.events.length&&o.age>=o.m.events[o.step])connect(s,i,o);
  if(o.age>=o.m.duration)a.action=null;
  if(!s.life){next(s);return;}
 }
 const heavy=s.t>=s.smash&&!s.parry;
 if(heavy||s.t>=s.bite&&!warning(s)&&!s.parry&&s.t>=s.vulnerable){
  const n=Math.round(waves[s.wave][heavy?3:2]*(s.hard?1.44:1));
  s.hp=Math.max(0,s.hp-n);s.hitSelf=s.t;s.bite=s.t+2.75;
  s.floaters.push({t:s.t,value:'−'+n,ally:true,i:1});
  if(heavy){s.smash=s.t+6.15;note(s,'重钳落下　−'+n);}
  if(!s.hp){finish(s,false);return;}

 }
}

// Keep one reachable good gate per row. Each row has a crossing time, not a frame index.
export function route(random=Math.random){
 const s={...ticket(1),lane:1,target:1,cargo:4,chain:0,best:0,row:0,rows:[],hit:-1,good:true};
 let t=.85;
 for(let j=0;j<21;j++){
   t+=1.67-.033*j;
   const a=Math.floor(random()*3),b=(a+1+Math.floor(random()*2))%3,c=3-a-b;
   const gates=[];
   gates[a]=j%5===3?'×2':'+'+(2+Math.floor(4*random()));
   gates[b]=j%4===1?'+2':j%4===2?'÷2':'−'+(3+j%4);
   gates[c]=j%3===0?'·':j%3===1?'−5':'+1';
   s.rows.push({t,gates});
 }
 s.end=t+1;return s;
}
export function sail(s,dt){
 if(s.phase!=='play')return;
 const old=s.t;s.t+=dt;
 const start=s.lane,at=t=>start+Math.sign(s.target-start)*Math.min(Math.abs(s.target-start),Math.max(0,t-old)*5.25);
 s.lane=at(s.t);
 while(s.row<s.rows.length&&s.t>=s.rows[s.row].t){
   const r=s.rows[s.row++],g=r.gates[Math.round(at(r.t))],op=g[0],v=+g[1];
   s.hit=r.t;s.good=op==='+'||op==='×';
   if(s.good){s.chain++;s.best=Math.max(s.best,s.chain);}else s.chain=0;
   s.cargo=Math.min(99,Math.max(0,op==='+'?s.cargo+v:op==='×'?s.cargo*v:op==='÷'?Math.floor(s.cargo/v):op==='−'?s.cargo-v:s.cargo));
   if(s.good)s.score+=s.cargo+10*s.chain;
   note(s,g==='·'?'安全通过':g+'　'+(s.chain>1?s.chain+' 连携':''),.73);
   if(!s.cargo){finish(s,false);return;}
 }
 if(s.t>=s.end){s.score+=s.cargo*10;finish(s,s.cargo>=40);}
}

// A blade passes the jumper, then reaches the wall. The sight predicts both contacts.
export const jumpTime=s=>1.49-.025*s.floor;
const bounce=(s,t)=>{
 const u=Math.max(0,t-s.beat)/jumpTime(s)%1;
 return 4*u*(1-u);
};
export const leap=s=>s.t<s.beat?s.landing*(1-((s.t-s.last)/.17)**2):bounce(s,s.t);
export function tower(){
 return {...ticket(2),floor:0,beat:0,combo:0,best:0,hearts:3,blade:null,ready:0,last:-2};
}
export function plate(s,t=s.t){return s.floor>=3&&s.floor%3!==1?Math.sin(t*(3.27+.057*s.floor)+s.floor*2.31):null;}
export function aim(s){
 const y=bounce(s,s.t+.11),armor=plate(s,s.t+.21);
 return y<.62?'低':armor!==null&&Math.abs(armor)<.33?'挡':'准';
}
export function throwBlade(s){
 if(s.blade||s.phase!=='play'||s.t<s.ready)return false;
 s.blade={t:s.t,aim:aim(s)};return true;
}
export function climb(s,dt){
 if(s.phase!=='play')return;
 s.t+=dt;
 if(s.blade&&s.t-s.blade.t>=.21){
  const good=s.blade.aim==='准';
  const armor=s.blade.aim==='挡';
  s.blade=null;s.last=s.t;s.good=good;
  if(good){
   s.landing=Math.max(0,bounce(s,s.t)-1/1.83);
   s.floor++;s.combo++;s.best=Math.max(s.best,s.combo);s.score+=38+s.combo*24;
   if(s.floor%4===0)s.score+=120+s.combo*20;
   s.beat=s.t+.17;s.ready=s.beat;
   note(s,s.combo+' 连击',.54);
   if(s.floor===12)finish(s,true);
  }else{
   s.hearts--;s.combo=0;s.ready=s.t+.42;
   note(s,armor?'护板挡住了':'等角色跳高再出手',.7);
   if(!s.hearts)finish(s,false);
  }
 }
 if(s.t>=36&&s.phase==='play')finish(s,false);
}
