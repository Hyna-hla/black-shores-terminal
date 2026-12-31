import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const entry = new URL('../assets/atlas/pier/frontier.html', import.meta.url);
const html = readFileSync(entry, 'utf8').replace(/\r\n?/g, '\n');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const context = vm.createContext({ atob, TextDecoder }, { codeGeneration: { strings: false, wasm: false } });
const { G, bridge } = new vm.Script(scripts.slice(0, 2).join('\n') + '\n;({G:Frontier,bridge:PierLink})')
  .runInContext(context, { timeout: 2500 });
const now = 1800000000000;
const fresh = (seed = 43) => G.fresh(now, seed);
const plain = value => JSON.parse(JSON.stringify(value));
const clone = state => G.decode(JSON.stringify(state), now);
const sum = list => list.reduce((a, b) => a + b, 0);
const sha = str => "'sha256-" + createHash('sha256').update(str).digest('base64') + "'";
function finite(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), path + ' is ' + value);
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) finite(v, path + '.' + k);
  }
}
function near(a, b, tolerance = 1e-7) {
  assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`);
}
function stock(front = G.LAST) {
  const s = fresh();
  Object.assign(s, { front, credits: 20000000, stardust: 200000, warpCores: 999 });
  for (let i = 0; i <= front; i++) {
    Object.assign(s.planets[i], { discovered: true, colonists: 10 + i, beaconLv: 2, drillLv: 1 });
  }
  assert.ok(G.navigate(s, Math.min(G.LAST, front + 1)));
  G.award(s);
  return s;
}
function maxEngines(s) {
  for (const c of G.CORES) s.upgrades[c.id] = c.max;
  G.award(s);
}
function choose(s, school = 'pulse') {
  const { options } = s.drafts[0];
  assert.equal(options.length, 3);
  assert.equal(new Set(options).size, 3);
  assert.ok(new Set(options.map(id => G.CARD[id].school)).size >= 2);
  const card = options.find(id => G.CARD[id].school === school) || options[0];
  assert.ok(G.choose(s, card));
  return card;
}
// Run the same burn, transfer, encounter, coasting and touchdown functions as the UI.
// The pilot only sees the timing window. No altitude or resource is assigned in flight.
function fly(s, { quality = 'insane', gates = true, school = 'pulse', dt = 1 / 60, resolve = true } = {}) {
  if (!s.flight) assert.ok(G.launch(s));
  const trace = [], offers = [];
  for (let tick = 0; tick < 8000 && !s.result; tick++) {
    if (s.drafts.length) {
      offers.push(s.drafts[0].source);
      choose(s, school);
      continue;
    }
    const f = s.flight, zone = G.windowFor(s);
    const timing = { early: .19, good: zone.center - zone.width - .1,
      perfect: zone.center - (zone.width + zone.inner) / 2, insane: zone.center, timeout: 2 };
    const target = typeof quality === 'number' ? quality : timing[quality];
    const gate = f.phase === 'gate' && f.progress >= (gates ? zone.center : .1);
    if (f.phase === 'burn' && f.progress >= target || gate) {
      const n = G.separate(s);
      if (n) trace.push(n);
    }
    const notice = G.step(s, dt);
    if (notice) trace.push(notice);
    if (s.flight) {
      assert.ok(Number.isFinite(f.velocity) && f.velocity >= 0);
      assert.ok(f.alt >= f.from && f.alt <= f.to + 1e-5, 'vehicle outside the active leg');
      assert.ok(f.impulse >= 0 && Number.isFinite(f.impulse));
    }
  }
  assert.ok(s.result, 'the flight terminates');
  const result = plain(s.result);
  if (resolve) {
    G.dismiss(s);
    if (s.drafts.length) {
      offers.push(s.drafts[0].source);
      choose(s, school);
    }
  }
  finite(s);
  return { ...result, trace, offers };
}
function spendOnEngines(s) {
  for (let i = 0; i < 80; i++) {
    const next = ['stageLv', 'boosterLv'].map(id => ({ id, ...G.quote(s, id) }))
      .filter(q => q.n).sort((a, b) => a.cost - b.cost)[0];
    if (!next || !G.upgrade(s, next.id)) break;
  }
}

test('offline document pins the exact script and style bytes, with no network, eval or handler attributes', () => {
  assert.doesNotMatch(html, /(?:https?|wss?|ftp):\/\/|\b(?:src|href)\s*=\s*["']\s*\/\/|@import\b/i);
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=|<link\b|<(?:img|video|audio|object|iframe|embed|source)\b/i);
  assert.doesNotMatch(html, /\bon(?:click|load|error|keydown|change|pointerdown)\s*=|javascript\s*:/i);
  assert.doesNotMatch(scripts.join('\n'), /\b(?:fetch|eval|import|Function|WebSocket|Worker|EventSource|XMLHttpRequest)\s*\(|sendBeacon\s*\(/);
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.doesNotMatch(style, /\burl\s*\(|@font-face/);
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
  assert.ok(csp && html.indexOf(csp) < html.indexOf('<style>'));
  assert.doesNotMatch(csp, /unsafe-|data:|https?:/);
  const directives = Object.fromEntries(csp.split(';').map(p => p.trim().split(/\s+/, 2)).filter(([k]) => k));
  for (const key of ['default-src', 'connect-src', 'img-src', 'object-src', 'worker-src', 'frame-src',
    'script-src-attr', 'style-src-attr', 'form-action', 'base-uri']) assert.equal(directives[key], "'none'", key);
  assert.equal(scripts.length, html.match(/<script\b/gi).length);
  assert.ok(scripts.length >= 3);
  scripts.forEach((src, i) => new vm.Script(src, { filename: 'frontier-' + i + '.js' }));
  assert.deepEqual(csp.match(/script-src\s+([^;]+)/)[1].split(/\s+/), scripts.map(sha));
  assert.equal(directives['style-src'], sha(style));
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
  assert.match(html, /AudioContext/);
  assert.match(html, /setTargetAtTime/);
});

test('registries preserve the ten historical stops and all ids refer to playable content', () => {
  for (const list of [G.EXPANSIONS, G.PLANETS, G.COSMIC_STRATA, G.MODULES, G.ORBIT_DRAFTS,
    G.THREAT_MUTATORS, G.WARP_TECHS, G.MEDALS]) {
    assert.ok(list.every(row => row.name && row.id !== undefined));
    assert.equal(new Set(list.map(row => row.id)).size, list.length);
  }
  assert.deepEqual(plain(G.PLANETS.slice(0, 10).map(x => x.altitude)),
    [0, 1420, 3400, 9200, 25000, 68000, 185000, 500000, 1360000, 3700000]);
  for (const [i, p] of G.PLANETS.entries()) {
    assert.equal(p.id, i);
    assert.ok(G.EXPANSIONS.some(e => e.id === p.expansion));
    assert.ok(p.events.every(id => id === 'cryo' || G.EVENTS[id]));
    if (!i) continue;
    const prev = G.PLANETS[i - 1];
    assert.ok(prev.altitude < p.altitude && prev.need < p.need && prev.rate < p.rate);
    assert.ok(p.need - prev.need <= 100 && p.rate / prev.rate <= 1.2);
  }
  for (const m of G.MODULES) {
    assert.ok(G.SLOTS[m.slot] && G.PLANETS[m.unlock]);
    assert.ok(Object.keys(m.fx).length);
  }
  for (const tech of G.WARP_TECHS) {
    const seen = new Set([tech.id]);
    let row = tech;
    while (row.requires) {
      assert.ok(!seen.has(row.requires) && G.TECH[row.requires]);
      seen.add(row.requires);
      row = G.TECH[row.requires];
    }
  }
});

test('six ledger axes rise smoothly, source totals match and no axis escapes its asymptote', () => {
  const s = stock();
  let previous = G.ledger(s);
  assert.equal(previous.rows.length, 6);
  for (let level = 0; level <= 40; level++) {
    for (const c of G.CORES) s.upgrades[c.id] = G.clamp(level, c.min, c.max);
    for (const t of G.WARP_TECHS) s.warpTechs[t.id] = Math.min(t.max, level);
    for (const m of G.MODULES) s.modulesOwned[m.id] = Math.min(5, level);
    if (level > 0) s.medals = Object.fromEntries(G.MEDALS.map(m => [m.id, true]));
    const l = G.ledger(s);
    for (const a of l.rows) {
      near(sum(a.parts), a.total);
      assert.ok(a.value >= previous[a.id] && a.value < 1 + a.cap);
      assert.ok(a.value < 4 && a.value >= 1);
      near(a.value, l[a.id]);
    }
    finite([l, G.ship(s), G.rates(s)]);
    previous = l;
  }
  for (const c of G.CORES) {
    let prior = 0;
    for (let i = c.min; i < c.max; i++) {
      const cost = G.costAt(c.id, i);
      assert.ok(cost > prior && (!prior || cost / prior < 1.14));
      prior = cost;
    }
  }
  const beginner = fresh();
  for (let i = 0; i < 12; i++) {
    G.accrue(beginner, 1);
    assert.ok(G.ledger(beginner).rows.every(a => a.value < 1.12));
  }
  assert.ok(beginner.credits < 46);
});

test('individual modules, bulk buys, presets and colony construction debit exactly once', () => {
  const s = stock();
  const before = s.credits, quote = G.quote(s, 'stageLv', 5);
  assert.equal(quote.n, 5);
  assert.ok(G.upgrade(s, 'stageLv', 5));
  near(before - s.credits, quote.cost);
  assert.equal(s.upgrades.stageLv, 6);
  assert.ok(G.preset(s, 0, true));
  for (const m of G.MODULES) {
    const prices = [];
    while (s.modulesOwned[m.id] !== 5) {
      const cost = G.moduleCost(s, m.id), prior = s.stardust, old = s.modulesOwned[m.id];
      assert.ok(G.buyModule(s, m.id));
      if (old !== undefined) prices.push(cost);
      assert.equal(prior - s.stardust, cost);
      finite(G.ledger(s));
    }
    assert.equal(G.buyModule(s, m.id), false);
    assert.ok(prices.every((n, i) => !i || prices[i - 1] < n));
    assert.ok(G.equip(s, m.id));
    assert.ok(G.loadout(s).includes(m.id));
    if (m.slot === 'prototype') assert.ok(G.equip(s, m.id));
  }
  assert.ok(G.preset(s, 0, false));
  assert.equal(s.equipped.nozzle, 'nozzle_std');
  const empty = fresh();
  assert.equal(G.upgrade(empty, 'stageLv', 40), false);
  assert.equal(G.equip(empty, 'dark_drive'), false);
  assert.equal(G.buyModule(empty, 'cryo_core'), false);
  assert.equal(G.build(empty, 1, 'beaconLv'), false);
  for (const p of G.PLANETS) {
    for (const id of Object.keys(G.BUILDINGS)) {
      let last = 0;
      while (s.planets[p.id][id] < G.building(s, p.id, id).max) {
        const b = G.building(s, p.id, id), old = G.rates(s);
        assert.ok(b.cost > last);
        last = b.cost;
        s[b.type] = G.MAX;
        assert.ok(G.build(s, p.id, id));
        assert.equal(s[b.type], G.MAX - b.cost);
        const next = G.rates(s);
        assert.ok(next.credits >= old.credits && next.dust >= old.dust);
      }
      assert.equal(G.build(s, p.id, id), false);
    }
  }
  finite(s);
});

test('offline settlement has 2–8 hour hard limits, balance caps and a monotonic high-water timestamp', () => {
  for (const level of [0, 1, 2, 3]) {
    const s = stock(5);
    s.warpTechs.battery = level;
    const r = G.rates(s), before = s.credits, future = now + 86500000;
    const report = G.offline(s, future);
    assert.equal(report.time, (2 + level * 2) * 3600);
    assert.ok(report.capped);
    near(s.credits - before, r.credits * report.time * .55);
    near(report.dust, r.dust * report.time * .55);
    const after = s.credits;
    G.offline(s, now - 8000000);
    G.stamp(s, now);
    assert.equal(s.lastTickAt, future);
    G.offline(s, future);
    assert.equal(s.credits, after);
    near(G.offline(s, future + 1000).credits, r.credits * .55);
  }
  const s = stock();
  s.credits = s.stardust = G.MAX - .01;
  G.offline(s, now + 1e13);
  G.accrue(s, 1e50);
  assert.equal(s.credits, G.MAX);
  assert.equal(s.stardust, G.MAX);
  finite(s);
});

test('v1 JSON and SFA_V1 codes migrate hardware, routes, bases, statistics and settings', () => {
  const old = {
    version: 1, credits: 4500, stardust: 76, warpCores: 9, lastTickAt: now - 900000,
    upgrades: { stageLv: 17, crewLv: 8, boosterLv: 4, scannerLv: 5 },
    soundOn: false, skinOverrideMk: 2, activePresetIdx: 1, activeBasePlanetId: 2,
    modulesOwned: { nozzle_ion: 3, inter_mag: 4, pod_colony: 2, avio_ai: 1 },
    equipped: { nozzle: 'nozzle_ion', interstage: 'inter_mag', payload: 'pod_colony', avionics: 'avio_ai' },
    presets: [{ map: { nozzle: 'nozzle_ion' } }, { map: { avionics: 'avio_ai' } }, { map: {} }],
    planets: { 0: { discovered: true, colonists: 16 }, 2: { discovered: true, colonists: 22, beaconLv: 2, drillLv: 2 } },
    stats: { totalLaunches: 112, prestigeCount: 2, careerBestAltitude: 3800000 },
    medals: { m_mars: true }, strataXp: { st_karman: 100 }, warpTechs: { wt_thrust: 4 }
  };
  const raw = JSON.stringify(old);
  for (const input of [raw, 'SFA_V1_' + Buffer.from(raw).toString('base64')]) {
    const s = G.decode(input, now);
    assert.equal(s.version, 2);
    assert.equal(s.front, 2);
    assert.equal(s.target, 3);
    assert.equal(s.activeBasePlanetId, 2);
    assert.equal(s.planets[1].colonists, 0);
    assert.equal(s.planets[2].drillLv, 2);
    assert.equal(s.stats.totalLaunches, 112);
    assert.equal(s.strataXp.st_karman, 100);
    assert.equal(s.modulesOwned.nozzle_ion, 3);
    assert.equal(s.warpTechs.wt_thrust, 4);
    assert.equal(s.presets[1].avionics, 'avio_ai');
    assert.equal(s.soundOn, false);
    assert.equal(G.offline(s, now).time, 900);
    assert.deepEqual(plain(clone(s)), plain(s));
  }
  assert.throws(() => G.decode('{"version":99}', now));
  assert.throws(() => G.decode('broken', now));
});

test('hostile numeric inputs and foreign content cannot poison a restored world or a timing window', () => {
  const raw = stock();
  Object.assign(raw, { credits: Infinity, stardust: 1e200, warpCores: NaN, threat: 900, target: -90,
    seed: -4, lastTickAt: -1, traits: ['constructor', 'lens', 'lens', 'not-a-card', 'mind'] });
  Object.assign(raw.upgrades, { stageLv: -17, boosterLv: 1e100, crewLv: Infinity });
  raw.equipped.avionics = 'nozzle_std';
  raw.equipped.prototype = ['nozzle_std', 'ghost'];
  raw.modulesOwned.example = 500;
  raw.stats.totalInsane = Infinity;
  raw.planets[0].colonists = 1e150;
  raw.warpTechs.battery = 999;
  raw.drafts.push({ source: 'bogus', options: ['lens', 'lens', 'lens'] });
  raw.flight = { phase: 'gate', stage: 1e200, eventIndex: 500 };
  const s = G.restore(raw, now);
  finite(s);
  assert.equal(s.credits, 45);
  assert.equal(s.stardust, G.MAX);
  assert.equal(s.threat, 10);
  assert.equal(s.warpTechs.battery, 3);
  assert.equal(G.offline(s, now).time, 0);
  assert.equal(s.equipped.avionics, 'avio_std');
  assert.equal(s.equipped.prototype.length, 0);
  assert.equal(s.modulesOwned.example, undefined);
  assert.deepEqual(plain(s.traits), ['lens']);
  assert.equal(s.drafts.length, 0);
  assert.equal(s.flight, null);
  assert.ok(G.launch(s));
  G.step(s, Infinity);
  G.step(s, NaN);
  finite([s, G.windowFor(s), G.ledger(s), G.ship(s), G.rates(s)]);
});

test('the timing curve rewards precise staging, breaks streaks and never rewards an expired burn as manual', () => {
  const results = ['early', 'good', 'perfect', 'insane'].map(quality => fly(fresh(25), { quality }));
  for (let i = 1; i < results.length; i++) {
    assert.ok(results[i].impulse > results[i - 1].impulse);
    assert.ok(results[i].credits > results[i - 1].credits);
  }
  assert.equal(results[1].success, false);
  assert.ok(results[2].success && results[3].success);
  assert.ok(results[3].impulse > results[2].impulse * 1.12);
  assert.deepEqual(results[3].history, ['insane', 'insane', 'insane']);
  assert.equal(results[3].offers.length, 2);
  const timeout = fly(fresh(), { quality: 'timeout' });
  assert.equal(timeout.reason, '燃烧超时');
  assert.equal(timeout.success, false);
  const s = fresh();
  G.launch(s);
  s.flight.progress = .851;
  G.separate(s);
  assert.equal(s.flight.combo, 1);
  assert.equal(G.separate(s), null, 'duplicate press between stages');
  while (s.flight.phase !== 'burn') G.step(s, .02);
  s.flight.progress = .28;
  G.separate(s);
  assert.equal(s.flight.combo, 0);
  const high = fly(fresh(25), { quality: 'insane', dt: 1 / 144 });
  near(high.impulse, results[3].impulse, .02);
});

test('every experimental card is reachable; offers are unique, gated, reproducible and bounded', () => {
  assert.ok(G.ORBIT_DRAFTS.length >= 24);
  const common = G.ORBIT_DRAFTS.filter(c => !c.rare);
  assert.ok(common.length >= 24);
  for (const school of G.SCHOOLS) assert.ok(common.filter(c => c.school === school.id).length >= 6);
  const s = fresh(), seen = new Set();
  for (let i = 0; i < 600; i++) {
    if (i === 300) s.warpTechs.rare = 1;
    assert.ok(G.offer(s, 'signal'));
    assert.equal(G.offer(s, 'duplicate'), false);
    const opts = s.drafts[0].options;
    assert.equal(new Set(opts).size, 3);
    assert.ok(opts.every(id => !s.traits.includes(id)));
    if (i < 300) assert.ok(opts.every(id => !G.CARD[id].rare));
    for (const id of opts) seen.add(id);
    if (i === 0) assert.deepEqual(plain(clone(s).drafts), plain(s.drafts));
    assert.equal(G.choose(s, 'missing'), false);
    assert.ok(G.choose(s, opts[0], i % G.MAX_TRAITS));
    assert.ok(s.traits.length <= G.MAX_TRAITS);
    assert.equal(new Set(s.traits).size, s.traits.length);
    finite(G.ledger(s));
  }
  assert.equal(seen.size, G.ORBIT_DRAFTS.length);
});

test('four schools affect the actual timing, carry capacity, correction and recovery paths', () => {
  const base = fresh(), pulse = fresh(), mass = fresh(), ai = fresh(), salvage = fresh();
  pulse.traits = ['lens', 'needle', 'metronome', 'echo'];
  mass.traits = ['ballast', 'ark', 'forge', 'seeds'];
  ai.traits = ['clock', 'foil', 'backup', 'broker'];
  salvage.traits = ['net', 'boil', 'reserve', 'reflight'];
  assert.ok(G.ship(mass).thrust > G.ship(base).thrust);
  assert.ok(G.ship(mass).crew > G.ship(base).crew);
  assert.ok(G.rates(ai).credits > G.rates(base).credits);
  assert.ok(G.ledger(salvage).salvage > G.ledger(base).salvage);
  for (const s of [base, pulse, ai]) G.launch(s);
  assert.ok(G.windowFor(pulse).inner > G.windowFor(base).inner * 1.3);
  assert.ok(G.windowFor(ai).duration > G.windowFor(base).duration);
  assert.ok(fly(pulse).impulse > fly(base).impulse);
  const protectedFlight = fly(ai, { quality: 'timeout' });
  assert.deepEqual(protectedFlight.history, ['perfect', 'perfect', 'miss']);
  const failed = fly(salvage, { quality: 'good' });
  assert.ok(!failed.success && salvage.reserve > .25);
  const reserve = salvage.reserve;
  assert.ok(G.launch(salvage));
  near(salvage.flight.spentReserve, reserve);
  assert.equal(salvage.reserve, 0);
  assert.ok(fly(salvage, { quality: 'good' }).impulse > failed.impulse);
});

test('a mid-flight draft freezes fuel and survives save, selection, resume and touchdown exactly once', () => {
  let s = fresh();
  G.launch(s);
  for (let i = 0; i < 1100 && !s.drafts.length; i++) {
    if (s.flight.phase === 'burn' && s.flight.progress >= .85) G.separate(s);
    G.step(s, 1 / 60);
  }
  assert.equal(s.drafts.length, 1);
  const frozen = JSON.stringify(s.flight);
  G.step(s, 1);
  assert.equal(G.separate(s), null);
  assert.equal(G.upgrade(s, 'stageLv'), false);
  assert.equal(JSON.stringify(s.flight), frozen);
  const original = s;
  s = clone(s);
  assert.deepEqual(plain(s.drafts), plain(original.drafts));
  choose(original);
  choose(s);
  const first = fly(original, { resolve: false }), restored = fly(s, { resolve: false });
  assert.deepEqual(plain(first), plain(restored));
  assert.ok(restored.first);
  s = clone(s);
  assert.ok(s.result && s.drafts.length === 1);
  const credited = s.credits;
  assert.ok(G.dismiss(s));
  assert.equal(G.dismiss(s), false);
  choose(s);
  assert.equal(s.credits, credited);
  assert.equal(s.target, 2);
});

test('ascension pays the old threat only, resets the run and keeps the permanent tech tree and inventory', () => {
  const blocked = stock(2);
  assert.equal(G.singularities(blocked), 0);
  assert.equal(G.ascend(blocked, 10, now), false);
  const s = stock(9);
  s.traits = ['lens', 'reserve'];
  s.strataXp.st_karman = 100;
  s.stats.careerBestAltitude = s.stats.bestAltitude = G.PLANETS[9].altitude;
  assert.equal(G.research(s, 'rack'), false);
  for (const id of ['wt_thrust', 'wt_start_stage', 'rack', 'wt_colony', 'wt_dome', 'station',
    'battery', 'wt_blade', 'rare', 'resonance']) assert.ok(G.research(s, id), id);
  assert.equal(G.research(s, 'rare'), false);
  assert.ok(G.buyModule(s, 'avio_ai') && G.equip(s, 'avio_ai'));
  const tech = plain(s.warpTechs), gain = G.singularities(s), balance = s.warpCores, dust = s.stardust;
  assert.equal(G.ascend(s, 11, now), false);
  assert.equal(G.ascend(s, 10, now), gain);
  assert.equal(s.warpCores, balance + gain);
  assert.equal(s.stardust, dust);
  assert.equal(s.threat, 10);
  assert.equal(s.stats.bestAltitude, 0);
  assert.equal(s.stats.careerBestAltitude, 3700000);
  assert.equal(s.stats.prestigeCount, 1);
  assert.equal(s.front, 0);
  assert.equal(s.traits.length, 0);
  assert.equal(s.upgrades.stageLv, 3);
  assert.equal(s.equipped.avionics, 'avio_ai');
  assert.ok(s.medals.m_omega && s.medals.m_prestige_1);
  assert.equal(s.strataXp.st_karman, 100);
  assert.deepEqual(plain(s.warpTechs), tech);
  assert.equal(G.rackSize(s), 2);
  assert.equal(G.ascend(s, 0, now), false);
  maxEngines(s);
  assert.ok(fly(s).success);
  assert.equal(s.planets[1].drillLv, 1);
  assert.equal(s.planets[1].domeLv, 1);
  assert.equal(s.planets[1].beaconLv, 1);
});

test('all eleven threat settings change the active mission, including flares, heat failure and yaw', () => {
  let lastPay = -1;
  const runs = [];
  for (let level = 0; level <= 10; level++) {
    const s = stock(9);
    s.threat = level;
    const pay = G.singularities(s);
    assert.ok(pay > lastPay);
    lastPay = pay;
    G.launch(s);
    s.flight.stage = 1;
    s.flight.progress = .5;
    const z = G.windowFor(s);
    runs.push({ ...z, m: G.mission(s), v: G.ship(s), shield: s.flight.shield });
    assert.equal(z.flare, level >= 3);
    assert.equal(G.mission(s).events.includes('yaw'), level >= 6);
  }
  assert.ok(runs[1].width < runs[0].width);
  assert.ok(runs[2].m.need > runs[1].m.need);
  assert.equal(runs[4].shield, 2);
  assert.ok(runs[5].v.thrust < runs[4].v.thrust);
  assert.ok(runs[7].duration < runs[6].duration);
  assert.ok(runs[8].m.need > runs[7].m.need);
  assert.equal(runs[9].shield, 1);
  assert.notEqual(runs[10].center, runs[9].center);
  const s = fresh();
  s.threat = 9;
  assert.equal(fly(s, { quality: 'early' }).reason, '热盾失效');
});

test('campaign simulation buys upgrades solely from flight rewards and reaches both DLC chains', () => {
  function campaign(quality) {
    const s = fresh(), route = [], events = new Set();
    while (s.front < G.LAST && s.stats.totalLaunches < 140) {
      spendOnEngines(s);
      const r = fly(s, { quality });
      for (const n of r.trace) if (n.kind === 'beat') events.add(n.id);
      if (r.first) route.push([s.front, s.stats.totalLaunches]);
      assert.ok(G.ledger(s).rows.every(a => a.value < 4));
    }
    assert.equal(s.front, G.LAST);
    assert.equal(route.length, G.LAST);
    assert.deepEqual([...events].sort(), ['ice', 'pulse', 'sling']);
    assert.ok(s.planets.every(p => p.discovered && p.colonists && p.beaconLv));
    return s.stats.totalLaunches;
  }
  const expert = campaign('insane'), steady = campaign('perfect'), ordinary = campaign('good');
  assert.ok(expert <= steady && steady < ordinary, JSON.stringify({ expert, steady, ordinary }));
  assert.ok(expert >= G.LAST && ordinary < 140);
});

test('DLC rhythm actions, cold boost, orbital assist, prototypes and endless chains all have outcomes', () => {
  assert.ok(G.EXPANSIONS.length >= 3);
  for (const id of ['ice', 'dark']) {
    const planets = G.PLANETS.filter(p => p.expansion === id);
    assert.ok(planets.length >= 3);
    assert.ok(G.MODULES.filter(m => m.slot === 'prototype' && planets.some(p => p.id === m.unlock)).length >= 2);
  }
  for (const [target, id, beats] of [[10, 'ice', 2], [11, 'ice', 2], [13, 'sling', 1], [14, 'pulse', 3]]) {
    const s = stock(target - 1);
    maxEngines(s);
    const lost = clone(s), good = fly(s), bad = fly(lost, { gates: false });
    assert.ok(good.success && good.impulse > bad.impulse);
    assert.equal(good.trace.filter(n => n.id === id && n.kind === 'beat' && n.hit).length, beats);
    assert.ok(good.credits > bad.credits);
    if (target === 11) assert.ok(good.trace.some(n => n.kind === 'cryo'));
  }
  const ice = stock(11);
  maxEngines(ice);
  assert.ok(G.buyModule(ice, 'ice_cowl') && G.equip(ice, 'ice_cowl'));
  assert.ok(G.buyModule(ice, 'cryo_core'));
  assert.equal(G.equip(ice, 'cryo_core'), false, 'one rack by default');
  const hits = fly(ice, { gates: false }).trace.filter(n => n.kind === 'beat' && n.corrected);
  assert.equal(hits.length, 1);
  const locked = stock(14);
  assert.equal(G.navigate(locked, 15, 'endless'), false);
  const s = stock();
  maxEngines(s);
  assert.ok(G.navigate(s, G.LAST, 'endless'));
  assert.ok(G.buyModule(s, 'dark_drive') && G.equip(s, 'dark_drive'));
  s.traits = ['lens', 'needle', 'metronome', 'echo', 'ballast', 'forge', 'capillary', 'well'];
  let lastKm = 0;
  for (let i = 1; i <= 12; i++) {
    const result = fly(s, { resolve: false });
    assert.ok(result.success);
    assert.equal(s.stats.endlessBest, i);
    assert.ok(result.peak > lastKm);
    lastKm = result.peak;
    G.dismiss(s, i < 12);
    if (i < 12) assert.equal(s.flight.wave, i);
  }
  assert.ok(G.idle(s));
  assert.ok(G.mission(s, 100000).need < 1100);
  assert.equal(clone(s).stats.endlessBest, 12);
});

test('repeat flights can resupply a colony, run a harder trial and unlock its production bonus only once', () => {
  const s = stock(4);
  maxEngines(s);
  assert.ok(G.navigate(s, 2, 'trial'));
  const before = G.rates(s).sites[2].credits;
  const result = fly(s);
  assert.ok(result.success && result.trial && !result.first);
  assert.ok(s.planets[2].trialCleared);
  assert.ok(G.rates(s).sites[2].credits > before);
  assert.equal(G.navigate(s, 2, 'trial'), false);
  assert.equal(G.navigate(s, 6), false);
  assert.ok(G.navigate(s, 2));
  assert.equal(s.activeBasePlanetId, 1);
  const repeat = fly(s);
  assert.equal(repeat.offers.length, 0);
  assert.ok(s.planets[2].colonists <= G.cap(s, 2));
});

function fakeWindow(embedded, initial = {}) {
  const listeners = {}, sent = [], storage = new Map(Object.entries(initial)), ops = [];
  const on = (k, fn) => { (listeners[k] ||= []).push(fn); };
  const emit = (k, ev = {}) => { for (const f of listeners[k] || []) f(ev); };
  const win = {
    addEventListener: on, document: { addEventListener: on, hidden: false },
    localStorage: {
      getItem(k) { ops.push(['get', k]); return storage.get(k) ?? null; },
      setItem(k, value) { ops.push(['set', k]); storage.set(k, value); }
    }
  };
  win.parent = embedded ? { postMessage: msg => sent.push(plain(msg)) } : win;
  const receive = (kind, payload = {}, source = win.parent) => emit('message', {
    source, data: { channel: 'black-shores.pier.v1', kind, ...payload }
  });
  const events = [];
  let state;
  const connection = bridge.mount(win, {
    start(raw) { events.push('start'); state = raw ? G.decode(raw, now) : fresh(); },
    serialize() { return JSON.stringify(state); },
    pause(paused) { events.push(paused ? 'pause' : 'resume'); },
    saved(ok) { events.push(ok ? 'saved' : 'failed'); },
    options(msg) { events.push(msg.soundOn); },
    failed() { events.push('failed'); }
  });
  return { win, sent, emit, receive, storage, ops, events, connection, state: () => state };
}

test('pier.v1 validates the parent, accepts one init, reports actions and flushes the current burn before left', () => {
  const a = fakeWindow(true);
  const kinds = () => a.sent.map(m => m.kind);
  assert.deepEqual(kinds(), ['hello']);
  a.receive('init', {}, {});
  a.receive('init', { channel: 'foreign' });
  a.receive('init', { game: 'foreign' });
  a.connection.progress('launch');
  assert.deepEqual(kinds(), ['hello']);
  const original = stock(3);
  a.receive('init', { data: JSON.stringify(original) });
  a.receive('init', { data: null });
  assert.deepEqual(kinds(), ['hello', 'ready', 'save']);
  assert.equal(a.state().front, 3);
  assert.ok(G.launch(a.state()));
  G.step(a.state(), .04);
  a.connection.progress('launch');
  assert.equal(a.sent.at(-1).action, 'launch');
  a.receive('pause');
  a.receive('pause');
  a.connection.progress('insane');
  assert.equal(a.sent.at(-1).kind, 'save');
  assert.ok(JSON.parse(a.sent.at(-1).data).flight.time > 0);
  a.receive('saved', { ok: false, seq: 2 });
  a.receive('saved', { ok: true, seq: 1 });
  a.receive('options', { soundOn: false });
  a.receive('resume');
  a.receive('saved', { ok: true });
  a.connection.back();
  a.receive('leave');
  assert.deepEqual(kinds().slice(-3), ['back', 'save', 'left']);
  assert.deepEqual(a.events, ['start', 'pause', 'failed', false, 'resume', 'saved', 'pause']);
  assert.ok(a.sent.every(m => m.channel === 'black-shores.pier.v1' && m.game === 'frontier'));
  const last = a.sent.length;
  a.receive('resume');
  a.emit('pagehide');
  a.connection.save();
  assert.equal(a.sent.length, last);
  assert.deepEqual(a.ops, [], 'sandboxed frame must never probe local storage');
});

test('standalone mode keeps the old slot untouched, prefers the new slot and handles page visibility', () => {
  const legacy = JSON.stringify({ ...plain(stock(2)), version: 1 });
  const a = fakeWindow(false, { [bridge.legacy]: legacy });
  assert.equal(a.storage.get(bridge.legacy), legacy);
  assert.equal(JSON.parse(a.storage.get(bridge.key)).version, 2);
  a.win.document.hidden = true;
  a.emit('visibilitychange');
  a.win.document.hidden = false;
  a.emit('visibilitychange');
  a.state().credits = 998;
  a.emit('pagehide');
  assert.ok(a.events.includes('pause') && a.events.includes('resume'));
  assert.equal(a.sent.length, 0);
  const b = fakeWindow(false, Object.fromEntries(a.storage));
  assert.equal(b.state().credits, 998);
  assert.deepEqual(b.ops[0], ['get', bridge.key]);
  assert.equal(b.ops.some(([, key]) => key === bridge.legacy), false);
});

test('endless mode requires signal hits past the first circuit and offers a refit every third leg', () => {
  const s = stock();
  maxEngines(s);
  G.navigate(s, G.LAST, 'endless');
  s.traits = ['lens', 'needle', 'metronome', 'echo', 'ballast', 'forge', 'capillary', 'well'];
  for (let n = 1; n <= 3; n++) {
    const r = fly(s, { resolve: false });
    assert.ok(r.success);
    G.dismiss(s, true);
    assert.equal(s.drafts.length, Number(n === 3));
  }
  assert.equal(G.mission(s, s.flight.wave).required, 1);
  const restored = clone(s);
  assert.deepEqual(plain(restored.drafts), plain(s.drafts));
  choose(restored);
  const miss = fly(restored, { gates: false });
  assert.ok(miss.impulse > miss.need);
  assert.equal(miss.reason, '同步次数不足');
  assert.equal(restored.stats.endlessBest, 3);
  assert.equal(restored.flight, null);
  assert.ok(fly(s).success);
  assert.equal(s.stats.endlessBest, 4);
});

test('manual takeover outperforms an automated rocket, and only equipped hardware can intervene', () => {
  const pilot = stock(1);
  maxEngines(pilot);
  G.buyModule(pilot, 'avio_ai');
  const bare = clone(pilot);
  assert.equal(fly(bare, { quality: 'timeout' }).reason, '燃烧超时');
  assert.ok(G.equip(pilot, 'avio_ai'));
  const hand = clone(pilot);
  hand.assist = false;
  const auto = fly(pilot, { quality: 'timeout' });
  assert.ok(auto.success && auto.history.every(grade => grade === 'perfect'));
  assert.ok(fly(hand).impulse > auto.impulse);
  const backup = fresh();
  backup.traits = ['pilot'];
  assert.ok(fly(backup, { quality: 'timeout' }).history.every(grade => grade === 'good'));
});

test('fractional input and frame stalls cannot award more than one landing or overdraft the player', () => {
  const s = fresh();
  assert.equal(G.navigate(s, 1, 'invalid'), false);
  assert.equal(G.navigate(s, 1.5), false);
  assert.equal(G.choose(s, 'lens'), false);
  assert.equal(G.ascend(s, -1), false);
  const saved = plain(s);
  assert.equal(G.build(s, 0, 'missing'), false);
  assert.equal(G.preset(s, 99, true), false);
  assert.equal(G.upgrade(s, 'stageLv', 1000), false);
  assert.deepEqual(plain(s), saved);
  G.launch(s);
  G.step(s, 999999);
  near(s.flight.time, .05);
  const r = fly(s, { resolve: false });
  assert.ok(r.first);
  const after = plain(s);
  for (let i = 0; i < 20; i++) {
    assert.equal(G.step(s, .02), null);
    assert.equal(G.launch(s), false);
  }
  assert.deepEqual(plain(s), after);
});

// Fleet fixtures use real saved random streams. No draw, drop or upgrade
// function is replaced, including in the worst-case 160-pull sequence.
function resources(s = fresh()) {
  Object.assign(s.fleet, { tickets: 800, beacons: 400, wards: 80, alloy: 6000,
    jewels: 100, flux: 3000, directives: 80 });
  return s;
}
function part(s, set, slot, level = 0, worn = true, chip = '') {
  const p = { set, slot, level, worn, chip, ancient: false, blessing: 0 };
  s.fleet.parts.push(p);
  return G.partKey(set, slot);
}
function tuned(s, slot, set = 'solar', main = G.QUANTUM_SLOTS[slot].mains[0]) {
  const pair = ['crit', 'critDmg', 'twr', 'fuel'].filter(k => k !== main).slice(0, 2);
  const c = G.calibrate(s, set, slot, main, pair);
  assert.ok(c);
  return c;
}

test('warp odds partition the entire roll, including draws 69, 70, 79 and 80', () => {
  assert.equal(G.WARP_BANNERS.length, 3);
  for (const stars of [4, 5]) assert.ok(G.PILOT_CORES.filter(x => x.stars === stars).length >= 6);
  assert.ok(G.PILOT_CORES.filter(x => x.stars === 3).every(x => Object.keys(x.base).every(k => G.CURRENCY[k])));
  for (let n = 1; n <= 80; n++) {
    const { five, four, three } = G.warpOdds(n);
    near(five, n === 80 ? 1 : .006 + Math.max(0, n - 69) * .06);
    near(four, n === 80 ? 0 : .051);
    near(five + four + three, 1);
    assert.ok(three >= 0);
  }
  // The same roll of 0.05729... is blue on #69 and gold on #70.
  for (const [seed, count, stars] of [[1972, 0, 5], [1987, 0, 4], [2119, 68, 3],
    [2119, 69, 5], [2142, 69, 4], [1456, 78, 3], [1456, 79, 5]]) {
    const s = resources();
    s.fleet.rng.wish.seed = seed;
    s.fleet.theme.count = count;
    const [a] = G.wish(s, 'flare', 1);
    assert.equal(G.PILOT[a.id].stars, stars);
    assert.equal(s.fleet.theme.count, stars === 5 ? 0 : count + 1);
  }
});

test('a real 328-draw trace hits 80/160, carries the featured guarantee across themes and captures the third 50/50', () => {
  let s = resources();
  s.fleet.rng.wish.seed = 50;
  const gold = [];
  for (let i = 1; i <= 328; i++) {
    const banner = i <= 80 ? 'flare' : i <= 160 ? 'voyage' : 'flare';
    const [r] = G.wish(s, banner, 1);
    if (G.PILOT[r.id].stars === 5) gold.push([i, r.at, r.source, r.id]);
    if ([80, 160, 225, 293].includes(i)) {
      assert.equal(s.fleet.theme.guaranteed, [80, 225].includes(i));
      assert.equal(s.fleet.theme.losses, i <= 160 ? 1 : 2);
      s = clone(s);
    }
    assert.ok(s.fleet.theme.count < 80);
  }
  assert.deepEqual(gold, [[80, 80, 'miss', 'bulwark'], [160, 80, 'guarantee', 'bulwark'],
    [225, 65, 'miss', 'meridian'], [293, 68, 'guarantee', 'nova'], [328, 35, 'capture', 'nova']]);
  assert.equal(s.fleet.theme.losses, 0);
  assert.equal(s.fleet.history.length, G.HISTORY_LIMIT);
  const theme = plain(s.fleet.theme);
  assert.equal(G.wish(s, 'standard', 10).length, 10);
  assert.equal(s.fleet.standard.total, 10);
  assert.deepEqual(plain(s.fleet.theme), theme);
  s.fleet.theme.losses = 1;
  s.fleet.rng.wish.seed = 1972;
  assert.equal(G.wish(s, 'flare', 1)[0].source, 'up');
  assert.equal(s.fleet.theme.losses, 0);
});

test('normal 50/50 excludes the selected UP on a miss and all permanent items are reachable', () => {
  const s = resources(), got = new Set();
  s.fleet.tickets = 3000;
  for (let i = 0; i < 2000; i++) {
    const [a] = G.wish(s, 'standard', 1);
    got.add(a.id);
  }
  assert.deepEqual(got, new Set(G.PILOT_CORES.map(u => u.id)));
  let wins = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    Object.assign(s.fleet.theme, { count: 79, guaranteed: false, losses: 0 });
    s.fleet.rng.wish.seed = seed;
    const [r] = G.wish(s, 'voyage', 1);
    assert.equal(r.id === 'bulwark', r.source === 'up');
    if (r.source === 'up') wins++;
    else assert.ok(r.source === 'miss' && s.fleet.theme.guaranteed);
  }
  assert.ok(Math.abs(wins - 500) <= 5, 'deterministic sample ' + wins);
  assert.equal(s.fleet.tickets, 0);
});

test('single and ten wishes debit gameplay tickets first, never overdraw, and match a restored stream', () => {
  const s = fresh();
  assert.equal(G.warpBudget(s.fleet), 0);
  Object.assign(s.fleet, { tickets: 4, stars: 959 });
  const snap = plain(s);
  for (const [id, n] of [['flare', 10], ['voyage', 1.5], ['constructor', 1], ['standard', -1]]) {
    assert.equal(G.wish(s, id, n), false);
    assert.deepEqual(plain(s), snap);
  }
  s.fleet.stars++;
  const b = clone(s), results = G.wish(s, 'flare', 10);
  assert.deepEqual(plain(results), Array.from({ length: 10 }, () => plain(G.wish(b, 'flare', 1)[0])));
  assert.deepEqual(plain(s.fleet), plain(b.fleet));
  assert.equal(s.fleet.tickets + s.fleet.stars, 0);
  assert.equal(s.seed, snap.seed, 'wishing cannot reroll orbit drafts');
  assert.ok(s.fleet.alloy + s.fleet.jewels + s.fleet.flux > 0);
  const a = fresh();
  G.offer(s, 'same'); G.offer(a, 'same');
  assert.deepEqual(plain(s.drafts), plain(a.drafts));
});

test('sync 0–6 is cumulative, overflow buys all three supplies and chosen fragments', () => {
  const s = resources(), f = s.fleet;
  let before = 0;
  for (let rank = 0; rank <= 6; rank++) {
    f.rng.wish.seed = 1972;
    const [a] = G.wish(s, 'flare', 1);
    assert.equal(a.id, 'nova');
    assert.equal(f.units.nova, rank);
    const z = G.fleetPower(s);
    assert.ok(z.crit > before);
    assert.equal(z.pulse > 0, rank >= 2);
    assert.equal(z.critDmg > 0, rank >= 4);
    before = z.crit;
  }
  f.rng.wish.seed = 1972;
  assert.equal(G.wish(s, 'flare', 1)[0].kind, 'overflow');
  assert.equal(f.embers, 30);
  assert.equal(G.exchange(s, 'nova'), false);
  for (const [id, cost] of Object.entries(G.EMBER_SHOP)) {
    const n = f[id], old = f.embers;
    assert.ok(G.exchange(s, id));
    assert.equal(f[id], n + 1); assert.equal(f.embers, old - cost);
  }
  for (let i = 0; i < 3; i++) assert.ok(G.exchange(s, 'rivet'));
  assert.equal(f.units.rivet, 0);
  assert.equal(f.fragments.rivet, 0);
  assert.equal(G.exchange(s, 'kepler'), false);
  assert.equal(G.exchange(s, 'plate'), false);
  assert.equal(G.exchange(s, '__proto__'), false);
  f.rng.wish.seed = 1987;
  const engineer = G.wish(s, 'flare', 1)[0];
  f.units[engineer.id] = 6; f.rng.wish.seed = 1987;
  const prior = f.embers;
  assert.equal(G.wish(s, 'flare', 1)[0].kind, 'overflow');
  assert.equal(f.embers - prior, 6);
  const regular = G.fleetPower(s);
  assert.ok(regular.fuel > 0 && regular.pulse > .3);
});

test('abyss pillars roll every ship slot, handle ancient upgrades, salvage, refunds and inventory overflow', () => {
  const s = resources(), f = s.fleet;
  f.rng.abyss.seed = 12;
  const first = G.summon(s);
  assert.ok(first.ancient && first.core);
  assert.equal(f.beacons, 399);
  const p = G.getPart(f, first.key);
  Object.assign(p, { ancient: false, level: 13, chip: 'thrust', blessing: 75 });
  f.rng.abyss.seed = 12;
  assert.ok(G.summon(s).refined);
  assert.deepEqual([p.ancient, p.level, p.chip, p.blessing], [true, 13, 'thrust', 75]);
  f.rng.abyss.seed = 12;
  assert.ok(G.summon(s).salvaged);
  assert.equal(f.parts.length, 1);
  f.units.orchard = 6;
  let refunds = 0;
  const before = f.beacons;
  for (let n = 3; n < G.FLEET_LIMIT + 5; n++) {
    const drop = G.summon(s);
    refunds += Number(drop.refund);
    assert.ok(drop.gains.alloy && drop.gains.flux);
  }
  assert.ok(refunds > 0 && refunds < 60);
  assert.equal(f.beacons, before - (G.FLEET_LIMIT + 2) + refunds);
  assert.equal(f.parts.length, 20);
  assert.equal(f.cores.length, G.FLEET_LIMIT);
  assert.equal(f.crates, 5);
  assert.equal(G.openCrate(s), false);
  assert.ok(G.rebuild(s, f.cores.slice(0, 3).map(c => c.id), 'sail'));
  assert.ok(G.openCrate(s));
  assert.equal(f.crates, 4);
  assert.equal(f.cores.length, G.FLEET_LIMIT - 1);
  const seen = new Set(f.cores.map(c => c.slot));
  assert.equal(seen.size, 5);
  assert.ok(f.cores.every(c => G.QUANTUM_SLOTS[c.slot].mains.includes(c.main)));
  f.beacons = 0;
  const end = plain(f);
  assert.equal(G.summon(s), false);
  assert.deepEqual(plain(f), end);
});

test('each 2/3/5 ship tier activates only on worn pieces, with cumulative flight attributes', () => {
  assert.equal(G.SHIP_SETS.length, 4);
  assert.equal(G.SHIP_SLOTS.length, 5);
  for (const set of G.SHIP_SETS) {
    const s = fresh();
    for (let i = 0; i < 5; i++) {
      const key = part(s, set.id, i, 0, false);
      const before = G.fleetPower(s);
      assert.equal(before.ships[set.id], i);
      assert.ok(G.mountPart(s, key));
      const after = G.fleetPower(s);
      assert.equal(after.ships[set.id], i + 1);
      for (const k of Object.keys(set.tiers[i + 1] || {})) assert.ok(after[k] > before[k], set.id + '/' + k);
    }
    assert.ok(G.mountPart(s, part(s, set.id === 'ram' ? 'burst' : 'ram', 2, 0, false)));
    assert.equal(G.fleetPower(s).ships[set.id], 4);
  }
});

test('dock +0 to +15 never breaks; four misses force the next success, and protection is spent only on failure', () => {
  const s = resources(), f = s.fleet, key = part(s, 'burst', 0), p = G.getPart(f, key);
  let last = G.ship(s).twr;
  for (let n = 1; n <= 10; n++) {
    assert.equal(G.enhanceQuote(p).chance, 1);
    assert.ok(G.enhance(s, key, true).success);
    assert.ok(G.ship(s).twr > last);
    last = G.ship(s).twr;
  }
  assert.equal(f.wards, 80);
  assert.equal(G.ship(s).flame, 10);
  f.rng.dock.seed = 1218;
  const stock = f.alloy;
  for (let j = 1; j <= 4; j++) {
    const r = G.enhance(s, key, true);
    assert.ok(!r.success && r.covered);
    assert.equal(f.parts[0], p); assert.equal(p.level, 10);
    assert.equal(p.blessing, j * 25); assert.equal(f.wards, 80 - j);
    assert.equal(f.alloy, stock);
  }
  assert.equal(G.enhanceQuote(p).chance, 1);
  assert.ok(G.enhance(s, key, true).success);
  assert.equal(f.wards, 76); assert.equal(p.blessing, 0);
  for (let level = 11; level < 15; level++) {
    let tries = 0;
    const old = G.ship(s).twr;
    while (p.level === level) {
      const n = f.alloy, quote = G.enhanceQuote(p);
      assert.ok(G.enhance(s, key));
      assert.equal(f.alloy, n - quote.cost); assert.ok(++tries <= 5);
    }
    assert.equal(G.fleetPower(s).amp > 0, p.level >= 13);
    assert.ok(G.ship(s).twr > old);
  }
  assert.equal(G.ship(s).flame, 15);
  assert.equal(G.enhance(s, key), false);
  assert.equal(f.parts.length, 1);
});

test('same-slot inscription exchanges level, blessing and chip without loss, duplication or cross-slot transfer', () => {
  const s = resources(), f = s.fleet;
  const a = part(s, 'burst', 0, 15), b = part(s, 'mine', 0, 11, false, 'spark');
  const c = part(s, 'glide', 3, 2, false);
  const base = G.ship(s).thrust;
  assert.ok(G.enchant(s, a, 'thrust'));
  assert.ok(G.ship(s).thrust > base);
  assert.equal(G.enchant(s, a, 'thrust'), false);
  assert.equal(G.enchant(s, a, 'constructor'), false);
  assert.equal(f.jewels, 99);
  G.getPart(f, b).blessing = 75;
  assert.equal(G.mountPart(s, c, true), false);
  assert.ok(G.mountPart(s, b, true));
  const traits = k => { const p = G.getPart(f, k); return [p.worn, p.level, p.chip, p.blessing]; };
  assert.deepEqual(traits(b), [true, 15, 'thrust', 0]);
  assert.deepEqual(traits(a), [false, 11, 'spark', 75]);
  assert.equal(G.mountPart(s, b, true), false);
  assert.deepEqual(plain(clone(s).fleet.parts), plain(f.parts));
});

test('five quantum slots constrain mains; 2+2 and 4-piece resonance count only the live loadout', () => {
  const s = resources(), f = s.fleet;
  assert.deepEqual(plain(G.QUANTUM_SLOTS.map(x => x.mains)), [
    ['flat'], ['shield'], ['twr', 'fuel', 'gate'], ['crit', 'critDmg', 'window'], ['all', 'pierce', 'colony']
  ]);
  const five = ['solar', 'solar', 'harbor', 'harbor', 'axis'].map((q, i) => tuned(s, i, q));
  assert.equal(G.fleetPower(s).flat, 0);
  for (const c of five) {
    assert.equal(new Set(c.subs.map(a => a.id)).size, 4);
    assert.ok(c.subs.every(a => a.id !== c.main));
    assert.ok(G.wearCore(s, c.id));
  }
  const split = G.fleetPower(s);
  assert.deepEqual(plain(split.sets), { solar: 2, axis: 1, sail: 0, harbor: 2 });
  assert.ok(split.colony > .13 && split.crit > .05 && split.flat > 0 && split.shield > 0);
  assert.equal(split.pulse, 0);
  for (const slot of [2, 3]) assert.ok(G.wearCore(s, tuned(s, slot).id));
  const four = G.fleetPower(s);
  assert.equal(four.sets.solar, 4); assert.ok(four.pulse > 0);
  assert.equal(f.cores.filter(c => c.worn).length, 5);
  assert.ok(!five[2].worn && !five[3].worn);
  assert.deepEqual(plain(G.fleetPower(clone(s))), plain(four));
  for (const set of G.QUANTUM_SETS) {
    const run = resources();
    for (let i = 0; i < 4; i++) {
      const c = tuned(run, i, set.id), before = G.fleetPower(run);
      G.wearCore(run, c.id);
      const after = G.fleetPower(run);
      for (const k of Object.keys(set.tiers[i + 1] || {})) assert.ok(after[k] > before[k], set.id + '/' + k);
    }
  }
});

test('quantum growth gives exactly one jump each fourth level and scores double-crit C through ACE', () => {
  const s = resources(), f = s.fleet, c = tuned(s, 0);
  const start = G.mainValue(c), score = G.coreScore(c).score, balance = f.flux, jumps = [];
  for (let level = 1; level <= 20; level++) {
    const prior = c.subs.map(a => a.rolls);
    const result = G.train(s, c.id);
    assert.equal(result.level, level);
    assert.equal(result.jumps.length, Number(level % 4 === 0));
    assert.equal(c.subs.filter((a, i) => a.rolls === prior[i] + 1).length, result.jumps.length);
    assert.equal(sum(c.subs.map(a => a.rolls)), 4 + Math.floor(level / 4));
    jumps.push(...result.jumps);
  }
  assert.equal(balance - f.flux, 60);
  assert.deepEqual(jumps.map(j => j.level), [4, 8, 12, 16, 20]);
  assert.deepEqual(jumps.filter(j => j.crit).map(j => j.id), ['crit', 'crit', 'critDmg']);
  assert.ok(G.coreScore(c).score > score && G.coreScore(c).both && G.mainValue(c) > start);
  assert.equal(G.train(s, c.id), false);
  const grades = new Set();
  for (let i = 0; i < 45; i++) {
    const a = G.summon(s).core;
    for (let n = 0; n <= 5; n++) {
      grades.add(G.coreScore(a).grade);
      if (n < 5) assert.ok(G.train(s, a.id, 4));
    }
  }
  assert.deepEqual(grades, new Set(['C', 'B', 'A', 'S', 'ACE']));
});

test('bulk feed consumes only unprotected, unused low rolls and banks unused XP', () => {
  const s = resources(), f = s.fleet, target = tuned(s, 0);
  G.wearCore(s, target.id);
  const raw = Array.from({ length: 16 }, () => G.summon(s).core);
  const [locked, worn, trained] = raw.filter(c => c.slot !== 0 && !G.coreScore(c).both);
  G.lockCore(s, locked.id); G.wearCore(s, worn.id); G.train(s, trained.id);
  const double = tuned(s, 2); G.lockCore(s, double.id);
  const safe = [locked, worn, trained, target, double];
  const candidates = G.fodder(f, target.id);
  assert.ok(candidates.length > 0 && safe.every(a => !candidates.includes(a)));
  const count = f.cores.length;
  f.flux = 0;
  assert.equal(G.feed(s, -1), false);
  const result = G.feed(s, target.id);
  assert.equal(result.consumed, candidates.length);
  assert.equal(f.cores.length, count - result.consumed);
  assert.ok(safe.every(c => f.cores.includes(c)));
  assert.equal(f.flux, 6 * result.consumed - sum(Array.from({ length: target.level }, (_, i) => G.coreCost(i))));
  assert.equal(G.feed(s, target.id), false);
});

test('3-to-1 rebuild, directed two-line selection and double-locked reroll reject invalid or duplicate inputs atomically', () => {
  const s = resources(), f = s.fleet;
  const [a, b, c, d, e] = Array.from({ length: 5 }, () => G.summon(s).core);
  G.lockCore(s, a.id); G.wearCore(s, b.id);
  const saved = plain(f);
  for (const ids of [[c.id, c.id, d.id], [a.id, c.id, d.id], [b.id, d.id, e.id], [c.id, d.id], [c.id, 999, d.id]]) {
    assert.equal(G.rebuild(s, ids, 'sail'), false);
  }
  assert.equal(G.rebuild(s, [c.id, d.id, e.id], 'invalid'), false);
  assert.equal(G.calibrate(s, 'solar', 0, 'window', ['fuel', 'crit']), false);
  assert.equal(G.calibrate(s, 'solar', 3, 'crit', ['crit', 'critDmg']), false);
  assert.equal(G.calibrate(s, 'solar', 0, 'flat', ['fuel', 'fuel']), false);
  assert.equal(G.calibrate(s, 'constructor', 0, 'flat', ['crit', 'critDmg']), false);
  assert.deepEqual(plain(f), saved);
  const rebuilt = G.rebuild(s, [c.id, d.id, e.id], 'sail');
  assert.equal(rebuilt.set, 'sail');
  assert.equal(f.cores.length, 3); assert.ok(f.cores.includes(a) && f.cores.includes(b));
  const q = tuned(s, 2, 'harbor', 'fuel');
  assert.ok(q.lock && q.main === 'fuel' && q.slot === 2 && q.set === 'harbor');
  assert.equal(f.directives, saved.directives - 1);
  G.train(s, q.id, 20);
  const lines = plain(q.subs), old = plain(f);
  assert.equal(G.reforge(s, q.id, ['crit', 'crit']), false);
  assert.equal(G.reforge(s, q.id, ['crit', 'bogus']), false);
  assert.deepEqual(plain(f), old);
  assert.ok(G.reforge(s, q.id, ['critDmg', 'crit']));
  assert.deepEqual(plain(q.subs.slice(0, 2)), lines.slice(0, 2));
  assert.ok(q.subs.slice(2).every(x => !lines.some(y => x.id === y.id)));
  assert.deepEqual(plain(q.subs.map(x => x.rolls)), lines.map(x => x.rolls));
  assert.equal(q.level, 20); assert.ok(q.lock);
  assert.equal(f.jewels, old.jewels - 1); assert.equal(f.flux, old.flux - 8);
});

test('new resources come only from gameplay and zero-investment first flights match the original rewards', () => {
  for (const [quality, impulse, credits, dust] of [
    ['insane', 127.33273798858633, 228, 11], ['perfect', 105.39540625617903, 213, 8], ['good', 64.3102228314044, 89, 0]
  ]) {
    const s = fresh();
    assert.ok(Object.keys(G.CURRENCY).every(k => s.fleet[k] === 0));
    const r = fly(s, { quality });
    near(r.impulse, impulse); assert.equal(r.credits, credits); assert.equal(r.dust, dust);
    assert.deepEqual(r.spoils, r.success ? { tickets: 2, stars: 160, beacons: 1 } : {});
  }
  const s = stock(1);
  maxEngines(s); s.threat = 4;
  s.planets[1].colonists = G.PLANETS[1].milestone - 1;
  assert.ok(G.navigate(s, 1));
  const colony = fly(s);
  assert.equal(colony.spoils.stars, 320 + 40);
  assert.equal(colony.spoils.beacons, 2); assert.ok(s.fleet.claims.colony1);
  assert.deepEqual(fly(s).spoils, { stars: 40 });
  assert.deepEqual(fly(s).spoils, { tickets: 1, beacons: 1, stars: 40 });
  s.threat = 6;
  assert.deepEqual(fly(s).spoils, { stars: 60, signals: 1 }, 'additional yaw sync at Threat 6');
  const r = stock(12);
  maxEngines(r); G.navigate(r, 11);
  assert.equal(fly(r).spoils.signals, 1, 'anomaly with every beat hit');
  assert.equal(r.fleet.beacons, 0);
  const drop = G.summon(r);
  assert.ok(drop.free && !drop.refund && drop.core);
  assert.equal(r.fleet.signals + r.fleet.beacons, 0);
  assert.ok(!fly(r, { gates: false }).spoils.signals);
  const node = stock(2);
  maxEngines(node);
  assert.equal(fly(node).spoils.signals, 1, 'first clear of a beacon node');
  const banked = node.fleet.beacons;
  assert.ok(banked > 0 && G.summon(node).free);
  assert.equal(node.fleet.beacons, banked, 'use the located pillar before consuming a ticket');
});

test('boosts change live separation, event windows, critical hits, emergency fuel, heat safety and colony settlement', () => {
  const base = stock(12); maxEngines(base);
  const s = clone(base);
  s.fleet.units = { nova: 6, meridian: 6, bulwark: 6, helios: 6, orchard: 6, kepler: 6 };
  s.fleet.rng.flight.seed = 1972;
  const idle = G.rates(base), boosted = G.rates(s);
  assert.ok(boosted.credits > idle.credits && boosted.dust > idle.dust);
  assert.ok(G.ship(s).twr > G.ship(base).twr);
  const control = fly(base), result = fly(s);
  assert.ok(result.impulse > control.impulse && result.pulses > 0 && result.crits > 0);
  assert.ok(result.breach > 0 && result.trace.some(n => n.kind === 'beat' && n.breach > 0));
  assert.ok(result.trace.some(n => n.kind === 'separate' && n.pulse && n.critical));
  const event = stock(9), wide = clone(event);
  wide.fleet.units.meridian = 2;
  for (const a of [event, wide]) {
    G.launch(a);
    a.flight.phase = 'gate';
  }
  const normal = G.windowFor(event), easier = G.windowFor(wide);
  assert.ok(easier.width > normal.width);
  event.flight.progress = wide.flight.progress = normal.center + (normal.width + easier.width) / 2;
  assert.ok(!G.separate(event).hit && G.separate(wide).hit);
  const rescue = fresh();
  rescue.fleet.units.kepler = 2; G.launch(rescue);
  rescue.flight.progress = 1;
  const save = G.separate(rescue);
  assert.ok(save.sling && save.result === 'saved' && save.kick > 0);
  const heat = fresh();
  heat.threat = 10; heat.fleet.units.bulwark = 4;
  G.launch(heat); const shield = heat.flight.shield;
  assert.equal(shield, 2); G.separate(heat);
  assert.equal(heat.flight.shield, shield);
  assert.equal(heat.flight.veils, 1);
  const harvest = stock(2);
  maxEngines(harvest); harvest.fleet.units.orchard = 6;
  const slow = clone(harvest);
  slow.fleet.rng.flight.seed = 1456; harvest.fleet.rng.flight.seed = 1972;
  const normalPay = fly(slow), bonus = fly(harvest);
  assert.ok(!normalPay.harvest && bonus.harvest && bonus.credits > normalPay.credits && bonus.dust > normalPay.dust);
});

test('enhancement and five equipped cores improve actual burn, overload and shield independently', () => {
  const bare = stock(5); maxEngines(bare);
  const s = resources(clone(bare)), key = part(s, 'ram', 0, 12);
  const plus12 = clone(s);
  G.getPart(s.fleet, key).level = 15;
  const plus15 = clone(s);
  G.enchant(s, key, 'thrust');
  const etched = clone(s);
  for (let i = 0; i < 5; i++) {
    const c = tuned(s, i); G.train(s, c.id, 20); G.wearCore(s, c.id);
  }
  const runs = [bare, plus12, plus15, etched, s].map(a => {
    const thrust = G.ship(a).thrust;
    G.launch(a);
    const width = G.windowFor(a).width, shield = a.flight.shield;
    const r = fly(a);
    return { thrust, width, shield, impulse: r.impulse };
  });
  for (let i = 1; i < runs.length; i++) assert.ok(runs[i].impulse > runs[i - 1].impulse);
  assert.ok(runs[2].impulse / runs[1].impulse > runs[2].thrust / runs[1].thrust);
  assert.equal(runs[4].shield, 3); assert.ok(runs[4].width >= runs[0].width);
});

function fullFleet(s) {
  resources(s);
  maxEngines(s);
  for (const u of G.PILOT_CORES) if (u.stars > 3) s.fleet.units[u.id] = 6;
  for (let slot = 0; slot < 5; slot++) {
    part(s, 'burst', slot, 15, true, 'thrust');
    const c = tuned(s, slot);
    G.train(s, c.id, 20); G.wearCore(s, c.id);
  }
  return s;
}

test('Threat 6/8/10 trials and sectors 16/24/40 reward once, while a max fleet still needs signal hits', () => {
  for (const t of G.CONTRACTS.filter(a => a.threat)) {
    const s = fullFleet(stock());
    s.threat = t.threat;
    assert.ok(G.navigate(s, t.goal, 'trial'));
    assert.ok(G.mission(s).barrier > 0);
    const result = fly(s, { resolve: false });
    assert.ok(result.trial && result.spoils.directives === 1 && result.spoils.tickets >= t.tickets);
    assert.ok(s.fleet.claims[t.id]);
    const loaded = clone(s), saved = plain(loaded.fleet);
    assert.ok(G.dismiss(loaded));
    assert.equal(G.dismiss(loaded), false);
    assert.deepEqual(plain(loaded.fleet), saved);
    assert.ok(G.ascend(loaded, 0, now));
    assert.deepEqual(plain(loaded.fleet), saved);
  }
  const s = fullFleet(stock());
  s.threat = 10;
  assert.ok(G.navigate(s, G.LAST, 'endless'));
  assert.equal(G.mission(s, 11).barrier, 0);
  assert.ok(G.mission(s, 12).barrier > 0);
  const far = G.mission(s, 100000);
  assert.ok(far.barrier <= 19 * far.need);
  for (let n = 1; n <= 40; n++) {
    const r = fly(s, { resolve: false });
    assert.ok(r.success, 'sector ' + n);
    assert.equal(!!r.spoils.directives, [16, 24, 40].includes(n));
    if (n === 24) {
      const lost = clone(s);
      G.dismiss(lost, true);
      const miss = fly(lost, { gates: false });
      assert.ok(miss.impulse > miss.need && !miss.success);
      assert.equal(miss.reason, '同步次数不足');
      assert.deepEqual(miss.spoils, {});
    }
    G.dismiss(s, n < 40);
  }
  assert.equal(s.stats.endlessBest, 40);
  assert.ok(G.CONTRACTS.filter(a => !a.threat).every(t => s.fleet.claims[t.id]));
  const repeat = fly(s);
  assert.equal(repeat.spoils.stars, 100, 'no deep-record reward for replaying sector 1');
});

test('restoring mid-burn preserves critical RNG, reserves, and all five independent fleet streams', () => {
  const s = resources(stock(13));
  s.fleet.units = { nova: 6, meridian: 6, bulwark: 6, kepler: 6, orchard: 6 };
  const key = part(s, 'burst', 4, 14);
  s.fleet.rng.dock.seed = 0;
  const id = tuned(s, 2).id;
  G.train(s, id, 3);
  const b = clone(s);
  for (const action of [
    a => G.wish(a, 'voyage', 10), a => G.summon(a), a => G.enhance(a, key),
    a => G.train(a, id, 17), a => G.reforge(a, id, ['crit', 'critDmg'])
  ]) assert.deepEqual(plain(action(s)), plain(action(b)));
  assert.deepEqual(plain(s.fleet), plain(b.fleet));
  maxEngines(s);
  G.launch(s); G.step(s, .04); s.flight.progress = 1;
  assert.ok(G.separate(s).sling);
  const original = plain(s.fleet);
  for (const attempt of [() => G.wish(s, 'flare', 10), () => G.summon(s), () => G.enhance(s, key),
    () => G.enchant(s, key, 'thrust'), () => G.wearCore(s, id), () => G.reforge(s, id, ['crit', 'critDmg'])]) {
    assert.equal(attempt(), false);
  }
  assert.deepEqual(plain(s.fleet), original);
  const saved = clone(s);
  assert.equal(saved.flight.slings, 1);
  assert.deepEqual(plain(saved.fleet.rng), plain(s.fleet.rng));
  const a = fly(s), r = fly(saved);
  assert.deepEqual(plain(a), plain(r));
  assert.deepEqual(plain(s.fleet), plain(saved.fleet));
});

test('v1/v2 without fleet stay neutral; corrupted collections, non-finite stats and duplicate equipment are projected out', () => {
  for (const version of [1, 2]) {
    const raw = plain(stock(4));
    raw.version = version; delete raw.fleet;
    const s = G.restore(raw, now);
    assert.equal(s.front, 4);
    assert.deepEqual(plain(G.fleetPower(s)), plain(G.fleetPower(fresh())));
    assert.deepEqual(plain(s.fleet), plain(clone(s).fleet));
  }
  const raw = plain(fullFleet(stock()));
  Object.assign(raw.fleet, { stars: Infinity, alloy: -1, directives: NaN, wards: 1e130, history: [{ id: 'constructor' }] });
  raw.fleet.units = { constructor: 6, nova: 900, plate: 6, igniter: -3 };
  raw.fleet.theme = { guaranteed: 'false', losses: 300, count: 1e20 };
  raw.fleet.rng.abyss.seed = 0;
  raw.fleet.parts.push({ ...raw.fleet.parts[0], set: 'mine', level: 100, chip: '<x>', blessing: -6 }, raw.fleet.parts[0], null);
  raw.fleet.cores.push({ ...raw.fleet.cores[0], id: 777 }, { ...raw.fleet.cores[0], id: 778, main: 'forged' },
    { ...raw.fleet.cores[0], id: 779, subs: Array(4).fill({ id: 'crit', rolls: 100 }) }, raw.fleet.cores[1], null);
  const s = G.restore(raw, now), f = s.fleet;
  finite([s, G.fleetPower(s), G.ship(s), G.rates(s)]);
  assert.deepEqual(plain(f.units), { nova: 6 });
  assert.deepEqual([f.theme.count, f.theme.losses, f.theme.guaranteed], [79, 2, false]);
  assert.equal(f.rng.abyss.seed, 0);
  assert.equal(f.history.length, 0); assert.equal(f.wards, G.MAX);
  assert.equal(f.stars + f.alloy + f.directives, 0);
  assert.equal(f.cores.length, 6); assert.equal(f.parts.length, 6);
  assert.equal(f.parts.at(-1).chip, '');
  for (const list of [f.parts, f.cores]) {
    assert.equal(list.filter(x => x.worn).length, 5);
    assert.equal(new Set(list.filter(x => x.worn).map(x => x.slot)).size, 5);
  }
  const z = G.fleetPower(s);
  for (const [key, cap] of Object.entries(G.FLEET_CAPS)) assert.ok(z[key] >= 0 && z[key] <= cap, key);
  assert.equal(s.fleet.parts.at(-1).level, 15);
  assert.ok(fly(s).success);
});

test('the real ArcadeArchive accepts full fleet snapshots, rejected saves do not overwrite the host slot, and CSP stays exact', () => {
  const archive = createRequire(import.meta.url)('../apps/desktop/src/arcade-archive.js');
  const s = resources(stock());
  for (let i = 0; i < 150; i++) G.summon(s);
  for (let i = 0; i < 10; i++) G.wish(s, 'standard', 10);
  assert.equal(s.fleet.history.length, 100); assert.equal(s.fleet.cores.length, 120);
  for (let i = 0; i < 48; i++) G.log(s, '星'.repeat(112));
  const raw = JSON.stringify(s);
  assert.ok(Buffer.byteLength(raw) < G.SAVE_LIMIT);
  assert.equal(G.SAVE_LIMIT, 360000);
  const decoded = archive.validateEntry('frontier', raw);
  assert.deepEqual(decoded.fleet, plain(s.fleet));
  const host = fakeWindow(true);
  host.receive('init', { data: raw, game: 'frontier' });
  assert.deepEqual(plain(host.state().fleet), decoded.fleet);
  const last = host.sent.at(-1);
  assert.equal(last.kind, 'save');
  archive.validateEntry('frontier', last.data);
  const boundary = raw.padEnd(G.SAVE_LIMIT);
  assert.ok(G.decode(boundary, now));
  assert.throws(() => G.decode(boundary + ' ', now));
  assert.throws(() => archive.validateEntry('frontier', boundary + ' '));
  host.state().padding = boundary;
  host.connection.save();
  assert.equal(host.sent.at(-1).kind, 'writeError');
  assert.equal(host.sent.filter(m => m.kind === 'save').length, 1);
  const invalid = fakeWindow(true);
  invalid.receive('init', { data: boundary + ' ' });
  assert.equal(invalid.sent.at(-1).kind, 'failed');
  assert.equal(invalid.sent.filter(m => m.kind === 'save').length, 0);
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const security = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.equal(security.match(/style-src ([^;]+)/)[1], sha(style));
  assert.equal(security.match(/script-src ([^;]+)/)[1], scripts.map(sha).join(' '));
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i);
});

test('Omega uses the last precision separation for gate damage without adding a beat to the original route', () => {
  const s = stock(8);
  maxEngines(s);
  const rig = clone(s);
  rig.fleet.units.meridian = 2;
  assert.equal(G.mission(rig).beats, 0);
  for (const a of [s, rig]) {
    G.launch(a);
    a.flight.stage = a.flight.stages - 1;
  }
  const base = G.windowFor(s), wide = G.windowFor(rig);
  assert.ok(wide.width > base.width);
  s.flight.progress = rig.flight.progress = base.center;
  const a = G.separate(s), b = G.separate(rig);
  assert.equal(a.breach, 0);
  assert.ok(b.breach > 0);
  near(b.kick - a.kick, b.breach);
  near(clone(rig).flight.breach, b.breach);
});

test('malformed bridge payloads and invalid save structures cannot cause a fresh overwrite', () => {
  for (const data of [0, false, {}, '{"version":2,"upgrades":"bad","planets":true}', '{"version":2,"upgrades":[],"planets":[]}']) {
    const host = fakeWindow(true);
    host.receive('init', { data });
    assert.equal(host.sent.at(-1).kind, 'failed');
    assert.equal(host.sent.filter(m => m.kind === 'save').length, 0);
  }
});

// Opt-in browser coverage. Point NODE_PATH at an existing playwright installation,
// then run with FRONTIER_EDGE_TEST=1. Use fresh, isolated contexts and no web server.
if (process.env.FRONTIER_EDGE_TEST === '1') {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const sizes = [[1280, 800], [1120, 730], [768, 900], [390, 844]];
  async function browserSession(fn) {
    const browser = await chromium.launch({ channel: 'msedge', headless: true,
      args: ['--disable-background-networking', '--disable-component-update'] });
    const errors = [], remote = [];
    async function pageFor(width, height, options = {}) {
      const page = await browser.newPage({ viewport: { width, height }, ...options });
      page.setDefaultTimeout(7000);
      page.on('pageerror', e => errors.push(e.stack || e.message));
      page.on('console', event => {
        if (event.type() === 'error' || event.type() === 'warning') errors.push(event.text());
      });
      page.on('request', req => {
        if (!['about:', 'file:', 'blob:'].includes(new URL(req.url()).protocol)) remote.push(req.url());
      });
      return page;
    }
    try {
      await fn(pageFor);
      assert.deepEqual(errors, []);
      assert.deepEqual(remote, []);
    } finally {
      await browser.close();
    }
  }
  const button = (page, name, id) => page.locator(`button[data-action="${name}"]${id === undefined ? '' : '[data-id="' + id + '"]'}`).first();
  const open = (p, tab) => p.locator(`#nav [data-tab="${tab}"]`).click();
  const close = p => button(p, 'close').click();
  async function bounds(p, label) {
    const result = await p.evaluate(() => {
      const doc = document.documentElement, panel = document.getElementById('panelBody');
      const issues = [];
      if (doc.scrollWidth > innerWidth || doc.scrollHeight > innerHeight) issues.push('page');
      if (panel.scrollWidth > panel.clientWidth + 1) issues.push('panel');
      const selectors = ['button', '.cell', '.readings', '.tabs', '.parts', '#nav', '#wallet', '#dock', '.headline'];
      for (const el of document.querySelectorAll(selectors.join(','))) {
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        if (b.left < -.5 || b.right > innerWidth + .5 || el.scrollWidth > el.clientWidth + 2) {
          issues.push((el.id || el.innerText || el.className).slice(0, 60));
        }
      }
      return issues;
    });
    assert.deepEqual(result, [], label);
  }
  test('Edge: four viewports, playable controls, both DLC pages, drafts, upgrades, ascension and research', { timeout: 120000 }, () =>
    browserSession(async pageFor => {
      for (const [w, h] of sizes) {
        const p = await pageFor(w, h, { isMobile: w === 390, hasTouch: w === 390,
          reducedMotion: w === 768 ? 'reduce' : 'no-preference' });
        const s = stock();
        s.soundOn = false;
        s.lastTickAt = Date.now();
        G.offer(s, '曲率透镜视界');
        await p.addInitScript(({ key, json }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, json);
        }, { key: bridge.key, json: JSON.stringify(s) });
        await p.goto(entry.href);
        await p.waitForSelector('.choice');
        assert.equal(await p.locator('.choice').count(), 3);
        await bounds(p, 'draft ' + w);
        await button(p, 'choose').click();
        await bounds(p, 'pad ' + w);
        await open(p, 'hangar');
        await button(p, 'upgrade', 'stageLv').click();
        await bounds(p, 'vehicle ' + w);
        await button(p, 'tab', 'modules').click();
        await button(p, 'slot', 'prototype').click();
        await button(p, 'module', 'cryo_core').click();
        await button(p, 'equip', 'cryo_core').click();
        await bounds(p, 'rack ' + w);
        await close(p);
        await open(p, 'map');
        for (const id of ['ice', 'dark']) {
          await button(p, 'tab', id).click();
          await bounds(p, 'chart ' + id + ' ' + w);
        }
        await button(p, 'planet', '13').click();
        await button(p, 'route', 'endless').click();
        await p.waitForFunction(() => document.querySelector('#location').textContent === '无尽深空');
        await bounds(p, 'endless ' + w);
        await open(p, 'ledger');
        assert.equal(await p.locator('.ledger .cell').count(), 6);
        await bounds(p, 'ledger ' + w);
        await close(p);
        await open(p, 'warp');
        await button(p, 'threat', '6').click();
        await bounds(p, 'threat ' + w);
        await button(p, 'confirm').click();
        await button(p, 'ascend').click();
        await button(p, 'research', 'wt_thrust').click();
        await bounds(p, 'tech ' + w);
        await close(p);
        const stored = await p.evaluate(key => JSON.parse(localStorage.getItem(key)), bridge.key);
        assert.equal(stored.threat, 6);
        assert.equal(stored.warpTechs.wt_thrust, 1);
        assert.deepEqual(stored.equipped.prototype, ['cryo_core']);
        if (w === 390) await p.locator('#trigger').tap();
        else await p.keyboard.press('Space');
        await p.waitForFunction(() => Number(document.querySelector('#meter').getAttribute('aria-valuenow')) > 8);
        await bounds(p, 'burn ' + w);
        await p.keyboard.press('KeyP');
        const fuel = await p.locator('#meter').getAttribute('aria-valuenow');
        await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await p.locator('#meter').getAttribute('aria-valuenow'), fuel);
        await p.reload();
        await p.waitForSelector('[data-mode="pause"] .primary');
        await p.locator('[data-mode="pause"] .primary').click();
        await p.waitForFunction(() => document.querySelector('#status').textContent === '推进中');
        await p.close();
      }
    }));

  // Set FRONTIER_EDGE_SHOTS to an existing temporary directory to inspect the
  // same PNGs manually. Without it all screenshot buffers stay in memory.
  async function capture(p, w, name, fit = true) {
    const label = w + '-' + name;
    await bounds(p, label);
    const issues = await p.evaluate(fit => {
      const panel = document.querySelector('#panelBody'), shade = document.querySelector('#shade');
      const root = shade.hidden ? document.querySelector('#app') : shade;
      const errors = [], box = panel.getBoundingClientRect();
      if (!shade.hidden && fit && panel.scrollHeight > panel.clientHeight + 2) {
        errors.push('vertical overflow ' + panel.scrollHeight + '/' + panel.clientHeight);
      }
      for (const el of root.querySelectorAll('button,select,.f-card,.f-slot,.f-hero,.f-list,.f-sub,.f-row,.f-supplies,.f-power')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const text = (el.id || el.innerText || el.className).slice(0, 50);
        if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) errors.push('clipped ' + text);
        if (!el.matches('button,select')) continue;
        if (!fit && panel.contains(el) && (r.top < box.top || r.bottom > box.bottom)) continue;
        if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5)
          errors.push('outside ' + text);
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!el.contains(hit)) errors.push('covered ' + text);
      }
      return errors;
    }, fit);
    const path = process.env.FRONTIER_EDGE_SHOTS;
    const png = await p.screenshot({ ...(path ? { path: path + '/' + label + '.png' } : {}) });
    assert.ok(png.length > 5000 && png.readUInt32BE(16) === w);
    assert.deepEqual(issues, [], label);
  }
  const readSave = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), bridge.key);
  const field = (p, id) => p.locator('select[data-field="' + id + '"]');
  const click = (p, key, id) => button(p, key, id).click();
  async function fleetPage(pageFor, w, h, s, reduced = false) {
    const p = await pageFor(w, h, { isMobile: w === 390, hasTouch: w === 390,
      reducedMotion: reduced ? 'reduce' : 'no-preference' });
    s.lastTickAt = Date.now();
    await p.addInitScript(({ key, json }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, json);
    }, { key: bridge.key, json: JSON.stringify(s) });
    await p.goto(entry.href);
    await p.waitForSelector('#trigger');
    return p;
  }
  function fleetFixture() {
    const s = resources(), f = s.fleet;
    f.embers = 100; f.stars = 480; f.crates = 7;
    f.theme.count = 79; f.rng.wish.seed = 50;
    f.rng.abyss.seed = 12; f.rng.dock.seed = 1218;
    for (let i = 0; i < 5; i++) {
      part(s, i < 2 ? 'burst' : 'mine', i, i === 0 ? 12 : 5, true, 'thrust');
      const c = tuned(s, i, i === 4 ? 'harbor' : 'solar');
      G.wearCore(s, c.id); G.train(s, c.id, 20);
    }
    while (f.crates) G.openCrate(s);
    return s;
  }
  async function captureBurn(p, w, level) {
    await p.locator('#trigger').click();
    await p.waitForFunction(() => Number(document.querySelector('#meter').getAttribute('aria-valuenow')) >= 48);
    assert.equal(await p.locator('#status').innerText(), '推进中');
    await capture(p, w, 'flight-' + level);
    await p.close();
  }

  test('Edge: live warp, pillar, +12/+15 flames, five-slot loadout and rebuild at every viewport', { timeout: 180000 }, () =>
    browserSession(async pageFor => {
      for (const [w, h] of sizes) {
        const p = await fleetPage(pageFor, w, h, fleetFixture());
        await capture(p, w, 'pad');
        await open(p, 'wish');
        await click(p, 'banner', 'voyage');
        await capture(p, w, 'wish');
        await click(p, 'wish', 10);
        const during = (await readSave(p)).fleet;
        assert.equal(during.history.length, 10);
        assert.equal(during.tickets, 790);
        await p.waitForTimeout(340);
        await capture(p, w, 'warp-beam');
        await click(p, 'skip');
        assert.equal(await p.locator('.f-card').count(), 10);
        assert.equal(await p.locator('.f-card[data-stars="5"]').count(), 1);
        await p.waitForTimeout(440);
        await capture(p, w, 'ten-pull');
        assert.deepEqual((await readSave(p)).fleet, during);
        await click(p, 'done');
        await click(p, 'tab', 'history');
        await click(p, 'turnPage', 1);
        await click(p, 'tab', 'sync');
        await click(p, 'unit', 'nova');
        await bounds(p, w + ' sync');
        await click(p, 'tab', 'shop');
        await click(p, 'exchange', 'tickets');
        assert.equal((await readSave(p)).fleet.tickets, 791);
        await click(p, 'tab', 'tasks');
        await bounds(p, w + ' tasks');
        await click(p, 'power');
        await capture(p, w, 'power');
        await close(p);
        await close(p);

        await open(p, 'shipyard');
        await capture(p, w, 'yard');
        await click(p, 'summon');
        await p.waitForTimeout(480);
        await capture(p, w, 'pillar');
        await p.waitForSelector('.f-beam.ancient');
        await capture(p, w, 'ancient');
        await click(p, 'inherit');
        const inherited = (await readSave(p)).fleet.parts.find(a => a.slot === 1 && a.worn);
        assert.deepEqual([inherited.set, inherited.ancient, inherited.level, inherited.chip], ['ram', true, 5, 'thrust']);
        await click(p, 'partSlot', 0);
        await capture(p, w, 'forge-12');
        const plus12 = await readSave(p);
        await click(p, 'protect');
        for (let n = 0; n < 11; n++) await click(p, 'enhance');
        assert.equal(await p.locator('canvas[data-diagram="dock"]').getAttribute('data-id'), '15');
        const plus15 = await readSave(p);
        assert.equal(plus15.fleet.parts[0].level, 15);
        assert.equal(plus12.fleet.wards - plus15.fleet.wards, 8);
        await click(p, 'tab', 'sets');
        await click(p, 'tab', 'forge');
        await capture(p, w, 'forge-15');
        await field(p, 'chip').selectOption('breach');
        await click(p, 'enchant');
        assert.equal((await readSave(p)).fleet.parts[0].chip, 'breach');
        await close(p);

        await open(p, 'quantum');
        await capture(p, w, 'five-cores');
        await click(p, 'tab', 'inventory');
        await capture(p, w, 'inventory');
        await field(p, 'slot').selectOption('0');
        await field(p, 'set').selectOption('solar');
        await field(p, 'lock').selectOption('yes');
        assert.equal(await p.locator('[data-action="core"]').count(), 1);
        await click(p, 'switchTune');
        await click(p, 'reforge');
        await click(p, 'tab', 'rebuild');
        await field(p, 'recipe').selectOption('axis');
        for (let i = 0; i < 3; i++) await p.locator('[data-action="pickCore"]').nth(i).click();
        await capture(p, w, 'rebuild');
        await click(p, 'rebuild');
        const rebuilt = (await readSave(p)).fleet.cores;
        assert.equal(rebuilt[0].set, 'axis');
        assert.equal(rebuilt.length, 11);
        await click(p, 'tab', 'craft');
        await field(p, 'target').selectOption('2');
        await field(p, 'main').selectOption('gate');
        await field(p, 'recipe').selectOption('sail');
        await capture(p, w, 'directed');
        await click(p, 'calibrate');
        await click(p, 'jump');
        await click(p, 'wear');
        const crafted = (await readSave(p)).fleet.cores[0];
        assert.deepEqual([crafted.set, crafted.slot, crafted.main, crafted.level, crafted.worn, crafted.lock],
          ['sail', 2, 'gate', 4, true, true]);
        await close(p);
        await captureBurn(p, w, 15);
        await captureBurn(await fleetPage(pageFor, w, h, plus12), w, 12);
      }
    }));

  test('Edge: a clean career pays for the first wishes, epic and core through actual flight controls', { timeout: 45000 }, () =>
    browserSession(async pageFor => {
      const p = await fleetPage(pageFor, 1120, 730, fresh(3600));
      assert.equal((await readSave(p)).fleet.tickets, 0);
      await p.keyboard.press('Space');
      let burns = 0;
      for (let turn = 0; turn < 9; turn++) {
        const signal = await p.waitForFunction(() => {
          if (document.querySelector('.choice')) return 'draft';
          if (document.querySelector('[data-action="dismiss"]')) return 'report';
          if (!document.querySelector('#trigger').disabled &&
            Number(document.querySelector('#meter').getAttribute('aria-valuenow')) >= 83) return 'separate';
          return false;
        });
        const next = await signal.jsonValue();
        if (next === 'report') break;
        if (next === 'draft') await click(p, 'choose');
        else { await p.keyboard.press('Space'); burns++; }
      }
      assert.equal(burns, 3);
      const landed = await readSave(p);
      assert.ok(landed.result.first && landed.result.success);
      assert.deepEqual(landed.result.spoils, { tickets: 2, stars: 160, beacons: 1 });
      await capture(p, 1120, 'first-landing');
      await click(p, 'dismiss');
      await click(p, 'choose');
      const before = Number(await p.locator('#twr').textContent());
      await open(p, 'wish');
      for (const [banner, stars] of [['flare', 4], ['standard', 3]]) {
        await click(p, 'banner', banner);
        await click(p, 'wish', 1);
        await p.waitForTimeout(330);
        await capture(p, 1120, 'beam-' + stars);
        await p.waitForSelector('.f-card');
        assert.equal(await p.locator('.f-card').getAttribute('data-stars'), String(stars));
        await click(p, 'done');
      }
      await close(p);
      assert.ok(Number(await p.locator('#twr').textContent()) > before);
      await open(p, 'shipyard');
      await click(p, 'summon');
      await p.waitForSelector('.f-beam:not(.ancient)');
      await capture(p, 1120, 'epic');
      await click(p, 'mount');
      await click(p, 'enhance');
      await click(p, 'enchant');
      await close(p);
      await open(p, 'quantum');
      await click(p, 'allCores');
      await click(p, 'wear');
      await click(p, 'jump');
      const f = (await readSave(p)).fleet;
      assert.equal(f.beacons + f.tickets, 0);
      assert.equal(f.stars, 160);
      assert.equal(f.units.igniter, 0);
      assert.ok(f.parts[0].worn && f.parts[0].chip === 'thrust' && f.parts[0].level === 1);
      assert.ok(f.cores[0].worn && f.cores[0].level === 4);
      await p.close();
    }));

  test('Edge: reduced motion reveals immediately and reload cannot reroll completed operations', { timeout: 30000 }, () =>
    browserSession(async pageFor => {
      const p = await fleetPage(pageFor, 390, 844, fleetFixture(), true);
      await open(p, 'wish');
      await click(p, 'wish', 10);
      assert.equal(await p.locator('#transit,.animated').count(), 0);
      assert.equal(await p.locator('.f-card').count(), 10);
      const a = (await readSave(p)).fleet;
      await p.reload();
      await open(p, 'shipyard');
      assert.deepEqual((await readSave(p)).fleet, a);
      await click(p, 'summon');
      assert.equal(await p.locator('#transit,.animated').count(), 0);
      assert.equal(await p.locator('.f-beam.ancient').count(), 1);
      const b = (await readSave(p)).fleet;
      await p.reload();
      assert.deepEqual((await readSave(p)).fleet, b);
      assert.equal(await p.locator('#shade').isVisible(), false);
      await p.close();
    }));

  test('Edge: real opaque sandbox handshake, timing freeze, progress, back, save-before-left and resume', { timeout: 30000 }, () =>
    browserSession(async pageFor => {
      const page = await pageFor(1120, 730);
      // Use a read-only local document as the outer page. Its contents are never modified on disk.
      await page.goto(new URL('../AGENTS.md', import.meta.url).href);
      await page.evaluate(url => {
        const frame = document.createElement('iframe'), channel = 'black-shores.pier.v1';
        frame.sandbox = 'allow-scripts';
        frame.style.cssText = 'width:100vw;height:100vh;display:block;border:none';
        document.body.style.margin = '0';
        window.received = [];
        window.messageToGame = kind => frame.contentWindow.postMessage({ channel, kind }, '*');
        addEventListener('message', ev => {
          if (ev.source !== frame.contentWindow || ev.data?.channel !== channel) return;
          received.push(ev.data);
          if (ev.data.kind === 'hello') frame.contentWindow.postMessage({ channel, kind: 'init', data: null, soundOn: false }, '*');
          if (ev.data.kind === 'save') frame.contentWindow.postMessage({ channel, kind: 'saved', ok: true }, '*');
        });
        frame.src = url;
        document.body.replaceChildren(frame);
      }, entry.href);
      await page.waitForFunction(() => received.some(m => m.kind === 'ready'));
      const inner = page.frames().find(frame => frame !== page.mainFrame());
      await inner.locator('#trigger').click();
      await inner.waitForFunction(() => Number(document.querySelector('#meter').getAttribute('aria-valuenow')) > 10);
      await page.evaluate(() => messageToGame('pause'));
      await page.waitForFunction(() => received.filter(m => m.kind === 'save').length >= 3);
      const meter = () => inner.locator('#meter').getAttribute('aria-valuenow');
      const frozen = await meter();
      await page.waitForTimeout(170);
      assert.equal(await meter(), frozen);
      await page.evaluate(() => messageToGame('resume'));
      await inner.waitForFunction(value => Number(document.querySelector('#meter').getAttribute('aria-valuenow')) > value, Number(frozen));
      await inner.locator('#back').click();
      await page.waitForFunction(() => received.some(m => m.kind === 'back'));
      await page.evaluate(() => messageToGame('leave'));
      await page.waitForFunction(() => received.some(m => m.kind === 'left'));
      const messages = await page.evaluate(() => received);
      assert.deepEqual(messages.slice(0, 2).map(m => m.kind), ['hello', 'ready']);
      assert.ok(messages.some(m => m.kind === 'progress' && m.action === 'launch'));
      assert.deepEqual(messages.slice(-3).map(m => m.kind), ['back', 'save', 'left']);
      assert.ok(JSON.parse(messages.at(-2).data).flight.time > 0);
    }));
}
