'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const goals=require('../apps/desktop/src/arcade-progress.js');
const {createRetentionCore}=require('../apps/desktop/src/retention.js');

test('cabinet goals only accept the game’s own actions and keep surplus progress',()=>{
  assert.equal(goals.contribution('blackice','drop',4),null);
  assert.equal(goals.contribution('overdrive','entered',4),null);
  assert.equal(goals.contribution('mint','drop',4),null);
  assert.deepEqual(goals.contribution('drill','seam',4),{progress:0,earned:true});
  assert.deepEqual(goals.contribution('mint','stamp',3),{progress:4,earned:false});
  assert.equal(goals.contribution('pachinko','toString',119),null);
  assert.deepEqual(goals.contribution('blackice','hand',4),{progress:0,earned:true});
  assert.deepEqual(goals.contribution('overdrive','head',4),{progress:1,earned:true});
  assert.deepEqual(goals.contribution('pachinko','assist',108),{progress:6,earned:true});
  assert.deepEqual(goals.contribution('pachinko','drop',null),{progress:1,earned:false});
});
test('a cabinet goal cannot mint crowns or inflate rhythm records and daily bonus only pays once',()=>{
  const memory=new Map();
  const core=createRetentionCore({storage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}});
  const result=core.recordArcadeResult({mode:'pier:blackice',characterId:'keeper',score:8500,maxCombo:90});
  assert.equal(result.earnedCrystals,18);
  assert.equal(result.contractBonus,160);
  assert.equal(result.crowned,false);
  assert.equal(core.recordArcadeResult({mode:'pier:overdrive'}).contractBonus,0);
  assert.equal(core.getState().rhythmMaxCombo||0,0);
  assert.ok(core.recordArcadeResult({mode:'survivor',characterId:'keeper',score:1400,maxCombo:55}).crownedNew);
  assert.equal(core.recordArcadeResult({mode:'harbor',characterId:'keeper',score:850}).crownImproved,false);
  assert.equal(core.getState().crowns.keeper.mode,'survivor');
  assert.equal(core.getState().rhythmMaxCombo||0,0);
  assert.ok(core.recordArcadeResult({mode:'rhythm',characterId:'keeper',score:1600,maxCombo:18}).crownImproved);
  assert.equal(core.getState().rhythmMaxCombo,18);
});
test('settlement keeps the old best and real combo after an unsuccessful attempt',()=>{
  const first=goals.result(null,820,6,false,0);
  const next=goals.result(first.history,760,8,false,first.record);
  assert.deepEqual(next.history,{plays:2,wins:0,combo:8,last:760});
  assert.equal(next.record,820);
  assert.equal(next.goal,1000);
  assert.match(next.lead,/60 分/);
  assert.equal(next.pct,76);
  const pb=goals.result(next.history,2031,7,true,next.record);
  assert.ok(pb.newBest&&pb.history.wins===1&&pb.goal>pb.record);
});
test('first survivor choice still costs four shards and later tiers return to normal',()=>{
  const costs=[];
  for(let i=1;i<9;i++)costs.push(goals.shardNeed(i,costs.at(-1)));
  assert.deepEqual(costs,[4,8,11,15,19,28,41,59]);
});
