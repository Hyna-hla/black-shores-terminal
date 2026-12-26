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

const validId = id => typeof id === 'string' && /^[\w\u4e00-\u9fff-]{1,100}$/.test(id) && !(id in Object.prototype);
const initialStudio = () => ({ dew: 0, shipments: emptyCounts(), masters: {} });
const recipes = [
  { name: '清晨脆萝卜', need: [3,0,0], dew: 1 },
  { name: '麦香三明治', need: [2,3,0], dew: 2 },
  { name: '南瓜浓汤', need: [1,0,6], dew: 2 },
  { name: '海风野餐篮', need: [2,3,6], dew: 3 },
];
function validStudio(s) {
  return s && typeof s === 'object' && !Array.isArray(s) &&
    Object.keys(s).every(k => ['dew','shipments','masters'].includes(k)) &&
    Number.isSafeInteger(s.dew) && s.dew >= 0 && validCounts(s.shipments) &&
    s.masters && typeof s.masters === 'object' && !Array.isArray(s.masters) &&
    Object.entries(s.masters).every(([id, n]) => validId(id) && Number.isInteger(n) && n>0 && n<=3);
}
function orderFor(studio, site) {
  return recipes[(site + studio.shipments[site]) % recipes.length];
}
// The displayed sequence is generated once for each character and side.
// Save only completed ranks, so replays never mint a second reward.
function tapeRound(id, rank) {
  let seed = rank + 17;
  for(const c of id)seed=(Math.imul(seed,31)+c.codePointAt(0))>>>0;
  const pattern=Array.from({length:4+rank},()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed/4294967296*3);
  });
  const answer=rank===1 ? pattern.slice().reverse() : rank===2 ? pattern.map(n=>2-n) : pattern;
  return {pattern,answer};
}
function validate(saved) {
  if (saved == null) return { plots: Array(slots).fill(null), stock: emptyCounts() };
  const { plots, stock, tastings } = saved;
  if (saved.studio !== undefined && !validStudio(saved.studio)) throw Error('Invalid island save');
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
  const studio = current.studio || initialStudio();
  if (op === 'studio') return { studio, stock: current.stock, orders: studio.shipments.map((_,i)=>orderFor(studio,i)) };
  if (op === 'signal') {
    if (!validId(slot)) return {error:'无效的卡带'};
    const level = studio.masters[slot] || 0;
    const rank = Math.min(level,2);
    return { level, pattern: tapeRound(slot,rank).pattern };
  }
  const state = { ...current, plots: current.plots.slice(), stock: current.stock.slice() };
  let message;
  if (op === 'master' || op === 'deliver' || op === 'hasten') {
    const next = state.studio = { ...studio };
    if (op === 'master') {
      if (!validId(slot)) return {error:'无效的卡带'};
      const level=studio.masters[slot]||0;
      const {answer}=tapeRound(slot,Math.min(level,2));
      if (!Array.isArray(crop) || crop.length!==answer.length || answer.some((n,i)=>n!==crop[i])) {
        return {error:'波形不匹配，再试一次'};
      }
      if (level===3) return {studio, message:'完美重播 · 这盘卡带已全部修复'};
      next.masters={...studio.masters,[slot]:level+1};
      next.dew++;
      message=['修复 A 面','修复 B 面','解锁全息封套'][level]+' · 晨露 +1';
    } else {
      if (!Number.isInteger(slot)||slot<0||slot>=3) return {error:'请选择驻岛'};
      if(op==='deliver'){
        const recipe=orderFor(studio,slot);
        if(crop!==studio.shipments[slot])return {error:'订单已更新，请重新查看'};
        if(recipe.need.some((n,i)=>n>state.stock[i]))return {error:'库存不足，请先收获'};
        state.stock=state.stock.map((n,i)=>n-recipe.need[i]);
        next.shipments=studio.shipments.slice();
        next.shipments[slot]++;
        next.dew+=recipe.dew;
        message=recipe.name+'已交付 · 晨露 +'+recipe.dew;
      } else {
        if(!studio.dew)return {error:'交付订单或修复卡带可获得晨露'};
        let count=0;
        for(let i=slot*bedsPerIsland;i<(slot+1)*bedsPerIsland;i++){
          const p=state.plots[i];
          if(plotAction(p,now)!=='grow')continue;
          state.plots[i]={...p,watered:Math.max(0,p.watered-45000)};
          count++;
        }
        if(!count)return {error:'本岛暂无生长中的作物，晨露已保留'};
        next.dew--;
        message=count+' 块菜地生长加速 45 秒';
      }
    }
    persist(validate(state));
    return {studio:next,stock:state.stock,message,changed:true};
  }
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
    if (action === 'water') {
      message = '已浇水 ' + changed + ' 块，离线也会生长';
      const start = Math.floor(first/bedsPerIsland)*bedsPerIsland;
      let bonus=0;
      for(let i=start;i<start+bedsPerIsland;i+=3) {
        const row=state.plots.slice(i,i+3);
        if(row.every(p=>p?.watered!=null) && new Set(row.map(p=>p.crop)).size===3 &&
           current.plots.slice(i,i+3).some(p=>p?.watered===null))bonus++;
      }
      if(bonus){
        state.studio={...studio,dew:studio.dew+bonus};
        message+=' · 三色混种，晨露 +'+bonus;
      }
    }
    if (action === 'harvest') message = gained.map((n, i) => n ? crops[i].name + ' +' + n : '').filter(Boolean).join('  ');
  }
  persist(validate(state));
  return { ...state, crops, message, fed: op === 'feed', effect: op === 'feed' ? null : op.replace(/All$/, '') };
}

module.exports = { gardenAction, plotAction, bedsPerIsland };
