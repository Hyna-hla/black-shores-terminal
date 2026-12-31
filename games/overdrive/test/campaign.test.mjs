import test from 'node:test'
import assert from 'node:assert/strict'
import r from '../tools/rules.mjs'
const {fresh,decode,spent,buyPerk,unlockMap,quotePerk,perks,phase,mission,CampaignRun,travelFloor,
       campaignState,Operation,patrolIndex,patrolPrize,qualityOdds,rollQuality,contractIncome}=r
const reload=p=>decode(JSON.stringify(p))
const newRun=(n=0,selected=n)=>{
 const p=fresh();p.ops.mode='campaign';p.campaign=campaignState({cleared:n,selected})
 return new Operation(p,6)
}
const playSegment=(o,dt=.25)=>{
 const c=o.campaign
 for(let i=0;i<20000;i++){
   o.step(dt)
   if(i%4===0)c.kill(c.marked||1,true,2)
   if(c.tick(dt,c.site>=0,c.command)){
     const paid=o.completePhase()
     assert.ok(paid>0)
     assert.equal(o.completePhase(),0)
     return paid
   }
 }
 throw Error('stage stalled '+c.spec.code+' '+c.leg)
}
test('all 300 assignments, 60 checkpoints and 10 commanders cannot beat the active play floor',()=>{
 const p=fresh();p.ops.mode='campaign'
 let n=0,bosses=0,draws=0
 const plans=new Set()
 for(let i=0;i<60;i++){
   const o=new Operation(p,6),c=o.campaign
   assert.equal(c.spec.index,i);plans.add(c.spec.name)
   for(let j=0;j<5;j++){
     const a=phase(i,j)
     assert.equal(a.kind,mission(i).sequence[j])
     if(a.kind==='b')bosses++
     if(j===2||j===4){
       o.run.deal(r.random(i*5+j),false)
       o.run.choose(0);p.campaign.picks=o.run.chosen.map(d=>d.code);draws++
     }
     const start=p.campaign.seconds
     playSegment(o)
     assert.ok(p.campaign.seconds-start>=a.charge/r.sprint-1e-6)
     const saved=reload(p)
     assert.equal(saved.campaign.checkpoint,(j+1)%5)
     assert.equal(saved.money,p.money);assert.equal(saved.earned,p.earned)
     if(j<4){
       assert.equal(o.finish('test'),undefined)
       assert.equal(new Operation(saved,6).campaign.leg,j+1)
     }
     n++
   }
   const report=o.finish('test');assert.ok(report.won)
   assert.equal(report.cash,report.objective)
   assert.equal(p.campaign.cleared,i+1)
   assert.strictEqual(o.finish('test'),report)
 }
 assert.equal(n,300);assert.equal(bosses,10);assert.equal(draws,120);assert.equal(plans.size,60)
 assert.equal(travelFloor(),19750);assert.equal(travelFloor(r.finalAccess),18100)
 assert.ok(travelFloor(59)>18000);assert.ok(p.campaign.first>=19750)
 assert.equal(p.ops.records.campaign.wins,60)
})
test('no idle progress, no signal across deaths, active site and support give finite rewards',()=>{
 const o=newRun(),c=o.campaign
 c.tick(60,false,false);assert.equal(c.charge,0)
 c.kill(1,true,1);c.tick(20,false,false);assert.ok(Math.abs(c.charge-7.8)<1e-6)
 const last=c.charge;c.kill(1,true,2);c.die();c.tick(11,false,false);assert.equal(c.charge,last)
 while(c.score<c.assignment.quota)c.kill(1,false,1)
 const seen=new Set()
 for(let i=0;i<12;i++){
   seen.add(c.side)
   if(c.site>=0)c.tick(2,true,false)
   else c.kill(c.marked||1,true,1)
 }
 assert.equal(seen.size,3);assert.equal(c.totalSupport,12)
 assert.equal(playSegment(o),Math.round(c.spec.unit*1.18))
 assert.equal(c.site,1);c.tick(2,true,false);assert.equal(c.score,2)
 assert.equal(c.charge,2);assert.equal(c.contact,0)
})
test('replays never consume a frontier checkpoint, rescue, draft, first clear or better rating',()=>{
 const p=newRun(8,0).profile
 Object.assign(p.campaign,{checkpoint:3,picks:['rescue'],deaths:2,rescued:true,seconds:4418,ratings:Array(8).fill(3)})
 const replay=new Operation(p,6)
 replay.campaign.die();replay.campaign.die()
 assert.equal(replay.run.rescued,false)
 for(let i=0;i<5;i++)playSegment(replay)
 const result=replay.finish('port')
 assert.equal(result.campaign.rating,'A');assert.equal(result.campaign.frontier,false)
 assert.equal(p.campaign.ratings[0],3);assert.equal(p.campaign.seconds,4418)
 p.campaign.selected=8
 const o=new Operation(reload(p),6)
 assert.equal(o.campaign.leg,3);assert.equal(o.run.chosen[0].code,'rescue')
 assert.equal(o.run.rescued,true);assert.equal(o.campaign.deaths,2)
 assert.equal(o.campaign.state.cleared,8)
})
test('commander departure requires a boss kill, postgame tour visits all maps once per cycle',()=>{
 const o=newRun(5),c=o.campaign
 for(let i=0;i<4;i++)playSegment(o)
 while(!c.command){c.kill(1,true,1);assert.equal(c.tick(.5,false,false),false)}
 assert.equal(c.tick(31,false,false),false);assert.equal(o.completePhase(),0)
 assert.equal(c.tick(.1,false,true),true);assert.ok(o.completePhase()>0);assert.equal(c.done,true)
 const p=newRun(60,5).profile;p.campaign.seconds=p.campaign.first=23456
 const seen=new Set()
 for(let j=0;j<60;j++){
   const q=new Operation(p,6)
   seen.add(q.campaign.spec.index)
   assert.equal(q.campaign.patrol,true);assert.equal(q.campaign.assignment.count,5)
   assert.equal(p.campaign.selected,patrolIndex(p.campaign))
   const prize=patrolPrize(p.campaign)
   for(let k=0;k<5;k++)playSegment(q)
   assert.ok(q.finish('test').cash>=prize);assert.equal(p.campaign.patrols,j+1)
   assert.equal(p.campaign.first,23456);assert.equal(p.campaign.cleared,60)
 }
 assert.equal(seen.size,60);assert.equal(p.campaign.selected,5)
})
test('cash alone cannot bypass the progression floor, including ten-rank, maximum and pinned purchases',()=>{
 const p=fresh();p.money=p.earned=5e11
 for(let i=0;i<6;i++)for(const d of perks)buyPerk(p,d.id,Infinity)
 for(const id of ['lock','trigger','breach'])assert.equal(p.levels[id],10)
 assert.equal(p.levels.bounty,undefined);assert.equal(unlockMap(p,'zenith'),false)
 const before=p.money
 assert.equal(buyPerk(p,'lock',10),false);assert.equal(p.money,before)
 p.campaign=campaignState({cleared:55});p.goal='bounty'
 assert.equal(r.upgradeGoal(p).need,56)
 for(let i=0;i<3;i++)for(const d of perks)buyPerk(p,d.id,Infinity)
 assert.equal(p.levels.trigger,39);assert.equal(quotePerk(p,'trigger',10).steps,0)
 assert.equal(unlockMap(p,'zenith'),false);assert.equal(buyPerk(p,'bounty'),false)
 p.campaign=campaignState({cleared:56});assert.ok(unlockMap(p,'zenith'));assert.ok(buyPerk(p,'bounty'))
 assert.equal(quotePerk(p,'trigger',10).steps,10);assert.ok(buyPerk(p,'trigger',Infinity))
 assert.equal(p.levels.trigger,50)
 p.campaign=campaignState({cleared:0})
 const grandfathered=reload(p)
 assert.equal(grandfathered.levels.trigger,50);assert.ok(grandfathered.unlocked.includes('zenith'))
 assert.equal(grandfathered.earned,spent(grandfathered)+grandfathered.money)
})
test('previous preview loadouts retain owned guns, custom bindings and tuning without any combat abilities',()=>{
 const p=fresh()
 p.owned.push('smg');p.levels={scan:15,magnet:3};p.money=2715;p.earned=spent(p)+p.money
 p.bindings.AimHead='KeyX';p.bindings.KeyX='KeyZ'
 p.core='pulse';p.mastery={pulse:3};p.livery='pulse'
 p.kits=[{gun:'smg',core:'pulse',tuning:{scan:10,lock:50}},{gun:'rail',tuning:{}},{gun:'pistol',tuning:{scan:99,magnet:0}}]
 const q=reload(p)
 assert.equal(q.livery,p.livery);assert.ok(!('core'in q)&&!('mastery'in q))
 assert.equal(r.actionFor(q.bindings,'KeyX'),'AimHead');assert.equal(r.actionFor(q.bindings,'KeyZ'),'')
 assert.equal(r.applyKit(q,1),false)
 assert.deepEqual(q.kits[0],{gun:'smg',tuning:{scan:10}})
 assert.equal(r.applyKit(q,0),true);assert.equal(q.gun,'smg');assert.equal(r.effective(q,'scan'),10)
 assert.equal(r.applyKit(q,2),true);assert.deepEqual(q.tuning,{magnet:0})
 assert.equal(q.money,p.money);assert.equal(reload(q).earned,p.earned)
 assert.deepEqual(q.levels,p.levels)
})
test('legacy bindings, modifier aliases, side buttons, key conflicts and reloads',()=>{
 const p=fresh();delete p.bindings;const q=reload(p),keys=q.bindings
 assert.equal(r.actionFor(keys,'ControlLeft'),'ControlLeft')
 assert.equal(r.remap(keys,'AimHead','ControlLeft'),'')
 assert.equal(r.actionFor(keys,'ControlLeft'),'AimHead')
 assert.equal(r.actionFor(keys,'ControlRight'),'ControlRight')
 assert.equal(r.remap(keys,'AimTrack','Mouse3'),'');assert.equal(r.remap(keys,'AutoTrigger','Mouse4'),'')
 assert.ok(r.remap(keys,'KeyV','Mouse3'));assert.equal(keys.KeyV,'KeyV')
 assert.ok(r.remap(keys,'KeyV','Escape'));assert.ok(r.remap(keys,'KeyV','KeyB'))
 assert.equal(r.remap(keys,'KeyR','KeyJ'),'');assert.equal(r.actionFor(keys,'KeyR'),'')
 assert.equal(r.actionFor(keys,'KeyJ'),'KeyR')
 assert.deepEqual(reload(q).bindings,keys)
 assert.ok(r.remap(keys,'KeyV','KeyM'))
 const old=r.readKeys({...keys,KeyR:'KeyM',KeyV:'KeyR',KeyH:'KeyV'})
 assert.deepEqual(old,{...keys,KeyR:'KeyH',KeyV:'KeyR',KeyH:'KeyV'})
 assert.equal(r.actionFor(old,'KeyM'),'KeyM');assert.equal(r.actionFor(old,'Tab'),'Tab')
 const migrated=r.readKeys({...keys,KeyR:'KeyM',AutoTrigger:'KeyR'})
 assert.equal(migrated.AutoTrigger,'KeyR');assert.equal(r.actionFor(migrated,migrated.KeyR),'KeyR')
 assert.deepEqual(r.readKeys(migrated),migrated)
 assert.deepEqual(r.readKeys({...keys,Fire:'Mouse3'}),r.defaultKeys())
})
test('only a new clear or a patrol pays the active income invoice once, at historical prices',()=>{
 for(const [cleared,selected,eligible] of [[0,0,true],[1,0,false],[60,5,true],[60,1,false]]){
   const o=newRun(cleared,selected),p=o.profile
   p.levels.profit=11;p.legacyLevels={profit:1}
   p.levels.rarity=2;p.tuning.rarity=0
   p.earned=spent(p);p.money=0
   const paid=120000+r.perk('profit').cost[10]
   assert.equal(r.dividend(p),Math.round(paid*.03))
   p.tuning.profit=5;assert.equal(r.dividend(p),1800)
   delete p.tuning.profit
   for(let i=0;i<4;i++)playSegment(o)
   assert.equal(o.finish('test'),undefined)
   const without=newRun(cleared,selected)
   for(let i=0;i<4;i++)playSegment(without)
   assert.equal(p.money,without.profile.money)
   const last=playSegment(o),base=playSegment(without)
   const expected=eligible?Math.round(paid*.03):0
   assert.equal(last-base,expected)
   const report=o.finish('test'),balance=p.money
   assert.equal(report.campaign.dividend,expected)
   assert.equal(report.cash,balance)
   assert.strictEqual(o.finish('test'),report)
   assert.equal(o.completePhase(),0);assert.equal(p.money,balance)
   assert.equal(reload(p).money,balance)
 }
})
test('all quality distributions remain normalized, higher rarity always improves expected value',()=>{
 for(let z=0;z<10;z++){
   let prev=0
   for(let lv=0;lv<=50;lv++){
     const odds=qualityOdds(z,lv/10)
     assert.ok(odds.every(v=>v>=0));assert.ok(Math.abs(odds.reduce((a,b)=>a+b)-1)<1e-9)
     let edge=0,gain=0
     for(let i=4;i>=0;i--){
       assert.equal(rollQuality(z,lv/10,edge+odds[i]/2),i)
       edge+=odds[i];gain+=r.qualityGainAt(i)*odds[i]
     }
     assert.ok(gain>prev);prev=gain
   }
 }
})
test('all seven free modes and replays share marginal returns, aborts cannot award wins or stages',()=>{
 for(const mode of r.modeIds)for(const m of r.sectors){
   const p=fresh();p.ops.mode=mode;p.map=m.id;p.campaign=campaignState({cleared:35,selected:3})
   const o=new Operation(p,r.modes[mode].count||m.count)
   o.frag(0,1,true)
   const huge=r.cashFor('heavy',true,57,5,4,16,5),pay=o.payout(huge,1,true,undefined,.9)
   const scaled=contractIncome(huge,o.payScale)*o.spec.rate*r.zonePay(o.mapKey)
   assert.equal(pay.award,mode==='range'?0:r.contractAward(scaled,0))
   assert.ok(pay.award<huge*o.payScale*o.spec.rate*r.zonePay(o.mapKey)||mode==='range')
   if(pay.award)r.creditKill(p,pay.award,true,1)
   assert.equal(o.completePhase(),0);assert.equal(p.earned,pay.award)
   assert.equal(p.campaign.cleared,35);assert.deepEqual(p.ops.records,{})
   assert.equal(new Operation(p,6).cash,0)
 }
})
test('only the retired test season is reset, even with a mixed main and backup pair',()=>{
 const key='overdrive.arena.profile.1',slot=key+'.bak'
 const old=JSON.stringify({...fresh(),version:1,money:40000,earned:40000})
 const memory=new Map([['another.game',old],[key,old],[slot,old]])
 globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}
 try{
   const p=new r.LocalSave().load()
   assert.equal(p.version,2);assert.equal(p.money,0);assert.deepEqual(p.owned,['pistol'])
   assert.equal(JSON.parse(memory.get(key)).version,2);assert.equal(memory.has(slot),false)
   p.earned=p.money=98765
   memory.set(key,old);memory.set(slot,JSON.stringify(p))
   const restored=new r.LocalSave()
   assert.equal(restored.load().money,98765)
   assert.equal(restored.status,'已恢复备份')
   assert.ok(restored.write(p))
   memory.set(slot,old)
   assert.equal(new r.LocalSave().load().money,98765)
   assert.equal(memory.get('another.game'),old);assert.equal(memory.has(slot),false)
 }finally{delete globalThis.localStorage}
})
test('profile backups reject invoice corruption and recover without overwriting both slots',()=>{
 const memory=new Map()
 globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}
 try{
   const key='overdrive.arena.profile.1',save=new r.LocalSave(),p=save.load()
   assert.equal(p.ops.mode,'campaign')
   p.money=p.earned=200000;assert.ok(save.write(p));assert.ok(buyPerk(p,'scan'));assert.ok(save.write(p))
   memory.set(key,JSON.stringify({...p,money:1}))
   const recovered=new r.LocalSave(),old=recovered.load()
   assert.equal(old.money,200000);assert.equal(recovered.status,'已恢复备份')
   memory.set(key+'.bak','bad')
   const bad=new r.LocalSave(),safe=bad.load()
   assert.equal(bad.write(safe),false);assert.equal(JSON.parse(memory.get(key)).money,1)
 }finally{delete globalThis.localStorage}
})
