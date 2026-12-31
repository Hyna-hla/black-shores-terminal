import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {withHeadlessPage} from '../tools/lib/chrome-cdp.mjs';
import {actorBundle} from '../tools/lib/stage-atlas.mjs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
const root=fileURLToPath(new URL('../',import.meta.url));
const src=name=>readFileSync(join(root,'apps/desktop/src',name),'utf8');
const edge=['PROGRAMFILES(X86)','PROGRAMFILES','LOCALAPPDATA'].map(key=>join(process.env[key]||'','Microsoft/Edge/Application/msedge.exe')).find(p=>existsSync(p));

const window={};
for(const file of ['tide-abyss.js','tide-order.js'])runInNewContext(src(file),{window},{filename:file});
const A=window.TideAbyss,T=window.TideOrder;
const plain=value=>JSON.parse(JSON.stringify(value));
const heroes=['pierce','concert'].map(cls=>({cls,qName:'skill',name:cls}));
const battle=(growth,opts={})=>T.setup({heroes,growth,...opts});
const funded=(seed=23)=>{
  const s=A.fresh(seed);
  for(const k of Object.keys(s.wallet))s.wallet[k]=10000;
  return s;
};
const custom=(s,slot,set=0,main='atk',subs=['crit','cd'])=>A.customize(s,{slot,set,main,subs});
const stock=(s,set,slots=[0,1,2,3,4],quality=1)=>{
  for(const i of slots){s.gear[set*5+i]=quality;A.engrave(s,i,set)}
  return s;
};
function maxBuild(set=0,seed=54321){
  const s=stock(funded(seed),set,undefined,2);
  s.ranks.fill(6);
  for(let i=0;i<5;i++){
    const item=s.forge[i];
    while(item.plus<15)A.enhance(s,i,true);
    A.enchant(s,i,i===4?'break':'crit');
    const r=custom(s,i,i===4?2:0,i===4?'break':'atk');
    for(let n=0;n<5;n++)A.levelRelic(s,r.id);
  }
  return A.decode(A.encode(s));
}
const sameAfterError=(s,op)=>{
  const before=A.encode(s);
  assert.throws(op);
  assert.equal(A.encode(s),before,'rejection must not consume resources, pieces or RNG');
};

test('no starter currency, victory-only sources, first clears, repeats and floor locks',()=>{
  const s=A.fresh(123);
  assert.ok(Object.values(s.wallet).every(n=>n===0));
  for(const mode of ['harbor','elite','abyss','endless'])assert.equal(A.settle(s,mode,1,false),null);
  sameAfterError(s,()=>A.draw(s,1));sameAfterError(s,()=>A.pillar(s));
  sameAfterError(s,()=>A.settle(s,'abyss',2,true));
  sameAfterError(s,()=>A.settle(s,'endless',0,true,1));
  for(const mode of ['harbor','elite','abyss']){
    const first=A.settle(s,mode,1,true);
    const repeat=A.settle(s,mode,1,true);
    assert.equal(first.first,true);assert.equal(repeat.first,false);
    for(const k of ['tickets','crystals'])assert.ok(first.wallet[k]>repeat.wallet[k]&&repeat.wallet[k]>0);
    assert.ok(first.relic&&repeat.relic);
  }
  assert.equal(s.cleared,1);assert.equal(s.wallet.pillars,2);
  const h=A.fresh(37);
  A.settle(h,'harbor',0,true);
  assert.equal(A.draw(h,1,10).length,10);
  assert.equal(h.wallet.tickets+h.wallet.crystals,0);
  sameAfterError(h,()=>A.draw(h,1,10));
  sameAfterError(h,()=>A.draw(h,3,1));
});

test('exact base distribution and the full 70–80 soft/hard pity ramp',()=>{
  for(const n of [1,2,69,70,71,72,73,74,75,76,77,78,79,80]){
    const counts=[0,0,0,0,0,0];
    for(let i=0;i<10000;i++){
      const p={misses:n-1,guaranteed:false,losses:0};
      const hit=A.pityRoll(p,false,(i+.5)/10000,.9);
      counts[hit.stars]++;
      assert.equal(p.misses,hit.stars===5?0:n);
    }
    const five=n===80?10000:60+600*Math.max(0,n-69);
    assert.deepEqual(counts.slice(3),[10000-five-(n===80?0:510),n===80?0:510,five]);
  }
  const p=A.fresh(2).pity[1];
  assert.equal(A.pityRoll(p,true,.005999,.499999).up,true);
  assert.equal(A.pityRoll(p,true,.006,.1).stars,4);
  assert.equal(A.pityRoll(p,true,.057,.1).stars,3);
  assert.equal(A.pityRoll(p,true,0,.5).up,false);
});

test('forced 80/160, exact 50/50, captured radiance and shared themed pity only',()=>{
  const p=A.fresh(1).pity[1],gold=[];
  for(let n=1;n<=400;n++){
    const hit=A.pityRoll(p,true,.999999,.999999);
    if(hit.stars===5)gold.push([n,hit.reason,hit.up]);
  }
  assert.deepEqual(gold,[[80,'未命中 UP',false],[160,'大保底',true],[240,'未命中 UP',false],
    [320,'大保底',true],[400,'捕获明光',true]]);
  assert.deepEqual(plain(p),{misses:0,losses:0,guaranteed:false});
  const s=funded(90702);
  let upCount=0;
  for(let i=0;i<1000;i++)upCount+=Number(A.pityRoll(A.fresh(1).pity[1],true,0,(i+.5)/1000).up);
  assert.equal(upCount,500);
  s.pity[1].misses=79;
  const before=A.encode(s);
  A.draw(s,0,10);
  assert.deepEqual(plain(s.pity[1]),JSON.parse(before).pity[1]);
  s.pity[1].guaranteed=true;s.pity[1].losses=1;
  const [up]=A.draw(s,2);
  assert.equal(up.id,1);assert.equal(up.at,80);assert.equal(up.reason,'大保底');
  let distance=0;
  for(let i=0;i<3000;i++){
    const pool=1+(i%2),[h]=A.draw(s,pool);
    assert.ok(h.at<=80);
    assert.ok(++distance<=160);
    if(h.up){assert.equal(h.id,pool-1);distance=0}
    if(!h.up)assert.notEqual(h.id,pool-1);
  }
  assert.equal(s.history.length,120);assert.equal(s.history[0].number,s.pulls);
  A.validate(s);
});

test('all 12 combat cores change stats at every rank, duplicate overflow and targeted fragments',()=>{
  assert.equal(A.cores.length,12);assert.equal(A.materials.length,3);
  for(let id=0;id<12;id++){
    const s=funded(800+id),cost=id<6?12:4;
    let last=A.stats(s);
    for(let rank=0;rank<=6;rank++){
      const dust=s.wallet.dust;
      for(let k=0;k<3;k++)A.exchange(s,'shard',id);
      assert.equal(dust-s.wallet.dust,3*cost);
      assert.equal(s.shards[id],0);assert.equal(s.ranks[id],rank);
      const next=A.stats(s);
      const [,k,n]=A.cores[id];
      const milestone=rank%2?{}:A.cores[id][3+rank/2];
      for(const stat of new Set([k,...Object.keys(milestone)])){
        assert.equal(next[stat]-last[stat],(k===stat?n:0)+(milestone[stat]||0));
      }
      assert.ok(next.active);last=next;
    }
    sameAfterError(s,()=>A.exchange(s,'shard',id));
  }
  const s=funded(317);
  for(let rank=0;rank<=7;rank++){
    Object.assign(s.pity[1],{misses:79,guaranteed:true,losses:1});
    const [item]=A.draw(s,1);
    assert.equal(item.rank,Math.min(6,rank));assert.equal(item.dust,rank===7?60:0);
  }
  s.ranks.fill(6);s.wallet.dust=0;
  for(let k=0;k<50;k++){
    const d=s.wallet.dust,h=A.draw(s,0,10);
    assert.equal(s.wallet.dust-d,h.reduce((v,r)=>v+(r.stars===5?60:r.stars===4?12:0),0));
  }
  for(const k of ['tickets','protection','modules']){
    const n=s.wallet[k],dust=s.wallet.dust;A.exchange(s,k);
    assert.equal(s.wallet[k],n+1);assert.equal(s.wallet.dust,dust-A.shop[k]);
  }
  s.wallet.dust=0;sameAfterError(s,()=>A.exchange(s,'tickets'));
  sameAfterError(s,()=>A.exchange(s,'__proto__'));
});

test('pillars prioritize clear credits, drop all 20 pieces and never downgrade primordials',()=>{
  const s=funded(659);
  s.wallet.pillars=1;
  const slots=new Set(),sets=new Set(),qualities=new Set();
  for(let i=0;i<500;i++){
    const previous=s.gear.slice(),ore=s.wallet.ore,orbs=s.wallet.orbs;
    const {slot,set,quality,duplicate,relic}=A.pillar(s);
    const index=set*5+slot;
    slots.add(slot);sets.add(set);qualities.add(quality);
    assert.equal(s.wallet.orders,10000-i);assert.equal(s.wallet.pillars,0);
    assert.equal(s.gear[index],Math.max(previous[index],quality));
    assert.equal(s.wallet.ore-ore,duplicate?55:28);assert.equal(s.wallet.orbs,orbs+1);
    assert.equal(!!relic,i<400);
    if(relic)assert.equal(new Set([relic.main,...relic.subs]).size,5);
  }
  assert.equal(slots.size,5);assert.equal(sets.size,4);assert.equal(qualities.size,2);
  assert.ok(s.gear.every(Boolean));assert.equal(s.relics.length,400);A.validate(s);
  sameAfterError(s,()=>custom(s,0));
});

test('2 / 3 / 5 effects for all four armament sets require the equipped slot count',()=>{
  const effects=[['break','follow','delay'],['skill','free','advance'],['charge','burst','teamCharge'],['hp','counter','burstShield']];
  for(let set=0;set<4;set++){
    const s=A.fresh(2);s.gear.fill(1);
    for(let i=0;i<5;i++){
      const before=A.stats(s);A.engrave(s,i,set);
      const after=A.stats(s);assert.equal(after.armCounts[set],i+1);
      const step=[2,3,5].indexOf(i+1);
      if(step!==-1){
        const k=effects[set][step];assert.ok(after[k]>before[k],A.arms[set][0]+' · '+k);
      }
    }
    const full=A.stats(s);
    A.engrave(s,0,(set+1)%4);
    assert.ok(A.stats(s)[effects[set][2]]<full[effects[set][2]]);
  }
});

test('forge +0..15, worst-case blessing, protected failures, engraving and separate damage product',()=>{
  const s=stock(funded(),0,[0,1]),item=s.forge[0];
  A.enchant(s,0,'cd');
  for(let i=0;i<10;i++){
    assert.equal(A.forgeQuote(item).rate,100);assert.equal(A.enhance(s,0),true);assert.equal(item.plus,i+1);
  }
  // This legitimate seed puts a roll above 99%. Force every non-guaranteed attempt to fail.
  let bad=1;
  while(A.random({seed:bad})<.999)bad++;
  const protections=s.wallet.protection,ore=s.wallet.ore;
  s.seed=bad;assert.equal(A.enhance(s,0,true),false);
  assert.equal(s.wallet.ore,ore);assert.equal(s.wallet.protection,protections-1);
  assert.equal(item.bless,40);assert.equal(item.plus,10);assert.equal(A.forgeQuote(item).rate,100);
  s.gear[5]=2;A.engrave(s,0,1);
  assert.deepEqual(plain(item),{set:1,plus:10,bless:40,orb:'cd'});
  const untouched=plain(s.forge[1]);
  for(let level=10;level<15;level++){
    let attempts=0;
    while(item.plus===level){
      const chance=A.forgeQuote(item).rate,oldBless=item.bless;
      s.seed=bad;
      const ok=A.enhance(s,0);
      assert.ok(++attempts<=6);assert.equal(ok,chance===100);
      if(!ok)assert.equal(item.bless,oldBless+20);
    }
    assert.equal(item.bless,0);assert.equal(item.plus,level+1);
  }
  A.engrave(s,0,0);assert.equal(item.plus,15);assert.equal(item.orb,'cd');
  assert.deepEqual(plain(s.forge[1]),untouched);
  sameAfterError(s,()=>A.enhance(s,0));sameAfterError(s,()=>A.engrave(s,0,3));
  sameAfterError(s,()=>A.enchant(s,0,'not-a-stat'));
  const powered=battle(s),base=A.decode(A.encode(s));
  base.forge[0].plus=0;
  const normal=battle(base);
  const forecast=state=>T.forecast(T.plan(state,'q'),state.enemies[1]).amount;
  assert.ok(Math.abs(forecast(powered)-forecast(normal)*1.34)<1.3);
  assert.equal(A.stats(s).multiplier,1.34);
  A.enhance(s,1);assert.equal(A.stats(s).multiplier,1.34*1.01);
});

test('all seven mains, five free slots, 2+2, four-piece effects and valid grade thresholds',()=>{
  const s=funded();
  for(let i=0;i<5;i++){
    const r=custom(s,i,Math.floor(i/2));assert.equal(s.equipped[i],r.id);
  }
  const mixed=A.stats(s);
  assert.deepEqual(plain(mixed.echoCounts),[2,2,1,0]);assert.equal(mixed.crit,26);
  assert.ok(mixed.speed>=10);assert.equal(mixed.critEnergy,0);assert.equal(mixed.free,0);
  for(const i of [2,3])A.equipRelic(s,custom(s,i,0).id);
  assert.equal(A.stats(s).critEnergy,6);assert.equal(A.stats(s).echoCounts[0],4);
  for(const [set,key] of [[1,'free'],[2,'follow'],[3,'burstShield']]){
    const g=funded();
    for(let i=0;i<4;i++)custom(g,i,set);
    assert.ok(A.stats(g)[key]>0);
  }
  const names=['atk','hp','speed','crit','cd','break','charge'];
  for(const main of names){
    const g=funded();const r=custom(g,0,1,main,names.filter(k=>k!==main).slice(-2));
    const initial=A.values(r)[main],previous=A.stats(g)[main],start=g.wallet.essence;
    for(let level=4;level<=20;level+=4){
      const before=A.values(r);const k=A.levelRelic(g,r.id);
      assert.equal(A.level(r),level);
      assert.deepEqual(Object.keys(before).filter(key=>A.values(r)[key]>before[key]),[main,k]);
    }
    assert.equal(start-g.wallet.essence,80);
    assert.equal(A.values(r)[main],initial*4);assert.ok(A.stats(g)[main]>previous);
    sameAfterError(g,()=>A.levelRelic(g,r.id));
  }
  const sample={main:'atk',subs:['hp','break','charge','speed'],rolls:[]};
  assert.equal(A.grade(sample).rank,'C');
  sample.subs=['crit','cd','hp','break'];
  const seen=new Set();
  for(let i=0;i<=5;i++){seen.add(A.grade(sample).rank);sample.rolls.push(0)}
  assert.deepEqual([...seen],['C','B','A','S','ACE']);
  sample.rolls.pop();assert.equal(A.grade(sample).cv,44.8);
});

test('custom modules, dual-lock reroll preserves both upgraded lines, safe feeding and three-to-one',()=>{
  const s=funded(169),modules=s.wallet.modules;
  const r=custom(s,3,2,'speed');
  assert.equal(s.wallet.modules,modules-1);
  assert.deepEqual([r.set,r.slot,r.main,...r.subs.slice(0,2)],[2,3,'speed','crit','cd']);
  sameAfterError(s,()=>custom(s,0,1,'crit'));sameAfterError(s,()=>custom(s,2,2,'atk',['cd','cd']));
  sameAfterError(s,()=>A.reforge(s,r.id,['crit','cd']));
  r.locked=false;
  for(let i=0;i<5;i++)A.levelRelic(s,r.id);
  const v=A.values(r),before=r.subs.slice();
  sameAfterError(s,()=>A.reforge(s,r.id,['crit','crit']));
  A.reforge(s,r.id,['crit','cd']);
  const after=A.values(r);
  assert.equal(v.crit,after.crit);assert.equal(v.cd,after.cd);assert.equal(v.speed,after.speed);
  assert.equal(A.level(r),20);assert.ok(r.subs.some(k=>!before.includes(k)));A.validate(s);
  const extras=Array.from({length:5},()=>custom(s,3));
  const ids=extras.map(x=>x.id);
  extras.slice(0,4).forEach(x=>x.locked=false);
  sameAfterError(s,()=>A.salvage(s,[r.id]));
  sameAfterError(s,()=>A.salvage(s,[ids[0],ids[4]]));
  sameAfterError(s,()=>A.synthesize(s,[ids[0],ids[1],ids[0]],2));
  sameAfterError(s,()=>A.synthesize(s,[ids[0],ids[1],ids[4]],2));
  const result=A.synthesize(s,ids.slice(0,3),3);
  assert.equal(result.set,3);assert.equal(s.relics.length,4);
  const sand=s.wallet.essence;
  assert.equal(A.salvage(s,[ids[3]]),12);assert.equal(s.wallet.essence-sand,12);
  assert.equal(s.relics.length,3);assert.equal(s.equipped[3],r.id);A.validate(s);
});

// Captured from git 8144935:apps/desktop/src/tide-order.js before changing the rules.
// Include transient forecasts, ordering, intents, hits and full mutable state, not just win/loss.
const suites=['guard','swift','concert','burst','pierce'];
function trace(engine,hard,blessed) {
 const log=createHash('sha256');
 for(let i=0;i<5;i++)for(let j=0;j<5;j++){
  const heroes=[i,j].map((k,slot)=>({cls:suites[k],name:'P'+slot,qName:'skill'+k}));
  const s=engine.setup({hard,heroes,...(blessed?{blessBlade:1,blessShield:1,blessHp:35,blessCharge:25,chargeMultiplier:1.25}:{})});
  const record=x=>log.update(JSON.stringify(x)+'\n');
  record(s);
  for(let n=0;n<256&&!s.outcome;n++){
   const active=engine.queue(s)[0];
   if(n%4===1)engine.select(s,(s.target+1)%3);
   const a=active.ally?engine.plan(s,'1')||engine.plan(s,'2')||n%3&&engine.plan(s,'e')||engine.plan(s,'q'):engine.plan(s,'enemy');
   record([engine.queue(s).map(x=>x.uid),s.enemies.map(v=>engine.intent(s,v)),a.name,a.cmd,a.from.uid,a.target.uid]);
   if(active.ally)record(a.victims.map(v=>engine.forecast(a,v)));
   record(engine.hit(s,a));record(engine.advance(s));record(s);
  }
  if(!s.outcome)throw Error('timeout');
 }
 return log.digest('hex');
}
test('original combat transcripts for all 25 ordered class pairs × 2 modes × 2 blessing states',()=>{
  const golden=[
    '17cca5bc33c9161de748a478c4ab051ad673c691463f68da796d569ff110a775',
    'c0de186eee427ce0aea1c6e8a21a9b8f82629149349bfc8a052f61d5880dd771',
    'e17cdf319c5c5070301cb0f220eb8d950759806ca05c949e0a935795e61d3577',
    '2b4381d77a4ad3380e85d613ac292886f120a6aa63b6c09a02ced94b1434b938'
  ];
  const standalone={};
  runInNewContext(src('tide-order.js'),{window:standalone});
  for(const hard of [false,true])for(const blessed of [false,true]){
    const expected=golden.shift();
    for(const engine of [T,standalone.TideOrder,{...T,setup:opts=>T.setup({...opts,growth:A.fresh(97)})}]){
      assert.equal(trace(engine,hard,blessed),expected);
    }
  }
});

test('speed, skill economy, follow-up damage, boss delay, vulnerability, charge and burst shield act on real turns',()=>{
  const g=maxBuild();g.seed=1;
  const s=battle(g,{floor:6}),base=battle(null,{floor:6});
  const p=s.party[0],boss=s.enemies[1],initial=boss.at;
  assert.ok(p.interval<base.party[0].interval&&p.rate>1&&p.max>base.party[0].max);
  assert.equal(s.sp,4);
  const a=T.plan(s,'e'),preview=T.forecast(a,boss);
  assert.ok(a.free&&preview.crit&&preview.broke&&preview.follow>0);
  const baseline=T.forecast(T.plan(base,'e'),base.enemies[1]);
  assert.ok(preview.amount>baseline.amount*10&&preview.cut>baseline.cut);
  for(let i=0;i<10;i++)assert.deepEqual(T.forecast(T.plan(s,'e'),boss),preview);
  assert.equal(s.seed,1);assert.equal(g.seed,1);
  const hit=T.hit(s,a).find(h=>h.unit===boss);
  assert.equal(hit.amount,preview.amount);assert.equal(hit.follow,preview.follow);assert.equal(s.sp,5);
  assert.ok(p.at<10+p.interval&&boss.at>initial+boss.interval&&boss.fragile>0&&!boss.charged);
  assert.equal(p.energy,100);assert.equal(s.seed,a.nextSeed);assert.equal(T.hit(s,a).length,0);
  T.advance(s);
  const before=s.party.map(h=>h.shield),now=p.at;
  const ult=T.plan(s,'1');assert.ok(ult);
  T.hit(s,ult);
  assert.ok(s.party.every((h,i)=>h.shield>before[i]&&h.energy>0&&h.energy<=100));
  assert.equal(p.at,now);assert.equal(s.bursts,1);
});

test('shield counters do not consume a turn and cannot double-kill a boss on an area hit',()=>{
  const g=stock(funded(),3);
  const s=battle(g),v=s.enemies[1];v.at=0;v.hp=50;
  const a=T.plan(s,'enemy'),hits=T.hit(s,a);
  assert.equal(hits.length,2);assert.ok(hits.every(h=>h.blocked===40));
  assert.equal(a.counter,Math.round(145*(1+s.mods.atk/100)));assert.equal(v.hp,0);
  assert.equal(s.turns,0);assert.equal(s.kills,1);assert.notEqual(s.target,1);
  assert.equal(T.advance(s),'turn');
  const t=battle(g,{floor:4}),boss=t.enemies[1];boss.at=0;boss.hp-=100;
  t.party.forEach(p=>p.shield=0);
  const hp=boss.hp,move=T.plan(t,'enemy');T.hit(t,move);
  assert.ok(!move.counter&&boss.hp>hp&&boss.hp<=boss.max);
  const drain=battle(g,{floor:4}),vamp=drain.enemies[1];vamp.at=0;vamp.hp=100;
  drain.party.forEach(p=>{p.shield=0;p.hp=5});
  T.hit(drain,T.plan(drain,'enemy'));
  assert.equal(vamp.hp,103,'overkill and absorbed damage cannot be drained');
  const wipe=battle(g,{floor:1});
  wipe.enemies.forEach(v=>{v.hp=v.kind===2?1:0;v.at=0});
  wipe.party.forEach(p=>{p.shield=1;p.hp=1});
  T.hit(wipe,T.plan(wipe,'enemy'));
  assert.equal(T.queue(wipe).length,0);
  assert.equal(T.advance(wipe),'end');assert.equal(wipe.outcome.won,false);assert.equal(wipe.clearedWaves,0);
});

function fight(growth,opts={},retireAt=0){
  const s=battle(growth,opts),waves=[],seen=new Set();
  let crits=0,procs=0;
  for(let n=0;n<1800&&!s.outcome;n++){
    const current=T.queue(s)[0];
    const a=current.ally?T.plan(s,'1')||T.plan(s,'2')||T.plan(s,'e')||T.plan(s,'q'):T.plan(s,'enemy');
    assert.ok(a);
    if(!seen.has(s.wave)){seen.add(s.wave);waves.push(s.affix)}
    const hits=T.hit(s,a);
    for(const h of hits){
      assert.ok(Number.isFinite(h.amount)&&h.amount>=0);
      if(h.crit)crits++;if(h.follow)procs++;
    }
    assert.ok(s.sp>=0&&s.sp<=5);
    for(const unit of [...s.party,...s.enemies]){
      assert.ok(unit.hp>=0&&unit.hp<=unit.max);
      if(unit.ally)assert.ok(unit.energy<=100&&unit.shield<=180);
      else assert.ok(unit.armor<=unit.cap);
      for(const v of Object.values(unit))if(typeof v==='number')assert.ok(Number.isFinite(v)&&v>=0);
    }
    T.advance(s);
    if(retireAt&&s.endless&&s.clearedWaves===retireAt)T.advance(s,true);
  }
  assert.ok(s.outcome&&Number.isFinite(s.outcome.score));
  return {s,waves,crits,procs};
}
test('1–30 scaling, every multi-wave encounter, all affixes, endless withdrawal and defeat rewards',()=>{
  const g=maxBuild();let hp=0,procs=0;
  const affixes=new Set();
  for(let floor=1;floor<=30;floor++){
    const first=battle(g,{floor});
    assert.ok(first.enemies[1].max>hp);hp=first.enemies[1].max;
    const result=fight(g,{floor});const {s,waves}=result;
    assert.ok(s.outcome.won,'floor '+floor);assert.equal(s.clearedWaves,floor<11?2:3);
    assert.equal(waves.length,s.clearedWaves);for(const affix of waves)affixes.add(affix);
    assert.ok(result.crits>0);procs+=result.procs;
    const prize=A.settle(g,'abyss',floor,true);assert.ok(prize.first);assert.equal(g.cleared,floor);
  }
  assert.ok(procs>0);assert.equal(affixes.size,4);
  assert.equal(fight(null,{floor:30}).s.outcome.won,false);
  const {s,waves}=fight(g,{endless:true},5);assert.equal(s.clearedWaves,5);assert.equal(s.wave,6);assert.ok(s.outcome.won);
  assert.deepEqual(new Set(waves.slice(0,4)),affixes);assert.equal(waves[4],waves[0]);
  assert.equal(A.settle(g,'endless',0,true,s.clearedWaves).wallet.pillars,5);
  const loss=fight(g,{endless:true}).s;
  assert.ok(!loss.outcome.won&&loss.clearedWaves>0&&loss.wave===loss.clearedWaves+1);
  assert.equal(A.settle(g,'endless',0,false,loss.clearedWaves).wallet.pillars,loss.clearedWaves);
  assert.equal(g.bestWave,Math.max(5,loss.clearedWaves));
  const late=T.expedition(30,10000000,true);
  for(const val of Object.values(late))if(typeof val==='number')assert.ok(Number.isFinite(val)&&val>=0);
});

test('a fresh save can reach floor 30 solely on actual combat, loot, upgrades and repeat clears',()=>{
  for(const seed of [7677,9228,16983]){
    const g=A.fresh(seed);
    let made=0,runs=0;
    function reinvest(){
      while(g.wallet.pillars+g.wallet.orders>0)A.pillar(g);
      while(g.wallet.tickets||g.wallet.crystals>=A.PRICE)A.draw(g,1);
      for(const [i,piece] of g.forge.entries()){
        if(piece.set===null)continue;
        if(!piece.orb&&g.wallet.orbs)A.enchant(g,i,'crit');
        if(g.gear[i]&&piece.set!==0)A.engrave(g,i,0);
      }
      for(let k=0;k<100;k++){
        const items=g.forge.filter(p=>p.set!==null&&p.plus<15&&g.wallet.ore>=A.forgeQuote(p).cost);
        if(!items.length)break;
        const p=items.sort((a,b)=>a.plus-b.plus)[0];
        A.enhance(g,g.forge.indexOf(p),p.plus>=12&&g.wallet.protection>0);
      }
      while(g.wallet.modules){
        const i=made++%5;
        const r=custom(g,i,0,i===0?'speed':i===4?'charge':'atk');A.equipRelic(g,r.id);
      }
      for(const id of g.equipped)if(id){
        const r=g.relics.find(r=>r.id===id);
        while(r.rolls.length<5&&g.wallet.essence>=8+4*r.rolls.length)A.levelRelic(g,id);
      }
    }
    for(let floor=0;floor<=30&&runs<150;){
      const result=fight(g,{floor}).s;runs++;
      let wonFloor=floor;
      if(!result.outcome.won){
        wonFloor=Math.floor(floor*.55);
        const retry=fight(g,{floor:wonFloor}).s;runs++;
        assert.ok(retry.outcome.won,'repeat clear at '+wonFloor);
      }else floor++;
      A.settle(g,wonFloor?'abyss':'harbor',wonFloor,true);reinvest();
    }
    assert.equal(A.validate(g).cleared,30,'seed '+seed);
    assert.ok(made>=10&&g.pulls>=160);
  }
});

test('save round-trip continues both RNG streams and rejects corrupt references, non-finite data and stale schema',()=>{
  const a=funded(1234567);
  A.draw(a,1,10);A.pillar(a);const r=custom(a,2,2);
  A.levelRelic(a,r.id);A.levelRelic(a,r.id);
  const raw=A.encode(a),b=A.decode(raw);
  assert.equal(A.encode(b),raw);
  const limit=A.decode(raw);
  limit.nextId=Number.MAX_SAFE_INTEGER-1;
  const extra=custom(limit,2);
  assert.ok(!a.relics.some(x=>x.id===extra.id));A.validate(limit);
  for(const state of [a,b]){
    A.pillar(state);A.draw(state,2,10);A.levelRelic(state,r.id);
    A.enhance(state,state.forge.findIndex(item=>item.set!==null));A.settle(state,'harbor',0,true);
  }
  assert.equal(A.encode(a),A.encode(b));assert.deepEqual(plain(fight(a,{floor:8})),plain(fight(b,{floor:8})));
  for(const corrupt of [
    s=>s.seed=0,s=>s.version=2,s=>s.cleared=31,s=>s.gear[0]=7,s=>s.forge[2].plus=16,
    s=>s.wallet.ore=-1,s=>s.wallet.crystals=Infinity,s=>s.pity[1].misses=80,s=>s.pity[1].losses=3,
    s=>s.ranks[4]=7,s=>s.forge[2].orb='constructor',s=>s.history[0].reason='<img onerror=1>',
    s=>s.relics[0].rolls.push(4),s=>s.relics[0].subs[2]=s.relics[0].main,s=>s.relics.push(s.relics[0]),
    s=>s.equipped[2]=99999,s=>s.equipped[4]=r.id,s=>s.forge[0].bless=90,s=>s.wallet.extra=1
  ]){
    const x=JSON.parse(raw);corrupt(x);assert.throws(()=>A.decode(JSON.stringify(x)),String(corrupt));
  }
  for(const str of ['{','null','[]','x'.repeat(500001),raw.replace('"ore":','"ore":1e309,"old":')])assert.throws(()=>A.decode(str));
  let data=raw;
  const storage={getItem(){return data},setItem(key,v){assert.equal(key,A.KEY);data=v}};
  const session=A.profile(storage);
  assert.throws(()=>session.replace('{"version":3}'));assert.equal(data,raw);assert.equal(A.encode(session.save),raw);
  session.replace(A.encode(b));assert.equal(A.encode(A.profile(storage).save),A.encode(b));
  data='{';const blocked=A.profile(storage);assert.ok(blocked.warning);blocked.persist();assert.equal(data,'{');
  blocked.replace(raw);assert.equal(data,raw);assert.equal(blocked.warning,'');
  storage.setItem=()=>{throw Error('quota')};
  assert.throws(()=>blocked.replace(A.encode(b)));assert.equal(A.encode(blocked.save),raw);blocked.persist();assert.ok(blocked.warning);
});

async function mount({navigate,evaluate}){
  await navigate('/assets/actors/pixel-cast.json');
  const html=src('settings.html');
  const css=['arcade-files.css','arcade-gallery.css','tide-combat.css','tide-abyss.css'].map(src).join('\n');
  const scripts=['arcade-gallery.js','arcade-progress.js','arcade-archive.js','arcade-files.js','tide-abyss.js','tide-order.js','tide-camera.js','tide-combat.js','arcade-v38.js'];
  assert.match(html,/tide-abyss\.js"><\/script>\s*<script src="\.\/tide-order\.js/);
  assert.match(html,/tide-combat\.css" \/>\s*<link rel="stylesheet" href="\.\/tide-abyss\.css/);
  const shell='<!doctype html><html lang="zh-CN"><head>'+html.match(/<meta http-equiv="Content-Security-Policy"[^>]+>/)[0]+
    '<link rel="icon" href="data:,">'+html.match(/<style>[\s\S]*?<\/style>/)[0]+'<style>'+css+'</style></head><body></body></html>';
  await evaluate(`document.open();document.write(${JSON.stringify(shell)});document.close();
    window.settingsAPI={};window.tones=0;
    const play=AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator=function(...args){tones++;return play.apply(this,args)}; window.remote=[]; window.pageErrors=[];
    window.addEventListener('securitypolicyviolation',e=>remote.push(e.blockedURI));
    window.addEventListener('error',e=>pageErrors.push(e.message||e.target.src||'resource'),true);
    window.addEventListener('unhandledrejection',e=>pageErrors.push(String(e.reason)));
    new PerformanceObserver(l=>{for(const e of l.getEntries())if(/^https?:/.test(e.name)&&new URL(e.name).origin!==location.origin)remote.push(e.name)}).observe({type:'resource',buffered:true});true`);
  await evaluate(actorBundle(root).program);
  // Serve both launcher covers from their source paths so a concurrent vendor stage is unnecessary.
  for(const file of scripts)await evaluate(src(file).replaceAll('../vendor/pier/tavern-cover.jpg','/assets/atlas/pier/tavern-cover.jpg')
    .replaceAll('../vendor/pier/overdrive-cover.png','/games/overdrive/assets/key-art.png')+'\n//# sourceURL='+file);
  await evaluate(`window.A=TideAbyss;window.$=q=>document.querySelector(q);window.act=op=>$('[data-ta="'+op+'"]').click();
    window.battle=()=>ShoreArcadeV38.getState().battle;
    window.snap=()=>A.decode(localStorage.getItem(A.KEY));true`);
}

const viewports=[[1280,800],[1120,730],[768,900],[390,844]];
function stagedBuild(){
  const g=A.fresh(45877);
  g.cleared=20;g.elite=g.harbor=true;
  Object.assign(g.wallet,{tickets:200,orders:35,modules:8,dust:128,ore:9000,essence:3600,protection:20,crystals:4840});
  for(let i=0;i<26;i++)A.pillar(g);
  for(let i=0;i<13;i++)A.draw(g,1,10);
  Object.assign(g.pity[1],{misses:78,guaranteed:true,losses:1});
  for(let i=0;i<5;i++){
    const r=custom(g,i,i===4?1:0,i%2?'speed':'atk');
    A.equipRelic(g,r.id);
    for(let j=0;j<5;j++)A.levelRelic(g,r.id);
    A.enchant(g,i,'crit');
    while(g.forge[i].plus<(i===0?12:15))A.enhance(g,i);
  }
  // This stream contains blue, purple and gold followed by an epic and a primordial.
  g.seed=3;
  return A.encode(g);
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(page,expr,ms=8000){
  const start=Date.now();
  while(Date.now()-start<ms){
    if(await page.evaluate(expr))return;
    await wait(35);
  }
  assert.fail('timed out waiting for '+expr);
}
async function pointer(page,selector){
  const pos=await page.evaluate(`(()=>{
    const el=$(${JSON.stringify(selector)});
    if(!el||el.disabled)throw Error('unavailable: '+${JSON.stringify(selector)});
    el.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!el.contains(document.elementFromPoint(x,y)))throw Error('obscured: '+${JSON.stringify(selector)});
    return {x,y};
  })()`);
  for(const type of ['mousePressed','mouseReleased'])await page.send('Input.dispatchMouseEvent',{type,...pos,button:'left',clickCount:1});
}
async function screenshotAt(page,w,h,name,selector){
  const issues=await page.evaluate(`(()=>{
    const errors=[],parent=$(${JSON.stringify(selector)});
    if(!parent||!parent.getClientRects().length)return ['missing '+${JSON.stringify(selector)}];
    const check=(e,reason)=>errors.push([reason,e.className,e.dataset.ta||e.innerText?.slice(0,30)]);
    const isBattle=parent.id==='tideBattle',isResult=parent.id==='v38aDlgCard';
    const root=parent.closest('dialog')||parent;
    if(root.scrollWidth>root.clientWidth+1)check(root,'horizontal overflow');
    const targets=[...parent.querySelectorAll('button,select,textarea,summary,.ta-card,.ta-slots,.ta-scroll,.ta-mode-row,.ta-panel,.ta-bag,.tc-status,.tc-tools,.tc-party,.tc-console,.tc-order,.tc-turn')];
    if(isBattle)targets.push(...document.querySelectorAll('.ar-top button'));
    for(const el of targets){
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height||el.closest('[hidden],[inert]'))continue;
      if(r.left<-.6||r.right>innerWidth+.6)check(el,'horizontal clipping');
      if(el.scrollWidth>el.clientWidth+2&&!el.matches('.tc-target,.tc-ally,.tc-order,.tc-commands button'))check(el,'content overflow');
      if((isBattle||isResult||parent.matches('.ta-film'))&&(r.top<-.6||r.bottom>innerHeight+.6))check(el,'vertical clipping');
      if(!el.matches('button:enabled,select,textarea,summary'))continue;
      const scroller=el.closest('.ta-scroll,.ta-bag,.ta-history');
      if(scroller)el.scrollIntoView({block:'nearest',behavior:'instant'});
      const box=el.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
      const top=document.elementFromPoint(x,y);
      if(!el.contains(top))check(el,'unreachable behind '+(top?.className||top?.tagName));
    }
    for(const scroller of parent.querySelectorAll('.ta-scroll,.ta-bag,.ta-history'))scroller.scrollTop=0;
    for(const group of ['.tc-status,.tc-tools','.tc-party,.tc-turn,.tc-console','.tc-target','.ta-card','.ta-slots button','.ta-mode-row button','.ta-halo,.ta-drop h2','.tc-loot button,.tc-replay button']){
      const boxes=[...parent.querySelectorAll(group)].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
      for(let i=0;i<boxes.length;i++)for(const b of boxes.slice(i+1)){
        const a=boxes[i];
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)errors.push(['overlap',group,i]);
      }
    }
    return errors;
  })()`);
  assert.deepEqual(issues,[],w+' × '+h+' '+name+' '+JSON.stringify(issues));
  const png=await page.screenshot();
  assert.equal(png.readUInt32BE(16),w);assert.equal(png.readUInt32BE(20),h);
  assert.ok(png.length>4500,'blank screenshot '+name);
  if(process.env.TIDE_ABYSS_SHOTS)writeFileSync(join(process.env.TIDE_ABYSS_SHOTS,w+'-'+name+'.png'),png);
}

test('headless Edge | arcade entry, four viewports, draws, pillars, forge, relics, battle and next floor',{timeout:150000},async t=>{
  if(process.platform==='win32')assert.ok(edge,'local Microsoft Edge required for UI acceptance');
  const fixture=stagedBuild();
  await withHeadlessPage(async page=>{
    const {evaluate:e,setViewport,logs,send}=page;
    await mount(page);
    const launch=async raw=>{
      await e(`ShoreArcadeV38.closeOverlay();localStorage.setItem(A.KEY,${JSON.stringify(raw)});ShoreArcadeV38.openOverlay('tactics',{autoLaunch:true})`);
      await until(page,"battle()?.phase==='input'");
    };
    let count=0;
    for(const [w,h] of viewports){
      const shot=async(name,selector='.ta-shell')=>{await screenshotAt(page,w,h,name,selector);count++};
      await setViewport(w,h);
      await launch(fixture);
      await pointer(page,'.tc-prepare');
      await e("Promise.all($('#taDrawer').getAnimations().map(a=>a.finished)).then(()=>true)");
      assert.equal(await e('battle().paused'),true);
      await e("act('floor:20')");
      assert.equal(await e("document.querySelectorAll('.ta-floors button').length"),30);
      assert.equal(await e(`$('[data-ta="floor:22"]').disabled`),true);
      await shot('drawer');
      await pointer(page,'[data-ta="tab:draw"]');
      await shot('banner');
      await pointer(page,'[data-ta="draw:10"]');
      await wait(660);
      assert.equal(await e("snap().pulls"),140);
      assert.ok(await e(`(()=>{const c=$('.ta-film canvas');if(!c)return false;const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let lit=0;for(let i=3;i<data.length;i+=4)if(data[i])lit++;return lit>500})()`));
      await shot('meteors','.ta-film');
      if(await e("!!$('.ta-skip')"))await pointer(page,'.ta-skip');
      await until(page,"document.querySelectorAll('.ta-card').length===10");
      assert.deepEqual(await e("[3,4,5].map(n=>!!$('.ta-card.star-'+n))"),[true,true,true]);
      await shot('reveal','.ta-film');
      await pointer(page,'[data-ta="dismiss"]');
      assert.equal(await e('snap().pulls'),140);
      await e("act('history')");
      assert.equal(await e("document.querySelectorAll('.ta-history>div').length"),120);
      await e("act('tab:arms')");
      assert.equal(await e("$('.ta-anvil').classList.contains('gold')"),true);
      await shot('plus12');
      await pointer(page,'[data-ta="pillar"]');await wait(760);
      await shot('epic','.ta-film');
      assert.equal(await e("!!$('.ta-drop.primordial')"),false);
      await e("act('dismiss');act('pillar')");await wait(760);
      assert.equal(await e("!!$('.ta-drop.primordial')"),true);
      await shot('primordial','.ta-film');
      await e("act('dismiss');act('arm:0')");
      for(let k=0;k<18&&await e('snap().forge[0].plus<15');k++)await pointer(page,'[data-ta="enhance"]');
      assert.equal(await e('snap().forge[0].plus'),15);
      assert.equal(await e("!!$('.ta-anvil.divine')"),true);
      await shot('plus15');
      if(w<736){
        await e("$('.ta-smith').scrollIntoView({block:'center'})");
        const png=await page.screenshot();count++;
        if(process.env.TIDE_ABYSS_SHOTS)writeFileSync(join(process.env.TIDE_ABYSS_SHOTS,'390-furnace.png'),png);
      }
      await e("act('tab:relic')");
      assert.equal(await e("document.querySelectorAll('.ta-slots button').length"),5);
      assert.equal(await e("document.querySelectorAll('.ta-substats button').length"),4);
      await shot('relics');await e("act('craft')");await shot('synthesis');
      await e("act('tab:route');act('floor:20')");
      await pointer(page,'[data-ta="launch"]');await wait(120);
      assert.equal(await e('battle().floor'),20);await shot('battle','#tideBattle');
      assert.deepEqual(await e('[remote,pageErrors]'),[[],[]]);
      assert.deepEqual(logs.filter(x=>/^\[(exception|console\.error)/.test(x)),[]);
    }
    assert.ok(await e('window.tones>0'));
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await launch(fixture);
    await e("$('.tc-prepare').click();act('tab:draw');act('draw:10')");
    assert.deepEqual(await e("[!!$('.ta-film canvas'),document.querySelectorAll('.ta-card').length,$('#taDrawer').getAnimations({subtree:true}).length]"),[false,10,0]);
    await e("act('dismiss');act('tab:shop')");
    await screenshotAt(page,390,844,'shop','.ta-shell');count++;
    await pointer(page,'[data-ta="buy:modules"]');
    assert.deepEqual(await e('[snap().wallet.modules,snap().wallet.dust]'),[4,104]);
    await e(`window.changeField=(k,v)=>{
      const el=$('[data-field="'+k+'"]');el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));
    };act('tab:relic');changeField('f-status','free')`);
    assert.equal(await e("document.querySelectorAll('.ta-bag button').length"),26);
    await e(`act('craft');changeField('set',2);for(const el of [...document.querySelectorAll('.ta-bag button')].slice(0,3))act(el.dataset.ta)`);
    await pointer(page,'[data-ta="synthesize"]');
    await pointer(page,'[data-ta="accept"]');
    assert.deepEqual(await e('[snap().relics.length,snap().relics.at(-1).set]'),[29,2]);
    await e("act('craft');changeField('slot',3);changeField('main','speed');act('customize')");
    assert.deepEqual(await e(`(()=>{const r=snap().relics.at(-1);return [r.set,r.slot,r.main,...r.subs.slice(0,2),r.locked]})()`),
      [2,3,'speed','crit','cd',true]);
    await e("act('lock');act('level')");
    const beforeReroll=await e("snap().wallet.essence");
    await pointer(page,'[data-ta="reforge"]');await e("act('lock')");
    assert.equal(await e("snap().wallet.essence"),beforeReroll-30);
    assert.deepEqual(await e(`(()=>{const r=snap().relics.at(-1);return [A.level(r),...r.subs.slice(0,2),r.locked]})()`),[4,'crit','cd',true]);
    const preserved=await e("snap().relics.filter(r=>r.locked||snap().equipped.includes(r.id)).map(r=>r.id)");
    await pointer(page,'[data-ta="salvage"]');await pointer(page,'[data-ta="accept"]');
    assert.deepEqual(await e('snap().relics.map(r=>r.id)'),preserved);
    await e("act('tab:save');$('textarea').value='{';act('import')");
    assert.equal(await e("snap().pulls"),140);
    assert.match(await e("$('.ta-feedback').textContent"),/JSON/);
    const lastCredit=A.decode(fixture);lastCredit.wallet.orders=0;
    await e(`$('textarea').value=${JSON.stringify(A.encode(lastCredit))};act('import');act('accept')`);
    assert.equal(await e("snap().pulls"),130);
    await e("act('tab:route');act('mode:elite');$('[data-field=native]').click();act('launch')");
    assert.deepEqual(await e('battle().party.map(p=>p.hp)'),[208,182]);
    assert.equal(await e('battle().mode'),'elite');
    await e("$('.tc-mode').click();act('floor:1');act('launch');$('.tc-speed').click()");
    await e(`(async()=>{
      const deadline=performance.now()+18000;
      while(!battle().outcome&&performance.now()<deadline){
        const state=battle();
        if(state.phase==='input'){
          const ready=state.party.findIndex(p=>p.hp&&p.energy===100);
          $('[data-key="'+(ready!==-1?ready+1:state.sp?'e':'q')+'"]').click();
        }
        await new Promise(resolve=>setTimeout(resolve,40));
      }
    })()`);
    assert.equal(await e('battle().outcome?.won'),true);
    assert.equal(await e('snap().wallet.pillars'),1);
    for(const [w,h] of viewports){
      await setViewport(w,h);await wait(90);
      await screenshotAt(page,w,h,'settlement','#v38aDlgCard');count++;
    }
    await pointer(page,'.tc-open');
    assert.equal(await e('snap().wallet.pillars'),0);
    await e("act('dismiss');act('close')");
    assert.equal(await e("$('.tc-open').getClientRects().length"),0);
    await pointer(page,'.tc-next');
    await until(page,"battle()?.floor===2&&battle()?.phase==='input'");
    await e('ShoreArcadeV38.closeOverlay()');
    assert.equal(await e("!!$('#tideBattle')||!!$('#taDrawer')"),false);
    assert.deepEqual(await e('[remote,pageErrors]'),[[],[]]);
    assert.deepEqual(logs.filter(x=>x.startsWith('[exception]')||x.startsWith('[console.error]')),[]);
    t.diagnostic('Captured '+count+' viewport screenshots. No remote requests, page errors or console errors.');
  },{executablePath:edge});
});
