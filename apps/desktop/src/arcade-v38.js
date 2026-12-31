'use strict';

// Black Shores Terminal v3.8 — Flagship Widescreen Astral Arcade (14 Playable Modes + SSS Rank + Crowns)
(function () {
  if (!window.settingsAPI) return;

  const SAVE_KEY = 'black-shores.arcade.v38.1';
  const PIER_CHANNEL = 'black-shores.pier.v1';
  const progression=window.ArcadeProgress;
  const slotGame = key => key === 'tavern' || key === 'blackice' || key === 'pachinko' || key === 'overdrive';
  let exitAfterSave = false;

  const HERO_PRESETS = {
    sakiko:       { name: '丰川祥子', role: '协奏 · 琴键', col: '#9bb8ff', qName: '琴键震波', cls: 'concert', talent: 'Q 释放黄金琴键音爆环；每第 3 斩迸发三连和弦剑气波' },
    shorekeeper:  { name: '守岸人',   role: '守护 · 蝶海', col: '#8ef8ff', qName: '蝶海星域', cls: 'guard',   talent: 'Q 展开蝶海回血减速场 (+34 HP)；擦弹时停延长至 2.2s' },
    qingxiao:     { name: '清宵',     role: '破甲 · 飞剑', col: '#7ef4fa', qName: '万剑齐发', cls: 'pierce',  talent: 'Q 射出 8 把追踪破甲飞剑；开局自带 +2 把环轨名剑' },
    cartethyia:   { name: '卡提希娅', role: '破甲 · 荆冠', col: '#a8efff', qName: '荆棘裁决', cls: 'pierce',  talent: 'Q 降下十字荆棘禁锢破甲；剑气无限贯穿一切目标' },
    aemeath:      { name: '爱弥斯',   role: '协奏 · 心羽', col: '#ffa6d2', qName: '心羽链雷', cls: 'concert', talent: 'Q 释放全屏追踪心羽弹射；双星协击冷却大幅缩短' },
    hutao:        { name: '胡桃',     role: '强击 · 蝶火', col: '#ff7a59', qName: '红莲爆燃', cls: 'burst',   talent: 'Q 燃起红莲火环引爆灼烧；60% 血以下暴击伤害 +45%' },
    'rover-female':{ name: '女漂泊者', role: '速攻 · 残响', col: '#ffe296', qName: '回旋镰刃', cls: 'swift',   talent: 'Q 掷出滞空旋转黄金镰刃；闪避与登塔飞刃速度 +35%' },
    'rover-male': { name: '男漂泊者', role: '强击 · 重锋', col: '#ffcb63', qName: '破阵重斩', cls: 'burst',   talent: 'Q 震地重锋碎甲增伤；近战与次元斩基础伤害 +25%' },
    denia:        { name: '达妮娅',   role: '速攻 · 折影', col: '#ff98ba', qName: '折纸幻爆', cls: 'swift',   talent: 'Q 瞬移折影连斩；闪避留下双倍残影爆破且移速 +18%' },
    lily:         { name: '莉莉',     role: '守护 · 百合', col: '#ffe3a2', qName: '花语圣盾', cls: 'guard',   talent: 'Q 刷新白昼花瓣护盾并震退群敌；全程持续复苏生命' },
    mutsumi:      { name: '若叶睦',   role: '协奏 · 拨弦', col: '#b8e8c8', qName: '静默重奏', cls: 'concert', talent: 'Q 召唤暗金重奏分身齐斩；每次技能附带回响剑气' },
    iuno:         { name: '尤诺',     role: '破甲 · 弦月', col: '#8acdff', qName: '弦月穿云', cls: 'pierce',  talent: 'Q 射出贯穿弦月光矢；环轨飞剑切割半径扩大 +18%' },
    mornye:       { name: '莫宁',     role: '协奏 · 星轨', col: '#ffbaf5', qName: '星轨偏转', cls: 'concert', talent: 'Q 引爆星轨引力场牵引群敌；共鸣星碑占领速率 +30%' },
    sigrika:      { name: '西格莉卡', role: '速攻 · 绳结', col: '#ffbd73', qName: '双结旋踢', cls: 'swift',   talent: 'Q 凌空旋身连环踢斩；连击奥义充能效率 +25%' },
    si:           { name: '祀',       role: '守护 · 两仪', col: '#befd9e', qName: '回岚启印', cls: 'guard',   talent: 'Q 展开两仪护身岚印 (+28 HP)；弹反判定窗口延长' },
  };

  const CLASS_TEMPLATES = [
    { label: '破甲', cls: 'pierce',  desc: 'Q 释放破甲剑阵震退群敌；剑气穿透 +2 且环刃伤害提升' },
    { label: '速攻', cls: 'swift',   desc: 'Q 瞬身疾斩重置身法；移动速度 +15% 且闪避冷却缩短' },
    { label: '协奏', cls: 'concert', desc: 'Q 激发星轨共鸣冲击；每次连击额外充能奥义并附带连锁雷芒' },
    { label: '强击', cls: 'burst',   desc: 'Q 倾泻高倍率重锋爆破；首领与精英伤害 +25%' },
    { label: '守护', cls: 'guard',   desc: 'Q 展开星辉护盾并回复 30 点生命；开局自带 +1 层圣盾' },
  ];

  const SKINS = [
    ['character_accent', '角色共鸣刀'],
    ['gothic_katana',    '黑金暗银刀'],
    ['shore_cyan',       '高频光刃'],
    ['inari_crimson',    '绯红残月'],
    ['lily_rapier',      '白百合剑'],
    ['none',             '空手素体'],
  ];

  const BLESS_DEFS = [
    { id: 'b_aegis',  short: '✦ 星轨圣盾 (+护盾/+35HP)', cost: 150 },
    { id: 'b_magnet', short: '✦ 潮汐牵引 (+1环刃/+45%磁吸)', cost: 180 },
    { id: 'b_surge',  short: '✦ 双螺旋余响 (+30%奥义充能)', cost: 220 },
  ];

  const BLADE_PATHS = [
    'M-2 0 Q-4 -14 3 -24 Q2 -14 3 -4 L2 0Z',
    'M-1.6 0 L0 -26 L1.6 0Z',
    'M-5 0 L-6 -18 L0 -24 L6 -18 L5 0 L0 -3Z',
    'M-2 0 L-4 -11 L3 -18 L2 -4Z',
    'M-2 0 L-2.4 -17 L0 -25 L2.4 -17 L2 0Z',
    'M-3 0 Q-8 -12 7 -23 Q1 -13 3 -3 L1 0Z',
    'M-3 0 L-6 -15 L1 -24 L5 -23 L3 0Z',
    'M-1.4 0 Q-6 -13 2 -24 Q5 -12 1.4 0Z',
    'M-2 0 L-2 -13 Q-8 -17 -4 -23 L-2 -19 L4 -22 Q2 -10 3 -4 L1 0Z',
    'M-2 0 L-4 -6 L-2 -8 L-4 -16 L0 -24 L4 -16 L2 -8 L4 -6 L2 0Z',
    'M-4 0 L-6 -8 L-5 -9 L-6 -13 L-4 -22 L5 -23 L4 -4Z',
    'M-2 0 L-3 -4 L-1 -21 L1 -24 L2 -6 L3 -4 L2 0Z',
  ].map((d) => new Path2D(d));

  const PIER = [
    ['tavern','夜潮酒馆','雨泊港 · 盲杯对弈','#f0c078','<path fill="#f0c078" d="M16 10h32l-4 17q-2 10-12 10t-12-10Z"/><path fill="#d85b6a" d="M20 20q12-4 24 0l-2 7q-2 7-10 7t-10-7Z"/><path stroke="#ffe8b0" stroke-width="3.2" fill="none" d="M32 37v13M22 50h20"/>'],
    ['overdrive','超频战场','60 关远征 · 7 种自由玩法','#d4ff36',''],
    ['blackice','黑冰金花','自由牌局 · 六门试炼','#f2c379','<path fill="#46c3ca" d="M5 16L25 7L38 39L17 48Z"/><path fill="#ffdfa1" d="M23 8L49 13L42 49L16 44Z"/><path fill="#4c2739" d="M32 17L39 29L29 37L23 25Z"/>'],
    ['pachinko','赛博深井弹珠机','深井闯关 · 八项限珠试炼','#74e8fc','<path fill="none" stroke="#af83ff" stroke-width="4" d="M6 8L22 27L10 43M49 8L36 28L48 44"/><circle fill="#69eafa" cx="29" cy="16" r="10"/><circle fill="#efffff" cx="26" cy="12" r="3"/><path fill="#ffa271" d="M28 32l6 7-6 7-6-7Z"/>'],
    ['tank',   '赛博鱼缸',   '生物造景与生态', '#56e1df', '<path d="M8 29Q21 9 40 24L52 16V42L40 34Q19 49 8 29Z" fill="#56e1df"/><path d="M23 18L33 11L37 22M23 37L34 44V36" fill="#ffbc78"/><circle cx="18" cy="27" r="2.8" fill="#0a2542"/><circle cx="10" cy="12" r="4" stroke="#b3fff0" fill="none" stroke-width="2.5"/>'],
    ['drill',  '掘地求芯',   '钻矿脉破星核',   '#82bdff', '<path d="M11 8L29 10L42 23L25 41L11 27Z" fill="#93caff"/><path d="M28 41L42 26L53 51Z" fill="#ffb949"/><path d="M26 9L41 6L49 17L40 21M10 26L6 40L17 48L24 39" fill="#4c83d7"/>'],
    ['mint',   '硬币工厂',   '合成与限时冲压', '#ffd37b', '<circle cx="32" cy="24" r="15" fill="#f29c36" stroke="#ffcf67" stroke-width="3"/><path d="M32 14L40 24L32 34L24 24Z" fill="#ffeaa0"/>'],
    ['dust',   '3D粉尘沙盒', '盐水到晶簇实验', '#cbb0ff', '<path fill="#ad8dff" d="M7 29l21 11 22-11v9L28 51 7 39Z"/><path fill="#8265c7" d="M7 25l21-11 22 11-22 11Z"/><path fill="#f3c4ff" d="M14 7h6v6h-6zm17 4h6v6h-6z"/>'],
    ['legs',   '画腿狂飙',   '手绘机械腿闯关', '#ffb9d5', '<path fill="none" stroke="#ff80b0" stroke-width="5" stroke-linecap="round" d="M28 30q-12 27-20 13m23-16q18 3 12 19"/><path d="M20 8h24l6 6v14l-6 6H20l-6-6V14Z" fill="#ff9bbf"/>'],
    ['timber', '疯狂林场',   '伐木与重卡调度', '#a9e8ab', '<path fill="#46c596" d="M8 42l10-14h-5L25 8l12 20h-5l10 14Z"/><path fill="#a0f1b2" d="M27 40l8-11h-4l9-14 11 14h-4l7 11Z"/>'],
    ['tribe',  '部落背包战', '邻接配装三选一', '#ffbb84', '<path fill="#ee8851" d="M10 16l8-5h22l8 5v33H10Z"/><path fill="#a4453c" d="M12 26h34v10H12Z"/><path fill="#ffdf8d" d="M21 24h16v12H21Z"/>'],
    ['road',   '尸潮公路', '配件合成与公路生存', '#ffce78', '<path d="M7 48L23 8H36L54 48Z" fill="#e57b43"/><path d="M30 13V43" stroke="#ffe5a1" stroke-width="4" stroke-dasharray="6 5"/>'],
    ['spaceport','星际发射基地','蓝图经营 · Heat 0–10 重生','#79d5ff','<path fill="#1b4d78" d="M12 46h40v6H12Z"/><path fill="#e7f6ff" d="M32 8l9 18v16H23V26Z"/><path fill="#ffba63" d="M26 42h12l-6 10Z"/>'],
    ['sisyphus','推石复仇记','黑绘神话 · Fury 0–10 轮回','#f0b46b','<path fill="#2d2623" d="M6 50 38 14 58 50Z"/><circle cx="28" cy="24" r="11" fill="#c78349" stroke="#ffe1a8" stroke-width="2"/>'],
    ['frontier','星际推进纪元','多级火箭 · Threat 0–10 跃迁','#8be7e2','<path fill="#1f3b5c" d="M12 48h40v4H12Z"/><path fill="#eefaff" d="M32 7l8 16v13H24V23Z"/><path fill="#6be5df" d="M24 38h16v6H24Z"/><path fill="#ffd27d" d="M27 44h10l-5 8Z"/>'],
    ['cabin',  '暖木家园', '错层暖木宅 · 10 位团子自由生活', '#ffd89b', '<path fill="#d8a268" d="M10 26 32 12 54 26v24H10Z"/><path fill="#2c292b" d="M6 26 32 9 58 26l-3 4-23-15L9 30Z"/><path fill="#fff3c8" d="M18 30h10v10H18zm16 4h10v10H34z"/>'],
    ['wall60', '掘壁越狱 60m', '三面 60m 十阶立体巨墙越狱', '#ffa66b', '<path fill="#b84a2c" d="M10 12h44v40H10Z"/><path fill="#ffcf70" d="M28 52l4-18-5-10 7-12 6 12-4 10 5 18Z"/>'],
    ['catomino','液体猫咪 3D', '软弹液体猫咪立体装箱拼图', '#9ef0a8', '<path fill="#e3a458" d="M12 26h40v24H12Z"/><path fill="#f7a440" d="M18 26c0-10 7-15 14-14 7 1 12 6 12 14Z"/>'],
    ['breeze', '微风小岛 3D', '治愈海岛 · 浮潮商船与双生态 DLC', '#a9e4d5', '<path fill="#5fc6c8" d="M6 40q13-6 26 0t26 0v12H6Z"/><path fill="#9bd58c" d="M14 40q18-24 36 0Z"/><path fill="#fff8ea" d="M26 24h12v10H26Z"/><path fill="#d97d54" d="M24 25l8-8 8 8Z"/>'],
    ['zombie', '僵尸营地防线 3D', '3D 战术沙盘 · Outbreak 0–10 与废港/极地双 DLC', '#c4d97a', '<path fill="#273228" d="M8 46h48v6H8Z"/><path fill="#5d6f5c" d="M12 24h24v22H12Z"/><path fill="#a3c85c" d="M16 30h8v6h-8Z"/><path fill="#f2a93b" d="M40 16h12v30H40Z"/><path fill="#ffe08a" d="M44 20h4v8h-4Z"/>'],
    ['pizza', '窑烤披萨工坊 3D', '手工砖窑 3D · 6 工序经营与双门店 DLC', '#f2a46b', '<path fill="#c84b31" d="M14 42a18 18 0 0 1 36 0v8H14Z"/><path fill="#3a231b" d="M24 42a8 8 0 0 1 16 0v8H24Z"/><path fill="#ffb94a" d="M28 45a4 4 0 0 1 8 0v5h-8Z"/><path fill="#f6e7cf" d="M10 48h44v4H10Z"/>'],
  ];
  const STUDIO3D_KEYS = new Set(['cabin', 'wall60', 'catomino', 'breeze', 'zombie', 'pizza']);
  const isStudio3dKey = (k) => STUDIO3D_KEYS.has(k);
  const WORKSHOP_PIER = PIER.filter((p) => !STUDIO3D_KEYS.has(p[0]));
  const STUDIO3D_PIER = PIER.filter((p) => STUDIO3D_KEYS.has(p[0]));

  const MODES = [
    {
      id: 'survivor', badge: 'NEW 旗舰终版', cls: 'new',
      name: '星渊突围', sub: '次元斩 · 莫比乌斯超武',
      en: 'NEW MODE 01 · ABYSSAL MOBIUS SURVIVORS',
      ctrl: 'WASD 走位 · 左键指向释放「次元裂空斩」 · Q 角色专属共鸣技 · Space 擦弹时停 · E 16:9 宽银幕奥义！',
      opts: ['标准双首领讨伐', '无尽深渊狂潮'],
      feats: [
        '<b>主动指向「次元斩」+ Q 专属战技 + 流光丝带刀轨</b>：左键指哪斩哪，配合加法流光拖尾环刃与受击白炽爆裂击退。',
        '<b>黑海岸主题超武进化「∞ 莫比乌斯黑金双螺旋剑域」</b>：升级或占领星碑可合成为淡金×曜黑 ∞ 扭环剑阵绞杀全场！',
        '<b>严格 2.5D 石板海岸透视 + 首领降临警报</b>：全员严格行于堤岸石板线（y ≥ 55%H）以下并随纵深缩放，零越界浮空穿帮。',
      ],
    },
    {
      id: 'rhythm', badge: 'NEW 旗舰终版', cls: 'new',
      name: '潮音斩击', sub: '三首乐章 · 拼刀决胜',
      en: 'NEW MODE 02 · SYMPHONIC WARDEN RHYTHM SLASH',
      ctrl: '上轨飞翼哨兵 (D/J) 跃空旋斩 · 下轨重甲骑士 (F/K) 突刺破阵 · 首领长条拼刀 (Space/按住) · 冲击 SSS 绝响评级！',
      opts: ['Ⅰ 晴岚夜曲 (112 BPM)', 'Ⅱ 沉钟幻想曲 (128 BPM)', 'Ⅲ 黑金莫比乌斯 (144 BPM)'],
      feats: [
        '<b>三首完整编曲 + 准度百分比与 EARLY/LATE 毫秒反馈</b>：鼓点、低音弦乐与琶音主旋律实时合奏，精准度实时换算 SSS 绝响评级。',
        '<b>金蚀狂热变身 + 首领正面火花拼刀</b>：15 连击天幕化为黄金日食星穹，长按压制沉钟巨像战锤迸发高频拼刀金芒！',
      ],
    },
    {
      id: 'spire', badge: 'UPGRADED 精修', cls: 'plus',
      name: '弹刃登塔+', sub: '双塔踏壁 · 云海日食',
      en: 'UPGRADED 03 · TWIN-SPIRE ASTRAL CLIMBER',
      ctrl: 'Space/左键 投掷弹簧名剑筑台 · A/D 或 右键「双塔踏壁换侧」躲避深渊落星并拾取双侧星环金币！',
      opts: ['12 层星穹竞速', '无尽双塔天梯'],
      feats: [
        '<b>新增「双塔踏壁换侧」立体博弈</b>：左右双座黑曜星塔并立，按 A/D 或右键在双塔间空翻换侧，闪避坠落陨星并掠夺对侧星环！',
        '<b>海平面→云海→日食星穹动态天幕 + 阻尼弹簧震颤名剑</b>：4F 流风门极准二连跃 (+2F)，满狂热破障金刃直接轰碎红盾。',
      ],
    },
    {
      id: 'tactics', name:'潮序对决', opts:['海港遭遇战','两波精英连战'],
    },
    {
      id: 'brawl', badge: 'PLAYABLE 精修', cls: 'play',
      name: '背包乱斗+', sub: '连通神兵棋盘 · 锻造商店',
      en: 'PLAYABLE 05 · TETROMINO BLADE AUTO-BATTLER',
      ctrl: '在 5×4 星盘摆入连通多格神兵 · R 旋转 · 支持「智能满共鸣摆位」与「铸币刷新商店」 · 实机刀剑齐飞对决！',
      opts: ['五轮锦标演武', '守港大师轮战'],
      feats: [
        '<b>真多格连通名剑图形渲染 + 金色共鸣电路光束</b>：L 型折刃、三格太刀、2×2 圣盾以完整连通器型绘制于棋盘并激发出共鸣光束！',
        '<b>新增铸币锻造商店刷新与一键最优排阵</b>：既可亲手旋转拼装，也可一键智能排满邻接共鸣后立即开战。',
      ],
    },
    {
      id: 'harbor', badge: 'PLAYABLE 精修', cls: 'play',
      name: '沉钟遗港', sub: '三战区 · 挑空破甲突围',
      en: 'PLAYABLE 06 · SUNKEN BELL 2.5D RAID',
      ctrl: 'WASD 纵深走位 · J 三段挑空浮空连斩 · K 突刺碎甲 · Space 金圈极限闪避重置战技 · L 16:9 宽银幕终式！',
      opts: ['三战区连续突围', '深渊首领直讨'],
      feats: [
        '<b>三幅哥特遗港画卷推进 + 浮空连击与黄条护甲</b>：打空沉钟巨像护甲触发眩晕 +65% 易伤，金圈闪避即刻重置突刺冷却。',
      ],
    },
    {
      id: 'patrol', badge: 'PLAYABLE 精修', cls: 'play',
      name: '巡潮六剑', sub: '像素海岸 · 六剑御空',
      en: 'PLAYABLE 07 · SIX-BLADE IMMORTAL PATROL',
      ctrl: '鼠标/WASD 巡游视差像素海岸 · 六把元素名剑流光齐射并击碎属性潮晶 · Space 白环闪身反击！',
      opts: ['风铃岬 · 六剑采晶巡猎', '沉月台 · 狂暴首领试剑'],
      feats: [
        '<b>多层视差像素海岛 + 水波倒影 + 六剑流光齐鸣</b>：采集中场红/翠潮晶实时提升本局六剑伤害与生命上限。',
      ],
    },
  ];

  const SONGS = [
    [523.25, 622.25, 783.99, 932.33, 1046.50, 783.99, 415.30, 523.25, 622.25, 783.99, 932.33, 622.25, 349.23, 466.16, 587.33, 698.46, 880.00, 587.33, 392.00, 493.88, 587.33, 783.99, 987.77, 783.99],
    [587.33, 698.46, 880.00, 1046.50, 880.00, 698.46, 466.16, 587.33, 698.46, 880.00, 1174.66, 880.00, 392.00, 523.25, 659.25, 783.99, 1046.50, 783.99, 440.00, 554.37, 659.25, 880.00, 1108.73, 880.00],
    [659.25, 783.99, 987.77, 1174.66, 1318.51, 987.77, 523.25, 659.25, 783.99, 987.77, 1174.66, 783.99, 440.00, 587.33, 739.99, 880.00, 1174.66, 880.00, 493.88, 622.25, 739.99, 987.77, 1244.51, 987.77],
  ];
  const BASS_ROOTS = [130.81, 103.83, 87.31, 98.00];

  const BAG_GEAR = [
    { name: '绯红长太刀', blade: 0, col: '#ff7b64', kind: 'atk', cells: [[0,0],[0,1],[0,2]], atk: 46, cd: 1.0, desc: '三格重刃 · 烈焰月牙斩' },
    { name: '双星折角刃', blade: 8, col: '#92faf0', kind: 'spd', cells: [[0,0],[1,0],[0,1]], atk: 30, cd: 0.72, desc: 'L 型双刃 · 全盘攻速+24%' },
    { name: '沉钟圣盾',   blade: 2, col: '#ffe294', kind: 'def', cells: [[0,0],[1,0],[0,1],[1,1]], atk: 20, hp: 110, cd: 1.4, desc: '2×2 圣盾 · 生命+110 并反震' },
    { name: '惊雷飞剑',   blade: 1, col: '#c69eff', kind: 'zap', cells: [[0,0],[1,0]], atk: 35, cd: 0.82, desc: '二格飞剑 · 紫电连锁落雷' },
    { name: '蝶海圣盏',   blade: 5, col: '#8ef8c8', kind: 'heal', cells: [[0,0]], atk: 16, heal: 22, cd: 1.3, desc: '单格圣物 · 战斗持续回血' },
    { name: '黑金裁决剑', blade: 10, col: '#ffd26a', kind: 'crit', cells: [[0,0],[0,1],[1,1]], atk: 54, cd: 1.1, desc: 'L 型巨剑 · 暴击金芒重劈' },
  ];

  const ARCADE_CSS = `
    html.v38-arcade-open aside.rail,
    html.v38-arcade-open nav.nav,
    html.v38-arcade-open header.top {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    #v38ArcadeOverlay {
      position: fixed;
      inset: 0;
      z-index: 2147483380;
      display: flex;
      flex-direction: column;
      user-select: none;
      font-family: "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
      color: #eff7ff;
      background:
        radial-gradient(circle at 82% 14%, rgba(228, 186, 102, 0.16) 0%, transparent 38%),
        radial-gradient(circle at 14% 86%, rgba(88, 224, 238, 0.13) 0%, transparent 42%),
        linear-gradient(145deg, #070d18 0%, #0d1829 52%, #050a12 100%);
      overflow: hidden;
    }
    #v38ArcadeOverlay[hidden],
    #v38ArcadeOverlay [hidden] {
      display: none !important;
    }
    #v38ArcadeOverlay::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 0;
      background-image: radial-gradient(circle, rgba(224, 188, 112, 0.13) 0.8px, transparent 1px);
      background-size: 24px 24px;
      -webkit-mask-image: radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0.65), transparent 86%);
      mask-image: radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0.65), transparent 86%);
    }
    .v38a-rtabs {
      display: flex;
      align-items: center;
      gap: 3px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.045);
      border: 1px solid rgba(255, 255, 255, 0.11);
    }
    .v38a-rtab {
      height: 24px;
      padding: 0 9px;
      border-radius: 999px;
      border: 0;
      background: transparent;
      color: #b9cfe8;
      font: 700 10.5px "Microsoft YaHei UI", sans-serif;
      cursor: pointer;
      white-space: nowrap;
    }
    .v38a-rtab:hover { color: #fff; background: rgba(255,255,255,0.09); }
    .v38a-rtab.on { background: linear-gradient(120deg, #deb562, #fae2a2); color: #131822; }
    .v38a-opt {
      padding: 4.5px 11px;
      border-radius: 8px;
      border: 1px solid rgba(154, 198, 238, 0.26);
      background: rgba(255, 255, 255, 0.05);
      color: #d8e8fa;
      font: 600 11px "Microsoft YaHei UI", sans-serif;
      cursor: pointer;
      white-space: nowrap;
    }
    .v38a-opt.on { background: rgba(128, 244, 232, 0.18); border-color: #82f4e8; color: #c4fff9; }

    .v38a-launch-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: auto; }
    .v38a-go {
      height: 40px;
      padding: 0 22px;
      border-radius: 999px;
      flex-shrink: 0;
      white-space: nowrap;
      background: linear-gradient(115deg, #dcb25e, #fff4ca 48%, #e8be6a);
      color: #131822;
      border: 0;
      font: 800 13px "Microsoft YaHei UI", sans-serif;
      letter-spacing: 0.04em;
      cursor: pointer;
      box-shadow: 0 10px 26px rgba(220, 178, 92, 0.38);
      transition: transform 0.15s ease, filter 0.15s ease;
    }
    .v38a-go:hover { transform: translateY(-1px) scale(1.02); filter: brightness(1.06); }

    .v38a-arena {
      position: relative;
      z-index: 6;
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .v38a-hud {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 7px 20px;
      background: rgba(6, 11, 20, 0.92);
      border-bottom: 1px solid rgba(224, 186, 108, 0.26);
    }
    .v38a-avatar-ring {
      width: 35px;
      height: 35px;
      border-radius: 50%;
      overflow: hidden;
      border: 2px solid #ecc672;
      background: #162236;
      box-shadow: 0 0 12px rgba(236, 198, 114, 0.32);
      flex-shrink: 0;
    }
    .v38a-avatar-ring img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .v38a-meters { display: flex; align-items: center; gap: 13px; flex: 1; min-width: 0; }
    .v38a-meter { display: flex; flex-direction: column; gap: 2.5px; width: 204px; flex-shrink: 0; }
    .v38a-mhead { display: flex; justify-content: space-between; gap: 6px; font: 700 10px monospace; white-space: nowrap; }
    .v38a-track {
      height: 8px;
      border-radius: 3px;
      background: rgba(255,255,255,0.10);
      transform: skewX(-14deg);
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.16);
    }
    .v38a-fill { height: 100%; width: 100%; transition: width 0.1s ease; }
    .v38a-fill.hp { background: linear-gradient(90deg, #28c2b4, #a0fcf0); }
    .v38a-fill.fv { background: linear-gradient(90deg, #cc9a3e, #ffeca8); }
    .v38a-fill.bs { background: linear-gradient(90deg, #dc434e, #ffa47c); }
    .v38a-relics { display: flex; align-items: center; gap: 4px; flex-wrap: nowrap; overflow: hidden; }
    .v38a-rbadge {
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(224, 186, 108, 0.18);
      border: 1px solid rgba(224, 186, 108, 0.54);
      font: 700 9.5px "Microsoft YaHei UI", sans-serif;
      color: #ffe9ae;
      white-space: nowrap;
    }
    .v38a-rbadge.evo {
      background: linear-gradient(90deg, rgba(84, 62, 22, 0.9), rgba(22, 48, 62, 0.9));
      border-color: #96faf0;
      color: #b8fff8;
    }
    .v38a-sbox {
      display: flex;
      align-items: center;
      gap: 9px;
      flex-shrink: 0;
      font: 800 13.5px monospace;
      color: #ffe7ac;
      white-space: nowrap;
    }
    .v38a-rank {
      padding: 2.5px 8.5px;
      border-radius: 6px;
      background: linear-gradient(135deg, #2b2215, #152236);
      border: 1px solid #ecc672;
      color: #fff1be;
      font: 900 12px "Microsoft YaHei UI", monospace;
      letter-spacing: 0.04em;
    }
    .v38a-rank.sss {
      background: linear-gradient(120deg, #e5b95c, #fff3c4 50%, #86f8ea);
      color: #101722;
      border-color: #fff;
      box-shadow: 0 0 14px rgba(236, 198, 114, 0.55);
    }
    .v38a-combo {
      padding: 2px 8.5px;
      border-radius: 999px;
      background: rgba(220, 182, 98, 0.22);
      border: 1px solid rgba(220, 182, 98, 0.60);
      color: #fff3c8;
      font: 800 11px monospace;
      transition: transform 0.11s cubic-bezier(0.2, 1.5, 0.4, 1);
    }

    .v38a-stage-wrap { position: relative; flex: 1; min-height: 0; overflow: hidden; background: #050a13; }
    #v38aGameCv { width: 100%; height: 100%; display: block; cursor: crosshair; }
    .v38a-warn-banner {
      position: absolute;
      left: 50%;
      top: 14px;
      transform: translateX(-50%);
      z-index: 9;
      padding: 5px 22px;
      border-radius: 999px;
      pointer-events: none;
      background: linear-gradient(90deg, rgba(112, 24, 34, 0.0), rgba(126, 26, 38, 0.92) 20%, rgba(126, 26, 38, 0.92) 80%, rgba(112, 24, 34, 0.0));
      border-block: 1px solid #ff9c84;
      color: #fff2d6;
      font: 800 12.5px "Microsoft YaHei UI", sans-serif;
      letter-spacing: 0.14em;
      text-shadow: 0 2px 8px rgba(0,0,0,0.8);
      white-space: nowrap;
    }

    .v38a-brawl-ui {
      position: absolute;
      inset: 0;
      z-index: 8;
      display: grid;
      grid-template-columns: clamp(372px, 36vw, 498px) 1fr;
      padding: 12px clamp(15px,3vw,56px);
      align-items: center;
      overflow: auto;
      background: linear-gradient(90deg, #040d1cd9, #08132754 54%, #0813270c);
    }
    .v38a-bag-card {
      padding: 15px 18px;
      border-radius: 16px;
      background: linear-gradient(145deg,#162a40f5,#081524f7 76%);
      border: 1px solid #c0def354;
      box-shadow: 0 14px 38px #01091580, inset 0 1px #ffe6b226;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 100%;
      overflow-y:auto;
    }
    .v38a-bag-card header, .v38a-bag-actions, .v38a-bag-info { display:flex; align-items:center; gap:6px; justify-content:space-between; }
    .v38a-bag-card header b { color:#ffe6ac; font-size:15px; }
    .v38a-bag-card header small { font:600 13px "Segoe UI","Microsoft YaHei UI",sans-serif; color:#a4fff4; }
    .v38a-bag-board {
      position:relative; width:min(100%,clamp(276px,calc((100vh - 400px) * 1.22),414px));
      aspect-ratio:276 / 220; flex:none; margin:0 auto; touch-action:none;
    }
    .v38a-bag-cells {
      position: absolute;
      inset: 0;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      grid-template-rows: repeat(4, 1fr);
      gap: 1.818% 1.449%;
    }
    .v38a-bcell {
      border-radius: 7px;
      border: 1px solid rgba(152, 192, 232, 0.22);
      background: rgba(255, 255, 255, 0.04);
      cursor: pointer;
      padding: 0;
      transition: background-color 0.12s ease, border-color 0.12s ease;
    }
    .v38a-bcell:hover, .v38a-bcell:focus-visible { border-color: #90faf0; background: #90faf01a; }
    .v38a-bcell[data-occupied] { cursor:grab; }
    .v38a-bag-art { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
    .v38a-spare-row { display:flex; align-items:center; gap:6px; min-height:35px; overflow-x:auto; padding:2px 0; }
    .v38a-spare-row:empty::after { content:"备用栏已空 · 再点选中的神兵可取下"; color:#a7bdd4; font-size:12px; }
    .v38a-bag-actions .v38a-opt { flex:1; font-size:12px; padding:6px 4px; }
    .v38a-bag-actions .v38a-opt:hover { background:#234057; }
    .v38a-bag-info { border-top:1px solid #99b7cc30; padding-top:9px; }
    #v38aBagHint { color:#a6eae6; font-size:12px; line-height:1.5; min-height:36px; white-space:pre-line; }
    #v38aBagHint[data-invalid] { color:#ffa296; }
    #v38aBtnBagFight { height:36px; padding:0 16px; font-size:13px; }
    .v38a-sitem {
      display:flex; align-items:center; gap:6px; touch-action:none; flex:none;
      padding: 4px 8px;
      border-radius: 7px;
      cursor: pointer;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.18);
      color: #dceaf9;
      font: 600 12px "Microsoft YaHei UI", sans-serif;
      white-space: nowrap;
    }
    .v38a-sitem.sel { border-color:#ecc672; background:#ecc67229; color:#fff5d0; }
    .v38a-sitem svg { width:22px; height:22px; }
    .v38a-gear-strip { display:flex; justify-content:center; align-items:center; height:38px; gap:10px; max-width:100%; }
    .v38a-gear-strip span {
      position:relative; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
      font-size:12px; padding:5px 6px 8px; color:#e5eef9; border-bottom:3px solid #364455;
    }
    .v38a-gear-strip i { position:absolute; left:0; bottom:0; height:3px; width:100%; transform-origin:left; }
    @media (max-height:740px) {
      .v38a-bag-card { padding:10px 13px; gap:6px; }
      .v38a-bag-info { padding-top:6px; }
    }

    .v38a-skip {
      position: absolute;
      right: 18px;
      top: 12px;
      z-index: 10;
      padding: 5px 13px;
      border-radius: 999px;
      background: rgba(8, 14, 26, 0.86);
      border: 1px solid #eac270;
      color: #ffeab4;
      font: 700 11px "Microsoft YaHei UI", sans-serif;
      cursor: pointer;
    }
    .v38a-foot {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      flex-wrap: nowrap;
      padding: 8px 18px;
      background: rgba(7, 12, 22, 0.94);
      border-top: 1px solid rgba(224, 186, 108, 0.24);
    }
    .v38a-abtn {
      height: 35px;
      padding: 0 13px;
      border-radius: 9px;
      white-space: nowrap;
      border: 1px solid rgba(138, 238, 230, 0.45);
      background: linear-gradient(145deg, rgba(24, 48, 68, 0.88), rgba(14, 26, 42, 0.95));
      color: #eaf9ff;
      font: 700 11.4px "Microsoft YaHei UI", sans-serif;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: all 0.12s ease;
    }
    .v38a-abtn:disabled { opacity: 0.48; cursor: not-allowed; }
    .v38a-abtn kbd {
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(0, 0, 0, 0.36);
      border: 1px solid rgba(255, 255, 255, 0.22);
      font: 700 9.5px monospace;
      color: #ffe7a8;
    }
    .v38a-abtn.gold {
      border-color: rgba(236, 198, 114, 0.78);
      background: linear-gradient(145deg, rgba(66, 48, 22, 0.94), rgba(32, 24, 16, 0.97));
      color: #ffecb8;
    }
    .v38a-abtn.pulse {
      animation: v38aPulse 0.38s ease-in-out infinite alternate;
      background: linear-gradient(135deg, #86f8ea, #d0fffa);
      color: #07222a;
      border-color: #fff;
    }
    .v38a-abtn.pulse kbd { background: rgba(8, 28, 36, 0.82); color: #9efaf0; }
    @keyframes v38aPulse { from { transform: scale(1); } to { transform: scale(1.04); } }

    .v38a-modal {
      position: absolute;
      inset: 0;
      z-index: 15;
      background: rgba(4, 8, 16, 0.82);
      backdrop-filter: blur(8px);
      display: grid;
      place-items: center;
    }
    .v38a-dlg {
      width: min(610px, 92%);
      border-radius: 18px;
      padding: 19px 23px;
      background: linear-gradient(145deg, rgba(18, 26, 42, 0.98), rgba(9, 14, 24, 0.99));
      border: 1px solid rgba(226, 188, 110, 0.66);
      box-shadow: 0 26px 68px rgba(0, 0, 0, 0.65);
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .v38a-dlg h4 { margin: 0; font-size: 20px; color: #ffebb6; }
    .v38a-dlg{max-height:96%;overflow:auto;overscroll-behavior:contain}
    .v38a-record{display:grid;gap:9px;padding:12px 14px;background:linear-gradient(105deg,#183443a3,#101e31);border:1px solid #528ca768;border-radius:11px;text-align:left;font:12px/1.35 "Microsoft YaHei UI",sans-serif;color:#cde4f5;font-variant-numeric:tabular-nums}
    .v38a-record>div{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .v38a-record b{color:#90efe3;font-size:13px}.v38a-record.pb b{color:#ffde96}
    .v38a-record i{height:4px;border-radius:4px;overflow:hidden;background:#334155}
    .v38a-record i:before{content:"";display:block;height:100%;width:var(--pct);background:linear-gradient(90deg,#50caba,#ffe3a1);transform-origin:left}
    .v38a-record.reveal i:before{animation:v38aCount .5s cubic-bezier(.2,.8,.2,1)}
    @keyframes v38aCount{from{transform:scaleX(0)}to{transform:scaleX(1)}}
    #v38aHeadSub[data-goal]{color:#aedcd7;letter-spacing:.03em;font-variant-numeric:tabular-nums}
    #v38aHeadSub[data-goal].paid{color:#ffdc91}
    .v38a-perks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .v38a-perk {
      padding: 11px 10px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(224, 186, 108, 0.38);
      color: #eff7ff;
      cursor: pointer;
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: 5px;
      transition: all 0.15s ease;
    }
    .v38a-perk:hover { transform: translateY(-3px); background: rgba(224, 186, 108, 0.22); border-color: #fae094; }
    .v38a-perk.evo { border-color: #92faf0; background: linear-gradient(145deg, rgba(46, 36, 18, 0.72), rgba(16, 44, 56, 0.72)); }
    .v38a-perk b { font-size: 12.8px; color: #ffe7a8; }
    .v38a-perk small { font-size: 10.8px; color: #c4d8f0; line-height: 1.42; }

    .v38a-pier-room {
      position: relative;
      z-index: 7;
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      background: #050c18;
    }
    .v38a-pier-frame { flex: 1; width: 100%; height: 100%; border: 0; display: block; background: #05080f; }
    .v38a-pier-status {
      padding: 2px 9px;
      border-radius: 999px;
      background: rgba(138, 246, 234, 0.12);
      border: 1px solid rgba(138, 246, 234, 0.36);
      color: #9efaf0;
      font: 700 10.5px "Microsoft YaHei UI", monospace;
    }
    @media (max-width: 1020px) {
      .v38a-hud { padding: 6px 14px; gap: 8px; }
      .v38a-meter { width: 150px; }
    }
    @media (max-height: 670px) {
      .v38a-go { height: 35px; padding: 0 18px; font-size: 12.5px; }
    }
    .v38a-arena[data-feel] .v38a-hud {
      padding: 9px clamp(14px, 2.2vw, 38px);
      background: linear-gradient(100deg,#0f2539,#0b182b 54%,#101b2b);
      border-color: #93cfec33;
      font-variant-numeric: tabular-nums;
    }
    [data-feel] .v38a-meters { gap: clamp(10px,1.5vw,24px); }
    [data-feel] .v38a-meter { flex: 0 1 clamp(166px,18vw,300px); min-width: 0; gap: 5px; }
    [data-feel] .v38a-mhead { font: 600 clamp(12px,.95vw,15px)/1.35 "Segoe UI","Microsoft YaHei UI",sans-serif; color:#c6d6e9; }
    [data-feel] .v38a-mhead b { color:#f5fbff; font-weight:650; font-variant-numeric:tabular-nums; }
    [data-feel] .v38a-mhead span { overflow:hidden; text-overflow:ellipsis; }
    [data-feel] .v38a-track { height:6px; border:0; transform:none; background:#304158; }
    [data-feel] .v38a-fill { transition:none; }
    [data-feel] .v38a-sbox { font:600 clamp(14px,1.12vw,18px) "Segoe UI","Microsoft YaHei UI",sans-serif; font-variant-numeric:tabular-nums; gap:clamp(8px,1.2vw,20px); }
    [data-feel] #v38aClockTxt { color:#d1e6f8; }
    [data-feel] #v38aScoreTxt { min-width:4em; text-align:right; }
    [data-feel] .v38a-combo { background:#112d3b; border-color:#7aebdf66; color:#b0fff2; font:650 12px "Segoe UI",sans-serif; }
    [data-feel] .v38a-relics { flex:1; flex-wrap:wrap; max-height:44px; gap:3px; }
    [data-feel] .v38a-rbadge { font-size:11px; font-weight:500; padding:1px 6px; }
    [data-feel] .v38a-foot { background:#0a1626; padding:10px 12px; gap:clamp(6px,1vw,16px); }
    [data-feel] .v38a-abtn { font-size:clamp(12px,1vw,15px); font-weight:600; height:38px; gap:8px; transition:background-color .16s; }
    [data-feel] .v38a-abtn kbd { font:600 12px "Segoe UI","Microsoft YaHei UI",sans-serif; padding:2px 7px; }
    [data-feel] .v38a-abtn:hover { border-color:#fff5cb; }
    [data-feel] .v38a-abtn.pulse { animation:none; background:#9ff3df; color:#092332; border-color:#dcfff5; box-shadow:0 0 14px #6bdaba30; }
    [data-feel] .v38a-abtn.pulse kbd { color:#cefff3; background:#164454; }
    [data-feel][data-quiet] :is(.v38a-abtn,.v38a-combo,.v38a-go,.v38a-bcell) { transition:none; transform:none!important; }
    @media (max-width:1050px) {
      [data-feel] .v38a-sbox { gap:6px; font-size:13px; }
      [data-feel] .v38a-meters { gap:9px; }
      [data-feel] .v38a-meter { flex:1; }
      [data-feel] .v38a-relics { display:none; }
      [data-feel] .v38a-abtn { padding:0 9px; gap:5px; }
    }
  `;

  let overlay = null;
  let els = {};
  let assetsPromise = null;
  let harborArt = null;
  let crabReady = false;
  const portraits = new Map();
  const actors = new Map();
  const actorLoads = new Map();
  let HEROES = [];

  let curMode = 'survivor';
  let heroA = 0;
  let heroB = 1, editSeat = 0;
  let curSkin = 'character_accent';
  let stageHarborBg = true;
  let poseIdx = 0;
  let poseAt = performance.now();
  let optIdx = 0;
  let juiceOn = true;
  let soundOn = true;
  let combat = null;
  function endCombat(){ combat?.destroy(); combat = null; }
  let lobbyRaf = 0;
  let rafId = 0;
  let gs = null;
  const held = new Set();

  let activePierKey = null;
  let activePierReady = false;
  let activePierLeaving = false;
  let activePierPaused = false;
  let activePierStartAt = 0;
  const reportPlaying = active => window.settingsAPI?.reportPlaying?.('arcade', active);
  let goalNoticeUntil=0,goalTimer=0,lastGoalSave=0;
  let pierLeaveTimer = 0;

  let trauma = 0;
  let shakeT = 0;
  let stopUntil = 0;
  let warnTimer = 0;
  const sparks = [];
  const popups = [];
  const ghosts = [];
  const slashBursts = [];
  const FEEL_MODES = new Set(['survivor', 'rhythm', 'spire', 'brawl', 'patrol']);
  const FX_LIMIT = { sparks: 112, slashes: 12, ghosts: 6, labels: 16, stopMs: 70, shakeX: 5, shakeY: 3 };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const unit = v => clamp(v, 0, 1);
  const TAU = Math.PI * 2;
  let comboTimer = 0;

  const disabledBlessings = new Set();

  function loadArcadeSave() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  let savedData = loadArcadeSave();
  let bests = { ...savedData.bests };
  savedData.career={...savedData.career};
  savedData.goals={...savedData.goals};

  function saveArcadeData() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...savedData,bests,curSkin,heroId:HEROES[heroA]?.id||'shorekeeper' }));
    } catch {}
  }

  function getRetention() {
    return window.ShoreRetention || null;
  }

  function getCrystals() {
    return getRetention()?.getState?.()?.crystals ?? 420;
  }

  function isBlessUnlocked(id) {
    const unlocked = getRetention()?.getState?.()?.unlockedBlessings;
    return Array.isArray(unlocked) && unlocked.includes(id);
  }

  function hasBless(id) {
    return isBlessUnlocked(id) && !disabledBlessings.has(id);
  }

  function pierStorageKey(key) {
    return `black-shores.pier.${key}.1`;
  }

  function readPierSaveRaw(key) {
    try {
      const current=localStorage.getItem(pierStorageKey(key));
      if (current!==null || key!=='overdrive' || localStorage.getItem(window.ArcadeArchive.legacySkip)) return current;
      // Earlier desktop builds stored the game profile directly in the file origin.
      // A direct, current-season slot can also come from a standalone session.
      const slots={};
      for (const name of ['overdrive.arena.profile.1','overdrive.arena.profile.1.bak']) {
        const value=localStorage.getItem(name);
        if(value)slots[name]=value;
      }
      return Object.keys(slots).length ? JSON.stringify({game:key,v:1,slots}) : null;
    } catch {
      return null;
    }
  }

  function readPierSaveObj(key) {
    try {
      return JSON.parse(readPierSaveRaw(key) || 'null') || {};
    } catch {
      return {};
    }
  }

  function pierSaveSubtitle(key, fallback) {
    const r = readPierSaveObj(key);
    if (slotGame(key)) {
      const slots = r.slots;
      if (!slots || r.game !== key) return fallback;
      try {
        if (key === 'tavern') {
          const names = ['长离','守岸人','爱弥斯','祀','达妮娅'];
          const loadSlot = name => { try { return JSON.parse(slots[name] || 'null'); } catch { return null; } };
          const prof = loadSlot('nightTide.harbor.3');
          const seat = loadSlot('nightTide.harbor.3.seat');
          const records = Array.isArray(prof?.records) ? prof.records.slice(0,names.length) : [];
          const found = records.filter(x => x?.found).length;
          const routeIndex = ['changli','shorekeeper','aemeath','si','denia'].indexOf(prof?.lastLetter);
          const route = routeIndex >= 0 && prof.letters?.[prof.lastLetter];
          const nights = Array.isArray(route?.h) ? Math.min(6, route.h.length) : -1;
          const later = nights === 6 && route.later?.[route.lastVisit ?? route.h[5]?.pick];
          const nextVisit = later?.done ? '第七夜已赴约' : later ? '第七夜进行中' : '第七夜待赴约';
          const story = nights < 0 ? '' : '剧情 · ' + names[routeIndex] + ' · ' +
            (nights === 6 ? nextVisit : '第 ' + (nights + 1) + ' 夜' + (route.seat ? '对饮中' : ''));
          const collection = '信物 ' + found + '/5';
          if (seat && !seat.winner && names[seat.g]) {
            return '暂存对局 · ' + names[seat.g] + ' · 第 ' + Number(seat.round || 1) + ' 巡' +
              (found ? ' · ' + collection : '') + (seat.mode === 'tour' ? ' · 连宴第 ' + (1 + Number(seat.seat || 0)) + ' 席' : '') + (story ? '　｜　' + story : '');
          }
          const played = records.reduce((sum,x) => sum + (Number(x?.n) || 0), 0);
          const wins = records.reduce((sum,x) => sum + (Number(x?.w) || 0), 0);
          const solved = Object.values(prof?.riddles || {}).filter(n => n === 1 || n === 2).slice(0,10).length;
          if (!played && !found && !prof?.tours && !prof?.chains && !solved) return story || fallback;
          return (story ? story + '　｜　' : '') + collection + ' · 已胜 ' + wins + '/' + played + ' 席' +
            (solved ? ' · 残局 ' + solved + '/10' : '') +
            (prof.tours ? ' · 连宴通关 ' + Number(prof.tours) + ' 次' : '') +
            (prof.chains > 1 ? ' · ' + Number(prof.chains) + ' 连胜' : '');
        }
        if (key === 'overdrive') {
          const profile=JSON.parse(slots['overdrive.arena.profile.1']);
          if (profile?.version===1) return '新远征 · 港口出发';
          const kills=Object.values(profile.history).reduce((n,h)=>n+(Number(h.kills)||0),0);
          const route=profile.campaign;
          const stage=route?.cleared===60?'全境收复':route?'远征 '+Number(route.cleared||0)+'/60':'地图 '+profile.unlocked.length+'/10';
          return stage+' · 击杀 '+kills.toLocaleString('zh-CN')+' · $'+Number(profile.money).toLocaleString('zh-CN');
        }
        if (key === 'blackice') {
          if (slots.cyber_zjh_mode_v2 === 'trial' && slots.cyber_zjh_trial_v2) {
            const t = JSON.parse(slots.cyber_zjh_trial_v2).trial;
            return '六门试炼 · 得分 ' + Number(t?.score || 0);
          }
          const game = JSON.parse(slots.cyber_zhajinhua_save_v1);
          return '第 ' + (1 + Number(game.currentVenue || 0)) + ' 桌 · 破甲熟练度 ' + Number(game.mastery || 0);
        }
        const game = JSON.parse(slots.cyber_pachinko_save_v2);
        return '已解锁 ' + Number(game.run.maxUnlockedFloor) + ' 层 · 累计投珠 ' + Number(game.telemetry.totalMarblesDropped || 0);
      } catch { return fallback; }
    }
    if (key === 'road' && r.save?.run) return '第 '+Number(r.save.run.day)+' 天 · 击杀 '+Number(r.save.run.kills)+' · 最佳 '+Number(r.best||0)+' 天';
    if (key === 'road' && r.best) return '个人最佳 '+Number(r.best)+' 天';
    if (key === 'tank' && r.scene) return `已入住 ${r.scene.population || 6} 只`;
    if (key === 'drill' && r.totalBlocks) return `累计采掘 ${r.totalBlocks} 块`;
    if (key === 'mint' && r.stageId) return `第 ${r.stageId} 关 · 连击 ${r.rushBest || 0}`;
    if (key === 'dust' && r.medals) return `实验 ${Object.values(r.medals).filter(Boolean).length} / 3`;
    if (key === 'legs' && r.laps) return `赛道 ${Number(r.index || 0) + 1} · 完赛 ${Object.keys(r.laps).length}/4`;
    if (key === 'timber' && r.trucksOwned) return `重卡 ${r.trucksOwned} 辆 · 委托 ${r.vip?.completedCount || 0}`;
    if (key === 'tribe' && r.wave) return `第 ${r.wave} 波 · 击败 ${r.totalKills || 0}`;
    if (key === 'spaceport') {
      const sp = r.data || r;
      if (Number.isFinite(sp.heat) || Number.isFinite(sp.cores)) {
        return `Heat ${Number(sp.heat || 0)} · 蓝图核心 ${Number(sp.cores || 0)}`;
      }
    }
    if (key === 'sisyphus' && (Number.isFinite(r.fury) || Number.isFinite(r.embers))) {
      return `Fury ${Number(r.fury || 0)} · 不朽火种 ${Number(r.embers || 0)}`;
    }
    if (key === 'frontier' && (Number.isFinite(r.threat) || Number.isFinite(r.singularities))) {
      return `Threat ${Number(r.threat || 0)} · 跃迁奇点 ${Number(r.singularities || 0)}`;
    }
    if (key === 'breeze' && (Number.isFinite(r.tide) || Number.isFinite(r.prosperity))) {
      return `Tide ${Number(r.tide || 0)} · 繁荣度 ${Math.floor(Number(r.prosperity || 0))}`;
    }
    if (key === 'zombie' && (Number.isFinite(r.outbreak) || Number.isFinite(r.maxWave) || Number.isFinite(r.wave))) {
      return `Outbreak ${Number(r.outbreak || 0)} · 第 ${Number(r.maxWave || r.wave || 1)} 波`;
    }
    if (key === 'pizza' && (Number.isFinite(r.rush) || Number.isFinite(r.stars) || Number.isFinite(r.day))) {
      return `Rush ${Number(r.rush || 0)} · 星章 ${Number(r.stars || 0)} · 第 ${Number(r.day || 1)} 天`;
    }
    if (key === 'cabin' && r.home?.ids?.length) {
      return '入住 ' + r.home.ids.length + ' 位 · 陪玩 ' + (Number(r.home.plays)||0) + ' 次';
    }
    if (key === 'cabin' && r.viewMode) {
      const vm = { full: '完整外观', cutaway: '剖面透视', exploded: '楼层拆解' }[r.viewMode] || '剖面透视';
      const lt = { day: '晨光', morning: '晨光', sunset: '日落', night: '夜景' }[r.lighting] || '日落';
      return `${vm} · ${r.maquetteMode ? '建构白模' : '实景材质'} · ${lt}`;
    }
    if (key === 'wall60' && r.state && !r.reset) {
      const d = Number(r.maxDepthM ?? r.state.maxDepthM ?? 0).toFixed(1);
      const cash = Math.floor(r.cash ?? r.state.coins ?? r.state.cash ?? 0);
      const mult = r.prestigeMult || r.state.prestigeMult || 1;
      return `最深掘进 ${d}m · $${cash.toLocaleString('zh-CN')}${mult > 1 ? ` · ${mult}周目` : ''}`;
    }
    if (key === 'catomino' && (Array.isArray(r.completed) || Array.isArray(r.won))) {
      const done = Array.isArray(r.completed) ? r.completed : r.won;
      const total = r.totalLevels || 11;
      const idx = Number.isInteger(r.levelIndex) ? r.levelIndex : (Number.isInteger(r.idx) ? r.idx : 0);
      const stage = idx === total ? '每日一箱' : `第 ${idx + 1} 关`;
      return `已通关 ${done.length} / ${total} 关 · ${stage}`;
    }
    return fallback;
  }

  function loadActorsScript() {
    if (window.IslandActors) return Promise.resolve(window.IslandActors);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL('../vendor/actors/actors.js', location.href).href;
      s.onload = () => (window.IslandActors ? resolve(window.IslandActors) : reject(new Error('IslandActors missing')));
      s.onerror = () => {
        s.remove();
        reject(new Error('Failed to load actors.js'));
      };
      document.head.appendChild(s);
    });
  }

  function buildHeroEntry(id, nameFallback, idx) {
    const preset = HERO_PRESETS[id];
    if (preset) return { id, ...preset };
    const tpl = CLASS_TEMPLATES[idx % CLASS_TEMPLATES.length];
    const palette = ['#90f6fc', '#ffe296', '#ffa6d2', '#a8efff', '#b8e8c8', '#cbb0ff'];
    return {
      id,
      name: nameFallback || id,
      role: `${tpl.label} · 共鸣`,
      col: palette[idx % palette.length],
      qName: '星轨共鸣斩',
      cls: tpl.cls,
      talent: tpl.desc,
    };
  }

  async function ensureHeroLoaded(id) {
    const IA = window.IslandActors;
    if (!IA || !id) return null;
    if (actors.has(id)) return actors.get(id);
    if (actorLoads.has(id)) return actorLoads.get(id);
    const p = (async () => {
      try {
        const ac = await IA.load(id);
        actors.set(id, ac);
        const h = HEROES.find((x) => x.id === id);
        if (h && !HERO_PRESETS[id]) {
          if (ac.colors?.[0]) h.col = ac.colors[0];
          if (ac.symbol) h.role = `${h.role.split(' · ')[0]} · ${ac.symbol}`;
          if (ac.motions?.[2]?.name) h.qName = ac.motions[2].name;
        }
        return ac;
      } catch {
        return null;
      } finally {
        actorLoads.delete(id);
      }
    })();
    actorLoads.set(id, p);
    return p;
  }

  async function ensurePortrait(id) {
    if (portraits.has(id)) return portraits.get(id);
    try {
      const src = await window.settingsAPI?.getPortrait?.(id);
      if (src) {
        portraits.set(id, src);
        return src;
      }
    } catch {}
    return null;
  }

  async function ensureAssetsLoaded() {
    if (assetsPromise) return assetsPromise;
    assetsPromise = (async () => {
      const IA = await loadActorsScript();
      const roster = Array.isArray(IA?.roster) && IA.roster.length
        ? IA.roster
        : Object.entries(HERO_PRESETS).map(([id, v]) => ({ id, name: v.name }));
      HEROES = roster.map((r, idx) => buildHeroEntry(r.id, r.name, idx));

      await Promise.all([
        (async () => {
          try {
            await IA.prepareEnemy?.();
            crabReady = true;
          } catch {}
        })(),
        (async () => {
          try {
            harborArt = await IA.harborArt?.();
          } catch {}
        })(),
      ]);

      if (savedData.curSkin && SKINS.some(([k]) => k === savedData.curSkin)) {
        curSkin = savedData.curSkin;
        IA.setWeaponSkin?.(curSkin);
      }

      await Promise.all([
        ensureHeroLoaded(HEROES[heroA]?.id),
        ensureHeroLoaded(HEROES[heroB]?.id),
      ]);

      // Warm portraits asynchronously for crisp circular roster buttons
      HEROES.forEach((h) => {
        ensurePortrait(h.id).then((src) => {
          if (!src || !overlay) return;
          const btn = els.heroBar?.querySelector(`[data-hid="${h.id}"]`);
          if (btn && !btn.querySelector('img')) {
            const crown = btn.querySelector('.v38a-hcrown');
            btn.textContent = '';
            const im = new Image();
            im.src = src;
            im.alt = h.name;
            btn.appendChild(im);
            if (crown) btn.appendChild(crown);
          }
        });
      });
    })();
    return assetsPromise;
  }

  // WebAudio Orchestral Arpeggio + Groove Synth
  let audioCtx = null;
  function playTone(freq = 523.25, dur = 0.16, type = 'triangle', vol = 0.08, slide = 0, shimmer = false) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(32, freq + slide), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur);
      if (shimmer) {
        const o2 = audioCtx.createOscillator();
        const g2 = audioCtx.createGain();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(freq * 2, t0);
        g2.gain.setValueAtTime(vol * 0.36, t0);
        g2.gain.exponentialRampToValueAtTime(0.0008, t0 + dur * 1.25);
        o2.connect(g2);
        g2.connect(audioCtx.destination);
        o2.start(t0);
        o2.stop(t0 + dur * 1.25);
      }
    } catch {}
  }

  // Art & VFX Helpers
  function drawGlow(ctx, x, y, r, hex, alpha = 0.45, scaleY = 1) {
    if (r <= 1 || alpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(1, scaleY);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, hex);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function paintCoastBg(ctx, w, h, night = false, alpha = 1, t = 0) {
    const c = window.IslandActors?.coast?.(night);
    if (!c) {
      ctx.fillStyle = '#081224';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    const hz = h * 0.65;
    ctx.drawImage(c, 0, 0, c.width, 740, 0, 0, w, hz);
    ctx.drawImage(c, 0, 740, c.width, c.height - 740, 0, hz, w, h - hz);
    ctx.fillStyle = 'rgba(255, 236, 178, 0.42)';
    for (let i = 0; i < 18; i++) {
      const mx = (i * 131 + t * (12 + (i % 4) * 5)) % w;
      const my = ((i * 73 - t * 9) % h + h) % h;
      ctx.beginPath();
      ctx.arc(mx, my, 1.1 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function paintHarborZone(ctx, w, h, zone = 2, alpha = 1, t = 0) {
    if (!harborArt?.port) return paintCoastBg(ctx, w, h, true, alpha, t);
    const a = harborArt.port;
    const r = [0.8, 0.68, 1][zone % 3];
    const o = Math.min(a.width * r, Math.max((w / Math.max(1, h)) * a.height, a.width * 0.29));
    const sx = (a.width - o) * [0, 0.46, 1][zone % 3];
    const hor = Math.round(h * 0.49);
    const ch = Math.min(461, Math.round((hor * o) / Math.max(1, w)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(a, sx, 461 - ch, o, ch, 0, 0, w, hor);
    ctx.drawImage(a, sx, 461, o, 384, 0, hor, w, h - hor);

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255, 232, 168, 0.18)';
    for (let i = 0; i < 22; i++) {
      const wx = (i * 89 + Math.sin(t * 2 + i) * 18) % w;
      const wy = hor - 3 - (i % 5) * 2.6;
      ctx.fillRect(wx, wy, 14 + (i % 4) * 8, 1.5);
    }
    ctx.fillStyle = 'rgba(156, 248, 238, 0.28)';
    for (let i = 0; i < 16; i++) {
      const mx = (i * 149 + t * 14) % w;
      const my = ((i * 83 - t * 11) % h + h) % h;
      ctx.beginPath();
      ctx.arc(mx, my, 1.3 + (i % 2) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(4, 10, 22, 0.36)');
    g.addColorStop(0.49, 'rgba(8, 20, 38, 0.08)');
    g.addColorStop(1, 'rgba(4, 9, 19, 0.52)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // Render the shore at pixel-art resolution. Reuse one surface between camera steps and tide ticks.
  let shoreFrame;
  function paintPixelIsland(ctx, w, h, t, scrollX = 0) {
    const px = Math.max(2, Math.round(h / 210));
    const width = Math.ceil(w / px), height = Math.ceil(h / px);
    const tick = Math.floor(t * 12), pan = Math.round(scrollX / px);
    if (!shoreFrame) shoreFrame = { surface: document.createElement('canvas') };
    const canvas = shoreFrame.surface;
    if (canvas.width !== width || canvas.height !== height || shoreFrame.tick !== tick || shoreFrame.pan !== pan) {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      shoreFrame.tick = tick;
      shoreFrame.pan = pan;
      drawShorePixels(canvas.getContext('2d'), width, height, tick, pan);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, 0, 0, w, h);
    ctx.restore();
  }

  function drawShorePixels(g, w, h, tick, pan) {
    const wrap = (x, span) => ((x % span) + span) % span;
    const box = (x, y, width, height, color) => {
      g.fillStyle = color;
      g.fillRect(Math.floor(x), Math.floor(y), width, height);
    };
    const gradient = (top, bottom, ...colors) => {
      const fill = g.createLinearGradient(0, top, 0, bottom);
      colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
      box(0, top, w, bottom - top, fill);
    };
    const horizon = Math.floor(h * 0.37), beach = Math.floor(h * 0.49), surf = Math.floor(h * 0.794);
    const sunX = Math.floor(w * 0.725), sunY = Math.floor(h * 0.215);
    gradient(0, horizon, '#202d58', '#586496', '#d3888c', '#ffd493');
    const noise = i => wrap(Math.sin(127.1 * i + 31.7) * 43758.55, 1);
    for (let i = 0; i < 52; i++) {
      const x = noise(i) * w, y = noise(i + 99) * sunY;
      box(x, y, 1, 1, i % 5 ? '#fff3ce6b' : '#fff3cecf');
      if (i % 17 === 0) {
        box(x - 1, y, 3, 1, '#fff3ce56');
        box(x, y - 1, 1, 3, '#fff3ce56');
      }
    }
    drawGlow(g, sunX, sunY, 52, '#ffad63', 0.32);
    for (let y = -13; y <= 13; y++) {
      const radius = Math.round(Math.sqrt(182 - y * y));
      box(sunX - radius, sunY + y, radius * 2 + 1, 1, y < 6 ? '#fff3bf' : '#ffdfa3');
    }
    for (let i = 0; i < 15; i++) {
      const x = wrap(noise(i + 45) * w - pan * 0.09 - tick * 0.024, w + 95) - 55;
      const y = Math.floor(h * 0.09 + i * 37 % Math.floor(h * 0.23));
      const len = 13 + i * 13 % 38;
      const color = y > sunY ? '#d5908b' : '#9480a2';
      box(x, y, len, 2, color);
      box(x + 5, y - 2, Math.ceil(len / 2), 2, color);
      box(x - 7, y + 2, len + 9, 1, '#ffcea291');
      box(x + len + 6, y + 1, 6, 1, '#ffcea27d');
    }
    for (let i = 0; i < 5; i++) {
      const x = wrap(w * 0.47 + i * 11 - pan * 0.15 + tick * 0.19, w);
      const y = h * 0.19 - i * 2 + Math.sin(i * 5 + tick * 0.08) * 3;
      const wing = Math.sin(tick * 0.22 + i * 2) > 0 ? 1 : -1;
      box(x - 2, y - wing, 2, 1, '#353651');
      box(x, y, 1, 1, '#353651');
      box(x + 1, y - wing, 2, 1, '#353651');
    }
    for (let layer = 0; layer < 2; layer++) {
      g.fillStyle = layer ? '#384d6c' : '#706685';
      g.beginPath();
      g.moveTo(0, horizon);
      for (let x = 0; x < w; x += 2) {
        const u = x + pan * (layer ? 0.37 : 0.18);
        const ridge = Math.sin(u * 0.036 + layer * 4) * 6 + Math.cos(u * 0.113) * 2 + Math.sin(u * 0.287);
        const y = horizon - Math.max(0, Math.floor((layer ? 3 : 9) + ridge));
        g.lineTo(x, y); g.lineTo(x + 2, y);
      }
      g.lineTo(w, horizon);
      g.fill();
    }
    gradient(horizon, beach + 5, '#f4b786', '#8199a2', '#375e75');
    box(0, horizon, w, 1, '#ffdfa2');
    for (let i = 0; i < 75; i++) {
      box(wrap(noise(i) * w - pan * 0.42, w), horizon + i * 13 % (beach - horizon), 2 + i % 13, 1, '#c7d5d663');
    }
    for (let i = 0; i < beach - horizon; i++) {
      const r = Math.floor(5 + (Math.sin(i * 9 + tick * 0.26) + 1) * 10);
      box(sunX - r + Math.sin(i + tick * 0.17) * 8, horizon + i, 2 * r, 1, i % 3 ? '#ffe6a8ae' : '#ffbd76ba');
    }

    // A staggered headland, a lantern tower and a broken viaduct move independently of the sky.
    const cape = wrap(w * 0.16 + 90 - pan * 0.62, w + 180) - 90;
    const base = horizon + 7;
    const cliff = i => Math.max(1, Math.round((48 - Math.abs(i + 13) * 0.84) * 0.48 + 2 * Math.sin(i * 0.22)));
    for (let i = -82; i <= 48; i += 2) {
      const rock = cliff(i);
      box(cape + i, base - rock, 2, rock, '#203956');
      box(cape + i, base - rock, 2, 2, '#39616b');
      if (i % 8 === 0) box(cape + i, base - rock + 3, 1, Math.ceil(rock / 2), '#304b62');
    }
    const towerY = base - 18;
    box(cape - 6, towerY - 23, 12, 25, '#1a2b46');
    box(cape - 5, towerY - 22, 6, 22, '#66576a');
    box(cape + 2, towerY - 22, 3, 22, '#c48877');
    box(cape - 7, towerY - 10, 14, 4, '#863f50');
    box(cape - 8, towerY - 24, 16, 3, '#162b46');
    box(cape - 5, towerY - 32, 10, 8, '#25314f');
    box(cape - 3, towerY - 31, 7, 6, '#ffefab');
    box(cape, towerY - 31, 1, 6, '#bf765c');
    for (let i = 0; i < 5; i++) box(cape - 7 + i, towerY - 32 - i, 15 - 2 * i, 1, '#182740');
    box(cape, towerY - 42, 1, 7, '#1b2c46');
    box(cape + 1, towerY - 42, 6, 3, '#e18269');
    drawGlow(g, cape, towerY - 28, 12, '#ffc063', 0.44);
    for (let i = 0; i < 6; i++) {
      const offset = -12 - i * 9;
      const x = cape + offset;
      const roof = base - cliff(offset) - 4;
      box(x - 3, roof, 7, 8, '#162f47');
      box(x - 2, roof + 2, 1, 2, '#ffd08a');
      box(x - 4, roof - 1, 9, 2, '#61384e');
      box(x - 2, roof - 2, 5, 1, '#c28168');
    }
    const bridge = wrap(w * 0.92 - pan * 0.4 + 35, w + 110) - 35;
    for (let i = 0; i < 5; i++) {
      const x = bridge + i * 15;
      box(x, horizon - 11, 4, 14, '#293952');
      box(x - 1, horizon - 12, 6, 3, '#293952');
      if (i !== 1) box(x, horizon - 13, 15, 2, '#293952');
      if (i % 2 === 0) box(x + 1, horizon - 18, 2, 6, '#293952');
    }

    gradient(beach, surf + 5, '#977567', '#c79776', '#d8a97b', '#ad7965');
    for (let i = 0; i < 175; i++) {
      const x = wrap(i * 83 - pan, w), y = beach + (i * 53 % (surf - beach));
      box(x, y, 1 + (i % 6), 1, i % 3 ? '#8d665443' : '#ffe3ac6e');
      if (i % 13 === 0) box(x - 2, y + 1, 8, 1, '#8259645c');
    }
    gradient(surf, h, '#65a6a0', '#346784', '#162e53');
    for (let x = 0; x < w; x += 2) {
      const p = x + pan;
      const top = beach + Math.round(2 * Math.sin(p * 0.049) + Math.cos(p * 0.18));
      box(x, beach - 5, 2, top - beach + 6, '#426b7e');
      box(x, top - 2, 2, 3, '#76a0a0');
      box(x, top + 1, 2, 2, '#fee0a7ac');
      const edge = surf + Math.round(2.4 * Math.sin(p * 0.06) + 1.6 * Math.cos(p * 0.17 + tick * 0.1));
      box(x, surf - 5, 2, edge - surf + 5, '#9c776a');
      box(x, edge, 2, 9, '#6da4a1');
      box(x, edge, 2, 2, '#ffe2b6');
      box(x, edge + 5 + Math.round(Math.sin(p * 0.1 + tick * 0.19) * 2), 2, 1, '#b9e3ca');
    }
    for (let i = 0; i < 99; i++) {
      const x = wrap(noise(i + 170) * w - 1.4 * pan + Math.sin(i + tick * 0.16) * 2, w);
      const y = surf + 10 + (i * 17 % Math.max(1, h - surf - 10));
      box(x, y, 1 + i % 11, 1, Math.abs(x - sunX) < 28 ? '#ffe3a3ab' : '#8ed6d16b');
    }
    for (let i = 0; i < 12; i++) {
      const x = wrap(noise(i + 29) * (w + 28) - pan * 1.58, w + 28) - 14, y = h - (i * 31 % 16);
      const size = 3 + (i * 7 % 9);
      box(x - size, y, size * 2, 2, '#65a19e');
      box(x - size + 1, y - 4, size * 2 - 2, 5, '#142945');
      box(x - 2, y - 6, size, 2, '#21334c');
      box(x - 1, y - 6, size - 2, 1, '#b58071');
    }
  }

  function drawWarden(ctx, f, t) {
    const x = f.x;
    const y = f.y;
    const scale = (f.h || 98) / 100;
    const face = f.face || -1;
    const hurt = f.hurt || 0;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 7, 18, 0.62)';
    ctx.beginPath();
    ctx.ellipse(x, y, 34 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!harborArt?.wardens) {
      ctx.fillStyle = '#e06048';
      ctx.beginPath();
      ctx.arc(x, y - 35 * scale, 22 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    const tex = f.hitArt || harborArt.wardens;
    const cell = (idx, dx, dy, dw, dh) =>
      ctx.drawImage(tex, (idx % 3) * 512, Math.floor(idx / 3) * 512, 512, 512, dx, dy, dw, dh);
    const wind = f.wind || 0;
    const swing = f.swing || 0;
    const broken = f.broken ? 1 : 0;

    ctx.translate(x, y);
    ctx.scale(-face * scale, scale);
    if (hurt > 0.15) ctx.filter = `brightness(${1 + hurt * 1.45})`;

    if (f.kind === 1) {
      ctx.translate(0, -44 + 6 * Math.sin(t * 3.6 + (f.seed || 0)) + hurt * 4);
      ctx.rotate(0.08 * Math.sin(t * 3) - 0.16 * swing);
      cell(5, -54, -52, 108, 108);
      if (wind > 0.05) {
        const g = ctx.createRadialGradient(-11, -14, 0, -11, -14, 15 + wind * 24);
        g.addColorStop(0, '#fff7c8');
        g.addColorStop(0.45, 'rgba(234, 113, 255, 0.78)');
        g.addColorStop(1, 'rgba(234, 113, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(-11, -14, 15 + wind * 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const isBoss = f.kind === 2;
    const u = wind * wind * (3 - 2 * wind);
    const bob = Math.abs(Math.sin(f.walk || t * 4));
    ctx.translate(hurt * 7 - swing * 10, 2.8 * bob);
    ctx.rotate(0.08 * u + 0.09 * hurt - 0.11 * swing - 0.18 * broken);
    cell(isBoss ? 0 : 3, -52, -102, 105, 105);

    const gx = (isBoss ? -28 : -24) - 5 * swing - 2 * u;
    const gy = (isBoss ? -38 : -29) - 6 * u + 4 * swing;
    const wy = isBoss ? 92 : 80;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate((isBoss ? -0.55 : -0.94) + u * 1.08 - swing * (isBoss ? 1.32 : 1.08) - broken * 1.12);
    cell(isBoss ? 1 : 4, -wy * 0.5, -wy * 0.813, wy, wy);
    ctx.restore();

    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(0.24 + u * 0.2);
    cell(2, -13, -15, 31, 31);
    ctx.restore();
    ctx.restore();

    if (hurt > 0.35) drawGlow(ctx, x, y - 42 * scale, 48 * scale, '#ffe89c', hurt * 0.42);
  }

  // Tint the sprite sheet once. A crowded wave shouldn't run a canvas filter per body and weapon.
  let hitArt;
  function struckWarden(ctx, f, t, motion) {
    const hit = motion ? unit(f.hurt || 0) : 0;
    if (hit > 0.68 && !hitArt && harborArt?.wardens) {
      const sheet = harborArt.wardens;
      hitArt = document.createElement('canvas');
      hitArt.width = sheet.width;
      hitArt.height = sheet.height;
      const g = hitArt.getContext('2d');
      g.drawImage(sheet, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = '#fff8eaba';
      g.fillRect(0, 0, sheet.width, sheet.height);
    }
    // Recoil is visual only. Attacks and collisions still use the original foot position.
    const kick = Math.sign(f.vx || -f.face) * (f.boss ? 4 : 8) * hit * (2 - hit);
    drawWarden(ctx, { ...f, x: f.x + kick, hurt: 0, hitArt: hit > 0.68 ? hitArt : null }, t);
  }

  function facet(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r);
    ctx.beginPath();
    ctx.moveTo(0, -1.55);
    ctx.lineTo(0.89, -0.14);
    ctx.lineTo(0, 1.32);
    ctx.lineTo(-0.89, -0.14);
    ctx.closePath();
    ctx.lineWidth = 0.28;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b1d35';
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#13204388';
    ctx.beginPath();
    ctx.moveTo(-0.89, -0.14);
    ctx.lineTo(0, 1.32);
    ctx.lineTo(0.89, -0.14);
    ctx.lineTo(0.09, 0.22);
    ctx.fill();
    ctx.fillStyle = '#fffeeccc';
    ctx.beginPath();
    ctx.moveTo(0, -1.55);
    ctx.lineTo(-0.89, -0.14);
    ctx.lineTo(0.09, 0.22);
    ctx.fill();
    ctx.strokeStyle = '#fff8dd';
    ctx.lineWidth = 0.09;
    ctx.stroke();
    ctx.restore();
  }

  function badge(ctx, text, x, y, color, size = 12) {
    ctx.save();
    ctx.font = `600 ${size}px "Segoe UI","Microsoft YaHei UI",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.ceil(ctx.measureText(text).width) + 22;
    ctx.fillStyle = '#071426e8';
    ctx.strokeStyle = color + '85';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - size / 2 - 6, w, size + 12, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function afterimages(ctx, actor, st, rDt, height) {
    ctx.save();
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i];
      g.t += rDt;
      if (g.t >= g.d) {
        ghosts.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = (1 - g.t / g.d) ** 2 * 0.42;
      actor?.draw(ctx, 0, st.t - g.t, { x: g.x, y: g.y, height, facing: g.face, lean: 0.9,
        jump: g.phase == null ? undefined : 1, jumpPhase: g.phase, effects: false, weaponSkin: curSkin });
    }
    ctx.restore();
  }

  function drawSculptedBlade(ctx, k, x, y, rot, color = '#8ef8ec', scale = 1.35, glow = false) {
    if (glow) drawGlow(ctx, x, y, 18 * scale, color, 0.28);
    const path = BLADE_PATHS[k % BLADE_PATHS.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#121b30';
    ctx.lineWidth = 2.4;
    ctx.stroke(path);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = 'rgba(18, 30, 58, 0.46)';
    ctx.fillRect(-8, -26, 8, 26);
    ctx.translate(1, 0);
    ctx.strokeStyle = '#fff8dc';
    ctx.lineWidth = 1.5;
    ctx.stroke(path);
    ctx.restore();
    ctx.strokeStyle = '#121b30';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 6.5);
    ctx.stroke();
    ctx.strokeStyle = '#f4c86a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0.8);
    ctx.lineTo(0, 6.2);
    ctx.stroke();
    ctx.strokeStyle = '#121b30';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-5.2, 0);
    ctx.lineTo(5.2, 0);
    ctx.stroke();
    ctx.strokeStyle = '#ffe296';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.fillStyle = '#fff9e2';
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function remember(list, item, limit) {
    if (list.length >= limit) list.shift();
    list.push(item);
  }

  function syncArenaMotion(st) {
    const motion = allowEffects();
    if (st.motion === motion) return;
    st.motion = motion;
    els.arenaPane.toggleAttribute('data-quiet', !motion);
    if (!motion) {
      trauma = shakeT = stopUntil = 0;
      sparks.length = ghosts.length = slashBursts.length = 0;
      if (st.pickups) st.pickups.length = 0;
      if (st.mode === 'rhythm') st.poseHold = 0;
      els.comboPill.style.transform = 'scale(1)';
    }
  }

  // A hit holds the pose, never the note highway. Small simultaneous hits share one impulse.
  function fireJuice(tr = 0.35, freezeMs = 45, x = 0, y = 0, col = '#ffe5a0', n = 12, slashAng = null) {
    const local = FEEL_MODES.has(gs?.mode);
    const rhythm = gs?.mode === 'rhythm';
    if (local) {
      if (!allowEffects() || ![x, y, tr, freezeMs, n].every(Number.isFinite)) return;
      if (!rhythm) {
        if (!trauma) shakeT = 0;
        trauma = Math.max(trauma, unit(tr));
        if (freezeMs > 0) stopUntil = Math.max(stopUntil, performance.now() + Math.min(freezeMs, FX_LIMIT.stopMs));
      }
      n = clamp(Math.floor(n), 0, Math.min(36, FX_LIMIT.sparks - sparks.length));
    } else if (juiceOn) {
      trauma = Math.min(1.0, trauma + tr);
      if (freezeMs > 0) stopUntil = Math.max(stopUntil, performance.now() + freezeMs);
    }
    if (Number.isFinite(slashAng)) {
      const slash = { x, y, a: slashAng, col, t: 0, d: rhythm ? 0.13 : 0.22 };
      if (local) remember(slashBursts, slash, FX_LIMIT.slashes);
      else slashBursts.push(slash);
    }
    for (let i = 0; i < n; i++) {
      const a = rhythm ? Math.PI + (Math.random() - 0.5) * 2.9 : Math.random() * TAU;
      const sp = 70 + Math.random() * 220;
      sparks.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 42, t: 0,
        d: (rhythm ? 0.16 : 0.26) * (1 + Math.random()), col,
        s: 2.2 + Math.random() * 3.2,
      });
    }
  }

  function cameraOffset(st) {
    if (!st.motion || trauma <= 0 || st.mode === 'rhythm') return [0, 0];
    const gain = trauma * trauma * (st.mode === 'spire' ? 0.48 : 1);
    return [FX_LIMIT.shakeX * gain * Math.cos(shakeT), FX_LIMIT.shakeY * gain * Math.sin(shakeT * 1.23)];
  }

  function addPopup(txt, x, y, col = '#ffe8a8', big = false) {
    const label = { txt, x, y, col, big, t: 0, d: 0.8 };
    if (!FEEL_MODES.has(gs?.mode)) return popups.push(label);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    for (let i = popups.length - 1; i >= 0; i--) {
      const old = popups[i];
      if (old.t < 0.42 && Math.abs(old.x - x) < 66 && Math.abs(old.y - label.y) < 22 && label.y > 44) label.y -= 22;
    }
    remember(popups, label, FX_LIMIT.labels);
  }

  function showWarning(msg) {
    if (!els.warnBanner) return;
    els.warnBanner.textContent = msg;
    els.warnBanner.hidden = false;
    warnTimer = 2.6;
    playTone(196, 0.26, 'sawtooth', 0.08, -40);
  }

  const comboGrade=c=>c>=30?'SSS · 绝响':c>=20?'SS · 破妄':c>=12?'S · 流金':c>=6?'A · 锋鸣':'B · 起势';
  function setCombo(c) {
    if (!els.comboPill || !els.rankBadge) return;
    if (gs) gs.maxCombo = Math.max(gs.maxCombo || 0, c);
    els.comboPill.textContent = `${c} COMBO`;
    const local = FEEL_MODES.has(gs?.mode);
    const animate = c > 0 && (!local || allowEffects());
    if (local) clearTimeout(comboTimer);
    els.comboPill.style.transform = animate ? (local ? 'scale(1.08)' : 'scale(1.22)') : 'scale(1)';
    if (animate) comboTimer = setTimeout(() => {
      if (els.comboPill) els.comboPill.style.transform = 'scale(1)';
    }, 105);
    const grade=comboGrade(c);
    els.rankBadge.textContent = grade;
    els.rankBadge.classList.toggle('sss', c >= 20);
  }

  function mountDom() {
    if (overlay) return;
    const style = document.createElement('style');
    style.id = 'v38ArcadeStyles';
    style.textContent = ARCADE_CSS;
    document.head.appendChild(style);

    overlay = document.createElement('section');
    overlay.id = 'v38ArcadeOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '黑海岸星海游乐场');
    overlay.hidden = true;
    overlay.innerHTML = `
      ${Gallery.markup}
      <div class="v38a-arena" id="v38aArenaPane" hidden>
        <div class="v38a-hud">
          <div class="v38a-avatar-ring"><img id="v38aHudAvatar" alt="" /></div>
          <div class="v38a-meters">
            <div class="v38a-meter">
              <div class="v38a-mhead"><span id="v38aM1K">共鸣生命</span><b id="v38aM1V">150 / 150</b></div>
              <div class="v38a-track"><div class="v38a-fill hp" id="v38aM1F"></div></div>
            </div>
            <div class="v38a-meter">
              <div class="v38a-mhead"><span id="v38aM2K">星海奥义</span><b id="v38aM2V">65%</b></div>
              <div class="v38a-track"><div class="v38a-fill fv" id="v38aM2F"></div></div>
            </div>
            <div class="v38a-meter" id="v38aM3Box" hidden>
              <div class="v38a-mhead"><span id="v38aM3K">深渊首领</span><b id="v38aM3V">100%</b></div>
              <div class="v38a-track"><div class="v38a-fill bs" id="v38aM3F"></div></div>
            </div>
            <div class="v38a-relics" id="v38aRelicTray"></div>
          </div>
          <div class="v38a-sbox">
            <span class="v38a-rank" id="v38aRankBadge">B · 起势</span>
            <span class="v38a-combo" id="v38aComboPill">0 COMBO</span>
            <span id="v38aClockTxt">48.0s</span>
            <span id="v38aScoreTxt">0 分</span>
          </div>
        </div>

        <div class="v38a-stage-wrap">
          <canvas id="v38aGameCv"></canvas>
          <div class="v38a-warn-banner" id="v38aWarnBanner" hidden></div>

          <div class="v38a-brawl-ui" id="v38aBrawlOverlay" hidden>
            <div class="v38a-bag-card">
              <header>
                <b id="v38aBagRoundTxt"></b>
                <small id="v38aBagPowerTxt"></small>
              </header>
              <div class="v38a-bag-board">
                <div class="v38a-bag-cells" id="v38aBagGrid" role="group" aria-label="五列四行神兵星盘"></div>
                <canvas class="v38a-bag-art" id="v38aBagArtCv" width="552" height="440" aria-hidden="true"></canvas>
              </div>
              <div class="v38a-bag-actions">
                <button type="button" class="v38a-opt" id="v38aBtnBagRot">旋转 (R)</button>
                <button type="button" class="v38a-opt" id="v38aBtnBagAuto">自动排阵</button>
                <button type="button" class="v38a-opt" id="v38aBtnBagShop">锻造 −10 币</button>
              </div>
              <div class="v38a-spare-row" id="v38aBagSpare" role="group" aria-label="备用神兵"></div>
              <div class="v38a-bag-info">
                <small id="v38aBagHint" role="status"></small>
                <button type="button" class="v38a-go" id="v38aBtnBagFight">开战演武</button>
              </div>
            </div>
            <div style="pointer-events:none"></div>
          </div>

          <button type="button" class="v38a-skip" id="v38aBtnSkipFilm" hidden>跳过宽银幕终式 ›</button>
          <div class="v38a-modal" id="v38aDlgOverlay" hidden>
            <div class="v38a-dlg" id="v38aDlgCard"></div>
          </div>
        </div>

        <div class="v38a-foot" id="v38aFootControls"></div>
      </div>

      <div class="v38a-pier-room" id="v38aPierPane" hidden>
        <iframe class="v38a-pier-frame" id="v38aPierFrame" sandbox="allow-scripts allow-pointer-lock" allow="accelerometer; gyroscope" title="游乐场游戏" tabindex="0"></iframe>
      </div>
    `;
    document.body.appendChild(overlay);

    const q = (id) => overlay.querySelector('#' + id);
    els = {
      btnClose: q('v38aBtnClose'),
      btnBack: q('v38aBtnBack'),
      headTitle: q('v38aHeadTitle'),
      headSub: q('v38aHeadSub'),
      runTabs: q('v38aRunTabs'),
      crysCount: q('v38aCrysCount'),
      btnPierPause: q('v38aBtnPierPause'),
      pierStatus: q('v38aPierStatus'),
      btnAudio: q('v38aBtnAudio'),
      btnJuice: q('v38aBtnJuice'),
      modeDeck: q('v38aModeDeck'),
      lobbyPane: q('v38aLobbyPane'),
      lobbyCv: q('v38aLobbyCv'),
      heroTag: q('v38aHeroTag'),
      btnStageBg: q('v38aBtnStageBg'),
      poseTag: q('v38aPoseTag'),
      talentPill: q('v38aTalentPill'),
      poseBar: q('v38aPoseBar'),
      heroBar: q('v38aHeroBar'),
      weaponStrip: q('v38aWeaponStrip'),
      bSub: q('v38aBSub'),
      bTitle: q('v38aBTitle'),
      bRec: q('v38aBRec'),
      bFeats: q('v38aBFeats'),
      blessBar: q('v38aBlessBar'),
      bOpts: q('v38aBOpts'),
      bCtrl: q('v38aBCtrl'),
      btnGo: q('v38aBtnGo'),
      pierStrip: q('v38aPierStrip'),
      studio3dStrip: q('v38aStudio3dStrip'),
      arenaPane: q('v38aArenaPane'),
      hudAvatar: q('v38aHudAvatar'),
      m1K: q('v38aM1K'),
      m1V: q('v38aM1V'),
      m1F: q('v38aM1F'),
      m2K: q('v38aM2K'),
      m2V: q('v38aM2V'),
      m2F: q('v38aM2F'),
      m3Box: q('v38aM3Box'),
      m3K: q('v38aM3K'),
      m3V: q('v38aM3V'),
      m3F: q('v38aM3F'),
      relicTray: q('v38aRelicTray'),
      rankBadge: q('v38aRankBadge'),
      comboPill: q('v38aComboPill'),
      clockTxt: q('v38aClockTxt'),
      scoreTxt: q('v38aScoreTxt'),
      gameCv: q('v38aGameCv'),
      warnBanner: q('v38aWarnBanner'),
      brawlOverlay: q('v38aBrawlOverlay'),
      bagRoundTxt: q('v38aBagRoundTxt'),
      bagPowerTxt: q('v38aBagPowerTxt'),
      bagGrid: q('v38aBagGrid'),
      bagArtCv: q('v38aBagArtCv'),
      btnBagRot: q('v38aBtnBagRot'),
      btnBagAuto: q('v38aBtnBagAuto'),
      btnBagShop: q('v38aBtnBagShop'),
      bagSpare: q('v38aBagSpare'),
      bagHint: q('v38aBagHint'),
      btnBagFight: q('v38aBtnBagFight'),
      btnSkipFilm: q('v38aBtnSkipFilm'),
      dlgOverlay: q('v38aDlgOverlay'),
      dlgCard: q('v38aDlgCard'),
      footControls: q('v38aFootControls'),
      pierPane: q('v38aPierPane'),
      pierFrame: q('v38aPierFrame'),
    };

    const POSE_DEFS = [['待机', 0], ['三连斩', 1], ['突进技', 2], ['终式分镜', 3], ['胜利', 5]];
    POSE_DEFS.forEach(([lbl, mIdx], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'v38a-pose' + (i === 0 ? ' on' : '');
      b.textContent = lbl;
      b.onclick = () => {
        closeSheet();
        poseIdx = mIdx;
        syncPose(i);
        poseAt = performance.now();
        els.poseTag.textContent = `演武舞台 · ${lbl}`;
        [...els.poseBar.children].forEach((c, ci) => c.classList.toggle('on', ci === i));
      };
      els.poseBar.appendChild(b);
    });

    SKINS.forEach(([id, lbl]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.skin = id;press(b,id===curSkin);
      b.className = 'v38a-wbtn' + (id === curSkin ? ' on' : '');
      b.textContent = lbl;
      b.onclick = () => {
        curSkin = id;
        window.IslandActors?.setWeaponSkin?.(id);
        saveArcadeData();
        poseIdx = 1;
        poseAt = performance.now();
        els.weaponStrip.querySelectorAll('.v38a-wbtn').forEach((el) => {el.classList.toggle('on',el===b);press(el,el===b)});
      };
      els.weaponStrip.appendChild(b);
    });

    bindGallery();
    els.btnClose.onclick = () => closeOverlay();
    els.btnBack.onclick = () => {
      if (activePierKey) requestPierExit();
      else leaveRun();
    };
    els.btnPierPause.onclick = () => {
      if (!activePierKey || !activePierReady) return;
      activePierPaused = !activePierPaused;
      reportPlaying(!activePierPaused && !activePierLeaving);
      els.pierFrame.contentWindow?.postMessage(
        { channel: PIER_CHANNEL, kind: activePierPaused ? 'pause' : 'resume' },
        '*'
      );
      els.btnPierPause.textContent = activePierPaused ? '继续' : '暂停';
      if (!activePierPaused) els.pierFrame.contentWindow?.focus();
    };
    els.btnSkipFilm.onclick = () => {
      if (gs?.film) gs.film.t = gs.film.dur;
    };

    bindBrawlButtons();
    bindArenaInputs();
  }

  function syncCrystalCount() {
    if (els.crysCount) els.crysCount.textContent = String(getCrystals());
  }

  function showCabinetGoal(key){
    const goal=progression.goals[key];
    const node=els.headSub;
    if(!goal||activePierKey!==key)return;
    node.dataset.goal=key;
    node.title=goal.hint+' 未完成的进度下次继续。';
    if(performance.now()<goalNoticeUntil)return;
    node.classList.remove('paid');
    const at=Number.isSafeInteger(savedData.goals[key])?savedData.goals[key]%goal.target:0;
    node.textContent=goal.title+' '+at+'/'+goal.target+'　·　集满 +18 辉晶';
  }
  function cabinetAction(key,action){
    const step=progression.contribution(key,action,savedData.goals[key]);
    if(!step||!activePierReady||activePierPaused||activePierLeaving||document.hidden)return;
    savedData.goals[key]=step.progress;
    const now=performance.now();
    if(step.earned||key!=='pachinko'||now-lastGoalSave>1000){saveArcadeData();lastGoalSave=now}
    if(step.earned){
      const result=getRetention()?.recordArcadeResult?.({mode:'pier:'+key,score:0});
      if(result?.ok){
        syncCrystalCount();
        goalNoticeUntil=now+2200;
        els.headSub.textContent='目标达成　+'+(result.earnedCrystals+result.contractBonus+result.fullClearBonus)+' 辉晶';
        els.headSub.classList.add('paid');
        clearTimeout(goalTimer);
        goalTimer=setTimeout(()=>showCabinetGoal(key),2240);
      }
    }
    showCabinetGoal(key);
  }

  const Gallery=window.ArcadeGallery;
  const $arc=id=>overlay.querySelector('#'+id);
  let browsingPier=false, curSection='action', selectedPier=WORKSHOP_PIER[0][0], selectedStudio3d=STUDIO3D_PIER[0][0], lastTab='crew', drawerFocus=null, prevFocus=null;
  let stageKey='',lastFrame=0, runRevision=0, openRevision=0;
  const reduced=()=>document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const arenaMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const allowEffects = () => juiceOn && document.documentElement.dataset.motion !== 'off' && !arenaMedia?.matches;
  const titleOf=m=>m.name.replace(/\+$/,'');
  const press=(b,on)=>b.setAttribute('aria-pressed',String(on));

  function syncSettings(){
    if (slotGame(activePierKey) && activePierReady) {
      els.pierFrame.contentWindow?.postMessage({channel:PIER_CHANNEL,kind:'options',game:activePierKey,soundOn,juiceOn},'*');
      if (!activePierPaused) els.pierFrame.contentWindow?.focus();
    }
    if(activePierKey==='road'&&activePierReady){els.pierFrame.contentWindow?.postMessage({channel:PIER_CHANNEL,kind:'roadOptions',soundOn,juiceOn},'*');els.pierFrame.contentWindow?.focus()}
    const label=(b,tip,icon,on)=>{
      b.title=tip;b.setAttribute('aria-label',tip);press(b,on);b.innerHTML=Gallery.icon(icon);
    };
    label(els.btnAudio,soundOn?'关闭游戏音效':'开启游戏音效',soundOn?'sound':'mute',soundOn);
    label(els.btnJuice,juiceOn?'减弱震屏与顿帧':'恢复震屏与顿帧',juiceOn?'shake':'soft',juiceOn);
    els.btnStageBg.innerHTML=Gallery.icon('stage')+'切换场景';
    els.btnStageBg.title=stageHarborBg?'切换至海岸':'切换至港口';
  }
  function syncPose(index=0){
    [...els.poseBar.children].forEach((b,i)=>press(b,i===index));
    const show=index===3;
    overlay.classList.toggle('ar-film',show);$arc('arEndPose').hidden=!show;
    if(show)$arc('arEndPose').focus({preventScroll:true});
  }
  function resetDemo(){
    poseIdx=0;poseAt=performance.now();syncPose();
  }
  function closeSheet(restore=true){
    const shade=$arc('arShade');
    if(shade.hidden)return false;
    shade.hidden=true;
    overlay.querySelectorAll(':scope > [inert]').forEach(n=>n.inert=false);
    if(restore&&drawerFocus?.isConnected)drawerFocus.focus({preventScroll:true});
    drawerFocus=null;return true;
  }
  function showSheet(page){
    const shade=$arc('arShade');
    if(shade.hidden){
      drawerFocus=document.activeElement;
      [...overlay.children].forEach(n=>{if(n!==shade)n.inert=true});
    }
    const kit=page==='crew'||page==='loadout';
    if(kit)lastTab=page;if(page==='loadout')buildBlessings();
    $arc('arKitTabs').hidden=!kit;
    const activeGuideTitle = browsingPier
      ? (PIER.find(p => p[0] === (curSection === 'studio3d' ? selectedStudio3d : selectedPier))?.[1] || '')
      : titleOf(MODES.find(m => m.id === curMode));
    $arc('arDrawerName').textContent=kit?'出战整备':page==='guide'?activeGuideTitle+' · 玩法说明':'动作预览';
    $arc('arDrawer').dataset.page=page;
    $arc('arKitBody').querySelectorAll('[data-body]').forEach(b=>b.hidden=b.dataset.body!==page);
    $arc('arKitTabs').querySelectorAll('button').forEach(b=>press(b,b.dataset.kit===page));
    $arc('arDone').hidden=page==='poses';
    shade.hidden=false;$arc('arKitBody').scrollTop=0;
    const target=page==='crew'?(curMode==='tactics'?$arc('arPair').children[editSeat]:els.heroBar.querySelector('.on')):page==='loadout'?els.weaponStrip.querySelector('.on'):page==='poses'?els.poseBar.firstElementChild:$arc('arDone');
    (target||$arc('arDismiss')).focus({preventScroll:true});
    if(page==='crew')target?.scrollIntoView({block:'nearest'});
  }
  function selectGame(key,focus=false){
    const pier=PIER.some(p=>p[0]===key);
    const s3d=isStudio3dKey(key);
    browsingPier=pier;
    curSection=s3d?'studio3d':pier?'workshop':'action';
    if(s3d)selectedStudio3d=key;
    else if(pier)selectedPier=key;
    else if(key!==curMode){curMode=key;optIdx=editSeat=0;if(key==='tactics')restorePair()}
    resetDemo();
    refreshBrief();
    if(focus)(s3d?els.studio3dStrip:pier?els.pierStrip:els.modeDeck).querySelector('.active')?.focus({preventScroll:true});
  }
  function bindGallery(){
    syncSettings();
    $arc('arFiles').onclick=()=>window.ArcadeFiles.open();
    window.ArcadeFiles.updateBadge();
    $arc('arSections').onclick=e=>{
      const b=e.target.closest('button');
      if(b?.id==='tsArcadeHall'){window.ShoreHall.open('all');return}
      if(!b||!b.dataset.section)return;
      const sec=b.dataset.section;
      selectGame(sec==='action'?curMode:sec==='studio3d'?selectedStudio3d:selectedPier);
    };
    $arc('arKitTabs').onclick=e=>{const btn=e.target.closest('button');if(btn)showSheet(btn.dataset.kit)};
    $arc('arDismiss').onclick=$arc('arDone').onclick=()=>closeSheet();
    $arc('arShade').onclick=e=>{if(e.target===$arc('arShade'))closeSheet()};
    $arc('arRules').onclick=()=>showSheet('guide');
    $arc('arSetup').onclick=()=>showSheet(lastTab);
    $arc('arIdentity').onclick=()=>showSheet('crew');
    $arc('arPair').querySelectorAll('[data-seat]').forEach((b,i)=>b.onclick=()=>{editSeat=i;refreshHeroCaption()});
    $arc('arShowPose').onclick=()=>showSheet('poses');
    $arc('arEndPose').onclick=resetDemo;
    overlay.querySelectorAll('[data-crew]').forEach(b=>b.onclick=()=>chooseHero((heroA+Number(b.dataset.crew)+HEROES.length)%HEROES.length));
    els.btnJuice.onclick=()=>{juiceOn=!juiceOn;syncSettings();
      if (FEEL_MODES.has(gs?.mode)) syncArenaMotion(gs);
      if(activePierKey==='cabin')els.pierFrame.contentWindow?.postMessage({channel:PIER_CHANNEL,kind:'gentle',value:!juiceOn},'*');
    };
    els.btnAudio.onclick=()=>{soundOn=!soundOn;syncSettings()};
    els.btnStageBg.onclick=()=>{stageHarborBg=!stageHarborBg;syncSettings()};
    $arc('arPetCats').onclick=()=>openPierGame('catomino','液体猫咪 3D · 互动版',true);
    els.btnGo.onclick=()=>browsingPier?openPierGame(curSection==='studio3d'?selectedStudio3d:selectedPier):launchMode(curMode);
    window.addEventListener('keydown',event=>{
      if(document.getElementById('havenDialog')?.open||overlay.hidden||event.metaKey||event.altKey||event.ctrlKey||els.lobbyPane.hidden)return;
      if(event.key==='Escape')return;
      if(!$arc('arShade').hidden){
        if(event.key==='Tab'){
          const list=[...$arc('arDrawer').querySelectorAll('button:not(:disabled)')].filter(b=>b.offsetWidth);
          if((!event.shiftKey&&document.activeElement===list.at(-1))||(event.shiftKey&&document.activeElement===list[0])){
            event.preventDefault();list[event.shiftKey?list.length-1:0].focus();
          }
        }
        return;
      }
      if(overlay.classList.contains('ar-film'))return;
      const sign=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0;
      if(!sign)return;
      event.stopImmediatePropagation();event.preventDefault();
      if(event.target.closest('#v38aBOpts')){
        const opts=Array.from(els.bOpts.children),b=opts[(optIdx+opts.length+sign)%opts.length];
        b?.click();b?.focus();return;
      }
      const ids=curSection==='studio3d'?STUDIO3D_PIER.map(p=>p[0]):curSection==='workshop'?WORKSHOP_PIER.map(p=>p[0]):MODES.map(m=>m.id);
      const curKey=curSection==='studio3d'?selectedStudio3d:curSection==='workshop'?selectedPier:curMode;
      const key=ids[(ids.indexOf(curKey)+sign+ids.length)%ids.length];
      selectGame(key,true);
    },true);
  }
  function buildModes(){
    if(els.modeDeck.childElementCount)return;
    const tile=(key,title,i,deckKind='action',subtitle='')=>{
      const pier=deckKind!=='action';
      const b=document.createElement('button');b.type='button';b.className=pier?'v38a-pbtn':'v38a-mcard';
      b.dataset[pier?'pier':'mode']=key;b.dataset.game=key;
      if(deckKind==='studio3d'){
        const genre=Gallery.info[key]?.[0]||'3D 空间';
        b.innerHTML=Gallery.cover(key,i)+'<span class="ar-3d-tag">'+genre+'</span><b>'+title+'</b><small>'+subtitle+'</small><i></i>';
      }else{
        const label=key==='pachinko'?'<span class="ar-wide-name">赛博</span>深井弹珠机':title;
        b.setAttribute('aria-label',title);
        b.innerHTML=Gallery.cover(key,i)+'<b>'+label+'</b><i></i>';
      }
      b.onclick=()=>selectGame(key);
      (deckKind==='studio3d'?els.studio3dStrip:deckKind==='workshop'?els.pierStrip:els.modeDeck).append(b);
    };
    MODES.forEach((m,i)=>{
      tile(m.id,titleOf(m),i,'action');
      const rt=document.createElement('button');
      rt.type='button';rt.dataset.mode=m.id;rt.className='v38a-rtab';rt.textContent=titleOf(m);
      rt.onclick=()=>{if(m.id!==curMode)launchMode(m.id)};
      els.runTabs.append(rt);
    });
    els.pierStrip.style.setProperty('--pier-count', String(WORKSHOP_PIER.length));
    els.studio3dStrip.style.setProperty('--studio3d-count', String(STUDIO3D_PIER.length));
    WORKSHOP_PIER.forEach(([id,n],i)=>tile(id,n,i,'workshop'));
    STUDIO3D_PIER.forEach(([id,n,desc],i)=>tile(id,n,i+7,'studio3d',desc));
  }
  function restorePair(){
    if(!Array.isArray(savedData.team)||savedData.team.length!==2)return;
    const [a,b]=savedData.team.map(id=>HEROES.findIndex(h=>h.id===id));
    if(a<0||b<0||a===b)return;
    heroA=a;heroB=b;
    ensureHeroLoaded(HEROES[a].id).then(refreshHeroCaption);
    ensureHeroLoaded(HEROES[b].id);
  }
  function chooseHero(i){
    if(i<0||!HEROES[i])return;
    const second=curMode==='tactics'&&editSeat===1&&!$arc('arShade').hidden;
    if(second){if(i===heroA)heroA=heroB;heroB=i}
    else {if(i===heroB)heroB=heroA;heroA=i}
    if(curMode==='tactics')savedData.team=[HEROES[heroA].id,HEROES[heroB].id];
    saveArcadeData();
    ensureHeroLoaded(HEROES[heroA]?.id).then(refreshHeroCaption);
    if(curMode==='tactics')ensureHeroLoaded(HEROES[heroB]?.id).then(refreshHeroCaption);
    resetDemo();buildHeroes();
  }
  function buildHeroes(){
    if(!els.heroBar||!HEROES.length)return;
    const dual=curMode==='tactics';
    if(dual)ensureHeroLoaded(HEROES[heroB]?.id);
    if(!els.heroBar.children.length){
      HEROES.forEach((h,i)=>{
        const b=document.createElement('button');b.type='button';
        b.className='v38a-hbtn';b.dataset.hid=h.id;
        b.setAttribute('aria-label',h.name);
        const portrait=portraits.get(h.id);
        if(portrait){const im=new Image();im.src=portrait;im.alt=h.name;b.append(im)}
        else b.textContent=h.name[0];
        b.onclick=()=>chooseHero(i);els.heroBar.append(b);
      });
    }
    [...els.heroBar.children].forEach((b,i)=>{
      const h=HEROES[i],crown=!!getRetention()?.hasCrown?.(h.id);
      press(b,i===heroA||dual&&i===heroB);
      b.title=h.name+' · '+h.role+(crown?' · 已获王冠':'');
      b.classList.toggle('on',i===heroA);b.classList.toggle('sub',dual&&i===heroB);
      if(crown&&!b.querySelector('.v38a-hcrown'))b.insertAdjacentHTML('beforeend','<span class="v38a-hcrown">★</span>');
      if(!crown)b.querySelector('.v38a-hcrown')?.remove();
    });
    $arc('arPickHint').textContent=dual?'先选队员位置，再点头像。选择已出战的队员可交换顺序。':'这里的出战选择不会改变桌面主宠。';
    refreshHeroCaption();
  }
  function refreshHeroCaption(){
    const h=HEROES[heroA];
    if(!h||!els.heroTag)return;
    const dual=curMode==='tactics',partner=HEROES[heroB];
    const name=dual?h.name+'  +  '+partner.name:h.name;
    const subtitle=dual?'出战队伍':h.role;
    els.heroTag.innerHTML='<b>'+name+'</b><small>'+subtitle+'</small>';
    els.talentPill.textContent=h.name+' · '+h.qName+'　'+h.talent;
    const pair=$arc('arPair'),info=$arc('arCrewInfo');pair.hidden=!dual;
    if(dual){
      [...pair.children].forEach((b,i)=>{const m=i?partner:h;press(b,i===editSeat);b.textContent=(i?'02　':'01　')+m.name});
      const m=editSeat?partner:h;info.textContent=m.qName+'  ·  '+TideOrder.skill(m).desc;
    }else info.innerHTML='<strong>'+name+'</strong><span>'+h.qName+'  ·  '+h.talent+'</span>';
    const im=$arc('arPortrait');
    const update=src=>{if(h===HEROES[heroA]){im.hidden=!src;if(src&&im.getAttribute('src')!==src)im.src=src}};
    if(portraits.has(h.id))update(portraits.get(h.id));else ensurePortrait(h.id).then(update);
  }
  function refreshBrief(){
    if(!els.bSub||!HEROES.length)return;
    buildModes();syncCrystalCount();
    const s3d=curSection==='studio3d';
    const pier=browsingPier,key=s3d?selectedStudio3d:pier?selectedPier:curMode;
    const m=MODES.find(x=>x.id===curMode)||MODES[0], p=PIER.find(x=>x[0]===key);
    const idx=s3d?STUDIO3D_PIER.findIndex(x=>x[0]===key):pier?WORKSHOP_PIER.findIndex(x=>x[0]===key):MODES.indexOf(m);
    const [kind,summary,guide,keys,opts]=Gallery.info[key];
    overlay.dataset.section=curSection;
    overlay.style.setProperty('--ar-tint',Gallery.sky[key][2]);
    els.modeDeck.hidden=curSection!=='action';
    els.pierStrip.hidden=curSection!=='workshop';
    els.studio3dStrip.hidden=curSection!=='studio3d';
    overlay.querySelectorAll('#arSections button').forEach(b=>press(b,b.dataset.section===overlay.dataset.section));
    overlay.querySelectorAll('[data-game]').forEach(b=>{
      const active=b.dataset.game===key;
      press(b,active);b.classList.toggle('active',active);
    });
    els.runTabs.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.mode===curMode));
    const hasGuide=Boolean(guide&&Array.isArray(keys));
    $arc('arRules').hidden=!hasGuide;
    $arc('arSetup').hidden=$arc('arCast').hidden=$arc('arSceneTools').hidden=els.bOpts.hidden=els.lobbyCv.hidden=pier;
    $arc('arStudioArt').hidden=!pier;
    if(pier&&stageKey!==key)$arc('arStudioArt').innerHTML=Gallery.cover(key,s3d?idx+7:idx,true);
    if(stageKey!==key){
      stageKey=key;
      if(!reduced()){
        overlay.querySelector('.ar-info').animate([{opacity:.1,transform:'translateX(10px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
        (pier?$arc('arStudioArt'):els.lobbyCv).animate([{opacity:.55},{opacity:1}],{duration:260,easing:'ease-out'});
      }
    }
    els.bSub.innerHTML=Gallery.icon(s3d?'cube':'gem')+'<span>'+String(idx+1).padStart(2,'0')+'</span><i></i>'+kind;
    els.bTitle.textContent=pier?p[1]:titleOf(m);
    $arc('arSynopsis').textContent=summary;
    let score=Number(bests[curMode]);
    els.bRec.innerHTML=Gallery.icon(s3d?'cube':pier?'casual':'award')+'<span></span>';
    els.bRec.lastElementChild.textContent=pier?pierSaveSubtitle(key,p[2]):Number.isFinite(score)?'个人最佳  '+score.toLocaleString('zh-CN')+' 分':'暂无个人纪录';
    $arc('arPetCats').hidden=key!=='catomino';
    els.btnGo.innerHTML=key==='tavern'?'推门入席'+Gallery.icon('next'):key==='overdrive'?'进入战场'+Gallery.icon('next'):key==='catomino'?'挑战装箱'+Gallery.icon('next')
      : key==='spaceport'?'进入基地'+Gallery.icon('next'):key==='sisyphus'?'踏上山麓'+Gallery.icon('next'):key==='frontier'?'前往发射台'+Gallery.icon('next'):key==='breeze'?'登上小岛'+Gallery.icon('next'):key==='zombie'?'进入前哨'+Gallery.icon('next'):key==='pizza'?'推门开窑'+Gallery.icon('next')
      : (s3d?(key==='cabin'?'进入家园':'进入 3D 空间'):pier?'进入游戏':'开始挑战')+Gallery.icon('next');
    if(hasGuide){
      els.bFeats.textContent=guide+(slotGame(key)?' '+progression.goals[key].hint:'');
      els.bCtrl.innerHTML=keys.map(([k,v])=>'<div><kbd>'+k+'</kbd><span>'+v+'</span></div>').join('');
    }
    if(els.talentPill)els.talentPill.hidden=pier;
    if(pier)return;
    if(optIdx>=m.opts.length)optIdx=0;
    els.bOpts.replaceChildren();
    m.opts.forEach((op,i)=>{
      const b=document.createElement('button');b.type='button';b.title=op;
      b.textContent=opts[i];press(b,i===optIdx);
      if(curMode==='rhythm')b.insertAdjacentHTML('beforeend','<small>'+[112,128,144][i]+' BPM</small>');
      b.onclick=()=>{optIdx=i;[...els.bOpts.children].forEach((c,j)=>press(c,i===j))};
      els.bOpts.append(b);
    });
    buildBlessings();buildHeroes();
  }


  function buildBlessings() {
    if (!els.blessBar) return;
    while (els.blessBar.children.length > 1) els.blessBar.lastChild.remove();
    $arc('arTip').textContent='可用辉晶 '+getCrystals()+'　·　赐福解锁后可随时启用或停用。';
    BLESS_DEFS.forEach((bl) => {
      const unlocked = isBlessUnlocked(bl.id);
      const active = unlocked && !disabledBlessings.has(bl.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.bless = bl.id;
      b.className = 'v38a-bless' + (active ? ' on' : '');
      const label=bl.short.replace(/^✦ /,'').split(' (')[0], detail=curMode==='tactics'?({b_magnet:'初始战技点 +1',b_aegis:'生命 +35，护盾 +20',b_surge:'初始能量 +25，充能 +25%'})[bl.id]:bl.short.slice(bl.short.indexOf('(')+1,-1);
      b.innerHTML='<span><b>'+label+'</b><small>'+detail+'</small></span><em>'+(unlocked?(active?'已启用':'已停用'):Gallery.icon('lock')+bl.cost+' 辉晶')+'</em>';
      b.setAttribute('aria-label',label+' '+(unlocked?(active?'已启用':'已停用'):bl.cost+' 辉晶解锁'));
      if(unlocked)press(b,active);
      b.onclick = () => {
        if (!unlocked) {
          if(getCrystals()<bl.cost){$arc('arTip').textContent='还差 '+(bl.cost-getCrystals())+' 辉晶';return}
          if(!b.hasAttribute('data-confirm')){
            buildBlessings();
            const pending=els.blessBar.querySelector('[data-bless="'+bl.id+'"]');
            pending.setAttribute('data-confirm','');pending.querySelector('em').textContent='确认解锁';
            $arc('arTip').textContent='解锁「'+label+'」将消耗 '+bl.cost+' 辉晶，再点一次确认。';
            pending.focus();return;
          }
          const res = getRetention()?.selectOrUnlockBlessing?.(bl.id);
          if (res?.ok) {
            playTone(783.99, 0.14, 'triangle', 0.09, 220, true);
          } else {
            playTone(196, 0.1, 'sawtooth', 0.05);
          }
        } else if (disabledBlessings.has(bl.id)) {
          disabledBlessings.delete(bl.id);
        } else {
          disabledBlessings.add(bl.id);
        }
        syncCrystalCount();
        buildBlessings();
      };
      els.blessBar.appendChild(b);
    });
  }

  function tickLobby(now) {
    if (!overlay || overlay.hidden || els.lobbyPane.hidden) {
      lobbyRaf = 0;
      return;
    }
    const frameGap=reduced()&&!poseIdx?150:32;
    if (!document.hidden && !document.documentElement.hasAttribute('data-ts-view') && !browsingPier && HEROES.length && now-lastFrame>=frameGap) {
      lastFrame=now;
      const cv = els.lobbyCv;
      const w = cv.clientWidth || 480;
      const h = cv.clientHeight || 200;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext('2d');
      const acA = actors.get(HEROES[heroA]?.id);
      const elapsed = (now - poseAt) * 0.001;
      const t = reduced() ? 0 : now * 0.001;

      if (acA && poseIdx === 3) {
        acA.scene(ctx, 3, elapsed);
        if (elapsed > (acA.motions[3]?.duration || 4.5)) {
          resetDemo();
          els.poseTag.textContent = '待机';
          [...els.poseBar.children].forEach((c, ci) => c.classList.toggle('on', ci === 0));
        }
      } else {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const ground=h*.789, scale=Math.min(h,w*.57),dual=curMode==='tactics';
        const cx=w*(dual?.51:.574);
        ctx.fillStyle='#0c1727';ctx.fillRect(0,0,w,h);
        if(!stageHarborBg)paintCoastBg(ctx,w,h,true,1,t);
        else if(curMode==='patrol')paintPixelIsland(ctx,w,h,t,t*13);
        else if(curMode==='spire'||curMode==='rhythm')paintCoastBg(ctx,w,h,curMode==='rhythm',1,t);
        else paintHarborZone(ctx,w,h,curMode==='harbor'?0:curMode==='brawl'?1:2,1,t);
        ctx.save();
        ctx.globalCompositeOperation='screen';ctx.globalAlpha=.16;ctx.fillStyle=Gallery.sky[curMode][1];ctx.fillRect(0,0,w,h);
        ctx.globalAlpha=.9;
        const halo=ctx.createRadialGradient(cx,ground-scale*.3,0,cx,ground-scale*.3,scale*.44);
        halo.addColorStop(0,Gallery.sky[curMode][2]+'75');halo.addColorStop(1,'#498bff00');
        ctx.fillStyle=halo;ctx.fillRect(0,0,w,h);
        ctx.translate(cx,ground);ctx.scale(1,.15);ctx.rotate(t*.18);
        for(let n=0;n<3;n++){
          ctx.strokeStyle=n===1?'#ffeab599':'#c5f3ff96';ctx.lineWidth=n===1?4:1.5;
          ctx.setLineDash(n===2?[1.4,6]:n?[scale*.3,16]:[]);
          ctx.beginPath();ctx.arc(0,0,scale*(.153+n*.012),0,Math.PI*2);ctx.stroke();
        }
        ctx.restore();
        if (acA) {
          if (poseIdx > 0 && elapsed > (acA.motions[poseIdx]?.duration || 1.4) + 0.25) {
            resetDemo();
            els.poseTag.textContent = '待机';
            [...els.poseBar.children].forEach((c, ci) => c.classList.toggle('on', ci === 0));
          }
          drawGlow(ctx,cx,ground-scale*.28,scale*.31,HEROES[heroA].col,.2);
          acA.draw(ctx, poseIdx, reduced()&&!poseIdx?0:elapsed, { x: cx, y: ground, height: scale*(dual?.46:.552), facing: 1, weaponSkin: curSkin });
          if (curMode === 'tactics') {
            actors.get(HEROES[heroB]?.id)?.draw(ctx, 0, t + 0.8, {
              x:w*.665,y:ground-7,height:scale*.412,
              facing: 1,
              weaponSkin: curSkin,
            });
            drawWarden(ctx,{kind:2,x:w*.873,y:ground,h:scale*.384,face:-1},t);
          } else {
            drawWarden(
              ctx,
              {
                kind: curMode==='rhythm'||curMode==='spire'?1:curMode==='brawl'?0:2,
                x: w*.823, y: ground, h: scale*.455,
                face: -1,
                wind: 0.5 + 0.5 * Math.sin(t * 2.5),
              },
              t
            );
          }
        }
      }
    }
    lobbyRaf = requestAnimationFrame(tickLobby);
  }

  // Workshop and studio game host (Exact `black-shores.pier.v1` postMessage protocol!)
  function computePierAwards() {
    return {
      crystal: (readPierSaveObj('drill').veinBest || 0) >= 3,
      coin: (readPierSaveObj('mint').rushBest || 0) >= 8,
    };
  }

  function cabinRoster() {
    const snap = window.__BS_CONTROL__?.getSnapshot();
    const current = snap?.current || {};
    const entries = (snap?.characters || []).filter(c => c.builtin);
    const pref = [current.character,current.buddyEnabled && current.buddyCharacter];
    const ordered = [...new Set([...pref, ...entries.map(c=>c.id)])]
      .map(id=>entries.find(c=>c.id===id)).filter(Boolean);
    const rev=runRevision;
    for(const c of ordered){
      ensurePortrait(c.id).then(src => {
        if(src && rev===runRevision && activePierKey==='cabin')
          els.pierFrame.contentWindow?.postMessage({channel:PIER_CHANNEL,kind:'homeFace',id:c.id,src},'*');
      });
    }
    return ordered.map(({id,name,gameName})=>({id,name,gameName}));
  }

  function requestPierExit() {
    if (!activePierKey) return;
    if (activePierLeaving && slotGame(activePierKey)) return;
    clearTimeout(pierLeaveTimer);
    if (!activePierReady || activePierLeaving) {
      finishPierExit();
      return;
    }
    activePierLeaving = true;
    reportPlaying(false);
    if (activePierKey==='overdrive') {
      els.btnPierPause.disabled=true;
      els.pierStatus.textContent='正在保存';
    }
    els.pierFrame.contentWindow?.postMessage({ channel: PIER_CHANNEL, kind: 'leave' }, '*');
    pierLeaveTimer = setTimeout(() => {
      if (activePierKey!=='overdrive') return finishPierExit();
      activePierLeaving = exitAfterSave = false;
      els.pierStatus.textContent='保存未确认，点击大厅重试';
      els.btnPierPause.disabled=true;
    }, activePierKey === 'dust' ? 9000 : 3000);
  }

  function finishPierExit() {
    reportPlaying(false);
    clearTimeout(pierLeaveTimer);
    const playedSec = activePierStartAt ? (Date.now() - activePierStartAt) / 1000 : 0;
    const finishedKey = activePierKey;
    activePierKey = null;
    activePierReady = false;
    activePierLeaving = false;
    activePierPaused = false;
    activePierStartAt = 0;
    if (els.pierFrame) els.pierFrame.src = 'about:blank';
    clearTimeout(goalTimer);goalNoticeUntil=0;
    if(progression.goals[finishedKey])saveArcadeData();
    if (finishedKey && !progression.goals[finishedKey] && playedSec >= 8) {
      getRetention()?.recordArcadeResult?.({
        characterId: HEROES[heroA]?.id || 'shorekeeper',
        score: Math.round(900 + playedSec * 25),
        mode: `pier:${finishedKey}`,
        maxCombo: 0,
      });
    }
    stopArena();
    if (directLibraryRun) exitAfterSave=true;
    if (finishedKey && !exitAfterSave) els.btnGo.focus({preventScroll:true});
    if (exitAfterSave) {
      exitAfterSave = false;
      closeOverlay();
    }
  }

  window.addEventListener('message', (ev) => {
    if (!activePierKey || !els.pierFrame || ev.source !== els.pierFrame.contentWindow) return;
    const d = ev.data;
    if (!d || d.channel !== PIER_CHANNEL) return;
    const key = activePierKey;
    if(d.kind==='progress'&&!slotGame(key)){
      if(progression.goals[key]&&typeof d.action==='string')cabinetAction(key,d.action);
      return;
    }
    if (slotGame(key)) {
      if (d.game !== key) return;
      if(d.kind==='progress'){
        if(typeof d.action==='string')cabinetAction(key,d.action);
        return;
      }
      if (d.kind === 'pierResume') {
        if (activePierPaused && !activePierLeaving) els.btnPierPause.click();
        return;
      }
    }
    if (key === 'tavern' && d.kind === 'expand' && !activePierLeaving) {
      overlay.classList.toggle('road-wide', d.value === true);
      els.pierFrame.contentWindow?.focus();
      return;
    }
    if (key === 'overdrive') {
      if (d.kind==='unavailable') { els.pierStatus.textContent='载入失败'; return; }
      if (d.kind==='entered')return;
      if (d.kind==='expand' && !activePierLeaving) {
        overlay.classList.toggle('road-wide',d.value===true);
        return;
      }
      if (d.kind==='pierPause') {
        if (activePierReady && !activePierPaused && !activePierLeaving) els.btnPierPause.click();
        return;
      }
    }
    if (key === 'cabin') {
      if (d.kind === 'homeAsset' && typeof d.id === 'string') {
        const id = d.id, rev = runRevision;
        const character = window.__BS_CONTROL__?.getSnapshot()?.characters?.find(c => c.builtin && c.id === id);
        if (!character) return;
        Promise.all([window.settingsAPI.getHomeMesh(id), window.settingsAPI.getModel(id)])
          .then(([mesh,pack]) => {
            if (activePierKey !== 'cabin' || runRevision !== rev || activePierLeaving) return;
            els.pierFrame.contentWindow?.postMessage({channel:PIER_CHANNEL,kind:'homeModel',id,mesh,pack},'*',mesh ? [mesh] : []);
          }).catch(() => {
            if (activePierKey === 'cabin' && rev === runRevision) els.pierFrame.contentWindow?.postMessage({channel:PIER_CHANNEL,kind:'homeModel',id},'*');
          });
        return;
      }
      if (d.kind === 'homeSound') {
        const cue = {pet:[690,.19,'sine',.046,260],snack:[430,.14,'triangle',.055,165],
          toss:[360,.14,'sine',.042,350],catch:[790,.22,'sine',.05,420],place:[290,.16,'sine',.05,-110]}[d.cue];
        if (Array.isArray(cue) && !activePierPaused && !window.__BS_CONTROL__?.getSnapshot()?.current?.sfxMute) playTone(...cue);
        return;
      }
    }
    if (key==='road' && d.kind==='roadResume') { activePierPaused=false;reportPlaying(!activePierLeaving);els.btnPierPause.textContent='暂停';return; }
    if (key==='road' && d.kind==='expand') { overlay.classList.toggle('road-wide');els.pierFrame.contentWindow?.focus();return; }
    if (d.kind === 'hello' && !activePierReady) {
      els.pierFrame.contentWindow?.postMessage(
        {
          channel: PIER_CHANNEL,
          kind: 'init',
          data: readPierSaveRaw(key),
          ...(key==='road'||slotGame(key)?{soundOn,juiceOn,game:key}:{}),
          awards: computePierAwards(),
          ...(key === 'cabin' ? {residents: cabinRoster(), gentle: !juiceOn} : {}),
        },
        '*'
      );
      return;
    }
    if (d.kind === 'ready' && !activePierReady) {
      activePierReady = true;
      if(!activePierLeaving)window.GameLibrary?.played(key);
      reportPlaying(!activePierLeaving && !activePierPaused);
      els.btnPierPause.disabled = false;
      els.pierStatus.textContent = readPierSaveRaw(key) ? '已读档' : '自动保存';
      els.pierFrame.contentWindow?.focus();
      return;
    }
    if (d.kind === 'save' && typeof d.data === 'string') {
      let ok = false;
      try {
        window.ArcadeArchive.validateEntry(key,d.data);
        localStorage.setItem(pierStorageKey(key), d.data);
        // Chromium may otherwise delay committing the last few seconds of DOM storage.
        if (activePierLeaving || activePierPaused || document.hidden) window.settingsAPI?.flushArcadeStorage?.();
        ok = true;
        if (els.pierStatus) els.pierStatus.textContent = '已保存';
      } catch {
        if (els.pierStatus) els.pierStatus.textContent = '存档失败';
        if (slotGame(key)) {
          clearTimeout(pierLeaveTimer);
          activePierLeaving = exitAfterSave = false;
          activePierPaused = true;
          reportPlaying(false);
          els.btnPierPause.disabled = false;
          els.btnPierPause.textContent = '继续';
        }
      }
      els.pierFrame.contentWindow?.postMessage({ channel: PIER_CHANNEL, kind: 'saved', ok, ...(slotGame(key)?{seq:d.seq,game:key}:{}) }, '*');
      return;
    }
    if (d.kind === 'back') {
      requestPierExit();
    } else if (d.kind === 'left') {
      finishPierExit();
    }
  });

  function retireOverdriveTestSlots() {
    // Some test builds wrote directly to this origin before the host bridge.
    for (const name of ['overdrive.arena.profile.1','overdrive.arena.profile.1.bak']) {
      try {
        const p=JSON.parse(localStorage.getItem(name));
        if (p?.version===1 && Array.isArray(p.owned) && p.owned.includes('pistol') && p.history && p.levels) {
          localStorage.removeItem(name);
        }
      } catch { /* Keep malformed slots available for recovery. */ }
    }
  }

  async function openPierGame(key, title, petCats=false) {
    mountDom();
    const rev=++runRevision;
    endCombat();
    await ensureAssetsLoaded();
    if(rev!==runRevision||overlay.hidden)return;
    closeSheet(false);resetDemo();
    cancelAnimationFrame(rafId);
    rafId = 0;
    gs = null;
    const entry = PIER.find((p) => p[0] === key);
    if(!entry)return;
    if(key==='overdrive')retireOverdriveTestSlots();
    const s3d = isStudio3dKey(key);
    browsingPier=true;
    curSection=s3d?'studio3d':'workshop';
    if(s3d)selectedStudio3d=key;else selectedPier=key;
    overlay.dataset.view='pier';$arc('arSections').hidden=true;
    const gameTitle = title || entry?.[1] || key;
    activePierKey = key;
    activePierReady = false;
    activePierLeaving = false;
    activePierPaused = false;
    activePierStartAt = Date.now();
    reportPlaying(false);

    els.modeDeck.hidden = true;
    els.lobbyPane.hidden = true;
    els.pierStrip.hidden = true;
    els.studio3dStrip.hidden = true;
    els.arenaPane.hidden = true;
    els.pierPane.hidden = false;
    els.btnClose.hidden = true;
    els.btnBack.hidden = false;
    els.runTabs.hidden = true;
    els.btnPierPause.hidden = false;
    els.btnPierPause.disabled = true;
    els.btnPierPause.textContent = '暂停';
    els.pierStatus.hidden = false;
    els.pierStatus.textContent = '载入中';
    els.headTitle.textContent = gameTitle;
    els.headSub.hidden = false;
    els.headSub.textContent = key==='cabin' ? '错层暖木宅' : s3d ? '3D SPACE STUDIO · THREE.JS WEBGL · LOCAL SYNC' : 'PIER WORKSHOP · LOCAL SAVE SYNC';
    const page=key==='catomino'&&petCats?'catomino-pet':key;
    els.headSub.removeAttribute('data-goal');els.headSub.classList.remove('paid');els.headSub.removeAttribute('title');
    if(progression.goals[key])showCabinetGoal(key);
    els.pierFrame.title = gameTitle;
    els.pierFrame.sandbox.toggle('allow-downloads', key==='overdrive');
    els.pierFrame.src = new URL('../vendor/pier/'+page+'.html',location.href).href;
  }

  // Mode 5: Multi-Cell Backpack Board
  function rotCells(cells, r) {
    let pts = cells.map(([x, y]) => [x, y]);
    for (let i = 0; i < r % 4; i++) pts = pts.map(([x, y]) => [-y, x]);
    const minX = Math.min(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1]));
    return pts.map(([x, y]) => [x - minX, y - minY]);
  }

  function bagLayout(items) {
    const cells = Array(20).fill(null);
    const links = [];
    for (const it of items) {
      if (it.gx < 0) continue;
      for (const [dx, dy] of rotCells(it.cells, it.r)) cells[(it.gy + dy) * 5 + it.gx + dx] = it;
    }
    for (let i = 0; i < 20; i++) {
      const a = cells[i];
      if (!a) continue;
      for (const j of [i + 1, i + 5]) {
        if (j === i + 1 && i % 5 === 4) continue;
        if (cells[j] && cells[j].kind !== a.kind) links.push([i, j]);
      }
    }
    return { cells, links, multiplier: 1 + links.length * 0.16 };
  }

  function bagPlacement(st, x, y) {
    const sel = st.items.find(it => it.uid === st.selUid);
    if (!sel) return null;
    const item = { ...sel, gx: x, gy: y, r: st.pendingR ?? sel.r };
    const points = rotCells(sel.cells, item.r);
    const outside = points.some(([dx, dy]) => x + dx < 0 || x + dx >= 5 || y + dy < 0 || y + dy >= 4);
    const clash = !outside && points.some(([dx, dy]) => {
      const it = st.board.cells[(y + dy) * 5 + x + dx];
      return it && it !== sel;
    });
    const error = outside ? '超出星盘' : clash ? '格位重叠' : '';
    const next = error ? null : bagLayout(st.items.map(it => it === sel ? item : it));
    return { item, error, next };
  }

  // Trace the exposed edges clockwise, inset the corners, then round both convex and L-shaped joins.
  function bagContour(item, points) {
    const edges = new Map();
    const has = (x, y) => points.some(([dx, dy]) => dx === x && dy === y);
    for (const [x, y] of points) {
      const k = y * 6 + x;
      if (!has(x, y - 1)) edges.set(k, k + 1);
      if (!has(x + 1, y)) edges.set(k + 1, k + 7);
      if (!has(x, y + 1)) edges.set(k + 7, k + 6);
      if (!has(x - 1, y)) edges.set(k + 6, k);
    }
    const corners = [];
    let k = edges.keys().next().value;
    for (let i = 0; i < edges.size; i++) {
      const v = edges.get(k);
      const w = edges.get(v);
      if (v - k !== w - v) {
        const nx = Math.sign(Math.floor(k / 6) - Math.floor(w / 6));
        const ny = Math.sign(w % 6 - k % 6);
        corners.push([(item.gx + v % 6) * 56 - 2 + nx * 4, (item.gy + Math.floor(v / 6)) * 56 - 2 + ny * 4]);
      }
      k = v;
    }
    const path = new Path2D();
    const last = corners.at(-1);
    path.moveTo((last[0] + corners[0][0]) / 2, (last[1] + corners[0][1]) / 2);
    corners.forEach(([x, y], i) => path.arcTo(x, y, ...corners[(i + 1) % corners.length], 6));
    path.closePath();
    return path;
  }

  function paintGear(ctx, it, selected, preview) {
    const pts = rotCells(it.cells, it.r);
    const shape = bagContour(it, pts);
    const color = preview ? (preview.error ? '#ff857b' : '#83ffde') : it.col;
    ctx.save();
    if (preview) {
      ctx.setLineDash([5, 3]);
      ctx.fillStyle = color + '38';
    } else {
      const g = ctx.createLinearGradient(0, it.gy * 56, 0, (it.gy + 2) * 56);
      g.addColorStop(0, color + '50');
      g.addColorStop(1, color + '10');
      ctx.fillStyle = '#0b1b2d';
      ctx.fill(shape);
      ctx.fillStyle = g;
    }
    ctx.fill(shape);
    ctx.strokeStyle = selected ? '#ffeaa3' : color;
    ctx.lineWidth = selected || preview ? 2.4 : 1.35;
    ctx.stroke(shape);
    ctx.setLineDash([]);
    const [ax, ay] = pts[0];
    const x = (it.gx + ax) * 56 + 26;
    const y = (it.gy + ay) * 56 + 26;
    if (preview) {
      ctx.strokeStyle = color;
      for (const [dx, dy] of pts) {
        ctx.save();
        ctx.translate((it.gx + dx) * 56 + 26, (it.gy + dy) * 56 + 26);
        if (preview.error) ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
        ctx.moveTo(0, -6); ctx.lineTo(0, 6);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const angle = it.r * Math.PI / 2 + 0.28;
      drawSculptedBlade(ctx, it.blade, x - 9 * Math.sin(angle), y - 5 + 9 * Math.cos(angle), angle, color, 1.12);
      ctx.font = '600 10px "Microsoft YaHei UI"';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f0f8ff';
      ctx.fillText(it.name.length > 4 ? it.name.slice(2) : it.name, x, y + 18);
      for (let i = 1; i < pts.length; i++) {
        const [dx, dy] = pts[i];
        facet(ctx, (it.gx + dx) * 56 + 26, (it.gy + dy) * 56 + 26, 4.5, color);
      }
    }
    ctx.restore();
  }

  function paintBag(st) {
    const ctx = els.bagArtCv.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 276, 220);
    const sel = st.items.find(it => it.uid === st.selUid);
    const preview = st.bagCursor && bagPlacement(st, ...st.bagCursor);
    for (const it of st.items) {
      if (it.gx < 0) continue;
      ctx.globalAlpha = preview?.next && it === sel ? 0.32 : 1;
      paintGear(ctx, it, it === sel, null);
    }
    ctx.globalAlpha = 1;
    if (preview) paintGear(ctx, preview.item, false, preview);
    // Short bridges only cross the seam between different kinds, never the item text.
    for (const [i, j] of (preview?.next || st.board).links) {
      ctx.save();
      ctx.translate((i % 5) * 56 + 26, Math.floor(i / 5) * 56 + 26);
      if (j - i === 5) ctx.rotate(Math.PI / 2);
      ctx.translate(28, 0);
      ctx.fillStyle = '#231a23';
      ctx.fillRect(-7, -3, 14, 6);
      ctx.fillStyle = '#ffda85';
      ctx.fillRect(-7, -1, 14, 2);
      drawGlow(ctx, 0, 0, 10, '#ffbf49', 0.52);
      facet(ctx, 0, 0, 3.8, '#ffca61');
      ctx.restore();
    }
    const hint = els.bagHint;
    hint.toggleAttribute('data-invalid', !!preview?.error);
    const info = sel ? `${sel.name} · ${sel.desc}` : '异类神兵相邻，每条连线共鸣 +0.16';
    const action = preview?.error ? `${preview.error}，换位或右键取消`
      : preview ? `放置后 ${preview.next.links.length} 条连线 · ×${preview.next.multiplier.toFixed(2)}`
      : sel?.gx >= 0 ? '拖动换位 · 再点取下 · R 旋转预览' : '拖动或点击空格放置 · R 旋转';
    hint.textContent = info + '\n' + action;
  }

  function renderBackpackPrep() {
    const st = gs;
    if (!st || st.mode !== 'brawl' || st.phase !== 'prep') return;
    els.brawlOverlay.hidden = false;
    st.board = bagLayout(st.items);
    st.synMult = st.board.multiplier;
    st.drag = st.bagCursor = st.pendingR = null;
    els.bagRoundTxt.textContent = `星盘锻造   ${st.round} / 5`;
    els.bagPowerTxt.textContent = `${st.board.links.length} 线  ×${st.synMult.toFixed(2)}  ·  ${st.coins} 铸币`;
    els.btnBagShop.disabled = st.coins < 10;
    for (const el of els.footControls.children) el.hidden = el.classList.contains('v38a-gear-strip');
    for (const [i, button] of [...els.bagGrid.children].entries()) {
      const it = st.board.cells[i];
      button.toggleAttribute('data-occupied', !!it);
      button.setAttribute('aria-label', `${1 + Math.floor(i / 5)}行${1 + i % 5}列，${it?.name || '空格'}`);
      button.setAttribute('aria-pressed', String(it?.uid === st.selUid));
    }
    els.bagSpare.replaceChildren();
    for (const it of st.items) {
      if (it.gx >= 0) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'v38a-sitem' + (it.uid === st.selUid ? ' sel' : '');
      b.dataset.gear = it.uid;
      b.setAttribute('aria-pressed', String(it.uid === st.selUid));
      b.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${it.col}">${rotCells(it.cells, it.r)
        .map(([x, y]) => `<rect x="${x * 8}" y="${y * 8}" width="7" height="7" rx="1"/>`).join('')}</svg>${it.name}`;
      b.onclick = () => { st.selUid = it.uid; renderBackpackPrep(); };
      els.bagSpare.append(b);
    }
    paintBag(st);
  }

  function placeGear(x, y) {
    const plan = bagPlacement(gs, x, y);
    if (!plan) return;
    if (plan.error) {
      gs.bagCursor = [x, y];
      paintBag(gs);
      playTone(196, 0.08, 'sawtooth', 0.05);
      return;
    }
    const sel = gs.items.find(it => it.uid === gs.selUid);
    Object.assign(sel, { gx: x, gy: y, r: plan.item.r });
    playTone(659.25, 0.1, 'triangle', 0.08, 120, true);
    renderBackpackPrep();
  }

  function bindBrawlButtons() {
    const panel = els.brawlOverlay;
    const grid = els.bagGrid;
    const preparing = () => gs?.mode === 'brawl' && gs.phase === 'prep' && !gs.paused;
    const preview = point => {
      const old = gs.bagCursor;
      if (old?.[0] === point?.[0] && old?.[1] === point?.[1]) return;
      gs.bagCursor = point;
      paintBag(gs);
    };
    const atPointer = (e, dx = 0, dy = 0) => {
      const r = grid.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      return x < 0 || x >= 1 || y < 0 || y >= 1 ? null :
        [Math.floor((x * 276 + 2) / 56) - dx, Math.floor((y * 220 + 2) / 56) - dy];
    };
    for (let i = 0; i < 20; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'v38a-bcell';
      b.dataset.slot = i;
      const x = i % 5, y = Math.floor(i / 5);
      b.onfocus = () => { if (preparing() && b.matches(':focus-visible')) preview([x, y]); };
      b.onclick = () => {
        if (!preparing()) return;
        const it = gs.board.cells[i];
        if (it && gs.pendingR == null) {
          if (it.uid === gs.selUid) {
            it.gx = it.gy = -1;
            playTone(392, 0.08, 'sine', 0.05);
          }
          gs.selUid = it.uid;
          renderBackpackPrep();
        } else placeGear(x, y);
      };
      grid.append(b);
    }
    panel.oncontextmenu = e => {
      if (!preparing()) return;
      e.preventDefault();
      renderBackpackPrep();
    };
    panel.onpointerdown = e => {
      if (!preparing() || e.button !== 0 || !e.isPrimary) return;
      gs.skipClick = false;
      const b = e.target.closest('button[data-slot],button[data-gear]');
      if (!b) return;
      const i = +b.dataset.slot;
      const it = gs.board.cells[i] || gs.items.find(it => it.uid === +b.dataset.gear);
      if (!it) return;
      b.setPointerCapture(e.pointerId);
      gs.drag = { id: e.pointerId, it, startX: e.clientX, startY: e.clientY,
        dx: it.gx < 0 ? 0 : i % 5 - it.gx, dy: it.gy < 0 ? 0 : Math.floor(i / 5) - it.gy };
    };
    panel.onpointermove = e => {
      if (!preparing()) return;
      const drag = gs.drag;
      if (!drag) {
        if (grid.contains(e.target)) {
          const p = atPointer(e);
          const it = gs.board.cells[+e.target.dataset.slot];
          preview(it && gs.pendingR == null ? null : p);
        } else if (gs.pendingR == null) preview(null);
        return;
      }
      if (e.pointerId !== drag.id) return;
      if (!drag.moving) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return;
        drag.moving = true;
        if (gs.selUid !== drag.it.uid) gs.pendingR = null;
        gs.selUid = drag.it.uid;
        gs.bagCursor = null;
        paintBag(gs);
      }
      preview(atPointer(e, drag.dx, drag.dy));
    };
    panel.onpointerup = panel.onpointercancel = panel.onlostpointercapture = e => {
      if (!preparing() || gs.drag?.id !== e.pointerId) return;
      const drag = gs.drag;
      gs.drag = null;
      if (!drag.moving) return;
      gs.skipClick = true;
      const p = e.type === 'pointerup' && atPointer(e, drag.dx, drag.dy);
      if (p) placeGear(...p);
      else renderBackpackPrep();
    };
    panel.addEventListener('click', e => {
      if (preparing() && e.detail && gs.skipClick) {
        gs.skipClick = false;
        e.stopPropagation();
      }
    }, true);
    els.btnBagRot.onclick = () => {
      if (!preparing()) return;
      const sel = gs.items.find(it => it.uid === gs.selUid);
      if (!sel) return;
      const r = gs.pendingR ?? sel.r;
      gs.pendingR = (r + 1) % 4;
      const drag = gs.drag;
      if (drag?.moving) {
        const top = Math.max(...rotCells(sel.cells, r).map(p => p[1]));
        const dx = top - drag.dy, dy = drag.dx;
        if (gs.bagCursor) gs.bagCursor = [gs.bagCursor[0] + drag.dx - dx, gs.bagCursor[1] + drag.dy - dy];
        drag.dx = dx;
        drag.dy = dy;
      } else if (!gs.bagCursor) {
        if (sel.gx >= 0) gs.bagCursor = [sel.gx, sel.gy];
        else {
          for (let i = 0; i < 20; i++) {
            const p = [i % 5, Math.floor(i / 5)];
            if (!bagPlacement(gs, ...p).error) { gs.bagCursor = p; break; }
          }
          gs.bagCursor ??= [0, 0];
        }
      }
      playTone(587.33, 0.08, 'triangle', 0.06);
      paintBag(gs);
    };
    els.btnBagAuto.onclick = () => {
      if (!preparing()) return;
      const occ = Array.from({ length: 20 }, () => null);
      gs.items.forEach((it) => {
        it.gx = -1;
        it.gy = -1;
      });
      for (const it of gs.items) {
        let placed = false;
        for (let r = 0; r < 4 && !placed; r++) {
          const pts = rotCells(it.cells, r);
          for (let y = 0; y < 4 && !placed; y++) {
            for (let x = 0; x < 5 && !placed; x++) {
              if (pts.every(([dx, dy]) => x + dx < 5 && y + dy < 4 && !occ[(y + dy) * 5 + (x + dx)])) {
                it.r = r;
                it.gx = x;
                it.gy = y;
                pts.forEach(([dx, dy]) => {
                  occ[(y + dy) * 5 + (x + dx)] = it;
                });
                placed = true;
              }
            }
          }
        }
      }
      playTone(783.99, 0.14, 'triangle', 0.09, 240, true);
      renderBackpackPrep();
    };
    els.btnBagShop.onclick = () => {
      if (!preparing() || gs.coins < 10) return;
      gs.coins -= 10;
      const pick = {
        ...BAG_GEAR[Math.floor(Math.random() * BAG_GEAR.length)],
        uid: gs.nextUid++,
        gx: -1,
        gy: -1,
        r: 0,
      };
      gs.items.push(pick);
      gs.selUid = pick.uid;
      playTone(880, 0.12, 'triangle', 0.08, 160, true);
      renderBackpackPrep();
    };
    els.btnBagFight.onclick = () => {
      if (!gs || gs.mode !== 'brawl' || gs.phase !== 'prep') return;
      if (!gs.items.some((it) => it.gx >= 0)) els.btnBagAuto.click();
      const active = gs.items.filter((it) => it.gx >= 0);
      const bonusHp = active.reduce((s, it) => s + (it.hp || 0), 0) + (hasBless('b_aegis') ? 45 : 0);
      gs.maxHp = 230 + bonusHp;
      gs.hp = gs.maxHp;
      gs.foeMax = Math.round((250 + gs.round * 140) * (optIdx === 1 ? 1.25 : 1));
      gs.foeHp = gs.foeMax;
      gs.activeGear = active.map((it) => ({ ...it, timer: it.cd * 0.35 }));
      gs.bolts = [];
      gs.foeCd = 1.35;
      gs.phase = 'fight';
      gs.drag = gs.pendingR = gs.bagCursor = null;
      els.brawlOverlay.hidden = true;
      for (const el of els.footControls.children) el.hidden = true;
      const strip = els.footControls.querySelector('.v38a-gear-strip') || document.createElement('div');
      strip.className = 'v38a-gear-strip';
      strip.hidden = false;
      strip.innerHTML = gs.activeGear.map(g => `<span>${g.name}<i style="background:${g.col}"></i></span>`).join('');
      els.footControls.appendChild(strip);
      gs.cooldowns = [...strip.querySelectorAll('i')];
      playTone(523.25, 0.18, 'triangle', 0.09, 260, true);
    };
  }

  function stopArena() {
    window.ArcadeFiles.checkpoint();
    reportPlaying(false);
    overlay?.classList.remove('road-wide');
    endCombat();
    ++runRevision;
    if(overlay){
      closeSheet(false);resetDemo();
      overlay.dataset.view='lobby';
      $arc('arSections').hidden=false;
    }
    cancelAnimationFrame(rafId);
    rafId = 0;
    gs = null;
    clearTimeout(pierLeaveTimer);
    activePierKey = null;
    activePierReady = false;
    activePierLeaving = false;
    activePierPaused = false;
    if (!overlay) return;
    if (els.pierFrame) {
      els.pierFrame.src = 'about:blank';
      els.pierFrame.sandbox.remove('allow-downloads');
    }
    els.arenaPane.hidden = true;
    els.pierPane.hidden = true;
    els.brawlOverlay.hidden = true;
    els.dlgOverlay.hidden = true;
    els.btnSkipFilm.hidden = true;
    els.warnBanner.hidden = true;
    els.btnPierPause.hidden = true;
    els.pierStatus.hidden = true;
    els.modeDeck.hidden = false;
    els.lobbyPane.hidden = false;
    els.pierStrip.hidden = false;
    if (els.studio3dStrip) els.studio3dStrip.hidden = false;
    els.btnClose.hidden = false;
    els.btnBack.hidden = true;
    els.runTabs.hidden = true;
    els.headTitle.textContent = '星海游乐场';
    els.headSub.hidden = true;
    held.clear();
    refreshBrief();
    if (!overlay.hidden && !lobbyRaf) lobbyRaf = requestAnimationFrame(tickLobby);
  }

  function finishRun(won, title, score, summary, modeId) {
    if (!gs||gs.settled||gs.mode!==modeId) return;
    gs.settled=true;
    gs.paused = true;
    reportPlaying(false);
    const cleanScore = Number.isFinite(score)?Math.max(0,Math.round(score)):0;
    if (FEEL_MODES.has(modeId)) els.scoreTxt.textContent = `${cleanScore} 分`;
    const hero = HEROES[heroA] || { id: 'shorekeeper', name: '守岸人' };
    const maxCombo = gs.maxCombo || gs.combo || 0;
    const record=progression.result(savedData.career[modeId],cleanScore,maxCombo,won,bests[modeId]);
    const oldGrade=savedData.career[modeId]?.bestGrade;
    if(record.newBest||(!oldGrade&&cleanScore===record.record))record.history.bestGrade=els.rankBadge?.textContent||'';
    else if(oldGrade)record.history.bestGrade=oldGrade;
    savedData.career[modeId]=record.history;
    bests[modeId]=record.record;
    saveArcadeData();
    const retRes = getRetention()?.recordArcadeResult?.({
      characterId: hero.id,
      score: cleanScore,
      mode: modeId,
      maxCombo,
    });
    const reward = retRes
      ? (retRes.earnedCrystals || 0) + (retRes.contractBonus || 0) + (retRes.fullClearBonus || 0)
      : Math.max(25, Math.round(cleanScore / 45));
    syncCrystalCount();

    const rank = els.rankBadge?.textContent || 'A · 锋鸣';
    const crownLine = retRes?.crownedNew
      ? `<div style="padding:5px 12px;border-radius:999px;background:rgba(236,198,114,0.22);border:1px solid #ecc672;color:#fff2bd;font:800 12px 'Microsoft YaHei UI',sans-serif;margin:0 auto">★ 首次夺得「${hero.name}」满星演武王冠！</div>`
      : retRes?.crownImproved
      ? `<div style="color:#ffe6a8;font-size:11.5px">★ 「${hero.name}」演武王冠记录已刷新</div>`
      : '';
    playTone(won ? 783.99 : 220, 0.3, 'triangle', 0.11, won ? 260 : -70, won);
    if(modeId==='tactics'&&combat)combat.report(els.dlgCard,reward,retRes?.crownedNew);
    else els.dlgCard.innerHTML = `
      <small style="font:700 11px monospace;color:#8ef8ec;letter-spacing:0.16em">${won ? 'ASTRAL VICTORY · 演武凯旋' : 'TIDAL SETTLEMENT · 演武结算'} · ${rank}</small>
      <h4>${title}</h4>
      ${crownLine}
      <div style="font:800 27px monospace;color:#ffe6a3">${cleanScore} 分 <span style="font-size:13px;color:#96faf0">(+✦${reward} 辉晶)</span></div>
      <p style="margin:0;font-size:12.2px;color:#cde0f5">${summary}</p>
      <div style="display:flex;justify-content:center;gap:10px;margin-top:6px">
        <button type="button" class="v38a-opt" id="v38aEndLobby">返回演武大厅</button>
        <button type="button" class="v38a-go" style="height:37px;padding:0 20px;font-size:12.5px" id="v38aEndRetry">再来一局 ↻</button>
      </div>`;
    els.dlgOverlay.hidden = false;
    const panel=document.createElement('section');
    panel.className='v38a-record'+(record.newBest?' pb':'')+(juiceOn&&!reduced()?' reveal':'');
    panel.style.setProperty('--pct',record.pct.toFixed(2)+'%');
    panel.innerHTML=`<div><b>${record.lead}</b><span>${record.detail}　·　第 ${record.history.plays} 局</span></div>
      <i aria-hidden="true"></i><div><span>个人最佳　${record.record} 分</span><span>下一目标　${record.goal} 分</span></div>`;
    const retry=els.dlgCard.querySelector('#v38aEndRetry');
    const actions=retry?.parentElement;
    if(actions&&actions!==els.dlgCard)actions.before(panel);
    else els.dlgCard.appendChild(panel);
    els.dlgCard.scrollTop=0;
    const leave=els.dlgCard.querySelector('#v38aEndLobby');
    if(directLibraryRun)leave.textContent='返回游戏库';
    leave.onclick = leaveRun;
    if(modeId==='tactics')els.dlgCard.querySelector('#v38aEndLobby').focus({preventScroll:true});
    els.dlgCard.querySelector('#v38aEndRetry').onclick = () => launchMode(modeId);
  }

  function renderRelicTray() {
    if (!els.relicTray) return;
    els.relicTray.textContent = '';
    if (!gs?.relics) return;
    Object.entries(gs.relics).forEach(([name, lv]) => {
      const sp = document.createElement('span');
      sp.className = 'v38a-rbadge' + (name.includes('莫比乌斯') ? ' evo' : '');
      sp.textContent = name.includes('莫比乌斯') ? `✦ ${name}` : `${name} Lv.${lv}`;
      els.relicTray.appendChild(sp);
    });
  }

  async function launchMode(modeId) {
    mountDom();
    const rev=++runRevision;
    await ensureAssetsLoaded();
    await Promise.all([
      ensureHeroLoaded(HEROES[heroA]?.id),
      ensureHeroLoaded(HEROES[heroB]?.id),
    ]);
    if(overlay.hidden||rev!==runRevision)return;
    endCombat();
    cancelAnimationFrame(rafId);
    closeSheet(false);resetDemo();
    if(curMode!==modeId)optIdx=0;
    curMode = MODES.some((m) => m.id === modeId) ? modeId : 'survivor';
    held.clear();browsingPier=false;curSection='action';overlay.dataset.view='arena';$arc('arSections').hidden=true;
    els.runTabs.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.mode===curMode));
    activePierKey = null;
    buildModes();
    sparks.length = 0;
    popups.length = 0;
    ghosts.length = 0;
    slashBursts.length = 0;
    trauma = 0;
    stopUntil = 0;
    warnTimer = 0;
    els.arenaPane.toggleAttribute('data-feel', FEEL_MODES.has(curMode));
    els.arenaPane.removeAttribute('data-quiet');
    if (FEEL_MODES.has(curMode)) shakeT = 0;
    els.warnBanner.hidden = true;

    els.modeDeck.hidden = true;
    els.lobbyPane.hidden = true;
    els.pierStrip.hidden = true;
    if (els.studio3dStrip) els.studio3dStrip.hidden = true;
    els.pierPane.hidden = true;
    els.btnPierPause.hidden = true;
    els.pierStatus.hidden = true;
    els.arenaPane.hidden = false;
    els.brawlOverlay.hidden = true;
    els.dlgOverlay.hidden = true;
    els.btnSkipFilm.hidden = true;
    els.btnClose.hidden = true;
    els.btnBack.hidden = false;
    els.runTabs.hidden = false;

    const hInfo = HEROES[heroA];
    const m = MODES.find((x) => x.id === curMode);
    els.headTitle.textContent = `${m.name} · ${hInfo.name}`;
    els.headSub.hidden = true;
    const avSrc = portraits.get(hInfo.id) || (await ensurePortrait(hInfo.id));
    if(rev!==runRevision||overlay.hidden)return;
    if (avSrc) els.hudAvatar.src = avSrc;

    els.footControls.textContent = '';
    els.relicTray.textContent = '';
    const W = els.gameCv.clientWidth || 1160;
    const H = els.gameCv.clientHeight || 560;

    const blessBlade = hasBless('b_magnet') ? 1 : 0;
    const blessHp = hasBless('b_aegis') ? 35 : 0;
    const blessShield = hasBless('b_aegis') ? 1 : 0;
    const blessCharge = hasBless('b_surge') ? 25 : 0;
    const chargeMultiplier = hasBless('b_surge') ? 1.25 : 1;

    if(curMode==='tactics'){
      if(!HEROES[heroB]||[heroA,heroB].some(i=>!actors.has(HEROES[i].id))){
        stopArena();$arc('arSynopsis').textContent='角色素材加载失败，请更换队员后重试。';return;
      }
      savedData.team=[HEROES[heroA].id,HEROES[heroB].id];saveArcadeData();
      gs={mode:curMode,paused:false};
      window.GameLibrary?.played(curMode);
      reportPlaying(true);
      els.headTitle.textContent='潮序对决';
      combat=window.TideCombat.create({parent:els.arenaPane,heroes:[HEROES[heroA],HEROES[heroB]],
        actors,portraits,skin:curSkin,hard:optIdx===1,blessHp,blessShield,blessCharge,blessBlade,chargeMultiplier,
        land:paintHarborZone,enemy:drawWarden,shake:()=>juiceOn,reduce:reduced,tone:playTone,
        finish:({won,score,summary})=>{
          if(rev!==runRevision||!gs||gs.paused)return;
          els.rankBadge.textContent=won?(optIdx===1?'S · 精英':'A · 凯旋'):'B · 休整';
          finishRun(won,won?'敌阵已破':'队伍失去战斗能力',score,summary,'tactics');
        }
      });
      return;
    }

    if (curMode === 'survivor') {
      els.m3Box.hidden = true;
      els.m1K.textContent = '共鸣生命';
      els.m2K.textContent = '刻印';
      const extraBlades = (hInfo.id === 'qingxiao' ? 2 : 0) + blessBlade;
      gs = {
        mode: 'survivor',
        t: 0,
        limit: optIdx === 1 ? 999 : 48,
        score: 0,
        combo: 0,
        maxCombo: 0,
        paused: false,
        x: W * 0.5,
        y: H * 0.7,
        aimX: W * 0.68,
        aimY: H * 0.68,
        face: 1,
        hp: 155 + blessHp,
        maxHp: 155 + blessHp,
        shield: (hInfo.cls === 'guard' ? 1 : 0) + blessShield,
        xp: 0,
        xpNeed: 4,shardLevel:1,
        lv: 1,
        ultCharge: Math.min(100, 65 + blessCharge),
        ultChargeMul: chargeMultiplier,
        film: null,
        swordRain: 0,
        blades: 3 + extraBlades,
        bladeR: hInfo.id === 'iuno' ? 90 : 76,
        mobiusEvo: false,
        spd: 238 * (hInfo.cls === 'swift' ? 1.16 : 1),
        magnet: Math.round(155 * (hasBless('b_magnet') ? 1.45 : 1)),
        waveCount: 1,
        slashCount: 0,
        chainBolt: hInfo.cls === 'concert' ? 1 : 0,
        qCd: 0,
        jCd: 0,
        dashCd: 0,
        dashT: 0,
        witchT: 0,
        slashPose: 0,
        slashT: 0,
        waveCd: 0.4,
        pylon: { x: W * 0.3, y: H * 0.7, r: 58, prog: 0 },
        jCuts: [],
        waves: [],
        beams: [],
        foes: [],
        shards: [],
        relics: {
          月牙剑气: 1,
          星轨飞剑: 1 + (extraBlades ? 1 : 0),
        },
        spawnCd: 0.15,
        boss1Out: false,
        boss2Out: false,
      };
      renderRelicTray();
      [
        ['<kbd>左键/J</kbd> 次元裂空斩', () => survivorJudgementCut(gs.aimX, gs.aimY)],
        [`<kbd>Q</kbd> ${hInfo.qName}`, survivorQSkill, ''],
        ['<kbd>Space</kbd> 擦弹时停', survivorDash, ''],
        ['<kbd>E</kbd> 16:9 星海奥义', survivorUlt, 'gold', 'v38aBtnSurvUlt'],
      ].forEach(([html, fn, cls = '', id = '']) => {
        const b = document.createElement('button');
        b.type = 'button';
        if (id) b.id = id;
        b.className = 'v38a-abtn ' + cls;
        b.innerHTML = html;
        b.onclick = fn;
        els.footControls.appendChild(b);
      });
    } else if (curMode === 'rhythm') {
      els.m3Box.hidden = true;
      els.m1K.textContent = '共鸣 / 准度';
      els.m2K.textContent = '金蚀狂热';
      const bpm = [112, 128, 144][optIdx] || 112;
      const melody = SONGS[optIdx % SONGS.length];
      const beatSec = 60 / bpm;
      const step = beatSec * 0.5;
      const notes = [];
      let mPtr = 0;
      for (let i = 4; i <= 70; i++) {
        const th = i * step;
        if (i % 12 === 0) {
          notes.push({ t: th, endT: th + step * 2.2, lane: 2, kind: 'hold', hz: melody[mPtr++ % melody.length], hit: false });
          i += 2;
        } else if (i % 8 === 0) {
          notes.push({ t: th, lane: 2, kind: 'dual', hz: melody[mPtr++ % melody.length], hit: false });
        } else if (i % 2 === 0 || (optIdx >= 1 && i % 3 === 0)) {
          notes.push({ t: th, lane: (i * 5 + (i >> 1)) % 2, kind: 'tap', hz: melody[mPtr++ % melody.length], hit: false });
        }
      }
      gs = {
        mode: 'rhythm',
        t: 0,
        bpm,
        beatSec,
        lastHalfBeat: -1,
        dur: 73 * step + 1.5,
        score: 0,
        combo: 0,
        maxCombo: 0,
        hits: 0,
        totalErr: 0,
        hp: 100,
        fever: Math.min(100, blessCharge),
        notes,
        judgement: null,
        eclipse: 0,
        poseHold: 0,
        clashUntil: 0,
        pose: 0,
        poseT: 0,
        part: 1,
        heroYOff: 0,
        flash: [0, 0],
      };
      [
        ['<kbd>D / J</kbd> 上轨斩飞翼哨兵', 0, ''],
        ['<kbd>Space</kbd> 双轨拼刀连斩', 2, 'gold'],
        ['<kbd>F / K</kbd> 下轨斩潜渊骑士', 1, 'gold'],
      ].forEach(([html, ln, cls]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'v38a-abtn ' + cls;
        b.innerHTML = html;
        b.onpointerdown = (e) => {
          e.preventDefault();
          rhythmHit(ln);
          if (ln === 2 && gs?.mode === 'rhythm') {
            b.setPointerCapture(e.pointerId);
            gs.holdPointer = e.pointerId;
          }
        };
        b.onlostpointercapture = e => {
          if (gs?.mode === 'rhythm' && gs.holdPointer === e.pointerId) gs.holdPointer = null;
        };
        els.footControls.appendChild(b);
      });
    } else if (curMode === 'spire') {
      els.m3Box.hidden = true;
      els.m1K.textContent = '护心圣羽';
      els.m2K.textContent = '破障金刃';
      const maxH = 3 + (hasBless('b_aegis') ? 1 : 0);
      gs = {
        mode: 'spire',
        t: 0,
        left: 42,
        endless: optIdx === 1,
        floor: 0,
        camFloor: 0,
        goal: optIdx === 1 ? 999 : 12,
        side: 0,
        sideAnim: 0,
        hearts: maxH,
        maxHearts: maxH,
        fever: Math.min(100, 40 + blessCharge),
        ultChargeMul: chargeMultiplier,
        score: 0,
        combo: 0,
        maxCombo: 0,
        beat: 0,
        lastAt: -2,
        landH: 0,
        shot: null,
        springAt: -9,
        meteors: [],
        meteorCd: 3.2,
      };
      const b1 = document.createElement('button');
      b1.type = 'button';
      b1.id = 'v38aBtnSpireShot';
      b1.className = 'v38a-abtn gold';
      b1.innerHTML = '<kbd>Space/左键</kbd> 投掷名剑筑台';
      b1.onpointerdown = (e) => {
        e.preventDefault();
        spireShoot();
      };
      const b2 = document.createElement('button');
      b2.type = 'button';
      b2.className = 'v38a-abtn';
      b2.innerHTML = '<kbd>A/D/右键</kbd> 双塔踏壁换侧（躲陨星/吃星环）';
      b2.onpointerdown = (e) => {
        e.preventDefault();
        spireSwapSide();
      };
      els.footControls.append(b1, b2);
    } else if (curMode === 'brawl') {
      els.m3Box.hidden = false;
      els.m1K.textContent = `${hInfo.name} 生命`;
      els.m2K.textContent = '星盘共鸣倍率';
      els.m3K.textContent = '守港演武对手';
      gs = {
        mode: 'brawl',
        phase: 'prep',
        t: 0,
        round: 1,
        coins: 30,
        score: 0,
        combo: 0,
        maxCombo: 0,
        hp: 240,
        maxHp: 240,
        foeHp: 320,
        foeMax: 320,
        synMult: 1.32,
        items: [
          { ...BAG_GEAR[0], uid: 1, gx: 1, gy: 0, r: 0 },
          { ...BAG_GEAR[1], uid: 2, gx: 2, gy: 1, r: 0 },
          { ...BAG_GEAR[4], uid: 3, gx: 2, gy: 0, r: 0 },
          { ...BAG_GEAR[3], uid: 4, gx: -1, gy: -1, r: 0 },
        ],
        selUid: 4,
        nextUid: 5,
        activeGear: [],
        bolts: [],
        pose: 0,
        poseT: 0,
        foeCd: 1.4,
        foeHurt: 0,
        foeWind: 0,
      };
      [
        ['<kbd>R</kbd> 旋转预览', () => els.btnBagRot.click(), ''],
        ['自动排阵', () => els.btnBagAuto.click(), ''],
        ['开始本轮对决', () => els.btnBagFight.click(), 'gold'],
      ].forEach(([html, fn, cls]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'v38a-abtn ' + cls;
        b.innerHTML = html;
        b.onclick = fn;
        els.footControls.appendChild(b);
      });
      renderBackpackPrep();
    } else if (curMode === 'harbor') {
      els.m3Box.hidden = false;
      els.m1K.textContent = '突围生命';
      els.m2K.textContent = '终式能量 (L/E键)';
      els.m3K.textContent = '沉钟守港人 · 护甲';
      gs = {
        mode: 'harbor',
        t: 0,
        zone: optIdx === 1 ? 2 : 0,
        score: 0,
        combo: 0,
        maxCombo: 0,
        limit: 90,
        x: 180,
        y: 0.56,
        face: 1,
        hp: 185 + blessHp,
        maxHp: 185 + blessHp,
        energy: Math.min(100, 70 + blessCharge),
        ultChargeMul: chargeMultiplier,
        spdMul: 1,
        pose: 0,
        poseT: 0,
        part: 1,
        skillCd: 0,
        dashCd: 0,
        dashT: 0,
        rushT: 0,
        film: null,
        foes: [],
      };
      spawnHarborWave(gs, W);
      [
        ['<kbd>J</kbd> 三连挑空斩', harborSlash, ''],
        ['<kbd>K</kbd> 破甲突刺', harborSkill, ''],
        ['<kbd>Space</kbd> 金圈极限闪避', harborDash, ''],
        ['<kbd>L / E</kbd> 16:9 宽银幕终式', harborUlt, 'gold'],
      ].forEach(([html, fn, cls]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'v38a-abtn ' + cls;
        b.innerHTML = html;
        b.onclick = fn;
        els.footControls.appendChild(b);
      });
    } else if (curMode === 'patrol') {
      els.m3Box.hidden = false;
      els.m1K.textContent = '巡潮生命';
      els.m2K.textContent = '六剑御空齐鸣';
      els.m3K.textContent = '潮汐领主';
      gs = {
        mode: 'patrol',
        t: 0,
        score: 0,
        combo: 0,
        maxCombo: 0,
        scrollX: 0,
        x: W * 0.34,
        y: H * 0.64,
        tx: W * 0.34,
        ty: H * 0.64,
        mouseOn: false,
        face: 1,
        hp: 175 + blessHp,
        maxHp: 175 + blessHp,
        atkMult: 1,
        spdMul: 1,
        volleyCd: 0.25,
        volleyAnim: 0,
        evadeCd: 0,
        evadeT: 0,
        swords: [0, 2, 4, 7, 9, 10],
        crystals: [
          { x: W * 0.2, y: H * 0.58, col: '#ff6e68', label: '六剑攻击+20%', kind: 'atk', hp: 40 },
          { x: W * 0.74, y: H * 0.57, col: '#78f8c2', label: '生命上限+45', kind: 'hp', hp: 40 },
        ],
        slashes: [],
        pickups: [],
        recoil: 0,
        foes: [
          { x: W * 0.64, y: H * 0.66, hp: 140, max: 140, kind: 0, wind: 0, boss: false },
          { x: W * 0.83, y: H * 0.62, hp: optIdx === 1 ? 680 : 540, max: optIdx === 1 ? 680 : 540, kind: 2, wind: 0.2, boss: true },
        ],
      };
      [
        ['<kbd>左键/J</kbd> 六剑御空齐射', () => { if (gs) gs.volleyCd = 0; }, 'gold'],
        ['<kbd>Space/Shift</kbd> 白环闪身反击', patrolEvade, ''],
      ].forEach(([html, fn, cls]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'v38a-abtn ' + cls;
        b.innerHTML = html;
        b.onclick = fn;
        els.footControls.appendChild(b);
      });
    }

    if (FEEL_MODES.has(curMode)) syncArenaMotion(gs);
    setCombo(0);
    window.GameLibrary?.played(curMode);
    reportPlaying(true);
    let prev = performance.now();
    function loop(now) {
      if (!gs || overlay?.hidden) return;
      rafId = requestAnimationFrame(loop);
      const rDt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      const local = FEEL_MODES.has(gs.mode);
      if (local) syncArenaMotion(gs);
      if (trauma > 0) {
        trauma = Math.max(0, trauma - (local ? 4.8 : 1.55) * rDt);
        shakeT += rDt * (local ? 47 : 34);
      }
      if (warnTimer > 0) {
        warnTimer -= rDt;
        if (warnTimer <= 0 && els.warnBanner) els.warnBanner.hidden = true;
      }
      if (gs.paused || document.hidden) return;
      const dt = now < stopUntil ? rDt * 0.04 : rDt;
      stepArena(dt, rDt);
    }
    rafId = requestAnimationFrame(loop);
  }

  // Mode 1: Survivor Actions
  function paintPylon(ctx, py, depth, active, t) {
    const color = active ? '#8bfff2' : '#ffd783';
    const radius = py.r * depth;
    const bob = Math.sin(t * 2.9) * 3;
    ctx.save();
    ctx.translate(py.x, py.y);
    drawGlow(ctx, 0, 0, radius * 1.35, color, active ? 0.34 : 0.16, 0.45);
    ctx.save();
    ctx.scale(radius, radius * 0.45);
    ctx.fillStyle = '#07172880';
    ctx.strokeStyle = color + 'aa';
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#040c1ce0';
    ctx.lineWidth = 0.12;
    ctx.beginPath();
    ctx.arc(0, 0, 0.81, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, 0.81, -Math.PI / 2, -Math.PI / 2 + py.prog * TAU / 100);
    ctx.stroke();
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 6 ? color + 'a0' : '#fff5da';
      ctx.fillRect(-0.016, 0.91, 0.032, i % 6 ? 0.06 : 0.18);
      ctx.rotate(TAU / 24);
    }
    ctx.restore();
    ctx.scale(depth, depth);
    const shaft = ctx.createLinearGradient(0, -87, 0, 0);
    shaft.addColorStop(0, color + '00');
    shaft.addColorStop(1, color + (active ? '78' : '38'));
    ctx.fillStyle = shaft;
    ctx.fillRect(-16, -87, 32, 87);
    ctx.fillRect(-1, -94, 2, 94);
    ctx.fillStyle = '#0b172a';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(-13, -8);
    ctx.lineTo(-18, -29);
    ctx.lineTo(0, -9);
    ctx.lineTo(18, -29);
    ctx.lineTo(13, -8);
    ctx.lineTo(22, 0);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawGlow(ctx, 0, -36 + bob, 34, color, 0.4);
    facet(ctx, 0, -36 + bob, 14, color);
    ctx.restore();
  }

  function paintCut(ctx, cut, motion) {
    const u = cut.t / cut.d;
    const sweep = motion ? 1 - (1 - u) ** 3 : 0.8;
    const r = cut.r * (0.72 + 0.36 * sweep);
    const fade = (1 - u) * (motion ? 1 : 0.54);
    drawGlow(ctx, cut.x, cut.y, r * 1.22, cut.col, fade * 0.27, 0.73);
    ctx.save();
    ctx.translate(cut.x, cut.y);
    ctx.rotate(cut.angle);
    ctx.scale(r, r);
    // Two offset, tapered cuts. The leading edge reaches the cursor before the after-cut opens.
    for (let pass = 0; pass < 2; pass++) {
      ctx.save();
      ctx.rotate(pass ? 0.68 - sweep * 0.22 : -0.64 + sweep * 0.4);
      ctx.scale(1, pass ? -0.73 : 1);
      const edge = pass ? '#ffdd8a' : cut.col;
      const tint = ctx.createLinearGradient(-1, 0, 1, 0);
      tint.addColorStop(0, edge + '00');
      tint.addColorStop(0.36, edge + '8a');
      tint.addColorStop(0.8, edge);
      tint.addColorStop(1, '#fffdf0');
      ctx.globalAlpha = fade * (pass ? 0.84 : 1);
      ctx.beginPath();
      ctx.moveTo(-1.25, 0.52);
      ctx.bezierCurveTo(-0.72, -0.26, 0.48, -0.38, 1.32, 0.16);
      ctx.bezierCurveTo(0.55, -0.13, -0.42, 0.28, -1.25, 0.52);
      ctx.fillStyle = tint;
      ctx.fill();
      ctx.strokeStyle = '#fffceb';
      ctx.lineWidth = 0.032;
      ctx.beginPath();
      ctx.moveTo(-1.1, 0.35);
      ctx.bezierCurveTo(-0.53, -0.26, 0.48, -0.38, 1.32, 0.16);
      ctx.stroke();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 0.012;
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.06, 0.83, 0.12, -2.9 + sweep, -0.12 + sweep);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function paintOrbit(ctx, st, blades, front, col) {
    const evo = st.mobiusEvo;
    const rx = st.bladeR * (evo ? 1.25 : 1);
    const ry = st.bladeR * (evo ? 0.52 : 0.58);
    const start = front ? 0 : Math.PI;
    ctx.save();
    ctx.translate(st.x, st.y - 26);
    ctx.globalAlpha = front ? 0.94 : 0.59;
    if (evo) {
      const gold = ctx.createLinearGradient(-rx, 0, rx, 0);
      gold.addColorStop(0, '#ffe48a');
      gold.addColorStop(0.28, '#fff7cc');
      gold.addColorStop(0.6, '#b67e3c');
      gold.addColorStop(1, '#ffedae');
      // The two halves cross behind/in front of the actor on the same path as the hit boxes.
      for (let band = -1; band <= 1; band += 2) {
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
          const a = start + Math.PI * i / 36;
          const twist = Math.sin(a * 4 - (st.motion ? st.t * 3 : 0)) * band * 4;
          ctx.lineTo(Math.cos(a) * rx, Math.sin(a * 2) * ry + twist);
        }
        ctx.strokeStyle = '#0a101f';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = band > 0 ? gold : '#a5d9df';
        ctx.lineWidth = band > 0 ? 3 : 1.2;
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#f4da9055';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, start, start + Math.PI);
      ctx.stroke();
    }
    ctx.restore();
    for (const [bx, by, angle, i] of blades) {
      if ((Math.sin(angle) >= 0) !== front) continue;
      const color = i % 2 ? (evo ? '#779cb8' : col) : '#ffe296';
      if (st.motion) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let j = 3; j >= 1; j--) {
          ctx.beginPath();
          for (let k = 0; k <= 3; k++) {
            const a = angle - ((j - 1) * 3 + k) * 0.065;
            ctx.lineTo(st.x + Math.cos(a) * rx, st.y - 26 + Math.sin(evo ? a * 2 : a) * ry);
          }
          ctx.lineWidth = 6.5 - 1.7 * j;
          ctx.strokeStyle = color;
          ctx.globalAlpha = (4 - j) * 0.21;
          ctx.stroke();
        }
        ctx.restore();
      }
      drawSculptedBlade(ctx, i * 2 + 1, bx, by, angle + Math.PI, color, front ? 1.34 : 1.12, st.motion && front);
    }
  }

  function survivorJudgementCut(tx, ty) {
    if (!gs || gs.mode !== 'survivor' || gs.paused || gs.film || gs.jCd > 0) return;
    const h = HEROES[heroA];
    gs.jCd = 0.42;
    gs.face = tx >= gs.x ? 1 : -1;
    gs.slashPose = 1;
    gs.slashT = 0;
    gs.jCuts.push({ x: tx, y: ty, t: 0, d: 0.34, r: 64, col: h.col, angle: Math.atan2(ty - gs.y + 28, tx - gs.x) });
    playTone(880, 0.11, 'triangle', 0.08, 280, true);
    let hits = 0;
    const burstMult = h.cls === 'burst' ? 1.25 : 1;
    gs.foes.forEach((f) => {
      if (Math.hypot(f.x - tx, f.y - 28 - ty) < f.r + 72) {
        const dmg = Math.round((46 + gs.lv * 9) * burstMult);
        f.hp -= dmg;
        f.hurt = 1;
        f.vx = f.x - gs.x >= 0 ? 90 : -90;
        hits++;
        gs.combo++;
        gs.score += dmg;
        addPopup(`次元斩 -${dmg}`, f.x, f.y - f.baseH - 18, '#fff3c4', true);
      }
    });
    if (hits > 0) {
      setCombo(gs.combo);
      gs.ultCharge = Math.min(100, gs.ultCharge + hits * 5 * (gs.ultChargeMul || 1));
      fireJuice(0.46, 36, tx, ty, h.col, 16, Math.atan2(ty - gs.y + 28, tx - gs.x) - 0.4);
    }
  }

  function survivorQSkill() {
    if (!gs || gs.mode !== 'survivor' || gs.paused || gs.film || gs.qCd > 0) return;
    const h = HEROES[heroA];
    gs.qCd = 3.6;
    gs.slashPose = 2;
    gs.slashT = 0;
    playTone(622.25, 0.22, 'triangle', 0.11, 340, true);
    if (h.cls === 'guard') {
      gs.hp = Math.min(gs.maxHp, gs.hp + 34);
      gs.shield = Math.min(3, gs.shield + 1);
      gs.witchT = Math.max(gs.witchT, 1.4);
    }
    gs.jCuts.push({ x: gs.x, y: gs.y - 28, t: 0, d: 0.45, r: 160, col: h.col, angle: -0.23 * gs.face });
    gs.foes.forEach((f) => {
      if (Math.hypot(f.x - gs.x, f.y - gs.y) < 220) {
        const dmg = Math.round((92 + gs.lv * 14) * (h.cls === 'burst' ? 1.25 : 1));
        f.hp -= dmg;
        f.hurt = 1;
        f.vx = f.x >= gs.x ? 140 : -140;
        gs.combo++;
        gs.score += dmg;
      }
    });
    setCombo(gs.combo);
    fireJuice(0.56, 48, gs.x, gs.y - 24, h.col, 24, 0.4);
    addPopup(`✦ Q · ${h.qName}！`, gs.x, gs.y - 116, h.col, true);
  }

  function survivorDash() {
    if (!gs || gs.mode !== 'survivor' || gs.paused || gs.film || gs.dashCd > 0) return;
    const h = HEROES[heroA];
    gs.dashCd = h.cls === 'swift' ? 0.88 : 1.3;
    gs.dashT = 0.28;
    playTone(783.99, 0.12, 'sine', 0.09, 260, true);
    if (gs.motion) for (let i = 1; i <= (h.id === 'denia' ? 6 : 3); i++) {
      remember(ghosts, { x: gs.x - gs.face * i * 16, y: gs.y, face: gs.face, t: 0, d: 0.3 }, FX_LIMIT.ghosts);
    }
    const nearDanger =
      gs.foes.some((f) => Math.hypot(f.x - gs.x, f.y - gs.y) < 120) || gs.beams.some((b) => b.t < 0.75);
    if (nearDanger) {
      gs.witchT = h.id === 'shorekeeper' ? 2.2 : 1.65;
      gs.score += 240;
      gs.ultCharge = Math.min(100, gs.ultCharge + 30 * (gs.ultChargeMul || 1));
      fireJuice(0.62, 58, gs.x, gs.y - 24, '#9afaf0', 26, -0.5);
      addPopup('✦ 极限擦弹 · 时停次元震波！', gs.x, gs.y - 62, '#9efaf0', true);
      gs.foes.forEach((f) => {
        if (Math.hypot(f.x - gs.x, f.y - gs.y) < 210) {
          f.hp -= 85;
          f.hurt = 1;
        }
      });
    }
  }

  function survivorUlt() {
    if (!gs || gs.mode !== 'survivor' || gs.paused || gs.film || gs.ultCharge < 100) return;
    const ac = actors.get(HEROES[heroA].id);
    gs.ultCharge = 0;
    gs.film = { who: 0, t: 0, dur: Math.min(2.8, ac?.motions?.[3]?.duration || 2.8), hitDone: false };
    els.btnSkipFilm.hidden = false;
    playTone(523.25, 0.32, 'triangle', 0.12, 523.25, true);
  }

  const RELIC_POOL = [
    [
      '∞ 莫比乌斯超武',
      '超武进化！淡金×曜黑双螺旋 ∞ 剑域环绕全身高速绞杀',
      (st) => {
        st.mobiusEvo = true;
        st.blades += 2;
        st.relics['∞ 莫比乌斯剑域'] = 1;
      },
      true,
    ],
    [
      '十二飞剑星环',
      '周身精雕名剑 +2 把，流光拖尾切割半径扩大',
      (st) => {
        st.blades += 2;
        st.bladeR += 10;
        st.relics['星轨飞剑'] = (st.relics['星轨飞剑'] || 1) + 1;
      },
    ],
    [
      '三连破浪月牙',
      '每次挥剑额外发射扇形贯穿月牙剑气波',
      (st) => {
        st.waveCount += 1;
        st.relics['月牙剑气'] = (st.relics['月牙剑气'] || 1) + 1;
      },
    ],
    [
      '紫电惊雷连锁',
      '命中触发紫电惊雷弹射邻近敌人',
      (st) => {
        st.chainBolt += 1;
        st.relics['惊雷连锁'] = (st.relics['惊雷连锁'] || 0) + 1;
      },
    ],
    [
      '黑金引力圣盏',
      '吸晶范围翻倍并立即回复 50 点生命',
      (st) => {
        st.magnet += 140;
        st.hp = Math.min(st.maxHp, st.hp + 50);
        st.relics['黑金引力'] = (st.relics['黑金引力'] || 0) + 1;
      },
    ],
  ];

  function openSurvPerks(title = '共鸣晋升 · 选择黑海岸刻印') {
    gs.paused = true;
    reportPlaying(false);
    playTone(622.25, 0.18, 'triangle', 0.09, 310, true);
    const avail = RELIC_POOL.filter((p) => !(p[3] && gs.mobiusEvo));
    const pool = [avail[0], ...avail.slice(1).sort(() => Math.random() - 0.5).slice(0, 2)];
    els.dlgCard.innerHTML = `
      <small style="font:700 10.5px monospace;color:#8ef8ec;letter-spacing:0.16em">RESONANCE EVOLUTION · LV.${gs.lv}</small>
      <h4>${title}</h4>
      <div class="v38a-perks">
        ${pool.map(([t, d, , evo], i) => `<button type="button" class="v38a-perk ${evo ? 'evo' : ''}" data-pk="${i}"><b>✦ ${t}</b><small>${d}</small></button>`).join('')}
      </div>`;
    els.dlgOverlay.hidden = false;
    els.dlgCard.querySelectorAll('[data-pk]').forEach((b) => {
      b.onclick = () => {
        pool[+b.dataset.pk][2](gs);
        renderRelicTray();
        els.dlgOverlay.hidden = true;
        gs.paused = false;
        reportPlaying(true);
        fireJuice(0.48, 42, gs.x, gs.y - 24, '#ffe6a3', 22, 0.5);
      };
    });
  }

  // Mode 2: Rhythm Actions
  const RHYTHM_X = 190;
  const NOTE_SPEED = 365;
  const RAIL_COLORS = ['#79fff0', '#ffda81'];

  function paintEclipse(ctx, w, h, amount, time) {
    const x = w * 0.72, y = h * 0.155, r = Math.min(59, h * 0.088);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#081333e8');
    sky.addColorStop(0.55, '#10244085');
    sky.addColorStop(1, '#07132ad9');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8eaff80';
    for (let i = 0; i < 56; i++) {
      ctx.fillRect((i * 127 + 83) % w, ((i * 43) % 97) * h * 0.003, i % 4 ? 1 : 2, 1.5);
    }
    if (!amount) return;
    ctx.save();
    ctx.globalAlpha = amount * amount * (3 - 2 * amount);
    const light = ctx.createRadialGradient(x, y, r * 0.8, x, y, w * 0.7);
    light.addColorStop(0, '#ffdc87d9');
    light.addColorStop(0.14, '#e1944390');
    light.addColorStop(0.5, '#98452970');
    light.addColorStop(1, '#441c3610');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(x, y);
    ctx.rotate(time * 0.11);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffe39a94';
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = i * TAU / 60;
      const len = i % 5 ? 1.23 : 1.47;
      ctx.moveTo(r * 1.13 * Math.cos(a), r * 1.13 * Math.sin(a));
      ctx.lineTo(r * len * Math.cos(a), r * len * Math.sin(a));
    }
    ctx.stroke();
    ctx.strokeStyle = '#ffe7a6';
    ctx.fillStyle = '#101426';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff7cd';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 2.32, 3.42);
    ctx.stroke();
    ctx.restore();
  }

  function rhythmRails(ctx, st, w, h) {
    const x = RHYTHM_X, upper = h * 0.38, lower = h * 0.72;
    const beat = NOTE_SPEED * st.beatSec;
    const half = Math.min(37, h * 0.06);
    ctx.save();
    ctx.fillStyle = '#081326c9';
    ctx.fillRect(x - 6, upper - half - 12, 12, lower - upper + 2 * half + 24);
    ctx.fillStyle = '#fff5ca';
    ctx.fillRect(x - 1.5, upper - half - 12, 3, lower - upper + 2 * half + 24);
    for (let i = 0; i < 2; i++) {
      const y = i ? lower : upper, color = RAIL_COLORS[i];
      const pulse = st.motion ? st.flash[i] ** 2 : 0;
      const band = ctx.createLinearGradient(0, y - half, 0, y + half);
      band.addColorStop(0, '#061329cf');
      band.addColorStop(0.5, i ? '#3c3026e0' : '#0b374be0');
      band.addColorStop(1, '#071326d6');
      ctx.fillStyle = band;
      ctx.fillRect(x, y - half, w - x, 2 * half);
      ctx.fillStyle = color + '6b';
      ctx.fillRect(x, y - half, w - x, 1);
      ctx.fillRect(x, y + half, w - x, 1);
      ctx.fillRect(x, y - 1, w - x, 2);
      for (let px = x + beat * (1 - (st.t / st.beatSec) % 1); px <= w; px += beat) {
        ctx.fillRect(px - 1, y - half, 2, 8);
        ctx.fillRect(px - 1, y + half - 8, 2, 8);
      }
      const r = 27 + pulse * 5;
      ctx.lineWidth = 2.4;
      ctx.fillStyle = '#081526';
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillRect(x - 1.5, y - 15, 3, 30);
      for (const d of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x, y + d * (half - 5));
        ctx.lineTo(x + 7, y + d * (half + 5));
        ctx.lineTo(x - 7, y + d * (half + 5));
        ctx.fill();
      }
      badge(ctx, i ? 'F / K' : 'D / J', x, y + (i ? 1 : -1) * (half + 26), color, 13);
    }
    ctx.restore();
  }

  function rhythmNote(ctx, n, x, upper, lower, t) {
    const mid = (upper + lower) * 0.5;
    const scale = Math.min(1, (lower - upper) / 145);
    const color = RAIL_COLORS[n.lane];
    ctx.save();
    if (n.kind === 'hold') {
      const end = RHYTHM_X + (n.endT - t) * NOTE_SPEED;
      const start = Math.max(RHYTHM_X, x);
      const len = Math.max(0, end - start);
      ctx.fillStyle = '#321e1c';
      ctx.strokeStyle = '#ffe096';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(start, mid - 14, len, 28, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbc165aa';
      for (let px = start + 6; px < end - 10; px += 12) {
        ctx.beginPath();
        ctx.moveTo(px, mid + 9);
        ctx.lineTo(px + 5, mid + 9);
        ctx.lineTo(px + 11, mid - 9);
        ctx.lineTo(px + 6, mid - 9);
        ctx.fill();
      }
      drawWarden(ctx, { kind: 2, x: start + 12, y: mid + 38 * scale, h: 94 * scale, face: -1, wind: 0.82 }, t);
      badge(ctx, '按住 SPACE', start + 21, mid + 36 * scale, '#ffe797', 12);
    } else if (n.lane === 2) {
      ctx.fillStyle = '#101d34';
      ctx.fillRect(x - 4, upper, 8, lower - upper);
      ctx.fillStyle = '#fff1b2';
      ctx.fillRect(x - 1, upper, 2, lower - upper);
      drawWarden(ctx, { kind: 2, x, y: mid + 37 * scale, h: 94 * scale, face: -1, wind: 0.72 }, t);
      facet(ctx, x, upper, 14, RAIL_COLORS[0]);
      facet(ctx, x, lower, 14, RAIL_COLORS[1]);
      badge(ctx, 'SPACE', x, mid + 36 * scale, '#ffedb2');
    } else {
      const y = n.lane ? lower : upper;
      const r = 29 * scale;
      ctx.translate(x, y);
      ctx.fillStyle = '#081628';
      ctx.beginPath();
      if (!n.lane) ctx.arc(0, 0, r, 0, TAU);
      else ctx.roundRect(-r, -r, r * 2, r * 2, 8);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      drawWarden(ctx, { kind: n.lane ? 0 : 1, x: 0, y: r, h: r * 2.34, face: -1, wind: 0 }, t);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const d = n.lane ? 1 : -1;
      ctx.moveTo(-10, d * (r + 5));
      ctx.lineTo(0, d * (r + 11));
      ctx.lineTo(10, d * (r + 5));
      ctx.stroke();
    }
    ctx.restore();
  }

  function rhythmVerdict(ctx, st, h) {
    const j = st.judgement;
    const y = h * 0.147;
    ctx.save();
    if (!j || st.t - j.t > 0.64) {
      badge(ctx, `${st.bpm} BPM  ·  迎线出刀`, RHYTHM_X, y, '#bcebe9', 14);
    } else {
      const age = st.t - j.t;
      ctx.globalAlpha = unit((0.64 - age) / 0.14);
      const col = j.grade === 'MISS' ? '#ff998e' : j.grade === 'GREAT' ? '#95fff6' : '#ffe4a0';
      ctx.textAlign = 'center';
      ctx.fillStyle = col;
      ctx.font = 'italic 800 28px "Segoe UI",sans-serif';
      ctx.fillText(j.grade, RHYTHM_X, y);
      if (j.detail) badge(ctx, j.detail, RHYTHM_X, y + 23, col, 13);
    }
    ctx.restore();
  }

  function clashBlade(ctx, hand, targetY) {
    const [x, y] = hand, dx = RHYTHM_X - x, dy = targetY - y;
    const length = Math.hypot(dx, dy);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0b253a';
    ctx.fillStyle = '#eaffff';
    ctx.beginPath();
    ctx.moveTo(4, -4);
    ctx.lineTo(length - 9, -3);
    ctx.lineTo(length, 0);
    ctx.lineTo(4, 5);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#46cfcd';
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(length, 0);
    ctx.lineTo(4, 5);
    ctx.fill();
    ctx.fillStyle = '#ffdc89';
    ctx.fillRect(3, -9, 4, 18);
    ctx.restore();
  }

  function rhythmHit(lane) {
    if (!gs || gs.mode !== 'rhythm' || gs.paused) return;
    if (lane === 0 || lane === 2) gs.flash[0] = 1;
    if (lane === 1 || lane === 2) gs.flash[1] = 1;
    const H = els.gameCv.clientHeight || 480;
    const y0 = H * 0.38;
    const y1 = H * 0.72;
    const jx = RHYTHM_X;
    gs.heroYOff = gs.motion ? (lane === 0 ? -H * 0.32 : lane === 2 ? -H * 0.16 : 0) : 0;
    gs.pose = lane === 2 ? 2 : 1;
    gs.poseT = 0;
    gs.part = (gs.part % 3) + 1;
    const cand = gs.notes.find(
      (n) =>
        !n.hit &&
        ((n.kind === 'hold' && gs.t >= n.t - 0.22 && gs.t <= n.endT + 0.12) ||
          ((n.lane === lane || (n.lane === 2 && lane === 2)) && Math.abs(n.t - gs.t) < 0.24))
    );
    const mid = (y0 + y1) * 0.5;
    const clash = cand?.kind === 'hold';
    const ly = clash || lane === 2 ? mid : lane === 0 ? y0 : y1;
    // Successive 14 Hz contacts hold one stance until the next pulse or release.
    gs.clashUntil = clash ? gs.t + 0.12 : 0;
    if (cand) {
      const signedMs = Math.round((gs.t - cand.t) * 1000);
      const err = Math.abs(gs.t - cand.t);
      if (cand.kind === 'hold') {
        if (gs.t >= cand.endT - 0.08) cand.hit = true;
      } else {
        cand.hit = true;
      }
      const perf = cand.kind === 'hold' || err < 0.095;
      gs.hits++;
      gs.totalErr += perf ? 1 : 0.72;
      gs.combo++;
      gs.maxCombo = Math.max(gs.maxCombo, gs.combo);
      gs.fever = Math.min(100, gs.fever + (perf ? 10 : 6));
      gs.score += Math.round((perf ? 150 : 90) * (gs.combo >= 15 ? 1.5 : 1) + gs.combo * 11);
      setCombo(gs.combo);
      playTone(cand.hz, 0.22, 'triangle', 0.11, 0, true);
      if (clash) {
        gs.pose = 2;
        gs.heroYOff = gs.motion ? -H * 0.16 : 0;
      }
      const col = !clash && lane === 0 ? RAIL_COLORS[0] : RAIL_COLORS[1];
      gs.poseHold = gs.motion && perf ? 0.032 : 0;
      const motion = actors.get(HEROES[heroA].id)?.motions?.[gs.pose];
      gs.poseT = motion?.contact || 0;
      fireJuice(0, 0, jx, ly, col, clash ? 19 : perf ? 18 : 9, lane === 0 ? -0.6 : 0.5);
      gs.judgement = {
        grade: clash ? 'CLASH' : perf ? 'PERFECT' : 'GREAT',
        detail: clash ? '长按拼刀' : signedMs === 0 ? '正拍' :
          `${signedMs < 0 ? 'EARLY' : 'LATE'}  ${Math.abs(signedMs)} ms`,
        t: gs.t,
      };
    } else {
      playTone(246.94, 0.05, 'sine', 0.03);
    }
  }

  // Mode 3: Spire+ Actions
  const spPer = (f) => Math.max(0.84, (HEROES[heroA]?.cls === 'swift' ? 1.3 : 1.44) - 0.022 * f);
  const spJump = (st, t = st.t) => {
    if (t < st.beat) return st.landH * (1 - Math.min(1, (t - st.lastAt) / 0.17) ** 2);
    const u = (Math.max(0, t - st.beat) / spPer(st.floor)) % 1;
    return 4 * u * (1 - u);
  };
  const spShield = (st, t = st.t) =>
    st.floor >= 2 && st.floor % 3 !== 1 ? Math.sin(t * (3.0 + 0.05 * st.floor) + st.floor * 2.1) : null;

  // Project the jump at release and the shield at impact. The guide and shot use the same clocks.
  function spireAim(st) {
    const hNow = spJump(st, st.t + 0.08);
    const sh = spShield(st, st.t + 0.16);
    const blocked = sh !== null && Math.abs(sh) < 0.3;
    const pierce = blocked && st.fever >= 100;
    const aim = hNow < 0.55 ? 'low' : blocked && !pierce ? 'block' : hNow >= 0.84 ? 'perfect' : 'good';
    return { aim, pierce };
  }

  function spireSwapSide() {
    if (!gs || gs.mode !== 'spire' || gs.paused) return;
    gs.swap = { from: gs.sideAnim, at: gs.t, sample: -1 };
    gs.side = 1 - gs.side;
    playTone(783.99, 0.1, 'sine', 0.08, 220, true);
  }

  function spireShoot() {
    if (!gs || gs.mode !== 'spire' || gs.paused || gs.shot) return;
    gs.shot = { t0: gs.t, ...spireAim(gs) };
    const perfect = gs.shot.aim === 'perfect';
    playTone(perfect ? 880 : 587.33, 0.12, 'triangle', 0.09, 130, perfect);
  }

  function spireWall(ctx, edge, dir, width, h, base, step, active) {
    ctx.save();
    ctx.translate(edge, 0);
    ctx.scale(-dir, 1);
    const rim = dir > 0 ? '#f0c781' : '#86ebeb';
    const stone = ctx.createLinearGradient(0, 0, width, 0);
    stone.addColorStop(0, '#365777');
    stone.addColorStop(0.18, '#182f49');
    stone.addColorStop(0.35, '#10243f');
    stone.addColorStop(1, '#060e20');
    ctx.fillStyle = stone;
    ctx.fillRect(0, 0, width, h);
    ctx.fillStyle = '#050d1c77';
    ctx.fillRect(51, 0, width - 67, h);
    ctx.fillStyle = '#91bcdc30';
    for (const x of [7, 44, 51, width - 17]) ctx.fillRect(x, 0, 1, h);
    const mid = (width + 35) / 2;
    const a = Math.min((width - 82) * 0.31, step * 0.33);
    for (let y = base + step; y > -step; y -= step) {
      ctx.fillStyle = '#06101e';
      ctx.fillRect(0, y, width, 5);
      ctx.fillStyle = '#74a5c449';
      ctx.fillRect(0, y + 5, width, 1);
      ctx.fillRect(5, y - 4, width - 10, 1);
      ctx.beginPath();
      ctx.moveTo(mid - a, y - 10);
      ctx.lineTo(mid - a, y - step * 0.49);
      ctx.quadraticCurveTo(mid - a, y - step * 0.7, mid, y - step + 12);
      ctx.quadraticCurveTo(mid + a, y - step * 0.7, mid + a, y - step * 0.49);
      ctx.lineTo(mid + a, y - 10);
      ctx.closePath();
      ctx.fillStyle = '#0a1427';
      ctx.fill();
      ctx.strokeStyle = '#49718b77';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = rim + (active ? '75' : '36');
      ctx.fillRect(mid - 1, y - step * 0.68, 2, step * 0.49);
      ctx.fillRect(mid - 7, y - step * 0.43, 14, 1);
      if (active) drawGlow(ctx, mid, y - step * 0.43, 18, rim, 0.22);
      facet(ctx, mid, y - step * 0.43, 4.2, active ? rim : '#587a96');
    }
    ctx.fillStyle = rim + (active ? 'ff' : '88');
    ctx.fillRect(-1, 0, 3, h);
    ctx.restore();
  }

  function meteorPath(ctx, x, h, mt, threatened) {
    const fraction = unit(1 - mt.warn / 0.9);
    ctx.save();
    const column = ctx.createLinearGradient(x - 36, 0, x + 36, 0);
    column.addColorStop(0, '#ff553000');
    column.addColorStop(0.5, threatened ? '#ff44324a' : '#ff77552a');
    column.addColorStop(1, '#ff553000');
    ctx.fillStyle = column;
    ctx.fillRect(x - 36, 0, 72, h);
    ctx.strokeStyle = '#ff9177';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff9b72';
    ctx.fillRect(x - 24, 0, 2, h * fraction);
    ctx.fillRect(x + 22, 0, 2, h * fraction);
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const y = 50 + i * 11 + 30 * fraction;
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x + 10, y);
      ctx.stroke();
    }
    badge(ctx, threatened ? '落星  ·  A / D 换侧' : '落星  ·  已避开', x, 24, threatened ? '#ffa28b' : '#acddef', 13);
    ctx.restore();
  }

  function swordStep(ctx, wall, y, dir, index, bend, contact) {
    const color = dir > 0 ? '#f3ce84' : '#92faf0';
    ctx.save();
    ctx.translate(wall, y);
    ctx.scale(dir, 1);
    ctx.rotate(bend);
    ctx.save();
    ctx.scale(1, 0.5);
    drawSculptedBlade(ctx, index, 135, 32, -Math.PI / 2, color, 5.6);
    ctx.restore();
    ctx.fillStyle = '#0a192b';
    ctx.beginPath();
    ctx.roundRect(-5, -2, 147, 9, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(-3, -1, 140, 2);
    for (let i = 0; i < 9; i++) ctx.fillRect(10 + 14 * i, 2, 6, 2);
    facet(ctx, 0, 5, 7, color);
    if (contact > 0) {
      drawGlow(ctx, 96, 0, 66, color, 0.54 * contact, 0.22);
      ctx.globalAlpha = contact;
      ctx.strokeStyle = '#fff3be';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(96, 0, 12 + (1 - contact) * 40, 4 + (1 - contact) * 7, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Mode 6 & 7: Harbor & Patrol Actions
  function spawnHarborWave(st, W) {
    st.foes.length = 0;
    if (st.zone === 0) {
      st.foes.push(
        { kind: 0, x: W * 0.64, y: 0.36, hp: 160, max: 160, armor: 0, maxArmor: 0, cd: 1.5, wind: 0, air: 0, hurt: 0 },
        { kind: 0, x: W * 0.8, y: 0.74, hp: 170, max: 170, armor: 0, maxArmor: 0, cd: 2.1, wind: 0, air: 0, hurt: 0 }
      );
    } else if (st.zone === 1) {
      st.foes.push(
        { kind: 1, x: W * 0.68, y: 0.32, hp: 145, max: 145, armor: 0, maxArmor: 0, cd: 1.4, wind: 0, air: 0, hurt: 0 },
        { kind: 0, x: W * 0.58, y: 0.62, hp: 190, max: 190, armor: 0, maxArmor: 0, cd: 1.7, wind: 0, air: 0, hurt: 0 }
      );
    } else {
      showWarning('⚠ WARNING · 沉钟守港巨像镇守祭坛');
      st.foes.push(
        { kind: 2, boss: true, x: W * 0.76, y: 0.56, hp: 780, max: 780, armor: 100, maxArmor: 100, broken: 0, cd: 2.0, wind: 0, air: 0, hurt: 0 },
        { kind: 1, x: W * 0.88, y: 0.3, hp: 140, max: 140, armor: 0, maxArmor: 0, cd: 1.8, wind: 0, air: 0, hurt: 0 }
      );
    }
  }

  function harborSlash() {
    if (!gs || gs.mode !== 'harbor' || gs.paused || gs.film) return;
    const H = els.gameCv.clientHeight || 480;
    gs.pose = 1;
    gs.poseT = 0;
    gs.part = (gs.part % 3) + 1;
    playTone(440 + gs.part * 110, 0.11, 'triangle', 0.08, 90);
    const mult = gs.rushT > 0 ? 1.4 : 1.0;
    gs.foes.forEach((f) => {
      if (Math.abs(f.x - gs.x) < 138 && Math.abs(f.y - gs.y) < 0.28) {
        const dmg = Math.round((36 + gs.part * 10) * mult);
        f.hp -= dmg;
        f.hurt = 0.9;
        if (f.armor > 0) {
          f.armor = Math.max(0, f.armor - 18);
          if (f.armor === 0) {
            f.broken = 4.2;
            addPopup('✦ 破甲眩晕 +65%！', f.x, H * (0.53 + f.y * 0.39) - 96, '#96faf0', true);
          }
        }
        if (gs.part === 3 && !f.boss) f.air = 0.55;
        gs.energy = Math.min(100, gs.energy + 10 * (gs.ultChargeMul || 1));
        gs.combo++;
        gs.score += dmg;
        setCombo(gs.combo);
        const fy = H * (0.53 + f.y * 0.39);
        fireJuice(gs.part === 3 ? 0.38 : 0.18, gs.part === 3 ? 32 : 0, f.x, fy - 45, gs.part === 3 ? '#ffe69e' : '#94faf0', 12, 0.4);
        addPopup(gs.part === 3 ? `挑空 -${dmg}` : `-${dmg}`, f.x, fy - 70, '#ffe8a4', gs.part === 3);
      }
    });
  }

  function harborSkill() {
    if (!gs || gs.mode !== 'harbor' || gs.paused || gs.film || gs.skillCd > 0) return;
    const W = els.gameCv.clientWidth || 960;
    const H = els.gameCv.clientHeight || 480;
    gs.skillCd = 3.0;
    gs.pose = 2;
    gs.poseT = 0;
    gs.x = Math.max(70, Math.min(W - 70, gs.x + gs.face * 130));
    playTone(622.25, 0.16, 'triangle', 0.1, 220, true);
    gs.foes.forEach((f) => {
      if (Math.abs(f.x - gs.x) < 155 && Math.abs(f.y - gs.y) < 0.32) {
        const dmg = Math.round(98 * (gs.rushT > 0 ? 1.4 : 1) * (f.broken > 0 ? 1.65 : 1));
        f.hp -= dmg;
        f.hurt = 1;
        if (f.armor > 0) {
          f.armor = Math.max(0, f.armor - 40);
          if (f.armor === 0) f.broken = 4.5;
        }
        gs.energy = Math.min(100, gs.energy + 22 * (gs.ultChargeMul || 1));
        gs.combo++;
        gs.score += dmg;
        setCombo(gs.combo);
        fireJuice(0.52, 46, f.x, H * (0.53 + f.y * 0.39) - 48, '#96faf0', 20, 0.1);
        addPopup(`破甲突刺 -${dmg}`, f.x, H * (0.53 + f.y * 0.39) - 78, '#96faf0', true);
      }
    });
  }

  function harborDash() {
    if (!gs || gs.mode !== 'harbor' || gs.paused || gs.film || gs.dashCd > 0) return;
    const W = els.gameCv.clientWidth || 960;
    const H = els.gameCv.clientHeight || 480;
    gs.dashCd = 1.15;
    gs.dashT = 0.28;
    for (let i = 1; i <= 3; i++) {
      ghosts.push({ x: gs.x - gs.face * i * 18, y: H * (0.53 + gs.y * 0.39), face: gs.face, t: 0, d: 0.26 });
    }
    gs.x = Math.max(60, Math.min(W - 60, gs.x + gs.face * 96));
    if (gs.foes.some((f) => f.wind >= 0.48)) {
      gs.skillCd = 0;
      gs.rushT = 4.0;
      gs.score += 240;
      playTone(880, 0.18, 'triangle', 0.11, 260, true);
      fireJuice(0.62, 56, gs.x, H * (0.53 + gs.y * 0.39) - 40, '#ffe89e', 24, -0.4);
      addPopup('✦ 金圈极限闪避！战技重置 + 增伤40%', gs.x, H * (0.53 + gs.y * 0.39) - 86, '#ffe89e', true);
    } else {
      playTone(587.33, 0.09, 'sine', 0.07, 120);
    }
  }

  function harborUlt() {
    if (!gs || gs.mode !== 'harbor' || gs.paused || gs.film || gs.energy < 100) return;
    const ac = actors.get(HEROES[heroA].id);
    gs.energy = 0;
    gs.film = { who: 0, t: 0, dur: Math.min(2.9, ac?.motions?.[3]?.duration || 2.9), hitDone: false };
    els.btnSkipFilm.hidden = false;
    playTone(523.25, 0.3, 'triangle', 0.12, 523.25, true);
  }

  const ELEM_COLS = ['#ff785a', '#8ef8ff', '#d29eff', '#98f8b8', '#ffe38e', '#8ab8ff'];

  function patrolBlade(st, k) {
    const drift = st.motion ? Math.sin(st.t * 3 + k) * 2 : 0;
    const fan = (k - 2.5) * 0.4;
    const side = st.x < 100 ? -1 : st.x > els.gameCv.clientWidth - 100 ? 1 : st.face;
    return [st.x - side * (22 + Math.cos(fan) * 42), st.y - 55 + Math.sin(fan) * 42 + drift,
      -side * (Math.PI / 2 + fan)];
  }

  function paintVolley(ctx, sl, p, motion) {
    const dx = sl.tx - sl.x0, dy = sl.ty - sl.y0;
    const rise = sl.arc * Math.PI;
    const x = sl.x0 + dx * p;
    const y = sl.y0 + dy * p - Math.sin(p * Math.PI) * sl.arc;
    const direction = Math.atan2(dy - Math.cos(p * Math.PI) * rise, dx);
    if (motion) {
      // Sample the actual flight curve, so the wake follows the blade through the apex at any FPS.
      const tail = Math.max(0, p - 0.46);
      const trail = ctx.createLinearGradient(sl.x0 + dx * tail, sl.y0 + dy * tail - Math.sin(tail * Math.PI) * sl.arc, x, y);
      trail.addColorStop(0, sl.col + '00');
      trail.addColorStop(0.8, sl.col + 'de');
      trail.addColorStop(1, '#fffce3');
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const u = tail + (p - tail) * i / 8;
        ctx.lineTo(sl.x0 + dx * u, sl.y0 + dy * u - Math.sin(u * Math.PI) * sl.arc);
      }
      ctx.strokeStyle = sl.col + '36';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = trail;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    drawSculptedBlade(ctx, sl.blade, x, y, direction + Math.PI * 0.5, sl.col, 1.25, motion);
  }

  function tideCrystal(ctx, cr, st) {
    const lift = st.motion ? 2.5 * Math.sin(st.t * 3.6 + cr.y) : 0;
    const y = cr.y - 20 - lift;
    ctx.fillStyle = '#33243a82';
    ctx.beginPath();
    ctx.ellipse(cr.x, cr.y + 5, 21, 6, 0, 0, TAU);
    ctx.fill();
    drawGlow(ctx, cr.x, y, 36, cr.col, 0.42);
    facet(ctx, cr.x - 12, cr.y - 6, 6, cr.col);
    facet(ctx, cr.x + 13, cr.y - 9, 7.5, cr.col);
    facet(ctx, cr.x, y, 15, cr.col);
    ctx.save();
    ctx.translate(cr.x, y - 1);
    ctx.fillStyle = '#10243c';
    if (cr.kind === 'hp') {
      ctx.fillRect(-6, -2, 12, 4);
      ctx.fillRect(-2, -6, 4, 12);
    } else {
      ctx.rotate(0.68);
      ctx.fillRect(-1.5, -8, 3, 15);
      ctx.fillRect(-4, 2, 8, 2);
    }
    ctx.restore();
  }

  function pickupCrystals(ctx, st, rDt) {
    for (let i = st.pickups.length - 1; i >= 0; i--) {
      const item = st.pickups[i];
      item.t += rDt;
      const u = unit(item.t / 0.52);
      if (u >= 1) {
        st.pickups.splice(i, 1);
        continue;
      }
      const progress = u * u * (3 - 2 * u);
      const x = item.x + (st.x - item.x) * progress;
      const y = item.y + (st.y - 52 - item.y) * progress - Math.sin(u * Math.PI) * 52;
      const bounce = Math.sin(Math.min(1, u * 3) * Math.PI);
      drawGlow(ctx, x, y, 25, item.col, 0.4);
      facet(ctx, x, y, 9 * (1 - u * 0.65) + 3 * bounce, item.col);
    }
  }

  function hitNumber(target, amount, x, y, color) {
    const label = popups.find(p => p.target === target && p.t < 0.19);
    if (label) {
      label.total += amount;
      label.txt = `−${label.total}  ·  ${++label.count}击`;
      label.big = true;
    } else {
      addPopup(`−${amount}`, x, y, color, amount > 68);
      Object.assign(popups.at(-1), { target, total: amount, count: 1 });
    }
  }

  function patrolEvade() {
    if (!gs || gs.mode !== 'patrol' || gs.paused || gs.evadeCd > 0) return;
    gs.evadeCd = 1.25;
    gs.evadeT = 0.32;
    if (gs.motion) for (let i = 1; i <= 3; i++) {
      remember(ghosts, { x: gs.x - gs.face * i * 16, y: gs.y, face: gs.face, t: 0, d: 0.28 }, FX_LIMIT.ghosts);
    }
    const parried = gs.foes.find((f) => f.wind >= 0.45 && Math.hypot(f.x - gs.x, f.y - gs.y) < 230);
    if (parried) {
      parried.wind = 0;
      const dmg = Math.round(150 * gs.atkMult);
      parried.hp -= dmg;
      parried.hurt = 1;
      gs.volleyCd = 0;
      gs.score += 270;
      playTone(880, 0.18, 'triangle', 0.11, 320, true);
      fireJuice(0.68, 58, parried.x, parried.y - 40, '#96faf0', 26, 0.5);
      addPopup(`✦ 闪身六剑反击 -${dmg}！`, parried.x, parried.y - 84, '#96faf0', true);
    } else {
      playTone(659.25, 0.09, 'sine', 0.07);
    }
  }

  function bindArenaInputs() {
    els.gameCv.addEventListener('pointermove', (e) => {
      if (!gs) return;
      const r = els.gameCv.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      if (gs.mode === 'survivor') {
        gs.aimX = mx;
        gs.aimY = my;
      } else if (gs.mode === 'patrol') {
        gs.tx = mx;
        gs.ty = my;
        gs.mouseOn = true;
      }
    });
    els.gameCv.addEventListener('pointerdown', (e) => {
      if (!gs || gs.paused) return;
      const r = els.gameCv.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      if (gs.mode === 'survivor') {
        if (e.button === 2) survivorDash();
        else survivorJudgementCut(mx, my);
      } else if (gs.mode === 'spire') {
        if (e.button === 2) spireSwapSide();
        else spireShoot();
      } else if (gs.mode === 'patrol') {
        if (e.button === 2) patrolEvade();
        else gs.volleyCd = 0;
      } else if (gs.mode === 'harbor') {
        harborSlash();
      } else if (gs.mode === 'rhythm') {
        rhythmHit(my < r.height * 0.52 ? 0 : 1);
      }
    });
    els.gameCv.addEventListener('contextmenu', (e) => {
      if (gs) e.preventDefault();
    });
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (!overlay || overlay.hidden || document.getElementById('havenDialog')?.open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat && !combat?.key('Escape',false)) back();
        return;
      }
      if (!gs || els.arenaPane.hidden) return;
      if(combat){
        if(!gs.paused&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&combat.key(e.key,e.repeat)){
          e.stopImmediatePropagation();
          e.preventDefault();
        }
        return;
      }
      const k = e.key.toLowerCase();
      held.add(k);
      if (e.repeat && gs.mode !== 'rhythm' && gs.mode !== 'harbor') return;
      if (gs.paused) return;
      if (gs.mode === 'survivor') {
        if (k === ' ' || k === 'shift') {
          e.preventDefault();
          survivorDash();
        } else if (k === 'q') survivorQSkill();
        else if (k === 'j') survivorJudgementCut(gs.aimX, gs.aimY);
        else if (k === 'e') survivorUlt();
      } else if (gs.mode === 'rhythm') {
        if (k === 'd' || k === 'j' || k === 'arrowup') rhythmHit(0);
        else if (k === 'f' || k === 'k' || k === 'arrowdown') rhythmHit(1);
        else if (k === ' ') {
          e.preventDefault();
          rhythmHit(2);
        }
      } else if (gs.mode === 'spire') {
        if (k === ' ' || k === 'enter') {
          e.preventDefault();
          spireShoot();
        } else if (k === 'a' || k === 'd' || k === 'arrowleft' || k === 'arrowright') spireSwapSide();
      } else if (gs.mode === 'brawl' && k === 'r' && gs.phase === 'prep') {
        els.btnBagRot.click();
      } else if (gs.mode === 'harbor') {
        if (k === 'j') harborSlash();
        else if (k === 'k') harborSkill();
        else if (k === ' ') {
          e.preventDefault();
          harborDash();
        } else if (k === 'l' || k === 'e') harborUlt();
      } else if (gs.mode === 'patrol') {
        if (k === ' ' || k === 'shift') {
          e.preventDefault();
          patrolEvade();
        } else if (k === 'j') gs.volleyCd = 0;
      }
    },
    true
  );

  window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));

  // Main Widescreen Arena Stepper
  function stepArena(dt, rDt) {
    const st = gs;
    const cv = els.gameCv;
    const W = cv.clientWidth || 1160;
    const H = cv.clientHeight || 520;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d');
    const acA = actors.get(HEROES[heroA]?.id);
    const acB = actors.get(HEROES[heroB]?.id);
    const hCol = HEROES[heroA]?.col || '#8ef8ff';

    if (st.film) {
      st.film.t += rDt;
      const filmAc = st.film.who === 1 ? acB : acA;
      if (st.mode === 'survivor' && !st.motion) filmAc?.scene(ctx, 3, st.film.t, { camera: false, effects: false });
      else filmAc?.scene(ctx, 3, st.film.t);
      if (!st.film.hitDone && st.film.t >= st.film.dur * 0.66) {
        st.film.hitDone = true;
        if (st.mode === 'survivor') {
          st.swordRain = 1.5;
          st.foes.forEach((f) => {
            f.hp -= f.boss ? 310 : 999;
            f.hurt = 1;
          });
          st.score += 450;
          addPopup(`✦ ${HEROES[heroA].name} · 星海剑雨清场！`, W * 0.5, H * 0.3, '#fff2c4', true);
        } else if (st.mode === 'harbor') {
          st.foes.forEach((f) => {
            f.hp -= f.boss ? 350 : 999;
            f.hurt = 1;
            if (f.armor > 0) {
              f.armor = 0;
              f.broken = 5.0;
            }
          });
          st.score += 500;
          addPopup('✦ 终式肃清 · 护甲全破！', W * 0.52, H * 0.3, '#fff4ca', true);
        }
        fireJuice(0.95, 0, W * 0.55, H * 0.55, '#fff0c2', 40, 0.3);
      }
      if (st.film.t >= st.film.dur) {
        st.film = null;
        els.btnSkipFilm.hidden = true;
      }
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const local = FEEL_MODES.has(st.mode);
    ctx.save();
    if (local) {
      const [dx, dy] = cameraOffset(st);
      ctx.fillStyle = '#081424';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(dx, dy);
    } else {
      const sh = trauma * trauma * (juiceOn ? 1 : 0);
      ctx.translate(sh * 12 * Math.sin(shakeT * 1.7), sh * 8 * Math.sin(shakeT * 2.3));
    }

    if (st.mode === 'survivor') {
      st.t += dt;
      st.qCd = Math.max(0, st.qCd - dt);
      st.jCd = Math.max(0, st.jCd - dt);
      st.dashCd = Math.max(0, st.dashCd - dt);
      st.dashT = Math.max(0, st.dashT - dt);
      st.witchT = Math.max(0, st.witchT - rDt);
      st.swordRain = Math.max(0, st.swordRain - rDt);
      if (HEROES[heroA].id === 'lily') st.hp = Math.min(st.maxHp, st.hp + 2.4 * dt);
      const slow = st.witchT > 0 ? 0.24 : 1.0;

      const minFloorY = H * 0.55;
      const maxFloorY = H - 24;
      const depthScale = (y) => 0.84 + 0.24 * ((y - minFloorY) / Math.max(1, maxFloorY - minFloorY));

      paintHarborZone(ctx, W, H, 2, 0.94, st.motion ? st.t : 0);
      if (st.witchT > 0) {
        ctx.fillStyle = 'rgba(8, 30, 48, 0.44)';
        ctx.fillRect(-16, -16, W + 32, H + 32);
      }

      const py = st.pylon;
      py.y = clamp(py.y, minFloorY, maxFloorY);
      py.x = clamp(py.x, 72, W - 72);
      const inZone = Math.hypot(st.x - py.x, st.y - py.y) < py.r + 18;
      if (inZone) {
        const rate = (HEROES[heroA].id === 'shorekeeper' || HEROES[heroA].id === 'mornye' ? 40 : 31) * (st.ultChargeMul || 1);
        py.prog = Math.min(100, py.prog + dt * rate);
      }
      paintPylon(ctx, py, depthScale(py.y), inZone, st.motion ? st.t : 0);

      if (py.prog >= 100) {
        py.prog = 0;
        py.x = W * (0.22 + Math.random() * 0.56);
        py.y = minFloorY + Math.random() * (maxFloorY - minFloorY - 24);
        st.hp = Math.min(st.maxHp, st.hp + 32);
        st.score += 340;
        st.foes.forEach((f) => {
          if (Math.hypot(f.x - st.x, f.y - st.y) < 260) {
            f.hp -= 150;
            f.hurt = 1;
          }
        });
        fireJuice(0.75, 60, st.x, st.y, '#ffe69e', 32, 0.2);
        st.lv++;
        openSurvPerks('✦ 星碑共鸣爆发 · 赐予超武刻印');
        ctx.restore();
        return;
      }

      let vx = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
      let vy = (held.has('s') || held.has('arrowdown') ? 1 : 0) - (held.has('w') || held.has('arrowup') ? 1 : 0);
      if (vx || vy) {
        const l = Math.hypot(vx, vy);
        vx /= l;
        vy /= l;
      }
      const spd = st.spd * (st.dashT > 0 ? 2.6 : 1);
      st.x = Math.max(48, Math.min(W - 48, st.x + vx * spd * dt));
      st.y = Math.max(minFloorY, Math.min(maxFloorY, st.y + vy * spd * dt));
      if (Math.abs(vx) > 0.1) st.face = vx > 0 ? 1 : -1;

      st.waveCd -= dt;
      if (st.waveCd <= 0 && st.foes.length) {
        st.waveCd = HEROES[heroA].cls === 'swift' ? 0.66 : 0.82;
        st.slashCount++;
        let near = st.foes[0];
        let bestD = 1e9;
        for (const f of st.foes) {
          const d = Math.hypot(f.x - st.x, f.y - st.y);
          if (d < bestD) {
            bestD = d;
            near = f;
          }
        }
        const baseAng = Math.atan2(near.y - 26 - (st.y - 28), near.x - st.x);
        if (!vx) st.face = Math.cos(baseAng) >= 0 ? 1 : -1;
        st.slashPose = 1;
        st.slashT = 0;
        const count = st.waveCount + (HEROES[heroA].id === 'sakiko' && st.slashCount % 3 === 0 ? 2 : 0);
        const pierceCount = HEROES[heroA].id === 'cartethyia' ? 9 : HEROES[heroA].cls === 'pierce' ? 4 : 2;
        for (let m = 0; m < count; m++) {
          const a = baseAng + (m - (count - 1) * 0.5) * 0.22;
          st.waves.push({
            x: st.x,
            y: st.y - 26,
            vx: Math.cos(a) * 425,
            vy: Math.sin(a) * 425,
            a,
            life: 1.0,
            pierce: pierceCount,
          });
        }
      }

      for (let i = st.waves.length - 1; i >= 0; i--) {
        const wv = st.waves[i];
        wv.x += wv.vx * dt;
        wv.y += wv.vy * dt;
        wv.life -= dt;
        if (wv.life <= 0) {
          st.waves.splice(i, 1);
          continue;
        }
        drawGlow(ctx, wv.x, wv.y, 28, hCol, 0.3);
        ctx.save();
        ctx.translate(wv.x, wv.y);
        ctx.rotate(wv.a);
        ctx.strokeStyle = hCol;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.arc(-8, 0, 24, -0.9, 0.9);
        ctx.stroke();
        ctx.strokeStyle = '#fff9de';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(-5, 0, 21, -0.74, 0.74);
        ctx.stroke();
        ctx.restore();
        for (const f of st.foes) {
          if (f.hitCd <= 0 && Math.hypot(f.x - wv.x, f.y - 24 - wv.y) < f.r + 24) {
            const crit = HEROES[heroA].id === 'hutao' && st.hp < st.maxHp * 0.6 ? 1.45 : 1;
            const dmg = Math.round((36 + st.lv * 7) * crit);
            f.hp -= dmg;
            f.hitCd = 0.15;
            f.hurt = 0.9;
            f.vx = Math.cos(wv.a) * 65;
            fireJuice(0.14, 0, f.x, f.y - 28, hCol, 6, wv.a);
            addPopup(`${dmg}`, f.x, f.y - f.r - 26, hCol, crit > 1);
            if (--wv.pierce <= 0) {
              wv.life = 0;
              break;
            }
          }
        }
      }

      st.spawnCd -= dt * slow;
      if (st.spawnCd <= 0) {
        st.spawnCd = Math.max(0.42, 0.96 - st.t * 0.011);
        const side = Math.random() < 0.5 ? -36 : W + 36;
        const sy = minFloorY + 14 + Math.random() * (maxFloorY - minFloorY - 22);
        const boss1 = !st.boss1Out && st.t >= 13;
        const boss2 = !st.boss2Out && st.t >= 27;
        if (boss1) {
          st.boss1Out = true;
          showWarning('⚠ WARNING · 沉钟巨锤守港人突入广场');
        }
        if (boss2) {
          st.boss2Out = true;
          showWarning('⚠ WARNING · 深渊骸骨巨蟹领主降临');
        }
        const kind = boss2 ? 'crabBoss' : boss1 ? 2 : st.foes.length % 3 === 1 ? 1 : 0;
        const isB = boss1 || boss2;
        st.foes.push({
          x: side,
          y: sy,
          vx: 0,
          hp: isB ? 640 : 48 + st.t * 1.5,
          max: isB ? 640 : 48 + st.t * 1.5,
          r: isB ? 42 : 22,
          baseH: isB ? 132 : kind === 1 ? 86 : 98,
          spd: isB ? 58 : kind === 1 ? 68 : 84 + Math.random() * 22,
          kind,
          boss: isB,
          hitCd: 0,
          hurt: 0,
          wind: 0,
          beamCd: 2.3 + Math.random() * 1.4,
          seed: Math.random() * 6,
        });
      }

      for (let i = st.beams.length - 1; i >= 0; i--) {
        const b = st.beams[i];
        b.t += dt * slow;
        ctx.save();
        if (b.t < 0.75) {
          const gold = b.t >= 0.48;
          ctx.strokeStyle = gold ? '#ffe896' : 'rgba(255, 86, 72, 0.62)';
          ctx.lineWidth = gold ? 3 : 1.8;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(b.x0, b.y0);
          ctx.lineTo(b.x1, b.y1);
          ctx.stroke();
        } else if (b.t < 0.98) {
          ctx.strokeStyle = '#ea78ff';
          ctx.lineWidth = 10 * (1 - (b.t - 0.75) / 0.23);
          ctx.beginPath();
          ctx.moveTo(b.x0, b.y0);
          ctx.lineTo(b.x1, b.y1);
          ctx.stroke();
          if (!b.dealt && st.dashT <= 0) {
            b.dealt = true;
            const dx = b.x1 - b.x0;
            const dy = b.y1 - b.y0;
            const l2 = dx * dx + dy * dy || 1;
            const u = Math.max(0, Math.min(1, ((st.x - b.x0) * dx + (st.y - 24 - b.y0) * dy) / l2));
            if (Math.hypot(st.x - (b.x0 + u * dx), st.y - 24 - (b.y0 + u * dy)) < 22) {
              if (st.shield > 0) {
                st.shield--;
                addPopup('✦ 星轨护盾抵消激光！', st.x, st.y - 54, '#ffe6a3', true);
              } else st.hp = Math.max(0, st.hp - 16);
            }
          }
        } else st.beams.splice(i, 1);
        ctx.restore();
      }

      const blades = [];
      for (let i = 0; i < st.blades; i++) {
        const a = st.t * (st.mobiusEvo ? 4.8 : 3.9) + (i / st.blades) * Math.PI * 2;
        const bx = st.x + Math.cos(a) * (st.mobiusEvo ? st.bladeR * 1.25 : st.bladeR);
        const by = st.y - 26 + (st.mobiusEvo ? Math.sin(a * 2) * st.bladeR * 0.52 : Math.sin(a) * st.bladeR * 0.58);
        blades.push([bx, by, a, i]);
      }
      paintOrbit(ctx, st, blades, false, hCol);

      const renderQueue = [{ isHero: true, y: st.y }];
      for (let i = st.foes.length - 1; i >= 0; i--) {
        const f = st.foes[i];
        f.hitCd = Math.max(0, f.hitCd - dt);
        f.hurt = Math.max(0, f.hurt - dt * 3.8);
        f.vx = (f.vx || 0) * Math.exp(-dt * 9);
        const dx = st.x - f.x;
        const dy = st.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        f.face = dx >= 0 ? 1 : -1;
        f.walk = st.t * 5 + i;
        f.x += f.vx * dt;
        f.y = Math.max(minFloorY + 8, Math.min(maxFloorY, f.y));

        if (f.kind === 1 && d < 320) {
          f.beamCd -= dt * slow;
          f.wind = f.beamCd < 0.8 ? 1 - f.beamCd / 0.8 : 0;
          if (f.beamCd <= 0) {
            f.beamCd = 3.2;
            const ang = Math.atan2(st.y - 24 - (f.y - 38), st.x - f.x);
            st.beams.push({ x0: f.x, y0: f.y - 38, x1: f.x + Math.cos(ang) * 520, y1: f.y - 38 + Math.sin(ang) * 520, t: 0, dealt: false });
          }
        } else {
          f.x += (dx / d) * f.spd * dt * slow;
          f.y = Math.max(minFloorY + 8, Math.min(maxFloorY, f.y + (dy / d) * f.spd * dt * slow));
          f.wind = d < 95 ? 0.65 + 0.35 * Math.sin(st.t * 8) : 0;
        }

        if (f.hitCd <= 0) {
          for (const [bx, by] of blades) {
            if (Math.hypot(bx - f.x, by - (f.y - 26)) < f.r + 20) {
              const dmg = Math.round(((st.mobiusEvo ? 42 : 27) + st.lv * 6));
              f.hp -= dmg;
              f.hitCd = 0.19;
              f.hurt = 1;
              f.vx = f.x >= st.x ? 75 : -75;
              fireJuice(0.15, 0, f.x, f.y - 28, '#ffe49c', 6, Math.atan2(f.y - st.y, f.x - st.x));
              addPopup(`${dmg}`, f.x, f.y - f.r - 26, '#ffe49c', st.mobiusEvo);
              playTone(SONGS[0][(st.combo + i) % SONGS[0].length], 0.07, 'triangle', 0.045);
              if (st.chainBolt > 0) {
                const o = st.foes.find((x) => x !== f && Math.hypot(x.x - f.x, x.y - f.y) < 180);
                if (o) {
                  o.hp -= 28 * st.chainBolt;
                  o.hurt = 0.9;
                  ctx.strokeStyle = '#d4a8ff';
                  ctx.lineWidth = 2.5;
                  ctx.beginPath();
                  ctx.moveTo(f.x, f.y - 30);
                  ctx.lineTo((f.x + o.x) * 0.5 + 10, (f.y + o.y) * 0.5 - 45);
                  ctx.lineTo(o.x, o.y - 30);
                  ctx.stroke();
                }
              }
              break;
            }
          }
        }

        if (d < f.r + 16 && st.dashT <= 0) {
          if (st.shield > 0) {
            st.shield--;
            f.hp -= 95;
            addPopup('✦ 星轨护盾反震！', st.x, st.y - 55, '#ffe6a2', true);
          } else st.hp = Math.max(0, st.hp - (f.boss ? 20 : 11) * dt * 2.5);
        }

        if (f.hp <= 0) {
          st.score += f.boss ? 1000 : 65;
          st.ultCharge = Math.min(100, st.ultCharge + (f.boss ? 50 : 11) * (st.ultChargeMul || 1));
          st.combo++;
          setCombo(st.combo);
          st.shards.push({ x: f.x, y: f.y - 10, v: f.boss ? 5 : 1 });
          fireJuice(f.boss ? 0.92 : 0.28, f.boss ? 70 : 0, f.x, f.y - 28, f.boss ? '#ffe69c' : '#8ef8ec', f.boss ? 34 : 12, 0.6);
          st.foes.splice(i, 1);
          if (f.kind === 'crabBoss' && st.limit < 900) {
            ctx.restore();
            finishRun(true, '沉钟巨像与深渊巨蟹双首领讨伐凯旋！', st.score + st.hp * 6, `达成 LV.${st.lv} · 最高连击 ${st.maxCombo}`, 'survivor');
            return;
          }
          continue;
        }
        renderQueue.push(f);
      }

      renderQueue.sort((a, b) => a.y - b.y);
      for (const ent of renderQueue) {
        const ds = depthScale(ent.y);
        if (ent.isHero) {
          afterimages(ctx, acA, st, rDt, 106 * ds);
          drawGlow(ctx, st.x, st.y - 34 * ds, 46 * ds, hCol, 0.18);
          if (st.shield > 0) {
            ctx.strokeStyle = 'rgba(255, 228, 162, 0.78)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.ellipse(st.x, st.y - 38 * ds, 36 * ds, 46 * ds, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          st.slashT += dt;
          if (acA) {
            const mov = Math.hypot(vx, vy) > 0.05;
            if (st.slashPose > 0 && st.slashT < 0.42) {
              acA.draw(ctx, st.slashPose, st.slashT * 1.8, { x: st.x, y: st.y, height: 106 * ds, facing: st.face, effects: st.motion, weaponSkin: curSkin });
            } else {
              acA.draw(ctx, 0, st.t, {
                x: st.x,
                y: st.y,
                height: 106 * ds,
                facing: st.face,
                run: mov ? st.t * 10 : undefined,
                lean: st.dashT > 0 ? 0.95 : 0,
                weaponSkin: curSkin,
              });
            }
          }
        } else {
          const fh = ent.baseH * ds;
          if (ent.kind === 'crabBoss' && crabReady) {
            window.IslandActors?.enemy?.(ctx, st.t, {
              x: ent.x,
              y: ent.y + 10,
              height: fh * 1.1,
              raise: 0.45 + 0.4 * Math.sin(st.t * 4),
              hurt: st.motion ? ent.hurt : 0,
            });
          } else {
            struckWarden(ctx, { ...ent, h: fh }, st.t, st.motion);
          }
          const bw = ent.boss ? 76 : 40;
          const by = ent.y - fh * (ent.boss ? 1.18 : 1.02);
          ctx.fillStyle = '#070f1d';
          ctx.fillRect(ent.x - bw * 0.5, by, bw, 5);
          ctx.fillStyle = ent.boss ? '#ff6a5c' : '#f27c66';
          ctx.fillRect(ent.x - bw * 0.5, by, bw * Math.max(0, ent.hp / ent.max), 5);
        }
      }

      paintOrbit(ctx, st, blades, true, hCol);
      for (let i = st.jCuts.length - 1; i >= 0; i--) {
        const cut = st.jCuts[i];
        cut.t += rDt;
        if (cut.t >= cut.d) st.jCuts.splice(i, 1);
        else paintCut(ctx, cut, st.motion);
      }

      if (st.swordRain > 0 && st.motion) {
        for (let k = 0; k < 12; k++) {
          const rx = (k * 137 + st.t * 520) % W;
          const ry = (k * 89 + (1.5 - st.swordRain) * 680) % H;
          drawSculptedBlade(ctx, k, rx, ry, Math.PI, '#ffe596', 1.75, true);
        }
      }

      for (let i = st.shards.length - 1; i >= 0; i--) {
        const g = st.shards[i];
        const d = Math.hypot(st.x - g.x, st.y - 18 - g.y);
        if (d < st.magnet) {
          g.x += (st.x - g.x) * dt * 10;
          g.y += (st.y - 18 - g.y) * dt * 10;
        }
        if (d < 22) {
          const before=st.xp;
          st.xp += g.v;
          if(before<st.xpNeed/2&&st.xp>=st.xpNeed/2&&st.xp<st.xpNeed){
            addPopup('再收 '+(st.xpNeed-st.xp)+' 枚晋升',st.x,st.y-65,'#9afbec');
          }
          st.score += 30 * g.v;
          playTone(1046.5, 0.05, 'sine', 0.04);
          st.shards.splice(i, 1);
          if (st.xp >= st.xpNeed) {
            st.xp -= st.xpNeed;
            st.xpNeed = progression.shardNeed(++st.shardLevel,st.xpNeed);
            st.lv++;
            openSurvPerks();
            ctx.restore();
            return;
          }
          continue;
        }
        const ground = clamp(g.y + 10, minFloorY, maxFloorY);
        const scale = depthScale(ground) * (g.v > 1 ? 1.45 : 1);
        const lift = st.motion ? 1.8 * Math.sin(st.t * 3.6 + g.x * 0.2) : 0;
        ctx.fillStyle = '#041021aa';
        ctx.beginPath();
        ctx.ellipse(g.x, ground, 9 * scale, 3 * scale, 0, 0, TAU);
        ctx.fill();
        if (g.v > 1) {
          facet(ctx, g.x - 9, ground - 8, 5, '#74dfed');
          facet(ctx, g.x + 9, ground - 8, 5, '#74dfed');
        }
        facet(ctx, g.x, ground - 12 * scale + lift, 6.3 * scale, '#ffc950');
      }
      const labelY = py.y + 0.46 * py.r * depthScale(py.y) + 17;
      badge(ctx, `星碑  ${Math.floor(py.prog)}%`, py.x, Math.min(H - 16, labelY), inZone ? '#9ffff2' : '#ffe4a4');

      ctx.save();
      ctx.strokeStyle = 'rgba(150, 250, 240, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(st.aimX, st.aimY, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const bU = overlay.querySelector('#v38aBtnSurvUlt');
      if (bU) {
        bU.classList.toggle('pulse', st.ultCharge >= 100);
        const value = Math.floor(st.ultCharge);
        if (st.shownCharge !== value) {
          st.shownCharge = value;
          bU.innerHTML = value === 100 ? '<kbd>E</kbd> 释放星海奥义' : `<kbd>E</kbd> 奥义 ${value}%`;
        }
      }
      els.m1V.textContent = `${Math.ceil(st.hp)} / ${st.maxHp}${st.shield ? '  ◇' + st.shield : ''}`;
      els.m1F.style.width = `${(st.hp / st.maxHp) * 100}%`;
      els.m2V.textContent = `Lv.${st.lv}  ${st.xp}/${st.xpNeed} · 星碑 ${Math.floor(py.prog)}%`;
      els.m2F.style.width = `${unit(st.xp / st.xpNeed) * 100}%`;
      els.clockTxt.textContent = st.limit > 500 ? `${st.t.toFixed(1)}s` : `${Math.max(0, st.limit - st.t).toFixed(1)}s`;
      els.scoreTxt.textContent = `${Math.round(st.score)} 分`;

      if (st.hp <= 0 || (st.limit < 500 && st.t >= st.limit)) {
        ctx.restore();
        finishRun(st.hp > 0, st.hp > 0 ? '沉钟广场突围凯旋！' : '护盾耗尽撤离', st.score, `生存 ${st.t.toFixed(1)}s · LV.${st.lv}`, 'survivor');
        return;
      }
    } else if (st.mode === 'rhythm') {
      st.t += dt;
      const clashing = st.t < st.clashUntil;
      st.poseHold = Math.max(0, st.poseHold - rDt);
      if (!st.poseHold && !clashing) st.poseT += dt;
      if (!st.motion) st.heroYOff = 0;
      else if (!clashing) st.heroYOff *= Math.exp(-dt * 7);
      st.flash[0] = Math.max(0, st.flash[0] - dt * 5);
      st.flash[1] = Math.max(0, st.flash[1] - dt * 5);

      const halfIdx = Math.floor(st.t / (st.beatSec * 0.5));
      if (halfIdx > st.lastHalfBeat) {
        st.lastHalfBeat = halfIdx;
        if (soundOn) {
          if (halfIdx % 2 === 0) {
            playTone(126, 0.11, 'sine', 0.08, -80);
            playTone(BASS_ROOTS[Math.floor(halfIdx / 8) % 4], 0.28, 'triangle', 0.045);
          } else playTone(1350, 0.03, 'sine', 0.022, 180);
        }
      }
      if (st.holdPointer != null || held.has(' ') || held.has('d') || held.has('f') || held.has('j') || held.has('k')) {
        const activeHold = st.notes.find((n) => !n.hit && n.kind === 'hold' && st.t >= n.t && st.t <= n.endT);
        if (activeHold && Math.floor(st.t * 14) !== Math.floor((st.t - dt) * 14)) rhythmHit(2);
      }

      const fever = st.combo >= 15;
      const target = fever ? 1 : 0;
      st.eclipse = st.motion ? st.eclipse + clamp(target - st.eclipse, -rDt * 1.6, rDt * 1.6) : target;
      const y0 = H * 0.38;
      const y1 = H * 0.72;
      const jx = RHYTHM_X;
      paintCoastBg(ctx, W, H, true, 1, st.motion ? st.t : 0);
      paintEclipse(ctx, W, H, st.eclipse, st.motion ? st.t : 0);
      rhythmRails(ctx, st, W, H);
      let hand;
      if (acA) {
        if (st.pose > 0 && st.poseT > (acA.motions[st.pose]?.duration || 0.85)) st.pose = 0;
        const actor = acA.draw(ctx, st.pose, st.poseT, { x: 87, y: H * 0.8 + st.heroYOff, height: Math.min(130, H * 0.24),
          facing: 1, part: st.part, effects: st.motion, weaponSkin: clashing ? 'none' : curSkin });
        hand = actor?.rightHand;
      }
      for (const n of st.notes) {
        if (n.hit) continue;
        const rem = (n.kind === 'hold' ? n.endT : n.t) - st.t;
        if (rem < -0.22) {
          n.hit = true;
          st.combo = 0;
          st.hp = Math.max(0, st.hp - 7);
          st.hits++;
          setCombo(0);
          st.judgement = { grade: 'MISS', detail: '共鸣 −7', t: st.t };
          continue;
        }
        const nx = jx + (n.t - st.t) * NOTE_SPEED;
        if (nx <= W + 70) rhythmNote(ctx, n, nx, y0, y1, st.t);
      }
      if (clashing && hand) clashBlade(ctx, hand, (y0 + y1) * 0.5);
      rhythmVerdict(ctx, st, H);

      const acc = st.hits ? ((st.totalErr / st.hits) * 100).toFixed(1) : '100.0';
      els.m1V.textContent = `${st.hp}  ·  ${acc}%`;
      els.m1F.style.width = `${st.hp}%`;
      els.m2V.textContent = fever ? '狂热 ×1.5' : `${st.combo} / 15 连击`;
      els.m2F.style.width = `${unit(st.combo / 15) * 100}%`;
      els.clockTxt.textContent = `${Math.max(0, st.dur - st.t).toFixed(1)}s`;
      els.scoreTxt.textContent = `${st.score} 分`;

      if (st.hp <= 0 || st.t >= st.dur) {
        ctx.restore();
        finishRun(st.hp > 0, st.hp > 0 ? '黑海岸交响完美终奏！' : '乐章中断', st.score, `准度 ${acc}% · 最高连击 ${st.maxCombo} COMBO`, 'rhythm');
        return;
      }
    } else if (st.mode === 'spire') {
      st.t += dt;
      st.left = Math.max(0, st.left - dt);
      st.camFloor += (st.floor - st.camFloor) * Math.min(1, dt * 7);
      const swap = st.swap;
      const travel = swap && st.motion ? unit((st.t - swap.at) / 0.23) : 1;
      st.sideAnim = travel < 1 ? swap.from + (st.side - swap.from) * travel * travel * (3 - 2 * travel) : st.side;
      if (travel === 1) st.swap = null;
      const alt = Math.min(1, st.camFloor / 12);

      paintCoastBg(ctx, W, H, alt > 0.4, 1 - alt * 0.55, st.motion ? st.t : 0);
      const skyG = ctx.createLinearGradient(0, 0, 0, H);
      skyG.addColorStop(0, alt > 0.45 ? '#050816' : 'rgba(7, 13, 25, 0.34)');
      skyG.addColorStop(1, `rgba(12, 22, 42, ${0.32 + alt * 0.42})`);
      ctx.fillStyle = skyG;
      ctx.fillRect(0, 0, W, H);

      if (alt > 0.2) {
        drawGlow(ctx, W * 0.5, H * 0.2, 88 * alt, '#f2c86e', 0.35 * alt);
        ctx.strokeStyle = '#f2c86e';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(W * 0.5, H * 0.2, 38, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#070b16';
        ctx.beginPath();
        ctx.arc(W * 0.5, H * 0.2, 35, 0, Math.PI * 2);
        ctx.fill();
      }

      const leftWall = W * 0.24;
      const rightWall = W * 0.76;
      const baseY = H * 0.8;
      const stepH = H * 0.21;

      const settle = st.landing ? unit(1 - (st.t - st.landing.hit) / 0.26) ** 2 : 0;
      const curY = baseY - settle * stepH;
      spireWall(ctx, leftWall, 1, leftWall, H, curY, stepH, st.side === 0);
      spireWall(ctx, rightWall, -1, W - rightWall, H, curY, stepH, st.side === 1);

      st.meteorCd -= dt;
      if (st.meteorCd <= 0 && st.floor >= 1) {
        st.meteorCd = 3.6;
        st.meteors.push({ side: st.side, y: -30, warn: 0.9 });
      }
      for (let i = st.meteors.length - 1; i >= 0; i--) {
        const mt = st.meteors[i];
        const mx = mt.side === 0 ? leftWall + 96 : rightWall - 96;
        if (mt.warn > 0) {
          mt.warn -= dt;
          meteorPath(ctx, mx, H, mt, mt.side === st.side);
        } else {
          mt.y += 420 * dt;
          if (st.motion) {
            const tail = ctx.createLinearGradient(0, mt.y - 98, 0, mt.y);
            tail.addColorStop(0, '#ff592400');
            tail.addColorStop(1, '#ff874dea');
            ctx.fillStyle = tail;
            ctx.beginPath();
            ctx.moveTo(mx, mt.y - 98);
            ctx.lineTo(mx + 14, mt.y);
            ctx.lineTo(mx - 14, mt.y);
            ctx.fill();
          }
          drawGlow(ctx, mx, mt.y, 34, '#ff6a58', 0.42);
          facet(ctx, mx, mt.y, 13, '#ff7043');
          if (mt.side === st.side && Math.abs(mt.y - (baseY - 60)) < 28) {
            st.hearts--;
            st.combo = 0;
            setCombo(0);
            fireJuice(0.55, 45, mx, mt.y, '#ff6a58', 18);
            addPopup('陨星擦伤 -1♥', mx, mt.y - 20, '#ff8678', true);
            st.meteors.splice(i, 1);
            continue;
          }
          if (mt.y > H + 30) st.meteors.splice(i, 1);
        }
      }

      const landed = st.landing;
      const age = landed ? st.t - landed.at : -1;
      const contact = st.motion && age >= 0 ? unit(1 - age / 0.32) : 0;
      const bend = contact ? Math.sin(age * 42) * Math.exp(-age * 10) * 0.1 : 0;
      if (contact && !landed.emitted) {
        landed.emitted = true;
        fireJuice(0, 0, landed.side ? rightWall - 96 : leftWall + 96, curY, '#ffe3a3', 7);
      }
      const activeWall = st.side === 0 ? leftWall : rightWall;
      const dir = st.side === 0 ? 1 : -1;

      for (let f = -1; f <= 4; f++) {
        const fy = curY - f * stepH;
        const fn = st.floor + f;
        if (fn >= 0) {
          ctx.fillStyle = f === 1 ? '#ffe6a3' : '#b5cedf';
          ctx.font = '600 14px "Segoe UI"';
          ctx.textAlign = 'center';
          ctx.fillText(`${String(fn).padStart(2, '0')}F`, leftWall - 26, fy - 14);
          ctx.fillText(`${String(fn).padStart(2, '0')}F`, rightWall + 26, fy - 14);
        }
        if (f <= 0 && fn >= 0) {
          const left = f === 0 && landed?.side === 0;
          const right = f === 0 && landed?.side === 1;
          swordStep(ctx, leftWall, fy, 1, (fn * 2 + 2) % 12, left ? bend : 0, left ? contact : 0);
          swordStep(ctx, rightWall, fy, -1, (fn * 2 + 4) % 12, right ? bend : 0, right ? contact : 0);
        }
      }

      const nextFloor = st.floor + 1;
      const isWindFloor = nextFloor % 4 === 0;
      const targetY = curY - stepH;
      const jh = spJump(st);
      const shd = spShield(st);
      const fvReady = st.fever >= 100;
      const guide = st.shot || spireAim(st);
      const apex = guide.aim === 'perfect';
      const good = guide.aim === 'good';

      const coinSide = nextFloor % 2;
      const coinX = coinSide === 0 ? leftWall + 96 : rightWall - 96;
      const coinY = targetY - 12 + (st.motion ? Math.sin(st.t * 5) * 4 : 0);
      drawGlow(ctx, coinX, coinY, 22, '#ffe596', 0.38);
      ctx.strokeStyle = '#ffe596';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(coinX, coinY, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = apex ? '#ffe89e' : good ? '#8ef8ec' : '#ff7a6a';
      ctx.lineWidth = apex ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(leftWall, targetY);
      ctx.lineTo(rightWall, targetY);
      ctx.stroke();
      ctx.restore();

      const cue = st.shot ? '飞剑出手' : guide.aim === 'low' ? '等待跃起' : guide.aim === 'block' ? '红盾拦截'
        : guide.pierce ? '金刃破盾' : apex ? (isWindFloor ? '极准 · 乘风' : '极准 · 投剑') : '可以投剑';
      const cueColor = apex ? '#ffe59d' : good ? '#8ef8ec' : guide.aim === 'block' ? '#ff9989' : '#c5dbef';
      badge(ctx, `${nextFloor}F   ${cue}`, W * 0.5, H * 0.88, cueColor, 14);
      if (!st.endless) {
        for (let i = 0; i < st.goal; i++) {
          ctx.fillStyle = i < st.floor ? '#ffe398' : i === st.floor ? cueColor : '#63869c80';
          ctx.fillRect(W * 0.5 - 95 + 16 * i, H * 0.88 + 24, 13, i === st.floor ? 5 : 3);
        }
      }

      if (shd !== null) {
        const sy = targetY + shd * stepH * 0.76;
        ctx.fillStyle = fvReady ? 'rgba(235, 198, 116, 0.38)' : '#b42640';
        ctx.strokeStyle = fvReady ? '#ffeaa6' : '#ff9080';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(activeWall - 10, sy - 22, 20, 44, 5);
        ctx.fill();
        ctx.stroke();
      }

      if (st.shot) {
        const p = Math.min(1, (st.t - st.shot.t0) / 0.16);
        const startX = W * 0.5;
        const endX = activeWall + dir * 135;
        const bx = startX + (endX - startX) * p;
        ctx.save();
        ctx.translate(bx, targetY);
        ctx.scale(1, 0.5);
        drawSculptedBlade(ctx, (nextFloor * 2 + (st.side ? 4 : 2)) % 12, 0, 32, -dir * Math.PI * 0.5, '#ffe89e', 5.6, st.motion);
        ctx.restore();
        if (p >= 1) {
          const res = st.shot;
          st.shot = null;
          st.lastAt = st.t;
          st.springAt = st.t;
          if (res.aim === 'perfect' || res.aim === 'good') {
            const perf = res.aim === 'perfect';
            const gotCoin = st.side === coinSide;
            const climb = perf && isWindFloor ? 2 : 1;
            st.landH = Math.max(0, jh - 0.52);
            st.floor = Math.min(st.goal, st.floor + climb);
            st.combo++;
            st.beat = st.t + 0.17;
            st.landing = { hit: st.springAt, at: st.beat, side: st.side, emitted: false };
            if (gotCoin) st.score += 180;
            if (res.pierce) {
              st.fever = 0;
              st.score += 400;
              fireJuice(0.8, 70, activeWall, targetY, '#ff6d62', 30, 0.2);
              addPopup('✦ 破障金刃轰碎红盾 +400！', W * 0.5, targetY - 26, '#ffe89e', true);
            } else if (perf) {
              st.left += isWindFloor ? 1.8 : 1.3;
              st.fever = Math.min(100, st.fever + 36 * (st.ultChargeMul || 1));
              st.score += (165 + st.combo * 35) * climb;
              fireJuice(0.48, 45, activeWall, targetY, '#ffe89e', 22, 0.1);
              addPopup(
                climb === 2 ? '✦ 乘风二连跃 +2F！' : gotCoin ? '✦ 夺环极准 +180 (+1.3s)' : '✦ 极准 PERFECT (+1.3s)',
                W * 0.5,
                targetY - 26,
                '#ffe89e',
                true
              );
            } else {
              st.fever = Math.min(100, st.fever + 18 * (st.ultChargeMul || 1));
              st.score += 80 + st.combo * 20;
              fireJuice(0.22, 0, activeWall, targetY, '#8ef8ec', 10);
              addPopup(gotCoin ? '名剑夺环 +1F' : '名剑筑台 +1F', W * 0.5, targetY - 20, '#8ef8ec', false);
            }
            setCombo(st.combo);
            if (st.floor >= st.goal) {
              els.clockTxt.textContent = `${st.floor}F · ${st.left.toFixed(1)}s`;
              els.m2F.style.width = `${st.fever}%`;
              els.m2V.textContent = st.fever >= 100 ? '破障就绪' : `${Math.floor(st.fever)}%`;
              els.footControls.querySelectorAll('button').forEach(b => { b.disabled = true; });
              ctx.restore();
              finishRun(true, '双塔星穹 12 层极速登顶！', st.score + st.left * 30, `剩余 ${st.left.toFixed(1)}s · 最高连击 ${st.maxCombo}`, 'spire');
              return;
            }
          } else {
            st.hearts--;
            st.combo = 0;
            setCombo(0);
            playTone(185, 0.18, 'sawtooth', 0.08, -45);
            fireJuice(0.54, 46, activeWall, targetY, '#ff7868', 16);
            addPopup(res.aim === 'block' ? '棱镜红盾弹开！' : '跃起高度不足', W * 0.5, targetY - 20, '#ff8678', false);
          }
        }
      }

      const heroX = leftWall + 96 + (rightWall - 96 - (leftWall + 96)) * st.sideAnim;
      const launch = travel < 1 ? Math.sin(travel * Math.PI) : 0;
      const press = landed?.side === st.side ? Math.sin(bend) * 96 * unit(1 - jh * 3) : 0;
      const hy = curY - jh * stepH * 1.82 - launch * H * 0.052 + press;
      const facing = st.side === 0 ? -1 : 1;
      const height = Math.min(108, H * 0.26);
      if (travel < 1 && st.t - swap.sample > 0.023) {
        swap.sample = st.t;
        remember(ghosts, { x: heroX, y: hy, face: facing, phase: 0.46 + travel * 0.34, t: 0, d: 0.19 }, FX_LIMIT.ghosts);
      }
      afterimages(ctx, acA, st, rDt, height);
      drawGlow(ctx, heroX, hy - 36, 46, hCol, 0.22);
      acA?.draw(ctx, 0, st.t, { x: heroX, y: hy, height, facing, jump: travel < 1 ? 1 : jh,
        jumpPhase: travel < 1 ? 0.46 + travel * 0.34 : undefined, weaponSkin: curSkin });
      const bS = overlay.querySelector('#v38aBtnSpireShot');
      if (bS && st.lastCue !== cue) {
        st.lastCue = cue;
        bS.classList.toggle('pulse', !st.shot && (apex || good));
        bS.innerHTML = `<kbd>Space / 左键</kbd> ${st.shot ? '飞剑出手' : apex ? '极准 · 立即投剑' : '投掷名剑筑台'}`;
      }
      els.m1V.textContent = '♥'.repeat(Math.max(0, st.hearts));
      els.m1F.style.width = `${(st.hearts / st.maxHearts) * 100}%`;
      els.m2V.textContent = fvReady ? '✦ 破障就绪' : `${Math.floor(st.fever)}%`;
      els.m2F.style.width = `${st.fever}%`;
      els.clockTxt.textContent = `${st.floor}F · ${st.left.toFixed(1)}s`;
      els.scoreTxt.textContent = `${Math.round(st.score)} 分`;

      if (st.hearts <= 0 || st.left <= 0) {
        ctx.restore();
        finishRun(st.endless && st.floor >= 12, st.floor >= 12 ? `双塔天梯抵达 ${st.floor}F！` : '登塔试炼结算', st.score, `最高攀登 ${st.floor}F`, 'spire');
        return;
      }
    } else if (st.mode === 'brawl') {
      st.t += dt;
      st.poseT += dt;
      paintHarborZone(ctx, W, H, 1, 0.94, st.motion ? st.t : 0);

      const hx = Math.max(W * 0.54, 482);
      const hy = H * 0.81;
      const fx = W * 0.8;
      const fy = H * 0.81;
      if (st.phase === 'prep') {
        acA?.draw(ctx, 0, st.t, { x: hx, y: hy, height: 124, facing: 1, weaponSkin: curSkin });
        drawWarden(ctx, { kind: st.round >= 3 ? 2 : 0, x: fx, y: fy, h: st.round >= 3 ? 165 : 122, face: -1, wind: 0.3 }, st.t);
        badge(ctx, `${st.items.filter(it => it.gx >= 0).length} 件上阵  ·  共鸣 ×${st.synMult.toFixed(2)}`, hx, hy + 30, '#9affef');
        badge(ctx, `第 ${st.round} 轮  ·  守港人`, fx, fy + 30, '#ffe39d');
      } else if (st.phase === 'fight') {
        st.foeHurt = Math.max(0, st.foeHurt - dt * 3);
        st.foeCd -= dt;
        st.foeWind = st.foeCd < 0.7 ? 1 - st.foeCd / 0.7 : 0;
        if (st.foeCd <= 0) {
          st.foeCd = Math.max(0.95, 1.55 - st.round * 0.08);
          const fDmg = 25 + st.round * 9;
          st.hp = Math.max(0, st.hp - fDmg);
          fireJuice(0.32, 24, W * 0.32, hy - 50, '#ff7868', 12);
          addPopup(`-${fDmg}`, W * 0.32, hy - 78, '#ff8678', false);
        }

        const spdBonus = st.activeGear.some((g) => g.kind === 'spd') ? 1.24 : 1.0;
        st.activeGear.forEach((g, gi) => {
          g.timer -= dt * spdBonus;
          const ang = st.t * 2.5 + (gi / Math.max(1, st.activeGear.length)) * Math.PI * 2;
          drawSculptedBlade(ctx, g.blade, W * 0.3 + Math.cos(ang) * 52, hy - 58 + Math.sin(ang) * 22, ang + Math.PI * 0.5, g.col, 1.38, true);
          if (g.timer <= 0) {
            g.timer = g.cd;
            st.pose = g.kind === 'crit' ? 2 : 1;
            st.poseT = 0;
            if (g.heal) {
              st.hp = Math.min(st.maxHp, st.hp + g.heal);
              addPopup(`+${g.heal}`, W * 0.3, hy - 95, '#96ffbe', false);
            }
            const dmg = Math.round(g.atk * st.synMult * (g.kind === 'crit' ? 1.35 : 1));
            st.bolts.push({ x: W * 0.34, y: hy - 54, blade: g.blade, col: g.col, dmg });
            playTone(SONGS[0][(st.combo + gi) % SONGS[0].length], 0.09, 'triangle', 0.06, 80);
          }
          st.cooldowns[gi].style.transform = `scaleX(${unit(1 - g.timer / g.cd)})`;
        });

        for (let i = st.bolts.length - 1; i >= 0; i--) {
          const b = st.bolts[i];
          b.x += 700 * dt;
          if (st.motion) {
            const wake = ctx.createLinearGradient(b.x - 78, 0, b.x, 0);
            wake.addColorStop(0, b.col + '00');
            wake.addColorStop(1, b.col);
            ctx.fillStyle = wake;
            ctx.fillRect(b.x - 78, b.y - 2, 78, 4);
          }
          drawSculptedBlade(ctx, b.blade, b.x, b.y, Math.PI * 0.5, b.col, 1.6, st.motion);
          if (b.x >= fx - 24) {
            st.foeHp = Math.max(0, st.foeHp - b.dmg);
            st.foeHurt = 0.95;
            st.combo++;
            st.score += b.dmg;
            setCombo(st.combo);
            fireJuice(0.24, 18, fx, fy - 58, b.col, 14, 0.2);
            hitNumber('brawl-foe', b.dmg, fx, fy - (st.round >= 3 ? 204 : 152), b.col);
            st.bolts.splice(i, 1);
          }
        }

        if (acA && st.pose > 0 && st.poseT > (acA.motions[st.pose]?.duration || 0.9)) st.pose = 0;
        acA?.draw(ctx, st.pose, st.poseT || st.t, { x: W * 0.3, y: hy, height: 128, facing: 1, effects: st.motion, weaponSkin: curSkin });
        struckWarden(ctx, { kind: st.round >= 3 ? 2 : 0, x: fx, y: fy, h: st.round >= 3 ? 175 : 132, face: -1, wind: st.foeWind, hurt: st.foeHurt }, st.t, st.motion);

        if (st.foeHp <= 0) {
          if (st.round >= 5) {
            ctx.restore();
            finishRun(true, '五轮星盘自走棋全胜夺冠！', st.score + st.hp * 4, `星盘共鸣倍率 ×${st.synMult.toFixed(2)}`, 'brawl');
            return;
          }
          st.paused = true;
          reportPlaying(false);
          st.coins += 20;
          const offers = [...BAG_GEAR].sort(() => Math.random() - 0.5).slice(0, 3);
          els.dlgCard.innerHTML = `
            <small style="font:700 10.5px monospace;color:#8ef8ec">ROUND ${st.round} VICTORY · 铸币 +20</small>
            <h4>第 ${st.round} 轮告捷！挑选新神兵入盘</h4>
            <div class="v38a-perks">
              ${offers.map((g, idx) => `<button type="button" class="v38a-perk" data-bg="${idx}"><b>✦ ${g.name} (${g.cells.length}格)</b><small>${g.desc}</small></button>`).join('')}
            </div>`;
          els.dlgOverlay.hidden = false;
          els.dlgCard.querySelectorAll('[data-bg]').forEach((btn) => {
            btn.onclick = () => {
              const pick = { ...offers[+btn.dataset.bg], uid: st.nextUid++, gx: -1, gy: -1, r: 0 };
              st.items.push(pick);
              st.selUid = pick.uid;
              st.round++;
              st.phase = 'prep';
              st.paused = false;
              reportPlaying(true);
              els.dlgOverlay.hidden = true;
              renderBackpackPrep();
            };
          });
        } else if (st.hp <= 0) {
          ctx.restore();
          finishRun(false, `背包演武止步第 ${st.round} 轮`, st.score, `共鸣倍率 ×${st.synMult.toFixed(2)}`, 'brawl');
          return;
        }
      }
      els.m1V.textContent = `${Math.ceil(st.hp)} / ${st.maxHp}`;
      els.m1F.style.width = `${(st.hp / st.maxHp) * 100}%`;
      els.m2V.textContent = `×${st.synMult.toFixed(2)}`;
      els.m2F.style.width = `${Math.min(100, (st.synMult - 1) * 140)}%`;
      els.m3V.textContent = `第${st.round}轮 · ${Math.ceil(st.foeHp)}`;
      els.m3F.style.width = `${(st.foeHp / st.foeMax) * 100}%`;
      els.clockTxt.textContent = `ROUND ${st.round}/5`;
      els.scoreTxt.textContent = `${Math.round(st.score)} 分`;
    } else if (st.mode === 'harbor') {
      st.t += dt;
      st.poseT += dt;
      st.skillCd = Math.max(0, st.skillCd - dt);
      st.dashCd = Math.max(0, st.dashCd - dt);
      st.dashT = Math.max(0, st.dashT - dt);
      st.rushT = Math.max(0, st.rushT - dt);

      paintHarborZone(ctx, W, H, st.zone, 0.96, st.t);
      const zName = ['01 残船浅湾', '02 断桥回廊', '03 沉钟大祭坛'][st.zone];
      ctx.fillStyle = 'rgba(255, 232, 168, 0.88)';
      ctx.font = 'bold 12.5px "Microsoft YaHei UI"';
      ctx.textAlign = 'left';
      ctx.fillText(`◆ 战区：${zName}${st.rushT > 0 ? ' · ✦ 极限闪避增伤 +40%' : ''}`, 20, 24);

      let vx = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
      let vy = (held.has('s') || held.has('arrowdown') ? 1 : 0) - (held.has('w') || held.has('arrowup') ? 1 : 0);
      st.x = Math.max(54, Math.min(W - 54, st.x + vx * 258 * (st.spdMul || 1) * dt));
      st.y = Math.max(0.1, Math.min(0.94, st.y + vy * 0.75 * (st.spdMul || 1) * dt));
      if (vx) st.face = vx > 0 ? 1 : -1;

      const laneY = (yNorm) => H * (0.53 + yNorm * 0.39);
      for (let i = st.foes.length - 1; i >= 0; i--) {
        const f = st.foes[i];
        f.hurt = Math.max(0, f.hurt - dt * 3.5);
        if (f.broken > 0) f.broken = Math.max(0, f.broken - dt);
        if (f.air > 0) f.air = Math.max(0, f.air - dt);
        else {
          const dx = st.x - f.x;
          const dy = st.y - f.y;
          f.face = dx >= 0 ? 1 : -1;
          if (Math.abs(dx) > 95) f.x += Math.sign(dx) * (f.boss ? 68 : 92) * dt;
          if (Math.abs(dy) > 0.08) f.y += Math.sign(dy) * 0.24 * dt;
          f.cd -= dt * (f.broken > 0 ? 0.35 : 1);
          f.wind = f.cd < 0.9 ? 1 - f.cd / 0.9 : 0;
          if (f.cd <= 0) {
            f.cd = f.boss ? 2.4 : 2.1;
            if (st.dashT <= 0 && Math.abs(dx) < 130 && Math.abs(dy) < 0.26) {
              const dmg = f.boss ? 25 : 15;
              st.hp = Math.max(0, st.hp - dmg);
              fireJuice(0.45, 34, st.x, laneY(st.y) - 45, '#ff7868', 14);
              addPopup(`-${dmg}`, st.x, laneY(st.y) - 78, '#ff8678', false);
            }
          }
        }
        if (f.hp <= 0) {
          st.score += f.boss ? 1150 : 190;
          fireJuice(f.boss ? 0.92 : 0.35, f.boss ? 72 : 28, f.x, laneY(f.y) - 45, '#ffe59c', 26, 0.5);
          st.foes.splice(i, 1);
        }
      }

      if (st.foes.length === 0) {
        if (st.zone < 2) {
          st.zone++;
          st.x = 130;
          spawnHarborWave(st, W);
        } else {
          ctx.restore();
          finishRun(true, '沉钟遗港三战区全破通关！', st.score + st.hp * 6, `最高连击 ${st.maxCombo} · 用时 ${st.t.toFixed(1)}s`, 'harbor');
          return;
        }
      }

      for (const f of st.foes) {
        if (f.wind > 0.08) {
          const fy = laneY(f.y);
          const gold = f.wind >= 0.48;
          ctx.strokeStyle = gold ? '#ffe694' : '#ff6854';
          ctx.fillStyle = gold ? 'rgba(255, 224, 130, 0.22)' : 'rgba(255, 86, 68, 0.16)';
          ctx.lineWidth = gold ? 3 : 2;
          ctx.beginPath();
          ctx.ellipse(f.x + f.face * 42, fy, 74, 22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      [{ hero: true, y: st.y }, ...st.foes]
        .sort((a, b) => a.y - b.y)
        .forEach((ent) => {
          const ds = 0.86 + 0.22 * ent.y;
          if (ent.hero) {
            const hy = laneY(st.y);
            if (acA && st.pose > 0 && st.poseT > (acA.motions[st.pose]?.duration || 0.9)) st.pose = 0;
            acA?.draw(ctx, st.pose, st.poseT || st.t, {
              x: st.x,
              y: hy,
              height: 122 * ds,
              facing: st.face,
              part: st.part,
              run: (vx || vy) && st.pose === 0 ? st.t * 10 : undefined,
              lean: st.dashT > 0 ? 0.95 : 0,
              weaponSkin: curSkin,
            });
          } else {
            const fy = laneY(ent.y) - Math.sin(Math.min(1, ent.air / 0.55) * Math.PI) * 68;
            const fh = (ent.boss ? 168 : 114) * ds;
            drawWarden(ctx, { ...ent, y: fy, h: fh }, st.t);
            const bw = ent.boss ? 92 : 48;
            const by = fy - fh * 0.95;
            ctx.fillStyle = '#070f1d';
            ctx.fillRect(ent.x - bw * 0.5, by, bw, 6);
            ctx.fillStyle = '#ff6a5c';
            ctx.fillRect(ent.x - bw * 0.5, by, bw * Math.max(0, ent.hp / ent.max), 6);
            if (ent.maxArmor > 0) {
              ctx.fillStyle = ent.broken > 0 ? '#92faf0' : '#ffd878';
              ctx.fillRect(ent.x - bw * 0.5, by + 7, bw * (ent.broken > 0 ? ent.broken / 4.5 : ent.armor / ent.maxArmor), 3.5);
            }
          }
        });

      const boss = st.foes.find((f) => f.boss) || st.foes[0];
      els.m1V.textContent = `${Math.ceil(st.hp)} / ${st.maxHp}`;
      els.m1F.style.width = `${(st.hp / st.maxHp) * 100}%`;
      els.m2V.textContent = st.energy >= 100 ? '✦ L/E键终式就绪' : `${Math.floor(st.energy)}%`;
      els.m2F.style.width = `${st.energy}%`;
      els.m3V.textContent = boss ? `${Math.ceil(boss.hp)}` : '肃清';
      els.m3F.style.width = boss ? `${(boss.hp / boss.max) * 100}%` : '0%';
      els.clockTxt.textContent = `${zName.slice(0, 2)} · ${Math.max(0, st.limit - st.t).toFixed(0)}s`;
      els.scoreTxt.textContent = `${Math.round(st.score)} 分`;

      if (st.hp <= 0) {
        ctx.restore();
        finishRun(false, '遗港突围受挫撤离', st.score, `抵达 ${zName}`, 'harbor');
        return;
      }
    } else if (st.mode === 'patrol') {
      st.t += dt;
      st.evadeCd = Math.max(0, st.evadeCd - dt);
      st.evadeT = Math.max(0, st.evadeT - dt);
      st.volleyAnim = Math.max(0, st.volleyAnim - dt * 2.2);

      let vx = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
      let vy = (held.has('s') || held.has('arrowdown') ? 1 : 0) - (held.has('w') || held.has('arrowup') ? 1 : 0);
      if (vx || vy) {
        st.mouseOn = false;
        const l = Math.hypot(vx, vy);
        vx /= l;
        vy /= l;
      } else if (st.mouseOn) {
        const dx = st.tx - st.x;
        const dy = st.ty - st.y;
        const d = Math.hypot(dx, dy);
        if (d > 10) {
          vx = dx / d;
          vy = dy / d;
        }
      }
      st.x = Math.max(52, Math.min(W - 52, st.x + vx * 232 * (st.spdMul || 1) * (st.evadeT > 0 ? 2.3 : 1) * dt));
      st.y = Math.max(H * 0.5, Math.min(H * 0.77, st.y + vy * 195 * (st.spdMul || 1) * dt));
      st.scrollX += vx * 95 * dt;
      if (Math.abs(vx) > 0.1) st.face = vx > 0 ? 1 : -1;

      st.recoil = Math.max(0, st.recoil - rDt);
      paintPixelIsland(ctx, W, H, st.motion ? st.t : 0, st.motion ? st.scrollX : 0);

      st.volleyCd -= dt;
      if (st.volleyCd <= 0) {
        const targets = [...st.foes, ...st.crystals];
        let near = null;
        let bestD = 380;
        for (const tg of targets) {
          const d = Math.hypot(tg.x - st.x, tg.y - st.y);
          if (d < bestD) {
            bestD = d;
            near = tg;
          }
        }
        if (near) {
          st.volleyCd = 1.02;
          st.volleyAnim = 1.0;
          st.face = near.x >= st.x ? 1 : -1;
          playTone(659.25, 0.14, 'triangle', 0.09, 240, true);
          for (let k = 0; k < 6; k++) {
            const [x0, y0] = patrolBlade(st, k);
            st.slashes.push({
              x0, y0, arc: 18 + k * 17,
              tx: near.x + (k - 2.5) * 12,
              ty: near.y - 12 - k * 5,
              blade: st.swords[k],
              col: ELEM_COLS[k],
              u: -k * 0.055,
              target: near,
            });
          }
        }
      }

      if (st.slashes.length === 0) {
        for (let k = 0; k < 6; k++) {
          const [sx, sy, angle] = patrolBlade(st, k);
          drawSculptedBlade(ctx, st.swords[k], sx, sy, angle, ELEM_COLS[k], 1.21, st.motion);
        }
      }

      for (let i = st.slashes.length - 1; i >= 0; i--) {
        const sl = st.slashes[i];
        sl.u += dt * 4.3;
        if (sl.u < 0) continue;
        const p = Math.min(1, sl.u);
        if (i >= st.slashes.length - 24) paintVolley(ctx, sl, p, st.motion);
        if (p >= 1) {
          const tg = sl.target;
          if (tg && tg.hp > 0) {
            const dmg = Math.round(24 * st.atkMult);
            tg.hp -= dmg;
            tg.hurt = 0.9;
            st.combo++;
            st.score += dmg;
            setCombo(st.combo);
            const crystal = tg.kind === 'atk' || tg.kind === 'hp';
            fireJuice(0.16, 0, sl.tx, sl.ty, sl.col, 6, 0.3);
            if (!crystal) hitNumber(tg, dmg, tg.x, tg.y - (tg.boss ? 202 : 139), sl.col);
            if (crystal && tg.hp <= 0 && st.motion) {
              st.pickups.push({ x: tg.x, y: tg.y - 20, col: tg.col, t: 0 });
              fireJuice(0.23, 0, tg.x, tg.y - 16, tg.col, 9);
            }
            if (tg.kind === 'atk' && tg.hp <= 0) {
              st.atkMult += 0.2;
              st.crystals = st.crystals.filter((c) => c !== tg);
              addPopup('六剑攻击 +20%', tg.x, tg.y - 83, '#ffe69e', true);
            } else if (tg.kind === 'hp' && tg.hp <= 0) {
              st.maxHp += 45;
              st.hp += 45;
              st.crystals = st.crystals.filter((c) => c !== tg);
              addPopup('生命上限 +45', tg.x, tg.y - 83, '#96ffbe', true);
            }
          }
          st.slashes.splice(i, 1);
        }
      }

      for (let i = st.foes.length - 1; i >= 0; i--) {
        const f = st.foes[i];
        f.hurt = Math.max(0, (f.hurt || 0) - dt * 3);
        const dx = st.x - f.x;
        const dy = st.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        f.face = dx >= 0 ? 1 : -1;
        if (d > 115) {
          f.x += (dx / d) * (f.boss ? 58 : 74) * dt;
          f.y += (dy / d) * 45 * dt;
        }
        f.wind += dt * (f.boss ? 0.42 : 0.36);
        if (f.wind >= 0.45 && d < 230) {
          const ready = f.wind >= 0.72;
          ctx.beginPath();
          ctx.ellipse(st.x, st.y, 38 * (1.3 - f.wind * 0.5), 15, 0, 0, TAU);
          ctx.strokeStyle = '#15182fa8';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = ready ? '#ffffff' : '#ff725e';
          ctx.lineWidth = ready ? 3 : 2;
          ctx.stroke();
        }
        if (f.wind >= 1.0) {
          f.wind = 0;
          if (st.evadeT <= 0 && d < 185) {
            const dmg = f.boss ? 26 : 15;
            st.hp = Math.max(0, st.hp - dmg);
            st.recoil = 0.17;
            fireJuice(0.54, 36, st.x, st.y - 35, '#ff7868', 16, -0.6);
            addPopup(`-${dmg}`, st.x, st.y - 119, '#ff9883', true);
          }
        }
        if (f.hp <= 0) {
          st.score += f.boss ? 1100 : 230;
          fireJuice(f.boss ? 0.9 : 0.35, f.boss ? 68 : 25, f.x, f.y - 40, '#ffe59c', 26, 0.4);
          st.foes.splice(i, 1);
          continue;
        }
        struckWarden(ctx, { ...f, h: f.boss ? 152 : 108 }, st.t, st.motion);
        const bw = f.boss ? 84 : 46;
        const by = f.y - (f.boss ? 183 : 119);
        ctx.fillStyle = '#07101e';
        ctx.fillRect(f.x - bw * 0.5, by, bw, 5);
        ctx.fillStyle = '#ff6a5c';
        ctx.fillRect(f.x - bw * 0.5, by, bw * Math.max(0, f.hp / f.max), 5);
      }

      if (st.foes.length === 0) {
        ctx.restore();
        finishRun(true, '巡潮六剑肃清风铃岬首领！', st.score + st.hp * 5, `六剑增幅 ×${st.atkMult.toFixed(2)}`, 'patrol');
        return;
      }

      for (const cr of st.crystals) tideCrystal(ctx, cr, st);
      afterimages(ctx, acA, st, rDt, 114);
      const hurt = st.motion && st.recoil > 0;
      const attack = !hurt && st.volleyAnim > 0.4;
      acA?.draw(ctx, attack ? 1 : 0, attack ? 0.2 + (1 - st.volleyAnim) / 2.2 : st.t, {
        x: st.x - (hurt ? 6 * st.face * (st.recoil / 0.17) ** 2 : 0),
        y: st.y, height: 114, facing: st.face, effects: st.motion,
        run: Math.hypot(vx, vy) > 0.05 ? st.t * 10 : undefined,
        lean: hurt ? -0.85 : st.evadeT > 0 && st.motion ? 0.95 : 0,
        weaponSkin: curSkin,
      });
      for (const cr of st.crystals) {
        let y = cr.y + 28;
        for (const body of [st, ...st.foes]) {
          if (Math.abs(body.x - cr.x) < 105) y = Math.max(y, body.y + 26);
        }
        badge(ctx, cr.label, cr.x, Math.min(y, H - 18), cr.kind === 'atk' ? '#ffad98' : '#99ffce');
      }
      pickupCrystals(ctx, st, rDt);

      const boss = st.foes.find((f) => f.boss) || st.foes[0];
      els.m1V.textContent = `${Math.ceil(st.hp)} / ${st.maxHp}`;
      els.m1F.style.width = `${(st.hp / st.maxHp) * 100}%`;
      els.m2V.textContent = `六剑 ×${st.atkMult.toFixed(2)}`;
      els.m2F.style.width = `${unit(1 - st.volleyCd / 1.02) * 100}%`;
      els.m3V.textContent = boss ? `${Math.ceil(boss.hp)}` : '肃清';
      els.m3F.style.width = boss ? `${(boss.hp / boss.max) * 100}%` : '0%';
      els.clockTxt.textContent = `${st.t.toFixed(1)}s`;
      els.scoreTxt.textContent = `${Math.round(st.score)} 分`;

      if (st.hp <= 0) {
        ctx.restore();
        finishRun(false, '巡潮暂退回岸', st.score, `六剑增幅 ×${st.atkMult.toFixed(2)}`, 'patrol');
        return;
      }
    }

    for (let i = slashBursts.length - 1; i >= 0; i--) {
      const sb = slashBursts[i];
      sb.t += rDt;
      if (sb.t >= sb.d) {
        slashBursts.splice(i, 1);
        continue;
      }
      const u = sb.t / sb.d;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - u;
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.a);
      ctx.strokeStyle = sb.col;
      ctx.lineWidth = 4.5 * (1 - u);
      ctx.beginPath();
      ctx.moveTo(-36 * (0.5 + u), 0);
      ctx.lineTo(36 * (0.5 + u), 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * (1 - u);
      ctx.beginPath();
      ctx.moveTo(-24 * (0.5 + u), 0);
      ctx.lineTo(24 * (0.5 + u), 0);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.t += rDt;
      if (p.t >= p.d) {
        sparks.splice(i, 1);
        continue;
      }
      p.x += p.vx * rDt;
      p.y += p.vy * rDt;
      ctx.globalAlpha = 1 - p.t / p.d;
      if (local) {
        ctx.lineWidth = 0.6 + p.s * 0.36 * ctx.globalAlpha;
        ctx.strokeStyle = p.col;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x, p.y, p.s, p.s);
      }
    }
    ctx.globalAlpha = 1;

    for (let i = popups.length - 1; i >= 0; i--) {
      const f = popups[i];
      f.t += rDt;
      if (f.t >= f.d) {
        popups.splice(i, 1);
        continue;
      }
      const u = f.t / f.d;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - u) * 2.5);
      ctx.font = local ? `650 ${f.big ? 17 : 14}px "Segoe UI","Microsoft YaHei UI",sans-serif` : `800 ${f.big ? 16 : 12.5}px "Microsoft YaHei UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#050d1a';
      ctx.lineWidth = 3.5;
      const pad = local ? ctx.measureText(f.txt).width / 2 + 8 : 0;
      const x = local ? clamp(f.x, pad, W - pad) : f.x;
      const y = local ? clamp(f.y - (st.motion ? 32 * (1 - (1 - u) ** 2) : 0), 23, H - 8) : f.y - u * 30;
      ctx.strokeText(f.txt, x, y);
      ctx.fillStyle = f.col;
      ctx.fillText(f.txt, x, y);
      ctx.restore();
    }

    ctx.restore();
  }

  function isOpen() {
    return Boolean(overlay && !overlay.hidden);
  }

  function back() {
    if (!isOpen()) return false;
    if(closeSheet())return true;
    if(overlay.classList.contains('ar-film')){resetDemo();return true}
    if (activePierKey) {
      requestPierExit();
      return true;
    }
    if (gs && !els.arenaPane.hidden) {
      leaveRun();
      return true;
    }
    closeOverlay();
    return true;
  }

  let directLibraryRun = false;
  function leaveRun(){
    if(directLibraryRun) closeOverlay();
    else stopArena();
  }
  async function openOverlay(initialMode = 'survivor', opts = {}) {
    mountDom();
    const session=++openRevision;
    directLibraryRun=!!opts.libraryRun;
    els.btnBack.lastChild.textContent=directLibraryRun?'游戏库':'大厅';
    const fromLibrary=document.querySelector('.app')?.dataset.active==='games';
    els.btnClose.querySelector('span').textContent=fromLibrary?'游戏库':'终端';
    els.btnClose.title=fromLibrary?'返回游戏库  Esc':'返回终端  Esc';
    els.btnClose.setAttribute('aria-label',els.btnClose.title);
    prevFocus=document.activeElement;
    overlay.hidden=false;
    overlay.dataset.view='loading';
    buildModes();els.btnClose.focus({preventScroll:true});
    document.documentElement.classList.add('v38-arcade-open');
    window.dispatchEvent(new CustomEvent('isle-play', { detail: true }));

    await ensureAssetsLoaded();

    // Sync active companion hero if available
    let activeCharId = opts.characterId || '';
    if (!activeCharId) {
      try {
        const snap = await window.settingsAPI?.getSnapshot?.();
        activeCharId = snap?.current?.character || '';
      } catch {}
    }
    if (activeCharId) {
      const idx = HEROES.findIndex((h) => h.id === activeCharId);
      if (idx >= 0) {
        heroA = idx;
        if (heroB === heroA) heroB = (heroA + 1) % Math.max(1, HEROES.length);
        await ensureHeroLoaded(HEROES[heroA]?.id);
      }
    }

    if(session!==openRevision || overlay.hidden)return;
    browsingPier=false;
    curSection='action';
    if(initialMode!==curMode)optIdx=0;
    if (initialMode === 'studio3d') {
      browsingPier = true;
      curSection = 'studio3d';
      stopArena();
    } else if (initialMode && PIER.some((p) => p[0] === initialMode)) {
      if (opts.lobbyOnly) {
        browsingPier = true;
        curSection = isStudio3dKey(initialMode) ? 'studio3d' : 'workshop';
        if (isStudio3dKey(initialMode)) selectedStudio3d = initialMode; else selectedPier = initialMode;
        stopArena();
      } else {
        await openPierGame(initialMode,opts.petCats?'液体猫咪 3D · 互动版':undefined,!!opts.petCats);
      }
    } else {
      if (MODES.some((m) => m.id === initialMode)) curMode = initialMode;
      if(curMode==='tactics'&&!opts.characterId)restorePair();
      stopArena();
      if (opts.autoLaunch) {
        await launchMode(curMode);
      }
    }

    if (!lobbyRaf) lobbyRaf = requestAnimationFrame(tickLobby);
  }

  function closeOverlay() {
    if (!overlay || overlay.hidden) return false;
    if (slotGame(activePierKey) && activePierReady) {
      exitAfterSave = true;
      requestPierExit();
      return true;
    }
    stopArena();
    cancelAnimationFrame(lobbyRaf);
    lobbyRaf = 0;
    held.clear();
    ++openRevision;
    overlay.hidden = true;
    directLibraryRun=false;
    window.GameLibrary?.returned();
    prevFocus?.focus?.({preventScroll:true});
    document.documentElement.classList.remove('v38-arcade-open');
    window.dispatchEvent(new CustomEvent('isle-play', { detail: false }));
    window.refreshHavenUsage?.();
    return true;
  }

  window.ShoreArcadeV38 = {
    saveNames() {return Object.fromEntries(PIER.map(([id,name])=>[id,name]));},
    savesIdle() {return !activePierKey && !gs && (!isOpen() || overlay.dataset.view==='lobby') && !document.getElementById('tsHall');},
    rereadSaves() {
      savedData=loadArcadeSave();
      bests={...savedData.bests};
      savedData.career={...savedData.career};
      savedData.goals={...savedData.goals};
      window.GameLibrary?.returned();
      curSkin=SKINS.some(([id])=>id===savedData.curSkin)?savedData.curSkin:'character_accent';
      window.IslandActors?.setWeaponSkin?.(curSkin);
      if(!overlay)return;
      [...els.weaponStrip.children].forEach((b,i)=>{
        const on=SKINS[i]?.[0]===curSkin;
        press(b,on);b.classList.toggle('on',on);
      });
      if(curMode==='tactics')restorePair();
      if(HEROES.length && isOpen())refreshBrief();
    },
    catalog(){
      return [
        ...MODES.map(m=>({id:m.id,name:titleOf(m),kind:'action'})),
        ...PIER.map(([id,name])=>({id,name,kind:isStudio3dKey(id)?'studio3d':'casual'})),
      ].map(item=>({...item,genre:Gallery.info[item.id][0]}));
    },
    exhibits(){
      function footprint(id,kind){
        if(kind==='action'){
          const score=bests[id],career=savedData.career[id];
          if(!Number.isSafeInteger(score)||score<0)return {record:'',progress:''};
          const grade=career?.bestGrade;
          const rank=typeof grade==='string'&&grade?grade:
            id!=='tactics'&&Number.isSafeInteger(career?.combo)&&career.combo>0?'连击 '+comboGrade(career.combo).split(' ')[0]:'';
          return {record:'个人最佳 '+score.toLocaleString('zh-CN')+' 分'+(rank?' · '+rank:''),progress:''};
        }
        const goal=progression.goals[id],at=savedData.goals[id];
        const progress=goal&&Number.isSafeInteger(at)&&at>=0?goal.title+' '+at%goal.target+'/'+goal.target:'';
        return {record:pierSaveSubtitle(id,''),progress};
      }
      const card=(id,name,kind,i)=>({id,name,kind,...footprint(id,kind),genre:Gallery.info[id][0],text:Gallery.info[id][1],art:Gallery.cover(id,i,true),poster:id==='overdrive'?'../vendor/pier/overdrive-cover.png':id==='tavern'?'../vendor/pier/tavern-cover.jpg':undefined,colors:Gallery.sky[id]});
      return [
        ...MODES.map((m,i)=>card(m.id,titleOf(m),'action',i)),
        ...WORKSHOP_PIER.map(([id,name],i)=>card(id,name,'casual',i)),
        ...STUDIO3D_PIER.map(([id,name],i)=>card(id,name,'studio3d',i+7)),
      ];
    },
    openStudio3D(key){
      return key && isStudio3dKey(key) ? openOverlay(key) : openOverlay('studio3d');
    },
    async fromHall(id,play){
      if(!MODES.some(m=>m.id===id)&&!PIER.some(p=>p[0]===id))return;
      if(!isOpen())await openOverlay();
      if(!isOpen()||els.lobbyPane.hidden)return;
      selectGame(id,true);
      if(play)els.btnGo.click();
    },
    openOverlay,
    closeOverlay,
    isOpen,
    back,
    launchMode,
    openPierGame,
    stopArena,
    finishRun,
    getState() {
      return {
        open: isOpen(),
        curMode,
        heroId: HEROES[heroA]?.id || '',
        heroCount: HEROES.length,
        runningMode: gs?.mode || activePierKey || '',
        battle: combat?.state(),
        partnerId:curMode==='tactics'?HEROES[heroB]?.id:undefined,
        bests: { ...bests },
      };
    },
  };
})();
