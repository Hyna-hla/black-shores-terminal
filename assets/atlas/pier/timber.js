TideGame.run(function () {
      'use strict';

      // =========================================================================
      // 1. Web Audio Synthesizer (Tactile Wood Thwacks, Chainsaw, Chimes & Horn)
      // =========================================================================
      const SFX = {
        ctx: null,
        muted: false,
        coinPitchStep: 0,
        lastCoinTime: 0,
        init() {
          if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
          }
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
          }
        },
        tone(freq, endFreq, dur, type, vol) {
          if (this.muted) return;
          this.init();
          if (!this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = type || 'sine';
          osc.frequency.setValueAtTime(freq, now);
          if (endFreq && endFreq !== freq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
          }
          gain.gain.setValueAtTime(vol || 0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + dur);
        },
        chop(pitchBoost) {
          const b = pitchBoost || 1;
          this.tone((190 + Math.random() * 55) * b, 78, 0.085, 'triangle', 0.12);
        },
        goldenTree() {
          this.tone(587.33, 880, 0.14, 'sine', 0.12);
          setTimeout(() => this.tone(880, 1318.5, 0.22, 'triangle', 0.12), 75);
        },
        treeFall() {
          this.tone(145, 46, 0.23, 'sawtooth', 0.09);
        },
        splash() {
          this.tone(440 + Math.random() * 140, 175, 0.11, 'sine', 0.045);
        },
        sawTick() {
          this.tone(540 + Math.random() * 90, 390, 0.042, 'sawtooth', 0.022);
        },
        craftPop() {
          this.tone(360, 620, 0.08, 'triangle', 0.045);
        },
        cashPickup() {
          const now = performance.now();
          if (now - this.lastCoinTime > 450) {
            this.coinPitchStep = 0;
          }
          this.lastCoinTime = now;
          const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98];
          const f = notes[Math.min(this.coinPitchStep, notes.length - 1)];
          this.coinPitchStep = (this.coinPitchStep + 1) % notes.length;
          this.tone(f, f * 1.03, 0.11, 'sine', 0.085);
        },
        upgrade() {
          this.tone(440, 660, 0.12, 'triangle', 0.11);
          setTimeout(() => this.tone(660, 990, 0.18, 'triangle', 0.11), 80);
        },
        fanfare() {
          this.tone(523.25, 523.25, 0.11, 'triangle', 0.11);
          setTimeout(() => this.tone(659.25, 659.25, 0.11, 'triangle', 0.11), 95);
          setTimeout(() => this.tone(783.99, 1046.5, 0.24, 'triangle', 0.12), 190);
        },
        shipHorn() {
          this.tone(110, 105, 0.65, 'sawtooth', 0.09);
          this.tone(165, 159, 0.65, 'triangle', 0.07);
        }
      };

      // =========================================================================
      // 2. Persistent Game State & Expanded Economy (Sawmill + Mech + Furniture + Ship)
      // =========================================================================
      const SAVE_KEY = 'crazy_lumber_tycoon_3d_v1';

      function createDefaultState() {
        return {
          cash: 250,
          groundCashValue: 120,shift:0,route:0,
          logsInFlume: 18,
          planksInDepot: 26,
          furnitureInDepot: 0,
          trucksOwned: 1,
          shipLevel: 0,      // 0 = locked ($600 water pad), 1..6 = ocean freighter + gantry crane
          mechLevel: 0,      // 0 = locked ($800 forest pad), 1..5 = tracked forestry harvester mech
          workshopLevel: 0,  // 0 = locked ($1200 yard pad), 1..6 = fine furniture workshop + forklift
          upgrades: {
            logger: 1,
            sawmill: 1,
            truck: 1,
            value: 1
          },
          questIndex: 0,
          totalEarned: 250
        };
      }

      let state = createDefaultState();

      function loadState() {
        try {
          const raw = TideGame.getItem(SAVE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed.cash === 'number') {
              state = Object.assign(createDefaultState(), parsed);
              state.upgrades = Object.assign(createDefaultState().upgrades, parsed.upgrades || {});
              if (typeof state.furnitureInDepot !== 'number') state.furnitureInDepot = 0;
              if (typeof state.mechLevel !== 'number') state.mechLevel = 0;
              if (typeof state.workshopLevel !== 'number') state.workshopLevel = 0;
            }
          }
        } catch (e) {}
      }

      function saveState() {
        try {
          // Pending shipments are separate from stock. Never resume a paid sailing as unpaid.
          const fleet=trucks.map(t=>[t.carrying,t.carryingFurniture]);
          const berth=shipState.phase==='DOCKED'?[shipState.loadedPlanks,shipState.loadedValueBonus,shipState.dockTimer]:[0,0,0];
          TideGame.setItem(SAVE_KEY,JSON.stringify({...state,logsInFlume:state.logsInFlume+arcingLogs.length,
            fleet,berth,vip:{...vipOrder},muted:SFX.muted,sky:currentTimeModeIdx}));
        } catch (e) {}
      }

      loadState();

      function getTruckCost(nextIndex) {
        const table = [0, 0, 200, 200, 250, 350, 500, 700, 950, 1300, 1800, 2500, 3500];
        return table[nextIndex] || Math.round(400 * Math.pow(1.35, nextIndex - 2));
      }

      function getUpgradeCost(key) {
        const lv = state.upgrades[key];
        if (lv >= 10) return null;
        if (lv === 1) return 200;
        return Math.round(200 * Math.pow(1.55, lv - 1) / 10) * 10;
      }

      function getShipCost() {
        if (state.shipLevel === 0) return 600;
        if (state.shipLevel >= 6) return null;
        return Math.round(900 * Math.pow(1.75, state.shipLevel - 1) / 50) * 50;
      }

      function getMechCost() {
        if (state.mechLevel === 0) return 800;
        if (state.mechLevel >= 5) return null;
        return Math.round(1100 * Math.pow(1.7, state.mechLevel - 1) / 50) * 50;
      }

      function getWorkshopCost() {
        if (state.workshopLevel === 0) return 1200;
        if (state.workshopLevel >= 6) return null;
        return Math.round(1600 * Math.pow(1.72, state.workshopLevel - 1) / 50) * 50;
      }

      function getMaxFlumeLogs() {
        return 64 + state.upgrades.value * 14;
      }

      function getMaxDepotPlanks() {
        return 140 + (state.upgrades.value - 1) * 60;
      }

      function getMaxFurniture() {
        return state.workshopLevel > 0 ? 40 + state.workshopLevel * 20 : 0;
      }

      function getSawRatePerSec() {
        return 2.1 + (state.upgrades.sawmill - 1) * 1.5;
      }

      function getPlanksPerLog() {
        return 2 + Math.floor(state.upgrades.sawmill / 3);
      }

      function getPlankUnitPrice() {
        return Math.round(14 * Math.pow(1.26, state.upgrades.value - 1));
      }

      function getFurnitureUnitPrice() {
        // Each furniture crate consumes 2 planks and sells for ~3.4x-4.6x a single plank!
        const mult = 3.4 + Math.max(0, state.workshopLevel - 1) * 0.25;
        return Math.round(getPlankUnitPrice() * mult);
      }

      function getWorkshopRatePerSec() {
        if (state.workshopLevel <= 0) return 0;
        return 0.9 + (state.workshopLevel - 1) * 0.65;
      }

      function getTruckCapacity() {
        return 8 + (state.upgrades.truck - 1) * 3;
      }

      function getTruckSpeed() {
        return 8.0 + (state.upgrades.truck - 1) * 1.15;
      }

      function getShipCapacity() {
        return 36 + Math.max(0, state.shipLevel - 1) * 24;
      }

      function getShipBonusMultiplier() {
        return 1.65 + Math.max(0, state.shipLevel - 1) * 0.22;
      }

      function getPlayerRankTitle() {
        const e = state.totalEarned;
        if (e >= 200000) return '跨洋木业首富';
        if (e >= 60000) return '集团董事长';
        if (e >= 18000) return '林场总厂长';
        if (e >= 5000) return '重卡车队长';
        if (e >= 1200) return '熟练伐木工';
        return '见习伐木工';
      }

      const QUESTS = [
        {
          desc: '目标 1/10：点击地面 [BUY $200] 购买第 2 辆运木卡车',
          check: () => state.trucksOwned >= 2,
          reward: 250
        },
        {
          desc: '目标 2/10：点击 [UP ↑] 踏板任意升级 1 项林场设备',
          check: () => (state.upgrades.logger + state.upgrades.sawmill + state.upgrades.truck + state.upgrades.value) >= 5,
          reward: 350
        },
        {
          desc: '目标 3/10：攒够 $600 解锁河道 [远洋货运码头] 与港口龙门吊',
          check: () => state.shipLevel >= 1,
          reward: 500
        },
        {
          desc: '目标 4/10：攒够 $800 在林场边缘解锁 [重型伐木机甲]',
          check: () => state.mechLevel >= 1,
          reward: 650
        },
        {
          desc: '目标 5/10：扩建运木重卡车队至 5 辆',
          check: () => state.trucksOwned >= 5,
          reward: 900
        },
        {
          desc: '目标 6/10：攒够 $1,200 解锁左侧 [精工家具深加工厂]',
          check: () => state.workshopLevel >= 1,
          reward: 1300
        },
        {
          desc: '目标 7/10：完成或交付 1 次右上角 [VIP 悬赏急单]',
          check: () => vipOrder.completedCount >= 1,
          reward: 1500
        },
        {
          desc: '目标 8/10：将极速排锯机与自动伐木队升至 Lv.4',
          check: () => state.upgrades.sawmill >= 4 && state.upgrades.logger >= 4,
          reward: 2200
        },
        {
          desc: '目标 9/10：扩建车队至 9 辆并将远洋货轮升至 Lv.3',
          check: () => state.trucksOwned >= 9 && state.shipLevel >= 3,
          reward: 4000
        },
        {
          desc: '目标 10/10：集齐 12 辆满编重卡并累计赚取 $80,000 加冕木业首富！',
          check: () => state.trucksOwned >= 12 && state.totalEarned >= 80000,
          reward: 12000
        }
      ];

      // =========================================================================
      // 3. VIP Rush Contract System & Chop Combo Fever State
      // =========================================================================
      const vipOrder = {
        active: false,
        title: '',
        neededUnits: 30,
        deliveredUnits: 0,
        timeLeft: 0,
        rewardCash: 900,
        completedCount: 0
      };

      Object.assign(vipOrder,state.vip||{});
      const comboState = {
        hits: 0,
        timer: 0,
        multiplier: 1.0
      };

      const fxLayer = document.getElementById('fx-layer');
      const activePopups = [];

      function showToast(msg) {
        const box = document.getElementById('toast-box');
        const txt = document.getElementById('toast-text');
        txt.textContent = msg;
        box.classList.remove('opacity-0', 'translate-y-2');
        box.classList.add('opacity-100', 'translate-y-0');
        clearTimeout(showToast._timer);
        showToast._timer = setTimeout(() => {
          box.classList.add('opacity-0', 'translate-y-2');
          box.classList.remove('opacity-100', 'translate-y-0');
        }, 2300);
      }

      function formatMoney(n) {
        n = Math.floor(n);
        if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
        if (n >= 100000) return (n / 1000).toFixed(1) + 'K';
        return n.toLocaleString('en-US');
      }

      // =========================================================================
      // 4. Three.js Renderer, ACES Filmic ToneMapping & Day/Sunset/Night Lighting
      // =========================================================================
      const container = document.getElementById('game-container');
      const canvas = document.getElementById('three-canvas');

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#7ec4f7');
      scene.fog = new THREE.Fog('#7ec4f7', 86, 155);

      const camera = new THREE.PerspectiveCamera(
        28,
        container.clientWidth / Math.max(1, container.clientHeight),
        1,
        250
      );

      let cameraFollowMode = false;
      let userZoomFactor = 1.0; // 0.62 (close-up) .. 1.38 (wide panorama)
      const camTarget = new THREE.Vector3(0.5, 0, 4.2);
      const camOffsetOverview = new THREE.Vector3(-25, 45, 35);
      const camOffsetFollow = new THREE.Vector3(-15, 26, 21);

      const hemiLight = new THREE.HemisphereLight(0xffffff, 0x5c7a48, 0.7);
      scene.add(hemiLight);

      const dirLight = new THREE.DirectionalLight(0xfff7e6, 0.98);
      dirLight.position.set(-24, 42, 22);
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.width = innerWidth<800?1024:2048;
      dirLight.shadow.mapSize.height=dirLight.shadow.mapSize.width;
      dirLight.shadow.camera.near = 5;
      dirLight.shadow.camera.far = 115;
      const shadowExtent = 38;
      dirLight.shadow.camera.left = -shadowExtent;
      dirLight.shadow.camera.right = shadowExtent;
      dirLight.shadow.camera.top = shadowExtent;
      dirLight.shadow.camera.bottom = -shadowExtent;
      dirLight.shadow.bias = -0.0004;
      scene.add(dirLight);

      // Warm night/dusk industrial yard lights (activated in Sunset / Night mode)
      const yardWarmLight = new THREE.PointLight(0xffb347, 0, 34);
      yardWarmLight.position.set(-2, 7.5, 6);
      scene.add(yardWarmLight);

      const harborBeaconLight = new THREE.PointLight(0x38bdf8, 0, 32);
      harborBeaconLight.position.set(16, 8, -5);
      scene.add(harborBeaconLight);

      const TIME_MODES = [
        {
          label: '☀️ 晴昼',
          sky: '#7ec4f7',
          hemiSky: 0xffffff,
          hemiGround: 0x5c7a48,
          hemiInt: 0.72,
          sunColor: 0xfff7e6,
          sunInt: 0.98,
          sunPos: [-24, 42, 22],
          nightGlow: 0,
          exposure: .82
        },
        {
          label: '🌇 黄昏',
          sky: '#f39c6b',
          hemiSky: 0xffd1a9,
          hemiGround: 0x4a3b4e,
          hemiInt: 0.62,
          sunColor: 0xff8c42,
          sunInt: 1.05,
          sunPos: [-36, 22, 16],
          nightGlow: 0.7,
          exposure: 1.08
        },
        {
          label: '🌙 夜班',
          sky: '#0f1b33',
          hemiSky: 0x4f74b8,
          hemiGround: 0x182232,
          hemiInt: 0.45,
          sunColor: 0x93c5fd,
          sunInt: 0.45,
          sunPos: [20, 38, -18],
          nightGlow: 1.45,
          exposure: 1.15
        }
      ];
      let currentTimeModeIdx = 0;
      const nightLampEmissiveMats = [];

      function applyTimeMode(idx) {
        const m = TIME_MODES[idx];
        scene.background.set(m.sky);
        scene.fog.color.set(m.sky);
        hemiLight.color.setHex(m.hemiSky);
        hemiLight.groundColor.setHex(m.hemiGround);
        hemiLight.intensity = m.hemiInt;
        dirLight.color.setHex(m.sunColor);
        dirLight.intensity = m.sunInt;
        dirLight.position.set(m.sunPos[0], m.sunPos[1], m.sunPos[2]);
        yardWarmLight.intensity = m.nightGlow;
        harborBeaconLight.intensity = m.nightGlow * 0.9;
        renderer.toneMappingExposure = m.exposure;
        nightLampEmissiveMats.forEach((mat) => {
          mat.emissiveIntensity = m.nightGlow > 0 ? 0.95 : 0.12;
        });
      }

      function spawn3DPopup(worldPos, text, color, sizePx) {
        const el = document.createElement('div');
        el.className = 'float-popup';
        el.textContent = text;
        el.style.color = color || '#ffffff';
        el.style.fontSize = (sizePx || 24) + 'px';
        fxLayer.appendChild(el);
        activePopups.push({
          el,
          pos: worldPos.clone(),
          age: 0,
          maxAge: 1.2
        });
      }

      // =========================================================================
      // 5. High-Detail Procedural PBR Textures (Tree Rings, Planks, Cash, Water, Concrete)
      // =========================================================================
      function drawRoundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      }

      // 5.1 Tree Ring Cross-Section Texture (for log ends floating in water flume!)
      function makeLogRingTexture() {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#cfa05e';
        ctx.fillRect(0, 0, 128, 128);
        // Bark rim
        ctx.beginPath();
        ctx.arc(64, 64, 62, 0, Math.PI * 2);
        ctx.fillStyle = '#8c3b14';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(64, 64, 55, 0, Math.PI * 2);
        ctx.fillStyle = '#f3ca86';
        ctx.fill();
        // Concentric growth rings
        ctx.strokeStyle = '#c48a45';
        for (let r = 10; r < 52; r += 8) {
          ctx.lineWidth = r % 16 === 0 ? 2.5 : 1.6;
          ctx.beginPath();
          ctx.arc(64, 64, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Center pith
        ctx.beginPath();
        ctx.arc(64, 64, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#9a5b25';
        ctx.fill();
        const tex = new THREE.CanvasTexture(c);
        return tex;
      }

      // 5.2 Beveled Cedar Plank Grain Texture
      function makePlankTexture() {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#d16326';
        ctx.fillRect(0, 0, 128, 128);
        // Wood grain streaks
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(160,65,18,0.22)' : 'rgba(255,190,130,0.16)';
          ctx.fillRect(0, i * 7, 128, 3);
        }
        // Crisp dark chamfer border so stacked planks pop individually!
        ctx.strokeStyle = 'rgba(72, 26, 8, 0.55)';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, 122, 122);
        const tex = new THREE.CanvasTexture(c);
        return tex;
      }

      // 5.3 Banknote Bundle Texture ($100 banded green cash stacks!)
      function makeCashBillTexture() {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(0, 0, 128, 64);
        ctx.strokeStyle = '#166534';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, 120, 56);
        ctx.strokeStyle = '#bbf7d0';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, 108, 44);
        // Paper currency belly band in center
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(48, 2, 32, 60);
        ctx.fillStyle = '#15803d';
        ctx.font = '900 22px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 64, 33);
        return new THREE.CanvasTexture(c);
      }

      // 5.4 Industrial Concrete Expansion-Joint Grid Texture
      function makeConcreteGridTexture() {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#b4bcc4';
        ctx.fillRect(0, 0, 256, 256);
        // Subtle aggregate speckle
        for (let i = 0; i < 380; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(50,60,70,0.07)';
          ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
        }
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, 256, 256);
        ctx.beginPath();
        ctx.moveTo(128, 0); ctx.lineTo(128, 256);
        ctx.moveTo(0, 128); ctx.lineTo(256, 128);
        ctx.stroke();
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(9, 8);
        return tex;
      }

      // 5.5 Scrolling Water Caustics / Ripple Texture
      function makeWaterCausticsTexture() {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#258ce6';
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 28; i++) {
          const rx = (i * 47) % 240;
          const ry = (i * 83) % 240;
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.quadraticCurveTo(rx + 22, ry - 8, rx + 44, ry);
          ctx.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(5, 4);
        return tex;
      }

      // 5.6 Yellow-Black Diagonal Hazard Stripe Texture
      function makeHazardStripeTexture() {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#1e293b';
        for (let x = -128; x < 256; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 16, 0);
          ctx.lineTo(x + 144, 128);
          ctx.lineTo(x + 128, 128);
          ctx.closePath();
          ctx.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 1);
        return tex;
      }

      const logRingTex = makeLogRingTexture();
      const plankTex = makePlankTexture();
      const cashBillTex = makeCashBillTexture();
      const concreteTex = makeConcreteGridTexture();
      const waterTex = makeWaterCausticsTexture();
      const hazardTex = makeHazardStripeTexture();

      // Floor Pad Dynamic Canvas Renderer (Supports BUY, UP, SHIP, MECH, WORKSHOP)
      function drawDollarBillIcon(ctx, x, y, w, h) {
        drawRoundRect(ctx, x, y, w, h, 7);
        ctx.fillStyle = '#5fd068';
        ctx.fill();
        drawRoundRect(ctx, x + 4, y + 4, w - 8, h - 8, 4);
        ctx.strokeStyle = '#d9f99d';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 ' + Math.round(h * 0.62) + 'px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', x + w / 2, y + h / 2 + 1);
      }

      function drawShipIcon(ctx, cx, cy, scale) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-68, 8);
        ctx.lineTo(72, 8);
        ctx.lineTo(54, 34);
        ctx.lineTo(-52, 34);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-38, -16, 46, 20);
        ctx.fillRect(-20, -32, 22, 16);
        ctx.fillRect(24, -26, 7, 30);
        ctx.beginPath();
        ctx.moveTo(31, -22);
        ctx.lineTo(58, -6);
        ctx.lineTo(54, 0);
        ctx.lineTo(31, -14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      function updatePadCanvas(canvasEl, opts) {
        const ctx = canvasEl.getContext('2d');
        const W = canvasEl.width;
        const H = canvasEl.height;
        ctx.clearRect(0, 0, W, H);

        drawRoundRect(ctx, 6, 6, W - 12, H - 12, 32);
        ctx.fillStyle = opts.affordable ? '#ecfdf5' : '#e2e8f0';
        ctx.fill();

        drawRoundRect(ctx, 18, 18, W - 36, H - 36, 22);
        ctx.fillStyle = opts.maxed ? '#1e3a2f' : (opts.accentBg || '#26292e');
        ctx.fill();

        if (opts.progress > 0 && !opts.maxed) {
          ctx.save();
          drawRoundRect(ctx, 18, 18, W - 36, H - 36, 22);
          ctx.clip();
          ctx.fillStyle = 'rgba(74, 222, 128, 0.38)';
          const ph = (H - 36) * Math.min(1, opts.progress);
          ctx.fillRect(18, H - 18 - ph, W - 36, ph);
          ctx.restore();
        }

        if (opts.affordable && !opts.maxed) {
          drawRoundRect(ctx, 14, 14, W - 28, H - 28, 25);
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 6;
          ctx.stroke();
        }

        if (opts.kind === 'SHIP') {
          drawShipIcon(ctx, W / 2, 86, 1.08);
          ctx.fillStyle = '#bae6fd';
          ctx.font = '800 24px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(opts.subtitle || '远洋码头', W / 2, 138);
        } else if (opts.kind === 'SPECIAL') {
          ctx.fillStyle = '#fde047';
          ctx.font = '900 56px "Inter", "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(opts.iconText || 'NEW', W / 2, 74);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 27px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText(opts.subtitle || '', W / 2, 130);
        } else if (opts.kind === 'UP') {
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 64px "Inter", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText('UP', 36, 74);

          ctx.fillStyle = '#65d654';
          ctx.beginPath();
          ctx.moveTo(188, 36);
          ctx.lineTo(222, 72);
          ctx.lineTo(202, 72);
          ctx.lineTo(202, 108);
          ctx.lineTo(174, 108);
          ctx.lineTo(174, 72);
          ctx.lineTo(154, 72);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 25px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(opts.subtitle || '', W / 2, 134);
        } else if (opts.kind === 'BUY') {
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 70px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('BUY', W / 2, 80);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '700 25px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText(opts.subtitle || '运木重卡', W / 2, 132);
        }

        if (opts.maxed) {
          ctx.fillStyle = '#4ade80';
          ctx.font = '900 42px "Inter", "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('MAX 满级', W / 2, 194);
        } else {
          drawDollarBillIcon(ctx, 32, 166, 66, 46);
          ctx.fillStyle = opts.affordable ? '#ffffff' : '#94a3b8';
          ctx.font = '900 50px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(formatMoney(opts.cost), 168, 191);
        }
      }

      // =========================================================================
      // 6. Rich 3D World Environment, Animated Water, Sawmill & Industrial Props
      // =========================================================================
      const worldGroup = new THREE.Group();
      scene.add(worldGroup);

      // 6.1 Concrete Industrial Yard with Expansion-Joint Texture
      const concreteMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        roughness: 0.86,
        metalness: 0.04
      });
      const yardMesh = new THREE.Mesh(new THREE.BoxGeometry(58, 2, 44), concreteMat);
      yardMesh.position.set(0, -1.0, 9.5);
      yardMesh.receiveShadow = true;
      worldGroup.add(yardMesh);

      // Surrounded green meadow skirt so edges never float in void when zooming out
      const outerMeadow = new THREE.Mesh(
        new THREE.BoxGeometry(150, 1.6, 140),
        new THREE.MeshStandardMaterial({ color: 0x4d7c38, roughness: 0.95 })
      );
      outerMeadow.position.set(0, -1.45, 5);
      outerMeadow.receiveShadow = true;
      worldGroup.add(outerMeadow);

      // Highway asphalt export strip + Toll Export Archway at bottom-right
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
      const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(58, 2.03, 5.6), roadMat);
      roadMesh.position.set(0, -0.99, 27.6);
      roadMesh.receiveShadow = true;
      worldGroup.add(roadMesh);

      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let rx = -24; rx <= 24; rx += 4.2) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.28), stripeMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(rx, 0.05, 27.6);
        worldGroup.add(dash);
      }

      // Highway Export Gate Gantry Sign ("木材陆运出口")
      const gateGroup = new THREE.Group();
      gateGroup.position.set(20.5, 0, 27.6);
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.3, roughness: 0.6 });
      for (let gz of [-2.4, 2.4]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.2, 10), pillarMat);
        p.position.set(0, 2.1, gz);
        p.castShadow = true;
        gateGroup.add(p);
      }
      const gateSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 1.1, 5.4),
        new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.4 })
      );
      gateSign.position.set(0, 4.1, 0);
      gateSign.castShadow = true;
      gateGroup.add(gateSign);
      worldGroup.add(gateGroup);

      // Yard Street Lamps (glow warmly in Sunset/Night mode!)
      function createYardLamp(lx, lz) {
        const g = new THREE.Group();
        g.position.set(lx, 0, lz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 4.6, 8), pillarMat);
        pole.position.y = 2.3;
        pole.castShadow = true;
        g.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.14), pillarMat);
        arm.position.set(0.35, 4.55, 0);
        g.add(arm);
        const bulbMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xffb703,
          emissiveIntensity: 0.12
        });
        nightLampEmissiveMats.push(bulbMat);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.32), bulbMat);
        bulb.position.set(0.65, 4.45, 0);
        g.add(bulb);
        worldGroup.add(g);
      }
      createYardLamp(3.2, 2.2);
      createYardLamp(-11.5, 5.5);
      createYardLamp(19.5, 8.5);

      // 6.2 Top-Left Lush Forest Plateau + Rock Borders + Hazard Log Ramp
      const grassMat = new THREE.MeshStandardMaterial({ color: 0x76bc43, roughness: 0.85 });
      const forestBase = new THREE.Mesh(new THREE.BoxGeometry(31, 2.5, 27), grassMat);
      forestBase.position.set(-14.0, -0.75, -15.0);
      forestBase.receiveShadow = true;
      worldGroup.add(forestBase);

      // Decorative low-poly boulders & wildflowers in forest
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, flatShading: true });
      [[-25, -24, 1.3], [-24.5, -12, 0.9], [-2.2, -24.5, 1.1], [-18, -25.5, 1.4]].forEach(([rx, rz, rs]) => {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
        rock.position.set(rx, 0.65, rz);
        rock.castShadow = true;
        worldGroup.add(rock);
      });

      // Hazard-striped Log Drop-off Ramp feeding into the Water Flume
      const rampGroup = new THREE.Group();
      rampGroup.position.set(-12.8, 0.52, -2.5);
      const rampPlate = new THREE.Mesh(
        new THREE.BoxGeometry(7.6, 0.18, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 })
      );
      rampPlate.receiveShadow = true;
      rampGroup.add(rampPlate);
      const hazardMat = new THREE.MeshBasicMaterial({ map: hazardTex });
      const hazardBorder = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.22, 0.36), hazardMat);
      hazardBorder.position.set(0, 0.04, -1.5);
      rampGroup.add(hazardBorder);
      const hazardLeft = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 3.2), hazardMat);
      hazardLeft.position.set(-3.75, 0.04, 0);
      rampGroup.add(hazardLeft);
      const hazardRight = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 3.2), hazardMat);
      hazardRight.position.set(3.75, 0.04, 0);
      rampGroup.add(hazardRight);
      worldGroup.add(rampGroup);

      // 6.3 Top-Right Animated Deep Blue River / Harbor & Coastal Lighthouse
      const harborWaterMat = new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0x389ef2,
        roughness: 0.2,
        metalness: 0.1
      });
      const harborWater = new THREE.Mesh(new THREE.BoxGeometry(58, 1.85, 36), harborWaterMat);
      harborWater.position.set(27, -1.15, -18);
      harborWater.receiveShadow = true;
      worldGroup.add(harborWater);

      // Animated White Shoreline Foam Strip along the river seawall
      const foamMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65 });
      const foamStripH = new THREE.Mesh(new THREE.PlaneGeometry(34, 0.75), foamMat);
      foamStripH.rotation.x = -Math.PI / 2;
      foamStripH.position.set(17.5, -0.2, -1.75);
      worldGroup.add(foamStripH);

      const wallWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.48 });
      const seawallH = new THREE.Mesh(new THREE.BoxGeometry(32, 0.8, 0.6), wallWhiteMat);
      seawallH.position.set(16, 0.22, -1.2);
      seawallH.castShadow = true;
      seawallH.receiveShadow = true;
      worldGroup.add(seawallH);

      const seawallV = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.95, 27), wallWhiteMat);
      seawallV.position.set(1.2, 0.32, -15.0);
      seawallV.castShadow = true;
      worldGroup.add(seawallV);

      // Cute Red-and-White Harbor Lighthouse on the corner promontory (2.5, 0, -2.2)
      const lighthouseGroup = new THREE.Group();
      lighthouseGroup.position.set(2.4, 0, -2.2);
      const lhRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
      const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.82, 1.4, 12), wallWhiteMat);
      lhBase.position.y = 0.7;
      lhBase.castShadow = true;
      lighthouseGroup.add(lhBase);
      const lhMid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 1.3, 12), lhRedMat);
      lhMid.position.y = 2.05;
      lhMid.castShadow = true;
      lighthouseGroup.add(lhMid);
      const lhTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.1, 12), wallWhiteMat);
      lhTop.position.y = 3.25;
      lhTop.castShadow = true;
      lighthouseGroup.add(lhTop);
      const lhLanternMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.4
      });
      nightLampEmissiveMats.push(lhLanternMat);
      const lhLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.55, 10), lhLanternMat);
      lhLantern.position.y = 4.05;
      lighthouseGroup.add(lhLantern);
      const lhCap = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.65, 12), lhRedMat);
      lhCap.position.y = 4.65;
      lighthouseGroup.add(lhCap);
      worldGroup.add(lighthouseGroup);

      // 6.4 Water Log Flume / Timber Basin (集木漂流水槽)
      const flumeGroup = new THREE.Group();
      worldGroup.add(flumeGroup);

      const flumeWaterMat = new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0x72cdf7,
        roughness: 0.18,
        metalness: 0.06
      });
      const flumeWater = new THREE.Mesh(new THREE.PlaneGeometry(16.6, 4.4), flumeWaterMat);
      flumeWater.rotation.x = -Math.PI / 2;
      flumeWater.position.set(-10.5, 0.17, 1.0);
      flumeWater.receiveShadow = true;
      flumeGroup.add(flumeWater);

      const flumeNorthWall = new THREE.Mesh(new THREE.BoxGeometry(17.0, 0.72, 0.42), wallWhiteMat);
      flumeNorthWall.position.set(-10.5, 0.36, -1.2);
      flumeNorthWall.castShadow = true;
      flumeGroup.add(flumeNorthWall);

      const flumeSouthWall = new THREE.Mesh(new THREE.BoxGeometry(17.0, 0.72, 0.42), wallWhiteMat);
      flumeSouthWall.position.set(-10.5, 0.36, 3.2);
      flumeSouthWall.castShadow = true;
      flumeGroup.add(flumeSouthWall);

      const flumeEastWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 4.8), wallWhiteMat);
      flumeEastWall.position.set(-2.2, 0.36, 1.0);
      flumeEastWall.castShadow = true;
      flumeGroup.add(flumeEastWall);

      // 6.5 Upgraded Automated Sawmill Complex (Conveyor + Triple Blades + Cyclone Silo)
      const sawmillGroup = new THREE.Group();
      sawmillGroup.position.set(-3.2, 0.0, 3.6);
      worldGroup.add(sawmillGroup);

      const millArch = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 1.9, 1.35),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 })
      );
      millArch.position.set(0, 0.95, 0);
      millArch.castShadow = true;
      sawmillGroup.add(millArch);

      const millRoof = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.38, 1.75),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 })
      );
      millRoof.position.set(0, 2.05, 0);
      millRoof.castShadow = true;
      sawmillGroup.add(millRoof);

      // Sawdust Cyclone Silo next to sawmill
      const silo = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 2.2, 12),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.45, roughness: 0.35 })
      );
      silo.position.set(-2.4, 1.3, -0.1);
      silo.castShadow = true;
      sawmillGroup.add(silo);
      const siloCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 0.55, 12),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
      );
      siloCone.position.set(-2.4, 2.68, -0.1);
      sawmillGroup.add(siloCone);

      const sawBlades = [];
      const bladeGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.08, 18);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.8, roughness: 0.2 });
      for (let i = -1; i <= 1; i++) {
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.rotation.z = Math.PI / 2;
        blade.position.set(i * 1.05, 0.74, 0.6);
        sawmillGroup.add(blade);
        sawBlades.push(blade);
      }

      // =========================================================================
      // 7. Forest Ecosystem: Pines, Giant Redwoods & Shimmering Golden Treasure Trees!
      // =========================================================================
      const trees = [];
      const treeClickableMeshes = [];

      const barkRedwoodMat = new THREE.MeshStandardMaterial({ color: 0x7c3616, roughness: 0.88 });
      const barkPineMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.88 });
      const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x258039, roughness: 0.72 });
      const leafBrightMat = new THREE.MeshStandardMaterial({ color: 0x3eb349, roughness: 0.72 });
      const leafGoldDarkMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.28,
        roughness: 0.35,
        metalness: 0.3
      });
      const leafGoldBrightMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xfacc15,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.35
      });

      function createTree(x, z, isGiantRedwood) {
        const root = new THREE.Group();
        root.position.set(x, 0.5, z);
        worldGroup.add(root);

        const stumpRadius = isGiantRedwood ? 0.95 : 0.42;
        const stump = new THREE.Mesh(
          new THREE.CylinderGeometry(stumpRadius * 0.9, stumpRadius * 1.15, 0.45, 10),
          barkRedwoodMat
        );
        stump.position.y = 0.22;
        stump.castShadow = true;
        root.add(stump);

        const stumpTop = new THREE.Mesh(
          new THREE.CylinderGeometry(stumpRadius * 0.86, stumpRadius * 0.86, 0.06, 10),
          new THREE.MeshBasicMaterial({ map: logRingTex })
        );
        stumpTop.position.y = 0.46;
        root.add(stumpTop);

        const body = new THREE.Group();
        body.position.y = 0.35;
        root.add(body);

        const foliageMeshes = [];
        if (isGiantRedwood) {
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.75, 1.05, 6.8, 10),
            barkRedwoodMat
          );
          trunk.position.y = 3.4;
          trunk.castShadow = true;
          body.add(trunk);

          const crown1 = new THREE.Mesh(new THREE.ConeGeometry(2.25, 3.2, 9), leafDarkMat);
          crown1.position.y = 6.6;
          crown1.castShadow = true;
          body.add(crown1);

          const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.6, 9), leafBrightMat);
          crown2.position.y = 8.2;
          crown2.castShadow = true;
          body.add(crown2);

          foliageMeshes.push(crown1, crown2);
          treeClickableMeshes.push(trunk, crown1, crown2);
        } else {
          const scale = 0.86 + Math.random() * 0.42;
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28 * scale, 0.38 * scale, 1.6 * scale, 8),
            barkPineMat
          );
          trunk.position.y = 0.8 * scale;
          trunk.castShadow = true;
          body.add(trunk);

          const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.45 * scale, 2.0 * scale, 8), leafDarkMat);
          c1.position.y = 1.9 * scale;
          c1.castShadow = true;
          body.add(c1);

          const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.15 * scale, 1.75 * scale, 8), leafBrightMat);
          c2.position.y = 2.95 * scale;
          c2.castShadow = true;
          body.add(c2);

          const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.8 * scale, 1.4 * scale, 8), leafBrightMat);
          c3.position.y = 3.85 * scale;
          c3.castShadow = true;
          body.add(c3);

          foliageMeshes.push(c1, c2, c3);
          treeClickableMeshes.push(trunk, c1, c2, c3);
        }

        // Golden Halo Ring when mutated into a Golden Treasure Tree!
        const goldRing = new THREE.Mesh(
          new THREE.RingGeometry(0.95, 1.25, 24),
          new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })
        );
        goldRing.rotation.x = -Math.PI / 2;
        goldRing.position.y = 0.08;
        goldRing.visible = false;
        root.add(goldRing);

        const treeObj = {
          root,
          body,
          foliageMeshes,
          goldRing,
          x,
          z,
          isGiant: isGiantRedwood,
          isGolden: false,
          maxHp: isGiantRedwood ? 4 : 2,
          hp: isGiantRedwood ? 4 : 2,
          state: 'ALIVE',
          timer: 0,
          shake: 0,
          fallAngle: 0,
          logYield: isGiantRedwood ? 5 : 3
        };

        body.traverse((child) => {
          if (child.isMesh) child.userData.treeObj = treeObj;
        });

        trees.push(treeObj);
        return treeObj;
      }

      function setTreeGolden(treeObj, golden) {
        treeObj.isGolden = golden;
        treeObj.goldRing.visible = golden;
        treeObj.foliageMeshes.forEach((m, idx) => {
          if (golden) {
            m.material = idx === 0 ? leafGoldDarkMat : leafGoldBrightMat;
          } else {
            m.material = idx === 0 ? leafDarkMat : leafBrightMat;
          }
        });
      }

      const treeCoords = [
        [-23.5, -22.5, true], [-17.5, -23.0, true], [-10.5, -22.5, true], [-4.2, -22.8, false],
        [-23.5, -16.0, true], [-18.0, -16.5, false], [-12.5, -17.5, false], [-6.5, -18.5, true],
        [-22.0, -10.5, false], [-17.8, -11.5, false], [-13.5, -12.5, false], [-9.0, -13.5, false], [-4.5, -13.2, false],
        [-23.5, -6.8, false], [-19.2, -7.4, false], [-14.8, -8.0, false], [-10.2, -8.2, false], [-5.5, -8.0, false],
        [-14.2, -22.5, false], [-7.5, -15.8, false], [-20.5, -19.5, false], [-3.2, -17.0, false]
      ];
      treeCoords.forEach(([tx, tz, giant]) => createTree(tx, tz, giant));
      // Start with 1 shimmering Golden Tree right in the forest to entice the player!
      setTreeGolden(trees[10], true);

      // =========================================================================
      // 8. Textured Logs in Water Flume + Plank Depot + Furniture Pallets + Cash Stack
      // =========================================================================
      const MAX_VISUAL_LOGS = 76;
      const logBarkMat = new THREE.MeshStandardMaterial({ color: 0x9c4215, roughness: 0.78 });
      const logEndRingMat = new THREE.MeshStandardMaterial({ map: logRingTex, roughness: 0.6 });
      const logMaterials = [logBarkMat, logEndRingMat, logEndRingMat];
      const singleLogGeo = new THREE.CylinderGeometry(0.24, 0.24, 1.55, 12);

      const visualFlumeLogs = [];
      for (let i = 0; i < MAX_VISUAL_LOGS; i++) {
        const mesh = new THREE.Mesh(singleLogGeo, logMaterials);
        mesh.castShadow = true;
        mesh.visible = false;
        worldGroup.add(mesh);
        visualFlumeLogs.push({
          mesh,
          active: false,
          x: -14,
          z: 1.0,
          yaw: (Math.random() - 0.5) * 0.9,
          bobOffset: Math.random() * Math.PI * 2,
          layer: 0
        });
      }

      function syncFlumeVisualLogs(count) {
        const desired = Math.min(MAX_VISUAL_LOGS, Math.floor(count));
        let activeCount = 0;
        for (let i = 0; i < MAX_VISUAL_LOGS; i++) {
          if (visualFlumeLogs[i].active) activeCount++;
        }
        while (activeCount < desired) {
          const slot = visualFlumeLogs.find((l) => !l.active);
          if (!slot) break;
          slot.active = true;
          slot.mesh.visible = true;
          slot.x = -17.0 + Math.random() * 4.5;
          slot.z = -0.55 + Math.random() * 3.1;
          slot.yaw = (Math.random() - 0.5) * 1.1;
          slot.layer = activeCount > 38 ? 1 : 0;
          activeCount++;
        }
        while (activeCount > desired) {
          let rightmost = null;
          for (let i = 0; i < MAX_VISUAL_LOGS; i++) {
            const l = visualFlumeLogs[i];
            if (l.active && (!rightmost || l.x > rightmost.x)) rightmost = l;
          }
          if (!rightmost) break;
          rightmost.active = false;
          rightmost.mesh.visible = false;
          activeCount--;
        }
      }

      syncFlumeVisualLogs(state.logsInFlume);
      visualFlumeLogs.forEach((l, idx) => {
        if (l.active) {
          l.x = -3.4 - (idx % 12) * 0.95 - Math.random() * 0.4;
          l.z = -0.5 + (idx % 5) * 0.72 + (Math.random() - 0.5) * 0.2;
        }
      });

      // 8.2 Giant Neat Plank Depot Stack (with beveled cedar plank texture!)
      const DEPOT_POS = new THREE.Vector3(-4.2, 0.05, 6.2);
      const MAX_VISUAL_PLANKS = 300;
      const plankGeo = new THREE.BoxGeometry(0.66, 0.24, 1.02);
      const plankMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.62 });
      const plankInstanced = new THREE.InstancedMesh(plankGeo, plankMat, MAX_VISUAL_PLANKS);
      plankInstanced.castShadow = true;
      plankInstanced.receiveShadow = true;
      worldGroup.add(plankInstanced);

      const depotPad = new THREE.Mesh(
        new THREE.BoxGeometry(8.2, 0.08, 6.2),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
      );
      depotPad.position.copy(DEPOT_POS);
      depotPad.receiveShadow = true;
      worldGroup.add(depotPad);

      const dummyObj = new THREE.Object3D();
      function updateDepotPlankInstances() {
        const count = Math.min(MAX_VISUAL_PLANKS, Math.max(0, Math.floor(state.planksInDepot)));
        const cols = 10;
        const rows = 5;
        for (let i = 0; i < count; i++) {
          const layer = Math.floor(i / (cols * rows));
          const rem = i % (cols * rows);
          const col = rem % cols;
          const row = Math.floor(rem / cols);
          dummyObj.position.set(
            DEPOT_POS.x - 3.25 + col * 0.72,
            0.22 + layer * 0.26,
            DEPOT_POS.z - 2.15 + row * 1.08
          );
          dummyObj.rotation.set(0, 0, 0);
          dummyObj.updateMatrix();
          plankInstanced.setMatrixAt(i, dummyObj.matrix);
        }
        plankInstanced.count = count;
        plankInstanced.instanceMatrix.needsUpdate = true;
      }
      updateDepotPlankInstances();

      // 8.3 3D Banded Banknote Cash Stack
      const CASH_STACK_POS = new THREE.Vector3(1.5, 0.05, 5.6);
      const MAX_VISUAL_BILLS = 108;
      const billGeo = new THREE.BoxGeometry(0.7, 0.16, 0.4);
      const billSideMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 });
      const billTopMat = new THREE.MeshStandardMaterial({ map: cashBillTex, roughness: 0.45 });
      const billMaterials = [billSideMat, billSideMat, billTopMat, billSideMat, billSideMat, billSideMat];
      const billInstanced = new THREE.InstancedMesh(billGeo, billMaterials, MAX_VISUAL_BILLS);
      billInstanced.castShadow = true;
      worldGroup.add(billInstanced);

      const cashHitbox = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 3.4, 3.4),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      cashHitbox.position.set(CASH_STACK_POS.x, 1.4, CASH_STACK_POS.z);
      worldGroup.add(cashHitbox);

      function updateCashStackInstances() {
        const visualBills = Math.min(
          MAX_VISUAL_BILLS,
          state.groundCashValue > 0 ? Math.max(1, Math.ceil(state.groundCashValue / 45)) : 0
        );
        const cols = 3;
        const rows = 3;
        for (let i = 0; i < visualBills; i++) {
          const layer = Math.floor(i / (cols * rows));
          const rem = i % (cols * rows);
          const col = rem % cols;
          const row = Math.floor(rem / cols);
          dummyObj.position.set(
            CASH_STACK_POS.x - 0.76 + col * 0.78,
            0.16 + layer * 0.18,
            CASH_STACK_POS.z - 0.5 + row * 0.48
          );
          dummyObj.rotation.set(0, 0, 0);
          dummyObj.updateMatrix();
          billInstanced.setMatrixAt(i, dummyObj.matrix);
        }
        billInstanced.count = visualBills;
        billInstanced.instanceMatrix.needsUpdate = true;
      }

      function depositGroundCash(amount, popupPos) {
        state.groundCashValue += amount;
        state.totalEarned += amount;
        if (state.groundCashValue > 12000) {
          const extra = state.groundCashValue - 12000;
          state.groundCashValue = 12000;
          state.cash += extra;
        }
        updateCashStackInstances();
        if (popupPos) {
          spawn3DPopup(popupPos, '+' + formatMoney(amount), '#fef08a', amount >= 450 ? 30 : 21);
        }
      }

      
      updateCashStackInstances();

      // =========================================================================
      // 9. New Expansion #1: Fine Furniture Workshop & Luxury Crate Depot ($1,200)
      // =========================================================================
      const WORKSHOP_POS = new THREE.Vector3(-18.5, 0, 7.2);
      const FURN_DEPOT_POS = new THREE.Vector3(-12.6, 0.05, 6.8);

      const workshopGroup = new THREE.Group();
      workshopGroup.position.copy(WORKSHOP_POS);
      workshopGroup.visible = state.workshopLevel > 0;
      worldGroup.add(workshopGroup);

      // Cozy timber-framed woodworking hall with warm glowing windows & pitched roof
      const wsWalls = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 3.0, 4.8),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 })
      );
      wsWalls.position.y = 1.5;
      wsWalls.castShadow = true;
      wsWalls.receiveShadow = true;
      workshopGroup.add(wsWalls);

      const wsRoof = new THREE.Mesh(
        new THREE.ConeGeometry(4.3, 1.9, 4),
        new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.6 })
      );
      wsRoof.rotation.y = Math.PI / 4;
      wsRoof.position.y = 3.95;
      wsRoof.castShadow = true;
      workshopGroup.add(wsRoof);

      const wsWindowMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.35
      });
      nightLampEmissiveMats.push(wsWindowMat);
      for (let wx of [-1.4, 1.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.12), wsWindowMat);
        win.position.set(wx, 1.7, 2.42);
        workshopGroup.add(win);
      }

      // Animated Rotating Gear / Saw Wheel on front gable of Furniture Workshop
      const wsGear = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.14, 8, 12),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.3 })
      );
      wsGear.position.set(0, 2.85, 2.46);
      workshopGroup.add(wsGear);

      // Conveyor connecting Plank Depot (-8.3, 6.5) to Workshop (-15.6, 6.8)
      const wsConveyor = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 0.35, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
      );
      wsConveyor.position.set(4.8, 0.25, -0.4);
      workshopGroup.add(wsConveyor);

      // Instanced Luxury Furniture Crates Stack (Golden-trimmed walnut crates!)
      const MAX_VISUAL_FURN = 96;
      const furnGeo = new THREE.BoxGeometry(0.76, 0.56, 0.76);
      const furnMat = new THREE.MeshStandardMaterial({
        color: 0x9333ea,
        roughness: 0.45,
        metalness: 0.15
      });
      // Actually warm mahogany + gold crate color looks way more authentic to woodworking!
      furnMat.color.setHex(0x854d0e);
      const furnInstanced = new THREE.InstancedMesh(furnGeo, furnMat, MAX_VISUAL_FURN);
      furnInstanced.castShadow = true;
      worldGroup.add(furnInstanced);

      function updateFurnitureInstances() {
        const count = Math.min(MAX_VISUAL_FURN, Math.max(0, Math.floor(state.furnitureInDepot)));
        const cols = 4;
        const rows = 4;
        for (let i = 0; i < count; i++) {
          const layer = Math.floor(i / (cols * rows));
          const rem = i % (cols * rows);
          const col = rem % cols;
          const row = Math.floor(rem / cols);
          dummyObj.position.set(
            FURN_DEPOT_POS.x - 1.3 + col * 0.86,
            0.32 + layer * 0.58,
            FURN_DEPOT_POS.z - 1.3 + row * 0.86
          );
          dummyObj.rotation.set(0, 0, 0);
          dummyObj.updateMatrix();
          furnInstanced.setMatrixAt(i, dummyObj.matrix);
        }
        furnInstanced.count = count;
        furnInstanced.instanceMatrix.needsUpdate = true;
      }
      updateFurnitureInstances();

      // =========================================================================
      // 10. New Expansion #2: Tracked Heavy Forestry Harvester Mech ($800)
      // =========================================================================
      const harvesterMech = (function buildHarvesterMech() {
        const g = new THREE.Group();
        g.position.set(-4.5, 0.5, -5.2);
        g.visible = state.mechLevel > 0;

        const trackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
        const yellowBodyMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.18 });

        const trackL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 2.4), trackMat);
        trackL.position.set(-0.95, 0.29, 0);
        trackL.castShadow = true;
        g.add(trackL);

        const trackR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 2.4), trackMat);
        trackR.position.set(0.95, 0.29, 0);
        trackR.castShadow = true;
        g.add(trackR);

        const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 2.1), yellowBodyMat);
        hull.position.set(0, 0.78, -0.05);
        hull.castShadow = true;
        g.add(hull);

        const cab = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 1.05, 1.25),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 })
        );
        cab.position.set(0, 1.62, -0.2);
        cab.castShadow = true;
        g.add(cab);

        const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.18, 1.4), yellowBodyMat);
        cabRoof.position.set(0, 2.2, -0.2);
        g.add(cabRoof);

        // Dual Rotating Front Harvester Saw Discs!
        const armPivot = new THREE.Group();
        armPivot.position.set(0, 0.82, 1.05);
        const boom = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.9), yellowBodyMat);
        boom.position.set(0, 0, 0.35);
        armPivot.add(boom);

        const discL = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.08, 16), bladeMat);
        discL.position.set(-0.55, -0.08, 0.78);
        armPivot.add(discL);

        const discR = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.08, 16), bladeMat);
        discR.position.set(0.55, -0.08, 0.78);
        armPivot.add(discR);

        g.add(armPivot);
        worldGroup.add(g);

        return {
          group: g,
          discL,
          discR,
          targetTree: null,
          chopTimer: 0
        };
    })();

      const interactivePads = [];
      const padClickMeshes = [];

      function createFloorPad(config) {
        const cnv = document.createElement('canvas');
        cnv.width = 256;
        cnv.height = 256;
        const tex = new THREE.CanvasTexture(cnv);
        tex.anisotropy = 4;

        const w = config.size || 2.85;
        const h = config.size || 2.85;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, 0.15, h),
          [
            wallWhiteMat, wallWhiteMat,
            new THREE.MeshBasicMaterial({ map: tex }),
            wallWhiteMat, wallWhiteMat, wallWhiteMat
          ]
        );
        mesh.position.set(config.x, config.y !== undefined ? config.y : 0.08, config.z);
        mesh.receiveShadow = true;
        worldGroup.add(mesh);

        let glowMesh = null;
        if (config.waterGlow) {
          glowMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(w + 1.6, h + 1.6),
            new THREE.MeshBasicMaterial({
              color: 0x7dd3fc,
              transparent: true,
              opacity: 0.45
            })
          );
          glowMesh.rotation.x = -Math.PI / 2;
          glowMesh.position.set(config.x, (config.y || 0.08) - 0.04, config.z);
          worldGroup.add(glowMesh);
        }

        const pad = {
          id: config.id,
          kind: config.kind,
          iconText: config.iconText || '',
          accentBg: config.accentBg || '#26292e',
          getSubtitle: config.getSubtitle || (() => config.subtitle || ''),
          x: config.x,
          z: config.z,
          radius: w * 0.68,
          mesh,
          glowMesh,
          cnv,
          tex,
          getCost: config.getCost,
          isVisible: config.isVisible || (() => true),
          isMaxed: config.isMaxed || (() => false),
          onTrigger: config.onTrigger,
          standProgress: 0,
          lastCacheKey: ''
        };

        mesh.userData.padObj = pad;
        padClickMeshes.push(mesh);
        interactivePads.push(pad);
        return pad;
      }

      function refreshAllPads(force) {
        for (let i = 0; i < interactivePads.length; i++) {
          const p = interactivePads[i];
          const vis = p.isVisible();
          p.mesh.visible = vis;
          if (p.glowMesh) p.glowMesh.visible = vis;
          if (!vis) continue;

          const maxed = p.isMaxed();
          const cost = maxed ? 0 : p.getCost();
          const affordable = !maxed && state.cash >= cost;
          const subtitle = p.getSubtitle();
          const progBucket = Math.round(p.standProgress * 20);
          const key = `${vis}_${maxed}_${cost}_${affordable}_${progBucket}_${subtitle}`;
          if (force || key !== p.lastCacheKey) {
            p.lastCacheKey = key;
            updatePadCanvas(p.cnv, {
              kind: p.kind,
              iconText: p.iconText,
              accentBg: p.accentBg,
              subtitle,
              cost,
              affordable,
              maxed,
              progress: p.standProgress
            });
            p.tex.needsUpdate = true;
          }
        }
      }

      const UPGRADE_DEFS = [
        { key: 'logger', title: '自动伐木队', desc: '森林伐木工人数与挥锯速度', x: 6.0, z: 1.8 },
        { key: 'sawmill', title: '极速排锯机', desc: '提升原木切割速度与出板率', x: 9.6, z: 1.8 },
        { key: 'truck', title: '重卡引擎改装', desc: '车队速度、载重与涂装进化', x: 13.2, z: 1.8 },
        { key: 'value', title: '精制木料提价', desc: '木板单价与水槽/堆场总容量', x: 16.8, z: 1.8 }
      ];

      UPGRADE_DEFS.forEach((u) => {
        createFloorPad({
          id: 'up_' + u.key,
          kind: 'UP',
          getSubtitle: () => u.title.slice(0, 4) + ' Lv' + state.upgrades[u.key],
          x: u.x,
          z: u.z,
          size: 2.95,
          getCost: () => getUpgradeCost(u.key),
          isMaxed: () => state.upgrades[u.key] >= 10,
          onTrigger: () => buyUpgrade(u.key)
        });
      });

      // Water Cargo Ship Pad ($600)
      const shipPad = createFloorPad({
        id: 'ship_unlock',
        kind: 'SHIP',
        getSubtitle: () => state.shipLevel === 0 ? '远洋码头' : '巨轮 Lv.' + state.shipLevel,
        x: 11.5,
        z: -8.5,
        y: -0.16,
        size: 5.4,
        waterGlow: true,
        getCost: () => getShipCost(),
        isMaxed: () => state.shipLevel >= 6,
        onTrigger: () => buyOrUpgradeShip()
      });

      // Forestry Harvester Mech Pad ($800) right at forest entrance!
      const mechPad = createFloorPad({
        id: 'mech_unlock',
        kind: 'SPECIAL',
        iconText: '🚜机甲',
        accentBg: '#3b2f13',
        getSubtitle: () => state.mechLevel === 0 ? '伐木机甲' : '机甲 Lv.' + state.mechLevel,
        x: -2.5,
        z: -4.6,
        y: 0.58,
        size: 3.1,
        getCost: () => getMechCost(),
        isMaxed: () => state.mechLevel >= 5,
        onTrigger: () => buyOrUpgradeMech()
      });

      // Fine Furniture Workshop Pad ($1,200) on left yard!
      const workshopPad = createFloorPad({
        id: 'workshop_unlock',
        kind: 'SPECIAL',
        iconText: '🪑工坊',
        accentBg: '#311b47',
        getSubtitle: () => state.workshopLevel === 0 ? '家具深加工' : '工坊 Lv.' + state.workshopLevel,
        x: -17.2,
        z: 11.4,
        y: 0.08,
        size: 3.3,
        getCost: () => getWorkshopCost(),
        isMaxed: () => state.workshopLevel >= 6,
        onTrigger: () => buyOrUpgradeWorkshop()
      });

      // =========================================================================
      // 12. Parking Bays & Detailed Trucks (Headlights, Rolling Wheels & Tier Liveries!)
      // =========================================================================
      const truckBays = [];
      const trucks = [];

      const bayLineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 6; col++) {
          const idx = row * 6 + col;
          const bx = -10.5 + col * 4.7;
          const bz = 13.4 + row * 7.8;

          const leftLine = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 5.0), bayLineMat);
          leftLine.rotation.x = -Math.PI / 2;
          leftLine.position.set(bx - 1.85, 0.03, bz);
          worldGroup.add(leftLine);

          const rightLine = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 5.0), bayLineMat);
          rightLine.rotation.x = -Math.PI / 2;
          rightLine.position.set(bx + 1.85, 0.03, bz);
          worldGroup.add(rightLine);

          const backLine = new THREE.Mesh(new THREE.PlaneGeometry(3.88, 0.18), bayLineMat);
          backLine.rotation.x = -Math.PI / 2;
          backLine.position.set(bx, 0.03, bz + 2.45);
          worldGroup.add(backLine);

          const bayNumber = idx + 1;
          const pad = createFloorPad({
            id: 'buy_truck_' + bayNumber,
            kind: 'BUY',
            subtitle: bayNumber + '号车位',
            x: bx,
            z: bz - 0.3,
            size: 2.75,
            getCost: () => getTruckCost(state.trucksOwned + 1),
            isVisible: () => bayNumber > state.trucksOwned && bayNumber <= state.trucksOwned + 4,
            onTrigger: () => buyNextTruck(bayNumber)
          });

          truckBays.push({ index: idx, x: bx, z: bz, pad });
        }
      }

      const cabWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 });
      const glassDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.18 });
      const truckOrangeMat = new THREE.MeshStandardMaterial({ color: 0xd96b27, roughness: 0.5 });
      const truckOrangeSideMat = new THREE.MeshStandardMaterial({ color: 0xea7c36, roughness: 0.5 });
      const chassisMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.8 });
      const hubcapMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.3 });
      const headlightMat = new THREE.MeshStandardMaterial({
        color: 0xfef9c3,
        emissive: 0xfde047,
        emissiveIntensity: 0.15
      });
      nightLampEmissiveMats.push(headlightMat);

      function syncTruckLiveryColors() {
        if (state.upgrades.truck >= 7) {
          // Tier 3 Gold-Crimson Heavy Hauler Livery
          truckOrangeMat.color.setHex(0xb91c1c);
          truckOrangeSideMat.color.setHex(0xf59e0b);
        } else if (state.upgrades.truck >= 4) {
          // Tier 2 Amber-Red Turbo Hauler
          truckOrangeMat.color.setHex(0xc2410c);
          truckOrangeSideMat.color.setHex(0xfb923c);
        } else {
          // Classic Screenshot Orange
          truckOrangeMat.color.setHex(0xd96b27);
          truckOrangeSideMat.color.setHex(0xea7c36);
        }
      }
      syncTruckLiveryColors();

      function createTruckMesh() {
        const g = new THREE.Group();

        const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 4.15), chassisMat);
        chassis.position.set(0, 0.42, 0);
        chassis.castShadow = true;
        g.add(chassis);

        // Front Chrome Grille & Bumper
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 0.18), hubcapMat);
        bumper.position.set(0, 0.46, 2.06);
        g.add(bumper);

        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.26, 1.26), cabWhiteMat);
        cab.position.set(0, 1.15, 1.38);
        cab.castShadow = true;
        g.add(cab);

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.55, 0.12), glassDarkMat);
        windshield.position.set(0, 1.36, 1.98);
        g.add(windshield);

        // Headlights + Roof Amber Beacon
        for (let hx of [-0.66, 0.66]) {
          const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headlightMat);
          hl.position.set(hx, 0.72, 2.03);
          g.add(hl);
        }
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8),
          new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.45 })
        );
        beacon.position.set(0, 1.86, 1.38);
        g.add(beacon);

        // Cargo Flatbed
        const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.2, 2.65), truckOrangeMat);
        bedFloor.position.set(0, 0.68, -0.68);
        bedFloor.castShadow = true;
        g.add(bedFloor);

        const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 2.65), truckOrangeSideMat);
        wallL.position.set(-0.91, 1.05, -0.68);
        wallL.castShadow = true;
        g.add(wallL);

        const wallR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 2.65), truckOrangeSideMat);
        wallR.position.set(0.91, 1.05, -0.68);
        wallR.castShadow = true;
        g.add(wallR);

        const wallBack = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.68, 0.14), truckOrangeSideMat);
        wallBack.position.set(0, 1.05, -1.94);
        wallBack.castShadow = true;
        g.add(wallBack);

        // 4 Rotating Wheels with Chrome Rims
        const wheels = [];
        const wheelGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.3, 12);
        const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.32, 8);
        [
          [-0.95, 0.37, 1.28], [0.95, 0.37, 1.28],
          [-0.95, 0.37, -1.25], [0.95, 0.37, -1.25]
        ].forEach(([wx, wy, wz]) => {
          const wg = new THREE.Group();
          wg.position.set(wx, wy, wz);
          const tire = new THREE.Mesh(wheelGeo, chassisMat);
          tire.rotation.z = Math.PI / 2;
          wg.add(tire);
          const rim = new THREE.Mesh(rimGeo, hubcapMat);
          rim.rotation.z = Math.PI / 2;
          wg.add(rim);
          g.add(wg);
          wheels.push(wg);
        });

        const cargoLayers = [];
        for (let l = 0; l < 6; l++) {
          const layerMesh = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.2, 2.25), plankMat);
          layerMesh.position.set(0, 0.88 + l * 0.22, -0.65);
          layerMesh.visible = false;
          layerMesh.castShadow = true;
          g.add(layerMesh);
          cargoLayers.push(layerMesh);
        }

        worldGroup.add(g);
        return { group: g, cargoLayers, wheels };
      }

      function spawnTruckForBay(bayIndex) {
        const bay = truckBays[bayIndex];
        const built = createTruckMesh();
        built.group.position.set(bay.x, 0, bay.z);
        trucks.push({
          bayIndex,
          group: built.group,
          cargoLayers: built.cargoLayers,
          wheels: built.wheels,
          state: 'TO_LOAD',
          carrying: 0,
          carryingFurniture: 0,
          timer: 0,
          sellMode: 'HIGHWAY',
          target: new THREE.Vector3(DEPOT_POS.x - 1.5 + (bayIndex % 4) * 1.4, 0, DEPOT_POS.z + 3.8)
        });
      }

      for (let i = 0; i < state.trucksOwned; i++) {
        spawnTruckForBay(i);
      }

      // =========================================================================
      // 13. Harbor Pier, Animated Yellow Portal Gantry Crane & Ocean Freighter!
      // =========================================================================
      const harborDockGroup = new THREE.Group();
      harborDockGroup.position.set(17.5, 0, -1.4);
      harborDockGroup.visible = state.shipLevel > 0;
      worldGroup.add(harborDockGroup);

      const pierDeck = new THREE.Mesh(
        new THREE.BoxGeometry(8.4, 0.48, 5.4),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 })
      );
      pierDeck.position.set(0, 0.16, -2.3);
      pierDeck.castShadow = true;
      pierDeck.receiveShadow = true;
      harborDockGroup.add(pierDeck);

      for (let bx of [-3.4, 3.4]) {
        const bollard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.25, 0.3, 0.8, 10),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
        );
        bollard.position.set(bx, 0.6, -4.5);
        harborDockGroup.add(bollard);
      }

      // Animated Yellow Harbor Gantry Crane (港口旋转起重吊机!)
      const craneYellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.25 });
      const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.2, 10), pillarMat);
      craneBase.position.set(-2.4, 0.8, -3.2);
      craneBase.castShadow = true;
      harborDockGroup.add(craneBase);

      const craneTurret = new THREE.Group();
      craneTurret.position.set(-2.4, 1.4, -3.2);
      const craneCab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 1.4), craneYellowMat);
      craneCab.position.y = 0.65;
      craneCab.castShadow = true;
      craneTurret.add(craneCab);

      const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 6.6), craneYellowMat);
      craneBoom.position.set(0, 2.2, -2.2);
      craneBoom.rotation.x = 0.38;
      craneBoom.castShadow = true;
      craneTurret.add(craneBoom);

      const craneCable = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6),
        new THREE.MeshBasicMaterial({ color: 0x1e293b })
      );
      craneCable.position.set(0, 1.9, -4.8);
      craneTurret.add(craneCable);
      harborDockGroup.add(craneTurret);

      // Cargo Freighter Ship + Wake Foam Trail
      const cargoShipGroup = new THREE.Group();
      cargoShipGroup.position.set(17.5, -0.35, -8.8);
      cargoShipGroup.visible = state.shipLevel > 0;
      worldGroup.add(cargoShipGroup);

      const shipHullMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });
      const shipUpperHullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
      const shipDeckMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });

      const shipHullLower = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.3, 4.5), shipHullMat);
      shipHullLower.position.set(0, 0.55, 0);
      shipHullLower.castShadow = true;
      cargoShipGroup.add(shipHullLower);

      const shipHullUpper = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.92, 4.8), shipUpperHullMat);
      shipHullUpper.position.set(0.25, 1.45, 0);
      shipHullUpper.castShadow = true;
      cargoShipGroup.add(shipHullUpper);

      const shipDeck = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.15, 4.3), shipDeckMat);
      shipDeck.position.set(0.25, 1.95, 0);
      cargoShipGroup.add(shipDeck);

      const shipBridge = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.6, 3.7), cabWhiteMat);
      shipBridge.position.set(-4.3, 3.15, 0);
      shipBridge.castShadow = true;
      cargoShipGroup.add(shipBridge);

      const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, 3.3), glassDarkMat);
      bridgeGlass.position.set(-2.92, 3.8, 0);
      cargoShipGroup.add(bridgeGlass);

      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.48, 1.5, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
      );
      funnel.position.set(-4.7, 4.9, 0);
      cargoShipGroup.add(funnel);

      const shipWake = new THREE.Mesh(
        new THREE.PlaneGeometry(5.5, 3.2),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45 })
      );
      shipWake.rotation.x = -Math.PI / 2;
      shipWake.position.set(-8.2, 0.22, 0);
      cargoShipGroup.add(shipWake);

      const shipCargoMeshes = [];
      for (let i = 0; i < 12; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4) % 2;
        const tier = Math.floor(i / 8);
        const bundle = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 1.55), plankMat);
        bundle.position.set(-1.3 + col * 1.98, 2.35 + tier * 0.7, -0.88 + row * 1.76);
        bundle.castShadow = true;
        bundle.visible = false;
        cargoShipGroup.add(bundle);
        shipCargoMeshes.push(bundle);
      }

      const shipState = {
        phase: 'DOCKED',
        loadedPlanks: 0,
        loadedValueBonus: 0,
        dockTimer: 0,
        x: 17.5
      };

      function syncShipLayout() {
        if (state.shipLevel > 0) {
          harborDockGroup.visible = true;
          cargoShipGroup.visible = true;
          shipPad.x = 21.8;
          shipPad.z = 1.8;
          shipPad.mesh.position.set(21.8, 0.08, 1.8);
          shipPad.mesh.scale.set(0.55, 1, 0.55);
          shipPad.radius = 2.1;
          if (shipPad.glowMesh) shipPad.glowMesh.visible = false;
        } else {
          harborDockGroup.visible = false;
          cargoShipGroup.visible = false;
          shipPad.x = 11.5;
          shipPad.z = -8.5;
          shipPad.mesh.position.set(11.5, -0.16, -8.5);
          shipPad.mesh.scale.set(1, 1, 1);
          shipPad.radius = 3.6;
        }
        harvesterMech.group.visible = state.mechLevel > 0;
        workshopGroup.visible = state.workshopLevel > 0;
        refreshAllPads(true);
      }
      syncShipLayout();

      // =========================================================================
      // 14. Articulated Lumberjack Avatar (Walking Limbs + Evolving Chainsaw!)
      // =========================================================================
      function buildCharacterMesh(shirtColor, hatColor, isHero) {
        const g = new THREE.Group();

        const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.34), legMat);
        legL.position.set(-0.2, 0.25, 0);
        legL.castShadow = true;
        g.add(legL);

        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.34), legMat);
        legR.position.set(0.2, 0.25, 0);
        legR.castShadow = true;
        g.add(legR);

        const torso = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.46, 0.92, 10),
          new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.6 })
        );
        torso.position.y = 0.94;
        torso.castShadow = true;
        g.add(torso);

        if (isHero) {
          // Backpack
          const pack = new THREE.Mesh(
            new THREE.BoxGeometry(0.54, 0.58, 0.28),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
          );
          pack.position.set(0, 0.98, -0.38);
          g.add(pack);
        }

        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.36, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
        );
        head.position.y = 1.66;
        head.castShadow = true;
        g.add(head);

        const helmet = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 0.47, 0.25, 12),
          new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.38 })
        );
        helmet.position.y = 1.9;
        helmet.castShadow = true;
        g.add(helmet);

        const sawPivot = new THREE.Group();
        sawPivot.position.set(0.38, 0.95, 0.25);
        const sawBodyMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
        const sawBody = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.48), sawBodyMat);
        sawPivot.add(sawBody);

        const sawBladeMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          emissive: 0x000000,
          metalness: 0.8,
          roughness: 0.2
        });
        const sawBlade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.92), sawBladeMat);
        sawBlade.position.set(0, 0, 0.62);
        sawPivot.add(sawBlade);
        g.add(sawPivot);

        worldGroup.add(g);
        return { group: g, sawPivot, sawBlade, sawBladeMat, legL, legR };
      }

      const player = buildCharacterMesh(0xdc2626, 0xfacc15, true);
      player.group.position.set(2.2, 0, 8.8);
      const playerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 0.88, 24),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
      );
      playerRing.rotation.x = -Math.PI / 2;
      playerRing.position.y = 0.05;
      player.group.add(playerRing);

      const playerState = {
        moveTarget: null,
        chopCooldown: 0,
        swingAnim: 0,
        walkPhase: 0
      };

      const loggerBots = [];
      function syncLoggerBots() {
        const desiredBots = Math.min(5, Math.ceil(state.upgrades.logger / 2));
        while (loggerBots.length < desiredBots) {
          const bot = buildCharacterMesh(0x0284c7, 0xffffff, false);
          bot.group.position.set(-10 - loggerBots.length * 2.4, 0.5, -8.5);
          loggerBots.push({
            mesh: bot.group,
            sawPivot: bot.sawPivot,
            legL: bot.legL,
            legR: bot.legR,
            targetTree: null,
            chopTimer: 0
          });
        }
      }
      syncLoggerBots();

      // =========================================================================
      // 15. Particles: Wood Chips, Water Splash Rings, Arcing Logs & Magnetic Cash
      // =========================================================================
      const particles = [];
      const splashRings = [];
      const chipGeo = new THREE.BoxGeometry(0.18, 0.12, 0.18);
      const chipMat = new THREE.MeshStandardMaterial({ color: 0xfcd34d });
      const goldSparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

      function spawnWoodChips(x, y, z, count, isGold) {
        for (let i = 0; i < count; i++) {
          if (particles.length > 110) break;
          const m = new THREE.Mesh(chipGeo, isGold ? goldSparkMat : chipMat);
          m.position.set(x, y, z);
          worldGroup.add(m);
          particles.push({
            mesh: m,
            vx: (Math.random() - 0.5) * 7.2,
            vy: 3.6 + Math.random() * 4.5,
            vz: (Math.random() - 0.5) * 7.2,
            life: 0.48 + Math.random() * 0.25
          });
        }
      }

      function spawnWaterSplashRing(x, z) {
        if (splashRings.length > 20) return;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.18, 0.34, 16),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.21, z);
        worldGroup.add(ring);
        splashRings.push({ mesh: ring, age: 0, maxAge: 0.55 });
      }

      const arcingLogs = [];
      function launchLogsToFlume(fromX, fromZ, count) {
        for (let i = 0; i < count; i++) {
          const m = new THREE.Mesh(singleLogGeo, logMaterials);
          m.castShadow = true;
          const start = new THREE.Vector3(
            fromX + (Math.random() - 0.5) * 1.2,
            1.4,
            fromZ + (Math.random() - 0.5) * 1.2
          );
          const end = new THREE.Vector3(
            -16.2 + Math.random() * 6.5,
            0.35,
            -0.4 + Math.random() * 2.8
          );
          m.position.copy(start);
          worldGroup.add(m);
          arcingLogs.push({
            mesh: m,
            start,
            end,
            t: -i * 0.07,
            dur: 0.52
          });
        }
      }

      const flyingBills = [];
      function collectGroundCash(maxChunk) {
        if (state.groundCashValue <= 0) return;
        const take = maxChunk ? Math.min(state.groundCashValue, maxChunk) : state.groundCashValue;
        state.groundCashValue -= take;
        state.cash += take;
        updateCashStackInstances();
        refreshAllPads(false);
        SFX.cashPickup();

        spawn3DPopup(
          new THREE.Vector3(CASH_STACK_POS.x, 2.2, CASH_STACK_POS.z),
          '+$' + formatMoney(take),
          '#4ade80',
          24
        );

        const billVisualCount = Math.min(12, Math.max(2, Math.ceil(take / 80)));
        for (let i = 0; i < billVisualCount; i++) {
          const bm = new THREE.Mesh(billGeo, billMaterials);
          const start = new THREE.Vector3(
            CASH_STACK_POS.x + (Math.random() - 0.5) * 1.2,
            0.7 + Math.random() * 0.8,
            CASH_STACK_POS.z + (Math.random() - 0.5) * 1.0
          );
          bm.position.copy(start);
          worldGroup.add(bm);
          flyingBills.push({
            mesh: bm,
            start,
            t: -i * 0.032,
            dur: 0.42
          });
        }
        saveState();
      }

      // =========================================================================
      // 16. Chopping, Combo Fever, Golden Trees & Building Purchases
      // =========================================================================
      function registerManualCombo() {
        comboState.hits = Math.min(30, comboState.hits + 1);
        comboState.timer = 3.8;
        comboState.multiplier = 1.0 + Math.floor(comboState.hits / 4) * 0.25;
        // Evolve player chainsaw blade glow during high combo!
        if (comboState.multiplier >= 2.0) {
          player.sawBladeMat.emissive.setHex(0xf97316);
          player.sawBladeMat.emissiveIntensity = 0.8;
          player.sawBlade.scale.set(1.2, 1.2, 1.35);
        } else {
          player.sawBladeMat.emissive.setHex(0x000000);
          player.sawBlade.scale.set(1, 1, 1);
        }
      }

      function hitTree(tree, power, isManual) {
        if (!tree || tree.state !== 'ALIVE') return;
        if (isManual) registerManualCombo();

        const effectivePower = isManual && comboState.multiplier >= 2.0 ? power * 2 : power;
        tree.hp -= effectivePower;
        tree.shake = 0.26;
        SFX.chop(isManual ? Math.min(1.45, comboState.multiplier * 0.85) : 1.0);
        spawnWoodChips(tree.x, 1.7, tree.z, tree.isGolden ? 9 : 5, tree.isGolden);

        if (tree.hp <= 0) {
          tree.state = 'FALLING';
          tree.fallAngle = 0;
          tree.timer = 0;
          const wasGolden = tree.isGolden;
          if (wasGolden) {
            SFX.goldenTree();
            const goldBonus = Math.max(350, getPlankUnitPrice() * 24);
            depositGroundCash(goldBonus, new THREE.Vector3(tree.x, 4.0, tree.z));
            spawn3DPopup(new THREE.Vector3(tree.x, 4.8, tree.z), '✨ 黄金神木 +$' + formatMoney(goldBonus), '#fde047', 27);
            setTreeGolden(tree, false);
          } else {
            SFX.treeFall();
          }

          const yieldLogs = Math.round(tree.logYield * (wasGolden ? 2 : 1) * (isManual ? Math.min(2, comboState.multiplier) : 1));
          if(isManual)recordVipDelivery(1,0);
          const room = Math.max(0,getMaxFlumeLogs()-state.logsInFlume-arcingLogs.length);
          const gain = Math.min(yieldLogs,room);
          launchLogsToFlume(tree.x, tree.z, gain);
          spawn3DPopup(new THREE.Vector3(tree.x, 3.2, tree.z), gain?'+'+gain+' 🪵':'水槽已满', '#fde68a', 19);
        }
      }

      function buyNextTruck() {
        if (state.trucksOwned >= 12) {
          showToast('车队已满 12 辆重卡！');
          return;
        }
        const cost = getTruckCost(state.trucksOwned + 1);
        if (state.cash < cost) {
          showToast('资金不足：还差 $' + formatMoney(cost - state.cash));
          return;
        }
        state.cash -= cost;
        const newIdx = state.trucksOwned;
        state.trucksOwned++;
        spawnTruckForBay(newIdx);
        SFX.upgrade();
        const bay = truckBays[newIdx];
        spawn3DPopup(new THREE.Vector3(bay.x, 2.2, bay.z), '🚚 新重卡入列!', '#38bdf8', 22);
        showToast('已购入 ' + state.trucksOwned + ' 号运木重卡！');
        refreshAllPads(true);
        renderDrawer();
        saveState();
      }

      function buyUpgrade(key) {
        if (state.upgrades[key] >= 10) {
          showToast('该项设施已达满级 MAX！');
          return;
        }
        const cost = getUpgradeCost(key);
        if (state.cash < cost) {
          showToast('资金不足：需要 $' + formatMoney(cost));
          return;
        }
        state.cash -= cost;
        state.upgrades[key]++;
        SFX.upgrade();
        syncLoggerBots();
        syncTruckLiveryColors();
        const def = UPGRADE_DEFS.find((d) => d.key === key);
        if (def) {
          spawn3DPopup(new THREE.Vector3(def.x, 2.2, def.z), def.title + ' Lv.' + state.upgrades[key], '#4ade80', 21);
          showToast(def.title + ' 升至 Lv.' + state.upgrades[key] + '！');
        }
        refreshAllPads(true);
        renderDrawer();
        saveState();
      }

      function buyOrUpgradeShip() {
        const cost = getShipCost();
        if (cost === null) {
          showToast('远洋货轮舰队已满级！');
          return;
        }
        if (state.cash < cost) {
          showToast('资金不足：解锁/升级货轮需 $' + formatMoney(cost));
          return;
        }
        state.cash -= cost;
        state.shipLevel++;setDispatch();
        SFX.upgrade();
        SFX.shipHorn();
        syncShipLayout();
        if (state.shipLevel === 1) {
          shipState.phase = 'SAILING_IN';
          shipState.x = 34;
          shipState.loadedPlanks = 0;
          shipState.loadedValueBonus = 0;
          showToast('🚢 远洋货运码头与港口龙门吊已建成！');
          spawn3DPopup(new THREE.Vector3(15, 3.2, -6), '🚢 货运码头已解锁!', '#7dd3fc', 28);
        } else {
          showToast('🚢 远洋货轮升至 Lv.' + state.shipLevel + '！');
          spawn3DPopup(new THREE.Vector3(18, 3.0, -5), '货轮 Lv.' + state.shipLevel, '#7dd3fc', 24);
        }
        refreshAllPads(true);
        renderDrawer();
        saveState();
      }

      function buyOrUpgradeMech() {
        const cost = getMechCost();
        if (cost === null) {
          showToast('重型伐木机甲已满级！');
          return;
        }
        if (state.cash < cost) {
          showToast('资金不足：解锁/升级伐木机甲需 $' + formatMoney(cost));
          return;
        }
        state.cash -= cost;
        state.mechLevel++;
        SFX.fanfare();
        syncShipLayout();
        spawn3DPopup(
          new THREE.Vector3(mechPad.x, 2.6, mechPad.z),
          state.mechLevel === 1 ? '🚜 重型机甲出击!' : '🚜 机甲 Lv.' + state.mechLevel,
          '#fde047',
          25
        );
        showToast(state.mechLevel === 1 ? '🚜 重型履带伐木机甲已投入林场自动横扫！' : '🚜 伐木机甲升至 Lv.' + state.mechLevel + '！');
        refreshAllPads(true);
        renderDrawer();
        saveState();
      }

      function buyOrUpgradeWorkshop() {
        const cost = getWorkshopCost();
        if (cost === null) {
          showToast('精工家具深加工厂已满级！');
          return;
        }
        if (state.cash < cost) {
          showToast('资金不足：建造/升级家具工坊需 $' + formatMoney(cost));
          return;
        }
        state.cash -= cost;
        state.workshopLevel++;
        SFX.fanfare();
        syncShipLayout();
        spawn3DPopup(
          new THREE.Vector3(WORKSHOP_POS.x, 3.5, WORKSHOP_POS.z),
          state.workshopLevel === 1 ? '🪑 精工家具厂投产!' : '🪑 家具厂 Lv.' + state.workshopLevel,
          '#e9d5ff',
          26
        );
        showToast(state.workshopLevel === 1 ? '🪑 精工家具厂已投产！木板深加工收益翻 3.4 倍！' : '🪑 家具厂升至 Lv.' + state.workshopLevel + '！');
        refreshAllPads(true);
        renderDrawer();
        saveState();
      }

      // VIP Contract Trigger
      const contracts=document.getElementById('contracts');
      const routes=['均衡','抢运','精工'];
      const split=['海陆分流','公路直销','港口优先'];
      function setDispatch(){
        document.getElementById('shift').textContent='班组 · '+routes[state.shift];
        document.getElementById('route').textContent=state.shipLevel?split[state.route]:'公路直销';
        document.getElementById('dispatch-note').textContent=[
          '各工段均衡运转',
          '车速 +45%　锯木速度 −25%',
          '加工 +40%　车速 −25%　优先保留家具用料'
        ][state.shift];
      }
      document.getElementById('shift').onclick=()=>{state.shift=(state.shift+1)%3;setDispatch();saveState()};
      document.getElementById('route').onclick=()=>{
        if(!state.shipLevel)return showToast('建造货轮后可以调整销售路线');
        state.route=(state.route+1)%3;setDispatch();saveState();
      };
      function offer(type){
        const tier=Math.min(6,Math.floor(vipOrder.completedCount/3));
        const n=[5+tier,Math.ceil((1+tier*.1)*getTruckCapacity()*Math.min(8,state.trucksOwned)*2),10+3*tier][type];
        const secs=[42,48,38][type],gain=Math.round(getPlankUnitPrice()*(type===0?4:type===1?.85:2.8)*n+100);
        return {title:['亲手砍伐','交付货物','生产家具'][type],neededUnits:n,timeLeft:secs,rewardCash:gain,type};
      }
      function openOrders(){
        if(vipOrder.active)return showToast('请先完成当前委托');
        document.getElementById('order-rank').textContent='已完成 '+vipOrder.completedCount+' 单';
        const root=document.getElementById('offers');root.replaceChildren();
        for(let i=0;i<3;i++){
          const o=offer(i),b=document.createElement('button');
          b.disabled=i===2&&!state.workshopLevel;
          b.innerHTML='<strong>'+o.title+' × '+o.neededUnits+'</strong><small>'+o.timeLeft+' 秒　'+(b.disabled?'需家具厂':'悬赏 $'+formatMoney(o.rewardCash))+'</small>';
          b.onclick=()=>{
            if(vipOrder.active)return;
            Object.assign(vipOrder,o,{active:true,deliveredUnits:0});
            contracts.hidden=true;syncHUD();saveState();showToast(o.title+' · 计时开始');
          };root.append(b);
        }
        contracts.hidden=false;
      }
      document.getElementById('cancel-order').onclick=()=>{contracts.hidden=true};
      document.getElementById('vip-action-btn').addEventListener('click',openOrders);
      let transportClock=0;
      function diagnose(dt){
        transportClock-=dt;if(transportClock>0)return;transportClock=.38;
        const deficit=state.logsInFlume<3?'木料不足 · 横扫树木':state.planksInDepot>getMaxDepotPlanks()*.85?'仓满 · 调班抢运':state.planksInDepot<5?'待加工 · 可调精工':'产线畅通';
        document.getElementById('logistics').textContent=deficit+'　·　在途 '+trucks.reduce((s,t)=>s+t.carrying+t.carryingFurniture,0)+' 件';
      }
      const keys = {};
      window.addEventListener('keydown', (e) => {
        keys[e.code] = true;
        if (e.code === 'Space') activateTurboBurst();
      });
      window.addEventListener('keyup', (e) => {
        keys[e.code] = false;
      });

      // Smooth Mouse Wheel Zoom
      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        userZoomFactor = Math.max(0.58, Math.min(1.38, userZoomFactor + e.deltaY * 0.0008));
      }, { passive: false });

      const joyZone = document.getElementById('joystick-zone');
      const joyKnob = document.getElementById('joystick-knob');
      const joyVec = { x: 0, y: 0, active: false, pointerId: null };

      joyZone.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        SFX.init();
        joyVec.active = true;
        joyVec.pointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        updateJoystick(e);
      });
      joyZone.addEventListener('pointermove', (e) => {
        if (!joyVec.active || e.pointerId !== joyVec.pointerId) return;
        updateJoystick(e);
      });
      function resetJoystick() {
        joyVec.active = false;
        joyVec.x = 0;
        joyVec.y = 0;
        joyKnob.style.transform = 'translate(0px, 0px)';
      }
      joyZone.addEventListener('pointerup', resetJoystick);
      joyZone.addEventListener('pointercancel', resetJoystick);

      function updateJoystick(e) {
        const rect = joyZone.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const maxR = 34;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        joyVec.x = dx / maxR;
        joyVec.y = dy / maxR;
        playerState.moveTarget = null;
      }

      const raycaster = new THREE.Raycaster();
      const pointerNDC = new THREE.Vector2();
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      let isPointerDownOnCanvas = false;
      let lastSwipeTree = null;
      let lastSwipeTime = 0;

      function setNDCFromEvent(e) {
        const rect = canvas.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }

      canvas.addEventListener('pointerdown', (e) => {
        SFX.init();
        isPointerDownOnCanvas = true;
        setNDCFromEvent(e);
        raycaster.setFromCamera(pointerNDC, camera);

        if (state.groundCashValue > 0 && raycaster.intersectObject(cashHitbox).length > 0) {
          collectGroundCash();
          return;
        }

        const visiblePads = padClickMeshes.filter((m) => m.visible);
        const padHits = raycaster.intersectObjects(visiblePads);
        if (padHits.length > 0) {
          const pad = padHits[0].object.userData.padObj;
          if (pad) {
            pad.onTrigger();
            return;
          }
        }

        const treeHits = raycaster.intersectObjects(treeClickableMeshes);
        if (treeHits.length > 0) {
          const tObj = treeHits[0].object.userData.treeObj;
          if (tObj && tObj.state === 'ALIVE') {
            hitTree(tObj, 1, true);
            lastSwipeTree = tObj;
            lastSwipeTime = performance.now();
            return;
          }
        }

        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
          hitPt.x = Math.max(-25, Math.min(25, hitPt.x));
          hitPt.z = Math.max(-25, Math.min(25, hitPt.z));
          if (!(hitPt.x > 1.5 && hitPt.z < -1.5)) {
            playerState.moveTarget = hitPt;
          }
        }
      });

      canvas.addEventListener('pointermove', (e) => {
        setNDCFromEvent(e);
        raycaster.setFromCamera(pointerNDC, camera);

        if (state.groundCashValue > 0 && raycaster.intersectObject(cashHitbox).length > 0) {
          collectGroundCash(450);
        }

        if (isPointerDownOnCanvas) {
          const treeHits = raycaster.intersectObjects(treeClickableMeshes);
          if (treeHits.length > 0) {
            const tObj = treeHits[0].object.userData.treeObj;
            const now = performance.now();
            if (tObj && tObj.state === 'ALIVE' && (tObj !== lastSwipeTree || now - lastSwipeTime > 155)) {
              hitTree(tObj, 1, true);
              // Cleave nearby tree during high Combo Fever!
              if (comboState.multiplier >= 1.75) {
                const extra = trees.find((ot) => ot !== tObj && ot.state === 'ALIVE' && Math.hypot(ot.x - tObj.x, ot.z - tObj.z) < 5.2);
                if (extra) hitTree(extra, 1, false);
              }
              lastSwipeTree = tObj;
              lastSwipeTime = now;
            }
          }
        }
      });

      window.addEventListener('pointerup', () => {
        isPointerDownOnCanvas = false;
        lastSwipeTree = null;
      });

      // =========================================================================
      // 18. HUD Controls, Lighting Switcher & Expanded Management Drawer
      // =========================================================================
      let turboRemaining = 0;

      function activateTurboBurst() {
        SFX.init();
        if (turboRemaining <= 0) {
          showToast('⚡ 狂暴电锯已开启！排锯、工坊与伐木全线 2.5 倍加速！');
        }
        turboRemaining = 8.0;
        const aliveTrees = trees.filter((t) => t.state === 'ALIVE');
        for (let i = 0; i < Math.min(3, aliveTrees.length); i++) {
          const pick = aliveTrees[Math.floor(Math.random() * aliveTrees.length)];
          hitTree(pick, 2, true);
        }
      }

      document.getElementById('chop-burst-btn').addEventListener('click', activateTurboBurst);

      document.getElementById('magnet-btn').addEventListener('click', () => {
        SFX.init();
        if (state.groundCashValue > 0) {
          collectGroundCash();
        } else {
          showToast('地面钞票已全部入账！');
        }
      });

      const drawerEl = document.getElementById('manage-drawer');
      document.getElementById('toggle-drawer-btn').addEventListener('click', () => {
        SFX.init();
        drawerEl.classList.toggle('hidden');
        renderDrawer();
      });
      document.getElementById('close-drawer-btn').addEventListener('click', () => {
        drawerEl.classList.add('hidden');
      });

      document.getElementById('cam-btn').addEventListener('click', () => {
        cameraFollowMode = !cameraFollowMode;
        document.getElementById('cam-btn').textContent = cameraFollowMode ? '🎥 跟随' : '🎥 全景';
      });

      document.getElementById('time-mode-btn').addEventListener('click', () => {
        currentTimeModeIdx = (currentTimeModeIdx + 1) % TIME_MODES.length;
        applyTimeMode(currentTimeModeIdx);
        document.getElementById('time-mode-btn').textContent = TIME_MODES[currentTimeModeIdx].label;
      });

      document.getElementById('sound-btn').addEventListener('click', () => {
        SFX.muted = !SFX.muted;
        if (!SFX.muted) SFX.init();
        document.getElementById('sound-btn').textContent = SFX.muted ? '🔇' : '🔊';
      });

      const resetModal = document.getElementById('reset-modal');
      document.getElementById('reset-btn').addEventListener('click', () => {
        resetModal.classList.remove('hidden');
      });
      document.getElementById('cancel-reset-btn').addEventListener('click', () => {
        resetModal.classList.add('hidden');
      });
      document.getElementById('confirm-reset-btn').addEventListener('click', () => {
        resetModal.classList.add('hidden');
        while(arcingLogs.length)worldGroup.remove(arcingLogs.pop().mesh);
        for(const t of trucks){t.carrying=0;t.carryingFurniture=0;updateTruckCargoVisual(t,getTruckCapacity())}
        state = createDefaultState();
        state.groundCashValue = 120;
        vipOrder.active = false;
        vipOrder.completedCount = 0;
        while (trucks.length > 1) {
          const t = trucks.pop();
          worldGroup.remove(t.group);
        }
        while (loggerBots.length > 1) {
          const b = loggerBots.pop();
          worldGroup.remove(b.mesh);
        }
        shipState.phase = 'DOCKED';
        shipState.loadedPlanks = 0;
        shipState.loadedValueBonus = 0;
        syncTruckLiveryColors();
        syncShipLayout();
        syncFlumeVisualLogs(state.logsInFlume);
        updateDepotPlankInstances();
        updateFurnitureInstances();
        updateCashStackInstances();
        refreshAllPads(true);
        renderDrawer();
        setDispatch();saveState();
        showToast('林场已重置为初始状态！');
      });

      document.getElementById('claim-quest-btn').addEventListener('click', () => {
        const q = QUESTS[state.questIndex];
        if (q && q.check()) {
          SFX.fanfare();
          state.cash += q.reward;
          state.totalEarned += q.reward;
          spawn3DPopup(player.group.position.clone().add(new THREE.Vector3(0, 2.5, 0)), '里程碑 +$' + formatMoney(q.reward), '#4ade80', 26);
          showToast('🎉 达成里程碑！获得奖金 $' + formatMoney(q.reward));
          state.questIndex++;
          refreshAllPads(false);
          renderDrawer();
          saveState();
        }
      });

      function renderDrawer() {
        if (drawerEl.classList.contains('hidden')) return;
        const list = document.getElementById('drawer-items');
        list.innerHTML = '';

        // 1. Harbor Ship Card
        const shipCost = getShipCost();
        const shipCard = document.createElement('div');
        shipCard.className = 'rounded-xl p-2.5 bg-sky-950/60 border border-sky-400/30 flex items-center justify-between gap-2';
        shipCard.innerHTML = `
          <div>
            <div class="text-xs font-extrabold text-sky-200">🚢 远洋货运码头 ${state.shipLevel > 0 ? 'Lv.' + state.shipLevel : '(未解锁)'}</div>
            <div class="text-[11px] text-slate-300">${state.shipLevel === 0 ? '解锁巨轮与港口龙门吊，大宗海运 1.65x 溢价' : '单船容量 ' + getShipCapacity() + ' 件 · ' + getShipBonusMultiplier().toFixed(2) + 'x 海运溢价'}</div>
          </div>
          <button type="button" data-action="ship" class="shrink-0 px-3 py-1.5 rounded-xl font-extrabold text-xs ${shipCost !== null && state.cash >= shipCost ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'}">
            ${shipCost === null ? 'MAX' : '$' + formatMoney(shipCost)}
          </button>
        `;
        list.appendChild(shipCard);

        // 2. Heavy Forestry Harvester Mech Card
        const mechCost = getMechCost();
        const mechCard = document.createElement('div');
        mechCard.className = 'rounded-xl p-2.5 bg-amber-950/55 border border-amber-400/30 flex items-center justify-between gap-2';
        mechCard.innerHTML = `
          <div>
            <div class="text-xs font-extrabold text-amber-200">🚜 重型履带伐木机甲 ${state.mechLevel > 0 ? 'Lv.' + state.mechLevel : '(未解锁)'}</div>
            <div class="text-[11px] text-slate-300">${state.mechLevel === 0 ? '双圆盘重装机甲进驻森林，高速秒杀巨杉' : '双锯高速巡林中 · 砍伐威力 Lv.' + state.mechLevel}</div>
          </div>
          <button type="button" data-action="mech" class="shrink-0 px-3 py-1.5 rounded-xl font-extrabold text-xs ${mechCost !== null && state.cash >= mechCost ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'}">
            ${mechCost === null ? 'MAX' : '$' + formatMoney(mechCost)}
          </button>
        `;
        list.appendChild(mechCard);

        // 3. Fine Furniture Deep-Processing Workshop Card
        const wsCost = getWorkshopCost();
        const wsCard = document.createElement('div');
        wsCard.className = 'rounded-xl p-2.5 bg-purple-950/55 border border-purple-400/30 flex items-center justify-between gap-2';
        wsCard.innerHTML = `
          <div>
            <div class="text-xs font-extrabold text-purple-200">🪑 精工家具深加工厂 ${state.workshopLevel > 0 ? 'Lv.' + state.workshopLevel : '(未解锁)'}</div>
            <div class="text-[11px] text-slate-300">${state.workshopLevel === 0 ? '将木板深加工为高定实木家具，价值飙升 3.4x' : '每件售价 $' + formatMoney(getFurnitureUnitPrice()) + ' · 产能 ' + getWorkshopRatePerSec().toFixed(1) + '/s'}</div>
          </div>
          <button type="button" data-action="workshop" class="shrink-0 px-3 py-1.5 rounded-xl font-extrabold text-xs ${wsCost !== null && state.cash >= wsCost ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'}">
            ${wsCost === null ? 'MAX' : '$' + formatMoney(wsCost)}
          </button>
        `;
        list.appendChild(wsCard);

        // 4. Buy Truck Card
        const truckMaxed = state.trucksOwned >= 12;
        const tCost = truckMaxed ? null : getTruckCost(state.trucksOwned + 1);
        const truckCard = document.createElement('div');
        truckCard.className = 'rounded-xl p-2.5 bg-orange-950/50 border border-orange-400/30 flex items-center justify-between gap-2';
        truckCard.innerHTML = `
          <div>
            <div class="text-xs font-extrabold text-orange-200">🚚 增购运木重卡 (${state.trucksOwned}/12)</div>
            <div class="text-[11px] text-slate-300">单车运载 ${getTruckCapacity()} 件，优先装载高价家具与海运</div>
          </div>
          <button type="button" data-action="truck_buy" class="shrink-0 px-3 py-1.5 rounded-xl font-extrabold text-xs ${!truckMaxed && state.cash >= tCost ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'}">
            ${truckMaxed ? '已满编' : 'BUY $' + formatMoney(tCost)}
          </button>
        `;
        list.appendChild(truckCard);

        // 5. 4 Core Upgrades
        UPGRADE_DEFS.forEach((u) => {
          const lv = state.upgrades[u.key];
          const uCost = getUpgradeCost(u.key);
          const row = document.createElement('div');
          row.className = 'rounded-xl p-2.5 bg-white/5 border border-white/10 flex items-center justify-between gap-2';
          row.innerHTML = `
            <div>
              <div class="text-xs font-extrabold text-white">⬆️ ${u.title} <span class="text-emerald-300">Lv.${lv}</span></div>
              <div class="text-[11px] text-slate-300">${u.desc}</div>
            </div>
            <button type="button" data-up="${u.key}" class="shrink-0 px-3 py-1.5 rounded-xl font-extrabold text-xs ${uCost !== null && state.cash >= uCost ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'}">
              ${uCost === null ? 'MAX' : '$' + formatMoney(uCost)}
            </button>
          `;
          list.appendChild(row);
        });

        list.querySelectorAll('button[data-action="ship"]').forEach((b) => b.addEventListener('click', buyOrUpgradeShip));
        list.querySelectorAll('button[data-action="mech"]').forEach((b) => b.addEventListener('click', buyOrUpgradeMech));
        list.querySelectorAll('button[data-action="workshop"]').forEach((b) => b.addEventListener('click', buyOrUpgradeWorkshop));
        list.querySelectorAll('button[data-action="truck_buy"]').forEach((b) => b.addEventListener('click', buyNextTruck));
        list.querySelectorAll('button[data-up]').forEach((b) => {
          b.addEventListener('click', () => buyUpgrade(b.getAttribute('data-up')));
        });
      }

      // =========================================================================
      // 19. Main 60 FPS Simulation Loop
      // =========================================================================
      let sawAccumulator = 0;
      let workshopAccumulator = 0;
      let sawSfxTimer = 0;
      let uiRefreshTimer = 0;
      let incomeWindowEarned = 0;
      let incomePerSecDisplay = 0;
      let incomeTimer = 0;
      let hintTimer = 0;
      let goldenTreeSpawnTimer = 22;

      function moveTowardsXZ(pos, targetX, targetZ, speed, dt) {
        const dx = targetX - pos.x;
        const dz = targetZ - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= speed * dt || dist < 0.05) {
          pos.x = targetX;
          pos.z = targetZ;
          return true;
        }
        pos.x += (dx / dist) * speed * dt;
        pos.z += (dz / dist) * speed * dt;
        return false;
      }

      function recordVipDelivery(units,type=1) {
        if (!vipOrder.active || vipOrder.type!==type) return;
        vipOrder.deliveredUnits += units;
        if (vipOrder.deliveredUnits >= vipOrder.neededUnits) {
          vipOrder.active = false;
          vipOrder.completedCount++;
          SFX.fanfare();
          depositGroundCash(vipOrder.rewardCash, new THREE.Vector3(CASH_STACK_POS.x, 3.2, CASH_STACK_POS.z));
          incomeWindowEarned += vipOrder.rewardCash;
          showToast('🏆 VIP 急单圆满交付！额外悬赏 +$' + formatMoney(vipOrder.rewardCash) + ' 已入库！');
        }
      }

      let lastTime = performance.now();

        function updateShipCargoVisuals() {
          const ratio = shipState.loadedPlanks / Math.max(1, getShipCapacity());
          const lit = Math.min(12, Math.ceil(ratio * 12));
          for (let i = 0; i < 12; i++) {
            shipCargoMeshes[i].visible = i < lit;
          }
        }

        // -----------------------------------------------------------------------
        // G. Truck Fleet Logistics (Loads High-Value Furniture First, Then Planks!)
        // -----------------------------------------------------------------------
      function animate(now) {
        raf=requestAnimationFrame(animate);
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        const timeSec = now * 0.001;diagnose(dt);

        const speedMult = turboRemaining > 0 ? 2.5 : 1.0;
        if (turboRemaining > 0) turboRemaining = Math.max(0, turboRemaining - dt);

        // Scroll water caustics & shoreline foam
        waterTex.offset.x = (waterTex.offset.x + dt * 0.14) % 1;
        waterTex.offset.y = Math.sin(timeSec * 0.7) * 0.04;
        foamStripH.scale.y = 0.85 + Math.sin(timeSec * 2.8) * 0.22;

        // Combo Fever decay
        if (comboState.timer > 0) {
          comboState.timer -= dt;
          if (comboState.timer <= 0) {
            comboState.hits = 0;
            comboState.multiplier = 1.0;
            player.sawBladeMat.emissive.setHex(0x000000);
            player.sawBlade.scale.set(1, 1, 1);
          }
        }

        // VIP Rush Order countdown
        if (vipOrder.active) {
          vipOrder.timeLeft -= dt;
          if (vipOrder.timeLeft <= 0) {
            vipOrder.active = false;
            showToast('⏰ VIP 急单已超时，可点击重新接取新订单！');
          }
        }

        // Periodic Golden Treasure Tree spawn in forest
        goldenTreeSpawnTimer -= dt;
        if (goldenTreeSpawnTimer <= 0) {
          goldenTreeSpawnTimer = 26;
          const activeGold = trees.filter((t) => t.isGolden && t.state === 'ALIVE').length;
          if (activeGold < 2) {
            const normalAlive = trees.filter((t) => !t.isGolden && t.state === 'ALIVE');
            if (normalAlive.length > 0) {
              const pick = normalAlive[Math.floor(Math.random() * normalAlive.length)];
              setTreeGolden(pick, true);
              spawn3DPopup(new THREE.Vector3(pick.x, 4.5, pick.z), '✨ 黄金神木降临!', '#fde047', 22);
            }
          }
        }

        hintTimer += dt;
        if (hintTimer > 15 && hintTimer < 16) {
          document.getElementById('hint-banner').style.opacity = '0';
        }

        // -----------------------------------------------------------------------
        // A. Player Movement & Walking Limb Animation
        // -----------------------------------------------------------------------
        let inputX = 0;
        let inputY = 0;
        if (keys['KeyW'] || keys['ArrowUp']) inputY -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) inputY += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) inputX -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) inputX += 1;
        if (joyVec.active) {
          inputX += joyVec.x;
          inputY += joyVec.y;
        }

        const pPos = player.group.position;
        const pSpeed = 10.0;
        let isPlayerMoving = false;

        if (Math.hypot(inputX, inputY) > 0.08) {
          playerState.moveTarget = null;
          const worldVX = inputX * 0.82 - inputY * 0.56;
          const worldVZ = inputX * 0.56 + inputY * 0.82;
          const len = Math.hypot(worldVX, worldVZ) || 1;
          const nx = pPos.x + (worldVX / len) * pSpeed * dt;
          const nz = pPos.z + (worldVZ / len) * pSpeed * dt;
          if (!(nx > 1.4 && nz < -1.3)) {
            pPos.x = Math.max(-25, Math.min(25, nx));
            pPos.z = Math.max(-25, Math.min(25, nz));
          }
          player.group.rotation.y = Math.atan2(worldVX, worldVZ);
          isPlayerMoving = true;
        } else if (playerState.moveTarget) {
          const dx = playerState.moveTarget.x - pPos.x;
          const dz = playerState.moveTarget.z - pPos.z;
          if (Math.hypot(dx, dz) > 0.25) {
            player.group.rotation.y = Math.atan2(dx, dz);
            moveTowardsXZ(pPos, playerState.moveTarget.x, playerState.moveTarget.z, pSpeed, dt);
            isPlayerMoving = true;
          } else {
            playerState.moveTarget = null;
          }
        }

        if (isPlayerMoving) {
          playerState.walkPhase += dt * 16;
          player.legL.rotation.x = Math.sin(playerState.walkPhase) * 0.55;
          player.legR.rotation.x = -Math.sin(playerState.walkPhase) * 0.55;
        } else {
          player.legL.rotation.x = 0;
          player.legR.rotation.x = 0;
        }

        pPos.y = (pPos.x < 0.8 && pPos.z < -2.0) ? 0.5 : 0.0;

        playerState.chopCooldown -= dt * speedMult;
        if (playerState.chopCooldown <= 0) {
          let nearest = null;
          let bestD = 2.7;
          for (let i = 0; i < trees.length; i++) {
            const t = trees[i];
            if (t.state === 'ALIVE') {
              const dist = Math.hypot(t.x - pPos.x, t.z - pPos.z);
              if (dist < bestD) {
                bestD = dist;
                nearest = t;
              }
            }
          }
          if (nearest) {
            player.group.rotation.y = Math.atan2(nearest.x - pPos.x, nearest.z - pPos.z);
            hitTree(nearest, 1, true);
            playerState.chopCooldown = 0.4;
            playerState.swingAnim = 1.0;
          }
        }
        if (playerState.swingAnim > 0) {
          playerState.swingAnim = Math.max(0, playerState.swingAnim - dt * 5);
          player.sawPivot.rotation.y = Math.sin(playerState.swingAnim * Math.PI * 2) * 0.55;
        }

        if (state.groundCashValue > 0 && Math.hypot(pPos.x - CASH_STACK_POS.x, pPos.z - CASH_STACK_POS.z) < 3.5) {
          collectGroundCash();
        }

        let padsDirty = false;
        for (let i = 0; i < interactivePads.length; i++) {
          const pad = interactivePads[i];
          if (!pad.isVisible() || pad.isMaxed()) {
            if (pad.standProgress !== 0) {
              pad.standProgress = 0;
              padsDirty = true;
            }
            continue;
          }
          const dist = Math.hypot(pPos.x - pad.x, pPos.z - pad.z);
          const cost = pad.getCost();
          if (dist < pad.radius && state.cash >= cost) {
            pad.standProgress += dt * 1.5;
            padsDirty = true;
            if (pad.standProgress >= 1.0) {
              pad.standProgress = 0;
              pad.onTrigger();
            }
          } else if (pad.standProgress > 0) {
            pad.standProgress = Math.max(0, pad.standProgress - dt * 2.5);
            padsDirty = true;
          }
        }
        if (padsDirty) refreshAllPads(false);

        // -----------------------------------------------------------------------
        // B. Autonomous Forestry Crew + Heavy Tracked Harvester Mech!
        // -----------------------------------------------------------------------
        const botSpeed = (4.3 + state.upgrades.logger * 0.55) * speedMult;
        for (let i = 0; i < loggerBots.length; i++) {
          const bot = loggerBots[i];
          if (!bot.targetTree || bot.targetTree.state !== 'ALIVE') {
            const candidates = trees.filter((t) => t.state === 'ALIVE');
            if (candidates.length > 0) {
              bot.targetTree = candidates[(i * 5 + Math.floor(Math.random() * candidates.length)) % candidates.length];
            }
          }
          if (bot.targetTree && bot.targetTree.state === 'ALIVE') {
            const tx = bot.targetTree.x + 0.9;
            const tz = bot.targetTree.z + 0.9;
            const bPos = bot.mesh.position;
            bPos.y = 0.5;
            const arrived = moveTowardsXZ(bPos, tx, tz, botSpeed, dt);
            bot.mesh.rotation.y = Math.atan2(bot.targetTree.x - bPos.x, bot.targetTree.z - bPos.z);
            if (!arrived) {
              bot.legL.rotation.x = Math.sin(timeSec * 14 + i) * 0.45;
              bot.legR.rotation.x = -Math.sin(timeSec * 14 + i) * 0.45;
            } else {
              bot.legL.rotation.x = 0;
              bot.legR.rotation.x = 0;
              bot.chopTimer -= dt * speedMult * (0.85 + state.upgrades.logger * 0.22);
              bot.sawPivot.rotation.y = Math.sin(timeSec * 18) * 0.35;
              if (bot.chopTimer <= 0) {
                hitTree(bot.targetTree, 1, false);
                bot.chopTimer = 0.7;
              }
            }
          }
        }

        // Heavy Harvester Mech AI
        if (state.mechLevel > 0) {
          harvesterMech.discL.rotation.y += dt * 22 * speedMult;
          harvesterMech.discR.rotation.y -= dt * 22 * speedMult;
          const mPos = harvesterMech.group.position;
          mPos.y = 0.5;
          if (!harvesterMech.targetTree || harvesterMech.targetTree.state !== 'ALIVE') {
            // Prioritize Golden Trees or Giant Redwoods!
            const gold = trees.find((t) => t.state === 'ALIVE' && t.isGolden);
            const alive = trees.filter((t) => t.state === 'ALIVE');
            harvesterMech.targetTree = gold || (alive.length > 0 ? alive[Math.floor(Math.random() * alive.length)] : null);
          }
          if (harvesterMech.targetTree && harvesterMech.targetTree.state === 'ALIVE') {
            const tt = harvesterMech.targetTree;
            const mechSpeed = (5.8 + state.mechLevel * 1.1) * speedMult;
            harvesterMech.group.rotation.y = Math.atan2(tt.x - mPos.x, tt.z - mPos.z);
            if (moveTowardsXZ(mPos, tt.x + 1.2, tt.z + 1.2, mechSpeed, dt)) {
              harvesterMech.chopTimer -= dt * speedMult * (1.4 + state.mechLevel * 0.45);
              if (harvesterMech.chopTimer <= 0) {
                hitTree(tt, 2 + state.mechLevel, false);
                harvesterMech.chopTimer = 0.45;
              }
            }
          }
        }

        // -----------------------------------------------------------------------
        // C. Tree Animations & Golden Halo Pulse
        // -----------------------------------------------------------------------
        for (let i = 0; i < trees.length; i++) {
          const t = trees[i];
          if (t.state === 'ALIVE') {
            if (t.isGolden) {
              const gs = 1.0 + Math.sin(timeSec * 5) * 0.14;
              t.goldRing.scale.set(gs, gs, 1);
            }
            if (t.shake > 0) {
              t.shake = Math.max(0, t.shake - dt);
              t.body.rotation.z = Math.sin(timeSec * 55) * t.shake * 0.6;
            } else {
              t.body.rotation.z = 0;
            }
          } else if (t.state === 'FALLING') {
            t.fallAngle += dt * 3.5;
            t.body.rotation.x = Math.min(Math.PI / 2, t.fallAngle);
            if (t.fallAngle >= Math.PI / 2) {
              t.state = 'REGROWING';
              t.body.visible = false;
              t.timer = 4.8;
            }
          } else if (t.state === 'REGROWING') {
            t.timer -= dt;
            if (t.timer <= 0) {
              t.state = 'ALIVE';
              t.hp = t.maxHp;
              t.body.visible = true;
              t.body.rotation.set(0, 0, 0);
              t.body.scale.set(0.2, 0.2, 0.2);
            }
          }
          if (t.state === 'ALIVE' && t.body.scale.x < 1) {
            const s = Math.min(1, t.body.scale.x + dt * 3.5);
            t.body.scale.set(s, s, s);
          }
        }

        // -----------------------------------------------------------------------
        // D. Arcing Logs, Splash Rings & Flume Drift
        // -----------------------------------------------------------------------
        for (let i = arcingLogs.length - 1; i >= 0; i--) {
          const al = arcingLogs[i];
          al.t += dt;
          if (al.t < 0) continue;
          const p = Math.min(1, al.t / al.dur);
          al.mesh.position.lerpVectors(al.start, al.end, p);
          al.mesh.position.y += Math.sin(p * Math.PI) * 3.5;
          al.mesh.rotation.x += dt * 7;
          al.mesh.rotation.z += dt * 5;
          if (p >= 1) {
            spawnWaterSplashRing(al.end.x, al.end.z);
            worldGroup.remove(al.mesh);
            arcingLogs.splice(i, 1);
            if (state.logsInFlume < getMaxFlumeLogs()) {
              state.logsInFlume++;
              syncFlumeVisualLogs(state.logsInFlume);
            }
            SFX.splash();
          }
        }

        for (let i = splashRings.length - 1; i >= 0; i--) {
          const sr = splashRings[i];
          sr.age += dt;
          const p = sr.age / sr.maxAge;
          const sc = 1 + p * 3.2;
          sr.mesh.scale.set(sc, sc, 1);
          sr.mesh.material.opacity = Math.max(0, 0.85 * (1 - p));
          if (sr.age >= sr.maxAge) {
            worldGroup.remove(sr.mesh);
            splashRings.splice(i, 1);
          }
        }

        for (let i = 0; i < MAX_VISUAL_LOGS; i++) {
          const vl = visualFlumeLogs[i];
          if (!vl.active) continue;
          const stopX = -3.0 - (i % 11) * 0.78;
          if (vl.x < stopX) vl.x = Math.min(stopX, vl.x + dt * 3.9);
          const bob = Math.sin(timeSec * 3.2 + vl.bobOffset) * 0.045;
          vl.mesh.position.set(vl.x, 0.24 + vl.layer * 0.28 + bob, vl.z);
          vl.mesh.rotation.set(Math.PI / 2, 0, Math.PI / 2 + vl.yaw * 0.35);
        }

        // -----------------------------------------------------------------------
        // E. Sawmill & Fine Furniture Deep-Processing Workshop
        // -----------------------------------------------------------------------
        const bladeSpin = (state.logsInFlume > 0 && state.planksInDepot < getMaxDepotPlanks()) ? 18 * speedMult : 3.5;
        sawBlades.forEach((b) => { b.rotation.x += dt * bladeSpin; });

        if (state.logsInFlume > 0 && state.planksInDepot < getMaxDepotPlanks()) {
          sawAccumulator += dt * getSawRatePerSec() * speedMult * [1,.75,1.4][state.shift];
          sawSfxTimer -= dt;
          if (sawAccumulator >= 1) {
            const logsToCut = Math.min(state.logsInFlume, Math.floor(sawAccumulator));
            sawAccumulator -= logsToCut;
            state.logsInFlume -= logsToCut;
            const addedPlanks = logsToCut * getPlanksPerLog();
            state.planksInDepot = Math.min(getMaxDepotPlanks(), state.planksInDepot + addedPlanks);
            syncFlumeVisualLogs(state.logsInFlume);
            updateDepotPlankInstances();
            spawnWoodChips(-3.2, 0.9, 4.1, 2, false);
            if (sawSfxTimer <= 0) {
              SFX.sawTick();
              sawSfxTimer = 0.22;
            }
          }
        }

        // Furniture Workshop crafting: 2 Planks -> 1 High-Margin Furniture Crate!
        if (state.workshopLevel > 0) {
          wsGear.rotation.z -= dt * 3.2 * speedMult;
          if (state.planksInDepot >= 2 && state.furnitureInDepot < getMaxFurniture()) {
            workshopAccumulator += dt * getWorkshopRatePerSec() * speedMult * (state.shift===2?1.4:1);
            if (workshopAccumulator >= 1) {
              const crafts = Math.min(
                Math.floor(workshopAccumulator),
                Math.floor(state.planksInDepot / 2),
                getMaxFurniture() - state.furnitureInDepot
              );
              if (crafts > 0) {
                workshopAccumulator -= crafts;
                state.planksInDepot -= crafts * 2;
                state.furnitureInDepot += crafts;recordVipDelivery(crafts,2);
                updateDepotPlankInstances();
                updateFurnitureInstances();
                SFX.craftPop();
              }
            }
          }
        }

        // -----------------------------------------------------------------------
        // F. Harbor Gantry Crane & Ocean Freighter Lifecycle
        // -----------------------------------------------------------------------
        if (state.shipLevel > 0) {
          cargoShipGroup.position.y = -0.35 + Math.sin(timeSec * 1.8) * 0.07;
          const shipCap = getShipCapacity();

          if (shipState.phase === 'DOCKED') {
            shipWake.visible = false;
            // Swing gantry crane gently between quay and ship hold when cargo is aboard!
            craneTurret.rotation.y = shipState.loadedPlanks > 0 ? Math.sin(timeSec * 2.2) * 0.55 : 0;
            shipState.dockTimer += dt;
            if (shipState.loadedPlanks >= shipCap || (shipState.loadedPlanks > 0 && shipState.dockTimer > 17)) {
              const baseVal = shipState.loadedPlanks * getPlankUnitPrice() + shipState.loadedValueBonus;
              const payout = Math.round(baseVal * getShipBonusMultiplier());
              incomeWindowEarned += payout;
              depositGroundCash(payout, new THREE.Vector3(16.5, 3.8, -5.5));
              spawn3DPopup(new THREE.Vector3(CASH_STACK_POS.x, 2.9, CASH_STACK_POS.z), '+' + formatMoney(payout), '#ffffff', 32);
              recordVipDelivery(shipState.loadedPlanks);
              SFX.shipHorn();
              shipState.phase = 'SAILING_OUT';
              shipState.dockTimer = 0;
            }
          } else if (shipState.phase === 'SAILING_OUT') {
            shipWake.visible = true;
            shipState.x += dt * 8.0;
            cargoShipGroup.position.x = shipState.x;
            if (shipState.x > 40) {
              shipState.loadedPlanks = 0;
              shipState.loadedValueBonus = 0;
              updateShipCargoVisuals();
              shipState.phase = 'SAILING_IN';
              shipState.x = 40;
            }
          } else if (shipState.phase === 'SAILING_IN') {
            shipWake.visible = true;
            shipState.x -= dt * 8.0;
            cargoShipGroup.position.x = shipState.x;
            if (shipState.x <= 17.5) {
              shipState.x = 17.5;
              cargoShipGroup.position.x = 17.5;
              shipState.phase = 'DOCKED';
              shipState.dockTimer = 0;
            }
          }
        }

        const tSpeed = getTruckSpeed()*[1,1.45,.75][state.shift];
        const tCap = getTruckCapacity();

        for (let i = 0; i < trucks.length; i++) {
          const tr = trucks[i];
          const pos = tr.group.position;

          if (tr.state === 'TO_LOAD') {
            const loadX = DEPOT_POS.x - 2.4 + (i % 4) * 1.55;
            const loadZ = DEPOT_POS.z + 3.9 + Math.floor(i / 4) * 0.45;
            tr.group.rotation.y = Math.atan2(loadX - pos.x, loadZ - pos.z);
            tr.wheels.forEach((w) => { w.rotation.x += dt * tSpeed * 2.2; });
            if (moveTowardsXZ(pos, loadX, loadZ, tSpeed, dt)) {
              tr.state = 'LOADING';
              tr.timer = 0;
              tr.group.rotation.y = Math.PI;
            }
          } else if (tr.state === 'LOADING') {
            tr.timer += dt * (8.5 + state.upgrades.truck * 2.2) * speedMult;
            const totalCarried = tr.carrying + tr.carryingFurniture;
            if (tr.timer >= 1 && totalCarried < tCap) {
              let slots = Math.min(Math.floor(tr.timer), tCap - totalCarried);
              // Load high-margin furniture crates first if available!
              if (state.furnitureInDepot > 0 && slots > 0) {
                const takeF = Math.min(slots, state.furnitureInDepot);
                state.furnitureInDepot -= takeF;
                tr.carryingFurniture += takeF;
                slots -= takeF;
                tr.timer -= takeF;
                updateFurnitureInstances();
              }
              if (state.planksInDepot > 0 && slots > 0) {
                const reserve=state.shift===2&&state.workshopLevel&&state.furnitureInDepot<getMaxFurniture()?6:0;
                const takeP=Math.min(slots,Math.max(0,state.planksInDepot-reserve));
                state.planksInDepot -= takeP;
                tr.carrying += takeP;
                tr.timer -= takeP;
                updateDepotPlankInstances();
              }
              updateTruckCargoVisual(tr, tCap);
            }

            const nowCarried = tr.carrying + tr.carryingFurniture;
            if (nowCarried >= tCap || (nowCarried > 0 && state.planksInDepot <= (state.shift===2&&state.workshopLevel?6:0) && state.furnitureInDepot === 0)) {
              const canDeliverShip =
                state.shipLevel > 0 &&
                shipState.phase === 'DOCKED' &&
                shipState.loadedPlanks < getShipCapacity() && (state.route===2 || (state.route===0 && i%2===0));

              if (canDeliverShip) {
                tr.sellMode = 'HARBOR';
                tr.target.set(16.2 + (i % 3) * 1.3, 0, 1.4);
              } else {
                tr.sellMode = 'HIGHWAY';
                tr.target.set(18.5 + (i % 3) * 1.8, 0, 25.8);
              }
              tr.state = 'TO_SELL';
            }
          } else if (tr.state === 'TO_SELL') {
            tr.group.rotation.y = Math.atan2(tr.target.x - pos.x, tr.target.z - pos.z);
            tr.wheels.forEach((w) => { w.rotation.x += dt * tSpeed * 2.2; });
            if (moveTowardsXZ(pos, tr.target.x, tr.target.z, tSpeed, dt)) {
              tr.state = 'UNLOADING';
              tr.timer = 0.24;
            }
          } else if (tr.state === 'UNLOADING') {
            tr.timer -= dt;
            if (tr.timer <= 0) {
              const unitsTotal = tr.carrying + tr.carryingFurniture;
              const furnExtra = tr.carryingFurniture * (getFurnitureUnitPrice() - getPlankUnitPrice());

              if (tr.sellMode === 'HARBOR' && state.shipLevel > 0 && shipState.phase === 'DOCKED') {
                shipState.loadedPlanks += unitsTotal;
                shipState.loadedValueBonus += furnExtra;
                updateShipCargoVisuals();
                spawn3DPopup(
                  new THREE.Vector3(pos.x, 2.2, pos.z - 2.0),
                  '吊装 +' + unitsTotal + (tr.carryingFurniture > 0 ? '🪑' : '🧱'),
                  '#7dd3fc',
                  18
                );
              } else {
                const earned = tr.carrying * getPlankUnitPrice() + tr.carryingFurniture * getFurnitureUnitPrice();
                incomeWindowEarned += earned;
                depositGroundCash(earned, new THREE.Vector3(CASH_STACK_POS.x, 2.4, CASH_STACK_POS.z));
                recordVipDelivery(unitsTotal);
                spawn3DPopup(
                  new THREE.Vector3(pos.x, 2.1, pos.z),
                  '+$' + formatMoney(earned),
                  tr.carryingFurniture > 0 ? '#e9d5ff' : '#86efac',
                  19
                );
              }
              tr.carrying = 0;
              tr.carryingFurniture = 0;
              updateTruckCargoVisual(tr, tCap);
              tr.state = 'TO_LOAD';
            }
          }
        }

        // -----------------------------------------------------------------------
        // H. Particles & Flying Cash Bills Update
        // -----------------------------------------------------------------------
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.life -= dt;
          pt.vy -= 16 * dt;
          pt.mesh.position.x += pt.vx * dt;
          pt.mesh.position.y = Math.max(0.08, pt.mesh.position.y + pt.vy * dt);
          pt.mesh.position.z += pt.vz * dt;
          pt.mesh.rotation.x += dt * 8;
          if (pt.life <= 0) {
            worldGroup.remove(pt.mesh);
            particles.splice(i, 1);
          }
        }

        for (let i = flyingBills.length - 1; i >= 0; i--) {
          const fb = flyingBills[i];
          fb.t += dt;
          if (fb.t < 0) continue;
          const p = Math.min(1, fb.t / fb.dur);
          const targetPos = player.group.position.clone().add(new THREE.Vector3(0, 2.2, 0));
          fb.mesh.position.lerpVectors(fb.start, targetPos, p);
          fb.mesh.position.y += Math.sin(p * Math.PI) * 2.5;
          fb.mesh.rotation.y += dt * 12;
          if (p >= 1) {
            worldGroup.remove(fb.mesh);
            flyingBills.splice(i, 1);
          }
        }

        if (state.shipLevel === 0) {
          const bobY = -0.14 + Math.sin(timeSec * 2.6) * 0.06;
          shipPad.mesh.position.y = bobY;
          if (shipPad.glowMesh) {
            shipPad.glowMesh.position.y = bobY - 0.03;
            shipPad.glowMesh.material.opacity = 0.36 + Math.sin(timeSec * 3.5) * 0.14;
          }
        }

        // -----------------------------------------------------------------------
        // I. Camera Smooth Follow / Zoom & Projected Floating Popups
        // -----------------------------------------------------------------------
        const desiredTarget = cameraFollowMode
          ? new THREE.Vector3(pPos.x, 0, pPos.z)
          : new THREE.Vector3(0.5, 0, 4.5);
        camTarget.lerp(desiredTarget, Math.min(1, dt * 5));

        const baseOffset = cameraFollowMode ? camOffsetFollow : camOffsetOverview;
        const desiredCamPos = camTarget.clone().addScaledVector(baseOffset, userZoomFactor);
        camera.position.lerp(desiredCamPos, Math.min(1, dt * 5));
        camera.lookAt(camTarget);

        renderer.render(scene, camera);

        const rectW = container.clientWidth;
        const rectH = container.clientHeight;
        for (let i = activePopups.length - 1; i >= 0; i--) {
          const pop = activePopups[i];
          pop.age += dt;
          pop.pos.y += dt * 1.9;
          if (pop.age >= pop.maxAge) {
            pop.el.remove();
            activePopups.splice(i, 1);
            continue;
          }
          const proj = pop.pos.clone().project(camera);
          const sx = (proj.x * 0.5 + 0.5) * rectW;
          const sy = (-proj.y * 0.5 + 0.5) * rectH;
          pop.el.style.left = sx + 'px';
          pop.el.style.top = sy + 'px';
          const alpha = pop.age > pop.maxAge * 0.65
            ? 1 - (pop.age - pop.maxAge * 0.65) / (pop.maxAge * 0.35)
            : 1;
          pop.el.style.opacity = Math.max(0, alpha).toFixed(2);
        }

        // -----------------------------------------------------------------------
        // J. Periodic HUD Sync
        // -----------------------------------------------------------------------
        incomeTimer += dt;
        if (incomeTimer >= 2.0) {
          incomePerSecDisplay = Math.round(incomeWindowEarned / incomeTimer);
          incomeWindowEarned = 0;
          incomeTimer = 0;
        }

        uiRefreshTimer += dt;
        if (uiRefreshTimer >= 0.15) {
          uiRefreshTimer = 0;
          syncHUD();
        }
      }

      function updateTruckCargoVisual(tr, maxCap) {
        const total = tr.carrying + tr.carryingFurniture;
        const tiers = total <= 0
          ? 0
          : Math.min(6, Math.max(1, Math.ceil((total / Math.max(1, maxCap)) * 6)));
        for (let l = 0; l < 6; l++) {
          tr.cargoLayers[l].visible = l < tiers;
          tr.cargoLayers[l].material = tr.carryingFurniture > 0 ? furnMat : plankMat;
        }
      }

      function syncHUD() {
        document.getElementById('cash-display').textContent = '$' + formatMoney(state.cash);
        document.getElementById('rate-badge').textContent = '+$' + formatMoney(incomePerSecDisplay) + '/s';
        document.getElementById('rank-badge').textContent = getPlayerRankTitle();

        const logStr = String(Math.floor(state.logsInFlume));
        const plankStr = Math.floor(state.planksInDepot) + '/' + getMaxDepotPlanks();
        const furnStr = state.workshopLevel > 0 ? (Math.floor(state.furnitureInDepot) + '/' + getMaxFurniture()) : '未建';
        const truckStr = state.trucksOwned + '/12';

        document.getElementById('log-display').textContent = logStr;
        document.getElementById('plank-display').textContent = plankStr;
        document.getElementById('furn-display').textContent = furnStr;
        document.getElementById('truck-display').textContent = truckStr;

        document.getElementById('log-display-sm').textContent = logStr;
        document.getElementById('plank-display-sm').textContent = plankStr;
        document.getElementById('furn-display-sm').textContent = furnStr;
        document.getElementById('truck-display-sm').textContent = truckStr;
        document.getElementById('ground-cash-sm').textContent = '💵 $' + formatMoney(state.groundCashValue);

        document.getElementById('magnet-label').textContent = state.groundCashValue > 0
          ? '吸纳钞票 ($' + formatMoney(state.groundCashValue) + ')'
          : '钞票已收齐';

        document.getElementById('turbo-label').textContent = turboRemaining > 0
          ? '狂暴电锯 (' + turboRemaining.toFixed(1) + 's)'
          : '狂暴电锯 (2.5x)';

        // Combo Fever HUD
        const comboPill = document.getElementById('combo-pill');
        if (comboState.hits >= 2 && comboState.timer > 0) {
          comboPill.classList.remove('hidden');
          comboPill.classList.add('flex');
          document.getElementById('combo-text').textContent =
            (comboState.multiplier >= 2.0 ? '烈焰狂热 ' : '连击 ') + 'x' + comboState.multiplier.toFixed(2);
          document.getElementById('combo-bar').style.width = Math.min(100, (comboState.timer / 3.8) * 100) + '%';
        } else {
          comboPill.classList.add('hidden');
          comboPill.classList.remove('flex');
        }

        // VIP Rush Order Card
        const vipTitle = document.getElementById('vip-title');
        const vipProg = document.getElementById('vip-progress');
        const vipBtn = document.getElementById('vip-action-btn');
        if (vipOrder.active) {
          vipTitle.textContent = vipOrder.title + ' (' + Math.ceil(vipOrder.timeLeft) + 's)';
          vipProg.textContent = '进度 ' + vipOrder.deliveredUnits + '/' + vipOrder.neededUnits + ' · 奖 $' + formatMoney(vipOrder.rewardCash);
          vipBtn.textContent = '进行中';
          vipBtn.className = 'px-2.5 py-1 rounded-lg bg-emerald-500/30 text-emerald-200 font-black text-[11px]';
        } else {
          vipTitle.textContent = '林场委托 · 完成 '+vipOrder.completedCount+' 单';
          vipProg.textContent = '砍伐 / 交货 / 加工';
          vipBtn.textContent = '选单';
          vipBtn.className = 'px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-black text-[11px] transition';
        }

        // Quest status
        const questEl = document.getElementById('quest-text');
        const claimBtn = document.getElementById('claim-quest-btn');
        if (state.questIndex < QUESTS.length) {
          const q = QUESTS[state.questIndex];
          questEl.textContent = q.desc;
          if (q.check()) {
            claimBtn.classList.remove('hidden');
            claimBtn.textContent = '领 $' + formatMoney(q.reward);
          } else {
            claimBtn.classList.add('hidden');
          }
        } else {
          questEl.textContent = '🏆 跨洋木业首富：全产业链满负荷运转中！';
          claimBtn.classList.add('hidden');
        }
      }

      function handleResize() {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        const portraitBoost = w < h ? Math.min(1.45, (h / w) * 0.74) : 1.0;
        camOffsetOverview.set(-25 * portraitBoost, 45 * portraitBoost, 35 * portraitBoost);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }

      window.addEventListener('resize', handleResize);

      let raf;
      function boot() {
        handleResize();
        for(const [i,t] of trucks.entries()){
          [t.carrying,t.carryingFurniture]=state.fleet?.[i]||[0,0];updateTruckCargoVisual(t,getTruckCapacity());
        }
        [shipState.loadedPlanks,shipState.loadedValueBonus,shipState.dockTimer]=state.berth||[0,0,0];updateShipCargoVisuals();
        SFX.muted=!!state.muted;document.getElementById('sound-btn').textContent=SFX.muted?'🔇':'🔊';
        currentTimeModeIdx=state.sky||0;applyTimeMode(currentTimeModeIdx);
        document.getElementById('time-mode-btn').textContent=TIME_MODES[currentTimeModeIdx].label;setDispatch();
        camera.position.copy(camTarget).add(camOffsetOverview);
        camera.lookAt(camTarget);
        refreshAllPads(true);
        syncHUD();
        lastTime = performance.now();
        raf=requestAnimationFrame(animate);
      };
      boot();
      return {save: saveState,suspend(paused){
        cancelAnimationFrame(raf);resetJoystick();isPointerDownOnCanvas=false;
        for(const key in keys)keys[key]=false;
        if(paused)SFX.ctx?.suspend().catch(()=>{});
        else{SFX.ctx?.resume().catch(()=>{});lastTime=performance.now();raf=requestAnimationFrame(animate)}
      }};
    });
