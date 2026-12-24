(function () {
        'use strict';
        // =========================================================================

        // =========================================================================
        const GW = 400;
        const GH = 300;
        const GSIZE = GW * GH;

        // Coarse Fluid / Air Pressure & Velocity Grid (100 x 75, 4x4 cells per node)
        const FW = 100;
        const FH = 75;
        const FSIZE = FW * FH;

        // Element IDs
        const EL = {
          EMPTY: 0,
          BLOCK: 1,
          POWDER: 2,
          WATER: 3,
          FIRE: 4,
          SEED: 5,
          GUNPOWDER: 6,
          FAN: 7,
          ICE: 8,
          CLONE: 9,
          FIREWORKS: 10,
          OIL: 11,
          C4: 12,
          STONE: 13,
          MAGMA: 14,
          ACID: 15,
          NITRO: 16,
          LASER: 17,
          THUNDER: 18,
          METAL: 19,
          TORCH: 20,
          GAS: 21,
          SOIL: 22,
          GLASS: 23,
          BOMB: 24,
          ANT: 25,
          WOOD: 26,
          SALT: 27,
          SEAWATER: 28,
          STEAM: 29,
          VIRUS: 30,
          SUPERBALL: 31,
          BIRD: 32,
          SOAPY: 33,
          BASALT: 34,
          MOSS: 35,
          CRYSTAL: 36,
          SPRING: 37,
          DRAIN: 38,
          FUSE: 39,
          SNOW: 40,
          CLOUD: 41,
        };

        // Tool IDs (>= 100 for Objects & Special Manipulation Tools)
        const TOOL = {
          CLEAR: 100,
          AIR: 101,
          DRAG: 102,
          PLAYER: 103,
          FIGHTER: 104,
          BUBBLE: 105,
          BOX: 106,
          BALL: 107,
          WHEEL: 108,
        };

        const PALETTE_ITEMS = [
          {
            id: EL.POWDER,
            label: 'POWDER',
            cn: '粉尘',
            hex: '#ebd5a7',
            desc: '轻质可燃粉尘，极易被爆炸气浪与风扇卷起漩涡',
          },
          {
            id: EL.WATER,
            label: 'WATER',
            cn: '水',
            hex: '#2563eb',
            desc: '流动液体，灭火、冷却岩浆成石、滋润土壤与溶解盐',
          },
          { id: EL.FIRE, label: 'FIRE', cn: '火焰', hex: '#ff4500', desc: '上升热气流，引燃火药/油/瓦斯/C-4，融化冰块' },
          { id: EL.SEED, label: 'SEED', cn: '种子', hex: '#22c55e', desc: '接触土壤或水分后向上分枝生长为绿树，可被点燃' },
          {
            id: EL.GUNPOWDER,
            label: 'GUNPOWDER',
            cn: '火药',
            hex: '#78716c',
            desc: '遇火、激光或雷电立即产生爆轰冲击波与烈焰',
          },
          { id: EL.FAN, label: 'FAN', cn: '风扇', hex: '#38bdf8', desc: '固态风源，沿鼠标绘制拖动方向持续吹出强劲气流' },
          { id: EL.ICE, label: 'ICE', cn: '冰', hex: '#a5f3fc', desc: '冻结邻近水源，遇高温火焰或激光融化为水' },
          { id: EL.CLONE, label: 'CLONE', cn: '复制', hex: '#eab308', desc: '记住首个接触的元素并无限复制喷出' },
          { id: EL.FIREWORKS, label: 'FIREWORK', cn: '烟花', hex: '#f472b6', desc: '受热升空并在高空绽放五彩烟火粒子' },
          { id: EL.OIL, label: 'OIL', cn: '燃油', hex: '#92400e', desc: '浮于水面的易燃液体，点燃后持久猛烈燃烧' },
          { id: EL.C4, label: 'C-4', cn: '炸药', hex: '#fda4af', desc: '高威力塑胶炸药，悬空固定，引爆产生巨型气浪' },
          {
            id: EL.STONE,
            label: 'STONE',
            cn: '石头',
            hex: '#94a3b8',
            desc: '重质碎石堆叠成拱，极高温融为岩浆，可被强酸腐蚀',
          },
          { id: EL.MAGMA, label: 'MAGMA', cn: '岩浆', hex: '#ff5511', desc: '粘稠炽热熔岩，引燃万物，遇水沸腾凝结成石' },
          { id: EL.ACID, label: 'ACID', cn: '强酸', hex: '#d9ff00', desc: '溶解岩石金属生物，墙壁/玻璃/气泡可挡' },
          {
            id: EL.NITRO,
            label: 'NITRO',
            cn: '硝化甘油',
            hex: '#10b981',
            desc: '极不稳定绿色液体，剧烈撞击或受热即连环爆轰',
          },
          {
            id: EL.LASER,
            label: 'LASER',
            cn: '激光',
            hex: '#fef08a',
            desc: '沿拖动方向射出高能光束，穿透空气、烧穿物质并击破气泡',
          },
          {
            id: EL.THUNDER,
            label: 'THUNDER',
            cn: '雷电',
            hex: '#fef9c3',
            desc: '曲折劈下的闪电，可沿金属线与盐水导电引爆炸药',
          },
          {
            id: EL.METAL,
            label: 'METAL',
            cn: '金属',
            hex: '#64748b',
            desc: '坚固导电金属，用于搭建电路引线，会被强酸与盐水腐蚀',
          },
          { id: EL.TORCH, label: 'TORCH', cn: '火把', hex: '#fb923c', desc: '永不熄灭的固定火源，持续产生火焰与上升热流' },
          { id: EL.GAS, label: 'GAS', cn: '瓦斯', hex: '#c084fc', desc: '轻质弥散可燃气体，遇明火瞬间爆燃' },
          { id: EL.SOIL, label: 'SOIL', cn: '土壤', hex: '#a16207', desc: '吸水变湿润泥土，是种子生根发芽的理想基质' },
          {
            id: EL.GLASS,
            label: 'GLASS',
            cn: '玻璃',
            hex: '#67e8f9',
            desc: '耐强酸透明屏障，但在剧烈爆炸高压冲击波下会碎裂',
          },
          { id: EL.SALT, label: 'SALT', cn: '盐', hex: '#f8fafc', desc: '白色结晶粉末，溶于水生成可导电的盐水(SEAWATER)' },
          { id: EL.BOMB, label: 'BOMB', cn: '炸弹丸', hex: '#4ade80', desc: '接触任何其他元素即刻将其转化为剧烈爆炸火花' },
          { id: EL.ANT, label: 'ANT', cn: '蚂蚁', hex: '#ef4444', desc: '生命自动机生物，在土壤与岩石中自动挖掘迷宫通道' },
          {
            id: EL.VIRUS,
            label: 'VIRUS',
            cn: '病毒',
            hex: '#d946ef',
            desc: '经典紫红病毒：感染邻近物质并潜伏增殖，随后集体突变为宿主物质',
          },
          {
            id: EL.SUPERBALL,
            label: 'SUPERBALL',
            cn: '超弹粒',
            hex: '#34d399',
            desc: '超高弹性粒子，碰撞墙壁与斜面会持续高速反弹跳跃',
          },
          {
            id: EL.BIRD,
            label: 'BIRD',
            cn: '飞鸟',
            hex: '#fde047',
            desc: '集群飞行的飞鸟粒子，会在空中盘旋、停靠树木并躲避火焰爆炸',
          },
          {
            id: EL.SOAPY,
            label: 'SOAPY',
            cn: '肥皂水',
            hex: '#93c5fd',
            desc: '淡蓝肥皂液，受到风扇(FAN)或气压(AIR)吹拂时自动吹出真实防护气泡',
          },
          {
            id: EL.BLOCK,
            label: 'BLOCK',
            cn: '墙壁',
            hex: '#9ca3af',
            desc: '对齐 4x4 网格的坚不可摧灰墙，隔绝一切爆炸、强酸与气流',
          },
          {
            id: TOOL.BUBBLE,
            label: 'BUBBLE',
            cn: '气泡罩',
            hex: '#2dd4bf',
            desc: '生成弹性封闭防护气泡环，排开强酸雨与粉尘',
          },
          {
            id: TOOL.PLAYER,
            label: 'PLAYER',
            cn: '玩家',
            hex: '#ffffff',
            desc: '放置 P1(方头 WASD) 与 P2(圆头 方向键)，最多同时存在 2 名玩家',
          },
          {
            id: TOOL.FIGHTER,
            label: 'FIGHTER',
            cn: '格斗人',
            hex: '#fb7185',
            desc: '放置自主跳跃格斗的火柴人，会飞踢其他格斗人与玩家',
          },
          { id: TOOL.BOX, label: 'BOX', cn: '木箱', hex: '#d97706', desc: '可被玩家踢动与气浪掀飞的物理刚体方箱，可燃烧' },
          {
            id: TOOL.BALL,
            label: 'BALL',
            cn: '弹力球',
            hex: '#facc15',
            desc: '高弹性物理球体，玩家可踢球互动并吸收元素属性',
          },
          {
            id: TOOL.WHEEL,
            label: 'WHEEL',
            cn: '风车轮',
            hex: '#cbd5e1',
            desc: '带中心转轴的十字叶片轮，受水流或落沙冲击会持续旋转',
          },
          {
            id: TOOL.AIR,
            label: 'AIR',
            cn: '气压',
            hex: '#818cf8',
            desc: '主选制造正压冲击波，设为副选后使用可制造吸力。',
          },
          {
            id: TOOL.DRAG,
            label: 'DRAG',
            cn: '拖拽',
            hex: '#e2e8f0',
            desc: '用鼠标直接抓取并甩动火柴人、气泡罩、球体或粉尘团',
          },
          {
            id: TOOL.CLEAR,
            label: 'CLEAR',
            cn: '橡皮擦',
            hex: '#f43f5e',
            desc: '清除画笔范围内的墙壁(BLOCK)、所有粒子以及特殊物理实体',
          },
        ];

        // Base RGB Lookup + Glow Intensity + 3D Extrusion Height per Element ID
        const EL_R = new Uint8Array(48);
        const EL_G = new Uint8Array(48);
        const EL_B = new Uint8Array(48);
        const EL_GLOW = new Uint8Array(48);
        const EL_ZHEIGHT = new Float32Array(48);
        const EL_IS_SOLID = new Uint8Array(48);
        const EL_IS_LIQUID = new Uint8Array(48);

        function regEl(id, r, g, b, glow, zh, solid, liquid) {
          EL_R[id] = r;
          EL_G[id] = g;
          EL_B[id] = b;
          EL_GLOW[id] = glow;
          EL_ZHEIGHT[id] = zh;
          EL_IS_SOLID[id] = solid ? 1 : 0;
          EL_IS_LIQUID[id] = liquid ? 1 : 0;
        }

        regEl(EL.EMPTY, 0, 0, 0, 0, 0, false, false);
        regEl(EL.BLOCK, 162, 165, 172, 0, 20, true, false);
        regEl(EL.POWDER, 235, 213, 167, 0, 6, false, false);
        regEl(EL.WATER, 38, 108, 245, 35, 7, false, true);
        regEl(EL.FIRE, 255, 95, 15, 245, 8, false, false);
        regEl(EL.SEED, 52, 211, 88, 30, 7, false, false);
        regEl(EL.GUNPOWDER, 122, 114, 108, 0, 6, false, false);
        regEl(EL.FAN, 56, 189, 248, 70, 14, true, false);
        regEl(EL.ICE, 165, 243, 252, 45, 13, true, false);
        regEl(EL.CLONE, 228, 178, 20, 65, 16, true, false);
        regEl(EL.FIREWORKS, 244, 114, 182, 85, 7, false, false);
        regEl(EL.OIL, 158, 78, 22, 15, 7, false, true);
        regEl(EL.C4, 251, 152, 168, 25, 14, true, false);
        regEl(EL.STONE, 142, 154, 170, 0, 9, false, false);
        regEl(EL.MAGMA, 255, 88, 20, 235, 11, false, true);
        regEl(EL.ACID, 218, 255, 12, 220, 8, false, true);
        regEl(EL.NITRO, 16, 215, 128, 110, 7, false, true);
        regEl(EL.LASER, 248, 255, 120, 255, 9, false, false);
        regEl(EL.THUNDER, 255, 253, 190, 255, 11, false, false);
        regEl(EL.METAL, 100, 116, 139, 15, 15, true, false);
        regEl(EL.TORCH, 251, 146, 60, 200, 14, true, false);
        regEl(EL.GAS, 192, 132, 252, 75, 5, false, false);
        regEl(EL.SOIL, 156, 98, 24, 0, 8, false, false);
        regEl(EL.GLASS, 115, 235, 252, 60, 16, true, false);
        regEl(EL.BOMB, 74, 222, 128, 100, 7, false, false);
        regEl(EL.ANT, 239, 68, 68, 40, 7, false, false);
        regEl(EL.WOOD, 44, 168, 66, 15, 11, true, false);
        regEl(EL.SALT, 245, 248, 252, 10, 6, false, false);
        regEl(EL.SEAWATER, 58, 138, 255, 45, 7, false, true);
        regEl(EL.STEAM, 205, 225, 245, 25, 5, false, false);
        regEl(EL.VIRUS, 217, 70, 239, 130, 8, false, false);
        regEl(EL.SUPERBALL, 52, 211, 153, 60, 8, false, false);
        regEl(EL.BIRD, 253, 224, 71, 45, 8, false, false);
        regEl(EL.SOAPY, 147, 197, 253, 35, 7, false, true);

        // =========================================================================
        // 2. TYPED-ARRAY SIMULATION STATE & FLUID FIELD
        // =========================================================================
        const gridType = new Uint8Array(GSIZE); // Element ID
        const gridMeta = new Uint8Array(GSIZE); // Clone target / life / wetness / charge / direction
        const gridLife = new Uint8Array(GSIZE); // Timer / temperature / spark hue
        const gridVx = new Float32Array(GSIZE); // Sub-cell velocity X
        const gridVy = new Float32Array(GSIZE); // Sub-cell velocity Y
        const gridStamp = new Uint32Array(GSIZE); // Frame index so a cell moves once per step

        // Coarse Air Fluid Grid (Navier-Stokes style pressure & velocity)
        let airVx = new Float32Array(FSIZE);
        let airVy = new Float32Array(FSIZE);
        let airP = new Float32Array(FSIZE);
        let airVxN = new Float32Array(FSIZE);
        let airVyN = new Float32Array(FSIZE);
        let airPN = new Float32Array(FSIZE);
        const airBlock = new Uint8Array(FSIZE);

        // Special Objects Lists
        const players = []; // Max 2: slot 0 = Square Head (WASD), slot 1 = Circle Head (Arrows)
        const fighters = []; // Max 25 autonomous stickmen
        const bubbles = []; // Elastic closed-loop or arch force-field membranes
        const boxes = []; // Rigid physics boxes
        const balls = []; // Bouncy element-absorbing balls
        const wheels = []; // Spinning paddle wheels

        // Simulation Runtime State
        let isPaused = false;

        let frameTick = 0;
        let activeDotCount = 0;
        let bgMode = 1; // 0: 纯黑, 1: 辉光(Glow), 2: 气压(Air), 3: 风向线(Line)
        let borderMode = 0; // 0: 封闭(Wall), 1: 环绕(Loop), 2: 虚空(Void)
        let viewMode = '2d'; // '2d' | '3d'
        let left3DAction = 'draw'; // 'draw' | 'orbit'

        let selectedLeft = EL.POWDER;
        let selectedRight = TOOL.CLEAR;
        let brushRadius = 5;
        let lineDrawMode = false;
        let shapeDrawMode = 'free'; // 'free' | 'line' | 'rect' | 'ring'
        let showGridOverlay = false;
        let simSpeedMode = 1;
        const undoStack = [];
        const redoStack = [];
        const MAX_UNDO = innerWidth<750?8:16;
        const zoom2D = { scale: 1.0, panX: 0, panY: 0, goalScale: 1.0, goalPanX: 0, goalPanY: 0 };

        // =========================================================================
        // 3. SYNTHESIZED RETRO WEB AUDIO ENGINE (Optional, User-Toggled)
        // =========================================================================
        let audioCtx = null;
        let soundEnabled = false;
        let lastSfxTime = { boom: 0, zap: 0, sizzle: 0, jump: 0 };

        function ensureAudio() {
          if (!soundEnabled) return null;
          if (!audioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) audioCtx = new Ctx();
          }
          if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
          }
          return audioCtx;
        }

        function playSfx(kind) {
          if (!soundEnabled) return;
          const now = performance.now();
          if (now - (lastSfxTime[kind] || 0) < (kind === 'sizzle' ? 110 : 65)) return;
          lastSfxTime[kind] = now;
          const ctx = ensureAudio();
          if (!ctx) return;

          const t = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          if (kind === 'boom') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(125, t);
            osc.frequency.exponentialRampToValueAtTime(28, t + 0.24);
            gain.gain.setValueAtTime(0.14, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.26);
          } else if (kind === 'zap') {
            osc.type = 'square';
            osc.frequency.setValueAtTime(920, t);
            osc.frequency.exponentialRampToValueAtTime(190, t + 0.09);
            gain.gain.setValueAtTime(0.07, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.11);
          } else if (kind === 'sizzle') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(1400 + Math.random() * 800, t);
            gain.gain.setValueAtTime(0.025, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.055);
          } else if (kind === 'jump') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(280, t);
            osc.frequency.exponentialRampToValueAtTime(580, t + 0.09);
            gain.gain.setValueAtTime(0.07, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.11);
          }
        }

        // =========================================================================
        // 4. GRID HELPERS & CHEMICAL/PHYSICAL PRIMITIVES

        const $ = (id) => document.getElementById(id);
        const glyphs = {
          scene:
            'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l6-6 4 4 3-3 5 5M15 7h.01M16.5 7a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0',
          down: 'M6 9l6 6 6-6',
          replay: 'M3 4v6h6M3 10a9 9 0 1 1 2.4 8',
          step: 'M5 5l10 7-10 7zM19 5v14',
          pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
          play: 'M6 4l14 8-14 8Z',
          undo: 'M9 5l-6 6 6 6M3 11h11q7 0 7 8',
          redo: 'M15 5l6 6-6 6M21 11H10q-7 0-7 8',
          folder: 'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2zM2 10h20',
          muted: 'M3 9h4l5-5v16l-5-5H3zM17 10l5 5m0-5-5 5',
          sound: 'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6M19 5q6 7 0 14',
          settings:
            'M10 2h4l.7 2.7 2 .95 2.5-1.2 2.1 3.65-2.1 1.8v3.9l2.1 1.8-2.1 3.65-2.5-1.2-2 .95L14 22h-4l-.7-2.9-2-.95-2.5 1.2-2.1-3.65 2.1-1.8V10L2.7 8.2l2.1-3.65 2.5 1.2 2-.95L10 2M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
          help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3q-2 1-2 2.7M12 17.5h.01',
          square: 'M4 4h16v16H4z',
          cube: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
          minus: 'M5 12h14',
          plus: 'M5 12h14M12 5v14',
          fit: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M9 9h6v6H9z',
          expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
          collapse: 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
          dots: 'M3 3h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 10h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 17h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4z',
          cross: 'M12 2v5m0 10v5M2 12h5m10 0h5M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
          brush: 'M8 13 18 3q4-1 3 3L11 16M8 13l3 3q0 5-9 5c4-2 0-8 6-8Z',
          line: 'M6 18 18 6M7 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0M21 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
          circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
          fill: 'm3 12 9-9 8 8-9 9q-1 1-2 0l-6-6q-1-1 0-2M5 2l6 6M3 13h15m2 2q-4 6 0 6 4 0 0-6Z',
          erase: 'M3 14 14 3q1-1 2 0l5 5q1 1 0 2L11 20H8l-5-5q-.5-.5 0-1M8 9l8 8m-5 3h10',
          orbit: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 9 0 1 1-8 0 4 9 0 1 1 8 0M3 12h18',
          mirror: 'M12 2v4m0 4v4m0 4v4M8 5 2 17h6zM16 5l6 12h-6z',
          grid: 'M4 4h16v16H4zM4 9h16M4 15h16M9 4v16m6-16v16',
          trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
          search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
          close: 'm6 6 12 12M18 6 6 18',
          swap: 'M3 8h17l-4-4m5 12H4l4 4',
          save: 'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8',
          download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
          upload: 'M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5',
          mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM5 10h14M12 2v8',
          left: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM5 10h14M12 2v8M8 6v2m2-4v4',
          right: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM5 10h14M12 2v8M16 6v2m-2-4v4',
          check: 'M4 12l5 5L20 6',
          wind: 'M2 8h12a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M5 16h10a3 3 0 1 1-3 3',
          bolt: 'M13 2 4 14h7v8l9-13h-7Z',
        };
        function icon(key) {
          const solid = ['play', 'pause', 'dots'].includes(key);
          return (
            '<svg aria-hidden="true" viewBox="0 0 24 24" fill="' +
            (solid ? 'currentColor' : 'none') +
            '" stroke="currentColor" stroke-width="' +
            (solid ? 0.5 : 1.75) +
            '" stroke-linejoin="round" stroke-linecap="round"><path d="' +
            glyphs[key] +
            '"/></svg>'
          );
        }
        document.querySelectorAll('[data-icon]').forEach((n) => {
          n.insertAdjacentHTML('afterbegin', icon(n.dataset.icon));
          if (n.title) n.setAttribute('aria-label', n.title);
        });
        // Small hand-drawn material sprites in a 16 × 16 coordinate system.
        function sprite(id) {
          let s = '';
          function path(c, d) {
            s += '<path fill="#' + c + '" d="' + d + '"/>';
          }
          function box(c, x, y, w = 1, h = w) {
            path(c, 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h-' + w + 'Z');
          }
          function dot(c, x, y, r) {
            s += '<circle fill="#' + c + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
          }
          function cube(a, b, c) {
            path(b, 'M1 4 8 1 15 4 8 8Z');
            path(a, 'M1 4 8 8V15L1 11Z');
            path(c, 'M8 8 15 4V11L8 15Z');
          }
          function glint(x, y, c = 'fcf6ff') {
            box(c, x - 1, y, 3, 1);
            box(c, x, y - 1, 1, 3);
          }
          function drop(a, b, c) {
            path(a, 'M7 1h2v2h1v2h2v2h1v2h1v3h-2v2h-2v1H6v-1H4v-2H3V8h1V6h2V4h1Z');
            path(b, 'M7 3h2v2h1v2h1v3h-1v2H9v1H5v-1H4V8h1V7h1V5h1Z');
            box(c, 5, 8, 1, 3);
            box(c, 6, 6, 1, 2);
            box(c, 7, 11, 2, 1);
          }
          function pile(a, b, c) {
            path(a, 'M1 12h2v-2h2V7h2V5h3v3h2v2h2v2h1v2H1Z');
            path(b, 'M1 12h2v-2h2V7h2V5h2v3h1v3H7v1H4v1H1Z');
            box(c, 7, 6, 2, 1);
            box(c, 5, 9, 2, 1);
            box(c, 3, 6);
            box(b, 5, 3);
            box(c, 11, 4);
            box(c, 9, 2);
            box(b, 12, 12);
            box(a, 8, 10);
          }
          function flame(a, b, c) {
            path(a, 'M6 1h3v2h2v3h1V5h1v2h1v5h-2v2h-2v1H6v-1H4v-2H2V7h1V5h1v2h2Z');
            path(b, 'M8 4h1v3h1v2h2v4h-2v2H6v-1H4V9h2v1h1V7h1Z');
            path(c, 'M8 9h1v2h1v3H9v1H6v-4h2Z');
          }
          function orb(a, b, c) {
            dot(a, 8, 8, 6.7);
            dot(b, 7.3, 7.4, 5.7);
            box(c, 4, 5, 2, 2);
            box(c, 6, 4, 2, 1);
          }
          switch (id) {
            case 1:
              cube('8993ab', 'dce4f4', '555d73');
              box('545a73', 1, 7, 1);
              break;
            case 2:
              pile('c78a43', 'f3c673', 'fff1b0');
              break;
            case 3:
              drop('2470f3', '4bb6ff', 'e7fcff');
              break;
            case 4:
              flame('ef4625', 'ff8d17', 'fff09a');
              break;
            case 5:
              box('8cb24c', 7, 7, 2, 7);
              path('69c853', 'M7 10H4V9H2V7H1V4h4v1h2Z');
              path('a5ed66', 'M8 8V5h2V3h2V2h4v3h-2v2h-2v1Z');
              box('b48044', 4, 13, 8, 2);
              break;
            case 6:
              pile('565870', '898b98', 'd6d3c8');
              glint(12, 6, 'ffae4a');
              break;
            case 7:
            case 108:
              for (let k = 0; k < 4; k++) {
                s += '<g transform="rotate(' + k * 90 + ' 8 8)">';
                path(id == 7 ? '72c4eb' : 'c7a278', id == 7 ? 'M7 8 4 3 6 1h4l-1 7Z' : 'M7 9V2h2v7ZM5 1h6v3H5Z');
                s += '</g>';
              }
              dot('484966', 8, 8, 3);
              dot('fce499', 8, 8, 1.6);
              break;
            case 8:
              cube('6fccea', 'e4ffff', '56a3d5');
              path('dcfdff', 'M2 5 5 7 2 9ZM9 8l4-2-4 6z');
              glint(12, 4);
              break;
            case 9:
              cube('bf8136', 'ffe999', 'edab2f');
              path('fff1a0', 'M3 8h3v1H3zm1-1h1v3H4ZM10 9h3v1h-3zm1-1h1v3h-1Z');
              break;
            case 10:
              for (let k = 0; k < 8; k++) {
                s += '<g transform="rotate(' + k * 45 + ' 8 8)">';
                box(['fa6682', 'f4bc52', 'ee8cfa', '67d9fa'][k % 4], 7, 1, 1.6, 3.8);
                s += '</g>';
              }
              glint(8, 8, 'fff598');
              break;
            case 11:
              drop('88401a', 'db7828', 'ffcf70');
              break;
            case 12:
            case 24:
              if (id == 12) {
                box('c83b52', 2, 6, 12, 8);
                box('ff7c84', 3, 6, 10, 2);
                box('3a3243', 2, 9, 12, 3);
                box('ffe9bc', 6, 9, 4, 3);
              } else {
                orb('393b56', '646582', 'abb6d3');
              }
              box('de9940', 8, 3, 2, 3);
              box('e6ad5f', 9, 2, 3, 1);
              glint(12, 2, 'fff294');
              break;
            case 13:
            case 34:
            case 22: {
              let dirt = id === 22,
                rock = id === 34;
              cube(
                dirt ? 'ac6739' : rock ? '625c89' : '898b9e',
                dirt ? 'e2a15f' : rock ? '9697b7' : 'c6c8d3',
                dirt ? '7a402f' : rock ? '3a355e' : '616477',
              );
              box(dirt ? '79432c' : '484761', 4, 8, 2, 1);
              box('ffffff55', 2, 6, 2, 1);
              box('ffffff55', 9, 10, 2, 1);
              break;
            }
            case 14:
              cube('e74815', 'ff9e23', '952645');
              path('ffe569', 'M1 4 6 3l2 1 2-1 5 1-4 2V9h-1V6L7 5 5 7V10H4V6Z');
              box('ff9a17', 8, 10, 1, 3);
              break;
            case 15:
              drop('6ca922', 'bcf044', 'faffba');
              box('d0ff79', 12, 2, 2);
              box('8ddb41', 3, 3);
              break;
            case 16:
            case 33:
              box('a6d9df', 6, 2, 4, 5);
              path('b9e6f4', 'M6 5h4l5 8v1H1v-1Z');
              path(id == 16 ? '16c891' : '55a4ff', 'M5 9h6l2 4H3Z');
              box('ffe8c8', 5, 1, 6, 2);
              box('e3fcff', 6, 10, 2);
              if (id == 33) dot('a1e2ff', 12, 5, 2);
              break;
            case 17:
              path('dc5567', 'M1 12 13 1h2v2L4 15H1Z');
              path('fff6cd', 'M1 14 14 1h1L2 14Z');
              glint(11, 4);
              break;
            case 18:
              path('ffce39', 'M9 1h5L9 7h4L4 16l2-7H2Z');
              path('fff4ae', 'M9 1h3L6 8H3Z');
              break;
            case 19:
              cube('889db4', 'd3e5fe', '526178');
              path('dce6f9', 'M1 5 6 7 3 11 1 10ZM9 8l5-3-5 8Z');
              break;
            case 20:
              box('bb8046', 6, 8, 4, 7);
              box('67464b', 5, 8, 6, 3);
              s += '<g transform="translate(3 0) scale(.63)">';
              flame('ed5325', 'ffa02e', 'ffff9f');
              s += '</g>';
              break;
            case 21:
            case 29:
            case 41: {
              let a = id == 21 ? 'b180e7' : id === 41 ? '879dcd' : '97aaca',
                b = id === 21 ? 'e4c2ff' : 'd2eaff';
              dot(a, 5, 9, 4);
              dot(a, 11, 9, 4);
              dot(b, 8, 6, 4);
              box(b, 4, 7, 9, 3);
              if (id === 41) for (let x = 4; x < 15; x += 4) box('54baff', x, 13, 1, 2);
              else {
                box(b, 2, 3, 2);
                box(b, 13, 2);
              }
              break;
            }
            case 23:
              cube('476775', 'a6edff', '3a859c');
              path('b1eaf0', 'M1 4 8 7 15 4 8 9ZM3 7 5 8 3 11ZM11 8l3-2-3 5Z');
              glint(13, 4);
              break;
            case 25:
              for (let x = 3; x <= 11; x += 4) {
                path('ee9864', 'M' + (x - 2) + ' 3h1l3 5-3 5h-1l2-5Z');
                dot('e85843', x + 1, 8, x === 3 ? 3 : 2);
              }
              box('fff9d4', 12, 7);
              break;
            case 26:
              cube('ae6637', 'f8be76', '864327');
              box('d08641', 3, 7, 1, 5);
              box('7e4126', 5, 8, 1, 4);
              box('c47442', 11, 7, 1, 5);
              box('a55931', 6, 3, 4, 2);
              box('ebad65', 7, 4, 2, 1);
              break;
            case 27:
              pile('9fb4cf', 'f2f1f2', 'ffffff');
              break;
            case 28:
              drop('006d9a', '13c6d5', 'f1fafd');
              glint(12, 3);
              break;
            case 30:
              for (let x = 0; x < 8; x++)
                s += '<path fill="#eb58b7" transform="rotate(' + x * 45 + ' 8 8)" d="M7 1h2v4H7z"/>';
              dot('c659bd', 8, 8, 5);
              dot('fa93df', 7, 7, 3);
              box('651b65', 5, 6, 2);
              box('651b65', 9, 8, 2);
              break;
            case 31:
              orb('079882', '3cdfac', 'd0fff7');
              break;
            case 32:
              path('ffbe40', 'M1 7h3l3 2-2-7h3l3 5h3v4h-3l-3 2H5l-3-2Z');
              box('fff498', 7, 5, 2, 4);
              box('20202c', 12, 8);
              box('fd823b', 14, 9, 2, 1);
              break;
            case 35:
              cube('865538', '6ad861', '574034');
              path('40a451', 'M1 4 8 7 15 4v3l-3 2v2l-2-1-2 2-3-3-2 1-2-2Z');
              box('b1ed5a', 6, 2, 3, 2);
              break;
            case 36:
              path('9667ff', 'M3 6 8 1l5 5v5l-5 5-5-5Z');
              path('ebc9ff', 'M3 6 8 1v6ZM3 6l5 1v8Z');
              path('7243d3', 'M8 7l5-1-5 10Z');
              glint(12, 4);
              break;
            case 37:
            case 38:
              cube('4c6173', '94a8b3', '37495d');
              path(id === 37 ? '63e5ff' : '121422', 'M3 4 8 2 13 4 8 6Z');
              if (id === 37) box('47bfff', 6, 4, 4, 10);
              else path('e4acf7', 'M6 8h4v3h2l-4 4-4-4h2Z');
              break;
            case 39:
              path('e8ae64', 'M1 13h2v-3h2V7h4V4h3v2h-1v3H7v3H5v3H1Z');
              glint(12, 4, 'ff7127');
              glint(11, 3, 'ffee83');
              break;
            case 40:
              for (let k = 0; k < 6; k++)
                s +=
                  '<path fill="#b2eaff" transform="rotate(' + k * 60 + ' 8 8)" d="M7 1h2v3l2-2v2L9 6v3H7V6L5 4V2l2 2Z"/>';
              break;
            case 100:
              path('f29bbb', 'M1 10 10 1l5 5-9 9H5Z');
              path('fff3e7', 'M1 10 5 6l5 5-4 4H5Z');
              break;
            case 101:
            case 102:
              return icon(id === 101 ? 'wind' : 'cross').replace('<svg ', '<svg style="color:#b7c6fc" ');
            case 103:
            case 104: {
              let a = id == 103 ? 'f0ecff' : 'ff7776';
              box(a, 5, 1, 6, 5);
              box(a, 7, 6, 2, 5);
              box(a, 3, 7, 10, 2);
              box(a, 5, 10, 2, 5);
              box(a, 9, 10, 2, 5);
              box('202234', 6, 3);
              box('202234', 9, 3);
              break;
            }
            case 105:
              orb('79e4f7', '384160', 'ffffff');
              box('e9a8ff', 9, 12, 3, 1);
              break;
            case 106:
              box('dd9642', 1, 2, 14, 13);
              box('865032', 3, 4, 10, 9);
              path('edaa54', 'M3 4h2l8 7v2h-2L3 6Zm0 7 8-7h2v2l-8 7H3Z');
              break;
            case 107:
              orb('e57530', 'ffb742', 'fff9bb');
              break;
          }
          return '<svg aria-hidden="true" class="pixel" viewBox="0 0 16 16" shape-rendering="crispEdges">' + s + '</svg>';
        }

        let worldDirty = true,
          needsDraw = true,
          effects = !matchMedia('(prefers-reduced-motion: reduce)').matches,
          mirror = false;
        const directions = [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
          ],
          spawnOrder = [1, 2, 3, 0];

        // Simulation randomness belongs to the world. Audio and sky never advance it.
        let seed = 517325;
        function random() {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        }
        function hash(x, y) {
          let h = Math.imul(x, 2246822519) ^ Math.imul(y, 3266489917);
          h = Math.imul(h ^ (h >>> 13), 0x7feb352d);
          return (h ^ (h >>> 16)) >>> 0;
        }
        function addItem(id, label, cn, hex, desc) {
          PALETTE_ITEMS.push({ id, label, cn, hex, desc });
        }
        addItem(26, 'WOOD', '木材', '#b57043', '固定的可燃材料。遇火会缓慢燃烧，适合搭桥或搭建引火架。');
        addItem(28, 'BRINE', '盐水', '#31b5d6', '可以导电，长期接触会腐蚀金属。接触晶簇时可析出新晶体。');
        addItem(29, 'STEAM', '蒸汽', '#b7daf2', '受热产生的水汽会上升，冷却后部分凝成水。');
        addItem(34, 'BASALT', '玄武岩', '#8378b0', '固定的火山岩。耐热，可被强酸溶蚀或被爆炸破坏。');
        addItem(35, 'MOSS', '苔藓', '#5fd569', '沿潮湿的岩石和木材蔓延。遇到火焰会燃烧。');
        addItem(36, 'CRYSTAL', '晶簇', '#b583ff', '接触盐水会缓慢长出发光晶体。可用强酸清除。');
        addItem(37, 'SPRING', '泉眼', '#58cdf9', '持续向下放出水流。配合排水口和风车轮，搭出循环水景。');
        addItem(38, 'DRAIN', '排水口', '#8276a9', '吸收相邻的液体、气体和松散粒子。不会破坏固定结构。');
        addItem(39, 'FUSE', '引线', '#ed994c', '遇火或通电后依次燃烧，点燃烟花和炸药。浇水可熄灭。');
        addItem(40, 'SNOW', '雪', '#bfeaff', '飘落的雪会冻结水面，遇热会融成水。');
        addItem(41, 'CLOUD', '雨云', '#b0c9e4', '悬在空中缓慢降雨。画得越宽，雨滴就越多。');
        regEl(EL.WOOD, 166, 95, 51, 0, 10, true, false);
        regEl(EL.BASALT, 76, 66, 110, 0, 13, true, false);
        regEl(EL.MOSS, 69, 188, 100, 0, 12, true, false);
        regEl(EL.CRYSTAL, 180, 125, 255, 135, 12, true, false);
        regEl(EL.SPRING, 97, 212, 255, 85, 8, true, false);
        regEl(EL.DRAIN, 78, 69, 114, 5, 7, true, false);
        regEl(EL.FUSE, 228, 160, 73, 0, 7, true, false);
        regEl(EL.SNOW, 206, 236, 255, 6, 4, false, false);
        regEl(EL.CLOUD, 178, 204, 229, 8, 6, true, false);
        regEl(EL.WATER, 38, 137, 249, 28, 6, false, true);
        const offsets = [1, -1, GW, -GW, 1 - GW, -1 - GW, GW + 1, GW - 1];
        function neighbor(i, x, k) {
          if ((x === 0 && (k === 1 || k === 5 || k === 7)) || (x === GW - 1 && (k === 0 || k === 4 || k === 6))) return -1;
          return i + offsets[k];
        }
        function ignite(i) {
          const t = gridType[i];
          if (t === EL.FUSE && !gridLife[i]) gridLife[i] = 5;
          else if (t === EL.FIREWORKS && !gridMeta[i]) {
            gridMeta[i] = 1;
            gridLife[i] = 32 + ((random() * 23) | 0);
            gridVy[i] = -2.9;
            gridVx[i] = (random() - 0.5) * 1.7;
          } else if (t === EL.WOOD) gridMeta[i] = 45;
          else if (t === EL.MOSS || t === EL.OIL || t === EL.GAS || t === EL.POWDER)
            setCell(i % GW, (i / GW) | 0, EL.FIRE, 0, 31, 0, -0.4);
          else if (t === EL.C4 || t === EL.GUNPOWDER || t === EL.NITRO)
            triggerExplosion(i % GW, (i / GW) | 0, t === EL.C4 ? 24 : 13, t === EL.C4 ? 10 : 6);
        }
        function special(t, i, x, y, parity) {
          if (t === EL.BASALT) return;
          if (t === EL.SPRING || t === EL.CLOUD) {
            if (y < GH - 1 && !gridType[i + GW] && random() < (t === EL.SPRING ? 0.91 : 0.012)) {
              setCell(x, y + 1, EL.WATER, t === EL.SPRING ? 231 : 0, 0, (random() - 0.5) * 0.22, t === EL.SPRING ? 1 : 0);
            }
            return;
          }
          if (t === EL.DRAIN) {
            // Submerged overflow outlets leave a standing head of water.
            if (gridMeta[i]) {
              const j = i - GW;
              if (
                gridType[i - (gridMeta[i] + 1) * GW] === EL.WATER &&
                gridType[j] &&
                !EL_IS_SOLID[gridType[j]] &&
                random() < 0.255
              ) {
                for (let k = 2; k <= gridMeta[i]; k++) if (!gridType[i - k * GW]) return;
                clearCell(j);
              }
              return;
            }
            for (let k = 0; k < 8; k++) {
              let j = neighbor(i, x, k);
              if (gridType[j] && !EL_IS_SOLID[gridType[j]]) clearCell(j);
            }
            return;
          }
          if (t === EL.CRYSTAL || t === EL.MOSS) {
            if (random() > 0.024) return;
            let j = neighbor(i, x, (random() * 4) | 0),
              q = gridType[j];
            if (q === undefined) return;
            if (t === EL.CRYSTAL && q === EL.SEAWATER) {
              setCell(j % GW, (j / GW) | 0, t, (1 + random() * 3) | 0);produce(2);
            }
            if (t === EL.MOSS && q === EL.WATER) {
              for (let k = 0; k < 4; k++) {
                const b = gridType[neighbor(j, j % GW, k)];
                if ((b === EL.BASALT || b === EL.WOOD) && random() < 0.22) {
                  setCell(j % GW, (j / GW) | 0, EL.MOSS);
                  break;
                }
              }
            }
            return;
          }
          if (t === EL.FUSE) {
            let burning = gridLife[i],
              wet = false;
            for (let k = 0; k < 8; k++) {
              const j = neighbor(i, x, k),
                nt = gridType[j];
              if (nt === EL.WATER || nt === EL.SEAWATER) wet = true;
              if (
                !burning &&
                (nt === EL.FIRE ||
                  nt === EL.MAGMA ||
                  nt === EL.TORCH ||
                  nt === EL.THUNDER ||
                  (nt === EL.METAL && gridLife[j] > 0))
              )
                burning = 5;
            }
            if (wet) {
              gridLife[i] = 0;
              return;
            }
            if (burning && !(gridLife[i] = burning - 1)) {
              setCell(x, y, EL.FIRE, 0, 21, 0, -0.8);
              for (let k = 0; k < 8; k++) ignite(neighbor(i, x, k));
            }
            return;
          }
          if (t === EL.SNOW) {
            if (y + 1 >= GH && borderMode === 2) {
              clearCell(i);
              return;
            }
            const ny = wrapY(y + 1),
              j = ny * GW + x,
              nt = gridType[j];
            if (nt === EL.WATER && random() < 0.08) {
              setCell(x, ny, EL.ICE);
              return;
            }
            if (nt === EL.FIRE || nt === EL.MAGMA || nt === EL.TORCH || nt === EL.STEAM) {
              setCell(x, y, EL.WATER);
              return;
            }
            if (random() < 0.45 || ny >= GH) return;
            const f = (y >> 2) * FW + (x >> 2),
              dx = Math.sign(airVx[f] + (random() - 0.5) * 1.7);
            const nx = wrapX(x + (random() < 0.38 || Math.abs(airVx[f]) > 0.2 ? dx : 0));
            if (inBounds(nx, ny) && !gridType[ny * GW + nx]) swapCells(i, ny * GW + nx, parity);
            else if (!nt) swapCells(i, j, parity);
          }
        }
        // Equalize connected pools. A transfer always moves exactly one cell.
        // The row below the free surface must be liquid throughout the transfer.
        const shelves = new Int32Array(GW);
        function levelPools() {
          const inv = (frameTick & 1) !== 0;
          for (let y = GH - 1; y >= 2; y--) {
            let tail = 0,
              last = 0;
            for (let x = 0; x < GW; x++) {
              const i = y * GW + (inv ? GW - 1 - x : x),
                t = gridType[i];
              if (!EL_IS_LIQUID[t] || (t === EL.MAGMA && frameTick % 5 !== 0) || Math.abs(gridVy[i]) > 1.5) {
                last = 0;
                continue;
              }
              if (t !== last) {
                last = t;
                tail = 0;
              }
              const a = i - GW,
                b = i - 2 * GW;
              if (gridType[a] === 0) {
                if (tail) {
                  let j = shelves[--tail];
                  // Move the surface particle, leaving no air pockets in the donor column.
                  while (j >= GW && gridType[j - GW] === t && Math.abs(gridVy[j - GW]) < 1.45 && gridMeta[j - GW] !== 231)
                    j -= GW;
                  swapCells(j, a, frameTick);
                  gridVx[a] = inv ? -0.35 : 0.35;
                  gridVy[a] = 0;
                }
              } else if (gridType[a] === t && gridType[b] === t && gridMeta[b] !== 231 && Math.abs(gridVy[b]) < 1.45) {
                shelves[tail++] = b;
              }
            }
          }
        }
        const waves = [];
        function pulse(x, y, r, kind = 0) {
          if (!effects || waves.length >= 22) return;
          waves.push({ x, y, r, t: frameTick, kind });
        }
        function drawWaves(z) {
          for (let k = waves.length - 1; k >= 0; k--) {
            const w = waves[k],
              f = (frameTick - w.t) / 17;
            if (f >= 1) {
              waves.splice(k, 1);
              continue;
            }
            const p = 1 - f,
              rad = w.r * (1 - p * p);
            const color = w.kind === 1 ? [0.49, 0.84, 1] : w.kind === 2 ? [1, 0.37, 0.71] : [1, 0.72, 0.32];
            for (let n = 0; n < 36; n++) {
              let a = (n * Math.PI) / 18,
                b = a + 0.135;
              if ((n * 5) % 7 > p * 8) continue;
              let u = gxToWorld(w.x),
                v = gyToWorld(w.y);
              pushSeg(
                u + Math.cos(a) * rad,
                v + Math.sin(a) * rad,
                z,
                u + Math.cos(b) * rad,
                v + Math.sin(b) * rad,
                z,
                color[0] * p,
                color[1] * p,
                color[2] * p,
              );
            }
          }
        }
        function conductive(sx, sy) {
          const start = sy * GW + sx;
          if (gridLife[start] >= 10) return;
          const queue = [start];
          gridLife[start] = 18;
          for (let n = 0; n < queue.length && n < 12000; n++) {
            const i = queue[n],
              x = i % GW;
            for (let k = 0; k < 8; k++) {
              const j = neighbor(i, x, k),
                t = gridType[j];
              if ((t === EL.METAL || t === EL.WATER || t === EL.SEAWATER) && gridLife[j] < 10) {
                gridLife[j] = 18;
                queue.push(j);
              } else if (t === EL.C4 || t === EL.GUNPOWDER || t === EL.NITRO || t === EL.FUSE || t === EL.FIREWORKS)
                ignite(j);
              else if (!t && t === 0 && random() < 0.026) setCell(j % GW, (j / GW) | 0, EL.THUNDER, 0, 4);
            }
          }
        }

        function inBounds(x, y) {
          return x >= 0 && x < GW && y >= 0 && y < GH;
        }

        function wrapX(x) {
          if (borderMode === 1) return (x + GW) % GW;
          return x;
        }

        function wrapY(y) {
          if (borderMode === 1) return (y + GH) % GH;
          return y;
        }

        function setCell(x, y, type, meta, life, vx, vy) {
          if (x < 0 || x >= GW || y < 0 || y >= GH) return;
          const i = y * GW + x;
          gridType[i] = type;
          gridMeta[i] = meta || 0;
          gridLife[i] = life || 0;
          gridVx[i] = vx || 0;
          gridVy[i] = vy || 0;
        }

        function clearCell(i) {
          gridType[i] = 0;
          gridMeta[i] = 0;
          gridLife[i] = 0;
          gridVx[i] = 0;
          gridVy[i] = 0;
        }

        function swapCells(i1, i2, parity) {
          const t = gridType[i1],
            m = gridMeta[i1],
            l = gridLife[i1],
            vx = gridVx[i1],
            vy = gridVy[i1];
          gridType[i1] = gridType[i2];
          gridMeta[i1] = gridMeta[i2];
          gridLife[i1] = gridLife[i2];
          gridVx[i1] = gridVx[i2];
          gridVy[i1] = gridVy[i2];

          gridType[i2] = t;
          gridMeta[i2] = m;
          gridLife[i2] = l;
          gridVx[i2] = vx;
          gridVy[i2] = vy;
          gridStamp[i2] = parity;
        }

        function isAirWallOccluded(x0, y0, x1, y1) {
          const dx = x1 - x0,
            dy = y1 - y0;
          const steps = Math.max(Math.abs(dx), Math.abs(dy));
          if (steps <= 1) return false;
          for (let st = 1; st < steps; st++) {
            const sx = (x0 + (dx * st) / steps) | 0;
            const sy = (y0 + (dy * st) / steps) | 0;
            if (!inBounds(sx, sy)) return true;
            const t = gridType[sy * GW + sx];
            if (t === EL.BLOCK || t === EL.GLASS || t === EL.METAL || t === EL.CLONE || t === EL.ICE) {
              return true;
            }
          }
          return false;
        }

        function addAirImpulse(gx, gy, dvx, dvy, dp) {
          const fx = gx >> 2;
          const fy = gy >> 2;
          if (fx < 0 || fx >= FW || fy < 0 || fy >= FH) return;
          const fi = fy * FW + fx;
          if (airBlock[fi]) return;
          airVx[fi] = Math.max(-18, Math.min(18, airVx[fi] + dvx));
          airVy[fi] = Math.max(-18, Math.min(18, airVy[fi] + dvy));
          airP[fi] = Math.max(-25, Math.min(25, airP[fi] + dp));
        }

        function triggerExplosion(cx, cy, radius, power) {
          playSfx('boom');
          pulse(cx, cy, radius * 1.75);
          const r2 = radius * radius;
          for (let dy = -radius; dy <= radius; dy++) {
            const y = cy + dy;
            if (y < 1 || y >= GH - 1) continue;
            for (let dx = -radius; dx <= radius; dx++) {
              const d2 = dx * dx + dy * dy;
              if (d2 > r2) continue;
              const x = cx + dx;
              if (x < 1 || x >= GW - 1) continue;
              const idx = y * GW + x;
              const t = gridType[idx];
              if (t === EL.BLOCK || t === EL.CLONE || t === EL.TORCH) continue;
              if (isAirWallOccluded(cx, cy, x, y)) continue;

              const dist = Math.sqrt(d2) + 0.5;
              const nx = dx / dist;
              const ny = dy / dist;

              if (dx % 2 === 0 && dy % 2 === 0) {
                addAirImpulse(x, y, nx * power * 1.4, ny * power * 1.4, power * 1.8);
              }

              if (t === EL.GLASS) {
                if (power > 4.5 && random() < 0.7) {
                  setCell(x, y, EL.STONE, 0, 0, nx * power * 0.6, ny * power * 0.6);
                }
                continue;
              }
              if (t === EL.METAL && power < 9) continue;

              if (t === EL.C4 || t === EL.GUNPOWDER || t === EL.NITRO) {
                // Chain reaction!
                setCell(x, y, EL.FIRE, 1, 25 + ((random() * 25) | 0), nx * power, ny * power);
                addAirImpulse(x, y, nx * power * 2, ny * power * 2, power * 2.5);
              } else if (d2 < r2 * 0.45) {
                if (random() < 0.72) {
                  setCell(x, y, EL.FIRE, 0, 18 + ((random() * 28) | 0), nx * power * 0.9, ny * power * 0.9 - 0.6);
                } else {
                  clearCell(idx);
                }
              } else if (t !== EL.EMPTY && !EL_IS_SOLID[t]) {
                gridVx[idx] += nx * power * 0.85;
                gridVy[idx] += ny * power * 0.85;
              }
            }
          }

          // Affect bubbles, boxes, balls, fighters, players
          for (let b = bubbles.length - 1; b >= 0; b--) {
            const bub = bubbles[b];
            for (let k = 0; k < bub.nodes.length; k++) {
              const n = bub.nodes[k];
              const dx = n.x - cx,
                dy = n.y - cy;
              const d2 = dx * dx + dy * dy;
              if (d2 < (radius + 14) * (radius + 14)) {
                const d = Math.sqrt(d2) + 0.5;
                n.vx += (dx / d) * power * 1.2;
                n.vy += (dy / d) * power * 1.2;
                if (power >= 7 && d < radius * 0.85) {
                  bub.popped = true;
                }
              }
            }
          }
        }

        function castLaserBeam(x0, y0, dirAngle, maxSteps) {
          let x = x0 + 0.5;
          let y = y0 + 0.5;
          let dx = Math.cos(dirAngle);
          let dy = Math.sin(dirAngle);
          let bounces = 0;

          for (let s = 0; s < maxSteps; s++) {
            x += dx;
            y += dy;
            const ix = x | 0;
            const iy = y | 0;
            if (ix < 1 || ix >= GW - 1 || iy < 1 || iy >= GH - 1) break;
            const idx = iy * GW + ix;
            const t = gridType[idx];

            // Check bubble hit -> laser pops bubble!
            for (let b = 0; b < bubbles.length; b++) {
              const bub = bubbles[b];
              if (bub.popped) continue;
              for (let k = 0; k < bub.nodes.length; k++) {
                const n = bub.nodes[k];
                if (Math.abs(n.x - ix) < 3.2 && Math.abs(n.y - iy) < 3.2) {
                  bub.popped = true;
                }
              }
            }

            if (t === EL.FUSE || t === EL.FIREWORKS) {
              ignite(idx);
              break;
            }
            if (t === EL.EMPTY || t === EL.LASER) {
              setCell(ix, iy, EL.LASER, (((dirAngle + Math.PI) / (2 * Math.PI)) * 255) | 0, 5, 0, 0);
            } else if (t === EL.BLOCK || t === EL.CLONE) {
              break;
            } else if ((t === EL.GLASS || t === EL.METAL) && bounces < 2) {
              const prevX = Math.floor(x - dx),
                prevY = Math.floor(y - dy);
              const horizontal = prevY !== iy && (prevX === ix || gridType[iy * GW + prevX] === t);
              x -= dx;
              y -= dy;
              if (horizontal) dy = -dy;
              else dx = -dx;
              bounces++;
            } else if (t === EL.C4 || t === EL.GUNPOWDER || t === EL.NITRO) {
              triggerExplosion(ix, iy, t === EL.C4 ? 22 : 13, t === EL.C4 ? 9 : 6);
              break;
            } else if (t === EL.STONE) {
              setCell(ix, iy, EL.MAGMA, 0, 120, 0, 0);
              break;
            } else if (t === EL.ICE) {
              setCell(ix, iy, EL.WATER, 0, 0, 0, 0);
            } else if (t === EL.WATER) {
              setCell(ix, iy, EL.STEAM, 0, 55, 0, -0.6);
              break;
            } else {
              setCell(ix, iy, EL.FIRE, 0, 26, 0, -0.5);
              if (s % 3 === 0) break;
            }
          }
        }

        function castThunderBolt(startX, startY) {
          playSfx('zap');
          pulse(startX, startY, 8, 1);
          let x = startX;
          let y = startY;
          for (let step = 0; step < 190; step++) {
            x += ((random() * 5) | 0) - 2;
            y += 1 + ((random() * 2) | 0);
            if (x < 1 || x >= GW - 1 || y < 1 || y >= GH - 1) break;
            const idx = y * GW + x;
            const t = gridType[idx];
            if (t === EL.EMPTY) {
              setCell(x, y, EL.THUNDER, 0, 6, 0, 0);
              if (x + 1 < GW && gridType[idx + 1] === EL.EMPTY && random() < 0.45) {
                setCell(x + 1, y, EL.THUNDER, 0, 4, 0, 0);
              }
            } else if (t === EL.FUSE || t === EL.FIREWORKS) {
              ignite(idx);
              break;
            } else if (t === EL.METAL || t === EL.SEAWATER || t === EL.WATER) {
              // Electrify conductive network!
              conductive(x, y);
              triggerExplosion(x, y, 5, 3.2);
              break;
            } else if (t === EL.C4 || t === EL.GUNPOWDER || t === EL.NITRO) {
              triggerExplosion(x, y, t === EL.C4 ? 24 : 15, t === EL.C4 ? 10 : 6.5);
              break;
            } else {
              if (t !== EL.BLOCK && t !== EL.CLONE) {
                triggerExplosion(x, y, 6, 3.8);
              }
              break;
            }
          }
        }

        function stepFluidGrid() {
          // 1) Scan full 4x4 subgrid so even 1px-3px GLASS / METAL / ICE / BLOCK walls seal containers airtightly!
          for (let fy = 0; fy < FH; fy++) {
            const baseGy = fy << 2;
            const fRow = fy * FW;
            for (let fx = 0; fx < FW; fx++) {
              const baseGx = fx << 2;
              let solidCnt = 0;
              for (let sy = 0; sy < 4; sy++) {
                const gRow = (baseGy + sy) * GW + baseGx;
                for (let sx = 0; sx < 4; sx++) {
                  const t = gridType[gRow + sx];
                  if (EL_IS_SOLID[t] && t !== EL.FAN && t !== EL.TORCH) {
                    solidCnt++;
                  }
                }
              }
              const isClosedEdge = borderMode === 0 && (fx === 0 || fx === FW - 1 || fy === 0 || fy === FH - 1);
              const blocked = isClosedEdge || solidCnt >= 3 ? 1 : 0;
              const fi = fRow + fx;
              airBlock[fi] = blocked;
              if (blocked) {
                airVx[fi] = 0;
                airVy[fi] = 0;
                airP[fi] = 0;
              }
            }
          }

          // 2) Velocity update with Neumann zero-gradient wall pressure reflection & no-penetration clamping
          for (let fy = 1; fy < FH - 1; fy++) {
            const row = fy * FW;
            for (let fx = 1; fx < FW - 1; fx++) {
              const i = row + fx;
              if (airBlock[i]) {
                airVxN[i] = 0;
                airVyN[i] = 0;
                airPN[i] = 0;
                continue;
              }
              const bL = airBlock[i - 1],
                bR = airBlock[i + 1];
              const bU = airBlock[i - FW],
                bD = airBlock[i + FW];

              // Neumann boundary: wall reflects cell's own pressure (zero normal gradient => zero ghost wall suction!)
              const pC = airP[i];
              const pL = bL ? pC : airP[i - 1];
              const pR = bR ? pC : airP[i + 1];
              const pU = bU ? pC : airP[i - FW];
              const pD = bD ? pC : airP[i + FW];

              let vx = airVx[i] + (pL - pR) * 0.24;
              let vy = airVy[i] + (pU - pD) * 0.24;

              // Viscosity smoothing strictly among open (non-wall) neighbors
              let sumVx = 0,
                sumVy = 0,
                openN = 0;
              if (!bL) {
                sumVx += airVx[i - 1];
                sumVy += airVy[i - 1];
                openN++;
              }
              if (!bR) {
                sumVx += airVx[i + 1];
                sumVy += airVy[i + 1];
                openN++;
              }
              if (!bU) {
                sumVx += airVx[i - FW];
                sumVy += airVy[i - FW];
                openN++;
              }
              if (!bD) {
                sumVx += airVx[i + FW];
                sumVy += airVy[i + FW];
                openN++;
              }
              if (openN > 0) {
                const w = 0.14 / openN;
                vx = vx * 0.86 + sumVx * w;
                vy = vy * 0.86 + sumVy * w;
              }

              // No-penetration boundary clamping against container walls
              if (bL && vx < 0) vx = 0;
              if (bR && vx > 0) vx = 0;
              if (bU && vy < 0) vy = 0;
              if (bD && vy > 0) vy = 0;

              vx *= 0.965;
              vy *= 0.965;
              airVxN[i] = Math.abs(vx) < 0.008 ? 0 : vx;
              airVyN[i] = Math.abs(vy) < 0.008 ? 0 : vy;
            }
          }

          // 3) Divergence -> Pressure update with zero normal flux across walls
          for (let fy = 1; fy < FH - 1; fy++) {
            const row = fy * FW;
            for (let fx = 1; fx < FW - 1; fx++) {
              const i = row + fx;
              if (airBlock[i]) {
                airPN[i] = 0;
                continue;
              }
              const vL = airBlock[i - 1] ? 0 : airVxN[i - 1];
              const vR = airBlock[i + 1] ? 0 : airVxN[i + 1];
              const vU = airBlock[i - FW] ? 0 : airVyN[i - FW];
              const vD = airBlock[i + FW] ? 0 : airVyN[i + FW];
              const div = vL - vR + (vU - vD);
              const nextP = (airP[i] + div * 0.23) * 0.945;
              airPN[i] = Math.abs(nextP) < 0.008 ? 0 : nextP;
            }
          }

          // Swap buffers
          let tmp = airVx;
          airVx = airVxN;
          airVxN = tmp;
          tmp = airVy;
          airVy = airVyN;
          airVyN = tmp;
          tmp = airP;
          airP = airPN;
          airPN = tmp;
        }

        // =========================================================================
        // 6. PARTICLE CELLULAR AUTOMATA & COUPLING STEP
        // =========================================================================
        function stepParticles() {
          const parity = frameTick >>> 0;

          // Alternate horizontal scan order each frame to eliminate left/right bias
          const leftToRight = (frameTick & 1) === 0;

          for (let y = GH - 1; y >= 0; y--) {
            const rowOffset = y * GW;
            for (let stepX = 0; stepX < GW; stepX++) {
              const x = leftToRight ? stepX : GW - 1 - stepX;
              const i = rowOffset + x;
              const t = gridType[i];
              if (t === EL.EMPTY) continue;

              if (gridStamp[i] === parity) continue;
              gridStamp[i] = parity;

              // Static Solids First
              if (t === EL.BLOCK) continue;
              if (t >= 34) {
                special(t, i, x, y, parity);
                continue;
              }

              if (t === EL.CLONE) {
                let target = gridMeta[i];
                const dirs = directions;
                if (target === 0) {
                  for (let d = 0; d < 4; d++) {
                    const nx = x + dirs[d][0],
                      ny = y + dirs[d][1];
                    if (!inBounds(nx, ny)) continue;
                    const nt = gridType[ny * GW + nx];
                    if (nt !== EL.EMPTY && nt !== EL.BLOCK && nt !== EL.CLONE) {
                      target = nt;
                      gridMeta[i] = target;
                      break;
                    }
                  }
                } else if (random() < 0.085) {
                  // Spawn cloned element with natural velocity dispersion (organic starry scatter)
                  const prefOrder = spawnOrder;
                  for (let k = 0; k < 4; k++) {
                    const d = dirs[prefOrder[(k + frameTick + x) & 3]];
                    const nx = x + d[0],
                      ny = y + d[1];
                    if (inBounds(nx, ny) && gridType[ny * GW + nx] === EL.EMPTY) {
                      const life = target === EL.FIRE ? 35 : target === EL.LASER ? 8 : target === EL.THUNDER ? 6 : 0;
                      setCell(nx, ny, target, 0, life, (random() - 0.5) * 0.85, d[1] * (0.2 + random() * 1.45));
                      gridStamp[ny * GW + nx] = parity;
                      break;
                    }
                  }
                }
                continue;
              }

              if (t === EL.TORCH) {
                if (y > 1 && random() < 0.45) {
                  const ox = x + (((random() * 3) | 0) - 1);
                  const oy = y - 1;
                  if (inBounds(ox, oy) && gridType[oy * GW + ox] === EL.EMPTY) {
                    setCell(ox, oy, EL.FIRE, 0, 22 + ((random() * 18) | 0), 0, -0.5);
                  }
                }
                continue;
              }

              if (t === EL.FAN) {
                const ang = (gridMeta[i] / 255) * Math.PI * 2;
                addAirImpulse(x, y, Math.cos(ang) * 0.85, Math.sin(ang) * 0.85, 0.3);
                continue;
              }

              if (t === EL.METAL || t === EL.GLASS || t === EL.C4 || t === EL.WOOD) {
                if (gridLife[i] > 0) gridLife[i]--;
                if (t === EL.WOOD && gridMeta[i] > 0) {
                  // Burning wood
                  gridMeta[i]--;
                  if (random() < 0.25 && y > 0 && gridType[(y - 1) * GW + x] === EL.EMPTY) {
                    setCell(x, y - 1, EL.FIRE, 0, 24, 0, -0.4);
                  }
                  if (gridMeta[i] === 0) setCell(x, y, EL.FIRE, 0, 18, 0, -0.4);
                }
                continue;
              }

              if (t === EL.ICE) {
                if (random() < 0.04) {
                  const dx = ((random() * 3) | 0) - 1;
                  const dy = ((random() * 3) | 0) - 1;
                  const nx = x + dx,
                    ny = y + dy;
                  if (inBounds(nx, ny)) {
                    const ni = ny * GW + nx;
                    const nt = gridType[ni];
                    if (nt === EL.WATER && random() < 0.15) {
                      setCell(nx, ny, EL.ICE, 0, 0, 0, 0);
                    } else if (nt === EL.FIRE || nt === EL.MAGMA || nt === EL.STEAM) {
                      setCell(x, y, EL.WATER, 0, 0, 0, 0);
                    }
                  }
                }
                continue;
              }

              if (t === EL.LASER || t === EL.THUNDER) {
                if (gridLife[i] <= 1) {
                  clearCell(i);
                } else {
                  gridLife[i]--;
                }
                continue;
              }

              if (t === EL.BIRD) {
                // Flocking aerial boid particle!
                const fiB = (y >> 2) * FW + (x >> 2);
                let bvx = gridVx[i] || (random() < 0.5 ? 1.1 : -1.1);
                let bvy = gridVy[i] || -0.3;
                bvx += airVx[fiB] * 0.12 + Math.sin(frameTick * 0.07 + y * 0.1) * 0.08;
                bvy += airVy[fiB] * 0.12 + Math.cos(frameTick * 0.09 + x * 0.08) * 0.07 - 0.015;
                // Avoid fire/magma/acid below and gently stay inside mid-sky
                if (y > GH - 32) bvy -= 0.18;
                if (y < 18) bvy += 0.18;
                const spd = Math.hypot(bvx, bvy) || 1;
                if (spd > 1.85) {
                  bvx = (bvx / spd) * 1.85;
                  bvy = (bvy / spd) * 1.85;
                }
                gridVx[i] = bvx;
                gridVy[i] = bvy;
                const nx = wrapX(Math.round(x + bvx));
                const ny = wrapY(Math.round(y + bvy));
                if (inBounds(nx, ny)) {
                  const ni = ny * GW + nx;
                  const nt = gridType[ni];
                  if (nt === EL.FIRE || nt === EL.MAGMA || nt === EL.ACID || nt === EL.LASER || nt === EL.THUNDER) {
                    setCell(x, y, EL.FIRE, 0, 16, 0, -0.5);
                    continue;
                  }
                  if (nt === EL.EMPTY || nt === EL.SEED || nt === EL.ANT) {
                    if (nt !== EL.EMPTY) clearCell(ni);
                    swapCells(i, ni, parity);
                  } else if (nt === EL.WOOD && random() < 0.7) {
                    // Perch briefly on tree branches
                    gridVx[i] = (random() - 0.5) * 0.4;
                    gridVy[i] = -0.2;
                  } else {
                    gridVx[i] = -bvx * 0.9;
                    gridVy[i] = -bvy * 0.9;
                  }
                } else {
                  gridVx[i] = -bvx;
                }
                continue;
              }

              if (t === EL.VIRUS) {
                let host = gridMeta[i];
                let timer = gridLife[i];
                if (timer === 0) timer = 75 + ((random() * 45) | 0);
                timer--;
                gridLife[i] = timer;
                // Infect random neighbor
                const rdir = (frameTick + x + y) & 3;
                const nx = x + [1, -1, 0, 0][rdir];
                const ny = y + [0, 0, 1, -1][rdir];
                if (inBounds(nx, ny)) {
                  const ni = ny * GW + nx;
                  const nt = gridType[ni];
                  if (nt === EL.FIRE || nt === EL.MAGMA || nt === EL.ACID) {
                    setCell(x, y, EL.FIRE, 0, 18, 0, -0.4);
                    continue;
                  }
                  if (nt !== EL.EMPTY && nt !== EL.VIRUS && nt !== EL.BLOCK && nt !== EL.CLONE) {
                    if (host === 0) {
                      host = nt;
                      gridMeta[i] = host;
                    }
                    if (random() < 0.28) {
                      setCell(nx, ny, EL.VIRUS, host, 65 + ((random() * 35) | 0), 0, 0);
                      gridStamp[ni] = parity;
                    }
                  }
                }
                if (timer <= 1 && host > 0) {
                  // Mutate cluster into stored host element!
                  setCell(x, y, host, 0, host === EL.FIRE ? 28 : 0, 0, 0);
                  continue;
                }
                // Virus also falls slowly like sticky powder if unsupported
                if (y + 1 < GH && gridType[(y + 1) * GW + x] === EL.EMPTY && random() < 0.5) {
                  swapCells(i, (y + 1) * GW + x, parity);
                }
                continue;
              }

              if (t === EL.SUPERBALL) {
                let svx = gridVx[i] || (random() - 0.5) * 2.2;
                let svy = Math.min(3.8, (gridVy[i] || 0) + 0.2);
                const fiS = (y >> 2) * FW + (x >> 2);
                svx += airVx[fiS] * 0.08;
                svy += airVy[fiS] * 0.08;
                const tx = Math.round(x + svx);
                const ty = Math.round(y + svy);
                if (tx !== x && (!inBounds(tx, y) || gridType[y * GW + tx] !== EL.EMPTY)) {
                  svx = -svx * 0.94 + (random() - 0.5) * 0.25;
                }
                if (ty !== y && (!inBounds(x, ty) || gridType[ty * GW + x] !== EL.EMPTY)) {
                  svy = -svy * 0.92;
                  if (Math.abs(svy) < 0.45 && y + 1 < GH && gridType[(y + 1) * GW + x] !== EL.EMPTY) svy = 0;
                }
                gridVx[i] = svx;
                gridVy[i] = svy;
                const fx = Math.max(1, Math.min(GW - 2, Math.round(x + svx)));
                const fy = Math.max(1, Math.min(GH - 2, Math.round(y + svy)));
                if (gridType[fy * GW + fx] === EL.EMPTY) {
                  swapCells(i, fy * GW + fx, parity);
                }
                continue;
              }

              if (t === EL.ANT) {
                // Autonomous maze-digging ant
                let dir = gridMeta[i] & 3;
                if (random() < 0.15) dir = (dir + (random() < 0.5 ? 1 : 3)) & 3;
                const adx = [1, 0, -1, 0][dir];
                const ady = [0, 1, 0, -1][dir];
                let nx = x + adx;
                let ny = y + ady;
                if (
                  y + 1 < GH &&
                  gridType[(y + 1) * GW + x] === EL.EMPTY &&
                  (ny >= GH || gridType[y * GW + Math.max(0, Math.min(GW - 1, x + 1))] === EL.EMPTY)
                ) {
                  ny = y + 1;
                  nx = x;
                }
                if (inBounds(nx, ny)) {
                  const ni = ny * GW + nx;
                  const nt = gridType[ni];
                  if (nt === EL.FIRE || nt === EL.MAGMA || nt === EL.ACID) {
                    setCell(x, y, EL.FIRE, 0, 14, 0, 0);
                    continue;
                  }
                  if (nt === EL.EMPTY || nt === EL.SOIL || nt === EL.POWDER || nt === EL.STONE || nt === EL.SEED) {
                    setCell(nx, ny, EL.ANT, dir, 0, 0, 0);
                    gridStamp[ni] = parity;
                    clearCell(i);
                  } else {
                    gridMeta[i] = (dir + 1) & 3;
                  }
                }
                continue;
              }

              // Sample local air wind velocity
              const fi = (y >> 2) * FW + (x >> 2);
              const wvx = airVx[fi];
              const wvy = airVy[fi];

              // Buoyant / Gas / Fire elements
              if (t === EL.FIRE || t === EL.GAS || t === EL.STEAM || t === EL.FIREWORKS) {
                if (t === EL.FIRE) {
                  if (y > 2 && gridType[(y - 2) * GW + x] === EL.EMPTY) {
                    addAirImpulse(x, y, 0, -0.06, 0);
                  }
                  if (gridLife[i] <= 1) {
                    clearCell(i);
                    continue;
                  }
                  gridLife[i]--;

                  // Heat & Ignite neighbors
                  for (let k = 0; k < 2; k++) {
                    const nx = x + (((random() * 3) | 0) - 1);
                    const ny = y + (((random() * 3) | 0) - 1);
                    if (!inBounds(nx, ny)) continue;
                    const ni = ny * GW + nx;
                    const nt = gridType[ni];
                    if (nt === EL.WATER || nt === EL.SEAWATER) {
                      setCell(x, y, EL.STEAM, 0, 35, 0, -0.5);
                      if (random() < 0.25) clearCell(ni);
                      break;
                    } else if (nt === EL.FUSE) {
                      ignite(ni);
                    } else if (nt === EL.SNOW) {
                      setCell(nx, ny, EL.WATER);
                    } else if (nt === EL.POWDER || nt === EL.MOSS || nt === EL.SEED || nt === EL.GAS) {
                      setCell(nx, ny, EL.FIRE, 0, nt === EL.GAS ? 34 : 24, 0, -0.5);
                      if (nt === EL.GAS) addAirImpulse(nx, ny, 0, -0.8, 1.4);
                    } else if (nt === EL.OIL) {
                      if (random() < 0.35) setCell(nx, ny, EL.FIRE, 0, 46, 0, -0.6);
                    } else if (nt === EL.WOOD) {
                      gridMeta[ni] = 45;
                    } else if (nt === EL.GUNPOWDER || nt === EL.NITRO) {
                      triggerExplosion(nx, ny, 13, 6.2);
                      break;
                    } else if (nt === EL.C4) {
                      triggerExplosion(nx, ny, 24, 9.8);
                      break;
                    } else if (nt === EL.FIREWORKS && gridMeta[ni] === 0) {
                      gridMeta[ni] = 1; // Launched!
                      gridLife[ni] = 35 + ((random() * 22) | 0);
                      gridVy[ni] = -2.6;
                      gridVx[ni] = (random() - 0.5) * 0.9;
                    } else if (nt === EL.ICE) {
                      setCell(nx, ny, EL.WATER, 0, 0, 0, 0);
                    }
                  }
                }

                if (t === EL.FIREWORKS && gridMeta[i] === 1) {
                  gridLife[i]--;
                  if (gridLife[i] <= 1 || y <= 6) {
                    // Burst into colorful sparks!
                    playSfx('boom');
                    pulse(x, y, 21, 2);
                    const hueSeed = 100 + ((random() * 150) | 0);
                    for (let s = 0; s < 46; s++) {
                      const a = (s / 46) * Math.PI * 2 + random() * 0.2;
                      const spd = 1.6 + random() * 1.55;
                      const sx = (x + Math.cos(a) * (3 + (s % 3))) | 0;
                      const sy = (y + Math.sin(a) * (3 + (s % 3))) | 0;
                      if (inBounds(sx, sy) && gridType[sy * GW + sx] === EL.EMPTY) {
                        setCell(sx, sy, EL.FIRE, hueSeed, 28 + ((random() * 20) | 0), Math.cos(a) * spd, Math.sin(a) * spd);
                      }
                    }
                    addAirImpulse(x, y, 0, 0, 4.5);
                    clearCell(i);
                    continue;
                  }
                  const tx = Math.round(x + gridVx[i] + wvx * 0.15);
                  const ty = Math.round(y + gridVy[i]);
                  gridVy[i] += 0.03;
                  if (inBounds(tx, ty) && gridType[ty * GW + tx] === EL.EMPTY) {
                    swapCells(i, ty * GW + tx, parity);
                  } else {
                    gridLife[i] = 1;
                  }
                  continue;
                }

                if (t === EL.STEAM) {
                  if (gridLife[i] <= 1) {
                    if (random() < 0.22) setCell(x, y, EL.WATER, 0, 0, 0, 0);
                    else clearCell(i);
                    continue;
                  }
                  gridLife[i]--;
                }

                if (t === EL.FIREWORKS && gridMeta[i] === 0 && gridType[i + GW] === EL.FUSE) continue;
                if (t !== EL.FIREWORKS) {
                  if (t === EL.FIRE && gridMeta[i] >= 100) {
                    gridVy[i] += 0.04;
                    gridVx[i] *= 1.13;
                    gridVy[i] = gridVy[i] * 1.13 + 0.025;
                  }
                  const dx = Math.round(wvx * 0.35 + (random() - 0.5) * 1.6 + gridVx[i]);
                  const dy = Math.round(
                    wvy * 0.35 -
                      (t === EL.FIRE && gridMeta[i] >= 100 ? 0 : t === EL.GAS ? random() * 1.3 : 0.95) +
                      gridVy[i],
                  );
                  gridVx[i] *= 0.85;
                  gridVy[i] *= 0.85;
                  let nx = wrapX(x + Math.max(-2, Math.min(2, dx)));
                  let ny = wrapY(y + Math.max(-2, Math.min(1, dy)));
                  if (borderMode === 2 && (nx < 0 || nx >= GW || ny < 0 || ny >= GH)) {
                    clearCell(i);
                    continue;
                  }
                  if (inBounds(nx, ny)) {
                    const ni = ny * GW + nx;
                    if (gridType[ni] === EL.EMPTY) {
                      swapCells(i, ni, parity);
                    }
                  }
                  continue;
                }
              }

              // Gravity & Wind Acceleration for Falling Powders & Liquids
              const windFactor =
                t === EL.POWDER || t === EL.SEED || t === EL.SALT || t === EL.FIREWORKS
                  ? 0.22
                  : t === EL.STONE || t === EL.MAGMA
                    ? 0.05
                    : 0.12;
              const grav = t === EL.POWDER || t === EL.SEED ? 0.16 : t === EL.MAGMA ? 0.14 : 0.24;

              let vx = (gridVx[i] + wvx * windFactor + (random() - 0.5) * 0.09) * 0.91;
              let vy = Math.min(3.2, gridVy[i] + grav * (0.78 + random() * 0.44) + wvy * windFactor);
              if (preset === 'nj_bunker' && t === EL.ACID && (x <= 1 || x >= GW - 2) && y > 218 && random() < 0.35) {
                clearCell(i);
                continue;
              }

              // Specific Element Reactions before movement
              if (t === EL.ACID) {
                // Dissolve neighbors (except BLOCK, GLASS, CLONE, ACID)
                const rdir = (frameTick + x + y) & 3;
                const ax = x + [0, 1, -1, 0][rdir];
                const ay = y + [1, 0, 0, -1][rdir];
                if (inBounds(ax, ay)) {
                  const ai = ay * GW + ax;
                  const at = gridType[ai];
                  if (
                    at !== EL.EMPTY &&
                    at !== EL.ACID &&
                    at !== EL.BLOCK &&
                    at !== EL.GLASS &&
                    at !== EL.CLONE &&
                    at !== EL.GAS &&
                    at !== EL.STEAM
                  ) {
                    playSfx('sizzle');
                    if (random() < (at === EL.METAL || at === EL.STONE ? 0.18 : 0.55)) {
                      setCell(ax, ay, random() < 0.35 ? EL.GAS : EL.EMPTY, 0, 28, 0, -0.5);
                      if (random() < 0.55) {
                        clearCell(i);
                        continue;
                      }
                    }
                  }
                }
              } else if (t === EL.MAGMA) {
                const rdir = (frameTick + x) & 3;
                const mx = x + [0, 1, -1, 0][rdir];
                const my = y + [1, 0, 0, -1][rdir];
                if (inBounds(mx, my)) {
                  const mi = my * GW + mx;
                  const mt = gridType[mi];
                  if (mt === EL.WATER || mt === EL.SEAWATER || mt === EL.ICE || mt === EL.SNOW) {
                    playSfx('sizzle');
                    setCell(x, y, EL.STONE, 0, 0, 0, 0);
                    setCell(mx, my, EL.STEAM, 0, 45, 0, -0.6);produce(1);
                    continue;
                  } else if (mt === EL.FUSE || mt === EL.FIREWORKS) {
                    ignite(mi);
                  } else if (
                    mt === EL.MOSS ||
                    mt === EL.POWDER ||
                    mt === EL.OIL ||
                    mt === EL.SEED ||
                    mt === EL.WOOD ||
                    mt === EL.GAS
                  ) {
                    setCell(mx, my, EL.FIRE, 0, 32, 0, -0.5);
                  } else if (mt === EL.GUNPOWDER || mt === EL.NITRO || mt === EL.C4) {
                    triggerExplosion(mx, my, mt === EL.C4 ? 22 : 13, mt === EL.C4 ? 9.5 : 6);
                    continue;
                  }
                }
              } else if (t === EL.WATER) {
                const wx = x + (((random() * 3) | 0) - 1);
                const wy = y + (((random() * 3) | 0) - 1);
                if (inBounds(wx, wy)) {
                  const wi = wy * GW + wx;
                  const wt = gridType[wi];
                  if (wt === EL.SALT) {
                    setCell(x, y, EL.SEAWATER, 0, 0, vx, vy);produce(0);
                    clearCell(wi);
                  } else if (wt === EL.SOIL && gridMeta[wi] < 200) {
                    gridMeta[wi] = 220; // Wet dark soil!
                    if (random() < 0.35) {
                      clearCell(i);
                      continue;
                    }
                  }
                }
                if (gridLife[i] > 0) gridLife[i]--;
              } else if (t === EL.SEAWATER) {
                if (gridLife[i] > 0) gridLife[i]--;
                // Corrode metal slowly
                if (random() < 0.015) {
                  const mx = x + (((random() * 3) | 0) - 1);
                  const my = y + 1;
                  if (inBounds(mx, my) && gridType[my * GW + mx] === EL.METAL) {
                    setCell(mx, my, EL.POWDER, 0, 0, 0, 0);
                  }
                }
              } else if (t === EL.SEED) {
                // Check soil/water contact to sprout branching tree!
                if (y + 1 < GH) {
                  const bi = (y + 1) * GW + x;
                  const bt = gridType[bi];
                  if (
                    (bt === EL.SOIL && gridMeta[bi] > 50) ||
                    bt === EL.WATER ||
                    (gridLife[i] > 0 && (bt === EL.WOOD || gridType[bi + 1] === EL.WOOD || gridType[bi - 1] === EL.WOOD))
                  ) {
                    const energy = gridLife[i] > 0 ? gridLife[i] : 16 + ((random() * 14) | 0);
                    setCell(x, y, EL.WOOD, 0, 0, 0, 0);
                    if (energy <= 3 && y > 2) {
                      for (let k = 0; k < 8; k++) {
                        let j = neighbor(i, x, k);
                        if (gridType[j] === 0) setCell(j % GW, (j / GW) | 0, EL.MOSS, (random() * 4) | 0);
                      }
                    }
                    if (energy > 1 && y > 2) {
                      const gx = x + (((random() * 3) | 0) - 1);
                      if (inBounds(gx, y - 1) && gridType[(y - 1) * GW + gx] === EL.EMPTY) {
                        setCell(gx, y - 1, EL.SEED, 0, energy - 1, 0, 0);
                        gridStamp[(y - 1) * GW + gx] = parity;
                      }
                      if (energy > 5 && random() < 0.28) {
                        const bx = x + (random() < 0.5 ? -1 : 1);
                        if (inBounds(bx, y - 1) && gridType[(y - 1) * GW + bx] === EL.EMPTY) {
                          setCell(bx, y - 1, EL.SEED, 0, (energy * 0.6) | 0, 0, 0);
                        }
                      }
                    }
                    continue;
                  }
                }
              } else if (t === EL.BOMB) {
                const bx = x + (((random() * 3) | 0) - 1);
                const by = y + 1;
                if (inBounds(bx, by)) {
                  const bt = gridType[by * GW + bx];
                  if (bt !== EL.EMPTY && bt !== EL.BOMB && bt !== EL.BLOCK && bt !== EL.CLONE) {
                    triggerExplosion(x, y, 10, 5.2);
                    clearCell(i);
                    continue;
                  }
                }
              }

              if (t === EL.WATER && gridMeta[i] === 231) {
                if (y < GH - 1 && !gridType[i + GW] && Math.abs(vx) < 0.4) vy = 1;
                else {
                  gridMeta[i] = 0;
                  if (gridType[i + GW] === EL.WATER && random() < 0.14) {
                    vx = (random() < 0.5 ? -1 : 1) * (1 + random());
                    vy = -0.5 - random() * 0.8;
                  }
                }
              }
              gridVx[i] = vx;
              gridVy[i] = vy;

              if (t === EL.SOAPY && wvx * wvx + wvy * wvy > 1.8 && bubbles.length < 18 && random() < 0.03) {
                clearCell(i);
                createBubbleLoop(x, Math.max(18, y - 6), 12, 12, 20, false);
                continue;
              }

              // Anti-Tunneling Sub-Stepped Velocity Trace (prevents fast droplets passing through 1px walls!)
              let moved = false;
              if (Math.abs(vx) > 0.65 || vy < -0.25 || vy > 1.65) {
                const stepDx = Math.max(-3, Math.min(3, vx));
                const stepDy = Math.max(-3, Math.min(3, vy));
                const subSteps = Math.max(1, Math.ceil(Math.max(Math.abs(stepDx), Math.abs(stepDy))));
                let lastFreeX = x,
                  lastFreeY = y;
                let hitObstacle = false;
                for (let st = 1; st <= subSteps; st++) {
                  const sx = wrapX(Math.round(x + (stepDx * st) / subSteps));
                  const sy = wrapY(Math.round(y + (stepDy * st) / subSteps));
                  if (borderMode === 2 && (sx < 0 || sx >= GW || sy < 0 || sy >= GH)) {
                    clearCell(i);
                    lastFreeX = -999;
                    break;
                  }
                  if (!inBounds(sx, sy)) {
                    hitObstacle = true;
                    break;
                  }
                  const si = sy * GW + sx;
                  if (si === i) continue;
                  if (gridType[si] === EL.EMPTY) {
                    lastFreeX = sx;
                    lastFreeY = sy;
                  } else {
                    hitObstacle = true;
                    break;
                  }
                }
                if (lastFreeX === -999) continue;
                if (lastFreeX !== x || lastFreeY !== y) {
                  swapCells(i, lastFreeY * GW + lastFreeX, parity);
                  moved = true;
                } else if (hitObstacle && t === EL.NITRO && vx * vx + vy * vy > 3.0) {
                  triggerExplosion(x, y, 13, 6.2);
                  continue;
                }
              }

              if (!moved) {
                let ny = y + 1;
                if (borderMode === 1) ny = wrapY(ny);
                else if (borderMode === 2 && ny >= GH) {
                  clearCell(i);
                  continue;
                }

                if (ny === GH && borderMode === 0) {
                  gridVy[i] = 0;
                  if (EL_IS_LIQUID[t]) {
                    let x1 = x + (random() < 0.5 ? -1 : 1);
                    if (inBounds(x1, y) && !gridType[rowOffset + x1]) swapCells(i, rowOffset + x1, parity);
                  }
                }
                if (ny >= 0 && ny < GH) {
                  const downIdx = ny * GW + x;
                  const downType = gridType[downIdx];
                  if (canDisplace(t, downType)) {
                    swapCells(i, downIdx, parity);
                    moved = true;
                  } else {
                    if (t === EL.NITRO && vy > 2.1) {
                      triggerExplosion(x, y, 13, 6.2);
                      continue;
                    }
                    gridVy[i] = 0;
                    // Diagonal slide (Stone resists diagonal more to form arches)
                    if (t !== EL.STONE || random() < 0.42) {
                      const dir = random() < 0.5 ? -1 : 1;
                      const x1 = wrapX(x + dir);
                      const x2 = wrapX(x - dir);
                      if (inBounds(x1, ny) && canDisplace(t, gridType[ny * GW + x1])) {
                        swapCells(i, ny * GW + x1, parity);
                        moved = true;
                      } else if (inBounds(x2, ny) && canDisplace(t, gridType[ny * GW + x2])) {
                        swapCells(i, ny * GW + x2, parity);
                        moved = true;
                      }
                    }
                    // Horizontal spread for liquids!
                    if (!moved && EL_IS_LIQUID[t]) {
                      const spread = t === EL.MAGMA ? 1 : 3;
                      const dir = random() < 0.5 ? -1 : 1;
                      for (let s = 1; s <= spread; s++) {
                        const lx = wrapX(x + dir * s);
                        if (!inBounds(lx, y)) break;
                        const li = y * GW + lx;
                        const lt = gridType[li];
                        if (lt === EL.EMPTY || (t !== EL.OIL && lt === EL.OIL)) {
                          swapCells(i, li, parity);
                          break;
                        } else if (lt !== t) {
                          break;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }

        function canDisplace(mover, target) {
          if (target === EL.EMPTY || target === EL.FIRE || target === EL.GAS || target === EL.STEAM) return true;
          if (EL_IS_SOLID[target] || mover === target) return false;
          // Powders/stones sink through liquids
          if (!EL_IS_LIQUID[mover] && EL_IS_LIQUID[target]) return true;
          // Water/Acid/Magma sink below Oil
          if (EL_IS_LIQUID[mover] && target === EL.OIL && mover !== EL.OIL) return true;
          if (mover === EL.MAGMA && (target === EL.ACID || target === EL.NITRO)) return true;
          return false;
        }

        // =========================================================================
        // 7. SPECIAL OBJECTS: BUBBLES, PLAYERS (P1/P2), FIGHTERS, BOXES, BALLS, WHEELS
        // =========================================================================
        function createBubbleLoop(cx, cy, rx, ry, count, anchoredBottom) {
          if (bubbles.length >= 32) return;
          const nodes = [];
          for (let k = 0; k < count; k++) {
            let t,
              x,
              y,
              pinned = false;
            if (anchoredBottom) {
              t = Math.PI + (k / (count - 1)) * Math.PI; // PI -> 2*PI (left base over top arch to right base)
              // Extend vertical sides down to floor!
              if (k < 12) {
                const frac = k / 12;
                x = cx - rx;
                y = GH - 5 - frac * (GH - 5 - cy);
                if (k === 0) pinned = true;
              } else if (k >= count - 12) {
                const frac = (count - 1 - k) / 12;
                x = cx + rx;
                y = GH - 5 - frac * (GH - 5 - cy);
                if (k === count - 1) pinned = true;
              } else {
                const archFrac = (k - 12) / (count - 25);
                const ang = Math.PI + archFrac * Math.PI;
                x = cx + Math.cos(ang) * rx;
                y = cy + Math.sin(ang) * ry;
              }
            } else {
              const ang = (k / count) * Math.PI * 2;
              x = cx + Math.cos(ang) * rx;
              y = cy + Math.sin(ang) * ry;
            }
            nodes.push({ x, y, ox: x, oy: y, vx: 0, vy: 0, pinned });
          }
          bubbles.push({
            nodes,
            closed: !anchoredBottom,
            anchored: !!anchoredBottom,
            restLen: anchoredBottom ? 4.8 : (2 * Math.PI * ((rx + ry) * 0.5)) / count,
            popped: false,
          });
        }

        function stepBubbles() {
          for (let b = bubbles.length - 1; b >= 0; b--) {
            const bub = bubbles[b];
            const nodes = bub.nodes;
            const N = nodes.length;

            if (bub.popped) {
              // Pop into shimmering water/cyan droplets
              playSfx('zap');
              for (let k = 0; k < N; k++) {
                const ix = nodes[k].x | 0;
                const iy = nodes[k].y | 0;
                if (inBounds(ix, iy) && gridType[iy * GW + ix] === EL.EMPTY) {
                  setCell(ix, iy, EL.WATER, 0, 0, (random() - 0.5) * 1.6, -0.8);
                }
              }
              bubbles.splice(b, 1);
              continue;
            }

            // Integrate spring physics + gentle shape memory for anchored dome
            for (let k = 0; k < N; k++) {
              const n = nodes[k];
              if (n.pinned) continue;
              const fi = (Math.max(0, Math.min(GH - 1, n.y | 0)) >> 2) * FW + (Math.max(0, Math.min(GW - 1, n.x | 0)) >> 2);
              n.vx += airVx[fi] * 0.04;
              n.vy += airVy[fi] * 0.04;
              if (bub.anchored) {
                // Gentle elastic restoring force so dome holds its iconic arch under steady rain
                n.vx += (n.ox - n.x) * 0.06;
                n.vy += (n.oy - n.y) * 0.06;
              }
              n.vx *= 0.84;
              n.vy *= 0.84;
              n.x = Math.max(2, Math.min(GW - 3, n.x + n.vx));
              n.y = Math.max(2, Math.min(GH - 3, n.y + n.vy));
            }

            // Spring constraints + internal inflation pressure for closed free bubbles
            const segCount = bub.closed ? N : N - 1;
            let cx = 0,
              cy = 0;
            if (bub.closed) {
              for (let k = 0; k < N; k++) {
                cx += nodes[k].x;
                cy += nodes[k].y;
              }
              cx /= N;
              cy /= N;
            }

            for (let iter = 0; iter < 2; iter++) {
              for (let k = 0; k < segCount; k++) {
                const a = nodes[k];
                const c = nodes[(k + 1) % N];
                const dx = c.x - a.x;
                const dy = c.y - a.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
                if (dist > bub.restLen * 5.5) {
                  bub.popped = true;
                }
                const diff = ((dist - bub.restLen) / dist) * 0.35;
                if (!a.pinned) {
                  a.x += dx * diff;
                  a.y += dy * diff;
                }
                if (!c.pinned) {
                  c.x -= dx * diff;
                  c.y -= dy * diff;
                }
              }
            }

            if (bub.closed) {
              for (let k = 0; k < N; k++) {
                const n = nodes[k];
                const dx = n.x - cx,
                  dy = n.y - cy;
                const d = Math.sqrt(dx * dx + dy * dy) || 1;
                if (d < ((bub.restLen * N) / (2 * Math.PI)) * 0.92) {
                  n.vx += (dx / d) * 0.14;
                  n.vy += (dy / d) * 0.14;
                }
              }
            }

            // Membrane Particle Repulsion Barrier! Deflects ACID, WATER, POWDER, FIRE off the dome!
            for (let k = 0; k < segCount; k++) {
              const a = nodes[k];
              const c = nodes[(k + 1) % N];
              const segDx = c.x - a.x;
              const segDy = c.y - a.y;
              const len = Math.sqrt(segDx * segDx + segDy * segDy) || 1;
              // Outward normal (pointing up/outward for arch dome)
              let nx = segDy / len;
              let ny = -segDx / len;
              if (bub.closed) {
                const midX = (a.x + c.x) * 0.5 - cx;
                const midY = (a.y + c.y) * 0.5 - cy;
                if (nx * midX + ny * midY < 0) {
                  nx = -nx;
                  ny = -ny;
                }
              } else {
                // For arch dome (left->top->right), segDx > 0 at top => (segDy, -segDx) points UP (negative Y)
                if (k < 12) {
                  nx = -1;
                  ny = 0;
                } else if (k >= N - 13) {
                  nx = 1;
                  ny = 0;
                }
              }

              const steps = Math.max(1, Math.ceil(len));
              for (let s = 0; s <= steps; s++) {
                const px = (a.x + (segDx * s) / steps) | 0;
                const py = (a.y + (segDy * s) / steps) | 0;
                for (let oy = -1; oy <= 1; oy++) {
                  for (let ox = -1; ox <= 1; ox++) {
                    const gx = px + ox,
                      gy = py + oy;
                    if (!inBounds(gx, gy)) continue;
                    const gi = gy * GW + gx;
                    const gt = gridType[gi];
                    if (gt === EL.EMPTY || EL_IS_SOLID[gt]) continue;
                    if (gt === EL.MAGMA || (gt === EL.FIRE && random() < 0.04)) {
                      // Extreme magma heat pops bubble
                      bub.popped = true;
                      break;
                    }
                    // Slide particle outward along dome tangent + outward normal!
                    const outX = Math.round(gx + nx * 2.2 + (nx >= 0 ? 0.6 : -0.6));
                    const outY = Math.round(gy + ny * 1.6);
                    if (inBounds(outX, outY) && gridType[outY * GW + outX] === EL.EMPTY) {
                      gridType[outY * GW + outX] = gt;
                      gridMeta[outY * GW + outX] = gridMeta[gi];
                      gridLife[outY * GW + outX] = gridLife[gi];
                      gridVx[outY * GW + outX] =
                        nx * 1.15 +
                        (gx < (bub.anchored ? nodes[0].x + (nodes[N - 1].x - nodes[0].x) / 2 : cx) ? -0.45 : 0.45);
                      gridVy[outY * GW + outX] = Math.max(-0.5, ny * 0.6);
                      clearCell(gi);
                    } else {
                      gridVx[gi] = nx * 1.2;
                      gridVy[gi] = ny * 0.8;
                    }
                  }
                }
              }
            }
          }
        }

        // Players & Fighters (Stickmen!)
        const keysDown = Object.create(null);

        function spawnPlayer(x, y, forceSlot) {
          let slot = typeof forceSlot === 'number' ? forceSlot : 0;
          if (typeof forceSlot !== 'number') {
            const has0 = players.some((p) => p.slot === 0);
            const has1 = players.some((p) => p.slot === 1);
            if (!has0) slot = 0;
            else if (!has1) slot = 1;
            else {
              // Move Player 1 if both already exist
              const p0 = players.find((p) => p.slot === 0);
              p0.x = x;
              p0.y = y;
              p0.vx = 0;
              p0.vy = 0;
              p0.hp = 100;
              return;
            }
          } else {
            const idx = players.findIndex((p) => p.slot === slot);
            if (idx !== -1) players.splice(idx, 1);
          }
          players.push({
            slot, // 0 = Square Head (P1), 1 = Circle Head (P2)
            x,
            y,
            vx: 0,
            vy: 0,
            facing: slot === 0 ? 1 : -1,
            onGround: false,
            walkPhase: 0,
            element: 0, // Absorbed element ID
            shootCd: 0,
            hp: 100,
          });
        }

        function spawnFighter(x, y) {
          if (fighters.length >= 24) fighters.shift();
          fighters.push({
            x,
            y,
            vx: (random() < 0.5 ? -1 : 1) * 0.8,
            vy: 0,
            facing: random() < 0.5 ? -1 : 1,
            onGround: false,
            walkPhase: random() * 6,
            kickTimer: 0,
            aiTimer: 20 + ((random() * 40) | 0),
            hp: 60,
          });
        }

        function isFootSolid(gx, gy) {
          if (gx < 0 || gx >= GW || gy >= GH) return true;
          if (gy < 0) return false;
          const t = gridType[gy * GW + gx];
          return (
            EL_IS_SOLID[t] || t === EL.STONE || t === EL.SOIL || t === EL.POWDER || t === EL.GUNPOWDER || t === EL.SALT
          );
        }

        function stepStickmen() {
          // Players (P1 WASD, P2 Arrows)
          for (let pIdx = players.length - 1; pIdx >= 0; pIdx--) {
            const p = players[pIdx];
            const left = p.slot === 0 ? keysDown['KeyA'] : keysDown['ArrowLeft'];
            const right = p.slot === 0 ? keysDown['KeyD'] : keysDown['ArrowRight'];
            const jump = p.slot === 0 ? keysDown['KeyW'] : keysDown['ArrowUp'];
            const act = p.slot === 0 ? keysDown['KeyS'] : keysDown['ArrowDown'];

            if (left) {
              p.vx = Math.max(-1.65, p.vx - 0.35);
              p.facing = -1;
              p.walkPhase += 0.32;
            }
            if (right) {
              p.vx = Math.min(1.65, p.vx + 0.35);
              p.facing = 1;
              p.walkPhase += 0.32;
            }
            if (!left && !right) {
              p.vx *= 0.72;
            }

            if (jump && p.onGround) {
              p.vy = -2.85;
              p.onGround = false;
              playSfx('jump');
            }

            // Wind impulse
            const fi = (Math.max(0, Math.min(GH - 1, p.y | 0)) >> 2) * FW + (Math.max(0, Math.min(GW - 1, p.x | 0)) >> 2);
            p.vx += airVx[fi] * 0.04;
            p.vy = Math.min(3.5, p.vy + 0.18 + airVy[fi] * 0.03);

            // Horizontal move with up to 3px step-up slope climbing
            const nextX = Math.max(4, Math.min(GW - 5, p.x + p.vx));
            if (!isFootSolid(nextX | 0, (p.y - 1) | 0)) {
              p.x = nextX;
            } else if (!isFootSolid(nextX | 0, (p.y - 4) | 0)) {
              p.x = nextX;
              p.y -= 2.2;
            } else {
              p.vx = 0;
            }

            const nextY = p.y + p.vy;
            if (p.vy >= 0 && isFootSolid(p.x | 0, nextY | 0)) {
              p.y = nextY | 0;
              while (p.y > 6 && isFootSolid(p.x | 0, (p.y - 1) | 0)) p.y--;
              p.vy = 0;
              p.onGround = true;
            } else if (p.vy < 0 && isFootSolid(p.x | 0, (nextY - 12) | 0)) {
              p.vy = 0;
            } else {
              p.y = Math.max(12, Math.min(GH - 2, nextY));
              p.onGround = p.y >= GH - 2;
            }

            // Element absorption & hazard check at feet / head
            const hx = p.x | 0;
            const hy = Math.max(1, (p.y - 10) | 0);
            const fy = Math.min(GH - 1, (p.y - 1) | 0);
            const touchT = gridType[hy * GW + hx] || gridType[fy * GW + hx];
            if (
              touchT === EL.WATER ||
              touchT === EL.FIRE ||
              touchT === EL.ICE ||
              touchT === EL.LASER ||
              touchT === EL.THUNDER ||
              touchT === EL.OIL ||
              touchT === EL.SEED
            ) {
              p.element = touchT;
            }
            if (touchT === EL.ACID || touchT === EL.MAGMA) {
              p.hp -= 2.4;
              if (random() < 0.3) playSfx('sizzle');
            }

            // Shoot absorbed element (or default spark) when S / Down pressed
            if (p.shootCd > 0) p.shootCd--;
            if (act && p.shootCd === 0) {
              const emitEl = p.element || EL.LASER;
              const sx = Math.max(2, Math.min(GW - 3, (p.x + p.facing * 4) | 0));
              const sy = Math.max(2, Math.min(GH - 3, (p.y - 9) | 0));
              if (emitEl === EL.LASER) {
                castLaserBeam(sx, sy, p.facing > 0 ? 0 : Math.PI, 95);
                p.shootCd = 8;
              } else if (emitEl === EL.THUNDER) {
                castThunderBolt(sx + p.facing * 12, Math.max(4, sy - 20));
                p.shootCd = 16;
              } else {
                for (let n = 0; n < 3; n++) {
                  setCell(
                    sx,
                    sy - (n & 1),
                    emitEl,
                    0,
                    emitEl === EL.FIRE ? 32 : 0,
                    p.facing * (2.2 + random()),
                    -0.6 - random() * 0.5,
                  );
                }
                p.shootCd = 4;
              }
            }

            // Kick balls & boxes
            for (let k = 0; k < balls.length; k++) {
              const bl = balls[k];
              const dx = bl.x - p.x,
                dy = bl.y - (p.y - 5);
              if (dx * dx + dy * dy < 64) {
                bl.vx += p.facing * 2.1 + p.vx * 0.5;
                bl.vy = -2.0;
              }
            }
            for (let k = 0; k < boxes.length; k++) {
              const bx = boxes[k];
              const dx = bx.x - p.x,
                dy = bx.y - (p.y - 5);
              if (Math.abs(dx) < 8 && Math.abs(dy) < 9) {
                bx.vx += p.facing * 1.4;
              }
            }

            if (p.hp <= 0) {
              // Burst into white sparks on death
              for (let s = 0; s < 14; s++) {
                const sx = (p.x + (random() - 0.5) * 6) | 0;
                const sy = (p.y - random() * 11) | 0;
                if (inBounds(sx, sy)) setCell(sx, sy, EL.FIRE, 200, 18, (random() - 0.5) * 2, -random() * 2);
              }
              players.splice(pIdx, 1);
            }
          }

          // Autonomous Fighters
          for (let fIdx = fighters.length - 1; fIdx >= 0; fIdx--) {
            const f = fighters[fIdx];
            f.aiTimer--;
            if (f.aiTimer <= 0) {
              f.aiTimer = 25 + ((random() * 45) | 0);
              // Look for nearest player or fighter to chase
              let targetX = null;
              let bestD = 120;
              for (let i = 0; i < players.length; i++) {
                const d = Math.abs(players[i].x - f.x);
                if (d < bestD) {
                  bestD = d;
                  targetX = players[i].x;
                }
              }
              if (targetX !== null) {
                f.facing = targetX >= f.x ? 1 : -1;
              } else if (random() < 0.5) {
                f.facing = -f.facing;
              }
              if (f.onGround && random() < 0.6) {
                f.vy = -2.6;
                f.onGround = false;
                f.kickTimer = 16;
              }
            }

            f.vx = f.vx * 0.8 + f.facing * 0.24;
            f.walkPhase += 0.28;
            if (f.kickTimer > 0) f.kickTimer--;

            const fi = (Math.max(0, Math.min(GH - 1, f.y | 0)) >> 2) * FW + (Math.max(0, Math.min(GW - 1, f.x | 0)) >> 2);
            f.vx += airVx[fi] * 0.05;
            f.vy = Math.min(3.5, f.vy + 0.18 + airVy[fi] * 0.04);

            const nx = Math.max(4, Math.min(GW - 5, f.x + f.vx));
            if (!isFootSolid(nx | 0, (f.y - 1) | 0)) {
              f.x = nx;
            } else if (!isFootSolid(nx | 0, (f.y - 4) | 0)) {
              f.x = nx;
              f.y -= 2;
            } else {
              f.facing = -f.facing;
              f.vx = -f.vx * 0.5;
            }

            const ny = f.y + f.vy;
            if (f.vy >= 0 && isFootSolid(f.x | 0, ny | 0)) {
              f.y = ny | 0;
              while (f.y > 6 && isFootSolid(f.x | 0, (f.y - 1) | 0)) f.y--;
              f.vy = 0;
              f.onGround = true;
            } else {
              f.y = Math.max(12, Math.min(GH - 2, ny));
              f.onGround = f.y >= GH - 2;
            }

            // Fighter jump-kick attack against players & other fighters
            if (f.kickTimer > 0) {
              for (let i = 0; i < players.length; i++) {
                const p = players[i];
                if (Math.abs(p.x - f.x) < 8 && Math.abs(p.y - 8 - (f.y - 6)) < 9) {
                  p.vx += f.facing * 2.4;
                  p.vy = -1.8;
                  p.hp -= 12;
                  f.kickTimer = 0;
                }
              }
              for (let j = 0; j < fighters.length; j++) {
                if (j === fIdx) continue;
                const o = fighters[j];
                if (Math.abs(o.x - f.x) < 8 && Math.abs(o.y - f.y) < 9) {
                  o.vx += f.facing * 2.5;
                  o.vy = -2.0;
                  o.hp -= 18;
                  f.kickTimer = 0;
                }
              }
            }

            // Acid / Fire / Magma damage
            const ht =
              gridType[Math.max(0, (f.y - 5) | 0) * GW + (f.x | 0)] ||
              gridType[Math.min(GH - 1, (f.y - 1) | 0) * GW + (f.x | 0)];
            if (ht === EL.ACID || ht === EL.MAGMA || ht === EL.FIRE || ht === EL.LASER || ht === EL.THUNDER) {
              f.hp -= ht === EL.FIRE ? 1.5 : 4.0;
            }

            if (f.hp <= 0) {
              for (let s = 0; s < 10; s++) {
                const sx = (f.x + (random() - 0.5) * 5) | 0;
                const sy = (f.y - random() * 10) | 0;
                if (inBounds(sx, sy)) setCell(sx, sy, EL.FIRE, 0, 16, (random() - 0.5) * 1.8, -random() * 1.8);
              }
              fighters.splice(fIdx, 1);
            }
          }
        }

        function stepRigidObjects() {
          // Boxes
          for (let i = boxes.length - 1; i >= 0; i--) {
            const b = boxes[i];
            const fi = (Math.max(0, Math.min(GH - 1, b.y | 0)) >> 2) * FW + (Math.max(0, Math.min(GW - 1, b.x | 0)) >> 2);
            b.vx = (b.vx + airVx[fi] * 0.06) * 0.9;
            b.vy = Math.min(3.5, b.vy + 0.18 + airVy[fi] * 0.05);
            const tCenter = gridType[Math.max(0, Math.min(GH - 1, b.y | 0)) * GW + Math.max(0, Math.min(GW - 1, b.x | 0))];
            if (tCenter === EL.WATER || tCenter === EL.SEAWATER || tCenter === EL.OIL) {
              b.vy -= 0.34; // Floats on water!
            } else if (tCenter === EL.FIRE || tCenter === EL.MAGMA || tCenter === EL.ACID) {
              b.hp -= 2.5;
            }
            if (!isFootSolid((b.x + b.vx) | 0, b.y | 0)) b.x = Math.max(6, Math.min(GW - 7, b.x + b.vx));
            else b.vx = -b.vx * 0.3;

            if (!isFootSolid(b.x | 0, (b.y + b.vy + 4) | 0)) b.y = Math.max(6, Math.min(GH - 6, b.y + b.vy));
            else b.vy = 0;

            if (b.hp <= 0) {
              setCell(b.x | 0, b.y | 0, EL.FIRE, 0, 25, 0, -0.5);
              boxes.splice(i, 1);
            }
          }

          // Balls
          for (let i = balls.length - 1; i >= 0; i--) {
            const bl = balls[i];
            const fi = (Math.max(0, Math.min(GH - 1, bl.y | 0)) >> 2) * FW + (Math.max(0, Math.min(GW - 1, bl.x | 0)) >> 2);
            bl.vx = (bl.vx + airVx[fi] * 0.07) * 0.985;
            bl.vy = Math.min(4.2, bl.vy + 0.17 + airVy[fi] * 0.05);

            if (isFootSolid((bl.x + bl.vx) | 0, bl.y | 0)) bl.vx = -bl.vx * 0.82;
            else bl.x = Math.max(5, Math.min(GW - 6, bl.x + bl.vx));

            if (isFootSolid(bl.x | 0, (bl.y + bl.vy + 4) | 0)) bl.vy = -bl.vy * 0.78;
            else bl.y = Math.max(5, Math.min(GH - 5, bl.y + bl.vy));

            const tc = gridType[Math.max(0, Math.min(GH - 1, bl.y | 0)) * GW + Math.max(0, Math.min(GW - 1, bl.x | 0))];
            if (tc !== EL.EMPTY && !EL_IS_SOLID[tc]) {
              bl.element = tc;
            }
            if (bl.element === EL.FIRE && random() < 0.4) {
              setCell(bl.x | 0, (bl.y - 4) | 0, EL.FIRE, 0, 18, 0, -0.5);
            }
          }

          // Spinning Wheels
          for (let i = 0; i < wheels.length; i++) {
            const w = wheels[i];
            // Sample particles hitting blades to add torque
            let torque = 0;
            for (let arm = 0; arm < 4; arm++) {
              const ang = w.angle + arm * Math.PI * 0.5;
              for (let r = 4; r <= 12; r += 3) {
                const sx = (w.x + Math.cos(ang) * r) | 0;
                const sy = (w.y + Math.sin(ang) * r) | 0;
                if (!inBounds(sx, sy)) continue;
                const gi = sy * GW + sx;
                const gt = gridType[gi];
                if (gt !== EL.EMPTY && !EL_IS_SOLID[gt]) {
                  // Cross product of radius vector and downward particle motion
                  const rx = Math.cos(ang),
                    ry = Math.sin(ang);
                  const pvx = gridVx[gi],
                    pvy = gridVy[gi] + 0.6;
                  torque += (rx * pvy - ry * pvx) * 0.0045;
                  // Deflect particle tangentially
                  gridVx[gi] = -ry * w.omega * r * 1.4;
                  gridVy[gi] = rx * w.omega * r * 1.4;
                }
              }
            }
            w.omega = Math.max(-0.26, Math.min(0.26, (w.omega + torque) * 0.965));
            w.angle += w.omega;
            if (Math.abs(w.omega) > 0.02) {
              addAirImpulse(w.x | 0, w.y | 0, Math.cos(w.angle) * w.omega * 3, Math.sin(w.angle) * w.omega * 3, 0);
            }
          }
        }

        function showToast(msg) {
          const el = document.getElementById('toastMsg');
          if (!el) return;
          el.textContent = msg;
          el.classList.remove('hidden');
          clearTimeout(showToast._tid);
          showToast._tid = setTimeout(() => el.classList.add('hidden'), 1800);
        }
        function resetWorld() {
          frameTick = 0;
          seed = 517325;
          waves.length = 0;
          airVxN.fill(0);
          airVyN.fill(0);
          airPN.fill(0);
          airBlock.fill(0);
          worldDirty = true;
          gridType.fill(0);
          gridMeta.fill(0);
          gridLife.fill(0);
          gridVx.fill(0);
          gridVy.fill(0);
          gridStamp.fill(0);
          airVx.fill(0);
          airVy.fill(0);
          airP.fill(0);
          players.length = 0;
          fighters.length = 0;
          bubbles.length = 0;
          boxes.length = 0;
          balls.length = 0;
          wheels.length = 0;
        }

        function fillBlockRect(x0, y0, x1, y1, elType, meta) {
          const minX = Math.max(0, Math.min(x0, x1) | 0);
          const maxX = Math.min(GW - 1, Math.max(x0, x1) | 0);
          const minY = Math.max(0, Math.min(y0, y1) | 0);
          const maxY = Math.min(GH - 1, Math.max(y0, y1) | 0);
          for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
              setCell(x, y, elType || EL.BLOCK, meta || 0, 0, 0, 0);
            }
          }
        }

        function loadPreset(name) {
          resetWorld();

          preset = name;
          paintSky(name);
          terrainMap(name);
          if (name === 'nj_bunker') {
            // 1) Solid Gray BLOCK Floor Base
            fillBlockRect(0, GH - 5, GW - 1, GH - 1, EL.BLOCK);

            // 2) Top-Center Iconic Orange Core inside Stepped 4x4 Gray BLOCK Ring (cx=190, cy=38)
            const cx = 190,
              cy = 38;
            for (let by = 0; by < 92; by += 4) {
              for (let bx = 132; bx < 248; bx += 4) {
                const dx = bx + 2 - cx;
                const dy = by + 2 - cy;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist >= 33 && dist <= 43) {
                  fillBlockRect(bx, by, bx + 3, by + 3, EL.BLOCK);
                } else if (dist < 33) {
                  fillBlockRect(bx, by, bx + 3, by + 3, EL.MAGMA);
                }
              }
            }

            // 3) Horizontal Yellow-Green Acid Emitter Sky Bars Left & Right of the Orange Core!
            // Notice how the central core blocks the middle (x=136..244), creating the exact dark shadow column!
            fillBlockRect(0, 34, 146, 37, EL.CLONE, EL.ACID);
            fillBlockRect(234, 38, GW - 1, 41, EL.CLONE, EL.ACID);

            // 4) Left-Side Gray BLOCK "N" Structure (x=52..138, y=156..294)
            // Left pillar of N
            fillBlockRect(48, 288, 63, 294, EL.BLOCK);
            fillBlockRect(52, 156, 63, 294, EL.BLOCK);
            // Right pillar of N
            fillBlockRect(128, 156, 138, 294, EL.BLOCK);
            fillBlockRect(120, 286, 138, 294, EL.BLOCK);
            // Diagonal of N (with small central breach at x=86..98 where glowing acid cascades down!)
            for (let step = 0; step < 14; step++) {
              const sx = 60 + step * 5;
              const sy = 166 + step * 9;
              if (step === 6 || step === 7) continue;
              fillBlockRect(sx, sy, sx + 7, sy + 14, EL.BLOCK);
            }

            // Pre-fill glowing yellow-green ACID lake on the bottom-left + airborne falling acid rain!
            for (let y = 212; y < GH - 5; y++) {
              for (let x = 2; x < 52; x++) {
                if (y > 214 + (52 - x) * 0.14) {
                  setCell(x, y, EL.ACID, 0, 0, 0, 0);
                }
              }
            }
            // Pre-fill small acid mound inside the N base & right flank of N
            for (let y = 225; y < GH - 5; y++) {
              for (let x = 96; x < 128; x++) {
                if (y > 235 + Math.abs(x - 114) * 0.5 && gridType[y * GW + x] === EL.EMPTY) {
                  setCell(x, y, EL.ACID, 0, 0, 0, 0);
                }
              }
            }
            // Pre-scatter falling yellow-green ACID droplets in left & right sky so frame 0 looks rich!
            for (let k = 0; k < 2100; k++) {
              const isLeft = random() < 0.54;
              const rx = isLeft ? (random() * 145) | 0 : 235 + ((random() * 163) | 0);
              const ry = 43 + ((random() * 245) | 0);
              // Skip inside the right-side bubble shelter!
              const bdx = (rx - 310) / 76;
              const bdy = (ry - 178) / 70;
              if (rx >= 235 && ((ry >= 178 && rx >= 236 && rx <= 384) || bdx * bdx + bdy * bdy <= 1.04)) continue;
              if (inBounds(rx, ry) && gridType[ry * GW + rx] === EL.EMPTY) {
                setCell(rx, ry, EL.ACID, 0, 0, (random() - 0.5) * 0.3, 0.8 + random() * 1.4);
              }
            }

            // 5) Right-Side Gray BLOCK "J" Structure inside Protective BUBBLE Dome (x=252..358, y=140..286)
            // Top horizontal crossbar of J
            fillBlockRect(268, 140, 356, 147, EL.BLOCK);
            // Vertical stem of J
            fillBlockRect(318, 148, 326, 236, EL.BLOCK);
            fillBlockRect(315, 210, 323, 258, EL.BLOCK);

            fillBlockRect(308, 254, 318, 274, EL.BLOCK);
            fillBlockRect(298, 270, 311, 281, EL.BLOCK);
            fillBlockRect(274, 278, 300, 286, EL.BLOCK);
            fillBlockRect(262, 270, 276, 281, EL.BLOCK);
            fillBlockRect(253, 256, 263, 273, EL.BLOCK);

            // Protective Arch BUBBLE Shield around the J Bunker!
            createBubbleLoop(310, 178, 74, 68, 74, true);

            // 6) Player 1 (Square Head) & Player 2 (Circle Head) standing safely inside the J hook!
            spawnPlayer(278, 278, 0); // P1 Square Head on left
            spawnPlayer(297, 278, 1); // P2 Circle Head on right

            // Fighter on the left N structure
            spawnFighter(118, 285);
            balls.push({ x: 104, y: 214, vx: 0.2, vy: 0, element: EL.MAGMA });
          } else if (name === 'volcano_eco') {
            fillBlockRect(0, GH - 5, GW - 1, GH - 1, EL.BLOCK);
            // Left Volcano Cone
            for (let y = 160; y < GH - 5; y++) {
              const halfW = (24 + (y - 160) * 0.58) | 0;
              for (let x = 95 - halfW; x <= 95 + halfW; x++) {
                if (Math.abs(x - 95) < 11 && y > 165) {
                  setCell(x, y, EL.MAGMA, 0, 0, 0, 0);
                } else {
                  setCell(x, y, EL.STONE, 0, 0, 0, 0);
                }
              }
            }
            fillBlockRect(88, GH - 14, 102, GH - 9, EL.CLONE, EL.MAGMA);

            // Central Water Lake & Soil Eco Terrace on Right
            fillBlockRect(175, 245, 182, GH - 5, EL.STONE);
            for (let y = 252; y < GH - 5; y++) {
              for (let x = 183; x < 268; x++) {
                setCell(x, y, EL.WATER, 0, 0, 0, 0);
              }
            }
            for (let y = 235; y < GH - 5; y++) {
              for (let x = 268; x < 392; x++) {
                const hill = (Math.sin(x * 0.06) * 10) | 0;
                if (y > 242 + hill) {
                  setCell(x, y, EL.SOIL, y < 254 + hill ? 220 : 40, 0, 0, 0);
                }
              }
            }
            // Plant Seeds & Ants
            for (let sx = 282; sx <= 376; sx += 18) {
              setCell(sx, 225, EL.SEED, 0, 18, 0, 0);
            }
            setCell(320, 272, EL.ANT, 0, 0, 0, 0);
            setCell(340, 276, EL.ANT, 2, 0, 0, 0);
            wheels.push({ x: 225, y: 205, angle: 0, omega: 0.04 });
            fillBlockRect(220, 130, 228, 134, EL.CLONE, EL.WATER);

            spawnPlayer(295, 228, 0);
            spawnPlayer(350, 228, 1);
          } else if (name === 'thunder_circuit') {
            fillBlockRect(0, GH - 5, GW - 1, GH - 1, EL.BLOCK);
            // Metal wires leading to C-4 & Nitro chambers
            fillBlockRect(60, 110, 68, 190, EL.METAL);
            fillBlockRect(60, 190, 165, 195, EL.METAL);
            fillBlockRect(165, 180, 192, 208, EL.C4);

            fillBlockRect(235, 110, 243, 190, EL.METAL);
            fillBlockRect(235, 190, 320, 195, EL.METAL);
            // Glass vat of Nitro
            fillBlockRect(316, 175, 320, 222, EL.GLASS);
            fillBlockRect(364, 175, 368, 222, EL.GLASS);
            fillBlockRect(316, 193, 320, 194, EL.METAL);
            fillBlockRect(316, 222, 368, 226, EL.GLASS);
            for (let y = 192; y < 222; y++) {
              for (let x = 321; x < 364; x++) {
                setCell(x, y, EL.NITRO, 0, 0, 0, 0);
              }
            }

            // Fireworks platform & protective bunker for P1/P2
            fillBlockRect(80, 255, 145, 261, EL.BLOCK);
            for (let x = 88; x < 138; x += 3) {
              setCell(x, 252, EL.FIREWORKS, 0, 0, 0, 0);
            }
            setCell(86, 253, EL.TORCH, 0, 0, 0, 0);

            fillBlockRect(210, 250, 285, 256, EL.BLOCK);
            createBubbleLoop(248, 250, 44, 42, 48, false);
            spawnPlayer(236, 288, 0);
            spawnPlayer(258, 288, 1);
            boxes.push({ x: 120, y: 284, vx: 0, vy: 0, hp: 100 });
            balls.push({ x: 155, y: 280, vx: 1.2, vy: -1, element: 0 });
            // Trigger an initial lightning bolt on metal lightning rod!
            castThunderBolt(64, 20);
          } else {
          }
        }

        // Keep 2D play and local archives available if WebGL is disabled.
        let gpu = true;
        function createDisplay() {
          try {
            return new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
          } catch (_) {
            gpu = false;
            const el = document.createElement('canvas'),
              ctx = el.getContext('2d');
            const cells = document.createElement('canvas');
            cells.width = GW;
            cells.height = GH;
            const pixels = cells.getContext('2d');
            const atmosphere = document.createElement('canvas');
            atmosphere.width = FW;
            atmosphere.height = FH;
            const field = atmosphere.getContext('2d'),
              colors = field.createImageData(FW, FH);
            let ratio = 1;
            return {
              domElement: el,
              setPixelRatio(v) {
                ratio = v;
              },
              setClearColor() {},
              setSize(w, h) {
                el.width = Math.round(w * ratio);
                el.height = Math.round(h * ratio);
              },
              render() {
                ctx.resetTransform();
                ctx.clearRect(0, 0, el.width, el.height);
                const scale = el.width / (cam2D.right - cam2D.left);
                ctx.setTransform(scale, 0, 0, scale, (-cam2D.left - GW / 2) * scale, (cam2D.top - GH / 2) * scale);
                ctx.fillStyle = '#080b13';
                ctx.fillRect(0, 0, GW, GH);
                if (bgMode === 1) {
                  ctx.imageSmoothingEnabled = false;
                  ctx.drawImage(skyCanvas, 0, 0);
                }
                if (bgMode === 1 || bgMode === 2) {
                  if (bgMode === 1) colors.data.set(lightData);
                  else
                    for (let i = 0; i < FSIZE; i++) {
                      const n = i * 4,
                        v = airP[i] * 48;
                      colors.data[n] = v;
                      colors.data[n + 1] = Math.hypot(airVx[i], airVy[i]) * 16;
                      colors.data[n + 2] = -v;
                      colors.data[n + 3] = 255;
                    }
                  field.putImageData(colors, 0, 0);
                  ctx.globalCompositeOperation = 'lighter';
                  ctx.globalAlpha = bgMode === 1 ? 0.48 : 1;
                  ctx.imageSmoothingEnabled = true;
                  ctx.drawImage(atmosphere, 0, 0, GW, GH);
                  ctx.globalCompositeOperation = 'source-over';
                  ctx.globalAlpha = 1;
                }
                if (showGridOverlay) {
                  const u = simPlaneMat.uniforms.uGrid.value;
                  ctx.fillStyle = '#ffffff25';
                  for (let x = 0; x < GW; x += u) ctx.fillRect(x, 0, 1 / scale, GH);
                  for (let y = 0; y < GH; y += u) ctx.fillRect(0, y, GW, 1 / scale);
                }
                pixels.putImageData(new ImageData(new Uint8ClampedArray(simPixels.buffer), GW, GH), 0, 0);
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(cells, 0, 0);
                ctx.lineWidth = 1.3 / scale;
                for (let j = 0; j < segVertPtr * 3; j += 6) {
                  const p = linePositions,
                    c = lineColors;
                  ctx.strokeStyle = 'rgb(' + [c[j] * 255, c[j + 1] * 255, c[j + 2] * 255].join(',') + ')';
                  ctx.beginPath();
                  ctx.moveTo(p[j] + GW / 2, GH / 2 - p[j + 1]);
                  ctx.lineTo(p[j + 3] + GW / 2, GH / 2 - p[j + 4]);
                  ctx.stroke();
                }
              },
            };
          }
        }

        // =========================================================================
        // 9. THREE.JS WEBGL ENGINE (2D Shader View + 3D Instanced Voxel Diorama View)
        // =========================================================================
        const canvasWrap = document.getElementById('canvasWrap');
        const renderer = createDisplay();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.setClearColor(0x0c0e15, 0);
        canvasWrap.appendChild(renderer.domElement);

        const scene = new THREE.Scene();

        const cam2D = new THREE.OrthographicCamera(-GW / 2, GW / 2, GH / 2, -GH / 2, 0.1, 1000);
        cam2D.position.set(0, 0, 200);
        cam2D.lookAt(0, 0, 0);

        // Perspective Camera for 3D Voxel Sandbox Diorama View
        const cam3D = new THREE.PerspectiveCamera(31, GW / GH, 2, 4600);
        const orbitState = {
          yaw: -0.305,
          pitch: -0.33,
          dist: 700,
          targetX: 0,
          targetY: 0,
          targetZ: 0,
          goalYaw: -0.305,
          goalPitch: -0.33,
          goalDist: 700,
          goalTargetX: 0,
          goalTargetY: 0,
        };

        function updateCam3DFromOrbit(snapImmediate) {
          if (snapImmediate) {
            orbitState.yaw = orbitState.goalYaw;
            orbitState.pitch = orbitState.goalPitch;
            orbitState.dist = orbitState.goalDist;
            orbitState.targetX = orbitState.goalTargetX;
            orbitState.targetY = orbitState.goalTargetY;
          } else {
            const k = effects ? 0.25 : 1;
            orbitState.yaw += (orbitState.goalYaw - orbitState.yaw) * k;
            orbitState.pitch += (orbitState.goalPitch - orbitState.pitch) * k;
            orbitState.dist += (orbitState.goalDist - orbitState.dist) * k;
            orbitState.targetX += (orbitState.goalTargetX - orbitState.targetX) * k;
            orbitState.targetY += (orbitState.goalTargetY - orbitState.targetY) * k;
          }
          const cp = Math.cos(orbitState.pitch);
          const sp = Math.sin(orbitState.pitch);
          const sy = Math.sin(orbitState.yaw);
          const cy = Math.cos(orbitState.yaw);
          cam3D.position.set(
            orbitState.targetX + orbitState.dist * cp * sy,
            orbitState.targetY - orbitState.dist * sp * 0.72,
            orbitState.targetZ + orbitState.dist * cp * cy,
          );
          cam3D.up.set(0, 1, 0);
          cam3D.lookAt(orbitState.targetX, orbitState.targetY, orbitState.targetZ);
        }
        updateCam3DFromOrbit(true);

        // Bright, Readable 3D Lighting (Zero muddy dark shadows!)
        const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.95);
        scene.add(hemiLight);
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.88);
        dirLight.position.set(160, 220, 320);
        scene.add(dirLight);
        const fillLight = new THREE.DirectionalLight(0xa5f3fc, 0.35);
        fillLight.position.set(-220, -120, 180);
        scene.add(fillLight);

        // --- 2D GPU DataTextures (Particle RGBA + Coarse Air/Glow Field) ---
        const simPixels = new Uint8Array(GSIZE * 4);
        const simTex = new THREE.DataTexture(simPixels, GW, GH, THREE.RGBAFormat);
        simTex.magFilter = THREE.NearestFilter;
        simTex.minFilter = THREE.NearestFilter;
        simTex.flipY = false;
        simTex.needsUpdate = true;

        const airPixels = new Uint8Array(FSIZE * 4);
        const airTex = new THREE.DataTexture(airPixels, FW, FH, THREE.RGBAFormat);
        airTex.magFilter = THREE.LinearFilter;
        airTex.minFilter = THREE.LinearFilter;
        airTex.flipY = false;
        airTex.needsUpdate = true;

        // All foreground structures use ordinary editable cells.
        const scenes = {
          islands: '月下浮岛',
          empty: '空白画布',
          forge: '水火熔炉',
          harbor: '烟火港',
          volcano_eco: '火山森林',
          nj_bunker: '酸雨避难所',
          thunder_circuit: '雷电电路',
        };
        let preset = 'islands';
        function terrainMap(name) {
          let q = 13851;
          const rand = () => (q = Math.imul(q, 16807) >>> 0) / 4294967296;
          const B = EL.BASALT,
            M = EL.MOSS,
            W = EL.WOOD,
            C = EL.CRYSTAL;
          function rect(t, x, y, w, h, m = 0) {
            fillBlockRect(x, y, x + w - 1, y + h - 1, t, m);
          }
          function dot(t, x, y, m = 0) {
            setCell(Math.round(x), Math.round(y), t, m);
          }
          function line(t, x0, y0, x1, y1, r, m = 0) {
            let n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
            for (let k = 0; k <= n; k++)
              rect(
                t,
                Math.round(x0 + ((x1 - x0) * k) / n) - r,
                Math.round(y0 + ((y1 - y0) * k) / n) - r,
                2 * r + 1,
                2 * r + 1,
                m,
              );
          }
          function bush(x, y, rx, ry, kind = 0) {
            for (let v = -ry; v <= ry; v += 2)
              for (let u = -rx; u <= rx; u += 2) {
                if ((u * u) / (rx * rx) + (v * v) / (ry * ry) > 0.77 + rand() * 0.46) continue;
                let shade = Math.min(4, Math.max(0, Math.floor(1.65 + (v / ry) * 1.9 + (u / rx) * 0.76 + rand() * 1.7)));
                rect(M, x + u, y + v, 3, 3, kind * 8 + shade);
              }
          }
          function cherry(x, y, scale) {
            function branch(a, b, c, d, r) {
              line(
                W,
                x + Math.round(a * scale),
                y + Math.round(b * scale),
                x + Math.round(c * scale),
                y + Math.round(d * scale),
                Math.floor(scale * r),
              );
            }
            branch(0, -1, -7, -14, 4);
            branch(-6, -13, -2, -33, 3);
            branch(-3, -30, -18, -44, 2);
            branch(-4, -20, 17, -28, 2);
            branch(16, -28, 23, -40, 1);
            branch(9, -24, 35, -26, 1);
            branch(-3, -19, -31, -26, 2);
            branch(-28, -25, -34, -34, 1);
            branch(-2, -25, 7, -52, 2);
            branch(-3, -30, -24, -37, 1);
            branch(1, -40, 20, -46, 1);
            branch(-3, -5, 11, 0, 1);
            branch(0, -6, -15, 0, 1);
            for (let [u, v, w, h] of [
              [-34, -34, 19, 9],
              [-18, -40, 22, 13],
              [5, -52, 22, 14],
              [26, -41, 17, 12],
              [35, -32, 15, 8],
              [-3, -33, 15, 10],
              [-16, -51, 16, 10],
              [17, -48, 15, 8],
              [-39, -30, 12, 6],
            ]) {
              const cx = x + Math.round(u * scale),
                cy = y + Math.round(v * scale);
              bush(cx, cy, Math.ceil(w * scale), Math.ceil(h * scale), 2);
              if (rand() < 0.65) for (let k = 1; k < 9; k++) if (rand() < 0.7) rect(M, cx - 5, cy + h + k, 2, 2, 19);
            }
          }
          function pine(x, y, h) {
            rect(W, x - 1, y - h + 6, 3, h - 5);
            for (let k = 0; k < h - 8; k++) {
              const half = Math.round(k * 0.22 + 2 - ((k + 1) % 9) * -0.48 + rand() * 1.3) - 2;
              for (let dx = -half; dx <= half; dx++)
                dot(
                  M,
                  x + dx,
                  y - h + k,
                  8 + Math.min(4, (dx > 0 ? 2 : 0) + (k % 9 > 6 ? 1 : 0) + (rand() > 0.45 ? 1 : 0)),
                );
            }
          }
          function cluster(x, y, h, c = 1) {
            for (let a = -1; a <= 1; a++) {
              const height = Math.floor((a === 0 ? 1 : 0.45 + rand() * 0.32) * h);
              for (let k = 0; k < height; k++) {
                let w = k > height - 6 ? 1 : 2;
                rect(C, x + Math.round(a * (4 + k * 0.24)) - w, y - k, w * 2, 1, c + (a === 1 ? 1 : 0));
              }
            }
          }
          function island(cx, cy, rx, depth, skin = true) {
            for (let dx = -rx; dx <= rx; dx++) {
              const x = cx + dx,
                d = Math.abs(dx) / rx,
                chunk = Math.floor(x / 6),
                edge = hash(chunk, cy) % 15;
              const top =
                cy + Math.round((d > 0.78 ? (d - 0.78) * 23 : 0) + Math.sin(x * 0.15) * 1.4) + (hash(x >> 2, cy) % 3) - 1;
              const base =
                cy +
                Math.max(
                  5,
                  Math.round(
                    depth * (1 - Math.pow(d, 1.55)) * (0.78 + 0.17 * Math.sin(x * 0.2) + 0.11 * Math.sin(x * 0.43)) +
                      (edge - 7) * 1.1,
                  ),
                );
              for (let y = top; y <= base; y++) dot(B, x, y, Math.min(4, (y - top > depth * 0.4 ? 2 : 0) + (edge % 3)));
              if (skin) {
                rect(M, x, top - 2, 1, 5 + (hash(x >> 1, cy) % 5), 2 + (hash(x >> 1, cy) % 3));
                rect(M, x, top - 3 - (hash(x, cy) % 3), 1, 4, hash(x >> 1, cy) % 2);
                if (rand() < 0.09) {
                  rect(M, x, top - 7, 1, 4, 1);
                  rect(C, x - 1, top - 8, 2, 2, 4);
                }
                if (rand() < 0.055) {
                  const len = 6 + rand() * 22;
                  for (let k = 0; k < len; k++) {
                    dot(M, x, base + k, 10);
                    if (k % 4 === 0) rect(M, x + (k % 8 ? -2 : 1), base + k, 2, 2, 9);
                  }
                }
              }
            }
          }
          function falls(x, y, w, end) {
            for (let k = 0; k < w; k++) {
              for (let yy = y - 5; yy < y; yy++) if (!gridType[yy * GW + x + k]) dot(B, x + k, yy, 1);
              for (let yy = y + 2; yy < end; yy++) clearCell(yy * GW + x + k);
            }
            rect(EL.SPRING, x, y, w, 2);
            for (let k = 0; k < w; k++)
              for (let yy = y + 2; yy < end; yy++)
                if (!gridType[yy * GW + x + k] && rand() < 0.89) dot(EL.WATER, x + k, yy, 231);
          }
          function house(x, y) {
            rect(B, x + 3, y - 25, 31, 25, 3);
            rect(W, x + 5, y - 23, 27, 23);
            rect(B, x + 24, y - 40, 5, 17, 2);
            rect(B, x + 23, y - 40, 7, 3, 4);
            for (let t = 0; t < 19; t++) {
              rect(W, x + 2 + t, y - 24 - t, 33 - t * 2 + 4, 1);
              rect(B, x - 3 + t, y - 23 - t, 5, 4, 4);
              rect(B, x + 36 - t, y - 23 - t, 5, 4, 4);
              rect(M, x - 3 + t, y - 25 - t, 5, 2, 16);
              rect(M, x + 36 - t, y - 25 - t, 5, 2, 17);
            }
            for (let dx of [4, 14, 23, 32]) rect(B, x + dx, y - 22, 2, 22, 4);
            rect(B, x + 2, y - 22, 33, 2, 4);
            rect(B, x + 2, y - 3, 34, 3, 3);
            for (let dx of [7, 26]) {
              rect(C, x + dx, y - 16, 5, 8, 4);
              rect(W, x + dx, y - 13, 5, 1);
              rect(W, x + dx + 2, y - 16, 1, 8);
            }
            rect(B, x + 16, y - 14, 7, 12, 4);
            rect(C, x + 17, y - 31, 4, 4, 4);
            rect(C, x + 21, y - 9, 1, 2, 4);
            rect(B, x + 24, y - 42, 4, 1, 3);
          }
          if (name === 'islands') {
            island(93, 112, 69, 54);
            island(317, 151, 68, 48);
            island(208, 211, 39, 24);
            pine(46, 108, 27);
            pine(123, 109, 31);
            cherry(84, 108, 1.06);
            cluster(134, 107, 15, 1);
            cluster(58, 107, 11, 2);
            pine(349, 148, 56);
            pine(364, 148, 33);
            pine(296, 148, 40);
            pine(280, 148, 29);
            house(302, 147);
            cluster(193, 206, 18);
            bush(223, 204, 8, 5);
            bush(235, 205, 5, 4, 2);
            for (let x = 0; x < GW; x++) {
              const d = Math.abs(x - 205) / 200;
              const y =
                Math.floor(286 - d ** 4 * 67 + Math.sin(x * 0.08) * 4 + Math.sin(x * 0.23) * 2) + (hash(x >> 2, 73) % 4);
              rect(B, x, y, 1, GH - y, 2 + (hash(x >> 3, 76) % 3));
              if (y < 261) {
                rect(M, x, y - 3, 1, 6 + (hash(x, 42) % 5), 2 + (hash(x >> 1, 123) % 2));
                rect(M, x, y - 4, 1, 4, hash(x >> 1, 43) % 2);
              }
              for (let yy = 259; yy < y; yy++) if (!gridType[yy * GW + x]) dot(EL.WATER, x, yy);
            }
            for (let x = 95; x < 310; x++) {
              if (x > 183 && x < 225) continue;
              for (let y = GH - 1; y > 269; y--)
                if (gridType[y * GW + x] === EL.WATER) {
                  dot(EL.DRAIN, x, y + 1, y - 258);
                  break;
                }
            }
            pine(13, 218, 43);
            pine(31, 236, 41);
            pine(47, 247, 32);
            pine(383, 241, 53);
            pine(365, 255, 44);
            pine(397, 229, 37);
            rect(B, 53, 254, 18, 16, 2);
            rect(B, 337, 257, 16, 14, 2);
            cluster(62, 254, 16);
            cluster(345, 257, 15, 2);
            falls(140, 124, 14, 259);
            falls(258, 163, 10, 258);
            wheels.push({ x: 158, y: 198, angle: 0.43, omega: 0.04 });
            for (let x = 149; x < 239; x += 2) {
              const y = Math.round(124 + (x - 149) * 0.38 + Math.sin(((x - 149) * Math.PI) / 90) * 14);
              if (x > 166 && x < 232 && rand() < 0.18) dot(EL.BIRD, x, y - 40);
            }
          } else if (name === 'forge') {
            for (let i = 0; i < 2; i++) {
              const x = i ? 302 : 98;
              island(x, 78, 61, 26, false);
              cluster(x, 78, 27, i ? 1 : 4);
              rect(EL.CLONE, x - 12, 98, 25, 3, i ? EL.WATER : EL.MAGMA);
              rect(B, x - 12, 97, 25, 1);
              for (let k = 0; k < 210; k++) dot(i ? EL.WATER : EL.MAGMA, x - 11 + rand() * 22, 102 + rand() * 51);
              line(B, x - 48 * (i ? -1 : 1), 133, 189 + i * 22, 214, 4, 2);
              line(EL.GLASS, x - 48 * (i ? -1 : 1), 128, 189 + i * 22, 209, 1);
              wheels.push({ x: x + (i ? -1 : 1) * 18, y: 134, angle: 0, omega: 0.09 });
            }
            // The streams first meet in a short narrowing channel.
            line(EL.GLASS, 186, 211, 198, 236, 1);
            line(EL.GLASS, 214, 211, 202, 236, 1);
            rect(B, 0, 285, 400, 15, 3);
            rect(EL.DRAIN, 0, 282, 400, 3);
            rect(EL.DRAIN, 186, 280, 28, 4);
            line(EL.GLASS, 195, 240, 201, 240, 1);
            line(B, 107, 242, 185, 285, 3);
            line(B, 293, 242, 215, 285, 3);
          } else if (name === 'harbor') {
            rect(B, 0, 260, GW, 40, 3);
            rect(M, 0, 256, GW, 4, 2);
            for (let x = 21; x < 397; x += 44) {
              rect(B, x - 3, 234, 7, 21, 2);
              rect(C, x - 1, 229, 3, 5, 4);
            }
            for (let h = 0; h < 3; h++) {
              let left = 31 + h * 126;
              rect(EL.FUSE, left, 212, 90, 1);
              for (let k = 0; k < 10; k++) dot(EL.FIREWORKS, left + 4 + 9 * k, 211);
              rect(B, left - 3, 213, 96, 4, 2);
              for (let a of [left + 5, left + 82]) rect(W, a, 217, 3, 39);
            }
            rect(EL.TORCH, 29, 211, 2, 2);
            rect(EL.TORCH, 198, 211, 1, 2);
            rect(EL.TORCH, 371, 211, 1, 2);
            line(EL.FUSE, 121, 212, 156, 212, 0);
            line(EL.FUSE, 247, 212, 282, 212, 0);
            spawnPlayer(182, 256, 0);
            spawnPlayer(218, 256, 1);
          }
        }
        // A procedural pixel-art sky behind the physical foreground.
        const skyCanvas = document.createElement('canvas');
        skyCanvas.width = GW;
        skyCanvas.height = GH;
        const skyTex = new THREE.CanvasTexture(skyCanvas);
        skyTex.magFilter = skyTex.minFilter = THREE.NearestFilter;
        skyTex.generateMipmaps = false;
        function paintSky(name) {
          const c = skyCanvas.getContext('2d');
          let q = 35033;
          const rand = () => (q = Math.imul(q, 16807) >>> 0) / 4294967296;
          function block(x, y, w, h, col) {
            c.fillStyle = col;
            c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
          }
          block(0, 0, GW, GH, '#0a0c15');
          if (!['islands', 'harbor', 'forge'].includes(name)) {
            skyTex.needsUpdate = true;
            return;
          }
          const warm = name === 'forge',
            harbor = name === 'harbor',
            moonX = harbor ? 307 : 215,
            moonY = harbor ? 46 : 64;
          const grad = c.createLinearGradient(0, 0, 0, GH);
          const colors = warm
            ? ['#120d21', '#311832', '#5f2637', '#c25139', '#fa8946']
            : harbor
              ? ['#080f28', '#191c42', '#343067', '#634880', '#f18a82']
              : ['#10112e', '#232359', '#503d92', '#b066a4', '#ffac85'];
          for (let k = 0; k < 5; k++) grad.addColorStop([0, 0.28, 0.51, 0.69, 0.85][k], colors[k]);
          block(0, 0, GW, GH, grad);
          function glow(x, y, r, col) {
            let g = c.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, col);
            g.addColorStop(1, '#9478ff00');
            block(x - r, y - r, r * 2, r * 2, g);
          }
          glow(147, 61, 122, '#6248ad55');
          glow(284, 102, 87, '#7157e461');
          for (let k = 0; k < 430; k++) {
            let x = rand() * GW,
              y = rand() * 184,
              alpha = rand();
            let col = ['#c6c3ff66', '#788bf075', '#ffe2faee', '#eebfff92'][k % 4];
            block(x, y, 1, 1, col);
            if (alpha > 0.951) {
              block(x - 1, y, 3, 1, '#f0dafa99');
              block(x, y - 2, 1, 5, '#faefffb6');
              block(x, y, 1, 1, '#ffffff');
              glow(x, y, 5, '#c1cfff92');
            }
          }
          glow(moonX, moonY, 72, '#ffb1cf76');
          glow(moonX, moonY, 41, '#ffd9baab');
          const radius = warm ? 28 : 22;
          for (let y = -radius; y <= radius; y++) {
            let w = Math.round(Math.sqrt(radius * radius - y * y));
            block(moonX - w, moonY + y, w * 2, 1, warm ? '#ffd494' : y > 9 ? '#ffe2c9' : y > 0 ? '#ffefd2' : '#fff6dc');
          }
          for (let j = 0; j < 22; j++) {
            let x = moonX + rand() * 36 - 18,
              y = moonY + rand() * 36 - 18;
            if (Math.hypot(x - moonX, y - moonY) < 16) block(x, y, rand() * 5 + 1, 2, '#f7bbaa32');
          }
          for (let k = 0; k < 22; k++) {
            let x = rand() * 470 - 30,
              y = 74 + rand() * 125;
            for (let h = 0; h < 9; h++)
              block(
                x + rand() * 53 - 24,
                y - rand() * 6,
                rand() * 44 + 2,
                1 + rand() * 1.5,
                warm ? '#ff91611f' : '#ffb9ee1c',
              );
          }
          for (let k = 0; k < 5; k++) block(194 + k * 9, 77 + k * 2, 29 + rand() * 19, 1.4, '#fdb5d651');
          for (let layer = 0; layer < 4; layer++) {
            const color = (
              warm ? ['#802e3b', '#5a2235', '#39192e', '#211529'] : ['#815090', '#613f82', '#392e67', '#211e49']
            )[layer];
            let r = 0;
            for (let x = 0; x < GW; x++) {
              r = 0.87 * r + rand() * 2.5 - 1.24;
              let top =
                184 +
                layer * 26 -
                Math.abs(x - 200) * 0.18 +
                Math.sin(x * 0.038 + layer * 4) * 19 +
                Math.sin(x * 0.097 + layer) * 7 +
                r;
              if (harbor) top = 185 + layer * 19 - (hash(x >> 4, layer) % 44);
              block(x, top, 1, GH, color);
              if (harbor && x % 4 < 2) {
                for (let y = top + 4; y < 257; y += 6)
                  if (rand() < 0.4) block(x, y, 1, 2, rand() < 0.5 ? '#fbd880' : '#eec4ff');
              } else if (layer > 1 && rand() < 0.24) {
                let h = Math.round(rand() * 11) + 3;
                for (let j = 0; j < h; j++) {
                  let w = Math.floor(j / 4);
                  block(x - w, top - h + j, 2 * w + 1, 1, color);
                }
              }
            }
          }
          skyTex.needsUpdate = true;
        }

        const MAX_VOXELS = GSIZE;

        const simPixels32 = new Uint32Array(simPixels.buffer);
        const IS_LITTLE_ENDIAN = (() => {
          const b = new ArrayBuffer(4);
          new Uint8Array(b)[0] = 0x11;
          return new Uint32Array(b)[0] === 0x11;
        })();

        const blockMergedFlag = new Uint8Array(FSIZE);

        const aura = new THREE.DataTexture(new Uint8Array(FSIZE * 4), FW, FH, THREE.RGBAFormat);
        aura.magFilter = aura.minFilter = THREE.LinearFilter;
        const lightData = aura.image.data,
          lightSum = new Float32Array(FSIZE * 3);
        const simPlaneMat = new THREE.ShaderMaterial({
          uniforms: {
            uSimTex: { value: simTex },
            uAirTex: { value: airTex },
            uBgMode: { value: 1 },
            uSky: { value: skyTex },
            uGlow: { value: aura },
            uTick: { value: 0 },
            uGrid: { value: 0 },
          },
          vertexShader: `varying vec2 vUv;
 void main(){ vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec2 vUv;
 uniform sampler2D uSimTex,uAirTex,uSky,uGlow;
 uniform int uBgMode;
 uniform float uTick,uGrid;
 vec3 bloom(vec2 q,vec2 v){return (texture2D(uGlow,q+v).rgb+texture2D(uGlow,q-v).rgb+texture2D(uGlow,q+vec2(-v.x,v.y)).rgb+texture2D(uGlow,q+vec2(v.x,-v.y)).rgb)*.25;}
 void main(){
   vec2 q=vec2(vUv.x,1.-vUv.y);
   vec4 cell=texture2D(uSimTex,q);
   vec3 bg=vec3(.018,.021,.038);
   vec2 p=q*vec2(400.,300.);
   if(uBgMode==1){
    bg=texture2D(uSky,vUv).rgb;
    vec2 d=vec2(.01,.013333);
    vec3 glow=texture2D(uGlow,q).rgb*.48+bloom(q,d*.68)*.29+bloom(q,d*1.43)*.16+bloom(q,d*2.5)*.09;
    bg+=glow*(1.-bg)*.83;
    bg+=vec3(.085,.045,.055)*smoothstep(.76,1.,bg.b)*(.5+.5*sin(uTick*.045+floor(p.x)*34.2+floor(p.y)*12.))*step(.70,bg.g);
   }else if(uBgMode==2){
    vec3 a=texture2D(uAirTex,q).rgb;float pressure=a.b*2.-1.;
    bg+=vec3(max(0.,pressure),length(a.rg-.5)*.45,max(0.,-pressure));
   }
   if(uGrid>0.){
    vec2 d=abs(fract(p/uGrid+.5)-.5)*uGrid;
    bg=mix(bg,vec3(.67,.75,.96),.25*(1.-smoothstep(0.,max(.28,fwidth(p.x)*.9),min(d.x,d.y))));
   }
   vec3 col=mix(bg,cell.rgb,cell.a);
   gl_FragColor=vec4(col,1.);
 }`,
        });
        const simPlaneMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(GW, GH), simPlaneMat);
        scene.add(simPlaneMesh);
        const group3D = new THREE.Group();
        group3D.visible = false;
        scene.add(group3D);
        const backBoard = new THREE.Mesh(
          new THREE.BoxBufferGeometry(GW + 4, GH + 4, 6),
          [0x353253, 0x343351, 0x625b8c, 0x302b4a, 0x525078, 0x171628].map(
            (color) => new THREE.MeshBasicMaterial({ color }),
          ),
        );
        backBoard.position.z = -3.08;
        group3D.add(backBoard);
        const frameLines = new THREE.LineSegments(
          new THREE.EdgesGeometry(backBoard.geometry),
          new THREE.LineBasicMaterial({ color: 0x9991d2, transparent: true, opacity: 0.52 }),
        );
        frameLines.position.copy(backBoard.position);
        group3D.add(frameLines);
        const rock = [0x62568b, 0x544775, 0x43375e, 0x362d53, 0x272441];
        const flora = [
          0xacf275, 0x7bda65, 0x3eac69, 0x297b62, 0x1e4d53, 0, 0, 0, 0x65deab, 0x3cb49b, 0x24868a, 0x216373, 0x1c415a, 0, 0,
          0, 0xffc2dc, 0xff92c0, 0xf267a4, 0xca488e, 0x93366e,
        ];
        const crystalColors = [0xbf89ff, 0x9976fd, 0x74e8ff, 0x4dacf6, 0xffc65b, 0xff9966];
        function shade(t, i, x, y, r, g, b) {
          const m = gridMeta[i],
            h = hash(x, y),
            v = (h & 15) - 8;
          let col = 0;
          if (t === EL.BASALT) {
            col = rock[m % 5];
            if (!gridType[i - GW]) col = 0x9081ad;
          } else if (t === EL.MOSS) col = flora[m] || flora[h % 4];
          else if (t === EL.CRYSTAL) col = crystalColors[m % 6];
          else if (t === EL.WOOD) col = m ? 0xde6022 : [0x884052, 0xa95852, 0x73364c, 0x9b4c43][hash(x, y >> 3) % 4];
          else if (t === EL.WATER && gridLife[i] === 0) {
            const wave =
              Math.sin(x * 0.068 + frameTick * 0.043 + Math.sin(y * 0.72 + x * 0.095) * 0.84) +
              0.48 * Math.cos(x * 0.3 - y * 0.16 + frameTick * 0.032);
            let fast = gridVy[i] > 1.1 || m === 231;
            if (fast) {
              let a = hash(x, (y - frameTick) >> 3) % 5;
              col = [0x41bfff, 0x6aedff, 0x319ffc, 0x86faff, 0x418afa][a];
              if ((h + frameTick) % 31 === 0) col = 0xe6ffff;
            } else if (!gridType[i - GW] || gridType[i - GW] === EL.STEAM) col = 0x9af9ff;
            else if (gridType[i - GW * 3] !== t || y < 3) col = wave > 0.57 ? 0x57deff : 0x22b9f5;
            else {
              const near = gridType[i - 8 * GW] !== t;
              col = near ? (wave > 0.6 ? 0x37bfff : 0x1485ed) : wave > 0.98 ? 0x2857c5 : wave < -0.75 ? 0x163599 : 0x1e48b7;
              if (near && wave > 1.18) col = 0x7ef4ff;
            }
          } else if (t === EL.MAGMA) {
            const lava =
              Math.sin(0.28 * x + 0.1 * y + 0.07 * frameTick) + Math.cos(0.22 * y - 0.037 * frameTick + 0.17 * x);
            col = lava > 1.48 ? 0xffce34 : lava > 0.5 ? 0xff8620 : lava < -0.7 ? 0xf33c12 : 0xff5c17;
          } else if (t === EL.FUSE && gridLife[i]) col = 0xffeb90;
          else if (t === EL.DRAIN) col = m ? 0x263766 : (x + y) % 3 ? 0x2d3958 : 0x647092;
          else if (t === EL.SPRING) col = 0x6be6ff;
          else if (t === EL.FIRE && m >= 100) col = [0xff5067, 0x65feee, 0xffb34c, 0xbc8aff, 0xff8cef, 0x9eed57][m % 6];
          else if (t === EL.STONE) col = [0x768198, 0x97a0b0, 0x7e889f, 0xa2aec0][hash(x >> 2, y >> 2) % 4];
          else if (t === EL.BLOCK || t === EL.GLASS || t === EL.METAL || t === EL.LASER || t === EL.THUNDER)
            return (r << 16) | (g << 8) | b;
          if (col) {
            r = col >> 16;
            g = (col >> 8) & 255;
            b = col & 255;
          }
          return (
            (Math.min(255, Math.max(0, r + v)) << 16) |
            (Math.min(255, Math.max(0, g + v)) << 8) |
            Math.min(255, Math.max(0, b + v))
          );
        }
        function depthAt(i) {
          const t = gridType[i];
          return t === EL.BASALT
            ? 10 + (gridMeta[i] % 5) * 1.1
            : t === EL.MOSS
              ? 14.5 - (gridMeta[i] % 8) * 0.6
              : t === EL.CRYSTAL
                ? 15
                : t === EL.WOOD
                  ? 12
                  : EL_ZHEIGHT[t];
        }
        function isWholeBlock(i) {
          for (let d = 0; d < 4; d++) {
            let o = i + d * GW;
            if (gridType[o] !== 1 || gridType[o + 1] !== 1 || gridType[o + 2] !== 1 || gridType[o + 3] !== 1) return false;
          }
          return true;
        }
        function updateTextures() {
          lightSum.fill(0);
          let voxCount = 0,
            dots = 0;
          const is3D = viewMode === '3d';
          if (is3D) blockMergedFlag.fill(0);
          for (let y = 0; y < GH; y++) {
            const row = y * GW,
              fy = (y >> 2) * FW;
            for (let x = 0; x < GW; x++) {
              const i = row + x,
                t = gridType[i];
              if (!t) {
                simPixels32[i] = 0;
                continue;
              }
              dots++;
              let r = EL_R[t],
                g = EL_G[t],
                b = EL_B[t];
              if (t === EL.FIRE && gridMeta[i] < 100) {
                g = Math.min(241, 54 + gridLife[i] * 5);
                b = gridLife[i] > 26 ? 78 : 15;
              } else if (t === EL.SOIL && gridMeta[i] > 50) {
                r = 104;
                g = 62;
                b = 27;
              } else if ((t === EL.METAL || t === EL.WATER || t === EL.SEAWATER) && gridLife[i] > 0) {
                r = 255;
                g = 250;
                b = 140;
              }
              const color = shade(t, i, x, y, r, g, b);
              r = color >> 16;
              g = (color >> 8) & 255;
              b = color & 255;
              if (IS_LITTLE_ENDIAN) simPixels32[i] = 0xff000000 | (b << 16) | (g << 8) | r;
              else {
                let p = i << 2;
                simPixels[p] = r;
                simPixels[p + 1] = g;
                simPixels[p + 2] = b;
                simPixels[p + 3] = 255;
              }
              const gl = EL_GLOW[t],
                fi = fy + (x >> 2);
              if (gl && bgMode === 1) {
                let l = fi * 3,
                  k = (gl < 60 ? 0.00012 : 0.00095) * gl;
                if (t === EL.CRYSTAL && gridMeta[i] === 4) k = 0.33;
                lightSum[l] += r * k;
                lightSum[l + 1] += g * k;
                lightSum[l + 2] += b * k;
              }
              if (!is3D) continue;
              let cx = x,
                cy = y,
                scale = gl >= 100 ? -1.01 : 1.01;
              if (t === EL.BLOCK) {
                if (blockMergedFlag[fi]) continue;
                if (!(x & 3) && !(y & 3) && isWholeBlock(i)) {
                  blockMergedFlag[fi] = 1;
                  cx += 1.5;
                  cy += 1.5;
                  scale = 4.01;
                }
              }
              const ti = voxCount * 4,
                ci = voxCount * 3;
              instTransform[ti] = gxToWorld(cx);
              instTransform[ti + 1] = gyToWorld(cy);
              instTransform[ti + 2] = depthAt(i);
              instTransform[ti + 3] = scale;
              instColor[ci] = r / 255;
              instColor[ci + 1] = g / 255;
              instColor[ci + 2] = b / 255;
              voxCount++;
            }
          }
          activeDotCount = dots;
          simTex.needsUpdate = true;
          for (let i = 0; i < FSIZE; i++) {
            let n = i * 4,
              j = i * 3;
            if (bgMode === 1) {
              const gain = 255 / Math.max(255, lightSum[j], lightSum[j + 1], lightSum[j + 2]);
              lightData[n] = lightSum[j] * gain;
              lightData[n + 1] = lightSum[j + 1] * gain;
              lightData[n + 2] = lightSum[j + 2] * gain;
              lightData[n + 3] = 255;
            } else if (bgMode === 2) {
              airPixels[n] = Math.max(0, Math.min(255, 128 + airVx[i] * 36));
              airPixels[n + 1] = Math.max(0, Math.min(255, 128 + airVy[i] * 36));
              airPixels[n + 2] = Math.max(0, Math.min(255, 128 + airP[i] * 54));
              airPixels[n + 3] = 255;
            }
          }
          if (bgMode === 1) aura.needsUpdate = true;
          if (bgMode === 2) airTex.needsUpdate = true;
          if (is3D) {
            instGeo.instanceCount = voxCount;
            if (voxCount) {
              attrTrans.updateRange.count = voxCount * 4;
              attrCol.updateRange.count = voxCount * 3;
              attrTrans.needsUpdate = attrCol.needsUpdate = true;
            }
          }
          simPlaneMat.uniforms.uTick.value = effects ? frameTick : 0;
        }
        const baseBox = new THREE.BoxBufferGeometry(1, 1, 1);
        const instGeo = new THREE.InstancedBufferGeometry();
        instGeo.index = baseBox.index;
        instGeo.attributes.position = baseBox.attributes.position;
        instGeo.attributes.normal = baseBox.attributes.normal;

        const instTransform = new Float32Array(MAX_VOXELS * 4); // x, y, zScale, xyScale
        const instColor = new Float32Array(MAX_VOXELS * 3); // r, g, b
        const attrTrans = new THREE.InstancedBufferAttribute(instTransform, 4);
        const attrCol = new THREE.InstancedBufferAttribute(instColor, 3);
        attrTrans.setUsage(THREE.DynamicDrawUsage);
        attrCol.setUsage(THREE.DynamicDrawUsage);
        instGeo.setAttribute('aTrans', attrTrans);
        instGeo.setAttribute('aColor', attrCol);
        instGeo.instanceCount = 0;

        const voxelMat = new THREE.ShaderMaterial({
          vertexShader: `
    attribute vec4 aTrans;
    attribute vec3 aColor;
    varying vec3 vColor;
    varying vec3 vNormal;
    varying vec3 vLocalPos;
    varying float vEmissive;
    void main() {
      vColor = aColor;
      vNormal = normal;
      vLocalPos = position;
      float xyScale = abs(aTrans.w);
      vEmissive = aTrans.w < 0.0 ? 1.0 : 0.0;
      vec3 scaled = vec3(position.x * xyScale, position.y * xyScale, (position.z + 0.5) * aTrans.z);
      vec3 worldPos = scaled + vec3(aTrans.x, aTrans.y, 0.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
    }
  `,
          fragmentShader: `
    varying vec3 vColor;
    varying vec3 vNormal;
    varying vec3 vLocalPos;
    varying float vEmissive;
    void main() {
      vec3 lightDir1 = normalize(vec3(0.42, 0.65, 0.86));
      vec3 lightDir2 = normalize(vec3(-0.55, -0.28, 0.52));
      float diff1 = max(dot(vNormal, lightDir1), 0.0);
      float diff2 = max(dot(vNormal, lightDir2), 0.0);
      // Subtle architectural voxel face edge bevel highlight/AO
      vec3 ap = abs(vLocalPos);
      float edgeDist = max(min(ap.x, ap.y), min(max(ap.x, ap.y), ap.z));
      float bevel = smoothstep(0.42, 0.5, edgeDist);
      float shade = mix(0.54 + diff1 * 0.53 + diff2 * 0.16 - bevel * 0.045, 1.06, vEmissive);
      gl_FragColor = vec4(clamp(vColor * shade, 0.0, 1.0), 1.0);
    }
  `,
        });

        const voxelMesh = new THREE.Mesh(instGeo, voxelMat);
        voxelMesh.frustumCulled = false;
        group3D.add(voxelMesh);

        // 3D Volumetric Entities Pool (Stickmen P1/P2/Fighters, Crates, Balls, Paddle Wheels in 3D Mode!)
        const entities3DGroup = new THREE.Group();
        group3D.add(entities3DGroup);

        const sharedCubeGeo = new THREE.BoxBufferGeometry(1, 1, 1);
        const sharedSphereGeo = new THREE.SphereBufferGeometry(1, 14, 10);

        function make3DStickmanMesh(isSquareHead) {
          const root = new THREE.Group();
          const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc, emissive: 0x334155 });
          const headMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x475569 });
          const head = new THREE.Mesh(isSquareHead ? sharedCubeGeo : sharedSphereGeo, headMat);
          head.scale.set(isSquareHead ? 4.2 : 2.4, isSquareHead ? 4.2 : 2.4, isSquareHead ? 4.2 : 2.4);
          head.position.set(0, 11.4, 0);
          const torso = new THREE.Mesh(sharedCubeGeo, bodyMat);
          torso.scale.set(1.8, 4.4, 2.2);
          torso.position.set(0, 7.2, 0);
          const legL = new THREE.Mesh(sharedCubeGeo, bodyMat);
          legL.scale.set(1.3, 5.2, 1.5);
          legL.position.set(-1.3, 2.6, 0);
          const legR = new THREE.Mesh(sharedCubeGeo, bodyMat);
          legR.scale.set(1.3, 5.2, 1.5);
          legR.position.set(1.3, 2.6, 0);
          const arms = new THREE.Mesh(sharedCubeGeo, bodyMat);
          arms.scale.set(5.2, 1.2, 1.5);
          arms.position.set(0, 8.0, 0);
          root.add(head, torso, legL, legR, arms);
          root.userData = { headMat, bodyMat, legL, legR };
          root.visible = false;
          entities3DGroup.add(root);
          return root;
        }

        const p1Mesh3D = make3DStickmanMesh(true);
        const p2Mesh3D = make3DStickmanMesh(false);
        const fighterPool3D = Array.from({ length: 24 }, () => {
          const m = make3DStickmanMesh(false);
          m.userData.bodyMat.color.setHex(0xfb7185);
          m.userData.bodyMat.emissive.setHex(0x4c0519);
          m.userData.headMat.color.setHex(0xf43f5e);
          return m;
        });
        const boxPool3D = Array.from({ length: 30 }, () => {
          const m = new THREE.Mesh(sharedCubeGeo, new THREE.MeshLambertMaterial({ color: 0xd97706, emissive: 0x451a03 }));
          m.scale.set(9, 9, 9);
          m.visible = false;
          entities3DGroup.add(m);
          return m;
        });
        const ballPool3D = Array.from({ length: 25 }, () => {
          const m = new THREE.Mesh(sharedSphereGeo, new THREE.MeshLambertMaterial({ color: 0xfacc15, emissive: 0x422006 }));
          m.scale.set(4.2, 4.2, 4.2);
          m.visible = false;
          entities3DGroup.add(m);
          return m;
        });
        const wheelPool3D = Array.from({ length: 18 }, () => {
          const g = new THREE.Group();
          const bladeMat = new THREE.MeshLambertMaterial({ color: 0xf7b566, emissive: 0x542212 });
          const b1 = new THREE.Mesh(sharedCubeGeo, bladeMat);
          b1.scale.set(25, 2.0, 8);
          const b2 = new THREE.Mesh(sharedCubeGeo, bladeMat);
          b2.scale.set(2.0, 25, 8);
          const hub = new THREE.Mesh(
            sharedSphereGeo,
            new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0x78350f }),
          );
          hub.scale.set(2.8, 2.8, 5);
          const rim = new THREE.Mesh(new THREE.TorusBufferGeometry(11.4, 1.1, 6, 32), bladeMat);
          rim.position.z = 3;
          g.add(b1, b2, hub, rim);
          g.visible = false;
          entities3DGroup.add(g);
          return g;
        });

        // --- Dynamic LineSegments Overlay for Stickmen (P1/P2/Fighters), Bubbles, Boxes, Balls, Wheels, Wind Lines & Brush Cursor ---
        const MAX_SEG_VERTS = 36000;
        const linePositions = new Float32Array(MAX_SEG_VERTS * 3);
        const lineColors = new Float32Array(MAX_SEG_VERTS * 3);
        const overlayGeo = new THREE.BufferGeometry();
        overlayGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3).setUsage(THREE.DynamicDrawUsage));
        overlayGeo.setAttribute('color', new THREE.BufferAttribute(lineColors, 3).setUsage(THREE.DynamicDrawUsage));
        const overlayLines = new THREE.LineSegments(
          overlayGeo,
          new THREE.LineBasicMaterial({ vertexColors: true, linewidth: 2 }),
        );
        overlayLines.frustumCulled = false;
        scene.add(overlayLines);

        // 3D Stickmen & Objects Meshes Pool (for crisp 3D depth when in 3D Voxel Mode)
        let segVertPtr = 0;
        function pushSeg(x1, y1, z1, x2, y2, z2, r, g, b) {
          if (segVertPtr + 2 >= MAX_SEG_VERTS) return;
          const p = segVertPtr * 3;
          linePositions[p] = x1;
          linePositions[p + 1] = y1;
          linePositions[p + 2] = z1;
          linePositions[p + 3] = x2;
          linePositions[p + 4] = y2;
          linePositions[p + 5] = z2;
          lineColors[p] = r;
          lineColors[p + 1] = g;
          lineColors[p + 2] = b;
          lineColors[p + 3] = r;
          lineColors[p + 4] = g;
          lineColors[p + 5] = b;
          segVertPtr += 2;
        }

        function gxToWorld(gx) {
          return gx - GW * 0.5 + 0.5;
        }
        function gyToWorld(gy) {
          return GH * 0.5 - gy - 0.5;
        }

        function pushCircleSegs(wx, wy, wz, rad, segs, r, g, b) {
          for (let s = 0; s < segs; s++) {
            const a1 = (s / segs) * Math.PI * 2;
            const a2 = ((s + 1) / segs) * Math.PI * 2;
            pushSeg(
              wx + Math.cos(a1) * rad,
              wy + Math.sin(a1) * rad,
              wz,
              wx + Math.cos(a2) * rad,
              wy + Math.sin(a2) * rad,
              wz,
              r,
              g,
              b,
            );
          }
        }

        function pushRectSegs(wx, wy, wz, hw, hh, r, g, b) {
          pushSeg(wx - hw, wy - hh, wz, wx + hw, wy - hh, wz, r, g, b);
          pushSeg(wx + hw, wy - hh, wz, wx + hw, wy + hh, wz, r, g, b);
          pushSeg(wx + hw, wy + hh, wz, wx - hw, wy + hh, wz, r, g, b);
          pushSeg(wx - hw, wy + hh, wz, wx - hw, wy - hh, wz, r, g, b);
        }

        // =========================================================================
        // 10. TEXTURE & 3D VOXEL BUFFER SYNCHRONIZATION
        // =========================================================================
        function syncVisualBuffers() {
          const is3D = viewMode === '3d';
          if (worldDirty) {
            updateTextures();
            worldDirty = false;
          }
          simPlaneMat.uniforms.uGrid.value = showGridOverlay ? (is3D ? 8 : zoom2D.scale > 1.55 ? 4 : 8) : 0;

          // Build Overlay Vector Lines (Bubbles, Players P1/P2, Fighters, Boxes, Balls, Wheels, Wind Lines, Brush)
          segVertPtr = 0;
          let zFront = is3D ? 14 : 2;

          // Optional Wind Vector Lines (bgMode === 3)
          if (bgMode === 3) {
            for (let fy = 1; fy < FH; fy += 2) {
              for (let fx = 1; fx < FW; fx += 2) {
                const fi = fy * FW + fx;
                const vx = airVx[fi],
                  vy = airVy[fi];
                if (vx * vx + vy * vy > 0.03) {
                  const wx = gxToWorld(fx * 4 + 2);
                  const wy = gyToWorld(fy * 4 + 2);
                  pushSeg(wx, wy, 1, wx + vx * 3.2, wy - vy * 3.2, 1, 0.25, 0.78, 0.95);
                }
              }
            }
          }

          for (let b = 0; b < bubbles.length; b++) {
            const bub = bubbles[b];
            const nodes = bub.nodes;
            const N = nodes.length;
            const segs = bub.closed ? N : N - 1;
            for (let k = 0; k < segs; k++) {
              const n1 = nodes[k];
              const n2 = nodes[(k + 1) % N];
              const x1 = gxToWorld(n1.x),
                y1 = gyToWorld(n1.y);
              const x2 = gxToWorld(n2.x),
                y2 = gyToWorld(n2.y);
              const pulse = 0.65 + 0.35 * Math.sin(frameTick * 0.15 + k * 0.7);
              pushSeg(x1, y1, zFront, x2, y2, zFront, 0.28 * pulse, 0.95 * pulse, 0.62 * pulse);
              if (is3D) {
                pushSeg(x1, y1, 1, x1, y1, 18, 0.18, 0.68, 0.48);
                pushSeg(x1, y1, 18, x2, y2, 18, 0.35, 1.0, 0.68);
              }
            }
          }

          for (let i = 0; i < players.length; i++) {
            const p = players[i];
            const wx = gxToWorld(p.x);
            const wy = gyToWorld(p.y); // Foot position
            let cr = 0.96,
              cg = 0.96,
              cb = 0.96;
            if (p.slot === 1) {
              cr = 0.98;
              cg = 0.92;
              cb = 0.78;
            }
            if (p.element > 0) {
              cr = EL_R[p.element] / 255;
              cg = EL_G[p.element] / 255;
              cb = EL_B[p.element] / 255;
            }

            const stride = Math.sin(p.walkPhase) * (Math.abs(p.vx) > 0.1 ? 2.6 : 0.7);

            pushSeg(wx - 1.6 - stride * 0.5, wy, zFront, wx, wy + 5.5, zFront, 0.95, 0.95, 0.95);
            pushSeg(wx + 1.6 + stride * 0.5, wy, zFront, wx, wy + 5.5, zFront, 0.95, 0.95, 0.95);
            pushSeg(wx, wy + 5.5, zFront, wx, wy + 9.2, zFront, 0.95, 0.95, 0.95);
            // Arms
            pushSeg(wx - 2.4, wy + 6.5, zFront, wx + 2.4 * p.facing, wy + 8.2, zFront, 0.95, 0.95, 0.95);

            if (p.slot === 0) {
              // P1: Iconic Square Head!
              pushRectSegs(wx, wy + 11.4, zFront, 2.1, 2.1, cr, cg, cb);
            } else {
              // P2: Iconic Circle Head!
              pushCircleSegs(wx, wy + 11.4, zFront, 2.2, 10, cr, cg, cb);
            }
          }

          // Render Fighters (Autonomous Kung-Fu Stickmen)
          for (let i = 0; i < fighters.length; i++) {
            const f = fighters[i];
            const wx = gxToWorld(f.x);
            const wy = gyToWorld(f.y);
            const stride = Math.sin(f.walkPhase) * 2.4;
            const kickY = f.kickTimer > 0 ? 4.5 : 0;
            pushSeg(wx - 1.6, wy, zFront, wx, wy + 5.2, zFront, 1.0, 0.45, 0.48);
            pushSeg(
              wx + f.facing * (2.0 + (f.kickTimer > 0 ? 3.5 : stride * 0.4)),
              wy + kickY,
              zFront,
              wx,
              wy + 5.2,
              zFront,
              1.0,
              0.45,
              0.48,
            );
            pushSeg(wx, wy + 5.2, zFront, wx, wy + 8.8, zFront, 1.0, 0.45, 0.48);
            pushCircleSegs(wx, wy + 10.9, zFront, 2.0, 8, 1.0, 0.35, 0.38);
          }

          // Render Boxes, Balls & Wheels
          for (let i = 0; i < boxes.length; i++) {
            const bx = boxes[i];
            const wx = gxToWorld(bx.x),
              wy = gyToWorld(bx.y);
            pushRectSegs(wx, wy, zFront, 4.5, 4.5, 0.88, 0.56, 0.16);
            pushSeg(wx - 4.5, wy - 4.5, zFront, wx + 4.5, wy + 4.5, zFront, 0.68, 0.42, 0.12);
          }

          for (let i = 0; i < balls.length; i++) {
            const bl = balls[i];
            const wx = gxToWorld(bl.x),
              wy = gyToWorld(bl.y);
            const cr = bl.element ? EL_R[bl.element] / 255 : 0.92;
            const cg = bl.element ? EL_G[bl.element] / 255 : 0.48;
            const cb = bl.element ? EL_B[bl.element] / 255 : 0.18;
            pushCircleSegs(wx, wy, zFront, 4.2, 12, cr, cg, cb);
            pushCircleSegs(wx, wy, zFront, 3.1, 10, cr * 0.85, cg * 0.85, cb * 0.85);
          }

          for (let i = 0; i < wheels.length; i++) {
            const w = wheels[i];
            const wx = gxToWorld(w.x),
              wy = gyToWorld(w.y);
            for (let arm = 0; arm < 4; arm++) {
              const a = w.angle + arm * Math.PI * 0.5;
              pushSeg(wx, wy, zFront, wx + Math.cos(a) * 12.5, wy - Math.sin(a) * 12.5, zFront, 0.85, 0.9, 0.96);
            }
            pushCircleSegs(wx, wy, zFront, 2.4, 8, 0.98, 0.8, 0.25);
          }

          // Update 3D Volumetric Entities Pool when in 3D Mode
          if (is3D) {
            const p0 = players.find((p) => p.slot === 0);
            const p1 = players.find((p) => p.slot === 1);
            p1Mesh3D.visible = !!p0;
            if (p0) {
              p1Mesh3D.position.set(gxToWorld(p0.x), gyToWorld(p0.y), 9.5);
              const cHex =
                p0.element > 0 ? (EL_R[p0.element] << 16) | (EL_G[p0.element] << 8) | EL_B[p0.element] : 0xffffff;
              p1Mesh3D.userData.headMat.color.setHex(cHex);
              const sw = Math.sin(p0.walkPhase) * (Math.abs(p0.vx) > 0.1 ? 0.5 : 0.08);
              p1Mesh3D.userData.legL.rotation.z = sw;
              p1Mesh3D.userData.legR.rotation.z = -sw;
            }
            p2Mesh3D.visible = !!p1;
            if (p1) {
              p2Mesh3D.position.set(gxToWorld(p1.x), gyToWorld(p1.y), 9.5);
              const cHex =
                p1.element > 0 ? (EL_R[p1.element] << 16) | (EL_G[p1.element] << 8) | EL_B[p1.element] : 0xfef3c7;
              p2Mesh3D.userData.headMat.color.setHex(cHex);
              const sw = Math.sin(p1.walkPhase) * (Math.abs(p1.vx) > 0.1 ? 0.5 : 0.08);
              p2Mesh3D.userData.legL.rotation.z = sw;
              p2Mesh3D.userData.legR.rotation.z = -sw;
            }
            for (let k = 0; k < fighterPool3D.length; k++) {
              const fm = fighterPool3D[k];
              const f = fighters[k];
              fm.visible = !!f;
              if (f) {
                fm.position.set(gxToWorld(f.x), gyToWorld(f.y), 9.5);
                const sw = Math.sin(f.walkPhase) * 0.55;
                fm.userData.legL.rotation.z = sw;
                fm.userData.legR.rotation.z = f.kickTimer > 0 ? f.facing * 1.1 : -sw;
              }
            }
            for (let k = 0; k < boxPool3D.length; k++) {
              const bm = boxPool3D[k],
                bx = boxes[k];
              bm.visible = !!bx;
              if (bx) bm.position.set(gxToWorld(bx.x), gyToWorld(bx.y), 6.5);
            }
            for (let k = 0; k < ballPool3D.length; k++) {
              const bm = ballPool3D[k],
                bl = balls[k];
              bm.visible = !!bl;
              if (bl) {
                bm.position.set(gxToWorld(bl.x), gyToWorld(bl.y), 6.5);
                const cHex = bl.element ? (EL_R[bl.element] << 16) | (EL_G[bl.element] << 8) | EL_B[bl.element] : 0xfacc15;
                bm.material.color.setHex(cHex);
              }
            }
            for (let k = 0; k < wheelPool3D.length; k++) {
              const wm = wheelPool3D[k],
                w = wheels[k];
              wm.visible = !!w;
              if (w) {
                wm.position.set(gxToWorld(w.x), gyToWorld(w.y), 7.5);
                wm.rotation.z = -w.angle;
              }
            }
          }

          if (!is3D) {
            pushRectSegs(0, 0, zFront, GW * 0.5, GH * 0.5, 0.36, 0.4, 0.48);
          }

          // Live Preview for Straight-Line, Rectangle, Hollow Ring, or Drag-Sized Bubble Dome!
          drawWaves(zFront + 2);
          if (is3D) zFront = pointer.depth - 0.45;
          if (pointer.linePreviewActive) {
            pushSeg(
              gxToWorld(pointer.startGx),
              gyToWorld(pointer.startGy),
              zFront + 1.5,
              gxToWorld(pointer.gx),
              gyToWorld(pointer.gy),
              zFront + 1.5,
              1.0,
              0.92,
              0.35,
            );
          }
          if (pointer.shapePreviewMode === 'rect') {
            const cxw = (gxToWorld(pointer.startGx) + gxToWorld(pointer.gx)) * 0.5;
            const cyw = (gyToWorld(pointer.startGy) + gyToWorld(pointer.gy)) * 0.5;
            const hw = Math.abs(pointer.gx - pointer.startGx) * 0.5 + 0.5;
            const hh = Math.abs(pointer.gy - pointer.startGy) * 0.5 + 0.5;
            pushRectSegs(cxw, cyw, zFront + 1.5, hw, hh, 1.0, 0.92, 0.35);
          } else if (pointer.shapePreviewMode === 'ring') {
            const rad = Math.max(4, Math.hypot(pointer.gx - pointer.startGx, pointer.gy - pointer.startGy));
            pushCircleSegs(gxToWorld(pointer.startGx), gyToWorld(pointer.startGy), zFront + 1.5, rad, 36, 1.0, 0.92, 0.35);
          }
          if (pointer.bubblePreviewActive) {
            const rx = Math.max(14, Math.abs(pointer.gx - pointer.startGx));
            const ry = Math.max(14, Math.abs(pointer.gy - pointer.startGy));
            const segs = 32;
            const cxw = gxToWorld(pointer.startGx);
            const cyw = gyToWorld(pointer.startGy);
            for (let k = 0; k < segs; k++) {
              const a1 = (k / segs) * Math.PI * 2;
              const a2 = ((k + 1) / segs) * Math.PI * 2;
              pushSeg(
                cxw + Math.cos(a1) * rx,
                cyw + Math.sin(a1) * ry,
                zFront + 1.5,
                cxw + Math.cos(a2) * rx,
                cyw + Math.sin(a2) * ry,
                zFront + 1.5,
                0.25,
                0.98,
                0.72,
              );
            }
          }

          // Render Brush Cursor Reticle on Grid
          if (pointer.inside && !pointer.nav && left3DAction === 'draw') {
            const wx = gxToWorld(pointer.gx);
            const wy = gyToWorld(pointer.gy);
            if ((pointer.downButton >= 0 ? pointer.activeTool : selectedLeft) === EL.BLOCK) {
              if (brushRadius <= 1) {
                const bx = (pointer.gx >> 2) << 2;
                const by = (pointer.gy >> 2) << 2;
                pushRectSegs(gxToWorld(bx + 1.5), gyToWorld(by + 1.5), zFront + 1, 2.0, 2.0, 0.9, 0.95, 1.0);
              } else if (brushRadius <= 3) {
                const bx = ((pointer.gx - 2) >> 2) << 2;
                const by = ((pointer.gy - 2) >> 2) << 2;
                pushRectSegs(gxToWorld(bx + 3.5), gyToWorld(by + 3.5), zFront + 1, 4.0, 4.0, 0.9, 0.95, 1.0);
              } else {
                pushCircleSegs(wx, wy, zFront + 1, brushRadius, 24, 0.9, 0.95, 1.0);
              }
            } else {
              pushCircleSegs(wx, wy, zFront + 1, Math.max(1.5, brushRadius), 20, 0.85, 1.0, 0.45);
            }
          }

          if (mirror && pointer.inside && left3DAction === 'draw' && canMirror(selectedLeft))
            pushCircleSegs(-gxToWorld(pointer.gx), gyToWorld(pointer.gy), zFront + 1, brushRadius, 24, 0.8, 0.62, 1);
          overlayGeo.setDrawRange(0, segVertPtr);
          if (!segVertPtr) return;
          overlayGeo.attributes.position.updateRange.count = overlayGeo.attributes.color.updateRange.count = segVertPtr * 3;
          overlayGeo.attributes.position.needsUpdate = true;
          overlayGeo.attributes.color.needsUpdate = true;
        }

        const raycaster = new THREE.Raycaster();
        const simMathPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        const hitVec = new THREE.Vector3();

        const pointer = {
          inside: false,
          downButton: -1, // 0 = Left, 1 = Middle, 2 = Right
          gx: 200,
          gy: 150,
          prevGx: 200,
          prevGy: 150,
          startGx: 200,
          startGy: 150,
          linePreviewActive: false,
          shapePreviewMode: '',
          bubblePreviewActive: false,
          activeTool: 0,
          activeSecondary: false,
          clientX: 0,
          clientY: 0,
          dragTarget: null,
        };
        function strokePart(x0, y0, x1, y1, toolId, isFirstClick, isRightButton) {
          const dx = x1 - x0;
          const dy = y1 - y0;
          const dragAngle = dx === 0 && dy === 0 ? Math.PI * 0.5 : Math.atan2(dy, dx);

          // Single-click discrete objects
          if (toolId === TOOL.PLAYER) {
            if (isFirstClick) spawnPlayer(x1, y1);
            return;
          }
          if (toolId === TOOL.FIGHTER) {
            if (isFirstClick) spawnFighter(x1, y1);
            return;
          }
          if (toolId === TOOL.BUBBLE) {
            if (isFirstClick) createBubbleLoop(x1, y1, 24, 24, 34, false);
            return;
          }
          if (toolId === TOOL.BOX) {
            if (isFirstClick && boxes.length < 30) boxes.push({ x: x1, y: y1, vx: 0, vy: 0, hp: 100 });
            return;
          }
          if (toolId === TOOL.BALL) {
            if (isFirstClick && balls.length < 25) balls.push({ x: x1, y: y1, vx: 0, vy: 0, element: 0 });
            return;
          }
          if (toolId === TOOL.WHEEL) {
            if (isFirstClick && wheels.length < 18) wheels.push({ x: x1, y: y1, angle: 0, omega: 0 });
            return;
          }
          if (toolId === EL.THUNDER) {
            if (isFirstClick || random() < 0.25) castThunderBolt(x1, y1);
            return;
          }
          if (toolId === EL.LASER) {
            castLaserBeam(x0, y0, dragAngle, Math.max(145, Math.ceil(Math.hypot(dx, dy))));
            return;
          }
          if (toolId === TOOL.AIR) {
            const sign = isRightButton ? -1 : 1;
            for (let oy = -12; oy <= 12; oy += 4) {
              for (let ox = -12; ox <= 12; ox += 4) {
                if (isAirWallOccluded(x1, y1, x1 + ox, y1 + oy)) continue;
                const d = Math.sqrt(ox * ox + oy * oy) + 1;
                addAirImpulse(x1 + ox, y1 + oy, (ox / d) * 2.2 * sign, (oy / d) * 2.2 * sign, 3.2 * sign);
              }
            }
            return;
          }
          if (toolId === TOOL.DRAG) {
            if (isFirstClick) {
              // Find nearest object or bubble node
              let best = null,
                bestD = 320;
              for (const p of players) {
                const d = (p.x - x1) ** 2 + (p.y - 6 - y1) ** 2;
                if (d < bestD) {
                  bestD = d;
                  best = p;
                }
              }
              for (let i = 0; i < fighters.length; i++) {
                const d2 = (fighters[i].x - x1) ** 2 + (fighters[i].y - y1) ** 2;
                if (d2 < bestD) {
                  bestD = d2;
                  best = fighters[i];
                }
              }
              for (let i = 0; i < balls.length; i++) {
                const d2 = (balls[i].x - x1) ** 2 + (balls[i].y - y1) ** 2;
                if (d2 < bestD) {
                  bestD = d2;
                  best = balls[i];
                }
              }
              for (let i = 0; i < boxes.length; i++) {
                const d2 = (boxes[i].x - x1) ** 2 + (boxes[i].y - y1) ** 2;
                if (d2 < bestD) {
                  bestD = d2;
                  best = boxes[i];
                }
              }
              for (let b = 0; b < bubbles.length; b++) {
                for (let k = 0; k < bubbles[b].nodes.length; k++) {
                  const n = bubbles[b].nodes[k];
                  if (n.pinned) continue;
                  const d2 = (n.x - x1) ** 2 + (n.y - y1) ** 2;
                  if (d2 < bestD) {
                    bestD = d2;
                    best = n;
                  }
                }
              }
              pointer.dragTarget = best;
            }
            if (pointer.dragTarget) {
              pointer.dragTarget.vx = (x1 - pointer.dragTarget.x) * 0.45;
              pointer.dragTarget.vy = (y1 - pointer.dragTarget.y) * 0.45;
              pointer.dragTarget.x = x1;
              pointer.dragTarget.y = y1;
            } else {
              // Drag loose particles with wind!
              addAirImpulse(x1, y1, dx * 0.65, dy * 0.65, 0);
            }
            return;
          }

          // Interpolate line from (x0, y0) to (x1, y1) for continuous gap-free strokes
          const dist = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, brushRadius >> 2)));
          const fanMeta = ((((dragAngle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * 255) | 0;

          for (let s = dx || dy ? 0 : 1; s <= dist; s++) {
            const cx = Math.round(x0 + (dx * s) / dist);
            const cy = Math.round(y0 + (dy * s) / dist);

            if (cx < -brushRadius || cy < -brushRadius || cx >= GW + brushRadius || cy >= GH + brushRadius) continue;
            if (toolId === EL.BLOCK) {
              if (brushRadius <= 1) {
                const bx0 = (cx >> 2) << 2;
                const by0 = (cy >> 2) << 2;
                fillBlockRect(bx0, by0, bx0 + 3, by0 + 3, EL.BLOCK);
              } else if (brushRadius <= 3) {
                const bx0 = ((cx - 2) >> 2) << 2;
                const by0 = ((cy - 2) >> 2) << 2;
                fillBlockRect(bx0, by0, bx0 + 7, by0 + 7, EL.BLOCK);
              } else {
                const minBx = Math.max(0, ((cx - brushRadius) >> 2) << 2);
                const maxBx = Math.min(GW - 4, ((cx + brushRadius) >> 2) << 2);
                const minBy = Math.max(0, ((cy - brushRadius) >> 2) << 2);
                const maxBy = Math.min(GH - 4, ((cy + brushRadius) >> 2) << 2);
                const r2 = brushRadius * brushRadius;
                for (let by = minBy; by <= maxBy; by += 4) {
                  for (let bx = minBx; bx <= maxBx; bx += 4) {
                    const dxB = bx + 2 - cx;
                    const dyB = by + 2 - cy;
                    if (dxB * dxB + dyB * dyB <= r2) {
                      fillBlockRect(bx, by, bx + 3, by + 3, EL.BLOCK);
                    }
                  }
                }
              }
              continue;
            }

            if (toolId === TOOL.CLEAR) {
              const cr = brushRadius === 1 ? 0 : brushRadius;
              for (let oy = -cr; oy <= cr; oy++) {
                for (let ox = -cr; ox <= cr; ox++) {
                  if (ox * ox + oy * oy <= cr * cr) {
                    const gx = cx + ox,
                      gy = cy + oy;
                    if (!inBounds(gx, gy)) continue;
                    const gi = gy * GW + gx;
                    if (gridType[gi] === EL.BLOCK) {
                      // Cleanly erase entire 4x4 BLOCK cell without leaving ragged 1px crumbs!
                      const bx0 = (gx >> 2) << 2;
                      const by0 = (gy >> 2) << 2;
                      for (let ky = 0; ky < 4; ky++) {
                        for (let kx = 0; kx < 4; kx++) {
                          if (inBounds(bx0 + kx, by0 + ky)) clearCell((by0 + ky) * GW + (bx0 + kx));
                        }
                      }
                    } else {
                      clearCell(gi);
                    }
                  }
                }
              }
              // Erase nearby special objects too
              for (let i = players.length - 1; i >= 0; i--) {
                if (Math.hypot(players[i].x - cx, players[i].y - 5 - cy) <= cr + 4) players.splice(i, 1);
              }
              for (let i = fighters.length - 1; i >= 0; i--) {
                if (Math.hypot(fighters[i].x - cx, fighters[i].y - cy) <= cr + 4) fighters.splice(i, 1);
              }
              for (let i = boxes.length - 1; i >= 0; i--) {
                if (Math.hypot(boxes[i].x - cx, boxes[i].y - cy) <= cr + 5) boxes.splice(i, 1);
              }
              for (let i = balls.length - 1; i >= 0; i--) {
                if (Math.hypot(balls[i].x - cx, balls[i].y - cy) <= cr + 5) balls.splice(i, 1);
              }
              for (let i = wheels.length - 1; i >= 0; i--) {
                if (Math.hypot(wheels[i].x - cx, wheels[i].y - cy) <= cr + 7) wheels.splice(i, 1);
              }
              for (let i = bubbles.length - 1; i >= 0; i--) {
                if (bubbles[i].nodes.some((n) => Math.hypot(n.x - cx, n.y - cy) <= cr + 2)) bubbles.splice(i, 1);
              }
              continue;
            }

            // Standard Circular Element Brush
            const r = brushRadius === 1 ? 0 : brushRadius;
            const r2 = r * r;
            const isSparse = !EL_IS_SOLID[toolId] && toolId !== EL.MAGMA && !isPaused && r > 1 && r < 20;
            for (let oy = -r; oy <= r; oy++) {
              const gy = cy + oy;
              if (gy < 0 || gy >= GH) continue;
              for (let ox = -r; ox <= r; ox++) {
                if (ox * ox + oy * oy > r2) continue;
                const gx = cx + ox;
                if (gx < 0 || gx >= GW) continue;
                if (isSparse && random() < 0.35) continue;
                const gi = gy * GW + gx;
                if (gridType[gi] === EL.EMPTY || (lab>=0&&gridType[gi]===EL.WATER&&toolId===experiments[lab][3]) ||
                    (EL_IS_SOLID[toolId] && gridType[gi] !== EL.BLOCK)) {
                  const life = toolId === EL.STEAM ? 65 : toolId === EL.FIRE ? 24 + ((random() * 20) | 0) : 0;
                  const meta = toolId === EL.FAN ? fanMeta : 0;
                  setCell(gx, gy, toolId, meta, life, 0, 0);
                }
              }
            }
          }
        }
        function endPointer() {
          if (pointer.linePreviewActive) {
            applyToolStroke(
              pointer.startGx,
              pointer.startGy,
              pointer.gx,
              pointer.gy,
              pointer.activeTool,
              true,
              pointer.activeSecondary,
            );
            pointer.linePreviewActive = false;
          }
          if (pointer.shapePreviewMode === 'rect') {
            const xA = Math.min(pointer.startGx, pointer.gx),
              xB = Math.max(pointer.startGx, pointer.gx);
            const yA = Math.min(pointer.startGy, pointer.gy),
              yB = Math.max(pointer.startGy, pointer.gy);
            applyToolStroke(xA, yA, xB, yA, pointer.activeTool, true, pointer.activeSecondary);
            applyToolStroke(xB, yA, xB, yB, pointer.activeTool, false, pointer.activeSecondary);
            applyToolStroke(xB, yB, xA, yB, pointer.activeTool, false, pointer.activeSecondary);
            applyToolStroke(xA, yB, xA, yA, pointer.activeTool, false, pointer.activeSecondary);
            pointer.shapePreviewMode = '';
          } else if (pointer.shapePreviewMode === 'ring') {
            const rad = Math.max(4, Math.hypot(pointer.gx - pointer.startGx, pointer.gy - pointer.startGy));
            const steps = Math.max(24, Math.ceil(rad * 3.5));
            let px = Math.round(pointer.startGx + rad),
              py = pointer.startGy;
            for (let k = 1; k <= steps; k++) {
              const ang = (k / steps) * Math.PI * 2;
              const nx = Math.round(pointer.startGx + Math.cos(ang) * rad);
              const ny = Math.round(pointer.startGy + Math.sin(ang) * rad);
              applyToolStroke(px, py, nx, ny, pointer.activeTool, k === 1, pointer.activeSecondary);
              px = nx;
              py = ny;
            }
            pointer.shapePreviewMode = '';
          }
          if (pointer.bubblePreviewActive) {
            const rx = Math.min(115, Math.max(20, Math.abs(pointer.gx - pointer.startGx) || 24));
            const ry = Math.min(115, Math.max(20, Math.abs(pointer.gy - pointer.startGy) || 24));
            const anchoredArch = pointer.gy >= GH - 16 && ry >= 32;
            const count = Math.max(32, Math.min(92, Math.round(((rx + ry) * Math.PI) / 4.2)));
            createBubbleLoop(
              pointer.startGx,
              anchoredArch ? Math.min(pointer.startGy, GH - 45) : pointer.startGy,
              rx,
              ry,
              count,
              anchoredArch,
            );
            pointer.bubblePreviewActive = false;
          }
          pointer.downButton = -1;
          pointer.dragTarget = null;
        }

        // World snapshots, versioned file import and local storage.
        // Measure reactions in the simulation, not brush strokes or preset contents.
        const experiments=[
          ['盐水工坊','在水面上方撒盐',EL.WATER,EL.SALT,100],
          ['冷却熔池','在水面上方浇熔岩',EL.WATER,EL.MAGMA,80],
          ['晶簇花园','在蓝色盐水中刷晶种',EL.SEAWATER,EL.CRYSTAL,24]
        ];
        let lab=-1,hits=0,free=null,record={},version=0,packedAt=-1,manual=null;
        const shelfKey='black-shores.dust.1';
        function showLab(){
          const [name,tip,,,goal]=experiments[lab],done=hits>=goal;
          $('reaction').textContent=done?'实验完成 · '+name:tip+'　'+hits+'/'+goal;
          $('repeat').textContent=done?'下一项':'重做';
        }
        function produce(id){
          if(lab!==id || hits>=experiments[id][4])return;
          if(++hits===experiments[id][4]){
            record.medals[id]=true;showToast('已记录 · '+experiments[id][0]);
          }
          if(hits%4===0||hits===experiments[id][4])showLab();
        }
        function startExperiment(id){
          if(!free)free={world:snap(),drawing:selectedLeft,view:viewMode,paused:isPaused,zoom:brushRadius,
            speed:simSpeedMode,undo:undoStack.splice(0),redo:redoStack.splice(0)};
          lab=id;hits=0;undoStack.length=redoStack.length=0;
          const [name,,fluid,tool]=experiments[id];
          cancelDrawing();loadPreset('empty');$('sceneName').textContent=name;
          for(const x of [64,329])fillBlockRect(x,99,x+6,249,EL.BASALT);
          fillBlockRect(64,242,335,249,EL.BASALT);
          fillBlockRect(71,152,328,241,fluid);
          for(let i=0;i<6;i++)fillBlockRect(87+i*41,250,100+i*41,255,EL.GLASS);
          borderMode=0;choose(tool);radius(9);shape('free');speed(1);pause(false);setViewMode('2d');resetCamera(true);
          syncHistory();dirty();$('objective').hidden=false;showLab();
        }
        function returnWorld(){
          if(!free)return;
          const prev=free;lab=-1;free=null;
          undoStack.length=redoStack.length=0;undoStack.push(...prev.undo);redoStack.push(...prev.redo);
          restore(prev.world);choose(prev.drawing);radius(prev.zoom);speed(prev.speed);
          setViewMode(prev.view);resetCamera(true);pause(prev.paused);$('objective').hidden=true;
        }
        $('returnFree').onclick=returnWorld;
        $('repeat').onclick=()=>startExperiment(hits>=experiments[lab][4]?(lab+1)%3:lab);
        $('experiment').onclick=()=>{
          const rows=experiments.map(([title,tip],i)=>{
            const b=document.createElement('button');
            b.textContent=(record.medals[i]?'✓ ':'0'+(i+1)+'　')+title+'　·　'+tip;
            b.onclick=()=>{$('lessons').close();startExperiment(i)};return b;
          });
          $('recipes').replaceChildren(...rows);$('lessons').showModal();
        };
        $('closeLessons').onclick=()=>$('lessons').close();
        let pending=Promise.resolve(),lastPack=-10000;
        function writeLab(force){
          if(!force && performance.now()-lastPack<11000)return pending;
          lastPack=performance.now();
          const key=version,data=packedAt===key?null:free?structuredClone(free.world):snap();
          pending=pending.catch(()=>{}).then(async()=>{
            if(data&&packedAt!==key){record.slot=await encode(data);packedAt=key}
            record.manual=manual;
            record.view=free?.view||viewMode;record.paused=free?.paused??isPaused;
            record.tool=free?.drawing??selectedLeft;
            record.sound=soundEnabled;
            TideGame.setItem(shelfKey,JSON.stringify(record));
          });
          return pending;
        }
        let loop=0;
        const storeKey = 'dust-lab-world-v3',
          legacyKey = 'powder_game_3d_user_save_v1';
        const groups = { players, fighters, bubbles, boxes, balls, wheels };
        function fields() {
          return { gridType, gridMeta, gridLife, gridVx, gridVy, airVx, airVy, airP, airBlock };
        }
        function snap() {
          const data = { version: 3, preset, borderMode, frameTick, seed, objects: structuredClone(groups), fields: {} };
          for (const [key, a] of Object.entries(fields())) data.fields[key] = a.slice();
          return data;
        }
        function syncHistory() {
          $('btnUndo').disabled = !undoStack.length;
          $('btnRedo').disabled = !redoStack.length;
        }
        function pushUndoSnapshot() {
          if (undoStack.length >= MAX_UNDO) undoStack.shift();
          undoStack.push(snap());
          redoStack.length = 0;
          syncHistory();
          dirty();
        }
        function dirty() {
          if(!free)version++;
          worldDirty = needsDraw = true;
        }
        function restore(data) {
          cancelDrawing();
          resetWorld();
          for (const [name, a] of Object.entries(fields())) a.set(data.fields[name]);
          for (const [key, list] of Object.entries(groups)) list.push(...data.objects[key]);
          preset = data.preset;
          frameTick = data.frameTick;
          seed = data.seed;
          borderMode = data.borderMode;
          paintSky(preset);
          $('sceneName').textContent = scenes[preset];
          syncHistory();
          dirty();
        }
        function historyStep(redo = false) {
          const a = redo ? redoStack : undoStack,
            b = redo ? undoStack : redoStack;
          if (!a.length) return;
          b.push(snap());
          restore(a.pop());
          showToast(redo ? '已重做' : '已撤销');
        }
        function sceneChange(name, keep = true) {
          if(lab>=0)return showToast('实验中可以重做或返回原沙盘');
          cancelDrawing();
          if (keep) pushUndoSnapshot();
          loadPreset(name);
          $('sceneName').textContent = scenes[name];
          syncHistory();
          resetCamera(true);
          dirty();
        }
        function base64(bytes) {
          let str = '';
          for (let k = 0; k < bytes.length; k += 24576) str += String.fromCharCode(...bytes.subarray(k, k + 24576));
          return btoa(str);
        }
        async function encode(data) {
          for (const [key, a] of Object.entries(data.fields)) data.fields[key] = base64(new Uint8Array(a.buffer));
          const json = JSON.stringify(data);
          if (!window.CompressionStream) return json;
          const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
          return JSON.stringify({
            format: 'dust3d',
            gzip: base64(new Uint8Array(await new Response(stream).arrayBuffer())),
          });
        }
        function invalid() {
          throw Error('Invalid scene');
        }
        async function decode(raw) {
          let data = JSON.parse(raw);
          if (data?.format === 'dust3d') {
            const compressed = Uint8Array.from(atob(data.gzip), (c) => c.charCodeAt(0));
            const buffer = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
            const reader = buffer.getReader();
            let len = 0;
            const chunks = [];
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              len += value.length;
              if (len > 6000000) {
                reader.cancel();
                invalid();
              }
              chunks.push(value);
            }
            data = JSON.parse(await new Blob(chunks).text());
          }
          if (Array.isArray(data.rle)) {
            const legacy = data;
            data = snap();
            data.preset = 'empty';
            data.frameTick = 0;
            data.seed = 517325;
            for (const a of Object.values(data.fields)) a.fill(0);
            let n = 0;
            for (let k = 0; k < legacy.rle.length; k += 3) {
              const [t, m, count] = legacy.rle.slice(k, k + 3);
              if (!Number.isInteger(count) || count < 1 || n + count > GSIZE || !Number.isInteger(t) || t < 0 || t > 33)
                invalid();
              data.fields.gridType.fill(t, n, n + count);
              data.fields.gridMeta.fill(m, n, n + count);
              data.fields.gridLife.fill(t === 4 || t === 29 ? 32 : t === 17 || t === 18 ? 5 : 0, n, n + count);
              n += count;
            }
            if (n !== GSIZE) invalid();
            for (const key in groups) data.objects[key] = legacy[key] || [];
          } else {
            if (
              data.version !== 3 ||
              !Object.hasOwn(scenes, data.preset) ||
              !Number.isSafeInteger(data.frameTick) ||
              data.frameTick < 0 ||
              !Number.isSafeInteger(data.seed) ||
              ![0, 1, 2].includes(data.borderMode)
            )
              invalid();
            for (const [k, a] of Object.entries(fields())) {
              const bin = atob(data.fields[k]);
              if (bin.length !== a.byteLength) invalid();
              const view = new a.constructor(a.length),
                bytes = new Uint8Array(view.buffer);
              for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
              if (view instanceof Float32Array && view.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e5)) invalid();
              data.fields[k] = view;
            }
          }
          const { gridType: types, gridMeta: meta } = data.fields;
          for (let j = 0; j < GSIZE; j++)
            if (types[j] > 41 || ((types[j] === EL.CLONE || types[j] === EL.VIRUS) && meta[j] > 41)) invalid();
          const limits = { players: 2, fighters: 24, bubbles: 64, boxes: 30, balls: 25, wheels: 18 };
          function numeric(o, keys) {
            for (let k of keys.split(' ')) if (!Number.isFinite(o[k]) || Math.abs(o[k]) > 1e6) invalid();
          }
          for (let key in groups) {
            let list = data.objects[key];
            if (!Array.isArray(list) || list.length > limits[key]) invalid();
            for (let o of list) {
              if (key === 'bubbles') {
                if (
                  !Array.isArray(o.nodes) ||
                  o.nodes.length < 3 ||
                  o.nodes.length > 128 ||
                  !(o.restLen > 0 && o.restLen < 500)
                )
                  invalid();
                for (let n of o.nodes) {
                  numeric(n, 'x y ox oy vx vy');
                  if (Math.abs(n.x) > 800 || Math.abs(n.y) > 600) invalid();
                }
              } else {
                numeric(o, key === 'wheels' ? 'x y omega angle' : 'x y vx vy');
                if (o.x < 0 || o.x > GW || o.y < 0 || o.y > GH) invalid();
                if (key === 'players' || key === 'fighters') numeric(o, 'hp facing walkPhase');
                if (key === 'players') {
                  numeric(o, 'element shootCd slot');
                  if (o.slot !== 0 && o.slot !== 1) invalid();
                }
                if (key === 'fighters') numeric(o, 'kickTimer aiTimer');
                if (key === 'boxes') numeric(o, 'hp');
                if (key === 'balls') numeric(o, 'element');
              }
            }
          }
          return data;
        }
        function download(blob, extension) {
          let a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download =
            '粉尘沙盒_' +
            scenes[preset] +
            '_' +
            new Date()
              .toISOString()
              .replace(/[^0-9]/g, '')
              .slice(0, 14) +
            extension;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        }
        let saving = false;
        async function save(exportFile = false) {
          if (lab>=0&&!exportFile)return showToast('实验室自动记录成果，返回原沙盘后可手动存档');
          if (saving) return;
          saving = true;
          try {
            const raw = await encode(snap());
            if (exportFile) {
              download(new Blob([raw], { type: 'application/json' }), '.dust');
              showToast('已导出作品文件');
            } else {
              manual=raw;await writeLab(true);
              showToast(TideGame.embedded?'手动存档已提交，保存状态见顶栏':'已保存当前进度到本机');
            }
          } catch (e) {
            showToast(TideGame.embedded?'存档空间不足，请减少沙盘内容后重试':'保存失败，请用「导出作品」保存到文件');
          } finally {
            saving = false;
          }
        }
        async function loadFile(file) {
          try {
            if (file && file.size > 6000000) invalid();
            const raw=file?await file.text():manual;
            if(lab>=0)return showToast('请先返回自由沙盘');
            if (!raw) return showToast('还没有本机存档');
            const data = await decode(raw);
            pushUndoSnapshot();
            restore(data);
            pause(true);
            showToast('已载入作品，点继续开始模拟');
          } catch (e) {
            showToast('未能读取作品，原场景已保留');
          }
        }
        function capture() {
          const visible = pointer.inside;
          pointer.inside = false;
          render();
          pointer.inside = visible;
          needsDraw = true;
          const dst = document.createElement('canvas'),
            source = renderer.domElement;
          dst.width = source.width;
          dst.height = source.height;
          const ctx = dst.getContext('2d');
          ctx.fillStyle = '#0e101b';
          ctx.fillRect(0, 0, dst.width, dst.height);
          ctx.drawImage(source, 0, 0);
          dst.toBlob((blob) => {
            if (blob) download(blob, '.png');
          });
        }

        // Pointer navigation, projection and brush gestures.
        const domEl = renderer.domElement;
        let activeId = null,
          prevTool = EL.POWDER;
        pointer.nav = '';
        pointer.depth = 0;
        function screenToGrid(x, y) {
          const rect = domEl.getBoundingClientRect();
          if (!rect.width || !rect.height) return null;
          const is3 = viewMode === '3d',
            cam = is3 ? cam3D : cam2D;
          cam.updateMatrixWorld();
          raycaster.setFromCamera(
            { x: ((x - rect.left) / rect.width) * 2 - 1, y: 1 - ((y - rect.top) / rect.height) * 2 },
            cam,
          );
          const hit = raycaster.ray.intersectPlane(simMathPlane, hitVec);
          if (!hit) return null;
          const { direction: d } = raycaster.ray;
          // March the actual extrusion columns from the near surface down to the board.
          let u = hit.x + GW / 2,
            v = GH / 2 - hit.y;
          if (
            is3 &&
            activeId !== null &&
            !pointer.nav &&
            (pointer.linePreviewActive ||
              pointer.shapePreviewMode ||
              pointer.bubblePreviewActive ||
              (pointer.activeTool < 100 && EL_IS_SOLID[pointer.activeTool]))
          ) {
            const z = pointer.planeZ || 0;
            u += (d.x * z) / d.z;
            v -= (d.y * z) / d.z;
            return inBounds(u, v) ? { gx: Math.floor(u), gy: Math.floor(v), depth: z } : null;
          }
          if (is3 && d.z < -0.01) {
            let a = d.x / d.z,
              b = -d.y / d.z,
              step = 0.65 / Math.max(1, Math.abs(a), Math.abs(b));
            for (let z = 20; z > 0; z -= step) {
              const gx = Math.floor(u + a * z),
                gy = Math.floor(v + b * z);
              if (inBounds(gx, gy) && depthAt(gy * GW + gx) >= z) return { gx, gy, depth: z };
            }
          }
          return inBounds(u, v) ? { gx: Math.floor(u), gy: Math.floor(v), depth: 0 } : null;
        }
        function canMirror(tool) {
          return tool < 100 || tool === TOOL.CLEAR || tool === TOOL.AIR;
        }
        function applyToolStroke(x, y, u, v, t, first, second) {
          dirty();
          strokePart(x, y, u, v, t, first, second);
          if (mirror && canMirror(t)) strokePart(GW - 1 - x, y, GW - 1 - u, v, t, first, second);
        }
        function flood(gx, gy, t) {
          const i = gy * GW + gx,
            old = gridType[i],
            next = t === TOOL.CLEAR ? 0 : t;
          if (old === next) return 0;
          const queue = new Int32Array(GSIZE);
          let tail = 0;
          function visit(j) {
            if (gridType[j] !== old) return;
            if (!next) clearCell(j);
            else setCell(j % GW, (j / GW) | 0, next, 0, next === EL.FIRE ? 32 : next === EL.STEAM ? 70 : 0);
            queue[tail++] = j;
          }
          visit(i);
          for (let h = 0; h < tail; h++) {
            const j = queue[h];
            if (j % GW) visit(j - 1);
            if (j % GW < GW - 1) visit(j + 1);
            if (j >= GW) visit(j - GW);
            if (j < GSIZE - GW) visit(j + GW);
          }
          return tail;
        }
        function setPoint(g) {
          pointer.inside = !!g;
          needsDraw = true;
          if (!g) return;
          pointer.gx = g.gx;
          pointer.gy = g.gy;
          pointer.depth = g.depth;
        }
        function cancelDrawing() {
          if (activeId !== null && domEl.hasPointerCapture(activeId)) domEl.releasePointerCapture(activeId);
          activeId = null;
          pointer.downButton = -1;
          pointer.dragTarget = null;
          pointer.nav = '';
          pointer.linePreviewActive = pointer.bubblePreviewActive = pointer.once = false;
          pointer.shapePreviewMode = '';
          pointer.inside = false;
          needsDraw = true;
          cursorMode();
        }
        function cursorMode() {
          domEl.style.cursor = pointer.nav ? 'grabbing' : left3DAction === 'orbit' ? 'grab' : 'crosshair';
        }
        domEl.addEventListener('contextmenu', (e) => e.preventDefault());
        domEl.addEventListener('pointerdown', (e) => {
          if (activeId !== null || e.button > 2) return;
          e.preventDefault();
          closeMenu();
          document.activeElement?.blur();
          ensureAudio();
          const g = screenToGrid(e.clientX, e.clientY),
            is3 = viewMode === '3d';
          const pan =
            e.button === 1 || (e.button === 0 && e.shiftKey && shapeDrawMode === 'free' && !e.ctrlKey && !e.metaKey);
          const orbit = (is3 && e.button === 2) || (e.button === 0 && left3DAction === 'orbit' && !e.altKey);
          if (pan || orbit) pointer.nav = pan || !is3 ? 'pan' : 'orbit';
          if (!pointer.nav && !g) return;
          activeId = e.pointerId;
          domEl.setPointerCapture(activeId);
          pointer.downButton = e.button;
          pointer.clientX = e.clientX;
          pointer.clientY = e.clientY;
          if (pointer.nav) {
            cursorMode();
            pointer.inside = false;
            needsDraw = true;
            return;
          }
          setPoint(g);
          pointer.planeZ = g.depth;
          pointer.prevGx = pointer.startGx = g.gx;
          pointer.prevGy = pointer.startGy = g.gy;
          const second = e.button === 2 || e.altKey,
            tool = second ? selectedRight : selectedLeft;
          pointer.activeSecondary = second;
          pointer.activeTool = tool;
          const shapes = tool < 100 || tool === TOOL.CLEAR;
          if (tool === TOOL.BUBBLE) {
            pointer.bubblePreviewActive = true;
            return;
          }
          if (shapes && (lineDrawMode || e.ctrlKey || e.metaKey)) {
            pointer.linePreviewActive = true;
            return;
          }
          if (shapes && ['rect', 'ring'].includes(shapeDrawMode)) {
            pointer.shapePreviewMode = shapeDrawMode;
            return;
          }
          if (shapes && shapeDrawMode === 'fill') {
            if ([EL.THUNDER, EL.LASER].includes(tool)) {
              pointer.once = true;
              return showToast('请用画笔发射雷电和激光');
            }
            pushUndoSnapshot();
            pointer.once = true;
            let n = flood(g.gx, g.gy, tool);
            if (mirror) n += flood(GW - 1 - g.gx, g.gy, tool);
            showToast('已填充 ' + n.toLocaleString() + ' 格');
            return;
          }
          pushUndoSnapshot();
          applyToolStroke(g.gx, g.gy, g.gx, g.gy, tool, true, second);
        });
        domEl.addEventListener('pointermove', (e) => {
          if (activeId !== null && e.pointerId !== activeId) return;
          const dx = e.clientX - pointer.clientX,
            dy = e.clientY - pointer.clientY;
          pointer.clientX = e.clientX;
          pointer.clientY = e.clientY;
          if (pointer.nav) {
            if (pointer.nav === 'orbit') {
              orbitState.goalYaw = clamp(orbitState.goalYaw - dx * 0.007, -1.32, 1.32);
              orbitState.goalPitch = clamp(orbitState.goalPitch + dy * 0.007, -1.18, 1.18);
            } else if (viewMode === '3d') {
              const unit = (2 * orbitState.dist * Math.tan((cam3D.fov * Math.PI) / 360)) / domEl.clientHeight;
              orbitState.goalTargetX = clamp(orbitState.goalTargetX - dx * unit, -230, 230);
              orbitState.goalTargetY = clamp(orbitState.goalTargetY + dy * unit, -180, 180);
            } else {
              const s = (baseHalfH2D * 2) / zoom2D.scale / domEl.clientHeight;
              zoom2D.goalPanX = clamp(zoom2D.goalPanX - dx * s, -198, 198);
              zoom2D.goalPanY = clamp(zoom2D.goalPanY + dy * s, -148, 148);
            }
            needsDraw = true;
            return;
          }
          const wasInside = pointer.inside,
            g = screenToGrid(e.clientX, e.clientY);
          setPoint(g);
          if (!g) return;
          if (pointer.linePreviewActive && e.shiftKey) {
            const dx = g.gx - pointer.startGx,
              dy = g.gy - pointer.startGy;
            if (Math.abs(dx) > Math.abs(dy) * 2) pointer.gy = pointer.startGy;
            else if (Math.abs(dy) > Math.abs(dx) * 2) pointer.gx = pointer.startGx;
            else {
              const s = Math.min(
                Math.round((Math.abs(dx) + Math.abs(dy)) * 0.5),
                dx > 0 ? GW - 1 - pointer.startGx : pointer.startGx,
                dy > 0 ? GH - 1 - pointer.startGy : pointer.startGy,
              );
              pointer.gx = pointer.startGx + Math.sign(dx) * s;
              pointer.gy = pointer.startGy + Math.sign(dy) * s;
            }
          }
          if (
            activeId !== null &&
            !pointer.linePreviewActive &&
            !pointer.shapePreviewMode &&
            !pointer.bubblePreviewActive &&
            !pointer.once
          ) {
            const px = wasInside ? pointer.prevGx : g.gx,
              py = wasInside ? pointer.prevGy : g.gy;
            if (px !== g.gx || py !== g.gy)
              applyToolStroke(px, py, g.gx, g.gy, pointer.activeTool, false, pointer.activeSecondary);
          }
          pointer.prevGx = g.gx;
          pointer.prevGy = g.gy;
        });
        domEl.addEventListener('pointerup', (e) => {
          if (e.pointerId !== activeId) return;
          if (pointer.linePreviewActive || pointer.shapePreviewMode || pointer.bubblePreviewActive) pushUndoSnapshot();
          endPointer();
          const nav = pointer.nav;
          cancelDrawing();
          if (e.pointerType === 'mouse' && !nav) setPoint(screenToGrid(e.clientX, e.clientY));
        });
        for (const event of ['pointercancel', 'lostpointercapture'])
          domEl.addEventListener(event, (e) => {
            if (e.pointerId === activeId) cancelDrawing();
          });
        domEl.addEventListener('pointerleave', () => setPoint(null));
        domEl.addEventListener(
          'wheel',
          (e) => {
            e.preventDefault();
            changeZoom(e.deltaY > 0 ? 1 / 1.15 : 1.15, e);
          },
          { passive: false },
        );
        function holdDrawTick() {
          if (
            activeId === null ||
            pointer.nav ||
            !pointer.inside ||
            pointer.once ||
            pointer.linePreviewActive ||
            pointer.shapePreviewMode ||
            pointer.bubblePreviewActive
          )
            return;
          const t = pointer.activeTool;
          if ((t >= 100 && t !== TOOL.AIR && t !== TOOL.CLEAR) || t === EL.FAN || t === EL.LASER) return;
          applyToolStroke(pointer.gx, pointer.gy, pointer.gx, pointer.gy, t, false, pointer.activeSecondary);
        }
        function releaseControls() {
          cancelDrawing();
          for (let k in keysDown) keysDown[k] = false;
        }
        window.addEventListener('blur', releaseControls);

        // Material palette, menus and keyboard commands.
        const catalog = new Map(PALETTE_ITEMS.map((v) => [v.id, v]));
        const getItemMeta = (id) => catalog.get(id) || catalog.get(2);
        const categories = {
          全部: [
            2, 3, 4, 14, 15, 1, 13, 26, 23, 19, 40, 8, 41, 29, 11, 27, 28, 22, 5, 35, 34, 36, 37, 38, 9, 6, 12, 39, 10, 24,
            21, 16, 20, 18, 17, 7, 101, 33, 105, 31, 25, 32, 30, 103, 104, 106, 107, 108, 102, 100,
          ],
          物质: [2, 3, 14, 15, 1, 13, 26, 23, 19, 40, 8, 41, 29, 11, 27, 28, 22, 34, 36, 33, 21, 16],
          能量: [4, 14, 6, 12, 39, 10, 24, 21, 16, 20, 18, 17, 7, 101],
          生命: [5, 35, 26, 25, 32, 30, 103, 104],
          工具: [100, 102, 101, 1, 9, 37, 38, 7, 105, 31, 103, 104, 106, 107, 108],
        };
        const hints = {
          2: '轻质可燃颗粒。试试让风扇吹起粉尘，再用火焰引燃。',
          3: '遇岩浆凝成石头并放出蒸汽，也能灭火、溶盐和滋润土壤。',
          4: '点燃木材、燃油和引线。遇到水会熄灭并产生蒸汽。',
          7: '沿拖动方向持续送风。用直线模式可以精确控制风向。',
          9: '记住接触到的第一种材料，持续向空处复制。',
          13: '会下落和堆积。能被强酸腐蚀，也能被激光熔成岩浆。',
          14: '炽热的熔岩能点燃木材，遇到水会冷却为碎石。',
          15: '腐蚀岩石、金属与生物。墙壁、玻璃和气泡可以阻挡强酸。',
          17: '沿笔划发射光束，遇玻璃和金属反射。用直线模式瞄准。',
          18: '击中金属、水或盐水时导电，能远程点燃引线或炸药。',
          22: '浇水后颜色变深。在湿润的土壤上播种，观察枝叶生长。',
          30: '接触并感染相邻材料，经过一段时间后变回最初接触的材料。',
          32: '会在空中盘旋、落在树上，碰到高温或强酸会受伤。',
          33: '受到风扇或气压吹拂时，可自动形成气泡。',
          100: '擦掉材料、墙壁、角色或物件。可按 E 快速切换。',
          103: '放置双人角色。方头用 WASD，圆头用方向键。向下发射。',
          105: '拖出弹性护罩以阻挡粒子。把终点拖到底部可搭成拱门。',
        };
        let cat = '全部',
          hoverItem = null;
        function describe(id) {
          const a = getItemMeta(id);
          $('sample').innerHTML = sprite(id);
          $('lblLeftTool').textContent = a.cn;
          $('english').textContent = a.label;
          $('lblRightTool').textContent = '副选 · ' + getItemMeta(selectedRight).cn;
          $('lblToolDesc').textContent = hints[id] || a.desc;
        }
        function refreshPaletteUI() {
          for (const b of $('paletteGrid').children) {
            b.classList.toggle('active-left', +b.dataset.id === selectedLeft);
            b.classList.toggle('active-right', +b.dataset.id === selectedRight);
            b.setAttribute('aria-pressed', String(+b.dataset.id === selectedLeft));
          }
          describe(hoverItem || selectedLeft);
          $('erase').classList.toggle('on', selectedLeft === 100);
          document
            .querySelector('[data-shape="free"]')
            .classList.toggle('on', selectedLeft !== 100 && shapeDrawMode === 'free');
          needsDraw = true;
          setHint();
        }
        function choose(id, second = false) {
          if (!catalog.has(id)) return;
          if (second) {
            selectedRight = id;
            showToast('副选 · ' + getItemMeta(id).cn);
          } else {
            if (id === 100 && selectedLeft !== 100) prevTool = selectedLeft;
            selectedLeft = id;
            left3DAction = 'draw';
            cursorMode();
            $('orbit').classList.remove('on');
            if (id > 100 || ([17, 18].includes(id) && shapeDrawMode === 'fill')) shape('free');
          }
          refreshPaletteUI();
          if (!second && $('tip').offsetHeight === 0)
            showToast(getItemMeta(id).cn + ' · ' + (hints[id] || getItemMeta(id).desc));
        }
        function buildPalette() {
          const q = $('search').value.toLowerCase().trim();
          const ids = categories[q ? '全部' : cat].filter((id) => {
            let item = getItemMeta(id);
            return (item.cn + item.label).toLowerCase().includes(q);
          });
          $('paletteGrid').replaceChildren();
          $('none').hidden = !!ids.length;
          hoverItem = null;
          for (let id of ids) {
            const a = getItemMeta(id),
              b = document.createElement('button');
            b.dataset.id = id;
            b.className = 'el-btn';
            b.innerHTML = sprite(id) + '<span>' + a.cn + '</span>';
            b.setAttribute('aria-label', a.cn);
            b.title = a.cn + ' · ' + (hints[id] || a.desc);
            b.onclick = () => choose(id);
            b.oncontextmenu = (e) => {
              e.preventDefault();
              choose(id, true);
            };
            b.onpointerenter = (e) => {
              if (e.pointerType === 'mouse') {
                hoverItem = id;
                describe(id);
              }
            };
            b.onpointerleave = () => {
              hoverItem = null;
              describe(selectedLeft);
            };
            $('paletteGrid').append(b);
          }
          $('count').textContent = ids.length;
          $('scroll').scrollTop = 0;
          refreshPaletteUI();
        }
        function searchUI(show) {
          $('findBar').hidden = !show;
          document.querySelector('.paletteTitle').hidden = show;
          $('tabs').hidden = show;
          if (show) $('search').focus();
          else {
            $('search').value = '';
            buildPalette();
          }
        }
        for (let name in categories) {
          const b = document.createElement('button');
          b.textContent = name;
          b.classList.toggle('on', name === cat);
          b.onclick = () => {
            cat = name;
            for (let child of $('tabs').children) child.classList.toggle('on', child === b);
            buildPalette();
          };
          $('tabs').append(b);
        }
        $('search').oninput = buildPalette;
        $('findBtn').onclick = () => searchUI(true);
        $('closeFind').onclick = () => searchUI(false);
        $('search').onkeydown = (e) => {
          if (e.key === 'Enter') {
            let item = $('paletteGrid').firstElementChild;
            if (item) choose(+item.dataset.id);
            searchUI(false);
          }
        };
        $('swapMobile').onclick = () => $('swap').click();
        $('swap').onclick = () => {
          let r = selectedRight;
          selectedRight = selectedLeft;
          hoverItem = null;
          choose(r);
        };
        $('erase').onclick = () => {
          choose(selectedLeft === 100 ? prevTool : 100);
          shape('free');
        };
        function setHint() {
          let orbit = left3DAction === 'orbit',
            v = viewMode === '3d';
          const left = orbit ? (v ? '旋转' : '平移') : getItemMeta(selectedLeft).cn;
          $('viewHint').innerHTML =
            '<i>' +
            icon('left') +
            '</i>' +
            left +
            '<i>' +
            icon('right') +
            '</i>' +
            (v
              ? '旋转 <span class="altHint">Alt + 左键 ' + getItemMeta(selectedRight).cn + '</span>'
              : getItemMeta(selectedRight).cn) +
            '<i>' +
            icon('mouse') +
            '</i>缩放';
        }
        function shape(name) {
          shapeDrawMode = name;
          lineDrawMode = name === 'line';
          left3DAction = 'draw';
          $('orbit').classList.remove('on');
          cursorMode();

          if (selectedLeft > 100 && name !== 'free') choose(prevTool > 100 ? EL.POWDER : prevTool);
          for (let b of document.querySelectorAll('[data-shape]'))
            b.classList.toggle('on', b.dataset.shape === name && selectedLeft !== 100);
          setHint();
          needsDraw = true;
        }
        for (const b of document.querySelectorAll('[data-shape]'))
          b.onclick = () => {
            if (selectedLeft === 100 && b.dataset.shape === 'free') choose(prevTool);
            shape(b.dataset.shape);
          };
        $('orbit').onclick = () => {
          left3DAction = left3DAction === 'orbit' ? 'draw' : 'orbit';
          cursorMode();
          $('orbit').classList.toggle('on', left3DAction === 'orbit');
          setHint();
          needsDraw = true;
        };
        function radius(n) {
          brushRadius = clamp(Math.round(n), 1, 32);
          $('brush').value = brushRadius;
          $('brushValue').textContent = brushRadius + ' px';
          $('brush').style.setProperty('--p', ((brushRadius - 1) / 31) * 100 + '%');
          needsDraw = true;
        }
        $('brush').oninput = (e) => radius(+e.target.value);
        $('brush').onchange = (e) => e.target.blur();
        $('mirror').onclick = () => {
          mirror = !mirror;
          $('mirror').classList.toggle('on', mirror);
          showToast(mirror ? '已开启左右镜像' : '已关闭左右镜像');
          needsDraw = true;
        };
        $('btnGridOverlay').onclick = () => {
          showGridOverlay = !showGridOverlay;
          $('btnGridOverlay').classList.toggle('on', showGridOverlay);
          needsDraw = true;
        };
        $('btnClearAll').onclick = () => {
          sceneChange('empty');
          showToast('画布已清空 · Ctrl+Z 可撤销');
        };
        $('btnReloadPreset').onclick = () => {
          sceneChange(preset);
          showToast('已重置 · ' + scenes[preset]);
        };
        $('btnUndo').onclick = () => historyStep();
        $('btnRedo').onclick = () => historyStep(true);
        $('btnSound').onclick = () => {
          soundEnabled = !soundEnabled;
          if (soundEnabled) {
            ensureAudio();
            playSfx('jump');
          }
          const b = $('btnSound');
          b.innerHTML = icon(soundEnabled ? 'sound' : 'muted');
          b.classList.toggle('on', soundEnabled);
          b.title = soundEnabled ? '关闭音效' : '开启音效';
          b.setAttribute('aria-label', b.title);
        };
        function pause(v) {
          isPaused = v;
          acc = 0;
          lastNow = performance.now();
          const b = $('btnPlayPause');
          b.innerHTML = icon(v ? 'play' : 'pause') + '<span>' + (v ? '继续' : '暂停') + '</span>';
          b.classList.toggle('paused', v);
          $('pauseFlag').hidden = !v;
          $('hudFps').textContent = v ? '暂停' : '—';
          document.body.classList.toggle('paused', v);
          needsDraw = true;
        }
        $('btnPlayPause').onclick = () => pause(!isPaused);
        $('btnStep').onclick = () => {
          pause(true);
          tick();
          needsDraw = true;
        };
        function speed(v) {
          simSpeedMode = v;
          $('btnSpeed').firstElementChild.textContent = v + '×';
        }
        const bgLabels = ['暗色', '辉光', '气压', '风向线'],
          borderLabels = ['封闭', '环绕', '虚空'];
        function background(m) {
          bgMode = m;
          simPlaneMat.uniforms.uBgMode.value = bgMode;
          dirty();
        }
        function setViewMode(v) {
          if (!gpu && v === '3d') {
            v = '2d';
            $('btnView3D').disabled = true;
            $('btnView3D').title = '3D 视角需要启用 WebGL';
            showToast('WebGL 未启用，已切换到 2D');
          }
          cancelDrawing();
          viewMode = v;
          group3D.visible = v === '3d';
          $('btnView2D').classList.toggle('on', v === '2d');
          $('btnView3D').classList.toggle('on', v === '3d');
          setHint();
          dirty();
        }
        $('btnView2D').onclick = () => setViewMode('2d');
        $('btnView3D').onclick = () => setViewMode('3d');
        $('btnResetCam').onclick = () => resetCamera(true);
        $('plus').onclick = () => changeZoom(1.2);
        $('minus').onclick = () => changeZoom(1 / 1.2);
        $('pct').onclick = () => resetCamera(false);
        $('focus').onclick = () => {
          const v = document.body.classList.toggle('focus');
          $('focus').innerHTML = icon(v ? 'collapse' : 'expand');
          $('focus').title = v ? '退出专注模式 (Tab)' : '专注模式 (Tab)';
          resize();
        };
        const popup = $('popup');
        let menuOwner = null;
        function closeMenu() {
          popup.hidden = true;
          if (menuOwner) menuOwner.setAttribute('aria-expanded', 'false');
          menuOwner = null;
        }
        function menu(b, refresh = false) {
          if (menuOwner === b && !refresh) return closeMenu();
          closeMenu();
          menuOwner = b;
          popup.replaceChildren();
          popup.hidden = false;
          b.setAttribute('aria-expanded', 'true');
          const row = (label, fn, art = '', extra = null, on = false, stay = false) => {
            let el = document.createElement('button');
            el.innerHTML = art + label + (extra !== null ? '<small>' + extra + '</small>' : '');
            el.onclick = () => {
              closeMenu();
              fn();
              if (stay) menu(b, true);
            };
            el.classList.toggle('on', on);
            popup.append(el);
          };
          const divider = () => popup.append(document.createElement('hr'));
          const title = (t) => {
            let h = document.createElement('h3');
            h.textContent = t;
            popup.append(h);
          };
          switch (b.dataset.popup) {
            case 'scenes':
              title('场景');
              Object.keys(scenes).forEach((key, i) => {
                row(
                  scenes[key],
                  () => sceneChange(key),
                  [sprite(35), icon('square'), sprite(14), sprite(10), sprite(4), sprite(15), sprite(18)][i],
                  preset === key ? icon('check') : '',
                  preset === key,
                );
                if (i === 1) divider();
              });
              break;
            case 'sizes':
              for (const n of [1, 3, 5, 8, 12, 18, 28, 32]) row(n + ' px', () => radius(n), '', null, brushRadius === n);
              break;
            case 'speeds':
              for (const n of [0.25, 0.5, 1, 1.5, 2])
                row(n + '×', () => speed(n), n === simSpeedMode ? icon('check') : '', null, n === simSpeedMode);
              break;
            case 'archives':
              title('本机存档');
              row('保存进度', () => save(), icon('save'), 'Ctrl + S');
              row('读取进度', () => loadFile(), icon('folder'));
              divider();
              if (!TideGame.embedded)row('导出作品', () => save(true), icon('download'), '.dust');
              row('导入作品', () => $('filePicker').click(), icon('upload'));
              if(!TideGame.embedded)row('截图', capture, icon('scene'), 'PNG');
              break;
            case 'prefs':
              title('沙盒设置');
              row('背景显示', () => background((bgMode + 1) % 4), icon('scene'), bgLabels[bgMode], false, true);
              row(
                '边界模式',
                () => {
                  pushUndoSnapshot();
                  borderMode = (borderMode + 1) % 3;
                },
                icon('square'),
                borderLabels[borderMode],
                false,
                true,
              );
              row(
                '动态特效',
                () => {
                  effects = !effects;
                  waves.length = 0;
                  dirty();
                },
                icon('bolt'),
                effects ? '开' : '关',
                false,
                true,
              );
              row(
                '音效',
                () => $('btnSound').click(),
                icon(soundEnabled ? 'sound' : 'muted'),
                soundEnabled ? '开' : '关',
                false,
                true,
              );
              row(
                '虚拟按键',
                () => $('touchPadOverlay').classList.toggle('hidden'),
                icon('grid'),
                $('touchPadOverlay').classList.contains('hidden') ? '关' : '开',
                false,
                true,
              );
              divider();
              row('玩法与快捷键', () => $('btnHelp').click(), icon('help'), '?');
              break;
          }
          const rect = b.getBoundingClientRect(),
            size = popup.getBoundingClientRect();
          popup.style.left = clamp(rect.x + rect.width / 2 - size.width / 2, 6, innerWidth - size.width - 6) + 'px';
          popup.style.top =
            clamp(
              rect.bottom + size.height + 10 < innerHeight ? rect.bottom + 7 : rect.top - size.height - 7,
              6,
              innerHeight - size.height - 6,
            ) + 'px';
        }
        for (let b of document.querySelectorAll('[data-popup]')) {
          b.onclick = () => menu(b);
          b.setAttribute('aria-haspopup', 'true');
        }
        window.addEventListener(
          'pointerdown',
          (e) => {
            if (!popup.contains(e.target) && !menuOwner?.contains(e.target)) closeMenu();
          },
          true,
        );
        $('filePicker').onchange = (e) => {
          const file = e.target.files[0];
          if (file) loadFile(file);
          e.target.value = '';
        };
        $('btnHelp').onclick = () => {
          releaseControls();
          $('manual').showModal();
        };
        $('btnCloseHelp').onclick = () => $('manual').close();
        $('manual').onclick = (e) => {
          if (e.target === $('manual')) $('manual').close();
        };
        for (let b of document.querySelectorAll('[data-key]')) {
          b.onpointerdown = (e) => {
            e.preventDefault();
            b.setPointerCapture(e.pointerId);
            keysDown[b.dataset.key] = true;
          };
          b.onlostpointercapture = b.onpointerup = b.onpointercancel = () => (keysDown[b.dataset.key] = false);
        }
        window.addEventListener('keydown', (e) => {
          if ($('manual').open||$('lessons').open||TideGame.paused) return;
          if (e.code === 'Escape') {
            if (!popup.hidden) closeMenu();
            else if (!$('findBar').hidden) searchUI(false);
            else if (activeId !== null) cancelDrawing();
            else if (document.body.classList.contains('focus')) $('focus').click();
            else shape('free');
            return;
          }
          if (e.target === $('search') || (e.target === $('brush') && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')))
            return;
          const ctrl = e.ctrlKey || e.metaKey;
          if (ctrl) {
            if (['KeyZ', 'KeyY', 'KeyS'].includes(e.code)) {
              e.preventDefault();
              if (e.repeat) return;
              if (e.code === 'KeyS') save();
              else historyStep(e.code === 'KeyY' || e.shiftKey);
            }
            return;
          }
          if (e.altKey) return;
          if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Slash'].includes(e.code))
            e.preventDefault();
          if (e.repeat && !['BracketLeft', 'BracketRight', 'KeyF'].includes(e.code)) return;
          keysDown[e.code] = true;
          if (e.code === 'Slash') {
            if (document.body.classList.contains('focus')) $('focus').click();
            return e.shiftKey ? $('btnHelp').click() : searchUI(true);
          }
          if (e.code === 'KeyQ' && pointer.inside) {
            let id = gridType[pointer.gy * GW + pointer.gx];
            if (id) {
              choose(id);
              showToast('已吸取 · ' + getItemMeta(id).cn);
            }
            return;
          }
          if (e.code === 'KeyV') setViewMode(viewMode === '3d' ? '2d' : '3d');
          else if (e.code === 'KeyL' || e.code === 'KeyB') {
            if (selectedLeft === 100 && e.code === 'KeyB') choose(prevTool);
            shape(e.code === 'KeyB' ? 'free' : 'line');
          } else if (e.code === 'BracketLeft' || e.code === 'BracketRight')
            radius(brushRadius + (e.code === 'BracketLeft' ? -1 : 1));
          else {
            const action = {
              KeyG: 'btnGridOverlay',
              KeyM: 'mirror',
              KeyX: 'swap',
              KeyE: 'erase',
              KeyF: 'btnStep',
              Space: 'btnPlayPause',
              KeyR: 'btnReloadPreset',
              Tab: 'focus',
              Digit0: 'btnResetCam',
            }[e.code];
            if (action) $(action).click();
          }
        });
        window.addEventListener('keyup', (e) => (keysDown[e.code] = false));

        // Responsive cameras and fixed-step scheduler.
        let baseHalfW2D = 200,
          baseHalfH2D = 150,
          fitDist = 680,
          acc = 0,
          lastNow = performance.now(),
          fpsTime = lastNow,
          frames = 0,
          lastDots = -1;
        function clamp(x, a, b) {
          return Math.max(a, Math.min(b, x));
        }
        function set2D() {
          const hw = baseHalfW2D / zoom2D.scale,
            hh = baseHalfH2D / zoom2D.scale;
          cam2D.left = zoom2D.panX - hw;
          cam2D.right = zoom2D.panX + hw;
          cam2D.top = zoom2D.panY + hh;
          cam2D.bottom = zoom2D.panY - hh;
          cam2D.updateProjectionMatrix();
        }
        function resize() {
          const w = domEl.clientWidth,
            h = domEl.clientHeight;
          if (w <= 0 || h <= 0) return;
          renderer.setSize(w, h, false);
          const top = h > 500 ? 68 : 43,
            bottom = h > 500 ? 55 : 36;
          const a = w / h,
            s = Math.min((w - 26) / GW, (h - top - bottom) / GH);
          baseHalfW2D = w / (s * 2);
          baseHalfH2D = h / (s * 2);
          set2D();
          const prev = fitDist;
          cam3D.aspect = a;
          cam3D.updateProjectionMatrix();
          const minW = w < 650 ? 48 : 62,
            minH = h > 500 ? (h > 710 ? 115 : 105) : 82;
          cam3D.setViewOffset(w, h, -Math.round(Math.min(w, h * 1.3) * 0.025), 0, w, h);
          fitDist =
            Math.max((GW * 1.025 * h) / (w - minW), (GH * 1.05 * h) / (h - minH)) /
              (2 * Math.tan((cam3D.fov * Math.PI) / 360)) +
            46;
          orbitState.dist *= fitDist / prev;
          orbitState.goalDist *= fitDist / prev;
          updateCam3DFromOrbit(true);
          needsDraw = true;
        }
        function resetCamera(snap) {
          Object.assign(orbitState, {
            goalYaw: -0.305,
            goalPitch: -0.33,
            goalDist: fitDist,
            goalTargetX: 0,
            goalTargetY: 0,
          });
          Object.assign(zoom2D, { goalPanX: 0, goalPanY: 0, goalScale: 1 });
          if (snap) {
            Object.assign(zoom2D, { panX: 0, panY: 0, scale: 1 });
            set2D();
            updateCam3DFromOrbit(true);
          }
          needsDraw = true;
        }
        function changeZoom(f, e) {
          if (viewMode === '3d') orbitState.goalDist = clamp(orbitState.goalDist / f, fitDist / 5, fitDist * 2);
          else {
            const z = zoom2D,
              next = clamp(z.goalScale * f, 0.65, 6);
            const g = e && screenToGrid(e.clientX, e.clientY);
            if (g) {
              const ratio = 1 - z.goalScale / next;
              z.goalPanX = clamp(z.goalPanX + (gxToWorld(g.gx) - z.goalPanX) * ratio, -198, 198);
              z.goalPanY = clamp(z.goalPanY + (gyToWorld(g.gy) - z.goalPanY) * ratio, -148, 148);
            }
            z.goalScale = next;
            if (next <= 1) z.goalPanX = z.goalPanY = 0;
          }
          needsDraw = true;
        }
        function cameraTick() {
          let moving = false;
          if (viewMode === '3d') {
            const o = orbitState;
            moving =
              Math.abs(o.yaw - o.goalYaw) + Math.abs(o.pitch - o.goalPitch) > 0.0001 ||
              Math.abs(o.dist - o.goalDist) + Math.abs(o.targetX - o.goalTargetX) + Math.abs(o.targetY - o.goalTargetY) >
                0.03;
            if (moving) updateCam3DFromOrbit(false);
          } else {
            for (let k of ['scale', 'panX', 'panY']) {
              const dst = zoom2D['goal' + k[0].toUpperCase() + k.slice(1)];
              if (dst !== zoom2D[k]) {
                moving = true;
                zoom2D[k] = effects && Math.abs(dst - zoom2D[k]) > 0.001 ? zoom2D[k] + (dst - zoom2D[k]) * 0.3 : dst;
              }
            }
            if (moving) set2D();
          }
          if (moving) {
            needsDraw = true;
            if (pointer.inside && activeId === null) setPoint(screenToGrid(pointer.clientX, pointer.clientY));
          }
        }
        function tick() {
          frameTick++;
          if (frameTick >>> 0 === 0) {
            gridStamp.fill(0);
            frameTick = 1;
          }
          holdDrawTick();
          stepFluidGrid();
          stepParticles();
          levelPools();
          stepBubbles();
          stepStickmen();
          stepRigidObjects();
          dirty();
        }
        function render() {
          syncVisualBuffers();
          renderer.render(scene, viewMode === '3d' ? cam3D : cam2D);
          needsDraw = false;
          if (activeDotCount !== lastDots) {
            lastDots = activeDotCount;
            $('hudDots').textContent = lastDots.toLocaleString('en-US');
          }
          const pct = Math.round((viewMode === '3d' ? fitDist / orbitState.goalDist : zoom2D.goalScale) * 100) + '%';
          if ($('pct').textContent !== pct) $('pct').textContent = pct;
          let txt = '400 × 300';
          if (pointer.inside) {
            const t = gridType[pointer.gy * GW + pointer.gx];
            txt = pointer.gx + ', ' + pointer.gy + (t ? ' · ' + getItemMeta(t).cn : '');
          }
          if ($('readout').textContent !== txt) $('readout').textContent = txt;
        }
        function animate(now) {
          const dt = clamp(now - lastNow, 0, 100);
          lastNow = now;
          if (!isPaused && !document.hidden && !$('manual').open && !$('lessons').open) {
            acc = Math.min(5, acc + dt * simSpeedMode * 0.06);
            while (acc >= 1 - 1e-8) {
              tick();
              acc = Math.max(acc - 1, 0);
            }
          }
          cameraTick();
          if (needsDraw || worldDirty) {
            render();
            frames++;
          }
          if (now - fpsTime >= 600) {
            $('hudFps').textContent = isPaused ? '暂停' : Math.round((frames * 1000) / (now - fpsTime));
            frames = 0;
            fpsTime = now;
          }
          loop=requestAnimationFrame(animate);
        }
        window.addEventListener('resize', () => {
          closeMenu();
          resize();
        });
        document.addEventListener('visibilitychange', () => {
          lastNow = performance.now();
          acc = 0;
          releaseControls();
        });
        document.addEventListener('pointerup', (e) => {
          if (e.target.closest('button')) document.activeElement?.blur();
        });
        domEl.addEventListener('webglcontextlost', () => {
          pause(true);
          showToast('图形上下文丢失，已暂停模拟');
        });
        domEl.addEventListener('webglcontextrestored', () => {
          dirty();
          showToast('画面已恢复');
        });
        TideGame.mount(async()=>{
          buildPalette();shape('free');radius(5);resize();
          try{record=JSON.parse(TideGame.getItem(shelfKey))||{}}catch{}
          record.medals=record.medals||{};
          manual=record.manual||(TideGame.embedded?null:TideGame.getItem(storeKey)||TideGame.getItem(legacyKey));
          let world;
          if(record.slot)try{world=await decode(record.slot)}catch{showToast('自动存档异常，仍可读取手动存档')}
          if(world)restore(world);else sceneChange('islands',false);
          setViewMode(record.view==='2d'?'2d':'3d');pause(!!record.paused);
          if(record.tool!=null)choose(record.tool);
          if(record.sound!==undefined&&record.sound!==soundEnabled)$('btnSound').click();
          render();lastNow=fpsTime=performance.now();loop=requestAnimationFrame(animate);
        },writeLab,paused=>{
          cancelAnimationFrame(loop);releaseControls();cancelDrawing();acc=0;
          if(paused)audioCtx?.suspend().catch(()=>{});
          else{audioCtx?.resume().catch(()=>{});lastNow=performance.now();loop=requestAnimationFrame(animate)}
        });
      })();
