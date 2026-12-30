import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createLife,react,endpoint,fields,describe} from '../apps/desktop/src/life.cjs';
import {createScreen} from '../apps/desktop/src/life-screen.cjs';
import {createDirector} from '../apps/desktop/src/cursor-cat/modes.cjs';
import {dispatchPacket} from '../apps/desktop/src/input-windows.cjs';
import {normalizeSettings} from '../apps/desktop/src/settings.cjs';
import {sanitizeSettingsPatch} from '../apps/desktop/src/control.cjs';

const device=(kind,value)=>({kind,value,ok:true});
test('Life cards use observed changes, not the first sample or stale values',()=>{
  assert.equal(react(undefined,device('presence','home')),undefined);
  assert.equal(react({ok:false},device('battery',15)),undefined);
  for(const [kind,a,b,clip] of [['light','on','off','doze'],['presence','not_home','home','greet'],['steps',1200,6500,'cheer'],['idle',18,0,'greet']]){
    assert.equal(react(device(kind,a),device(kind,b),6000)?.clip,clip);
    assert.equal(react(device(kind,b),device(kind,b),6000),undefined);
  }
  assert.equal(describe({id:'sensor.band_steps',kind:'auto'},{entity_id:'sensor.band_steps',state:'unavailable'}).ok,false);
  assert.throws(()=>endpoint('http://example.org'));
  assert.throws(()=>endpoint('https://person:plaintext@example.org'));
  assert.throws(()=>fields([{id:'../admin'}]));
});
test('Gateway reads only the listed entities. A new host never inherits the old token',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'companion-life-'));
  const events=[],routes=[];let value=4300,clock=Date.now();
  const server=http.createServer((req,res)=>{
    routes.push([req.url,req.method,req.headers.authorization]);
    if(req.url.endsWith('removed')){res.writeHead(404);res.end();return}
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({entity_id:'sensor.band_steps',state:String(value),attributes:{friendly_name:'手环',unit_of_measurement:'步'}}));
  });
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const base='http://127.0.0.1:'+server.address().port;
  // Stand-in for platform safeStorage; exercise real HTTP transport on loopback.
  const safeStorage={isEncryptionAvailable:()=>true,encryptString:()=>Buffer.from('test blob'),decryptString:()=> 'mock-token'};
  const cfg={root,safeStorage,now:()=>clock,local:()=>[],paused:()=>false,say:e=>{events.push(e);return true}};
  let client=createLife(cfg);
  t.after(()=>{client.close();server.close();server.closeAllConnections();fs.rmSync(root,{recursive:true,force:true})});
  const items=[{id:'sensor.band_steps',kind:'steps'}];
  await client.handle('flags',{local:false,alerts:true,goal:6000});
  await client.handle('attach',{base,items,token:'mock-token'});
  assert.equal(client.view().items[0].value,4300);
  assert.equal(events.length,0);
  assert(!JSON.stringify(client.view()).includes('mock-token'));
  assert(!fs.readFileSync(path.join(root,'companion-life.json'),'utf8').includes('mock-token'));
  value=6021;clock+=62000;
  await client.handle('refresh');await client.handle('refresh');
  assert.deepEqual(events.map(e=>e.clip),['cheer']);
  assert(routes.every(r=>r.join(' ')==='/api/states/sensor.band_steps GET Bearer mock-token'));
  await assert.rejects(client.handle('attach',{base:'http://localhost:8989',items}),/重新填写/);
  await assert.rejects(client.handle('attach',{base,items:[{id:'sensor.removed'}]}),/未找到实体/);
  client.close();client=createLife(cfg);
  await client.handle('refresh');
  assert.equal(client.view().items[0].value,6021);
  await client.handle('detach');
  assert.equal(client.view().items.length,0);
  assert.equal(client.view().ha,null);
});

test('Pairing is single use, serves only the current rig and releases on heartbeat loss',async t=>{
  let when=Date.now();
  const moved=[];
  const app=createScreen({current:()=>({id:'shorekeeper',name:'守岸人'}),available:()=>[{ip:'127.0.0.1'}],
    now:()=>when,pack:async id=>JSON.stringify({id}),away:v=>moved.push(v)});
  t.after(()=>app.stop());
  await app.start('127.0.0.1');
  const {url,code}=app.view().session;
  const send=(k,h={})=>fetch(url+'/'+k,{method:'POST',headers:h});
  assert.equal((await send('pack')).status,403);
  assert.equal((await send('pair',{'X-Code':'000000'})).status,403);
  const {token}=await (await send('pair',{'X-Code':code})).json();
  assert(token);
  assert.equal((await send('pair',{'X-Code':code})).status,403);
  assert(!app.view().session.code);
  const headers={'X-Screen':token};
  assert.equal((await send('pack',{...headers,'X-Actor':'other'})).status,403);
  assert.equal((await (await send('pack',{...headers,'X-Actor':'shorekeeper'})).json()).id,'shorekeeper');
  assert.deepEqual(moved,[]);
  assert((await send('ready',headers)).ok);
  assert(app.active);
  when+=19000;
  await new Promise(ok=>setTimeout(ok,1150));
  assert.deepEqual(moved,[true,false]);assert(!app.active);
});
test('Typing scenes coalesce releases and ignore key-down repeats and mouse packets',()=>{
  let shows=0,time=0;
  const pulse=createDirector(()=>shows++);
  const event=(type,flags)=>{
    const p=Buffer.alloc(48);p.writeUInt32LE(type);p.writeUInt16LE(flags,type===1?26:28);
    dispatchPacket(p,keys=>{if(keys)pulse(time)});time+=150;
  };
  for(let i=0;i<12;i++){event(1,0);event(0,1)}
  assert.equal(shows,0);
  for(let i=0;i<40;i++)event(1,1);
  assert.equal(shows,1);
  time+=24500;
  for(let i=0;i<9;i++)event(1,1);
  assert.equal(shows,2);
  assert.deepEqual(normalizeSettings({catPins:{lucille:'fish'}},[]).catPins,{});
  assert.equal(sanitizeSettingsPatch({catPins:{maodie:'tea'}},[]).ok,false);
});

