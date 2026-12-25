const tide = require('./tidepack.cjs');
const crops = [
  { name: '樱桃萝卜', ms: 30000, yield: 1 },
  { name: '金穗麦', ms: 90000, yield: 3 },
  { name: '蜜糖南瓜', ms: 180000, yield: 6 },
];
const bedsPerIsland = 6;
const slots = 3 * bedsPerIsland;
const validCrop = i => Number.isInteger(i) && i >= 0 && i < crops.length;
const validPlot = p => p === null || (p && validCrop(p.crop) &&
  (p.watered === null || (Number.isSafeInteger(p.watered) && p.watered >= 0)));
const validCounts = arr => Array.isArray(arr) && arr.length === crops.length &&
  arr.every(n => Number.isSafeInteger(n) && n >= 0);
const emptyCounts = () => crops.map(() => 0);

function validate(saved) {
  if (saved == null) return { plots: Array(slots).fill(null), stock: emptyCounts() };
  const { plots, stock, tastings } = saved;
  if (!Array.isArray(plots) || plots.length !== slots || !plots.every(validPlot) || !validCounts(stock) ||
      (tastings !== undefined && (!tastings || typeof tastings !== 'object' ||
        Array.isArray(tastings) || !Object.values(tastings).every(validCounts)))) throw Error('Invalid island save');
  return saved;
}

function plotAction(p, now) {
  if (!p) return 'plant';
  if (p.watered === null) return 'water';
  return now - p.watered >= crops[p.crop].ms ? 'harvest' : 'grow';
}

// Batched operations take an island index. Individual operations take an absolute plot index.
// Validate the destination and calculate every change against the same clock before writing once.
function gardenAction(saved, persist, op, slot, crop, now = Date.now(), recipient) {
  const current = validate(saved);
  const view = message => ({ ...current, crops, message });
  if (op === 'read') return view('');
  const state = { ...current, plots: current.plots.slice(), stock: current.stock.slice() };
  let message;
  if (op === 'tune') {
    if (typeof recipient !== 'string' || !recipient || slot !== recipient) return { error: '出战精灵已切换，请重新操作' };
    const result = tide.change(tide.read(current, recipient), recipient, state.stock, crop, Math.random, now);
    if (result.error) return result;
    const { p, receipt, drop, forge } = result;
    state.tidepacks = { ...current.tidepacks, [recipient]: p };
    persist(validate(state));
    return { ...state, crops, receipt, drop, forge, message: result.message };
  }
  if (op === 'feed') {
    if (!validCrop(crop) || !state.stock[crop]) return view('请先收获这种作物');
    if (typeof recipient !== 'string' || !recipient) return view('请先选择桌宠');
    const log = state.tastings || {};
    const counts = Object.prototype.hasOwnProperty.call(log, recipient) ? log[recipient].slice() : emptyCounts();
    counts[crop]++;
    state.tastings = { ...log, [recipient]: counts };
    state.stock[crop]--;
    message = '已投喂一份' + crops[crop].name;
  } else {
    const all = ['plantAll', 'waterAll', 'harvestAll'].includes(op);
    const action = all ? op.slice(0, -3) : op;
    const first = all ? slot * bedsPerIsland : slot;
    if (!Number.isInteger(slot) || slot < 0 || first >= slots) return view('地块不存在');
    if (!['plant', 'water', 'harvest'].includes(action) || (action === 'plant' && !validCrop(crop))) {
      return view('无效的菜圃操作');
    }
    let changed = 0;
    const gained = emptyCounts();
    for (let i = first; i < first + (all ? bedsPerIsland : 1); i++) {
      const plot = state.plots[i];
      if (plotAction(plot, now) !== action) continue;
      changed++;
      if (action === 'plant') state.plots[i] = { crop, watered: null };
      if (action === 'water') state.plots[i] = { ...plot, watered: now };
      if (action === 'harvest') {
        const n = crops[plot.crop].yield;
        gained[plot.crop] += n;
        state.stock[plot.crop] += n;
        state.plots[i] = null;
      }
    }
    if (!changed) return view(all ? '本岛暂无可操作的地块' : '这块地暂时不能这样操作');
    if (action === 'plant') message = '已种下 ' + changed + ' 块' + crops[crop].name + '，记得浇水';
    if (action === 'water') message = '已浇水 ' + changed + ' 块，离线也会生长';
    if (action === 'harvest') message = gained.map((n, i) => n ? crops[i].name + ' +' + n : '').filter(Boolean).join('  ');
  }
  persist(validate(state));
  return { ...state, crops, message, fed: op === 'feed', effect: op === 'feed' ? null : op.replace(/All$/, '') };
}

module.exports = { gardenAction, plotAction, bedsPerIsland };
