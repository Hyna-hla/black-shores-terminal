import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import archive from '../apps/desktop/src/arcade-archive.js';
import files from '../apps/desktop/src/arcade-files.cjs';

const json=JSON.stringify;
const slot=(game,slots)=>json({game,v:1,slots});
const data={
  arena:json({bests:{survivor:600},goals:{tavern:1},team:['a','b'],career:{survivor:{wins:1,plays:1,combo:4,last:600}}}),
  shelf:json(['action:survivor','role:qingxiao']),
  tavern:slot('tavern',{'nightTide.harbor.3':'{"records":[]}','nightTide.harbor.3.seat':'{"round":4}'}),
  overdrive:slot('overdrive',{'overdrive.arena.profile.1':'{}','overdrive.arena.profile.1.bak':'{}'}),
  blackice:slot('blackice',{cyber_zjh_mode_v2:'trial',cyber_zjh_trial_v2:'{}',cyber_zhajinhua_save_v1_legacy:'{}'}),
  pachinko:slot('pachinko',{cyber_pachinko_save_v2:'{}',cyber_pachinko_trial_100:'6500'}),
  tank:json({scene:{population:15}}),
};
const state={arcadeClears:3,rhythmMaxCombo:5,focusMinutes:127,checkinCount:9,crystals:180,
  crowns:{qingxiao:{crownedAt:1000,bestScore:1000,mode:'survivor'}},unlockedBlessings:['b_aegis'],
  unlockedMedals:['m_first','m_crown1','m_checkin'],session:'exclude-this'};
function storage() {
  const map=new Map([['settings','secret'],['black-shores.retention.v1',json(state)]]);
  return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
test('arcade bundle covers every registered workshop and studio game and projects only arcade records',async()=>{
  const code=await fs.readFile(new URL('../apps/desktop/src/arcade-v38.js',import.meta.url),'utf8');
  const section=code.split('const PIER = [')[1].split('];')[0];
  const games=Array.from(section.matchAll(/^\s*\['(\w+)'/gm),m=>m[1]);
  assert.deepEqual(games.slice().sort(),archive.pier.slice().sort());
  const s=storage();
  for(const [k,v] of Object.entries(data))s.setItem(archive.keys[k],v);
  const saved=archive.collect(s,state);
  assert.equal(saved.tavern,data.tavern);
  assert.doesNotMatch(json(saved),/secret|session|exclude-this|crystals|focusMinutes|m_checkin/);
  const restored=storage();
  const next=archive.replace(restored,saved,{...state,crystals:37,checkinCount:11,unlockedMedals:['m_focus1']}).next;
  assert.equal(next.crystals,37);assert.equal(next.checkinCount,11);
  assert.deepEqual(next.unlockedMedals,['m_focus1','m_crown1']);
  assert.equal(restored.getItem('settings'),'secret');
  assert.deepEqual(archive.collect(restored,next),saved);
});
test('untrusted bundles reject foreign slots, unsupported versions, digest changes and oversized entries before writing',()=>{
  const s=storage(),before=[...s.map];
  for(const game of ['pachinko','blackice','overdrive','tavern']) {
    assert.throws(()=>archive.replace(s,{...data,[game]:slot(game,{'not.allowed':'{}'})},state),/存档槽/);
    assert.throws(()=>archive.validate({[game]:slot('other',{})}),/存档槽/);
  }
  assert.throws(()=>archive.validate({dust:' '.repeat(4150001)}),/大小/);
  assert.throws(()=>archive.validate({settings:'{}'}),/未知/);
  assert.throws(()=>archive.validate({arena:'{"bests":{"__proto__":1}}'}),/演武/);
  const packaged=files.pack(data);
  assert.throws(()=>files.unpack({...packaged,version:11}),/版本/);
  assert.throws(()=>files.unpack({...packaged,data:{...data,tank:'{}'}}),/校验/);
  assert.deepEqual([...s.map],before);
});
test('a failed DOM storage restore rolls back all records, including the legacy profile fallback',()=>{
  const s=storage();
  s.setItem('overdrive.arena.profile.1','{"money":12}');
  s.setItem(archive.keys.road,'{"best":7}');
  const before=Object.fromEntries(s.map);
  const write=s.setItem;
  let reject=true;
  s.setItem=(key,v)=>{if(reject && key===archive.keys.tavern){reject=false;throw Error('quota');}write(key,v);};
  assert.throws(()=>archive.replace(s,data,state),/quota/);
  assert.deepEqual(Object.fromEntries(s.map),before);
  assert.equal(JSON.parse(archive.collect(s,state).overdrive).slots['overdrive.arena.profile.1'],'{"money":12}');
  const receipt=archive.replace(s,{tank:'{}'},state);
  assert.deepEqual(archive.collect(s,receipt.next),{tank:'{}'});
  assert.equal(s.getItem('overdrive.arena.profile.1'),'{"money":12}');
  receipt.rollback();assert.deepEqual(Object.fromEntries(s.map),before);
});

async function setup(t) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'shore-arcade-test-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'backup.json');
  const make=(id)=>files.createArcadeFiles({directory:()=>path.join(dir,id),dialog:{
    showOpenDialog:async(_,opts)=>({filePaths:[opts.properties.includes('openDirectory')?dir:file]}),
    showSaveDialog:async()=>({filePath:file})
  }});
  return {dir,file,a:make('a'),b:make('b'),c:make('c')};
}
test('one-file migration, local undo and checksum validation use isolated temporary profiles',async t=>{
  const {a,b,file}=await setup(t);
  await a('export',{data});
  const preview=await b('pick');assert.deepEqual(preview.data,data);
  const old={road:'{"best":99}'};
  await b('protect',{data:old});assert.deepEqual((await b('previous')).data,old);
  await fs.writeFile(file,'{"unexpected":"contents"}');
  await assert.rejects(()=>b('pick'),/版本/);
  assert.deepEqual((await b('previous')).data,old);
});
test('two offline edits create a conflict, stale choices fail and resolution converges on a third device',async t=>{
  const {a,b,c}=await setup(t);
  for(const device of [a,b,c])await device('choose');
  assert.equal((await a('sync',{data})).kind,'push');
  const pull=await b('sync',{data:{}});
  assert.equal(pull.kind,'pull');assert.deepEqual(pull.data,data);
  // Closing the window before the local write must not advance its watermark.
  const restart=await b('sync',{data:{}});
  assert.equal(restart.kind,'pull');await b('commit',{ticket:restart.ticket});
  assert.equal((await b('sync',{data})).kind,'same');
  const left={...data,drill:'{"totalBlocks":2}'},right={...data,road:'{"best":20}'};
  await a('sync',{data:left});
  const conflict=await b('sync',{data:right});assert.equal(conflict.kind,'conflict');
  assert.equal((await b('sync',{data:right})).kind,'conflict');
  await assert.rejects(()=>b('sync',{data:{...right,legs:'{}'},choice:'local',revision:conflict.revision}),/变化/);
  await b('sync',{data:right,choice:'local',revision:conflict.revision});
  for(const [device,current] of [[a,left],[c,{}]]) {
    const resolution=await device('sync',{data:current});
    assert.equal(resolution.kind,'pull');assert.deepEqual(resolution.data,right);
    await device('commit',{ticket:resolution.ticket});
    assert.equal((await device('sync',{data:right})).kind,'same');
  }
  await a('stop');assert.equal((await a('sync',{data:left})).kind,'off');
  assert.equal((await b('sync',{data:right})).kind,'same');
});
test('a corrupt cloud replica never overwrites the local copy or a valid peer',async t=>{
  const {a,b,dir}=await setup(t);
  await a('choose');await b('choose');
  await a('sync',{data});
  const cloud=path.join(dir,'BlackShores-Arcade');
  const original=path.join(cloud,(await fs.readdir(cloud))[0]);
  const raw=await fs.readFile(original,'utf8');
  await fs.writeFile(path.join(cloud,'shore-arcade-0123456789abcdef.json'),'{"truncated"');
  await assert.rejects(()=>b('sync',{data}),/JSON/);
  assert.equal(await fs.readFile(original,'utf8'),raw);
});
test('clearing browser storage cannot silently replace a good cloud version with an empty one',async t=>{
  const {a}=await setup(t);
  await a('choose');await a('sync',{data});
  const conflict=await a('sync',{data:{}});
  assert.equal(conflict.kind,'conflict');
  const recovered=await a('sync',{data:{},choice:conflict.options[0].id,revision:conflict.revision});
  assert.equal(recovered.kind,'pull');assert.deepEqual(recovered.data,data);
});

test('bestGrade survives export, pack, unpack and restore with strict career fields',()=>{
  const arena=(bestGrade,plays=1)=>json({career:{survivor:{bestGrade,plays}}});
  for(const grade of ['SSS · 绝响','x'.repeat(32)]){
    const source=storage(),target=storage();
    source.setItem(archive.keys.arena,arena(grade));
    const saved=archive.collect(source,state);
    const bundle=files.unpack(JSON.parse(json(files.pack(saved))));
    archive.replace(target,bundle.data,state);
    assert.equal(JSON.parse(target.getItem(archive.keys.arena)).career.survivor.bestGrade,grade);
  }
  for(const value of [arena('x'.repeat(33)),arena(5),arena(null),arena('S','1'),arena('S',-1)]){
    assert.throws(()=>files.pack({arena:value}),/演武战绩格式有误/);
    assert.throws(()=>archive.replace(storage(),{arena:value},state),/演武战绩格式有误/);
  }
});

test('tavern puzzle marks, intimacy and gallery survive archive export, pack, unpack and restore',()=>{
  const profile=json({
    version:4,guest:4,mode:'single',
    records:[
      {id:'changli',n:2,w:1,found:true,chats:3,endings:27},
      {id:'shorekeeper',n:1,w:1,found:false,chats:1,endings:16},
      {id:'aemeath',n:2,w:2,found:true,chats:2,endings:24},
      {id:'si',n:1,w:0,found:false,chats:0,endings:1},
      {id:'denia',n:4,w:2,found:true,chats:5,endings:27}
    ],
    chains:2,tours:1,riddles:{spark:2,mirror:1},lastLetter:'aemeath',
    letters:{aemeath:{h:[{pick:1,win:false,secret:true}],read:1,page:4,pick:null,seat:null,result:null,album:[2],lastVisit:2,met:2,
      later:[null,null,{page:6,marks:'20',sent:false,reply:null,done:false,read:[6,8],echoes:[6]}]}}
  });
  const source=storage(),target=storage();
  source.setItem(archive.keys.tavern,slot('tavern',{'nightTide.harbor.3':profile}));
  const saved=archive.collect(source,state);
  const bundle=files.unpack(JSON.parse(json(files.pack(saved))));
  archive.replace(target,bundle.data,state);
  const restored=JSON.parse(JSON.parse(target.getItem(archive.keys.tavern)).slots['nightTide.harbor.3']);
  assert.equal(restored.records[4].chats,5);
  assert.equal(restored.records[4].endings,27);
  assert.deepEqual(restored.riddles,{spark:2,mirror:1});
  assert.equal(restored.lastLetter,'aemeath');
  assert.deepEqual(restored.letters,JSON.parse(profile).letters);
});
