import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fresh,actInRun,rivals} from '../assets/atlas/brawl.js';
import * as play from '../assets/atlas/challenge.js';
import gear from '../assets/atlas/tidepack.cjs';
import {engine} from '../assets/atlas/voyage.cjs';

test('Overdrive Arena is registered as an offline workshop cabinet', () => {
 const arcade=fs.readFileSync(path.join('apps','desktop','src','arcade-v38.js'),'utf8');
 const gallery=fs.readFileSync(path.join('apps','desktop','src','arcade-gallery.js'),'utf8');
 const game=fs.readFileSync(path.join('assets','atlas','pier','overdrive.html'),'utf8');
 assert.match(arcade, /\['overdrive','超频战场'/);
 assert.match(arcade, /sandbox="allow-scripts allow-pointer-lock"/);
 assert.match(gallery, /overdrive:\['第一人称射击'/);
 assert.match(game,/startPier\("overdrive"/);
 assert.doesNotMatch(game,/<script\b[^>]*src=|<link\b[^>]*stylesheet|url\(['"]?\.\//i);
 const script=game.match(/<script>([\s\S]*?)<\/script>/)[1];
 assert.ok(game.includes("script-src 'sha256-"+createHash('sha256').update(script).digest('base64')+"'"));
 assert.match(game,/font-src data:/);
});

test('A brawl draft never enters an expedition and a restart discards the draft',()=>{
 let r=fresh(),first=structuredClone(r);
 for(const op of ['up','break','supply','train','wear','take'])assert.equal(actInRun(r,op,1),null);
 const result=actInRun(r,'fight',1,{},()=>.4);
 assert.equal(result.receipt.won,true);
 assert.equal(actInRun(result.p,'fight',1),null);
 const round=actInRun(result.p,'take',2).p;
 assert.equal(round.items.length,9);
 assert.equal(round.round,1);
 assert.equal(actInRun(round,'take',2),null);
 assert.deepEqual(fresh(),first);
 assert.deepEqual(r,first);
 assert.equal(round.dust,undefined);
 assert.equal(rivals.length,5);
});
test('Legacy outfit copies are preserved, and expedition slots survive a real save export',()=>{
 const id='qingxiao',p=gear.read({},id);p.train=[21,24,13];
 const other=p.items[7];other.x=4;other.y=3;other.plus=16;
 const before=structuredClone(p);
 assert.equal(gear.outfit(p)[2],other.id);assert.deepEqual(p,before);
 const changed=gear.change(p,id,[],{op:'wear',index:3,rev:0}).p;
 assert.equal(gear.outfit(changed)[2],3);assert.equal(changed.items.length,p.items.length);
 assert.equal(changed.items[7].plus,16);
 assert.ok(gear.change(changed,id,[],{op:'break',index:3,rev:1}).error);
 const value={plots:Array(18).fill(null),stock:[0,0,0],tidepacks:{[id]:changed}};
 const api=engine({read:()=>JSON.stringify(value),write:()=>assert.fail('Export attempted a write')});
 const archive=JSON.parse(api(id,'export'));
 assert.deepEqual(archive.data.tidepacks[id].outfit,changed.outfit);
 assert.throws(()=>gear.read({tidepacks:{[id]:{...changed,outfit:[1,1,1,1,1,1,1,1]}}},id));
 assert.deepEqual(fresh().train,[0,0,0]);
});
const testActor=id=>({id,motions:[null,{duration:1,events:[.39]},{duration:1.9,events:[.31,.79,1.15]},{duration:6,name:'测试',contact:4.55,events:[3.34,4.55]}]});
test('A single ultimate costs the team one charge, the clock freezes and a late skip cannot double hit',()=>{
 const s=play.combat([testActor('cinderella'),testActor('lacrimosa')],[3,5,4],0);
 assert.equal(play.cast(s,0,true),false);
 for(let i=0;i<7200&&(s.phase==='play'||s.phase==='gap');i++){
   if(play.warning(s))play.cast(s,0)||play.cast(s,1);
   play.defend(s,1/120);
 }
 assert.equal(s.phase,'pick');assert.ok(s.shattered>0);
 play.pick(s,1);assert.equal(s.wave,2);
 const life=s.life,time=s.t;
 assert.equal(play.cast(s,0,true),true);
 play.defend(s,3.5);assert.equal(s.life,life);
 play.defend(s,1.1);assert.ok(s.life<life);const hit=s.life;
 play.project(s,0,true);assert.equal(s.life,hit);assert.equal(s.t,time);
 assert.equal(play.cast(s,1,true),false);
});
test('Blade and shield use the same impact clock as the indicator, all twelve platforms are reachable',()=>{
 const s=play.tower();
 for(let i=0;i<36*120&&s.phase==='play';i++){
   if(play.aim(s)==='准')play.throwBlade(s);
   play.climb(s,1/120);
 }
 assert.ok(s.won);assert.equal(s.floor,12);assert.equal(s.hearts,3);
 const miss=play.tower();play.throwBlade(miss);play.climb(miss,.24);assert.equal(miss.hearts,2);
});
