'use strict';

// Black Shores Terminal v3.8 — 5-Pillar User Retention Flywheel, Procedural WebAudio Ambient Soundscape & Pure-JS QR Matrix
(function (root) {
  const STORAGE_KEY = 'black-shores.retention.v1';

  const HALOS = Object.freeze([
    Object.freeze({
      id: 'origin',
      name: '曜黑淡金 · 原初莫比乌斯',
      cost: 0,
      main: '#fff1b9',
      sub: '#5ca8e6',
      pal: Object.freeze([1.0, 0.945, 0.725, 0.25, 0.30, 0.38]),
    }),
    Object.freeze({
      id: 'qinglan',
      name: '晴岚冰珀 · 蓝白星辉环',
      cost: 180,
      main: '#4da3e8',
      sub: '#ffffff',
      pal: Object.freeze([1.0, 0.963, 0.785, 0.16, 0.27, 0.42]),
    }),
    Object.freeze({
      id: 'crimson',
      name: '彼岸绯金 · 经典红海环',
      cost: 220,
      main: '#e86a6a',
      sub: '#f3cf7a',
      pal: Object.freeze([1.0, 0.921, 0.705, 0.34, 0.18, 0.23]),
    }),
    Object.freeze({
      id: 'butterfly',
      name: '蝶海星域 · 守岸幽蓝环',
      cost: 260,
      main: '#4ad8cc',
      sub: '#7ca2f8',
      pal: Object.freeze([1.0, 0.956, 0.74, 0.15, 0.26, 0.38]),
    }),
  ]);

  const BLESSINGS = Object.freeze([
    Object.freeze({
      id: 'b_aegis',
      name: '星轨圣盾',
      desc: '游乐场全模式开局额外 +1 层免伤护盾与 +25 生命上限',
      cost: 150,
    }),
    Object.freeze({
      id: 'b_magnet',
      name: '潮汐牵引',
      desc: '星渊突围与登塔模式经验晶簇拾取磁吸半径 +45%',
      cost: 180,
    }),
    Object.freeze({
      id: 'b_surge',
      name: '双螺旋余响',
      desc: '16:9 角色立绘终结技与莫比乌斯超武充能效率 +25%',
      cost: 220,
    }),
  ]);

  const MEDALS = Object.freeze([
    Object.freeze({ id: 'm_first', icon: '🌅', name: '初遇黑海岸', desc: '唤醒黑海岸终端 v3.8' }),
    Object.freeze({ id: 'm_touch', icon: '✨', name: '指尖微澜', desc: '完成首次主宠亲密互动' }),
    Object.freeze({ id: 'm_focus1', icon: '🌊', name: '心流伴学者', desc: '完成一次潮汐白噪音专注' }),
    Object.freeze({ id: 'm_focus100', icon: '⏳', name: '百刻守望', desc: '累计专注时长达到 100 分钟' }),
    Object.freeze({ id: 'm_checkin', icon: '📋', name: '防溢管家', desc: '执行社区签到或体力便笺校准' }),
    Object.freeze({ id: 'm_arcade1', icon: '⚔️', name: '沉钟试剑', desc: '完成首场星海游乐场演武' }),
    Object.freeze({ id: 'm_contract3', icon: '📜', name: '三契圆满', desc: '单日达成全部 3 项共鸣契约' }),
    Object.freeze({ id: 'm_streak3', icon: '🔥', name: '三日潮信', desc: '达成 3 日连续同行星轨签' }),
    Object.freeze({ id: 'm_streak7', icon: '🌟', name: '七日同行', desc: '达成 7 日连续同行星轨签' }),
    Object.freeze({ id: 'm_crown1', icon: '👑', name: '初冕演武', desc: '为首位角色夺得 ★ 演武王冠' }),
    Object.freeze({ id: 'm_crown5', icon: '🏆', name: '五冠群星', desc: '累计 5 位角色佩戴 ★ 演武王冠' }),
    Object.freeze({ id: 'm_halo', icon: '∞', name: '莫比乌斯觉醒', desc: '解锁任一星盘谐振光环或赐福' }),
  ]);

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDay(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function previousDay(dateStr) {
    const [y, m, d] = String(dateStr).split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, (d || 1) - 1);
    return formatDay(dt.getTime());
  }

  const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isId = (value) => typeof value === 'string' && value.trim() !== '' &&
    !['__proto__', 'prototype', 'constructor'].includes(value);

  // Older saves can contain decimal strings. Never coerce objects, blank input or booleans.
  function finite(value, fallback = 0) {
    const n = typeof value === 'string' && value.trim() ? Number(value) : value;
    return Number.isFinite(n) ? n : fallback;
  }

  function count(value) {
    return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.round(finite(value))));
  }

  const streakReward = day => day >= 7 ? 180 : 80;

  function createRetentionCore({
    storage = typeof localStorage !== 'undefined' ? localStorage : null,
    nowFn = () => Date.now(),
    onEvent = null,
    onSave = null,
  } = {}) {
    function emit(type, detail) {
      if (typeof onEvent === 'function') {
        try {
          onEvent(type, detail);
        } catch {}
      }
    }

    function defaultState(today) {
      return {
        version: 1,
        crystals: 240,
        streak: 1,
        lastActiveDate: today,
        day7ClaimedDate: '',
        activeDates: [today],
        focusMinutes: 0,
        checkinCount: 0,
        arcadeClears: 0,
        rhythmMaxCombo: 0,
        activeHalo: 'origin',
        unlockedHalos: ['origin'],
        unlockedBlessings: [],
        unlockedMedals: ['m_first'],
        crowns: {},
        contracts: {
          date: today,
          interact: false,
          focus: false,
          arcade: false,
          bonusClaimed: false,
        },
      };
    }

    function normalizeRawState(parsed, today = formatDay(nowFn())) {
      const fallback = defaultState(today);
      if (!isRecord(parsed)) return fallback;
      const ids = (values, initial = []) =>
        [...new Set(initial.concat(Array.isArray(values) ? values.filter(isId) : []))];
      const crowns = {};
      if (isRecord(parsed.crowns)) {
        for (const [id, entry] of Object.entries(parsed.crowns)) {
          if (!isId(id) || !isRecord(entry)) continue;
          crowns[id] = { ...entry, bestScore: count(entry.bestScore), crownedAt: count(entry.crownedAt) };
        }
      }
      const contracts = { ...fallback.contracts, ...(isRecord(parsed.contracts) ? parsed.contracts : {}) };
      for (const key of ['interact', 'focus', 'arcade', 'bonusClaimed']) {
        contracts[key] = [true, 1, '1', 'true'].includes(contracts[key]);
      }
      return {
        ...fallback,
        ...parsed,
        crystals: parsed.crystals === undefined ? fallback.crystals : count(parsed.crystals),
        streak: Math.max(1, count(parsed.streak)),
        focusMinutes: count(parsed.focusMinutes),
        checkinCount: count(parsed.checkinCount),
        arcadeClears: count(parsed.arcadeClears),
        rhythmMaxCombo: count(parsed.rhythmMaxCombo),
        activeDates: Array.isArray(parsed.activeDates)
          ? parsed.activeDates.filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-400)
          : fallback.activeDates,
        activeHalo: isId(parsed.activeHalo) ? parsed.activeHalo : fallback.activeHalo,
        unlockedHalos: ids(parsed.unlockedHalos, ['origin']),
        unlockedBlessings: ids(parsed.unlockedBlessings),
        unlockedMedals: ids(parsed.unlockedMedals, ['m_first']),
        crowns,
        contracts,
      };
    }

    function loadState() {
      const today = formatDay(nowFn());
      const fallback = defaultState(today);
      if (!storage || typeof storage.getItem !== 'function') return fallback;
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return fallback;
        return normalizeRawState(JSON.parse(raw), today);
      } catch {
        return fallback;
      }
    }

    let state = loadState();
    let suppressRemoteSave = false;

    function saveState() {
      if (storage && typeof storage.setItem === 'function') {
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {}
      }
      if (!suppressRemoteSave && typeof onSave === 'function') {
        try {
          onSave(snapshot());
        } catch {}
      }
    }

    function hydrate(incoming, { merge = false, persistRemote = false } = {}) {
      if (!isRecord(incoming)) return getState();
      const today = formatDay(nowFn());
      const clean = normalizeRawState(incoming, today);
      if (merge) {
        const sameContractDay = state.contracts?.date === clean.contracts?.date;
        state = {
          ...state,
          ...clean,
          crystals: Math.max(state.crystals, clean.crystals),
          streak: Math.max(state.streak, clean.streak),
          focusMinutes: Math.max(state.focusMinutes, clean.focusMinutes),
          checkinCount: Math.max(state.checkinCount, clean.checkinCount),
          arcadeClears: Math.max(state.arcadeClears, clean.arcadeClears),
          rhythmMaxCombo: Math.max(state.rhythmMaxCombo, clean.rhythmMaxCombo),
          activeDates: [...new Set([...(state.activeDates || []), ...(clean.activeDates || [])])].sort().slice(-400),
          unlockedHalos: [...new Set(['origin', ...state.unlockedHalos, ...clean.unlockedHalos])],
          unlockedBlessings: [...new Set([...state.unlockedBlessings, ...clean.unlockedBlessings])],
          unlockedMedals: [...new Set(['m_first', ...state.unlockedMedals, ...clean.unlockedMedals])],
          crowns: { ...state.crowns, ...clean.crowns },
          contracts: sameContractDay
            ? {
                date: clean.contracts.date,
                interact: Boolean(state.contracts.interact || clean.contracts.interact),
                focus: Boolean(state.contracts.focus || clean.contracts.focus),
                arcade: Boolean(state.contracts.arcade || clean.contracts.arcade),
                bonusClaimed: Boolean(state.contracts.bonusClaimed || clean.contracts.bonusClaimed),
              }
            : clean.contracts,
        };
      } else {
        state = clean;
      }
      suppressRemoteSave = !persistRemote;
      try {
        ensureToday();
        saveState();
      } finally {
        suppressRemoteSave = false;
      }
      emit('change', getState());
      return getState();
    }

    function unlockMedal(medalId) {
      if (!medalId || state.unlockedMedals.includes(medalId)) return false;
      const meta = MEDALS.find((m) => m.id === medalId);
      if (!meta) return false;
      state.unlockedMedals.push(medalId);
      emit('medal', meta);
      return true;
    }

    function ensureToday() {
      const today = formatDay(nowFn());
      let dirty = false;
      if (state.lastActiveDate !== today) {
        if (state.lastActiveDate === previousDay(today)) {
          state.streak = count(state.streak + 1);
        } else {
          state.streak = 1;
        }
        state.lastActiveDate = today;
        const dates = Array.isArray(state.activeDates) ? state.activeDates : [];
        if (!dates.includes(today)) dates.push(today);
        state.activeDates = dates.slice(-400);
        dirty = true;
      }
      if (state.contracts?.date !== today) {
        state.contracts = {
          date: today,
          interact: false,
          focus: false,
          arcade: false,
          bonusClaimed: false,
        };
        dirty = true;
      }
      if (state.streak >= 3 && unlockMedal('m_streak3')) dirty = true;
      if (state.streak >= 7 && unlockMedal('m_streak7')) dirty = true;
      if (dirty) saveState();
      return today;
    }

    ensureToday();
    saveState();

    function checkFullClearBonus() {
      const c = state.contracts;
      if (c.interact && c.focus && c.arcade && !c.bonusClaimed) {
        c.bonusClaimed = true;
        state.crystals = count(state.crystals + 200);
        unlockMedal('m_contract3');
        emit('reward', {
          title: '今日三项共鸣契约圆满！',
          desc: '额外发放满签礼 +200 星海辉晶',
          crystals: 200,
        });
        return 200;
      }
      return 0;
    }

    function recordInteraction(characterId) {
      ensureToday();
      let gained = 0;
      unlockMedal('m_touch');
      if (!state.contracts.interact) {
        state.contracts.interact = true;
        state.crystals = count(state.crystals + 60);
        gained += 60;
        emit('reward', {
          title: '共鸣契约 ① 达成',
          desc: '主宠亲密互动 +60 星海辉晶',
          crystals: 60,
          characterId,
        });
        gained += checkFullClearBonus();
      }
      saveState();
      emit('change', getState());
      return { ok: true, gainedCrystals: gained };
    }

    function recordFocusComplete(minutes = 25, characterId = '') {
      const mins = count(minutes);
      if (!mins || !Number.isSafeInteger(Math.round(mins * 1.6))) return { ok: false, gainedCrystals: 0 };
      ensureToday();
      state.focusMinutes = count(state.focusMinutes + mins);
      let gained = 0;
      unlockMedal('m_focus1');
      if (state.focusMinutes >= 100) unlockMedal('m_focus100');
      if (!state.contracts.focus) {
        state.contracts.focus = true;
        state.crystals = count(state.crystals + 90);
        gained += 90;
        emit('reward', {
          title: '共鸣契约 ② 达成',
          desc: `完成 ${mins} 分钟潮汐伴学专注 +90 星海辉晶`,
          crystals: 90,
          characterId,
        });
        gained += checkFullClearBonus();
      } else {
        const extra = Math.max(15, Math.round(mins * 1.6));
        state.crystals = count(state.crystals + extra);
        gained += extra;
        emit('reward', {
          title: '心流伴学完成',
          desc: `专注 ${mins} 分钟 · 奖励 +${extra} 星海辉晶`,
          crystals: extra,
          characterId,
        });
      }
      saveState();
      emit('change', getState());
      return { ok: true, minutes: mins, gainedCrystals: gained };
    }

    function recordCheckinRun(accountCount, manual = false) {
      if (!Number.isSafeInteger(accountCount) || accountCount <= 0) {
        return { ok: false, gainedCrystals: 0 };
      }
      ensureToday();
      state.checkinCount = count(state.checkinCount + accountCount);
      unlockMedal('m_checkin');
      let gained = 0;
      if (!state.contracts.focus) {
        state.contracts.focus = true;
        state.crystals = count(state.crystals + 90);
        gained += 90;
        emit('reward', {
          title: '共鸣契约 ② 达成',
          desc: manual ? '体力已校准 · +90 星海辉晶' : '签到已确认 · +90 星海辉晶',
          crystals: 90,
        });
        gained += checkFullClearBonus();
      }
      saveState();
      emit('change', getState());
      return { ok: true, gainedCrystals: gained };
    }

    function recordArcadeResult(result = {}) {
      if (!isRecord(result)) return { ok: false };
      const { characterId = '', score = 0, mode = 'survivor', maxCombo = 0 } = result;
      const points = finite(score, -1);
      if (points < 0 || points > Number.MAX_SAFE_INTEGER || (characterId && !isId(characterId))) return { ok: false };
      ensureToday();
      const cleanScore = Math.round(points);
      const cabinet=typeof mode==='string'&&mode.startsWith('pier:');
      if (!cabinet && !['survivor','rhythm','spire','tactics','brawl','harbor','patrol'].includes(mode)) return {ok:false};
      const goal=['pier:tavern','pier:overdrive','pier:pachinko','pier:blackice','pier:drill','pier:mint'].includes(mode);
      const earnedCrystals = goal?18:Math.max(22, Math.min(180, Math.round(cleanScore / 30) || 24));
      state.crystals = count(state.crystals + earnedCrystals);
      state.arcadeClears = count(state.arcadeClears + 1);
      if (mode === 'rhythm') state.rhythmMaxCombo = Math.max(state.rhythmMaxCombo, count(maxCombo));
      unlockMedal('m_arcade1');

      let crownedNew = false;
      let crownImproved=false;
      if (!cabinet && characterId && cleanScore >= 800) {
        const prev = Object.hasOwn(state.crowns, characterId) ? state.crowns[characterId] : null;
        crownedNew = !prev;
        crownImproved=!!prev&&cleanScore>Number(prev.bestScore||0);
        if(crownedNew||crownImproved)state.crowns[characterId] = {
          crownedAt: nowFn(),
          bestScore: Math.max(cleanScore, Number(prev?.bestScore || 0)),
          mode,
        };
        const crownTotal = Object.keys(state.crowns).length;
        if (crownTotal >= 1) unlockMedal('m_crown1');
        if (crownTotal >= 5) unlockMedal('m_crown5');
      }

      let contractBonus = 0;
      if (!state.contracts.arcade) {
        state.contracts.arcade = true;
        state.crystals = count(state.crystals + 160);
        contractBonus += 160;
      }
      const fullClearBonus = checkFullClearBonus();
      saveState();

      emit('reward', {
        title: goal?'游乐场目标达成':crownedNew ? '★ 夺得角色满星演武王冠！' : '星海游乐场演武结算',
        desc: `获得 +${earnedCrystals + contractBonus + fullClearBonus} 星海辉晶`,
        crystals: earnedCrystals + contractBonus + fullClearBonus,
        characterId,
      });
      emit('change', getState());
      return {
        ok: true,
        earnedCrystals,
        contractBonus,
        fullClearBonus,
        crowned: hasCrown(characterId),
        crownedNew,
        crownImproved,
      };
    }

    function claimStreakMilestone() {
      const today = ensureToday();
      if (state.day7ClaimedDate === today) {
        return { ok: false, reason: 'ALREADY_CLAIMED' };
      }
      const bonus = streakReward(state.streak);
      state.day7ClaimedDate = today;
      state.crystals = count(state.crystals + bonus);
      saveState();
      emit('reward', {
        title: `连签第 ${state.streak} 日星轨礼`,
        desc: `领取 +${bonus} 星海辉晶`,
        crystals: bonus,
      });
      emit('change', getState());
      return { ok: true, bonus };
    }

    function selectOrUnlockHalo(haloId) {
      ensureToday();
      const halo = HALOS.find((h) => h.id === haloId);
      if (!halo) return { ok: false, error: '未知星盘光环' };
      if (!state.unlockedHalos.includes(halo.id)) {
        if (state.crystals < halo.cost) {
          return { ok: false, error: `辉晶不足（需 ${halo.cost} 辉晶）` };
        }
        state.crystals -= halo.cost;
        state.unlockedHalos.push(halo.id);
        unlockMedal('m_halo');
        emit('reward', {
          title: `已解锁星盘光环 · ${halo.name}`,
          desc: '右侧莫比乌斯粒子场与星盘已同步切换',
          crystals: 0,
        });
      }
      state.activeHalo = halo.id;
      saveState();
      emit('change', getState());
      return { ok: true, halo };
    }

    function selectOrUnlockBlessing(blessingId) {
      ensureToday();
      const blessing = BLESSINGS.find((b) => b.id === blessingId);
      if (!blessing) return { ok: false, error: '未知星渊赐福' };
      if (state.unlockedBlessings.includes(blessing.id)) {
        return { ok: true, blessing, alreadyUnlocked: true };
      }
      if (state.crystals < blessing.cost) {
        return { ok: false, error: `辉晶不足（需 ${blessing.cost} 辉晶）` };
      }
      state.crystals -= blessing.cost;
      state.unlockedBlessings.push(blessing.id);
      unlockMedal('m_halo');
      saveState();
      emit('reward', {
        title: `已激活永久赐福 · ${blessing.name}`,
        desc: blessing.desc,
        crystals: 0,
      });
      emit('change', getState());
      return { ok: true, blessing };
    }

    function hasCrown(characterId) {
      return isId(characterId) && Object.hasOwn(state.crowns, characterId);
    }

    function hasBlessing(blessingId) {
      return Boolean(blessingId && state.unlockedBlessings.includes(blessingId));
    }

    function getActiveHalo() {
      return HALOS.find((h) => h.id === state.activeHalo) || HALOS[0];
    }

    function getState() {
      ensureToday();
      return snapshot();
    }

    function snapshot() {
      return {
        ...state,
        activeDates: [...state.activeDates],
        crowns: Object.fromEntries(Object.entries(state.crowns).map(([id, crown]) => [id, { ...crown }])),
        contracts: { ...state.contracts },
        unlockedHalos: [...state.unlockedHalos],
        unlockedBlessings: [...state.unlockedBlessings],
        unlockedMedals: [...state.unlockedMedals],
      };
    }

    function unlockCodexItem(kind, id) {
      if (kind === 'halo') return selectOrUnlockHalo(id);
      return selectOrUnlockBlessing(id);
    }

    return {
      HALOS,
      BLESSINGS,
      MEDALS,
      getState,
      getActiveHalo,
      hasCrown,
      hasBlessing,
      recordInteraction,
      recordFocusComplete,
      recordCheckinRun,
      recordArcadeResult,
      claimStreakMilestone,
      selectOrUnlockHalo,
      selectOrUnlockBlessing,
      unlockCodexItem,
      hydrate,
    };
  }

  // =====================================================================
  // PURE-JS ISO/IEC 18004 QR CODE MATRIX ENCODER (Byte Mode, ECC-L, V1..V9, up to 230 UTF-8 bytes)
  // Renders MiYouShe App QR URLs (~160-180 bytes) 100% locally under strict CSP (`img-src 'self' data:`)
  // =====================================================================
  const QR_VERSIONS_L = [
    null,
    { v: 1, size: 21, dataBytes: 19, ecBytes: 7, align: [] },
    { v: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
    { v: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
    { v: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
    { v: 5, size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] },
    { v: 6, size: 41, dataBytes: 136, ecBytes: 18, blocks: 2, align: [6, 34] },
    { v: 7, size: 45, dataBytes: 156, ecBytes: 20, blocks: 2, align: [6, 22, 38] },
    { v: 8, size: 49, dataBytes: 194, ecBytes: 24, blocks: 2, align: [6, 24, 42] },
    { v: 9, size: 53, dataBytes: 232, ecBytes: 30, blocks: 2, align: [6, 26, 46] },
  ];

  function qrVersionInfoBits(v) {
    let rem = v << 12;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (v << 12) | rem;
  }

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGf() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const lead = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], lead);
      }
    }
    return rem;
  }

  function encodeQrMatrix(text) {
    if (typeof text !== 'string' || !text.length || text.length > 230 || !text.trim()) return null;
    const utf8 = new TextEncoder().encode(text);
    let spec = null;
    for (let v = 1; v <= 9; v++) {
      if (utf8.length + 2 <= QR_VERSIONS_L[v].dataBytes) {
        spec = QR_VERSIONS_L[v];
        break;
      }
    }
    if (!spec) return null;

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(utf8.length, 8);
    for (const b of utf8) pushBits(b, 8);
    const maxBits = spec.dataBytes * 8;
    pushBits(0, Math.min(4, Math.max(0, maxBits - bits.length)));
    while (bits.length % 8 !== 0) bits.push(0);
    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }
    let padIdx = 0;
    while (codewords.length < spec.dataBytes) {
      codewords.push(padIdx % 2 === 0 ? 0xec : 0x11);
      padIdx++;
    }

    let finalBytes = [];
    if (spec.blocks === 2) {
      const half = spec.dataBytes / 2;
      const b1 = codewords.slice(0, half);
      const b2 = codewords.slice(half);
      const e1 = Array.from(rsEncode(b1, spec.ecBytes));
      const e2 = Array.from(rsEncode(b2, spec.ecBytes));
      for (let i = 0; i < half; i++) finalBytes.push(b1[i], b2[i]);
      for (let i = 0; i < spec.ecBytes; i++) finalBytes.push(e1[i], e2[i]);
    } else {
      const ec = Array.from(rsEncode(codewords, spec.ecBytes));
      finalBytes = codewords.concat(ec);
    }

    const N = spec.size;
    const mat = Array.from({ length: N }, () => new Int8Array(N)); // 0 empty, 1 dark, -1 light
    const reserved = Array.from({ length: N }, () => new Uint8Array(N));

    const setModule = (r, c, dark, res = true) => {
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      mat[r][c] = dark ? 1 : -1;
      if (res) reserved[r][c] = 1;
    };

    const placeFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setModule(r0 + dr, c0 + dc, inOuter && (onBorder || inCore), true);
        }
      }
    };
    placeFinder(0, 0);
    placeFinder(0, N - 7);
    placeFinder(N - 7, 0);

    // V7+ has two alignment patterns crossing the timing lines. Reserve them first.
    if (spec.align.length > 0) {
      for (const ar of spec.align) {
        for (const ac of spec.align) {
          if (reserved[ar][ac]) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
              setModule(ar + dr, ac + dc, dark, true);
            }
          }
        }
      }
    }

    for (let i = 8; i < N - 8; i++) {
      if (!reserved[6][i]) setModule(6, i, i % 2 === 0, true);
      if (!reserved[i][6]) setModule(i, 6, i % 2 === 0, true);
    }

    // Reserve format info cells + dark module
    for (let i = 0; i < 9; i++) {
      if (!reserved[8][i]) reserved[8][i] = 1;
      if (!reserved[i][8]) reserved[i][8] = 1;
    }
    for (let i = 0; i < 8; i++) {
      reserved[8][N - 1 - i] = 1;
      reserved[N - 1 - i][8] = 1;
    }
    setModule(N - 8, 8, true, true);

    // ISO/IEC 18004 Annex D: 18-bit Version Information blocks for Version >= 7
    if (spec.v >= 7) {
      const vBits = qrVersionInfoBits(spec.v);
      for (let k = 0; k < 18; k++) {
        const dark = ((vBits >>> k) & 1) === 1;
        const a = Math.floor(k / 3);
        const b = k % 3;
        setModule(a, N - 11 + b, dark, true);
        setModule(N - 11 + b, a, dark, true);
      }
    }

    const streamBits = [];
    for (const b of finalBytes) {
      for (let i = 7; i >= 0; i--) streamBits.push((b >>> i) & 1);
    }

    let bitPtr = 0;
    let upward = true;
    for (let col = N - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < N; step++) {
        const row = upward ? N - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (reserved[row][c]) continue;
          const bit = bitPtr < streamBits.length ? streamBits[bitPtr++] : 0;
          const masked = ((row + c) % 2 === 0) ? bit ^ 1 : bit; // Mask 0
          mat[row][c] = masked ? 1 : -1;
        }
      }
      upward = !upward;
    }

    // Format info for ECC Level L (01) + Mask 0 (000) => 0x77c4 (15 bits: 111011111000100)
    const fmt = 0x77c4;
    const fmtBit = (i) => ((fmt >>> i) & 1) === 1;
    const fmtCoordsA = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    for (let i = 0; i < 15; i++) {
      const [r, c] = fmtCoordsA[i];
      mat[r][c] = fmtBit(14 - i) ? 1 : -1;
    }
    for (let i = 0; i < 7; i++) {
      mat[N - 1 - i][8] = fmtBit(14 - i) ? 1 : -1;
    }
    for (let i = 7; i < 15; i++) {
      mat[8][N - 15 + i] = fmtBit(14 - i) ? 1 : -1;
    }

    return { size: N, matrix: mat };
  }

  const qrCssSizes = new WeakMap();
  function renderQrToCanvas(canvas, text) {
    if (typeof canvas?.getContext !== 'function') return false;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof ctx.fillRect !== 'function') return false;
      const qr = encodeQrMatrix(text);
      const view = canvas.ownerDocument?.defaultView || root.window || root;
      const dpr = Math.max(1, finite(view.devicePixelRatio, 1));
      // Don't multiply the previous backing store again when a hidden dialog refreshes.
      const css = finite(canvas.clientWidth) || qrCssSizes.get(canvas) || finite(canvas.width) || 210;
      if (css <= 0) return false;
      qrCssSizes.set(canvas, css);
      const side = Math.min(4096, Math.max((qr?.size || 0) + 8, Math.round(css * dpr)));
      if (canvas.style) {
        if (!canvas.style.width) canvas.style.width = css + 'px';
        if (!canvas.style.height) canvas.style.height = css + 'px';
        canvas.style.imageRendering = 'pixelated';
      }
      // Resizing also clears transforms, alpha and old pixels from a previous ticket.
      canvas.width = canvas.height = side;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, side, side);
      if (!qr) return false;
      const cell = Math.floor(side / (qr.size + 8)); // Four white modules on each edge.
      const offset = Math.floor((side - qr.size * cell) / 2);
      ctx.fillStyle = '#000000';
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (qr.matrix[r][c] === 1) ctx.fillRect(offset + c * cell, offset + r * cell, cell, cell);
        }
      }
      return true;
    } catch {
      return false; // Unavailable canvas/context (e.g. a detached OffscreenCanvas).
    }
  }

  // =====================================================================
  // PROCEDURAL WEBAUDIO AMBIENT WHITE-NOISE SOUNDSCAPE MIXER (ZERO ASSETS)
  // =====================================================================
  function createAmbientSoundscape(host = root.window || root) {
    const doc = host.document;
    const shared = host.ShoreAudio;
    const active = { waves: false, rain: false, chime: false };
    const tracks = new Map();
    const buffers = new Map();
    const ramps = new WeakMap();
    let ctx = null, master = null, masterVol = 0.55;
    let idleTimer = 0, pageHidden = false, disposed = false;

    const isAnyActive = () => active.waves || active.rain || active.chime;
    const audible = () => !disposed && !pageHidden && !doc?.hidden &&
      !doc?.documentElement?.hasAttribute('data-window-hidden') && masterVol > 0 && isAnyActive();

    // Reverse even an unfinished fade from its current level, without a gain step.
    function fade(param, target, seconds) {
      const now = ctx.currentTime;
      const previous = ramps.get(param);
      if (previous?.target === target) return;
      // A completed ramp ends in the past. Starting the next ramp there would
      // jump most of the way to its target on the very first rendered sample.
      const elapsed = previous ? Math.min(1, (now - previous.start) / previous.seconds) : 0;
      const held = previous ? previous.from + (previous.target - previous.from) * elapsed : 0;
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues?.(now);
      }
      param.setValueAtTime(held, now);
      param.linearRampToValueAtTime(target, now + seconds);
      ramps.set(param, { start: now, from: held, target, seconds });
    }

    function release(track) {
      clearTimeout(track.releaseTimer);
      clearTimeout(track.ringTimer);
      for (const node of track.nodes) {
        try { node.stop?.(); } catch {}
        try { node.disconnect(); } catch {}
      }
      tracks.delete(track.kind);
    }

    function closeContext() {
      clearTimeout(idleTimer);
      idleTimer = 0;
      tracks.forEach(release);
      buffers.clear();
      try { master?.disconnect(); } catch {}
      if (!shared) try { ctx?.close()?.catch(() => {}); } catch {}
      ctx = master = null;
    }

    function noiseBuffer(kind) {
      if (buffers.has(kind)) return buffers.get(kind);
      const waves = kind === 'waves';
      const len = ctx.sampleRate * (waves ? 5 : 4);
      const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          if (waves) last = (last + 0.024 * white) / 1.024;
          data[i] = waves ? last * 3.1 : white * 0.45;
        }
        // Continue the brown noise into the beginning instead of resetting it at the seam.
        const blend = waves ? Math.round(ctx.sampleRate * 0.02) : 0;
        for (let i = 0; i < blend; i++) {
          const t = i / blend;
          last = (last + 0.024 * (Math.random() * 2 - 1)) / 1.024;
          data[i] = last * 3.1 * (1 - t) + data[i] * t;
        }
      }
      buffers.set(kind, buffer);
      return buffer;
    }

    function startTrack(kind) {
      const track = { kind, nodes: [], releaseTimer: 0, ringTimer: 0 };
      tracks.set(kind, track);
      const own = (node) => { track.nodes.push(node); return node; };
      const gain = track.gain = own(ctx.createGain());
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.connect(master);
      if (kind === 'chime') {
        // One pair of oscillators per track. Change pitch only while the envelope is silent.
        const scale = [523.25, 622.25, 698.46, 783.99, 932.33, 1046.5];
        const bell = own(ctx.createOscillator()), overtone = own(ctx.createOscillator());
        const envelope = own(ctx.createGain());
        envelope.gain.setValueAtTime(0, ctx.currentTime);
        overtone.type = 'triangle';
        bell.connect(envelope);
        overtone.connect(envelope);
        envelope.connect(gain);
        bell.start();
        overtone.start();
        const ring = () => {
          if (tracks.get(kind) !== track) return;
          const now = ctx.currentTime + 0.02;
          const freq = scale[Math.floor(Math.random() * scale.length)];
          bell.frequency.setValueAtTime(freq, now);
          overtone.frequency.setValueAtTime(freq * 2.003, now);
          envelope.gain.setValueAtTime(0, now);
          envelope.gain.linearRampToValueAtTime(0.085, now + 0.025);
          envelope.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
          envelope.gain.linearRampToValueAtTime(0, now + 2.45);
          track.ringTimer = setTimeout(ring, 2600 + Math.random() * 2400);
        };
        ring();
      } else {
        const waves = kind === 'waves';
        const source = own(ctx.createBufferSource());
        source.buffer = noiseBuffer(kind);
        source.loop = true;
        const filter = own(ctx.createBiquadFilter());
        filter.type = waves ? 'lowpass' : 'bandpass';
        filter.frequency.value = waves ? 340 : 1350;
        filter.Q.value = waves ? 0.85 : 0.65;
        if (waves) {
          const lfo = own(ctx.createOscillator()), depth = own(ctx.createGain());
          lfo.frequency.value = 0.11;
          depth.gain.value = 210;
          lfo.connect(depth);
          depth.connect(filter.frequency);
          lfo.start();
        }
        source.connect(filter);
        filter.connect(gain);
        source.start();
      }
      return track;
    }

    async function suspend() {
      idleTimer = 0;
      if (audible() || !ctx) return;
      tracks.forEach(release);
      if (shared) return;
      const ac = ctx;
      try {
        await ac.suspend();
        // Playback may have been re-enabled while suspend() was in flight.
        if (ac === ctx && audible()) await ac.resume();
      } catch {
        if (ac === ctx) closeContext();
      }
    }

    function sync() {
      if (disposed) return false;
      try {
        if (ctx?.state === 'closed') closeContext();
        if (!audible()) {
          if (ctx && tracks.size && !idleTimer) {
            fade(master.gain, 0, 0.12);
            idleTimer = setTimeout(suspend, 150);
          }
          return true;
        }
        clearTimeout(idleTimer);
        idleTimer = 0;
        if (!ctx) {
          // Standalone embeds can still supply their own (including offline) context.
          ctx = shared ? shared.getContext() : new (host.AudioContext || host.webkitAudioContext)();
          if (!ctx) return false;
          master = ctx.createGain();
          master.gain.setValueAtTime(0, ctx.currentTime);
          master.connect(shared ? shared.lowpass : ctx.destination);
        }
        if (shared) {
          if (ctx.state !== 'running') void shared.resume();
        } else if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
          const ac = ctx;
          ac.resume()?.catch(() => { if (ctx === ac && ac.state !== 'running') closeContext(); });
        }
        fade(master.gain, masterVol, 0.06);
        for (const kind of Object.keys(active)) {
          let track = tracks.get(kind);
          if (active[kind]) {
            if (track && !track.releaseTimer) continue;
            try {
              track ??= startTrack(kind);
            } catch {
              // A failed layer should not cut off other sounds already playing.
              if (tracks.has(kind)) release(tracks.get(kind));
              active[kind] = false;
              continue;
            }
            clearTimeout(track.releaseTimer);
            track.releaseTimer = 0;
            const waves = kind === 'waves';
            fade(track.gain.gain, waves ? 0.55 : kind === 'rain' ? 0.28 : 1,
              waves ? 0.8 : kind === 'rain' ? 0.6 : 0.04);
          } else if (track && !track.releaseTimer) {
            fade(track.gain.gain, 0, 0.25);
            track.releaseTimer = setTimeout(() => release(track), 280);
          }
        }
        if (!tracks.size) closeContext();
        return true;
      } catch {
        // A partially constructed graph must never survive a device or allocation failure.
        closeContext();
        return false;
      }
    }

    function toggle(kind) {
      if (disposed || typeof kind !== 'string' || !Object.hasOwn(active, kind) || !(shared || host.AudioContext || host.webkitAudioContext)) return false;
      active[kind] = !active[kind];
      if (!sync()) active[kind] = false;
      return active[kind];
    }

    function setVolume(value) {
      if (disposed) return;
      masterVol = Math.max(0, Math.min(1, finite(value, masterVol)));
      sync();
    }

    function pagehide(event) {
      if (!event.persisted) return dispose();
      pageHidden = true;
      sync();
    }

    function pageshow() {
      pageHidden = false;
      sync();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      active.waves = active.rain = active.chime = false;
      observer?.disconnect();
      doc?.removeEventListener('visibilitychange', sync);
      host.removeEventListener?.('pagehide', pagehide);
      host.removeEventListener?.('pageshow', pageshow);
      closeContext();
    }

    const observer = host.MutationObserver && doc?.documentElement ? new host.MutationObserver(sync) : null;
    observer?.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-window-hidden'] });
    doc?.addEventListener('visibilitychange', sync);
    host.addEventListener?.('pagehide', pagehide);
    host.addEventListener?.('pageshow', pageshow);
    return { toggle, setVolume, isAnyActive, getTracks: () => ({ ...active, volume: masterVol }), dispose };
  }

  // =====================================================================
  // BROWSER UI MOUNTING & LIVE DOM SYNCHRONIZATION
  // =====================================================================
  function installBrowserRetention() {
    if (typeof window === 'undefined' || typeof document === 'undefined' || !window.settingsAPI) {
      return null;
    }

    // The desktop renderer owns playback when IPC is available. Never start a second mixer.
    const remote = typeof window.settingsAPI.ambient === 'function'
      ? { waves: false, rain: false, chime: false, volume: 0.55 } : null;
    const soundscape = remote ? {
      toggle(kind) {
        if (typeof kind !== 'string' || !Object.hasOwn(remote, kind) || kind === 'volume') return false;
        remote[kind] = !remote[kind];
        window.settingsAPI.ambient('toggle', kind);
        return remote[kind];
      },
      setVolume(value) {
        // renderer.js and the native range both use a 5% minimum.
        remote.volume = Math.max(0.05, Math.min(1, finite(value, remote.volume)));
        window.settingsAPI.ambient('volume', remote.volume);
      },
      isAnyActive: () => remote.waves || remote.rain || remote.chime,
      getTracks: () => ({ ...remote }),
    } : createAmbientSoundscape();

    function receiveAmbient(info) {
      if (!isRecord(info)) return;
      for (const key of ['waves', 'rain', 'chime']) {
        if (Object.hasOwn(info, key)) remote[key] = Boolean(info[key]);
      }
      if (Number.isFinite(info.volume)) {
        remote.volume = Math.max(0.05, Math.min(1, info.volume));
        const slider = document.getElementById('v38AmbVolume');
        if (slider && document.activeElement !== slider) slider.value = String(Math.round(remote.volume * 100));
      }
      syncPlanetCalmAndHalo();
      syncPomoVisuals();
    }
    let activeDrawer = '', drawerTrigger = null;
    let selectedPomoMins = 25;
    let pomoTotalSec = 25 * 60;
    let pomoRemainSec = 25 * 60;
    let pomoEndsAtMs = 0;
    let pomoRunning = false, pomoPaused = false;
    let pomoInterval = 0;
    let latestSnapshot = null;

    function showGoldenToast(title, desc) {
      const box = document.getElementById('v38RewardToast');
      if (!box) {
        window.ShoreKinetics?.toast?.(`${title} · ${desc}`);
        return;
      }
      const tEl = document.getElementById('v38ToastTitle');
      const dEl = document.getElementById('v38ToastDesc');
      if (tEl) tEl.textContent = title;
      if (dEl) dEl.textContent = desc;
      box.hidden = false;
      box.classList.add('show');
      clearTimeout(box._hideTimer);
      box._hideTimer = setTimeout(() => {
        box.classList.remove('show');
        setTimeout(() => {
          if (!box.classList.contains('show')) box.hidden = true;
        }, 260);
      }, 3200);
    }

    // The core writes its initial snapshot immediately. Read disk before allowing that
    // write, otherwise a new local profile can overwrite the save it is about to merge.
    const initialSave = window.settingsAPI.getRetention?.();
    let readingDisk = Boolean(initialSave);
    const core = createRetentionCore({
      onSave(nextState) {
        if (!readingDisk) window.settingsAPI.saveRetention?.(nextState);
      },
      onEvent(type, payload) {
        if (type === 'reward' && payload) {
          showGoldenToast(payload.title, payload.desc);
        } else if (type === 'medal' && payload) {
          showGoldenToast(`蚀刻勋章点亮 · ${payload.icon} ${payload.name}`, payload.desc);
        }
        syncUi();
      },
    });

    initialSave?.then((res) => {
      readingDisk = false;
      if (res?.ambient && remote) {
        window.settingsAPI.ambient('status');
      }
      if (res?.retention) {
        core.hydrate(res.retention, { merge: true, persistRemote: true });
      } else {
        window.settingsAPI?.saveRetention?.(core.getState());
      }
    }).catch(() => { readingDisk = false; });

    window.settingsAPI?.onRetentionChanged?.((diskState) => {
      if (diskState && typeof diskState === 'object') {
        core.hydrate(diskState, { merge: false, persistRemote: false });
      }
    });

    let lightSample;
    function syncSoundTone() {
      const sky = window.ShoreSky;
      if (!window.ShoreAudio || !sky?.palette) return;
      const choice = sky.setting('light');
      const sample = choice === 'auto' ? Math.floor(Date.now() / 60000) : choice;
      if (lightSample === sample) return;
      lightSample = sample;
      window.ShoreAudio.setNightMode(sky.palette().night >= .5);
    }

    function syncPlanetCalmAndHalo() {
      const halo = core.getActiveHalo();
      window.ShoreAudio?.setFocusMode(pomoRunning);
      syncSoundTone();
      window.ShorePlanet?.setPalette?.(halo.pal);
      window.ShorePlanet?.setCalm?.(pomoRunning || soundscape.isAnyActive());
      const astro = document.getElementById('astroSvg');
      if (astro) {
        astro.style.setProperty('--halo-main', halo.main);
        astro.style.setProperty('--halo-sub', halo.sub);
      }
    }

    function updateCareBubble() {
      const bubble = document.getElementById('careBubble');
      const textEl = document.getElementById('careText');
      if (!bubble || !textEl) return;

      const now = Date.now();
      // 1. Check stamina >= 85% across projected community notes
      const notes = latestSnapshot?.community?.notes;
      let urgentNote = null;
      const gameNames = {
        wuwa: '鸣潮',
        genshin: '原神',
        hsr: '星穹铁道',
        zzz: '绝区零',
        arknights: '明日方舟',
        endfield: '终末地',
        nte: '异环',
      };
      for (const n of Array.isArray(notes) ? notes : []) {
        const max = Math.max(1, finite(n?.stamina?.max));
        const rec = Math.max(0, finite(n?.stamina?.recoverySecPerPt));
        const fullAtMs = n?.stamina?.fullAtIso ? Date.parse(n.stamina.fullAtIso) : NaN;
        let cur = Math.min(max, Math.max(0, finite(n?.stamina?.current)));
        if (Number.isFinite(fullAtMs) && rec > 0) {
          cur = fullAtMs <= now ? max : Math.max(0, Math.min(max, max - Math.ceil((fullAtMs - now) / 1000 / rec)));
        } else if (rec > 0) {
          const fetched = Date.parse(n?.fetchedAt) || now;
          const gained = Math.floor(Math.max(0, now - fetched) / 1000 / rec);
          cur = Math.min(max, cur + gained);
        }
        const ratio = cur / max;
        if (ratio >= 0.85 && (!urgentNote || ratio > urgentNote.ratio)) {
          urgentNote = {
            ratio,
            cur,
            max,
            label: `${gameNames[n.gameId] || n.gameId} · ${n.stamina?.label || '体力'}`,
          };
        }
      }

      bubble.hidden = !urgentNote;
      if (urgentNote) {
        const pct = Math.min(100, Math.round(urgentNote.ratio * 100));
        bubble.classList.add('warn');
        bubble.dataset.jump = 'community';
        const label = urgentNote.ratio >= 1 ? '已满' : '即将回满';
        bubble.title = urgentNote.label + ' ' + pct + '% · 打开便笺签到';
        textEl.textContent = `${urgentNote.label} ${urgentNote.cur}/${urgentNote.max} ${label} · 查看 →`;
        return;
      }

      bubble.classList.remove('warn');

      delete bubble.dataset.jump;
      textEl.textContent = '';
    }

    function syncCrownsInDom() {
      document.querySelectorAll('#quickCast button[data-id]').forEach((btn) => {
        const crowned = core.hasCrown(btn.dataset.id);
        btn.classList.toggle('has-crown', crowned);
        let badge = btn.querySelector('.v38-crown');
        if (crowned && !badge) {
          badge = document.createElement('em');
          badge.className = 'v38-crown';
          badge.textContent = '★';
          badge.title = '已夺得星海游乐场演武王冠';
          btn.append(badge);
        } else if (!crowned && badge) {
          badge.remove();
        }
      });

      document.querySelectorAll('#charGrid .char-card[data-char-id]').forEach((card) => {
        const crowned = core.hasCrown(card.dataset.charId);
        card.classList.toggle('has-crown', crowned);
        const head = card.querySelector('.head');
        let badge = head?.querySelector('.v38-crown-chip');
        if (crowned && head && !badge) {
          badge = document.createElement('span');
          badge.className = 'chip v38-crown-chip';
          badge.textContent = '★ 王冠';
          head.append(badge);
        } else if (!crowned && badge) {
          badge.remove();
        }
      });
    }

    const stopFocus = document.getElementById('stopFocus');
    let stopDeadline = 0;
    function clearStopRequest() {
      clearTimeout(stopDeadline);
      stopDeadline = 0;
      stopFocus.textContent = '结束计时';
      stopFocus.classList.remove('confirm-stop');
    }
    stopFocus.addEventListener('blur', clearStopRequest);
    stopFocus.addEventListener('click', async () => {
      if (!pomoRunning && !pomoPaused) return;
      if (!stopDeadline) {
        stopFocus.textContent = '确认结束';
        stopFocus.classList.add('confirm-stop');
        stopDeadline = setTimeout(clearStopRequest, 3500);
        return;
      }
      clearStopRequest();
      try {
        const result = await window.settingsAPI.action('start-pomodoro', {minutes:0});
        if (!result?.ok) throw Error(result?.error || '未能结束专注');
        if (activeDrawer === 'focus') document.getElementById('v38BtnTogglePomo').focus({preventScroll:true});
      } catch (err) {
        window.__BS_CONTROL__?.showToast?.(err.message, true);
      }
    });

    let focusContractDone = false;
    function syncPomoVisuals() {
      const bonus = document.getElementById('sessionBonus');
      const gain = focusContractDone ? Math.max(15, Math.round(selectedPomoMins * 1.6)) : 90;
      const awardText = '完成本次专注可得 ' + gain + ' 辉晶';
      if (bonus && bonus.textContent !== awardText) bonus.textContent = awardText;
      stopFocus.hidden = !pomoRunning && !pomoPaused;
      if (stopFocus.hidden && stopDeadline) clearStopRequest();
      const mm = pad2(Math.floor(pomoRemainSec / 60));
      const ss = pad2(pomoRemainSec % 60);
      const clockEl = document.getElementById('v38PomoClock');
      if (clockEl) clockEl.textContent = `${mm}:${ss}`;

      const toggleBtn = document.getElementById('v38BtnTogglePomo');
      if (toggleBtn) toggleBtn.textContent = pomoRunning ? '暂停专注' : pomoPaused ? '继续专注' : '开始专注';
      const session = document.getElementById('sessionStatus');
      const sessionLabel = pomoRunning ? '正在专注' : pomoPaused ? '已暂停' : '准备专注';
      if (session && session.textContent !== sessionLabel) session.textContent = sessionLabel;
      document.querySelectorAll('[data-v38-pomo]').forEach((b) => {
        const selected = Number(b.dataset.v38Pomo) === selectedPomoMins;
        b.setAttribute('aria-pressed', String(selected));
        b.classList.toggle('active', selected);
        b.disabled = pomoRunning || pomoPaused;
      });

      const tracks = soundscape.getTracks();
      const activeNames = [
        tracks.waves ? '海浪' : '',
        tracks.rain ? '微雨' : '',
        tracks.chime ? '风铃' : '',
      ].filter(Boolean);
      const hint = document.getElementById('mixHint');
      if (hint) hint.textContent = activeNames.length
        ? tracks.volume === 0 ? '环境音已静音。' : '正在播放' + activeNames.join('、') + '，收起面板后仍会播放。'
        : (pomoRunning || pomoPaused) ? '环境音已关闭。' : '未选择环境音时，开始专注将播放海浪。';
      const level = document.getElementById('mixLevel');
      if (level) level.textContent = document.getElementById('v38AmbVolume').value + '%';
      const topAmb = document.getElementById('btnAmbientPill');
      if (topAmb) {
        topAmb.classList.toggle('on', pomoRunning || pomoPaused || activeNames.length > 0);
        topAmb.title = [pomoPaused ? '专注暂停中' : pomoRunning ? '专注中' : '专注与环境音', activeNames.join('、')].filter(Boolean).join(' · ');
        const b = topAmb.querySelector('b');
        if (b) b.textContent = pomoPaused ? '已暂停' : pomoRunning ? `${mm}:${ss}` : activeNames.length ? '环境音' : '专注';
      }

      const arc = document.getElementById('focusRingArc');
      if (arc) {
        const circum = 936;
        const prog = (pomoRunning||pomoPaused)
          ? Math.max(0, 1 - pomoRemainSec / Math.max(1, pomoTotalSec))
          : 0;
        arc.style.strokeDashoffset = String((circum * (1 - prog)).toFixed(1));
        const dial=document.getElementById('astroSvg');
        const state=pomoPaused?'paused':pomoRunning?'active':'idle';
        if(dial.dataset.clock!==state)dial.dataset.clock=state;
        document.getElementById('focusHead').setAttribute('transform','rotate('+(prog*360-90)+')');
        arc.style.stroke = pomoPaused ? '#ffcf7e' : '#45f5e1';
        window.ShorePlanet?.setFocus?.(pomoRunning||pomoPaused ? prog : -1, pomoPaused);
      }

      // Sync Home #focusPet button & Minimalist Immersive Focus readout (M5: real remaining time + exit)
      const appEl = document.querySelector('.app');
      appEl?.classList.toggle('v38-focus-running', pomoRunning);
      // The journal still maintains its legacy #focusTxt. Use the actual selected timer here.
      const homeFocusTxt = document.getElementById('coastFocusTime');
      const homeFocusBtn = document.getElementById('focusPet');
      const homeFocusProg = document.getElementById('focusProg');
      const presetMm = pad2(Math.max(1, Math.round(pomoTotalSec / 60)));
      if (homeFocusTxt) {
        homeFocusTxt.textContent = pomoPaused ? '已暂停 '+mm+':'+ss : pomoRunning ? `专注中 ${mm}:${ss}` : `专注 ${presetMm}:00`;
      }
      if (homeFocusBtn) {
        homeFocusBtn.classList.toggle('is-running', pomoRunning);
        homeFocusBtn.setAttribute('aria-expanded', String(activeDrawer === 'focus'));
      }
      if (homeFocusProg) {
        const pRatio = (pomoRunning||pomoPaused) ? Math.max(0, 1 - pomoRemainSec / Math.max(1, pomoTotalSec)) : 0;
        homeFocusProg.style.transform = `scaleX(${pRatio.toFixed(4)})`;
        const progress = document.getElementById('sessionProgress');
        if (progress) progress.style.transform = `scaleX(${pRatio.toFixed(4)})`;
      }
      const imFocusWrap = document.getElementById('imFocusClock');
      const imFocusTxt = document.getElementById('imFocusTimeTxt');
      if (imFocusWrap) imFocusWrap.hidden = !pomoRunning;
      if (imFocusTxt) imFocusTxt.textContent = `专注剩余 ${mm}:${ss}`;

      document.querySelectorAll('#v38MixGrid [data-amb]').forEach((card) => {
        const on = Boolean(tracks[card.dataset.amb]);
        card.classList.toggle('on', on);
        card.setAttribute('aria-pressed', String(on));
      });
    }

    function syncDrawers(st) {
      // Streak 7-day grid
      const streakGrid = document.getElementById('v38StreakGrid');
      if (streakGrid) {
        streakGrid.textContent = '';
        const curDay = ((Math.max(1, st.streak) - 1) % 7) + 1;
        for (let d = 1; d <= 7; d++) {
          const cell = document.createElement('div');
          cell.className = 'v38-sday' + (d < curDay ? ' done' : d === curDay ? ' today' : '');
          const sm = document.createElement('small');
          sm.textContent = `DAY ${d}`;
          const b = document.createElement('b');
          b.textContent = d <= curDay ? '✓' : '✦';
          const rw = document.createElement('span');
          rw.textContent = '+' + streakReward(st.streak - curDay + d);
          cell.append(sm, b, rw);
          streakGrid.append(cell);
        }
      }

      const claimBtn = document.getElementById('v38BtnClaimStreak');
      if (claimBtn) {
        const claimed = st.day7ClaimedDate === st.contracts.date;
        claimBtn.disabled = claimed;
        claimBtn.textContent = claimed
          ? `✓ 今日第 ${st.streak} 日连签礼已领`
          : `✦ 领取第 ${st.streak} 日连签礼 (+${streakReward(st.streak)} 辉晶)`;
      }

      // Full contract list in drawer
      const fullList = document.getElementById('v38FullContracts');
      if (fullList) {
        fullList.textContent = '';
        const items = [
          ['interact', '① 与主宠亲密互动或投喂 1 次', '+60 辉晶', 'home'],
          ['focus', '② 完成专注、社区签到或便笺校准', '+90 辉晶', 'focus'],
          ['arcade', '③ 在游乐场完成一局', '+160 辉晶', 'arcade'],
        ];
        for (const [k, label, rew, target] of items) {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'v38-contract-row' + (st.contracts[k] ? ' done' : '');
          const sp = document.createElement('span');
          sp.textContent = (st.contracts[k] ? '✓ ' : '') + label;
          const rb = document.createElement('b');
          rb.textContent = st.contracts[k] ? '已达成' : rew;
          row.append(sp, rb);
          row.onclick = () => jumpToTarget(target);
          fullList.append(row);
        }
      }

      // Halos & Blessings in Codex drawer
      const haloGrid = document.getElementById('v38HaloGrid');
      if (haloGrid) {
        haloGrid.textContent = '';
        for (const h of HALOS) {
          const owned = st.unlockedHalos.includes(h.id);
          const active = st.activeHalo === h.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'v38-halo-card' + (active ? ' active' : owned ? ' owned' : '');
          const sw = document.createElement('i');
          sw.className = 'v38-halo-swatch';
          sw.style.background = `linear-gradient(135deg, ${h.main}, ${h.sub})`;
          const nm = document.createElement('b');
          nm.textContent = h.name;
          const stTxt = document.createElement('small');
          stTxt.textContent = active ? '当前佩戴中' : owned ? '点击切换佩戴' : `解锁 · ${h.cost} 辉晶`;
          btn.append(sw, nm, stTxt);
          btn.onclick = () => {
            const res = core.selectOrUnlockHalo(h.id);
            if (!res.ok) window.ShoreKinetics?.toast?.(res.error, true);
            syncUi();
          };
          haloGrid.append(btn);
        }
      }

      const blessGrid = document.getElementById('v38BlessingGrid');
      if (blessGrid) {
        blessGrid.textContent = '';
        for (const bl of BLESSINGS) {
          const owned = st.unlockedBlessings.includes(bl.id);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'v38-halo-card' + (owned ? ' active' : '');
          const nm = document.createElement('b');
          nm.textContent = `✦ ${bl.name}`;
          const ds = document.createElement('span');
          ds.className = 'v38-bl-desc';
          ds.textContent = bl.desc;
          const stTxt = document.createElement('small');
          stTxt.textContent = owned ? '✓ 已永久激活' : `激活 · ${bl.cost} 辉晶`;
          btn.append(nm, ds, stTxt);
          btn.onclick = () => {
            const res = core.selectOrUnlockBlessing(bl.id);
            if (!res.ok) window.ShoreKinetics?.toast?.(res.error, true);
            syncUi();
          };
          blessGrid.append(btn);
        }
      }

      // 12 Engraved Medals
      const medalGrid = document.getElementById('v38MedalGrid');
      if (medalGrid) {
        medalGrid.textContent = '';
        for (const m of MEDALS) {
          const lit = st.unlockedMedals.includes(m.id);
          const cell = document.createElement('div');
          cell.className = 'v38-medal' + (lit ? ' lit' : '');
          cell.title = m.desc;
          const ic = document.createElement('span');
          ic.className = 'ic';
          ic.textContent = m.icon;
          const nm = document.createElement('b');
          nm.textContent = m.name;
          const ds = document.createElement('small');
          ds.textContent = m.desc;
          cell.append(ic, nm, ds);
          medalGrid.append(cell);
        }
      }
      const medalCnt = document.getElementById('v38MedalCount');
      if (medalCnt) medalCnt.textContent = `${st.unlockedMedals.length} / ${MEDALS.length}`;
      const crownCnt = document.getElementById('v38CrownCount');
      if (crownCnt) crownCnt.textContent = `${Object.keys(st.crowns).length} / 26`;
    }

    function syncUi() {
      const st = core.getState();

      const streakEl = document.getElementById('v38StreakNum');
      if (streakEl) streakEl.textContent = String(st.streak);
      const crysEl = document.getElementById('v38CrysNum');
      if (crysEl) crysEl.textContent = String(st.crystals);

      const doneCount =
        (st.contracts.interact ? 1 : 0) +
        (st.contracts.focus ? 1 : 0) +
        (st.contracts.arcade ? 1 : 0);
      const progEl = document.getElementById('v38ContractProg');
      if (progEl) progEl.textContent = `${doneCount} / 3`;

      const dotEl = document.getElementById('v38ContractDot');
      if (dotEl) dotEl.hidden = doneCount >= 3;

      const t1 = document.getElementById('v38TaskInteract');
      const t2 = document.getElementById('v38TaskFocus');
      const t3 = document.getElementById('v38TaskArcade');
      if (t1) t1.classList.toggle('done', st.contracts.interact);
      if (t2) t2.classList.toggle('done', st.contracts.focus);
      if (t3) t3.classList.toggle('done', st.contracts.arcade);

      const focusTotal = document.getElementById('v38FocusTotal');
      if (focusTotal) focusTotal.textContent = `${st.focusMinutes}m`;
      focusContractDone = Boolean(st.contracts.focus);

      syncPlanetCalmAndHalo();
      syncPomoVisuals();
      syncCrownsInDom();
      syncDrawers(st);
      updateCareBubble();
    }

    function openDrawer(name) {
      const ids = {
        contracts: 'v38DrawerContracts',
        focus: 'v38DrawerFocus',
        codex: 'v38DrawerCodex',
      };
      if (activeDrawer === name) return closeDrawer();
      if (!activeDrawer || !document.activeElement?.closest('.v38-drawer')) drawerTrigger = document.activeElement;
      activeDrawer = name;
      for (const [k, domId] of Object.entries(ids)) {
        const el = document.getElementById(domId);
        if (el) el.hidden = k !== activeDrawer;
      }
      document.querySelector('.app')?.classList.toggle('v38-drawer-open', Boolean(activeDrawer));
      document.querySelector('#tab-home .hero-l').inert = true;
      syncUi();
      const drawer = document.getElementById(ids[name]);
      const first = name === 'focus' ? document.getElementById('v38BtnTogglePomo') : drawer?.querySelector('[data-v38-close-drawer]');
      first?.focus({preventScroll:true});
    }

    function closeDrawer() {
      if (!activeDrawer) return false;
      if (stopDeadline) clearStopRequest();
      activeDrawer = '';
      for (const domId of ['v38DrawerContracts', 'v38DrawerFocus', 'v38DrawerCodex']) {
        const el = document.getElementById(domId);
        if (el) el.hidden = true;
      }
      document.querySelector('.app')?.classList.remove('v38-drawer-open');
      document.querySelector('#tab-home .hero-l').inert = document.querySelector('.app')?.classList.contains('immersive');
      document.getElementById('focusPet')?.setAttribute('aria-expanded', 'false');
      if (drawerTrigger?.isConnected) drawerTrigger.focus({preventScroll:true});
      drawerTrigger = null;
      return true;
    }

    function jumpToTarget(target) {
      if (target === 'community') {
        closeDrawer();
        window.__BS_CONTROL__?.openPage?.('community');
      } else if (target === 'arcade') {
        closeDrawer();
        if (window.GameLibrary) {
          window.GameLibrary.open();
        } else {
          window.__BS_CONTROL__?.openPage?.('map');
        }
      } else if (target === 'focus' || target === 'contracts' || target === 'codex') {
        window.__BS_CONTROL__?.openPage?.('home');
        openDrawer(target);
      } else {
        closeDrawer();
        window.__BS_CONTROL__?.openPage?.('home');
      }
    }

    function syncFromMainPomodoro(pomo) {
      if (!pomo || typeof pomo !== 'object') return;
      pomoPaused = Boolean(pomo.paused);
      const totalMinutes = count(pomo.totalMinutes), remainingMs = count(pomo.remainingMs);
      if ((pomo.active || pomoPaused) && totalMinutes) selectedPomoMins = totalMinutes;
      if (pomo.active && remainingMs > 0) {
        pomoRunning = true;
        pomoTotalSec = Math.max(60, selectedPomoMins * 60);
        pomoEndsAtMs = Date.now() + remainingMs;
        pomoRemainSec = Math.max(1, Math.ceil(remainingMs / 1000));
        if (!pomoInterval) {
          pomoInterval = setInterval(() => {
            if (!pomoRunning) {
              clearInterval(pomoInterval);
              pomoInterval = 0;
              return;
            }
            pomoRemainSec = Math.max(0, Math.ceil((pomoEndsAtMs - Date.now()) / 1000));
            syncPomoVisuals();
            if (pomoRemainSec <= 0) {
              clearInterval(pomoInterval);
              pomoInterval = 0;
            }
          }, 1000);
        }
      } else {
        pomoRunning = false;
        pomoEndsAtMs = 0;
        if (pomoInterval) {
          clearInterval(pomoInterval);
          pomoInterval = 0;
        }
        pomoTotalSec = Math.max(60, selectedPomoMins * 60);
        pomoRemainSec = pomoPaused ? Math.ceil(count(pomo.pausedMs) / 1000) : pomoTotalSec;
      }
    }

    function setPomodoroMinutes(mins) {
      if(pomoRunning||pomoPaused)return;
      selectedPomoMins = count(mins) || 25;
      pomoTotalSec = selectedPomoMins * 60;
      pomoRemainSec = pomoTotalSec;
      syncPlanetCalmAndHalo();
      syncPomoVisuals();
    }

    function togglePomodoro() {
      if (stopDeadline) clearStopRequest();
      const nextRunning = !pomoRunning;
      if (nextRunning && !pomoPaused && !soundscape.isAnyActive()) {
        soundscape.toggle('waves');
      }
      if (window.settingsAPI?.action) {
        const op=pomoRunning?'pause-pomodoro':pomoPaused?'resume-pomodoro':'start-pomodoro';
        window.settingsAPI.action(op,{minutes:selectedPomoMins}).then(result=>{
          if(!result?.ok)window.__BS_CONTROL__?.showToast?.(result?.error||'计时状态已更新',true);
        });
        return;
      }
      pomoRunning = nextRunning;
      clearInterval(pomoInterval);
      pomoInterval = 0;
      syncPlanetCalmAndHalo();
      syncPomoVisuals();
    }

    function bindDomControls() {
      document.querySelector('[data-sky-control="light"]')?.addEventListener('click', () => queueMicrotask(syncSoundTone));
      window.addEventListener('focus', syncSoundTone);
      document.getElementById('btnStreakPill')?.addEventListener('click', () => openDrawer('contracts'));
      document.getElementById('btnCrystalsPill')?.addEventListener('click', () => openDrawer('codex'));
      document.getElementById('btnAmbientPill')?.addEventListener('click', () => openDrawer('focus'));
      document.getElementById('btnQuickAllRoster')?.addEventListener('click', () => {
        closeDrawer();
        window.__BS_CONTROL__?.openPage?.('roster');
      });

      document.getElementById('v38TaskInteract')?.addEventListener('click', () => {
        closeDrawer();
        document.querySelector('#touchKeys button')?.click();
      });
      document.getElementById('v38TaskFocus')?.addEventListener('click', () => openDrawer('focus'));
      document.getElementById('v38TaskArcade')?.addEventListener('click', () => jumpToTarget('arcade'));

      document.getElementById('careBubble')?.addEventListener('click', (e) => {
        const target = e.currentTarget?.dataset?.jump || 'contracts';
        jumpToTarget(target);
      });

      document.querySelectorAll('[data-v38-close-drawer]').forEach((b) => {
        b.addEventListener('click', closeDrawer);
      });

      document.getElementById('v38BtnClaimStreak')?.addEventListener('click', () => {
        core.claimStreakMilestone();
      });

      document.querySelectorAll('[data-v38-pomo]').forEach((b) => {
        b.addEventListener('click', () => setPomodoroMinutes(Number(b.dataset.v38Pomo)));
      });
      document.getElementById('v38BtnTogglePomo')?.addEventListener('click', togglePomodoro);

      document.querySelectorAll('#v38MixGrid [data-amb]').forEach((card) => {
        card.addEventListener('click', () => {
          soundscape.toggle(card.dataset.amb);
          syncPlanetCalmAndHalo();
          syncPomoVisuals();
        });
      });

      const slider = document.getElementById('v38AmbVolume');
      if (slider && !remote) slider.min = '0';
      slider?.addEventListener('input', (e) => {
        soundscape.setVolume(Number(e.target.value) / 100);
        syncPomoVisuals();
      });
      slider?.addEventListener('blur', () => {
        slider.value = String(Math.round(soundscape.getTracks().volume * 100));
        syncPomoVisuals();
      });

      window.addEventListener('pet-page', () => {
        if (document.querySelector('.app')?.dataset.active !== 'home') {
          closeDrawer();
        }
        syncUi();
      });
    }

    if (remote) {
      window.settingsAPI.onAmbient?.(receiveAmbient);
      window.settingsAPI.ambient('status');
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        bindDomControls();
        syncUi();
      });
    } else {
      bindDomControls();
      syncUi();
    }

    return {
      ...core,
      soundscape,
      openDrawer,
      closeDrawer,
      syncUi,
      renderQrToCanvas,
      onSnapshot(snap) {
        latestSnapshot = snap;
        syncFromMainPomodoro(snap?.current?.pomodoro);
        syncUi();
      },
    };
  }

  const exported = {
    STORAGE_KEY,
    HALOS,
    BLESSINGS,
    MEDALS,
    createRetentionCore,
    createAmbientSoundscape,
    encodeQrMatrix,
    renderQrToCanvas,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (root && typeof root === 'object') {
    root.ShoreRetentionCore = exported;
    if (root.window === root && root.settingsAPI) {
      root.ShoreRetention = installBrowserRetention();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
