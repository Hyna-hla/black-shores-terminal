import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
