import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const file = new URL('../assets/atlas/pier/spaceport.html', import.meta.url);
// HTML parsing normalises CRLF before the browser applies inline-script hashes.
const html = readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/gi), m => m[1]);
function loadModel() {
  const context = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
  return new vm.Script(scripts.slice(0, 2).join('\n') + '\n;({game:Spaceport, bridge:PierLink})')
    .runInContext(context, { timeout: 2000 });
}
const { game: G, bridge } = loadModel();
const plain = value => JSON.parse(JSON.stringify(value));
const byId = (items, id) => items.find(item => item.id === id);
const world = id => byId(G.STAR_SYSTEMS, id);
const seconds = (s, n) => { for (let i = 0; i < n; i++) G.step(s, 1); };
function resolve(s, school) {
  let count = 0;
  while (s.drafts.length) {
    const { options } = s.drafts[0];
    assert.equal(new Set(options).size, 3);
    const id = options.find(key => byId(G.RELICS, key).school === school) ?? options[0];
    assert.ok(G.choose(s, id));
    count++;
  }
  return count;
}
function finite(value, key = 'root') {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value) && !Object.is(value, -0), `${key} = ${value}`);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) finite(v, key + '.' + k);
  }
}
function fullStock(s) {
  Object.assign(s.stock, G.CAPS);
  s.road = s.pad = s.wear = s.service = 0;
}
function readyFlight(s) {
  fullStock(s);
  const event = G.launch(s);
  assert.ok(event, 'flight was accepted');
  return event;
}

test('offline document pins every executable script, with no external asset or network path', () => {
  assert.doesNotMatch(html, /(?:https?|wss?|ftp):\/\/|(?:src|href)\s*=\s*["']\s*\/\/|@import\b|<script\b[^>]*\bsrc\s*=|<link\b[^>]*stylesheet/i);
  assert.doesNotMatch(html, /<(?:img|audio|source|video|object|embed|iframe)\b|\bon(?:click|load|error|pointerdown)\s*=|javascript\s*:/i);
  assert.doesNotMatch(html.match(/<style>([\s\S]+?)<\/style>/)[1], /\burl\s*\(|@font-face/i);
  assert.doesNotMatch(scripts.join('\n'), /\beval\s*\(|\bFunction\s*\(|\b(?:fetch|import)\s*\(|\b(?:XMLHttpRequest|WebSocket|EventSource)\b|sendBeacon\s*\(/);
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
  assert.ok(csp && html.indexOf(csp) < html.indexOf('<script>'));
  for (const directive of ['default-src', 'connect-src', 'img-src', 'object-src', 'base-uri', 'form-action']) {
    assert.ok(csp.includes(directive + " 'none'"), directive);
  }
  assert.doesNotMatch(csp, /unsafe-eval/);
  const hashes = scripts.map((source, i) => {
    new vm.Script(source, { filename: 'spaceport-' + i + '.js' });
    return "'sha256-" + createHash('sha256').update(source).digest('base64') + "'";
  });
  assert.equal(scripts.length, html.match(/<script\b/gi).length);
  assert.ok(scripts.length >= 2);
  assert.deepEqual(csp.match(/script-src\s+([^;]+)/)[1].split(/\s+/), hashes);
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
  assert.match(html, /AudioContext/);
});

test('all expansion routes, old sites and catalogue dependencies are connected', () => {
  for (const list of [G.EXPANSIONS, G.STAR_SYSTEMS, G.FACILITIES, G.RELICS, G.PROTOCOLS,
    G.ASCENSION_MUTATORS, G.META_NODES, G.TECHS, G.CONTRACTS]) {
    assert.ok(list.length);
    assert.equal(new Set(list.map(x => x.id)).size, list.length);
    assert.ok(list.every(x => x.name && x.id));
  }
  const ids = G.EXPANSIONS.flatMap(x => x.worlds);
  assert.deepEqual([...ids].sort(), [...G.STAR_SYSTEMS.map(w => w.id)].sort());
  assert.equal(G.STAR_SYSTEMS.reduce((n, w) => n + w.sites.length, 0), 40);
  assert.equal(G.ASCENSION_MUTATORS.length, 10);
  assert.equal(G.MEGASTRUCTURE.length, 4);
  assert.ok(G.MEGASTRUCTURE.every((x, i, list) => !i ||
    ['ore', 'cost', 'anti', 'receipts'].every(k => x[k] > list[i - 1][k])));
  assert.deepEqual([...G.FACILITIES.filter(f => f.world === 'europa').map(f => f.id)], ['chill', 'drill', 'dome']);
  assert.deepEqual([...G.FACILITIES.filter(f => f.world === 'proxima').map(f => f.id)], ['relay', 'ring']);
  for (const w of G.STAR_SYSTEMS) {
    const visited = new Set();
    for (let parent = w; parent; parent = world(parent.parent)) {
      assert.ok(!visited.has(parent.id), 'acyclic route ' + w.id);
      visited.add(parent.id);
    }
    assert.ok(visited.has('earth'));
    assert.ok(w.sites.every(x => x.length === 4));
    assert.ok(w.chain.length >= 2 && w.chain.every(q => q.goal > 0 && q.detail));
    if (w.parent) {
      const from = world(w.parent);
      assert.ok(w.value > from.value && w.value / from.value <= 1.35, 'bounded yield ' + w.id);
      assert.ok(w.mass > from.mass && w.mass / from.mass <= 1.12, 'bounded demand ' + w.id);
      assert.ok(w.cost > from.cost && (!from.cost || w.cost / from.cost <= 2), 'bounded cost ' + w.id);
    }
  }
  for (const r of G.RELICS) {
    assert.ok(byId(G.SCHOOLS, r.school));
    assert.ok(!r.gate || byId(G.META_NODES, r.gate));
  }
  for (const n of G.META_NODES) assert.ok(!n.requires || n.requires === 'signal' || byId(G.META_NODES, n.requires));
});

test('50 purchased upgrades on every base facility have smooth prices, bounded rates and decreasing marginal returns', t => {
  const s = G.fresh(123);
  s.credits = 1e8;
  const initial = G.conditions(s);
  let last = initial;
  const base = G.FACILITIES.filter(f => !f.world);
  for (let level = 1; level <= 50; level++) {
    for (const f of base) {
      const cost = G.price(s, f.id);
      const balance = s.credits;
      assert.equal(cost, G.upgradeCost(f.id, level));
      assert.ok(G.upgrade(s, f.id));
      assert.equal(balance - s.credits, cost);
      const ratio = G.price(s, f.id) / cost;
      assert.ok(ratio > 1 && ratio < 1.17, f.id + ' level ' + level + ' price ' + ratio);
    }
    const c = G.conditions(s);
    finite(c);
    assert.ok(c.payout >= last.payout && c.payout / last.payout < 1.16);
    for (const key of G.RATE_KEYS) {
      assert.ok(c.rates[key] > last.rates[key]);
      assert.ok(c.rates[key] < initial.rates[key] * 3.8);
    }
    assert.ok(c.pad < last.pad && c.road < last.road && c.wear < last.wear);
    assert.ok(c.reuseRate > last.reuseRate && c.reuseRate <= .95);
    assert.ok(c.ore >= last.ore);
    if (level >= 2) assert.ok(G.benefit(level + 1) - G.benefit(level) < G.benefit(level) - G.benefit(level - 1));
    last = c;
  }
  const old = Math.round(540 * 1.234 ** 49);
  const modern = G.upgradeCost('dish', 50);
  assert.ok(modern < 20 * G.upgradeCost('dish', 1));
  assert.ok(last.payout < initial.payout * 3);
  t.diagnostic('Lv.50 single upgrade, prototype pad_value ' + old + ', new dish ' + modern);
  s.levels.dish = G.LIMIT;
  assert.equal(G.upgrade(s, 'dish'), false);
  for (const value of [NaN, Infinity, -Infinity, -0, -7, 1e100]) {
    finite([G.number(value), G.int(value), G.priceFactor(value), G.heatMultiplier(value)]);
  }
  for (const w of G.STAR_SYSTEMS) for (const p of G.PROTOCOLS) {
    const scenario = { ...s, active: w.id, mode: p.id };
    const c = G.conditions(scenario);
    finite(c); finite(G.readiness(scenario, c));
    for (const [k, n] of Object.entries(c.demand)) assert.ok(n <= G.CAPS[k] && n > 0);
  }
});

test('the actual bottleneck, window streak, service and commercial contract drive the economy', () => {
  const s = G.fresh(9);
  assert.equal(G.readiness(s).ok, true);
  assert.ok(G.accept(s, 'launch'));
  assert.equal(G.accept(s, 'launch'), false);
  assert.equal(G.accept(s, 'mine'), false);
  const first = G.launch(s);
  assert.equal(first.paid, 425);
  const oldStock = plain(s.stock);
  assert.equal(G.launch(s), null);
  assert.deepEqual(plain(s.stock), oldStock);
  assert.equal(G.readiness(s).key, 'road');
  const open = G.timing(s);
  assert.ok(open.streak === 1 && open.mult > 1.18);
  seconds(s, 22);
  assert.equal(G.timing(s).open, false);
  assert.ok(G.launch(s));
  assert.equal(s.combo, 0);
  resolve(s);
  assert.equal(s.jobs[0].progress, 2);
  const quoted = s.jobs[0].amount;
  fullStock(s);
  const before = s.credits;
  const r = G.launch(s);
  assert.equal(s.credits - before, r.paid + quoted);
  assert.equal(s.jobs.length, 0);
  assert.equal(s.contracts, 2);
  s.wear = 100; s.credits = 0;
  assert.equal(G.readiness(s).key, 'repair');
  assert.equal(G.repair(s, true), false);
  assert.ok(G.repair(s));
  seconds(s, G.serviceQuote(s).seconds);
  assert.equal(s.wear, 0);
  assert.equal(s.road, 3, 'the repair relic shortens service but does not skip transfer');
  seconds(s, 3);
  assert.ok(G.readiness(s).ok);
  seconds(s, 3);
  assert.equal(G.refine(s, 'convert'), false, 'a full tank cannot waste a batch');
  const ore = s.stock.ore;
  assert.ok(G.refine(s, 'sell'));
  assert.equal(s.stock.ore, ore - 12);
  assert.ok(s.credits > 0);
  assert.ok(G.accept(s, 'heavy'));
  s.active = 'moon'; s.mode = 'relay'; readyFlight(s);
  assert.equal(s.jobs[0].progress, 1, 'a relay can deliver an outstanding off-world order');
});

test('seeded drafts never repeat a choice, freeze simulation and persist queued rewards exactly once', () => {
  const s = G.fresh(38);
  assert.equal(G.eligible(s).length, 24);
  assert.equal(G.RELICS.length, 32);
  for (let i = 0; i < 400; i++) {
    const hand = G.draw(s);
    assert.equal(new Set(hand).size, 3);
    assert.ok(hand.every(id => !byId(G.RELICS, id).gate));
  }
  s.flights = s.meta.lifetime = 4;
  s.stations.earth.chain = 2; s.mode = 'heavy';
  readyFlight(s);
  assert.equal(s.drafts.length, 2, 'chain and milestone on the same flight');
  const raw = G.encode(s), copy = G.decode(raw);
  assert.deepEqual(plain(copy.drafts), plain(s.drafts));
  seconds(copy, 90);
  assert.equal(raw, G.encode(copy));
  assert.equal(G.choose(copy, 'unknown'), false);
  assert.equal(G.launch(copy), null);
  assert.equal(resolve(copy), 2);
  assert.equal(Object.values(copy.relics).reduce((a, b) => a + b), 2);
  assert.equal(G.choose(copy, 'claw'), false);
  const maxed = G.fresh(81);
  for (const relic of G.eligible(maxed)) maxed.relics[relic.id] = 3;
  const choices = G.draw(maxed);
  assert.equal(new Set(choices).size, 3);
  maxed.drafts.push({ why: 'test', options: choices });
  G.choose(maxed, choices[0]);
  assert.equal(maxed.science, 6);
  assert.ok(Object.values(maxed.relics).every(v => v === 3));
});

test('each relic has a distinct observable effect and all four schools activate stacking synergies', () => {
  const probe = relics => {
    const s = G.fresh(12);
    s.relics = relics;
    s.levels.chill = s.levels.ring = s.levels.relay = 1;
    s.stock.ore = 40; s.catchMeter = .85; s.combo = 2; s.lastWindow = 0; s.flights = 2;
    s.stations.moon.ports = s.stations.mars.ports = 1;
    const row = [G.serviceQuote(s), G.refineQuote(s), G.slots(s), G.chart(s, 'europa').cost, G.reward(s, 1)];
    for (const mode of G.PROTOCOLS) {
      s.mode = mode.id; s.active = 'proxima';
      const c = G.conditions(s);
      row.push([c.payout, c.demand, c.rates, c.reuseRate, c.pad, c.road, c.wear, c.ore, c.lag, c.refund, c.science, c.ice, c.window]);
    }
    finite(row);
    return JSON.stringify(row);
  };
  const baseline = probe({}), effects = new Set();
  for (const relic of G.RELICS) {
    const signature = probe({ [relic.id]: 1 });
    assert.notEqual(signature, baseline, relic.id + ' is wired into simulation');
    assert.ok(!effects.has(signature), relic.id + ' must have a distinct effect');
    effects.add(signature);
  }
  for (const [id, key, master] of [['heavy', 'catch', 'heavy'], ['micro', 'cycle', 'extra'],
    ['mine', 'oreBonus', 'refine'], ['relay', 'contract', 'supply']]) {
    const s = G.fresh(23);
    const items = G.RELICS.filter(r => r.school === id);
    for (let i = 0; i < 4; i++) {
      s.relics[items[i].id] = 1;
      const m = G.mods(s);
      const sum = prop => items.slice(0, i + 1).reduce((n, r) => n + (r.effects[prop] || 0), 0);
      assert.equal(m.schools[id], i + 1);
      assert.equal((m[key] || 0) > sum(key), i >= 1);
      assert.equal((m[master] || 0) > sum(master), i === 3);
    }
  }
});

test('Heat 0–10 changes the next run only, increases settlement and retains permanent research', () => {
  const s = G.fresh(407);
  assert.equal(G.ascend(s), null);
  s.flights = s.meta.lifetime = 24;
  s.stations.mars.ports = 1;
  s.stations.mars.flights = 4;
  s.meta.cores = 8; s.meta.dust = 12;
  s.relics.tiles = 2; s.tech.radar = 3; s.sound = false; s.juice = false;
  const quote = G.settlement(s);
  assert.equal(quote.ready, true);
  assert.equal(G.toggleHeat(s, 'missing'), false);
  for (const [i, m] of G.ASCENSION_MUTATORS.entries()) {
    assert.ok(G.toggleHeat(s, m.id));
    assert.equal(s.nextHeat.length, i + 1);
    assert.equal(G.settlement(s).cores, quote.cores, 'cannot inflate this run with next-run Heat');
    assert.deepEqual([...s.heat], []);
    const run = { ...s, heat: s.nextHeat.slice() };
    const previous = { ...s, heat: s.nextHeat.slice(0, -1) };
    assert.ok(G.settlement(run).cores > G.settlement(previous).cores);
  }
  const next = G.ascend(s);
  assert.equal(next.heat.length, 10);
  assert.equal(next.meta.epoch, 2);
  assert.equal(next.meta.cores, s.meta.cores + quote.cores);
  assert.equal(next.meta.dust, s.meta.dust + quote.dust);
  assert.equal(next.meta.lifetime, 24);
  assert.equal(next.flights, 0);
  assert.equal(next.tech.radar, 0);
  assert.deepEqual(plain(next.relics), {});
  assert.equal(next.sound, false); assert.equal(next.juice, false);
  assert.equal(G.heatMultiplier(10), 3.6);
  assert.equal(G.invest(next, 'rare'), false);
  assert.equal(G.invest(next, 'beacon'), false);
  assert.ok(G.invest(next, 'vault')); assert.equal(G.eligible(next).length, 28);
  assert.ok(G.invest(next, 'rare')); assert.equal(G.eligible(next).length, 32);
  assert.ok(G.invest(next, 'dispatch')); assert.ok(G.autoAllowed(next));
  assert.ok(G.invest(next, 'slots')); assert.equal(G.slots(next), 2);
  next.flights = 24; next.meta.lifetime += 24;
  next.stations.mars.ports = 1; next.stations.mars.flights = 4;
  next.nextHeat = [];
  const before = G.settlement(next);
  const third = G.ascend(next);
  assert.equal(third.meta.bestHeat, 10);
  assert.equal(third.meta.cores, next.meta.cores + before.cores);
  assert.equal(third.meta.dust, next.meta.dust + before.dust);
  assert.equal(third.heat.length, 0);
  assert.deepEqual(plain(third.meta.nodes), plain(next.meta.nodes));
  assert.equal(G.ascend(third), null);
  assert.doesNotThrow(() => G.decode(G.encode(third)));
});

test('each of the ten mutators changes a measured flight constraint', () => {
  const s = G.fresh(364);
  const heat = id => ({ ...s, heat: [id] });
  assert.ok(G.timing(heat('storm')).duration < G.timing(s).duration);
  s.clock = 30;
  assert.ok(G.conditions(heat('storm')).payout < G.conditions(s).payout);
  assert.equal(G.readiness(heat('strict')).key, 'window');
  assert.equal(G.launch(heat('strict')), null);
  assert.ok(G.conditions(heat('market')).fee > G.conditions({ ...heat('market'), clock: 0 }).fee);
  s.mode = 'heavy';
  assert.equal(G.conditions(heat('audit')).pad - G.conditions(s).pad, 13);
  assert.ok(G.conditions(heat('fatigue')).wear > G.conditions(s).wear);
  assert.ok(G.conditions(heat('deque')).road > G.conditions(s).road);
  assert.ok(G.production(heat('boil')).oxygen < G.production(s).oxygen);
  assert.ok(G.conditions(heat('slag')).ore < G.conditions(s).ore);
  assert.equal(G.chart(heat('gravity'), 'moon').need, G.chart(s, 'moon').need + 2);
  s.active = 'proxima'; s.stations.proxima.ports = 1;
  s.levels.ring = s.levels.relay = 1;
  assert.ok(G.conditions(heat('gravity')).demand.fuel > G.conditions(s).demand.fuel);
  assert.ok(G.conditions(heat('static')).lag > G.conditions(s).lag);
  assert.ok(G.timing(heat('static')).cycle > G.timing(s).cycle);
});

test('Europa requires real cold storage, drilling and shielding before the Proxima route opens', () => {
  const s = G.fresh(31);
  s.credits = 50000;
  assert.equal(G.navigate(s, 'europa'), false);
  assert.equal(G.upgrade(s, 'drill'), false);
  s.stations.mars.ports = 1;
  s.stations.mars.flights = 7;
  assert.ok(G.navigate(s, 'europa'));
  assert.equal(s.drafts.length, 1);
  resolve(s);
  assert.equal(s.levels.chill, 1);
  assert.equal(s.stock.cryo, 6);
  const calm = G.production(s);
  s.pressure = true;
  assert.ok(G.production(s).cryo > calm.cryo && G.production(s).fuel < calm.fuel);
  s.stock.cryo = 0;
  assert.equal(G.readiness(s).key, 'cryo');
  seconds(s, 21);
  const before = s.stock.cryo;
  assert.ok(G.launch(s));
  assert.equal(s.stock.cryo, before - 6);
  readyFlight(s); resolve(s);
  assert.equal(s.stations.europa.chain, 1);
  readyFlight(s); resolve(s);
  assert.equal(s.stations.europa.progress, 0);
  assert.ok(G.upgrade(s, 'drill'));
  assert.ok(G.production(s).ore > 0);
  readyFlight(s); resolve(s); readyFlight(s); resolve(s);
  assert.equal(s.stations.europa.chain, 2);
  const unshielded = G.conditions(s).wear;
  readyFlight(s); resolve(s); readyFlight(s); resolve(s);
  assert.equal(G.chart(s, 'proxima').done, false);
  assert.equal(G.navigate(s, 'proxima'), false);
  assert.ok(G.upgrade(s, 'dome'));
  assert.ok(G.conditions(s).wear < unshielded);
  readyFlight(s); resolve(s); readyFlight(s);
  assert.ok(G.chainDone(s, world('europa')));
  assert.match(s.drafts[0].why, /连续合同/);
  resolve(s);
  assert.equal(G.navigate(s, 'proxima'), true);
  assert.equal(s.levels.ring, 1);
  assert.equal(s.levels.relay, 1);
});

test('Proxima has a real in-flight queue, protected construction stock and one settlement per receipt', () => {
  const s = G.fresh(18);
  s.active = 'proxima'; s.stations.proxima.ports = 1;
  s.levels.ring = s.levels.relay = 1;
  s.credits = 100000;
  fullStock(s);
  s.stock.anti = 3;
  assert.equal(G.readiness(s).key, 'anti');
  s.reserve = false;
  assert.ok(G.readiness(s).ok);
  s.reserve = true; s.stock.anti += G.MEGASTRUCTURE[0].anti;
  const quote = G.conditions(s), before = s.credits, event = G.launch(s);
  assert.equal(event.paid + event.deferred, quote.payout);
  assert.equal(s.stock.anti, G.MEGASTRUCTURE[0].anti, 'reservation is not spent on launch');
  assert.equal(s.credits, before + event.paid);
  assert.equal(G.build(s), false, 'a signed receipt is needed');
  seconds(s, 5);
  readyFlight(s);
  resolve(s);
  fullStock(s);
  assert.equal(s.transit.length, 2);
  assert.equal(G.readiness(s).key, 'relay');
  const local = G.decode(G.encode(s));
  assert.ok(G.navigate(local, 'earth'));
  const atDeparture = local.credits;
  seconds(local, 58);
  assert.equal(local.receipts, 0);
  seconds(local, 1);
  assert.equal(local.receipts, 1);
  assert.equal(local.credits, atDeparture + event.deferred);
  const replay = G.decode(G.encode(local));
  seconds(replay, 100);
  assert.equal(replay.receipts, 2);
  assert.equal(replay.transit.length, 0);
  assert.equal(replay.stations.proxima.chain, 1);
  for (const [stage, part] of G.MEGASTRUCTURE.entries()) {
    replay.receipts = Math.max(part.receipts, replay.receipts);
    const ore = replay.stock.ore, anti = replay.stock.anti, credits = replay.credits;
    assert.ok(G.build(replay));
    assert.equal(replay.mega, stage + 1);
    assert.equal(ore - replay.stock.ore, part.ore);
    assert.equal(anti - replay.stock.anti, part.anti);
    assert.equal(credits - replay.credits, part.cost);
  }
  assert.ok(G.settlement(replay).rank && replay.meta.signal);
  assert.equal(G.build(replay), false);
  replay.meta.cores = 10; replay.meta.dust = 8;
  assert.ok(G.invest(replay, 'beacon'));
});

test('automation respects the research gate, strict windows, repair and draft pause', () => {
  const s = G.fresh(100);
  s.auto = 'ready';
  seconds(s, 15);
  assert.equal(s.flights, 0);
  s.science = 7;
  assert.ok(G.research(s, 'robot'));
  s.heat = ['strict']; s.clock = 22;
  seconds(s, 19);
  assert.equal(s.flights, 0);
  seconds(s, 1);
  assert.equal(s.flights, 1);
  s.wear = 100; seconds(s, 1);
  assert.ok(s.service > 0);
  seconds(s, 65);
  assert.equal(s.flights, 2);
  assert.equal(s.drafts.length, 1);
  assert.equal(s.wear, 14);
  const stamp = G.encode(s);
  seconds(s, 30);
  assert.equal(G.encode(s), stamp);
});

// Full-game policy. No money/stock injection, skipped gates, instant upgrades or forced rolls.
// Focus on the current chain, dispatch the preferred fleet otherwise, and build both DLCs.
function playRoute(seed, heat, strategy) {
  const s = G.fresh(seed);
  s.heat = G.ASCENSION_MUTATORS.slice(0, heat).map(m => m.id);
  const path = ['earth', 'moon', 'mars', 'europa', 'proxima'];
  const orders = ['dish', 'road', 'fuel', 'payload', 'oxygen', 'pad', 'dish', 'mine'];
  const times = [], stages = [], checkpoints = [];
  let drafts = 0, purchase = 0, epochAt = 0;
  const track = () => {
    const w = G.location(s);
    const tag = [s.active, G.station(s).chain, s.mega, s.contracts, s.receipts].join('/');
    if (checkpoints.at(-1)?.tag !== tag) checkpoints.push({ tag, time: s.clock });
    if (stages.at(-1)?.id !== w.id) stages.push({ id: w.id, time: s.clock });
    if (!epochAt && G.settlement(s).ready) epochAt = s.clock;
  };
  while (s.clock < 3600) {
    track();
    if (s.drafts.length) {
      drafts += resolve(s, strategy);
      continue;
    }
    const w = G.location(s);
    const next = path[path.indexOf(s.active) + 1];
    if (next && G.chart(s, next).ready && G.chainDone(s, w)) {
      assert.ok(G.navigate(s, next));
      assert.doesNotThrow(() => G.decode(G.encode(s)));
      continue;
    }
    if (w.id === 'europa') {
      for (const id of ['drill', 'dome']) if (!s.levels[id]) G.upgrade(s, id);
    }
    if (G.canBuild(s)) G.build(s);
    if (G.highRank(s) && G.chainDone(s, w)) break;
    for (const id of ['thrust', 'cargo', 'service', 'radar', 'mining']) {
      if (s.tech[id] < 2 && G.research(s, id)) break;
    }
    if (purchase < orders.length && s.flights >= 2 * purchase && s.flights < 16 &&
        G.upgrade(s, orders[purchase])) purchase++;
    if (!s.jobs.length) G.accept(s, 'launch');
    if (s.wear >= G.OVERHAUL && !s.service) G.repair(s);
    const task = w.chain[G.station(s).chain];
    s.mode = byId(G.PROTOCOLS, task?.kind) ? task.kind : strategy;
    if (s.active === 'proxima' && s.stock.ore < 60 && s.mega > 1) s.mode = 'mine';
    if (G.readiness(s).ok && (task?.kind !== 'window' || G.timing(s).open)) {
      assert.ok(G.launch(s));
      times.push(s.clock);
      finite(s);
    }
    G.step(s, 1);
  }
  track();
  assert.deepEqual(stages.map(x => x.id), path);
  assert.ok(G.highRank(s) && G.chainDone(s, world('proxima')), strategy + ' stalled with Heat ' + heat);
  assert.ok(epochAt > 0 && epochAt < s.clock);
  assert.ok(drafts >= 10 && s.receipts >= 8);
  const gaps = list => list.slice(1).map((t, i) => t - list[i]);
  const maxGap = Math.max(...gaps(times), ...gaps(checkpoints.map(x => x.time)));
  assert.ok(maxGap <= 180, `${strategy}/${heat}: ${maxGap}s with no new goal or launch`);
  assert.ok(stages.slice(1).every((stage, i) => stage.time > stages[i].time));
  assert.ok(G.decode(G.encode(s)).meta.signal);
  return { seconds: s.clock, maxGap, flights: s.flights, epochAt };
}

test('all five policies reach the beacon from an empty profile on Heat 0 and 10', t => {
  for (const heat of [0, 10]) {
    const runs = [6, 4121, 8100].flatMap(seed => G.PROTOCOLS.map(mode => playRoute(seed, heat, mode.id)));
    const durations = runs.map(run => run.seconds);
    t.diagnostic(`Heat ${heat} · ${runs.length} simulations · beacon ${Math.min(...durations)}–${Math.max(...durations)}s · max gap ${Math.max(...runs.map(r => r.maxGap))}s`);
  }
});

test('v3 migration maps active site, economy, research and lifetime progress without altering the source', () => {
  const legacy = {
    version: 3, money: 1.65e15, prestigeCores: 8, activeBaseId: 'mars_2',
    playTimeSec: 18234, totalLaunches: 342, totalRecoveries: 80, contracts: { completed: 14 },
    techPoints: 6, techs: { mechazilla: 1, propulsion: 3 }, megastructures: [3, 2, 1],
    protocolId: 'rapid', audioMuted: true, shakeMuted: true, autoMgrEnabled: true,
    bases: {
      earth_1: { unlocked: true, launchesCount: 39, factory: { buildLv: 14, transLv: 7 }, pads: [{ valueLv: 12 }] },
      moon_1: { unlocked: true, launchesCount: 29, cargo: { rateLv: 10 } },
      mars_1: { unlocked: true, launchesCount: 15 },
      mars_2: { unlocked: true, recovery: { chanceLv: 11 }, launchesCount: 18 }
    }
  };
  const raw = JSON.stringify(legacy);
  const migrated = G.decode(raw);
  assert.equal(migrated.active, 'mars');
  assert.equal(migrated.stations.mars.site, 1);
  assert.equal(migrated.stations.mars.ports, 2);
  assert.equal(migrated.stations.mars.flights, 33);
  assert.equal(migrated.meta.lifetime, 342);
  assert.equal(migrated.meta.cores, 8);
  assert.equal(migrated.meta.dust, 6);
  assert.equal(migrated.levels.dish, 12);
  assert.equal(migrated.levels.payload, 10);
  assert.equal(migrated.levels.catch, 11);
  assert.equal(migrated.mode, 'micro');
  assert.equal(migrated.science, 10);
  assert.equal(migrated.recoveries, 80);
  assert.equal(migrated.contracts, 14);
  assert.equal(migrated.clock, 18234);
  assert.ok(!migrated.sound && !migrated.juice && G.autoAllowed(migrated));
  assert.ok(migrated.credits > 2400 && migrated.credits < 20000);
  assert.equal(JSON.stringify(legacy), raw);
  const next = G.decode(G.encode(migrated));
  assert.deepEqual(plain(next), plain(migrated));
  finite(next);
});

test('invalid, truncated, nonfinite, duplicate and wrong-version imports cannot become playable', () => {
  const s = G.fresh(750);
  const raw = G.encode(s);
  const tampered = JSON.parse(raw);
  tampered.data.credits++;
  for (const bad of ['[]', '{', 'null', raw.slice(0, -3), JSON.stringify(tampered), '{"version":8,"bases":{}}', 'x'.repeat(300000)]) {
    assert.throws(() => G.decode(bad));
  }
  for (const corrupt of [
    state => { state.stock.fuel = NaN; },
    state => { state.credits = Infinity; },
    state => { state.levels.road = -4; },
    state => { state.heat = ['audit', 'audit']; },
    state => { state.drafts.push({ why: 'test', options: ['claw', 'claw', 'pit'] }); },
    state => { state.drafts.push({ why: 'test', options: ['ledger', 'claw', 'pit'] }); },
    state => { state.active = 'missing'; },
    state => { state.stations.earth.progress = 8; },
    state => { state.relics.unknown = 2; },
    state => { state.transit.push({ world: 'earth', amount: -1, left: 30 }); },
    state => { state.log.push({ at: 1, text: { message: 'bad' } }); }
  ]) {
    const copy = G.fresh(750);
    corrupt(copy);
    assert.throws(() => G.decode(G.encode(copy)));
  }
  assert.equal(G.encode(s), raw);
});

test('optional catalog additions can be registered without changing the simulation or discarding v4 saves', () => {
  const { game: game } = loadModel();
  const s = game.fresh(45);
  const old = game.encode(s);
  const planet = {
    ...game.STAR_SYSTEMS[1], id: 'testWorld', name: '测试前哨', code: 'TEST', need: 1, cost: 10,
    sites: [['测试港', '0°N  0°W', 0, 0]]
  };
  game.STAR_SYSTEMS.push(planet);
  game.EXPANSIONS.push({ id: 'testExpansion', name: '勘探', worlds: [planet.id] });
  game.RELICS.push({ id: 'testDrive', name: '勘探增压', school: 'mine', effects: { fuel: .35, payload: .25 } });
  const restored = game.decode(old);
  assert.equal(restored.stations.testWorld.ports, 0);
  game.launch(restored);
  assert.ok(game.navigate(restored, 'testWorld'));
  const initial = game.production(restored);
  assert.ok(game.eligible(restored).some(x => x.id === 'testDrive'));
  restored.relics.testDrive = 1;
  assert.ok(game.production(restored).fuel > initial.fuel);
  assert.ok(game.production(restored).payload > initial.payload);
  assert.equal(game.decode(game.encode(restored)).active, 'testWorld');
});

function harness({ embedded = true, initial = {}, disabled = false } = {}) {
  const handlers = {}, events = [], intervals = [], notices = [], freezes = [];
  const records = new Map(Object.entries(initial));
  const parent = { postMessage: payload => events.push(plain(payload)) };
  let state, init, reads = 0;
  const storage = {
    getItem(key) { reads++; if (disabled) throw Error('blocked'); return records.get(key) ?? null; },
    setItem(key, value) { if (disabled) throw Error('blocked'); records.set(key, value); }
  };
  const window = {
    parent, addEventListener: (n, fn) => { handlers[n] = fn; },
    setInterval: (fn, interval) => { assert.equal(interval, 2600); intervals.push(fn); },
    get localStorage() {
      assert.ok(!embedded, 'an embedded frame cannot use localStorage');
      return storage;
    }
  };
  if (!embedded) window.parent = window;
  const document = { hidden: false, addEventListener: window.addEventListener };
  const link = bridge.connect(window, document, {
    init(value, metadata) { state = value; init = metadata; },
    pause(value) { freezes.push(value); },
    snapshot() { return G.encode(state); },
    status(message) { notices.push(message); }
  });
  return {
    link, events, records, notices, freezes, document,
    get init() { return init; }, get state() { return state; }, get reads() { return reads; },
    kinds: () => events.map(m => m.kind),
    tick: () => intervals.forEach(fn => fn()),
    send: (kind, data = {}, source = parent, channel = bridge.channel) =>
      handlers.message({ source, data: { kind, channel, ...data } }),
    pagehide: () => handlers.pagehide(),
    hidden(value) { document.hidden = value; handlers.visibilitychange(); }
  };
}

test('black-shores.pier.v1 accepts only its parent, restores init flags and flushes a failed save before leaving', () => {
  const h = harness();
  assert.deepEqual(h.kinds(), ['hello']);
  assert.equal(h.events[0].channel, 'black-shores.pier.v1');
  const s = G.fresh(90);
  s.credits = 4812;
  const init = { data: G.encode(s), awards: { crystal: true, coin: false }, soundOn: false, juiceOn: false };
  h.send('init', init, {});
  h.send('init', init, undefined, 'wrong-channel');
  h.send('pause'); h.send('leave');
  assert.deepEqual(h.kinds(), ['hello']);
  h.send('init', init);
  h.send('init', { data: null });
  assert.deepEqual(h.kinds(), ['hello', 'ready']);
  assert.equal(h.state.credits, 4812);
  assert.equal(h.state.sound, false); assert.equal(h.state.juice, false);
  assert.deepEqual(plain(h.init.awards), init.awards);
  assert.equal(h.reads, 0);
  assert.ok(G.launch(h.state));
  h.link.progress('launch');
  h.tick(); h.tick();
  assert.deepEqual(h.kinds(), ['hello', 'ready', 'progress', 'save']);
  const first = h.events.at(-1);
  assert.equal(typeof first.data, 'string');
  assert.equal(G.decode(first.data).flights, 1);
  h.send('saved', { ok: false, seq: first.seq });
  h.tick();
  assert.equal(h.kinds().filter(x => x === 'save').length, 2);
  h.send('saved', { ok: true, seq: first.seq + 1 });
  h.send('saved', { ok: false, seq: first.seq });
  assert.equal(h.link.failed, false, 'an older acknowledgement must not supersede a newer one');
  h.send('pause');
  const length = h.events.length;
  assert.equal(h.link.paused, true);
  h.link.progress('launch'); h.tick();
  assert.equal(h.events.length, length);
  h.send('resume');
  h.link.back();
  assert.equal(h.kinds().at(-1), 'back');
  h.hidden(true); h.hidden(false);
  assert.equal(h.kinds().at(-1), 'hidden');
  assert.ok(h.link.paused, 'only the terminal resumes an embedded frame');
  h.send('resume');
  h.state.credits += 1;
  h.send('leave');
  assert.deepEqual(h.kinds().slice(-2), ['save', 'left']);
  assert.equal(G.decode(h.events.at(-2).data).credits, h.state.credits);
  assert.deepEqual(h.freezes, [true, false, true, false, true]);
  const final = h.events.length;
  h.send('leave'); h.send('resume'); h.pagehide(); h.tick();
  assert.equal(h.events.length, final);
  assert.equal(h.reads, 0);
  assert.ok(h.events.every(e => e.channel === bridge.channel));
});

test('the bridge cannot replace a corrupted host save with a blank run', () => {
  const h = harness();
  h.send('init', { data: '{' });
  h.tick(); h.pagehide(); h.send('leave');
  assert.deepEqual(h.kinds(), ['hello', 'failed']);
  assert.equal(h.state, undefined);
  assert.equal(h.reads, 0);
});

test('standalone uses the real legacy key, recovers backups and preserves unreadable data', () => {
  const key = G.SAVE_KEY;
  const old = JSON.stringify({ version: 3, money: 451, totalLaunches: 12, bases: { earth_1: { unlocked: true } } });
  const h = harness({ embedded: false, initial: { mars_blueprint_spaceport_v3: old } });
  assert.deepEqual(h.events, []);
  assert.equal(h.state.flights, 12);
  assert.equal(h.records.get('mars_blueprint_spaceport_v3'), old);
  assert.equal(G.decode(h.records.get(key)).credits, 451);
  h.state.credits = 4115; h.tick();
  assert.equal(G.decode(h.records.get(key + '.bak')).credits, 451);
  h.hidden(true); assert.ok(h.link.paused);
  h.hidden(false); assert.ok(!h.link.paused);
  h.state.credits = 3202; h.pagehide();
  assert.equal(G.decode(h.records.get(key)).credits, 3202);
  const fallback = harness({ embedded: false, initial: { [key]: '{', [key + '.bak']: h.records.get(key + '.bak') } });
  assert.equal(fallback.state.credits, 4115);
  assert.match(fallback.init.notice, /备份/);
  const bad = harness({ embedded: false, initial: { [key]: 'bad' } });
  assert.equal(bad.link.locked, true);
  bad.tick(); bad.pagehide();
  assert.equal(bad.records.get(key), 'bad');
  assert.equal(bad.link.replace(), true);
  assert.ok(G.decode(bad.records.get(key)));
  const disabled = harness({ embedded: false, disabled: true });
  assert.ok(disabled.state); assert.ok(disabled.link.locked);
  assert.equal(disabled.link.replace(), false);
  assert.ok(disabled.notices.length);
});

test('offline replenishment is bounded and never creates launches, credits or rerolled drafts', () => {
  const s = G.fresh(9);
  s.lastSaved = 1000;
  const later = 24 * 3600 * 1000;
  const credits = s.credits;
  assert.equal(G.offline(s, later), 5400);
  for (const k of G.RATE_KEYS) assert.equal(s.stock[k], G.CAPS[k]);
  assert.equal(s.flights, 0); assert.equal(s.credits, credits);
  assert.equal(G.offline(s, later), 0);
  readyFlight(s); readyFlight(s);
  const snapshot = G.encode(s);
  assert.equal(G.offline(s, later * 2), 0);
  assert.equal(G.encode(s), snapshot);
});

// Phase II uses isolated profiles. These tests never depend on the renderer or the wall clock.
function stocked(seed = 11) {
  const s = G.fresh(seed);
  Object.assign(s.hangar.wallet, {
    ticket: 500, beacon: 80, alloy: 5000, dust: 5000, seal: 40, scrap: 200, orb: 80, module: 70
  });
  return s;
}
function mountPart(s, slot = 'tower', set = 'freight') {
  if (!s.hangar.parts[set][slot]) assert.ok(G.printPart(s, slot, set));
  assert.ok(G.inherit(s, slot, set));
  return s.hangar.gear[slot];
}
function directed(s, slot, set = 'vector', main = 'load', subs = ['crit', 'damage']) {
  const c = G.customCore(s, set, slot, byId(G.CORE_SLOTS, slot).fixed || main, subs);
  assert.ok(c, 'directed core for ' + slot);
  return c;
}
function noChange(s, action) {
  const before = G.encode(s);
  assert.ok(!action());
  assert.equal(G.encode(s), before, 'rejected action neither spends nor advances RNG');
}

test('strict CSP also pins the normalized stylesheet, with no unpinned styles or inline events', () => {
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
  assert.doesNotMatch(csp, /unsafe-|https?:|data:|blob:/i);
  assert.doesNotMatch(html, /<[^<>]+\s(?:style|on[a-z]+)\s*=/i);
  for (const tag of ['script', 'style']) {
    const bodies = [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))];
    assert.ok(bodies.length);
    const hashes = bodies.map(m => "'sha256-" + createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
    const directives = csp.split(';').map(x => x.trim()).filter(x => x.startsWith(tag + '-src'));
    assert.deepEqual(directives, [tag + '-src ' + hashes.join(' ')]);
  }
});

test('all 80 wish bands have exact disjoint 5/4/3-star mass, with soft pity starting on draw 70', () => {
  for (let draw = 1; draw <= 80; draw++) {
    const bank = { pity: draw - 1, guarantee: false, losses: 0 };
    const rates = G.wishRates(bank.pity);
    const gold = draw === 80 ? 1000 : 6 + 60 * Math.max(0, draw - 69);
    const violet = draw === 80 ? 0 : 51;
    assert.equal(rates.five, gold / 1000);
    assert.equal(rates.four, violet / 1000);
    assert.ok(Math.abs(rates.five + rates.four + rates.three - 1) < 1e-12);
    const hits = { 3: 0, 4: 0, 5: 0 };
    for (let i = 0; i < 1000; i++) hits[G.wishStep(bank, true, i / 1000, .5).stars]++;
    assert.deepEqual(hits, { 3: 1000 - gold - violet, 4: violet, 5: gold }, 'draw ' + draw);
  }
  const bank = G.fresh(1).hangar.limited;
  assert.equal(G.wishStep(bank, true, .00599999, .4999999).reason, 'up');
  assert.equal(G.wishStep(bank, true, .006, .5).stars, 4);
  assert.equal(G.wishStep(bank, true, .057, .5).stars, 3);
  assert.equal(G.wishStep(bank, true, 0, .5).reason, 'lost');
});

test('the worst roll hits the selected UP at 160, and guaranteed hits preserve the two losses for 捕获明光', () => {
  let bank = G.fresh(3).hangar.limited;
  const gold = [];
  for (let n = 1; n <= 400; n++) {
    const e = G.wishStep(bank, true, 1 - Number.EPSILON, .999);
    if (e.stars === 5) gold.push([n, e.reason]);
    bank = e.next;
    assert.ok(bank.pity >= 0 && bank.pity < 80);
  }
  assert.deepEqual(gold, [[80, 'lost'], [160, 'guarantee'], [240, 'lost'], [320, 'guarantee'], [400, 'capture']]);
  assert.deepEqual(plain(bank), { pity: 0, guarantee: false, losses: 0 });
  const s = stocked(5), hits = [];
  for (let n = 1; n <= 367; n++) {
    const banner = n < 76 ? 'mars' : 'proxima';
    const [e] = G.wish(s, 1, banner);
    if (e.stars === 5) {
      hits.push([n, e.reason]);
      assert.equal(e.id === byId(G.BANNERS, banner).up, e.reason !== 'lost');
    }
  }
  assert.deepEqual(hits, [[75, 'lost'], [147, 'guarantee'], [220, 'lost'], [296, 'guarantee'], [367, 'capture']]);
  assert.deepEqual(plain(s.hangar.limited), plain(bank));
  assert.equal(s.hangar.history.length, G.HISTORY_LIMIT);
  assert.equal(G.decode(G.encode(s)).hangar.history[0].reason, 'capture');
});

test('wish purchases are atomic, spend vouchers first, keep the standard bank separate and supply usable materials', () => {
  const s = G.fresh(11), h = s.hangar, w = h.wallet;
  noChange(s, () => G.wish(s, 1));
  w.ticket = 3; w.crystal = 7 * 160 - 1;
  noChange(s, () => G.wish(s, 10, 'mars'));
  noChange(s, () => G.wish(s, 0));
  noChange(s, () => G.wish(s, 1, 'unknown'));
  w.crystal++;
  const pulls = G.wish(s, 10, 'mars');
  assert.equal(w.crystal + w.ticket, 0);
  assert.deepEqual([...new Set(pulls.map(e => e.stars))].sort(), [3, 4, 5]);
  for (const material of G.MATERIALS) {
    assert.ok(w[material.key] > 0);
    assert.equal(w[material.key], pulls.filter(e => e.id === material.id).length * material.qty);
  }
  assert.equal(h.crew.cen, 0);
  const before = plain(h.limited);
  w.ticket = 80;
  for (let i = 0; i < 8; i++) G.wish(s, 10, 'standard');
  assert.deepEqual(plain(h.limited), before);
  assert.ok(h.history.every(e => e.banner === 'standard' && e.reason === 'base'));
  assert.equal(h.total, 90);
  assert.ok(G.hangarPower(s).load > 0);
});

test('every one of the 84 rank unlocks changes a real flight, output, construction or beacon mechanic', () => {
  assert.equal(G.CREW.filter(u => u.stars === 5).length, 6);
  assert.equal(G.CREW.filter(u => u.stars === 4).length, 6);
  const probe = s => {
    const c = G.conditions(s);
    const off = G.conditions({ ...s, clock: 33 });
    return JSON.stringify([c.payout, c.wear, c.lag, c.pad, c.road, c.window.mult, c.critRate, c.power.critMult,
      c.rates, G.recipe(s), off.wear, c.power.beacon]);
  };
  for (const unit of G.CREW) {
    const s = G.fresh(11), h = s.hangar;
    s.active = 'proxima'; s.levels.chill = s.levels.ring = s.levels.relay = 1;
    s.stations.proxima.ports = 1;
    h.wallet.ember = 1000;
    let previous = probe(s);
    for (let rank = 0; rank <= 6; rank++) {
      for (let j = 0; j < 4; j++) assert.ok(G.exchange(s, 'shard', unit.id));
      assert.equal(h.crew[unit.id], rank);
      assert.notEqual(probe(s), previous, unit.id + ' rank ' + rank);
      previous = probe(s);
    }
    noChange(s, () => G.exchange(s, 'shard', unit.id));
    assert.equal(G.decode(G.encode(s)).hangar.crew[unit.id], 6);
  }
});

test('full-rank duplicates yield embers, unused fragments refund once, and every shop item has an exact price', () => {
  const s = stocked(11), h = s.hangar, w = h.wallet;
  h.crew.cen = h.crew.yan = 6;
  const ten = G.wish(s, 10, 'mars');
  assert.equal(ten.find(e => e.id === 'cen').ember, 40);
  assert.equal(ten.find(e => e.id === 'yan').ember, 8);
  assert.equal(w.ember, 48);
  for (const [key, price] of [['ticket', 5], ['seal', 8], ['module', 22]]) {
    const before = w[key], balance = w.ember;
    assert.ok(G.exchange(s, key));
    assert.equal(w[key], before + 1); assert.equal(w.ember, balance - price);
  }
  assert.ok(G.exchange(s, 'shard', 'wen'));
  assert.equal(h.shards.wen, 1); assert.equal(w.ember, 1);
  noChange(s, () => G.exchange(s, 'ticket'));
  noChange(s, () => G.exchange(s, 'shard', 'missing'));
  noChange(s, () => G.exchange(s, 'credits'));
  const t = stocked(11);
  t.hangar.crew.cen = 5; t.hangar.wallet.ember = 24;
  for (let i = 0; i < 2; i++) assert.ok(G.exchange(t, 'shard', 'cen'));
  G.wish(t, 10, 'mars');
  assert.equal(t.hangar.crew.cen, 6);
  assert.equal(t.hangar.shards.cen, undefined);
  assert.equal(t.hangar.wallet.ember, 24);
});

test('missions, contracts, new systems, Heat trials, construction and settlement award only gameplay currency', () => {
  const s = G.fresh(53), h = s.hangar, w = h.wallet;
  assert.ok(Object.values(w).every(n => n === 0));
  assert.ok(G.accept(s, 'launch'));
  const first = G.launch(s);
  assert.equal(first.paid, 425);
  assert.deepEqual(plain(first.loot), { crystal: 40, ticket: 1, signal: 0, beacon: 0 });
  noChange(s, () => G.launch(s));
  readyFlight(s); resolve(s);
  assert.equal(w.ticket, 4, 'first flight, milestone and first local chain step');
  readyFlight(s);
  assert.equal(w.ticket, 5, 'commercial contract');
  assert.equal(w.beacon, 1);
  s.credits = 50000;
  s.stations.earth.flights = 12;
  assert.ok(G.navigate(s, 'moon')); resolve(s);
  assert.equal(w.ticket, 7);
  assert.ok(G.navigate(s, 'earth')); assert.ok(G.navigate(s, 'moon'));
  assert.equal(w.ticket, 7, 'an existing route cannot be farmed');
  s.active = 'mars'; s.stations.mars.ports = 1; s.stations.mars.flights = 3;
  s.heat = G.ASCENSION_MUTATORS.map(t => t.id);
  const tickets = w.ticket;
  readyFlight(s);
  assert.deepEqual([...h.trials], ['red']);
  assert.equal(w.ticket, tickets + 6);
  assert.equal(w.signal, 1);
  s.stations.europa.ports = 1; s.levels.chill = 1;
  s.stations.europa.chain = world('europa').chain.length;
  readyFlight(s); resolve(s);
  assert.deepEqual([...h.trials], ['red', 'ice']);
  assert.equal(w.module, 2);
  s.stations.proxima.ports = s.levels.relay = s.levels.ring = 1;
  s.receipts = 8; fullStock(s);
  const before = w.ticket;
  for (const part of G.MEGASTRUCTURE) assert.ok(G.build(s), part.name);
  assert.equal(w.ticket, before + 2 + 3 + 4 + 5 + 10);
  assert.equal(w.module, 7);
  assert.equal(w.seal, 6);
  assert.deepEqual([...h.trials], ['red', 'ice', 'light']);
  resolve(s);
  const completed = w.module;
  readyFlight(s); resolve(s);
  assert.equal(w.module, completed, 'trials cannot be claimed twice');
  s.flights = s.meta.lifetime = 24;
  G.wish(s, 10, 'mars');
  const quote = G.settlement(s), snapshot = G.encode(s), next = G.ascend(s);
  assert.equal(quote.tickets, 16);
  assert.equal(next.hangar.wallet.ticket, w.ticket + 16);
  assert.deepEqual(plain(next.hangar.trials), plain(h.trials));
  assert.deepEqual(plain(next.hangar.limited), plain(h.limited));
  G.wish(next, 1, 'proxima');
  assert.equal(G.encode(s), snapshot, 'ascended hangar has no aliases to the old run');
  assert.doesNotThrow(() => G.decode(G.encode(next)));
});

test('a high flight banks a free pillar before beacons, with a real epic, rare primordial tier and protected capacity', () => {
  const s = G.fresh(3), h = s.hangar, w = h.wallet;
  noChange(s, () => G.summon(s));
  s.active = 'europa'; s.stations.europa.ports = s.levels.chill = 1;
  readyFlight(s);
  assert.equal(w.signal, 1);
  w.beacon = 80;
  const first = G.summon(s);
  assert.equal(first.source, 'signal'); assert.equal(first.tier, 2);
  assert.equal(w.beacon, 80); assert.equal(w.signal, 0); assert.equal(w.seal, 1);
  assert.equal(h.parts[first.set][first.slot], 2);
  assert.equal(w.alloy, 14); assert.equal(w.dust, 12); assert.equal(w.orb, 1);
  assert.equal(first.core.id, 1);
  let epics = 0, duplicates = 0;
  for (let n = 1; n < G.CORE_LIMIT; n++) {
    const drop = G.summon(s);
    assert.equal(drop.source, 'beacon');
    assert.ok(byId(G.ASSEMBLIES, drop.set) && byId(G.GEAR_SLOTS, drop.slot));
    assert.ok(h.parts[drop.set][drop.slot] >= drop.tier);
    epics += Number(drop.tier === 1);
    duplicates += Number(drop.duplicate);
  }
  assert.ok(epics && duplicates);
  assert.equal(h.parts[first.set][first.slot], 2, 'an epic never downgrades the primordial chassis');
  assert.equal(w.scrap, G.CORE_LIMIT + duplicates);
  noChange(s, () => G.summon(s));
  w.module = 1;
  noChange(s, () => G.customCore(s, 'vector', 'clock', 'load', ['damage', 'crit']));
  assert.ok(G.rebuild(s, [1, 2, 3], 'tide'), 'a full vault can still recycle three into one');
  assert.ok(G.summon(s));
});

test('all 20 industrial mounts apply the matching 2/3/5 thresholds cumulatively, including mixed sets', () => {
  assert.equal(G.GEAR_SLOTS.length, 5); assert.equal(G.ASSEMBLIES.length, 4);
  for (const set of G.ASSEMBLIES) {
    const s = stocked();
    for (const [index, slot] of G.GEAR_SLOTS.entries()) {
      mountPart(s, slot.id, set.id);
      const power = G.hangarPower(s), n = index + 1;
      assert.equal(power.gearCounts[set.id], n);
      const base = {};
      for (const used of G.GEAR_SLOTS.slice(0, n)) base[used.stat] = G.gearValue(s.hangar, used);
      for (const k of [2, 3, 5]) if (n >= k) {
        for (const [key, value] of Object.entries(set.effects[k])) base[key] = (base[key] || 0) + value;
      }
      if (base.damage) base.crit += .05;
      for (const [key, value] of Object.entries(base)) {
        assert.ok(Math.abs(power[key] - value) < 1e-9, set.id + '/' + n + '/' + key);
      }
    }
  }
  const mixed = stocked();
  for (const [i, slot] of G.GEAR_SLOTS.entries()) mountPart(mixed, slot.id, i < 2 ? 'frost' : 'reactor');
  const p = G.hangarPower(mixed);
  assert.deepEqual(plain(p.gearCounts), { frost: 2, reactor: 3 });
  assert.ok(p.shield >= .1 && p.anti >= .22 && p.mega >= .2);
  assert.equal(p.lag, 0);
});

test('+0 to +15 never breaks, protected failure refunds alloy, blessings force success and inscription is lossless', () => {
  const s = stocked(), h = s.hangar, w = h.wallet;
  noChange(s, () => G.enhance(s, 'tower'));
  noChange(s, () => G.inherit(s, 'tower', 'frost'));
  const g = mountPart(s);
  noChange(s, () => G.amplify(s, 'tower'));
  assert.ok(G.enchant(s, 'tower', 'window'));
  noChange(s, () => G.enchant(s, 'tower', 'window'));
  const rng = h.rng.forge.seed;
  for (let i = 1; i <= 10; i++) {
    const before = G.conditions(s);
    assert.equal(G.forgeQuote(s, 'tower').chance, 100);
    assert.equal(G.enhance(s, 'tower').level, i);
    assert.ok(G.conditions(s).wear < before.wear && G.conditions(s).payout > before.payout);
  }
  assert.equal(h.rng.forge.seed, rng);
  for (let i = 1; i <= 3; i++) {
    const wear = G.conditions(s).wear;
    assert.ok(G.amplify(s, 'tower')); assert.equal(g.amp, i);
    assert.ok(G.conditions(s).wear < wear);
  }
  noChange(s, () => G.amplify(s, 'tower'));
  const start = plain(w);
  h.rng.forge.seed = 1850;
  const fail = G.enhance(s, 'tower', true);
  assert.ok(!fail.success && fail.saved);
  assert.equal(g.level, 10); assert.equal(w.seal, start.seal - 1);
  assert.equal(w.alloy, start.alloy); assert.equal(g.bless, 50);
  assert.equal(G.forgeQuote(s, 'tower').chance, 100);
  assert.ok(G.printPart(s, 'tower', 'frost'));
  const saved = plain(g);
  assert.ok(G.inherit(s, 'tower', 'frost'));
  assert.deepEqual(plain(h.gear.tower), { ...saved, set: 'frost' });
  assert.ok(G.enhance(s, 'tower', true).success); assert.equal(w.seal, start.seal - 1);
  for (let target = 12; target <= 15; target++) {
    let failures = 0;
    while (g.level < target) {
      h.rng.forge.seed = 1850; // Deliberately fail every non-guaranteed attempt.
      const q = G.forgeQuote(s, 'tower'), balance = w.alloy;
      const result = G.enhance(s, 'tower');
      assert.equal(balance - w.alloy, q.cost);
      assert.equal(result.success, q.chance === 100);
      if (!result.success) {
        failures++;
        assert.equal(g.level, target - 1);
        assert.equal(g.bless, failures * 25);
        assert.ok(failures <= 4);
      }
      assert.equal(g.set, 'frost'); assert.equal(g.chip, 'window');
    }
    assert.equal(g.bless, 0); assert.equal(g.amp, 3);
    assert.equal(G.hangarPower(s).independent, [1, 1.04, 1.075, 1.12][target - 12]);
    assert.equal(G.glow(target), ['gold', 'violet', 'violet', 'rose'][target - 12]);
  }
  noChange(s, () => G.enhance(s, 'tower'));
  assert.ok(G.inherit(s, 'tower', 'freight'));
  assert.equal(h.gear.tower.level, 15); assert.equal(h.gear.tower.chip, 'window');
  const copy = G.decode(G.encode(s));
  assert.deepEqual(plain(copy.hangar.gear), plain(h.gear));
  assert.equal(G.hangarPower(copy).independent, 1.12);
});

test('five core slots enforce their primaries, stack 2+2 and 4-piece sets, and equipment aliases never multiply effects', () => {
  const s = stocked(), h = s.hangar;
  assert.equal(G.CORE_SLOTS.length, 5);
  const all = G.CORE_SLOTS.map((slot, i) => directed(s, slot.id, i < 2 ? 'vector' : i < 4 ? 'tide' : 'flare', 'window'));
  assert.deepEqual([...all.map(c => c.main)], ['load', 'supply', 'window', 'window', 'window']);
  for (const c of all) {
    assert.equal(new Set([c.main, ...c.subs.map(a => a.key)]).size, 5);
    assert.ok(G.equipCore(s, c.id));
  }
  const mixed = G.hangarPower(s);
  assert.deepEqual(plain(mixed.coreCounts), { vector: 2, tide: 2, flare: 1 });
  assert.ok(mixed.load >= .10 && mixed.supply >= .11);
  const old = plain(h.equipped);
  for (const slot of ['clock', 'lens']) G.equipCore(s, directed(s, slot, 'vector', 'window').id);
  const four = G.hangarPower(s);
  assert.deepEqual(plain(four.coreCounts), { vector: 4, flare: 1 });
  assert.ok(four.load >= .22 && four.damage > mixed.damage);
  assert.equal(h.equipped.drive, old.drive);
  assert.notEqual(h.equipped.lens, old.lens);
  assert.ok(!G.coreWorn(h, all[3]));
  assert.ok(G.equipCore(s, h.equipped.lens)); assert.equal(h.equipped.lens, null);
  assert.ok(G.hangarPower(s).load < four.load);
  noChange(s, () => G.equipCore(s, 10000));
});

test('directed modules require an exact set, slot, legal primary and two different affixes without spending on rejection', () => {
  const s = stocked(), h = s.hangar;
  for (const args of [
    ['vector', 'drive', 'anti', ['crit', 'damage']],
    ['tide', 'bus', 'supply', ['crit', 'crit']],
    ['tide', 'crown', 'anti', ['anti', 'damage']],
    ['tide', 'crown', 'unknown', ['crit', 'damage']],
    ['tide', 'crown', 'mega', ['crit']],
    ['tide', 'no-slot', 'load', ['crit', 'damage']],
    ['no-set', 'lens', 'load', ['crit', 'damage']]
  ]) noChange(s, () => G.customCore(s, ...args));
  const before = h.wallet.module;
  for (const main of G.CORE_STATS) {
    const subs = G.CORE_STATS.filter(k => k !== main).slice(-2);
    const c = directed(s, 'lens', 'dawn', main, subs);
    assert.equal(c.main, main);
    assert.equal(c.set, 'dawn'); assert.equal(c.slot, 'lens'); assert.ok(c.locked);
    assert.deepEqual([...c.subs.slice(0, 2).map(a => a.key)], [...subs]);
  }
  assert.equal(before - h.wallet.module, 8);
  h.wallet.module = 0;
  noChange(s, () => G.customCore(s, 'tide', 'lens', 'load', ['crit', 'damage']));
});

test('exactly five +4/8/12/16/20 jumps, real gold critical hits, live grades C through ACE and all-at-once parity', () => {
  const s = stocked(), h = s.hangar, c = directed(s, 'drive');
  assert.ok(G.equipCore(s, c.id));
  const copy = G.decode(G.encode(s)), jumps = [], before = h.wallet.dust;
  let prior = G.coreScore(c).score;
  for (let level = 1; level <= 20; level++) {
    const load = G.hangarPower(s).load, seed = h.rng.core.seed;
    const event = G.upgradeCore(s, c.id);
    assert.equal(c.level, level);
    assert.ok(G.hangarPower(s).load > load);
    assert.equal(event.jumps.length, Number(level % 4 === 0));
    if (level % 4 === 0) {
      assert.ok(G.coreScore(c).score > prior); jumps.push(...event.jumps);
    } else {
      assert.equal(h.rng.core.seed, seed);
      assert.equal(G.coreScore(c).score, prior);
    }
    prior = G.coreScore(c).score;
  }
  assert.deepEqual(jumps.map(j => j.at), [4, 8, 12, 16, 20]);
  assert.ok(jumps.some(j => j.gold));
  assert.ok(jumps.every(j => j.gold === ['crit', 'damage'].includes(j.key) && j.roll >= 7 && j.roll <= 10));
  assert.equal(c.subs.reduce((n, a) => n + a.rolls.length, 0), 9);
  assert.equal(before - h.wallet.dust, 60);
  assert.deepEqual(plain(G.upgradeCore(copy, c.id, 20).jumps), plain(jumps));
  assert.equal(G.encode(copy), G.encode(s));
  noChange(s, () => G.upgradeCore(s, c.id));
  const poor = directed(s, 'bus');
  h.wallet.dust = 59;
  noChange(s, () => G.upgradeCore(s, poor.id, 20));
  noChange(s, () => G.upgradeCore(s, poor.id, -1));
  const grades = new Set();
  for (let seed = 1; seed <= 32; seed++) {
    const t = stocked(seed), x = G.summon(t).core;
    for (let jump = 0; jump <= 5; jump++) {
      if (jump) G.upgradeCore(t, x.id, 4);
      grades.add(G.coreScore(x).grade);
    }
  }
  assert.deepEqual([...grades].sort(), ['A', 'ACE', 'B', 'C', 'S']);
});

test('two-lock recasting retains exact rolls, primary, level and equipped position while replacing the other pair', () => {
  const s = stocked(), h = s.hangar, c = directed(s, 'crown', 'dawn', 'mega');
  G.upgradeCore(s, c.id, 20); G.equipCore(s, c.id);
  const locks = ['crit', 'damage'];
  noChange(s, () => G.recast(s, c.id, locks));
  G.lockCore(s, c.id);
  for (const bad of [[], ['damage', 'damage'], ['crit', 'mega'], ['crit', 'damage', 'anti']]) {
    noChange(s, () => G.recast(s, c.id, bad));
  }
  const preserved = plain(c.subs.slice(0, 2));
  for (let i = 0; i < 20; i++) {
    const other = c.subs.slice(2).map(a => a.key), dust = h.wallet.dust;
    assert.ok(G.recast(s, c.id, locks));
    assert.equal(h.wallet.dust, dust - 18);
    assert.deepEqual(plain(c.subs.slice(0, 2)), preserved);
    assert.ok(c.subs.slice(2).every(a => !other.includes(a.key)));
    assert.equal(c.level, 20); assert.equal(c.main, 'mega'); assert.equal(h.equipped.crown, c.id);
    assert.doesNotThrow(() => G.decode(G.encode(s)));
  }
});

test('one-click fodder and 3:1 rebuilding never consume equipped, locked, duplicate or absent IDs', () => {
  const s = stocked(), h = s.hangar;
  for (let i = 0; i < 20; i++) G.summon(s);
  const [locked, worn, leveled] = h.cores, protectedPair = directed(s, 'drive');
  G.lockCore(s, locked.id); G.equipCore(s, worn.id); G.upgradeCore(s, leveled.id, 4);
  G.lockCore(s, protectedPair.id);
  const ids = G.fodderIds(s);
  assert.ok(ids.length >= 4);
  for (const c of [locked, worn, leveled, protectedPair]) assert.ok(!ids.includes(c.id));
  const [a, b, d] = ids;
  for (const group of [[a, a, d], [a, b, 20000], [a, b, locked.id], [a, b, worn.id]]) {
    noChange(s, () => G.rebuild(s, group, 'flare'));
    noChange(s, () => G.recycleCores(s, group));
  }
  noChange(s, () => G.rebuild(s, [a, b], 'vector'));
  noChange(s, () => G.rebuild(s, [a, b, d], 'not-a-set'));
  const n = h.cores.length, serial = h.serial;
  const rebuilt = G.rebuild(s, [a, b, d], 'flare');
  assert.equal(rebuilt.set, 'flare'); assert.equal(rebuilt.level, 0);
  assert.equal(rebuilt.id, serial + 1); assert.equal(h.cores.length, n - 2);
  assert.ok([a, b, d].every(id => !G.coreById(h, id)));
  const food = G.fodderIds(s), dust = h.wallet.dust;
  assert.equal(G.recycleCores(s, food), food.length * 6);
  assert.equal(h.wallet.dust, dust + food.length * 6);
  assert.equal(G.fodderIds(s).length, 0);
  assert.ok([locked, worn, leveled, protectedPair].every(c => G.coreById(h, c.id)));
  assert.equal(G.recycleCores(s, [leveled.id]), 9);
  noChange(s, () => G.recycleCores(s, food));
});

test('window-only criticals split their exact payout once, protect streaks, and pay the fourth-launch beacon rebate', () => {
  const s = G.fresh(92), h = s.hangar;
  s.active = 'proxima'; s.stations.proxima.ports = s.levels.relay = s.levels.ring = 1;
  Object.assign(h.crew, { cen: 6, ark: 6, lian: 6, wen: 6 });
  h.rng.flight.seed = 1972; // Next flight roll is below .005.
  fullStock(s);
  const c = G.conditions(s), starting = s.credits, rng = h.rng.flight.seed;
  assert.ok(c.critRate > 0 && c.power.critMult > 2);
  assert.equal(h.rng.flight.seed, rng, 'quotes are pure');
  const flight = G.launch(s);
  assert.ok(flight.crit);
  const sum = Math.round(c.payout * c.power.critMult);
  assert.equal(flight.paid + flight.deferred, sum);
  assert.equal(flight.deferred, Math.round(.55 * sum));
  assert.equal(s.credits - starting, flight.paid);
  const resumed = G.decode(G.encode(s));
  seconds(resumed, Math.ceil(c.lag) + 1);
  assert.equal(resumed.receipts, 1);
  assert.equal(resumed.credits - starting, sum);
  seconds(resumed, 20);
  assert.equal(resumed.credits - starting, sum);
  const b = G.fresh(92);
  b.hangar.crew.lian = b.hangar.crew.ark = b.hangar.crew.cen = 6;
  b.clock = 31; b.combo = 3; b.lastWindow = 0;
  const guard = G.conditions(b), before = b.hangar.rng.flight.seed;
  assert.equal(guard.critRate, 0);
  const off = G.launch(b);
  assert.equal(off.crit, false); assert.equal(b.combo, 3);
  assert.equal(b.hangar.rng.flight.seed, before);
  b.clock = guard.window.cycle;
  assert.equal(G.timing(b).streak, 3);
  readyFlight(b); resolve(b); readyFlight(b); resolve(b);
  const fourth = readyFlight(b);
  assert.equal(fourth.loot.beacon, 1);
  assert.equal(b.hangar.wallet.beacon, 2);
});

test('all coefficient families converge, and a maxed Heat 10 build changes production, reserves and real construction debits', t => {
  const s = stocked(93), h = s.hangar;
  s.active = 'proxima'; s.stations.proxima.ports = s.stations.europa.ports = 1;
  s.levels.relay = s.levels.ring = s.levels.chill = s.levels.drill = 1;
  s.heat = G.ASCENSION_MUTATORS.map(m => m.id);
  const initial = G.conditions(s);
  for (const u of G.CREW) h.crew[u.id] = 6;
  for (const slot of G.GEAR_SLOTS) {
    const gear = mountPart(s, slot.id, 'reactor');
    while (gear.level < 15) assert.ok(G.enhance(s, slot.id));
    for (let n = 0; n < 3; n++) assert.ok(G.amplify(s, slot.id));
    assert.ok(G.enchant(s, slot.id, 'mega'));
  }
  for (const slot of G.CORE_SLOTS) {
    const core = directed(s, slot.id, 'flare', 'mega');
    G.upgradeCore(s, core.id, 20); G.equipCore(s, core.id);
  }
  const c = G.conditions(s), power = c.power;
  assert.ok(Math.abs(power.independent - 1.12 ** 5) < 1e-12);
  for (const [key, cap] of Object.entries(G.CEILINGS)) assert.ok(power[key] > 0 && power[key] < cap, key);
  assert.ok(c.payout > initial.payout && c.critRate > 0 && c.wear < initial.wear);
  assert.ok(c.rates.anti > initial.rates.anti && c.rates.cryo > initial.rates.cryo);
  assert.ok(c.rates.payload > initial.rates.payload && c.lag < initial.lag);
  assert.ok(c.pad < initial.pad && c.road < initial.road);
  assert.ok(c.reserve < initial.reserve);
  for (const w of G.STAR_SYSTEMS) for (const m of G.PROTOCOLS) {
    const scenario = { ...s, active: w.id, mode: m.id };
    const quote = G.conditions(scenario);
    finite(quote); finite(G.readiness(scenario, quote));
    for (const value of [quote.payout, quote.wear, quote.pad, quote.road, quote.lag, ...Object.values(quote.rates)]) {
      assert.ok(value >= 0);
    }
  }
  const r = G.recipe(s);
  for (const k of ['cost', 'anti', 'ore']) assert.ok(r[k] > 0 && r[k] < G.MEGASTRUCTURE[0][k]);
  assert.equal(c.reserve, r.anti);
  assert.equal(r.receipts, 1);
  s.stock.ore = r.ore; s.stock.anti = r.anti; s.credits = r.cost; s.receipts = r.receipts;
  assert.ok(G.canBuild(s) && G.build(s));
  assert.equal(r.rebate, 2);
  assert.deepEqual([s.stock.ore, s.stock.anti, s.credits], [0, 2, 0], 'the reactor five-piece rebate is credited after construction');
  assert.ok(G.decode(G.encode(s)));
  t.diagnostic(`Heat 10 reference build · load ×${power.loadMult.toFixed(3)}, wear ${initial.wear.toFixed(2)} → ${c.wear.toFixed(2)}, ` +
    `anti/s ${initial.rates.anti.toFixed(3)} → ${c.rates.anti.toFixed(3)}, first stage ${r.cost}/${r.ore}/${r.anti}`);
});

test('wish, drop, core, forge, flight and protocol RNG replay independently across save, preview and batching', () => {
  const a = stocked(5), b = stocked(5), draft = stocked(5);
  const ten = G.wish(a, 10, 'proxima');
  const single = Array.from({ length: 10 }, () => G.wish(b, 1, 'proxima')[0]);
  assert.deepEqual(plain(ten), plain(single)); assert.equal(G.encode(a), G.encode(b));
  for (const s of [a, b]) mountPart(s);
  for (let i = 0; i < 12; i++) {
    G.summon(a); G.enhance(a, 'tower'); G.wish(a, 10, 'mars');
    G.conditions(b); G.hangarPower(b); G.recipe(b); G.forgeQuote(b, 'tower');
    G.wish(b, 10, 'mars'); G.enhance(b, 'tower'); G.summon(b);
  }
  assert.equal(G.encode(a), G.encode(b));
  assert.deepEqual(plain(G.draw(a)), plain(G.draw(draft)));
  const restored = G.decode(G.encode(a));
  for (const s of [a, restored]) {
    G.upgradeCore(s, s.hangar.cores[0].id, 20);
    G.enhance(s, 'tower'); G.summon(s); G.wish(s, 10, 'standard');
    G.launch(s);
  }
  assert.equal(G.encode(a), G.encode(restored));
});

test('pre-hangar v4 saves retain their old route, draft RNG, initial quote and empty wallet', () => {
  const s = G.fresh(108);
  delete s.hangar;
  const old = G.encode(s), raw = JSON.parse(old);
  const restored = G.decode(raw);
  assert.equal(JSON.stringify(raw), old, 'migration cannot rewrite the host payload');
  assert.deepEqual(plain(restored), plain(G.fresh(108)));
  assert.deepEqual(plain(G.draw(restored)), plain(G.draw(G.fresh(108))));
  assert.equal(G.launch(restored).paid, 425);
  assert.equal(restored.hangar.wallet.ticket, 1);
  assert.equal(G.hangarPower(restored).loadMult, 1);
});

test('malformed hangar contents, impossible gear, references, jumps, currencies and histories are rejected by the host bridge', () => {
  const valid = stocked(11);
  G.wish(valid, 10, 'mars'); mountPart(valid);
  const core = directed(valid, 'drive'); G.equipCore(valid, core.id); G.upgradeCore(valid, core.id, 4);
  G.summon(valid);
  for (const damage of [
    h => { h.wallet.ember = -1; }, h => { h.wallet.dust = 1.5; }, h => { h.wallet.seal = Infinity; },
    h => { h.crew.cen = 7; }, h => { h.crew.ghost = 1; }, h => { h.shards.lin = 4; },
    h => { h.limited.pity = 80; }, h => { h.limited.losses = 3; }, h => { h.standard.guarantee = true; },
    h => { h.banner = 'bad'; }, h => { h.history[0].n++; }, h => { h.history[0].id = '<i>'; },
    h => { h.rng.core.seed = 2 ** 32; }, h => { delete h.rng.wish; }, h => { h.trials = ['ice', 'ice']; },
    h => { h.parts.freight.tower = 0; }, h => { h.gear.tower.level = 16; }, h => { h.gear.tower.chip = 'no'; },
    h => { h.gear.tower.bless = 33; }, h => { h.gear.engine.amp = 2; }, h => { h.cores[0].level = 21; },
    h => { h.equipped.bus = 1; }, h => { h.equipped.drive = 200; }, h => { h.cores[1].id = 1; },
    h => { h.cores[0].subs[1].key = 'crit'; }, h => { h.cores[0].main = 'anti'; },
    h => { h.cores[0].subs[2].rolls.push(10); }, h => { h.cores[0].subs[0].rolls[0] = 777; },
    h => { h.cores[0].locked = 1; }, h => { h.cores[0].set = '__proto__'; }, h => { h.extra = {}; }
  ]) {
    const broken = plain(valid); damage(broken.hangar);
    const raw = G.encode(broken);
    assert.throws(() => G.decode(raw), undefined, String(damage));
    const host = harness(); host.send('init', { data: raw }); host.tick(); host.send('leave');
    assert.deepEqual(host.kinds(), ['hello', 'failed']);
    assert.equal(host.reads, 0);
  }
});

test('full warehouse plus capped history fits both archive readers, flushes once and survives the embedded round trip', t => {
  const s = stocked(5);
  for (let i = 0; i < 50; i++) G.wish(s, 10, 'mars');
  for (let i = 0; i < G.CORE_LIMIT; i++) {
    const c = G.summon(s).core;
    assert.ok(G.upgradeCore(s, c.id, 20)); G.lockCore(s, c.id); G.equipCore(s, c.id);
  }
  s.log = Array.from({ length: 32 }, () => ({ at: 0, text: '测'.repeat(240) }));
  const raw = G.encode(s), bytes = Buffer.byteLength(raw);
  assert.ok(bytes < 65536 && bytes < G.SAVE_LIMIT);
  const archiveSource = readFileSync(new URL('../apps/desktop/src/arcade-archive.js', import.meta.url), 'utf8');
  const archive = new vm.Script(archiveSource + '\n;ArcadeArchive').runInNewContext({}, { timeout: 2000 });
  assert.equal(archive.validateEntry('spaceport', raw).data.hangar.cores.length, G.CORE_LIMIT);
  const host = harness(); host.send('init', { data: raw }); host.send('leave');
  assert.deepEqual(host.kinds(), ['hello', 'ready', 'save', 'left']);
  const saved = host.events.find(e => e.kind === 'save').data;
  assert.deepEqual(plain(G.decode(saved).hangar), plain(s.hangar));
  assert.ok(archive.validateEntry('spaceport', saved));
  assert.throws(() => G.decode(' '.repeat(G.SAVE_LIMIT + 1) + raw), /过大/);
  assert.throws(() => G.decode({ ...JSON.parse(raw), padding: 'x'.repeat(G.SAVE_LIMIT) }), /过大/);
  assert.throws(() => G.encode({ ...s, padding: 'x'.repeat(G.SAVE_LIMIT) }), /过大/);
  assert.throws(() => archive.validateEntry('spaceport', ' '.repeat(360001) + raw));
  t.diagnostic(`full save · ${raw.length} UTF-16 units, ${bytes} UTF-8 bytes, ${s.hangar.history.length} wishes, ${G.CORE_LIMIT} max-level cores`);
});

test('rank six and five-piece breakpoints change windows, logistics, recovery and relay cash flow without bypassing Heat', () => {
  const s = stocked(11), h = s.hangar;
  s.heat = G.ASCENSION_MUTATORS.map(m => m.id);
  const base = G.timing(s);
  s.clock = base.duration + 1;
  assert.equal(G.readiness(s).key, 'window');
  h.crew.wen = h.crew.lin = 6;
  assert.equal(G.timing(s).duration, base.duration + 9);
  for (const slot of G.GEAR_SLOTS) mountPart(s, slot.id, 'orbit');
  assert.equal(G.timing(s).duration, base.duration + 13);
  assert.ok(G.readiness(s).ok);
  s.clock = G.timing(s).duration + 1;
  assert.equal(G.readiness(s).key, 'window', 'strict Heat still forbids a closed window');
  s.clock = 0;
  for (const slot of G.GEAR_SLOTS) mountPart(s, slot.id, 'freight');
  h.crew.lu = h.crew.yan = 6; s.mode = 'heavy'; s.catchMeter = .99;
  fullStock(s);
  const quote = G.conditions(s), free = G.conditions({ ...s, catchMeter: 0 });
  assert.ok(quote.caught && quote.wear < free.wear);
  assert.equal(quote.returns.payload, 3);
  assert.ok(G.launch(s));
  assert.equal(s.stock.payload, G.CAPS.payload - quote.demand.payload + 3);

  const ice = stocked(11);
  ice.active = 'europa'; ice.stations.europa.ports = ice.levels.chill = 1;
  ice.hangar.crew.su = 6; ice.pressure = true;
  for (const slot of G.GEAR_SLOTS) mountPart(ice, slot.id, 'frost');
  assert.equal(G.production(ice).fuel, G.production({ ...ice, pressure: false }).fuel);
  readyFlight(ice);
  assert.equal(ice.stock.cryo, G.CAPS.cryo - 6 + 2);

  const deep = stocked(11);
  deep.active = 'proxima'; deep.stations.proxima.ports = deep.levels.ring = deep.levels.relay = 1;
  const channels = G.conditions(deep).channels;
  Object.assign(deep.hangar.crew, { bridge: 6, nova: 6, qi: 6, yu: 6 });
  deep.catchMeter = .99;
  const before = G.conditions(deep);
  assert.equal(before.channels, channels + 1);
  assert.equal(before.returns.anti, 2);
  const event = readyFlight(deep);
  assert.equal(event.deferred, Math.round((event.paid + event.deferred) * .35));
  assert.equal(deep.stock.anti, G.CAPS.anti - before.demand.anti + 2);
});

test('an empty career funds its first ten, a pillar, a real engraving and core upgrades without a grant or clock skip', t => {
  const s = G.fresh(11), h = s.hangar;
  let firstTen = 0, pillar = 0;
  while (s.clock < 600 && s.flights < 12) {
    resolve(s, 'heavy');
    if (!s.jobs.length) G.accept(s, 'launch');
    if (s.wear >= G.OVERHAUL && !s.service) G.repair(s);
    if (G.readiness(s).ok) {
      const flight = G.launch(s);
      assert.ok(flight);
      resolve(s, 'heavy');
      if (!firstTen && G.wishesAvailable(h) >= 10) {
        assert.ok(G.wish(s, 10, 'mars')); firstTen = s.flights;
      }
      if (h.wallet.beacon) {
        const drop = G.summon(s);
        pillar++;
        if (!h.gear[drop.slot].set) assert.ok(G.inherit(s, drop.slot, drop.set));
        if (!h.equipped[drop.core.slot]) assert.ok(G.equipCore(s, drop.core.id));
      }
    }
    G.step(s, 1);
  }
  assert.equal(s.flights, 12); assert.ok(firstTen > 0 && firstTen <= 8); assert.equal(pillar, 4);
  const slot = G.GEAR_SLOTS.find(slot => h.gear[slot.id].set).id;
  const before = G.hangarPower(s).loadMult;
  assert.ok(G.enhance(s, slot).success);
  assert.ok(G.hangarPower(s).loadMult > before);
  assert.ok(G.upgradeCore(s, h.cores[0].id, 4));
  assert.doesNotThrow(() => G.decode(G.encode(s)));
  t.diagnostic('no grants · first ten at flight ' + firstTen + ', pillars ' + pillar + ' by flight 12');
});
