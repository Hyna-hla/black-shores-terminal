import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runInNewContext, Script} from 'node:vm';
import {pierPages} from '../tools/lib/stage-atlas.mjs';
import {pierMenu} from '../assets/atlas/pier.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const games=['tank','drill','mint','dust','legs','timber','tribe'];

test('Every arcade cabinet is playable as local HTML with only its own pinned scripts',()=>{
  const pages=new Map(pierPages(root));
  assert.deepEqual([...pages.keys()],games);
  assert.deepEqual([...pierMenu().matchAll(/data-pier="(\w+)"/g)].map(m=>m[1]),games);
  for(const [name,doc] of pages){
    assert.doesNotMatch(doc,/<script\b[^>]*src=|<link\b[^>]*stylesheet|@import\s|<(audio|img|video|source)\b[^>]*src="https?:/i,name);
    const policy=doc.match(/script-src ([^;]+)/)[1].split(' ');
    const scripts=[...doc.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length>=2,name);
    assert.deepEqual(scripts.map(([,js])=>{
      new Script(js,{filename:name});
      return "'sha256-"+createHash('sha256').update(js).digest('base64')+"'";
    }),policy,name);
  }
});

test('Returning while a snapshot is compressing waits for the save before closing',async()=>{
  const events=[], handlers={};
  const parent={postMessage:msg=>events.push(msg)};
  let finish;
  const env={
    matchMedia:()=>({matches:false}),setInterval(){},
    document:{addEventListener(){}},
    window:{parent,addEventListener:(name,fn)=>{handlers[name]=fn}},
    release:()=>new Promise(resolve=>{finish=resolve})
  };
  const code=readFileSync(new URL('../assets/atlas/pier/link.js',import.meta.url),'utf8');
  runInNewContext(code+`
    let score;
    TideGame.mount(()=>{score=JSON.parse(TideGame.getItem('run')).score},async()=>{
      await release();
      TideGame.setItem('run',JSON.stringify({score:score+1}));
    },()=>{});
  `,env);
  const send=(kind,source=parent)=>handlers.message({
    source,data:{channel:events[0].channel,kind,data:'{"score":8}',awards:{}}
  });
  await send('init',{});
  assert.deepEqual(events.map(e=>e.kind),['hello']);
  await send('init');
  const leave=send('leave');
  assert.ok(!events.some(e=>e.kind==='left'));
  finish();
  await leave;
  assert.deepEqual(events.map(e=>e.kind),['hello','ready','save','left']);
  assert.equal(JSON.parse(events[2].data).score,9);
});

test('Partial local saves and unordered experiment medals cannot break the lobby',()=>{
  const saved={dust:{medals:{0:true,2:true}},legs:{index:3,laps:{}},tribe:{wave:3,totalKills:11}};
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem(key){return JSON.stringify(saved[key.split('.')[2]])||'{'}
    }});
    const lobby=pierMenu();
    assert.match(lobby,/实验 2 \/ 3/);
    assert.match(lobby,/赛道 4/);
    assert.match(lobby,/第 3 波/);
  }finally{
    if(old)Object.defineProperty(globalThis,'localStorage',old);
    else delete globalThis.localStorage;
  }
});
