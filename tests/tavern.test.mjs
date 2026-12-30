import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../assets/atlas/pier/tavern.html',import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const start=html.indexOf('/* 夜潮酒馆 · 盲杯规则');
const end=html.indexOf('/* 夜潮酒馆 · 玻璃潮汐',start);
assert.ok(start>0&&end>start);
const scope={module:{exports:{}}};
runInNewContext(html.slice(start,end),scope);
const T=scope.module.exports;

test('the shipped offline document pins its actual inline script',()=>{
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const digest=createHash('sha256').update(script).digest('base64');
  assert.ok(html.includes("script-src 'sha256-"+digest+"';"));
  assert.doesNotMatch(html,/<script\s+src=/i);
});

function move(s,op,i,j){
  if(op==='me'||op==='her')assert.ok(T.drink(s,i,op));
  else if(op==='pair')assert.ok(T.clink(s,i,j));
  else assert.ok(T.action(s,op,i,j),op+' '+T.reason(s,op,i));
  while(s.actor==='her'&&!s.winner&&T.active(s).length){
    const d=T.decide(s);
    assert.ok(T.drink(s,d.i,d.target));
  }
}
function known(s,v){
  const i=T.visible(s).findIndex(c=>c.value===v&&!c.empty);
  assert.ok(i>=0,'not identified from public information');
  return i;
}
const plays=[
  m=>m('pair',0,1),
  m=>{m('me',0);m('peek',1);m('me',2);m('her',1)},
  m=>{m('me',1);m('peek',0);m('her',2)},
  m=>{m('shift',0,2);m('her',0)},
  m=>m('pair',2,1),
  m=>{m('peek',2);m('calm');m('pair',2,0)},
  m=>{m('shift',1,0);m('pass')},
  m=>{m('calm');m('her',1);m('me',0)},
  (m,s)=>{m('shuffle');m('peek',0);m('her',known(s,2))},
  (m,s)=>{m('shift',0,2);m('pass');m('shuffle');m('peek',1);m('her',known(s,3))}
];
for(const [i,play] of plays.entries())test('solvable with visible clues and real opponent · '+T.puzzles[i].title,()=>{
  const s=T.puzzleSeat(i);
  assert.equal(T.puzzleOutcome(s),null);
  play((...args)=>move(s,...args),s);
  const result=T.puzzleOutcome(s);
  assert.equal(result?.won,true,JSON.stringify(s.log));
  assert.equal(result.rank,2);
  s.hintRead=true;
  assert.equal(T.puzzleOutcome(s).rank,1);
  assert.equal(T.puzzleSeat(i).drinks,0);
  assert.ok(s.drinks<=3);
});
test('a normal victory cannot bypass an objective or fund the coin condition',()=>{
  const p=T.puzzleSeat(0);
  move(p,'her',1);
  assert.equal(p.winner,'me');assert.equal(T.puzzleOutcome(p).won,false);
  const s=T.puzzleSeat(8);
  move(s,'shuffle');move(s,'tide');move(s,'her',known(s,2));
  assert.equal(s.coins,0);assert.equal(s.winner,'me');assert.equal(T.puzzleOutcome(s).won,false);
  const normal=T.create(0);normal.her=5;const coins=normal.coins;
  T.drink(normal,normal.cups.findIndex(Boolean),'her');
  assert.equal(normal.coins,coins+2);assert.equal(T.puzzleOutcome(normal),null);
});
test('blind predictions do not depend on the arrangement, seed or private observation',()=>{
  const a=T.create(3,{seed:1}),b=T.create(3,{seed:99});
  Object.assign(a,{cups:[0,1,3],known:[false,true,false],read:{i:0,v:0},me:4,her:3});
  Object.assign(b,{cups:[3,1,0],known:[false,true,false],read:{i:0,v:3},me:4,her:3});
  assert.deepEqual(T.visible(a),T.visible(b));
  for(const p of ['me','her'])for(let i=0;i<3;i++){
    assert.deepEqual(T.outlook(a,i,p),T.outlook(b,i,p));
    assert.deepEqual(T.forecast(a,i,p),T.forecast(b,i,p));
  }
  const f=T.outlook(a,0,'me');
  assert.equal(f.full,1);assert.equal(f.total,2);assert.equal(f.max,4);assert.equal(T.forecast(a,0,'me'),null);
  assert.equal(T.forecastClink(a,0,2).tie,false);
});
test('forced values account for duplicate drinks, removals, swapping and shuffling',()=>{
  const s=T.create(3,{seed:78});
  Object.assign(s,{cups:[0,2,2],known:[true,false,false],read:{i:0,v:0}});
  assert.ok(T.visible(s)[1].deduced);assert.equal(T.forecast(s,2,'her').delta,2);
  T.action(s,'shift',0,1);assert.equal(T.forecast(s,0,'her').delta,3);
  T.action(s,'shuffle');assert.equal(T.visible(s).some(c=>c.deduced||c.known),false);
  const p=T.create(0);Object.assign(p,{cups:[null,1,null],known:[false,false,false]});
  assert.equal(T.visible(p)[1].value,1);assert.equal(T.forecast(p,1,'me').delta,2);
  assert.equal(T.forecast(p,0,'me'),null);assert.equal(p.seen,false);
});
test('full-bar and paired predictions agree with the actual seat rules, including ties',()=>{
  let ties=0;
  for(let g=0;g<5;g++)for(let n=0;n<72;n++){
    const s=T.create(g,{seed:n+3});T.deal(s);
    s.known=[true,true,true];s.me=(n%6);s.her=Math.floor(n/6)%6;s.fire=g===0&&n%2===0;
    s.bubble=g===4&&n%2===0;
    for(const i of T.active(s)){
      for(const target of ['me','her']){
        const p=T.forecast(s,i,target),e=T.drink(structuredClone(s),i,target);
        assert.equal(p.delta,e.delta);assert.equal(p.full,!!e.winner);
      }
      for(const j of T.active(s).filter(k=>k!==i)){
        const p=T.forecastClink(s,i,j),e=T.clink(structuredClone(s),i,j);
        assert.equal(p.me.delta,e.me.delta);assert.equal(p.her.delta,e.her.delta);assert.equal(p.tie,e.tie);
        if(e.tie){ties++;assert.equal(e.winner,'her')}
      }
    }
  }
  assert.ok(ties>0);
});
test('planning or rejecting a pair cannot spend the action or change the RNG',()=>{
  const s=T.create(4,{seed:172}),initial=JSON.stringify(s);
  T.forecastClink(s,0,1);T.forecastClink(s,2,0);
  assert.equal(T.clink(s,0,0),null);assert.equal(JSON.stringify(s),initial);
  T.clink(s,1,2);const settled=JSON.stringify(s);
  assert.equal(T.clink(s,1,2),null);assert.equal(JSON.stringify(s),settled);
});
