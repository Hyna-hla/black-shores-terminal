'use strict';
// Shared by the gallery, the Electron file broker and the test runner.
(function (root) {
  const pier = ['tavern','overdrive','blackice','pachinko','tank','drill','mint','dust','legs','timber','tribe','road','spaceport','sisyphus','frontier','cabin','wall60','catomino','breeze','zombie','pizza'];
  const keys = {arena:'black-shores.arcade.v38.1', shelf:'shore.hall.bookmarks.1'};
  for (const game of pier) keys[game]='black-shores.pier.'+game+'.1';
  const own = {
    tavern:/^nightTide\.harbor\.3(?:\.seat)?$/,
    blackice:/^cyber_(?:zjh_(?:high|mode|trial)_v2|zhajinhua_save_v1)(?:_legacy)?$/,
    pachinko:/^cyber_pachinko_(?:save_v2|trial_[0-9]+)$/,
    overdrive:/^overdrive\.arena\.profile\.1(?:\.bak)?$/
  };
  const legacy = ['overdrive.arena.profile.1','overdrive.arena.profile.1.bak'];
  const legacySkip='black-shores.arcade.ignore-old-profile';
  const medals = new Set(['m_arcade1','m_crown1','m_crown5']);
  const blessings = new Set(['b_aegis','b_magnet','b_surge']);
  const object = v => !!v && typeof v==='object' && !Array.isArray(v);
  const count = n => Number.isSafeInteger(n) && n>=0;
  const validId = v => typeof v==='string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
  function check(ok, message='存档内容有误，请重新导出') { if (!ok) throw Error(message); }
  function parse(raw) {
    try { return JSON.parse(raw); } catch { throw Error('存档不是有效的 JSON 文件'); }
  }
  function validateEntry(game,raw) {
    check(Object.hasOwn(keys,game) || game==='rewards','存档包含未知游戏或存储项');
    const max = game==='dust'?4150000:game==='wall60'?1400000:360000;
    check(typeof raw==='string' && raw.length<=max,'存档格式或大小不符');
    const value=parse(raw);
    if (game==='shelf') {
      check(Array.isArray(value) && value.every(validId),'长廊收藏格式有误');
      return value;
    }
    check(object(value));
    if (Object.hasOwn(own,game)) {
      check(value.game===game && value.v===1 && object(value.slots) &&
        Object.keys(value).every(k=>['game','v','slots'].includes(k)) &&
        Object.entries(value.slots).every(([k,v])=>own[game].test(k) && typeof v==='string'),
        '存档槽与游戏不匹配');
    } else if (game==='arena') {
      check(Object.keys(value).every(validId));
      for (const k of ['bests','goals','career']) {
        if (value[k]==null) continue;
        check(object(value[k]) && Object.entries(value[k]).every(([id,n])=>validId(id) &&
          (k==='career'?object(n) && Object.entries(n).every(([field,val])=>
            field==='bestGrade'?typeof val==='string' && val.length<=32:count(val)):count(n))),'演武战绩格式有误');
      }
      if (value.team) check(Array.isArray(value.team) && value.team.length===2 && value.team.every(validId));
      for (const k of ['heroId','curSkin']) if (value[k]) check(validId(value[k]));
    } else if (game==='rewards') {
      check(count(value.arcadeClears) && count(value.rhythmMaxCombo) &&
        Array.isArray(value.unlockedBlessings) && value.unlockedBlessings.every(k=>blessings.has(k)) &&
        Array.isArray(value.unlockedMedals) && value.unlockedMedals.every(k=>medals.has(k)) &&
        object(value.crowns) && Object.entries(value.crowns).every(([id,c])=>validId(id) && object(c) &&
          count(c.crownedAt) && count(c.bestScore) && validId(c.mode)), '游乐场成就格式有误');
    }
    return value;
  }
  function validate(data) {
    check(object(data),'缺少游乐场存档');
    for (const [game,raw] of Object.entries(data)) validateEntry(game,raw);
    return data;
  }
  function rewardsOf(state={}) {
    return {
      arcadeClears:state.arcadeClears||0, rhythmMaxCombo:state.rhythmMaxCombo||0,
      crowns:Object.fromEntries(Object.entries(state.crowns||{}).map(([id,c])=>
        [id,{crownedAt:c.crownedAt,bestScore:c.bestScore,mode:c.mode}])),
      unlockedBlessings:(state.unlockedBlessings||[]).filter(id=>blessings.has(id)),
      unlockedMedals:(state.unlockedMedals||[]).filter(id=>medals.has(id))
    };
  }
  function withRewards(state,raw) {
    const r=raw?validateEntry('rewards',raw):rewardsOf();
    return {...state,arcadeClears:r.arcadeClears,rhythmMaxCombo:r.rhythmMaxCombo,crowns:r.crowns,
      unlockedBlessings:r.unlockedBlessings,
      unlockedMedals:[...(state.unlockedMedals||[]).filter(id=>!medals.has(id)),...r.unlockedMedals]};
  }
  function collect(storage,state) {
    const data={};
    for (const [id,key] of Object.entries(keys)) {
      const v=storage.getItem(key);
      if (v!==null) data[id]=v;
    }
    if (data.overdrive==null && !storage.getItem(legacySkip)) {
      const slots=Object.fromEntries(legacy.map(k=>[k,storage.getItem(k)]).filter(([,v])=>v!==null));
      if (Object.keys(slots).length) data.overdrive=JSON.stringify({game:'overdrive',v:1,slots});
    }
    const r=rewardsOf(state);
    if (r.arcadeClears||r.rhythmMaxCombo||r.unlockedBlessings.length||r.unlockedMedals.length||Object.keys(r.crowns).length)
      data.rewards=JSON.stringify(r);
    return validate(data);
  }
  // Free replaced values first, so a restore also works close to Chromium's quota.
  // The before-image is independently saved on disk before calling this function.
  function replace(storage,data,state) {
    validate(data);
    const next=withRewards(state,data.rewards);
    const entries=Object.entries(keys).map(([id,key])=>[key,data[id]??null]);
    entries.push([legacySkip,data.overdrive?null:'1']);
    entries.push(['black-shores.retention.v1',JSON.stringify(next)]);
    const changes=entries.map(([key,value])=>[key,value,storage.getItem(key)]).filter(([,a,b])=>a!==b);
    function write(index) {
      for (const [key] of changes) storage.removeItem(key);
      for (const change of changes) if (change[index]!==null) storage.setItem(change[0],change[index]);
    }
    const rollback=()=>write(2);
    try { write(1); } catch (e) { rollback(); throw e; }
    return {next,rollback};
  }
  const api={keys,pier,legacySkip,validate,validateEntry,collect,replace,withRewards};
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.ArcadeArchive=api;
})(globalThis);
