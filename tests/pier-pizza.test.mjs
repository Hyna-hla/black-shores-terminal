import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const file = new URL('../assets/atlas/pier/pizza.html', import.meta.url);
const html = readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const [three, model, bridge, paint, view, app] = scripts;
const hash = src => "'sha256-" + createHash('sha256').update(src).digest('base64') + "'";
const sandbox = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
const { G, PierLink } = new vm.Script(model + '\n' + bridge + '\n;({G:Trattoria,PierLink})')
  .runInContext(sandbox, { timeout: 3000 });
const plain = v => JSON.parse(JSON.stringify(v));
const eq = (value, expected) => assert.deepEqual(plain(value), plain(expected));
const ids = items => items.map(o => o.id);
const old = {
  v: 1, coins: 731, xp: 32, level: 8, totalEarned: 1140, totalServed: 39, totalPizzas: 42,
  stations: { dough: 4, sauce: 0, cheese: 2, oven: 5, box: 0, serve: 2 },
  playerLv: 3, staff: { cook: 2, cookLv: 4, cashier: 1, cashierLv: 3 },
  shop: { ads: 3, tables: 3, coffee: 2, delivery: 2 }, tasksDone: { t_s1: true, 'foreign': true },
  sound: false, lastSeen: 1000001, playTime: 960, rateEma: 1.2
};
function run(s, seconds, event, autoDraft = true) {
  for (let i = 0; i < seconds; i++) {
    G.tick(s, Math.min(1, seconds - i), event);
    if (autoDraft && s.draft.length) G.choose(s, s.draft[0]);
  }
  return s;
}
function bounded(s) {
  for (const key of ['coins','earned','rep','served','shipped','tips','xp','cups','pizzas','day','career','stars','franchises','playTime','rate','boost']) {
    assert.ok(Number.isFinite(s[key]) && s[key] >= 0 && s[key] <= G.MAX, key + '=' + s[key]);
  }
  for (const u of G.UPGRADES) {
    assert.ok(s.upgrades[u.id] >= (u.id === 'tables' ? 0 : u.start) && s.upgrades[u.id] <= u.max, u.id);
  }
  for (const m of G.metrics(s).list) {
    for (const [key, v] of Object.entries(m)) {
      if (key !== 'id') assert.ok(v >= 0 && Number.isFinite(v), key);
    }
    assert.ok(m.load <= 1 && m.progress <= 1 && m.active <= m.slots);
  }
  const walk = v => {
    if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (v && typeof v === 'object') for (const p of Object.values(v)) walk(p);
  };
  walk(s);
}

test('single-file r159 retains its MIT code and createElementNS, with no outbound loaders', () => {
  assert.equal(scripts.length, 6);
  assert.deepEqual(html.match(/(?:https?|wss?|ftp):\/\/[^\s"']+/g), ['http://www.w3.org/1999/xhtml']);
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=|<link\b[^>]*(?:href|stylesheet)|@import\b|\bfetch\s*\(|discourse\.threejs\.org|(?:src|href)\s*=\s*["']\s*\/\//i);
  assert.doesNotMatch(html, /<[a-z][^>]*\son(?:click|load|error|input|change|pointer\w+|mouse\w+|key\w+)\s*=|javascript\s*:/i);
  assert.doesNotMatch(scripts.slice(1).join('\n'), /\b(?:eval|Function|import)\s*\(|\b(?:WebSocket|XMLHttpRequest|EventSource)\b|sendBeacon\s*\(/);
  assert.match(three, /SPDX-License-Identifier: MIT/);
  assert.match(three, /createElementNS\("http:\/\/www.w3.org\/1999\/xhtml"/);
  const T = vm.runInNewContext(three + '\n;THREE', {}, { timeout: 3000 });
  assert.equal(T.REVISION, '159');
  assert.equal(T.SRGBColorSpace, 'srgb');
  for (const name of ['WebGLRenderer','PMREMGenerator','LatheGeometry','TubeGeometry','ExtrudeGeometry','CanvasTexture']) {
    assert.equal(typeof T[name], 'function', name);
  }
  // Recover the exact normalized script from the read-only prototype. The only changes are
  // the lighting help message and the local denial of both built-in network entry points.
  const upstream = three.replace(/function offlineRequest\(\)\{ return Promise\.reject\(.+?\); \}\n$/, '')
    .replaceAll('the lighting migration notes for r155.', 'https:' + '//discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733.')
    .replace('Networking unavailable.', 'fetch() not supported.')
    .replaceAll('offlineRequest(', 'fetch(');
  assert.equal(createHash('sha256').update(upstream).digest('hex'), 'ef409c0b019b25bf892028b830bc72a332d70044a3ea0b8c301520c64667d1a7');
});

test('CSP pins every parsed script and style, with no unsafe fallback', () => {
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
  assert.ok(csp && html.indexOf(csp) < html.indexOf('<style>'));
  assert.doesNotMatch(csp, /unsafe-|https?:|\*/);
  for (const directive of ['default-src','connect-src','object-src','form-action','base-uri','worker-src','frame-src','font-src']) {
    assert.ok(csp.includes(directive + " 'none'"), directive);
  }
  assert.equal(scripts.length, html.match(/<script\b/gi).length);
  for (const [i, source] of scripts.entries()) new vm.Script(source, { filename: 'pizza-' + i + '.js' });
  eq(csp.match(/script-src ([^;]+)/)[1].split(/\s+/), scripts.map(hash));
  assert.equal(csp.match(/style-src ([^;]+)/)[1], hash(html.match(/<style>([\s\S]*?)<\/style>/)[1]));
  assert.doesNotMatch(html, /<[A-Za-z][^>]*\sstyle\s*=/i);
});

test('procedural colour, height and roughness, recipe art, character rigs, three distinct sets and GPU lifetimes', () => {
  for (const term of ['CanvasTexture','getMaxAnisotropy','NoColorSpace','SRGBColorSpace','bumpMap','roughnessMap',
    'PMREMGenerator','fromEquirectangular','pizzaPaint','blot','portrait','basil','glaze','gingham','marble','venice','brass','walnut','clay','sea']) {
    assert.ok(paint.includes(term), term);
  }
  for (const term of ['ExtrudeGeometry','LatheGeometry','TubeGeometry','buildOven','buildCasa','buildHarbor','buildFlagship',
    'coffeeMachine','pizzaMesh','contactAO','scene.environment','2048,2048','PCFSoftShadowMap','shadow.normalBias',
    'skyDome','neonStrokes','makePerson','toque','stitched-apron','steamSources','deliveryTime','DepthTexture','gl_FragDepth',
    'envRT.dispose()','scenery?.dispose()','paint.dispose()','renderer.dispose()','renderer.renderLists.dispose()',
    'geometries.forEach(g=>g.dispose())','materials.forEach(m=>m.dispose())']) {
    assert.ok(view.includes(term), term);
  }
  assert.doesNotMatch(view, /\b(?:box|cyl|sph)\s*\(/);
  assert.match(view, /Math\.min\(2,window\.devicePixelRatio/);
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
  assert.match(app, /cancelAnimationFrame\(frameId\)/);
  assert.match(app, /ctx\.suspend\(\)/);
  assert.match(app, /ctx\.close\(\)/);
  assert.match(app, /URL\.revokeObjectURL/);
  assert.match(paint, /textures\.forEach\(t=>\{t\.dispose\(\)/);
  assert.match(app, /pointermove/);
  assert.match(app, /'wheel'/);
});

test('all content registries have unique keys, valid menu links and two immediately available expansions', () => {
  for (const list of [G.EXPANSIONS,G.VENUES,G.RECIPES,G.STATIONS,G.UPGRADES,G.CHEF_CARDS,G.RUSH_MUTATORS,G.BRAND_NODES,G.TASKS]) {
    assert.ok(list.length && list.every(entry => entry.id && entry.name));
    assert.equal(new Set(ids(list)).size, list.length);
  }
  eq(ids(G.STATIONS), ['dough','sauce','cheese','oven','box','serve']);
  eq(ids(G.EXPANSIONS), ['harbor','flagship']);
  const s = G.fresh();
  assert.equal(G.VENUES.length, 3);
  for (const venue of G.EXPANSIONS) {
    assert.ok(G.openVenue(s, venue.id));
    assert.ok(venue.event && venue.menu.length >= 2);
    for (const id of venue.menu) {
      assert.equal(G.recipes.get(id).venue, venue.id);
      assert.ok(G.menu(s).some(r => r.id === id));
    }
    assert.ok(G.room(s).queue.every(q => G.menu(s).some(r => r.id === q.recipe)));
  }
  assert.equal(G.openVenue(s, 'missing'), false);
  assert.equal(G.TABLES.length, 4);
});

test('diminishing station gains, bounded prices and actual labour/queue bottlenecks', () => {
  const s = G.fresh();
  const prices = G.RECIPES.map(r => r.price);
  assert.ok(Math.max(...prices)/Math.min(...prices) < 2);
  const initial = G.metrics(s);
  assert.equal(initial.neck, 'oven');
  assert.equal(initial.list.length, 6);
  assert.ok(initial.labor < initial.demand);
  s.coins = 0;
  assert.equal(G.buy(s, 'cook'), false);
  assert.equal(G.buy(s, 'missing'), false);
  s.coins = 100000;
  assert.equal(G.buy(s, 'training'), false);
  assert.ok(G.buy(s, 'cook'));
  const withHelper=G.metrics(s);
  assert.ok(withHelper.cap > initial.cap);
  assert.ok(G.buy(s,'training'));
  const trained=G.metrics(s);
  assert.ok(trained.labor > withHelper.labor);
  const custom=G.restore(JSON.stringify(s));
  Object.assign(G.room(custom).queue[0],{drink:true,combo:true,remaining:2});
  const twoPies=G.metrics(custom);
  assert.ok(twoPies.cap < trained.cap && twoPies.list[5].seconds > trained.list[5].seconds);
  custom.rush=4;
  const waiting=G.metrics(custom);
  assert.ok(waiting.list[3].seconds > twoPies.list[3].seconds);
  assert.ok(G.buy(custom,'box'));
  assert.ok(G.metrics(custom).cap > waiting.cap);
  for (const st of G.STATIONS) {
    const times = [G.duration(s, st.id)], costs = [];
    while (s.upgrades[st.id] < G.upgrades.get(st.id).max) {
      const price = G.cost(s, st.id), money = s.coins;
      assert.ok(G.buy(s, st.id));assert.equal(s.coins, money-price);
      times.push(G.duration(s, st.id));costs.push(price);
    }
    assert.equal(G.buy(s, st.id), false);
    assert.ok(times[0] / times.at(-1) < 2);
    assert.ok(times[0]-times[1] > times.at(-2)-times.at(-1));
    assert.ok(costs.at(-1)/costs[0] < 9);
    assert.ok(costs.every((cost,i) => cost > 0 && (i === 0 || cost > costs[i-1])));
  }
  bounded(s);
});

test('one real ticket visits six exclusive stations before paying, with a timed finish and claim-once rewards', () => {
  const s = G.fresh(), visits = [], sales = [], r = G.room(s);
  const before = s.coins;
  const priorityId = r.queue[1].id;
  assert.ok(G.priority(s, priorityId));
  assert.ok(!G.priority(s, 9999));
  const onEvent = (kind,payload) => {
    if (kind === 'work') visits.push(payload.station);
    if (kind === 'sale') sales.push(payload);
  };
  let timing = '';
  for (let i = 0; i < 500 && !sales.length; i++) {
    G.tick(s, .05, onEvent);
    if (!sales.length) assert.equal(s.coins, before);
    const ticket = r.queue.find(q => q.id === priorityId);
    if (!timing && ticket?.step === 3 && ticket.time > 0 && ticket.time/ticket.span < .39) {
      timing = G.assist(s, 'oven');assert.equal(G.assist(s, 'oven'), '');
    }
  }
  assert.equal(timing, 'perfect');
  eq(visits.slice(0,6), ids(G.STATIONS));
  assert.equal(sales.length, 1);
  assert.equal(sales[0].id, priorityId);
  assert.equal(s.coins, before + sales[0].total);
  assert.ok(sales[0].tip > 0 && s.pizzas === 1 && s.rep >= 3);
  assert.ok(r.seats.some(Boolean) && r.busy.every(n => n > 0));
  assert.equal(G.claim(s, 't_s1'), 0);
  run(s, 90);
  assert.ok(G.claim(s, 't_s1') > 0);
  assert.equal(G.claim(s, 't_s1'), 0);
  const crowded = G.fresh();crowded.upgrades.cook = 3;
  G.tick(crowded, .1);
  assert.equal(G.priority(crowded, G.room(crowded).queue[0].id), false);
  let waited = false;
  for (let i=0;i<240;i++) {
    G.tick(crowded, .075);
    const list = G.metrics(crowded).list;
    waited ||= list.some(m => m.waiting > 0);
    assert.ok(list.every(m => m.active <= m.slots));
  }
  assert.ok(waited);
  bounded(s);bounded(crowded);
});

test('draft offers persist through reload, stop the kitchen and activate all four school synergies', () => {
  const s = run(G.fresh(), 130, undefined, false);
  assert.equal(s.reason, '口碑灵感');
  assert.equal(new Set(s.draft).size, 3);
  assert.ok(s.draft.every(id => !G.cards.get(id).rare));
  const pinned = JSON.stringify(s);
  G.tick(s, 3);assert.equal(JSON.stringify(s), pinned);
  const loaded = G.restore(pinned);
  eq(loaded.draft, s.draft);
  assert.equal(G.choose(loaded, 'not-a-card'), false);
  assert.equal(G.choose(loaded, s.draft[1]), true);
  assert.equal(G.choose(loaded, s.draft[2]), false);
  const day = G.fresh();day.clock = G.DAY-.15;G.tick(day,.3);
  assert.equal(day.day, 2);assert.equal(day.reason, '晚市特供');
  const basic = G.CHEF_CARDS.filter(c => !c.rare);
  assert.ok(basic.length >= 24);
  assert.equal(new Set(basic.map(c => c.stat)).size, basic.length);
  const q = { ...G.room(s).queue[0], recipe:'supreme', patience:33, max:40, combo:false, vip:false, drink:false, ship:false };
  for (const school of G.SCHOOLS) {
    const pair = basic.filter(c => c.school === school.id).slice(0,2);
    const a = G.fresh(), b = G.fresh();
    a.cards = [pair[0].id];b.cards = ids(pair);
    assert.ok(!G.effects(a).pairs[school.id]);
    assert.equal(G.effects(b).pairs[school.id], true);
    if (school.id === 'fire') assert.ok(G.duration(b, 'oven') < G.duration(a, 'oven'));
    if (school.id === 'table') assert.ok(G.quote(b,q,0).tip > G.quote(a,q,0).tip);
    if (school.id === 'ride') assert.ok(G.quote(b,{...q,ship:true}).ship > G.quote(a,{...q,ship:true}).ship);
    if (school.id === 'craft') assert.ok(G.quote(b,q,0).total > G.quote(a,q,0).total);
  }
  const collector = G.fresh();
  collector.brand = ['recipe','rare'];
  collector.cards = ids(basic);
  G.draft(collector);
  assert.ok(collector.draft.every(id => G.cards.get(id).rare));
  collector.draft=[];collector.cards=ids(G.CHEF_CARDS).slice(0,-1);
  G.draft(collector);assert.ok(collector.draft.includes(G.CHEF_CARDS.at(-1).id));
  assert.equal(new Set(collector.draft).size,3);
  collector.draft=[];collector.cards=ids(G.CHEF_CARDS);
  G.draft(collector);const count=collector.cards.length;
  assert.ok(G.choose(collector,collector.draft[0]));assert.equal(collector.cards.length,count);
});

test('all cards have a real mechanical effect and sole ownership survives a hostile duplicate list', () => {
  for (const card of G.CHEF_CARDS) {
    const s=G.fresh();s.brand=['recipe','rare'];s.cards=[card.id,card.id,'invalid'];
    const safe=G.restore(JSON.stringify(s));
    eq(safe.cards,[card.id]);
    const e=G.effects(safe);
    assert.equal(e[card.stat],card.value);
    const ticket={...G.room(safe).queue[0],recipe:'margherita',ship:false,combo:false,vip:true,perfect:true,drink:true};
    const ref=G.fresh();ref.upgrades.coffee=safe.upgrades.coffee=1;
    safe.clock=ref.clock=90;
    const st=G.stations.get(card.stat);
    if(st)assert.ok(G.duration(safe,st.id)<G.duration(ref,st.id));
    else if(['price','greens','vip','perfect','reserve','tips','drink','dineRep'].includes(card.stat)){
      const a=G.quote(safe,ticket,0),b=G.quote(ref,ticket,0);
      assert.ok(a.total>b.total||a.rep>b.rep,card.id);
    } else if(['nightShip','ship'].includes(card.stat)){
      ticket.ship=true;
      assert.ok(G.quote(safe,ticket).ship>G.quote(ref,ticket).ship);
    } else if(card.stat==='rushHeat')assert.ok(G.duration(safe,'oven')<G.duration(ref,'oven'));
    else if(card.stat==='second')assert.equal(G.metrics(safe).list[3].slots,2);
    else if(card.stat==='specialRep'){
      ticket.recipe='supreme';assert.ok(G.quote(safe,ticket).rep>G.quote(ref,ticket).rep);
    } else if(card.stat==='radio')assert.ok(G.deliveryGap(safe)<G.deliveryGap(ref));
    else if(card.stat==='fleet')assert.ok(G.fleetSize(safe)>G.fleetSize(ref));
    else if(card.stat==='mitt'){
      G.tick(safe,.05);assert.ok(G.assist(safe,'dough'));assert.equal(safe.boost,2);
    } else if(card.stat==='walk'){
      G.tick(safe,1.55);G.tick(ref,1.55);
      assert.ok(G.room(safe).queue[0].travel < G.room(ref).queue[0].travel);
    } else if(card.stat==='clear'){
      run(safe,14);run(ref,14);
      assert.ok(G.room(safe).seats[0].time<G.room(ref).seats[0].time);
    } else if(card.stat==='patience'||card.stat==='rideWait'){
      safe.upgrades.delivery=ref.upgrades.delivery=1;
      const ship=card.stat==='rideWait';
      assert.ok(G.enqueue(safe,ship).max>G.enqueue(ref,ship).max);
    } else if(card.stat==='ride'){
      for (const a of [safe,ref]){
        a.upgrades.delivery=1;G.room(a).queue=[];G.enqueue(a,true);
        for(let i=0;i<30&&!a.shipped;i++)G.tick(a,1);
        assert.equal(a.shipped,1);
      }
      assert.ok(G.room(safe).rides[0]<G.room(ref).rides[0]);
    } else if(card.stat==='cup'){
      let count=0,other=0;
      for(let i=0;i<80;i++){
        for(const a of [safe,ref])G.room(a).queue=[];
        count+=Number(G.enqueue(safe).drink);other+=Number(G.enqueue(ref).drink);
      }
      assert.ok(count>other);
    } else assert.fail('unverified card '+card.id);
  }
});

test('Rush 0–10 rewards the completed run, carries only permanent purchases and cannot be increased at checkout', () => {
  eq(G.RUSH_MUTATORS.map(x=>x.rank),[1,2,3,4,5,6,7,8,9,10]);
  const low=G.fresh();assert.equal(G.ascend(low,10),0);
  for(let level=0;level<=10;level++){
    const s=G.fresh();
    Object.assign(s,{served:32,rep:52,earned:1500,rush:level,career:35,stars:2,sound:false,best:14});
    s.cards=['ember','wax'];s.upgrades.cook=3;s.claimed=['t_s1'];
    assert.equal(G.rank(s),3);assert.equal(G.rewardStars(s),4+level);
    assert.equal(G.ascend(s,10-level),4+level);
    assert.equal(s.stars,6+level);assert.equal(s.rush,10-level);
    assert.equal(s.franchises,1);assert.equal(s.career,35);assert.equal(s.best,14);
    assert.equal(s.coins,104);assert.equal(s.upgrades.cook,0);assert.equal(s.served,0);
    assert.equal(s.sound,false);eq(s.cards,[]);eq(s.claimed,[]);
    assert.equal(G.ascend(s,10),0);bounded(s);
  }
  const s=G.fresh();s.stars=30;
  assert.equal(G.brand(s,'rare'),false);
  for(const node of G.BRAND_NODES){
    const before=s.stars;
    assert.ok(G.brand(s,node.id));
    assert.equal(G.brand(s,node.id),false);assert.equal(s.stars,before-node.cost);
  }
  s.served=40;s.rep=70;G.ascend(s,11);
  assert.equal(s.rush,10);assert.equal(s.upgrades.cook,1);
  assert.equal(s.brand.length,G.BRAND_NODES.length);
  assert.ok(G.fleetSize(s)>0);assert.ok(G.menu(s).some(r=>r.id==='oro'));
  assert.ok(G.duration(s,'oven')<G.duration(G.fresh(),'oven'));
});

test('market and evening surge, combination orders, scarce ovens, timed burn, cleaning and the hard route', () => {
  const s=G.fresh();s.rush=10;s.clock=64;
  const low=G.fresh();low.clock=s.clock;
  assert.ok(G.evening(s)&&!G.evening(low));
  assert.ok(G.arrival(s)<G.arrival(low)/2);
  assert.ok(G.market(s)===0);s.clock=69;assert.equal(G.market(s),4);
  const r=G.room(s);r.queue=[];r.arrivals=4;
  const double=G.enqueue(s);
  assert.ok(double.vip&&double.combo&&double.remaining===2);
  assert.ok(G.duration(s,'dough')>G.duration(low,'dough'));
  assert.ok(G.duration(s,'cheese')>G.duration(low,'cheese'));
  assert.equal(G.quote(s,double).price,2*G.recipes.get(double.recipe).price);
  const a=G.fresh();a.rush=6;
  let firstSeat=false,extraCleaning=false;
  run(a,23,type=>{
    if(type==='sale'&&!firstSeat){firstSeat=true;extraCleaning=G.room(a).seats.some(t=>t?.clean===7);}
  });
  assert.ok(extraCleaning);
  const results=[1,8].map(box=>{
    const a=G.fresh(1,1024);a.rush=10;a.upgrades.cook=3;a.upgrades.box=box;
    let burns=0;run(a,450,type=>{if(type==='burn')burns++;});
    bounded(a);return {burns,sales:a.served,stars:G.rewardStars(a)};
  });
  assert.ok(results[0].burns>results[1].burns);
  assert.ok(results[0].sales<results[1].sales);assert.ok(results[1].stars>=14);
});

test('offline arithmetic caps hostile values and never credits elapsed time twice', () => {
  const now=990000000;
  const s=G.fresh(1);Object.assign(s,{served:200,rate:1e30});
  for(const def of G.UPGRADES)s.upgrades[def.id]=def.max;
  const before=s.coins;
  const gain=G.offline(s,now);assert.equal(gain,3600);assert.equal(s.coins,before+gain);
  assert.equal(G.offline(s,now),0);assert.equal(G.offline(s,now+59999),0);
  const short=G.fresh(1);short.served=1;short.rate=.1;
  assert.equal(G.offline(short,now),Math.floor(G.OFFLINE_CAP*.032));
  const bad=plain(G.fresh());
  Object.assign(bad,{coins:-1e18,earned:Infinity,rep:NaN,stars:-91,rush:42,day:-100,served:1e26,rate:Infinity});
  Object.assign(bad.upgrades,{dough:-89,box:NaN,coffee:1e77,cook:400});
  bad.rooms.casa.queue.push(null,{id:1,recipe:'fake'},bad.rooms.casa.queue[0]);
  Object.assign(bad.rooms.casa.queue[0],{time:Infinity,span:NaN,step:77,worker:-6,patience:-9});
  const safe=G.restore(bad);
  assert.equal(safe.coins,0);assert.equal(safe.rush,10);assert.equal(safe.rate,0);
  assert.equal(G.room(safe).queue.length,2);
  for(const dt of [NaN,Infinity,-Infinity,-100,0,3e88])G.tick(safe,dt);
  bounded(safe);
  for(const broken of ['{','null','[]','{"v":8}',null,{v:2,coins:1}])assert.throws(()=>G.restore(broken));
});

test('restore enforces separate occupants and valid capacity even across serial rollover', () => {
  const s=G.fresh();s.serial=90000000;s.served=31;s.upgrades.cook=1;
  const r=G.room(s);
  for (const [i,q] of r.queue.entries()) Object.assign(q,{worker:i,step:3,time:3,span:3.55,travel:0});
  r.seats[0]={id:r.queue[0].id,recipe:'pepperoni',time:7};
  r.seats[1]={id:3,recipe:'margherita',time:7};
  const fixed=G.restore(s), live=G.room(fixed);
  assert.equal(fixed.career,31);assert.equal(live.seats[0],null);
  assert.equal(G.metrics(fixed).list[3].active,1);
  assert.equal(G.metrics(fixed).list[3].waiting,1);
  assert.equal(G.enqueue(fixed).id,4);
  run(fixed,28);assert.ok(fixed.served>31);
  bounded(fixed);
});

test('harbor doubles delivery demand, shares cold drinks, and never pays without a completed pizza', () => {
  const s=G.fresh();assert.ok(G.openVenue(s,'harbor'));
  const base=G.deliveryGap(s);s.clock=91;
  assert.equal(G.deliveryGap(s),base/2);
  assert.equal(G.fleetSize(s),1);
  const r=G.room(s);assert.ok(r.queue.some(q=>q.ship));
  assert.ok(r.queue.filter(q=>!q.ship).every(q=>q.drink));
  const q=r.queue[0];
  assert.ok(G.quote(s,q,0).cup>=8);
  s.upgrades.cook=2;
  const sales=[];run(s,42,(t,p)=>{if(t==='sale')sales.push(p);});
  assert.ok(s.shipped>0 && s.cups>0 && s.pizzas>=s.served);
  assert.equal(s.shipped,sales.filter(x=>x.delivery).length);
  const frozen=JSON.stringify(r);assert.ok(G.openVenue(s,'casa'));
  run(s,15);assert.equal(JSON.stringify(r),frozen);
  assert.ok(G.openVenue(s,'harbor'));
  const copy=G.restore(JSON.stringify(s));
  eq(G.room(copy).queue,G.room(s).queue);
  bounded(s);
});

test('flagship reserves a tasting table, requires three actual reviews and records endless runs', () => {
  const s=G.fresh();G.openVenue(s,'flagship');s.upgrades.cook=2;
  const r=G.room(s);assert.equal(G.challenge(s),false);
  let seated=0;run(s,180,kind=>{if(kind==='sale'&&r.seats[1]?.vip)seated++;});
  assert.ok(seated>0 && r.reviews>=3);
  assert.ok(G.challenge(s));assert.equal(G.openVenue(s,'casa'),false);
  const clock=s.clock;
  run(s,51);assert.equal(s.clock,clock);assert.ok(r.wave>=2&&r.streak>0);
  assert.equal(s.draft.length,0);
  const resumed=G.restore(JSON.stringify(s));
  assert.ok(G.room(resumed).endless);
  assert.equal(G.offline(resumed,resumed.lastSeen+7200000),0);
  r.strikes=2;r.waveTime=.01;r.waveSales=0;G.tick(s,.02);
  assert.equal(r.endless,false);assert.ok(s.best>0);
  assert.equal(G.finishChallenge(s),false);
});

function endpoints(embedded = true, raw = null) {
  const messages = [], events = [], store = new Map(), channel = 'black-shores.pier.v1';
  const target = () => {
    const listeners = new Map();
    return {
      addEventListener(type,fn) { listeners.set(type,[...(listeners.get(type)||[]),fn]); },
      fire(type, event={}) { for(const fn of listeners.get(type)||[]) fn(event); }
    };
  };
  const win = target(), doc = { ...target(), hidden:false };
  const parent = { postMessage(payload,to) { assert.equal(to,'*');messages.push(payload); } };
  win.parent = embedded ? parent : win;
  if (raw) store.set(G.LEGACY_KEY,raw);
  win.localStorage = {
    getItem(key) { assert.ok(!embedded,'the host exclusively owns storage');return store.get(key) ?? null; },
    setItem(key,v) { assert.ok(!embedded);store.set(key,v); }
  };
  let s;
  const hooks = {
    start(raw) { s=raw?G.restore(raw):G.fresh();events.push('start'); },
    serialize() { events.push('serialize');return JSON.stringify(s); },
    freeze(next) { events.push(next?'pause':'resume'); },
    fail(e) { throw e; },
    notice(msg) {events.push(msg);},
    dispose() {events.push('dispose');}
  };
  const link=PierLink(win,doc,hooks);
  const send=(kind,payload={},source=parent)=>win.fire('message',{source,data:{channel,kind,...payload}});
  const visible=enabled=>{doc.hidden=!enabled;doc.fire('visibilitychange');};
  return {link,win,doc,events,messages,store,send,visible,read:()=>s};
}

test('legacy pizza_ready_local_v1 migrates levels, recipes, staff, cash, receipts and preferences without altering the old slot', () => {
  const legacy=JSON.stringify(old),ses=endpoints(false,legacy),s=ses.read(),u=s.upgrades;
  assert.equal(G.LEGACY_KEY,'pizza_ready_local_v1');
  assert.equal(ses.store.get(G.LEGACY_KEY),legacy);
  assert.ok(ses.store.has(G.SAVE_KEY));assert.equal(s.v,2);
  assert.equal(s.coins,731);assert.equal(s.served,39);assert.equal(s.pizzas,42);
  assert.equal(s.sound,false);assert.equal(s.level,8);
  assert.equal(u.oven,5);assert.equal(u.cheese,2);
  assert.equal(u.sauce,1);assert.equal(u.box,1);
  assert.equal(u.chef,3);assert.equal(u.cook,2);assert.equal(u.training,4);assert.equal(u.cashier,3);
  for(const [key,n] of Object.entries(old.shop))assert.equal(u[key],n);
  assert.equal(G.menu(s).length,4);assert.equal(G.claim(s,'t_s1'),0);eq(s.claimed,['t_s1']);
  run(s,4);ses.visible(false);assert.ok(ses.link.frozen);ses.visible(true);assert.ok(!ses.link.frozen);
  const reopened=G.restore(ses.store.get(G.SAVE_KEY));
  eq(reopened.upgrades,u);eq(G.room(reopened).queue,G.room(s).queue);
  assert.equal(ses.messages.length,0);bounded(reopened);
});

test('PIER parent filtering, hello/init/ready, progress, nested pause, retries, save-before-left and back', () => {
  const p=endpoints(),kinds=()=>p.messages.map(m=>m.kind);
  eq(kinds(),['hello']);assert.equal(p.read(),undefined);
  p.send('init',{data:'not-json'},{});p.send('init',{channel:'elsewhere'});p.send('init',{game:'other'});
  eq(kinds(),['hello']);
  p.send('init',{data:JSON.stringify(old)});p.send('init');
  assert.equal(p.events.filter(e=>e==='start').length,1);
  eq(kinds(),['hello','ready','save']);assert.equal(JSON.parse(p.messages.at(-1).data).coins,731);
  assert.equal(p.store.size,0);assert.equal(p.read().v,2);
  assert.ok(p.messages.every(m=>m.channel==='black-shores.pier.v1'&&m.game==='pizza'));
  p.link.progress('serve');assert.equal(p.messages.at(-1).action,'serve');
  p.link.save();assert.equal(p.messages.at(-1).kind,'progress');
  p.send('saved',{ok:false});p.link.save();assert.equal(p.messages.at(-1).kind,'save');
  p.send('pause');p.visible(false);p.send('resume');
  assert.equal(p.link.frozen,true);
  const count=p.messages.length;p.link.progress('should-not-send');assert.equal(p.messages.length,count);
  p.visible(true);assert.equal(p.link.frozen,false);
  p.visible(false);p.send('pause');p.visible(true);assert.equal(p.link.frozen,true);
  p.send('resume');assert.equal(p.link.frozen,false);
  assert.equal(p.events.filter(e=>e==='resume').length,2);
  p.link.back();assert.equal(p.messages.at(-1).kind,'back');
  p.read().coins=123;p.send('leave');p.send('leave');
  eq(kinds().slice(-2),['save','left']);
  assert.equal(JSON.parse(p.messages.at(-2).data).coins,123);
  assert.equal(p.events.at(-1),'dispose');assert.equal(p.link.frozen,true);
});

test('fixed seeds, whole days and imported in-flight work remain bounded under all Rush settings', () => {
  for (let level=0;level<=10;level++) {
    let s=G.fresh(1,4300+level);G.openVenue(s,G.VENUES[level%3].id);s.rush=level;
    s.upgrades.cook=level%5;s.upgrades.delivery=level%4;s.upgrades.oven=1+level;
    s.upgrades.box=1+level;s.upgrades.coffee=level%5;
    const memo=new Set();
    for(let i=0;i<7;i++){
      run(s,51,(kind,d)=>{
        if(kind==='sale'){assert.ok(!memo.has(d.id),'duplicate paid ticket');memo.add(d.id);}
      });
      bounded(s);
      const restored=G.restore(JSON.stringify(s));
      eq(G.room(restored).queue,G.room(s).queue);
      assert.equal(restored.served,s.served);s=restored;
    }
    assert.ok(s.served>0 && s.day>=3);assert.equal(memo.size,s.served);
    assert.ok(JSON.stringify(s).length<48000);
  }
});

const A=G.Guild;
const archive=vm.runInNewContext(readFileSync(new URL('../apps/desktop/src/arcade-archive.js',import.meta.url),'utf8')+
  '\n;globalThis.ArcadeArchive');
const pull=(b,pool='fuoco')=>A.draw(b,pool,1)[0];
function kitchen(seed=123){
  const s=G.fresh(1,seed);
  Object.assign(s.guild,{ticket:2500,fire:3200,feast:300,ore:6000,dust:6000,ward:10,module:80,orb:30});
  return s;
}
function equipSet(b,set,n=5,level=0){
  for(const [i,g] of b.gear.slice(0,n).entries()){
    g.owned[set]=2;if(g.set!==set)assert.ok(A.equip(b,i,set));g.level=level;
  }
}
function equipSpices(b,sets=[0,0,1,1,1]){
  for(const [slot,set] of sets.entries()){
    const a=A.direct(b,set,slot,A.fixed(slot)||'speed',['crit','power']);
    assert.ok(a);assert.equal(A.tune(b,a.id,20).length,5);assert.ok(A.wear(b,a.id));
  }
}
function master(seed=41){
  const s=kitchen(seed),b=s.guild;
  for(const c of A.crew)b.copies[c.id]=7;
  equipSet(b,2,5,15);equipSpices(b);
  return s;
}

test('wish intervals cover exactly 0.6% and 5.1%, climb on pull 70 and hit 100% on 80',()=>{
  assert.equal(A.crew.filter(c=>c.stars===5).length,6);
  assert.equal(A.crew.filter(c=>c.stars===4).length,6);
  assert.equal(new Set(A.crew.map(c=>c.id)).size,A.crew.length);
  assert.ok(A.supplies.length>=3);
  for(let n=1;n<=69;n++)assert.equal(A.odds(n),.006);
  for(let n=70;n<=79;n++)assert.equal(A.odds(n),(6+60*(n-69))/1000);
  assert.equal(A.odds(80),1);
  // Invert one LCG step to exercise both sides of each boundary in the actual draw function.
  const seedFor=x=>Math.imul(Math.floor(x*4294967296)-1013904223,4276115653)>>>0;
  const b=kitchen().guild;
  for(const [n,x,stars] of [[1,.005999,5],[1,.006001,4],[69,.056999,4],[69,.057001,3],
    [70,.065999,5],[70,.066001,4],[79,.605999,5],[79,.657001,3],[80,.999999,5]]){
    b.wish.seed=seedFor(x);b.standard=n-1;
    const a=pull(b,'casa');assert.equal(A.items.get(a.id).stars||3,stars,n+' @ '+x);
    assert.equal(b.standard,stars===5?0:n);
  }
  // Stratify the uniform [0,1) interval into exact per-mille bins, independently of streak luck.
  for(const [n,want] of [[1,[943,51,6]],[70,[883,51,66]],[79,[343,51,606]],[80,[0,0,1000]]]){
    const totals=[0,0,0];b.ticket=1000;
    for(let i=0;i<1000;i++){
      b.wish.seed=seedFor((i+.5)/1000);b.standard=n-1;
      const row=pull(b,'casa');totals[A.items.get(row.id).stars-3]++;
    }
    eq(totals,want);
  }
  const empty=G.fresh().guild,untouched=plain(empty);
  for(const [p,n] of [['fuoco',1],['missing',10],['casa',-1],['casa',0],['marea',100]])assert.equal(A.draw(empty,p,n),false);
  eq(empty,untouched);
  empty.ticket=9;empty.fire=159;assert.equal(A.draw(empty,'marea',10),false);
  assert.equal(empty.ticket,9);empty.fire++;assert.equal(A.draw(empty,'marea',10).length,10);
  assert.equal(empty.ticket+empty.fire,0);
});

test('exact 160-pull worst case, 50/50, shared UP guarantee, separate standard pity and 捕获明光',()=>{
  const s=kitchen(),b=s.guild;
  // This stream misses on #80 and reaches #160 with no intervening five-star.
  b.wish.seed=50;
  for(let n=1;n<=160;n++){
    const a=pull(b);
    assert.equal(a.n,(n-1)%80+1);
    assert.equal(a.kind,n===80?'miss':n===160?'sure':'');
    if(n===80)assert.notEqual(a.id,'enzo');
    if(n===160)assert.equal(a.id,'enzo');
  }
  assert.equal(b.misses,1);assert.equal(b.guarantee,false);assert.equal(b.history.length,A.HISTORY);
  b.standard=79;b.limited=78;
  assert.equal(pull(b,'casa').n,80);assert.equal(b.limited,78);assert.equal(b.misses,1);
  b.limited=79;b.wish.seed=3;assert.equal(pull(b,'marea').kind,'miss');
  assert.equal(b.misses,2);assert.ok(b.guarantee);
  const saved=G.restore(JSON.stringify(s)).guild;
  saved.limited=79;const big=pull(saved,'fuoco');assert.equal(big.kind,'sure');assert.equal(big.id,'enzo');
  saved.limited=79;saved.wish.seed=3;
  const capture=pull(saved,'marea');assert.equal(capture.kind,'light');assert.equal(capture.id,'mare');
  assert.equal(saved.misses,0);assert.equal(saved.guarantee,false);
  for(const side of [.499999,.5]){
    const previous=x=>Math.imul(x-1013904223,4276115653)>>>0;
    const t=kitchen().guild;t.limited=79;t.wish.seed=previous(previous(Math.floor(side*4294967296)));
    const award=pull(t);
    assert.equal(award.kind,side<.5?'up':'miss');assert.equal(award.id==='enzo',side<.5);
  }
  for(const [seed,expected] of [[0,'up'],[3,'miss']]){
    saved.limited=79;saved.wish.seed=seed;assert.equal(pull(saved).kind,expected);
  }
});

test('all seven permanent ranks apply per chef, cap duplicates become ash and all four exchange paths charge once',()=>{
  for(const c of A.crew){
    const b=kitchen().guild;
    assert.equal(A.rankOf(b,c.id),-1);assert.equal(c.steps.length,7);
    for(const [i,[key,n]] of c.steps.entries()){
      const before=A.bonus(b)[key];b.copies[c.id]=i+1;
      assert.equal(A.rankOf(b,c.id),i);assert.equal(A.bonus(b)[key],before+n,c.id+' '+key);
    }
  }
  const b=kitchen().guild;
  for(let i=0;i<8;i++){
    b.guarantee=true;b.limited=79;
    const row=pull(b);assert.equal(row.id,'enzo');
    if(i<7)assert.equal(row.rank,i);else assert.equal(row.ash,45);
  }
  assert.equal(A.rankOf(b,'enzo'),6);assert.equal(b.ash,45);
  for(const key of ['ticket','ward','module']){
    const before=b[key],cash=b.ash;assert.ok(A.exchange(b,key));
    assert.equal(b[key],before+1);assert.equal(b.ash,cash-A.shop[key][1]);
  }
  assert.equal(A.exchange(b,'enzo'),false);assert.equal(A.exchange(b,'constructor'),false);
  for(let i=0;i<5;i++)assert.ok(A.exchange(b,'lia'));
  assert.equal(A.rankOf(b,'lia'),0);assert.equal(b.shards.lia,0);
  b.ash=0;assert.equal(A.exchange(b,'mare'),false);
  const other=G.fresh().guild;other.ticket=1;other.copies.nino=7;
  other.wish.seed=1993;
  const a=pull(other);assert.equal(a.id,'nino');assert.equal(a.ash,9);assert.equal(other.ash,9);
});

test('a new shop earns a ten-pull on its first closing, actual stars/reviews/ascension/endless pay once',()=>{
  const s=G.fresh(1),b=s.guild,earned=[];
  const log=(k,p)=>{if(k==='reward')earned.push(p);};
  assert.equal(b.fire+b.feast+b.ticket,0);
  run(s,135,log);
  assert.equal(earned.filter(p=>p.source==='升星').length,1);
  assert.equal(earned.filter(p=>p.source==='打烊').length,1);
  assert.equal(b.drops,1);assert.ok(b.feast&&b.ward);assert.ok(A.draw(b,'casa',10));
  const copies=plain(b.copies);Object.assign(s,{served:32,rep:52,rush:10});
  const before=b.ticket;assert.ok(G.ascend(s,0,log));assert.equal(s.rush,0);
  assert.equal(s.guild.ticket-before,12);assert.equal(s.guild.module,1);
  eq(s.guild.copies,copies);assert.equal(s.starPaid,0);
  assert.equal(G.ascend(s,10,log),0);assert.equal(b.ticket-before,12);
  G.openVenue(s,'flagship');s.upgrades.cook=3;run(s,150,log);
  const reviews=G.room(s).reviews;assert.ok(reviews>=3);
  assert.equal(earned.filter(p=>p.source==='盲评'&&p.loot).length,reviews);
  assert.ok(G.challenge(s));run(s,47);
  const old=b.fire,streak=G.room(s).streak;assert.ok(streak>0);
  assert.ok(G.finishChallenge(s,log));assert.equal(b.fire-old,16*streak);
  assert.equal(G.finishChallenge(s,log),false);assert.equal(b.fire-old,16*streak);
});

test('gold/pink drops resolve before presentation, duplicated tools feed ore, all 2/3/5 set thresholds work',()=>{
  const b=kitchen().guild;
  for(const [seed,prime] of [[3,false],[12,true]]){
    b.loot.seed=seed;
    const n=b.feast,drop=A.feast(b);
    assert.equal(drop.prime,prime);assert.equal(b.feast,n-1);
    assert.equal(b.gear[drop.slot].owned[drop.set],prime?2:1);
    assert.ok(A.spice(b,drop.jar));assert.ok(drop.ore>0&&drop.dust>0);
    b.loot.seed=seed;const dupe=A.feast(b);assert.ok(dupe.duplicate);assert.ok(dupe.ore>drop.ore);
  }
  b.feast=0;const snap=plain(b);assert.equal(A.feast(b),false);eq(b,snap);
  for(const [set,def] of A.sets.entries()){
    const gear=kitchen().guild;
    for(const [j,n] of [2,3,5].entries()){
      equipSet(gear,set,n-1);
      const [key,value]=def[j+1],before=A.bonus(gear)[key];
      equipSet(gear,set,n);const effect=A.bonus(gear);
      assert.equal(effect.gear[set],n);assert.ok(effect[key]-before>=value,def[0]+n);
    }
  }
  assert.match(view,/CylinderGeometry/);assert.match(view,/AdditiveBlending/);
  assert.match(view,/forgeGlow/);assert.match(view,/lootPillar/);
});

test('forge through +15, coupon refund and bounded failure blessing, same-slot inscription carries orb and level',()=>{
  const b=kitchen().guild,g=b.gear[3];assert.equal(A.forge(b,3),false);
  g.owned=[1,2,0,0];assert.ok(A.equip(b,3,0));assert.ok(A.enchant(b,3,'speed'));
  for(let level=1;level<=10;level++){
    const n=b.ore,info=A.rate(g);assert.equal(info.chance,100);
    assert.ok(A.forge(b,3,true).success);assert.equal(g.level,level);assert.equal(b.ore,n-info.cost);
  }
  assert.equal(b.ward,10);assert.equal(A.bonus(b).flame,10);
  let old=b.ore;
  b.craft.seed=1946;assert.ok(A.forge(b,3,true).protected);
  assert.equal(b.ward,9);assert.equal(g.bless,1);assert.equal(b.ore,old);
  assert.equal(A.equip(b,2,1),false);assert.equal(A.equip(b,3,2),false);
  assert.ok(A.equip(b,3,1));assert.equal(g.level,10);assert.equal(g.bless,1);assert.equal(g.orb,'speed');
  for(let i=10;i<15;i++){
    for(let j=g.bless;j<4;j++){
      b.craft.seed=1946;const a=A.forge(b,3);
      assert.equal(a.success,false);assert.equal(a.level,i);assert.equal(a.bless,j+1);assert.equal(g.set,1);
    }
    assert.equal(A.rate(g).chance,100);assert.ok(A.forge(b,3).success);assert.equal(g.level,i+1);
    assert.equal(A.bonus(b).flame,g.level);
    if(g.level>=13)assert.ok(A.bonus(b).invoice>=8);
  }
  old=b.ore;assert.equal(A.forge(b,3),false);assert.equal(b.ore,old);assert.equal(g.orb,'speed');
  assert.ok(A.equip(b,3,0));assert.equal(g.level,15);
  b.orb=0;assert.equal(A.enchant(b,3,'crit'),false);
});

test('five spice slots, fixed/random mains, 2+2 or 4-piece, five jump boundaries, all grades and golden crit rolls',()=>{
  const b=kitchen().guild;
  assert.equal(A.direct(b,0,0,'crit',['speed','power']),false);
  assert.equal(A.direct(b,0,2,'speed',['crit','crit']),false);
  assert.equal(A.direct(b,0,3,'speed',['speed','crit']),false);assert.equal(b.module,80);
  const jumps=[];
  for(const slot of [0,1,2,3,4]){
    const main=A.fixed(slot)||'ride',a=A.direct(b,slot<2?0:1,slot,main,['crit','power']);
    assert.equal(a.slot,slot);assert.equal(a.main,main);
    eq(a.subs.slice(0,2).map(v=>v.key),['crit','power']);
    assert.equal(new Set([a.main,...a.subs.map(v=>v.key)]).size,5);
    const start=A.mainValue(a),before=b.dust,cost=A.tuneCost(a,20);
    for(let i=1;i<=20;i++){
      const changes=A.tune(b,a.id,i);
      assert.equal(changes.length,i%4===0?1:0);
      for(const j of changes){
        assert.equal(j.level,i);assert.equal(j.gold,['crit','power'].includes(j.key));assert.ok(j.gain>0);jumps.push(j);
      }
    }
    assert.equal(A.tune(b,a.id,21),false);assert.equal(A.tune(b,a.id,20),false);
    assert.equal(a.subs.flatMap(v=>v.rolls).length,9);assert.equal(before-b.dust,cost);
    assert.ok(A.mainValue(a)>start);assert.ok(A.wear(b,a.id));
  }
  assert.ok(jumps.some(v=>v.gold));assert.ok(jumps.some(v=>!v.gold));assert.equal(jumps.length,25);
  eq(A.bonus(b).spice,[2,3,0,0]);
  assert.ok(A.bonus(b).speed>=10&&A.bonus(b).crit>=9);
  const jar=A.direct(b,1,0,'speed',['crit','power']);assert.ok(A.wear(b,jar.id));
  eq(A.bonus(b).spice,[1,4,0,0]);assert.ok(A.bonus(b).power>=65);
  const grades=new Set();
  for(let n=0;n<=5;n++)for(let roll=7;roll<=10;roll++){
    const a={subs:['crit','power','speed','price'].map((key,i)=>({key,rolls:Array(1+(i===0?n:0)).fill(roll)}))};
    const {score,grade}=A.rating(a);assert.ok(score>=0&&score<=100);grades.add(grade);
  }
  eq([...grades].sort(),['A','ACE','B','C','S']);
});

test('spice recycling and 3:1 use distinct unequipped unlocked inputs; targeted dual-lock retains roll history',()=>{
  const b=kitchen().guild;
  const ids=Array.from({length:7},()=>A.feast(b).jar),[x,y,z,h,j,k,l]=ids;
  A.lock(b,x);A.wear(b,y);
  const before=plain(b);
  for(const bad of [[],[z,z,z],[x,z,h],[y,z,h],[z,h,99999]]){
    assert.equal(A.recycle(b,bad),false);assert.equal(A.reconstruct(b,bad,0),false);
  }
  assert.equal(A.reconstruct(b,[z,h],1),false);assert.equal(A.reconstruct(b,[z,h,j],9),false);
  eq(b,before);
  const made=A.reconstruct(b,[z,h,j],3);assert.equal(made.set,3);assert.equal(b.spices.length,5);
  assert.ok(ids.slice(2,5).every(id=>!A.spice(b,id)));
  A.tune(b,k,8);const gain=A.dustValue(A.spice(b,k))+A.dustValue(A.spice(b,l)),dust=b.dust;
  assert.equal(A.recycle(b,[k,l]),gain);assert.equal(b.dust,dust+gain);assert.equal(b.spices.length,3);
  const a=A.direct(b,0,4,'patience',['crit','power']);A.tune(b,a.id,20);
  const locked=plain(a.subs.slice(0,2)),free=plain(a.subs.slice(2)),old=b.dust;
  assert.equal(A.reforge(b,a.id,['crit','crit']),false);assert.equal(A.reforge(b,a.id,['patience','price']),false);
  A.lock(b,a.id);assert.equal(A.reforge(b,a.id,['power','crit']),false);A.lock(b,a.id);assert.equal(b.dust,old);
  assert.ok(A.reforge(b,a.id,['crit','power']));assert.equal(b.dust,old-24);
  eq(a.subs.slice(0,2),locked);assert.notDeepEqual(plain(a.subs.slice(2)),free);
  assert.equal(a.level,20);assert.equal(a.subs.flatMap(v=>v.rolls).length,9);
  assert.equal(new Set([a.main,...a.subs.map(v=>v.key)]).size,5);
  assert.ok(A.spice(b,x).locked);assert.ok(b.worn.includes(y));
});

test('service applies actual shield, VIP crit, combo double bake, two deliveries per ride, chain and ticket refund',()=>{
  const s=master(),r=G.room(s),b=s.guild;
  s.rush=10;s.upgrades.delivery=1;r.spawn=r.dispatch=15;
  const [q]=r.queue;r.queue=[q];
  Object.assign(q,{step:4,worker:0,heat:3.59,time:0,span:0,travel:.4,vip:true});
  const seen=[];const emit=(t,v)=>seen.push([t,v]);
  G.tick(s,.05,emit);
  assert.ok(q.guarded);assert.equal(q.burnt,0);assert.equal(s.shieldsUsed,1);assert.equal(s.serviceLog.saved,1);
  assert.ok(seen.some(([t])=>t==='shield'));assert.ok(G.restore(s).rooms.casa.queue[0].guarded);
  run(s,3,emit);const paid=seen.find(([t])=>t==='sale')[1];
  assert.ok(paid.critical&&paid.tip>=4&&s.chain>0);
  assert.equal(s.serviceLog.crit,1);assert.equal(s.serviceLog.extraTips,paid.extraTip);assert.ok(paid.extraTip>0);
  const slow=G.restore(s);slow.chain=0;assert.ok(G.duration(s,'sauce')<G.duration(slow,'sauce'));
  r.queue=[];const ship=G.enqueue(s,true);assert.ok(ship);const n=s.shipped;
  run(s,8,emit);assert.equal(s.shipped,n+2);assert.equal(r.rides.length,1);
  const dual=seen.find(([t,p])=>t==='sale'&&p.id===ship.id)[1];
  assert.equal(dual.units,2);assert.ok(dual.twin&&dual.ship>=8);assert.equal(s.serviceLog.paired,1);
  eq(G.restore(JSON.stringify(s)).serviceLog,s.serviceLog);
  const aux=master(),a=G.room(aux);aux.rush=5;a.arrivals=4;a.queue=[];a.spawn=15;
  const vip=G.enqueue(aux);assert.ok(vip.combo);aux.guild.service.seed=0;
  let ovens=0,combo;
  run(aux,8,(t,v)=>{if(t==='work'&&v.station==='oven')ovens++;if(t==='sale')combo=v;});
  assert.equal(ovens,1);assert.equal(aux.pizzas,2);assert.ok(combo.twin&&combo.units===1);assert.equal(aux.serviceLog.twin,1);
  assert.ok(combo.critical);assert.equal(2*G.quote(aux,{...vip,combo:false,twin:false},0).price,combo.price);
  const tickets=b.feast;let refunds=0;
  for(let i=0;i<32;i++)refunds+=Number(A.feast(b).returned);
  assert.ok(refunds>0&&refunds<32);assert.equal(b.feast,tickets-32+refunds);
});

test('identical actions replay after saving; wishes and presentation never perturb guest, loot or crafting RNG',()=>{
  const s=kitchen(7801),b=s.guild;A.draw(b,'fuoco',10);A.feast(b);A.feast(b);
  const twin=G.restore(JSON.stringify(s));eq(twin.guild,b);
  for(const v of [s,twin]){
    const a=A.direct(v.guild,1,4,'ride',['crit','power']);A.tune(v.guild,a.id,20);
    A.wear(v.guild,a.id);A.reforge(v.guild,a.id,['crit','power']);
    A.draw(v.guild,'marea',10);A.feast(v.guild);run(v,180);
  }
  eq(s,twin);
  const one=kitchen(33),other=kitchen(33);
  A.draw(one.guild,'casa',10);
  assert.equal(one.seed,other.seed);eq(one.guild.service,other.guild.service);
  eq(A.feast(one.guild),A.feast(other.guild));eq(one.guild.spices,other.guild.spices);
  eq(one.guild.craft,other.guild.craft);
  const single=kitchen(15).guild,ten=kitchen(15).guild;
  eq(A.draw(ten,'marea',10),Array.from({length:10},()=>pull(single,'marea')));eq(ten,single);
});

test('host archive validation, hostile guild data, capped full bag, compact history, saved PIER round-trip and precise CSP',()=>{
  const p=endpoints(),s=master(),b=s.guild;
  for(let i=0;i<12;i++)A.draw(b,'fuoco',10);
  while(b.spices.length<A.LIMIT)A.feast(b);
  for(const a of b.spices)if(a.level<20)A.tune(b,a.id,20);
  const old=b.module,stash=plain(b.spices);
  assert.equal(A.direct(b,0,1,'price',['crit','power']),false);assert.equal(b.module,old);
  const overflow=A.feast(b);assert.equal(overflow.jar,0);assert.equal(overflow.dust,24);eq(b.spices,stash);
  assert.equal(b.history.length,A.HISTORY);
  for(const v of G.VENUES){G.openVenue(s,v.id);s.upgrades.cook=4;s.upgrades.tables=4;while(G.enqueue(s)){}}
  const raw=JSON.stringify(s);
  assert.ok(raw.length<48000,raw.length);assert.ok(Buffer.byteLength(raw)<G.SAVE_LIMIT);
  eq(archive.validateEntry('pizza',raw).guild,b);eq(G.restore(raw).guild,b);
  p.send('init',{game:'pizza',data:raw});
  assert.equal(p.messages.at(-1).kind,'save');eq(archive.validateEntry('pizza',p.messages.at(-1).data).guild,b);
  p.read().padding='x'.repeat(G.SAVE_LIMIT);p.link.save(true);assert.equal(p.messages.at(-1).kind,'writeError');
  const big=raw.padEnd(G.SAVE_LIMIT+1);assert.throws(()=>archive.validateEntry('pizza',big));assert.throws(()=>G.restore(big));
  const hostile=plain(s),h=hostile.guild;
  Object.assign(h,{ash:Infinity,dust:-4,feast:3e25,limited:540,standard:NaN,guarantee:'yes',pool:'<img>',misses:400});
  h.copies={enzo:200,lia:-1,rogue:6};h.gear[0].level=800;h.gear[0].orb='__proto__';
  h.gear[1].owned=[];h.spices[0].subs[0].rolls=[1e12];h.spices[1].main='bad';
  h.spices[2].subs[0].key=h.spices[2].main;h.spices[3]=h.spices[4];
  h.history.push({id:'bad',pool:'fuoco',kind:'<script>'});h.worn[4]=h.spices[8].id;
  const safe=G.restore(hostile),v=safe.guild;
  assert.equal(v.ash+v.dust,0);assert.equal(v.feast,G.MAX);assert.equal(v.limited,79);assert.equal(v.standard,0);
  assert.equal(v.guarantee,false);assert.equal(v.misses,2);eq(v.copies,{enzo:7});
  assert.equal(v.gear[0].level,15);assert.equal(v.gear[0].orb,null);assert.equal(v.gear[1].set,null);
  assert.ok(v.spices.length<=A.LIMIT-4);assert.equal(v.worn[0],0);
  assert.equal(new Set(v.spices.map(a=>a.id)).size,v.spices.length);
  assert.ok(v.history.every(h=>A.items.has(h.id)));bounded(run(safe,15));
  const oldV2=plain(G.fresh(1));delete oldV2.guild;eq(G.restore(oldV2).guild,A.freshBook(oldV2.seed));
  const csp=html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  eq(csp.match(/'sha256-[^']+'/g),[...scripts.map(hash),hash(html.match(/<style>([\s\S]*?)<\/style>/)[1])]);
});

test('paired Rush 0–10 shifts and endless dinner: bounded all six stages and materially higher throughput and tips',()=>{
  for(let rush=0;rush<=10;rush++){
    const starter=G.fresh(1,41),trained=master();
    for(const s of [starter,trained]){
      G.openVenue(s,'harbor');s.rush=rush;
      Object.assign(s.upgrades,{cook:2,ads:4,delivery:1,tables:4});
    }
    for(const st of G.STATIONS)assert.ok(G.duration(trained,st.id)<G.duration(starter,st.id),st.id);
    assert.ok(G.deliveryGap(trained)<G.deliveryGap(starter));
    assert.ok(G.enqueue(trained).max>G.enqueue(starter).max);
    for(const s of [starter,trained]){
      run(s,140);bounded(s);
      for(const [key,v] of Object.entries(A.bonus(s.guild)))if(typeof v==='number')assert.ok(Number.isFinite(v)&&v>=0,key);
      const saved=G.restore(JSON.stringify(s));eq(G.room(saved).queue,G.room(s).queue);
    }
    assert.ok(trained.served>starter.served&&trained.tips>starter.tips&&trained.earned>starter.earned,'Rush '+rush);
  }
  const a=G.fresh(1,41),b=master();
  for(const s of [a,b]){
    G.openVenue(s,'flagship');s.rush=10;s.upgrades.cook=2;
    G.room(s).reviews=3;assert.ok(G.challenge(s));run(s,95);bounded(s);
  }
  assert.ok(G.room(b).wave>=3&&G.room(b).streak>G.room(a).streak);assert.ok(b.earned>a.earned);
  assert.ok(G.room(b).endless);assert.equal(G.room(b).strikes,0);assert.ok(!G.room(a).endless);
});
