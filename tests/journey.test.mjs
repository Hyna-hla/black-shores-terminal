import test from 'node:test';
import assert from 'node:assert/strict';
import {engine,decode,day} from '../assets/atlas/voyage.cjs';
import {localReply} from '../assets/atlas/talk.cjs';
import {read} from '../assets/atlas/tidepack.cjs';
import {CHARACTER_LIST as characters} from '../packages/roster/src/characters.mjs';
const T=new Date(2026,11,12,23,58).getTime();
function storage(initial=null){
  let data=initial?JSON.stringify(initial):'',undo=null;
  return {read:()=>data,previous:()=>undo,hasPrevious:()=>!!undo,
    write(expected,val,prior){
      if(expected!==data)return false;
      data=val;
      if(prior)undo=prior;
      return true;
    }
  };
}
test('Unique first encounters, personal lines, separate journals, no repeated taps restoring deleted thoughts',()=>{
  const run=engine(storage());
  const replies=new Set();
  for (const {id} of characters){
    const one=run(id,'touch',{kind:'cuddle'},T);
    assert.equal(one.p.days,1);
    replies.add(one.reply);
    const two=run(id,'touch',{kind:'cuddle'},T+1);
    assert.notEqual(two.reply,one.reply);
    assert.equal(two.p.touches,2);
  }
  assert.equal(replies.size,characters.length);
  const p=run('custom-小明','mood',{mood:2,text:'<b>text</b>'},T);
  assert.equal(p.p.entries.length,1);
  assert.equal(run('shorekeeper','read',{},T).p.entries.length,0);
  run('custom-小明','erase',{kind:'mood',at:T},T+1);
  assert.equal(run('custom-小明','touch',{kind:'tap'},T+2).p.entries.length,0);
});
test('pause, resume and finish after a date change, across windows, credited once to original pet',()=>{
  const mem=storage(),run=engine(mem);
  const who='aemeath';
  assert.equal(run(who,'start',{minutes:5},T).timer.end,T+300000);
  assert.ok(run(who,'start',{minutes:1},T).error);
  assert.equal(run(who,'pause',{},T+50000).timer.left,250000);
  const second=engine(mem);
  assert.equal(second('lily','read',{},T+600000).timer.left,250000);
  assert.equal(second('lily','resume',{},T+600000).timer.end,T+850000);
  assert.equal(run('lily','read',{},T+850001).completed,who);
  const v=second(who,'visit',{},T+900000);
  assert.equal(v.p.week[day(T+850000)],5);
  assert.equal(v.p.sessions,1);
  assert.equal(v.p.days,2);
  assert.equal(v.timer,null);
  assert.equal(run('lily','visit',{},T+900000).p.sessions,0);
  assert.ok(v.p.stamps[2]);
  assert.equal(run(who,'visit',{},T+86400000*2).p.days,3);
  assert.ok(run(who,'read',{},T+86400000*2).p.stamps[5]);
});
test('two writers retry a conflicting read without losing an overlay tap or farm harvest',()=>{
  const mem=storage(),other=engine(mem);
  let conflict=true;
  const run=engine({...mem,write(...args){
    if(conflict){conflict=false;other('shu','touch',{kind:'snack'},T);}
    return mem.write(...args);
  }});
  const farm=(op,now=T)=>run('shu','garden',{op,slot:0,crop:0},now);
  farm('plantAll');farm('waterAll');
  assert.equal(farm('harvestAll',T+30001).stock[0],6);
  assert.equal(farm('feed',T+31000).stock[0],5);
  const s=run('shu','read',{},T+32000);
  assert.equal(s.feeds,1);
  assert.equal(s.p.touches,1);
  assert.ok(s.p.stamps[3]);
});
test('v2.2 island transfer validates inventory and preserves offered loot, excludes running clock and credentials, can undo',()=>{
  const p=read({},'denia');
  p.offers=[0,1,2].map(t=>({t,s:1,q:2,m:0,plus:100}));p.peak=100;p.items[0].plus=100;
  const src=engine(storage({plots:Array(18).fill(null),stock:[1,2,3],tidepacks:{denia:p},credentials:'omitted'}));
  src('denia','start',{minutes:10,title:'private timer'},T);
  const raw=src('denia','export',{},T);
  assert.ok(!raw.includes('private timer')&&!raw.includes('omitted'));
  const mem=storage(),run=engine(mem);
  run('lily','mood',{mood:0,text:'hello'},T);
  run('lily','import',{raw},T+60);
  assert.deepEqual(JSON.parse(mem.read()).tidepacks.denia,p);
  const saved=mem.read();
  for(const alter of [
    d=>d.tidepacks.denia.items[1].id=1,
    d=>d.tidepacks.denia.items[0].x=4,
    d=>d.journey.people.constructor={},
    d=>d.stock[0]=-1,
    d=>d.plots[0]={crop:70,watered:null}
  ]){
    const parsed=JSON.parse(raw);
    alter(parsed.data);
    assert.throws(()=>run('lily','import',{raw:JSON.stringify(parsed)},T));
    assert.equal(mem.read(),saved);
  }
  assert.equal(run('lily','undo',{},T+100).p.entries[0].text,'hello');
  assert.equal(decode(mem.previous()).data.tidepacks.denia.peak,100);
});
test('a paused focus blocks restore and early stops never count as a session',()=>{
  const run=engine(storage());
  const raw=run('shu','export',{},T);
  run('shu','start',{minutes:10},T);
  run('shu','pause',{},T+54000);
  assert.throws(()=>run('shu','import',{raw},T+60000));
  assert.equal(run('shu','stop',{},T+64000).p.sessions,0);
  assert.equal(run('shu','read',{},T+600000).p.minutes,0);
});

test('local prompts use the selected companion and open the requested timer without starting it',()=>{
  const db=storage(),run=engine(db);
  run('aemeath','prefs',{nick:'小舟'},T);
  run('aemeath','touch',{kind:'tap'},T+1);
  const v=run('aemeath','mood',{mood:3,text:'今天不太开心'},T+2);
  const ask=text=>localReply(v,'爱弥斯',text);
  const raw=db.read();
  assert.match(ask('我叫什么名字').reply,/小舟/);
  assert.match(ask('我们认识多久了').reply,/互动了 1 次/);
  assert.match(ask('上次写的心情').reply,/低落/);
  assert.match(ask('专注多久了').reply,/0 分钟/);
  assert.equal(ask('哪些作物熟了').jump,'garden');
  assert.equal(ask('陪我专注 17 分钟').minutes,17);
  assert.equal(ask('陪我专注 0 分钟').minutes,25);
  assert.equal(db.read(),raw);
  const fresh=run('shorekeeper','read',{},T+3);
  assert.doesNotMatch(localReply(fresh,'守岸人','上次写的心情').reply,/低落/);
  run('aemeath','start',{minutes:1},T+4);
  assert.match(localReply(run('aemeath','pause',{},T+20004),'爱弥斯','还要专注多久').reply,/40 秒/);
});
