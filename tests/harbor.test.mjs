import {test} from 'node:test';
import assert from 'node:assert/strict';
import H from '../assets/atlas/harbor.cjs';
import G from '../assets/atlas/tidepack.cjs';
import {engine} from '../assets/atlas/voyage.cjs';
import {gardenAction} from '../assets/atlas/farm.cjs';
import {actInRun,fresh} from '../assets/atlas/brawl.js';

const id='qingxiao';
const initial=()=>G.read({},id);
const build=p=>G.build(p,id,true);
const k=H.keys;

// Respond to the actual telegraphs and positions with the same buttons as a player.
function control(s){
  if(s.wait)return 0;
  const h=s.hero;
  const near=a=>Math.hypot(a.x-h.x,(a.y-h.y)*1.27);
  const enemies=s.actors.filter(a=>a.hp).sort((a,b)=>near(a)-near(b));
  const aim=enemies[0],dx=aim.x-h.x,dy=aim.y-h.y;
  let input=(Math.abs(dx)>118?(dx>0?k.right:k.left):0)|(Math.abs(dy)>26?(dy>0?k.down:k.up):0);
  if(Math.abs(dy)<50&&Math.abs(dx)<205)input|=k.attack;
  const danger=[...enemies,...s.mines].some(a=>a.attack&&a.attack.left<=11&&H.inside(a.attack,h.x,h.y));
  if(danger&&!h.dashCD&&!h.inv)return input|k.dash;
  if(h.energy===100&&s.room===2&&h.action?.kind!==3)return input|k.burst;
  if(!h.skillCD&&Math.abs(dy)<76&&Math.abs(dx)<242)return input|k.skill;
  return input;
}
function run(p,depth=1){
  const s=H.create(build(p),depth),tape=[];
  let previous=0;
  while(s.phase==='play'){
    if(s.tick%4===0){
      const mask=control(s);
      if(mask!==previous){tape.push(s.tick,mask);previous=mask;}
    }
    H.step(s,previous);
  }
  const replay=H.replay(build(p),depth,tape);
  assert.deepEqual([replay.tick,replay.phase,replay.score,replay.hero.hp],[s.tick,s.phase,s.score,s.hero.hp]);
  return {s,tape};
}
test('Holding attack or waiting cannot clear the port. Movement, counters and breaks can.',()=>{
  const p=initial();
  assert.equal(H.replay(build(p),1,[0,k.attack]).phase,'lost');
  assert.equal(H.replay(build(p),1,[0,0]).phase,'lost');
  const {s}=run(p);
  assert.equal(s.phase,'won');assert.equal(s.score.kills,6);
  assert.ok(s.score.perfect&&s.score.breaks&&s.score.gear>0);
});
test('Settlement replays inputs with the saved outfit and binds rewards to the current pet and revision',()=>{
  const p=initial();
  p.pity=9;p.items[6].plus=8;p.items[4].plus=3;
  const {s,tape}=run(p);
  const cmd={op:'harbor',depth:1,focus:7,rev:0,index:p.items[4].id,tape};
  let saved={plots:Array(18).fill(null),stock:[0,0,0],tidepacks:{[id]:p}},writes=0;
  const send=(c,char=id)=>gardenAction(saved,next=>{saved=structuredClone(next);writes++;},'tune',id,c,0,char);
  for(const t of [null,[],[200],[0,1,0,2],[0,256],[-1,1],[H.limit,1],[0,1.5],[0,0],[0,k.attack],Array(12002).fill(0)]){
    assert.ok(send({...cmd,tape:t,won:true,score:1e8}).error);
  }
  assert.ok(send(cmd,'anna').error);
  assert.ok(send({...cmd,depth:2}).error);assert.ok(send({...cmd,focus:8}).error);
  assert.equal(writes,0);
  const result=send(cmd),next=saved.tidepacks[id];
  assert.deepEqual(result.receipt.score,s.score);
  assert.equal(next.harbor,1);assert.equal(next.dust,p.dust+22);
  assert.equal(next.cleared,0);assert.equal(next.pity,0);
  assert.equal(next.offers[0].t,7);
  assert.equal(new Set(next.offers.map(o=>o.t)).size,3);
  assert.deepEqual(next.offers.map(o=>o.plus),[8,3,0]);
  assert.ok(next.offers.every(o=>o.q===3));
  assert.ok(send(cmd).error);assert.ok(send({...cmd,rev:1}).error);
  assert.equal(writes,1);
  const api=engine({read:()=>JSON.stringify(saved),write:()=>assert.fail('unexpected write')});
  assert.deepEqual(JSON.parse(api(id,'export')).data.tidepacks[id],next);
  const take=send({op:'take',index:0,rev:1});
  assert.equal(take.drop.t,7);assert.equal(take.drop.plus,8);
  assert.ok(send({op:'take',index:0,rev:2}).error);
  assert.equal(writes,2);
  const again=send({...cmd,rev:2});
  assert.equal(again.receipt.first,false);assert.equal(again.receipt.dust,12);
  assert.equal(actInRun(fresh(),'harbor',1,cmd),null);
});
test('Only worn equipment changes the run, and advanced difficulties are completable with an endgame set',()=>{
  const p=initial(),baseline=run(p).s;
  p.items[4].plus=9;p.items[4].q=3;
  assert.deepEqual(run(p).s.score,baseline.score);
  const upgraded=G.change(p,id,[],{op:'wear',rev:0,index:p.items[4].id}).p;
  assert.ok(run(upgraded).s.tick<baseline.tick);
  const endgame=initial();
  endgame.items.push({...endgame.items[7],id:9,t:7});endgame.serial=9;
  endgame.outfit=[1,2,3,4,5,7,6,9];
  endgame.train=[30,30,30];
  endgame.items.forEach((a,i)=>{a.plus=18;a.q=3;a.s=[0,0,0,2,2,0,2,2,2][i];});
  G.read({tidepacks:{[id]:endgame}},id);
  for(const d of [5,9,13,17,21,24])assert.equal(run(endgame,d).s.phase,'won');
  assert.equal(run(p,24).s.phase,'lost');
});
test('Dodge cancels a wind-up, taps survive hit-stop and a golden tell refunds skill only once',()=>{
  const s=H.create(build(initial())),h=s.hero;
  H.step(s,k.attack);s.freeze=3;
  H.step(s,k.dash);H.step(s,0);H.step(s,0);H.step(s,0);
  assert.equal(h.action,null);assert.ok(h.dash>0);
  h.skillCD=60;
  for(const a of s.actors)a.attack={x:h.x,y:h.y,w:165,h:80,shape:'crush',left:8,span:46};
  for(let i=0;i<9;i++)H.step(s,0);
  assert.equal(s.score.perfect,1);assert.equal(h.hp,h.max);assert.equal(h.skillCD,0);
});
