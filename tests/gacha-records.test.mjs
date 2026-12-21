import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '../apps/android/assets/records.js';

const example = (name = '甲', star = 3, second = 0, pool = 1) => ({
  cardPoolType: pool,
  qualityLevel: star,
  name,
  time: '2026-02-25 15:04:' + String(second).padStart(2, '0'),
});
const rows = (list) => R.decode(JSON.stringify(list), null, 'asc').rows;

test('gacha records: descending ten-pulls retain multiplicity, internal order and idempotence', () => {
  const d = R.decode(JSON.stringify({ data: [example('乙'), example('五星', 5), example(), example()] }));
  assert.deepEqual(d.rows.map((x) => x.name), ['甲', '甲', '五星', '乙']);
  const p = R.merge([], d.rows);
  assert.equal(p.gold, 1);
  assert.equal(R.merge(p.rows, d.rows).added, 0);
  assert.equal(R.merge(p.rows.slice(1), d.rows).added, 1);
  assert.equal(R.merge(p.rows, d.rows.slice(1)).added, 0);
  assert.equal(R.analyze(p.rows).stats[0].tail, 1);
  assert.throws(() => R.merge(p.rows, d.rows.reverse()), /顺序冲突/);
});

test('gacha records: pullId is per draw, recordId is never stored', () => {
  const v = { ...example(), pullId: 'u-1', recordId: 'do-not-export', password: 'private' };
  const unique = rows([v, v, { ...v, pullId: 'u-2' }]);
  assert.equal(unique.length, 2);
  assert(!JSON.stringify(unique).includes('recordId'));
  assert(!JSON.stringify(unique).includes('private'));
  assert.throws(() => R.merge(unique, rows([{ ...v, name: '乙' }])), /冲突/);
});

test('gacha records: aliases merge by pool type; averages exclude first partial cycle and tail', () => {
  const r = rows([
    example('甲', 5),
    example('乙', 3, 1),
    example('丙', 5, 2, '角色精准调谐'),
    example('丁', 3, 3),
    example('弓', 5, 3, 2),
    example('戊', 5, 4, 5),
    example('己', 5, 5, '其他池'),
  ]);
  const d = R.analyze(r);
  assert.equal(d.stats.length, 4);
  assert.equal(d.stats[0].average, '2.0');
  assert.equal(d.stats[0].left, 79);
  assert.equal(d.stats[0].hits[0].up, undefined);
  assert.equal(d.stats[1].hits[0].up, true);
  assert.equal(d.stats[2].left, null);
  assert.equal(d.stats[3].cap, null);
});

test('gacha records: unknown starting count and impossible counts never show a precise guarantee', () => {
  const r = rows([example()]);
  assert.equal(R.analyze(r).stats[0].left, null);
  const tooMany = R.analyze(rows([example('金', 5), ...Array(80).fill(example())])).stats[0];
  assert.equal(tooMany.invalid, true);
  assert.equal(tooMany.left, null);
});

test('gacha records: export round trip preserves same-second ordering and UP labels', () => {
  const records = rows([example(), { ...example('金', 5), up: false }, example('乙')]);
  const book = { uid: '101', channel: '官服', records };
  const next = R.decode(R.backup(book));
  assert.deepEqual(next.rows, book.records);
  assert.equal(R.plan(book, next).added, 0);
  assert.throws(() => R.plan({ ...book, uid: '102' }, next), /UID/);
  assert.throws(() => R.plan({ ...book, channel: 'B服' }, next), /区服/);
  assert.throws(() => R.decode(JSON.stringify({ uid: '101', data: [{ ...example(), uid: '102' }] })), /多个/);
});

test('gacha records: malformed, aggregated or impossible rows fail the whole import', () => {
  for (const bad of [null, {}, example('A', 6), { ...example(), count: 2 }, { ...example(), time: '2026-02-29 00:00:00' }]) {
    assert.throws(() => rows([example(), bad]), /第 2 条/);
  }
  assert.throws(() => R.decode('[]'));
  assert.throws(() => R.decode('bad'));
  assert.equal(R.decode(JSON.stringify({ list: [{ name: 'A', rank_type: '4', time: '2026-01-01T00:00:00' }] }), '角色活动').rows[0].star, 4);
});

test('gacha records: waveplates clamp at cap and clocks do not run backwards', () => {
  const s = { at: 100, value: 238 };
  assert.equal(R.wave(s, 10).value, 238);
  assert.equal(R.wave(s, 360100).value, 239);
  assert.deepEqual(R.wave(s, 990100), { value: 240, fullAt: 720100 });
});
