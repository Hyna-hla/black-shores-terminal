import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../assets/atlas/patrol.cjs';
import G from '../assets/atlas/tidepack.cjs';
import {gardenAction} from '../assets/atlas/farm.cjs';
import {encode,decode} from '../assets/atlas/voyage.cjs';

const id='qingxiao',time=1_800_000_000_000;
const base=()=>({...G.read({},id),patrol:P.fresh(54)});
const build=p=>G.patrolBuild(p,id);
const session=(p,opts={},roll=.1,now=time)=>G.change(p,id,[],
  {op:'patrol',rev:p.rev,at:now,dest:-1,tape:[],...opts},()=>roll,now);
const run=(s,n,dir=0)=>{for(let i=0;i<n;i++)P.step(s,dir);};
const clearFirst=p=>{
  const s=P.create(build(p),p.patrol,false),tape=[];
  while(!s.end&&s.tick<3500){
    const h=s.hero,delta=a=>Math.hypot(h.x-a.x,h.y-a.y);
    const a=s.enemies.filter(a=>a.hp&&!a.shell&&!P.shielded(s,a)).sort((a,b)=>delta(a)-delta(b))[0];
    const d=delta(a)>33?P.heading(a.x-h.x,a.y-h.y):0;
    P.step(s,d);
    if(tape.at(-2)===d)tape[tape.length-1]++;else tape.push(d,1);
  }
  assert.equal(s.end,'clear');
  return {s,tape};
};
test('a real first crossing grants the next weapon slot, safely replays once and survives backup',()=>{
  const p=base(),{s,tape}=clearFirst(p);
  let writes=0,saved={plots:Array(18).fill(null),stock:[0,0,0],tidepacks:{[id]:p}};
  const cmd={op:'patrol',at:time,tape,rev:0,dest:1};
  const send=op=>gardenAction(saved,v=>{saved=v;writes++;},'tune',id,op,time,id);
  assert.ok(send({...cmd,dest:4}).error);
  assert.ok(send({...cmd,tape:[1,P.limit+1]}).error);
  assert.ok(send({...cmd,tape:[1,2,30,1]}).error);
  assert.equal(writes,0);
  const res=send(cmd);
  assert.equal(res.receipt.won,true);
  const pack=saved.tidepacks[id],game=pack.patrol;
  assert.equal(game.area,1);assert.deepEqual(game.kit,s.p.kit);
  assert.equal(game.kit.length,2);assert.equal(pack.dust,p.dust+s.dust);
  assert.equal(game.boost[0],22);assert.deepEqual(pack.items,p.items);
  assert.ok(send(cmd).error);assert.equal(writes,1);
  assert.deepEqual(decode(encode(saved)).data.tidepacks[id],pack);
  const corrupted=JSON.parse(encode(saved));
  corrupted.data.tidepacks[id].patrol.kit=[1,1];
  assert.throws(()=>decode(JSON.stringify(corrupted)));
  assert.equal(G.read(saved,'aya').patrol,undefined);
});
test('elemental weapons resolve overkill together without slot priority or double drops',()=>{
  const p=base(),r=p.patrol;
  r.marks[0]=P.winBit(0);
  const w=P.weapon(r,0,1,2);r.kit.push(w.id);
  const check=()=>{
    const s=P.create(build(p),r);
    const target=s.enemies[3];target.hp=1;
    s.hero.x=131;s.hero.y=54;P.step(s,1);run(s,7);
    const hits=s.events.filter(e=>e.kind==='hit'&&e.y===target.y);
    assert.equal(hits.length,2);
    assert.deepEqual(hits.map(e=>e.weak),[true,false]);
    assert.equal(s.earned[0],target.gain);
    assert.equal(s.events.filter(e=>e.kind==='break'&&!e.shell).length,1);
    assert.equal(s.p.bag.length,3);return s.totals;
  };
  const a=check();r.kit.reverse();assert.deepEqual(check(),a);
});
test('the same fixed resource and enemy points respawn on schedule, including elapsed time outside the game',()=>{
  const p=base(),input=[1,46,0,145];
  const first=session(p,{tape:input,dest:-2}).p;
  const state=first.patrol;
  assert.equal(state.boost[0],2);assert.equal(state.boost[1],12);
  assert.ok(state.anchor);
  const early=P.create(build(first),state,true,time+5000);
  assert.equal(early.enemies[3].hp,0);assert.equal(early.enemies[0].hp,0);
  const later=P.create(build(first),state,true,time+46000);
  assert.equal(later.enemies[3].x,145);
  assert.equal(later.enemies[0].x,164);
  run(later,180);
  assert.equal(later.p.boost[0],4);assert.equal(later.p.boost[1],24);
  assert.deepEqual(state.boost,[2,12,0,0]);
});
test('quality increases the count and pool of distinct random affixes. Sharpening never rerolls them',()=>{
  const p=base(),r=p.patrol;
  for(let q=0;q<4;q++){
    const seen=new Set();
    for(let i=0;i<300;i++){
      const w=P.weapon(r,1,2,q);
      const ids=w.mods.map(m=>m[0]);seen.add(ids.join('.'));
      assert.equal(new Set(ids).size,q+1);
      assert.ok(ids.some(k=>k>=3*q));
      assert.ok(w.mods.every(m=>Number.isFinite(P.strength(w,m))));
      r.bag.pop();
    }
    assert.ok(seen.size>3);
  }
  const ws=[0,1,2,3].map(q=>P.weapon(r,3,1,q));
  const fuel=ws.slice(0,3).map(a=>a.id);
  const before=structuredClone(p);
  assert.ok(session(p,{forgeId:1,materials:[1,2,3]}).error);
  assert.ok(session(p,{forgeId:1,materials:[2,2,3]}).error);
  const a=session(p,{forgeId:1,materials:fuel},.199999),b=session(p,{forgeId:1,materials:fuel},.2);
  assert.equal(a.forge.success,true);assert.equal(a.p.peak,1);
  assert.equal(P.find(a.p.patrol,1).plus,1);
  assert.deepEqual(P.find(a.p.patrol,1).mods,P.find(r,1).mods);
  assert.equal(b.forge.success,false);assert.equal(P.find(b.p.patrol,1),undefined);
  assert.deepEqual(b.p.patrol.kit,[ws[3].id]);assert.equal(b.p.patrol.bag.length,1);
  assert.deepEqual(b.p.items,p.items);assert.deepEqual(p,before);
  assert.ok(!P.eligible(a.p.patrol,P.find(a.p.patrol,1)).length);
});
test('fresh gear uses independent 20 percent forged stock, no stranded account after last loss',()=>{
  let p=base();
  for(let i=0;i<3;i++)p=session(p,{supply:true}).p;
  const old=p.patrol.kit[0];
  const res=session(p,{forgeId:old,materials:[2,3,4]},.5);
  assert.equal(res.p.dust,12);
  assert.equal(res.p.patrol.bag.length,1);
  assert.ok(!P.find(res.p.patrol,old));
  assert.ok(P.valid(res.p.patrol));
  assert.ok(session(p,{tape:[20,2],forgeId:1,materials:[2,3,4]}).error);
});
test('map HP and real attack growth at repeated fixed points',()=>{
  const p=base(),{tape}=clearFirst(p);
  const next=session(p,{tape,dest:1}).p;
  const a=P.create(build(next),next.patrol);
  assert.equal(P.scale(0,1).boss,960);
  assert.equal(a.enemies.at(-1).life,216000);
  assert.equal(a.enemies[3].life,2450);
  const farm=session(next,{dest:0},.5,time+100000).p;
  const again=session(farm,{tape:[1,38,0,120],dest:1},.5,time+100001).p;
  assert.ok(P.create(build(again),again.patrol).stats.atk>a.stats.atk);
  assert.equal(again.patrol.kit.length,2);
});
test('guard and boss power track their own max HP across all islands and tides, separate from loot',()=>{
  const p=base();
  let last=0;
  for(let cycle=1;cycle<=P.maxCycle;cycle++)for(let area=0;area<P.zones.length;area++){
    const s=P.create(build(p),{...p.patrol,area,cycle});
    const first=s.enemies[3],boss=s.enemies.at(-1);
    assert.ok(boss.power>last);last=boss.power;
    assert.equal(boss.power,P.scale(area,cycle).bossDamage);
    assert.ok(Math.abs(boss.power-boss.life*54/960)<=.51);
    for(const a of s.enemies.slice(3,-1)){
      assert.ok(Number.isSafeInteger(a.power)&&a.power<boss.power);
      assert.ok(Math.abs(a.power-a.life*29/142)<=.51);
    }
    assert.ok(s.enemies.slice(0,3).every(a=>a.power===0));
    if(cycle===1&&area===1){
      assert.deepEqual([first.life,first.power,first.gain],[2450,500,18]);
      assert.deepEqual([boss.life,boss.power,boss.gain],[216000,12150,810]);
      assert.equal(s.enemies[0].gain,2700);
      assert.equal(P.gainText(2,s.enemies[1].gain),'42.25');
    }
  }
});
test('actual unblocked strikes use max HP even on a wounded boss and respect armour and ward',()=>{
  const p=base(),r=p.patrol;
  r.area=1;r.marks[0]=P.winBit(0);r.marks[1]=P.winBit(1)-1;
  r.kit.push(P.weapon(r,1,1,1).id);
  for(const [ward,red,damage] of [[0,3,9113],[0,4,9113],[4,3,7290]]){
    const loadout=build(p);loadout.set[1]=ward;
    r.boost[1]=12+red*2700;
    const s=P.create(loadout,r),a=s.enemies.at(-1),h=s.hero;
    Object.assign(h,{x:a.x-30,y:a.y,started:true});
    s.cd=1000;
    a.hp=100;a.cd=0;
    P.step(s,0);assert.ok(a.wind);
    const before=h.hp;run(s,a.wind);
    assert.equal(s.events.find(e=>e.kind==='hurt').n,damage);
    assert.equal(h.hp,Math.max(0,before-damage));
    assert.equal(s.end,damage>=before?'lost':'');
    if(!h.hp)assert.deepEqual(s.fatal,{n:damage,boss:true});
  }
});
test('an early red node can be harvested while guards are alive and the gain replays exactly',()=>{
  const p=base(),{tape}=clearFirst(p);
  const next=session(p,{tape,dest:1}).p;
  const s=P.create(build(next),next.patrol);
  const before=s.stats.life,route=[];
  while(!s.end&&s.tick<600&&!s.earned[1]){
    const h=s.hero,ore=s.enemies[0];
    const warn=s.enemies.some(a=>a.wind&&a.wind<=8&&P.danger(a,h.x,h.y));
    const d=warn&&!h.evadeCd?P.evadeCode+13:Math.hypot(h.x-ore.x,h.y-ore.y)>6?P.heading(ore.x-h.x,ore.y-h.y):0;
    P.step(s,d);route.push(d,1);
  }
  assert.equal(s.stats.life-before,2700);assert.equal(P.left(s),4);
  assert.deepEqual(P.replay(build(next),next.patrol,route,-1).p,s.p);
  assert.ok(P.valid(s.p));
});
test('later tides retain all six slots and keep the next guardian above the last',()=>{
  const p=base(),r=p.patrol;
  r.marks=P.zones.map((_,z)=>P.winBit(z));
  for(let i=1;i<=5;i++)r.kit.push(P.weapon(r,i,i%4,3).id);
  const next=session(p,{dest:5}).p.patrol;
  assert.equal(next.cycle,2);assert.deepEqual(next.kit,r.kit);
  let hp=0;
  for(let cycle=1;cycle<=P.maxCycle;cycle++)for(let z=0;z<5;z++){
    const n=P.scale(z,cycle).boss;
    assert.ok(Number.isSafeInteger(n)&&n>hp);hp=n;
  }
  const s=P.create(build(p),next);
  s.hero.x=125;s.hero.y=48;
  P.step(s,1);run(s,7);
  assert.equal(Object.keys(s.totals).length,6);
  assert.ok(P.valid(s.p));
});
test('only a last-moment dodge ending inside melee can deal counter damage',()=>{
  const p=base();
  function attempt(window,dir=0){
    const s=P.create(build(p),p.patrol),h=s.hero,a=s.enemies[3];
    Object.assign(h,{started:true,x:128,y:53});
    a.cd=0;s.cd=1000;
    P.step(s,0);assert.ok(a.wind>window);
    run(s,a.wind-window);
    if(window){P.step(s,P.evadeCode+dir);run(s,window-1);}
    return s;
  }
  const idle=attempt(0),early=attempt(11),onTime=attempt(10,1),out=attempt(10);
  assert.equal(out.counters,0);assert.equal(out.counterDamage,0);
  assert.ok(out.hero.evadeCd<early.hero.evadeCd);
  assert.ok(idle.hero.hp<idle.stats.life);
  assert.equal(early.counters,0);assert.equal(early.hero.hp,early.stats.life);
  assert.equal(onTime.counters,1);assert.equal(onTime.hero.hp,onTime.stats.life);
  assert.ok(!P.danger(onTime.enemies[3],onTime.hero.x,onTime.hero.y));
  assert.ok(onTime.hero.evadeCd<early.hero.evadeCd&&onTime.counterDamage>0);
  P.step(onTime,P.evadeCode+1);
  assert.equal(onTime.events.filter(e=>e.kind==='evade').length,1);
});
test('journal replays a directional dash and a main-hand swap without resetting cooldown',()=>{
  const p=base(),r=p.patrol;
  r.marks[0]=P.winBit(0);
  const w=P.weapon(r,1,1,1);r.kit.push(w.id);
  const s=P.create(build(p),r);
  run(s,17,1);const remaining=s.cd;assert.ok(remaining>1);
  assert.ok(P.act(s,20,w.id));assert.equal(s.cd,remaining);
  P.step(s,P.evadeCode+3);run(s,64);
  const tape=[1,17,20,w.id,P.evadeCode+3,1,0,64];
  const saved=P.replay(build(p),r,tape,-1);
  for(const key of ['p','hero','totals','cd','counters'])assert.deepEqual(saved[key],s[key]);
  assert.equal(P.replay(build(p),r,[P.evadeCode,2],-1),null);
  assert.equal(P.replay(build(p),r,[P.evadeCode+17,1],-1),null);
});
test('six equipped blades start together, hit once per shared interval and never add a delayed projectile',()=>{
  const p=base(),r=p.patrol;
  r.marks=P.zones.map((_,z)=>P.winBit(z));
  r.kit=[0,1,2,3,4,5].map(k=>P.weapon(r,k,k%4,3,3).id);
  // Unequal attack-speed rolls contribute to one party clock.
  P.find(r,r.kit[2]).mods=[[1,110],[0,94],[2,80],[9,110]];
  const s=P.create(build(p),r),period=P.cooldown(s.stats,r);
  assert.ok(period<45);
  Object.assign(s.hero,{x:109,y:53,started:true});
  Object.assign(s.enemies[3],{hp:1e8,life:1e8,cd:900});
  const starts=[],contacts=[];
  for(let i=1;i<=4*period;i++){
    P.step(s,0);
    if(s.events.some(e=>e.kind==='attack')){
      starts.push(i);assert.equal(s.active.length,6);
      assert.ok(s.active.every(m=>m.age===1&&m.beat===starts.length));
    }
    const hits=s.events.filter(e=>e.kind==='hit');
    if(hits.length){
      contacts.push(i);assert.deepEqual(hits.map(e=>e.k).sort(),[0,1,2,3,4,5]);
    }
    s.events.length=0;
  }
  assert.deepEqual(starts,[0,1,2,3].map(j=>1+period*j));
  assert.deepEqual(contacts,[0,1,2,3].map(j=>P.contact+period*j));
});
test('every blade and monster uses the same reach for initiating, contact, secondary hits and recall',()=>{
  const p=base();
  function scene(k,kind,offset){
    const r=P.fresh(96);r.kit=[P.weapon(r,k,1,3,3).id];
    const s=P.create(build(p),r),h=s.hero;
    const a=kind==='b'?s.enemies.at(-1):s.enemies[3];
    s.p.marks[0]=P.winBit(0)-1;
    Object.assign(a,{kind,cd:0,hp:10000,life:10000});
    Object.assign(h,{started:true,x:a.x-P.melee-offset,y:a.y});
    return {s,h,a};
  }
  assert.ok(P.arms.length>6);
  for(let k=0;k<P.arms.length;k++)for(const kind of ['c','f','a','b']){
    const far=scene(k,kind,.01);P.step(far.s,0);
    assert.equal(far.a.wind,0);assert.equal(far.s.active.length,0);
    const {s,h,a}=scene(k,kind,0);
    P.step(s,0);assert.ok(a.wind&&s.active.length===1);
    assert.equal(P.danger(a,h.x,h.y),true);
    assert.equal(P.danger(a,h.x-.01,h.y),false);
    const other=s.enemies[4];
    Object.assign(other,{x:h.x+P.melee+1,y:h.y,hp:10000,life:10000,wind:100,cd:100});
    run(s,P.contact-1);assert.ok(a.hp<10000);assert.equal(other.hp,10000);
    const target=scene(k,kind,-.5);
    P.step(target.s,0);
    target.h.x-=2;
    run(target.s,target.a.wind);
    assert.equal(target.a.hp,10000);assert.equal(target.h.hp,target.s.stats.life);
    assert.ok(!target.s.events.some(e=>e.kind==='hit'));
  }
  const {s,h,a}=scene(0,'a',.5);
  h.charge=100;h.walking=true;
  P.step(s,0);assert.ok(h.recall);assert.equal(a.hp,a.life);
});
test('expanded drops, exchange and old affix indices round-trip without changing a weapon',()=>{
  const p=base(),r=p.patrol;
  const old=P.find(r,1);old.mods=[[3,107]];old.plus=4;
  const extra=P.weapon(r,P.arms.length-1,2,3,4);r.kit=[extra.id];
  const save={plots:Array(18).fill(null),stock:[0,0,0],tidepacks:{[id]:p}};
  assert.deepEqual(decode(encode(save)).data.tidepacks[id].patrol,r);
  p.dust=5000;let pack=p;
  for(let j=0;j<32;j++)pack=session(pack,{supply:true}).p;
  assert.ok(pack.patrol.bag.slice(2).some(w=>w.k>=6));
  assert.deepEqual(P.find(pack.patrol,1),old);
  const g=P.create(build(p),r).stats;
  assert.equal(P.cooldown(g,{...r,kit:[old.id]}),45);
  r.bag.at(-1).k=P.arms.length;assert.equal(P.valid(r),false);
});
test('boss transitions preserve the current tell and expose a distinct dodge route on every island',()=>{
  for(let z=0;z<5;z++){
    const p=base(),r=p.patrol;r.area=z;r.marks[z]=P.winBit(z)-1;
    const s=P.create(build(p),r),a=s.enemies.at(-1);
    Object.assign(s.hero,{started:true,x:a.x-30,y:a.y,inv:300});
    Object.assign(a,{hp:5001,life:10000,cd:0});
    P.step(s,0);const locked=structuredClone(a.areas);
    run(s,7);assert.ok(a.enraged);assert.deepEqual(a.areas,locked);
    s.cd=500;
    run(s,a.wind);
    for(let i=0;i<220&&!a.wind;i++)P.step(s,0);
    assert.ok(a.wind>0);assert.equal(a.areas.length,[2,3,1,2,1][z]);
    assert.ok(P.danger(a,a.tx,a.ty));
    assert.ok(!P.danger(a,a.x-P.melee-.01,a.y));
    assert.equal(P.danger(a,a.x,a.y-20),z===0||z===1||z===4);
    assert.equal(P.danger(a,a.x+23,a.y),z===3||z===4);
  }
});
