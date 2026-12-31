import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gardenAction } from '../assets/atlas/farm.cjs';
import { encode, decode } from '../assets/atlas/voyage.cjs';
import { createNteVerifier } from '../apps/desktop/src/community-bridge.cjs';
import { createCommunityIpcController } from '../apps/desktop/src/community-ipc.cjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { runInNewContext } from 'node:vm';

const desktopSource = name => fs.readFileSync(new URL('../apps/desktop/src/'+name,import.meta.url),'utf8');

test('hall shader mirror and all shelf coordinates agree with the picker',()=>{
  const window={};
  runInNewContext(desktopSource('hall-light.js'),{window});
  runInNewContext(desktopSource('hall-art.js'),{window});
  // Git can convert physical line endings independently of the escaped string in the bundle.
  const source=desktopSource('hall-light.glsl').replaceAll('\r\n','\n');
  assert.equal(window.HallLight.replaceAll('\r\n','\n'),source);
  const {units,slot,indexFor}=window.HallArt;
  const room={HALF_ROOM:'width',HEIGHT:'height',EYE:'eye',PITCH:'pitch',START:'origin',END:'end',FOCUS:'focal'};
  for(const [name,key] of Object.entries(room)){
    const match=source.match(new RegExp('\\b'+name+'\\s*=\\s*([.\\d]+)'));
    assert.equal(Number(match?.[1]),units[key],name);
  }
  for(let i=0;i<units.bays*units.cols*3*2;i++){
    const p=slot(i);
    assert.equal(indexFor(p.bay,p.side,p.col,p.row),i);
    assert.ok(p.x>=units.margin && p.x+p.w<=units.size-units.margin);
    assert.ok(p.y>=0 && p.y+p.h<=units.tall);
  }
});

test('coast radio restores both original songs and shuffles without repeats before a full pass',()=>{
  const prefs=new Map(),window={};
  runInNewContext(desktopSource('coast-radio.js'),{window,localStorage:{getItem:key=>prefs.get(key)??null}});
  const radio=window.CoastRadio;
  const tracks=[{id:'dusk'},{id:'harbor'},...radio.added];
  for(const [index,track] of tracks.entries()){
    prefs.set('omni-shore-song',track.id);
    assert.equal(radio.restore(tracks),index);
    assert.ok(radio.duration(index)>0);
  }
  prefs.set('omni-shore-song','harbor');
  prefs.set('omni-shore-play-mode','shuffle');
  const seen=new Set([1]);
  for(let i=1;i<tracks.length;i++){
    radio.advance((op,index)=>{
      assert.equal(op,'select');
      assert.ok(tracks[index] && !seen.has(index));
      prefs.set('omni-shore-song',tracks[index].id);
      seen.add(index);
    },assert.fail);
  }
  assert.equal(seen.size,tracks.length);
  prefs.set('omni-shore-play-mode','one');
  assert.equal(radio.advance(assert.fail,()=>'replayed'),'replayed');
  prefs.set('omni-shore-play-mode','all');
  assert.equal(radio.advance(op=>op,assert.fail),'next');
});

test('web session requires a current user from the official profile, never a guest cookie or redirect', async () => {
  const snapshot={currentUrl:'https://www.tajiduo.com/bbs/index.html#/home?id=2',
    capturedTokens:{},localStorage:{},cookiesByHost:{'bbs-api.tajiduo.com':'guest=x'}};
  let calls=0;
  const verify=createNteVerifier(async (url,opts)=>{
    calls++;
    assert.equal(url,'https://bbs-api.tajiduo.com/usercenter/wapi/getUserFullInfo');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.method,'GET');
    return Response.json(opts.headers.Cookie==='guest=x'?{code:401}:{code:0,data:{user:{uid:101}}});
  });
  assert.equal(await verify({...snapshot,currentUrl:'https://id.wanmei.com/'}),false);
  assert.equal(await verify(snapshot),false);
  assert.equal(await verify(snapshot),false);
  assert.equal(calls,1);
  snapshot.cookiesByHost['bbs-api.tajiduo.com']='web_session=test';
  assert.equal(await verify(snapshot),true);
  assert.equal(snapshot.webVerified,true);
  assert.equal(calls,2);
});

test('verified cookie-only sessions replace stale tokens and survive a restart without entering IPC snapshots', async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coast-signin-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let req;
  const controller=()=>createCommunityIpcController({
    userDataDir:dir,
    safeStorage:{isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()},
    fetchImpl:async(url,opts)=>{req=opts; return Response.json({code:0,data:{roles:[{uid:'101'}]}})},
    openWindow:async()=>({completed:true,webVerified:true,cookiesByHost:{'bbs-api.tajiduo.com':'web=testfixture'}}),
  });
  const c=controller();
  const {account}=await c.handle('addAccount',{adapterId:'nte',alias:'T'});
  c.bridge.vault.set('nte',account.accountId,{token:'old'});
  const result=await c.handle('openAuth',{accountId:account.accountId});
  assert.ok(result.savedToVault);
  assert.ok(result.completed);
  assert.equal(new Headers(req.headers).get('cookie'),'web=testfixture');
  assert.equal(new Headers(req.headers).has('authorization'),false);
  assert.ok(!JSON.stringify(result).includes('testfixture'));
  assert.equal(controller().bridge.vault.get('nte',account.accountId).cookiesByHost['bbs-api.tajiduo.com'],'web=testfixture');
});

function farm(){
  let saved={plots:Array(18).fill(null),stock:[0,0,0]},now=1000000;
  return {
    run:(op,slot,crop)=>gardenAction(saved,v=>saved=structuredClone(v),op,slot,crop,now,'lily'),
    later:n=>now+=n,
    get save(){return saved}
  }
}
test('mixed rows give dew once, acceleration stays on one island and orders spend exact stock once',()=>{
  const f=farm();
  f.run('plant',0,0);f.run('plant',1,1);f.run('plant',2,2);
  f.run('plantAll',0,0);f.run('plantAll',1,0);
  f.run('waterAll',0);f.run('waterAll',1);f.run('waterAll',0);
  assert.equal(f.save.studio.dew,1);
  assert.ok(f.run('hasten',2).error);
  assert.equal(f.save.studio.dew,1);
  f.run('hasten',0);
  f.run('harvestAll',0);f.run('harvestAll',1);
  assert.deepEqual(f.save.stock,[4,0,0]);
  assert.ok(f.run('deliver',1,0).error);
  assert.ok(f.run('deliver',0,0).changed);
  assert.ok(f.run('deliver',0,0).error);
  assert.deepEqual(f.save.stock,[1,0,0]);
  assert.equal(f.save.studio.dew,1);
  assert.deepEqual(f.save.studio.shipments,[1,0,0]);
  f.later(30000);f.run('harvestAll',1);
  assert.deepEqual(f.save.stock,[7,0,0]);
});
test('tape repairs persist, replay gives no extra dew and malformed saves fail',()=>{
  const f=farm();
  assert.equal(f.run('signal','constructor').pattern,undefined);
  assert.ok(f.run('master','lily',[]).error);
  for(let i=0;i<4;i++){
    const {pattern,level}=f.run('signal','lily');
    assert.equal(level,Math.min(i,3));
    const answer=level===0?pattern:level===1?pattern.reverse():pattern.map(n=>2-n);
    assert.ok(f.run('master','lily',answer).message);
  }
  const data=decode(encode(f.save)).data;
  assert.equal(data.studio.masters.lily,3);
  assert.equal(data.studio.dew,3);
  data.studio.masters.lily=4;
  assert.throws(()=>encode(data));
});
