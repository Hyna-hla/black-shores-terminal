import assert from 'node:assert/strict';
import test from 'node:test';
import { gardenAction } from '../assets/atlas/farm.cjs';

function islandSave(initial) {
  let data = initial;
  let writes = 0;
  return {
    get writes() { return writes; },
    get data() { return data; },
    run(op, slot, crop, now = 0, recipient) {
      return gardenAction(data, next => { data = JSON.parse(JSON.stringify(next)); writes++; }, op, slot, crop, now, recipient);
    },
  };
}

test('a batch touches only eligible plots on the selected island, once', () => {
  const save = islandSave();
  save.run('plant', 1, 0);
  save.run('plant', 6, 2);
  save.run('water', 6, 0, 42);
  save.run('plant', 7, 1);
  save.run('plantAll', 1, 0);
  assert.deepEqual(save.data.plots.slice(6, 12).map(p => p.crop), [2, 1, 0, 0, 0, 0]);
  save.run('waterAll', 1, 0, 500);
  assert.equal(save.data.plots[1].watered, null);
  assert.equal(save.data.plots[6].watered, 42);
  assert.equal(save.data.plots[11].watered, 500);
  assert.equal(save.data.plots[12], null);
  assert.equal(save.writes, 6);
  save.run('waterAll', 1, 0, 510);
  save.run('harvestAll', 1, 0, 30499);
  assert.equal(save.writes, 6);
  assert.deepEqual(save.run('harvestAll', 1, 0, 30500).stock, [4, 0, 0]);
  assert.equal(save.data.plots[7].crop, 1);
  const cold = islandSave(save.data);
  const result = cold.run('harvestAll', 1, 0, 181000);
  assert.deepEqual(result.stock, [4, 3, 6]);
  assert.match(result.message, /金穗麦 \+3.*蜜糖南瓜 \+6/);
  cold.run('harvestAll', 1, 0, 181000);
  assert.equal(cold.writes, 1);
});

test('legacy inventories survive a read and track the actual eater across restarts', () => {
  const original = { plots: Array(18).fill(null), stock: [1, 1, 0] };
  const save = islandSave(original);
  save.run('read');
  assert.equal(save.writes, 0);
  assert.ok(save.run('feed', null, 0, 0, 'lily').fed);
  assert.ok(!save.run('feed', null, 0, 0, 'denia').fed);
  assert.equal(save.writes, 1);
  const cold = islandSave(save.data);
  cold.run('feed', null, 1, 0, 'denia');
  assert.deepEqual(cold.data.tastings, { lily: [1,0,0], denia: [0,1,0] });
  assert.deepEqual(cold.data.stock, [0,0,0]);
  assert.deepEqual(original.stock, [1,1,0]);
  assert.equal(original.tastings, undefined);
});

test('invalid locations, recipient, capacity and write failures do not consume inventory', () => {
  const original = { plots: Array(18).fill(null), stock: [1, 0, 0] };
  const save = islandSave(original);
  for (const i of [-1, 3, 1.5, null, '0']) save.run('plantAll', i, 1);
  save.run('waterAll', 2);
  save.run('plantAll', 2, 3);
  save.run('feed', 0, 0);
  save.run('feed', 0, -1, 0, 'lily');
  assert.equal(save.writes, 0);
  assert.throws(() => gardenAction(original, () => { throw Error('full'); }, 'feed', 0, 0, 0, 'lily'), /full/);
  assert.equal(original.stock[0], 1);
  assert.throws(() => islandSave({ ...original, tastings: { a: [-1,0,0] } }).run('read'), /Invalid/);
  const full = islandSave({ ...original, stock: [Number.MAX_SAFE_INTEGER,0,0] });
  full.run('plantAll', 2, 0);
  full.run('waterAll', 2);
  assert.throws(() => full.run('harvestAll', 2, 0, 30000), /Invalid/);
  assert.equal(full.data.plots[12].watered, 0);
  assert.equal(full.writes, 2);
});
