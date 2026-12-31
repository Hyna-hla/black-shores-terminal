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
