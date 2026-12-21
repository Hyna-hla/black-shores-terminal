import test from 'node:test';
import assert from 'node:assert/strict';
import G from '../assets/atlas/tidepack.cjs';
import {gardenAction} from '../assets/atlas/farm.cjs';

function island(saved){
  let writes=0;
  return {get saved(){return saved;}, get writes(){return writes;},
    run(id,op,index,args={},actual=id,rev=G.read(saved||{},id).rev){
      return gardenAction(saved,d=>{saved=structuredClone(d);writes++;},'tune',id,{op,index,rev,...args},0,actual);
    }};
}

test('Backpack allows interlocking silhouettes, refuses overlap, and applies edges only once',()=>{
  const a=island(null),id='shorekeeper';
  const cfg=G.read({},id),base=G.build(cfg,id);
  assert.equal(base.blade,G.magnitude(cfg.items[0])*2+12);
  assert.ok(a.run(id,'place',4,{x:3,y:1,r:0}).error);
  assert.ok(a.run(id,'place',4,{x:-1,y:6,r:2}).error);
  assert.equal(a.writes,0);
  a.run(id,'place',4,{x:4,y:2,r:0});
  const load=G.read(a.saved,id);
  assert.equal(G.build(load,id).heal,G.magnitude(cfg.items[3])+8);
  assert.ok(G.build(load,id).a[2]>base.a[2]);
  assert.ok(a.run(id,'break',4).error);
  a.run(id,'store',4);
  a.run(id,'spin',4);
  assert.equal(G.read(a.saved,id).items[3].r,1);
  assert.deepEqual(G.build(G.read(a.saved,id),id),base);
  assert.equal(a.writes,3);
  for(let t=0;t<G.gear.length;t++)for(let r=0;r<4;r++){
    const points=G.cells(t,r);
    assert.equal(new Set(points.map(String)).size,G.cells(t,0).length);
  }
});

test('Training and enhancement spend once, reject stale selections and keep characters separate',()=>{
  const a=island({plots:Array(18).fill(null),stock:[1,0,0],tastings:{denia:[0,2,1]}});
  const id='aemeath',other='denia';
  const old=G.read(a.saved,id);
  assert.ok(a.run(id,'up',1,{},other).error);
  a.run(id,'up',1,{materials:[6,7,8]});
  assert.ok(a.run(id,'up',1,{},id,0).error);
  assert.equal(G.read(a.saved,id).dust,old.dust);
  assert.deepEqual(G.read(a.saved,other),old);
  a.run(other,'train',0);
  assert.equal(a.saved.stock[0],0);
  assert.equal(G.build(G.read(a.saved,other),other).a[2],G.build(old,other).a[2]+18);
  assert.ok(a.run(other,'train',0).error);
  assert.deepEqual(a.saved.tastings,{denia:[0,2,1]});
  assert.equal(a.writes,2);
  const snapshot=JSON.stringify(a.saved);
  assert.throws(()=>gardenAction(a.saved,()=>{throw Error('disk');},'tune',id,{op:'supply',rev:1},0,id),/disk/);
  assert.equal(JSON.stringify(a.saved),snapshot);
});

test('Rewards survive reload, enforce one pick and ten-drop guarantee, allow storage beyond twenty items',()=>{
  let a=island(),epics=0;
  const id='mornye',args={mode:0,floor:1};
  assert.ok(a.run(id,'fight',0,{mode:0,floor:2}).error);
  for(let n=0;n<15;n++){
    const r=a.run(id,'fight',0,args);
    assert.ok(r.receipt.won);
    a=island(structuredClone(a.saved));
    const {offers}=G.read(a.saved,id);
    assert.equal(new Set(offers.map(i=>i.t)).size,3);
    assert.ok(a.run(id,'fight',0,args).error);
    const result=a.run(id,'take',1);
    assert.equal(result.drop.t,offers[1].t);
    if(result.drop.q===3)epics++;
    assert.ok(a.run(id,'take',0).error);
    if(n===9)assert.ok(epics);
  }
  assert.ok(G.read(a.saved,id).items.length>20);
  a.run(id,'break',6);
  assert.ok(a.run(id,'fight',0,args).receipt.won);
});

test('20s dummy is repeatable, endurance preserves health, hard stages can be cleared with builds',()=>{
  const id='qingxiao',p=G.read({},id);
  const fixed=G.battle(p,id,2,1,()=>0);
  assert.deepEqual(fixed,G.battle(p,id,2,1,()=>.99));
  assert.equal(fixed.duration,200);
  const run=G.battle(p,id,1,1,()=>.7);
  const spawns=run.log.filter(e=>e.name);
  assert.ok(spawns.length>2);
  assert.ok(spawns[1].hp<spawns[0].hp);
  assert.equal(run.hp,0);
  assert.ok(!G.battle(p,id,0,12,()=>.9).won);
  p.items.forEach(i=>{i.plus=10;i.q=3;});
  Object.assign(p.items[3],{x:4,y:2});
  Object.assign(p.items[4],{x:0,y:2});
  p.train=[12,12,12];
  G.read({tidepacks:{[id]:p}},id);
  assert.ok(G.battle(p,id,0,12,()=>.65).won);
});

test('Exactly the first fifth of the roll interval succeeds at every level. Four items at risk, no pity or loss protection',()=>{
  const id='shorekeeper',cmd={op:'up',index:1,materials:[6,7,8],rev:0};
  for(const level of [0,1,9,10,11,75,98,99,100,999]){
    const p=G.read({},id);
    for(const i of p.items)i.plus=level;
    p.dust=0;p.pity=9;
    let wins=0;
    for(let n=0;n<100;n++){
      let calls=0;
      const r=G.change(p,id,[],cmd,()=>{calls++;return n/100;});
      assert.equal(calls,1);
      assert.equal(r.forge.success,n<20);
      assert.equal(r.p.dust,0);
      assert.ok(!r.p.items.some(i=>cmd.materials.includes(i.id)));
      if(r.forge.success){
        wins++;
        assert.equal(r.p.items[0].plus,level+1);
        assert.equal(r.p.items[0].x,0);
        assert.equal(r.p.peak,level+1);
      }else{
        assert.deepEqual(r.p.items.map(i=>i.id),[2,3,4,5]);
        assert.equal(r.p.peak,level);
      }
      assert.equal(p.items.length,8);
    }
    assert.equal(wins,20);
  }
});
test('Reject duplicate, equipped, main, missing and mismatched fodder before a roll; no mutation on disk failure',()=>{
  const id='shorekeeper',p=G.read({},id);
  p.items[5].plus=1;
  for(const materials of [null,[],[4,5],[4,5,7,8],[1,4,5],[2,4,5],[4,4,5],[4,5,6],[4,5,99]]){
    const r=G.change(p,id,[],{op:'up',index:1,materials,rev:0},()=>assert.fail('invalid attempt rolled'));
    assert.ok(r.error);
  }
  assert.ok(G.change(p,id,[],{op:'up',index:4,materials:[4,5,7],rev:0},()=>assert.fail()).error);
  const saved={tidepacks:{[id]:p},plots:Array(18).fill(null),stock:[0,0,0]};
  const before=structuredClone(saved);
  assert.throws(()=>gardenAction(saved,()=>{throw Error('disk');},'tune',id,{op:'up',index:1,rev:0,materials:[4,5,7]},0,id),/disk/);
  assert.deepEqual(saved,before);
});
test('A highest tier reached by forging stays available for loot without granting the next tier',()=>{
  const id='lily',p=G.read({},id);p.items[0].plus=99;
  const r=G.change(p,id,[],{op:'fight',mode:0,floor:1,index:1,rev:0},()=>.63);
  assert.deepEqual(r.p.offers.map(e=>e.plus),[99,99,0]);
  const drop=G.change(r.p,id,[],{op:'take',index:0,rev:1});
  assert.equal(drop.drop.plus,99);
  const old=G.read({},id);delete old.peak;old.items.length=5;old.serial=5;
  const migrated=G.change(old,id,[],{op:'supply',rev:0},()=>.3);
  assert.equal(migrated.p.items.length,6);
  assert.equal(migrated.p.items[5].plus,0);
});
