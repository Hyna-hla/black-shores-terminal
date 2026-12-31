import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Script, createContext, runInContext } from 'node:vm';

const source = readFileSync(new URL('../assets/atlas/pier/sisyphus.html', import.meta.url), 'utf8')
  .replace(/\r\n?/g, '\n');
const scripts = Array.from(source.matchAll(/<script>([\s\S]*?)<\/script>/g), match => match[1]);
const context = createContext({});
const M = runInContext(scripts[0] + '\nMyth', context);
const createPier = runInContext(scripts[1] + '\ncreatePier', context);
const tick = 1 / 60;
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const clone = value => JSON.parse(JSON.stringify(value));

test('standalone resources are local, the CSP pins every inline script and style byte', () => {
  assert.doesNotMatch(source, /(?:https?|wss?|ftp):\/\/|(?:src|href)\s*=\s*["']\/\/|<script\b[^>]*\bsrc\s*=|<link\b[^>]*stylesheet|@import\s|\burl\s*\(/i);
  assert.doesNotMatch(source, /\bon(?:click|load|error|pointerdown|touchstart)\s*=|<base\b/i);
  const policy = source.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
  assert.ok(policy);
  for (const scope of ['default-src', 'connect-src', 'base-uri', 'object-src', 'form-action']) {
    assert.ok(policy.includes(`${scope} 'none'`), scope);
  }
  assert.doesNotMatch(policy, /unsafe-|https?:|\*/);
  assert.match(policy, /img-src data:/);
  assert.equal(scripts.length, source.match(/<script\b/g).length);
  const pinned = scripts.map((js, i) => {
    new Script(js, { filename: `sisyphus:${i}` });
    assert.doesNotMatch(js, /\b(?:fetch|eval|XMLHttpRequest|WebSocket|EventSource|import)\s*\(/);
    return hash(js);
  });
  assert.equal(policy.match(/script-src ([^;]+)/)[1], pinned.join(' '));
  const styles = Array.from(source.matchAll(/<style>([\s\S]*?)<\/style>/g), m => hash(m[1]));
  assert.equal(policy.match(/style-src ([^;]+)/)[1], styles.join(' '));
  const images = [...source.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)];
  assert.ok(images.length >= 8);
  for (const [, data] of images) {
    assert.ok(data.startsWith('data:image/webp;base64,'));
    const buf = Buffer.from(data.split(',')[1], 'base64');
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
    assert.equal(buf.readUInt32LE(4) + 8, buf.length);
  }
  assert.match(source, /prefers-reduced-motion:\s*reduce/);
});

test('registry keys, campaign gates, relic sets, celestial prerequisites and DLC rewards resolve', () => {
  for (const rows of [M.EXPANSIONS, M.BIOME_ATLAS, M.BOULDERS, M.MOUNTAIN_GODS, M.MODULES, M.ORACLES,
    M.STONE_RELICS, M.RELIC_SETS, M.FURY_MUTATORS, M.TEMPLE_NODES]) {
    assert.equal(new Set(rows.map(item => item.id)).size, rows.length);
  }
  assert.equal(M.chapters.myth.route.length, 9);
  assert.equal(new Set(M.chapters.myth.route.map(i => M.gods[i].biome)).size, 6);
  assert.equal(M.gods[M.chapters.styx.route.at(-1)].name, '渡魂石巨灵');
  assert.equal(M.gods[M.chapters.storm.route.at(-1)].name, '风暴泰坦');
  for (const c of M.EXPANSIONS) {
    assert.ok(c.route.length >= 3);
    assert.ok(c.tales.length >= c.camps.length);
    for (const id of c.route) {
      const g = M.gods[id];
      assert.ok(g.hp > 0 && g.metres > 0 && M.biomes[g.biome] && g.lore && g.move);
      assert.ok(['echo', 'ram', 'beat'].includes(g.ward));
    }
  }
  assert.equal(new Set(M.chapters.endless.route).size, M.MOUNTAIN_GODS.length);
  for (const set of M.RELIC_SETS) {
    assert.equal(set.reqs.length, 3);
    for (const id of set.reqs) assert.equal(M.relics[id].set, set.id);
  }
  const seen = new Set();
  for (const node of M.TEMPLE_NODES) {
    assert.ok(node.requires.every(id => seen.has(id)), node.name);
    seen.add(node.id);
  }
});

function run({ chapter = 'myth', fury = 0, seed = 44, mode = 'rhythm', pick = 0, loop = 0, geared = false } = {}) {
  const state = M.profile();
  state.cycles = Math.ceil(fury / 2);
  if (chapter === 'endless') state.cleared.push('storm');
  if (geared) {
    for (const m of M.MODULES) state.levels[m.id] = m.max;
    for (const n of M.TEMPLE_NODES) state.temple[n.id] = n.max;
    state.unlocked = M.STONE_RELICS.map(r => r.id);
    state.equipped = ['smith', 'grit', 'combo', 'gale', 'tamer'];
    state.owned = M.BOULDERS.map(b => b.id);
    state.boulder = 8;
  }
  const x = new M.Expedition(state);
  assert.ok(x.select(chapter));
  assert.ok(x.setFury(fury));
  assert.ok(x.begin(seed));
  const r = x.r, times = [], income = [], gates = [];
  let at = 0, cash = state.sweat, choices = 0;
  for (let frame = 0; frame < 60 * 950; frame++) {
    if (r.phase === 'choice') {
      choices++;
      assert.deepEqual(Array.from(r.choices, id => M.oracles[id].kind), ['gift', 'curse', 'offer']);
      assert.equal(new Set(r.choices).size, 3);
      const raw = M.encode(state);
      assert.equal(M.encode(M.decode(raw)), raw, 'a save must not reroll an offer');
      if (r.reason === 'victory') {
        times.push(r.elapsed - at);
        at = r.elapsed;
        income.push(state.sweat - cash);
        cash = state.sweat;
        gates.push(M.target(r).id);
      }
      const id = r.choices[typeof pick === 'function' ? pick(r) : pick];
      assert.equal(x.choose(id), true);
      assert.equal(x.choose(id), false);
      if (loop && r.wins >= loop) break;
      continue;
    }
    if (!M.isPlaying(r)) break;
    if (frame % 60 === 0) {
      for (const n of [...Object.values(r), ...Object.values(x.a)]) {
        if (typeof n === 'number') assert.ok(Number.isFinite(n));
      }
      assert.ok(r.speed >= -6 && r.speed <= 31 && r.stamina > 0 && r.stamina <= x.a.life);
      assert.ok(r.soul >= 0 && r.soul <= 100 && r.stone > 0 && r.stone <= 100);
    }
    const hold = mode === 'hold' || mode === 'neglect';
    const beat = M.rhythm(r, x.a).beat;
    if (r.beatTime >= (hold ? .87 / (1 + x.a.haste) : beat)) x.push(hold);
    if (mode !== 'neglect' && r.danger <= .29) x.counter();
    if (mode !== 'neglect' && r.soul >= 60 - x.a.discount) x.dash();
    x.step(tick);
  }
  assert.doesNotThrow(() => M.decode(M.encode(state)));
  return { x, state, r, times, income, gates, choices };
}

test('untrained rhythm, assisted pushing and a fully equipped Fury X run clear all nine gates', t => {
  const clean = run(), held = run({ mode: 'hold' });
  const cursed = run({ fury: 10, pick: 1 });
  assert.equal(cursed.r.reason, 'spent');
  assert.ok(cursed.r.wins >= 6, 'the high-risk build should remain viable well into the run');
  const fury = run({ fury: 10, pick: r => r.stamina <= 45 ? 2 : 1 }), full = run({ geared: true, fury: 10 });
  for (const trial of [clean, held, fury, full]) {
    const { r, times, income, choices, state } = trial;
    assert.equal(r.phase, 'summit');
    assert.equal(times.length, 9);
    assert.equal(choices, 14);
    assert.equal(state.best, M.summitHeight(M.chapters.myth));
    assert.ok(times.every(sec => sec >= 5 && sec < 65), times.join(', '));
    assert.ok(times.slice(1).every((v, i) => v < times[i] * 1.85), 'stage wall');
    assert.ok(income.every(n => n >= 18 && n <= 155), income.join(', '));
    assert.ok(state.trophies >= 80 && state.trophies <= 560);
    assert.ok(r.parries > 8);
  }
  assert.equal(held.r.perfect, 0);
  assert.ok(clean.r.elapsed * 1.3 < held.r.elapsed);
  assert.ok(full.r.elapsed > clean.r.elapsed * .5);
  assert.ok(clean.state.sweat < 600 && clean.state.trophies < 200);
  assert.equal(run({ mode: 'neglect' }).r.phase, 'failed');
  t.diagnostic(`Simulated active seconds, seed 44: rhythm ${clean.r.elapsed.toFixed(1)}, hold + counters ${held.r.elapsed.toFixed(1)}, Fury X ${fury.r.elapsed.toFixed(1)}, max gear Fury X ${full.r.elapsed.toFixed(1)}`);
});

test('training and forging have bounded diminishing returns, paid levels and finite prices', () => {
  const x = new M.Expedition();
  assert.equal(M.CONDITIONING_MODULES.length, 6);
  assert.equal(M.FORGE_MODULES.length, 4);
  for (const m of M.MODULES) {
    let delta = Number.MAX_VALUE;
    const start = x.a[m.stat];
    for (let level = 0; level < m.max; level++) {
      const n = M.price(m, level), change = M.progress(m, level + 1) - M.progress(m, level);
      assert.ok(change < delta && change > 0);
      assert.ok(Number.isSafeInteger(n) && n > 0 && n < 350);
      if (level) assert.ok(n / M.price(m, level - 1) < 1.7);
      delta = change;
      x.s[m.currency] = n - 1;
      assert.equal(x.improve(m.id), false);
      x.s[m.currency]++;
      assert.equal(x.improve(m.id), true);
      assert.equal(x.s[m.currency], 0);
      assert.equal(x.s.levels[m.id], level + 1);
    }
    assert.equal(x.improve(m.id), false);
    assert.ok(x.a[m.stat] > start && x.a[m.stat] - start <= m.value);
  }
  assert.ok(x.a.life < 145 && x.a.power < .25 && x.a.drive < .25);
  assert.ok(x.s.unlocked.includes('smith'));
  assert.equal(x.useStone(8), false);
  x.s.trophies = M.BOULDERS[1].cost;
  assert.equal(x.useStone(1), true);
  assert.equal(x.s.trophies, 0);
  assert.ok(x.useStone(0) && x.useStone(1));
});

function combat(id, rank = 0) {
  const x = new M.Expedition();
  const c = M.EXPANSIONS.find(o => o.route.includes(id));
  x.s.cycles = 5;
  x.setFury(rank);
  x.select(c.id);
  x.begin(11);
  const r = x.r;
  r.stage = c.route.indexOf(id);
  r.passedCamp = true;
  r.high = r.metres = M.target(r).metres - .05;
  r.speed = 12;
  x.step(tick);
  assert.equal(r.phase, 'boss');
  return x;
}

test('momentum, rollback, input cooldowns and one-time altitude rewards use the actual step function', () => {
  const x = new M.Expedition();
  x.begin(480);
  const r = x.r;
  assert.ok(x.push());
  const base = r.speed;
  for (let i = 0; i < 100; i++) assert.equal(x.push(), false);
  for (let i = 0; i < 46; i++) x.step(tick);
  assert.ok(r.speed < base);
  x.push();
  assert.equal(r.combo, 1);
  assert.ok(r.speed > base);
  assert.ok(x.dash());
  assert.equal(x.dash(), false);
  while (r.high < 46) {
    if (r.beatTime >= .76) x.push();
    x.step(tick);
    assert.ok(r.elapsed < 12);
  }
  const balance = x.s.sweat;
  assert.equal(balance, 28);
  for (let i = 0; i < 420; i++) x.step(tick);
  assert.ok(r.metres < r.high && r.high - r.metres <= 14.001);
  for (let i = 0; i < 120; i++) {
    if (r.beatTime >= .76) x.push();
    x.step(tick);
  }
  assert.equal(x.s.sweat, balance);
  const before = M.encode(x.s);
  x.step(NaN);
  x.step(Infinity);
  x.step(-1);
  assert.equal(M.encode(x.s), before);
});

test('telegraphed counters, precision hits, charged slams and enraged shields have different outcomes', () => {
  const echo = combat(0), miss = combat(0), guard = combat(0);
  for (const x of [echo, miss, guard]) x.r.danger = .6;
  guard.counter();
  for (let i = 0; i < 38; i++) {
    if (i === 16) echo.counter();
    for (const x of [echo, miss, guard]) x.step(tick);
  }
  assert.equal(echo.r.shield, 0);
  assert.equal(echo.r.parries, 1);
  assert.ok(miss.r.stamina < guard.r.stamina && guard.r.stamina <= echo.r.stamina);
  const beat = combat(1);
  for (let i = 0; i < 2; i++) {
    beat.r.beatTime = M.rhythm(beat.r, beat.a).beat;
    beat.push();
  }
  assert.equal(beat.r.shield, 0);
  const ram = combat(2);
  ram.r.soul = 60;
  ram.dash();
  assert.equal(ram.r.soul, 0);
  assert.equal(ram.r.shield, 0);
  const wrath = combat(2, 3);
  const first = wrath.r.shield;
  wrath.hurtBoss(wrath.r.hp * .63);
  assert.ok(wrath.r.second && wrath.r.shield > first);
  assert.equal(wrath.r.hp, M.stageHP(wrath.r) / 2);
  assert.ok(M.interval(wrath.r) < M.interval(ram.r));
});

test('the offers are deterministic but varied, reroll-proof, and rare cards require the temple', () => {
  const pool = new Set(), rare = new Set(), offered = new Set();
  for (let seed = 0; seed < 240; seed++) {
    const x = new M.Expedition();
    x.s.temple.seer = seed % 2;
    x.begin(seed * 71231);
    x.offer('camp');
    const r = x.r;
    const n = r.seed;
    const copy = M.decode(M.encode(x.s));
    assert.equal(copy.run.seed, n);
    const cloneGame = new M.Expedition(copy);
    assert.equal(cloneGame.select('storm'), false);
    assert.equal(cloneGame.ascend(), null);
    assert.equal(cloneGame.choose('not-an-offer'), false);
    assert.equal(cloneGame.push(), false);
    const before = M.encode(copy);
    cloneGame.step(tick);
    assert.equal(M.encode(copy), before);
    for (const id of r.choices) {
      const o = M.oracles[id];
      if (o.rare) {
        assert.ok(x.s.temple.seer);
        rare.add(id);
      }
      if (o.kind === 'offer') offered.add(id);
      else pool.add(id);
    }
  }
  assert.equal(pool.size, 28);
  assert.equal(rare.size, 4);
  assert.equal(offered.size, 4);
  for (const school of Object.keys(M.SCHOOLS)) {
    const rows = M.ORACLES.filter(o => o.school === school);
    assert.ok(rows.filter(o => o.kind === 'gift').length >= 4);
    assert.ok(rows.filter(o => o.kind === 'curse').length >= 2);
  }
});

test('each three-stone resonance boosts its school, with no multiplication of curse penalties', () => {
  for (const set of M.RELIC_SETS) {
    const x = new M.Expedition();
    x.s.unlocked = M.STONE_RELICS.map(o => o.id);
    x.begin(2);
    const curse = M.ORACLES.find(o => o.school === set.school && o.kind === 'curse');
    x.r.build[curse.id] = 1;
    x.refresh();
    const [good] = Object.keys(curse.fx);
    const [bad] = Object.keys(curse.cost);
    const original = x.a[good], penalty = x.a[bad];
    set.reqs.forEach((id, i) => {
      assert.equal(x.equip(id), true);
      assert.equal(M.resonance(x.s, set.school), [.12, .22, .4][i]);
    });
    assert.equal(M.activeSet(x.s, set), true);
    assert.ok(x.a[good] > original);
    assert.equal(x.a[bad], penalty);
    assert.equal(x.equip(x.s.unlocked.find(k => !x.s.equipped.includes(k))), false);
    assert.ok(x.equip(set.reqs[0]));
    assert.equal(M.activeSet(x.s, set), false);
  }
});

test('four builds affect actual slam, combo cadence, counter and damage over time', () => {
  const normal = combat(8), more = combat(8);
  more.r.build = { meteor: 1, quake: 1, crush: 1 };
  more.refresh();
  for (const x of [normal, more]) { x.r.soul = 80; x.dash() }
  assert.ok(more.r.hp < normal.r.hp && more.r.soul > normal.r.soul);
  const chain = combat(8);
  chain.r.build = { pulse: 1, chorus: 1, temper: 1 };
  chain.refresh();
  assert.ok(M.rhythm(chain.r, chain.a).beat < M.rhythm(normal.r, normal.a).beat);
  for (let i = 0; i < 3; i++) {
    chain.r.beatTime = M.rhythm(chain.r, chain.a).beat;
    chain.push();
  }
  assert.equal(chain.r.combo, 3);
  assert.ok(M.stageHP(chain.r) - chain.r.hp >= 26);
  const reflect = combat(6);
  reflect.r.build = { bronze: 1, return: 1, breathe: 1 };
  reflect.refresh();
  reflect.r.danger = .55;
  reflect.r.stamina = 55;
  reflect.counter();
  assert.equal(reflect.r.parries, 1);
  assert.ok(reflect.r.stamina >= 68);
  const fire = combat(8);
  fire.r.build = { spark: 1, blast: 1, phoenix: 1 };
  fire.refresh();
  fire.r.beatTime = .76;
  fire.push();
  const before = fire.r.hp;
  for (let frame = 0; frame < 60; frame++) fire.step(tick);
  assert.ok(fire.r.shield > 0 && before - fire.r.hp >= 9.99);
});

test('rebirth consumes a journey exactly once, carries permanent currency and unlocks stars', () => {
  const { x, r, state } = run({ chapter: 'storm' });
  const grant = M.settlement(r);
  const heir = state.heir;
  assert.ok(grant.embers > 0 && grant.shards > 0 && heir);
  assert.equal(x.setFury(1), false);
  assert.deepEqual(clone(x.ascend()), clone(grant));
  assert.equal(state.cycles, 1);
  assert.equal(state.run, null);
  assert.equal(x.ascend(), null);
  assert.equal(state.embers, grant.embers);
  assert.equal(state.shards, grant.shards);
  assert.ok(!x.learn('seer'));
  assert.ok(x.learn('root'));
  assert.ok(x.learn('socket'));
  assert.equal(M.slots(state), 4);
  assert.ok(x.learn('soul'));
  assert.ok(x.a.life > 100);
  const unspent = state.embers;
  assert.equal(x.setFury(3), false);
  assert.equal(x.setFury(2), true);
  assert.ok(x.begin(711));
  assert.equal(x.r.build[heir], 1);
  assert.equal(state.heir, '');
  assert.ok(x.r.soul >= 45);
  assert.equal(x.r.fury, 2);
  assert.equal(x.r.metres, 0);
  assert.equal(x.r.wins, 0);
  assert.equal(state.embers, unspent);
  x.ascend();
  assert.equal(state.cycles, 1, 'empty restarts cannot mint permanent resources');
  assert.equal(state.embers, unspent);
  const snapshot = M.decode(M.encode(state));
  assert.equal(snapshot.temple.root, 1);
  assert.ok(snapshot.owned.includes(10));
});

test('all eleven difficulty tiers have monotonic payouts, actual mutators and bounded HP growth', () => {
  let previous = 0;
  for (let f = 0; f <= 10; f++) {
    const { r } = combat(4, f);
    r.wins = 3;
    r.camps = 2;
    const value = M.settlement(r).embers;
    assert.ok(value > previous);
    previous = value;
    assert.equal(Object.values(M.penalties(r)).filter(Boolean).length, f);
    assert.ok(M.multiplier(f) >= 1 && M.multiplier(f) <= 3.2);
  }
  const low = combat(0), high = combat(0, 10);
  assert.ok(M.gravity(high.r, high.a) > M.gravity(low.r, low.a));
  assert.ok(M.interval(high.r) < M.interval(low.r));
  assert.ok(M.parryWindow(high.r, high.a) < M.parryWindow(low.r, low.a));
  assert.ok(M.timeLimit(high.r) < M.timeLimit(low.r));
  for (const x of [low, high]) {
    x.r.stamina = 40;
    x.r.danger = .001;
    x.step(tick);
  }
  assert.ok(low.r.stone === 100 && high.r.stone < 100);
  high.r.segmentTime = M.timeLimit(high.r);
  high.step(tick);
  assert.equal(high.r.reason, 'late');
  const crack = combat(2, 6);
  crack.r.stone = 1;
  crack.r.danger = .01;
  crack.step(tick);
  assert.equal(crack.r.reason, 'broken');
  for (const c of M.EXPANSIONS.filter(o => !o.endless)) {
    const x = new M.Expedition();
    x.select(c.id);
    x.begin(1);
    let lastHP = 0, lastLength = 0;
    c.route.forEach((id, stage) => {
      x.r.stage = stage;
      const hp = M.stageHP(x.r), metres = M.target(x.r).metres;
      assert.ok(hp > lastHP && metres > lastLength);
      if (stage) assert.ok(hp / lastHP < 1.45 && metres / lastLength < 1.32);
      lastHP = hp;
      lastLength = metres;
    });
  }
});

test('Styx inverts gravity and has a second rock; the storm can be caught or dodged', () => {
  const x = new M.Expedition();
  x.select('styx');
  x.begin(3);
  assert.equal(M.hazard(x.r), 'gargoyle');
  x.r.segmentTime = 4.1;
  assert.ok(M.reversal(x.r) && M.gravity(x.r, x.a) < 0);
  x.r.danger = .2;
  x.counter();
  assert.equal(M.hazard(x.r), 'shard');
  assert.ok(x.r.danger < 1.5);
  for (let i = 0; i < 60; i++) x.step(tick);
  assert.ok(x.counter());
  assert.equal(x.r.parries, 2);
  const storm = combat(14), dodge = combat(14);
  assert.equal(M.hazard(storm.r), 'bolt');
  for (const g of [storm, dodge]) g.r.danger = .21;
  storm.counter();
  assert.equal(storm.r.lightning, 2);
  storm.push();
  assert.equal(storm.r.lightning, 1);
  dodge.dash();
  for (let i = 0; i < 18; i++) dodge.step(tick);
  assert.equal(dodge.r.lightning, 0);
  assert.ok(dodge.r.stamina > 95);
});

test('both expansions grant unique stones, inscriptions and lore; the ladder loops with its build', t => {
  const fresh = new M.Expedition();
  assert.equal(fresh.select('endless'), false);
  for (const [chapter, stone, set] of [['styx', 9, 'ferry'], ['storm', 10, 'thunder']]) {
    const { x, r, state, gates, choices } = run({ chapter, fury: 10 });
    assert.equal(r.phase, 'summit');
    assert.deepEqual(gates, Array.from(M.chapters[chapter].route));
    assert.equal(choices, 6);
    assert.equal(state.tales.length, 3);
    assert.ok(state.owned.includes(stone));
    assert.ok(M.RELIC_SETS.find(o => o.id === set).reqs.every(k => state.unlocked.includes(k)));
    x.ascend();
    assert.ok(x.useStone(stone));
    assert.equal(x.select('endless'), chapter === 'storm');
  }
  const { x, r, state, gates } = run({ chapter: 'endless', loop: 32 });
  assert.equal(r.wins, 32);
  assert.equal(state.stats.ladder, 32);
  assert.equal(M.depth(r), 6);
  assert.equal(M.fury(r), 6);
  assert.equal(gates[0], gates[15]);
  assert.equal(gates[0], gates[30]);
  assert.ok(Object.keys(r.build).length >= 14);
  assert.ok(Object.values(r.build).every(n => n <= 3));
  assert.ok(x.ascend().embers >= 64);
  assert.equal(state.stats.ladder, 32);
  t.diagnostic(`Ladder: ${gates.length} victories, ${r.elapsed.toFixed(1)} simulated seconds`);
});

function legacySave() {
  return JSON.stringify({
    level: 57, sweat: 250000, trophies: 780, bestAltitude: 65000, equippedBoulder: 3,
    ownedBoulders: [0, 2, 3, 999], conqueredGods: [0, 1, 2, 3, 4],
    unlockedRelics: ['spring', 'gale', 'grit'], equippedRelics: ['spring', 'gale', 'bogus'],
    talents: { C1: 7, L1: 4, R1: 2 }, solarEmbers: 6, ascensionCount: 2, astralPerks: { power: 1 },
    stats: { totalSquats: 126, totalClimbs: 13, maxCombo: 23, perfectBreaths: 108 },
    condLevels: { grip: 7, lift: 2 }, forgeLevels: { grooves: 124, density: 4 },
    muted: true, shakeEnabled: false
  });
}

test('v4 migration retains identity, records, equipment, settings and bounded advancement', () => {
  const state = M.decode(legacySave());
  assert.equal(M.LEGACY_KEY, 'sisyphus_mountain_gods_exp_v4');
  assert.equal(state.oldHeight, 65000);
  assert.deepEqual(Array.from(state.gods), [0, 1, 2, 3, 4]);
  assert.deepEqual(Array.from(state.owned), [0, 2, 3]);
  assert.deepEqual(Array.from(state.equipped), ['spring', 'gale']);
  assert.equal(state.boulder, 3);
  assert.equal(state.embers, 6);
  assert.equal(state.cycles, 2);
  assert.equal(state.stats.pushes, 126);
  assert.equal(state.levels.grip, 7);
  assert.equal(state.levels.grooves, 8);
  assert.ok(state.sweat > 0 && state.sweat <= 1200);
  assert.ok(state.muted && state.reduced);
  const exported = M.encode(state);
  assert.equal(M.encode(M.decode(exported)), exported);
  assert.ok(exported.length < 10000);
});

test('truncated, mistyped, mismatched and out-of-domain snapshots cannot become a live game', () => {
  const x = combat(8);
  x.offer('camp');
  const clean = M.encode(x.s);
  const bad = JSON.parse(clean);
  bad.data.embers = 100000;
  for (const raw of [null, '', 'null', '{}', '{"game":"other"}', '{', clean.slice(0, -5),
    JSON.stringify(bad), clean.replace('"v":1', '"v":2'), 'x'.repeat(120001)]) assert.throws(() => M.decode(raw));
  for (const mutate of [
    s => { s.levels.grip = -1 },
    s => { s.boulder = 99 },
    s => { s.run.choices = ['meteor', 'meteor', 'meteor'] },
    s => { s.run.phase = 'ghost' },
    s => { s.run.build.meteor = 8 },
    s => { s.run.stage = 90 },
    s => { s.run.stamina = Infinity },
    s => { s.run.metres = NaN },
    s => { s.equipped = ['missing'] },
    s => { s.chapter = '<img onerror=alert(1)>' },
    s => { s.run.shield = 90000 },
    s => { s.embers = '99' }
  ]) {
    const state = clone(x.s);
    mutate(state);
    assert.throws(() => M.decode(M.encode(state)));
  }
});

function fakePier(embedded, entries = {}) {
  const messages = [], notices = [], states = [], settings = [], hooks = {};
  const store = new Map(Object.entries(entries));
  const parent = { postMessage: message => messages.push(message) };
  let current, loads = 0, localAccess = 0;
  const host = {
    addEventListener: (kind, callback) => { hooks[kind] = callback },
    setInterval: fn => { hooks.interval = fn },
    get localStorage() {
      localAccess++;
      if (embedded) throw Error('embedded mode attempted browser storage');
      return { getItem: key => store.get(key) ?? null, setItem: (key, raw) => store.set(key, raw) };
    }
  };
  host.parent = embedded ? parent : host;
  const doc = { hidden: false, addEventListener: host.addEventListener };
  const bridge = createPier(host, doc, {
    read: () => current, notice: s => notices.push(s), pause: next => states.push(next),
    load(s) { current = s; loads++ }, options: data => settings.push(data)
  });
  const channel = 'black-shores.pier.v1';
  const send = (kind, extra = {}, source = parent) => hooks.message({ source, data: { channel, kind, ...extra } });
  bridge.mount();
  return { bridge, doc, hooks, store, messages, notices, states, settings, send,
    kinds: () => messages.map(m => m.kind),
    get loads() { return loads }, get state() { return current }, get localAccess() { return localAccess } };
}

test('black-shores.pier.v1 accepts the parent once, retries a failed write and flushes before left', () => {
  const p = fakePier(true);
  assert.deepEqual(p.kinds(), ['hello']);
  assert.ok(p.bridge.frozen);
  p.send('init', { data: legacySave() }, {});
  p.send('init', { channel: 'other' });
  p.send('init', { game: 'road' });
  p.bridge.progress('spoof');
  assert.equal(p.loads, 0);
  const state = M.profile();
  state.embers = 42;
  p.send('init', { data: M.encode(state) });
  p.send('init', { data: null });
  assert.equal(p.loads, 1);
  assert.equal(p.state.embers, 42);
  assert.deepEqual(p.kinds(), ['hello', 'ready']);
  p.send('options', { soundOn: false, juiceOn: false });
  assert.equal(p.settings[0].soundOn, false);
  p.bridge.progress('conquer');
  assert.equal(p.messages.at(-1).action, 'conquer');
  p.state.embers++;
  p.send('pause');
  assert.equal(p.bridge.frozen, true);
  assert.equal(M.decode(p.messages.at(-1).data).embers, 43);
  const count = p.messages.length;
  p.bridge.progress('must-be-ignored');
  p.hooks.interval();
  assert.equal(p.messages.length, count);
  p.send('saved', { ok: false });
  p.send('resume');
  p.hooks.interval();
  assert.equal(p.messages.length, count + 1);
  p.send('saved', { ok: true });
  p.hooks.interval();
  assert.equal(p.messages.length, count + 1);
  assert.deepEqual(p.states, [true, false]);
  p.doc.hidden = true;
  p.hooks.visibilitychange();
  assert.ok(p.bridge.frozen && p.kinds().includes('hidden'));
  p.send('resume');
  assert.ok(p.bridge.frozen);
  p.doc.hidden = false;
  p.hooks.visibilitychange();
  assert.equal(p.bridge.frozen, false);
  p.bridge.back();
  assert.equal(p.kinds().at(-1), 'back');
  p.state.embers++;
  p.send('leave');
  assert.deepEqual(p.kinds().slice(-2), ['save', 'left']);
  assert.equal(M.decode(p.messages.at(-2).data).embers, 44);
  p.send('resume');
  p.send('leave');
  assert.equal(p.kinds().filter(k => k === 'left').length, 1);
  assert.ok(p.bridge.frozen);
  assert.ok(p.messages.every(m => m.channel === 'black-shores.pier.v1' && m.game === 'sisyphus'));
  assert.equal(p.localAccess, 0);
});

test('standalone saving, legacy import, rotating backup and corruption protection', () => {
  const key = M.SAVE_KEY, backup = key + '.bak', raw = legacySave();
  const local = fakePier(false, { [M.LEGACY_KEY]: raw });
  assert.equal(local.state.oldHeight, 65000);
  assert.equal(local.store.get(M.LEGACY_KEY), raw);
  assert.equal(M.decode(local.store.get(key)).boulder, 3);
  local.state.embers = 64;
  local.hooks.interval();
  assert.equal(M.decode(local.store.get(backup)).embers, 6);
  local.state.embers++;
  local.hooks.pagehide();
  assert.equal(M.decode(local.store.get(key)).embers, 65);
  assert.deepEqual(local.kinds(), []);
  const damaged = fakePier(false, { [key]: '{"bad"', [backup]: local.store.get(backup) });
  assert.equal(damaged.state.embers, 64);
  assert.ok(!damaged.bridge.protected);
  assert.equal(M.decode(damaged.store.get(key)).embers, 64);
  const corrupt = fakePier(false, { [key]: 'broken', [backup]: 'not-json' });
  assert.ok(corrupt.bridge.protected);
  corrupt.hooks.pagehide();
  assert.equal(corrupt.store.get(key), 'broken');
  corrupt.bridge.unlock();
  assert.equal(M.decode(corrupt.store.get(key)).chapter, 'myth');
  const guest = fakePier(true);
  guest.send('init', { data: 'bad' });
  guest.send('leave');
  assert.deepEqual(guest.kinds(), ['hello', 'ready', 'left']);
  assert.equal(guest.localAccess, 0);
});

function growth(seed = 42) {
  const x = new M.Expedition(M.profile(seed));
  return { x, p: x.pantheon, d: x.s.divine };
}

function unchanged(x, action) {
  const before = M.encode(x.s);
  assert.equal(action(), false);
  assert.equal(M.encode(x.s), before, 'rejected transaction changed inventory, counters or RNG');
}

test('the complete original WebP atlas and exact per-block CSP survive the extension', () => {
  const atlas = Array.from(source.matchAll(/<img id="art-([^"]+)" alt="" src="data:image\/webp;base64,([^"]+)"/g),
    m => m[1] + ':' + createHash('sha256').update(m[2]).digest('base64'));
  assert.equal(atlas.length, 13);
  assert.equal(createHash('sha256').update(atlas.join('|')).digest('base64'), 'feIIDPph0e9yHOeIKsHkT+UIfjnHJYqMTdkXiJuiOyQ=');
  assert.doesNotMatch(source, /<[^>]+\son[a-z]+\s*=/i);
  const policy = source.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const tag of ['script', 'style']) {
    const blocks = Array.from(source.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g')), m => hash(m[1]));
    assert.deepEqual(policy.split('; ').filter(part => part.startsWith(tag + '-src ')), [`${tag}-src ${blocks.join(' ')}`]);
  }
});

test('base 0.6% and 5.1% occupy disjoint intervals, soft pity starts on 70 and hard pity on 80', () => {
  for (let n = 1; n < 70; n++) assert.equal(M.fiveRate(n), .006);
  for (let n = 70; n < 80; n++) assert.equal(M.fiveRate(n), (6 + 60 * (n - 69)) / 1000);
  assert.equal(M.fiveRate(80), 1);
  assert.deepEqual(clone(M.wishOdds({ five: 0, four: 0 })), { five: .006, four: .051 });
  // Seeds bracket the edges at .006, .057 and .066 within 0.00001.
  for (const [seed, misses, stars] of [[22629, 0, 5], [48432, 0, 4], [17600, 0, 4], [113071, 0, 3],
    [33105, 68, 3], [33105, 69, 5], [58908, 69, 4], [66476, 78, 3], [66476, 79, 5]]) {
    const { p, d } = growth();
    d.rng.wish = seed;
    d.theme.five = misses;
    d.tickets = 1;
    const h = p.wish(1)[0];
    assert.equal(M.gifts[h.id].stars, stars, `seed ${seed}, pull ${misses + 1}`);
    assert.equal(d.theme.five, stars === 5 ? 0 : misses + 1);
    assert.equal(d.theme.four, stars >= 4 ? 0 : 1);
  }
  const { p, d } = growth();
  d.theme.four = 9;
  d.rng.wish = 66476;
  d.tickets = 1;
  assert.equal(M.gifts[p.wish(1)[0].id].stars, 4);
});

test('a real 160-pull tail misses the featured core on 80 and guarantees it on 160', () => {
  const { p, d } = growth();
  d.rng.wish = 50;
  d.tickets = 160;
  const gold = [];
  let sinceFour = 0;
  for (let i = 1; i <= 160; i++) {
    const h = p.wish(1)[0], stars = M.gifts[h.id].stars;
    sinceFour = stars >= 4 ? 0 : sinceFour + 1;
    assert.ok(sinceFour < 10);
    if (stars === 5) gold.push([i, h.id, h.tag]);
    assert.equal(d.guarantee, i >= 80 && i < 160);
  }
  assert.deepEqual(gold, [[80, 'apollo', 'miss'], [160, 'ares', 'guaranteed']]);
  assert.equal(d.history.length, M.HISTORY_LIMIT);
  assert.equal(d.pulls, 160);
  assert.equal(d.tickets, 0);
  assert.equal(d.theme.five, 0);
});

test('50/50, two shared UP banners, independent standard pity and Radiance across guarantees and reloads', () => {
  let { x, p, d } = growth();
  d.tickets = 10;
  function golden(seed) {
    d.rng.wish = seed;
    d[M.banners[d.banner].pool].five = 79;
    return p.wish(1)[0];
  }
  assert.equal(golden(2).tag, 'up');
  assert.equal(golden(3).tag, 'miss');
  assert.equal(d.losses, 1);
  assert.ok(p.switchBanner('standard'));
  assert.equal(golden(3).tag, '');
  assert.ok(d.guarantee);
  p.wish(1);
  assert.equal(d.standard.five, 1);
  assert.ok(p.switchBanner('song'));
  const up = golden(3);
  assert.deepEqual([up.id, up.tag, d.losses], ['apollo', 'guaranteed', 1]);
  assert.equal(golden(3).tag, 'miss');
  assert.equal(d.losses, 2);
  x = new M.Expedition(M.decode(M.encode(x.s)));
  p = x.pantheon;
  d = p.d;
  assert.ok(p.switchBanner('war'));
  assert.equal(golden(3).tag, 'guaranteed');
  assert.equal(d.losses, 2);
  const light = golden(3);
  assert.deepEqual([light.id, light.tag, d.losses, d.guarantee], ['ares', 'capture', 0, false]);
  assert.equal(golden(3).tag, 'miss');
  assert.equal(d.standard.five, 1);
});

test('ten-pull payment is atomic and identical to ten singles, all standard drops are combat resources', () => {
  const { x, p, d } = growth(784);
  assert.ok(p.switchBanner('standard'));
  unchanged(x, () => p.switchBanner('__proto__'));
  d.tickets = 4;
  d.crystals = 6 * 160 - 1;
  unchanged(x, () => p.wish(10));
  for (const bad of [-1, 0, 2, NaN, '10']) unchanged(x, () => p.wish(bad));
  d.crystals++;
  const copy = new M.Expedition(M.decode(M.encode(x.s)));
  assert.deepEqual(clone(p.wish(10)), Array.from({ length: 10 }, () => clone(copy.pantheon.wish(1)[0])));
  assert.equal(M.encode(x.s), M.encode(copy.s));
  assert.deepEqual([d.crystals, d.tickets], [0, 0]);
  d.tickets = 5000;
  const found = new Set();
  for (let n = 0; n < 500; n++) for (const h of p.wish(10)) found.add(h.id);
  assert.equal(M.DIVINE_CORES.filter(o => o.stars === 5).length, 6);
  assert.equal(M.DIVINE_CORES.filter(o => o.stars === 4).length, 6);
  assert.deepEqual(found, new Set(Object.keys(M.gifts)));
  for (const o of M.WHETSTONES) {
    assert.ok(M.stoneBonus(d, o) > 0 && M.stoneBonus(d, o) < o.cap);
    assert.ok(d[o.material] >= d.stones[o.id] * o.amount);
  }
  assert.equal(d.theme.five, 0);
  assert.ok(x.a.might > 0 && x.a.pierce > 0 && x.a.rage > 0);
});

test('duplicate ranks 0–6 grant every core milestone, overflow and targeted ember exchanges cannot mint free copies', () => {
  const { x, p, d } = growth();
  d.tickets = 8;
  for (let rank = 0; rank <= 7; rank++) {
    d.theme.five = 79;
    d.rng.wish = 2;
    const entry = p.wish(1)[0];
    assert.equal(entry.id, 'ares');
    assert.equal(entry.rank, rank);
    assert.equal(d.copies.ares, Math.min(7, rank + 1));
    assert.equal(d.ash, rank === 7 ? 40 : 0);
    assert.equal(x.a.hammer, rank < 1 ? 0 : rank < 6 ? 1 : 2);
    assert.equal(x.a.steadfast, +(rank >= 3));
    assert.equal(x.a.refund, rank >= 5 ? 24 : 0);
    assert.equal(x.a.spoils, +(rank >= 6));
  }
  unchanged(x, () => p.exchange('ares'));
  unchanged(x, () => p.exchange('not-for-sale'));
  for (const o of M.ASH_SHOP) {
    const before = d.ash, amount = d[o.id];
    assert.ok(p.exchange(o.id));
    assert.equal(d.ash, before - o.cost);
    assert.equal(d[o.id], amount + 1);
  }
  d.ash = 3 * M.fragmentCost('hera');
  for (let i = 0; i < 3; i++) assert.ok(p.exchange('hera'));
  assert.deepEqual([d.bits.hera, d.copies.hera, d.ash, x.a.life], [0, 1, 0, 108]);
  unchanged(x, () => p.exchange('tickets'));
  for (const o of M.DIVINE_CORES) {
    const trial = growth();
    for (let n = 1; n <= 7; n++) {
      const before = clone(trial.x.a);
      trial.d.copies[o.id] = n;
      trial.x.refresh();
      assert.notDeepEqual(clone(trial.x.a), before, `${o.name} C${n - 1} has no effect`);
    }
  }
});

function wearEpic(x, slot, set, tier = 1) {
  const d = x.s.divine;
  if (!d.gear.some(e => e.set === set && e.slot === slot)) d.gear.push({ slot, set, tier });
  assert.ok(x.pantheon.inherit(slot, set));
}

test('victory, once-only height bands, perfect and counter tasks fund pillars without a restart exploit', () => {
  const { x, d } = growth();
  x.begin(714);
  assert.equal(x.win(), false);
  x.ascend();
  assert.deepEqual([d.passes, d.seals, d.tickets, d.crystals], [0, 0, 0, 0]);
  x.begin(765);
  const r = x.r;
  Object.assign(r, { passedCamp: true, high: 89.98, metres: 89.98, paid: 1, speed: 11 });
  x.step(tick);
  assert.equal(d.passes, 1);
  r.metres = 89.98;
  x.step(tick);
  assert.equal(d.passes, 1);
  x.s.stats.perfect = 19;
  x.s.stats.parries = 7;
  r.beatTime = .76;
  x.push();
  r.danger = .1;
  x.counter();
  assert.equal(d.passes, 3);
  const boss = combat(0);
  const bank = boss.s.divine;
  boss.hurtBoss(1000);
  boss.hurtBoss(1000);
  assert.deepEqual([bank.seals, bank.tickets, bank.crystals], [1, 1, 40]);
  assert.equal(boss.r.reason, 'victory');
  unchanged(boss, () => boss.win());
  const again = new M.Expedition(M.decode(M.encode(boss.s)));
  assert.ok(again.choose(again.r.choices[0]));
  assert.equal(again.s.divine.seals, 1);
  assert.equal(again.r.spoils, null);
});

test('pillar rolls one of five epics plus a gold artifact, deduplicates, upgrades to primordial and respects bag capacity', () => {
  const { x, p, d } = growth();
  unchanged(x, () => p.pillar());
  d.seals = 1;
  d.passes = M.ARTIFACT_LIMIT;
  let mythical = 0, duplicates = 0;
  for (let i = 1; i <= M.ARTIFACT_LIMIT; i++) {
    const ore = d.ore, drop = p.pillar();
    assert.equal(d.seals, 0);
    assert.equal(d.passes, M.ARTIFACT_LIMIT - i + 1);
    assert.equal(d.artifacts.length, i);
    assert.equal(d.artifacts.at(-1), drop.artifact);
    assert.equal(drop.artifact.subs.length, 4);
    assert.ok(M.EPIC_SLOTS[drop.slot] && M.epicSets[drop.set]);
    if (i % 10 === 0) assert.equal(drop.tier, 2);
    if (drop.tier === 2) mythical++;
    if (drop.salvage) duplicates++;
    assert.ok(d.gear.find(o => o.slot === drop.slot && o.set === drop.set).tier >= drop.tier);
    assert.equal(d.ore - ore, drop.salvage ? 12 + 12 * drop.tier : 12);
  }
  assert.ok(mythical >= 9 && duplicates > 30);
  assert.equal(d.gear.length, 20);
  assert.deepEqual([d.orbs, d.wards, d.frost], [96, 24, 8]);
  unchanged(x, () => p.pillar());
  unchanged(x, () => p.consecrate('atlas', 0, 'flat', ['crit', 'cd']));
  assert.ok(p.recycle(d.artifacts[0].id));
  assert.ok(p.pillar());
  assert.equal(d.passes, 0);
});

test('all four 2/3/5 epic tiers activate at the correct piece count and switch off on inheritance', () => {
  for (const set of M.ABYSS_SETS) {
    const { x, d } = growth();
    for (let i = 0; i < 5; i++) {
      const before = clone(x.a);
      wearEpic(x, i, set.id);
      assert.equal(M.setPieces(d, true, set), i + 1);
      const tier = [2, 3, 5].indexOf(i + 1);
      if (tier !== -1) for (const k of Object.keys(set.tiers[tier][1])) {
        assert.ok(x.a[k] > before[k], `${set.name}, ${i + 1} pieces, ${k}`);
      }
    }
    const key = Object.keys(set.tiers[2][1])[0];
    assert.ok(x.a[key] > 0);
    wearEpic(x, 4, set.id === 'tide' ? 'lyre' : 'tide');
    assert.equal(M.setPieces(d, true, set), 4);
    assert.equal(x.a[key], 0);
  }
});

test('the forge reaches +15 even on a full failure tail, locks levels only on failure and preserves every engraving', () => {
  const { x, p, d } = growth();
  unchanged(x, () => p.enhance(0));
  wearEpic(x, 0, 'lyre');
  unchanged(x, () => p.enhance(0));
  unchanged(x, () => p.enchant(0, 'lion'));
  d.orbs = 3;
  d.ore = 2000;
  d.wards = 20;
  const f = d.forge[0], initial = x.a.might;
  assert.ok(p.enchant(0, 'lion'));
  assert.equal(d.orbs, 2);
  assert.ok(x.a.might > initial);
  unchanged(x, () => p.enchant(0, 'lion'));
  unchanged(x, () => p.enchant(0, 'unknown'));
  for (let i = 1; i <= 10; i++) {
    const before = x.a.might, ore = d.ore, price = M.forgeInfo(f).cost;
    assert.ok(p.enhance(0, true).success);
    assert.equal(f.level, i);
    assert.ok(x.a.might > before);
    assert.equal(ore - d.ore, price);
    assert.equal(d.wards, 20);
  }
  for (let level = 10; level < 15; level++) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      const wards = d.wards;
      d.rng.forge = 66476;
      const result = p.enhance(0, true);
      assert.equal(result.success, false);
      assert.equal(f.level, level);
      assert.equal(f.bless[level - 10], attempt * 25);
      assert.equal(d.wards, wards - +(level > 10));
      assert.equal(d.gear.length, level < 12 ? 1 : 2);
      assert.equal(f.gem, 'lion');
    }
    assert.equal(M.forgeInfo(f).chance, 1);
    const before = d.wards;
    assert.ok(p.enhance(0, true).success);
    assert.equal(d.wards, before);
    assert.equal(f.level, level + 1);
    assert.equal(x.a.independent, level < 12 ? 1 : 1 + .025 * (level - 11));
    if (f.level === 12 || f.level === 15) {
      const snapshot = clone(f);
      const next = level === 11 ? 'tide' : 'meteor';
      wearEpic(x, 0, next, 2);
      assert.deepEqual(clone(f), { ...snapshot, set: next });
      assert.equal(M.equippedEpic(d, 0).tier, 2);
      assert.equal(x.a.flame, f.level);
    }
  }
  unchanged(x, () => p.enhance(0));
  unchanged(x, () => p.inherit(1, 'meteor'));
  assert.equal(M.encode(M.decode(M.encode(x.s))), M.encode(x.s));
});

test('a downgrade and recovery cannot erase pity for the higher level or consume a nonexistent protection ticket', () => {
  const { x, p, d } = growth();
  wearEpic(x, 4, 'execution');
  d.ore = 500;
  const f = d.forge[4];
  f.level = 14;
  d.rng.forge = 66476;
  unchanged(x, () => p.enhance(4, true));
  assert.equal(p.enhance(4).level, 13);
  assert.equal(f.bless[4], 25);
  d.rng.forge = 146468;
  assert.equal(p.enhance(4).level, 14);
  assert.equal(M.forgeInfo(f).bless, 25);
  wearEpic(x, 4, 'tide');
  assert.equal(f.bless[4], 25);
  assert.equal(f.level, 14);
});

function craft(p, slot, set = 'atlas', main = M.ARTIFACT_SLOTS[slot].mains[0]) {
  const fixed = ['crit', 'cd', 'tempo'].filter(k => k !== main).slice(0, 2);
  const o = p.consecrate(set, slot, main, fixed);
  assert.ok(o);
  assert.equal(o.locked, true);
  assert.deepEqual(Array.from(o.subs.slice(0, 2), sub => sub.key), fixed);
  return o;
}

test('five artifact main distributions, targeted double subs and both 2+2 and four-piece resonance', () => {
  const { x, p, d } = growth();
  const allowed = [['flat'], ['life'], ['might', 'rage', 'pierce'], ['crit', 'cd', 'tempo'], ['damage', 'pen', 'ward']];
  assert.deepEqual(clone(M.ARTIFACT_SLOTS.map(o => o.mains)), allowed);
  unchanged(x, () => p.consecrate('atlas', 0, 'flat', ['crit', 'cd']));
  d.frost = 200;
  for (const action of [
    () => p.consecrate('bogus', 0, 'flat', ['crit', 'cd']),
    () => p.consecrate('atlas', 1, 'flat', ['crit', 'cd']),
    () => p.consecrate('atlas', 2, 'rage', ['rage', 'cd']),
    () => p.consecrate('atlas', 2, 'rage', ['crit', 'crit']),
    () => p.consecrate('atlas', 2, 'rage', ['crit', 'missing'])
  ]) unchanged(x, action);
  for (const [i, list] of allowed.entries()) {
    for (const key of list) {
      const before = d.frost, o = craft(p, i, 'atlas', key);
      assert.equal(o.main, key);
      assert.equal(d.frost, before - 2);
      assert.equal(new Set([key, ...o.subs.map(v => v.key)]).size, 5);
      assert.ok(M.mainValue(o) > 0);
    }
    assert.ok(p.equip(d.artifacts.at(-1).id));
  }
  assert.equal(M.wornArtifacts(d).length, 5);
  assert.equal(x.a.hammer, 1);
  assert.ok(x.a.flat > 0 && x.a.life > 100);
  for (let i = 2; i < 5; i++) assert.ok(p.equip(craft(p, i, i === 4 ? 'brine' : 'pyre').id));
  assert.deepEqual(M.ARTIFACT_SETS.map(set => M.setPieces(d, false, set)).join(','), '2,1,0,2');
  assert.equal(x.a.hammer, 0);
  assert.ok(x.a.might >= .12 && x.a.rage >= .16);
  for (const set of M.ARTIFACT_SETS) {
    for (let i = 0; i < 4; i++) assert.ok(p.equip(craft(p, i, set.id).id));
    for (const [, fx] of set.tiers) for (const [key, amount] of Object.entries(fx)) {
      assert.ok(x.a[key] >= amount, `${set.name} ${key} must enter traits`);
    }
  }
  assert.equal(M.wornArtifacts(d).length, 5);
  assert.equal(M.encode(M.decode(M.encode(x.s))), M.encode(x.s));
});

test('five independent jumps at +4/8/12/16/20, crit highlights and the C–ACE scoring scale', () => {
  const { x, d, p } = growth(124);
  d.frost = 2;
  const o = craft(p, 0);
  assert.ok(p.equip(o.id));
  const start = M.mainValue(o), scores = new Set(), hits = [];
  unchanged(x, () => p.refine(o.id, 1));
  d.dust = M.dustCost(0, 20);
  for (let i = 1; i <= 20; i++) {
    const before = clone(o.subs), score = M.rating(o).score;
    const jumps = p.refine(o.id, i);
    assert.equal(jumps.length, +(i % 4 === 0));
    assert.equal(o.level, i);
    assert.equal(o.subs.reduce((n, s) => n + s.n, 0), 4 + Math.floor(i / 4));
    assert.equal(o.subs.filter((s, index) => s.n !== before[index].n).length, jumps.length);
    if (jumps.length) {
      assert.ok(M.rating(o).score > score);
      hits.push([jumps[0].level, jumps[0].key]);
    } else assert.equal(M.rating(o).score, score);
    assert.equal(x.a.flat, M.mainValue(o));
    scores.add(M.rating(o).grade);
  }
  assert.deepEqual(hits, [[4, 'pierce'], [8, 'cd'], [12, 'cd'], [16, 'crit'], [20, 'cd']]);
  assert.equal(d.dust, 0);
  assert.ok(M.mainValue(o) > start && M.isCrit(hits[1][1]));
  assert.deepEqual(clone(M.rating(o)), { grade: 'ACE', score: 83.4 });
  assert.deepEqual([...scores], ['B', 'A', 'S', 'ACE']);
  assert.equal(M.rating({ subs: ['life', 'ward', 'flat', 'rage'].map(key => ({ key, value: 10 })) }).grade, 'C');
  unchanged(x, () => p.refine(o.id, 21));
  unchanged(x, () => p.refine(o.id, 20));
  assert.equal(M.encode(M.decode(M.encode(x.s))), M.encode(x.s));
});

test('bulk feeding spends only surplus +0 C artifacts and returns excess as dust, never a lock or equipped item', () => {
  const { x, p, d } = growth();
  d.passes = 30;
  for (let i = 0; i < 30; i++) p.pillar();
  const [target, locked, worn, trained] = M.fodder(d, 0);
  p.lock(locked.id);
  p.equip(worn.id);
  p.refine(trained.id, 1);
  const keep = d.artifacts.filter(o => M.rating(o).grade !== 'C').map(o => o.id);
  keep.push(locked.id, worn.id, trained.id, target.id);
  const before = d.artifacts.length, dust = d.dust;
  const fed = p.feed(target.id);
  assert.equal(fed.count, 7);
  assert.deepEqual(Array.from(fed.hits, h => h.level), [4, 8, 12, 16, 20]);
  assert.equal(d.artifacts.length, before - fed.count);
  assert.equal(target.level, 20);
  assert.equal(d.dust, dust + 7 * 12 - M.dustCost(0, 20));
  for (const id of keep) assert.ok(p.artifact(id));
  unchanged(x, () => p.feed(target.id));
  unchanged(x, () => p.recycle(locked.id));
  unchanged(x, () => p.recycle(worn.id));
});

test('three-for-one rejects duplicate, equipped, missing and locked material before making a new gold piece', () => {
  const { x, p, d } = growth();
  d.passes = 5;
  const ids = Array.from({ length: 5 }, () => p.pillar().artifact.id);
  p.equip(ids[0]);
  p.lock(ids[1]);
  for (const list of [[3, 4], [3, 3, 4], [3, 4, 99], [1, 3, 4], [2, 3, 4]]) unchanged(x, () => p.fuse(list, 'atlas'));
  unchanged(x, () => p.fuse(ids.slice(2), 'bogus'));
  const fresh = p.fuse(ids.slice(2), 'pyre');
  assert.equal(fresh.set, 'pyre');
  assert.equal(fresh.level, 0);
  assert.ok(M.ARTIFACT_SLOTS[fresh.slot].mains.includes(fresh.main));
  assert.deepEqual(Array.from(d.artifacts, o => o.id), [1, 2, 6]);
  unchanged(x, () => p.fuse(ids.slice(2), 'pyre'));
});

test('one or two reforge locks preserve exact roll values, redistribute only unlocked keys, and never reroll on load', () => {
  const { x, p, d } = growth(124);
  d.frost = 5;
  d.dust = 80;
  const o = craft(p, 0);
  p.refine(o.id, 20);
  p.equip(o.id);
  unchanged(x, () => p.reforge(o.id, ['crit']));
  p.lock(o.id);
  for (const list of [[], ['crit', 'crit'], ['flat'], ['constructor'], ['crit', 'cd', 'pierce']]) {
    unchanged(x, () => p.reforge(o.id, list));
  }
  for (const pins of [['crit', 'cd'], ['cd']]) {
    const before = clone(o.subs), frost = d.frost;
    const restored = new M.Expedition(M.decode(M.encode(x.s)));
    assert.ok(p.reforge(o.id, pins));
    assert.ok(restored.pantheon.reforge(o.id, pins));
    assert.equal(M.encode(restored.s), M.encode(x.s));
    assert.equal(d.frost, frost - pins.length);
    for (const [i, sub] of o.subs.entries()) {
      assert.equal(sub.n, before[i].n);
      if (pins.includes(sub.key)) assert.deepEqual(clone(sub), before[i]);
      else assert.ok(!before.some(old => old.key === sub.key));
    }
    assert.equal(new Set(o.subs.map(sub => sub.key)).size, 4);
    assert.equal(o.level, 20);
  }
  unchanged(x, () => p.reforge(o.id, ['cd']));
});

test('actual push, break, rage, beat crit, block, burn and execution resolve through expedition damage', () => {
  const normal = combat(8), trained = combat(8);
  const p = trained.pantheon, d = p.d;
  d.frost = 10;
  d.dust = 400;
  for (const [slot, main] of ['flat', 'life', 'rage', 'tempo', 'pen'].entries()) {
    const o = craft(p, slot, 'laurel', main);
    p.refine(o.id, 20);
    p.equip(o.id);
  }
  for (const x of [normal, trained]) {
    x.r.soul = x.r.speed = 0;
    x.r.beatTime = M.rhythm(x.r, x.a).beat;
    x.s.divine.rng.battle = 146468;
    x.push();
  }
  assert.ok(trained.r.speed > normal.r.speed && trained.r.soul > normal.r.soul);
  assert.ok(trained.a.life > normal.a.life && trained.r.hp < normal.r.hp);
  const base = combat(8), hammer = combat(8), echo = combat(8);
  hammer.s.divine.copies.ares = 7;
  echo.s.divine.copies.athena = 7;
  for (const x of [base, hammer, echo]) {
    x.refresh();
    x.s.divine.rng.battle = 66476;
    x.r.soul = 90;
    x.r.shield = 10;
    x.strike('ram', 2);
    assert.equal(x.r.shield, 0);
    assert.equal(x.r.soul, 90, 'free slam must not consume soul');
  }
  assert.ok(base.r.hp - hammer.r.hp >= 86);
  assert.equal(base.r.hp - echo.r.hp, 26);
  const before = echo.r.hp;
  echo.resolveHazard('block');
  assert.ok(echo.r.hp < before, 'block wave hits the god');
  hammer.r.combo = 4;
  hammer.r.beatTime = 1.5;
  hammer.step(tick);
  hammer.resolveHazard('hit');
  assert.equal(hammer.r.combo, 4);
  hammer.r.soul = 0;
  hammer.step(tick);
  assert.equal(hammer.r.combo, 0);
  const passes = hammer.s.divine.passes;
  hammer.hurtBoss(10000);
  hammer.hurtBoss(10000);
  assert.equal(hammer.s.divine.passes, passes + 1);
  assert.ok(hammer.r.soul >= 24);
  const crit = combat(8);
  crit.s.divine.copies.apollo = 7;
  crit.refresh();
  crit.r.shield = 0;
  crit.s.divine.rng.battle = 146468;
  const hp = crit.r.hp;
  crit.strike('beat', 10);
  assert.equal(hp - crit.r.hp, 20, 'double perfect crit bonus');
  crit.s.divine.rng.battle = 66476;
  crit.r.beatTime = .76;
  const beforeBeat = crit.r.hp;
  crit.push();
  assert.ok(Math.abs(beforeBeat - crit.r.hp - (18.5 * (1 + crit.a.tempo) * 1.025 + 12)) < 1e-6);
  const burn = combat(8);
  burn.s.divine.copies.hades = 7;
  burn.refresh();
  burn.r.burn = 10;
  burn.r.burnTime = 2;
  const oldHP = burn.r.hp;
  burn.step(.05);
  assert.ok(oldHP - burn.r.hp > .5);
  burn.r.second = true;
  burn.r.hp = M.stageHP(burn.r) * .11;
  burn.hurtBoss(1);
  assert.equal(burn.r.phase, 'choice');
});

test('independent +13–15 bonuses multiply actual damage, jewel pierce and defensive affixes act in combat', () => {
  const hits = [];
  for (const level of [12, 13, 14, 15]) {
    const x = combat(8);
    wearEpic(x, 0, 'tide');
    x.s.divine.forge[0].level = level;
    x.s.divine.rng.battle = 66476;
    x.refresh();
    x.r.shield = 0;
    const hp = x.r.hp;
    x.strike('push', 40);
    hits.push(hp - x.r.hp);
  }
  assert.deepEqual(hits, [40, 41, 42, 43]);
  const plain = combat(8, 10), gear = combat(8, 10);
  wearEpic(gear, 1, 'tide');
  gear.s.divine.orbs = 1;
  assert.ok(gear.pantheon.enchant(1, 'fang'));
  gear.s.divine.frost = 2;
  const ring = craft(gear.pantheon, 4, 'brine', 'ward');
  gear.pantheon.equip(ring.id);
  for (const x of [plain, gear]) {
    x.r.stamina = 80;
    x.strike('push', 10);
    x.resolveHazard('hit');
  }
  assert.ok(gear.r.shield < plain.r.shield);
  assert.ok(gear.r.stamina > plain.r.stamina && gear.r.stone > plain.r.stone);
  const run = new M.Expedition();
  run.s.divine.stones.grit = 20;
  run.begin(4);
  run.push();
  assert.equal(run.r.speed, M.powerPanel(run.a).push);
  assert.ok(run.r.speed > 7.15);
});

test('endless milestones and optional high Fury challenges pay once and preserve the original early curve', () => {
  const { x, d } = growth();
  x.s.cycles = 5;
  x.setFury(10);
  assert.equal(x.setTrial(1), false);
  x.s.cleared.push('myth', 'storm');
  x.setFury(8);
  assert.ok(x.setTrial(1));
  assert.equal(x.setTrial(2), false);
  x.setFury(10);
  assert.ok(x.setTrial(3));
  function summit() {
    assert.ok(x.begin(4));
    assert.equal(x.setTrial(0), false);
    Object.assign(x.r, { phase: 'boss', stage: 8, wins: 8, hp: 1, second: true });
    const baseline = { ...x.r, trial: 0 };
    assert.ok(Math.abs(M.stageHP(x.r) / M.stageHP(baseline) - 4) < .01);
    x.hurtBoss(2);
    assert.equal(x.r.phase, 'choice');
    assert.ok(x.choose(x.r.choices[0]));
    assert.ok(x.ascend());
  }
  summit();
  assert.ok(['myth', 'mythF8', 'mythF9', 'mythF10', 'mythT3'].every(id => d.feats.includes(id)));
  const first = d.tickets, frost = d.frost;
  summit();
  assert.equal(d.tickets, first + 1);
  assert.equal(d.frost, frost);
  assert.ok(x.select('endless'));
  assert.equal(d.trial, 0);
  assert.ok(x.begin(124));
  const r = x.r;
  for (const stage of [0, 1, 15, 34]) {
    r.stage = stage;
    assert.equal(M.challenge(r), 1);
  }
  r.stage = 35;
  assert.equal(M.challenge(r), 1.18);
  r.stage = 999999;
  assert.equal(M.challenge(r), 5);
  function milestone() {
    Object.assign(r, { stage: 39, wins: 39, phase: 'boss', reason: '', choices: [], hp: 1, second: true });
    const before = d.tickets;
    x.hurtBoss(2);
    return d.tickets - before;
  }
  assert.equal(milestone(), 13);
  assert.equal(milestone(), 4);
  assert.ok(d.feats.includes('stair40'));
  assert.ok(M.LADDER_GOALS.at(-1) >= 100);
});

test('maximum gear, six-link pantheon, +20 affixes and all oracle stacks remain finite and bounded', () => {
  const { x, p, d } = growth();
  Object.assign(d, { dust: 500, frost: 10, orbs: 5 });
  for (const o of M.DIVINE_CORES) d.copies[o.id] = 7;
  for (const o of M.WHETSTONES) d.stones[o.id] = 9999999;
  for (const m of M.MODULES) x.s.levels[m.id] = m.max;
  for (const m of M.TEMPLE_NODES) x.s.temple[m.id] = m.max;
  for (let i = 0; i < 5; i++) {
    wearEpic(x, i, 'lyre', 2);
    d.forge[i].level = 15;
    p.enchant(i, 'sun');
    const o = craft(p, i, 'laurel');
    p.refine(o.id, 20);
    p.equip(o.id);
  }
  x.s.cycles = 5;
  x.s.cleared.push('storm');
  x.select('endless');
  x.setFury(10);
  x.begin(42);
  for (const o of M.ORACLES) x.r.build[o.id] = 3;
  x.refresh();
  for (const [key, value] of Object.entries({ ...x.a, ...M.powerPanel(x.a) })) {
    assert.ok(Number.isFinite(value) && value >= 0, key);
  }
  assert.ok(x.a.crit <= .88 && x.a.guard <= .72 && x.a.independent <= 1.5 && x.a.execute <= .32);
  assert.ok(x.a.pierce <= 3.25 && x.a.life <= 320 && x.a.tempo <= 1.2 && x.a.rage <= 1.5);
  x.r.stage = 199;
  x.r.phase = 'boss';
  x.r.hp = M.stageHP(x.r);
  x.r.shield = M.shieldHP(x.r);
  for (let frame = 0; frame < 3600 && M.isPlaying(x.r); frame++) {
    if (x.r.beatTime >= M.rhythm(x.r, x.a).beat) x.push();
    if (x.r.soul >= 60 - x.a.discount) x.dash();
    if (x.r.danger <= .24) x.counter();
    x.step(tick);
  }
  assert.equal(x.r.reason, 'victory');
  assert.equal(M.encode(M.decode(M.encode(x.s))), M.encode(x.s));
});

test('original v1 mid-journey and legacy v4 archives migrate once without recompensating or rerolling choices', () => {
  const old = combat(5, 4);
  old.offer('camp');
  const legacy = clone(old.s);
  delete legacy.divine;
  delete legacy.run.trial;
  delete legacy.run.spoils;
  const original = M.encode(legacy), migrated = M.decode(original);
  assert.deepEqual(clone(migrated.run), { ...legacy.run, trial: 0, spoils: null });
  for (const [key, value] of Object.entries(legacy)) if (key !== 'run') assert.deepEqual(clone(migrated[key]), value);
  assert.equal(migrated.divine.tickets, 0);
  assert.equal(M.encode(migrated), M.encode(M.decode(original)));
  const host = fakePier(true);
  host.send('init', { data: original });
  assert.deepEqual(host.kinds(), ['hello', 'ready', 'save']);
  assert.equal(host.messages.at(-1).data, M.encode(migrated));
  for (const raw of [legacySave(), original, M.encode(migrated)]) {
    const state = M.decode(raw), now = M.encode(state);
    assert.equal(M.encode(M.decode(now)), now);
    assert.equal(JSON.parse(now).v, 1);
    assert.equal(state.divine.artifacts.length, 0);
  }
  const broken = JSON.parse(original);
  broken.data.sweat++;
  assert.throws(() => M.decode(JSON.stringify(broken)), /校验/);
});

test('round-trip does not advance independent prayer, loot, enhancement, affix, critical or oracle RNG', () => {
  const { x, d } = growth(1617);
  Object.assign(d, { tickets: 100, ore: 3000, wards: 50, passes: 99, frost: 50, dust: 900 });
  wearEpic(x, 0, 'execution');
  d.forge[0].level = 12;
  x.begin(780);
  x.refresh();
  const branch = () => new M.Expedition(M.decode(M.encode(x.s)));
  const checkStream = (action, changed) => {
    const restored = branch(), rng = clone(d.rng), seed = x.r.seed;
    assert.deepEqual(clone(action(x)), clone(action(restored)));
    assert.equal(M.encode(restored.s), M.encode(x.s));
    for (const k of Object.keys(rng)) {
      if (changed.includes(k)) assert.notEqual(d.rng[k], rng[k], k);
      else assert.equal(d.rng[k], rng[k], k);
    }
    assert.equal(x.r.seed, seed, 'permanent actions must not reroll the next camp');
  };
  checkStream(g => g.pantheon.wish(10), ['wish']);
  checkStream(g => g.pantheon.pillar(), ['abyss', 'artifact']);
  checkStream(g => g.pantheon.enhance(0, true), ['forge']);
  checkStream(g => g.pantheon.refine(1, 20), ['artifact']);
  checkStream(g => g.pantheon.reforge(1, [g.pantheon.artifact(1).subs[0].key]), ['artifact']);
  Object.assign(x.r, { phase: 'boss', hp: M.stageHP(x.r), shield: M.shieldHP(x.r) });
  checkStream(g => { g.strike('push', 14); return g.r.hp }, ['battle']);
  const copy = branch();
  x.offer('camp');
  copy.offer('camp');
  assert.equal(M.encode(x.s), M.encode(copy.s));
});

test('bounded full inventory and 60-draw history pass the real host validator and black-shores.pier.v1 leave flush', t => {
  const archive = createRequire(import.meta.url)('../apps/desktop/src/arcade-archive.js');
  const { x, p, d } = growth();
  Object.assign(d, { tickets: 300, passes: M.ARTIFACT_LIMIT, dust: 100000 });
  for (let i = 0; i < 30; i++) p.wish(10);
  for (let i = 0; i < M.ARTIFACT_LIMIT; i++) {
    const o = p.pillar().artifact;
    p.refine(o.id, 20);
    p.lock(o.id);
    p.equip(o.id);
  }
  for (let i = 0; i < 5; i++) {
    assert.ok(p.inherit(i, 'meteor'));
    assert.ok(p.enchant(i, 'drum'));
    d.forge[i].level = 15;
  }
  x.begin(19);
  x.offer('camp');
  const raw = M.encode(x.s);
  assert.equal(M.SAVE_KEY, archive.keys.sisyphus);
  assert.equal(d.gear.length, 20);
  assert.equal(d.history.length, 60);
  assert.equal(d.artifacts.length, M.ARTIFACT_LIMIT);
  assert.ok(Buffer.byteLength(raw) < 120000 && raw.length < 120000);
  assert.equal(archive.validateEntry('sisyphus', raw).game, 'sisyphus');
  assert.equal(M.encode(M.decode(raw)), raw);
  const host = fakePier(true);
  host.send('init', { data: raw });
  assert.deepEqual(host.kinds(), ['hello', 'ready']);
  host.send('pause');
  host.send('resume');
  host.send('leave');
  assert.deepEqual(host.kinds().slice(-2), ['save', 'left']);
  const flush = host.messages.at(-2);
  assert.deepEqual(Object.keys(flush).sort(), ['channel', 'data', 'game', 'kind']);
  assert.equal(flush.channel, 'black-shores.pier.v1');
  assert.equal(flush.game, 'sisyphus');
  assert.equal(flush.data, raw);
  assert.equal(host.localAccess, 0);
  t.diagnostic(`96 gold artifacts at +20, 20 epics, 60 draws, live camp: ${Buffer.byteLength(raw)} bytes`);
});

test('malformed growth snapshots cannot forge materials, invalid pity, duplicate gear, illegal rolls or active trials', () => {
  const { x, d, p } = growth();
  Object.assign(d, { passes: 1, tickets: 1 });
  p.pillar();
  p.wish(1);
  x.begin(1);
  const bad = [
    a => { a.crystals = -1 }, a => { a.ore = '90' }, a => { a.rng.artifact = 2 ** 32 },
    a => { a.losses = 3 }, a => { a.guarantee = 1 }, a => { a.theme.five = 80 },
    a => { a.standard.four = 10 }, a => { a.copies.ares = 8 }, a => { a.bits.hera = 3 },
    a => { a.history[0].id = '<svg>' }, a => { a.banner = 'toString' }, a => { a.trial = 3 },
    a => { a.feats = ['stair999'] }, a => { a.gear.push(clone(a.gear[0])) },
    a => { a.gear[0].slot = 5 }, a => { a.forge[0].level = 16 }, a => { a.forge[0].bless[0] = 99 },
    a => { a.forge[0].gem = 'sun' }, a => { a.worn[0] = 100 }, a => { a.artifacts.push(clone(a.artifacts[0])) },
    a => { a.artifacts[0].level = 21 }, a => { a.artifacts[0].main = 'prototype' },
    a => { a.artifacts[0].locked = 1 }, a => { a.artifacts[0].subs[0].value = 600 },
    a => { a.artifacts[0].subs[0] = a.artifacts[0].subs[1] }, a => { a.artifacts[0].subs.pop() },
    a => { a.artifacts[0].level = 20 }, a => { a.artifacts[0].extra = true }
  ];
  for (const change of bad) {
    const state = clone(x.s);
    change(state.divine);
    assert.throws(() => M.decode(M.encode(state)), String(change));
  }
});

test('a pulled C6 refunds incomplete shop fragments, a crafted C6 spends them, and 4-star overflow returns ash', () => {
  const { p, d } = growth(55);
  d.copies.ares = 6;
  d.tickets = 11;
  d.ash = 48;
  assert.ok(p.exchange('ares') && p.exchange('ares'));
  assert.equal(d.ash, 0);
  d.copies.hestia = 7;
  const batch = p.wish(10);
  assert.equal(batch.find(h => h.id === 'ares').rank, 6);
  assert.equal(batch.find(h => h.id === 'hestia').rank, 7);
  assert.deepEqual([d.copies.ares, d.bits.ares, d.ash], [7, 0, 56]);
  d.copies.hera = 6;
  for (let i = 0; i < 3; i++) assert.ok(p.exchange('hera'));
  assert.deepEqual([d.copies.hera, d.bits.hera, d.ash], [7, 0, 32]);
});
