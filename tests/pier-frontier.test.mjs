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
