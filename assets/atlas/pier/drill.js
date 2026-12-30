(function () {
  'use strict';

  /* =========================================================================
   * 1. SYNTHESIZED RETRO SCI-FI WEB AUDIO
   * ========================================================================= */
  const SFX = {
    ctx: null,
    on: true,
    lastHitMs: 0,

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    beep(freq, dur, type, vol, endFreq) {
      if (!this.on || !this.ctx) return;
      try {
        const t = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type || 'square';
        o.frequency.setValueAtTime(freq, t);
        if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
        g.gain.setValueAtTime(vol || 0.05, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + dur);
      } catch (e) {}
    },

    drillHit(isBreak) {
      const now = performance.now();
      if (now - this.lastHitMs < 36) return;
      this.lastHitMs = now;
      if (isBreak) this.beep(210 + Math.random() * 140, 0.055, 'triangle', 0.05, 420);
      else this.beep(130 + Math.random() * 40, 0.04, 'sawtooth', 0.03, 95);
    },

    laser() {
      this.beep(780, 0.08, 'sawtooth', 0.035, 240);
    },

    boom() {
      this.beep(150, 0.18, 'sawtooth', 0.08, 42);
    },

    coreBreak() {
      [261.6, 329.6, 392.0, 523.3, 659.3, 784.0].forEach((f, i) => {
        setTimeout(() => this.beep(f, 0.24, 'triangle', 0.09, f * 1.04), i * 85);
      });
    },

    buy() {
      this.beep(520, 0.07, 'square', 0.05, 840);
    }
  };

  /* =========================================================================
   * 2. AUTHENTIC TO THE CORE RESOURCES, 8 CELESTIAL BODIES & SKILL TREE
   * ========================================================================= */
  const RESOURCES = [
    { id: 'rock',        name: '表层岩石', color: '#8b95a6', price: 1 },
    { id: 'iron',        name: '赤铁矿',   color: '#d97b54', price: 3 },
    { id: 'silicon',     name: '硅晶矿',   color: '#5CE6C4', price: 8 },
    { id: 'regolith',    name: '月海玄岩', color: '#aeb8c9', price: 14 },
    { id: 'aluminum',    name: '轻质铝矿', color: '#dce8f7', price: 28 },
    { id: 'titanium',    name: '钛合金矿', color: '#6ba4ff', price: 65 },
    { id: 'permafrost',  name: '永冻冰晶', color: '#8cf0ff', price: 120 },
    { id: 'cobalt',      name: '深蓝钴矿', color: '#3b5cff', price: 260 },
    { id: 'sapphire',    name: '星辰蓝宝', color: '#4d9bff', price: 600 },
    { id: 'gold',        name: '地心赤金', color: '#ffd429', price: 1400 },
    { id: 'ruby',        name: '熔火红宝', color: '#ff365e', price: 3200 },
    { id: 'platinum',    name: '极光铂金', color: '#e6fbff', price: 7500 },
    { id: 'emerald',     name: '帝王翠晶', color: '#1fe079', price: 18000 },
    { id: 'diamond',     name: '高压金刚钻', color: '#78f7ff', price: 48000 },
    { id: 'solarite',    name: '日冕神金', color: '#ff961f', price: 140000 },
    { id: 'singularity', name: '奇点暗晶', color: '#d559ff', price: 450000 }
  ];
  const RES_MAP = {};
  RESOURCES.forEach(r => { RES_MAP[r.id] = r; });

  const PLANETS = [
    {
      id: 0, shortName: '母星', name: '母星 (Home)', desc: '人类钻探舰队的起点，标准重力与常规燃料消耗。',
      gridRadius: 30, cellSize: 12, gravity: 155, passiveDrain: 3.2,
      layers: [
        { res: 'rock',     hp: 10,   contactDrain: 2.8, maxR: 1.00, color: '#6e7a8f', alt: '#7c889e' },
        { res: 'iron',     hp: 28,   contactDrain: 5.5, maxR: 0.68, color: '#c46843', alt: '#d67852' },
        { res: 'silicon',  hp: 65,   contactDrain: 10.0,maxR: 0.38, color: '#2eb899', alt: '#3fd1b0' }
      ],
      coreHp: 420, coreDrain: 34, coreReward: 1, skyGlow: '#1b3863'
    },
    {
      id: 1, shortName: '母星卫星', name: '母星卫星 (Home\'s Moon)', desc: '低重力荒芜卫星，被动燃料消耗极低，富含轻质铝与高强度钛矿。',
      gridRadius: 32, cellSize: 12, gravity: 105, passiveDrain: 1.5,
      layers: [
        { res: 'regolith', hp: 55,   contactDrain: 7.5, maxR: 1.00, color: '#8d97a8', alt: '#9da8ba' },
        { res: 'aluminum', hp: 135,  contactDrain: 14,  maxR: 0.68, color: '#c2d3e8', alt: '#d5e4f7' },
        { res: 'titanium', hp: 310,  contactDrain: 24,  maxR: 0.38, color: '#4c82db', alt: '#5f96f0' }
      ],
      coreHp: 1900, coreDrain: 78, coreReward: 2, skyGlow: '#29324a'
    },
    {
      id: 2, shortName: '极寒冰星', name: '极寒冰星 (Glacies)', desc: '低温让引擎散热极佳（被动耗油极慢），但永冻冰壳异常坚硬。',
      gridRadius: 34, cellSize: 12, gravity: 145, passiveDrain: 0.9,
      layers: [
        { res: 'permafrost', hp: 260,  contactDrain: 19, maxR: 1.00, color: '#64d4e8', alt: '#7ce4f7' },
        { res: 'cobalt',     hp: 620,  contactDrain: 34, maxR: 0.68, color: '#2d4be0', alt: '#4160f5' },
        { res: 'sapphire',   hp: 1450, contactDrain: 56, maxR: 0.38, color: '#3b8aff', alt: '#63a4ff' }
      ],
      coreHp: 8500, coreDrain: 165, coreReward: 4, skyGlow: '#10374f'
    },
    {
      id: 3, shortName: '熔火行星', name: '熔火行星 (Pyros)', desc: '炙热地幔盛产赤金与红宝石，高温辐射会加速燃料蒸发。',
      gridRadius: 36, cellSize: 12, gravity: 170, passiveDrain: 6.8,
      layers: [
        { res: 'iron',     hp: 1100, contactDrain: 45,  maxR: 1.00, color: '#8f3924', alt: '#a8442c' },
        { res: 'gold',     hp: 2600, contactDrain: 78,  maxR: 0.68, color: '#e6b817', alt: '#ffd02e' },
        { res: 'ruby',     hp: 5800, contactDrain: 125, maxR: 0.38, color: '#db2348', alt: '#f5385e' }
      ],
      coreHp: 36000, coreDrain: 340, coreReward: 8, skyGlow: '#4a1815'
    },
    {
      id: 4, shortName: '翠晶巨星', name: '翠晶巨星 (Verdant)', desc: '高密度铂金与帝王翠晶构成的富饶天体，适合无人机与锯片集群收割。',
      gridRadius: 38, cellSize: 12, gravity: 175, passiveDrain: 9.5,
      layers: [
        { res: 'titanium', hp: 4800,  contactDrain: 95,  maxR: 1.00, color: '#3a708f', alt: '#4884a6' },
        { res: 'platinum', hp: 11500, contactDrain: 165, maxR: 0.68, color: '#c8e9f5', alt: '#e1f6ff' },
        { res: 'emerald',  hp: 26000, contactDrain: 270, maxR: 0.38, color: '#15bd63', alt: '#24d978' }
      ],
      coreHp: 155000, coreDrain: 680, coreReward: 15, skyGlow: '#103d2a'
    },
    {
      id: 5, shortName: '金刚碳星', name: '金刚碳星 (Carbo)', desc: '地核由超高压金刚钻结晶而成，需要轨道激光与破甲火力才能凿穿。',
      gridRadius: 40, cellSize: 12, gravity: 185, passiveDrain: 14,
      layers: [
        { res: 'platinum', hp: 22000,  contactDrain: 210, maxR: 1.00, color: '#454e5e', alt: '#566073' },
        { res: 'emerald',  hp: 52000,  contactDrain: 350, maxR: 0.68, color: '#199e7c', alt: '#23b892' },
        { res: 'diamond',  hp: 125000, contactDrain: 580, maxR: 0.38, color: '#5ceeff', alt: '#8cf5ff' }
      ],
      coreHp: 720000, coreDrain: 1400, coreReward: 32, skyGlow: '#163847'
    },
    {
      id: 6, shortName: '恒星日冕', name: '恒星日冕 (The Sun)', desc: '直面太阳核聚变火海，开采日冕神金，唯有满编自动化舰队可抵御反噬。',
      gridRadius: 42, cellSize: 12, gravity: 215, passiveDrain: 28,
      layers: [
        { res: 'gold',     hp: 95000,  contactDrain: 480,  maxR: 1.00, color: '#ff7b14', alt: '#ff9329' },
        { res: 'diamond',  hp: 240000, contactDrain: 820,  maxR: 0.68, color: '#ffb81f', alt: '#ffd042' },
        { res: 'solarite', hp: 580000, contactDrain: 1350, maxR: 0.38, color: '#ff4d14', alt: '#ff6e29' }
      ],
      coreHp: 3500000, coreDrain: 3200, coreReward: 70, skyGlow: '#592808'
    },
    {
      id: 7, shortName: '超新星奇点', name: '超新星奇点 (Supernova Core)', desc: '宇宙终极天体：视界边缘凝聚着奇点暗晶，击碎它的核心即达成星系制霸！',
      gridRadius: 44, cellSize: 12, gravity: 245, passiveDrain: 45,
      layers: [
        { res: 'diamond',     hp: 450000,  contactDrain: 1100, maxR: 1.00, color: '#392159', alt: '#4a2c73' },
        { res: 'solarite',    hp: 1150000, contactDrain: 1950, maxR: 0.68, color: '#7a28c7', alt: '#9238e6' },
        { res: 'singularity', hp: 2800000, contactDrain: 3200, maxR: 0.38, color: '#c43dff', alt: '#db6eff' }
      ],
      coreHp: 18000000, coreDrain: 7500, coreReward: 180, skyGlow: '#32104a'
    }
  ];

  const openingPrice=lv=>[1,1.2,1.25,1.25,1.18,1.12,1.06][lv]??1;
  const SKILLS = [
    {
      id: 'fuel_cap', x: 640, y: 520, max: 60, parent: null, ico: '⛽',
      name: '高压燃料舱', quote: '提高飞船燃料上限（燃料同时也是你的船体生命值）。',
      costFn: lv => ({ cash: Math.round((32 + 6 * Math.min(6,lv)) * Math.pow(1.235, lv)*openingPrice(lv)) }),
      valFn: lv => Math.round(100 * Math.pow(1.155, lv) + lv * 10),
      label: '最大燃料', unit: ''
    },
    {
      id: 'drill_dmg', x: 640, y: 410, max: 60, parent: 'fuel_cap', ico: '🔩',
      name: '硅钢钻头强化', quote: '大幅提升主钻头每次接触岩层与星核造成的伤害。',
      costFn: lv => ({ cash: Math.round((39 + 7 * Math.min(6,lv)) * Math.pow(1.245, lv)*openingPrice(lv)) }),
      valFn: lv => Math.round(6 * Math.pow(1.188, lv) + lv * 1.7),
      label: '钻头伤害', unit: ''
    },
    {
      id: 'drill_spd', x: 640, y: 305, max: 25, parent: 'drill_dmg', ico: '⚙️',
      name: '超频钻速齿轮', quote: '提高主钻头高频切削判定速率并降低岩层弹开反冲。',
      costFn: lv => ({ res: 'iron', amt: Math.round(12 * Math.pow(1.34, lv)) }),
      valFn: lv => +(1 + lv * 0.14).toFixed(2),
      label: '切削频率', prefix: '×', unit: ''
    },
    {
      id: 'drill_crit', x: 535, y: 230, max: 25, parent: 'drill_spd', ico: '💥',
      name: '弱点粉碎暴击', quote: '所有钻头与副武器有概率造成 3.5 倍暴击破岩伤害。',
      costFn: lv => ({ res: 'silicon', amt: Math.round(14 * Math.pow(1.35, lv)) }),
      valFn: lv => Math.min(75, lv * 3),
      label: '暴击率', unit: '%'
    },
    {
      id: 'core_breaker', x: 745, y: 230, max: 30, parent: 'drill_spd', ico: '🌟',
      name: '破核共振钻尖', quote: '对行星中心的白色星核（THE CORE）造成额外倍率伤害。',
      costFn: lv => ({ res: 'titanium', amt: Math.round(18 * Math.pow(1.36, lv)) }),
      valFn: lv => Math.round(100 + lv * 35),
      label: '对星核伤害', unit: '%'
    },
    {
      id: 'giant_drill', x: 640, y: 145, max: 15, parent: 'drill_spd', ico: '🔱',
      name: '宽幅重型钻体', quote: '扩大飞船钻头切削半径，一次啃碎整片矿脉。',
      costFn: lv => ({ cores: Math.max(1, Math.round(1 * Math.pow(1.42, lv))) }),
      valFn: lv => +(1 + lv * 0.10).toFixed(2),
      label: '钻头半径', prefix: '×', unit: ''
    },
    {
      id: 'armor_plate', x: 515, y: 520, max: 45, parent: 'fuel_cap', ico: '🛡️',
      name: '硅晶缓冲装甲', quote: '减少撞击坚硬岩层与星核时损失的燃料值（破核必备）。',
      costFn: lv => ({ res: 'rock', amt: Math.round(18 * Math.pow(1.30, lv)) }),
      valFn: lv => Math.round((1 - 1 / (1 + lv * 0.14)) * 100),
      label: '碰撞减伤', prefix: '-', unit: '%'
    },
    {
      id: 'fuel_regen', x: 400, y: 455, max: 30, parent: 'armor_plate', ico: '♻️',
      name: '动能燃料回充', quote: '每次击碎矿石方块时立即回复一定量燃料，实现深层续航。',
      costFn: lv => ({ res: 'silicon', amt: Math.round(10 * Math.pow(1.35, lv)) }),
      valFn: lv => +(lv * 0.45).toFixed(2),
      label: '碎块回油', prefix: '+', unit: '/块'
    },
    {
      id: 'alu_foil', x: 400, y: 585, max: 25, parent: 'armor_plate', ico: '❄️',
      name: '铝箔隔热护盾', quote: '降低星球环境每秒被动蒸发的基础燃料消耗。',
      costFn: lv => ({ res: 'aluminum', amt: Math.round(15 * Math.pow(1.34, lv)) }),
      valFn: lv => Math.round((1 - 1 / (1 + lv * 0.12)) * 100),
      label: '环境耗油', prefix: '-', unit: '%'
    },
    {
      id: 'thrusters', x: 765, y: 520, max: 20, parent: 'fuel_cap', ico: '🚀',
      name: '矢量机动推进器', quote: '提升左右环绕机动推力，并强化钻进加力速度。',
      costFn: lv => ({ cash: Math.round(25 * Math.pow(1.32, lv)) }),
      valFn: lv => Math.round(100 + lv * 16),
      label: '机动推力', unit: '%'
    },
    {
      id: 'drop_boost', x: 885, y: 455, max: 50, parent: 'thrusters', ico: '💎',
      name: '矿物爆率增幅器', quote: '提高每击碎一块岩层产出的矿石数量（与专精叠乘）。',
      costFn: lv => ({ cash: Math.round(40 * Math.pow(1.30, lv)) }),
      valFn: lv => Math.round(100 + lv * 25),
      label: '矿物产出', unit: '%'
    },
    {
      id: 'trade_val', x: 885, y: 585, max: 40, parent: 'thrusters', ico: '💰',
      name: '星际贸易议价', quote: '所有矿石出售为 $ 资金时的结算单价大幅提升。',
      costFn: lv => ({ res: 'iron', amt: Math.round(20 * Math.pow(1.33, lv)) }),
      valFn: lv => Math.round(100 + lv * 30),
      label: '矿物售价', unit: '%'
    },
    {
      id: 'core_bounty', x: 1000, y: 520, max: 25, parent: 'drop_boost', ico: '🪐',
      name: '星核萃取倍增', quote: '击碎行星核心时额外获得更多 CORES 星核点数。',
      costFn: lv => ({ cores: Math.max(1, Math.round(1 * Math.pow(1.45, lv))) }),
      valFn: lv => Math.round(100 + lv * 25),
      label: '星核获取', unit: '%'
    },
    {
      id: 'saw_ring', x: 520, y: 645, max: 12, parent: 'fuel_cap', ico: '⚙️',
      name: '环绕等离子锯片', quote: '在飞船四周生成高速旋转锯片环，自动切割矿块且不耗船体燃料！',
      costFn: lv => ({ cash: Math.round(90 * Math.pow(1.65, lv)) }),
      valFn: lv => lv,
      label: '环绕锯片', unit: '枚'
    },
    {
      id: 'saw_dmg', x: 410, y: 710, max: 40, parent: 'saw_ring', ico: '🌀',
      name: '锯片超速切割', quote: '提高环绕锯片环的旋转角速度与切割伤害倍率。',
      costFn: lv => ({ res: 'iron', amt: Math.round(30 * Math.pow(1.33, lv)) }),
      valFn: lv => Math.round(65 + lv * 32),
      label: '锯片伤害', unit: '%'
    },
    {
      id: 'shockwave', x: 520, y: 765, max: 25, parent: 'saw_ring', ico: '🌊',
      name: '重力震荡冲击波', quote: '钻头撞击岩层时周期性释放环形震荡波，震碎周围整圈方块。',
      costFn: lv => ({ res: 'regolith', amt: Math.round(22 * Math.pow(1.35, lv)) }),
      valFn: lv => lv === 0 ? 0 : Math.round(36 + lv * 5),
      label: '震波半径', unit: 'px'
    },
    {
      id: 'chain_arc', x: 410, y: 830, max: 25, parent: 'shockwave', ico: '⚡',
      name: '高压连锁电弧', quote: '钻进时释放跳跃闪电，在相邻矿石与星核之间弹射电击伤害。',
      costFn: lv => ({ res: 'cobalt', amt: Math.round(20 * Math.pow(1.36, lv)) }),
      valFn: lv => lv === 0 ? 0 : (2 + Math.floor(lv / 2)),
      label: '连锁目标', unit: '个'
    },
    {
      id: 'drones', x: 760, y: 645, max: 10, parent: 'fuel_cap', ico: '🛸',
      name: '自律采矿无人机', quote: '部署伴飞采矿无人机，自动发射绿色射线开采附近矿层与星核！',
      costFn: lv => ({ cash: Math.round(140 * Math.pow(1.72, lv)) }),
      valFn: lv => lv,
      label: '无人机数', unit: '架'
    },
    {
      id: 'orbital_laser', x: 875, y: 710, max: 12, parent: 'drones', ico: '☄️',
      name: '天基轨道红激光', quote: '从太空轨道向行星表面与裸露星核倾泻高能红色贯穿激光束！',
      costFn: lv => ({ cores: Math.max(1, Math.round(1 * Math.pow(1.48, lv))) }),
      valFn: lv => lv,
      label: '轨道激光', unit: '道'
    },
    {
      id: 'missiles', x: 760, y: 765, max: 20, parent: 'drones', ico: '🧨',
      name: '破岩集束导弹', quote: '定时发射自动制导破岩导弹，在星球上炸出圆形矿坑。',
      costFn: lv => ({ res: 'titanium', amt: Math.round(25 * Math.pow(1.38, lv)) }),
      valFn: lv => lv,
      label: '导弹等级', prefix: 'Lv.', unit: ''
    }
  ];
  const SKILL_MAP = {};
  SKILLS.forEach(s => { SKILL_MAP[s.id] = s; });

  function formatSkillValue(node, val) {
    const p = node.prefix || '';
    const u = node.unit || '';
    const numStr = typeof val === 'number' && val >= 1000 ? fmtNum(val) : String(val);
    return p + numStr + u;
  }

  const MILESTONES = [
    { id: 'm_blk500',   title: '初探地壳',     desc: '累计击碎 300 块行星岩层',   check: st => st.totalBlocks >= 300,   bonusTxt: '主钻头伤害永久 +20%' },
    { id: 'm_blk5k',    title: '地幔粉碎机',   desc: '累计击碎 3,000 块行星岩层', check: st => st.totalBlocks >= 3000,  bonusTxt: '所有矿物产出永久 +25%' },
    { id: 'm_core1',    title: '首颗星核破碎', desc: '首次击碎任意行星的白色核心', check: st => st.totalCoresBroken >= 1, bonusTxt: '最大燃料上限永久 +30%' },
    { id: 'm_core10',   title: '裂星舰长',     desc: '累计击碎 10 次行星核心',     check: st => st.totalCoresBroken >= 10,bonusTxt: '所有副武器伤害永久 +40%' },
    { id: 'm_planet4',  title: '踏足内太阳系', desc: '解锁第 4 颗天体【熔火行星】', check: st => st.unlockedPlanet >= 3,  bonusTxt: '矿物出售价格永久 +35%' },
    { id: 'm_sun',      title: '恒星征服者',   desc: '击碎【恒星日冕】核心',       check: st => (st.planetPrestiges[6] || 0) >= 1, bonusTxt: '全局全伤害与产出 ×2.0' }
  ];

  const CRAFTS = [
    {
      id: 'eq_gravity_lock', name: '重力锁死增压器', ico: '⚓',
      desc: '增强行星向心引力牵引 (+45%)，大幅减少钻头撞击岩壁后的弹飞滞空时间。',
      costs: { iron: 90, silicon: 45, cores: 0 }
    },
    {
      id: 'eq_solar_sail', name: '太阳帆燃料回收板', ico: '☀️',
      desc: '飞船在太空中每秒自动缓慢恢复最大燃料的 1.2%，大幅延长采矿时间。',
      costs: { aluminum: 120, titanium: 60, cores: 1 }
    },
    {
      id: 'eq_prism_lens', name: '棱镜分束聚焦器', ico: '🔺',
      desc: '无人机与天基轨道红激光造成的伤害翻倍 (×2.0)，且激光爆炸范围 +35%。',
      costs: { sapphire: 150, gold: 100, cores: 4 }
    },
    {
      id: 'eq_singularity_bit', name: '奇点湮灭钻头', ico: '🕳️',
      desc: '终极舰载核心：主钻头与环绕锯片伤害 ×3.0，且击碎方块额外回复 +1.5 燃料。',
      costs: { emerald: 220, diamond: 140, cores: 16 }
    }
  ];

  /* =========================================================================
   * 3. STATE, PERSISTENCE & AUTOMATIC MASTERY CALCULATIONS
   * ========================================================================= */
  const SAVE_KEY = 'to_the_core_remake_v1';

  function createDefaultState() {
    const inv = {};
    const mined = {};
    RESOURCES.forEach(r => { inv[r.id] = 0; mined[r.id] = 0; });
    return {
      cash: 0,
      cores: 0,
      selectedPlanet: 0,
      unlockedPlanet: 0,
      planetPrestiges: {},
      inv: inv,
      totalMinedByRes: mined,
      skills: {},
      crafted: {},
      equipActive: {},
      autoAim: true, veinBest: 0,
      depthBests:{},
      totalBlocks: 0,
      totalCoresBroken: 0
    };
  }

  let state = createDefaultState();

  function saveGame() {
    try {
      state.sfx=SFX.on;
      TideGame.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function loadGame() {
    try {
      const raw = TideGame.getItem(SAVE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p.cash === 'number') {
          const def = createDefaultState();
          state = Object.assign(def, p);
          state.inv = Object.assign(def.inv, p.inv || {});
          state.totalMinedByRes = Object.assign(def.totalMinedByRes, p.totalMinedByRes || {});
          state.skills = p.skills || {};
          state.crafted = p.crafted || {};
          state.equipActive = p.equipActive || {};
          state.planetPrestiges = p.planetPrestiges || {};
          state.depthBests={};
          for(const planet of PLANETS){
            const value=Number(p.depthBests?.[planet.id]);
            const old=p.lastTrip?.name===planet.shortName?Number(p.lastTrip.depth)||0:0;
            state.depthBests[planet.id]=state.planetPrestiges[planet.id]?100:Math.min(99,Math.max(0,Number.isFinite(value)?Math.floor(value):0,Math.floor(old)));
          }
        }
      }
    } catch (e) {}
  }

  function skLv(id) {
    return state.skills[id] || 0;
  }

  function skVal(id) {
    const node = SKILL_MAP[id];
    return node ? node.valFn(skLv(id)) : 0;
  }

  function hasMilestone(id) {
    const m = MILESTONES.find(x => x.id === id);
    return m ? m.check(state) : false;
  }

  function isEquipped(id) {
    return Boolean(state.crafted[id] && state.equipActive[id]);
  }

  function getMasteryInfo(resId) {
    const total = state.totalMinedByRes[resId] || 0;
    let lv = 0;
    let nextGoal = 100;
    let prevGoal = 0;
    while (total >= nextGoal && lv < 25) {
      lv++;
      prevGoal = nextGoal;
      nextGoal = Math.round(nextGoal * 2.45);
    }
    const prog = Math.min(1, (total - prevGoal) / Math.max(1, nextGoal - prevGoal));
    return {
      lv: lv,
      total: total,
      nextGoal: nextGoal,
      prog: prog,
      dropMult: 1 + lv * 0.12,
      priceMult: 1 + lv * 0.15
    };
  }

  function fmtNum(n) {
    if (!isFinite(n)) return '0';
    const abs = Math.abs(n);
    if (abs < 1000) return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
    const units = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'AA', 'AB'];
    let u = 0;
    let v = abs;
    while (v >= 1000 && u < units.length - 1) {
      v /= 1000;
      u++;
    }
    return (n < 0 ? '-' : '') + v.toFixed(v >= 100 ? 0 : 1).replace(/\.0$/, '') + units[u];
  }

  /* =========================================================================
   * 4. SAFE BUTTON HELPER & TOAST
   * ========================================================================= */
  let lastClickTs = 0;
  function onClickSafe(el, fn) {
    if (!el) return;
    el.addEventListener('click', e => {
      e.stopPropagation();
      SFX.unlock();
      const now = performance.now();
      if (now - lastClickTs < 70) return;
      lastClickTs = now;
      fn(e);
    });
  }

  let toastTid = null;
  function toast(msg) {
    const el = document.getElementById('toast-msg');
    el.textContent = msg;
    el.classList.add('show');
    if (toastTid) clearTimeout(toastTid);
    toastTid = setTimeout(() => el.classList.remove('show'), 2500);
  }

  /* =========================================================================
   * 5. VOXEL PLANET ENGINE (OFFSCREEN CHUNK CACHE + O(1) SPATIAL GRID)
   * ========================================================================= */
  const fCanvas = document.getElementById('flight-canvas');
  const fCtx = fCanvas.getContext('2d');
  const planetOffscreen = document.createElement('canvas');
  const pOffCtx = planetOffscreen.getContext('2d');

  let inFlight = false;
  let camZoom = window.innerWidth < 600 ? 0.96 : 1.15;
  let activePlanet = null;
  let gridN = 0;
  let cellPx = 12;
  let halfWorldPx = 0;
  let gridHp = null;
  let gridMaxHp = null;
  let gridLayer = null;
  let totalBlocksInit = 1;
  let blocksRemaining = 0;
  let coreHp = 0;
  let coreMaxHp = 1;
  let coreRadiusPx = 28;
  let prestigeScale = 1;

  const ship = {
    x: 0,
    y: -340,
    vx: 0,
    vy: 0,
    angle: Math.PI / 2,
    drillSpin: 0,
    fuel: 100,
    maxFuel: 100,
    hitCd: 0,
    shockCd: 0,
    arcCd: 0,
    missileCd: 0
  };

  let sawAngle = 0;
  let drones = [];
  let orbitalLasers = [];
  let laserCooldown = 0;
  let missiles = [];
  let lightningArcs = [];
  let shockwaves = [];
  let oreParticles = [];
  let debrisParticles = [];
  let runLoot = {};
  let stars = [];

  function initStars() {
    stars = [];
    for (let i = 0; i < 160; i++) {
      stars.push({
        x: (Math.random() - 0.5) * 2600,
        y: (Math.random() - 0.5) * 2600,
        s: Math.random() < 0.3 ? 2.5 : 1.5,
        a: 0.25 + Math.random() * 0.65
      });
    }
  }
  initStars();

  function resizeFlightCanvas() {
    fCanvas.width = window.innerWidth;
    fCanvas.height = window.innerHeight;
    fCtx.imageSmoothingEnabled = false;
  }

  function makePlanetLayers(planetCfg) {
    const source = planetCfg.layers;
    const radii = [1.00, 0.86, 0.70, 0.53, 0.36];
    const picks = [0, 1, 1, 2, 2];
    const hpScale = [0.68, 0.84, 1.00, 1.18, 1.48];
    const drainScale = [0.78, 0.90, 1.00, 1.16, 1.36];
    return radii.map((maxR, band) => {
      const base = source[picks[band]];
      return {
        ...base,
        maxR,
        band: band + 1,
        hp: Math.max(1, Math.round(base.hp * hpScale[band])),
        contactDrain: Math.max(0.5, base.contactDrain * drainScale[band])
      };
    });
  }

  function buildVoxelPlanet(planetCfg) {
    activePlanet = { ...planetCfg, layers: makePlanetLayers(planetCfg) };
    const pLv = state.planetPrestiges[planetCfg.id] || 0;
    prestigeScale = Math.pow(2.15, pLv);

    const R = planetCfg.gridRadius;
    cellPx = planetCfg.cellSize;
    gridN = R * 2 + 1;
    halfWorldPx = (gridN * cellPx) * 0.5;

    planetOffscreen.width = gridN * cellPx;
    planetOffscreen.height = gridN * cellPx;
    pOffCtx.imageSmoothingEnabled = false;
    pOffCtx.clearRect(0, 0, planetOffscreen.width, planetOffscreen.height);

    const len = gridN * gridN;
    gridHp = new Float64Array(len);
    gridMaxHp = new Float64Array(len);
    gridLayer = new Int8Array(len);
    gridLayer.fill(-1);

    totalBlocksInit = 0;
    const coreCellR = 2.8;
    coreRadiusPx = coreCellR * cellPx;

    for (let gy = 0; gy < gridN; gy++) {
      for (let gx = 0; gx < gridN; gx++) {
        const dx = gx - R;
        const dy = gy - R;
        const dist = Math.hypot(dx, dy);
        const idx = gy * gridN + gx;

        if (dist <= coreCellR) {
          gridLayer[idx] = -1;
          continue;
        }
        if (dist > R + 0.35) continue;

        const normR = dist / R;
        let chosenLayer = 0;
        for (let l = 0; l < activePlanet.layers.length; l++) {
          if (normR <= activePlanet.layers[l].maxR) {
            chosenLayer = l;
          }
        }

        const lCfg = activePlanet.layers[chosenLayer];
        const hp = lCfg.hp * prestigeScale;
        gridLayer[idx] = chosenLayer;
        gridHp[idx] = hp;
        gridMaxHp[idx] = hp;
        totalBlocksInit++;

        drawCellOnOffscreen(gx, gy, chosenLayer, 1.0);
      }
    }

    blocksRemaining = totalBlocksInit;
    coreMaxHp = Math.round(activePlanet.coreHp * prestigeScale);
    coreHp = coreMaxHp;
  }

  function drawCellOnOffscreen(gx, gy, layerIdx, hpRatio) {
    const px = gx * cellPx;
    const py = gy * cellPx;
    if (layerIdx < 0 || hpRatio <= 0) {
      pOffCtx.clearRect(px, py, cellPx, cellPx);
      return;
    }
    const lCfg = activePlanet.layers[layerIdx];
    const checker = ((gx * 7 + gy * 13) & 3) === 0;
    pOffCtx.fillStyle = checker ? lCfg.alt : lCfg.color;
    pOffCtx.fillRect(px, py, cellPx, cellPx);

    pOffCtx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    pOffCtx.fillRect(px, py + cellPx - 1, cellPx, 1);
    pOffCtx.fillRect(px + cellPx - 1, py, 1, cellPx);

    if (hpRatio < 0.96) {
      pOffCtx.fillStyle = 'rgba(5, 8, 15, ' + Math.min(0.72, (1 - hpRatio) * 0.8).toFixed(2) + ')';
      pOffCtx.fillRect(px + 2, py + 2, cellPx - 4, cellPx - 4);
      if (hpRatio < 0.5) {
        pOffCtx.fillStyle = '#ffffff';
        pOffCtx.fillRect(px + 4, py + 4, 2, 2);
      }
    }
  }

  /* =========================================================================
   * 6. LAUNCHING & ENDING A DRILLING EXPEDITION
   * ========================================================================= */
  function getEffectiveMaxFuel() {
    let f = skVal('fuel_cap');
    if (hasMilestone('m_core1')) f *= 1.30;
    return Math.round(f);
  }

  function getPrimaryDrillDmg() {
    let d = skVal('drill_dmg');
    if (hasMilestone('m_blk500')) d *= 1.20;
    if (hasMilestone('m_sun')) d *= 2.0;
    if (isEquipped('eq_singularity_bit')) d *= 3.0;
    return d;
  }

  function getSecondaryWeaponMult() {
    let m = 1.0;
    if (hasMilestone('m_core10')) m *= 1.40;
    if (hasMilestone('m_sun')) m *= 2.0;
    return m;
  }

  // Each descent has a route along the drill axis and two richer side seams.
  // A gem belongs to its voxel. Breaking it by any means can pay out only once.
  const seams = new Map(), echoes = [];
  const pulseButton = document.getElementById('pulse-drill');
  const veinLine = document.getElementById('vein-status');
  let veinCount=0, charge=0, pulseLock=0, pulseActive=false, pulseMessage=0, chainTime=0;
  let maxDepth=0, flightTime=0, lootHudClock=0;
  const depths=[10,25,50,75,100];
  let depthStep=0,flightBlocks=0;
  function markDepth(depth){
    while(depthStep<depths.length&&depth>=depths[depthStep]){
      const mark=depths[depthStep++];
      TideGame.progress('depth');
      if(mark<100){
        veinLine.textContent='抵达 '+mark+'%　·　勘探印记 +1';
        pulseMessage=1.35;
      }
    }
  }
  function plantSeams(){
    seams.clear(); echoes.length=0;
    veinCount=0;charge=1;pulseLock=chainTime=maxDepth=flightTime=0;pulseActive=false;
    depthStep=flightBlocks=0; lootHudClock=0;
    const r=activePlanet.gridRadius;
    const side=Math.random()<.5?-1:1;
    for(let branch=-1;branch<=1;branch++) {
      for(let k=0;k<5;k++){
        const depth = branch ? .89-k*.166 : [.92,.76,.625,.435,.255][k];
        const a=branch*(.63+.06*Math.sin(k*1.58+side));
        const gx=r+Math.round(Math.sin(a)*r*depth);
        const gy=r-Math.round(Math.cos(a)*r*depth);
        const idx=gy*gridN+gx;
        if(gridLayer[idx]>=0) seams.set(idx,{x:(gx-r)*cellPx,y:(gy-r)*cellPx,rich:!!branch});
      }
    }
    pulseMessage=3.8;
    veinLine.textContent='蓝晶补燃料 · 采 3 枚得鱼缸晶簇';
    paintCharge();
  }
  function paintCharge(){
    const ready=charge>=12;
    pulseButton.classList.toggle('ready',ready);
    pulseButton.style.setProperty('--level', Math.min(charge/12,1)*100+'%');
    const text=ready?'释放脉冲':'脉冲 '+charge+'/12';
    if(pulseButton.textContent!==text)pulseButton.textContent=text;
  }
  function mineSeam(idx,x,y) {
    const gem=seams.get(idx);
    if(!pulseActive)charge=Math.min(12,charge+1);
    if(gem){
      seams.delete(idx);
      veinCount++;
      if(veinCount===3)TideGame.progress('seam');
      const refund=Math.round(ship.maxFuel*(gem.rich ? .145 : .068));
      const gain=Math.min(refund, Math.max(0,Math.ceil(ship.maxFuel-ship.fuel)));
      ship.fuel=Math.min(ship.maxFuel,ship.fuel+refund);
      if(!pulseActive)charge=Math.min(12,charge+3);
      chainTime=Math.min(5,chainTime+(gem.rich?2.1:1.35));
      const first=(state.veinBest||0)<3 && veinCount>=3;
      state.veinBest=Math.max(veinCount,state.veinBest||0);
      veinLine.textContent=first?'星芯晶簇已送至鱼缸':('蓝晶 × '+veinCount+'　燃料 +'+gain+'　钻头超频');
      pulseMessage=first?3:1.38;
      echoes.push({x,y,r:42,t:0,gem:true});
    }
    paintCharge();
  }
  function firePulse() {
    if(!inFlight||TideGame.paused||pulseLock>0)return;
    if(charge<12){veinLine.textContent='击碎岩块蓄能，蓝晶额外 +3';pulseMessage=1.55;return;}
    const span=19*skVal('giant_drill')+14;
    const x=ship.x+Math.cos(ship.angle)*span, y=ship.y+Math.sin(ship.angle)*span;
    if(!findNearestTargetBlock(x,y,26)){
      veinLine.textContent='靠近矿层再释放，能量已保留';pulseMessage=1.4;return;
    }
    charge=0;pulseLock=1.45;pulseActive=true;
    try{damageRadiusExplosion(x,y,26,getPrimaryDrillDmg()*2.05);}
    finally{pulseActive=false;}
    echoes.push({x,y,r:46,t:0});
    SFX.boom();paintCharge();
  }
  pulseButton.addEventListener('click',firePulse);
  function updateSeams(dt){
    pulseLock=Math.max(0,pulseLock-dt);
    chainTime=Math.max(0,chainTime-dt);
    pulseMessage=Math.max(0,pulseMessage-dt);
    flightTime+=dt;
    lootHudClock-=dt;
    if(lootHudClock<=0){ updateFlightLootHUD(); lootHudClock=.24; }
    maxDepth=Math.max(maxDepth,1-Math.hypot(ship.x,ship.y)/halfWorldPx);
    markDepth(Math.min(99,Math.floor(maxDepth*100)));
    for(let k=echoes.length-1;k>=0;k--)if((echoes[k].t+=dt)>=.39)echoes.splice(k,1);
    if(!pulseMessage){
      const txt='蓝晶 '+veinCount+'　深度 '+Math.floor(maxDepth*100)+'%　'+(chainTime>0?'超频 '+chainTime.toFixed(1)+'s':charge>=12?'脉冲就绪':'击碎岩块蓄能');
      if(veinLine.textContent!==txt)veinLine.textContent=txt;
    }
  }
  function drawSeams(){
    fCtx.save();
    for(const p of seams.values()){
      const {x,y,rich}=p;
      fCtx.fillStyle='#0e2645';fCtx.strokeStyle=rich?'#fff491':'#78ffff';fCtx.lineWidth=1.5;
      fCtx.beginPath();fCtx.moveTo(x,y-8);fCtx.lineTo(x+6.4,y);fCtx.lineTo(x,y+8);fCtx.lineTo(x-6.4,y);fCtx.closePath();
      fCtx.fill();fCtx.stroke();fCtx.fillStyle='#44f6ff';fCtx.fillRect(x-2.6,y-3,5,6);
      fCtx.fillStyle='#fff';fCtx.fillRect(x-2.6,y-3,3,2.5);
      if(!TideGame.reduced){fCtx.globalAlpha=.25+.18*Math.sin(flightTime*4+x);fCtx.fillStyle='#70f4ff';fCtx.fillRect(x-9,y-9,18,18);fCtx.globalAlpha=1;}
    }
    for(const e of echoes){
      const u=e.t/.39;
      fCtx.globalAlpha=1-u;fCtx.strokeStyle=e.gem?'#6bf6f3':'#ffe491';fCtx.lineWidth=1+3*(1-u);
      fCtx.beginPath();fCtx.arc(e.x,e.y,(TideGame.reduced?.48:1-(1-u)**3)*e.r,0,Math.PI*2);fCtx.stroke();
    }
    fCtx.restore();
  }
  function releaseInputs() {
    Object.keys(keys).forEach(k=>keys[k]=false);
  }
  window.addEventListener('blur',releaseInputs);
  window.addEventListener('pointercancel',releaseInputs);

  function startFlightRun() {
    if (inFlight || TideGame.paused) return;
    releaseInputs();
    const pCfg = PLANETS[state.selectedPlanet] || PLANETS[0];
    buildVoxelPlanet(pCfg);
    plantSeams();

    runLoot = {};
    activePlanet.layers.forEach(l => { runLoot[l.res] = 0; });

    const spawnDist = halfWorldPx + 46;
    ship.x = 0;
    ship.y = -spawnDist;
    ship.vx = 0;
    ship.vy = 25;
    ship.angle = Math.PI * 0.5;
    ship.maxFuel = getEffectiveMaxFuel();
    ship.fuel = ship.maxFuel;
    ship.hitCd = 0;
    ship.shockCd = 0;
    ship.arcCd = 0;
    ship.missileCd = 1.4;

    drones = [];
    const droneCount = skVal('drones');
    for (let i = 0; i < droneCount; i++) {
      const a = (Math.PI * 2 * i) / Math.max(1, droneCount);
      drones.push({
        ang: a,
        x: ship.x + Math.cos(a) * 62,
        y: ship.y + Math.sin(a) * 62,
        fireCd: (i * 0.12) % 0.45,
        beamX: null,
        beamY: null,
        beamTimer: 0
      });
    }

    orbitalLasers = [];
    missiles = [];
    lightningArcs = [];
    shockwaves = [];
    oreParticles = [];
    debrisParticles = [];
    laserCooldown = 0.6;

    document.getElementById('hub-screen').classList.remove('active');
    document.getElementById('flight-screen').classList.add('active');
    const isNarrow = window.innerWidth < 600;
    const baseLabel = isNarrow ? pCfg.shortName : pCfg.name;
    document.getElementById('flight-planet-title').textContent =
      baseLabel + ((state.planetPrestiges[pCfg.id] || 0) > 0 ? (' ★' + state.planetPrestiges[pCfg.id]) : '');
    resizeFlightCanvas();
    inFlight = true;
    updateFlightLootHUD();
  }

  function endFlightRun(reasonMsg) {
    if (!inFlight) return;
    const depth=coreHp<=0?100:Math.min(99,Math.floor(maxDepth*100));
    const previous=state.depthBests[activePlanet.id]||0;
    state.depthBests[activePlanet.id]=Math.max(previous,depth);
    if(coreHp<=0)markDepth(100);
    state.lastTrip={name:activePlanet.shortName,veinCount,depth,previous,blocks:flightBlocks,seconds:Math.round(flightTime),
      value:Math.round(Object.entries(runLoot).reduce((sum,[id,n])=>sum+n*getUnitSellPrice(id),0))};
    inFlight = false;
    releaseInputs();
    document.getElementById('flight-screen').classList.remove('active');
    document.getElementById('hub-screen').classList.add('active');
    saveGame();
    refreshAllHubUI();
    requestAnimationFrame(() => centerSkillGraph(false));
    if (reasonMsg) toast(reasonMsg + ' · 蓝晶 '+veinCount+' · 矿物 '+fmtNum(Object.values(runLoot).reduce((a,b)=>a+b,0)));
  }

  /* =========================================================================
   * 7. BLOCK & CORE DAMAGE, LOOT DROPS, SECONDARY WEAPONS & FLIGHT PHYSICS
   * ========================================================================= */
  function rollCritDamage(baseDmg) {
    const critPct = skVal('drill_crit');
    if (critPct > 0 && Math.random() * 100 < critPct) {
      return { dmg: baseDmg * 3.5, crit: true };
    }
    return { dmg: baseDmg, crit: false };
  }

  function damageCellAtIndex(idx, gx, gy, rawDmg, sourceType) {
    const layerIdx = gridLayer[idx];
    if (layerIdx < 0) return false;

    const r = rollCritDamage(rawDmg);
    gridHp[idx] -= r.dmg;

    const wx = (gx + 0.5) * cellPx - halfWorldPx;
    const wy = (gy + 0.5) * cellPx - halfWorldPx;

    if (gridHp[idx] <= 0) {
      gridHp[idx] = 0;
      gridLayer[idx] = -1;
      blocksRemaining = Math.max(0, blocksRemaining - 1);
      state.totalBlocks += 1;
      flightBlocks++;
      mineSeam(idx,wx,wy);
      drawCellOnOffscreen(gx, gy, -1, 0);

      const resId = activePlanet.layers[layerIdx].res;
      const mast = getMasteryInfo(resId);
      let dropMult = (skVal('drop_boost') / 100) * mast.dropMult;
      if (hasMilestone('m_blk5k')) dropMult *= 1.25;
      if (hasMilestone('m_sun')) dropMult *= 2.0;
      const pLv = state.planetPrestiges[activePlanet.id] || 0;
      dropMult *= Math.pow(1.32, pLv);

      const amount = Math.max(1, Math.floor(dropMult) + (Math.random() < (dropMult % 1) ? 1 : 0));
      state.inv[resId] = (state.inv[resId] || 0) + amount;
      state.totalMinedByRes[resId] = (state.totalMinedByRes[resId] || 0) + amount;
      runLoot[resId] = (runLoot[resId] || 0) + amount;

      let regen = skVal('fuel_regen');
      if (isEquipped('eq_singularity_bit')) regen += 1.5;
      if (regen > 0) {
        ship.fuel = Math.min(ship.maxFuel, ship.fuel + regen);
      }

      if (oreParticles.length < 260) {
        oreParticles.push({
          x: wx,
          y: wy,
          color: RES_MAP[resId].color,
          t: 0,
          dur: 0.34 + Math.random() * 0.18
        });
      }
      spawnDebris(wx, wy, RES_MAP[resId].color, 3);
      if (sourceType === 'drill') SFX.drillHit(true);
      return true;
    } else {
      drawCellOnOffscreen(gx, gy, layerIdx, gridHp[idx] / gridMaxHp[idx]);
      if (Math.random() < 0.35) spawnDebris(wx, wy, '#ffffff', 1);
      if (sourceType === 'drill') SFX.drillHit(false);
      return false;
    }
  }

  function damageCore(rawDmg, hitX, hitY) {
    if (coreHp <= 0) return;
    const coreMult = skVal('core_breaker') / 100;
    const r = rollCritDamage(rawDmg * coreMult);
    coreHp = Math.max(0, coreHp - r.dmg);
    spawnDebris(hitX || 0, hitY || 0, '#ffffff', r.crit ? 7 : 3);

    if (coreHp <= 0) {
      SFX.coreBreak();
      state.totalCoresBroken += 1;
      const pLv = state.planetPrestiges[activePlanet.id] || 0;
      const coreMultGain = (skVal('core_bounty') / 100) * Math.pow(1.35, pLv);
      const earnedCores = Math.max(1, Math.round(activePlanet.coreReward * coreMultGain));
      state.cores += earnedCores;
      state.planetPrestiges[activePlanet.id] = pLv + 1;

      let unlockMsg = '';
      if (activePlanet.id >= state.unlockedPlanet && state.unlockedPlanet < PLANETS.length - 1) {
        state.unlockedPlanet = activePlanet.id + 1;
        unlockMsg = ' · 解锁【' + PLANETS[state.unlockedPlanet].shortName + '】!';
      }

      endFlightRun('🌟 击碎【' + activePlanet.shortName + '】星核! CORES +' + fmtNum(earnedCores) + unlockMsg);
    }
  }

  function spawnDebris(x, y, color, count) {
    if (debrisParticles.length > 280) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * 110;
      debrisParticles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color: color,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.25
      });
    }
  }

  function worldToGrid(wx, wy) {
    const gx = Math.floor((wx + halfWorldPx) / cellPx);
    const gy = Math.floor((wy + halfWorldPx) / cellPx);
    if (gx < 0 || gx >= gridN || gy < 0 || gy >= gridN) return -1;
    return gy * gridN + gx;
  }

  function damageRadiusExplosion(cx, cy, radiusPx, dmg) {
    const minGx = Math.max(0, Math.floor((cx - radiusPx + halfWorldPx) / cellPx));
    const maxGx = Math.min(gridN - 1, Math.floor((cx + radiusPx + halfWorldPx) / cellPx));
    const minGy = Math.max(0, Math.floor((cy - radiusPx + halfWorldPx) / cellPx));
    const maxGy = Math.min(gridN - 1, Math.floor((cy + radiusPx + halfWorldPx) / cellPx));
    const rSq = radiusPx * radiusPx;

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const idx = gy * gridN + gx;
        if (gridLayer[idx] < 0) continue;
        const wx = (gx + 0.5) * cellPx - halfWorldPx;
        const wy = (gy + 0.5) * cellPx - halfWorldPx;
        if ((wx - cx) * (wx - cx) + (wy - cy) * (wy - cy) <= rSq) {
          damageCellAtIndex(idx, gx, gy, dmg, 'aoe');
        }
      }
    }
    const curCoreR = getCurrentCoreVisualRadius();
    if (Math.hypot(cx, cy) <= radiusPx + curCoreR) {
      damageCore(dmg * 0.85, cx * 0.3, cy * 0.3);
    }
  }

  function findNearestTargetBlock(fromX, fromY, maxRange) {
    const cGx = Math.floor((fromX + halfWorldPx) / cellPx);
    const cGy = Math.floor((fromY + halfWorldPx) / cellPx);
    const cellSpan = Math.min(18, Math.ceil(maxRange / cellPx));
    let best = null;
    let bestDSq = maxRange * maxRange;

    for (let dy = -cellSpan; dy <= cellSpan; dy++) {
      const gy = cGy + dy;
      if (gy < 0 || gy >= gridN) continue;
      for (let dx = -cellSpan; dx <= cellSpan; dx++) {
        const gx = cGx + dx;
        if (gx < 0 || gx >= gridN) continue;
        const idx = gy * gridN + gx;
        if (gridLayer[idx] < 0) continue;
        const wx = (gx + 0.5) * cellPx - halfWorldPx;
        const wy = (gy + 0.5) * cellPx - halfWorldPx;
        const dSq = (wx - fromX) * (wx - fromX) + (wy - fromY) * (wy - fromY);
        if (dSq < bestDSq) {
          bestDSq = dSq;
          best = { idx, gx, gy, wx, wy };
        }
      }
    }
    const coreDSq = fromX * fromX + fromY * fromY;
    if (coreHp > 0 && coreDSq < bestDSq) {
      return { isCore: true, wx: 0, wy: 0 };
    }
    return best;
  }

  function getCurrentCoreVisualRadius() {
    const ratio = Math.max(0.25, coreHp / Math.max(1, coreMaxHp));
    return coreRadiusPx * (0.35 + 0.65 * ratio);
  }

  /* =========================================================================
   * 8. INPUT HANDLING
   * ========================================================================= */
  const keys = { left: false, right: false, thrust: false, brake: false, mouseBoost: false };
  let mouseScreenX = window.innerWidth * 0.5;
  let mouseScreenY = window.innerHeight * 0.62;

  window.addEventListener('keydown', e => {
    if (TideGame.paused) return;
    if (inFlight && ['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
    if(e.code==='KeyE'&&!e.repeat){firePulse();return;}
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.left = true;
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.right = true;
    else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp' || e.key === ' ') keys.thrust = true;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') keys.brake = true;
    else if (e.key === 'Escape' && inFlight) endFlightRun('已手动返航整备');
    else if ((e.key === 'r' || e.key === 'R') && !inFlight) startFlightRun();
  });

  window.addEventListener('keyup', e => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.left = false;
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.right = false;
    else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp' || e.key === ' ') keys.thrust = false;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') keys.brake = false;
  });

  fCanvas.addEventListener('pointermove', e => {
    mouseScreenX = e.clientX;
    mouseScreenY = e.clientY;
  });
  fCanvas.addEventListener('pointerdown', e => {
    SFX.unlock();
    mouseScreenX = e.clientX;
    mouseScreenY = e.clientY;
    keys.mouseBoost = true;
  });
  window.addEventListener('pointerup', () => {
    keys.mouseBoost = false;
  });

  fCanvas.addEventListener('wheel', e => {
    e.preventDefault();
    camZoom = Math.max(0.55, Math.min(2.2, camZoom * (e.deltaY < 0 ? 1.1 : 0.91)));
  }, { passive: false });

  function bindHoldButton(id, keyName) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.stopPropagation(); SFX.unlock(); keys[keyName] = true; });
    el.addEventListener('pointerup', e => { e.stopPropagation(); keys[keyName] = false; });
    el.addEventListener('pointercancel', () => { keys[keyName] = false; });
    el.addEventListener('pointerleave', () => { keys[keyName] = false; });
  }
  bindHoldButton('touch-left', 'left');
  bindHoldButton('touch-right', 'right');
  bindHoldButton('touch-thrust', 'thrust');
  bindHoldButton('touch-brake', 'brake');

  onClickSafe(document.getElementById('btn-auto-aim'), () => {
    state.autoAim = !state.autoAim;
    const b = document.getElementById('btn-auto-aim');
    b.classList.toggle('active', state.autoAim);
    b.innerHTML = '自动对准<span class="en-sub">核心</span>: ' + (state.autoAim ? '开' : '关');
    saveGame();
  });
  onClickSafe(document.getElementById('btn-cam-in'), () => { camZoom = Math.min(2.2, camZoom * 1.18); });
  onClickSafe(document.getElementById('btn-cam-out'), () => { camZoom = Math.max(0.55, camZoom / 1.18); });
  onClickSafe(document.getElementById('btn-terminate'), () => endFlightRun('飞船已安全返航，采集矿物已入库'));

  /* =========================================================================
   * 9. FLIGHT SIMULATION LOOP & CRT SPACE RENDERER
   * ========================================================================= */
  let lootHudAccum = 0;

  function stepFlight(dt) {
    if (!inFlight || !activePlanet) return;

    const drillScale = skVal('giant_drill');
    const shipRadius = 11 * drillScale;
    updateSeams(dt);
    const primaryDmg = getPrimaryDrillDmg() * (chainTime > 0 ? 1.24 : 1);
    const secMult = getSecondaryWeaponMult();
    const armorReduction = skVal('armor_plate') / 100;
    const passiveReduction = skVal('alu_foil') / 100;

    let netDrain = activePlanet.passiveDrain * (1 - passiveReduction);
    if (isEquipped('eq_solar_sail')) {
      netDrain -= ship.maxFuel * 0.012;
    }
    ship.fuel -= netDrain * dt;

    if (state.autoAim && !keys.mouseBoost) {
      ship.angle = Math.atan2(-ship.y, -ship.x);
    } else {
      const cx = fCanvas.width * 0.5;
      const cy = fCanvas.height * 0.5;
      const dx = mouseScreenX - cx;
      const dy = mouseScreenY - cy;
      if (dx * dx + dy * dy > 16) {
        ship.angle = Math.atan2(dy, dx);
      }
    }
    ship.drillSpin += dt * 24 * skVal('drill_spd');

    const distToCenter = Math.hypot(ship.x, ship.y) || 1;
    const gravDirX = -ship.x / distToCenter;
    const gravDirY = -ship.y / distToCenter;
    const gravMag = activePlanet.gravity * (isEquipped('eq_gravity_lock') ? 1.45 : 1.0);

    ship.vx += gravDirX * gravMag * dt;
    ship.vy += gravDirY * gravMag * dt;

    const tangX = gravDirY;
    const tangY = -gravDirX;
    const thrustPower = 210 * (skVal('thrusters') / 100);

    if (keys.left) {
      ship.vx -= tangX * thrustPower * dt;
      ship.vy -= tangY * thrustPower * dt;
    }
    if (keys.right) {
      ship.vx += tangX * thrustPower * dt;
      ship.vy += tangY * thrustPower * dt;
    }
    if (keys.thrust || keys.mouseBoost) {
      ship.vx += Math.cos(ship.angle) * thrustPower * 1.15 * dt;
      ship.vy += Math.sin(ship.angle) * thrustPower * 1.15 * dt;
    }
    if (keys.brake) {
      ship.vx -= gravDirX * thrustPower * 1.25 * dt;
      ship.vy -= gravDirY * thrustPower * 1.25 * dt;
    }

    ship.vx *= Math.pow(0.55, dt);
    ship.vy *= Math.pow(0.55, dt);
    const spd = Math.hypot(ship.vx, ship.vy);
    if (spd > 340) {
      ship.vx = (ship.vx / spd) * 340;
      ship.vy = (ship.vy / spd) * 340;
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    if (ship.hitCd > 0) ship.hitCd -= dt;
    if (ship.shockCd > 0) ship.shockCd -= dt;
    if (ship.arcCd > 0) ship.arcCd -= dt;

    const tipX = ship.x + Math.cos(ship.angle) * (shipRadius + 6);
    const tipY = ship.y + Math.sin(ship.angle) * (shipRadius + 6);

    const scanR = shipRadius + 5;
    const minGx = Math.max(0, Math.floor((ship.x - scanR + halfWorldPx) / cellPx));
    const maxGx = Math.min(gridN - 1, Math.floor((ship.x + scanR + halfWorldPx) / cellPx));
    const minGy = Math.max(0, Math.floor((ship.y - scanR + halfWorldPx) / cellPx));
    const maxGy = Math.min(gridN - 1, Math.floor((ship.y + scanR + halfWorldPx) / cellPx));

    let collidedBlock = null;
    let maxDrainHit = 0;

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const idx = gy * gridN + gx;
        const lIdx = gridLayer[idx];
        if (lIdx < 0) continue;
        const wx = (gx + 0.5) * cellPx - halfWorldPx;
        const wy = (gy + 0.5) * cellPx - halfWorldPx;

        const dHull = Math.hypot(ship.x - wx, ship.y - wy);
        const dTip = Math.hypot(tipX - wx, tipY - wy);

        if (dTip <= 10 * drillScale || dHull <= shipRadius + cellPx * 0.45) {
          collidedBlock = { idx, gx, gy, wx, wy, lIdx };
          const cDrain = activePlanet.layers[lIdx].contactDrain;
          if (cDrain > maxDrainHit) maxDrainHit = cDrain;

          if (dHull < shipRadius + cellPx * 0.35 && dHull > 0.01) {
            const nx = (ship.x - wx) / dHull;
            const ny = (ship.y - wy) / dHull;
            const overlap = (shipRadius + cellPx * 0.35) - dHull;
            ship.x += nx * overlap * 0.65;
            ship.y += ny * overlap * 0.65;
          }
        }
      }
    }

    const hitInterval = (chainTime > 0 ? 0.095 : 0.11) / skVal('drill_spd');
    if (collidedBlock && ship.hitCd <= 0) {
      ship.hitCd = hitInterval;

      const cutR = 11 * drillScale;
      const cMinGx = Math.max(0, Math.floor((tipX - cutR + halfWorldPx) / cellPx));
      const cMaxGx = Math.min(gridN - 1, Math.floor((tipX + cutR + halfWorldPx) / cellPx));
      const cMinGy = Math.max(0, Math.floor((tipY - cutR + halfWorldPx) / cellPx));
      const cMaxGy = Math.min(gridN - 1, Math.floor((tipY + cutR + halfWorldPx) / cellPx));
      let hitCount = 0;
      for (let gy = cMinGy; gy <= cMaxGy; gy++) {
        for (let gx = cMinGx; gx <= cMaxGx; gx++) {
          const idx = gy * gridN + gx;
          if (gridLayer[idx] < 0) continue;
          const wx = (gx + 0.5) * cellPx - halfWorldPx;
          const wy = (gy + 0.5) * cellPx - halfWorldPx;
          if (Math.hypot(wx - tipX, wy - tipY) <= cutR + cellPx * 0.45) {
            damageCellAtIndex(idx, gx, gy, primaryDmg, hitCount === 0 ? 'drill' : 'aoe');
            hitCount++;
          }
        }
      }
      if (hitCount === 0) {
        damageCellAtIndex(collidedBlock.idx, collidedBlock.gx, collidedBlock.gy, primaryDmg * 0.45, 'drill');
      }

      const fuelLoss = maxDrainHit * (1 - armorReduction);
      ship.fuel -= fuelLoss;

      const recoilScale = (keys.thrust || keys.mouseBoost ? 0.38 : 0.85) / Math.sqrt(skVal('drill_spd'));
      const rnx = (ship.x - collidedBlock.wx) / (Math.hypot(ship.x - collidedBlock.wx, ship.y - collidedBlock.wy) || 1);
      const rny = (ship.y - collidedBlock.wy) / (Math.hypot(ship.x - collidedBlock.wx, ship.y - collidedBlock.wy) || 1);
      ship.vx = rnx * 88 * recoilScale;
      ship.vy = rny * 88 * recoilScale;

      const swR = skVal('shockwave');
      if (swR > 0 && ship.shockCd <= 0) {
        ship.shockCd = 0.85;
        shockwaves.push({ x: tipX, y: tipY, r: 6, maxR: swR, life: 0, dur: 0.28 });
        damageRadiusExplosion(tipX, tipY, swR, primaryDmg * 0.75 * secMult);
      }

      const arcTargets = skVal('chain_arc');
      if (arcTargets > 0 && ship.arcCd <= 0) {
        ship.arcCd = 0.65;
        fireChainLightning(tipX, tipY, arcTargets, primaryDmg * 0.9 * secMult);
      }
    }

    // Core collision
    const curCoreR = getCurrentCoreVisualRadius();
    const dCore = Math.hypot(ship.x, ship.y);
    if (coreHp > 0 && dCore <= curCoreR + shipRadius) {
      const cnx = ship.x / (dCore || 1);
      const cny = ship.y / (dCore || 1);
      ship.x = cnx * (curCoreR + shipRadius + 1);
      ship.y = cny * (curCoreR + shipRadius + 1);
      ship.vx = cnx * 135;
      ship.vy = cny * 135;

      if (ship.hitCd <= 0) {
        ship.hitCd = hitInterval;
        damageCore(primaryDmg, cnx * curCoreR, cny * curCoreR);
        ship.fuel -= activePlanet.coreDrain * (1 - armorReduction);
        SFX.boom();
      }
    }

    // Orbiting Saws
    const sawCount = skVal('saw_ring');
    if (sawCount > 0) {
      const sawDmgPct = skVal('saw_dmg') / 100;
      sawAngle += dt * (2.8 + skLv('saw_dmg') * 0.08);
      const orbitR = 46 * drillScale;
      const sawTickDmg = primaryDmg * sawDmgPct * secMult * dt * 11;

      for (let i = 0; i < sawCount; i++) {
        const a = sawAngle + (Math.PI * 2 * i) / sawCount;
        const sx = ship.x + Math.cos(a) * orbitR;
        const sy = ship.y + Math.sin(a) * orbitR;

        const sgx = Math.floor((sx + halfWorldPx) / cellPx);
        const sgy = Math.floor((sy + halfWorldPx) / cellPx);
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const gx = sgx + ox;
            const gy = sgy + oy;
            if (gx < 0 || gx >= gridN || gy < 0 || gy >= gridN) continue;
            const idx = gy * gridN + gx;
            if (gridLayer[idx] >= 0) {
              damageCellAtIndex(idx, gx, gy, sawTickDmg, 'saw');
            }
          }
        }
        if (coreHp > 0 && Math.hypot(sx, sy) <= curCoreR + 12) {
          damageCore(sawTickDmg, sx * 0.4, sy * 0.4);
        }
      }
    }

    // Drones
    const prismMult = isEquipped('eq_prism_lens') ? 2.0 : 1.0;
    for (let i = 0; i < drones.length; i++) {
      const dr = drones[i];
      dr.ang += dt * 0.95;
      const tx = ship.x + Math.cos(dr.ang) * 76;
      const ty = ship.y + Math.sin(dr.ang) * 76;
      dr.x += (tx - dr.x) * Math.min(1, dt * 6);
      dr.y += (ty - dr.y) * Math.min(1, dt * 6);

      if (dr.beamTimer > 0) dr.beamTimer -= dt;
      dr.fireCd -= dt;
      if (dr.fireCd <= 0) {
        dr.fireCd = 0.32;
        const tgt = findNearestTargetBlock(dr.x, dr.y, 175);
        if (tgt) {
          dr.beamX = tgt.wx;
          dr.beamY = tgt.wy;
          dr.beamTimer = 0.16;
          const dDmg = primaryDmg * 0.85 * secMult * prismMult;
          if (tgt.isCore) damageCore(dDmg, 0, 0);
          else damageCellAtIndex(tgt.idx, tgt.gx, tgt.gy, dDmg, 'drone');
        }
      }
    }

    // Orbital Red Lasers
    const laserCount = skVal('orbital_laser');
    if (laserCount > 0) {
      laserCooldown -= dt;
      if (laserCooldown <= 0) {
        laserCooldown = Math.max(0.18, 0.95 / Math.sqrt(laserCount));
        const rayAng = ship.angle + Math.PI + (Math.random() - 0.5) * 1.45;
        const startR = halfWorldPx + 280;
        const sx = Math.cos(rayAng) * startR;
        const sy = Math.sin(rayAng) * startR;
        let hitX = 0, hitY = 0, hitCell = null;

        for (let r = halfWorldPx + 8; r >= 0; r -= cellPx * 0.65) {
          const px = Math.cos(rayAng) * r;
          const py = Math.sin(rayAng) * r;
          const idx = worldToGrid(px, py);
          if (idx >= 0 && gridLayer[idx] >= 0) {
            const gy = Math.floor(idx / gridN);
            const gx = idx % gridN;
            hitX = px;
            hitY = py;
            hitCell = { idx, gx, gy };
            break;
          }
          if (r <= curCoreR) {
            hitX = px;
            hitY = py;
            break;
          }
        }

        const blastR = isEquipped('eq_prism_lens') ? 26 : 19;
        const lDmg = primaryDmg * (1.5 + laserCount * 0.25) * secMult * prismMult;
        if (hitCell) damageRadiusExplosion(hitX, hitY, blastR, lDmg);
        else if (coreHp > 0) damageCore(lDmg * 1.2, hitX, hitY);
        orbitalLasers.push({ x1: sx, y1: sy, x2: hitX, y2: hitY, life: 0, dur: 0.22 });
        SFX.laser();
      }
    }

    // Missiles
    const misLv = skVal('missiles');
    if (misLv > 0) {
      ship.missileCd -= dt;
      if (ship.missileCd <= 0) {
        ship.missileCd = Math.max(0.45, 1.5 - misLv * 0.04);
        const tgt = findNearestTargetBlock(ship.x, ship.y, 260);
        if (tgt) {
          missiles.push({
            x: ship.x,
            y: ship.y,
            tx: tgt.wx,
            ty: tgt.wy,
            vx: Math.cos(ship.angle - 0.5) * 140,
            vy: Math.sin(ship.angle - 0.5) * 140,
            life: 0
          });
        }
      }
    }

    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.life += dt;
      const dx = m.tx - m.x;
      const dy = m.ty - m.y;
      const d = Math.hypot(dx, dy) || 1;
      m.vx += (dx / d) * 620 * dt;
      m.vy += (dy / d) * 620 * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      const gIdx = worldToGrid(m.x, m.y);
      if (d < 14 || (gIdx >= 0 && gridLayer[gIdx] >= 0) || Math.hypot(m.x, m.y) <= curCoreR + 6 || m.life > 2.2) {
        const mDmg = primaryDmg * (1.2 + misLv * 0.35) * secMult;
        damageRadiusExplosion(m.x, m.y, 24 + Math.min(18, misLv), mDmg);
        shockwaves.push({ x: m.x, y: m.y, r: 4, maxR: 28, life: 0, dur: 0.22 });
        SFX.boom();
        missiles.splice(i, 1);
      }
    }

    for (let i = orbitalLasers.length - 1; i >= 0; i--) {
      orbitalLasers[i].life += dt;
      if (orbitalLasers[i].life >= orbitalLasers[i].dur) orbitalLasers.splice(i, 1);
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life += dt;
      sw.r = (sw.life / sw.dur) * sw.maxR;
      if (sw.life >= sw.dur) shockwaves.splice(i, 1);
    }
    for (let i = lightningArcs.length - 1; i >= 0; i--) {
      lightningArcs[i].life += dt;
      if (lightningArcs[i].life >= 0.18) lightningArcs.splice(i, 1);
    }
    for (let i = oreParticles.length - 1; i >= 0; i--) {
      const op = oreParticles[i];
      op.t += dt;
      if (op.t >= op.dur) oreParticles.splice(i, 1);
    }
    for (let i = debrisParticles.length - 1; i >= 0; i--) {
      const dp = debrisParticles[i];
      dp.life += dt;
      dp.x += dp.vx * dt;
      dp.y += dp.vy * dt;
      if (dp.life >= dp.maxLife) debrisParticles.splice(i, 1);
    }

    if (ship.fuel <= 0) {
      ship.fuel = 0;
      endFlightRun('⛽ 燃料耗尽自动返航！可先在【资源】页卖矿换钱，再升级燃料舱与钻头');
      return;
    }

    const fuelPct = Math.max(0, Math.min(100, (ship.fuel / ship.maxFuel) * 100));
    document.getElementById('fuel-bar-fill').style.width = fuelPct.toFixed(1) + '%';
    document.getElementById('fuel-bar-txt').textContent = fmtNum(Math.ceil(ship.fuel)) + ' / ' + fmtNum(ship.maxFuel);
    document.getElementById('txt-armor-tag').textContent = '护甲 -' + Math.round(armorReduction * 100) + '%';

    const corePct = Math.max(0, Math.min(100, (coreHp / coreMaxHp) * 100));
    document.getElementById('core-bar-fill').style.width = corePct.toFixed(1) + '%';
    document.getElementById('core-bar-txt').textContent = fmtNum(Math.ceil(coreHp)) + ' / ' + fmtNum(coreMaxHp);
    const minedPct = Math.min(100, ((totalBlocksInit - blocksRemaining) / Math.max(1, totalBlocksInit)) * 100);
    document.getElementById('txt-blocks-pct').textContent = '掘进 ' + minedPct.toFixed(1) + '%';

    lootHudAccum += dt;
    if (lootHudAccum >= 0.2) {
      lootHudAccum = 0;
      updateFlightLootHUD();
    }
  }

  function fireChainLightning(startX, startY, bounces, dmg) {
    let curX = startX;
    let curY = startY;
    const pts = [{ x: curX, y: curY }];
    for (let b = 0; b < bounces; b++) {
      const tgt = findNearestTargetBlock(curX + (Math.random() - 0.5) * 32, curY + (Math.random() - 0.5) * 32, 95);
      if (!tgt) break;
      pts.push({ x: tgt.wx, y: tgt.wy });
      if (tgt.isCore) damageCore(dmg, 0, 0);
      else damageCellAtIndex(tgt.idx, tgt.gx, tgt.gy, dmg, 'arc');
      curX = tgt.wx;
      curY = tgt.wy;
    }
    if (pts.length > 1) {
      lightningArcs.push({ pts: pts, life: 0 });
    }
  }

  function updateFlightLootHUD() {
    if (!activePlanet) return;
    const box = document.getElementById('flight-loot-list');
    let html = '';
    const seen = new Set();
    activePlanet.layers.forEach(l => {
      if (seen.has(l.res)) return;
      seen.add(l.res);
      const r = RES_MAP[l.res];
      const got = runLoot[l.res] || 0;
      const stock = state.inv[l.res] || 0;
      html += '<div class="loot-row px-shadow"><span><span class="ore-dot" style="background:' + r.color + ';"></span>' + r.name +
              '</span><span>+' + fmtNum(got) + ' <span style="color:#8ea3c7;">(' + fmtNum(stock) + ')</span></span></div>';
    });
    box.innerHTML = html;
    const status = document.getElementById('strata-status');
    if (status) {
      const radial = Math.max(0, 1 - maxDepth);
      let band = activePlanet.layers.length - 1;
      for (let i = 0; i < activePlanet.layers.length - 1; i++) {
        if (radial > activePlanet.layers[i + 1].maxR) { band = i; break; }
      }
      const layer = activePlanet.layers[band];
      const next = activePlanet.layers[band + 1];
      const res = RES_MAP[layer.res];
      const nextText = next ? ' · 下一层 ' + RES_MAP[next.res].name + ' @ ' + Math.round(next.maxR * 100) + '%' : ' · 星核区';
      status.innerHTML = '<b>矿层 ' + (band + 1) + '/5</b>　' + res.name + '　<span>$' + fmtNum(getUnitSellPrice(res.id)) + '/块</span>' + nextText;
    }
  }

  function renderFlight(nowSec) {
    if (!inFlight || !activePlanet) return;
    const W = fCanvas.width;
    const H = fCanvas.height;

    fCtx.fillStyle = '#060911';
    fCtx.fillRect(0, 0, W, H);

    fCtx.save();
    fCtx.translate(W * 0.5, H * 0.5);
    fCtx.scale(camZoom, camZoom);
    fCtx.translate(-ship.x, -ship.y);

    fCtx.fillStyle = '#dce8ff';
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      fCtx.globalAlpha = st.a;
      fCtx.fillRect(st.x, st.y, st.s, st.s);
    }
    fCtx.globalAlpha = 1.0;

    const atmoGrad = fCtx.createRadialGradient(0, 0, halfWorldPx * 0.2, 0, 0, halfWorldPx * 1.45);
    atmoGrad.addColorStop(0, activePlanet.skyGlow);
    atmoGrad.addColorStop(1, 'rgba(6, 9, 17, 0)');
    fCtx.fillStyle = atmoGrad;
    fCtx.beginPath();
    fCtx.arc(0, 0, halfWorldPx * 1.45, 0, Math.PI * 2);
    fCtx.fill();

    fCtx.drawImage(planetOffscreen, -halfWorldPx, -halfWorldPx);
    drawSeams();

    if (coreHp > 0) {
      const cR = getCurrentCoreVisualRadius();
      const pulse = 1 + Math.sin(nowSec * 8) * 0.06;
      fCtx.fillStyle = 'rgba(145, 235, 255, 0.28)';
      fCtx.beginPath();
      fCtx.arc(0, 0, cR * 1.38 * pulse, 0, Math.PI * 2);
      fCtx.fill();

      fCtx.fillStyle = '#ffffff';
      fCtx.beginPath();
      fCtx.arc(0, 0, cR, 0, Math.PI * 2);
      fCtx.fill();

      fCtx.strokeStyle = '#6be8ff';
      fCtx.lineWidth = 2.5;
      fCtx.stroke();
    }

    for (let i = 0; i < oreParticles.length; i++) {
      const op = oreParticles[i];
      const p = op.t / op.dur;
      const px = op.x + (ship.x - op.x) * (p * p);
      const py = op.y + (ship.y - op.y) * (p * p);
      fCtx.fillStyle = op.color;
      fCtx.fillRect(px - 2.5, py - 2.5, 5, 5);
    }

    for (let i = 0; i < debrisParticles.length; i++) {
      const dp = debrisParticles[i];
      fCtx.globalAlpha = 1 - dp.life / dp.maxLife;
      fCtx.fillStyle = dp.color;
      fCtx.fillRect(dp.x - 2, dp.y - 2, 4, 4);
    }
    fCtx.globalAlpha = 1.0;

    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      fCtx.strokeStyle = 'rgba(145, 242, 255, ' + (1 - sw.life / sw.dur).toFixed(2) + ')';
      fCtx.lineWidth = 3;
      fCtx.beginPath();
      fCtx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      fCtx.stroke();
    }

    fCtx.strokeStyle = '#80f5ff';
    fCtx.lineWidth = 2;
    for (let i = 0; i < lightningArcs.length; i++) {
      const la = lightningArcs[i];
      fCtx.beginPath();
      la.pts.forEach((pt, idx) => {
        if (idx === 0) fCtx.moveTo(pt.x, pt.y);
        else fCtx.lineTo(pt.x + (Math.random() - 0.5) * 6, pt.y + (Math.random() - 0.5) * 6);
      });
      fCtx.stroke();
    }

    for (let i = 0; i < orbitalLasers.length; i++) {
      const ol = orbitalLasers[i];
      const a = 1 - ol.life / ol.dur;
      fCtx.strokeStyle = 'rgba(255, 42, 42, ' + a.toFixed(2) + ')';
      fCtx.lineWidth = 4;
      fCtx.beginPath();
      fCtx.moveTo(ol.x1, ol.y1);
      fCtx.lineTo(ol.x2, ol.y2);
      fCtx.stroke();

      fCtx.fillStyle = 'rgba(255, 240, 150, ' + a.toFixed(2) + ')';
      fCtx.beginPath();
      fCtx.arc(ol.x2, ol.y2, 10 * a, 0, Math.PI * 2);
      fCtx.fill();
    }

    fCtx.fillStyle = '#ffcc33';
    for (let i = 0; i < missiles.length; i++) {
      const m = missiles[i];
      fCtx.fillRect(m.x - 3, m.y - 3, 6, 6);
    }

    const sawCount = skVal('saw_ring');
    const drillScale = skVal('giant_drill');
    if (sawCount > 0) {
      const orbitR = 46 * drillScale;
      for (let i = 0; i < sawCount; i++) {
        const a = sawAngle + (Math.PI * 2 * i) / sawCount;
        const sx = ship.x + Math.cos(a) * orbitR;
        const sy = ship.y + Math.sin(a) * orbitR;
        fCtx.save();
        fCtx.translate(sx, sy);
        fCtx.rotate(nowSec * 9);
        fCtx.strokeStyle = '#ffffff';
        fCtx.lineWidth = 2.2;
        fCtx.strokeRect(-7, -7, 14, 14);
        fCtx.rotate(Math.PI / 4);
        fCtx.strokeRect(-6, -6, 12, 12);
        fCtx.restore();
      }
    }

    for (let i = 0; i < drones.length; i++) {
      const dr = drones[i];
      if (dr.beamTimer > 0 && dr.beamX !== null) {
        fCtx.strokeStyle = '#47ff59';
        fCtx.lineWidth = 1.8;
        fCtx.beginPath();
        fCtx.moveTo(dr.x, dr.y);
        fCtx.lineTo(dr.beamX, dr.beamY);
        fCtx.stroke();
      }
      fCtx.save();
      fCtx.translate(dr.x, dr.y);
      fCtx.strokeStyle = '#ffffff';
      fCtx.lineWidth = 2;
      fCtx.beginPath();
      fCtx.moveTo(0, -6);
      fCtx.lineTo(5, 5);
      fCtx.lineTo(0, 2);
      fCtx.lineTo(-5, 5);
      fCtx.closePath();
      fCtx.stroke();
      fCtx.restore();
    }

    fCtx.save();
    fCtx.translate(ship.x, ship.y);
    fCtx.rotate(ship.angle);
    fCtx.scale(drillScale, drillScale);

    if (keys.thrust || keys.mouseBoost || keys.left || keys.right) {
      fCtx.fillStyle = '#ff8829';
      fCtx.beginPath();
      fCtx.moveTo(-11, -4);
      fCtx.lineTo(-19 - Math.random() * 7, 0);
      fCtx.lineTo(-11, 4);
      fCtx.closePath();
      fCtx.fill();
    }

    fCtx.fillStyle = '#1b2b4a';
    fCtx.strokeStyle = '#ffffff';
    fCtx.lineWidth = 2;
    fCtx.beginPath();
    fCtx.moveTo(4, -9);
    fCtx.lineTo(-11, -8);
    fCtx.lineTo(-11, 8);
    fCtx.lineTo(4, 9);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    fCtx.fillStyle = '#ffd43b';
    fCtx.beginPath();
    fCtx.moveTo(4, -7);
    fCtx.lineTo(18, 0);
    fCtx.lineTo(4, 7);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    const threadOff = (ship.drillSpin % 6);
    fCtx.strokeStyle = '#111827';
    fCtx.lineWidth = 1.6;
    fCtx.beginPath();
    fCtx.moveTo(6 + threadOff * 0.8, -5);
    fCtx.lineTo(9 + threadOff * 0.8, 5);
    fCtx.stroke();

    fCtx.restore();
    fCtx.restore();
  }

  /* =========================================================================
   * 10. HUB UI: AUTO-CENTERED SKILL TREE, INSPECTOR, RESOURCES & PANES
   * ========================================================================= */
  let selectedSkillId = 'fuel_cap';
  let skZoom = window.innerWidth < 600 ? 0.86 : 1.0;
  let skPanX = 0;
  let skPanY = 0;
  let userPannedGraph = false;

  function applySkillGraphTransform() {
    const w = document.getElementById('skill-graph-world');
    w.style.transform = 'translate(' + skPanX.toFixed(1) + 'px, ' + skPanY.toFixed(1) + 'px) scale(' + skZoom.toFixed(2) + ')';
  }

  function centerSkillGraph(forceReset) {
    if (userPannedGraph && !forceReset) return;
    const vp = document.getElementById('skill-graph-viewport');
    if (!vp || vp.clientWidth < 20 || vp.clientHeight < 20) return;
    const focusNode = SKILL_MAP[selectedSkillId] || SKILLS[0];
    if (forceReset) {
      skZoom = window.innerWidth < 600 ? 0.88 : 1.0;
      userPannedGraph = false;
    }
    skPanX = vp.clientWidth * 0.5 - focusNode.x * skZoom;
    // Leave room at bottom for the 40px launch dock so centered node sits clearly in upper-middle open area
    skPanY = Math.max(20, (vp.clientHeight - 48) * 0.48) - focusNode.y * skZoom;
    applySkillGraphTransform();
  }

  window.addEventListener('resize', () => {
    resizeFlightCanvas();
    if (!inFlight) centerSkillGraph(false);
  });

  function isSkillVisible(node) {
    if (!node.parent) return true;
    return skLv(node.parent) > 0;
  }
  function inPreview(node){
    return !isSkillVisible(node)&&isSkillVisible(SKILL_MAP[node.parent]);
  }

  function canAffordCost(costObj) {
    if (costObj.cash !== undefined) return state.cash >= costObj.cash;
    if (costObj.cores !== undefined) return state.cores >= costObj.cores;
    if (costObj.res !== undefined) return (state.inv[costObj.res] || 0) >= costObj.amt;
    return false;
  }

  function payCost(costObj) {
    if (costObj.cash !== undefined) state.cash -= costObj.cash;
    else if (costObj.cores !== undefined) state.cores -= costObj.cores;
    else if (costObj.res !== undefined) state.inv[costObj.res] -= costObj.amt;
  }

  function formatCostHTML(costObj) {
    if (costObj.cash !== undefined) {
      const ok = state.cash >= costObj.cash;
      return '<span style="color:' + (ok ? '#68f05b' : '#ff7878') + '; font-weight:800;">💵 $' + fmtNum(state.cash) + ' / $' + fmtNum(costObj.cash) + '</span>';
    }
    if (costObj.cores !== undefined) {
      const ok = state.cores >= costObj.cores;
      return '<span style="color:' + (ok ? '#68f05b' : '#ff7878') + '; font-weight:800;">🌟 星核: ' + fmtNum(state.cores) + ' / ' + fmtNum(costObj.cores) + '</span>';
    }
    if (costObj.res !== undefined) {
      const r = RES_MAP[costObj.res];
      const have = state.inv[costObj.res] || 0;
      const ok = have >= costObj.amt;
      return '<span style="color:' + (ok ? '#68f05b' : '#ff7878') + '; font-weight:800;"><span class="ore-dot" style="background:' + r.color + ';"></span>' +
             r.name + ': ' + fmtNum(have) + ' / ' + fmtNum(costObj.amt) + '</span>';
    }
    return '';
  }

  function renderSkillGraph() {
    const world = document.getElementById('skill-graph-world');
    world.innerHTML = '';

    SKILLS.forEach(node => {
      if (!node.parent || !(isSkillVisible(node)||inPreview(node))) return;
      const p = SKILL_MAP[node.parent];
      const dx = node.x - p.x;
      const dy = node.y - p.y;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx) * (180 / Math.PI);
      const edge = document.createElement('div');
      edge.className = 'sk-edge' + (skLv(node.id) > 0 ? ' lit' : '');
      edge.style.left = p.x + 'px';
      edge.style.top = p.y + 'px';
      edge.style.width = len + 'px';
      edge.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)';
      world.appendChild(edge);
    });

    let anyAffordable = false;
    SKILLS.forEach(node => {
      const preview=inPreview(node);
      if (!isSkillVisible(node)&&!preview) return;
      const lv = skLv(node.id);
      const maxed = lv >= node.max;
      const aff = !preview && !maxed && canAffordCost(node.costFn(lv));
      if (aff) anyAffordable = true;

      const el = document.createElement('button');
      el.type='button';
      el.title=node.name+(preview?' · 先解锁'+SKILL_MAP[node.parent].name:'');
      el.setAttribute('aria-label',el.title);
      el.className = 'sk-node' +
        (preview?' preview':'')+
        (maxed ? ' maxed' : (lv > 0 ? ' owned' : '')) +
        (aff ? ' affordable' : '') +
        (selectedSkillId === node.id ? ' selected' : '');
      el.style.left = node.x + 'px';
      el.style.top = node.y + 'px';
      el.innerHTML = '<div class="sk-node-ico">' + node.ico + '</div><div class="sk-node-lv">' + lv + '/' + node.max + '</div>';
      if(preview)el.lastElementChild.textContent='待解锁';

      el.addEventListener('click', e => {
        e.stopPropagation();
        SFX.unlock();
        if(preview){
          const parent=SKILL_MAP[node.parent];
          selectedSkillId=parent.id;
          toast('先升级「'+parent.name+'」即可解锁「'+node.name+'」');
          renderSkillGraph();renderSkillInspector();return;
        }
        selectedSkillId = node.id;
        renderSkillGraph();
        renderSkillInspector();
      });
      world.appendChild(el);
    });

    document.getElementById('dot-skills').classList.toggle('show', anyAffordable);
    applySkillGraphTransform();
  }

  function renderSkillInspector() {
    const node = SKILL_MAP[selectedSkillId] || SKILLS[0];
    renderTrip(node);
    const lv = skLv(node.id);
    const maxed = lv >= node.max;

    document.getElementById('insp-title').textContent = node.name;
    document.getElementById('insp-quote').textContent = '“' + node.quote + '”';
    document.getElementById('insp-icon-box').textContent = node.ico;
    document.getElementById('insp-level-txt').textContent = lv + ' / ' + node.max;

    const costBox = document.getElementById('insp-cost-box');
    const effTxt = document.getElementById('insp-effect-txt');
    const buyBtn = document.getElementById('btn-buy-skill');
    const maxBtn = document.getElementById('btn-buymax-skill');

    if (maxed) {
      costBox.innerHTML = '<span style="color:#ffd43b; font-weight:800;">★ 该项天赋已达满级 ★</span>';
      effTxt.textContent = node.label + ': ' + formatSkillValue(node, node.valFn(lv));
      buyBtn.classList.add('disabled');
      buyBtn.textContent = '已满级 (MAX)';
      maxBtn.classList.add('disabled');
    } else {
      const cObj = node.costFn(lv);
      const aff = canAffordCost(cObj);
      costBox.innerHTML = formatCostHTML(cObj);
      effTxt.textContent = node.label + ': ' + formatSkillValue(node, node.valFn(lv)) + ' ➜ ' + formatSkillValue(node, node.valFn(lv + 1));
      buyBtn.classList.toggle('disabled', !aff);
      buyBtn.textContent = '购买 (BUY)';
      maxBtn.classList.toggle('disabled', !aff);
    }
  }

  function buySelectedSkill(buyMax) {
    const node = SKILL_MAP[selectedSkillId];
    if (!node||!isSkillVisible(node)) return;
    let bought = 0;
    while (skLv(node.id) < node.max) {
      const cObj = node.costFn(skLv(node.id));
      if (!canAffordCost(cObj)) break;
      payCost(cObj);
      state.skills[node.id] = skLv(node.id) + 1;
      bought++;
      if (!buyMax) break;
    }
    if (bought > 0) {
      SFX.buy();
      saveGame();
      refreshAllHubUI();
    } else {
      toast('资源或资金不足，可前往【资源】页出售矿石换取资金!');
    }
  }

  onClickSafe(document.getElementById('btn-buy-skill'), () => buySelectedSkill(false));
  onClickSafe(document.getElementById('btn-buymax-skill'), () => buySelectedSkill(true));

  (function initSkillGraphPan() {
    const vp = document.getElementById('skill-graph-viewport');
    let drag = false, sx = 0, sy = 0, ox = 0, oy = 0;

    vp.addEventListener('pointerdown', e => {
      if (e.target.closest('.sk-node') || e.target.closest('#hub-launch-dock') || e.target.closest('#graph-zoom-dock')) return;
      drag = true;
      sx = e.clientX;
      sy = e.clientY;
      ox = skPanX;
      oy = skPanY;
    });
    window.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.hypot(dx, dy) > 4) userPannedGraph = true;
      skPanX = Math.max(-1100, Math.min(350, ox + dx));
      skPanY = Math.max(-850, Math.min(320, oy + dy));
      applySkillGraphTransform();
    });
    window.addEventListener('pointerup', () => { drag = false; });

    vp.addEventListener('wheel', e => {
      e.preventDefault();
      const prevZ = skZoom;
      skZoom = Math.max(0.55, Math.min(1.45, skZoom * (e.deltaY < 0 ? 1.1 : 0.91)));
      const cx = vp.clientWidth * 0.5;
      const cy = vp.clientHeight * 0.45;
      skPanX = cx - ((cx - skPanX) / prevZ) * skZoom;
      skPanY = cy - ((cy - skPanY) / prevZ) * skZoom;
      applySkillGraphTransform();
    }, { passive: false });

    onClickSafe(document.getElementById('btn-sk-zin'), () => {
      const prevZ = skZoom;
      skZoom = Math.min(1.45, skZoom + 0.14);
      const cx = vp.clientWidth * 0.5;
      const cy = vp.clientHeight * 0.45;
      skPanX = cx - ((cx - skPanX) / prevZ) * skZoom;
      skPanY = cy - ((cy - skPanY) / prevZ) * skZoom;
      applySkillGraphTransform();
    });
    onClickSafe(document.getElementById('btn-sk-zout'), () => {
      const prevZ = skZoom;
      skZoom = Math.max(0.55, skZoom - 0.14);
      const cx = vp.clientWidth * 0.5;
      const cy = vp.clientHeight * 0.45;
      skPanX = cx - ((cx - skPanX) / prevZ) * skZoom;
      skPanY = cy - ((cy - skPanY) / prevZ) * skZoom;
      applySkillGraphTransform();
    });
    onClickSafe(document.getElementById('btn-sk-center'), () => {
      centerSkillGraph(true);
    });
  })();

  function getUnitSellPrice(resId) {
    const r = RES_MAP[resId];
    const mast = getMasteryInfo(resId);
    const planetIndex = Math.max(0, Math.min(PLANETS.length - 1, Number(state.selectedPlanet) || 0));
    const openingThrottle = [0.62, 0.68, 0.74, 0.80, 0.84, 0.88, 0.92, 0.95][planetIndex] || 0.9;
    let p = r.price * openingThrottle * (skVal('trade_val') / 100) * mast.priceMult;
    if (hasMilestone('m_planet4')) p *= 1.35;
    return p;
  }

  function sellMineral(resId, fraction) {
    const stock = state.inv[resId] || 0;
    const amt = fraction >= 1 ? stock : Math.floor(stock * fraction);
    if (amt <= 0) return 0;
    const gain = Math.max(1, Math.round(amt * getUnitSellPrice(resId)));
    state.inv[resId] -= amt;
    state.cash += gain;
    return gain;
  }

  function renderResourcesPane() {
    const grid = document.getElementById('resources-grid');
    grid.innerHTML = '';
    let hasStock = false;

    const planet = PLANETS[state.selectedPlanet] || PLANETS[0];
    const layers = makePlanetLayers(planet);
    const current = layers[layers.length - 1];
    const currentName = RES_MAP[current.res].name;
    const currentPrice = getUnitSellPrice(current.res);
    const tradeLv = skLv('trade_val');
    const tradeNext = SKILL_MAP.trade_val.valFn(Math.min(SKILL_MAP.trade_val.max, tradeLv + 1));
    const tradeNow = SKILL_MAP.trade_val.valFn(tradeLv);
    const guide = document.createElement('div');
    guide.className = 'mineral-guide data-card';
    guide.innerHTML = '<b>矿物升级路线</b><span>当前星球最深层：' + currentName + '　$' + fmtNum(currentPrice) + '/块</span>' +
      '<span>贸易议价 Lv.' + tradeLv + ' → ' + Math.min(SKILL_MAP.trade_val.max, tradeLv + 1) + '　售价 ' + tradeNow + '% → ' + tradeNext + '%</span>' +
      '<button class="sm-btn gold" type="button">去天赋树升级矿物售价 ›</button>';
    guide.querySelector('button').onclick = () => {
      selectedSkillId = 'trade_val';
      document.querySelector('[data-pane="skills"]').click();
      renderSkillGraph();
      renderSkillInspector();
    };
    grid.appendChild(guide);

    RESOURCES.forEach(r => {
      const total = state.totalMinedByRes[r.id] || 0;
      const stock = state.inv[r.id] || 0;
      if (stock > 0) hasStock = true;
      const discovered = total > 0 || stock > 0 || r.id === 'rock' || r.id === 'iron' || r.id === 'silicon';
      if (!discovered) return;

      const mast = getMasteryInfo(r.id);
      const unitP = getUnitSellPrice(r.id);
      const card = document.createElement('div');
      card.className = 'data-card';
      card.innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
          '<div class="px-shadow" style="font-size:15px;"><span class="ore-dot" style="background:' + r.color + ';"></span>' + r.name + '</div>' +
          '<div class="px-shadow" style="color:#58e84c; font-size:12.5px;">专精 Lv.' + mast.lv + '</div>' +
        '</div>' +
        '<div style="font-size:12.5px; color:#dce8ff;">当前库存: <b>' + fmtNum(stock) + '</b>  |  单价: <span style="color:#ffd43b;">$' + fmtNum(unitP) + '</span></div>' +
        '<div class="mastery-bar-bg"><div class="mastery-bar-fill" style="width:' + (mast.prog * 100).toFixed(1) + '%;"></div></div>' +
        '<div style="font-size:11px; color:#8ea3c7;">累计开采 ' + fmtNum(total) + ' / ' + fmtNum(mast.nextGoal) +
          ' (掉落 +' + Math.round((mast.dropMult - 1) * 100) + '%, 售价 +' + Math.round((mast.priceMult - 1) * 100) + '%)</div>' +
        '<div style="display:flex; gap:6px; margin-top:2px;">' +
          '<button class="sm-btn ' + (stock > 0 ? 'gold' : 'grey') + '" data-sell50="' + r.id + '">卖 50%</button>' +
          '<button class="sm-btn ' + (stock > 0 ? 'green' : 'grey') + '" style="flex:1;" data-sell100="' + r.id + '">全部出售 (+$' + fmtNum(Math.round(stock * unitP)) + ')</button>' +
        '</div>';

      onClickSafe(card.querySelector('[data-sell50]'), () => {
        const g = sellMineral(r.id, 0.5);
        if (g > 0) { SFX.buy(); saveGame(); refreshAllHubUI(); toast('出售 50% ' + r.name + ' 获得 $' + fmtNum(g)); }
      });
      onClickSafe(card.querySelector('[data-sell100]'), () => {
        const g = sellMineral(r.id, 1.0);
        if (g > 0) { SFX.buy(); saveGame(); refreshAllHubUI(); toast('出售 ' + r.name + ' 获得 $' + fmtNum(g)); }
      });
      grid.appendChild(card);
    });

    document.getElementById('dot-res').classList.toggle('show', hasStock && state.cash < 15);
  }

  onClickSafe(document.getElementById('btn-sell-half'), () => {
    let sum = 0;
    RESOURCES.forEach(r => { sum += sellMineral(r.id, 0.5); });
    if (sum > 0) { SFX.buy(); saveGame(); refreshAllHubUI(); toast('已出售各矿物 50% 库存，共获资金 $' + fmtNum(sum)); }
    else toast('当前仓库没有可出售的矿石');
  });

  onClickSafe(document.getElementById('btn-sell-all'), () => {
    let sum = 0;
    RESOURCES.forEach(r => { sum += sellMineral(r.id, 1.0); });
    if (sum > 0) { SFX.buy(); saveGame(); refreshAllHubUI(); toast('已清空矿物仓库，共获资金 $' + fmtNum(sum)); }
    else toast('当前仓库没有可出售的矿石');
  });

  function renderMilestonesPane() {
    const grid = document.getElementById('milestones-grid');
    grid.innerHTML = '';
    MILESTONES.forEach(m => {
      const done = m.check(state);
      const card = document.createElement('div');
      card.className = 'data-card' + (done ? ' highlight' : '');
      card.innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
          '<span class="px-shadow" style="font-size:15px; color:' + (done ? '#ffd43b' : '#dce8ff') + ';">' + (done ? '🏆 ' : '🔒 ') + m.title + '</span>' +
          '<span style="font-size:12px; color:' + (done ? '#58e84c' : '#8ea3c7') + ';">' + (done ? '已激活' : '未达成') + '</span>' +
        '</div>' +
        '<div style="font-size:12px; color:#9ab2d9;">条件: ' + m.desc + '</div>' +
        '<div class="px-shadow" style="font-size:12.5px; color:#68f05b;">永久奖励: ' + m.bonusTxt + '</div>';
      grid.appendChild(card);
    });
  }

  function renderCraftingPane() {
    const grid = document.getElementById('crafting-grid');
    grid.innerHTML = '';
    let canCraftAny = false;

    CRAFTS.forEach(c => {
      const owned = Boolean(state.crafted[c.id]);
      const active = Boolean(state.equipActive[c.id]);

      let canMake = !owned;
      let costParts = [];
      Object.keys(c.costs).forEach(k => {
        const req = c.costs[k];
        if (req <= 0) return;
        if (k === 'cores') {
          if (state.cores < req) canMake = false;
          costParts.push('🌟 星核 ' + fmtNum(state.cores) + '/' + req);
        } else {
          const have = state.inv[k] || 0;
          if (have < req) canMake = false;
          costParts.push(RES_MAP[k].name + ' ' + fmtNum(have) + '/' + req);
        }
      });
      if (canMake) canCraftAny = true;

      const card = document.createElement('div');
      card.className = 'data-card' + (owned ? ' highlight' : '');
      card.innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
          '<div class="px-shadow" style="font-size:15px;">' + c.ico + ' ' + c.name + '</div>' +
          '<div style="font-size:12px; color:' + (owned ? '#58e84c' : '#8ea3c7') + ';">' + (owned ? (active ? '装备中' : '已停用') : '待锻造') + '</div>' +
        '</div>' +
        '<div style="font-size:12px; color:#b8cae8; line-height:1.45;">' + c.desc + '</div>' +
        (owned
          ? '<div><button class="sm-btn ' + (active ? 'green' : '') + '" data-toggle-eq="' + c.id + '">' + (active ? '✓ 已装载（点击卸下）' : '点击装载上舰') + '</button></div>'
          : '<div style="font-size:12px; color:#ffd43b;">配方: ' + costParts.join('  |  ') + '</div>' +
            '<div><button class="sm-btn ' + (canMake ? 'green' : 'grey') + '" data-craft-eq="' + c.id + '">立即锻造装载</button></div>');

      if (owned) {
        onClickSafe(card.querySelector('[data-toggle-eq]'), () => {
          state.equipActive[c.id] = !state.equipActive[c.id];
          saveGame();
          refreshAllHubUI();
        });
      } else {
        onClickSafe(card.querySelector('[data-craft-eq]'), () => {
          if (!canMake) { toast('锻造所需矿石或星核不足'); return; }
          Object.keys(c.costs).forEach(k => {
            const req = c.costs[k];
            if (req <= 0) return;
            if (k === 'cores') state.cores -= req;
            else state.inv[k] -= req;
          });
          state.crafted[c.id] = true;
          state.equipActive[c.id] = true;
          SFX.coreBreak();
          saveGame();
          refreshAllHubUI();
          toast('已锻造并装载：【' + c.name + '】!');
        });
      }
      grid.appendChild(card);
    });

    document.getElementById('dot-craft').classList.toggle('show', canCraftAny);
  }

  function renderSolarPane() {
    const grid = document.getElementById('solar-grid');
    grid.innerHTML = '';

    PLANETS.forEach(p => {
      const unlocked = p.id <= state.unlockedPlanet;
      const pLv = state.planetPrestiges[p.id] || 0;
      const pScale = Math.pow(2.15, pLv);
      const strata = makePlanetLayers(p);
      const resNames = [...new Set(strata.map(l => l.res))].map(id => '<span class="ore-dot" style="background:' + RES_MAP[id].color + ';"></span>' + RES_MAP[id].name).join('  ');

      const card = document.createElement('div');
      card.className = 'data-card' + (unlocked ? ' unlocked-planet' : '') + (state.selectedPlanet === p.id ? ' highlight' : '');
      card.innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">' +
          '<div class="px-shadow" style="font-size:15.5px; color:' + (unlocked ? '#ffd43b' : '#7b8aa3') + ';">' +
            (unlocked ? '🪐 ' : '🔒 ') + p.name + (pLv > 0 ? (' ★' + pLv) : '') + '</div>' +
          '<div class="px-shadow" style="font-size:12px; color:#47ebff; white-space:nowrap;">+' + fmtNum(Math.round(p.coreReward * Math.pow(1.35, pLv))) + ' CORES</div>' +
        '</div>' +
        '<div style="font-size:12px; color:#9ab2d9; line-height:1.4;">' + (unlocked ? p.desc : '击碎上一颗天体的白色星核后解锁航线。') + '</div>' +
        '<div style="font-size:12px;">矿层 5 带: ' + resNames + '</div>' +
        '<div style="font-size:11px; color:#8ea3c7;">星核生命: ' + fmtNum(Math.round(p.coreHp * pScale)) +
          (pLv > 0 ? (' | 升阶产出 ×' + Math.pow(1.32, pLv).toFixed(2)) : '') + '</div>' +
        '<div style="display:flex; gap:8px; margin-top:4px;">' +
          '<button class="sm-btn ' + (unlocked ? 'green' : 'grey') + '" style="flex:1;" data-fly-p="' + p.id + '">' +
            (unlocked ? '🚀 选定并立即钻探' : '航线未解锁') + '</button>' +
          (pLv > 0 ? '<button class="sm-btn gold" data-reset-plv="' + p.id + '">重置升阶至★0</button>' : '') +
        '</div>';

      if (unlocked) {
        onClickSafe(card.querySelector('[data-fly-p]'), () => {
          state.selectedPlanet = p.id;
          saveGame();
          startFlightRun();
        });
      }
      const rstBtn = card.querySelector('[data-reset-plv]');
      if (rstBtn) {
        onClickSafe(rstBtn, () => {
          state.planetPrestiges[p.id] = 0;
          saveGame();
          refreshAllHubUI();
          toast('已将【' + p.shortName + '】重置为基础硬度');
        });
      }
      grid.appendChild(card);
    });
  }

  function switchHubPane(paneKey) {
    document.querySelectorAll('.hub-tab-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-pane') === paneKey);
    });
    document.querySelectorAll('.hub-pane').forEach(p => {
      p.classList.toggle('active', p.id === 'pane-' + paneKey);
    });
    refreshAllHubUI();
    if (paneKey === 'skills') {
      requestAnimationFrame(() => centerSkillGraph(false));
    }
  }

  document.querySelectorAll('.hub-tab-btn').forEach(b => {
    onClickSafe(b, () => switchHubPane(b.getAttribute('data-pane')));
  });

  onClickSafe(document.getElementById('btn-goto-solar'), () => switchHubPane('solar'));
  onClickSafe(document.getElementById('btn-quick-launch'), () => startFlightRun());

  onClickSafe(document.getElementById('btn-toggle-sfx'), () => {
    SFX.on = !SFX.on;
    document.getElementById('btn-toggle-sfx').textContent = SFX.on ? '🔊 音效: 开' : '🔇 音效: 关';
  });

  let confirmResetOnce = false;
  onClickSafe(document.getElementById('btn-reset-save'), () => {
    if (!confirmResetOnce) {
      confirmResetOnce = true;
      toast('再次点击“重置存档”将清空所有进度');
      setTimeout(() => { confirmResetOnce = false; }, 3000);
      return;
    }
    confirmResetOnce = false;
    state = createDefaultState();
    saveGame();
    refreshAllHubUI();
    centerSkillGraph(true);
    toast('存档已重置为初始舰队状态');
  });

  function renderTrip(node){
    const planet=PLANETS[state.selectedPlanet]||PLANETS[0];
    const trip=state.lastTrip?.name===planet.shortName?state.lastTrip:null;
    const best=state.depthBests[planet.id]||0,next=depths.find(d=>d>best);
    const plus=trip&&Number.isFinite(trip.previous)?trip.depth-trip.previous:0;
    document.getElementById('trip-title').textContent=planet.shortName+' · '+(plus>0?'新纪录 +'+plus+'%':'勘探记录');
    document.getElementById('trip-best').textContent='最深 '+best+'%';
    document.querySelector('#depth-track i').style.width=best+'%';
    document.getElementById('trip-target').textContent=next?(next===100?'下一目标　击碎星核':'下一目标　抵达 '+next+'% 深度'):'星核已击碎 · 本星勘探完成';
    document.getElementById('trip-detail').textContent=trip?'上次 '+trip.depth+'%　蓝晶 '+trip.veinCount+'　矿值 $'+fmtNum(trip.value):'每次出舱独立计分，采到 3 颗蓝晶再得一枚印记。';
    const strata = makePlanetLayers(planet).map((layer, index) => {
      const res = RES_MAP[layer.res];
      return 'L' + (index + 1) + ' ' + res.name + ' @' + Math.round(layer.maxR * 100) + '% · $' + fmtNum(getUnitSellPrice(res.id));
    });
    const strataEl = document.getElementById('strata-summary');
    if (strataEl) strataEl.textContent = strata.join('　|　');
    const advisor = document.getElementById('mineral-advisor');
    if (advisor) {
      const trade = SKILL_MAP.trade_val;
      const tradeLv = skLv('trade_val');
      const now = trade.valFn(tradeLv);
      const nextVal = trade.valFn(Math.min(trade.max, tradeLv + 1));
      advisor.textContent = '矿物升级重点　贸易议价 Lv.' + tradeLv + ' · 售价 ' + now + '% → ' + nextVal + '%　点击查看';
      advisor.onclick = () => { selectedSkillId = 'trade_val'; renderSkillGraph(); renderSkillInspector(); };
    }
    const btn=document.getElementById('trip-resources');
    const stock=RESOURCES.reduce((sum,r)=>sum+Math.round((state.inv[r.id]||0)*getUnitSellPrice(r.id)),0);
    const missing=node.costFn(skLv(node.id)).cash-state.cash;
    btn.textContent=missing>0&&skLv(node.id)<node.max?(stock>=missing?'库存足够 · 前往卖矿 ›':'库存 $'+fmtNum(stock)+' · 变卖后还差 $'+fmtNum(missing-stock)+' ›'):'查看资源仓　$'+fmtNum(stock)+' ›';
  }
  document.getElementById('trip-resources').onclick=()=>document.querySelector('[data-pane="resources"]').click();
  function refreshAllHubUI() {
    const trip=state.lastTrip;
    document.getElementById('last-trip').textContent=trip?'上次出舱 · '+(trip.blocks===undefined?'深度 '+trip.depth+'%':trip.blocks+' 块岩层　'+trip.seconds+' 秒')+'　资源仓 ›':'资源仓 ›';
    document.getElementById('hub-cash-txt').textContent = '$' + fmtNum(state.cash);
    document.getElementById('hub-cores-txt').textContent = 'CORES: ' + fmtNum(state.cores);
    const curP = PLANETS[state.selectedPlanet] || PLANETS[0];
    document.getElementById('btn-quick-launch').textContent = '🚀 出舱钻探：' + curP.shortName;

    const autoBtn = document.getElementById('btn-auto-aim');
    autoBtn.classList.toggle('active', state.autoAim);
    autoBtn.innerHTML = '自动对准<span class="en-sub">核心</span>: ' + (state.autoAim ? '开' : '关');

    renderSkillGraph();
    renderSkillInspector();
    renderResourcesPane();
    renderMilestonesPane();
    renderCraftingPane();
    renderSolarPane();
  }

  /* =========================================================================
   * 11. MAIN ANIMATION LOOP & BOOTSTRAP
   * ========================================================================= */
  let rafId = null;
  let prevMs = 0;

  function mainLoop(nowMs) {
    if (!prevMs) prevMs = nowMs;
    const dt = Math.min(0.066, Math.max(0.001, (nowMs - prevMs) / 1000));
    prevMs = nowMs;

    if (inFlight) {
      // Bound the drill travel per substep on slow displays.
      const steps=Math.ceil(dt*90);
      for(let i=0;i<steps && inFlight;i++)stepFlight(dt/steps);
      renderFlight(nowMs / 1000);
    }

    rafId = requestAnimationFrame(mainLoop);
  }

  document.getElementById('last-trip').onclick=()=>document.querySelector('[data-pane="resources"]').click();
  TideGame.mount(() => {
    loadGame();
    SFX.on=state.sfx!==false;
    document.getElementById('btn-toggle-sfx').textContent=SFX.on?'🔊 音效: 开':'🔇 音效: 关';
    resizeFlightCanvas();
    refreshAllHubUI();
    requestAnimationFrame(() => centerSkillGraph(true));
    if (state.totalBlocks === 0 && state.cash === 0) {
      startFlightRun();
    }
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(mainLoop);
  },saveGame,paused=>{
    cancelAnimationFrame(rafId);prevMs=0;releaseInputs();
    if(paused)SFX.ctx?.suspend().catch(()=>{});
    else{ SFX.ctx?.resume().catch(()=>{});rafId=requestAnimationFrame(mainLoop); }
  });
})();
