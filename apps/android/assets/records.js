// One row per pull. Times are server wall-clock strings, never device-local conversions.
(function (root) {
  'use strict';
  const pools = [
    ['角色活动', 80, '角色精准调谐', '角色活动唤取', '限定角色', 'Resonators Accurate Modulation'],
    ['武器活动', 80, '武器精准调谐', '武器活动唤取', '限定武器', 'Weapons Accurate Modulation'],
    ['角色常驻', 80, '角色调谐（常驻池）', '角色调谐', '角色常驻唤取', '角色常驻换取', '常驻角色'],
    ['武器常驻', 80, '武器调谐（常驻池）', '武器调谐', '武器常驻唤取', '常驻武器'],
    ['新手唤取', null, '新手调谐'], ['新手自选', null, '新手自选唤取'],
    ['感恩定向', null, '新手自选唤取（感恩定向唤取）', '感恩定向唤取'],
    ['角色新旅', null, '角色新旅唤取'], ['武器新旅', null, '武器新旅唤取']
  ];
  const aliases = new Map(), caps = new Map();
  pools.forEach(([label, cap, ...names], index) => {
    caps.set(label, cap);
    for (const name of [String(index + 1), label, ...names]) aliases.set(name, label);
  });
  function requireValue(ok, message) { if (!ok) throw Error(message); }
  function field(value, label, max = 60) {
    const text = typeof value === 'string' || Number.isSafeInteger(value) ? String(value).trim() : '';
    requireValue(text && text.length <= max && !/[\u0000-\u001f]/.test(text), label + '无效');
    return text;
  }
  function timeOf(value) {
    const s = field(value, '时间').replace('T', ' ');
    requireValue(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s), '时间需精确到秒，如 2026-01-01 12:00:00');
    const d = new Date(s.replace(' ', 'T') + 'Z');
    requireValue(Number.isFinite(+d) && d.toISOString().slice(0, 19).replace('T', ' ') === s, '日期无效');
    return s;
  }
  function normalize(r, fallback) {
    requireValue(r && typeof r === 'object', '记录格式错误');
    const label = field(r.pool ?? r.cardPoolType ?? r.gacha_type ?? fallback, '卡池');
    const pool = aliases.get(label) || label;
    const star = Number(field(r.star ?? r.qualityLevel ?? r.rank_type, '星级'));
    requireValue([3,4,5].includes(star), '星级仅支持 3、4、5');
    requireValue(r.count == null || String(r.count) === '1', '需要逐抽明细，不能导入汇总数量');
    const row = {pool, time: timeOf(r.time), name: field(r.name, '物品名'), star};
    const resource = r.resourceId ?? r.item_id;
    if (resource != null && resource !== '') row.resourceId = field(resource, '物品编号');
    if (r.pullId != null) row.pullId = field(r.pullId, '抽取编号');
    if (star === 5 && pool === '角色活动' && typeof r.up === 'boolean') row.up = r.up;
    return row;
  }
  const byTime = (a,b) => a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
  const rowKey = row => JSON.stringify([row.pool, row.time, row.resourceId || row.name, row.star]);
  const keyAt = row => JSON.stringify([row.pool, row.time]);
  function decode(text, fallback, order = 'auto') {
    let raw;
    try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { throw Error('无法解析 JSON，请选择唤取记录文件。'); }
    requireValue(raw && typeof raw === 'object', '文件格式不正确');
    requireValue(!raw.format || raw.format === 'wuwa-log/1', '不支持此版本的档案');
    const list = Array.isArray(raw) ? raw : raw.records ?? raw.list ?? raw.data?.list ?? raw.data;
    requireValue(Array.isArray(list) && list.length && list.length <= 60000, '请选择含 1 至 60000 条逐抽记录的 JSON 文件');
    const ids = new Set(), unique = new Map();
    const addUid = v => {
      if (v == null || v === '') return;
      const uid = field(v, 'UID', 24);
      requireValue(/^\d+$/.test(uid), 'UID 需为数字');
      ids.add(uid);
    };
    [raw.uid,raw.info?.uid,raw.playerId,raw.player_id].forEach(addUid);
    const rows = [];
    list.forEach((item, i) => {
      try {
        [item?.uid,item?.playerId,item?.player_id].forEach(addUid);
        const r = normalize(item, raw.pool ?? raw.cardPoolType ?? fallback);
        if (r.pullId) {
          const k = JSON.stringify([r.pool,r.pullId]);
          if (unique.has(k)) {
            requireValue(unique.get(k) === rowKey(r), '同一抽取编号出现冲突');
            return;
          }
          unique.set(k,rowKey(r));
        }
        rows.push(r);
      } catch (e) { throw Error('第 ' + (i + 1) + ' 条记录有误，' + e.message); }
    });
    requireValue(ids.size <= 1, '文件中有多个 UID，请分账号导入');
    // Stable sorting retains the order of pulls inside a single ten-pull.
    const newest = raw.format !== 'wuwa-log/1' && (order === 'desc' ||
      (order === 'auto' && (byTime(rows[0],rows[rows.length-1]) >= 0 && raw.order !== 'asc')));
    if (newest) rows.reverse();
    rows.sort(byTime);
    return {rows, uid:[...ids][0] || '', channel:raw.channel || '', newest};
  }

  // A ten-pull may contain several indistinguishable copies of the same weapon.
  // In each second retain the longer ordered sequence only if it contains the other.
  // A disjoint import at the same second cannot safely be assigned a pity order.
  function merge(old, incoming) {
    const buckets = new Map(), ids = new Map();
    for (const [side, rows] of [old,incoming].entries()) {
      for (const row of rows) {
        if (row.pullId) {
          const id = JSON.stringify([row.pool,row.pullId]);
          requireValue(!ids.has(id) || ids.get(id) === rowKey(row), '同一抽取编号的时间或内容冲突');
          ids.set(id, rowKey(row));
        }
        const key = keyAt(row);
        if (!buckets.has(key)) buckets.set(key,[[],[]]);
        buckets.get(key)[side].push(row);
      }
    }
    const rows = [];
    let added = 0, gold = 0, changed = 0;
    for (const [a,b] of buckets.values()) {
      const extending = b.length > a.length;
      const full = extending ? b : a, part = extending ? a : b;
      let i = 0;
      for (const r of full) {
        const q = part[i];
        if (q && rowKey(q) === rowKey(r) && (!r.pullId || !q.pullId || r.pullId === q.pullId)) {
          i++;
          const prev = extending ? q : r, next = extending ? r : q;
          if (prev.up != null && next.up != null) requireValue(prev.up === next.up, '同一笔记录的 UP 标注冲突');
          if (prev.up == null && next.up != null || !prev.pullId && next.pullId) changed++;
          rows.push({...prev,...next});
        } else {
          rows.push(r);
          if (extending) { added++; if (r.star === 5) gold++; }
        }
      }
      requireValue(i === part.length, full[0].time + ' 的同秒记录顺序冲突，请核对文件顺序或导入完整十连');
    }
    requireValue(rows.length <= 60000, '单个档案最多保存 60000 条记录');
    return {rows:rows.sort(byTime),added,gold,changed};
  }
  function analyze(records) {
    const groups = new Map();
    let totalGold = 0;
    for (const [index,r] of records.entries()) {
      if (!groups.has(r.pool)) groups.set(r.pool,{pool:r.pool,cap:caps.get(r.pool) || null,total:0,tail:0,hits:[],invalid:false});
      const g = groups.get(r.pool);
      g.total++;
      g.tail++;
      if (r.star === 5) {
        totalGold++;
        const up = r.pool === '武器活动' ? true : r.up;
        if (g.cap && g.tail > g.cap) g.invalid = true;
        g.hits.push({index,name:r.name,time:r.time,cost:g.tail,partial:!g.hits.length,up});
        g.tail = 0;
      }
    }
    const stats = [...groups.values()];
    for (const g of stats) {
      if (g.cap && g.tail >= g.cap) g.invalid = true;
      const intervals = g.hits.slice(1);
      g.average = intervals.length && !g.invalid ?
        (intervals.reduce((n,x)=>n+x.cost,0)/intervals.length).toFixed(1) : null;
      g.left = g.cap && g.hits.length && !g.invalid ? g.cap - g.tail : null;
      g.hits.reverse();
    }
    stats.sort((a,b)=> {
      const key = g => caps.has(g.pool) ? [...caps.keys()].indexOf(g.pool) : 99;
      return key(a)-key(b);
    });
    return {stats,total:records.length,totalGold};
  }
  function plan(book, data) {
    requireValue(!data.uid || !book.uid || book.uid === data.uid,'UID 与当前档案不同，请切换或新建档案');
    requireValue(!data.channel || data.channel === book.channel,'区服与当前档案不同，请切换或新建档案');
    const result = merge(book.records,data.rows);
    return {...result,uid:book.uid || data.uid,stats:analyze(result.rows).stats};
  }
  function backup(book) {
    return JSON.stringify({format:'wuwa-log/1',uid:book.uid,channel:book.channel,order:'asc',records:book.records});
  }
  function wave(state,now) {
    if (!state) return null;
    const period = 360000, elapsed = Math.max(0,now-state.at);
    return {value: Math.min(240,state.value+Math.floor(elapsed/period)), fullAt: state.at+(240-state.value)*period};
  }
  const methods = {decode,merge,analyze,plan,backup,wave,pools};
  if (typeof module === 'object') module.exports = methods;
  else root.Records = methods;
})(globalThis);
