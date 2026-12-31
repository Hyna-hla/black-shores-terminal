import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const file = new URL('../assets/atlas/pier/zombie.html', import.meta.url);
const html = readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
const source = marker => scripts.find(code => code.includes(marker));
const library = source('three.js r159');
const model = source('const Outpost =');
const rendering = source('function createDiorama(');
const protocol = source('function pierSession(');
const runtime = source('const G=Outpost');
const context = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
const G = new vm.Script(model + '\nOutpost').runInContext(context);
const connect = new vm.Script(protocol + '\npierSession').runInContext(context);
const copy = x => JSON.parse(JSON.stringify(x));
const ids = rows => Array.from(rows, row => row.id);
function bounded(record, path = 'root') {
  if (typeof record === 'number') {
    assert.ok(Number.isFinite(record) && record >= 0 && !Object.is(record, -0), path + ' = ' + record);
  } else if (record && typeof record === 'object') {
    for (const [name, child] of Object.entries(record)) bounded(child, path + '.' + name);
  }
}
function run(s, seconds, emit) {
  for (let i = 0; i < seconds; i++) G.step(s, 1, emit);
}
function pick(s, school = 0) {
  const id = s.draft.find(k => G.DOCTRINE_CARDS.find(c => c.id === k).school === school);
  assert.ok(G.choose(s, id || s.draft[0]));
}


test('single offline document runs the original r159 API and pins every inline script', () => {
  assert.equal(scripts.length, 5);
  assert.equal(scripts.length, html.match(/<script\b/gi).length);
  assert.match(library, /SPDX-License-Identifier: MIT/);
  assert.ok(library.length > 660000);
  const T = new vm.Script(library + '\nTHREE').runInNewContext({}, { timeout: 2500 });
  assert.equal(T.REVISION, '159');
  assert.equal(T.SRGBColorSpace, 'srgb');
  assert.equal(typeof T.PMREMGenerator, 'function');
  const ns = 'http://www.w3.org/1999/xhtml';
  assert.ok(library.includes('document.createElementNS("' + ns + '"'));
  assert.equal(html.split(ns).length, 2);
  assert.doesNotMatch(html.replace(ns, ''), /(?:https?|wss?|ftp):\/\/|discourse\.threejs\.org|legacyThree\.js|@import\b/i);
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=|<link\b[^>]*(?:href|stylesheet)|\bfetch\s*\(/i);
  const document = html.replace(/<script>[\s\S]*?<\/script>/g, '');
  assert.doesNotMatch(document, /\bon\w+\s*=|(?:href|src)\s*=\s*["']\s*\/\/|url\s*\(|@font-face|javascript:/i);
  const business = scripts.filter(code => code !== library).join('\n');
  assert.doesNotMatch(business, /\b(?:eval|Function|XMLHttpRequest|WebSocket|EventSource|import|sendBeacon)\s*\(/);
  const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
  assert.ok(policy && html.indexOf(policy) < html.indexOf('<script>'));
  for (const entry of ['default-src','img-src','connect-src','worker-src','media-src','frame-src','base-uri','object-src','form-action']) {
    assert.ok(policy.includes(entry + " 'none'"), entry);
  }
  const hashes = scripts.map((code, i) => {
    new vm.Script(code, { filename: 'zombie-script-' + i + '.js' });
    return "'sha256-" + createHash('sha256').update(code).digest('base64') + "'";
  });
  assert.deepEqual(policy.match(/script-src\s+([^;]+)/)[1].split(/\s+/), hashes);
});

test('art pipeline covers each surface, rig, effect, sky and sector and disposes the sector cache', () => {
  for (const token of ['CanvasTexture','SRGBColorSpace','NoColorSpace','bumpMap','roughnessMap','getMaxAnisotropy()',
    'PMREMGenerator','fromEquirectangular','scene.environment','PCFSoftShadowMap','2048,2048','normalBias',
    'ExtrudeGeometry','LatheGeometry','TubeGeometry','contactAO','skyDome','ShaderMaterial','fragmentShader',
    'commandPost','lookout','filtration','messHall','magazine','entanglement','wreck','survivor','facial',
    'hound','infected','tracer','burstMap','warningRing','sparks','arc','weather','buildHighway','buildRustport',
    'buildPolar','ocean','gantry','researchDome','environmentRT.dispose()','pmrem.dispose()','resource.dispose()',
    'sun.shadow.dispose()','renderer.dispose()','renderer.renderLists.dispose()']) {
    assert.ok(rendering.includes(token), token);
  }
  for (const name of ['asphalt','boards','earth','rib','steel','weave','cement','crate','ordnance','safety','frost']) {
    assert.ok(rendering.includes("'" + name + "'"), name);
  }
  assert.doesNotMatch(rendering, /\b(?:box|cyl|sph)\s*\(|new T\.BoxGeometry/);
  assert.match(rendering, /Math\.min\(2,window\.devicePixelRatio/);
  assert.match(rendering, /function build\(zone\)\s*{\s*disposeSector\(\)/);
  assert.match(runtime, /prefers-reduced-motion:\s*reduce/);
  for (const token of ['cancelAnimationFrame','AudioContext','setTargetAtTime','ctx.suspend()','soundscape.silence()',
    'pointermove','wheel','view.zoom','view.rotate','view.frameView','URL.revokeObjectURL']) assert.ok(runtime.includes(token), token);
});

test('localized catalogues retain all old IDs, weapon indexes, four slots and the two expansion routes', () => {
  for (const list of [G.EXPANSIONS,G.ZONES,G.WEAPONS,G.ITEMS,G.PETS,G.STATIONS,G.ENEMIES,G.DOCTRINE_CARDS,G.OUTBREAK_MUTATORS,G.META_NODES,G.AFFIXES]) {
    assert.equal(new Set(ids(list)).size, list.length);
    assert.ok(list.every(v => /^[\u3400-\u9fff]/.test(v.name) && !/[a-z]/i.test(v.name)));
  }
  assert.deepEqual([G.IZ_ITEMS.length,G.IZ_WEAPONS_RAW.length,G.IZ_ENEMIES.length], [159,67,55]);
  for (const entry of [...G.IZ_ITEMS,...G.IZ_WEAPONS_RAW]) assert.match(entry.name, /^[\u3400-\u9fff]+$/);
  assert.equal(G.IZ_ENEMIES.every(name => /^[\u3400-\u9fff]+$/.test(name)), true);
  assert.deepEqual(ids(G.WEAPONS), ['handgun','uzi','shotgun','cross-bow','ak-47-wood','m14-sand','ak47-blue','m14-black','sniper','mega-launcher']);
  assert.deepEqual(copy(G.SLOTS), ['head','hand','body','accessory']);
  for (const slot of G.SLOTS) {
    assert.equal(new Set(G.ITEMS.filter(it => it.slot === slot).map(it => it.r)).size, 5);
  }
  assert.deepEqual(copy(G.EXPANSIONS.map(x => x.zone)), ['port','polar']);
  assert.deepEqual(ids(G.STATIONS), ['water','can','ammo']);
  assert.deepEqual(ids(G.ZONES), ['highway','port','polar']);
  for (const z of G.ZONES) assert.ok(z.boss && G.ENEMIES.find(e => e.id === z.rare));
});

test('piecewise growth remains monotonic and bounded past wave 1000, with modest rarity steps', () => {
  let last = G.waveStats(1);
  for (let wave = 2; wave <= 2000; wave++) {
    const q = G.waveStats(wave);
    bounded(q);
    for (const prop of ['hp','bounty','attack','count','reward']) assert.ok(q[prop] >= last[prop], prop);
    assert.ok(q.hp / last.hp < 1.21);
    assert.ok(q.bounty / last.bounty < 1.22);
    assert.ok(q.hp / q.bounty < 23);
    last = q;
  }
  for (const bad of [-Infinity, -2, 0, 1e300, NaN, Infinity, null, '1e5']) bounded(G.waveStats(bad));
  assert.equal(G.RARITY[0], 1);
  assert.ok(G.RARITY.at(-1) < 3);
  for (let i = 1; i < G.RARITY.length; i++) assert.ok(G.RARITY[i] / G.RARITY[i-1] < 1.3);
  const s = G.fresh();
  const marginal = [1, 2, 60, 61].map(l => { s.atkLv = l; return G.stats(s).fire; });
  assert.ok(marginal[1] - marginal[0] > marginal[3] - marginal[2]);
});

test('workers reserve stock, deliver to the counter, heal and rearm before a real transaction', () => {
  const s = G.fresh();
  s.autoFight = false;
  s.priority = 'ammo';
  s.ammo = 0;
  s.hp = 15;
  const weak = G.stats(s), events = [];
  const observe = (type, p) => events.push([type, p.key]);
  G.step(s, .1, observe);
  assert.equal(s.workers[0].key, 'ammo');
  assert.equal(s.stock.ammo, 0);
  assert.equal(s.shelf.ammo, 0);
  assert.equal(s.ammo, 0);
  G.step(s, 4, observe);
  const armed = G.stats(s);
  assert.ok(s.ammo > 0 && armed.fire > weak.fire && armed.interval < weak.interval);
  assert.deepEqual(events.slice(0,2), [['supply','ammo'],['trade','ammo']]);
  assert.ok(s.earnings > 0 && s.coins > 145);
  s.priority = 'auto';
  run(s, 12, observe);
  const fed = G.stats(s);
  assert.ok(s.hydration > 0 && s.ration > 0);
  assert.ok(fed.repair > weak.repair && fed.traffic < weak.traffic);
  assert.ok(s.hp > 15 + 16.1 * weak.repair);
  assert.ok(events.some(([kind,id]) => kind === 'supply' && id === 'can'));
  assert.ok(s.transactions >= 3);
  const helpers = G.fresh();
  helpers.autoFight = false;
  helpers.coins = 10000;
  assert.ok(G.upgrade(helpers,'courier') && G.upgrade(helpers,'courierLv') && G.upgrade(helpers,'counterLv'));
  const comparison = G.fresh();
  comparison.autoFight = false;
  run(helpers,120);
  run(comparison,120);
  assert.ok(helpers.transactions > comparison.transactions);
  assert.equal(helpers.workers.length, 2);
  for (const id of G.KEYS) {
    assert.ok(helpers.stock[id] <= G.station(helpers,id).cap);
    assert.ok(helpers.shelf[id] <= G.stats(helpers).shelf);
  }
  bounded(helpers);
});

test('offline earnings depend on the bottleneck, cannot be replayed, and cap at two to eight hours', () => {
  const now = 1900000000000, cap = 2*3600000;
  const short = G.fresh(now - cap), long = G.fresh(now - cap*99);
  const first = G.offline(short,now);
  assert.ok(first > 0);
  assert.equal(G.offline(long,now), first);
  assert.equal(G.offline(long,now), 0);
  assert.equal(G.offline(G.fresh(now+5000),now), 0);
  const trained = G.fresh(now - cap * 99);
  trained.offlineLv=6;
  assert.equal(G.hours(trained), 8);
  assert.ok(Math.abs(G.offline(trained,now)-first*4) < 4);
  trained.lastSeen = 0;
  trained.coins = 1e12;
  assert.equal(G.offline(trained,now), 0);
  bounded(trained);
});

test('gear, rare affixes, chests, pets and wallet boundaries persist without double spending', () => {
  const s = G.fresh();
  s.coins = 0;
  assert.equal(G.open(s,'epic',true), false);
  assert.equal(G.upgrade(s,'atkLv'), false);
  assert.equal(G.upgrade(s,'__proto__'), false);
  assert.equal(G.raise(s,-1), false);
  assert.equal(G.equip(s,'pilot-helmet'), false);
  assert.equal(G.open(s,'basic').length, 2);
  assert.equal(G.open(s,'basic'), false);
  s.gems = 30000;
  s.bones = 95;
  assert.ok(G.raise(s,-1));
  assert.equal(G.raise(s,-1), false);
  assert.ok(G.unlockPet(s) && G.raise(s,-1));
  const pet = G.stats(s).pet;
  assert.ok(G.raise(s,0));
  assert.ok(G.stats(s).pet > pet);
  for(let i=0;i<50;i++)G.open(s,'legendary',true);
  assert.ok(Object.keys(s.affixes).length > 0);
  for (const slot of G.SLOTS) {
    const entry = G.ITEMS.find(it => it.id === s.gear[slot]);
    assert.equal(entry.slot,slot);
    assert.ok(G.forge(s,slot));
  }
  const slot = 'hand', id = s.gear[slot];
  delete s.affixes[id];
  const old = G.stats(s).fire;
  s.affixes[id]='rifled';
  assert.ok(G.stats(s).fire > old);
  assert.deepEqual(copy(G.restore(JSON.stringify(s)).affixes),copy(s.affixes));
  assert.equal(G.claim(s,'patrol'),false);
  const now = 1900000000000;
  for(const key of ['daily','spin','parcel']){
    assert.ok(G.claim(s,key,now));
    assert.equal(G.claim(s,key,now),false);
  }
  bounded(s);
});

test('defensive restoration rejects bad identity, unknown actions and nonfinite or negative state', () => {
  assert.equal(G.recognized('{"v":3}'),false);
  assert.equal(G.recognized('not a save'),false);
  assert.deepEqual(copy(G.restore('oops',10)),copy(G.fresh(10)));
  const bad = Object.assign(G.fresh(), {
    wave: -1,coins:-900,gems:Infinity,bones:NaN,scrap:-50,zone:'__proto__',maxWave:Infinity,ammo:-9,
    cards:['ap','ap','constructor'],draft:['ap','ap','ap'],meta:{radar:-1,wall:Infinity},
    active:['raid','raid','xxx'],gear:{head:'rusty-flask',hand:'<img>'},pets:[null,{r:7},{r:0,lv:-1}],
    courier:1e300,st:{water:-1,ammo:Infinity},workers:[{phase:99,key:'missing'}],stock:{ammo:1e30},
    routes:{highway:NaN},bag:['__proto__','<img>'],tide:NaN,hp:-1,heat:Infinity,
    battle:{enemies:[{kind:'runner',uid:1,x:-5,hp:1},{kind:'hacker'}],pending:[{damage:NaN}]}
  });
  const s = G.restore(bad);
  assert.equal(s.zone,'highway');
  assert.deepEqual(copy(s.active),['raid']);
  assert.deepEqual(copy(s.cards),['ap']);
  assert.equal(s.pets.length,1);
  assert.equal(s.courier,4);
  assert.equal(s.gear.head,null);
  assert.ok(!s.draft.length && !s.bag.length);
  run(s,60);
  bounded(s);bounded(G.stats(s));
  for(const key of G.KEYS)bounded(G.station(s,key));
});

test('milestone offers three distinct choices, persists them, and only accepts one offered card', () => {
  assert.ok(G.DOCTRINE_CARDS.length >= 24);
  for(let i=0;i<4;i++) assert.ok(G.DOCTRINE_CARDS.filter(c=>c.school===i).length>=6);
  const s=G.fresh();
  for(let i=0;i<120 && !s.draft.length;i++)G.step(s,1);
  assert.equal(s.clears,3);
  assert.equal(s.draft.length,3);
  assert.equal(new Set(s.draft).size,3);
  assert.equal(new Set(s.draft.map(k=>G.DOCTRINE_CARDS.find(c=>c.id===k).school)).size,3);
  const saved = G.restore(JSON.stringify(s));
  assert.deepEqual(copy(saved.draft),copy(s.draft));
  run(saved,20);
  assert.equal(saved.clears,3);
  assert.ok(saved.transactions>s.transactions,'camp remains active while the front is waiting');
  assert.equal(G.changeZone(saved,'port'),false);
  assert.equal(G.choose(saved,'missing'),false);
  const first = saved.draft[0];
  assert.ok(G.choose(saved,first));
  assert.equal(G.choose(saved,first),false);
  for(let i=0;i<40;i++) {
    const options = G.draw(saved);
    if(!options.length)break;
    assert.equal(new Set(options).size,3);
    assert.ok(options.every(id=>!saved.cards.includes(id)));
    pick(saved,i%4);
  }
  assert.equal(saved.cards.length,G.DOCTRINE_CARDS.length-2);
  assert.equal(G.draw(saved).length,0);
});

test('two-card and four-card synergies change firing, logistics, explosives and pets', () => {
  const s=G.fresh(),base=G.stats(s);
  s.cards=['brace','feed','shift','field','payload','shock','claw','guard'];
  const paired=G.stats(s);
  assert.deepEqual(copy(G.sets(s)),[2,2,2,2]);
  assert.ok(paired.fire>base.fire && paired.tower>0 && paired.interval<base.interval);
  assert.ok(paired.crew>base.crew && paired.supply>base.supply);
  assert.ok(paired.cooldown<base.cooldown && paired.grenade>base.grenade);
  assert.ok(paired.petInterval<base.petInterval && paired.pet>base.pet);
  s.cards.push('ap','belt','canteen','market','fuse','mine','howl','spark');
  const full=G.stats(s);
  assert.equal(full.tower,2*paired.tower);
  assert.equal(full.pet,2*paired.pet);
  assert.ok(full.price>paired.price && full.cooldown<paired.cooldown);
  s.ammo=0;s.shelf.water=1;s.guest=1;s.autoFight=false;
  G.step(s,.05);
  assert.equal(s.ammo,3);
});

test('Outbreak 0–10 pays only for the active run and permanent research survives evacuation', () => {
  assert.equal(G.OUTBREAK_MUTATORS.length,10);
  const s = G.fresh();
  assert.equal(G.evacuate(s),false);
  s.routes.highway=s.clears=10;
  s.next=ids(G.OUTBREAK_MUTATORS);
  const normal=G.earned(s);
  assert.equal(normal,6);
  let prev=0,drop=0;
  for(let i=0;i<=10;i++) {
    s.active=s.next.slice(0,i);
    assert.ok(G.multiplier(i)>prev && G.rarityChance(s)>drop);
    prev=G.multiplier(i);drop=G.rarityChance(s);
  }
  assert.equal(G.multiplier(99),G.multiplier(10));
  assert.equal(G.multiplier(-1),1);
  assert.equal(G.earned(s),normal*3);
  s.active=[];s.weapon=4;s.coins=4000;s.cards=['motor'];s.gear.head='pilot-helmet';s.bag=['pilot-helmet'];
  assert.equal(G.evacuate(s),normal);
  assert.equal(s.medals,normal);
  assert.equal(s.active.length,10);
  assert.equal(s.gear.head,'pilot-helmet');
  assert.deepEqual([s.wave,s.weapon,s.cards.length,s.coins,s.clears],[1,0,0,145,0]);
  assert.equal(G.evacuate(s),false);
  assert.equal(G.research(s,'radar'),false);
  const initial=G.stats(s).fire;
  assert.ok(G.research(s,'rifling') && G.research(s,'radar'));
  assert.equal(s.medals,0);
  assert.ok(G.stats(s).fire>initial);
  s.routes.highway=s.clears=10;
  assert.equal(G.evacuate(s,[]),normal*3);
  assert.equal(s.active.length,0);
  assert.equal(s.meta.radar,1);
  assert.equal(s.meta.rifling,1);
  s.medals=1e6;
  for(const n of G.META_NODES){
    while((s.meta[n.id]||0)<n.cap)assert.ok(G.research(s,n.id));
    assert.equal(G.research(s,n.id),false);
  }
  bounded(s);
});

test('a normal run can reach evacuation through combat and trade, including real boss counters', () => {
  const s=G.fresh(),events=[];
  let t=0;
  const record=(type,p)=>events.push({type,...p});
  while(t++<300&&s.clears<10){
    if(s.draft.length)pick(s,2);
    for(const c of G.CHESTS)if(s.chests[c.id])G.open(s,c.id);
    s.weapon=G.WEAPONS.findLastIndex(w=>w.unlock<=s.maxWave);
    if(s.coins>70)G.upgrade(s,s.atkLv<2*s.spdLv?'atkLv':'spdLv');
    if(s.battle.enemies.length>=3)G.tactical(s,'grenade',record);
    if(s.battle.enemies.some(e=>e.warn>0))G.tactical(s,'disrupt',record);
    G.step(s,.5,record);
    bounded(s);
  }
  assert.ok(s.clears>=10 && s.kills>30 && s.transactions>0);
  assert.ok(events.some(e=>e.type==='kill'&&e.boss));
  assert.ok(events.some(e=>e.type==='lob') && events.some(e=>e.type==='blast'));
  assert.ok(events.some(e=>e.type==='warning') && events.some(e=>e.type==='pulse'));
  assert.ok(G.evacuate(s)>0);
});

test('different weapon patterns, delayed grenades and ability cooldowns survive save and reload', () => {
  for (const [weapon,expected] of [[0,1],[2,3],[8,4],[9,0]]) {
    const s=G.fresh(),log=[];
    // On wave 1 the four-target sniper clears the road before a grenade can be thrown.
    s.weapon=weapon;s.maxWave=25;s.wave=21;s.routes.highway=s.clears=20;s.battle.rest=0;
    const emit=(type,p)=>log.push({type,...p});
    G.step(s,.4,emit);
    const main=log.find(e=>e.source==='hero');
    assert.equal(main?.targets.length||0,expected);
    if(weapon===9)assert.equal(s.battle.pending.length,1);
    assert.ok(G.tactical(s,'grenade',emit));
    assert.equal(G.tactical(s,'grenade',emit),false);
    const t=G.restore(JSON.stringify(s));
    assert.equal(t.battle.pending.length,s.battle.pending.length);
    assert.equal(t.battle.attack,s.battle.attack);
    G.step(t,.62,emit);
    assert.ok(log.some(e=>e.type==='blast'));
    assert.ok(G.changeZone(t,'port'));
    assert.ok(t.battle.attack>0);
    assert.ok(!t.battle.running && !t.battle.pending.length);
  }
});

test('Rustport tide, sea-armour and port commander are distinct from Polar heat and endless waves', () => {
  const s=G.fresh();
  s.routes.port=4;
  assert.ok(G.changeZone(s,'port'));
  assert.equal(s.wave,5);
  run(s,1);
  assert.ok(s.battle.enemies.some(e=>e.kind==='barnacle'));
  assert.ok(s.battle.enemies.some(e=>e.kind==='boss'));
  assert.equal(G.ZONES[1].boss,'沉锚领主');
  s.autoFight=false;s.ammo=0;s.tide=23.99;
  const seen=[];
  G.step(s,.05,(kind,d)=>seen.push([kind,d]));
  assert.ok(seen.some(([kind])=>kind==='tide'));
  assert.equal(seen.filter(([kind,p])=>kind==='supply'&&p.rope).length,3);
  assert.ok(s.ammo>0 && s.tide<.1);
  assert.equal(G.changeZone(s,'port',true),false);
  assert.ok(G.changeZone(s,'polar'));
  s.heat=19.5;
  const cold=G.stats(s);
  assert.ok(cold.frozen);
  assert.ok(G.manage(s,'stoke'));
  assert.ok(!G.stats(s).frozen && cold.interval>G.stats(s).interval);
  const warm=s.heat;
  G.step(s,1);
  assert.ok(s.heat<warm);
  s.autoFight=true;
  assert.ok(G.changeZone(s,'polar',true));
  run(s,1);
  assert.ok(s.battle.enemies.some(e=>e.kind==='frost'));
  assert.equal(s.battle.enemies.length,G.waveStats(1).count+2);
  s.atkLv=60;
  run(s,8);
  assert.ok(s.siege>=1 && s.siegeBest===s.siege);
  assert.equal(s.routes.polar,0);
  const saved=G.restore(JSON.stringify(s));
  assert.ok(saved.endless && saved.siege===s.siege);
  if(saved.draft.length)pick(saved);
  assert.ok(G.changeZone(saved,'port'));
  assert.equal(saved.wave,5);
});

test('sector boss attacks disrupt the matching supply system, and the pulse can prevent them', () => {
  for(const zone of ['port','polar']){
    const s=G.fresh();
    s.routes[zone]=4;
    G.changeZone(s,zone);
    G.step(s,.3);
    const boss=s.battle.enemies.find(e=>e.kind==='boss');
    s.battle.enemies=[boss];boss.warn=.04;
    s.tide=18;s.heat=84;
    s.battle.shot=1;s.battle.pet=1;
    const guarded=G.restore(JSON.stringify(s));
    assert.ok(G.tactical(guarded,'disrupt'));
    const seen=[];
    G.step(s,.05,k=>seen.push(k));
    G.step(guarded,.05);
    assert.ok(guarded.hp>s.hp);
    if(zone==='port'){
      assert.ok(seen.includes('anchor'));
      assert.equal(guarded.tide-s.tide,8);
      assert.equal(guarded.ammo-s.ammo,6);
    }else{
      assert.ok(seen.includes('blizzard'));
      assert.ok(Math.abs(guarded.heat-s.heat-21)<1e-8);
    }
  }
});

test('late consecutive bosses and reinforcements occupy distinct positions on the road', () => {
  const s=G.fresh();
  s.active=ids(G.OUTBREAK_MUTATORS);
  s.siege=999;
  G.changeZone(s,'polar',true);
  G.step(s,.21);
  const enemies=s.battle.enemies;
  assert.equal(enemies.length,16);
  assert.equal(enemies.filter(e=>e.kind==='boss').length,2);
  assert.ok(enemies.every(e=>e.x<15&&e.z<4));
  assert.equal(new Set(enemies.map(e=>e.x+','+e.z)).size,enemies.length);
  bounded(s);
});

const oldSave = {
  v:1,coins:832,gems:39,bones:30,scrap:4,fame:8,level:6,xp:2,atkLv:3,
  wave:9,maxWave:12,weapon:4,wpn8:1,st:{water:5,can:2,ammo:0},courier:2,courierLv:4,
  gear:{head:'pilot-helmet',hand:'bent-fork',body:'kevlar-jacket',accessory:'radio'},
  bag:['pilot-helmet','pilot-helmet','kevlar-jacket','__chest__rare','__chest__rare','__chest__basic','unknown'],
  pets:[{r:2,lv:5}],sound:false,autoFight:false,lastSeen:1900000000000
};
function fixture(embedded, data = null) {
  const events=[],post=[],handlers={},calls=[],writes=[],reads=[];
  const storage=new Map(data?[['idle_zombie_local_v1',JSON.stringify(data)]]:[]);
  const doc={hidden:false,addEventListener:(key,fn)=>handlers[key]=fn};
  const win={addEventListener:(key,fn)=>handlers[key]=fn,localStorage:{
    getItem(key){ reads.push(key); return storage.get(key); },
    setItem(key,value){writes.push(key);storage.set(key,value);}
  }};
  win.parent=embedded?{postMessage(m,target){assert.equal(target,'*');events.push(m.kind);post.push(m);}}:win;
  let state;
  const link=connect(win,doc,{
    init(data){calls.push('init');state=G.restore(data);},
    serialize(){return JSON.stringify(state);},
    writeError(){calls.push('failed');},suspend(stop){calls.push(stop?'pause':'resume');},
    dispose(){calls.push('dispose');},failed(error){throw error;}
  });
  const receive=(kind,payload={},source=win.parent,channel='black-shores.pier.v1')=>
    handlers.message({source,data:{channel,kind,...payload}});
  link.mount();
  return {get state(){return state;}, events,post,calls,doc,handlers,link,receive,reads,writes,storage};
}

test('standalone v1 migration keeps old storage, inventory, weapon unlocks, stations, chests and pets', () => {
  const f=fixture(false,oldSave);
  const s=f.state;
  assert.deepEqual(f.reads,['idle_zombie_outpost_v3','idle_zombie_local_v1']);
  assert.deepEqual(f.writes,['idle_zombie_outpost_v3']);
  assert.equal(f.storage.get('idle_zombie_local_v1'),JSON.stringify(oldSave));
  assert.deepEqual([s.v,s.coins,s.wave,s.clears,s.weapon,s.courier,s.workers.length],[3,832,9,8,4,2,2]);
  assert.ok(s.maxWave>=G.WEAPONS[8].unlock);
  assert.deepEqual(copy(s.st),oldSave.st);
  assert.deepEqual(copy(s.pets),oldSave.pets);
  assert.equal(s.gear.head,'pilot-helmet');
  assert.equal(s.gear.accessory,null);
  assert.deepEqual(copy(s.chests),{basic:1,rare:2,epic:0,legendary:0});
  assert.deepEqual(copy(s.bag),['pilot-helmet','kevlar-jacket','bent-fork']);
  assert.ok(!s.sound && !s.autoFight);
  const t=G.restore(f.storage.get('idle_zombie_outpost_v3'));
  assert.deepEqual(copy(t.chests),copy(s.chests));
  f.doc.hidden=true;f.handlers.visibilitychange();
  assert.ok(f.link.paused);
  f.doc.hidden=false;f.handlers.visibilitychange();
  assert.ok(!f.link.paused);
  f.handlers.pagehide({persisted:false});
  assert.equal(f.calls.at(-1),'dispose');
  assert.deepEqual(f.events,[]);
});

test('black-shores.pier.v1 checks sender, orders hello/init/ready/save and flushes before left', () => {
  const f=fixture(true);
  assert.deepEqual(f.events,['hello']);
  f.receive('init',{},{});f.receive('init',{},undefined,'other');
  assert.deepEqual(f.calls,[]);
  f.receive('init',{data:JSON.stringify(oldSave)});
  f.receive('init',{data:null});
  assert.deepEqual(f.events,['hello','ready','save']);
  assert.equal(f.calls.filter(x=>x==='init').length,1);
  assert.equal(f.state.wave,9);
  f.link.progress('wave');
  assert.equal(f.post.at(-1).action,'wave');
  f.receive('pause');
  assert.equal(f.calls.at(-1),'pause');
  assert.equal(f.events.at(-1),'save');
  const count=f.events.length;
  f.link.progress('blocked');
  assert.equal(f.events.length,count);
  f.doc.hidden=true;f.handlers.visibilitychange();f.receive('resume');
  assert.ok(f.link.paused,'host cannot resume an invisible document');
  f.doc.hidden=false;f.handlers.visibilitychange();
  assert.equal(f.link.paused,false);
  f.link.toggle();f.receive('pause');f.receive('resume');
  assert.ok(f.link.paused,'manual pause survives a host resume');
  f.link.toggle();
  assert.equal(f.calls.at(-1),'resume');
  f.receive('saved',{ok:false});
  assert.equal(f.calls.at(-1),'failed');
  f.link.back();
  assert.equal(f.events.at(-1),'back');
  f.state.coins+=123;
  f.receive('leave');
  assert.deepEqual(f.events.slice(-2),['save','left']);
  assert.equal(JSON.parse(f.post.at(-2).data).coins,955);
  assert.ok(f.post.every(m=>m.channel==='black-shores.pier.v1'));
  assert.equal(f.calls.at(-1),'dispose');
  f.receive('resume');f.receive('leave');
  assert.equal(f.events.filter(x=>x==='left').length,1);
  assert.equal(f.reads.length+f.writes.length,0);
});


test('every style and script has exactly its own CSP digest, with no inline exceptions', () => {
  const policy=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
  assert.doesNotMatch(policy,/unsafe-inline|unsafe-eval|nonce-|data:|blob:/);
  for(const tag of ['script','style']){
    const bodies=[...html.matchAll(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>','g'))].map(m=>m[1]);
    assert.equal(bodies.length,tag==='script'?5:1);
    const hashes=bodies.map(body=>"'sha256-"+createHash('sha256').update(body).digest('base64')+"'");
    assert.deepEqual(policy.split('; ').filter(rule=>rule.startsWith(tag+'-src ')),[tag+'-src '+hashes.join(' ')]);
  }
  assert.doesNotMatch(scripts.slice(1).join('\n'),/<[a-z][^>\n]*\sstyle="/i);
});

test('soft pity starts at pull 70 and the unmodified 16 ten-pulls hit 80 and 160, even across a save', () => {
  assert.equal(G.odds(0),.006);
  assert.equal(G.odds(68),.006);
  assert.ok(Math.abs(G.odds(69)-.066)<1e-8);
  for(let i=69;i<80;i++)assert.ok(G.odds(i)>G.odds(i-1));
  assert.equal(G.odds(79),1);
  let s=G.fresh(0);
  s.armory.seed=50;s.armory.tickets=158;s.armory.beacons=12;
  const hits=[];
  for(let i=0;i<16;i++){
    const items=G.wish(s,'heavy',10);
    assert.equal(items.length,10);
    assert.ok(items.some(r=>r.star!==null),'at least one 4 or 5 star per ten');
    items.forEach((r,j)=>{if(r.mark)hits.push([i*10+j+1,r.id,r.mark]);});
    if(i===7){
      assert.equal(s.armory.event.guaranteed,true);
      s=G.restore(JSON.stringify(s));
      assert.equal(s.armory.event.guaranteed,true);
    }
  }
  assert.deepEqual(hits,[[80,'lynx','偏离目标'],[160,'salvo','大保底']]);
  assert.deepEqual([s.armory.tickets,s.armory.beacons,s.armory.event.total,s.armory.base.total],[0,2,160,0]);
  const before=copy(s);
  for(const args of [['base',1],['heavy',10],['assault',-1],['unknown',1],['__proto__',1]])assert.equal(G.wish(s,...args),false);
  assert.deepEqual(copy(s),before);
});

test('event banners share guarantees and capture the next eligible 50/50 after two losses', () => {
  const s=G.fresh(),a=s.armory;
  a.tickets=12;
  const force=banner=>{
    a.seed=3;G.poolOf(a,banner).five=79;
    return G.wish(s,banner)[0];
  };
  assert.equal(force('heavy').mark,'偏离目标');
  const event=copy(a.event);
  assert.equal(force('base').mark,'');
  assert.deepEqual(copy(a.event),event);
  const first=force('assault');
  assert.deepEqual([first.id,first.mark,a.event.misses],['lynx','大保底',1]);
  assert.equal(force('assault').mark,'偏离目标');
  assert.equal(force('heavy').mark,'大保底');
  assert.deepEqual([a.event.guaranteed,a.event.misses],[false,2]);
  const capture=force('assault');
  assert.deepEqual([capture.mark,capture.id,a.event.misses,a.event.guaranteed],['捕获明光','lynx',0,false]);
  a.event.four=9;a.seed=42;
  const four=G.wish(s,'heavy')[0];
  assert.equal(G.DROPS.find(d=>d.id===four.id).rarity,4);
});

test('all eight combat drops unlock at rank zero, scale to six and convert excess to usable embers', () => {
  const s=G.fresh(1),a=s.armory;
  a.tickets=10000;
  const counts=new Map();
  for(let j=0;j<3000;j++){
    a.base.five=j%2?79:0;a.base.four=9;
    const item=G.wish(s,'base')[0];
    const def=G.DROPS.find(row=>row.id===item.id);
    const old=counts.get(item.id)||0;
    assert.equal(item.star,Math.min(old,6));
    assert.equal(a.stars[item.id],item.star);
    if(old>=7){
      assert.ok(item.overflow);
      assert.equal(item.embers,def.rarity===5?24:6);
    }
    counts.set(item.id,old+1);
    if(counts.size===8&&[...counts.values()].every(n=>n>=8))break;
  }
  assert.equal(counts.size,8);
  assert.ok([...counts.values()].every(n=>n>=8));
  const embers=a.embers;
  for(const {id} of G.STORE){
    const n=a[id];assert.ok(G.exchange(s,id));assert.equal(a[id],n+1);
  }
  assert.equal(a.embers,embers-G.STORE.reduce((n,x)=>n+x.price,0));
  a.embers=0;assert.equal(G.exchange(s,'wards'),false);assert.equal(G.exchange(s,'constructor'),false);
  const basic=G.fresh(),base=G.stats(basic),maxed=G.stats(s);
  assert.ok(maxed.pet>base.pet&&maxed.critPower>base.critPower&&maxed.grenade>base.grenade&&maxed.fire>base.fire);
  const filler=G.fresh(1);filler.armory.tickets=200;
  for(let i=0;i<20;i++)G.wish(filler,'base',10);
  assert.ok(filler.scrap>3&&filler.armory.dust>0);
  bounded(a);
});

function firingRange(){
  const s=G.fresh(10);
  s.routes.highway=s.clears=54;s.maxWave=s.wave=55;s.battle.rest=0;
  G.step(s,.05);
  for(const e of s.battle.enemies){e.max=e.hp=1e6;e.stun=3;}
  s.battle.shot=0;
  return s;
}
function logStep(s,t){
  const log=[];G.step(s,t,(type,d)=>log.push({type,...d}));return log;
}

test('real combat splits shots, pierces, chains, calls the pet beam and restores delayed cluster shells', () => {
  const s=firingRange(),f=s.battle;
  for(const row of G.DROPS.filter(d=>d.rarity>3))s.armory.stars[row.id]=6;
  f.link=0;f.volley=5;s.shield=0;
  const events=logStep(s,.05);
  for(const [type,n] of [['pierce',5],['scatter',5],['chain',5],['beam',5]]){
    assert.ok(events.some(e=>e.type===type&&e.targets.length>=n),type);
  }
  assert.ok(events.some(e=>e.mode==='ice')&&events.some(e=>e.mode==='shock')&&events.some(e=>e.mode==='pellet'));
  assert.ok(s.shield>0&&f.link>0&&f.enemies.some(e=>e.mark>0));
  assert.equal(f.pending[0].cluster,7);
  f.shot=5;
  const primary=logStep(s,.6);
  assert.equal(primary.filter(e=>e.type==='submunition').length,4);
  const saved=G.restore(JSON.stringify(s));
  assert.deepEqual(copy(saved.battle.pending),copy(s.battle.pending));
  const secondary=logStep(saved,.45);
  assert.equal(secondary.filter(e=>e.mode==='cluster'&&e.radius).length,4);
  assert.ok(secondary.some(e=>e.mode==='cluster'&&e.hit>0));
  assert.equal(saved.battle.pending.length,0);
  bounded(saved);bounded(G.stats(saved));
});


test('orders, milestones, both DLC bosses, endless settlement and active Outbreak finance the armory', () => {
  const camp=G.fresh();camp.autoFight=false;
  run(camp,90);
  const orders=Math.floor(camp.transactions/10);
  assert.ok(orders>=2);
  assert.deepEqual([camp.armory.tickets,camp.armory.beacons,camp.armory.orders],[orders,orders,camp.transactions%10]);
  const events=[];
  for(const zone of ['port','polar']){
    const s=G.fresh(2);
    s.routes[zone]=4;s.clears=4;
    assert.ok(G.changeZone(s,zone));
    G.step(s,.3);
    const boss=s.battle.enemies.find(e=>e.kind==='boss');
    s.battle.enemies=[boss];s.battle.shot=0;boss.hp=1;
    const z=boss.z;
    G.step(s,.05,(type,d)=>events.push({type,...d}));
    assert.equal(s.routes[zone],5);
    assert.deepEqual([s.armory.tickets,s.armory.beacons,s.armory.rift],[2,3,1]);
    assert.ok(s.armory.matrix>=1);
    assert.ok(events.some(e=>e.type==='abyss'&&e.x===boss.x&&e.z===z));
    assert.equal(s.armory.cores.length,1);
  }
  const e=G.fresh(2);e.siege=e.clears=2;e.atkLv=100;
  G.changeZone(e,'polar',true);
  run(e,5);
  assert.equal(e.siege,3);
  assert.ok(e.draft.length);
  assert.deepEqual([e.armory.tickets,e.armory.beacons,e.armory.rift],[2,3,1]);
  assert.ok(e.armory.dust>=4);
  e.routes.highway=7;e.clears=10;e.next=ids(G.OUTBREAK_MUTATORS);
  assert.equal(G.evacuationLoot(e),null);
  assert.ok(G.evacuate(e));
  assert.equal(e.armory.tickets,2,'planning high intensity never pays a bonus early');
  e.routes.highway=e.clears=10;
  assert.deepEqual(copy(G.evacuationLoot(e)),{tickets:5,beacons:10,rift:3,matrix:2});
  assert.ok(G.evacuate(e,[]));
  assert.deepEqual([e.armory.tickets,e.armory.beacons,e.armory.rift,e.armory.matrix],[7,13,4,2]);
  assert.equal(G.evacuate(e),false);
});

test('rift consumes one order, emits a world position, upgrades duplicate epics and keeps inventory bounded', () => {
  const s=G.fresh(11),a=s.armory,log=[];
  assert.equal(G.openRift(s),false);
  a.seed=50;a.rift=200;
  const item=G.openRift(s,(type,p)=>log.push([type,p]));
  assert.deepEqual([item.id,item.tier,item.x,item.z],[9,2,3.05,1.63]);
  assert.equal(log[0][0],'abyss');assert.equal(log[0][1],item);
  assert.equal(a.armor[4],item.id);
  assert.equal(a.epics[item.id],2);
  assert.equal(a.rift,199);assert.ok(a.matrix>=1);
  const scrap=s.scrap;
  a.seed=50;
  assert.ok(G.openRift(s).duplicate);
  assert.ok(s.scrap>scrap);
  while(a.rift>0)G.openRift(s);
  assert.equal(Object.keys(a.epics).length,20);
  assert.equal(a.cores.length,G.CAPACITY);
  assert.equal(new Set(a.cores.map(c=>c.id)).size,G.CAPACITY);
  assert.ok(a.armor.every((id,i)=>id%5===i));
  assert.ok(JSON.stringify(s).length<100000);
  bounded(s);
});

function armorSet(s,set,count){
  for(let i=0;i<count;i++){
    const id=G.epicKey(set,i);
    s.armory.epics[id]=1;
    if(s.armory.armor[i]!==id)assert.ok(G.equipEpic(s,id));
  }
}
test('all four epic sets activate separate two-piece stats and four-piece combat or trade effects', () => {
  const net=firingRange(),before=G.stats(net);
  armorSet(net,0,2);assert.ok(G.stats(net).interval<before.interval);
  assert.equal(G.stats(net).tower,0);
  armorSet(net,0,4);assert.ok(G.stats(net).tower>0);
  assert.ok(logStep(net,.05).some(e=>e.type==='pierce'&&e.targets.length===2));
  const toxic=firingRange();
  armorSet(toxic,1,2);assert.ok(G.stats(toxic).grenade>before.grenade);
  armorSet(toxic,1,4);
  for(const enemy of toxic.battle.enemies){enemy.x=4;enemy.z=1;enemy.hp=1;}
  const log=logStep(toxic,.05);
  assert.ok(log.some(e=>e.mode==='toxin'&&e.hit));
  assert.equal(toxic.kills,log.filter(e=>e.type==='kill').length);
  const pack=firingRange();
  armorSet(pack,3,2);assert.ok(G.stats(pack).pet>before.pet);
  assert.equal(G.stats(pack).linkPower,0);
  armorSet(pack,3,4);pack.battle.link=0;
  assert.ok(logStep(pack,.05).some(e=>e.type==='beam'));
  const shop=G.fresh();shop.autoFight=false;
  armorSet(shop,2,2);assert.ok(G.stats(shop).price>before.price&&G.stats(shop).ammoLoad>before.ammoLoad);
  armorSet(shop,2,4);
  shop.transactions=2;shop.shelf.water=1;shop.guest=1;shop.ammo=0;
  const price=G.station(shop,'water').value;
  G.step(shop,.05);
  assert.equal(shop.earnings,2*price);
  assert.ok(shop.ammo>0&&shop.shield>0);
  bounded(shop);
});

test('tempering never destroys or downgrades a weapon, failed protection refunds scrap and engraving is lossless', () => {
  const s=G.fresh(),a=s.armory;
  s.scrap=5000;a.wards=3;armorSet(s,0,2);
  const base=G.stats(s);
  for(let i=1;i<=10;i++){
    assert.equal(G.temperQuote(s).rate,1);
    assert.ok(G.enhance(s).success);assert.equal(a.level,i);
  }
  assert.ok(G.enchant(s,0,'breach'));
  assert.equal(G.enchant(s,0,'breach'),false);
  assert.ok(G.stats(s).pierce>base.pierce);
  a.seed=1900;
  const stock=s.scrap;
  assert.deepEqual(copy(G.enhance(s,true)),{success:false,level:10,saved:true,blessing:2});
  assert.equal(a.wards,2);assert.equal(s.scrap,stock);assert.equal(G.temperQuote(s).rate,1);
  assert.ok(G.enhance(s).success);assert.equal(a.blessing,0);
  let steps=0;
  while(a.level<15&&steps++<25){
    const prev=a.level,blessing=a.blessing;
    a.seed=1970; // Rolls very close to one, until blessing guarantees a success.
    const r=G.enhance(s);
    assert.ok(r);
    assert.equal(a.level,prev+Number(r.success));
    if(!r.success)assert.equal(a.blessing,blessing+1);
  }
  assert.equal(a.level,15);
  assert.ok(G.stats(s).fire>base.fire*2.6&&G.amp(13)/G.amp(12)>1.18);
  assert.equal(G.enhance(s),false);
  a.epics[5]=2;
  assert.ok(G.equipEpic(s,5));
  assert.deepEqual([a.armor[0],a.level,a.enchants[0]],[5,15,'breach']);
  assert.equal(G.equipEpic(s,19),false);
  s.routes.highway=s.clears=10;
  assert.ok(G.evacuate(s));
  assert.deepEqual(copy(s.armory),copy(a));
  bounded(s);
});


function coreStock(){
  const s=G.fresh(12),a=s.armory;
  Object.assign(a,{module:25,dust:6000,matrix:40,seed:25});
  return s;
}
test('five sockets accept 2+2 or four-piece builds and seven main stats change live attributes', () => {
  const s=coreStock(),a=s.armory,old=G.stats(s);
  for(let i=0;i<5;i++){
    const c=G.craft(s,[0,0,1,1,2][i],i,'speed',['crit','power']);
    assert.ok(c.locked&&G.socket(s,c.id));
  }
  const b=G.stats(s);
  assert.deepEqual(copy(b.kit.sets),[2,2,1,0]);
  assert.ok(b.interval<old.interval&&b.crit>old.crit&&b.critPower>old.critPower);
  for(let i=0;i<2;i++){
    const c=G.craft(s,1,i,'mag',['guard','convert']);
    assert.ok(G.socket(s,c.id));
  }
  const q=G.stats(s);
  assert.equal(q.kit.sets[1],4);
  assert.ok(q.kit.split&&q.magazine>b.magazine&&q.shieldMax>0&&q.kit.convert>1);
  assert.equal(new Set(a.sockets).size,5);
  for(const row of G.TRAITS){
    const trial=coreStock(),key=row.id,subs=ids(G.TRAITS).filter(k=>k!==key).slice(0,2);
    const item=G.craft(trial,2,4,key,subs);
    G.socket(trial,item.id);
    const base=G.stats(trial);
    for(let j=0;j<5;j++)assert.ok(G.upgradeCore(trial,item.id));
    const end=G.stats(trial);
    const prop={speed:'interval',mag:'magazine',guard:'shieldMax',crit:'crit',power:'critPower',convert:'price',pierce:'pierce'}[key];
    assert.ok(key==='speed'?end[prop]<base[prop]:end[prop]>base[prop],key);
    assert.equal(G.mainValue(item),row.main);
    trial.ammo=end.magazine;trial.shield=end.shieldMax;
    G.socket(trial,item.id);
    assert.ok(trial.ammo<=80&&trial.shield===0);
  }
});

test('core upgrades resolve exactly five jumps, grade C through ACE and keep locked rolls when reforging', () => {
  const s=coreStock(),a=s.armory;
  const before=copy(a);
  for(const args of [[0,0,'crit',['speed','crit']],[1,1,'speed',['power','power']],[3,5,'speed',['crit','power']]]){
    assert.equal(G.craft(s,...args),false);
  }
  assert.deepEqual(copy(a),before);
  const c=G.craft(s,2,4,'convert',['crit','power']);
  assert.equal(new Set([c.main,...c.subs.map(r=>r.key)]).size,5);
  assert.deepEqual(copy(c.subs.slice(0,2).map(r=>r.key)),['crit','power']);
  let last=G.score(c).value,hits=0;
  for(let i=1;i<=5;i++){
    const r=G.upgradeCore(s,c.id);
    assert.equal(c.lv,4*i);assert.equal(c.subs.reduce((n,k)=>n+k.hits,0),i);
    assert.equal(r.gold,['crit','power'].includes(r.key));
    assert.ok(r.value>last);last=r.value;
    if(r.gold)hits++;
  }
  assert.ok(hits>0);
  const wallet=a.dust;
  assert.equal(G.upgradeCore(s,c.id),false);assert.equal(a.dust,wallet);
  assert.equal(G.reforge(s,c.id,['crit']),false);
  G.lockCore(s,c.id);
  const saved=copy(c.subs.slice(0,2)),cost=a.matrix;
  for(const keys of [['crit','crit'],['missing'],['crit','power','guard']])assert.equal(G.reforge(s,c.id,keys),false);
  assert.ok(G.reforge(s,c.id,['crit','power']));
  assert.equal(a.matrix,cost-3);
  assert.deepEqual(copy(c.subs.slice(0,2)),saved);
  assert.equal(c.subs.reduce((n,r)=>n+r.hits,0),5);
  assert.equal(c.lv,20);
  const grades=new Set();
  for(const n of [0,1,2,3,4,5])for(const roll of [70,85,100]){
    grades.add(G.score({lv:n*4,subs:['crit','power','speed','pierce'].map((key,i)=>({key,roll:i?roll:roll*(1+n)}))}).grade);
  }
  assert.deepEqual([...grades].sort(),['A','ACE','B','C','S']);
  bounded(a);
});

test('targeting consumes exactly three eligible cores, protects equipped and locked items, and salvages safely', () => {
  const s=coreStock(),a=s.armory;
  a.rift=32;
  for(let i=0;i<32;i++)G.openRift(s);
  const [equipped,locked,raised,x,y,z]=a.cores;
  G.socket(s,equipped.id);G.lockCore(s,locked.id);G.upgradeCore(s,raised.id);
  const before=copy(a);
  for(const id of [equipped.id,locked.id,raised.id,x.id,-1]){
    assert.equal(G.reconstruct(s,[x.id,y.id,id],3),false);
  }
  assert.equal(G.reconstruct(s,[x.id,y.id,z.id],4),false);
  assert.deepEqual(copy(a),before);
  const replacement=G.reconstruct(s,[x.id,y.id,z.id],3);
  assert.equal(replacement.set,3);assert.equal(a.cores.length,30);
  assert.ok([x,y,z].every(c=>!G.findCore(a,c.id)));
  const food=G.fodder(a),dust=a.dust;
  assert.ok(food.length>0);
  assert.equal(G.recycle(s),food.length);
  assert.equal(a.dust,dust+food.length*16);
  assert.equal(G.recycle(s),false);
  for(const c of [equipped,locked,raised])assert.equal(G.findCore(a,c.id),c);
  const count=a.module,stock=a.matrix;
  assert.ok(G.exchange(s,'craft'));
  assert.deepEqual([a.module,a.matrix],[count+1,stock-6]);
  bounded(s);
});


test('v1, pre-armory v3 and new saves round-trip through standalone storage and the Pier channel', () => {
  const legacy=copy(G.fresh(50));delete legacy.armory;delete legacy.shield;
  for(const data of [oldSave,legacy]){
    const s=G.restore(data);
    assert.deepEqual([s.armory.cores.length,G.available(s.armory),s.armory.level,s.shield],[0,0,0,0]);
    assert.equal(s.wave,data.wave);assert.equal(s.coins,data.coins);
    assert.deepEqual(copy(G.restore(JSON.stringify(s)).armory),copy(s.armory));
  }
  const s=coreStock(),a=s.armory;
  Object.assign(a,{tickets:12,rift:1,level:13,blessing:3,beacons:13,wards:2,orders:9});
  const c=G.craft(s,1,4,'guard',['crit','power']);
  G.socket(s,c.id);G.upgradeCore(s,c.id);G.openRift(s);
  G.enchant(s,a.armor.findIndex(id=>id!==null),'rage');
  G.wish(s,'assault',10);
  s.shield=G.stats(s).shieldMax;
  const f=fixture(true);
  f.receive('init',{data:JSON.stringify(s)});f.receive('leave');
  const next=G.restore(f.post.at(-2).data);
  assert.deepEqual(copy(next.armory),copy(a));
  assert.equal(next.shield,s.shield);
  assert.deepEqual(copy(G.wish(s,'heavy')),copy(G.wish(next,'heavy')));
  const standalone=fixture(false,oldSave);
  Object.assign(standalone.state,s);
  assert.ok(standalone.link.save());
  const restored=G.restore(standalone.storage.get('idle_zombie_outpost_v3'));
  assert.deepEqual(copy(restored.armory),copy(s.armory));
  assert.deepEqual(copy(G.stats(restored)),copy(G.stats(s)));
  assert.equal(standalone.storage.get('idle_zombie_local_v1'),JSON.stringify(oldSave));
});

test('untrusted armory imports cannot inject keys, duplicate a socket, invent jumps or make combat nonfinite', () => {
  const s=coreStock(),a=s.armory;
  const valid=G.craft(s,3,1,'mag',['crit','power']);
  const corrupt=copy(valid);
  corrupt.id++;corrupt.subs[1].hits=5;
  Object.assign(a,{level:1e200,seed:-1,beacons:NaN,rift:-1,orders:97,dust:Infinity,
    stars:{lynx:-1,rail:1e18,fake:6},event:{five:80,four:60,misses:9,total:NaN,guaranteed:'yes'},
    sockets:[valid.id,valid.id,99,99,99],cores:[null,valid,valid,corrupt,{...valid,id:5,set:99}],
    epics:{0:1,1:8,21:1},armor:[0,0,1,21,4],enchants:['unknown','rage'],
    history:[{id:'<img>'},{id:'fuel',mark:'<svg>',star:5}],banner:'constructor'});
  s.shield=1e10;
  const cleaned=G.restore(s),b=cleaned.armory;
  assert.equal(b.cores.length,1);
  assert.deepEqual(copy(b.sockets),[null,valid.id,null,null,null]);
  assert.deepEqual(copy(b.armor),[0,null,null,null,null]);
  assert.deepEqual(copy(b.stars),{rail:6});
  assert.equal(b.history[0].mark,'');assert.equal(b.history.length,1);
  assert.deepEqual([b.level,b.event.five,b.event.four,b.event.misses,b.event.guaranteed],[15,79,9,2,false]);
  assert.equal(b.banner,'heavy');assert.ok(b.enchants.every(e=>e===null));
  run(cleaned,30);bounded(cleaned);bounded(G.stats(cleaned));
});

test('late polar endless combat, shields, economy and one-shot loot stay finite under a maxed loadout', () => {
  let s=coreStock();
  s.active=ids(G.OUTBREAK_MUTATORS);
  s.siege=s.siegeBest=999999;G.changeZone(s,'polar',true);
  s.atkLv=s.hpLv=100;s.spdLv=80;s.weapon=9;s.maxWave=1000000;
  s.armory.level=15;
  for(const d of G.DROPS)if(d.rarity>=4)s.armory.stars[d.id]=6;
  armorSet(s,1,5);
  for(let i=0;i<5;i++){
    const c=G.craft(s,3,i,'guard',['power','crit']);
    G.socket(s,c.id);
    for(let n=0;n<5;n++)G.upgradeCore(s,c.id);
  }
  const b=G.stats(s);
  s.shield=b.shieldMax;s.hp=b.maxHP;s.ammo=b.magazine;
  assert.ok(s.shield>0&&b.crit<=.95&&b.pierce<=1&&b.interval>=.087);
  const observed=[];
  for(let n=0;n<18;n++){
    run(s,2,(type,d)=>{if(type==='injury')observed.push(d);});
    if(n%4===0)s=G.restore(JSON.stringify(s));
    bounded(s);bounded(G.stats(s));
    assert.ok(s.ammo<=G.stats(s).magazine&&s.shield<=G.stats(s).shieldMax);
  }
  assert.ok(observed.some(hit=>hit.blocked>0));
  assert.ok(s.wave<=1000000);
});


test('a full inventory of upgraded cores can be recovered without consuming a locked or equipped core', () => {
  const s=coreStock(),a=s.armory;
  a.rift=G.CAPACITY;
  while(a.rift)G.openRift(s);
  for(const c of a.cores)G.upgradeCore(s,c.id);
  const c=a.cores[0],stock=a.dust;
  assert.equal(G.recycle(s),false);
  assert.equal(G.craft(s,0,0,'speed',['crit','power']),false);
  G.lockCore(s,c.id);assert.equal(G.dismantle(s,c.id),false);
  G.socket(s,c.id);G.lockCore(s,c.id);assert.equal(G.dismantle(s,c.id),false);
  G.socket(s,c.id);assert.equal(G.dismantle(s,c.id),22);
  assert.equal(G.dismantle(s,c.id),false);assert.equal(a.dust,stock+22);
  assert.ok(G.craft(s,0,0,'speed',['crit','power']));
  assert.equal(a.cores.length,G.CAPACITY);
});
