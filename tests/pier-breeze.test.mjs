import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../assets/atlas/pier/' + file, import.meta.url), 'utf8')
  .replace(/\r\n?/g, '\n');
const html = read('breeze.html');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const model = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
const { G, PierLink } = new vm.Script(scripts[1] + '\n' + scripts[2] + '\n;({G:Breeze,PierLink})')
  .runInContext(model, { timeout: 3000 });
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => assert.deepEqual(plain(a), plain(b));
const cardAt = (school, kind) => G.MERCHANT_CARDS.find(c => c.school === school && c.kind === kind);
const mode = (b, id) => b.journey.area = id;
function finite(v, path = 'root') {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), path);
  else if (v && typeof v === 'object') for (const [key, x] of Object.entries(v)) finite(x, path + '.' + key);
}
function placed(b, type, x, z, props = {}) {
  const out = G.build(b, { type, x, z, ...props });
  assert.equal(out.error, undefined, type + ': ' + out.error);
  return out;
}
function seconds(b, n) {
  for (let i = 0; i < n; i++) G.tick(b, 1);
}

test('offline r128 is entirely inline, with its licence and only the four XHTML namespace escapes changed', () => {
  assert.doesNotMatch(html, /(?:https?|wss?|ftp):\/\/|(?:src|href)\s*=\s*["']\s*\/\/|cdnjs|@import\b|<script\b[^>]*\bsrc\s*=|<link\b[^>]*stylesheet/i);
  assert.doesNotMatch(html, /<[a-z][^>]*\son(?:click|load|error|pointerdown)\s*=|javascript\s*:/i);
  const legacy = read('legacyThree.js');
  const namespace = 'http://www.w3.org/1999/xhtml';
  assert.equal(legacy.split(namespace).length - 1, 4);
  assert.equal(scripts[0], legacy.replaceAll(namespace, 'http:\\x2f\\x2fwww.w3.org/1999/xhtml'));
  const three = vm.runInNewContext(scripts[0] + '\n;THREE', {}, { timeout: 3000 });
  assert.equal(three.REVISION, '128');
  for (const key of ['WebGLRenderer', 'InstancedMesh', 'DataTexture', 'ShaderMaterial', 'Raycaster']) {
    assert.equal(typeof three[key], 'function');
  }
  assert.doesNotMatch(scripts.slice(1).join('\n'), /\beval\s*\(|\bFunction\s*\(|\b(?:fetch|import)\s*\(|\b(?:XMLHttpRequest|WebSocket|EventSource)\b|sendBeacon\s*\(/);
});

test('CSP pins every executable script and stylesheet using browser-normalized SHA-256', () => {
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
  assert.ok(csp && html.indexOf(csp) < html.indexOf('<style>'));
  assert.doesNotMatch(csp, /unsafe-|https?:|[*]/);
  for (const directive of ['default-src', 'connect-src', 'object-src', 'base-uri', 'form-action', 'worker-src', 'frame-src']) {
    assert.ok(csp.includes(directive + " 'none'"), directive);
  }
  assert.equal(scripts.length, html.match(/<script\b/gi).length);
  const hashes = scripts.map((text, n) => {
    new vm.Script(text, { filename: 'breeze-inline-' + n + '.js' });
    return hash(text);
  });
  assert.deepEqual(csp.match(/script-src\s+([^;]+)/)[1].split(/\s+/), hashes);
  assert.equal(csp.match(/style-src\s+([^;]+)/)[1], hash(html.match(/<style>([\s\S]+?)<\/style>/)[1]));
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
  assert.match(html, /Math\.min\(2,window\.devicePixelRatio/);
});

test('the two regions connect unique building sets, local residents, celebrations and postcard frames', () => {
  for (const xs of [G.EXPANSIONS, G.BIOMES, G.TOOLS, G.HOUSE_STYLES, G.DECOR_TOOLS,
    G.MERCHANT_CARDS, G.RESIDENTS_CATALOG, G.ATLAS_NODES, G.TIDE_MUTATORS]) {
    assert.ok(xs.length && xs.every(x => x.id && x.name));
    assert.equal(new Set(xs.map(x => x.id)).size, xs.length);
  }
  const b = G.fresh();
  const expected = {
    onsen: ['onsenHouse', 'lantern', 'bamboo', 'spring', 'torii', 'sakura'],
    reef: ['starTower', 'glasshouse', 'coralWalk', 'buoy', 'coral']
  };
  for (const [id, required] of Object.entries(expected)) {
    mode(b, id);
    const e = G.EXPANSIONS.find(e => e.id === id);
    assert.ok(e && e.festival && e.biome === id);
    assert.equal(e.frame, G.biomes.get(id).frame);
    assert.equal(G.land(b).sky, id === 'onsen' ? 'snow' : 'stars');
    for (const key of required) {
      assert.ok(e.tools.includes(key) && G.available(b, G.tools.get(key)), key);
      assert.ok(G.land(b).items.some(o => o.type === key), 'showcase ' + key);
    }
    const jobs = G.tasks(b);
    assert.equal(jobs.length, 2);
    assert.ok(jobs.every(j => e.residents.includes(j.id) && j.line && j.thanks && G.tools.has(j.tool)));
    for (const job of jobs) {
      for (let i = 0; i < job.count; i++) G.land(b).items.push({ type: job.tool, x: i, z: 0 });
      const last = job.id === jobs.at(-1).id;
      const received = G.claim(b, job.id);
      assert.equal(received, job.reward + (last ? 22 : 0));
      assert.equal(G.claim(b, job.id), 0);
    }
  }
  assert.equal(new Set(G.BIOMES.map(x => x.frame)).size, G.BIOMES.length);
  const guests = G.partners([{ nickname: '小北', color: '#112233' }, { name: '<b>星星</b>', color: 'red' }, null]);
  assert.equal(guests.length, 2);
  assert.equal(guests[0].name, '小北');
  assert.equal(guests[0].color, '#112233');
  assert.doesNotMatch(guests[1].name, /[<>]/);
  assert.match(guests[1].color, /^#[a-f0-9]{6}$/i);
});

test('real construction prices, single-use rewards, diminishing returns and bounded idle income', () => {
  const b = G.fresh(), r = b.journey;
  const start = G.report(b);
  assert.equal(start.score, 18);
  assert.equal(start.goal, 128);
  assert.equal(G.price(b, G.tools.get('flowers')), 5);
  assert.equal(G.available(b, G.tools.get('candy')), false);
  assert.equal(G.radius(b), 16);
  const a = placed(b, 'flowers', -3, -2);
  assert.equal(a.gain, 4 + 5);
  assert.equal(a.cost, 5);
  assert.equal(r.shells, 139);
  assert.equal(G.claim(b, 'lulu'), 15);
  assert.equal(G.claim(b, 'lulu'), 0);
  assert.equal(G.report(b).score, 31);
  const old = r.shells;
  seconds(b, 34);
  assert.equal(r.shells, old);
  seconds(b, 1);
  assert.equal(r.shells, old + 4);
  const before = G.report(b);
  assert.equal(G.remove(b, G.land(b).items.length - 1), true);
  assert.equal(G.report(b).score, before.score - a.gain);
  assert.equal(r.shells, old + 4);
  r.shells = 0;
  assert.ok(G.build(b, { type: 'fairytale', x: 0, z: 0 }).error);
  seconds(b, 140);
  assert.ok(r.shells >= G.price(b, G.tools.get('fairytale')));
  const p = G.land(b);
  p.items = [];
  for (let j = 0; j < 14; j++) {
    const last = G.report(b).score;
    p.items.push({ type: 'flowers', x: j - 5, z: 0 });
    assert.equal(G.report(b).score - last, j < 4 ? 4 : j < 8 ? 2 : 1);
  }
  G.settle(b);
  assert.equal(G.radius(b), 22);
  seconds(b, 35000);
  assert.equal(r.shells, 999);
  assert.ok(G.report(b).income <= 12);
  for (const t of G.TOOLS) {
    finite(t);
    assert.ok(G.price(b, t) >= 0 && G.price(b, t) <= 26);
  }
  for (const score of [35, 65, 96, 135, 185]) {
    r.peak = score;
    assert.ok(G.radius(b) > 16 && G.radius(b) <= 49);
    assert.ok(G.TOOLS.filter(t => G.available(b, t)).every(t => t.unlock <= score));
  }
  assert.ok(G.available(b, G.tools.get('starTower')));
  finite(r);
});

test('all four schools use real spatial distance, single matching and a coastal check', () => {
  const b = G.fresh(), l = G.land(b), r = b.journey;
  const links = [
    ['windmill', 'flowers', 0, 0, 5],
    ['lighthouse', 'wood', 8.72, -1.43, 6],
    ['onsenHouse', 'sakura', 0, 0, 5],
    ['market', 'workshop', 0, 0, 5]
  ];
  for (const [i, [a, m, x, z, bonus]] of links.entries()) {
    const school = G.SCHOOLS[i].id;
    const anchor = { type: a, x, z, base: 1 }, mate = { type: m, x: x + 2.5, z };
    l.items = [anchor, mate, { ...mate, z: z + 1 }];
    r.cards = [];
    assert.equal(G.report(b).pairs.length, 1);
    assert.equal(G.report(b).synergy, bonus);
    const card = cardAt(school, 'link');
    r.cards = [card.id];
    assert.equal(G.report(b).synergy, bonus + card.value);
    l.items = [anchor, { ...mate, base: 1 }];
    assert.equal(G.report(b).synergy, 0);
    l.items = [anchor, { ...mate, x: x + 4.51 }];
    assert.equal(G.report(b).synergy, 0);
    l.items[1].x = x + 4.5;
    assert.equal(G.report(b).pairs.length, 1);
  }
  l.items = [{ type: 'lighthouse', x: 0, z: 0 }, { type: 'wood', x: .1, z: .1 }];
  assert.equal(G.report(b).pairs.length, 0);
  l.items = [{ type: 'lighthouse', x: 8.7, z: -1.4 },
    { type: 'wood', x: 8, z: 6.1, pts: [[8, 6.1], [8, .5]] }];
  assert.equal(G.report(b).pairs.length, 1, 'distance to the actual road segment');
  const old = G.report(b).synergy;
  b.meta.seals = 5;
  assert.ok(G.upgrade(b, 'bond'));
  assert.equal(G.report(b).synergy, old + 1);
  assert.equal(G.upgrade(b, 'bond'), false);
});

test('merchant offers are deterministic, saved, distinct, school-weighted and exhaust without rerolls', () => {
  assert.ok(G.MERCHANT_CARDS.length >= 24);
  assert.equal(G.pool(G.fresh()).length, 24);
  for (const s of G.SCHOOLS) {
    for (const kind of ['plot', 'plan', 'link', 'order', 'discount', 'income', 'master']) {
      const c = cardAt(s.id, kind);
      assert.ok(c?.desc);
      if (typeof c.value === 'string') assert.equal(G.tools.get(c.value).school, s.id);
    }
  }
  const b = G.fresh(1025), r = b.journey;
  same(r.offer, G.fresh(1025).journey.offer);
  assert.equal(new Set(r.offer.map(id => G.cards.get(id).school)).size, 3);
  const initial = [...r.offer];
  seconds(b, 200);
  same(r.offer, initial);
  same(G.parse(G.serialize(b)).journey.offer, initial);
  assert.equal(G.choose(b, 'not-offered'), false);
  assert.equal(G.choose(b, initial[0]), true);
  assert.equal(G.choose(b, initial[0]), false);
  assert.equal(r.offer.length, 0);
  seconds(b, 144);
  assert.equal(r.offer.length, 0);
  seconds(b, 1);
  assert.equal(r.offer.length, 3);
  assert.ok(G.choose(b, r.offer[0]));
  for (let i = 0; i < 5; i++) G.land(b).items.push({ type: 'fairytale', x: i, z: 0 });
  assert.ok(G.settle(b));
  assert.equal(r.offer.length, 3);
  const highest = r.threshold;
  assert.ok(G.choose(b, r.offer[0]));
  G.settle(b);
  assert.equal(r.threshold, highest);
  b.meta.seals = 5;
  assert.ok(G.upgrade(b, 'guild'));
  assert.ok(G.pool(b).some(c => c.kind === 'master'));
  while (G.pool(b).length >= 3) {
    if (!r.offer.length) assert.ok(G.dock(b));
    assert.equal(new Set(r.offer).size, 3);
    assert.ok(r.offer.every(k => !r.cards.includes(k)));
    assert.ok(G.choose(b, r.offer[0]));
  }
  assert.equal(G.dock(b), false);
  assert.equal(r.offer.length, 0);
  assert.equal(new Set(r.cards).size, r.cards.length);
  // Compare the same seeds with and without a concentrated port build.
  let before = 0, after = 0;
  for (let n = 1; n <= 200; n++) {
    const sample = G.fresh(n * 47101), run = sample.journey;
    const isPort = () => G.cards.get(run.offer[0]).school === 'port';
    before += Number(isPort());
    run.offer = []; run.visits = 0;
    for (let j = 0; j < 3; j++) G.land(sample).items.push({ type: 'lighthouse', x: j, z: -3 });
    G.dock(sample); after += Number(isPort());
  }
  assert.ok(after > before + 24, 'a school focus should affect the draw distribution');
});

test('all card effects reach their corresponding economy, collection or resident rule', () => {
  for (const s of G.SCHOOLS) {
    const b = G.fresh(), r = b.journey;
    const [plot, plan, order, discount, income, master] = ['plot', 'plan', 'order', 'discount', 'income', 'master']
      .map(k => cardAt(s.id, k));
    const lens = G.SYNERGIES.find(x => x.school === s.id);
    const tool = G.tools.get(plot.value);
    assert.equal(G.available(b, tool), false);
    r.offer = [plot.id, order.id, plan.id];
    assert.ok(G.choose(b, plot.id));
    assert.ok(G.available(b, tool));
    r.offer = [plan.id, order.id, discount.id];
    assert.ok(G.choose(b, plan.id));
    assert.ok(b.meta.plans.includes(plan.value));
    assert.ok(G.available(b, G.tools.get(plan.value)));
    const cost = G.price(b, tool);
    r.cards.push(discount.id);
    assert.equal(G.price(b, tool), cost - 2);
    r.cards.push(order.id);
    const task = G.tasks(b).find(x => x.id === order.id);
    assert.equal(task.reward, 18);
    assert.equal(task.tool, order.value);
    const x = s.id === 'port' ? 8.7 : 0;
    G.land(b).items = [{ type: lens.a[0], x, z: -1 }, { type: lens.b[0], x: x + 2, z: -1 }];
    const old = G.report(b);
    r.cards.push(income.id, master.id);
    assert.equal(G.report(b).income, old.income + 2);
    assert.equal(G.report(b).master, 8);
  }
});

test('timed festivals, monsoon, volcanic reefs, harmony and housing limits have enforceable consequences', () => {
  const b = G.fresh();
  const all = Object.fromEntries(G.TIDE_MUTATORS.map(m => [m.id, 2]));
  b.journey = G.makeRun(b.meta, 123, 10, all);
  const r = b.journey;
  const lava = G.land(b).items.findIndex(o => o.type === 'basalt');
  assert.equal(G.land(b).items.filter(o => o.type === 'basalt').length, 6);
  assert.match(G.check(b, { type: 'boat', x: 0, z: 13 }), /涨潮/);
  seconds(b, 26);
  assert.equal(G.highTide(r), 0);
  assert.equal(G.check(b, { type: 'boat', x: 0, z: 13 }), '');
  const rock = G.land(b).items[lava];
  assert.match(G.check(b, { type: 'flowers', x: rock.x, z: rock.z }), /火山礁/);
  const stock = r.shells;
  assert.ok(G.remove(b, lava));
  assert.equal(r.shells, stock - 5);
  assert.ok(G.festival(b));
  assert.equal(G.festival(b), false);
  seconds(b, 91);
  assert.equal(r.festival.won, false);
  assert.ok(G.festival(b), 'an expired festival can be retried');
  assert.equal(G.price(b, G.tools.get('market')), Math.ceil(12 * 1.24));
  for (let i = 0; i < 4; i++) G.land(b).items.push({ type: 'market', x: i, z: 2 });
  assert.match(G.check(b, { type: 'market', x: -9, z: 0 }), /预算/);
  for (let i = 0; i < 300; i++) G.land(b).items.push({ type: 'pine', x: i / 100, z: -3 });
  assert.ok(G.report(b).score >= G.report(b).goal);
  assert.equal(G.report(b).ready, false);
  assert.equal(G.ascend(b, 10, all), 0);
});

// A simulated, reproducible player route. No injected money, prosperity, completed quests or unlocks.
function settledRoute(level) {
  const b=G.fresh(1300+level);
  b.journey=G.makeRun(b.meta,1300+level,level,Object.fromEntries(G.TIDE_MUTATORS.map(m=>[m.id,2])));
  const r=b.journey;
  G.dock(b);
  let actions=0,seconds=0;
  function advance(n) {
    for(let i=0;i<n;i++){G.tick(b,1);seconds++}
  }
  function gift() {
    if(!r.offer.length)return;
    const best=['discount','link','master','income','order','plot','plan'].flatMap(kind=>r.offer.filter(k=>G.cards.get(k).kind===kind))[0];
    assert.ok(G.choose(b,best));
  }
  gift();
  advance(G.highTide(r));
  if(r.mutators.festival)assert.ok(G.festival(b));
  function place(area,type,cx,cz) {
    r.area=area;
    const tool=G.tools.get(type);
    for(let i=0;i<600;i++) {
      const angle=i*2.4,radius=Math.sqrt(i)*.29;
      const x=G.round(cx+Math.cos(angle)*radius),z=G.round(cz+Math.sin(angle)*radius);
      const o={type,x,z,scale:1,rot:0};
      if(tool.category==='road'){o.pts=[[x,z],[x,G.round(z+2)]];o.width=.9}
      if(G.check(b,o))continue;
      const out=G.build(b,o);
      assert.ok(!out.error);
      actions++;advance(2);gift();
      for(const task of G.tasks(b))if(!task.claimed&&task.have>=task.count)G.claim(b,task.id);
      return true;
    }
    return false;
  }
  const stops=[
    ['bay','flowers',-3,-2],['bay','wood',9,1],['bay','market',-7,3],
    ['bay','pine',.4,-3],['bay','pine',2,-5],['bay','pine',4,4],['bay','fairytale',-7,1],
    ['onsen','sakura',-3,.2],['onsen','sakura',5.3,.5],['onsen','spring',-6,-1],
    ['reef','buoy',3,-1],['reef','buoy',1,1],['reef','coralWalk',8,3.6],['reef','flowers',-5,-4],
    ['bay','workshop',-6,3],['reef','buoy',9,4],['reef','spring',-8,-3]
  ];
  for(const args of stops){
    if(G.report(b).ready)break;
    if(!place(...args)&&G.highTide(r)) {advance(G.highTide(r));place(...args)}
  }
  const extra=['flowers','sakura','pine','market','workshop','windmill','spring','glasshouse','oak','lantern','maple','bench','lamp','torii','hedge','coral','lighthouse','buoy','coralWalk'];
  for(let i=0;!G.report(b).ready&&i<110;i++) {
    const area=G.BIOMES[i%3].id;
    const type=extra[i%extra.length];
    const ok=place(area,type,Math.sin(i*2.7)*6,Math.cos(i*2.7)*5);
    if(!ok)advance(10);
  }
  const q=G.report(b);
  return {b,actions,seconds,level,score:q.score,goal:q.goal,pairs:q.pairs.length,orders:r.done.length,bank:r.shells,ready:q.ready};
}

test('all eleven tides can sail under their full available challenge budget without creative funds', t => {
  let previous = 0;
  for (let level = 0; level <= 10; level++) {
    const { b, score, goal, ready, pairs, orders, bank, actions } = settledRoute(level);
    const r = b.journey;
    const used = Object.values(r.mutators).reduce((a, v) => a + v, 0);
    assert.equal(used, level);
    assert.equal(goal, 128 + 18 * level);
    assert.ok(ready && score >= goal, 'Tide ' + level);
    assert.ok(bank >= 0 && bank <= 999);
    assert.ok(actions > 0 && actions <= 65);
    assert.ok(orders >= 5);
    if (r.mutators.festival) assert.equal(r.festival.won, true);
    const multiplier = G.multiplier(level, r.mutators);
    assert.ok(multiplier > previous);
    assert.equal(multiplier, G.round(1 + level * .30));
    previous = multiplier;
    if (level) assert.ok(multiplier > G.multiplier(level, {}));
    const reward = G.seals(r);
    const revived = G.parse(G.serialize(b));
    assert.ok(G.report(revived).ready);
    assert.equal(G.ascend(revived, 20, r.mutators), reward);
    assert.equal(revived.meta.seals, reward);
    assert.equal(revived.journey.tide, Math.min(10, level + 1));
    assert.equal(G.report(revived).score, 18);
    assert.equal(G.ascend(revived, 10, {}), 0);
    finite(revived);
    t.diagnostic('Tide ' + level + ' · ' + actions + ' placements · ' + pairs + ' pairs · ' +
      score + '/' + goal + ' prosperity · ' + bank + ' shells · +' + reward + ' seals');
  }
});

test('permanent drawings, climate, tools, starter plot, seals and postcards survive sailing', () => {
  const { b } = settledRoute(0);
  const plan = cardAt('bloom', 'plan');
  if (!b.meta.plans.includes(plan.value)) {
    b.journey.offer = [plan.id, 'tour', 'seed'];
    assert.ok(G.choose(b, plan.id));
  }
  const album = ['data:image/jpeg;base64,AA=='];
  b.meta.album = album;
  b.meta.seals = 30;
  for (const id of ['store', 'path', 'plot', 'climate', 'paint']) assert.ok(G.upgrade(b, id));
  const remaining = b.meta.seals;
  const earned = G.ascend(b, 1, { monsoon: 1, budget: 2 });
  assert.equal(earned, 4, 'the old island pays, not the newly selected modifiers');
  assert.equal(b.meta.seals, remaining + earned);
  assert.equal(b.journey.mutators.monsoon, 1);
  assert.equal(b.journey.mutators.budget, 0);
  assert.equal(b.journey.shells, 180);
  assert.equal(G.radius(b), 22);
  assert.ok(G.land(b).extra);
  assert.ok(G.available(b, G.tools.get('cliff')));
  assert.ok(G.available(b, G.tools.get(plan.value)));
  assert.ok(!G.pool(b).some(c => c.id === plan.id));
  assert.ok(G.has(b, 'paint') && G.has(b, 'climate'));
  assert.equal(b.journey.cards.length, 0);
  assert.equal(b.journey.done.length, 0);
  assert.equal(b.journey.offer.length, 3);
  same(G.parse(G.serialize(b)).meta.album, album);
});

test('creative island is a separate sandbox and saves preserve all three shorelines', () => {
  const b = G.fresh();
  placed(b, 'grass', 11.7, 2.9, { r: 2.5 });
  const h = G.height(G.land(b), 11.7, 2.9);
  assert.ok(h >= 1);
  const snapshot = plain(b.journey);
  G.creative(b);
  const studio = G.active(b);
  for (const t of G.TOOLS) {
    assert.ok(G.available(b, t));
    assert.equal(G.price(b, t), 0);
  }
  placed(b, 'hill', 14, 3, { r: 2 });
  placed(b, 'flowers', -3, -2);
  assert.equal(G.claim(b, 'lulu'), 0);
  assert.ok(!G.choose(b, studio.offer[0]));
  assert.equal(G.ascend(b, 1, {}), 0);
  assert.ok(Math.abs(G.height(G.land(b), 14, 3) - 2.78) < 1e-8);
  studio.area = 'reef';
  seconds(b, 400);
  assert.equal(studio.shells, snapshot.shells);
  const recovered = G.parse(G.serialize(b));
  assert.equal(recovered.creative, true);
  assert.equal(G.land(recovered).id, 'reef');
  G.creative(recovered);
  assert.equal(G.land(recovered).id, 'bay');
  assert.equal(G.height(G.land(recovered), 11.7, 2.9), h);
  same(b.journey, snapshot);
  assert.equal(G.serialize(recovered), G.serialize({ ...b, creative: false }));
  assert.ok(G.serialize(b).length < 360000);
});

function oldIsland() {
  return {
    h: Array(84 * 84).fill(.74), b: Array(84 * 84).fill(1), weather: 'sakura',
    houses: [{ x: -2, z: 1, style: 'jiangnan', w: 6, d: 5, rot: .5, wallH: 5.2, colorIdx: 2, userLift: 1.2 }],
    roads: [{ type: 'wood', width: 1.2, points: [{ x: 0, z: 0 }, { x: 1, z: 2 }] }],
    decors: [{ type: 'oak', x: 1, z: -2 }], animals: [{ type: 'cat', x: -1, z: 3 }],
    residents: [{ id: 'sakura' }], unlockedResidents: { haiyan: true }
  };
}
test('v2 terrain, residents, roads, pet, story count, color and lift migrate without touching the source', () => {
  const old = oldIsland(), before = JSON.stringify(old);
  const b = G.parse(old), l = G.land(b);
  assert.equal(JSON.stringify(old), before);
  assert.equal(G.height(l, 3.5, -2), .74);
  same(l.legacy.b, old.b);
  assert.equal(l.sky, 'petal');
  assert.equal(l.items[0].type, 'jiangnan');
  assert.equal(l.items[0].stories, 2);
  assert.equal(l.items[0].color, 2);
  assert.equal(l.items[0].lift, 1.2);
  same(l.items[1].pts, [[0, 0], [1, 2]]);
  same(l.items.map(v => v.type), ['jiangnan', 'wood', 'oak', 'cat']);
  same(b.journey.migrated, ['sakura', 'haiyan']);
  placed(b, 'flowers', 5, 4);
  const cycle = G.parse(G.serialize(b));
  assert.equal(G.report(cycle).score, 22);
  assert.equal(G.serialize(cycle), G.serialize(b));
  assert.equal(G.parse('{'), null);
  assert.equal(G.parse({ h: [1, 2] }), null);
  assert.equal(G.parse({ v: 3, game: 'breeze', journey: {} }), null);
  assert.equal(G.parse({ ...old, h: [...old.h.slice(1), Infinity] }), null);
});

test('invalid inputs never create non-finite currency, coordinates, ranks or progress', () => {
  const b = G.fresh();
  for (const n of [NaN, -Infinity, Infinity, null, 'bad', 1e308]) {
    G.tick(b, n);
    assert.ok(G.check(b, { type: 'grass', x: 0, z: 0, r: n }));
    assert.ok(G.check(b, { type: 'wood', x: 0, z: 0, width: n, pts: [[0, 0], [1, 1]] }));
    assert.ok(Number.isFinite(G.multiplier(n, { volcano: n })));
  }
  const corrupted = JSON.parse(G.serialize(b));
  Object.assign(corrupted.journey, { shells: NaN, tide: Infinity, elapsed: -1, cards: ['ghost', 'tea', 'tea'] });
  corrupted.journey.lands.bay.items.push(['market', Infinity, Infinity]);
  corrupted.journey.lands.bay.strokes.push({ type: 'hill', r: NaN, x: Infinity });
  corrupted.meta.album = ['not-an-image', 'data:text/html;base64,AA=='];
  const fixed = G.parse(corrupted);
  finite(fixed); finite(G.report(fixed));
  assert.equal(fixed.meta.album.length, 0);
  assert.equal(fixed.journey.cards.length, 1);
  assert.equal(G.parse(' '.repeat(2000001)), null);
});

function hostHarness(embedded, stored = {}) {
  const events = [], lifecycle = [], listeners = {}, writes = [], notices = [];
  const channel = 'black-shores.pier.v1';
  const storage = new Map(Object.entries(stored));
  let book, guests;
  const listen = (name, fn) => { listeners[name] = fn; };
  const parent = { postMessage: msg => events.push(plain(msg)) };
  const env = {
    addEventListener: listen,
    document: { addEventListener: listen, hidden: false },
    get localStorage() {
      assert.ok(!embedded, 'embedded games must not touch host storage');
      return {
        getItem(k) { return storage.get(k) ?? null; },
        setItem(k, data) { writes.push(k); storage.set(k, data); }
      };
    }
  };
  env.parent = embedded ? parent : env;
  const bridge = PierLink(env, {
    init(b, m) { book = b; lifecycle.push('init'); guests = G.partners(m.residents); },
    guests(g) { guests = G.partners(g); },
    snapshot: () => G.serialize(book),
    suspend(paused) { lifecycle.push(paused ? 'pause' : 'resume'); },
    notice(msg) { notices.push(msg); },
    fail(e) { throw e; },
    destroy() { lifecycle.push('destroy'); }
  });
  bridge.connect();
  return {
    env, bridge, events, storage, writes, lifecycle, notices,
    get book() { return book; }, get guests() { return guests; },
    post(kind, payload = {}, source = parent) {
      listeners.message({ source, data: { channel, kind, ...payload } });
    },
    hide(flag) { env.document.hidden = flag; listeners.visibilitychange(); },
    pagehide(persisted) { listeners.pagehide({ persisted }); }
  };
}

test('black-shores.pier.v1 accepts only its parent, restores one init and flushes a failed save before left', () => {
  const h = hostHarness(true);
  same(h.events.map(e => e.kind), ['hello']);
  h.post('init', {}, {});
  h.post('init', { channel: 'different' });
  h.post('init', { game: 'other' });
  assert.equal(h.book, undefined);
  const save = G.fresh(18);
  save.journey.shells = 78;
  h.post('init', { data: G.serialize(save), residents: [{ name: '团团', color: '#77bb88' }] });
  h.post('init', { data: null });
  same(h.lifecycle, ['init']);
  assert.equal(h.events.at(-1).kind, 'ready');
  assert.equal(h.book.journey.shells, 78);
  assert.equal(h.guests[0].name, '团团');
  h.post('residents', { residents: [{ nickname: '客人' }] });
  assert.equal(h.guests[0].name, '客人');
  placed(h.book, 'flowers', -3, -2);
  assert.ok(h.bridge.commit());
  assert.equal(h.events.at(-1).kind, 'save');
  assert.equal(typeof h.events.at(-1).data, 'string');
  assert.equal(G.parse(h.events.at(-1).data).journey.shells, 73);
  const count = h.events.length;
  assert.ok(h.bridge.commit());
  assert.equal(h.events.length, count, 'no unchanged periodic saves');
  h.bridge.progress('build');
  assert.equal(h.events.at(-1).action, 'build');
  h.post('pause'); h.post('pause');
  h.bridge.progress('ignored');
  assert.equal(h.bridge.paused, true);
  h.hide(true);
  h.post('resume');
  assert.ok(h.bridge.paused, 'a hidden document stays suspended');
  h.hide(false);
  assert.equal(h.bridge.paused, false);
  h.post('pause'); h.hide(true); h.hide(false);
  assert.ok(h.bridge.paused, 'host pause survives tab visibility');
  h.post('resume');
  h.bridge.back();
  assert.equal(h.events.at(-1).kind, 'back');
  h.post('pause'); h.post('saved', { ok: false });
  assert.equal(h.notices.length, 1);
  h.post('leave'); h.post('leave'); h.post('resume');
  same(h.events.slice(-2).map(e => e.kind), ['save', 'left']);
  same(h.lifecycle, ['init', 'pause', 'resume', 'pause', 'resume', 'pause', 'destroy']);
  assert.ok(h.events.every(e => e.game === 'breeze' && e.channel === 'black-shores.pier.v1'));
  assert.ok(!h.events.some(e => e.action === 'ignored'));
  assert.equal(h.writes.length, 0);
});

test('standalone storage migrates once, survives hiding and protects malformed source data', () => {
  const previous = 'cozy_island_save_v2', current = 'black-shores.pier.breeze.1';
  const legacy = JSON.stringify(oldIsland());
  const h = hostHarness(false, { [previous]: legacy });
  same(h.writes, [current]);
  assert.equal(h.storage.get(previous), legacy);
  assert.equal(G.land(h.book).items[0].type, 'jiangnan');
  h.book.journey.shells = 173;
  h.hide(true); h.hide(false);
  assert.equal(G.parse(h.storage.get(current)).journey.shells, 173);
  const reloaded = hostHarness(false, Object.fromEntries(h.storage));
  assert.equal(reloaded.book.journey.shells, 173);
  assert.equal(reloaded.events.length, 0);
  reloaded.pagehide(false);
  same(reloaded.lifecycle, ['init', 'pause', 'destroy']);
  const malformed = hostHarness(false, { [current]: 'bad' });
  assert.equal(malformed.bridge.commit(true), false);
  assert.equal(malformed.storage.get(current), 'bad');
  assert.ok(malformed.bridge.replace());
  assert.ok(G.parse(malformed.storage.get(current)));
});
