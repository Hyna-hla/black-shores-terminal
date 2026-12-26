import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {CHARACTER_LIST} from '@omni-bot-pet/roster';
import {withHeadlessPage} from '../tools/lib/chrome-cdp.mjs';
import {actorBundle} from '../tools/lib/stage-atlas.mjs';
import patrol from '../assets/atlas/patrol.cjs';

const root = fileURLToPath(new URL('../', import.meta.url));

// Drive the real pose callback. A forward cut and a dodge both lean into the
// movement, but a dodge puts the hand behind the body on the contact frame.
test('patrol keeps the main blade on the forward hand at contact for both facings', async () => {
  const {program} = actorBundle(root);
  const {contact, recover, arms} = patrol;
  await withHeadlessPage(async ({navigate, evaluate}) => {
    await navigate('/assets/actors/pixel-cast.json');
    await evaluate(program);
    const {ids, failed} = await evaluate(`(async () => {
      const {poseFor} = await import('/assets/atlas/patrol-motion.js');
      const api = window.IslandActors;
      const ctx = document.createElement('canvas').getContext('2d');
      const ids = api.roster.map(a => a.id);
      const failed = [];
      for (const id of ids) {
        const actor = await api.load(id);
        for (let k = 0; k < ${arms.length}; k++) {
          for (let beat = 1; beat <= (k === 0 ? 3 : 1); beat++) {
            const pose = poseFor({}, {k, beat, age: ${contact}, delay: ${contact}, life: ${recover}});
            for (const facing of [1, -1]) {
              const hit = actor.draw(ctx, 'idle', .25, {x:120, y:130, height:90, facing, pose});
              if (!((hit.rightHand[0] - 120) * facing > 0) ||
                  hit.tip.some((v, i) => v !== hit.rightHand[i])) {
                failed.push({id, k, beat, facing});
              }
            }
          }
        }
        actor.release();
      }
      return {ids, failed};
    })()`);
    // Batch 3 uses spirit portraits in Patrol until it has full sprite sheets.
    const spriteCast = CHARACTER_LIST.filter(c => c.batch !== 'batch3-wuwa-genshin');
    assert.equal(spriteCast.length, 26);
    assert.deepEqual(ids.sort(), spriteCast.map(a => a.id).sort());
    assert.deepEqual(failed, []);
  });
});