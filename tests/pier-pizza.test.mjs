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
