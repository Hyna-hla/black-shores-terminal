import type {
  BiomePalette,
  ChipId,
  DirectiveId,
  GateType,
  MarbleType,
  NeuralNodeId,
} from './types';

export const SHAFT_WIDTH = 480;
export const FLOOR_HEIGHT = 640;
export const FIXED_DT = 1 / 60;
export const BASE_SUBSTEPS = 6;
export const MAX_SUBSTEPS = 12;
export const GRAVITY = 780;
export const MAX_SPEED = 620;
export const SUPERSONIC_MAX_SPEED = 1150;
export const MIN_EXIT_GAP = 36;

export const DROPPER_MIN_X = 48;
export const DROPPER_MAX_X = 432;
export const DROPPER_Y = 28;

export const CURSOR_FIELD_RADIUS = 65;
export const CURSOR_EXIT_EXCLUSION = 35;
export const CURSOR_MAX_HEAT = 2.5;

export const NUDGE_COOLDOWN = 4.0;
export const NUDGE_DOUBLE_WINDOW = 2.0;
export const NUDGE_TILT_LOCK = 5.0;

export const RIM_DWELL_RADIUS = 14;
export const RIM_DWELL_DURATION = 0.5;
export const NEAR_MISS_RADIUS = 24;

export const SKILL_CHARGE_NEEDED = 100;
export const FEVER_BASE_DURATION = 8.0;
export const FEVER_EXTENDED_DURATION = 11.0;

// Credit growth is independent of the shot budget, physics and permanent key drops.
export const ECONOMY = {
  floorBase: 1.32,
  starterBase: 1.18,
  floorRatio: 2.02,
  amplifier: 1.14,
  coreI: 1.5,
  coreII: 2,
  overclock: 0.20,
  breach: 1.6,
  firstClear: 2.25,
  // A miss still pays enough to make another attempt feel worthwhile.
  gutter: 0.17,
  starterGutter: 0.21,
  warpYield: 3.2,
} as const;

export const OFFLINE_MIN_SEC = 10;
export const OFFLINE_MAX_SEC = 8 * 3600;
export const OFFLINE_FACTOR = 0.5;

export interface MarbleSpec {
  type: MarbleType;
  name: string;
  tag: string;
  radius: number;
  mass: number;
  creditMult: number;
  bossDmgMult: number;
  color: string;
  glow: string;
  unlockFloor: number;
  unlockCost: number;
  pro: string;
  con: string;
}

export const MARBLE_SPECS: Record<MarbleType, MarbleSpec> = {
  standard: {
    type: 'standard',
    name: '标准赛博球',
    tag: 'STD',
    radius: 8,
    mass: 1.0,
    creditMult: 1.0,
    bossDmgMult: 1.0,
    color: '#38f6ff',
    glow: '#00d9ff',
    unlockFloor: 1,
    unlockCost: 0,
    pro: '均衡稳定，全层通用',
    con: '无特殊破局词条',
  },
  heavy: {
    type: 'heavy',
    name: '重钢破城球',
    tag: 'HVY',
    radius: 8.8,
    mass: 2.4,
    creditMult: 1.4,
    bossDmgMult: 2.0,
    color: '#ffb020',
    glow: '#ff7b00',
    unlockFloor: 2,
    unlockCost: 220,
    pro: '2.4×质量抗逆风、硬顶前排、Boss 2×伤害',
    con: '笨重不吃磁导，难钻高速窄摆门',
  },
  emp: {
    type: 'emp',
    name: '脉冲麻痹球',
    tag: 'EMP',
    radius: 7.4,
    mass: 0.6,
    creditMult: 1.3,
    bossDmgMult: 1.1,
    color: '#c855ff',
    glow: '#a82bff',
    unlockFloor: 3,
    unlockCost: 820,
    pro: '撞击电弧麻痹机关0.25s、双倍充能锁芯、友军增收',
    con: '质量极轻(0.6×)，极易被护唇和逆风吹飞',
  },
  seeker: {
    type: 'seeker',
    name: '磁导追踪球',
    tag: 'MAG',
    radius: 7.8,
    mass: 1.0,
    creditMult: 1.5,
    bossDmgMult: 1.2,
    color: '#29ffa3',
    glow: '#00e682',
    unlockFloor: 4,
    unlockCost: 3200,
    pro: '距开启真洞110px弧线强导引，专克窄缝/转环',
    con: '贪婪易骗：假洞吸力同样放大1.5×',
  },
  cluster: {
    type: 'cluster',
    name: '分裂母球',
    tag: 'CLS',
    radius: 10.6,
    mass: 1.3,
    creditMult: 1.2,
    bossDmgMult: 1.0,
    color: '#ff4fd8',
    glow: '#ff1db6',
    unlockFloor: 6,
    unlockCost: 18000,
    pro: '撞弹射器或落槽裂变为3颗5px微球，狂刷777与充能',
    con: '母球偏大，钻不过未扩口窄缝',
  },
  phase: {
    type: 'phase',
    name: '幽灵相位球',
    tag: 'PHS',
    radius: 7.8,
    mass: 0.9,
    creditMult: 1.1,
    bossDmgMult: 1.5,
    color: '#e8f7ff',
    glow: '#7be3ff',
    unlockFloor: 8,
    unlockCost: 95000,
    pro: '每层无视碰撞穿透第1道封闭闸门/外环装甲',
    con: '撞钉不产₵、不触发充能节点',
  },
};

export interface GateMeta {
  type: GateType;
  name: string;
  code: string;
  hackLabels: [string, string, string];
  hackDesc: [string, string, string];
}

export const GATE_META: Record<GateType, GateMeta> = {
  slide_gate: {
    type: 'slide_gate',
    name: '摆门窄口',
    code: 'SLIDE_GATE',
    hackLabels: ['门体降速', '窄口微扩', '护唇削弹'],
    hackDesc: ['降低激光滑门横移速度', '拓宽通往下一层的缝隙', '削弱洞口护唇弹飞力度'],
  },
  vortex_holes: {
    type: 'vortex_holes',
    name: '真假涡流',
    code: 'VORTEX_HOLES',
    hackLabels: ['真洞延驻', '假洞降吸', '真洞微引'],
    hackDesc: ['延长青绿真洞停留周期', '削弱赤红假洞吸附陷阱', '增强真洞口向心微引力'],
  },
  charge_lock: {
    type: 'charge_lock',
    name: '充能蓄水闸',
    code: 'CHARGE_LOCK',
    hackLabels: ['降低阈值', '延长开门', '节点扩径'],
    hackDesc: ['减少开门所需充能点数', '延长泄洪闸门开启时间', '扩大侧翼能量节点体积'],
  },
  updraft_funnel: {
    type: 'updraft_funnel',
    name: '逆流漏斗',
    code: 'UPDRAFT_FUNNEL',
    hackLabels: ['气流延冷', '削弱风力', '喉口扩宽'],
    hackDesc: ['拉长反重力气流喷发间隔', '削弱上推冲击风场强度', '略微拓宽中央漏斗喉口'],
  },
  rotating_rings: {
    type: 'rotating_rings',
    name: '赛博沼泽',
    code: 'ROTATING_RINGS',
    hackLabels: ['双环降速', '缺口微扩', '环面稳球'],
    hackDesc: ['降低内外双环反向转速', '增大旋转金属环缺口角度', '降低环壁弹力便于入轨'],
  },
  cyber_seesaw: {
    type: 'cyber_seesaw',
    name: '赛博天平闸',
    code: 'CYBER_SEESAW',
    hackLabels: ['阻尼稳盘', '右口加宽', '防翻限位'],
    hackDesc: ['增加天平角阻尼减少狂晃', '拓宽右端翘起时的真洞口', '收窄左倾极限防止整盘倾覆'],
  },
  rogue_flippers: {
    type: 'rogue_flippers',
    name: '恶意AI挡板',
    code: 'ROGUE_FLIPPERS',
    hackLabels: ['延长AI冷', '挥拍降速', '麻痹延效'],
    hackDesc: ['拉长AI挡板挥拍冷却时间', '降低AI拍板抽飞击打力度', '延长EMP/受击麻痹僵直'],
  },
  rhythm_stargate: {
    type: 'rhythm_stargate',
    name: '三叠相位门',
    code: 'RHYTHM_STARGATE',
    hackLabels: ['节拍延窗', '降频稳相', '中心扩道'],
    hackDesc: ['拉长每层相位门开启占比', '减缓三叠交错波动周期', '拓宽中央穿针激光门通道'],
  },
};

export const BIOME_PALETTES: BiomePalette[] = [
  {
    id: 'neon_grid',
    name: '霓虹网域',
    primary: '#00f0ff',
    secondary: '#ff2a9d',
    accent: '#29ffa3',
    danger: '#ff3355',
    bgTint: '#081020',
  },
  {
    id: 'acid_foundry',
    name: '酸液锻炉',
    primary: '#8cff2e',
    secondary: '#ffb020',
    accent: '#00ffd5',
    danger: '#ff3d3d',
    bgTint: '#0c1612',
  },
  {
    id: 'crimson_firewall',
    name: '赤红火墙',
    primary: '#ff4878',
    secondary: '#9d4edd',
    accent: '#48ffe2',
    danger: '#ff1f44',
    bgTint: '#160917',
  },
  {
    id: 'quantum_ice',
    name: '量子寒域',
    primary: '#64d2ff',
    secondary: '#ffd166',
    accent: '#5effb0',
    danger: '#ff477e',
    bgTint: '#08121f',
  },
];

export interface NeuralNodeDef {
  id: NeuralNodeId;
  branch: 'throughput' | 'hacker' | 'fever' | 'core';
  name: string;
  desc: string;
  cost: number;
  requires?: NeuralNodeId[];
  minDeepestFloor?: number;
}

export const NEURAL_NODES: NeuralNodeDef[] = [
  // Throughput (6)
  { id: 'start_credits_1', branch: 'throughput', name: '启动预载 I', desc: '每次超频开局自带 500 ₵', cost: 2 },
  { id: 'start_credits_2', branch: 'throughput', name: '启动预载 II', desc: '开局资金提升至 15K ₵ 且自动投珠+2级', cost: 8, requires: ['start_credits_1'] },
  { id: 'mag_slot_7', branch: 'throughput', name: '弹夹扩容 VII', desc: '循环发射弹夹上限 +1 槽 (至多7槽)', cost: 5, requires: ['start_credits_1'] },
  { id: 'mag_slot_8', branch: 'throughput', name: '弹夹扩容 VIII', desc: '循环发射弹夹上限 +1 槽 (至多8槽)', cost: 16, requires: ['mag_slot_7'] },
  { id: 'warp_conduit', branch: 'throughput', name: '跨层跃迁光纤', desc: '连续5层 PWNED 后可开关侧壁流光瞬穿', cost: 12, requires: ['start_credits_1'], minDeepestFloor: 10 },
  { id: 'warp_turbo', branch: 'throughput', name: '光纤增幅器', desc: '光纤瞬穿额外提供 +25% 期望收益与裂变', cost: 28, requires: ['warp_conduit'] },

  // Hacker (6)
  { id: 'hack_discount_1', branch: 'hacker', name: '漏洞利用 I', desc: '全部楼层黑入费用 -20%', cost: 3 },
  { id: 'hack_discount_2', branch: 'hacker', name: '漏洞利用 II', desc: '全部楼层黑入费用再 -25%', cost: 10, requires: ['hack_discount_1'] },
  { id: 'pwned_discount', branch: 'hacker', name: '快速接管', desc: '单层 ROOT 解锁门槛降至 6 级', cost: 7, requires: ['hack_discount_1'] },
  { id: 'hack_cap_5', branch: 'hacker', name: '深层越权 Lv.5', desc: '每层黑入上限扩展至 Lv.5', cost: 15, requires: ['pwned_discount'] },
  { id: 'auto_hacker', branch: 'hacker', name: 'Auto-Hacker 守护进程', desc: '自动花闲钱黑入浅层机关，彻底解放双手', cost: 18, requires: ['hack_discount_2'] },
  { id: 'root_boost', branch: 'hacker', name: 'ROOT 协议超频', desc: '三种 ROOT 协议正向收益与增殖额外 +30%', cost: 26, requires: ['hack_cap_5'] },

  // Fever & Skill (6)
  { id: 'tilt_charge_1', branch: 'fever', name: '易燃易爆', desc: '血压怒气槽积攒速度 +40%', cost: 3 },
  { id: 'fever_extend', branch: 'fever', name: '狂热延续', desc: 'CYBER FEVER 持续时间 8s → 11s', cost: 9, requires: ['tilt_charge_1'] },
  { id: 'fever_frenzy', branch: 'fever', name: '过载倾泻', desc: 'FEVER 期间投珠倍率 3× → 4.5× 且收益 ×2', cost: 22, requires: ['fever_extend'] },
  { id: 'skill_singularity', branch: 'fever', name: '解锁 [E2] 量子奇点', desc: '在视野层真洞上方制造2.2s聚焦引力漩涡', cost: 6, requires: ['tilt_charge_1'] },
  { id: 'skill_demolition', branch: 'fever', name: '解锁 [E3] 过载拆迁炮', desc: '4s内火球无视护唇并对闭锁门/Boss爆穿甲波', cost: 14, requires: ['skill_singularity'] },
  { id: 'skill_recharge', branch: 'fever', name: '电容超充', desc: '[E] 主动技能充能需求 100 → 65', cost: 18, requires: ['skill_demolition'] },

  // Core & Meta (6)
  { id: 'global_mult_1', branch: 'core', name: '量子底噪 I', desc: `永久全局数据币收益 ×${ECONOMY.coreI}`, cost: 3 },
  { id: 'global_mult_2', branch: 'core', name: '量子底噪 II', desc: `永久全局数据币收益再 ×${ECONOMY.coreII}`, cost: 14, requires: ['global_mult_1'] },
  { id: 'key_bonus', branch: 'core', name: '密钥萃取', desc: 'Boss与里程碑掉落的 ◆ 密钥 +50% (向上取整)', cost: 12, requires: ['global_mult_1'] },
  { id: 'chip_slot_2', branch: 'core', name: '主板扩展槽 II', desc: '可同时装备 2 枚物理改写芯片', cost: 8, requires: ['global_mult_1'] },
  { id: 'chip_slot_3', branch: 'core', name: '主板扩展槽 III', desc: '可同时装备 3 枚物理改写芯片', cost: 24, requires: ['chip_slot_2'] },
  { id: 'directives_unlock', branch: 'core', name: '变异挑战权限', desc: '解锁 3 个超频变异挑战局以赢取终极神装', cost: 20, requires: ['chip_slot_2'], minDeepestFloor: 15 },
];

export interface ChipDef {
  id: ChipId;
  name: string;
  code: string;
  desc: string;
  drawback: string;
  unlockHint: string;
  color: string;
}

export const CHIP_DEFS: ChipDef[] = [
  {
    id: 'overdrive_velocity',
    name: '超音速芯片',
    code: 'OVERDRIVE_VELOCITY',
    desc: '每次碰撞球速与收益 +8%（突破限速），满速球直接撞碎假洞封条',
    drawback: '极难在高速下稳进窄缝',
    unlockHint: '首次击破 F10 Boss 解锁',
    color: '#ff5c33',
  },
  {
    id: 'reincarnate_drop',
    name: '秽土转生芯片',
    code: 'REINCARNATE_DROP',
    desc: '落入回收槽的球 25% 概率化作闪电空投至当前最深前沿层顶部',
    drawback: '转生球不触发常规落槽保底币',
    unlockHint: '首次击破 F20 Boss 解锁',
    color: '#00ffd5',
  },
  {
    id: 'titan_chassis',
    name: '重装巨球芯片',
    code: 'TITAN_CHASSIS',
    desc: '全员半径 ×1.3、质量 ×2、碰撞收益 ×3',
    drawback: '极依赖扩口黑入与硬挤过洞',
    unlockHint: '首次击破 F30 Boss 解锁',
    color: '#ffb020',
  },
  {
    id: 'arc_synergy',
    name: '连环电弧芯片',
    code: 'ARC_SYNERGY',
    desc: '碰撞时 15% 概率向邻近两球传导电荷，同步增收并加速 [E] 充能',
    drawback: '高密度时触发略微偏折弹道',
    unlockHint: '通过 [DIR-01] 纯粹铁壁 或 F15 首通解锁',
    color: '#c855ff',
  },
  {
    id: 'rigged_slots',
    name: '老千老虎机芯片',
    code: 'RIGGED_SLOTS',
    desc: '上层 7-7-7 出 777 与 ⚡⚡⚡ 概率翻倍，☠☠☠ 怒气补偿翻倍',
    drawback: '☠☠☠ 整蛊负面效果同样翻倍',
    unlockHint: '首次击破 F40 Boss 或 F25 首通解锁',
    color: '#ff4fd8',
  },
  {
    id: 'prism_cascade',
    name: '量子折射芯片',
    code: 'PRISM_CASCADE',
    desc: '连穿 pierceStreak 伤害与收益倍率翻倍，破城锤瞬秒 Boss 神器',
    drawback: '非连穿滞留球收益 -15%',
    unlockHint: '首次击破 F50 主脑外壳解锁',
    color: '#64d2ff',
  },
];

export interface DirectiveDef {
  id: DirectiveId;
  code: string;
  name: string;
  rules: string;
  targetFloor: number;
  rewardDesc: string;
}

export const DIRECTIVE_DEFS: DirectiveDef[] = [
  {
    id: 'no_hacks',
    code: 'DIR-01',
    name: '纯粹铁壁',
    rules: '禁用全部单层黑入，但过洞增殖 ×2.2、Fever 充能 ×2；目标突破 F15',
    targetFloor: 15,
    rewardDesc: '永久全局过洞增殖基础 +0.25×，并解锁连环电弧芯片',
  },
  {
    id: 'micro_storm',
    code: 'DIR-02',
    name: '微型飓风',
    rules: '全员微型球 (R=5.5px) + 全层常驻强横风 + 射速 ×2；目标击破 F20 Boss',
    targetFloor: 20,
    rewardDesc: '永久解锁第 4 主板芯片槽 + 全局数据币收益 ×2',
  },
  {
    id: 'boss_gauntlet',
    code: 'DIR-03',
    name: '巨核讨伐',
    rules: '每 5 层刷新 1.4× 血量防火墙 Boss；目标击破 F30 Boss',
    targetFloor: 30,
    rewardDesc: '永久对所有 Boss 核心伤害 ×2.5，助力冲刺 F100 赛博奇点',
  },
];

export const CHOSEN_CODENAMES = [
  'PHANTOM',
  'VALKYRIE',
  'ZERO_DAY',
  'OVERLORD',
  'GHOST_WIRE',
  'KAIJI_BOG',
  'RONIN',
  'SINGULARITY',
  'ECLIPSE',
  'HYPERION',
  'MIRAGE',
  'SPECTRE',
];
