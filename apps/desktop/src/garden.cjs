'use strict';

const fs = require('node:fs');
const path = require('node:path');
const farm = require('../vendor/farm.cjs');

function gardenPath(root) {
  return path.join(root, 'omni-islands.json');
}

function gardenAction(root, op, slot, crop, recipient) {
  const file = gardenPath(root);
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  return farm.gardenAction(saved, state => {
    fs.writeFileSync(file + '.tmp', JSON.stringify(state));
    fs.renameSync(file + '.tmp', file);
  }, op, slot, crop, Date.now(), recipient);
}

function readBasket(root) {
  const { plots, stock, crops } = gardenAction(root, 'read');
  const now = Date.now();
  return {
    ready: plots.filter(p => farm.plotAction(p, now) === 'harvest').length,
    items: crops.map((c, i) => ({ name: c.name, count: stock[i] })),
  };
}

module.exports = { gardenPath, gardenAction, readBasket };
