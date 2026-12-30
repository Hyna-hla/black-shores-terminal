import test from 'node:test';
import assert from 'node:assert/strict';
import {engine,decode} from '../assets/atlas/voyage.cjs';
import {favorite,dishes} from '../assets/atlas/kitchen.cjs';
import {CHARACTER_LIST} from '../packages/roster/src/characters.mjs';

const id='shorekeeper',T=1000000;
function garden(stock=[3,6,6]){
  let raw=JSON.stringify({plots:Array(18).fill(null),stock}), writes=0;
  const run=engine({
    read:()=>raw,
    write:(old,s)=>{assert.equal(old,raw);raw=s;writes++;return true;}
  });
  const act=(op,slot,crop,t=T,who=id)=>run(who,'garden',{op,slot,crop},t);
  return {act,run,serve:i=>act('serve',id,i),get writes(){return writes}};
}

test('Old inventories can share exactly once per recipe and recipient',()=>{
  const g=garden(),{act,serve,run}=g;
  assert.equal(run(id).keepsake,-1);
  assert.ok(act('serve','aemeath',0).error);
  assert.ok(act('wear',id,-1).error);
  assert.ok(act('wear',id,0).error);
  assert.ok(serve(3).error);
  assert.equal(g.writes,0);
  const first=serve(0);
  assert.equal(first.note,favorite(id)[1]);
  assert.deepEqual(first.stock,[2,6,6]);
  assert.ok(serve(0).error);
  assert.equal(g.writes,1);
  assert.deepEqual(serve(1).stock,[1,3,6]);
  assert.deepEqual(serve(2).stock,[1,0,0]);
  assert.equal(run(id).feeds,3);
  assert.equal(run('aemeath').keepsake,-1);
  assert.ok(act('serve','aemeath',1,T,'aemeath').error);
  assert.deepEqual(act('serve','aemeath',0,T,'aemeath').stock,[0,0,0]);
  assert.equal(run(id).keepsake,2);
  assert.deepEqual(act('wear',id,-1).stock,[0,0,0]);
  assert.equal(run(id).keepsake,-1);
  assert.deepEqual(act('wear',id,0).stock,[0,0,0]);
  assert.equal(run(id).feeds,3);
});

test('Imported keepsakes must be unlocked, and survive switching and reloading',()=>{
  const {serve,run}=garden();
  serve(1);
  const raw=run(id,'export',{},T);
  assert.deepEqual(decode(raw).data.kitchen[id],{made:2,wear:1});
  const other=garden();
  other.run('aemeath','import',{raw},T);
  assert.equal(other.run(id).keepsake,1);
  assert.equal(other.run(id).feeds,1);
  const data=JSON.parse(raw);
  for(const broken of [{made:2,wear:0},{made:8,wear:-1},{made:1,wear:3},{made:0,wear:-1}]){
    data.data.kitchen[id]=broken;
    assert.throws(()=>decode(JSON.stringify(data)));
  }
});

test('Windmill waters only new beds, preserves the mixed-row reward and stops on switch',()=>{
  const {act,serve}=garden();
  act('plant',5,1);
  serve(0);
  act('plant',0,0);
  act('plant',1,1);
  const third=act('plant',2,2);
  assert.equal(third.studio.dew,1);
  assert.equal(third.plots[2].watered,T);
  assert.equal(third.plots[5].watered,null);
  assert.equal(act('plant',3,0,T,'aemeath').plots[3].watered,null);
  assert.equal(act('waterAll',0).studio.dew,1);
  assert.equal(act('plantAll',1,0).plots.slice(6,12).every(p=>p.watered===T),true);
});

test('Lantern shortens watering once and kite improves actual harvest per bed',()=>{
  const {act,serve}=garden();
  serve(2);
  act('plantAll',0,0);
  act('waterAll',0);
  assert.equal(act('harvestAll',0,0,T+20999).stock[0],3);
  assert.equal(act('harvest',0,0,T+21000).stock[0],4);
  const after=act('serve',id,1,T+21001);
  assert.equal(act('harvestAll',0,0,T+21002).stock[0]-after.stock[0],10);
});

test('All built-in partners have their own favorite reply',()=>{
  const lines=new Set();
  for(const {id} of CHARACTER_LIST){
    const [meal,letter]=favorite(id);
    assert.ok(dishes[meal]);
    assert.notEqual(letter,favorite('unknown-demo')[1],id);
    assert.ok(!lines.has(letter),id);
    lines.add(letter);
  }
});


test('a windmill waters a newly planted trio once without watering unrelated beds',()=>{
  const g=garden();
  g.serve(0);
  const first=g.act('plantMix',9,2);
  assert.deepEqual(first.plots.slice(9,12).map(p=>p.watered),[T,T,T]);
  assert.equal(first.studio.dew,1);
  assert.equal(first.plots[8],null);
  assert.equal(g.act('plantMix',9,0).studio.dew,1);
  assert.equal(g.writes,2);
  assert.deepEqual(g.act('harvestAll',1,2,T+180000).stock,[3,9,12]);
});
