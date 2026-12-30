(function () {
  'use strict';

  /* =========================================================================
   * 1. RESPONSIVE FIXED-ASPECT-RATIO STAGE SCALING (432x960 = 9:20)
   * ========================================================================= */
  const STAGE_W = 432;
  const STAGE_H = 960;
  const stageEl = document.getElementById('game-stage');

  function updateStageScale() {
    const vw = (window.visualViewport && window.visualViewport.width) || window.innerWidth;
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    const wide = vw / vh >= 0.98;
    stageEl.classList.toggle('wide',wide);
    const scale = Math.min(vw / (wide?884:STAGE_W), vh / (wide?784:STAGE_H)) * 0.985;
    stageEl.style.transform = 'translate(-50%, -50%) scale(' + Math.max(0.2, scale).toFixed(4) + ')';
  }
  window.addEventListener('resize', updateStageScale);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateStageScale);
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(updateStageScale).observe(document.getElementById('viewport-root'));
  }
  updateStageScale();

  /* =========================================================================
   * 2. SYNTHESIZED PIXEL WEB AUDIO ENGINE
   * ========================================================================= */
  const Sound = {
    ctx: null,
    sfxOn: true,
    bgmOn: false,
    bgmTimer: null,
    lastBounceMs: 0,

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    tone(freq, dur, type, vol, slideTo) {
      if (!this.sfxOn || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) {
          osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
        }
        gain.gain.setValueAtTime(vol || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur);
      } catch (e) {}
    },

    playBounce(tier, isCrit) {
      const nowMs = performance.now();
      if (nowMs - this.lastBounceMs < 28) return;
      this.lastBounceMs = nowMs;
      const scaleNotes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
      const base = scaleNotes[(tier - 1) % scaleNotes.length];
      this.tone(isCrit ? base * 1.5 : base, 0.085, 'sine', isCrit ? 0.11 : 0.055, base * 1.06);
    },

    playSpawn() {
      this.tone(320, 0.07, 'square', 0.05, 480);
    },

    playRecycle() {
      this.tone(380, 0.08, 'triangle', 0.055, 620);
    },

    playMerge(newTier) {
      const root = 440 * Math.pow(1.055, Math.min(16, newTier));
      this.tone(root, 0.12, 'triangle', 0.10, root * 1.25);
      setTimeout(() => this.tone(root * 1.25, 0.14, 'triangle', 0.10, root * 1.5), 75);
      setTimeout(() => this.tone(root * 1.5, 0.22, 'sine', 0.12, root * 2.0), 150);
    },

    playBuy() {
      this.tone(580, 0.07, 'square', 0.06, 860);
    },

    playStageClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        setTimeout(() => this.tone(f, 0.2, 'triangle', 0.11), idx * 95);
      });
    },

    toggleBgm(on) {
      this.bgmOn = on;
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (on) {
        this.unlock();
        const notes = [261.63, 329.63, 392.00, 493.88, 392.00, 329.63, 293.66, 349.23];
        let step = 0;
        this.bgmTimer = setInterval(() => {
          if (!this.bgmOn || !this.ctx) return;
          const f = notes[step % notes.length];
          step++;
          try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, now);
            g.gain.setValueAtTime(0.028, now);
            g.gain.exponentialRampToValueAtTime(0.0005, now + 0.55);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + 0.56);
          } catch (e) {}
        }, 620);
      }
    }
  };

  /* =========================================================================
   * 3. 48-TIER STRICTLY ASCENDING NOBLE CURRENCY MATERIALS (base = 3^(tier-1))
   * ========================================================================= */
  const COIN_RADIUS = 13; // Constant physical & visual size across ALL tiers!
  const RAW_TIER_SPECS = [
    // 纪元 I：凡俗矿物与基础金属 (Lv.1 - Lv.8: 1 -> 2,187)
    ['粗陶币',     '素烧陶土', '#a86b4c', '#5e3622', '#deb097', 'ring',    '#bd7e5e'],
    ['青石币',     '琢磨青石', '#7a8b8c', '#424f52', '#b6c7c9', 'ring',    '#94a6a8'],
    ['红铜币',     '粗炼红铜', '#c97238', '#783b14', '#f5ad7a', 'ring',    '#de8347'],
    ['熟铁币',     '锻打熟铁', '#6e7685', '#3b404a', '#aeb8c9', 'hex',     '#8a93a3'],
    ['青铜币',     '古法青铜', '#4ca68a', '#235947', '#9be3cb', 'hex',     '#64bf9f'],
    ['黄铜币',     '精炼黄铜', '#d9a432', '#825b0e', '#ffe082', 'hex',     '#ebb746'],
    ['白铜币',     '亮泽白铜', '#b4c5d4', '#637382', '#eef6fc', 'star',    '#c8d9e8'],
    ['百炼钢币',   '寒光精钢', '#889eb8', '#445569', '#dceaff', 'star',    '#9fb6d1'],
    // 纪元 II：贵金属与皇室合金 (Lv.9 - Lv.16: 6,561 -> 14.3M)
    ['纹银币',     '官铸纹银', '#d6e3f0', '#7c90a6', '#ffffff', 'star',    '#e6f2ff'],
    ['鎏银币',     '错金雪银', '#e3edf7', '#cfa032', '#fff8c9', 'star',    '#ffe485'],
    ['玫瑰金币',   '绯红彩金', '#f08d7e', '#99473d', '#ffd4cc', 'star',    '#ffa699'],
    ['赤足金币',   '皇室赤金', '#ffd424', '#b57609', '#fff9ab', 'crown',   '#ffe45e'],
    ['铂金币',     '极光白金', '#ccf2ff', '#5c96b5', '#ffffff', 'crown',   '#b3ecff'],
    ['钯金币',     '稀有钯金', '#d8e0ff', '#6d78ad', '#ffffff', 'crown',   '#bdcaff'],
    ['铑金币',     '镜面铑金', '#e8fbff', '#6ba8bd', '#ffffff', 'crown',   '#c7f5ff'],
    ['锇铱合金币', '致密王金', '#6c87b8', '#ffd038', '#e3eeff', 'crown',   '#96b4eb'],
    // 纪元 III：名贵玉石与有机珍宝 (Lv.17 - Lv.24: 43.0M -> 94.1B)
    ['血珀币',     '千年琥珀', '#e87a1e', '#7d3308', '#ffd185', 'diamond', '#ff9638'],
    ['红珊瑚币',   '深海贵珊', '#f25549', '#8c221b', '#ffb5ad', 'diamond', '#ff7469'],
    ['绿松石币',   '高瓷蓝松', '#28c7b8', '#116e66', '#a8fff5', 'diamond', '#4ce0d1'],
    ['青金石币',   '描金帝青', '#2454c4', '#d4a628', '#9ec2ff', 'diamond', '#4b7bf0'],
    ['羊脂玉币',   '和田白玉', '#eef7eb', '#88a883', '#ffffff', 'ring',    '#d7f0d1'],
    ['帝王翡翠币', '玻璃种翠', '#19d973', '#0b753c', '#a8ffd0', 'diamond', '#3ef290'],
    ['紫水晶币',   '皇家紫晶', '#9f4dff', '#511694', '#e0bfff', 'diamond', '#bc80ff'],
    ['黑欧泊币',   '变彩欧泊', '#26334d', '#29f2c8', '#ff94e8', 'diamond', '#4df7d4'],
    // 纪元 IV：殿堂级皇室宝石 (Lv.25 - Lv.32: 282B -> 617T)
    ['托帕石币',   '帝王黄玉', '#ffb319', '#8f5506', '#fff099', 'diamond', '#ffc94d'],
    ['海蓝宝币',   '圣玛利亚', '#3bbdff', '#166294', '#c4ecff', 'diamond', '#6ed0ff'],
    ['摩根石币',   '樱粉绿柱', '#ff85b8', '#993862', '#ffd6e8', 'diamond', '#ffa3ca'],
    ['坦桑石币',   '乞力马扎罗','#4d4dff', '#1d1b87', '#b8beff', 'diamond', '#7575ff'],
    ['祖母绿币',   '哥伦比亚', '#0ec45a', '#06662c', '#9effc4', 'crown',   '#2ee67a'],
    ['矢车菊蓝宝', '克什米尔', '#2266ff', '#0c2b8a', '#adccff', 'crown',   '#4d88ff'],
    ['鸽血红宝币', '缅甸红宝', '#f51d47', '#820820', '#ffa3b5', 'crown',   '#ff4d6d'],
    ['金绿猫眼币', '灵光猫眼', '#c8db24', '#6b750a', '#ffffb5', 'diamond', '#dff04d'],
    // 纪元 V：稀世名钻与神话秘金属 (Lv.33 - Lv.40: 1.85Qa -> 4.05Qi)
    ['亚历山大币', '昼绿夜红', '#1fbf9c', '#c72468', '#b8fff0', 'diamond', '#f04d91'],
    ['帕拉伊巴币', '电光碧玺', '#00f0e0', '#067d82', '#c4fffb', 'crown',   '#52fff5'],
    ['无瑕白钻币', '极净冰钻', '#78f2ff', '#268fa6', '#ffffff', 'crown',   '#b8f9ff'],
    ['艳彩金钻币', '浓彩黄钻', '#ffe019', '#b88400', '#ffffff', 'crown',   '#ffeb66'],
    ['阿盖尔粉钻', '稀世仙粉', '#ff66b5', '#9e1c5f', '#ffe0f0', 'crown',   '#ff94cc'],
    ['深海蓝钻币', '希望蓝钻', '#1f8fff', '#09438a', '#cce8ff', 'crown',   '#59adff'],
    ['血色红钻币', '传奇红钻', '#ff1a3c', '#ffd026', '#ffc2cc', 'crown',   '#ff526c'],
    ['黑曜金钻币', '鎏金黑钻', '#241e33', '#ffcc24', '#ffe885', 'crown',   '#ffd447'],
    // 纪元 VI：星宇本源与创世圣物 (Lv.41 - Lv.48: 12.2Qi -> 26.6AA)
    ['月光秘银币', '精灵秘银', '#75ffdf', '#1e8078', '#ffffff', 'star',    '#9effe8'],
    ['山铜圣币',   '亚特兰蒂斯','#ff7b24', '#ffd629', '#fff3ad', 'crown',   '#ff9c4d'],
    ['星陨精金币', '不朽精金', '#3d5278', '#52f7ff', '#d6fcff', 'crown',   '#6ef9ff'],
    ['炽焰龙晶币', '古龙炎晶', '#ff4719', '#ffe029', '#fff7b8', 'crown',   '#ff7738'],
    ['极光以太币', '天穹以太', '#47ffb8', '#595cff', '#ffffff', 'star',    '#80ffd4'],
    ['星云核心币', '创生星云', '#6c47ff', '#38f2ff', '#ffffff', 'star',    '#9980ff'],
    ['奇点暗晶币', '视界奇点', '#171324', '#ff52e6', '#75fbff', 'crown',   '#ff75eb'],
    ['永恒创世币', '万界神金', '#ff52e8', '#ffe024', '#ffffff', 'crown',   '#ffa8f5']
  ];

  const COIN_TIERS = [null];
  for (let idx = 0; idx < RAW_TIER_SPECS.length; idx++) {
    const sp = RAW_TIER_SPECS[idx];
    const t = idx + 1;
    COIN_TIERS.push({
      tier: t,
      name: sp[0],
      mat: sp[1],
      base: Math.pow(3, idx), // Exact 1, 3, 9, 27, 81, 243, 729...
      fill: sp[2],
      rim: sp[3],
      shine: sp[4],
      motif: sp[5],
      trail: sp[6]
    });
  }

  /* =========================================================================
   * 4. DISTINCT CONTAINER SHAPES & DENSE ZERO-GAP PADDLE GENERATOR PER STAGE
   * ========================================================================= */
  // Helper: Subdivide wall segments into snug, edge-to-edge contiguous paddles
  function subdivideSegmentToPaddles(ax, ay, bx, by, count, boost, endTrim) {
    const list = [];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    // Inward normal for CCW polyline (TopLeft -> Bottom -> TopRight): (-dy, dx) / len?
    // Let's verify: TopLeft(56,286) -> BotLeft(108,584): dx=+52, dy=+298.
    // Inward is +x (rightward): (+dy, -dx) = (+298, -52) -> points right & slightly up! Correct!
    const inx = dy / len;
    const iny = -dx / len;
    const OFFSET = 5.5;
    const trimT = (endTrim !== undefined ? endTrim : 1.5) / len;

    for (let k = 0; k < count; k++) {
      const t0 = (k / count) + trimT;
      const t1 = ((k + 1) / count) - trimT;
      const wx1 = ax + dx * t0;
      const wy1 = ay + dy * t0;
      const wx2 = ax + dx * t1;
      const wy2 = ay + dy * t1;
      list.push({
        x1: wx1 + inx * OFFSET,
        y1: wy1 + iny * OFFSET,
        x2: wx2 + inx * OFFSET,
        y2: wy2 + iny * OFFSET,
        mountX: (wx1 + wx2) * 0.5,
        mountY: (wy1 + wy2) * 0.5,
        nx: inx,
        ny: iny,
        boost: boost || 490,
        doubleSided: false
      });
    }
    return list;
  }

  function buildStageGeometry(shapeKey) {
    let pts = [];
    let initialPaddleCount = 1;
    let paddles = [];

    if (shapeKey === 'u_trough') {
      // Stage 1: Classic Deep U-Trough — 100% edge-to-edge bottom + 10 tightly tiled wall paddles + 2 inner bumpers
      pts = [
        { x: 56,  y: 286 },
        { x: 106, y: 584 },
        { x: 326, y: 584 },
        { x: 376, y: 286 }
      ];
      // Floor subdivided into 1 seamless full-span bottom paddle (zero left/right corner gap!)
      const floorP = subdivideSegmentToPaddles(106, 584, 326, 584, 1, 500, 1.0);
      // Left wall (top->bottom) & Right wall (bottom->top), 5 dense contiguous paddles per side!
      const leftWall = subdivideSegmentToPaddles(56, 286, 106, 584, 6, 475, 0.9).reverse(); // bottom-up, super dense!
      const rightWall = subdivideSegmentToPaddles(326, 584, 376, 286, 6, 475, 0.9); // bottom-up, super dense!

      paddles.push(floorP[0]);
      for (let i = 0; i < 6; i++) {
        paddles.push(rightWall[i]);
        paddles.push(leftWall[i]);
      }
      // Internal cross-bumpers after full perimeter is 100% carpeted
      paddles.push({ x1: 168, y1: 462, x2: 264, y2: 462, mountX: 216, mountY: 472, nx: 0, ny: -1, boost: 460, doubleSided: true });
      paddles.push({ x1: 136, y1: 374, x2: 296, y2: 374, mountX: 216, mountY: 384, nx: 0, ny: -1, boost: 450, doubleSided: true });
      initialPaddleCount = 1;

    } else if (shapeKey === 'diamond_funnel') {
      // Stage 2: Faceted Octagonal Diamond Funnel
      pts = [
        { x: 46,  y: 284 },
        { x: 80,  y: 386 },
        { x: 80,  y: 494 },
        { x: 148, y: 586 },
        { x: 284, y: 586 },
        { x: 352, y: 494 },
        { x: 352, y: 386 },
        { x: 386, y: 284 }
      ];
      const floorP = subdivideSegmentToPaddles(148, 586, 284, 586, 1, 505, 1.0);
      const lowL = subdivideSegmentToPaddles(80, 494, 148, 586, 2, 485, 1.0).reverse();
      const lowR = subdivideSegmentToPaddles(284, 586, 352, 494, 2, 485, 1.0);
      const midL = subdivideSegmentToPaddles(80, 386, 80, 494, 2, 470, 1.0).reverse();
      const midR = subdivideSegmentToPaddles(352, 494, 352, 386, 2, 470, 1.0);
      const topL = subdivideSegmentToPaddles(46, 284, 80, 386, 2, 460, 1.0).reverse();
      const topR = subdivideSegmentToPaddles(352, 386, 386, 284, 2, 460, 1.0);

      paddles.push(floorP[0]);
      [ [lowR, lowL], [midR, midL], [topR, topL] ].forEach(pair => {
        for (let i = 0; i < pair[0].length; i++) {
          paddles.push(pair[0][i]);
          paddles.push(pair[1][i]);
        }
      });
      initialPaddleCount = 1;

    } else if (shapeKey === 'stepped_vat') {
      // Stage 3: Stepped Reactor Vat (dual horizontal cascade shelves + deep pit!)
      pts = [
        { x: 48,  y: 284 },
        { x: 64,  y: 432 },
        { x: 132, y: 444 },
        { x: 142, y: 586 },
        { x: 290, y: 586 },
        { x: 300, y: 444 },
        { x: 368, y: 432 },
        { x: 384, y: 284 }
      ];
      const floorP = subdivideSegmentToPaddles(142, 586, 290, 586, 1, 510, 1.0);
      const pitL = subdivideSegmentToPaddles(132, 444, 142, 586, 2, 480, 1.0).reverse();
      const pitR = subdivideSegmentToPaddles(290, 586, 300, 444, 2, 480, 1.0);
      const stepL = subdivideSegmentToPaddles(64, 432, 132, 444, 1, 490, 1.0);
      const stepR = subdivideSegmentToPaddles(300, 444, 368, 432, 1, 490, 1.0);
      const upL = subdivideSegmentToPaddles(48, 284, 64, 432, 3, 465, 1.0).reverse();
      const upR = subdivideSegmentToPaddles(368, 432, 384, 284, 3, 465, 1.0);

      paddles.push(floorP[0]);
      paddles.push(pitR[0], pitL[0], pitR[1], pitL[1]);
      paddles.push(stepR[0], stepL[0]);
      for (let i = 0; i < 3; i++) {
        paddles.push(upR[i], upL[i]);
      }
      initialPaddleCount = 1;

    } else if (shapeKey === 'curved_bowl') {
      // Stage 4: Parabolic Centrifuge Bowl (9-chord smooth industrial arc!)
      pts = [
        { x: 46,  y: 284 },
        { x: 58,  y: 384 },
        { x: 86,  y: 472 },
        { x: 132, y: 546 },
        { x: 174, y: 584 },
        { x: 258, y: 584 },
        { x: 300, y: 546 },
        { x: 346, y: 472 },
        { x: 374, y: 384 },
        { x: 386, y: 284 }
      ];
      const floorP = subdivideSegmentToPaddles(174, 584, 258, 584, 1, 505, 0.8);
      const segsL = [
        subdivideSegmentToPaddles(132, 546, 174, 584, 1, 495, 0.8)[0],
        ...subdivideSegmentToPaddles(86, 472, 132, 546, 2, 485, 0.8).reverse(),
        ...subdivideSegmentToPaddles(58, 384, 86, 472, 2, 475, 0.8).reverse(),
        ...subdivideSegmentToPaddles(46, 284, 58, 384, 2, 465, 0.8).reverse()
      ];
      const segsR = [
        subdivideSegmentToPaddles(258, 584, 300, 546, 1, 495, 0.8)[0],
        ...subdivideSegmentToPaddles(300, 546, 346, 472, 2, 485, 0.8),
        ...subdivideSegmentToPaddles(346, 472, 374, 384, 2, 475, 0.8),
        ...subdivideSegmentToPaddles(374, 384, 386, 284, 2, 465, 0.8)
      ];
      paddles.push(floorP[0]);
      for (let i = 0; i < segsR.length; i++) {
        paddles.push(segsR[i], segsL[i]);
      }
      initialPaddleCount = 1;

    } else if (shapeKey === 'w_twin_valley') {
      // Stage 5: W-Shaped Twin-Valley Resonance Chamber (BOTH valley floors start covered!)
      pts = [
        { x: 50,  y: 284 },
        { x: 84,  y: 584 },
        { x: 168, y: 584 },
        { x: 216, y: 516 },
        { x: 264, y: 584 },
        { x: 348, y: 584 },
        { x: 382, y: 284 }
      ];
      const floorL = subdivideSegmentToPaddles(84, 584, 168, 584, 1, 505, 0.8)[0];
      const floorR = subdivideSegmentToPaddles(264, 584, 348, 584, 1, 505, 0.8)[0];
      const ridgeL = subdivideSegmentToPaddles(168, 584, 216, 516, 1, 495, 0.8)[0];
      const ridgeR = subdivideSegmentToPaddles(216, 516, 264, 584, 1, 495, 0.8)[0];
      const outerL = subdivideSegmentToPaddles(50, 284, 84, 584, 5, 475, 1.0).reverse();
      const outerR = subdivideSegmentToPaddles(348, 584, 382, 284, 5, 475, 1.0);

      paddles.push(floorL, floorR); // Both floors start active so zero floor gap!
      paddles.push(ridgeL, ridgeR);
      for (let i = 0; i < 5; i++) {
        paddles.push(outerR[i], outerL[i]);
      }
      initialPaddleCount = 2;

    } else {
      // Stage 6: Hourglass Pinch Furnace
      pts = [
        { x: 50,  y: 284 },
        { x: 122, y: 422 },
        { x: 92,  y: 514 },
        { x: 118, y: 586 },
        { x: 314, y: 586 },
        { x: 340, y: 514 },
        { x: 310, y: 422 },
        { x: 382, y: 284 }
      ];
      const floorP = subdivideSegmentToPaddles(118, 586, 314, 586, 2, 510, 0.8);
      const lowL = subdivideSegmentToPaddles(92, 514, 118, 586, 1, 495, 0.8);
      const lowR = subdivideSegmentToPaddles(314, 586, 340, 514, 1, 495, 0.8);
      const flareL = subdivideSegmentToPaddles(122, 422, 92, 514, 2, 485, 0.8).reverse();
      const flareR = subdivideSegmentToPaddles(340, 514, 310, 422, 2, 485, 0.8);
      const topL = subdivideSegmentToPaddles(50, 284, 122, 422, 3, 475, 0.8).reverse();
      const topR = subdivideSegmentToPaddles(310, 422, 382, 284, 3, 475, 0.8);

      paddles.push(floorP[0], floorP[1]);
      paddles.push(lowR[0], lowL[0]);
      for (let i = 0; i < 2; i++) paddles.push(flareR[i], flareL[i]);
      for (let i = 0; i < 3; i++) paddles.push(topR[i], topL[i]);
      initialPaddleCount = 2;
    }

    // Compute outward-offset beam centerline (12px outward from innerPts) for authentic thick steel wall rendering
    const beamPts = computeOutwardPolyline(pts, 12);

    return {
      innerPts: pts,
      beamPts: beamPts,
      paddles: paddles,
      initialPaddleCount: initialPaddleCount
    };
  }

  function computeOutwardPolyline(pts, offsetDist) {
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      let nxSum = 0, nySum = 0;
      if (i > 0) {
        const dx = pts[i].x - pts[i - 1].x;
        const dy = pts[i].y - pts[i - 1].y;
        const len = Math.hypot(dx, dy) || 1;
        // Outward normal is opposite of inward (+dy, -dx) -> (-dy, +dx)
        nxSum += -dy / len;
        nySum += dx / len;
      }
      if (i < n - 1) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const len = Math.hypot(dx, dy) || 1;
        nxSum += -dy / len;
        nySum += dx / len;
      }
      const nLen = Math.hypot(nxSum, nySum) || 1;
      const bx = nxSum / nLen;
      const by = nySum / nLen;
      // Miter scale clamped to 1.35 so sharp corners stay crisp
      let scale = 1.0;
      if (i > 0 && i < n - 1) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const len = Math.hypot(dx, dy) || 1;
        const segOutX = -dy / len;
        const segOutY = dx / len;
        const dot = Math.max(0.68, bx * segOutX + by * segOutY);
        scale = Math.min(1.35, 1 / dot);
      }
      out.push({
        x: pts[i].x + bx * offsetDist * scale,
        y: pts[i].y + by * offsetDist * scale
      });
    }
    return out;
  }

  // Stage Configurations (Stage 1 Target = 200K! 6 distinct container shapes, scaling infinitely across stages!)
  const STAGES = [
    { id: 1,  name: '经典深斗舱',       shape: 'u_trough',       target: 200000,         gemReward: 30, hexReward: 2, coinBase: 5,        mergeBase: 8,        paddleBase: 18 },
    { id: 2,  name: '折角菱形漏斗舱',   shape: 'diamond_funnel', target: 1800000,        gemReward: 35, hexReward: 2, coinBase: 80,       mergeBase: 110,      paddleBase: 450 },
    { id: 3,  name: '双阶梯聚能釜',     shape: 'stepped_vat',    target: 16000000,       gemReward: 45, hexReward: 3, coinBase: 420,      mergeBase: 550,      paddleBase: 3200 },
    { id: 4,  name: '弧形离心圆碗舱',   shape: 'curved_bowl',    target: 150000000,      gemReward: 60, hexReward: 3, coinBase: 2400,     mergeBase: 3000,     paddleBase: 22000 },
    { id: 5,  name: 'W型双谷共振舱',    shape: 'w_twin_valley',  target: 1400000000,     gemReward: 80, hexReward: 4, coinBase: 15000,    mergeBase: 18000,    paddleBase: 160000 },
    { id: 6,  name: '沙漏增压熔炉',     shape: 'hourglass',      target: 13000000000,    gemReward: 100,hexReward: 5, coinBase: 90000,    mergeBase: 110000,   paddleBase: 1200000 },
    { id: 7,  name: '深渊重型深斗舱',   shape: 'u_trough',       target: 120000000000,   gemReward: 120,hexReward: 5, coinBase: 600000,   mergeBase: 750000,   paddleBase: 9000000 },
    { id: 8,  name: '超导菱形聚变舱',   shape: 'diamond_funnel', target: 1100000000000,  gemReward: 140,hexReward: 6, coinBase: 4500000,  mergeBase: 5500000,  paddleBase: 70000000 },
    { id: 9,  name: '多级阶梯裂变釜',   shape: 'stepped_vat',    target: 10000000000000, gemReward: 160,hexReward: 6, coinBase: 35000000, mergeBase: 42000000, paddleBase: 550000000 },
    { id: 10, name: '天穹引力离心碗',   shape: 'curved_bowl',    target: 95000000000000, gemReward: 180,hexReward: 7, coinBase: 280000000,mergeBase: 340000000,paddleBase: 4500000000 },
    { id: 11, name: '双星共振W熔舱',    shape: 'w_twin_valley',  target: 900000000000000,gemReward: 200,hexReward: 8, coinBase: 2200000000,mergeBase: 2700000000,paddleBase: 36000000000 },
    { id: 12, name: '次元沙漏锻神炉',   shape: 'hourglass',      target: 8500000000000000,gemReward:250,hexReward: 9, coinBase: 18000000000,mergeBase:22000000000,paddleBase:300000000000 }
  ];

  const STAGE_GEOMETRIES = STAGES.map(st => buildStageGeometry(st.shape));

  // Skill Tree Nodes (Unlocked ONLY after clearing Stage 1!)
  const SKILL_NODES = [
    { id: 'val_1',    x: 224, y: 560, cost: 1, parent: null,      icon: 'coin_up',     title: '硬币价值 I',   desc: '所有硬币收益提高 <span class="hl-green">+25%</span>。' },
    { id: 'grav_1',   x: 108, y: 560, cost: 1, parent: 'val_1',   icon: 'coin_bolt',   title: '重力加速 I',   desc: '硬币传送与弹跳速度提高 <span class="hl-green">+18%</span>。' },
    { id: 'bounce_1', x: 224, y: 452, cost: 1, parent: 'val_1',   icon: 'paddle_cash', title: '弹跳加成 I',   desc: '每次撞击弹板额外获得 <span class="hl-green">+30%</span> 收益。' },
    { id: 'disc_1',   x: 340, y: 452, cost: 1, parent: 'bounce_1',icon: 'discount',    title: '铸币折扣 I',   desc: '添加硬币与合并花费降低 <span class="hl-green">-18%</span>。' },
    { id: 'crit_1',   x: 224, y: 344, cost: 1, parent: 'bounce_1',icon: 'crit_star',   title: '暴击弹跳 I',   desc: '撞击弹板有 <span class="hl-green">15%</span> 概率触发 <span class="hl-green">3倍</span> 收益。' },
    { id: 'auto_sp',  x: 108, y: 344, cost: 2, parent: 'crit_1',  icon: 'conveyor',    title: '自动供币器',   desc: '每 <span class="hl-green">9秒</span> 免费从硬币机运出 1 枚当前购币品质硬币。' },
    { id: 'val_2',    x: 224, y: 236, cost: 2, parent: 'crit_1',  icon: 'coin_up',     title: '硬币价值 II',  desc: '所有硬币收益额外提高 <span class="hl-green">+50%</span>。' },
    { id: 'lucky_lv2',x: 108, y: 236, cost: 2, parent: 'val_2',   icon: 'copper_plus', title: '高阶锻造',     desc: '添加硬币有 <span class="hl-green">25%</span> 概率直接比当前购币品质 <span class="hl-green">高一阶</span>。' },
    { id: 'auto_mrg', x: 340, y: 236, cost: 2, parent: 'val_2',   icon: 'merge_gear',  title: '智能合并器',   desc: '解锁主界面 <span class="hl-green">自动合并</span> 开关（优先最高级）。' },
    { id: 'val_3',    x: 224, y: 128, cost: 3, parent: 'val_2',   icon: 'crown_coin',  title: '点石成金',     desc: '所有硬币最终收益乘以 <span class="hl-green">×2.0</span>。' }
  ];

  /* =========================================================================
   * 5. STATE & PERSISTENCE (PURE 0 RESOURCES + SINGLE +1 COIN AT START!)
   * ========================================================================= */
  const SAVE_KEY = 'coin_bounce_merge_v2';

  function createInitialState() {
    return {
      stageId: 1,
      maxClearedStage: 0, // < 1 means Shop & Talent Tree are LOCKED!
      stageEarned: 0,
      milestoneMask: 0,
      cash: 0,            // Starts strictly at 0!
      gems: 0,            // Starts strictly at 0!
      hexTokens: 0,       // Starts strictly at 0!
      coinBuyCount: 0,
      mergeBuyCount: 0,
      extraPaddlesBought: 0,
      ownedSkills: [],    // Empty until Stage 1 is cleared!
      discoveredTiers: [1],
      claimedCodexTiers: [],
      freeGemClaimsLeft: 3,
      signedDays: 0,
      signedToday: false,
      autoMergeOn: false,
      frenzySec: 0,
      wsMagnet: false,
      wsTwin: false,
      wsWallIncome: false,
      stats: {
        coinsBought: 0,
        mergesDone: 0,
        bounces: 0,
        recycled: 0
      },
      claimedQuests: {},
      savedCoins: [1]     // Strictly ONE single +1 coin at start!
    };
  }

  let state = createInitialState();

  function isStage1Cleared() {
    return state.maxClearedStage >= 1 || state.stageId >= 2;
  }

  function getStageIdx() {
    return (Math.max(1, state.stageId) - 1) % STAGES.length;
  }

  function getStageCfg() {
    if (state.stageId <= STAGES.length) {
      return STAGES[Math.max(0, state.stageId - 1)];
    }
    const baseSt = STAGES[getStageIdx()];
    const extra = state.stageId - STAGES.length;
    const mult = Math.pow(9.5, extra);
    return {
      id: state.stageId,
      name: baseSt.name + '·极',
      shape: baseSt.shape,
      target: baseSt.target * mult,
      gemReward: baseSt.gemReward + extra * 25,
      hexReward: baseSt.hexReward + Math.floor(extra / 2),
      coinBase: baseSt.coinBase * mult,
      mergeBase: baseSt.mergeBase * mult,
      paddleBase: baseSt.paddleBase * mult
    };
  }

  function getStageGeom() {
    return STAGE_GEOMETRIES[getStageIdx()];
  }

  function getActivePaddleCount() {
    const geom = getStageGeom();
    return Math.min(geom.paddles.length, geom.initialPaddleCount + state.extraPaddlesBought);
  }

  function saveState() {
    try {
      const allTiers = [];
      coins.forEach(c => { if (!c.merging) allTiers.push(c.tier); });
      mergeAnims.forEach(ma => { allTiers.push(ma.newTier); });
      conveyorQueue.forEach(item => allTiers.push(item.tier));
      conveyorCoins.forEach(cc => allTiers.push(cc.tier));
      state.savedCoins = allTiers.length > 0 ? allTiers : [1];
      TideGame.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function loadState() {
    try {
      const raw = TideGame.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.cash === 'number') {
          state = Object.assign(createInitialState(), parsed);
          state.stats = Object.assign({ coinsBought: 0, mergesDone: 0, bounces: 0, recycled: 0 }, parsed.stats || {});
          state.claimedQuests = parsed.claimedQuests || {};
        }
      }
    } catch (e) {}
  }

  /* =========================================================================
   * 6. LIVE ENTITIES, ECONOMY FORMULAS & HIGHEST-TIER-FIRST MERGE
   * ========================================================================= */
  let coins = [];
  let conveyorQueue = []; // { tier, recycled }
  let conveyorCoins = [];
  let conveyorSpawnCooldown = 0;
  let recycleFlashTimer = 0;
  let autoSpawnTimer = 0;
  let autoMergeTimer = 0;
  let floatTexts = [];
  let mergeBanners = [];
  let particles = [];
  let mergeAnims = [];
  let paddleAnimCompress = new Array(24).fill(0);
  let nextCoinUid = 1;

  function smartRoundCost(n) {
    if (n < 30) return Math.max(1, Math.round(n));
    if (n < 200) return Math.round(n / 2) * 2;
    return Math.round(n / 5) * 5;
  }

  function hasSkill(id) {
    return state.ownedSkills.indexOf(id) !== -1;
  }

  function getDiscountMult() {
    return hasSkill('disc_1') ? 0.82 : 1.0;
  }

  function getMaxDiscoveredTier() {
    if (!state.discoveredTiers || state.discoveredTiers.length === 0) return 1;
    let m = 1;
    for (let i = 0; i < state.discoveredTiers.length; i++) {
      if (state.discoveredTiers[i] > m) m = state.discoveredTiers[i];
    }
    return m;
  }

  // Exact Purchase Quality Upgrade Rule:
  // Before Lv.6 (243): buy Lv.1 (+1).
  // Unlock Lv.6 (+243) -> buy Lv.2 (+3); unlock Lv.7 (+729) -> buy Lv.3 (+9); unlock Lv.k -> buy Lv.(k - 4)!
  function getBasePurchaseTier() {
    const maxT = getMaxDiscoveredTier();
    return Math.min(COIN_TIERS.length - 1, Math.max(1, maxT - 4));
  }

  // Keep the first coin and the first merge. Phase the premium out in stage one.
  function setupCost(n){
    return state.stageId===1?1+.32*Math.min(1,n/4)*Math.min(1,Math.max(0,(24-n)/16)):1;
  }
  function getCoinCost() {
    const st = getStageCfg();
    const n = state.coinBuyCount;
    const buyTier = getBasePurchaseTier();
    const tierAnchor = buyTier > 1 ? (COIN_TIERS[buyTier].base * 4.5) : 0;
    const base = Math.max(st.coinBase, tierAnchor);
    return smartRoundCost(base * (1 + 0.20 * n) * Math.pow(1.038, Math.min(140, n)) * getDiscountMult()*setupCost(n));
  }

  function getMergeCost() {
    const st = getStageCfg();
    const n = state.mergeBuyCount;
    const buyTier = getBasePurchaseTier();
    const tierAnchor = buyTier > 1 ? (COIN_TIERS[buyTier].base * 6.5) : 0;
    const base = Math.max(st.mergeBase, tierAnchor);
    return smartRoundCost(base * (1 + 0.22 * n) * Math.pow(1.040, Math.min(140, n)) * getDiscountMult()*setupCost(n));
  }

  function getPaddleCost() {
    const st = getStageCfg();
    const geom = getStageGeom();
    const maxExtra = geom.paddles.length - geom.initialPaddleCount;
    if (state.extraPaddlesBought >= maxExtra) return null;
    return smartRoundCost(st.paddleBase * Math.pow(1.92, state.extraPaddlesBought));
  }

  function calcBounceIncome(tier, isCrit, multOverride) {
    const info = COIN_TIERS[tier] || COIN_TIERS[1];
    let mult = 1.0;
    if (hasSkill('val_1')) mult *= 1.25;
    if (hasSkill('bounce_1')) mult *= 1.30;
    if (hasSkill('val_2')) mult *= 1.50;
    if (hasSkill('val_3')) mult *= 2.0;
    if (state.frenzySec > 0) mult *= 2.0;
    if (isCrit) mult *= 3.0;
    if (multOverride) mult *= multOverride;
    return Math.max(1, Math.round(info.base * mult));
  }

  const BIG_UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'AA', 'AB', 'AC', 'AD'];
  function formatBigNum(n) {
    if (!isFinite(n) || n < 0) return '0';
    if (n < 10000) return String(Math.floor(n));
    let unitIdx = 0;
    let val = n;
    while (val >= 1000 && unitIdx < BIG_UNITS.length - 1) {
      val /= 1000;
      unitIdx++;
    }
    const digits = val >= 100 ? 0 : 1;
    return val.toFixed(digits).replace(/\.0$/, '') + BIG_UNITS[unitIdx];
  }

  // PRIORITY RULE: Highest-tier mergeable pair ALWAYS merges first!
  function findMergeablePair() {
    const buckets = {};
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      if (c.merging || c.escaped || c.tier >= COIN_TIERS.length - 1) continue;
      if (!buckets[c.tier]) buckets[c.tier] = [];
      buckets[c.tier].push(c);
    }
    // Sort DESCENDING (b - a) so highest-level coins merge first!
    const tiers = Object.keys(buckets).map(Number).sort((a, b) => b - a);
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      if (buckets[t].length >= 2) {
        return { tier: t, c1: buckets[t][0], c2: buckets[t][1] };
      }
    }
    return null;
  }

  function spawnCoinInHopper(tier, x, y, vx, vy) {
    const clampedTier = Math.min(COIN_TIERS.length - 1, Math.max(1, tier));
    const c = {
      uid: nextCoinUid++,
      tier: clampedTier,
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      r: COIN_RADIUS,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpeed: (4.5 + Math.random() * 3.5) * (Math.random() < 0.5 ? 1 : -1),
      angle: (Math.random() - 0.5) * 0.5,
      trail: [],
      paddleCd: {},
      wallCd: 0,
      merging: false,
      escaped: false
    };
    coins.push(c);
    registerDiscovery(c.tier);
    return c;
  }

  function enqueueCoinOnConveyor(tier, isRecycled) {
    conveyorQueue.push({ tier: tier || 1, recycled: Boolean(isRecycled) });
    if (isRecycled) {
      recycleFlashTimer = 0.7;
    } else {
      registerDiscovery(tier || 1);
    }
  }

  function promoteObsoleteCoins(minTier) {
    if (minTier <= 1) return;
    coins.forEach(c => {
      if (!c.merging && c.tier < minTier) {
        c.tier = minTier;
        spawnBurst(c.x, c.y, COIN_TIERS[minTier].fill, 6);
      }
    });
    conveyorCoins.forEach(cc => {
      if (cc.tier < minTier) cc.tier = minTier;
    });
    conveyorQueue.forEach(q => {
      if (q.tier < minTier) q.tier = minTier;
    });
  }

  function registerDiscovery(tier) {
    if (state.discoveredTiers.indexOf(tier) === -1) {
      const prevBuyTier = getBasePurchaseTier();
      state.discoveredTiers.push(tier);
      const newBuyTier = getBasePurchaseTier();
      const info = COIN_TIERS[tier];

      if (newBuyTier > prevBuyTier) {
        promoteObsoleteCoins(newBuyTier);
        const buyInfo = COIN_TIERS[newBuyTier];
        if (isStage1Cleared()) state.hexTokens += 1;
        showToast('突破【' + info.name + '】! 购币品质升至 ' + buyInfo.name + ' (+$' + formatBigNum(buyInfo.base) + ')');
      } else if (isStage1Cleared()) {
        state.hexTokens += 1;
        showToast('新货币解锁：【' + info.name + '】($' + formatBigNum(info.base) + ') +1 天赋币!');
      } else {
        showToast('新货币解锁：【' + info.name + '】(基础弹跳 +$' + formatBigNum(info.base) + ')');
      }
    }
  }

  /* =========================================================================
   * 7. SAFE SINGLE-CLICK GUARD & TOAST HELPERS
   * ========================================================================= */
  let modalOpenedAt = 0;
  let lastClickTime = 0;

  function bindSafeClick(el, handler) {
    if (!el) return;
    el.addEventListener('click', function (ev) {
      ev.stopPropagation();
      Sound.unlock();
      const now = performance.now();
      if (now - lastClickTime < 85) return;
      lastClickTime = now;
      handler(ev);
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast-banner');
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  /* =========================================================================
   * 8. CORE GAMEPLAY ACTIONS (ADD DENSE PADDLE, ADD COIN, MERGE, STAGE CLEAR)
   * ========================================================================= */
  function handleAddPaddle() {
    const cost = getPaddleCost();
    if (cost === null) {
      showToast('当前容器所有密集弹板已全部铺满!');
      return;
    }
    if (state.cash < cost) {
      showToast('资金不足，还差 $' + formatBigNum(cost - state.cash));
      return;
    }
    state.cash -= cost;
    state.extraPaddlesBought += 1;
    const geom = getStageGeom();
    const slot = geom.paddles[getActivePaddleCount() - 1];
    if (slot) {
      spawnBurst((slot.x1 + slot.x2) * 0.5, (slot.y1 + slot.y2) * 0.5, '#ffd339', 16);
    }
    Sound.playBuy();
    refreshUI();
    saveState();
  }

  function handleAddCoin() {
    const cost = getCoinCost();
    if (state.cash < cost) {
      showToast('资金不足，还差 $' + formatBigNum(cost - state.cash));
      return;
    }
    const totalCount = coins.length + conveyorCoins.length + conveyorQueue.length + mergeAnims.length * 2;
    if (totalCount >= 38) {
      showToast('容器内硬币已满，请先合并高阶硬币!');
      return;
    }
    state.cash -= cost;
    state.coinBuyCount += 1;
    state.stats.coinsBought += 1;

    let spawnTier = getBasePurchaseTier();
    if (hasSkill('lucky_lv2') && Math.random() < 0.25) {
      spawnTier = Math.min(COIN_TIERS.length - 1, spawnTier + 1);
    }
    enqueueCoinOnConveyor(spawnTier, false);

    if (state.wsTwin && Math.random() < 0.25) {
      enqueueCoinOnConveyor(spawnTier, false);
      showToast('双轨传送触发：额外+1枚硬币!');
    }

    Sound.playSpawn();
    refreshUI();
    saveState();
  }

  function handleMerge(isAuto) {
    const pair = findMergeablePair();
    if (!pair) {
      if (!isAuto) showToast('需要容器内有 2 枚同级硬币才能合并');
      return false;
    }
    const cost = getMergeCost();
    if (state.cash < cost) {
      if (!isAuto) showToast('资金不足，需要 $' + formatBigNum(cost));
      return false;
    }

    state.cash -= cost;
    state.mergeBuyCount += 1;
    state.stats.mergesDone += 1;
    if(!isAuto)TideGame.progress('merge');

    const c1 = pair.c1;
    const c2 = pair.c2;
    c1.merging = true;
    c2.merging = true;

    const targetX = Math.max(138, Math.min(294, (c1.x + c2.x) * 0.5));
    const targetY = Math.max(300, Math.min(435, (c1.y + c2.y) * 0.5 - 24));

    mergeAnims.push({
      c1: c1,
      c2: c2,
      s1x: c1.x, s1y: c1.y,
      s2x: c2.x, s2y: c2.y,
      tx: targetX,
      ty: targetY,
      newTier: pair.tier + 1,
      t: 0,
      dur: 0.26
    });

    Sound.playBuy();
    refreshUI();
    saveState();
    return true;
  }

  function awardCashAndProgress(amount, x, y, isCrit) {
    earned += amount;
    state.cash += amount;
    state.stageEarned += amount;

    floatTexts.push({
      text: '+$' + formatBigNum(amount) + (isCrit ? '!' : ''),
      x: x + (Math.random() - 0.5) * 10,
      y: y - 8,
      vy: -44,
      alpha: 1.0,
      life: 0,
      maxLife: 0.82,
      color: isCrit ? '#ffe138' : '#3bf554',
      big: isCrit
    });

    const st = getStageCfg();
    // Only award intermediate Hex Tokens once Talent Tree is unlocked (Stage 2+)
    if (isStage1Cleared()) {
      const ratio = state.stageEarned / st.target;
      if (ratio >= 0.45 && !(state.milestoneMask & 1)) {
        state.milestoneMask |= 1;
        state.hexTokens += 1;
        showToast('关卡进度过半：获得 +1 六角天赋币!');
      }
    }

    if (state.stageEarned >= st.target) {
      advanceStage();
    }
  }

  function advanceStage() {
    const st = getStageCfg();
    const wasFirstClear = !isStage1Cleared();
    state.gems += st.gemReward;
    state.hexTokens += st.hexReward;
    state.maxClearedStage = Math.max(state.maxClearedStage, state.stageId);
    Sound.playStageClear();

    // Collect all existing coins (preserving player's hard-earned high-tier coins!) and feed them via coin machine into the new stage container!
    const carryTiers = [];
    coins.forEach(c => { if (!c.merging) carryTiers.push(c.tier); });
    mergeAnims.forEach(ma => carryTiers.push(ma.newTier));
    conveyorCoins.forEach(cc => carryTiers.push(cc.tier));
    conveyorQueue.forEach(item => carryTiers.push(item.tier));
    if (carryTiers.length === 0) carryTiers.push(1);

    const clearedId = state.stageId;
    state.stageId += 1;
    state.stageEarned = 0;
    state.milestoneMask = 0;
    state.extraPaddlesBought = 0;
    state.coinBuyCount = Math.max(0, Math.floor(state.coinBuyCount * 0.25));
    state.mergeBuyCount = Math.max(0, Math.floor(state.mergeBuyCount * 0.25));

    coins = [];
    mergeAnims = [];
    conveyorCoins = [];
    conveyorQueue = [];
    carryTiers.sort((a, b) => b - a).forEach(t => enqueueCoinOnConveyor(t, true));

    spawnBurst(216, 360, '#ffd339', 38);
    if (wasFirstClear) {
      showToast('🎉 通关第1关! 已解锁【天赋树】与【商店】，进入新容器!');
    } else {
      showToast('🎉 通关第' + clearedId + '关! 新容器启用，奖励 💎+' + st.gemReward + ' ⬡+' + st.hexReward);
    }
    refreshUI();
    saveState();
  }

  function spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 145;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        size: Math.random() < 0.45 ? 5 : 3.5,
        color: Math.random() < 0.32 ? '#ffffff' : color,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.32
      });
    }
  }

  /* =========================================================================
   * 9. OPEN-TOP CONTAINER PHYSICS & ESCAPED COIN MACHINE RECYCLING
   * ========================================================================= */
  function collideSegment(coin, x1, y1, x2, y2, nxHint, restitution, radiusPad) {
    const effR = coin.r + (radiusPad || 0);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 0.001) return null;
    let t = ((coin.x - x1) * dx + (coin.y - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    const rx = coin.x - cx;
    const ry = coin.y - cy;
    const dist = Math.hypot(rx, ry);
    if (dist >= effR) return null;

    let nx, ny;
    if (dist > 0.0001) {
      nx = rx / dist;
      ny = ry / dist;
    } else {
      const len = Math.sqrt(lenSq);
      nx = dy / len;
      ny = -dx / len;
    }

    if (nxHint) {
      if (nx * nxHint.x + ny * nxHint.y < 0) {
        nx = -nx;
        ny = -ny;
      }
    }

    const overlap = effR - dist;
    coin.x += nx * (overlap + 0.3);
    coin.y += ny * (overlap + 0.3);

    const vn = coin.vx * nx + coin.vy * ny;
    if (vn < 0) {
      coin.vx -= (1 + restitution) * vn * nx;
      coin.vy -= (1 + restitution) * vn * ny;
    }
    return { nx, ny, cx, cy, vn };
  }

  // Horizontal inner bounds of the container at height y (for keeping non-escaped coins inside lower walls)
  function getInnerSpanAtY(pts, y) {
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const yMin = Math.min(a.y, b.y);
      const yMax = Math.max(a.y, b.y);
      if (y >= yMin && y <= yMax && Math.abs(b.y - a.y) > 0.5) {
        const t = (y - a.y) / (b.y - a.y);
        const ix = a.x + t * (b.x - a.x);
        if (ix < minX) minX = ix;
        if (ix > maxX) maxX = ix;
      }
    }
    return minX <= maxX ? { minX, maxX } : null;
  }

  function stepPhysics(dt) {
    const speedMult = (hasSkill('grav_1') ? 1.18 : 1.0) * (state.frenzySec > 0 ? 1.25 : 1.0);
    const geom = getStageGeom();
    const innerPts = geom.innerPts;
    const beamPts = geom.beamPts;
    const paddles = geom.paddles;
    const activePaddles = getActivePaddleCount();
    const topLeft = innerPts[0];
    const topRight = innerPts[innerPts.length - 1];
    const rimY = Math.min(topLeft.y, topRight.y);

    if (state.frenzySec > 0) {
      state.frenzySec = Math.max(0, state.frenzySec - dt);
    }
    if (recycleFlashTimer > 0) {
      recycleFlashTimer = Math.max(0, recycleFlashTimer - dt);
    }

    if (hasSkill('auto_sp')) {
      autoSpawnTimer += dt;
      if (autoSpawnTimer >= 9.0) {
        autoSpawnTimer = 0;
        if (coins.length + conveyorCoins.length + conveyorQueue.length < 32) {
          enqueueCoinOnConveyor(getBasePurchaseTier(), false);
        }
      }
    }

    if (hasSkill('auto_mrg') && state.autoMergeOn) {
      autoMergeTimer += dt;
      if (autoMergeTimer >= 0.70) {
        autoMergeTimer = 0;
        handleMerge(true);
      }
    }

    // Conveyor Machine Feeder -> Moving Belt -> Drop into Open Container
    if (conveyorSpawnCooldown > 0) conveyorSpawnCooldown -= dt;
    if (conveyorQueue.length > 0 && conveyorSpawnCooldown <= 0) {
      const item = conveyorQueue.shift();
      conveyorCoins.push({
        tier: item.tier,
        recycled: item.recycled,
        x: 86,
        y: 204
      });
      conveyorSpawnCooldown = 0.28;
    }

    for (let i = conveyorCoins.length - 1; i >= 0; i--) {
      const cc = conveyorCoins[i];
      cc.x += 155 * speedMult * dt;
      if (cc.x >= 204) {
        spawnCoinInHopper(
          cc.tier,
          205,
          214,
          18 + (Math.random() - 0.45) * 58,
          28 + Math.random() * 24
        );
        conveyorCoins.splice(i, 1);
      }
    }

    // Active Merge Animations
    for (let i = mergeAnims.length - 1; i >= 0; i--) {
      const ma = mergeAnims[i];
      ma.t += dt;
      const p = Math.min(1, ma.t / ma.dur);
      const ease = 1 - Math.pow(1 - p, 2);
      ma.c1.x = ma.s1x + (ma.tx - ma.s1x) * ease;
      ma.c1.y = ma.s1y + (ma.ty - ma.s1y) * ease;
      ma.c2.x = ma.s2x + (ma.tx - ma.s2x) * ease;
      ma.c2.y = ma.s2y + (ma.ty - ma.s2y) * ease;

      if (p >= 1) {
        coins = coins.filter(c => c !== ma.c1 && c !== ma.c2);
        const newInfo = COIN_TIERS[ma.newTier] || COIN_TIERS[COIN_TIERS.length - 1];
        spawnCoinInHopper(
          ma.newTier,
          ma.tx,
          ma.ty,
          (Math.random() - 0.5) * 90,
          -140
        );
        spawnBurst(ma.tx, ma.ty, newInfo.fill, 26);
        mergeBanners.push({
          text: newInfo.name + '!',
          color: newInfo.fill,
          x: ma.tx,
          y: ma.ty - 24,
          life: 0,
          maxLife: 1.15
        });
        Sound.playMerge(ma.newTier);
        mergeAnims.splice(i, 1);
        refreshUI();
        saveState();
      }
    }

    // Decay Paddle Piston Compression
    for (let i = 0; i < paddleAnimCompress.length; i++) {
      if (paddleAnimCompress[i] > 0) {
        paddleAnimCompress[i] = Math.max(0, paddleAnimCompress[i] - dt * 26);
      }
    }

    // Sub-stepped Rigid-Body Physics
    const SUB = 4;
    const subDt = (dt * speedMult) / SUB;
    const GRAVITY = 800;
    const nowMs = performance.now();

    for (let s = 0; s < SUB; s++) {
      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        if (c.merging) continue;

        c.vy += GRAVITY * subDt;
        c.vx *= 0.9993;
        c.vy *= 0.9995;

        c.x += c.vx * subDt;
        c.y += c.vy * subDt;

        // Check if coin flew out over the open top rim!
        if (!c.escaped) {
          if (c.y <= rimY + 6 && (c.x < beamPts[0].x - 6 || c.x > beamPts[beamPts.length - 1].x + 6)) {
            c.escaped = true;
          }
        } else {
          // If an escaped coin arcs back above the mouth between the rims, re-enter container!
          if (c.y <= rimY + 2 && c.x > topLeft.x + 8 && c.x < topRight.x - 8 && c.vy > 0) {
            c.escaped = false;
          }
        }

        // Collide against Top Rounded Rim Caps (allows realistic bounce either inward OR outward over the lip!)
        [beamPts[0], beamPts[beamPts.length - 1]].forEach(cap => {
          const rx = c.x - cap.x;
          const ry = c.y - cap.y;
          const dist = Math.hypot(rx, ry);
          const minD = c.r + 13;
          if (dist > 0.001 && dist < minD) {
            const nx = rx / dist;
            const ny = ry / dist;
            c.x += nx * (minD - dist + 0.3);
            c.y += ny * (minD - dist + 0.3);
            const vn = c.vx * nx + c.vy * ny;
            if (vn < 0) {
              c.vx -= 1.72 * vn * nx;
              c.vy -= 1.72 * vn * ny;
            }
            if ((cap === beamPts[0] && c.x < cap.x - 3) || (cap !== beamPts[0] && c.x > cap.x + 3)) {
              c.escaped = true;
            }
          }
        });

        if (c.escaped) {
          // Coin is OUTSIDE the container! Deflect outward off exterior steel beam so it tumbles outside
          for (let w = 0; w < beamPts.length - 1; w++) {
            const a = beamPts[w];
            const b = beamPts[w + 1];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const outNx = -dy / len;
            const outNy = dx / len;
            collideSegment(c, a.x, a.y, b.x, b.y, { x: outNx, y: outNy }, 0.65, 11);
          }

          // Once escaped coin drops below container or off left/right screen -> recycle via Coin Machine!
          if (c.y > 642 || c.x < -20 || c.x > STAGE_W + 20) {
            const escapedTier = c.tier;
            coins.splice(i, 1);
            state.stats.recycled += 1;
            enqueueCoinOnConveyor(escapedTier, true);
            Sound.playRecycle();
            floatTexts.push({
              text: '硬币机回收!',
              x: 84,
              y: 176,
              vy: -24,
              alpha: 1.0,
              life: 0,
              maxLife: 0.9,
              color: '#5ef2ff',
              big: false
            });
            continue;
          }
        } else {
          // Coin is INSIDE the container:
          // 1) Collide with Active Dense Hazard Bouncer Paddles
          for (let pIdx = 0; pIdx < activePaddles; pIdx++) {
            const pad = paddles[pIdx];
            let pnx = pad.nx;
            let pny = pad.ny;
            if (pad.doubleSided) {
              const midY = (pad.y1 + pad.y2) * 0.5;
              pny = c.y <= midY ? -1 : 1;
              pnx = 0;
            }

            const hit = collideSegment(c, pad.x1, pad.y1, pad.x2, pad.y2, { x: pnx, y: pny }, 0.80, 3.5);
            if (hit) {
              const lastHit = c.paddleCd[pIdx] || 0;
              if (nowMs - lastHit > 70) {
                c.paddleCd[pIdx] = nowMs;
                paddleAnimCompress[pIdx] = 5.0;

                const boost = pad.boost * (0.94 + Math.random() * 0.13);
                if (pad.doubleSided) {
                  if (hit.ny <= 0) c.vy = -boost * 0.86;
                  else c.vy = Math.max(c.vy, 175);
                  c.vx += (Math.random() - 0.5) * 125;
                } else if (Math.abs(pnx) < 0.25 && pny < -0.8) {
                  // Floor horizontal paddle
                  c.vy = -boost;
                  if (state.wsMagnet) {
                    c.vx += (216 - c.x) * 0.85 + (Math.random() - 0.5) * 95;
                  } else {
                    c.vx += (Math.random() - 0.5) * 155;
                  }
                } else {
                  // Angled or vertical side-wall paddle: energetic kick inward & upward!
                  const inwardBias = state.wsMagnet ? 0.68 : 0.56;
                  c.vx = pnx * (boost * inwardBias) + (Math.random() - 0.5) * 55;
                  c.vy = Math.min(c.vy, 0) * 0.2 - boost * (0.78 + Math.max(0, -pny) * 0.18);
                }

                c.flipSpeed = (5.5 + Math.random() * 4.5) * (c.vx >= 0 ? 1 : -1);

                const isCrit = hasSkill('crit_1') && Math.random() < 0.15;
                const earned = calcBounceIncome(c.tier, isCrit, 1.0);
                state.stats.bounces += 1;
                awardCashAndProgress(earned, hit.cx, hit.cy, isCrit);
                spawnBurst(hit.cx, hit.cy, isCrit ? '#ffe138' : '#ffffff', isCrit ? 8 : 4);
                Sound.playBounce(c.tier, isCrit);
              }
            }
          }

          // 2) Collide with Inner Steel Container Walls (prevents tunneling through container walls)
          let hitAnyWall = false;
          for (let w = 0; w < innerPts.length - 1; w++) {
            const a = innerPts[w];
            const b = innerPts[w + 1];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const inx = dy / len;
            const iny = -dx / len;
            const wh = collideSegment(c, a.x, a.y, b.x, b.y, { x: inx, y: iny }, 0.72, 0);
            if (wh) hitAnyWall = true;
          }

          if (hitAnyWall && state.wsWallIncome && nowMs - c.wallCd > 140) {
            c.wallCd = nowMs;
            awardCashAndProgress(calcBounceIncome(c.tier, false, 0.3), c.x, c.y, false);
          }

          // Safety guard strictly below top rim so fast multi-coin collisions never tunnel out through solid lower side/bottom steel
          if (c.y > rimY + 16 && c.y <= 586) {
            const span = getInnerSpanAtY(innerPts, c.y);
            if (span && (span.maxX - span.minX) > c.r * 2.2) {
              // Skip horizontal clamp on W-valley mid-ridge where 4 intersections exist
              if (getStageCfg().shape !== 'w_twin_valley' || c.y < 514) {
                if (c.x < span.minX + c.r * 0.65) {
                  c.x = span.minX + c.r * 0.65;
                  if (c.vx < 0) c.vx = Math.abs(c.vx) * 0.65 + 20;
                } else if (c.x > span.maxX - c.r * 0.65) {
                  c.x = span.maxX - c.r * 0.65;
                  if (c.vx > 0) c.vx = -Math.abs(c.vx) * 0.65 - 20;
                }
              }
            }
          }
          // Bottom floor anti-tunnel safety
          if (c.y > 592) {
            c.y = 582 - c.r;
            c.vy = -420;
          }
        }
      }

      // Coin-vs-Coin Mid-Air Elastic Collisions (can genuinely knock coins high and over the open rim!)
      for (let i = 0; i < coins.length; i++) {
        const a = coins[i];
        if (a.merging) continue;
        for (let j = i + 1; j < coins.length; j++) {
          const b = coins[j];
          if (b.merging || a.escaped !== b.escaped) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = (a.r + b.r) * 0.90;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.01 && dSq < minDist * minDist) {
            const d = Math.sqrt(dSq);
            const nx = dx / d;
            const ny = dy / d;
            const push = (minDist - d) * 0.42;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const sepVel = rvx * nx + rvy * ny;
            if (sepVel < 0) {
              const imp = sepVel * 0.56;
              a.vx += imp * nx;
              a.vy += imp * ny;
              b.vx -= imp * nx;
              b.vy -= imp * ny;
            }
          }
        }
      }
    }

    // Update Coin 3D Flip Animation & Trails
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      c.flipPhase += c.flipSpeed * dt;
      c.angle = Math.atan2(c.vy, c.vx) * 0.15;
      c.trail.unshift({ x: c.x, y: c.y });
      if (c.trail.length > 8) c.trail.pop();
    }

    // Update Float Texts, Banners & Particles
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      if (ft.life >= ft.maxLife) floatTexts.splice(i, 1);
    }

    for (let i = mergeBanners.length - 1; i >= 0; i--) {
      const mb = mergeBanners[i];
      mb.life += dt;
      mb.y -= 18 * dt;
      if (mb.life >= mb.maxLife) mergeBanners.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      pt.vy += 260 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life >= pt.maxLife) particles.splice(i, 1);
    }
  }

  /* =========================================================================
   * 10. PIXEL-ART RENDERER (DYNAMIC STAGE CONTAINERS, DENSE PADDLES & NOBLE COINS)
   * ========================================================================= */
  const canvas = document.getElementById('main-canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = STAGE_W;
  bgCanvas.height = STAGE_H;
  (function buildIndustrialBackground() {
    const b = bgCanvas.getContext('2d');
    b.imageSmoothingEnabled = false;

    const grad = b.createLinearGradient(0, 0, 0, STAGE_H);
    grad.addColorStop(0, '#121c2c');
    grad.addColorStop(0.45, '#1d2f49');
    grad.addColorStop(1, '#111a29');
    b.fillStyle = grad;
    b.fillRect(0, 0, STAGE_W, STAGE_H);

    const plates = [
      { x: 16,  y: 12,  w: 112, h: 108 },
      { x: 280, y: 120, w: 136, h: 136 },
      { x: 292, y: 372, w: 72,  h: 72  },
      { x: 84,  y: 446, w: 68,  h: 92  },
      { x: 78,  y: 678, w: 60,  h: 68  },
      { x: 256, y: 740, w: 140, h: 96  }
    ];
    plates.forEach(p => {
      b.fillStyle = 'rgba(14, 22, 36, 0.34)';
      b.fillRect(p.x, p.y, p.w, p.h);
      b.strokeStyle = '#0d1522';
      b.lineWidth = 2;
      b.strokeRect(p.x, p.y, p.w, p.h);
      b.fillStyle = '#0b111c';
      [[p.x + 5, p.y + 5], [p.x + p.w - 8, p.y + 5], [p.x + 5, p.y + p.h - 8], [p.x + p.w - 8, p.y + p.h - 8]].forEach(rv => {
        b.fillRect(rv[0], rv[1], 3, 3);
      });
    });

    b.fillStyle = '#0d1522';
    for (let i = 0; i < 4; i++) {
      b.fillRect(14, 166 + i * 6, 86, 3);
      b.fillRect(334, 252 + i * 6, 76, 3);
    }
  })();

  function drawConveyorAndMachine(timeSec) {
    // Upper Power Box with Lightning Bolt
    ctx.fillStyle = '#0b0f17';
    ctx.fillRect(26, 146, 48, 36);
    ctx.fillStyle = recycleFlashTimer > 0 ? '#3a799e' : '#626a78';
    ctx.fillRect(28, 148, 44, 32);
    ctx.fillStyle = '#838c9c';
    ctx.fillRect(28, 148, 44, 5);
    ctx.fillStyle = '#383e47';
    ctx.fillRect(38, 155, 24, 18);
    ctx.fillStyle = recycleFlashTimer > 0 ? '#5ef2ff' : '#ffc928';
    ctx.fillRect(49, 157, 4, 5);
    ctx.fillRect(47, 161, 7, 3);
    ctx.fillRect(49, 164, 3, 6);

    // Main Coin Machine Unit
    ctx.fillStyle = '#0b0f17';
    ctx.fillRect(16, 180, 64, 50);
    ctx.fillStyle = '#6c7585';
    ctx.fillRect(18, 182, 60, 46);
    ctx.fillStyle = '#b4c2d4';
    ctx.fillRect(18, 182, 60, 8);
    ctx.fillStyle = '#474f5c';
    ctx.fillRect(22, 193, 52, 12);
    const blink = Math.floor(timeSec * 4) % 3;
    ctx.fillStyle = blink === 0 ? '#ff4747' : '#9e2626';
    ctx.fillRect(28, 196, 6, 6);
    ctx.fillStyle = blink === 1 ? '#ffd838' : '#a68817';
    ctx.fillRect(39, 196, 6, 6);
    ctx.fillStyle = (recycleFlashTimer > 0) ? '#4df7ff' : ((conveyorCoins.length > 0 || blink === 2) ? '#4bf542' : '#23821e');
    ctx.fillRect(50, 196, 6, 6);

    ctx.fillStyle = '#252b33';
    for (let gx = 26; gx <= 62; gx += 6) {
      ctx.fillRect(gx, 210, 3, 12);
    }
    ctx.fillStyle = '#e09b19';
    ctx.fillRect(76, 198, 5, 30);

    // Conveyor Belt Track
    ctx.fillStyle = '#090d14';
    ctx.fillRect(81, 203, 125, 21);
    ctx.fillStyle = '#2e3542';
    ctx.fillRect(82, 205, 122, 17);
    ctx.fillStyle = '#9aa8ba';
    ctx.fillRect(82, 206, 121, 3);
    ctx.fillRect(82, 218, 121, 3);

    const beltOffset = Math.floor((timeSec * 76) % 16);
    ctx.fillStyle = '#181d26';
    for (let bx = 84 + (beltOffset % 8); bx < 201; bx += 8) {
      ctx.fillRect(bx, 206, 3, 3);
    }
    ctx.fillStyle = '#f5b822';
    ctx.fillRect(92, 212, 4, 4);
    ctx.fillRect(142, 212, 4, 4);
    ctx.fillRect(195, 212, 4, 4);

    // Coins riding the Conveyor Belt (preserves exact noble material color on recycle!)
    for (let i = 0; i < conveyorCoins.length; i++) {
      const cc = conveyorCoins[i];
      const info = COIN_TIERS[cc.tier] || COIN_TIERS[1];
      const cx = Math.round(cc.x);
      const cy = 201;
      ctx.fillStyle = '#090d14';
      ctx.fillRect(cx - 11, cy - 3, 22, 8);
      ctx.fillStyle = info.rim;
      ctx.fillRect(cx - 10, cy - 1, 20, 5);
      ctx.fillStyle = info.fill;
      ctx.fillRect(cx - 9, cy - 2, 18, 4);
      ctx.fillStyle = info.shine;
      ctx.fillRect(cx - 5, cy - 2, 6, 2);
    }
  }

  function strokePolyline(pts, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  function drawStageContainer() {
    const geom = getStageGeom();
    const beamPts = geom.beamPts;
    const innerPts = geom.innerPts;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Multi-layer Heavy Riveted Steel Beam following this stage's unique silhouette!
    strokePolyline(beamPts, '#090e17', 26);
    strokePolyline(beamPts, '#4a5566', 20);
    strokePolyline(beamPts, '#6d7b8f', 13);

    // Crisp bright inner metallic bevel right along the physical collision surface
    const bevelPts = computeOutwardPolyline(innerPts, 2.5);
    strokePolyline(bevelPts, '#a3b8d1', 4);

    // Rounded metallic caps on Top-Left & Top-Right Rims
    [beamPts[0], beamPts[beamPts.length - 1]].forEach(pt => {
      ctx.fillStyle = '#090e17';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9eb6cf';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cce2f7';
      ctx.fillRect(Math.round(pt.x - 5), Math.round(pt.y - 8), 10, 5);
    });

    // Corner Structural Bolts on Beam Vertices
    for (let i = 1; i < beamPts.length - 1; i++) {
      const b = beamPts[i];
      ctx.fillStyle = '#1b212b';
      ctx.fillRect(Math.round(b.x - 3), Math.round(b.y - 3), 6, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(Math.round(b.x - 2), Math.round(b.y - 2), 3, 2);
    }

    // Subtle unpopulated mounting socket marks on remaining wall slots
    const activeCount = getActivePaddleCount();
    ctx.fillStyle = '#252e3b';
    for (let i = activeCount; i < geom.paddles.length; i++) {
      const sl = geom.paddles[i];
      if (!sl.doubleSided) {
        ctx.fillRect(Math.round(sl.mountX - 2), Math.round(sl.mountY - 2), 4, 4);
      }
    }

    ctx.restore();
  }

  function drawHazardPaddles() {
    const geom = getStageGeom();
    const activeCount = getActivePaddleCount();
    for (let i = 0; i < activeCount; i++) {
      const pad = geom.paddles[i];
      const comp = paddleAnimCompress[i] || 0;
      const dx = pad.x2 - pad.x1;
      const dy = pad.y2 - pad.y1;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const mx = (pad.x1 + pad.x2) * 0.5;
      const my = (pad.y1 + pad.y2) * 0.5;

      let cdx = pad.mountX - mx;
      let cdy = pad.mountY - my;
      const clen = Math.hypot(cdx, cdy) || 1;
      cdx /= clen;
      cdy /= clen;

      // Twin stout piston stems so wide/snug paddles look solidly anchored
      const ux = dx / (len || 1);
      const uy = dy / (len || 1);
      const stemOffsets = len > 90 ? [-len * 0.28, len * 0.28] : [0];
      stemOffsets.forEach(off => {
        ctx.strokeStyle = '#090e17';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(pad.mountX + ux * off, pad.mountY + uy * off);
        ctx.lineTo(mx + ux * off + cdx * comp * 0.7, my + uy * off + cdy * comp * 0.7);
        ctx.stroke();

        ctx.strokeStyle = '#8e9bad';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(pad.mountX + ux * off, pad.mountY + uy * off);
        ctx.lineTo(mx + ux * off + cdx * comp * 0.7, my + uy * off + cdy * comp * 0.7);
        ctx.stroke();
      });

      // Snug Hazard-Striped Bar
      ctx.save();
      ctx.translate(mx + cdx * comp * 0.7, my + cdy * comp * 0.7);
      ctx.rotate(ang);

      const hw = len * 0.5;
      const hh = 5.0;

      ctx.fillStyle = '#090d14';
      ctx.fillRect(-hw - 1.5, -hh - 1.5, len + 3, hh * 2 + 3);

      ctx.beginPath();
      ctx.rect(-hw, -hh, len, hh * 2);
      ctx.clip();

      ctx.fillStyle = '#262c36';
      ctx.fillRect(-hw, -hh, len, hh * 2);

      ctx.fillStyle = '#f5be18';
      for (let sx = -hw - 16; sx < hw + 16; sx += 20) {
        ctx.beginPath();
        ctx.moveTo(sx, -hh);
        ctx.lineTo(sx + 10, -hh);
        ctx.lineTo(sx + 3, hh);
        ctx.lineTo(sx - 7, hh);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(-hw, -hh, len, 2);

      ctx.restore();
    }
  }

  function drawPixelCoinSprite(targetCtx, cx, cy, radius, tier, scaleX, rotAngle) {
    const info = COIN_TIERS[tier] || COIN_TIERS[1];
    const absSX = Math.max(0.22, Math.abs(scaleX));
    const r = Math.round(radius);

    targetCtx.save();
    targetCtx.translate(Math.round(cx), Math.round(cy));
    if (rotAngle) targetCtx.rotate(rotAngle);

    // Strictly constant coin silhouette radius across all 48 tiers (no outer halo expansion)

    const edgeThick = Math.max(2, Math.round((1 - absSX) * 6));
    const w = Math.max(3, Math.round(r * absSX));

    // Pixel black outline
    targetCtx.fillStyle = '#080c14';
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, w + edgeThick * 0.5 + 2, r + 2, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // 3D metallic rim
    targetCtx.fillStyle = info.rim;
    targetCtx.beginPath();
    targetCtx.ellipse(edgeThick * 0.45, 1, w + edgeThick * 0.3, r, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Main face
    targetCtx.fillStyle = info.fill;
    targetCtx.beginPath();
    targetCtx.ellipse(-edgeThick * 0.15, 0, w, r, 0, 0, Math.PI * 2);
    targetCtx.fill();

    if (absSX > 0.38) {
      targetCtx.strokeStyle = info.rim;
      targetCtx.lineWidth = 2;
      targetCtx.beginPath();
      targetCtx.ellipse(-edgeThick * 0.15, 0, Math.max(2, w - 3.2), Math.max(2, r - 3.2), 0, 0, Math.PI * 2);
      targetCtx.stroke();

      targetCtx.fillStyle = info.shine;
      const mx = -edgeThick * 0.15;
      const mw = Math.max(2, w * 0.44);
      const mh = r * 0.44;
      if (info.motif === 'diamond') {
        targetCtx.beginPath();
        targetCtx.moveTo(mx, -mh * 1.15);
        targetCtx.lineTo(mx + mw * 1.1, 0);
        targetCtx.lineTo(mx, mh * 1.15);
        targetCtx.lineTo(mx - mw * 1.1, 0);
        targetCtx.closePath();
        targetCtx.fill();
      } else if (info.motif === 'crown') {
        targetCtx.beginPath();
        targetCtx.moveTo(mx - mw, mh * 0.65);
        targetCtx.lineTo(mx - mw, -mh * 0.45);
        targetCtx.lineTo(mx - mw * 0.4, mh * 0.05);
        targetCtx.lineTo(mx, -mh * 0.85);
        targetCtx.lineTo(mx + mw * 0.4, mh * 0.05);
        targetCtx.lineTo(mx + mw, -mh * 0.45);
        targetCtx.lineTo(mx + mw, mh * 0.65);
        targetCtx.closePath();
        targetCtx.fill();
      } else if (info.motif === 'hex') {
        targetCtx.fillRect(mx - mw * 0.68, -mh * 0.68, mw * 1.36, mh * 1.36);
      } else if (info.motif === 'ring') {
        targetCtx.strokeStyle = info.shine;
        targetCtx.lineWidth = 2;
        targetCtx.strokeRect(mx - mw * 0.55, -mh * 0.55, mw * 1.1, mh * 1.1);
      } else {
        targetCtx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a1 = -Math.PI / 2 + (k * Math.PI * 2) / 5;
          const a2 = a1 + Math.PI / 5;
          const x1 = mx + Math.cos(a1) * mw * 1.15;
          const y1 = Math.sin(a1) * mh * 1.15;
          const x2 = mx + Math.cos(a2) * mw * 0.5;
          const y2 = Math.sin(a2) * mh * 0.5;
          if (k === 0) targetCtx.moveTo(x1, y1);
          else targetCtx.lineTo(x1, y1);
          targetCtx.lineTo(x2, y2);
        }
        targetCtx.closePath();
        targetCtx.fill();
      }
    } else {
      targetCtx.fillStyle = info.shine;
      targetCtx.fillRect(-1, -r + 3, 2, r * 1.3);
    }

    targetCtx.restore();
  }

  function renderMainCanvas(timeSec) {
    ctx.drawImage(bgCanvas, 0, 0);

    drawConveyorAndMachine(timeSec);
    drawStageContainer();
    drawHazardPaddles();

    // Motion Trails
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      if (c.trail.length < 2) continue;
      const info = COIN_TIERS[c.tier] || COIN_TIERS[1];
      for (let t = 0; t < c.trail.length - 1; t++) {
        ctx.strokeStyle = info.trail;
        ctx.globalAlpha = (1 - t / c.trail.length) * 0.42;
        ctx.lineWidth = Math.max(1.5, (1 - t / c.trail.length) * 3.5);
        ctx.beginPath();
        ctx.moveTo(c.trail[t].x, c.trail[t].y);
        ctx.lineTo(c.trail[t + 1].x, c.trail[t + 1].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1.0;
    }

    // Coins
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      drawPixelCoinSprite(ctx, c.x, c.y, c.r, c.tier, Math.cos(c.flipPhase), c.angle);
    }

    // Particles
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      ctx.globalAlpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - pt.size * 0.5), Math.round(pt.y - pt.size * 0.5), pt.size, pt.size);
    }
    ctx.globalAlpha = 1.0;

    // Floating Income Texts
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < floatTexts.length; i++) {
      const ft = floatTexts[i];
      ctx.globalAlpha = ft.alpha;
      ctx.font = (ft.big ? '900 18px' : '900 15px') + ' "Courier New", "Microsoft YaHei", monospace';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#070b12';
      ctx.strokeText(ft.text, Math.round(ft.x), Math.round(ft.y));
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    ctx.globalAlpha = 1.0;

    // Merge Banners
    for (let i = 0; i < mergeBanners.length; i++) {
      const mb = mergeBanners[i];
      const alpha = mb.life < 0.8 ? 1.0 : Math.max(0, 1 - (mb.life - 0.8) / (mb.maxLife - 0.8));
      ctx.globalAlpha = alpha;
      ctx.font = '900 25px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#060a10';
      ctx.strokeText(mb.text, Math.round(mb.x), Math.round(mb.y));
      ctx.fillStyle = mb.color;
      ctx.fillText(mb.text, Math.round(mb.x), Math.round(mb.y));
    }
    ctx.globalAlpha = 1.0;
  }

  /* =========================================================================
   * 11. BOTTOM 3 ACTION CARDS & DYNAMIC UI SYNC
   * ========================================================================= */
  function drawPaddleCardIcon(affordable) {
    const cv = document.getElementById('icon-paddle-cv');
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = false;

    c.fillStyle = '#090d14';
    c.fillRect(10, 14, 68, 12);
    c.fillRect(36, 26, 16, 14);

    c.fillStyle = affordable ? '#f5be18' : '#b4bac4';
    c.fillRect(12, 16, 64, 8);
    c.fillStyle = '#333942';
    for (let x = 16; x < 72; x += 16) {
      c.fillRect(x, 16, 8, 8);
    }
    c.fillStyle = '#6f7785';
    c.fillRect(38, 26, 12, 12);
    drawPixelPlus(c, 70, 32, affordable ? '#82e337' : '#aeb4bf');
  }

  function drawCoinCardIcon(affordable) {
    const cv = document.getElementById('icon-coin-cv');
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = false;
    const buyTier = getBasePurchaseTier();
    drawPixelCoinSprite(c, 40, 25, 16, buyTier, 1.0, 0);
    drawPixelPlus(c, 58, 37, affordable ? '#82e337' : '#aeb4bf');
    const baseVal = COIN_TIERS[buyTier].base;
    c.font = '900 11px "Courier New", monospace';
    c.textAlign = 'center';
    c.lineWidth = 3;
    c.strokeStyle = '#070b12';
    const lbl = '+' + formatBigNum(baseVal);
    c.strokeText(lbl, 68, 13);
    c.fillStyle = '#ffe14d';
    c.fillText(lbl, 68, 13);
  }

  let lastMergeIconKey = '';
  function drawMergeCardIcon(pairTier, affordable) {
    const key = String(pairTier || 0) + '_' + (affordable ? '1' : '0');
    if (key === lastMergeIconKey) return;
    lastMergeIconKey = key;

    const cv = document.getElementById('icon-merge-cv');
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = false;

    if (!pairTier) {
      drawGreyCoin(c, 22, 23, 14);
      drawPixelPlus(c, 49, 27, '#aeb4bf');
      drawGreyCoin(c, 76, 28, 14);
    } else {
      drawPixelCoinSprite(c, 22, 23, 14, pairTier, 1.0, 0);
      drawPixelPlus(c, 49, 27, affordable ? '#82e337' : '#aeb4bf');
      drawPixelCoinSprite(c, 76, 28, 14, pairTier, 1.0, 0);
    }
  }

  function drawGreyCoin(c, x, y, r) {
    c.fillStyle = '#090d14';
    c.beginPath();
    c.arc(x, y, r + 2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#7e848f';
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#adb3bd';
    c.beginPath();
    c.arc(x, y, r - 3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#8b919c';
    c.fillRect(x - 4, y - 4, 8, 8);
  }

  function drawPixelPlus(c, cx, cy, fill) {
    c.fillStyle = '#090d14';
    c.fillRect(cx - 3, cy - 8, 6, 16);
    c.fillRect(cx - 8, cy - 3, 16, 6);
    c.fillStyle = fill;
    c.fillRect(cx - 1.5, cy - 6.5, 3, 13);
    c.fillRect(cx - 6.5, cy - 1.5, 13, 3);
  }

  function getQuests() {
    return [
      { id: 'q_coin5',    title: '购买 15 枚硬币',       prog: state.stats.coinsBought, goal: 15,  gems: 20, hex: 0 },
      { id: 'q_merge3',   title: '完成 10 次硬币合成',   prog: state.stats.mergesDone,  goal: 10,  gems: 25, hex: 1 },
      { id: 'q_bounce80', title: '累计触发 200 次弹跳',  prog: state.stats.bounces,     goal: 200, gems: 25, hex: 0 },
      { id: 'q_pad2',     title: '在单关铺设 6 块额外弹板', prog: state.extraPaddlesBought, goal: 6, gems: 30, hex: 1 },
      { id: 'q_tier4',    title: '合成高贵【铂金币】($243)', prog: Math.max.apply(null, state.discoveredTiers), goal: 6, gems: 45, hex: 1 }
    ];
  }

  function refreshUI() {
    const st = getStageCfg();
    const geom = getStageGeom();
    const s1Cleared = isStage1Cleared();

    document.getElementById('stage-title').textContent = '第' + state.stageId + '关';
    document.getElementById('container-subtitle').textContent = st.name + ' (弹板 ' + getActivePaddleCount() + '/' + geom.paddles.length + ')';
    document.getElementById('txt-cash').textContent = formatBigNum(state.cash);
    document.getElementById('txt-gems').textContent = formatBigNum(state.gems);
    document.getElementById('stage-gem-reward').textContent = String(st.gemReward);

    const pct = Math.min(100, (state.stageEarned / st.target) * 100);
    document.getElementById('progress-bar-fill').style.width = pct.toFixed(1) + '%';
    document.getElementById('progress-bar-text').textContent = formatBigNum(state.stageEarned) + ' / ' + formatBigNum(st.target);

    // Card 1: Add Paddle
    const pCost = getPaddleCost();
    const cardPad = document.getElementById('card-add-paddle');
    const padAff = pCost !== null && state.cash >= pCost;
    cardPad.classList.toggle('affordable', padAff);
    document.getElementById('price-paddle').textContent = pCost === null ? '已铺满' : ('$' + formatBigNum(pCost));
    drawPaddleCardIcon(padAff);

    // Card 2: Add Coin
    const cCost = getCoinCost();
    const cardCoin = document.getElementById('card-add-coin');
    const coinAff = state.cash >= cCost;
    cardCoin.classList.toggle('affordable', coinAff);
    document.getElementById('price-coin').textContent = '$' + formatBigNum(cCost);
    drawCoinCardIcon(coinAff);

    // Card 3: Merge (shows highest mergeable tier!)
    const pair = findMergeablePair();
    const mCost = getMergeCost();
    const cardMerge = document.getElementById('card-merge');
    const mergeAff = Boolean(pair) && state.cash >= mCost;
    cardMerge.classList.toggle('affordable', mergeAff);
    document.getElementById('price-merge').textContent = '$' + formatBigNum(mCost);
    drawMergeCardIcon(pair ? pair.tier : 0, mergeAff);
    const full=coins.length+conveyorCoins.length+conveyorQueue.length+mergeAnims.length*2>=38;
    const target=pair?mCost:full?pCost:cCost;
    const move=pair?'合成 Lv.'+(pair.tier+1):full?'添加弹板':'添加硬币';
    const next=document.getElementById('mint-next');
    const caption=target===null?'等待同级硬币入舱':move+'　'+(state.cash>=target?'现在可用':'还差 $'+formatBigNum(Math.ceil(target-state.cash)));
    if(next.textContent!==caption)next.textContent=caption;
    const fill=document.querySelector('#mint-order b');
    const scale=target?Math.min(1,state.cash/target).toFixed(3):'0';
    if(fill.dataset.scale!==scale){fill.dataset.scale=scale;fill.style.transform='scaleX('+scale+')'}
    const medal=document.getElementById('mint-medal');
    const best=Number(state.rushBest)||0,points=Number(state.rushRecord?.points)||0;
    const guide=best>=8?'金章已点亮 · 最高 '+best+' 连击':'金章 '+best+'/8 连击';
    const line=guide+(points?'　最佳 '+points+' 分':'　A / S / D 冲压');
    if(medal.textContent!==line)medal.textContent=line;

    // Active Buff Chips
    const frenzyChip = document.getElementById('chip-frenzy');
    if (state.frenzySec > 0) {
      frenzyChip.classList.add('visible', 'active-on');
      document.getElementById('txt-frenzy-sec').textContent = Math.ceil(state.frenzySec) + 's';
    } else {
      frenzyChip.classList.remove('visible', 'active-on');
    }

    const autoChip = document.getElementById('chip-automerge');
    if (hasSkill('auto_mrg')) {
      autoChip.classList.add('visible');
      autoChip.classList.toggle('active-on', state.autoMergeOn);
      autoChip.textContent = state.autoMergeOn ? '🔄 自动合并: 开' : '🔄 自动合并: 关';
    } else {
      autoChip.classList.remove('visible');
    }

    // Shop & Talent Tree Unlock Gating ( strictly after Stage 1 200K cleared! )
    const navShop = document.getElementById('nav-shop');
    const navUpg = document.getElementById('nav-upgrade');
    navShop.classList.toggle('locked', !s1Cleared);
    navUpg.classList.toggle('locked', !s1Cleared);
    document.getElementById('txt-shop-lock').textContent = s1Cleared ? '商店' : '通关1关解锁';
    document.getElementById('txt-upg-lock').textContent = s1Cleared ? '天赋树' : '通关1关解锁';

    document.getElementById('btn-daily-sign').classList.toggle('hidden-pre-stage2', !s1Cleared);
    document.getElementById('btn-daily-quest').classList.toggle('hidden-pre-stage2', !s1Cleared);

    // Notification Dots
    document.getElementById('dot-sign').classList.toggle('show', s1Cleared && !state.signedToday);
    const hasClaimableQuest = s1Cleared && getQuests().some(q => q.prog >= q.goal && !state.claimedQuests[q.id]);
    document.getElementById('dot-quest').classList.toggle('show', hasClaimableQuest);
    const hasClaimableCodex = s1Cleared && state.discoveredTiers.some(t => state.claimedCodexTiers.indexOf(t) === -1);
    document.getElementById('dot-codex').classList.toggle('show', hasClaimableCodex);

    // Tab 4 Workshop Unlock state (Stage 3+)
    const wsUnlocked = state.stageId >= 3 || state.maxClearedStage >= 2;
    const navWs = document.getElementById('nav-workshop');
    navWs.classList.toggle('locked', !wsUnlocked);
    document.getElementById('txt-ws-lock').textContent = wsUnlocked ? '工坊' : '第3关解锁';

    // Shop & Talent Tree Readouts
    document.getElementById('txt-hex-tokens').textContent = String(state.hexTokens);
    document.getElementById('txt-free-gem-left').textContent = '今日剩余 ' + state.freeGemClaimsLeft + '/3';
    const btnFreeGem = document.getElementById('btn-claim-free-gems');
    btnFreeGem.classList.toggle('disabled', state.freeGemClaimsLeft <= 0);
    btnFreeGem.textContent = state.freeGemClaimsLeft > 0 ? '🎁 免费获取' : '明日再来';

    const cashPackAmt = Math.max(25000, Math.round(st.target * 0.06));
    document.getElementById('txt-cash-pack-amt').textContent = '+$' + formatBigNum(cashPackAmt);

    // Workshop buttons
    const btnM = document.getElementById('btn-ws-magnet');
    btnM.textContent = state.wsMagnet ? '已激活' : '💎 100 激活';
    btnM.classList.toggle('grey', state.wsMagnet);
    const btnT = document.getElementById('btn-ws-twin');
    btnT.textContent = state.wsTwin ? '已激活' : '💎 150 激活';
    btnT.classList.toggle('grey', state.wsTwin);
    const btnW = document.getElementById('btn-ws-wall');
    btnW.textContent = state.wsWallIncome ? '已激活' : '💎 200 激活';
    btnW.classList.toggle('grey', state.wsWallIncome);
  }

  /* =========================================================================
   * 12. INTERACTIVE TALENT SKILL TREE
   * ========================================================================= */
  let treeZoom = 1.0;
  let treePanX = -30;
  let treePanY = 20;
  let selectedNodeId = null;

  function applyTreeTransform() {
    const world = document.getElementById('tree-canvas-world');
    world.style.transform = 'translate(' + treePanX.toFixed(1) + 'px, ' + treePanY.toFixed(1) + 'px) scale(' + treeZoom.toFixed(2) + ')';
  }

  function getSkillIconSVG(icon, isLocked) {
    if (isLocked) {
      return '<svg width="24" height="24" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="3" width="6" height="5" fill="none" stroke="#182338" stroke-width="2"/><rect x="4" y="7" width="8" height="6" fill="#182338"/></svg>';
    }
    if (icon === 'coin_up') {
      return '<svg width="34" height="34" viewBox="0 0 16 16" shape-rendering="crispEdges"><circle cx="7" cy="9" r="5" fill="#ffd226" stroke="#090e17" stroke-width="1.2"/><polygon points="12,2 15,5 13,5 13,9 11,9 11,5 9,5" fill="#52e635" stroke="#090e17" stroke-width="0.9"/></svg>';
    }
    if (icon === 'coin_bolt') {
      return '<svg width="34" height="34" viewBox="0 0 16 16" shape-rendering="crispEdges"><circle cx="7" cy="9" r="5" fill="#ffd226" stroke="#090e17" stroke-width="1.2"/><polygon points="12,2 9,7 12,7 10,12 15,6 12,6" fill="#ffe45e" stroke="#090e17" stroke-width="0.9"/></svg>';
    }
    if (icon === 'paddle_cash') {
      return '<svg width="34" height="34" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="12" width="12" height="2.5" fill="#ffd026" stroke="#090e17" stroke-width="1"/><circle cx="7" cy="8" r="3.8" fill="#ffd226" stroke="#090e17" stroke-width="1.1"/><text x="10" y="7" fill="#52f238" font-size="7" font-weight="900">$</text></svg>';
    }
    return '<svg width="32" height="32" viewBox="0 0 16 16" shape-rendering="crispEdges"><circle cx="8" cy="8" r="5.2" fill="#ffd226" stroke="#090e17" stroke-width="1.2"/><rect x="6" y="6" width="4" height="4" fill="#fff7a8"/></svg>';
  }

  function renderSkillTree() {
    const world = document.getElementById('tree-canvas-world');
    world.innerHTML = '';

    const nodeMap = {};
    SKILL_NODES.forEach(n => { nodeMap[n.id] = n; });

    SKILL_NODES.forEach(n => {
      if (!n.parent) return;
      const p = nodeMap[n.parent];
      const x1 = p.x + 28;
      const y1 = p.y + 28;
      const x2 = n.x + 28;
      const y2 = n.y + 28;
      const edge = document.createElement('div');
      edge.className = 'tree-edge' + (hasSkill(p.id) ? ' unlocked' : '');
      if (Math.abs(x1 - x2) < 4) {
        edge.style.left = (x1 - 3) + 'px';
        edge.style.top = Math.min(y1, y2) + 'px';
        edge.style.width = '6px';
        edge.style.height = Math.abs(y2 - y1) + 'px';
      } else {
        edge.style.left = Math.min(x1, x2) + 'px';
        edge.style.top = (y1 - 3) + 'px';
        edge.style.width = Math.abs(x2 - x1) + 'px';
        edge.style.height = '6px';
      }
      world.appendChild(edge);
    });

    SKILL_NODES.forEach(n => {
      const owned = hasSkill(n.id);
      const unlocked = !n.parent || hasSkill(n.parent);
      const div = document.createElement('div');
      div.className = 'tree-node ' + (owned ? 'state-owned' : (unlocked ? 'state-available' : 'state-locked'));
      if (selectedNodeId === n.id) div.classList.add('selected');
      div.style.left = n.x + 'px';
      div.style.top = n.y + 'px';
      div.innerHTML = getSkillIconSVG(n.icon, !owned && !unlocked);

      div.addEventListener('click', function (ev) {
        ev.stopPropagation();
        Sound.unlock();
        if (!owned && !unlocked) {
          showToast('请先点亮前置天赋节点');
          return;
        }
        openNodeTooltip(n);
      });

      world.appendChild(div);
    });

    applyTreeTransform();
  }

  function openNodeTooltip(node) {
    selectedNodeId = node.id;
    modalOpenedAt = performance.now();
    renderSkillTree();

    const card = document.getElementById('node-tooltip-card');
    document.getElementById('nt-title').textContent = node.title;
    document.getElementById('nt-desc').innerHTML = node.desc;

    const owned = hasSkill(node.id);
    const buyBtn = document.getElementById('nt-buy-btn');
    const ownedLbl = document.getElementById('nt-owned-label');

    if (owned) {
      buyBtn.style.display = 'none';
      ownedLbl.style.display = 'block';
    } else {
      buyBtn.style.display = 'flex';
      ownedLbl.style.display = 'none';
      document.getElementById('nt-cost-txt').textContent = String(node.cost);
      buyBtn.classList.toggle('can-buy', state.hexTokens >= node.cost);
    }
    card.classList.add('show');
  }

  (function initTreePanZoom() {
    const frame = document.getElementById('upgrade-tree-frame');
    let dragging = false;
    let startX = 0, startY = 0, origX = 0, origY = 0, moved = false;

    frame.addEventListener('pointerdown', e => {
      if (e.target.closest('#node-tooltip-card') || e.target.closest('#tree-zoom-controls')) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      origX = treePanX;
      origY = treePanY;
    });

    window.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.hypot(dx, dy) > 5) moved = true;
      treePanX = Math.max(-260, Math.min(140, origX + dx));
      treePanY = Math.max(-320, Math.min(200, origY + dy));
      applyTreeTransform();
    });

    window.addEventListener('pointerup', () => { dragging = false; });

    frame.addEventListener('click', e => {
      if (moved) return;
      if (!e.target.closest('.tree-node') && !e.target.closest('#node-tooltip-card')) {
        document.getElementById('node-tooltip-card').classList.remove('show');
        selectedNodeId = null;
        renderSkillTree();
      }
    });

    bindSafeClick(document.getElementById('btn-zoom-in'), () => {
      treeZoom = Math.min(1.35, treeZoom + 0.15);
      applyTreeTransform();
    });
    bindSafeClick(document.getElementById('btn-zoom-out'), () => {
      treeZoom = Math.max(0.70, treeZoom - 0.15);
      applyTreeTransform();
    });

    bindSafeClick(document.getElementById('nt-buy-btn'), () => {
      if (performance.now() - modalOpenedAt < 380) return;
      const node = SKILL_NODES.find(n => n.id === selectedNodeId);
      if (!node || hasSkill(node.id)) return;
      if (state.hexTokens < node.cost) {
        showToast('六角天赋币不足! 可通过过关、每日任务或商店获取');
        return;
      }
      state.hexTokens -= node.cost;
      state.ownedSkills.push(node.id);
      if (node.id === 'auto_mrg') state.autoMergeOn = true;
      Sound.playMerge(4);
      openNodeTooltip(node);
      refreshUI();
      saveState();
      showToast('已点亮天赋：【' + node.title + '】');
    });
  })();

  /* =========================================================================
   * 13. MODALS: SETTINGS (CONTAINER PREVIEW & ESCAPE DEMO), SIGN, QUESTS, CODEX
   * ========================================================================= */
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');

  function openModal(title, renderFn) {
    modalOpenedAt = performance.now();
    modalTitle.textContent = title;
    modalBody.innerHTML = '';
    renderFn(modalBody);
    modalBackdrop.classList.add('open');
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
  }

  bindSafeClick(document.getElementById('btn-modal-close'), closeModal);
  modalBackdrop.addEventListener('click', e => {
    if (e.target === modalBackdrop && performance.now() - modalOpenedAt >= 380) {
      closeModal();
    }
  });

  function openSettingsModal() {
    openModal('工厂设置', container => {
      const sfxRow = document.createElement('div');
      sfxRow.className = 'list-row-card';
      sfxRow.innerHTML = '<div class="px-outline-sm">碰撞与合成音效</div><button class="small-px-btn px-outline-sm" id="m-btn-sfx">' + (Sound.sfxOn ? '已开启' : '已关闭') + '</button>';
      container.appendChild(sfxRow);

      const bgmRow = document.createElement('div');
      bgmRow.className = 'list-row-card';
      bgmRow.innerHTML = '<div class="px-outline-sm">八音盒背景乐</div><button class="small-px-btn px-outline-sm ' + (Sound.bgmOn ? '' : 'grey') + '" id="m-btn-bgm">' + (Sound.bgmOn ? '播放中' : '点击开启') + '</button>';
      container.appendChild(bgmRow);

      // Test escaped-coin recycle right away
      const resetRow = document.createElement('div');
      resetRow.className = 'list-row-card';
      resetRow.innerHTML =
        '<div><div class="px-outline-sm">重置纯净零资源开局</div><div style="font-size:12px; color:#c8daf5;">0资源、单枚+1硬币、200K目标、天赋与商店锁定</div></div>' +
        '<button class="small-px-btn grey px-outline-sm" id="m-btn-reset">纯净重置</button>';
      container.appendChild(resetRow);

      bindSafeClick(sfxRow.querySelector('#m-btn-sfx'), () => {
        if (performance.now() - modalOpenedAt < 380) return;
        state.sfxOn = Sound.sfxOn = !Sound.sfxOn;
        openSettingsModal();
      });
      bindSafeClick(bgmRow.querySelector('#m-btn-bgm'), () => {
        if (performance.now() - modalOpenedAt < 380) return;
        Sound.toggleBgm(!Sound.bgmOn);
        openSettingsModal();
      });
      bindSafeClick(resetRow.querySelector('#m-btn-reset'), () => {
        if (performance.now() - modalOpenedAt < 380) return;
        const btn = resetRow.querySelector('#m-btn-reset');
        if(!btn.dataset.confirm){btn.dataset.confirm='1';btn.textContent='确认清空';return;}
        state = createInitialState();
        history=[];earned=0;
        switchTab('play');
        rebuildHopperCoinsFromState(true);
        refreshUI();
        saveState();
        closeModal();
        showToast('已重置：0资源 + 1枚+$1粗铜币 + 200K目标');
      });
    });
  }

  function openSignModal() {
    openModal('每日签到', container => {
      const rewards = [
        { day: 1, txt: '💎 30 + ⬡ 1',     gems: 30, hex: 1 },
        { day: 2, txt: '💎 40 钻石',      gems: 40, hex: 0 },
        { day: 3, txt: '⬡ 2 六角天赋币',  gems: 0,  hex: 2 },
        { day: 4, txt: '💎 60 钻石',      gems: 60, hex: 0 },
        { day: 5, txt: '⬡ 3 + 💎 80',     gems: 80, hex: 3 }
      ];
      rewards.forEach((r, idx) => {
        const claimed = idx < state.signedDays;
        const canClaimToday = idx === state.signedDays && !state.signedToday;
        const row = document.createElement('div');
        row.className = 'list-row-card';
        row.innerHTML =
          '<div><div class="px-outline-sm" style="color:#ffd339;">第 ' + r.day + ' 天</div>' +
          '<div class="px-outline-sm" style="font-size:13px; margin-top:3px;">' + r.txt + '</div></div>' +
          '<button class="small-px-btn px-outline-sm ' + (canClaimToday ? '' : 'grey') + '">' +
          (claimed ? '已领取' : (canClaimToday ? '领取' : '待解锁')) + '</button>';
        if (canClaimToday) {
          bindSafeClick(row.querySelector('button'), () => {
            if (performance.now() - modalOpenedAt < 380) return;
            state.signedToday = true;
            state.signedDays += 1;
            state.gems += r.gems;
            state.hexTokens += r.hex;
            Sound.playStageClear();
            refreshUI();
            saveState();
            openSignModal();
            showToast('签到成功：获得 ' + r.txt);
          });
        }
        container.appendChild(row);
      });
    });
  }

  function openQuestModal() {
    openModal('每日任务', container => {
      getQuests().forEach(q => {
        const done = q.prog >= q.goal;
        const claimed = Boolean(state.claimedQuests[q.id]);
        const row = document.createElement('div');
        row.className = 'list-row-card';
        const rewTxt = '💎+' + q.gems + (q.hex ? ('  ⬡+' + q.hex) : '');
        row.innerHTML =
          '<div><div class="px-outline-sm">' + q.title + ' (' + Math.min(q.prog, q.goal) + '/' + q.goal + ')</div>' +
          '<div style="font-size:12px; color:#8ef79d; margin-top:3px;" class="px-outline-sm">奖励: ' + rewTxt + '</div></div>' +
          '<button class="small-px-btn px-outline-sm ' + (done && !claimed ? '' : 'grey') + '">' +
          (claimed ? '已完成' : (done ? '领取' : '进行中')) + '</button>';
        if (done && !claimed) {
          bindSafeClick(row.querySelector('button'), () => {
            if (performance.now() - modalOpenedAt < 380) return;
            state.claimedQuests[q.id] = true;
            state.gems += q.gems;
            state.hexTokens += q.hex;
            Sound.playBuy();
            refreshUI();
            saveState();
            openQuestModal();
            showToast('任务奖励已到账: ' + rewTxt);
          });
        }
        container.appendChild(row);
      });
    });
  }

  function openCodexModal() {
    openModal('48阶高贵货币图鉴 (×3递增)', container => {
      const s1Cleared = isStage1Cleared();
      for (let t = 1; t < COIN_TIERS.length; t++) {
        const info = COIN_TIERS[t];
        const unlocked = state.discoveredTiers.indexOf(t) !== -1;
        const claimed = state.claimedCodexTiers.indexOf(t) !== -1;
        const row = document.createElement('div');
        row.className = 'list-row-card';

        const left = document.createElement('div');
        left.style.display = 'flex';
        left.style.alignItems = 'center';
        left.style.gap = '10px';

        const icv = document.createElement('canvas');
        icv.width = 36;
        icv.height = 36;
        const ictx = icv.getContext('2d');
        ictx.imageSmoothingEnabled = false;
        if (unlocked) drawPixelCoinSprite(ictx, 18, 18, 14, t, 1.0, 0);
        else drawGreyCoin(ictx, 18, 18, 14);
        left.appendChild(icv);

        const txt = document.createElement('div');
        txt.innerHTML =
          '<div class="px-outline-sm" style="color:' + (unlocked ? info.fill : '#939eab') + ';">Lv.' + t + ' ' + (unlocked ? info.name : '???') +
          (unlocked ? (' <span style="font-size:11px; color:#9ec0ed;">[' + info.mat + ']</span>') : '') + '</div>' +
          '<div style="font-size:12px; color:#c8daf5;">初始收益: $' + formatBigNum(info.base) + ' | 当前: $' + formatBigNum(calcBounceIncome(t, false, 1)) + '</div>';
        left.appendChild(txt);
        row.appendChild(left);

        const btn = document.createElement('button');
        if (!s1Cleared) {
          btn.className = 'small-px-btn px-outline-sm grey';
          btn.textContent = unlocked ? '已收录' : '未合成';
        } else {
          btn.className = 'small-px-btn px-outline-sm ' + (unlocked && !claimed ? '' : 'grey');
          btn.textContent = claimed ? '已领奖' : (unlocked ? '领 💎15' : '未合成');
          if (unlocked && !claimed) {
            bindSafeClick(btn, () => {
              if (performance.now() - modalOpenedAt < 380) return;
              state.claimedCodexTiers.push(t);
              state.gems += 15;
              Sound.playBuy();
              refreshUI();
              saveState();
              openCodexModal();
              showToast('领取货币图鉴奖励 💎+15');
            });
          }
        }
        row.appendChild(btn);
        container.appendChild(row);
      }
    });
  }

  /* =========================================================================
   * 14. NAVIGATION, SHOP & INTERACTION BINDINGS
   * ========================================================================= */
  function switchTab(tabName) {
    if (tabName === 'shop') {
      if (!isStage1Cleared()) {
        showToast('通关第1关（达成 200K）后解锁【商店】!');
        return;
      }
    }
    if (tabName === 'upgrade') {
      if (!isStage1Cleared()) {
        showToast('通关第1关（达成 200K）后解锁【天赋树】!');
        return;
      }
    }
    if (tabName === 'workshop') {
      const wsUnlocked = state.stageId >= 3 || state.maxClearedStage >= 2;
      if (!wsUnlocked) {
        showToast('进入第3关即可解锁【机械工坊】!');
        return;
      }
    }
    if (tabName === 'challenge') {
      openRush();
      return;
    }

    document.querySelectorAll('.nav-tab').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
    });

    document.getElementById('view-shop').classList.toggle('active', tabName === 'shop');
    document.getElementById('view-upgrade').classList.toggle('active', tabName === 'upgrade');
    document.getElementById('view-workshop').classList.toggle('active', tabName === 'workshop');

    if (tabName === 'upgrade') {
      document.getElementById('node-tooltip-card').classList.remove('show');
      selectedNodeId = null;
      renderSkillTree();
    }
    refreshUI();
  }

  document.querySelectorAll('.nav-tab').forEach(btn => {
    bindSafeClick(btn, () => switchTab(btn.getAttribute('data-tab')));
  });

  bindSafeClick(document.getElementById('card-add-paddle'), handleAddPaddle);
  bindSafeClick(document.getElementById('card-add-coin'), handleAddCoin);
  bindSafeClick(document.getElementById('card-merge'), () => handleMerge(false));

  bindSafeClick(document.getElementById('btn-settings'), openSettingsModal);
  bindSafeClick(document.getElementById('btn-daily-sign'), openSignModal);
  bindSafeClick(document.getElementById('btn-daily-quest'), openQuestModal);
  bindSafeClick(document.getElementById('btn-codex'), openCodexModal);

  bindSafeClick(document.getElementById('chip-automerge'), () => {
    if (!hasSkill('auto_mrg')) return;
    state.autoMergeOn = !state.autoMergeOn;
    refreshUI();
    saveState();
  });

  // Shop Buttons
  bindSafeClick(document.getElementById('btn-claim-free-gems'), () => {
    if (!isStage1Cleared()) return;
    if (state.freeGemClaimsLeft <= 0) {
      showToast('今日免费钻石次数已领完');
      return;
    }
    state.freeGemClaimsLeft -= 1;
    state.gems += 25;
    Sound.playStageClear();
    refreshUI();
    saveState();
    showToast('获得免费钻石 💎+25!');
  });

  bindSafeClick(document.getElementById('btn-buy-hex'), () => {
    if (state.gems < 60) { showToast('钻石不足 (需要 💎60)'); return; }
    state.gems -= 60;
    state.hexTokens += 2;
    Sound.playBuy();
    refreshUI();
    saveState();
    showToast('兑换成功：六角天赋币 ⬡+2!');
  });

  bindSafeClick(document.getElementById('btn-buy-frenzy'), () => {
    if (state.gems < 40) { showToast('钻石不足 (需要 💎40)'); return; }
    state.gems -= 40;
    state.frenzySec += 120;
    Sound.playStageClear();
    refreshUI();
    saveState();
    switchTab('play');
    showToast('⚡ 超频双倍收益已启动 (120秒)!');
  });

  bindSafeClick(document.getElementById('btn-buy-cash'), () => {
    if (state.gems < 50) { showToast('钻石不足 (需要 💎50)'); return; }
    const st = getStageCfg();
    const amt = Math.max(25000, Math.round(st.target * 0.06));
    state.gems -= 50;
    state.cash += amt;
    Sound.playBuy();
    refreshUI();
    saveState();
    showToast('资金空投到账 +$' + formatBigNum(amt) + '!');
  });

  // Workshop Buttons
  bindSafeClick(document.getElementById('btn-ws-magnet'), () => {
    if (state.wsMagnet) return;
    if (state.gems < 100) { showToast('钻石不足 (需要 💎100)'); return; }
    state.gems -= 100;
    state.wsMagnet = true;
    Sound.playStageClear();
    refreshUI();
    saveState();
    showToast('已激活【磁力聚拢弹板】!');
  });

  bindSafeClick(document.getElementById('btn-ws-twin'), () => {
    if (state.wsTwin) return;
    if (state.gems < 150) { showToast('钻石不足 (需要 💎150)'); return; }
    state.gems -= 150;
    state.wsTwin = true;
    Sound.playStageClear();
    refreshUI();
    saveState();
    showToast('已激活【双轨精密传送带】!');
  });

  bindSafeClick(document.getElementById('btn-ws-wall'), () => {
    if (state.wsWallIncome) return;
    if (state.gems < 200) { showToast('钻石不足 (需要 💎200)'); return; }
    state.gems -= 200;
    state.wsWallIncome = true;
    Sound.playStageClear();
    refreshUI();
    saveState();
    showToast('已激活【合金回弹内壁】!');
  });

  // Tap impulse inside container
  canvas.addEventListener('click', e => {
    Sound.unlock();
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * STAGE_W;
    const sy = ((e.clientY - rect.top) / rect.height) * STAGE_H;
    if (sy >= 240 && sy <= 610 && sx >= 45 && sx <= 387) {
      let boosted = 0;
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        const d = Math.hypot(c.x - sx, c.y - sy);
        if (d < 85 && !c.merging && !c.escaped) {
          c.vy = Math.min(c.vy, -240) - 95;
          c.vx += (Math.random() - 0.5) * 135;
          boosted++;
        }
      }
      if (boosted > 0) {
        spawnBurst(sx, sy, '#9efcff', 6);
        Sound.tone(720, 0.05, 'sine', 0.04, 920);
      }
    }
  });

  window.addEventListener('keydown', e => {
    if (modalBackdrop.classList.contains('open') || TideGame.paused) return;
    if (rush) { if (!e.repeat) strike(['KeyA','KeyS','KeyD'].indexOf(e.code)); return; }
    if (e.key === '1') handleAddPaddle();
    else if (e.key === '2' || e.key === ' ') handleAddCoin();
    else if (e.key === '3' || e.key === 'm' || e.key === 'M') handleMerge(false);
  });

  /* =========================================================================
   * 15. INITIALIZATION & MAIN ANIMATION LOOP
   * ========================================================================= */
  function rebuildHopperCoinsFromState(viaMachine) {
    coins = [];
    conveyorQueue = [];
    conveyorCoins = [];
    mergeAnims = [];
    const list = (state.savedCoins && state.savedCoins.length > 0) ? state.savedCoins : [1];
    if (viaMachine) {
      list.forEach(tier => enqueueCoinOnConveyor(tier, false));
    } else if (list.length === 1 && state.cash === 0 && state.stageEarned === 0) {
      // Fresh 0-resource start: deliver the single +1 coin straight from the conveyor drop-off!
      spawnCoinInHopper(list[0], 204, 224, 16, 40);
    } else {
      list.forEach((tier, idx) => {
        spawnCoinInHopper(
          tier,
          172 + (idx * 31) % 88,
          335 + (idx * 29) % 110,
          (idx % 2 === 0 ? 45 : -45),
          -20 - (idx * 20) % 90
        );
      });
    }
  }

  let rafId = null;
  let lastFrameMs = 0;
  let uiSyncAccum = 0;
  let autoSaveAccum = 0;

  // Simulation time stops with the terminal. Only completed shifts pay out.
  const $press = id => document.getElementById(id);
  const board = $press('rush-board'), ink = board.getContext('2d');
  const pads = [...document.querySelectorAll('#rush-keys button')];
  let rush = null, sample = 0, earned = 0, history = [];
  function ledger(dt) {
    sample += dt;
    if (sample < 1) return;
    sample -= 1;
    history.push(earned); earned = 0;
    if (history.length > 12) history.shift();
    $press('mint-rate').textContent = '+$' + formatBigNum(Math.round(history.reduce((a,b)=>a+b,0)/history.length)) + ' / 秒';
    const top = Math.max(1,...history);
    const bars=$press('mint-bars');
    if(!bars.childElementCount)bars.replaceChildren(...Array.from({length:12},()=>document.createElement('i')));
    for(let i=0;i<12;i++)bars.children[i].style.height=Math.max(5,100*(history[i+history.length-12]||0)/top)+'%';
    $press('mint-stock').textContent = '在场 '+coins.length+' 枚　·　最高等级 '+Math.max(1,...coins.map(c=>c.tier));
  }
  function openRush(start = false) {
    if (rush?.active) return;
    rush = {active:start,t:0,notes:[],streak:0,best:0,points:0,hit:0,precision:0,error:0,flash:[0,0,0]};
    let last=-1;
    for (let time=1.65;time<29.7;time+=.88-.39*time/30) {
      const lane = last<0 ? 1 : (last+1+Math.floor(Math.random()*2))%3;
      rush.notes.push({time,lane}); last=lane;
    }
    $press('rush-room').hidden = false;
    $press('rush-go').hidden = start;
    $press('rush-exit').textContent = start ? '放弃本局' : '返回工厂';
    $press('rush-feedback').textContent = start ? '第一枚在中间' : '最佳连击 '+(state.rushBest||0)+'　·　8 连击赢金章';
    $press('rush-meter').style.setProperty('--pos','50%');
    $press('rush-meter').classList.remove('scored');
    $press('rush-record').textContent='个人最佳 '+(Number(state.rushRecord?.points)||0)+' 分　·　每命中 8 枚得 1 枚印记';
    $press('rush-hint').textContent = '硬币中心进入黄线区域时，点对应列，或按 A / S / D。越靠近中线，得分越高。';
    paintRush();
  }
  function strike(lane) {
    if (!rush?.active || TideGame.paused || lane<0 || lane>2) return;
    const r=rush, note=r.notes.find(c=>!c.done && c.lane===lane && Math.abs(c.time-r.t)<=.18);
    if(!note){
      r.streak=0;
      $press('rush-feedback').textContent='没压中，跟着中线走';
      return;
    }
    note.done=true;
    const precise=Math.abs(note.time-r.t)<.08;
    const offset=Math.round((r.t-note.time)*1000);
    if(precise)r.precision++;
    r.error+=Math.abs(offset);
    $press('rush-meter').style.setProperty('--pos',(50+offset/3.6).toFixed(2)+'%');
    $press('rush-meter').classList.add('scored');
    r.points+=(precise?100:60)+Math.min(60,5*r.streak);
    r.hit++; r.streak++; r.best=Math.max(r.best,r.streak);
    r.flash[lane]=r.t+.135;
    $press('rush-feedback').textContent=(precise?'精准！':'命中　')+(offset===0?'正中':(offset<0?'早 ':'晚 ')+Math.abs(offset)+' ms');
    $press('rush-record').textContent='精准 '+r.precision+' 枚　·　已中 '+r.hit+' 枚　·　本局最高 '+r.best+' 连击';
    Sound.playBounce(1,precise);
  }
  function paintRush(){
    const r=rush, g=ink, speed=212+2*r.t;
    g.fillStyle='#0d1726';g.fillRect(0,0,390,492);
    for(let i=0;i<3;i++){
      const x=i*130;
      g.fillStyle='#213654';g.fillRect(x+6,0,118,477);
      g.fillStyle='#365070';
      for(let y=(TideGame.reduced?0:r.t*speed%40);y<480;y+=40)g.fillRect(x+9,y,112,4);
      const lit=r.flash[i]>r.t;
      pads[i].classList.toggle('hit',lit);
      g.fillStyle=lit?'#3b987e':'#806437';g.fillRect(x+6,389-speed*.18,118,2*speed*.18);
      g.fillStyle=lit?'#9affde':'#ffdb76';g.fillRect(x+6,387,118,4);
      g.strokeStyle=g.fillStyle;g.lineWidth=4;g.strokeRect(x+8,389-speed*.18,114,2*speed*.18);
    }
    for(const note of r.notes){
      const y=389+(r.t-note.time)*speed;
      if(y<-32||note.done)continue;
      drawPixelCoinSprite(g,65+130*note.lane,y,31,1,1,0);
    }
    const show=(id,text)=>{const el=$press(id);if(el.textContent!==text)el.textContent=text};
    show('rush-time',(30-r.t).toFixed(1)+' s');
    show('rush-streak',r.streak+' 连击');
    show('rush-score',r.points+' 分');
  }
  function stepRush(dt){
    const r=rush;
    if(!r.active)return;
    r.t=Math.min(30,r.t+dt);
    for(const note of r.notes)if(!note.done && note.time+.18<r.t){
      note.done=true;r.streak=0;$press('rush-feedback').textContent='漏压';
    }
    paintRush();
    if(r.t<30)return;
    r.active=false;
    const bonus=Math.floor(getStageCfg().target*Math.min(.03,r.points/210000));
    const old=Number(state.rushRecord?.points)||0;
    const delta=r.points-old,earnedMarks=Math.floor(r.hit/8);
    const avg=r.hit?Math.round(r.error/r.hit):0;
    if(delta>0)state.rushRecord={points:r.points,hit:r.hit,precision:r.precision,avg};
    for(let k=0;k<earnedMarks;k++)TideGame.progress('stamp');
    state.rushBest=Math.max(state.rushBest||0,r.best);
    if(bonus)awardCashAndProgress(bonus,210,460,false);
    saveState();
    $press('rush-feedback').textContent=delta>0?(old?'刷新纪录 +'+delta+' 分':'首局纪录 '+r.points+' 分'):delta<0?'距纪录还差 '+(-delta)+' 分':r.points?'追平纪录':'从中间一列开始';
    $press('rush-record').textContent='命中 '+r.hit+'/'+r.notes.length+'　精准 '+r.precision+(r.hit?'　平均偏差 '+avg+' ms':'');
    $press('rush-hint').textContent='最高 '+r.best+' 连击 · 奖金 $'+formatBigNum(bonus)+' · 印记 +'+earnedMarks+'。'+(state.rushBest>=8?'鱼缸金章已点亮。':'连击 8 次可点亮鱼缸金章。');
    $press('rush-go').hidden=false;
    $press('rush-go').textContent='再来一局';
    $press('rush-exit').textContent='返回工厂';
  }
  pads.forEach((b,i)=>b.onpointerdown=e=>{e.preventDefault();strike(i)});
  board.onpointerdown=e=>strike(Math.floor((e.clientX-board.getBoundingClientRect().left)*3/board.getBoundingClientRect().width));
  $press('open-rush').onclick=()=>openRush();
  $press('rush-go').onclick=()=>{Sound.unlock();openRush(true)};
  $press('rush-exit').onclick=()=>{rush=null;$press('rush-room').hidden=true;refreshUI()};
  function frameLoop(nowMs) {
    if (!lastFrameMs) lastFrameMs = nowMs;
    const rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if(rush){stepRush(Math.max(0,Math.min(rawDt,.12)));rafId=requestAnimationFrame(frameLoop);return}
    ledger(dt);
    stepPhysics(dt);
    renderMainCanvas(nowMs / 1000);

    uiSyncAccum += dt;
    if (uiSyncAccum >= 0.16) {
      uiSyncAccum = 0;
      refreshUI();
    }

    autoSaveAccum += dt;
    if (autoSaveAccum >= 6.0) {
      autoSaveAccum = 0;
      saveState();
    }

    rafId = requestAnimationFrame(frameLoop);
  }

  TideGame.mount(() => {
    loadState();
    Sound.sfxOn = state.sfxOn !== false;
    rebuildHopperCoinsFromState(false);
    ledger(1);
    refreshUI();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(frameLoop);
  },saveState,paused=>{
    cancelAnimationFrame(rafId);lastFrameMs=0;
    if(paused) Sound.ctx?.suspend().catch(()=>{});
    else {Sound.ctx?.resume().catch(()=>{});rafId=requestAnimationFrame(frameLoop);}
  });
})();
