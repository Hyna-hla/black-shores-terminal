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

const B=T.story;
function toQuestion(g,p){
  const n=B.current(g,p);
  p.page=B.pagesOf(g,p).length-1;
  if(n.objects){
    p.read=1;
    assert.deepEqual([...B.choicesOf(g,p)],[]);
    p.read=3;
  }
}
function readThrough(g,p){
  p.page=B.pagesOf(g,p).length-1;
  assert.equal(B.finishNight(g,p),true);
  assert.equal(B.finishNight(g,p),false);
}
function completeRequest(s,goal=B.storyGoal(s)){
  const seen=s.known.findIndex(x=>!x);
  if(goal==='peek')return T.action(s,'peek',seen);
  if(goal==='pass')return T.action(s,'pass');
  if(goal==='wash')return T.action(s,'shuffle');
  if(goal==='seal'||goal==='swap')return T.action(s,'shift',s.read.i,(s.read.i+1)%3);
  if(goal==='pair')return T.clink(s,0,1);
  assert.ok(T.action(s,'tide'));
  const slots=T.visible(s),clear=slots.findIndex(x=>x.value===0);
  const wine=slots.findIndex(x=>x.value>0);
  if(goal==='dry')return T.clink(s,clear,wine);
  if(goal==='strong')return T.drink(s,slots.findIndex(x=>x.value>=2),'her');
  if(goal==='warm')return T.drink(s,wine,'me');
  if(goal==='giveWater')return T.drink(s,clear,'her');
  assert.ok(goal==='water'||goal==='return');
  return T.drink(s,clear,'me');
}

test('every story request can be earned on the table and persists through a real settlement',()=>{
  for(const [g,r] of B.stories.entries())for(const pick of [0,1])for(let seed=1;seed<=12;seed++){
    const p=B.emptyStory();
    for(let k=0;k<5;k++){
      const n=B.current(g,p);
      toQuestion(g,p);
      assert.ok(B.answerStory(g,p,n.goals?pick:seed%2));
      assert.equal(B.answerStory(g,p,pick),false);
      if(n.goals){
        p.page=1;
        const s=B.storySeat(g,p,seed);
        assert.equal(s.coins,k&&seed%2?2:1);
        assert.equal(s.known[0],k>0&&seed%2===0);
        assert.equal(s.me,k);assert.equal(s.her,k);
        p.seat=s;
        const saved=B.restoreStory(g,structuredClone(p));
        assert.deepEqual(structuredClone(saved.seat),structuredClone(s));
        assert.equal(B.storySeat(g,saved),null);
        assert.ok(completeRequest(s),r.theme+' '+n.title);
        assert.equal(s.secret,true,B.storyGoal(s));
        for(let turns=0;!s.winner&&turns<60;turns++){
          if(!T.active(s).length)T.deal(s);
          const d=s.actor==='her'?T.decide(s):{i:T.active(s)[0],target:'her'};
          T.drink(s,d.i,d.target);
        }
        assert.ok(s.winner);
        assert.ok(B.settleStory(g,p,s));
        assert.equal(B.settleStory(g,p,s),false);
        assert.equal(p.seat,null);
        assert.ok(B.pagesOf(g,p).includes(n.aside));
      }
      readThrough(g,p);
      assert.equal(B.restoreStory(g,structuredClone(p)).h.length,k+1);
    }
    toQuestion(g,p);assert.ok(B.choicesOf(g,p).includes(2));
  }
});

test('the five decisions select the ending, private lines open a third reply and rewind keeps the album',()=>{
  const ends=new Set();
  for(let g=0;g<T.people.length;g++)for(let mask=0;mask<32;mask++)for(const count of [0,1,2,3]){
    const p=B.emptyStory();
    for(let i=0;i<5;i++){
      const n=B.current(g,p),pick=mask>>i&1;
      for(const line of B.pagesOf(g,p))assert.ok(typeof line==='string'&&line.length>0);
      toQuestion(g,p);assert.ok(B.answerStory(g,p,pick));
      if(n.goals){
        const s=B.storySeat(g,p,42);s.winner=mask%2?'me':'her';s.secret=i/2<count;
        s[s.winner==='me'?'her':'me']=6;
        assert.ok(B.settleStory(g,p,s));
        assert.equal(B.pagesOf(g,p).includes(n.aside),s.secret);
      }
      readThrough(g,p);
    }
    toQuestion(g,p);
    const first=p.h.filter(x=>x.pick===1).length>=3?1:0;
    assert.deepEqual([...B.choicesOf(g,p)],count>=2?[first,2]:[first]);
    assert.equal(B.answerStory(g,p,1-first),false);
    assert.equal(B.rewindStory(g,p,0),false);
    for(const idx of [...B.choicesOf(g,p)]){
      toQuestion(g,p);assert.ok(B.answerStory(g,p,idx));readThrough(g,p);
      ends.add(B.stories[g].ends[idx][1]);
      assert.equal(B.storyPhase(g,p),'end');assert.ok(p.album.includes(first));
      assert.equal(B.rewindStory(g,p,5),true);
      assert.ok(p.album.includes(idx));
    }
  }
  assert.equal(ends.size,15);
});

test('unfinished, foreign and invalid seats cannot grant whispers or answer on behalf of the player',()=>{
  const g=2,p=B.restoreStory(g,undefined);toQuestion(g,p);
  assert.equal(B.answerStory(g,p,0),true);
  const s=B.storySeat(g,p,36);
  const fake=structuredClone(s);fake.g=3;fake.winner='me';
  assert.equal(B.settleStory(g,p,fake),false);
  assert.equal(B.settleStory(g,p,s),false);
  assert.equal(T.clink(s,0,0),null);assert.equal(s.secret,false);
  s.actor='her';T.drink(s,T.active(s)[0],'me');assert.equal(s.secret,false);
  p.seat={...s,known:[false]};const restored=B.restoreStory(g,p);
  assert.equal(restored.seat,null);assert.equal(restored.pick,0);
  assert.ok(B.storySeat(g,restored,37));
  const broken=B.restoreStory(3,{h:[{pick:0,secret:true,win:false},{pick:19}],album:[-1,1,2,2,6]});
  assert.equal(broken.h.length,1);assert.deepEqual([...broken.album],[1,2]);
});

function previousSix(ending){
  return {h:Array.from({length:6},(_,n)=>n===5?{pick:ending}:n%2?{pick:ending%2}:
    {pick:ending%2,win:n===0,secret:true}),album:[ending]};
}
function reachVisitChoice(g,p,k){
  const s=p.later[k];
  while(s.page<B.visitPages(g,k,s).length-1)assert.ok(B.continueVisit(g,p,'next'));
}
test('each old ending leads to its own playable visit, preserved across save, single-seat callback and rewind',()=>{
  const names=new Set();let paths=0;
  for(const [g,r] of B.visits.entries())for(let k=0;k<3;k++){
    const legacy=previousSix(k);
    let p=B.restoreStory(g,legacy);
    names.add(r.visits[k].title);
    assert.equal(B.activeVisit(p),k);
    assert.equal(B.beginVisit(p,(k+1)%3),null);
    assert.equal(B.visitGreeting(g,p),'');
    const history=JSON.stringify(p.h);
    for(const [m,move] of r.moves.entries())for(const answer of [0,1]){
      const s=B.beginVisit(p,k);
      assert.ok(!s.done);
      assert.equal(B.continueVisit(g,p,'send'),false);
      assert.equal(B.continueVisit(g,p,'mark',0),false);
      reachVisitChoice(g,p,k);
      assert.equal(B.continueVisit(g,p,'next'),false);
      assert.equal(B.continueVisit(g,p,'mark',9),false);
      for(const ch of move[0]){
        assert.ok(B.continueVisit(g,p,'mark',+ch));
        p=B.restoreStory(g,structuredClone(p));
      }
      assert.equal(B.markIndex(g,p.later[k].marks),m);
      assert.ok(B.continueVisit(g,p,'undo'));
      assert.ok(B.continueVisit(g,p,'mark',+move[0].at(-1)));
      assert.ok(B.continueVisit(g,p,'send'));
      assert.ok(B.continueVisit(g,p,'back'));
      assert.ok(B.continueVisit(g,p,'send'));
      p=B.restoreStory(g,structuredClone(p));
      assert.equal(B.visitPages(g,k,p.later[k])[0],move[1]);
      reachVisitChoice(g,p,k);
      assert.equal(B.continueVisit(g,p,'reply',3),false);
      assert.ok(B.continueVisit(g,p,'reply',answer));
      assert.ok(B.continueVisit(g,p,'back'));
      assert.ok(B.continueVisit(g,p,'reply',answer));
      reachVisitChoice(g,p,k);
      assert.ok(B.continueVisit(g,p,'next'));
      assert.equal(B.continueVisit(g,p,'next'),false);
      const code=m*2+answer;
      p=B.restoreStory(g,structuredClone(p));
      assert.equal(p.later[k].read.at(-1),code);
      assert.equal(B.visitGreeting(g,p),r.greet[k][answer]);
      const log=B.visitRecord(g,k,code);
      assert.ok(log.includes(move[1]));assert.ok(log.includes(r.visits[k].replies[answer].at(-1)));
      const seat=T.create(g,{mode:'single',seed:31+m});
      B.attachPromise(seat,p);
      const [goal,reply]=B.promiseFor(seat);
      assert.ok(B.requests[goal]);
      assert.equal(B.collectPromise(seat,p),'');
      assert.ok(completeRequest(seat,goal),r.kind+' '+goal);
      assert.ok(seat.promise.kept,r.kind+' '+goal);
      assert.equal(B.collectPromise(seat,p),'');
      seat.winner='her';seat.me=6;
      assert.equal(B.collectPromise(seat,p),reply);
      B.collectPromise(seat,p);assert.equal(p.later[k].echoes.filter(c=>c===code).length,1);
      const tour=T.create(g,{mode:'tour',seed:1});B.attachPromise(tour,p);assert.equal(B.promiseFor(tour),null);
      assert.equal(JSON.stringify(p.h),history);paths++;
    }
    assert.ok(B.rewindStory(g,p,0));
    p=B.restoreStory(g,structuredClone(p));
    assert.equal(p.later[k].read.length,r.moves.length*2);
    assert.equal(p.later[k].echoes.length,r.moves.length*2);
    assert.equal(B.activeVisit(p),null);
    assert.equal(B.beginVisit(p,k).done,false);
  }
  assert.equal(names.size,15);assert.equal(paths,126);
});

test('malformed visits cannot unlock branches or inject a single-seat reply',()=>{
  const v={...previousSix(2),lastVisit:9,met:0,later:[{done:true},null,{page:999,marks:'99',sent:true,reply:3,done:true,read:[-3,4,4,24,{},0.5],echoes:[1,4]}]};
  const p=B.restoreStory(2,v);
  assert.equal(p.later[0],null);assert.equal(p.later[2].sent,false);assert.equal(p.later[2].done,false);
  assert.deepEqual([...p.later[2].read],[4]);assert.deepEqual([...p.later[2].echoes],[4]);
  assert.equal(B.visitGreeting(2,p),'');
  const seat=T.create(2);seat.promise={code:999,k:2,kept:true};
  assert.equal(B.promiseFor(seat),null);
  assert.equal(B.collectPromise(seat,p),'');
});

function frame(g,k,v){
  const p=B.restoreStory(g,{...previousSix(k),lastVisit:k,later:{[k]:v}});
  const s=p.later[k],pages=B.visitPages(g,k,s),line=pages[s.page],last=s.page===pages.length-1;
  const before=JSON.stringify(p);
  const r=B.shotFor(g,p,{visit:true,line,who:line[0]==='*'?'scene':line[0]==='>'?'player':'her',
    tool:last&&!s.sent,asking:last&&s.sent&&s.reply===null,last});
  assert.equal(JSON.stringify(p),before);
  return r;
}

test('the later cup rhythm and needle lift follow their lines across optional asides and reloads',()=>{
  function details(g,n,result){
    const h=previousSix(0).h.slice(0,n);
    const p=B.restoreStory(g,result?{h,pick:0,read:3,result}:{h});
    const kind=B.storyPhase(g,p);
    return Array.from(B.pagesOf(g,p),(line,page)=>{
      const saved=B.restoreStory(g,{...p,page});
      const shot=B.shotFor(g,saved,{kind,line});
      return shot.detail&&[saved.page,shot.detail];
    }).filter(Boolean);
  }
  assert.deepEqual(details(2,0),[[3,'twoNotes']]);
  assert.deepEqual(details(2,4,{win:true,secret:false}),[[3,'halfBeat']]);
  assert.deepEqual(details(2,4,{win:false,secret:true}),[[4,'halfBeat']]);
  assert.deepEqual(details(1,0)[0],[0,'keepPlaying']);
  assert.deepEqual(details(1,4),[[2,'liftNeedle']]);
});

test('undoing a knock and changing a reply restore the right hand, listener and figure behind the door',()=>{
  const knocks=['','0','00','000','00','0',''];
  assert.deepEqual(knocks.map(marks=>frame(1,0,{page:3,marks}).action),
    ['toPane','hearOne','hearTwo','hearThree','hearTwo','hearOne','toPane']);
  const tape={sent:true,marks:'20',page:1};
  const heard=frame(2,2,{...tape,reply:0}),cut=frame(2,2,{...tape,reply:1});
  assert.deepEqual([heard.action,heard.channel],['nameHeard','answer']);
  assert.notEqual(cut.action,heard.action);
  assert.notEqual(cut.channel,heard.channel);
  const door={sent:true,marks:'01'};
  assert.equal(frame(4,1,{...door,reply:0,page:0}).inside,'run');
  assert.deepEqual([0,1,2].map(page=>frame(4,1,{...door,reply:1,page}).inside),['peek','impatient','open']);
});

test('returning to a line reconstructs the sound source, cut and response without adding a knock or choosing an answer',()=>{
  const both={sent:true,marks:'20'},spoken=B.visits[2].moves.find(a=>a[0]==='20').length-1;
  for(const page of [6,9])assert.equal(frame(2,2,{page}).label,'旧录音 · 漂泊者');
  assert.equal(frame(2,2,{...both,page:spoken+3}).label,'漂泊者 · 通话中');
  assert.equal(frame(2,2,{...both,page:99}).prop,'scrub');
  assert.equal(frame(2,2,{...both,reply:0,page:1}).label,'旧录音 · 守岸人');
  assert.notEqual(frame(2,2,{...both,reply:1,page:1}).label,'旧录音 · 守岸人');
  assert.equal(frame(3,0,{page:5}).next,'吻她');
  assert.equal(frame(3,0,{page:6}).frame,'eyes');
  const one={sent:true,marks:'0'};
  assert.ok(!frame(1,2,{...one,page:0}).returnTap);
  assert.equal(frame(1,2,{...one,page:1}).returnTap,true);
  assert.equal(frame(1,2,{...one,page:1}).marks,'0');
  assert.equal(frame(1,2,{sent:true,marks:'00',page:0}).returnTap,true);
  assert.equal(frame(1,2,{sent:true,marks:'000',page:1}).returnTap,false);
});

test('the recalled clink follows the order in the message, never the contents of an unrevealed cup',()=>{
  const s=T.create(2,{mode:'single',seed:32});
  assert.equal(B.clinkMemory(s),'');
  for(const [i,[marks]] of B.visits[2].moves.entries()){
    s.promise={k:2,code:i*2,kept:false};
    const expected=marks.startsWith('2')?'before':marks.endsWith('2')?'after':'';
    assert.equal(B.clinkMemory(s),expected);
    assert.equal(B.clinkMemory({...s,cups:[0,0,0]}),expected);
    assert.equal(B.clinkMemory({...s,mode:'tour'}),'');
    assert.equal(B.clinkMemory({...s,g:3}),'');
  }
  assert.equal(B.clinkMemory({...s,mode:'story',night:4,round:2}),'after');
  assert.equal(B.clinkMemory({...s,mode:'story',night:2}),'');
});

test('performance replay preserves an authored order without changing the current visit or granting its rewards',()=>{
  const p=B.restoreStory(4,{...previousSix(1),lastVisit:1,later:[null,{page:4,marks:'',read:[0],orders:{0:'21',2:'0000'}}]});
  const archive=p.later[1],snapshot=JSON.stringify(p),frames=B.replayPages(4,1,archive,0);
  assert.deepEqual(Array.from(frames.filter(f=>f.step==='mark'),f=>f.marks),['2','21']);
  assert.equal(frames.filter(f=>f.step==='choice').length,1);
  assert.equal(frames.at(-1).reply,0);
  assert.equal(B.replayPages(4,1,archive,1).length,0);
  assert.equal(JSON.stringify(p),snapshot);
  // An older archive only identifies the surviving candle. Discard impossible supplied orders.
  const old=B.restoreStory(4,{...previousSix(1),later:[null,{read:[0],orders:{0:'01'}}]});
  const canonical=B.replayPages(4,1,old.later[1],0);
  assert.equal(canonical.at(-1).marks,'12');
});

test('recording and lantern drops reorder the pending visit without sending it or duplicating marks',()=>{
  for(const g of [2,3]){
    const p=B.restoreStory(g,previousSix(1));
    B.beginVisit(p,1);reachVisitChoice(g,p,1);
    const drop=(id,slot)=>B.continueVisit(g,p,'place',{id,slot});
    assert.ok(drop(0,0));assert.ok(drop(2,1));
    assert.equal(drop(2,1),false);
    assert.equal(drop(3,0),false);assert.equal(drop('0',1),false);assert.equal(drop(2,9),false);
    assert.equal(p.later[1].marks,'02');assert.ok(drop(2,0));
    assert.equal(p.later[1].marks,'20');assert.equal(p.later[1].sent,false);
    assert.deepEqual(Array.from(p.later[1].read),[]);
    const loaded=B.restoreStory(g,structuredClone(p));
    assert.equal(loaded.later[1].marks,'20');
    assert.ok(B.continueVisit(g,loaded,'send'));
    assert.equal(B.continueVisit(g,loaded,'place',{id:2,slot:1}),false);
    assert.equal(B.visitPages(g,1,loaded.later[1])[0],B.visits[g].moves.find(r=>r[0]==='20')[1]);
  }
});

test('touch locations follow undo, continuation, and the recorded reply, without changing a seat already in progress',()=>{
  const g=1,k=2;
  let p=B.restoreStory(g,previousSix(k));
  const move=(op,v)=>assert.ok(B.continueVisit(g,p,op,v));
  B.beginVisit(p,k);reachVisitChoice(g,p,k);
  move('mark',[31,52]);move('mark',[45,60]);move('undo');
  p=B.restoreStory(g,structuredClone(p));
  assert.deepEqual(structuredClone(p.later[k].taps),[[31,52]]);
  move('send');reachVisitChoice(g,p,k);move('reply',0);reachVisitChoice(g,p,k);move('next');
  const seat=T.create(g,{seed:9});B.attachPromise(seat,p);
  assert.equal(B.memoryOf(seat),null);
  assert.equal(T.action(seat,'pass'),true);
  B.beginVisit(p,k);reachVisitChoice(g,p,k);move('mark',[66,32]);
  p=B.restoreStory(g,structuredClone(p));
  assert.deepEqual(structuredClone(B.memoryOf(seat).taps),[[31,52]]);
  const first=B.replayPages(g,k,p.later[k],0).find(f=>f.step==='mark');
  assert.deepEqual(structuredClone(first.taps),[[31,52]]);
  assert.deepEqual(structuredClone(p.later[k].taps),[[66,32]]);
  const legacy=B.restoreStory(g,{...previousSix(k),later:[null,null,{marks:'00',taps:[['90%',44],[1100,1]],read:[0]}]});
  assert.deepEqual(structuredClone(legacy.later[k].taps),[[27,65],[49,56]]);
  assert.deepEqual(structuredClone(B.replayPages(g,k,legacy.later[k],0).at(-1).taps),[[27,65]]);
  assert.equal(B.memoryOf({...seat,mode:'tour'}),null);
});

test('separate cuts for the hidden half of the call, the photograph and the invitation follow the chosen answer',()=>{
  function shot(g,k,reply,page,marks='01'){
    const p=B.restoreStory(g,{...previousSix(k),lastVisit:k,later:{[k]:{page,sent:true,marks,reply}}});
    const s=p.later[k],line=B.visitPages(g,k,s)[s.page];
    return B.shotFor(g,p,{visit:true,line});
  }
  assert.equal(shot(2,2,0,1).channel,'answer');
  assert.equal(shot(2,2,1,1).channel,undefined);
  assert.equal(shot(2,1,0,0).take,'latent');
  assert.equal(shot(2,1,0,1).take,'blue');
  assert.notEqual(shot(2,1,1,1).take,'blue');
  for(const move of B.visits[3].moves){
    const offset=move.length-1;
    assert.equal(shot(3,1,null,offset,move[0]).take,'apart');
    assert.equal(shot(3,1,null,offset+1,move[0]).take,'whole');
    assert.equal(shot(3,0,null,offset,move[0]).take,'face');
    assert.equal(shot(3,0,null,offset+1,move[0]).take,'back');
  }
});
