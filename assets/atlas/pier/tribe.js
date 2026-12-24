(function () {
      'use strict';

      // =========================================================================
      // 1. PROCEDURAL WEB AUDIO SYNTHESIZER (No external audio files)
      // =========================================================================
      const AudioFX = {
        ctx: null,
        muted: false,
        unlock() {
          if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC) this.ctx = new AC();
          }
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
        },
        tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
          if (this.muted || !this.ctx) return;
          try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
            gain.gain.setValueAtTime(vol, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + dur);
          } catch (e) {}
        },
        pickup() { this.tone(360, 0.08, 'triangle', 0.14, 520); },
        place()  { this.tone(260, 0.09, 'sine', 0.16, 180); },
        unlockSlot() {
          this.tone(480, 0.1, 'triangle', 0.13, 720);
          setTimeout(() => this.tone(720, 0.12, 'triangle', 0.12, 960), 60);
        },
        merge(tier) {
          const base = 380 + tier * 75;
          this.tone(base, 0.12, 'triangle', 0.16);
          setTimeout(() => this.tone(base * 1.25, 0.13, 'triangle', 0.16), 70);
          setTimeout(() => this.tone(base * 1.5, 0.22, 'sine', 0.18), 140);
        },
        plasma() { this.tone(880, 0.11, 'sawtooth', 0.06, 210); },
        axe()    { this.tone(170, 0.12, 'square', 0.07, 75); },
        dagger() { this.tone(640, 0.06, 'triangle', 0.06, 320); },
        spawn()  { this.tone(300, 0.1, 'sine', 0.08, 440); },
        coin()   { this.tone(980, 0.08, 'sine', 0.08, 1320); },
        victory() {
          [523, 659, 784, 1046].forEach((f, i) => {
            setTimeout(() => this.tone(f, 0.2, 'triangle', 0.14), i * 95);
          });
        }
      };

      // =========================================================================
      // 2. GAME CATALOG, TIERS & CONSTANTS
      // =========================================================================
      const TIER_COLORS = {
        1: { name: '绿品', bg: '#4ccb70', rim: '#8af0a5', dark: '#21773b', hex: 0x4ccb70 },
        2: { name: '蓝品', bg: '#19b5ea', rim: '#7be3ff', dark: '#0d6891', hex: 0x19b5ea },
        3: { name: '紫品', bg: '#a855f7', rim: '#dab2ff', dark: '#5e239d', hex: 0xa855f7 },
        4: { name: '金品', bg: '#f5a614', rim: '#ffe484', dark: '#8c5505', hex: 0xf5a614 },
        5: { name: '神话', bg: '#f43f5e', rim: '#ffa3b3', dark: '#8c1429', hex: 0xf43f5e }
      };

      const ITEM_DEFS = {
        warrior: {
          id: 'warrior',
          name: '原始战士',
          tierNames: { 1: '原始野人', 2: '兽骨猎手', 3: '铁甲狂战', 4: '圣光战神', 5: '烬灭机甲王' },
          isUnit: true,
          w: 1,
          h: 2,
          cooldown: 2.9,
          baseHp: 85,
          baseDmg: 14,
          sellBase: 15
        },
        dagger: {
          id: 'dagger',
          name: '石骨短刀',
          isUnit: false,
          w: 1,
          h: 1,
          cooldown: 1.55,
          dmg: 15,
          range: 5.4,
          atkInterval: 0.72,
          sellBase: 10
        },
        axe: {
          id: 'axe',
          name: '巨石战斧',
          isUnit: false,
          w: 1,
          h: 2,
          cooldown: 2.45,
          dmg: 28,
          range: 2.2,
          atkInterval: 1.05,
          cleave: true,
          sellBase: 14
        },
        plasma: {
          id: 'plasma',
          name: '等离子枪',
          isUnit: false,
          w: 1,
          h: 3,
          cooldown: 2.75,
          dmg: 36,
          range: 9.8,
          atkInterval: 1.15,
          pierce: true,
          sellBase: 20
        },
        shield: {
          id: 'shield',
          name: '兽皮战盾',
          isUnit: false,
          w: 2,
          h: 1,
          cooldown: 3.1,
          hpBonus: 75,
          armor: 0.25,
          sellBase: 14
        },
        totem: {
          id: 'totem',
          name: '狂暴图腾',
          isUnit: false,
          w: 1,
          h: 1,
          cooldown: 3.5,
          haste: 0.35,
          sellBase: 15
        }
      };

      const GRID_COLS = 5;
      const GRID_ROWS = 7;

      // =========================================================================
      // 3. CENTRAL GAME STATE
      // =========================================================================
      const state = {
        phase: 'PREP', // 'PREP' | 'BATTLE'
        paused: false,
        speedIdx: 0,
        speeds: [1, 2, 3],

        wave: 1,
        cash: 60,
        refreshCost: 20,
        newWeaponCharges: 2,
        freeSlotCharges: 5,
        unlockModeHighlight: false,
        baseHp: 100,
        baseMaxHp: 100,
        totalKills: 0,
        highestTier: 2,
        nextUid: 1,

        
        splitRatio: 0.24,
        targetSplitRatio: 0.24,

        // 5x7 Backpack unlocked boolean matrix [col][row] (row 0 = top, row 6 = bottom)
        unlocked: [],
        // Items placed inside backpack
        bagItems: [],
        // 3 Staging slots in bottom wooden tray
        trayItems: [null, null, null],

        selectedItemUid: null,
        tutorialDismissed: false,

        // Battle entities
        allies: [],
        enemies: [],
        projectiles: [],
        particles3D: [],
        bagParticles: [],
        enemiesToSpawn: [],
        spawnClock: 0,
        waveEndingTimer: 0
      };

      function initInitialBoard() {
        state.unlocked = Array.from({ length: GRID_COLS }, (_, c) =>
          Array.from({ length: GRID_ROWS }, (__, r) => (c >= 1 && c <= 3 && r >= 2 && r <= 4))
        );
        state.bagItems = [];
        state.trayItems = [null, null, null];
        state.selectedItemUid = null;

        
        // Center 1x2 Green Caveman at (col 2, row 2..3)
        state.bagItems.push(createItemObj('warrior', 1, 2, 2, false));

        
        // Left: 1x1 Green Dagger | Middle: 1x2 Green Battle Axe | Right: 1x3 Blue Plasma Gun
        state.trayItems[0] = createItemObj('dagger', 1, -1, -1, false);
        state.trayItems[1] = createItemObj('axe', 1, -1, -1, false);
        state.trayItems[2] = createItemObj('plasma', 2, -1, -1, false);
      }

      function createItemObj(type, tier, gx = -1, gy = -1, rotated = false) {
        if (tier > state.highestTier) state.highestTier = tier;
        return {
          uid: state.nextUid++,
          type,
          tier,
          gx,
          gy,
          rotated,
          cdProgress: 0,
          pulse: 0,
          mesh: null,
          cdMesh: null
        };
      }

      function getItemDims(item) {
        const def = ITEM_DEFS[item.type];
        return item.rotated ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
      }

      // =========================================================================
      // 4. THREE.JS DUAL-VIEWPORT ENGINE SETUP
      // =========================================================================
      const stageEl = document.getElementById('game-stage');
      const canvas = document.getElementById('three-canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.autoClear = false;
      function srgbMat(params) {
        if (params && params.color !== undefined) {
          const c = new THREE.Color(params.color);
          c.convertSRGBToLinear();
          params = Object.assign({}, params, { color: c });
        }
        return params;
      }
      function lambertSRGB(hex, extra) {
        return new THREE.MeshLambertMaterial(srgbMat(Object.assign({ color: hex }, extra || {})));
      }
      function basicSRGB(hex, extra) {
        return new THREE.MeshBasicMaterial(srgbMat(Object.assign({ color: hex }, extra || {})));
      }

      // -------------------------------------------------------------------------
      // 4A. TOP SCENE: 3D VOLCANIC LAVA BATTLEFIELD
      // -------------------------------------------------------------------------
      const battleScene = new THREE.Scene();
      battleScene.background = new THREE.Color(0x4b180e);
      battleScene.fog = new THREE.FogExp2(0x4a1910, 0.015);

      const battleCamera = new THREE.PerspectiveCamera(34, 1, 0.5, 140);
      const camCtrl = {
        target: new THREE.Vector3(0.2, 0.75, 0.5),
        theta: 0.04,
        phi: 1.12,
        radius: 19.2,
        isOrbiting: false,
        isPanning: false,
        lastX: 0,
        lastY: 0,
        reset() {
          this.target.set(0.2, state.phase === 'BATTLE' ? 0.95 : 0.45, state.phase === 'BATTLE' ? 0.35 : 1.05);
          this.theta = 0.03;
          this.phi = state.phase === 'BATTLE' ? 1.16 : 1.06;
          this.radius = state.phase === 'BATTLE' ? 18.8 : 17.5;
          this.apply();
        },
        apply() {
          this.phi = Math.max(0.45, Math.min(1.42, this.phi));
          this.radius = Math.max(10, Math.min(38, this.radius));
          const sinPhi = Math.sin(this.phi);
          battleCamera.position.set(
            this.target.x + this.radius * sinPhi * Math.sin(this.theta),
            this.target.y + this.radius * Math.cos(this.phi),
            this.target.z + this.radius * sinPhi * Math.cos(this.theta)
          );
          battleCamera.lookAt(this.target);
        }
      };

      // Bright readable toon/cartoon lighting (zero dark muddy shadows)
      const ambLight = new THREE.AmbientLight(0xfff1e0, 0.78);
      battleScene.add(ambLight);
      const hemiLight = new THREE.HemisphereLight(0xffe1b5, 0x7c5a52, 0.55);
      battleScene.add(hemiLight);
      const sunLight = new THREE.DirectionalLight(0xfff8eb, 0.95);
      sunLight.position.set(-8, 18, 12);
      battleScene.add(sunLight);
      const lavaGlowLight = new THREE.PointLight(0xff6b14, 1.1, 45);
      lavaGlowLight.position.set(0, 4, -10);
      battleScene.add(lavaGlowLight);

      // Build Volcanic Arena Floor Texture (cracked warm slate with glowing magma veins)
      function makeArenaFloorTexture() {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#5a4a4e';
        ctx.fillRect(0, 0, c.width, c.height);

        // Subtle stone variation patches
        for (let i = 0; i < 90; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(105,86,90,0.32)' : 'rgba(68,55,58,0.34)';
          ctx.beginPath();
          ctx.ellipse(
            Math.random() * c.width,
            Math.random() * c.height,
            24 + Math.random() * 65,
            12 + Math.random() * 28,
            0, 0, Math.PI * 2
          );
          ctx.fill();
        }

        // Dark stone fissures
        ctx.strokeStyle = '#3c3033';
        ctx.lineWidth = 3;
        for (let i = 0; i < 28; i++) {
          let x = Math.random() * c.width;
          let y = Math.random() * c.height;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let s = 0; s < 5; s++) {
            x += (Math.random() - 0.4) * 75;
            y += (Math.random() - 0.5) * 45;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        
        for (let i = 0; i < 14; i++) {
          let x = c.width * (0.48 + Math.random() * 0.48);
          let y = 40 + Math.random() * (c.height - 80);
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let s = 0; s < 4; s++) {
            x += (Math.random() - 0.45) * 65;
            y += (Math.random() - 0.5) * 42;
            ctx.lineTo(x, y);
          }
          ctx.strokeStyle = 'rgba(255, 94, 0, 0.55)';
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.strokeStyle = '#ffbe2e';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        return tex;
      }

      // Glowing Volcanic Background Canvas Texture (fiery canyon & lava rivers)
      let lavaScrollTex = null;
      function buildVolcanicEnvironment() {
        // Arena main floor extended forward so there is zero empty gap above the jagged divider
        const floorTex = makeArenaFloorTexture();
        floorTex.wrapS = THREE.RepeatWrapping;
        floorTex.wrapT = THREE.RepeatWrapping;
        floorTex.repeat.set(1.3, 1.35);
        const floorGeo = new THREE.BoxGeometry(36, 1.4, 15.5);
        const floorMat = new THREE.MeshLambertMaterial({ map: floorTex });
        const floorMesh = new THREE.Mesh(floorGeo, floorMat);
        floorMesh.position.set(0, -0.7, 3.2);
        battleScene.add(floorMesh);

        // Back stone curb border separating arena from lava canyon
        const curbMat = lambertSRGB(0x524245);
        for (let i = -16; i <= 16; i += 2.2) {
          const block = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.36, 0.55), curbMat);
          block.position.set(i, 0.18, -4.45);
          battleScene.add(block);
        }

        
        const rockMat = lambertSRGB(0x5c494b);
        const rockDarkMat = lambertSRGB(0x433436);
        [[-10.4, -3.9], [-9.2, -4.2], [-11.0, -3.0], [10.4, -3.9], [9.2, -4.2], [11.0, -2.9]].forEach(([rx, rz], idx) => {
          const h = 0.75 + (idx % 3) * 0.4;
          const rock = new THREE.Mesh(new THREE.BoxGeometry(1.35, h, 1.15), idx % 2 ? rockMat : rockDarkMat);
          rock.rotation.y = idx * 0.35;
          rock.position.set(rx, h * 0.45, rz);
          battleScene.add(rock);
        });

        // Distant fiery canyon sky & lava valley mural backdrop
        const skyCanvas = document.createElement('canvas');
        skyCanvas.width = 1024;
        skyCanvas.height = 512;
        const sctx = skyCanvas.getContext('2d');
        const grad = sctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, '#51160d');
        grad.addColorStop(0.38, '#b93710');
        grad.addColorStop(0.75, '#ff7714');
        grad.addColorStop(1, '#ffb72b');
        sctx.fillStyle = grad;
        sctx.fillRect(0, 0, 1024, 512);
        const skyTex = new THREE.CanvasTexture(skyCanvas);
        skyTex.encoding = THREE.sRGBEncoding;
        const skyPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(66, 26),
          new THREE.MeshBasicMaterial({ map: skyTex, fog: false })
        );
        skyPlane.position.set(0, 7.2, -19.0);
        battleScene.add(skyPlane);

        // Molten Lava River Floor in canyon behind arena
        const lavaCanvas = document.createElement('canvas');
        lavaCanvas.width = 256;
        lavaCanvas.height = 256;
        const lctx = lavaCanvas.getContext('2d');
        lctx.fillStyle = '#ea480b';
        lctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 42; i++) {
          lctx.fillStyle = i % 2 === 0 ? '#ff9817' : '#ffe047';
          lctx.beginPath();
          lctx.ellipse(Math.random() * 256, Math.random() * 256, 38, 10, 0.15, 0, Math.PI * 2);
          lctx.fill();
        }
        lavaScrollTex = new THREE.CanvasTexture(lavaCanvas);
        lavaScrollTex.wrapS = THREE.RepeatWrapping;
        lavaScrollTex.wrapT = THREE.RepeatWrapping;
        lavaScrollTex.repeat.set(3, 2);
        lavaScrollTex.encoding = THREE.sRGBEncoding;

        const lavaRiver = new THREE.Mesh(
          new THREE.PlaneGeometry(56, 15),
          new THREE.MeshBasicMaterial({ map: lavaScrollTex, fog: false })
        );
        lavaRiver.rotation.x = -Math.PI / 2;
        lavaRiver.position.set(0, -0.1, -11.4);
        battleScene.add(lavaRiver);

        // Dark Rugged Basalt Crags & Glowing Lava Falls (rich dark volcanic silhouette!)
        const cliffMat = lambertSRGB(0x3b1e19);
        const cliffRimMat = lambertSRGB(0x562b20);
        const mountainPeaks = [
          { x: -14.5, z: -13.0, r: 4.8, h: 10.2 },
          { x: -9.2, z: -11.8, r: 4.0, h: 8.6 },
          { x: -4.4, z: -13.6, r: 3.4, h: 6.2 },
          { x: 4.2, z: -13.2, r: 3.8, h: 7.0 },
          { x: 9.0, z: -11.6, r: 4.3, h: 9.2 },
          { x: 14.5, z: -13.0, r: 5.0, h: 10.6 }
        ];
        mountainPeaks.forEach((m, i) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(m.r, m.h, 6), i % 2 ? cliffMat : cliffRimMat);
          cone.position.set(m.x, m.h * 0.43 - 0.5, m.z);
          cone.rotation.y = i * 0.8 + 0.3;
          battleScene.add(cone);
        });

        const fallMat = new THREE.MeshBasicMaterial({ map: lavaScrollTex, fog: false });
        [[-7.8, 2.8, -10.4, 0.2], [6.6, 2.9, -10.3, -0.18], [11.2, 3.2, -10.8, 0.1]].forEach(([fx, fy, fz, rotZ]) => {
          const fall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.2, 0.4), fallMat);
          fall.position.set(fx, fy, fz);
          fall.rotation.x = 0.25;
          fall.rotation.z = rotZ;
          battleScene.add(fall);
        });
      }

      
      const bunkerGroup = new THREE.Group();
      function buildSpawnBunker() {
        // Hazard stripe texture
        const hc = document.createElement('canvas');
        hc.width = 256;
        hc.height = 32;
        const hctx = hc.getContext('2d');
        hctx.fillStyle = '#e7c637';
        hctx.fillRect(0, 0, 256, 32);
        hctx.fillStyle = '#231f1d';
        for (let x = -32; x < 288; x += 28) {
          hctx.beginPath();
          hctx.moveTo(x, 32);
          hctx.lineTo(x + 14, 32);
          hctx.lineTo(x + 28, 0);
          hctx.lineTo(x + 14, 0);
          hctx.closePath();
          hctx.fill();
        }
        const hazardTex = new THREE.CanvasTexture(hc);
        hazardTex.encoding = THREE.sRGBEncoding;

        const whiteWall = lambertSRGB(0xf2f2f0);
        const roofMat = lambertSRGB(0xd8dad9);
        const outlineDark = basicSRGB(0x201a18);
        const greenTrimMat = lambertSRGB(0x417c3b);

        // Dark cartoon outline shell slightly behind/around
        const hullOutline = new THREE.Mesh(new THREE.BoxGeometry(3.26, 2.96, 3.36), outlineDark);
        hullOutline.position.set(0, 1.48, 0);
        bunkerGroup.add(hullOutline);

        // Main white body
        const hull = new THREE.Mesh(new THREE.BoxGeometry(3.12, 2.84, 3.22), whiteWall);
        hull.position.set(0, 1.46, 0);
        bunkerGroup.add(hull);

        // Roof cap
        const roof = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.34, 3.42), roofMat);
        roof.position.set(0, 2.95, 0);
        bunkerGroup.add(roof);

        // Hazard stripe band along right & front cornice
        const stripeFront = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 0.28, 3.3),
          new THREE.MeshBasicMaterial({ map: hazardTex })
        );
        stripeFront.position.set(0, 2.52, 0);
        bunkerGroup.add(stripeFront);

        // Green base trim
        const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.24, 3.32), greenTrimMat);
        baseTrim.position.set(0, 0.12, 0);
        bunkerGroup.add(baseTrim);

        // Dark doorway portal facing +X (toward battlefield!)
        const doorRecess = new THREE.Mesh(
          new THREE.BoxGeometry(0.25, 1.95, 1.75),
          new THREE.MeshBasicMaterial({ color: 0x232021 })
        );
        doorRecess.position.set(1.52, 1.05, 0.15);
        bunkerGroup.add(doorRecess);

        
        const utilBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 1.15, 0.65),
          new THREE.MeshLambertMaterial({ color: 0x7a8450 })
        );
        utilBox.position.set(0.9, 0.58, -1.85);
        bunkerGroup.add(utilBox);

        bunkerGroup.position.set(-8.1, 0, 1.35);
        bunkerGroup.rotation.y = 0.46;
        battleScene.add(bunkerGroup);
      }

      buildVolcanicEnvironment();
      buildSpawnBunker();
      camCtrl.reset();

      // -------------------------------------------------------------------------
      // 4B. 3D ARTICULATED UNIT & WEAPON MESH BUILDER
      // -------------------------------------------------------------------------
      function build3DWeaponMesh(weaponType, tier) {
        const g = new THREE.Group();
        const tierHex = (TIER_COLORS[tier] || TIER_COLORS[1]).hex;

        if (weaponType === 'dagger') {
          const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.1), new THREE.MeshLambertMaterial({ color: 0x7c4f2b }));
          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.12), new THREE.MeshLambertMaterial({ color: tierHex }));
          guard.position.y = 0.14;
          const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.52, 4), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
          blade.position.y = 0.42;
          g.add(hilt, guard, blade);
        } else if (weaponType === 'axe') {
          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.18, 6), new THREE.MeshLambertMaterial({ color: 0x784824 }));
          shaft.position.y = 0.4;
          const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.1), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
          head.position.set(0.2, 0.8, 0);
          const rim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.12), new THREE.MeshBasicMaterial({ color: tierHex }));
          rim.position.set(0.42, 0.8, 0);
          g.add(shaft, head, rim);
        } else if (weaponType === 'plasma') {
          
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.92), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
          body.position.set(0, 0.15, 0.28);
          const core = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.22, 0.46), new THREE.MeshBasicMaterial({ color: 0xc026d3 }));
          core.position.set(0, 0.22, 0.3);
          const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), new THREE.MeshLambertMaterial({ color: 0xfbbf24 }));
          goldTrim.position.set(0, 0.04, 0.04);
          const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 8), new THREE.MeshBasicMaterial({ color: 0xe879f9 }));
          muzzle.rotation.x = Math.PI / 2;
          muzzle.position.set(0, 0.16, 0.82);
          g.add(body, core, goldTrim, muzzle);
          g.rotation.x = Math.PI / 2;
        } else {
          // Primitive club default
          const club = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.78, 6), new THREE.MeshLambertMaterial({ color: 0x85532b }));
          club.position.y = 0.34;
          g.add(club);
        }
        return g;
      }

      function build3DWarriorMesh(tier, equippedTypes) {
        const root = new THREE.Group();

        // Ground shadow disc
        const shadow = new THREE.Mesh(
          new THREE.CircleGeometry(0.42, 12),
          new THREE.MeshBasicMaterial({ color: 0x1c1412, transparent: true, opacity: 0.42 })
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.02;
        root.add(shadow);

        const skinColors = { 1: 0xe6b18a, 2: 0xdfa67e, 3: 0xd9a17c, 4: 0xffe0bd, 5: 0xf8fafc };
        const outfitColors = { 1: 0x4ea84a, 2: 0x9c6137, 3: 0x7e22ce, 4: 0xf59e0b, 5: 0xe11d48 };

        const skinMat = new THREE.MeshLambertMaterial({ color: skinColors[tier] || 0xe6b18a });
        const outfitMat = new THREE.MeshLambertMaterial({ color: outfitColors[tier] || 0x4ea84a });
        const darkMat = new THREE.MeshLambertMaterial({ color: 0x261d1a });

        // Legs
        const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.48, 0.18), tier >= 4 ? outfitMat : skinMat);
        leftLeg.position.set(-0.12, 0.25, 0);
        const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.48, 0.18), tier >= 4 ? outfitMat : skinMat);
        rightLeg.position.set(0.12, 0.25, 0);
        root.add(leftLeg, rightLeg);

        // Torso & Loincloth/Armor
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.3), tier >= 3 ? outfitMat : skinMat);
        torso.position.y = 0.75;
        root.add(torso);

        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.34), outfitMat);
        belt.position.y = 0.54;
        root.add(belt);

        if (tier >= 2) {
          
          const sash = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.33), outfitMat);
          sash.position.y = 0.75;
          root.add(sash);
        }

        // Head
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.38), skinMat);
        head.position.y = 1.26;
        root.add(head);

        // Eyes
        const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.06), darkMat);
        eyeR.position.set(0.18, 1.28, 0.11);
        const eyeL = eyeR.clone();
        eyeL.position.z = -0.11;
        root.add(eyeR, eyeL);

        
        if (tier >= 2) {
          const hairMat = new THREE.MeshLambertMaterial({
            color: tier === 2 ? 0x6b3e23 : tier === 3 ? 0x3b0764 : tier === 4 ? 0xfef08a : 0x991b1b
          });
          const hair = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.44), hairMat);
          hair.position.set(-0.03, 1.44, 0);
          root.add(hair);

          const hornMat = new THREE.MeshLambertMaterial({ color: tier >= 4 ? 0xfacc15 : 0xf5efe6 });
          const horn1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 5), hornMat);
          horn1.position.set(0.06, 1.56, 0.18);
          horn1.rotation.x = 0.35;
          const horn2 = horn1.clone();
          horn2.position.z = -0.18;
          horn2.rotation.x = -0.35;
          root.add(horn1, horn2);
        }

        // Arms & Equipped 3D Weapons
        const leftArm = new THREE.Group();
        leftArm.position.set(0, 0.96, -0.28);
        const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.16), skinMat);
        leftArmMesh.position.y = -0.18;
        leftArm.add(leftArmMesh);

        const rightArm = new THREE.Group();
        rightArm.position.set(0, 0.96, 0.28);
        const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.16), skinMat);
        rightArmMesh.position.y = -0.18;
        rightArm.add(rightArmMesh);

        // Pick primary visual weapon for right hand (priority: plasma > axe > dagger > club)
        let mainWep = 'club';
        if (equippedTypes.includes('plasma')) mainWep = 'plasma';
        else if (equippedTypes.includes('axe')) mainWep = 'axe';
        else if (equippedTypes.includes('dagger')) mainWep = 'dagger';

        const wepMesh = build3DWeaponMesh(mainWep, tier);
        wepMesh.position.set(0.14, -0.34, 0);
        if (mainWep === 'plasma') {
          wepMesh.rotation.set(0, Math.PI / 2, 0);
        } else {
          wepMesh.rotation.z = -0.45;
        }
        rightArm.add(wepMesh);

        // Off-hand shield or secondary weapon!
        if (equippedTypes.includes('shield')) {
          const shield = new THREE.Mesh(
            new THREE.CylinderGeometry(0.36, 0.36, 0.09, 10),
            new THREE.MeshLambertMaterial({ color: 0xb45309 })
          );
          shield.rotation.x = Math.PI / 2;
          shield.position.set(0.12, -0.24, -0.08);
          leftArm.add(shield);
        } else if (equippedTypes.length > 1 && equippedTypes.includes('axe') && mainWep === 'plasma') {
          const backAxe = build3DWeaponMesh('axe', tier);
          backAxe.position.set(-0.26, 0.65, 0);
          backAxe.rotation.z = 0.5;
          root.add(backAxe);
        }

        root.add(leftArm, rightArm);

        // Scale slightly up per merge tier
        const s = 0.88 + tier * 0.08;
        root.scale.set(s, s, s);
        // Face +X (marching right)
        root.userData = { leftLeg, rightLeg, leftArm, rightArm, torso };
        return root;
      }

      
      function build3DEnemyMesh(kind) {
        const root = new THREE.Group();
        const shadow = new THREE.Mesh(
          new THREE.CircleGeometry(kind === 'boss' ? 0.72 : 0.4, 12),
          new THREE.MeshBasicMaterial({ color: 0x1c1412, transparent: true, opacity: 0.45 })
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.02;
        root.add(shadow);

        const greyMat = new THREE.MeshLambertMaterial({ color: 0x57606a });
        const redMat = new THREE.MeshLambertMaterial({ color: kind === 'boss' ? 0xd9480f : 0xd63333 });
        const skinMat = new THREE.MeshLambertMaterial({ color: kind === 'boss' ? 0x493736 : 0x9db496 });
        const packMat = new THREE.MeshLambertMaterial({ color: 0x2c2e33 });

        const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), greyMat);
        leftLeg.position.set(-0.1, 0.24, -0.09);
        const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), greyMat);
        rightLeg.position.set(0.1, 0.24, 0.09);

        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.34), redMat);
        torso.position.y = 0.74;

        const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.3), packMat);
        backpack.position.set(0.26, 0.76, 0);

        const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
        head.position.y = 1.22;
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.4), redMat);
        hood.position.set(0.03, 1.36, 0);

        const rightArm = new THREE.Group();
        rightArm.position.set(0, 0.94, -0.24);
        const armBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.16), greyMat);
        armBox.position.y = -0.15;
        rightArm.add(armBox);

        if (kind === 'gunner' || kind === 'stack') {
          const carbine = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.15, 0.12), packMat);
          carbine.position.set(-0.24, -0.28, 0);
          rightArm.add(carbine);
        } else {
          const magmaBlade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.08), new THREE.MeshBasicMaterial({ color: 0xff7b00 }));
          magmaBlade.position.set(-0.26, -0.28, 0);
          rightArm.add(magmaBlade);
        }

        root.add(leftLeg, rightLeg, torso, backpack, head, hood, rightArm);

        
        if (kind === 'stack') {
          const rider = new THREE.Group();
          const rTorso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.3), redMat);
          rTorso.position.y = 1.65;
          const rHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
          rHead.position.y = 2.04;
          const rHood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.36), redMat);
          rHood.position.y = 2.16;
          rider.add(rTorso, rHead, rHood);
          root.add(rider);
        }

        const scale = kind === 'boss' ? 1.65 : 0.92;
        root.scale.set(scale, scale, scale);
        root.userData = { leftLeg, rightLeg, rightArm };
        return root;
      }

      // -------------------------------------------------------------------------
      // 4C. BOTTOM SCENE: 3D TACTILE LEATHER BACKPACK & SHOP TABLETOP
      // -------------------------------------------------------------------------
      const bagScene = new THREE.Scene();
      const bagCamera = new THREE.OrthographicCamera(-5, 5, 8, -8, 0.1, 30);
      bagCamera.position.set(0, 0, 12);
      bagCamera.lookAt(0, 0, 0);

      const bagAmb = new THREE.AmbientLight(0xffffff, 0.86);
      bagScene.add(bagAmb);
      const bagDir = new THREE.DirectionalLight(0xfff9ed, 0.42);
      bagDir.position.set(-3, 6, 9);
      bagScene.add(bagDir);

      // Coordinate constants in bagScene world space
      const CELL_SIZE = 1.06;
      const GRID_ORIGIN_X = -((GRID_COLS - 1) * CELL_SIZE) / 2;
      let gridCenterY = 2.15; // Shifts up in PREP so Shop Tray & 1x3 Plasma Gun sit cleanly above bottom buttons!
      const TRAY_Y = -3.82;
      const TRAY_SLOTS_X = [-1.95, 0, 1.95];

      function gridToWorld(gx, gy, w = 1, h = 1) {
        const wx = GRID_ORIGIN_X + (gx + (w - 1) / 2) * CELL_SIZE;
        const wy = gridCenterY + ((GRID_ROWS - 1) / 2 - (gy + (h - 1) / 2)) * CELL_SIZE;
        return { x: wx, y: wy };
      }

      function worldToGridFloat(wx, wy) {
        const gx = (wx - GRID_ORIGIN_X) / CELL_SIZE;
        const gy = (GRID_ROWS - 1) / 2 - (wy - gridCenterY) / CELL_SIZE;
        return { gx, gy };
      }

      
      function makeParchmentTexture() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 768;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#dfd3bc';
        ctx.fillRect(0, 0, c.width, c.height);

        // Four-leaf clover watermarks
        const drawClover = (cx, cy, r, rot) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          ctx.fillStyle = 'rgba(196, 181, 154, 0.45)';
          for (let i = 0; i < 4; i++) {
            ctx.rotate(Math.PI / 2);
            ctx.beginPath();
            ctx.arc(0, -r * 0.65, r * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(196, 181, 154, 0.45)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(r * 0.4, r * 1.1, r * 0.7, r * 1.45);
          ctx.stroke();
          ctx.restore();
        };
        drawClover(75, 290, 38, 0.3);
        drawClover(445, 165, 36, -0.4);
        drawClover(68, 560, 40, -0.2);
        drawClover(430, 510, 34, 0.5);

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        return tex;
      }

      const parchmentBg = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 24),
        new THREE.MeshBasicMaterial({ map: makeParchmentTexture() })
      );
      parchmentBg.position.z = -1.5;
      bagScene.add(parchmentBg);

      // 3D Rounded Extruded Shape Helper
      function createRoundedBoxMesh(w, h, depth, radius, mat) {
        const shape = new THREE.Shape();
        const x = -w / 2, y = -h / 2;
        const r = Math.min(radius, w / 2 - 0.01, h / 2 - 0.01);
        shape.moveTo(x + r, y);
        shape.lineTo(x + w - r, y);
        shape.quadraticCurveTo(x + w, y, x + w, y + r);
        shape.lineTo(x + w, y + h - r);
        shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        shape.lineTo(x + r, y + h);
        shape.quadraticCurveTo(x, y + h, x, y + h - r);
        shape.lineTo(x, y + r);
        shape.quadraticCurveTo(x, y, x + r, y);

        const geo = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: true,
          bevelSegments: 2,
          steps: 1,
          bevelSize: 0.03,
          bevelThickness: 0.03
        });
        return new THREE.Mesh(geo, mat);
      }

      // Build the 3D Brown Leather Backpack Assembly (Handle + Side Pockets + Feet + 5x7 Slots)
      const backpackRoot = new THREE.Group();
      bagScene.add(backpackRoot);

      const gridCellMeshes = []; // [col][row]
      const gridHighlightMeshes = []; // [col][row]

      function buildBackpack3D() {
        const bagW = GRID_COLS * CELL_SIZE + 0.66;
        const bagH = GRID_ROWS * CELL_SIZE + 0.66;

        const darkBorderMat = lambertSRGB(0x59381f);
        const leatherMat = lambertSRGB(0x8e603c);
        const innerPadMat = lambertSRGB(0x9e7350);
        const strapMat = lambertSRGB(0xc49770);
        const buckleMat = lambertSRGB(0x57524e);

        // Top Handle
        const handleOuter = createRoundedBoxMesh(2.4, 0.65, 0.16, 0.22, darkBorderMat);
        handleOuter.position.set(0, bagH / 2 + 0.12, -0.35);
        backpackRoot.add(handleOuter);

        // Bottom Feet
        [-1.65, 1.65].forEach((fx) => {
          const foot = createRoundedBoxMesh(0.75, 0.36, 0.16, 0.15, darkBorderMat);
          foot.position.set(fx, -bagH / 2 - 0.08, -0.35);
          backpackRoot.add(foot);
        });

        
        [-1, 1].forEach((dir) => {
          const px = dir * (bagW / 2 + 0.22);
          const pouch = createRoundedBoxMesh(0.66, 2.25, 0.2, 0.22, leatherMat);
          pouch.position.set(px, -0.45, -0.32);
          backpackRoot.add(pouch);

          const strap = createRoundedBoxMesh(0.55, 0.9, 0.22, 0.12, strapMat);
          strap.position.set(px, -0.95, -0.3);
          backpackRoot.add(strap);

          const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.26), buckleMat);
          buckle.position.set(px + dir * 0.28, -0.82, -0.22);
          backpackRoot.add(buckle);
        });

        // Outer Dark Outline Shell
        const outerFrame = createRoundedBoxMesh(bagW + 0.18, bagH + 0.18, 0.24, 0.42, darkBorderMat);
        outerFrame.position.z = -0.38;
        backpackRoot.add(outerFrame);

        // Main Leather Body
        const mainLeather = createRoundedBoxMesh(bagW, bagH, 0.26, 0.36, leatherMat);
        mainLeather.position.z = -0.34;
        backpackRoot.add(mainLeather);

        // Inner Recessed Panel
        const innerRecess = createRoundedBoxMesh(bagW - 0.34, bagH - 0.34, 0.26, 0.24, innerPadMat);
        innerRecess.position.z = -0.3;
        backpackRoot.add(innerRecess);

        // 5x7 Individual Slot Tiles
        for (let c = 0; c < GRID_COLS; c++) {
          gridCellMeshes[c] = [];
          gridHighlightMeshes[c] = [];
          for (let r = 0; r < GRID_ROWS; r++) {
            const tileMat = new THREE.MeshLambertMaterial({ color: 0xb5967b });
            const tile = createRoundedBoxMesh(CELL_SIZE - 0.09, CELL_SIZE - 0.09, 0.12, 0.15, tileMat);
            const lx = GRID_ORIGIN_X + c * CELL_SIZE;
            const ly = ((GRID_ROWS - 1) / 2 - r) * CELL_SIZE;
            tile.position.set(lx, ly, -0.06);
            tile.userData = { gx: c, gy: r };
            backpackRoot.add(tile);
            gridCellMeshes[c][r] = tile;

            // Hover / Unlock preview highlight quad
            const hlMat = new THREE.MeshBasicMaterial({
              color: 0x4ade80,
              transparent: true,
              opacity: 0.0,
              depthWrite: false
            });
            const hl = new THREE.Mesh(new THREE.PlaneGeometry(CELL_SIZE - 0.1, CELL_SIZE - 0.1), hlMat);
            hl.position.set(lx, ly, 0.11);
            backpackRoot.add(hl);
            gridHighlightMeshes[c][r] = hl;
          }
        }
      }

      // Wooden Shop Tray Group (visible in PREP phase, slides down in BATTLE phase)
      const shopTrayGroup = new THREE.Group();
      bagScene.add(shopTrayGroup);

      const recycleZoneMesh = new THREE.Group();
      function buildShopTray3D() {
        const trayBg = new THREE.Mesh(
          new THREE.PlaneGeometry(18, 3.35),
          basicSRGB(0x9e7c57)
        );
        trayBg.position.set(0, -0.1, -0.5);
        shopTrayGroup.add(trayBg);

        const topLine = new THREE.Mesh(
          new THREE.PlaneGeometry(18, 0.08),
          basicSRGB(0x1e1815)
        );
        topLine.position.set(0, 1.58, -0.45);
        shopTrayGroup.add(topLine);

        const bottomLine = topLine.clone();
        bottomLine.position.set(0, -1.78, -0.45);
        shopTrayGroup.add(bottomLine);

        // Recycle Zone (shows up on left when dragging an owned item)
        const recCanvas = document.createElement('canvas');
        recCanvas.width = 192;
        recCanvas.height = 192;
        const rctx = recCanvas.getContext('2d');
        rctx.fillStyle = 'rgba(185, 28, 28, 0.88)';
        rctx.strokeStyle = '#1d1714';
        rctx.lineWidth = 8;
        rctx.beginPath();
        rctx.roundRect(10, 10, 172, 172, 26);
        rctx.fill();
        rctx.stroke();
        rctx.fillStyle = '#fff';
        rctx.font = '900 32px sans-serif';
        rctx.textAlign = 'center';
        rctx.fillText('🗑️ 回收', 96, 88);
        rctx.fillStyle = '#fde047';
        rctx.font = '900 26px sans-serif';
        rctx.fillText('换取钞票', 96, 134);
        const recTex = new THREE.CanvasTexture(recCanvas);
        recTex.encoding = THREE.sRGBEncoding;

        const recPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(1.45, 1.45),
          new THREE.MeshBasicMaterial({ map: recTex, transparent: true })
        );
        recycleZoneMesh.add(recPlane);
        recycleZoneMesh.position.set(-3.35, 0.1, 0.2);
        recycleZoneMesh.visible = false;
        shopTrayGroup.add(recycleZoneMesh);
      }

      buildBackpack3D();
      buildShopTray3D();

      function isCellUnlockable(c, r) {
        if (state.unlocked[c][r]) return false;
        const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
        return dirs.some(([dc, dr]) => {
          const nc = c + dc, nr = r + dr;
          return nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS && state.unlocked[nc][nr];
        });
      }

      function refreshGridTileColors(timeSec = 0) {
        for (let c = 0; c < GRID_COLS; c++) {
          for (let r = 0; r < GRID_ROWS; r++) {
            const tile = gridCellMeshes[c][r];
            if (state.unlocked[c][r]) {
              tile.material.color.setHex(0xf5e7cd).convertSRGBToLinear();
              tile.position.z = -0.04;
            } else if (state.phase === 'PREP' && state.freeSlotCharges > 0 && state.unlockModeHighlight && isCellUnlockable(c, r)) {
              const pulse = 0.5 + 0.5 * Math.sin(timeSec * 7);
              tile.material.color.setRGB(0.76 + pulse * 0.18, 0.65 + pulse * 0.2, 0.5).convertSRGBToLinear();
              tile.position.z = -0.05;
            } else {
              tile.material.color.setHex(0xb49579).convertSRGBToLinear();
              tile.position.z = -0.08;
            }
          }
        }
      }

      // -------------------------------------------------------------------------
      // 4D. HIGH-DPI PROCEDURAL COMIC CARD TEXTURE GENERATOR
      // -------------------------------------------------------------------------
      const cardTexCache = new Map();

      function getCardTexture(type, tier, rotated) {
        const key = `${type}_${tier}_${rotated ? 1 : 0}`;
        if (cardTexCache.has(key)) return cardTexCache.get(key);

        const def = ITEM_DEFS[type];
        const dims = rotated ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
        const PX = 180;
        const cw = dims.w * PX;
        const ch = dims.h * PX;

        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext('2d');
        const tc = TIER_COLORS[tier] || TIER_COLORS[1];

        // Outer comic card frame
        const pad = 7;
        const rad = 26;
        ctx.fillStyle = '#1b1613';
        ctx.beginPath();
        ctx.roundRect(2, 2, cw - 4, ch - 4, rad);
        ctx.fill();

        // Main vibrant card fill
        ctx.fillStyle = tc.bg;
        ctx.beginPath();
        ctx.roundRect(pad, pad, cw - pad * 2, ch - pad * 2, rad - 4);
        ctx.fill();

        // Inner top-left glossy bevel highlight
        ctx.strokeStyle = tc.rim;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(pad + 4, pad + 4, cw - (pad + 4) * 2, ch - (pad + 4) * 2, rad - 7);
        ctx.stroke();

        // Bottom inner shade
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.beginPath();
        ctx.roundRect(pad + 4, ch - 34, cw - (pad + 4) * 2, 24, 12);
        ctx.fill();

        // Draw crisp vector comic artwork centered (rotates cleanly if card is rotated)
        ctx.save();
        ctx.translate(cw / 2, ch / 2);
        if (rotated) ctx.rotate(Math.PI / 2);

        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        if (type === 'warrior') {
          
          const s = 1.05;
          ctx.scale(s, s);
          // Legs
          ctx.fillStyle = '#e7b288';
          ctx.strokeStyle = '#1b1613';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.roundRect(-22, 34, 15, 58, 7);
          ctx.roundRect(7, 34, 15, 58, 7);
          ctx.fill();
          ctx.stroke();

          // Torso
          ctx.beginPath();
          ctx.roundRect(-26, -26, 52, 66, 16);
          ctx.fill();
          ctx.stroke();

          // Outfit / Fur Pelts
          ctx.fillStyle = tier === 1 ? '#3b8f3e' : tier === 2 ? '#9d6034' : tier === 3 ? '#7e22ce' : tier === 4 ? '#f59e0b' : '#e11d48';
          ctx.beginPath();
          if (tier === 1) {
            ctx.roundRect(-27, 16, 54, 28, 8);
          } else {
            ctx.moveTo(-27, -20);
            ctx.lineTo(27, -4);
            ctx.lineTo(27, 42);
            ctx.lineTo(-27, 42);
            ctx.closePath();
          }
          ctx.fill();
          ctx.stroke();

          // Arms
          ctx.fillStyle = '#e7b288';
          ctx.beginPath();
          ctx.roundRect(-40, -18, 15, 50, 8);
          ctx.roundRect(25, -18, 15, 50, 8);
          ctx.fill();
          ctx.stroke();

          // Head
          ctx.beginPath();
          ctx.arc(0, -56, 29, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Eyes & Brow
          ctx.fillStyle = '#1b1613';
          ctx.beginPath();
          ctx.arc(8, -58, 3.5, 0, Math.PI * 2);
          ctx.arc(20, -58, 3.5, 0, Math.PI * 2);
          ctx.fill();

          if (tier >= 2) {
            
            ctx.fillStyle = tier === 2 ? '#6e3f21' : '#3b1d14';
            ctx.beginPath();
            ctx.arc(-6, -64, 29, Math.PI * 0.75, Math.PI * 2.05);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = tier >= 4 ? '#fde047' : '#f5efe2';
            ctx.beginPath();
            ctx.ellipse(2, -82, 24, 11, -0.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else if (type === 'dagger') {
          
          ctx.rotate(-0.72);
          // Blade
          ctx.fillStyle = '#cbd5e1';
          ctx.strokeStyle = '#1b1613';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(-11, 10);
          ctx.lineTo(-13, -44);
          ctx.quadraticCurveTo(0, -64, 13, -36);
          ctx.lineTo(11, 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Guard & Hilt
          ctx.fillStyle = '#925e36';
          ctx.beginPath();
          ctx.roundRect(-18, 8, 36, 9, 4);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.roundRect(-8, 17, 16, 36, 6);
          ctx.fill();
          ctx.stroke();
        } else if (type === 'axe') {
          
          ctx.strokeStyle = '#1b1613';
          ctx.lineWidth = 6;
          // Wooden Shaft
          ctx.fillStyle = '#7c4d28';
          ctx.beginPath();
          ctx.roundRect(-8, -112, 16, 224, 8);
          ctx.fill();
          ctx.stroke();
          // Axe Blade
          ctx.fillStyle = '#b8c4d0';
          ctx.beginPath();
          ctx.moveTo(4, -95);
          ctx.quadraticCurveTo(56, -118, 56, -58);
          ctx.quadraticCurveTo(54, -14, 4, -36);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Blade edge gleam
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.quadraticCurveTo(50, -88, 49, -58);
          ctx.stroke();
        } else if (type === 'plasma') {
          
          ctx.strokeStyle = '#1b1613';
          ctx.lineWidth = 6.5;

          // Gold side grip wing
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.moveTo(18, 28);
          ctx.lineTo(54, 58);
          ctx.lineTo(38, 78);
          ctx.lineTo(10, 56);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // White/Silver Armored Chassis
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.roundRect(-34, -108, 68, 196, 18);
          ctx.fill();
          ctx.stroke();

          // Glowing Purple Plasma Core Cylinder
          const pGrad = ctx.createLinearGradient(-20, 0, 20, 0);
          pGrad.addColorStop(0, '#7e22ce');
          pGrad.addColorStop(0.5, '#f0abfc');
          pGrad.addColorStop(1, '#6b21a8');
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.roundRect(-20, -86, 40, 96, 10);
          ctx.fill();
          ctx.stroke();

          // Barrel vents & muzzle
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.roundRect(-24, 24, 48, 44, 10);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(0, 46, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (type === 'shield') {
          // 2x1 Tribal Spiked War Shield
          ctx.strokeStyle = '#1b1613';
          ctx.lineWidth = 6;
          ctx.fillStyle = '#9a5b2c';
          ctx.beginPath();
          ctx.roundRect(-108, -48, 216, 96, 36);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.roundRect(-94, -36, 188, 72, 26);
          ctx.stroke();

          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#1b1613';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (type === 'totem') {
          // 1x1 Haste Lightning Idol
          ctx.strokeStyle = '#1b1613';
          ctx.lineWidth = 6;
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(8, -54);
          ctx.lineTo(-34, 6);
          ctx.lineTo(-4, 6);
          ctx.lineTo(-14, 56);
          ctx.lineTo(34, -8);
          ctx.lineTo(4, -8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        // Small Tier Star Badge in top-left corner
        ctx.fillStyle = 'rgba(24, 18, 15, 0.72)';
        ctx.beginPath();
        ctx.roundRect(14, 14, 58, 28, 9);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`Lv.${tier}`, 43, 29);

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        cardTexCache.set(key, tex);
        return tex;
      }

      // Build or Rebuild 3D Card Mesh for an Item
      const itemMeshGroup = new THREE.Group();
      bagScene.add(itemMeshGroup);

      const synergyLineGroup = new THREE.Group();
      bagScene.add(synergyLineGroup);

      function ensureItemMesh(item) {
        if (item.mesh) {
          itemMeshGroup.remove(item.mesh);
          item.mesh = null;
        }
        const dims = getItemDims(item);
        const cardW = dims.w * CELL_SIZE - 0.11;
        const cardH = dims.h * CELL_SIZE - 0.11;

        const root = new THREE.Group();

        // 3D Extruded Card Base
        const tc = TIER_COLORS[item.tier] || TIER_COLORS[1];
        const baseMesh = createRoundedBoxMesh(
          cardW,
          cardH,
          0.16,
          0.16,
          new THREE.MeshLambertMaterial({ color: tc.hex })
        );
        baseMesh.position.z = 0;
        root.add(baseMesh);

        // Front Crisp Comic Artwork Face
        const faceMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(cardW, cardH),
          new THREE.MeshBasicMaterial({ map: getCardTexture(item.type, item.tier, item.rotated), transparent: true })
        );
        faceMesh.position.z = 0.195;
        root.add(faceMesh);

        
        const cdMat = new THREE.MeshBasicMaterial({
          color: 0x072636,
          transparent: true,
          opacity: 0.56,
          depthWrite: false
        });
        const cdMesh = new THREE.Mesh(new THREE.PlaneGeometry(cardW - 0.06, cardH - 0.06), cdMat);
        cdMesh.position.z = 0.21;
        cdMesh.visible = false;
        root.add(cdMesh);

        root.userData = { itemUid: item.uid, cardW, cardH };
        item.mesh = root;
        item.cdMesh = cdMesh;
        itemMeshGroup.add(root);
        positionItemMesh(item);
      }

      function positionItemMesh(item) {
        if (!item.mesh) return;
        const dims = getItemDims(item);
        if (item.gx >= 0 && item.gy >= 0) {
          const pos = gridToWorld(item.gx, item.gy, dims.w, dims.h);
          item.mesh.position.set(pos.x, pos.y, 0.12);
          item.mesh.scale.set(1, 1, 1);
        } else {
          // Find tray index
          const tIdx = state.trayItems.indexOf(item);
          if (tIdx !== -1) {
            const fitScale = dims.h >= 3 ? 0.84 : dims.h === 2 ? 0.9 : 0.96;
            item.mesh.position.set(TRAY_SLOTS_X[tIdx], shopTrayGroup.position.y + 0.02, 0.14);
            item.mesh.scale.set(fitScale, fitScale, 1);
          }
        }
      }

      function syncAllItemMeshes() {
        // Clear orphaned meshes
        const activeSet = new Set([
          ...state.bagItems,
          ...state.trayItems.filter(Boolean)
        ]);
        for (let i = itemMeshGroup.children.length - 1; i >= 0; i--) {
          const child = itemMeshGroup.children[i];
          const found = Array.from(activeSet).some((it) => it.mesh === child);
          if (!found) itemMeshGroup.remove(child);
        }
        activeSet.forEach((it) => {
          if (!it.mesh) ensureItemMesh(it);
          else positionItemMesh(it);
        });
        rebuildSynergyBridges();
        updateAllHUD();
      }

      // =========================================================================
      // 5. ADJACENCY SYNERGY ENGINE (Warriors <-> Touching Weapons/Totems)
      // =========================================================================
      function getItemCells(item, gx = item.gx, gy = item.gy) {
        const dims = getItemDims(item);
        const cells = [];
        for (let dx = 0; dx < dims.w; dx++) {
          for (let dy = 0; dy < dims.h; dy++) {
            cells.push({ x: gx + dx, y: gy + dy });
          }
        }
        return cells;
      }

      function areItemsAdjacent(itemA, itemB) {
        if (itemA === itemB || itemA.gx < 0 || itemB.gx < 0) return false;
        const cellsA = getItemCells(itemA);
        const cellsB = getItemCells(itemB);
        for (const a of cellsA) {
          for (const b of cellsB) {
            if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) return true;
          }
        }
        return false;
      }

      function computeWarriorLoadout(warriorItem) {
        const linked = state.bagItems.filter((other) => other !== warriorItem && !ITEM_DEFS[other.type].isUnit && areItemsAdjacent(warriorItem, other));
        let hasteBonus = 0;
        let hpBonus = 0;
        let armorBonus = 0;
        const weapons = [];

        linked.forEach((gear) => {
          const def = ITEM_DEFS[gear.type];
          const mult = Math.pow(1.45, gear.tier - 1);
          if (gear.type === 'totem') {
            hasteBonus += def.haste * mult;
          } else if (gear.type === 'shield') {
            hpBonus += Math.round(def.hpBonus * mult);
            armorBonus = Math.min(0.6, armorBonus + def.armor + (gear.tier - 1) * 0.05);
          } else {
            weapons.push({
              type: gear.type,
              tier: gear.tier,
              dmg: Math.round(def.dmg * mult),
              range: def.range,
              atkInterval: Math.max(0.35, def.atkInterval / (1 + (gear.tier - 1) * 0.12)),
              cleave: !!def.cleave,
              pierce: !!def.pierce
            });
          }
        });

        if(weapons.length>=2)for(const w of weapons)w.dmg=Math.round(w.dmg*(1+state.perks[0]*.25));
        return { linked, weapons, hasteBonus, hpBonus, armorBonus };
      }

      function computeItemHaste(item) {
        let haste = 0;
        state.bagItems.forEach((other) => {
          if (other !== item && other.type === 'totem' && areItemsAdjacent(item, other)) {
            haste += ITEM_DEFS.totem.haste * Math.pow(1.35, other.tier - 1);
          }
        });
        return haste;
      }

      // Draw glowing cyan/gold connection pips between adjacent Weapons & Warriors
      function rebuildSynergyBridges() {
        while (synergyLineGroup.children.length > 0) {
          synergyLineGroup.remove(synergyLineGroup.children[0]);
        }
        const warriors = state.bagItems.filter((it) => ITEM_DEFS[it.type].isUnit);
        warriors.forEach((w) => {
          const { linked } = computeWarriorLoadout(w);
          const wDims = getItemDims(w);
          const p1 = gridToWorld(w.gx, w.gy, wDims.w, wDims.h);
          linked.forEach((gear) => {
            const gDims = getItemDims(gear);
            const p2 = gridToWorld(gear.gx, gear.gy, gDims.w, gDims.h);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy);
            const bar = new THREE.Mesh(
              new THREE.PlaneGeometry(len, 0.09),
              new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.75 })
            );
            bar.position.set((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, 0.33);
            bar.rotation.z = Math.atan2(dy, dx);
            synergyLineGroup.add(bar);
          });
        });
      }

      // =========================================================================
      // 6. DRAG-AND-DROP, MERGING, ROTATION & GRID UNLOCKING
      // =========================================================================
      const drag = {
        active: false,
        item: null,
        fromBag: false,
        origGx: -1,
        origGy: -1,
        origTrayIdx: -1,
        origRot: false,
        grabOffsetX: 0,
        grabOffsetY: 0,
        moved: false,
        startClientX: 0,
        startClientY: 0
      };

      function screenToBagWorld(clientX, clientY) {
        const rect = stageEl.getBoundingClientRect();
        const splitPx = rect.height * state.splitRatio;
        const bagHeightPx = rect.height - splitPx;
        const localX = clientX - rect.left;
        const localY = clientY - rect.top - splitPx;

        const ndcX = (localX / rect.width) * 2 - 1;
        const ndcY = -((localY / bagHeightPx) * 2 - 1);

        const wx = ndcX * (bagCamera.right - bagCamera.left) * 0.5;
        const wy = ndcY * (bagCamera.top - bagCamera.bottom) * 0.5;
        return { wx, wy };
      }

      function findItemAtBagWorld(wx, wy) {
        const candidates = [...state.bagItems, ...state.trayItems.filter(Boolean)];
        for (let i = candidates.length - 1; i >= 0; i--) {
          const it = candidates[i];
          if (!it.mesh) continue;
          const sx = it.mesh.scale.x;
          const sy = it.mesh.scale.y;
          const hw = (it.mesh.userData.cardW * sx) / 2;
          const hh = (it.mesh.userData.cardH * sy) / 2;
          if (Math.abs(wx - it.mesh.position.x) <= hw && Math.abs(wy - it.mesh.position.y) <= hh) {
            return it;
          }
        }
        return null;
      }

      function clearGridHighlights() {
        for (let c = 0; c < GRID_COLS; c++) {
          for (let r = 0; r < GRID_ROWS; r++) {
            gridHighlightMeshes[c][r].material.opacity = 0;
          }
        }
      }

      function evaluateDropPlacement(item, wx, wy) {
        const dims = getItemDims(item);
        const f = worldToGridFloat(wx, wy);
        const gx = Math.round(f.gx - (dims.w - 1) / 2);
        const gy = Math.round(f.gy - (dims.h - 1) / 2);

        // Check bounds
        if (gx < 0 || gy < 0 || gx + dims.w > GRID_COLS || gy + dims.h > GRID_ROWS) {
          return { mode: 'OUT', gx, gy, cells: [] };
        }

        const cells = getItemCells(item, gx, gy);
        const allUnlocked = cells.every((cell) => state.unlocked[cell.x][cell.y]);

        // Find overlapping items in bag (excluding self)
        const overlaps = new Set();
        for (const other of state.bagItems) {
          if (other === item) continue;
          const oCells = getItemCells(other);
          for (const c1 of cells) {
            if (oCells.some((c2) => c2.x === c1.x && c2.y === c1.y)) {
              overlaps.add(other);
            }
          }
        }

        // Priority 1: Merge check! Same type & same tier (< 5)
        if (overlaps.size === 1) {
          const target = Array.from(overlaps)[0];
          if (target.type === item.type && target.tier === item.tier && target.tier < 5) {
            return { mode: 'MERGE', gx, gy, cells: getItemCells(target), target };
          }
        }

        if (!allUnlocked) {
          return { mode: 'INVALID', gx, gy, cells };
        }

        if (overlaps.size === 0) {
          return { mode: 'PLACE', gx, gy, cells };
        }

        // Priority 3: 1-item Swap if dragging from tray or bag
        if (overlaps.size === 1) {
          const target = Array.from(overlaps)[0];
          if (!drag.fromBag) {
            return { mode: 'SWAP_TRAY', gx, gy, cells, target };
          }
        }

        return { mode: 'INVALID', gx, gy, cells };
      }

      function spawnBagBurst(wx, wy, colorHex) {
        for (let i = 0; i < 14; i++) {
          const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
          const spd = 1.6 + Math.random() * 2.4;
          const p = new THREE.Mesh(
            new THREE.PlaneGeometry(0.16, 0.16),
            new THREE.MeshBasicMaterial({ color: colorHex, transparent: true })
          );
          p.position.set(wx, wy, 0.55);
          bagScene.add(p);
          state.bagParticles.push({
            mesh: p,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.45
          });
        }
      }

      let toastTimer = null;
      function showToast(msg) {
        const el = document.getElementById('toast-msg');
        el.textContent = msg;
        el.style.opacity = '1';
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 1650);
      }

      // =========================================================================
      // 7. POINTER & CAMERA CONTROLS (TOP = 3D ORBIT/PAN/ZOOM, BOTTOM = 3D BAG)
      // =========================================================================
      stageEl.addEventListener('contextmenu', (e) => e.preventDefault());

      stageEl.addEventListener('pointerdown', (e) => {
        AudioFX.unlock();
        if(state.paused||state.draft.length||TideGame.paused)return;

        // Ignore clicks on UI buttons
        if (e.target.closest('button') || e.target.closest('#game-modal')) return;

        const rect = stageEl.getBoundingClientRect();
        const splitY = rect.top + rect.height * state.splitRatio;

        if (e.clientY < splitY) {
          // TOP VIEWPORT: 3D Volcanic Arena Free Camera Drag / Pan
          if (e.button === 2 || e.shiftKey) {
            camCtrl.isPanning = true;
          } else {
            camCtrl.isOrbiting = true;
          }
          camCtrl.lastX = e.clientX;
          camCtrl.lastY = e.clientY;
          return;
        }

        // BOTTOM VIEWPORT: 3D Backpack & Shop Interaction
        if (state.phase !== 'PREP') {
          showToast('战斗进行中！可点击下方“提前整备”调整背包');
          return;
        }

        const { wx, wy } = screenToBagWorld(e.clientX, e.clientY);
        const hitItem = findItemAtBagWorld(wx, wy);

        if (hitItem) {
          if (!state.tutorialDismissed) {
            state.tutorialDismissed = true;
            document.getElementById('tutorial-hand').classList.add('hidden');
          }

          // Right-click immediately rotates item
          if (e.button === 2) {
            rotateItemInPlace(hitItem);
            return;
          }

          state.selectedItemUid = hitItem.uid;
          drag.active = true;
          drag.item = hitItem;
          drag.fromBag = hitItem.gx >= 0;
          drag.origGx = hitItem.gx;
          drag.origGy = hitItem.gy;
          drag.origTrayIdx = state.trayItems.indexOf(hitItem);
          drag.origRot = hitItem.rotated;
          drag.grabOffsetX = hitItem.mesh.position.x - wx;
          drag.grabOffsetY = hitItem.mesh.position.y - wy;
          drag.moved = false;
          drag.startClientX = e.clientX;
          drag.startClientY = e.clientY;

          hitItem.mesh.position.z = 0.65;
          hitItem.mesh.scale.set(1.06, 1.06, 1);
          if (drag.fromBag) recycleZoneMesh.visible = true;
          AudioFX.pickup();
          updateSelectionBar();
          return;
        }

        // Check if user tapped a locked brown cell in the 5x7 backpack to unlock it!
        const f = worldToGridFloat(wx, wy);
        const cgx = Math.round(f.gx);
        const cgy = Math.round(f.gy);
        if (cgx >= 0 && cgx < GRID_COLS && cgy >= 0 && cgy < GRID_ROWS && !state.unlocked[cgx][cgy]) {
          if (isCellUnlockable(cgx, cgy)) {
            if (state.freeSlotCharges > 0) {
              state.unlocked[cgx][cgy] = true;
              state.freeSlotCharges--;
              if (state.freeSlotCharges === 0) state.unlockModeHighlight = false;
              const wp = gridToWorld(cgx, cgy, 1, 1);
              spawnBagBurst(wp.x, wp.y, 0xfef08a);
              AudioFX.unlockSlot();
              showToast(`成功解锁新背包格！(剩余免费 ${state.freeSlotCharges}/5)`);
              updateAllHUD();
            } else if (state.cash >= 15) {
              state.cash -= 15;
              state.unlocked[cgx][cgy] = true;
              const wp = gridToWorld(cgx, cgy, 1, 1);
              spawnBagBurst(wp.x, wp.y, 0x4ade80);
              AudioFX.unlockSlot();
              showToast('花费 💵15 扩容了 1 个背包格！');
              updateAllHUD();
            } else {
              showToast('免费格子已用完，扩容需 💵15');
            }
          } else {
            showToast('请先解锁与米色区域相邻的棕色格子');
          }
          return;
        }

        state.selectedItemUid = null;
        updateSelectionBar();
      });

      window.addEventListener('pointermove', (e) => {
        if (camCtrl.isOrbiting || camCtrl.isPanning) {
          const dx = e.clientX - camCtrl.lastX;
          const dy = e.clientY - camCtrl.lastY;
          camCtrl.lastX = e.clientX;
          camCtrl.lastY = e.clientY;
          if (camCtrl.isOrbiting) {
            camCtrl.theta -= dx * 0.008;
            camCtrl.phi -= dy * 0.006;
          } else {
            camCtrl.target.x -= dx * 0.025;
            camCtrl.target.z -= dy * 0.025;
            camCtrl.target.x = Math.max(-8, Math.min(8, camCtrl.target.x));
            camCtrl.target.z = Math.max(-4, Math.min(4, camCtrl.target.z));
          }
          camCtrl.apply();
          return;
        }

        if (!drag.active || !drag.item) return;

        if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 5) {
          drag.moved = true;
        }

        const { wx, wy } = screenToBagWorld(e.clientX, e.clientY);
        const tx = wx + drag.grabOffsetX;
        const ty = wy + drag.grabOffsetY;
        drag.item.mesh.position.x = tx;
        drag.item.mesh.position.y = ty;
        drag.item.mesh.position.z = 0.68;

        clearGridHighlights();
        const res = evaluateDropPlacement(drag.item, tx, ty);
        if (res.cells.length > 0 && res.mode !== 'OUT') {
          const color = res.mode === 'MERGE' ? 0xfacc15 : (res.mode === 'PLACE' || res.mode === 'SWAP_TRAY') ? 0x4ade80 : 0xf43f5e;
          res.cells.forEach((cell) => {
            if (cell.x >= 0 && cell.x < GRID_COLS && cell.y >= 0 && cell.y < GRID_ROWS) {
              const hl = gridHighlightMeshes[cell.x][cell.y];
              hl.material.color.setHex(color);
              hl.material.opacity = 0.52;
            }
          });
        }
      });

      window.addEventListener('pointerup', () => {
        camCtrl.isOrbiting = false;
        camCtrl.isPanning = false;

        if (!drag.active || !drag.item) return;
        const item = drag.item;
        clearGridHighlights();
        recycleZoneMesh.visible = false;

        const tx = item.mesh.position.x;
        const ty = item.mesh.position.y;

        // Check Recycle Zone drop (if dragged from bag)
        if (drag.fromBag) {
          const rx = recycleZoneMesh.position.x;
          const ry = shopTrayGroup.position.y + recycleZoneMesh.position.y;
          if (Math.hypot(tx - rx, ty - ry) < 0.95) {
            sellItem(item);
            drag.active = false;
            drag.item = null;
            return;
          }
        }

        // Check Tray-to-Tray Merge!
        if (!drag.fromBag && ty < TRAY_Y + 1.3) {
          for (let i = 0; i < 3; i++) {
            const other = state.trayItems[i];
            if (other && other !== item && Math.abs(tx - TRAY_SLOTS_X[i]) < 0.85) {
              if (other.type === item.type && other.tier === item.tier && other.tier < 5) {
                state.trayItems[drag.origTrayIdx] = null;
                other.tier++;
                if (other.tier > state.highestTier) state.highestTier = other.tier;
                ensureItemMesh(other);
                spawnBagBurst(TRAY_SLOTS_X[i], TRAY_Y, TIER_COLORS[other.tier].hex);
                AudioFX.merge(other.tier);
                showToast(`合成进化！${ITEM_DEFS[other.type].name} 升至 ${TIER_COLORS[other.tier].name} Lv.${other.tier}`);
                drag.active = false;
                drag.item = null;
                syncAllItemMeshes();
                return;
              }
            }
          }
        }

        const res = evaluateDropPlacement(item, tx, ty);

        if (res.mode === 'MERGE') {
          // Remove dragged item and upgrade target!
          if (drag.fromBag) {
            state.bagItems = state.bagItems.filter((it) => it !== item);
          } else if (drag.origTrayIdx !== -1) {
            state.trayItems[drag.origTrayIdx] = null;
          }
          const target = res.target;
          target.tier++;
          if (target.tier > state.highestTier) state.highestTier = target.tier;
          ensureItemMesh(target);
          const tDims = getItemDims(target);
          const wp = gridToWorld(target.gx, target.gy, tDims.w, tDims.h);
          spawnBagBurst(wp.x, wp.y, TIER_COLORS[target.tier].hex);
          AudioFX.merge(target.tier);
          state.selectedItemUid = target.uid;
          const title = ITEM_DEFS[target.type].tierNames ? ITEM_DEFS[target.type].tierNames[target.tier] : ITEM_DEFS[target.type].name;
          showToast(`合成进化！${title} (${TIER_COLORS[target.tier].name} Lv.${target.tier})`);
        } else if (res.mode === 'PLACE') {
          if (!drag.fromBag && drag.origTrayIdx !== -1) {
            state.trayItems[drag.origTrayIdx] = null;
            state.bagItems.push(item);
          }
          item.gx = res.gx;
          item.gy = res.gy;
          const dims = getItemDims(item);
          const wp = gridToWorld(item.gx, item.gy, dims.w, dims.h);
          spawnBagBurst(wp.x, wp.y, 0xffffff);
          AudioFX.place();
        } else if (res.mode === 'SWAP_TRAY' && !drag.fromBag && drag.origTrayIdx !== -1) {
          const displaced = res.target;
          state.bagItems = state.bagItems.filter((it) => it !== displaced);
          displaced.gx = -1;
          displaced.gy = -1;
          state.trayItems[drag.origTrayIdx] = displaced;

          item.gx = res.gx;
          item.gy = res.gy;
          state.bagItems.push(item);
          AudioFX.place();
        } else {
          // Revert cleanly
          item.rotated = drag.origRot;
          ensureItemMesh(item);
        }

        drag.active = false;
        drag.item = null;
        syncAllItemMeshes();
      });

      // Mouse wheel zoom on 3D volcanic battlefield
      stageEl.addEventListener('wheel', (e) => {
        const rect = stageEl.getBoundingClientRect();
        if (e.clientY < rect.top + rect.height * state.splitRatio) {
          e.preventDefault();
          camCtrl.radius += e.deltaY * 0.014;
          camCtrl.apply();
        }
      }, { passive: false });

      // Keyboard 'R' to rotate active/selected item
      window.addEventListener('keydown', (e) => {
        if (e.key === 'r' || e.key === 'R') {
          if (drag.active && drag.item) {
            const def = ITEM_DEFS[drag.item.type];
            if (def.w !== def.h) {
              drag.item.rotated = !drag.item.rotated;
              const oldPos = drag.item.mesh.position.clone();
              ensureItemMesh(drag.item);
              drag.item.mesh.position.copy(oldPos);
              AudioFX.pickup();
            }
          } else if (state.selectedItemUid) {
            const found = [...state.bagItems, ...state.trayItems.filter(Boolean)].find((it) => it.uid === state.selectedItemUid);
            if (found) rotateItemInPlace(found);
          }
        }
      });

      function rotateItemInPlace(item) {
        if (state.phase !== 'PREP') return;
        const def = ITEM_DEFS[item.type];
        if (def.w === def.h) {
          showToast('1×1 装备无需旋转');
          return;
        }
        item.rotated = !item.rotated;
        if (item.gx >= 0) {
          const dims = getItemDims(item);
          // Try keeping anchor or shifting within 5x7 unlocked slots
          let placed = false;
          const offsets = [[0,0], [-1,0], [0,-1], [-2,0], [0,-2], [1,0], [0,1]];
          for (const [ox, oy] of offsets) {
            const nx = item.gx + ox;
            const ny = item.gy + oy;
            if (nx < 0 || ny < 0 || nx + dims.w > GRID_COLS || ny + dims.h > GRID_ROWS) continue;
            const cells = getItemCells(item, nx, ny);
            const okUnlock = cells.every((c) => state.unlocked[c.x][c.y]);
            const okEmpty = state.bagItems.every((other) => {
              if (other === item) return true;
              const oc = getItemCells(other);
              return !cells.some((c1) => oc.some((c2) => c1.x === c2.x && c1.y === c2.y));
            });
            if (okUnlock && okEmpty) {
              item.gx = nx;
              item.gy = ny;
              placed = true;
              break;
            }
          }
          if (!placed) {
            item.rotated = !item.rotated;
            showToast('周围解锁空间不足以旋转该装备，请先拖起或扩容格子');
            return;
          }
        }
        ensureItemMesh(item);
        syncAllItemMeshes();
        AudioFX.pickup();
      }

      function sellItem(item) {
        if (state.phase !== 'PREP') return;
        // Prevent selling the very last warrior so player can never soft-lock
        const warriorCount = [...state.bagItems, ...state.trayItems.filter(Boolean)].filter((it) => ITEM_DEFS[it.type].isUnit).length;
        if (ITEM_DEFS[item.type].isUnit && warriorCount <= 1) {
          showToast('至少需要保留 1 名战士出战！');
          syncAllItemMeshes();
          return;
        }
        const refund = ITEM_DEFS[item.type].sellBase * item.tier;
        state.bagItems = state.bagItems.filter((it) => it !== item);
        const tIdx = state.trayItems.indexOf(item);
        if (tIdx !== -1) state.trayItems[tIdx] = null;
        state.cash += refund;
        state.selectedItemUid = null;
        AudioFX.coin();
        showToast(`回收成功 +💵${refund}`);
        syncAllItemMeshes();
      }

      // =========================================================================
      // 8. BATTLE SIMULATION (COOLDOWN SPAWNERS, 3D COMBAT, WAVES)
      // =========================================================================
      function startBattleWave() {
        if (state.phase === 'BATTLE'||state.draft.length||drag.active) return;
        const warriors = state.bagItems.filter((it) => ITEM_DEFS[it.type].isUnit);
        if (warriors.length === 0) {
          showToast('背包内还没有战士！请把原始战士拖入背包格子');
          return;
        }

        saveRun();startBalance={cash:state.cash,totalKills:state.totalKills,baseHp:state.baseHp};
        state.phase = 'BATTLE';
        state.targetSplitRatio = 0.45; 
        state.selectedItemUid = null;
        state.unlockModeHighlight = false;
        camCtrl.reset();

        // Reset card cooldown bars; give units an initial boost so the first warrior walks out right away!
        state.bagItems.forEach((it) => {
          it.cdProgress = ITEM_DEFS[it.type].isUnit ? 0.78 : 0.25;
          if (it.cdMesh) it.cdMesh.visible = true;
        });

        // Build wave enemy queue
        state.enemiesToSpawn = [];
        const totalCount = 5 + state.wave * 3;
        for (let i = 0; i < totalCount; i++) {
          let kind = 'gunner';
          if (i % 4 === 2) kind = 'berserker';
          if (state.wave >= 2 && i % (state.wave%3===2 ? 4 : 5) === 3) kind = 'stack';
          state.enemiesToSpawn.push(kind);
        }
        if (state.wave % 3 === 0) {
          state.enemiesToSpawn.push('boss');
        }
        state.spawnClock = 0.4;
        state.waveEndingTimer = 0;

        updateAllHUD();
      }

      function spawnAllyFromCard(warriorCard) {
        const loadout = computeWarriorLoadout(warriorCard);
        const tierMult = Math.pow(1.55, warriorCard.tier - 1);
        const maxHp = Math.round(ITEM_DEFS.warrior.baseHp*tierMult*(1+.25*state.perks[1]) + loadout.hpBonus + (loadout.hpBonus>0?30*state.perks[1]:0));
        const equippedTypes = loadout.linked.map((g) => g.type);

        const mesh = build3DWarriorMesh(warriorCard.tier, equippedTypes);
        const laneZ = (Math.random() - 0.5) * 4.8;
        mesh.position.set(-7.5, 0, laneZ);
        battleScene.add(mesh);

        // Build attack list from linked weapons (or primitive club fallback)
        const attacks = loadout.weapons.length > 0
          ? loadout.weapons.map((w) => ({ ...w, timer: Math.random() * 0.25 }))
          : [{ type: 'club', tier: warriorCard.tier, dmg: Math.round(ITEM_DEFS.warrior.baseDmg * tierMult), range: 1.5, atkInterval: 0.95, timer: 0 }];

        state.allies.push({
          cardUid: warriorCard.uid,
          tier: warriorCard.tier,
          mesh,
          hp: maxHp,
          maxHp,
          armor: loadout.armorBonus,
          speed:(2.35 + warriorCard.tier * 0.12)*(1+state.perks[4]*.18),
          attacks,
          walkPhase: Math.random() * 6,
          swingAnim: 0
        });
        AudioFX.spawn();
      }

      function triggerWeaponCardSkill(weaponCard) {
        // Every time a Weapon/Shield card finishes its cooldown bar in the backpack during battle:
        // All deployed warriors linked to it unleash a synchronized burst (or bunker turret fires if unlinked!)
        const linkedWarriors = state.bagItems.filter((it) => ITEM_DEFS[it.type].isUnit && areItemsAdjacent(it, weaponCard));
        const activeAllies = state.allies.filter((a) => linkedWarriors.some((w) => w.uid === a.cardUid));
        const mult = Math.pow(1.45, weaponCard.tier - 1);

        if (weaponCard.type === 'shield') {
          activeAllies.forEach((a) => {
            a.hp = Math.min(a.maxHp, a.hp + Math.round(30 * mult));
            spawnBattlePopup(a.mesh.position, `+${Math.round(30 * mult)}`, '#4ade80');
          });
          return;
        }
        if (weaponCard.type === 'totem') return;

        if (activeAllies.length > 0 && state.enemies.length > 0) {
          activeAllies.slice(0, 4).forEach((ally) => {
            const target = findNearestEnemy(ally.mesh.position, 14);
            if (!target) return;
            fireWeaponAttack(ally.mesh.position, target, {
              type: weaponCard.type,
              tier: weaponCard.tier,
              dmg: Math.round((ITEM_DEFS[weaponCard.type].dmg || 20) * mult * 1.15),
              cleave: weaponCard.type === 'axe',
              pierce: weaponCard.type === 'plasma'
            }, true);
          });
        } else if (state.enemies.length > 0) {
          // Bunker support shot if weapon was placed standalone
          const bunkerOrigin = new THREE.Vector3(-7.6, 1.4, 0.5);
          const target = findNearestEnemy(bunkerOrigin, 16);
          if (target) {
            fireWeaponAttack(bunkerOrigin, target, {
              type: weaponCard.type,
              tier: weaponCard.tier,
              dmg: Math.round((ITEM_DEFS[weaponCard.type].dmg || 16) * mult * 0.6),
              cleave: false,
              pierce: weaponCard.type === 'plasma'
            }, true);
          }
        }
      }

      function spawnEnemyUnit(kind) {
        const mesh = build3DEnemyMesh(kind);
        const laneZ = (Math.random() - 0.5) * 5.0;
        mesh.position.set(10.2, 0, laneZ);
        battleScene.add(mesh);

        const waveScale = 1 + (state.wave - 1) * 0.28;
        let hp = Math.round(62 * waveScale);
        let dmg = Math.round(8 * waveScale);
        let range = 5.2;
        let speed = 1.65;
        let reward = 6;

        if (kind === 'berserker') {
          hp = Math.round(78 * waveScale);
          dmg = Math.round(12 * waveScale);
          range = 1.5;
          speed = state.wave%3===1?3.05:2.55;
          reward = 7;
        } else if (kind === 'stack') {
          hp = Math.round(135 * waveScale);
          dmg = Math.round(11 * waveScale);
          range = 5.6;
          speed = 1.4;
          reward = 12;
        } else if (kind === 'boss') {
          hp = Math.round(380 * waveScale);
          dmg = Math.round(22 * waveScale);
          range = 2.2;
          speed = 1.15;
          reward = 35;
        }

        state.enemies.push({
          kind,
          mesh,
          hp,
          maxHp: hp,
          dmg,
          range,
          speed,
          atkTimer: 0.4 + Math.random() * 0.4,
          atkInterval: kind === 'gunner' ? 1.35 : 1.05,
          reward,
          walkPhase: Math.random() * 6,
          swingAnim: 0
        });
      }

      function findNearestEnemy(pos, maxRange = 999) {
        let best = null;
        let bestDist = maxRange;
        for (const e of state.enemies) {
          const d = pos.distanceTo(e.mesh.position);
          if (d < bestDist) {
            bestDist = d;
            best = e;
          }
        }
        return best;
      }

      function fireWeaponAttack(originVec, targetEnemy, wep, fromAlly = true) {
        if (wep.type === 'axe' || wep.type === 'club') {
          // Clean compact melee cleave wave
          AudioFX.axe();
          const hitRadius = wep.cleave ? 2.3 : 1.5;
          state.enemies.forEach((e) => {
            if (e.mesh.position.distanceTo(targetEnemy.mesh.position) <= hitRadius) {
              damageEnemy(e, wep.dmg, wep.cleave ? 0.35 : 0.1);
            }
          });
          // Subtle compact crescent slash visual (uncluttered!)
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.45, 0.85, 12, 1, -0.9, 1.8),
            new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(originVec.x + 0.8, 0.85, originVec.z);
          battleScene.add(ring);
          state.particles3D.push({ mesh: ring, vy: 0.4, life: 0.22, scaleGrow: 1.8 });
          return;
        }

        // Compact crisp projectile (never screen-filling!)
        let projMesh;
        if (wep.type === 'plasma') {
          AudioFX.plasma();
          projMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.62, 0.14, 0.14),
            new THREE.MeshBasicMaterial({ color: 0xe879f9 })
          );
        } else if (wep.type === 'dagger') {
          AudioFX.dagger();
          projMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.34, 0.08, 0.14),
            new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
          );
        } else {
          
          projMesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.13, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
          );
        }

        projMesh.position.set(originVec.x, 0.95, originVec.z);
        const dest = targetEnemy.mesh ? targetEnemy.mesh.position.clone() : targetEnemy.clone();
        dest.y = 0.95;
        const dir = dest.sub(projMesh.position).normalize();
        projMesh.rotation.y = -Math.atan2(dir.z, dir.x);
        battleScene.add(projMesh);

        state.projectiles.push({
          mesh: projMesh,
          dir,
          speed: wep.type === 'plasma' ? 19 : 14,
          dmg: wep.dmg,
          fromAlly,
          pierce: !!wep.pierce,
          spin: wep.type === 'dagger',
          hitSet: new Set(),
          life: 1.4
        });
      }

      function damageEnemy(enemy, amount, knockback = 0) {
        if(enemy.dead)return;
        if(enemy.kind==='stack'||enemy.kind==='boss')amount=Math.round(amount*(1+.45*state.perks[3]));
        enemy.hp -= amount;
        if (knockback > 0 && enemy.kind !== 'boss') {
          enemy.mesh.position.x = Math.min(10.8, enemy.mesh.position.x + knockback);
        }
        spawnBattlePopup(enemy.mesh.position, `-${amount}`, amount >= 35 ? '#e879f9' : '#fde047');

        if (enemy.hp <= 0 && !enemy.dead) {
          enemy.dead = true;
          state.totalKills++;
          enemy.reward+=state.perks[5]*3;state.cash += enemy.reward;
          AudioFX.coin();
          spawnBattlePopup(enemy.mesh.position, `+💵${enemy.reward}`, '#84cc16');

          // Small crisp death burst
          for (let i = 0; i < 6; i++) {
            const cube = new THREE.Mesh(
              new THREE.BoxGeometry(0.16, 0.16, 0.16),
              new THREE.MeshBasicMaterial({ color: 0xef4444 })
            );
            cube.position.copy(enemy.mesh.position);
            cube.position.y = 0.8;
            battleScene.add(cube);
            state.particles3D.push({
              mesh: cube,
              vx: (Math.random() - 0.5) * 4,
              vy: 2 + Math.random() * 2.5,
              vz: (Math.random() - 0.5) * 4,
              life: 0.4
            });
          }
        }
      }

      function spawnBattlePopup(worldPos, text, color) {
        const fxLayer = document.getElementById('fx-overlay');
        if (fxLayer.childElementCount > 24) return;
        const rect = stageEl.getBoundingClientRect();
        const splitH = rect.height * state.splitRatio;

        const v = worldPos.clone();
        v.y += 1.5;
        v.project(battleCamera);
        if (v.z > 1) return;

        const sx = (v.x * 0.5 + 0.5) * rect.width;
        const sy = (-v.y * 0.5 + 0.5) * splitH;
        if (sy < 0 || sy > splitH) return;

        const div = document.createElement('div');
        div.className = 'dmg-popup text-xs sm:text-sm comic-stroke-sm';
        div.style.left = `${sx}px`;
        div.style.top = `${sy}px`;
        div.style.color = color;
        div.textContent = text;
        fxLayer.appendChild(div);
        setTimeout(() => div.remove(), 850);
      }

      function endBattleWave(victory, retreated = false) {
        // Cleanup battlefield units & projectiles
        state.allies.forEach((a) => battleScene.remove(a.mesh));
        state.enemies.forEach((e) => battleScene.remove(e.mesh));
        state.projectiles.forEach((p) => battleScene.remove(p.mesh));
        state.allies = [];
        state.enemies = [];
        state.projectiles = [];
        state.enemiesToSpawn = [];

        state.bagItems.forEach((it) => {
          it.cdProgress = 0;
          if (it.cdMesh) it.cdMesh.visible = false;
        });

        state.phase = 'PREP';
        state.targetSplitRatio = 0.24;
        camCtrl.reset();

        if (victory) {
          AudioFX.victory();
          const bonusCash = 25 + state.wave * 10;
          state.cash += bonusCash;
          state.wave++;
          state.freeSlotCharges = Math.min(5, state.freeSlotCharges + 2);
          state.newWeaponCharges = Math.min(2, state.newWeaponCharges + 1);
          state.baseHp = Math.min(state.baseMaxHp, state.baseHp + 20);
          refillEmptyTraySlots();offerPerks();
          showToast(`第 ${state.wave - 1} 波大捷！奖励 +💵${bonusCash}，免费格子+2`);
         } else if (retreated) {
          if(startBalance)Object.assign(state,startBalance);
          showToast('已撤回整备阶段，调整背包阵型后再次开战！');
        } else {
          // Base defeated -> show modal to retry current wave with bonus cash!
          state.baseHp = state.baseMaxHp;
          state.cash += 30;
          openGameModal('防线失守！', '已为你修复基地并补发 💵30 军费，合成更高阶武器并紧贴原始战士再战吧！');
        }

        saveRun();
        updateAllHUD();
      }

      // =========================================================================
      // 9. SHOP REFRESH, BONUS WEAPONS & PRESET LOADER
      // =========================================================================
      function rollRandomShopItem(forceHigh = false) {
        const pool = ['warrior', 'dagger', 'axe', 'plasma', 'shield', 'totem'];
        // Smart merge-friendly weighting: slightly favor item types already on board
        let type = pool[Math.floor(Math.random() * pool.length)];
        if (Math.random() < 0.42 && state.bagItems.length > 0) {
          const sample = state.bagItems[Math.floor(Math.random() * state.bagItems.length)];
          type = sample.type;
        }
        let tier = 1;
        const r = Math.random();
        if (forceHigh) {
          tier = state.wave >= 3 && r < 0.35 ? 3 : 2;
        } else if (state.wave >= 4 && r < 0.18) {
          tier = 3;
        } else if (r < 0.28 + state.wave * 0.04) {
          tier = 2;
        }
        return createItemObj(type, tier, -1, -1, false);
      }

      function refillEmptyTraySlots() {
        for (let i = 0; i < 3; i++) {
          if (!state.trayItems[i]) {
            state.trayItems[i] = rollRandomShopItem(false);
          }
        }
        syncAllItemMeshes();
      }

      
      // Only the current run is durable. A fight never commits partial kill rewards.
      const runKey='tribal-defense.run.1', order=document.getElementById('war-council');
      const upgrades=[
        ['百战','双武器战士每件武器伤害 +25%'],
        ['铁壁','战士生命 +25%，持盾再加 30'],
        ['军鼓','图腾相邻卡充能 +35%，其余 +8%'],
        ['斩首','对首领和重装敌人伤害 +45%'],
        ['先锋','战士移速 +18%，出兵速度 +15%'],
        ['悬赏','击杀额外获得 3 钞票，立刻获得 30']
      ];
      const runFields=['wave','cash','newWeaponCharges','freeSlotCharges','unlocked','baseHp','totalKills',
        'highestTier','tutorialDismissed','speedIdx','perks','draft'];
      state.perks=upgrades.map(()=>0);state.draft=[];
      let startBalance=null;
      function saveRun(){
        if(state.phase!=='PREP'||drag.active)return;
        const shape=it=>it?[it.type,it.tier,it.gx,it.gy,it.rotated]:null;
        const data=Object.fromEntries(runFields.map(k=>[k,state[k]]));
        data.tray=state.trayItems.map(shape);data.bag=state.bagItems.map(shape);
        data.muted=AudioFX.muted;
        TideGame.setItem(runKey,JSON.stringify(data));
      }
      function loadRun(){
        try{
          const d=JSON.parse(TideGame.getItem(runKey));
          if(!d||!Array.isArray(d.bag)||d.tray?.length!==3||!Number.isInteger(d.wave))return;
          const occupy=new Set(),bag=[],tray=[];
          for(const [list,dest] of [[d.bag,bag],[d.tray,tray]])for(const entry of list){
            if(!entry&&dest===tray){tray.push(null);continue}
            const [type,t,x,y,r]=entry;
            if(!Object.hasOwn(ITEM_DEFS,type)||!Number.isInteger(t)||t<1||t>5)return;
            const item=createItemObj(type,t,x,y,!!r);
            if(dest===bag)for(const cell of getItemCells(item)){
              const idx=cell.y*GRID_COLS+cell.x;
              if(occupy.has(idx)||!d.unlocked[cell.x]?.[cell.y])return;
              occupy.add(idx);
            }
            dest.push(item);
          }
          for(const k of runFields)if(d[k]!=null)state[k]=d[k];
          state.bagItems=bag;state.trayItems=tray;
          AudioFX.muted=!!d.muted;
          document.getElementById('btn-sound').textContent=AudioFX.muted?'🔇 静音':'🔊 音效';
          document.getElementById('tutorial-hand').classList.toggle('hidden',state.tutorialDismissed);
          document.getElementById('speed-label').textContent='x'+state.speeds[state.speedIdx];
        }catch{}
      }
      function formation(){
        if(state.phase!=='PREP'||state.draft.length||drag.active)return;
        const taken=new Set(state.bagItems.flatMap(i=>getItemCells(i).map(v=>v.x+v.y*GRID_COLS)));
        let placed=0;
        for(const it of state.trayItems.filter(Boolean).sort((a,b)=>Number(ITEM_DEFS[b.type].isUnit)-Number(ITEM_DEFS[a.type].isUnit)||b.tier-a.tier)){
          let best=null;
          for(let y=0;y<GRID_ROWS;y++)for(let x=0;x<GRID_COLS;x++)for(const rotated of [false,true]){
            const option={...it,gx:x,gy:y,rotated};
            if(getItemCells(option).some(c=>!state.unlocked[c.x]?.[c.y]||taken.has(c.x+c.y*GRID_COLS)))continue;
            const links=state.bagItems.filter(other=>Boolean(ITEM_DEFS[other.type].isUnit)!==Boolean(ITEM_DEFS[it.type].isUnit)&&areItemsAdjacent(option,other)).length;
            if(!ITEM_DEFS[it.type].isUnit&&!links)continue;
            const score=links*20-Math.abs(x-2)-Math.abs(y-3);
            if(!best||score>best.score)best={x,y,rotated,score};
          }
          if(!best)continue;
          state.trayItems[state.trayItems.indexOf(it)]=null;
          if(it.mesh){itemMeshGroup.remove(it.mesh);it.mesh=null;it.cdMesh=null}
          Object.assign(it,{gx:best.x,gy:best.y,rotated:best.rotated});
          for(const c of getItemCells(it))taken.add(c.x+c.y*GRID_COLS);
          state.bagItems.push(it);placed++;
        }
        if(placed){
          state.tutorialDismissed=true;document.getElementById('tutorial-hand').classList.add('hidden');
          syncAllItemMeshes();saveRun();
        }
        showToast(placed?'已布置 '+placed+' 件 · 原有位置保留':'没有合适的空位，试试解锁邻格或合并');
      }
      function showDraft(){
        order.hidden=!state.draft.length;
        if(order.hidden)return;
        const list=document.getElementById('war-options');
        list.replaceChildren(...state.draft.map(i=>{
          const btn=document.createElement('button');
          const [name,desc]=upgrades[i];
          btn.innerHTML='<b>'+name+'　'+(state.perks[i]+1)+' 阶</b><span>'+desc+'</span>';
          btn.onclick=()=>{
            if(!state.draft.includes(i))return;
            state.perks[i]++;state.draft=[];if(i===5)state.cash+=30;
            order.hidden=true;updateAllHUD();saveRun();showToast('已选择 · '+name);
          };
          return btn;
        }));
      }
      function offerPerks(){
        const ids=upgrades.map((_,i)=>i);
        while(state.draft.length<3)state.draft.push(ids.splice(Math.floor(Math.random()*ids.length),1)[0]);
        showDraft();
      }
      function tactics(){
        const build=state.perks.flatMap((n,i)=>n?[upgrades[i][0]+n]:[]).join(' · ');
        const phase=state.phase==='PREP';
        document.getElementById('fit-gear').hidden=!phase||!!state.selectedItemUid;
        const title=state.wave%3===0?'首领来袭':state.wave%3===1?'快袭 · 近卫提速':'重甲 · 重装增援';
        document.getElementById('preview-wave').textContent=title;
        document.getElementById('war-plan').textContent=build||'本局尚未选择战术';
        document.getElementById('war-plan').hidden=!phase;
      }
      document.getElementById('fit-gear').onclick=formation;
      function cancelDrag(){
        camCtrl.isOrbiting=camCtrl.isPanning=false;
        if(!drag.active)return;
        const it=drag.item;
        it.rotated=drag.origRot;it.gx=drag.origGx;it.gy=drag.origGy;
        drag.active=false;drag.item=null;recycleZoneMesh.visible=false;clearGridHighlights();
        if(it.mesh){itemMeshGroup.remove(it.mesh);it.mesh=null;it.cdMesh=null}
        syncAllItemMeshes();
      }
      window.addEventListener('pointercancel',cancelDrag);
      function updateSelectionBar() {
        const bar = document.getElementById('selection-bar');
        const found = [...state.bagItems, ...state.trayItems.filter(Boolean)].find((it) => it.uid === state.selectedItemUid);
        if (!found || state.phase !== 'PREP') {
          bar.classList.add('hidden');
          return;
        }
        const def = ITEM_DEFS[found.type];
        const title = def.tierNames ? def.tierNames[found.tier] : def.name;
        document.getElementById('sel-item-name').textContent = `${title} Lv.${found.tier}`;
        document.getElementById('btn-sell-item').textContent = `回收 +💵${def.sellBase * found.tier}`;
        bar.classList.remove('hidden');
      }

      function updateAllHUD() {
        tactics();
        document.getElementById('hud-wave').textContent = `第 ${state.wave} 波`;
        document.getElementById('hud-cash').textContent = `💵 ${state.cash}`;
        document.getElementById('side-wave').textContent = `第 ${state.wave} 波`;
        document.getElementById('side-cash').textContent = `💵 ${state.cash}`;
        document.getElementById('side-hp').textContent = `${Math.max(0, state.baseHp)} / ${state.baseMaxHp}`;

        let unlockedCount = 0;
        for (let c = 0; c < GRID_COLS; c++) {
          for (let r = 0; r < GRID_ROWS; r++) if (state.unlocked[c][r]) unlockedCount++;
        }
        document.getElementById('side-slots').textContent = `${unlockedCount} / 35`;

        const phaseBadge = document.getElementById('side-phase-badge');
        if (state.phase === 'BATTLE') {
          phaseBadge.textContent = '交战出兵中';
          phaseBadge.className = 'rounded-full bg-rose-500/20 px-2.5 py-1 text-xs font-bold text-rose-300 border border-rose-400/30';
          document.getElementById('prep-controls').classList.add('hidden');
          document.getElementById('btn-free-slot').classList.add('hidden');
          document.getElementById('tutorial-hand').classList.add('hidden');
          document.getElementById('battle-controls').classList.remove('hidden');
          document.getElementById('hud-enemies-wrap').classList.remove('hidden');
          const rem = state.enemies.length + state.enemiesToSpawn.length;
          document.getElementById('hud-enemies').textContent = rem;
          document.getElementById('battle-progress-text').textContent = `剩余敌人 ${rem}`;
        } else {
          phaseBadge.textContent = '整备阶段';
          phaseBadge.className = 'rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300 border border-emerald-400/30';
          document.getElementById('prep-controls').classList.remove('hidden');
          document.getElementById('btn-free-slot').classList.remove('hidden');
          document.getElementById('battle-controls').classList.add('hidden');
          document.getElementById('hud-enemies-wrap').classList.add('hidden');
        }

        document.getElementById('free-slot-count').textContent = `(${state.freeSlotCharges}/5)`;
        document.getElementById('new-weapon-charges').textContent = `${state.newWeaponCharges}/2`;
        document.getElementById('refresh-cost').textContent = `${state.refreshCost}`;

        const hpPct = Math.max(0, Math.min(100, (state.baseHp / state.baseMaxHp) * 100));
        document.getElementById('bunker-hp-fill').style.width = `${hpPct}%`;

        // Update Right Desktop Synergy List
        const synEl = document.getElementById('synergy-list');
        const warriors = state.bagItems.filter((it) => ITEM_DEFS[it.type].isUnit);
        if (warriors.length === 0) {
          synEl.innerHTML = `<div class="rounded-xl bg-rose-950/40 border border-rose-500/30 p-2.5 text-rose-200">尚未放入原始战士！请将战士拖入米色背包格。</div>`;
        } else {
          synEl.innerHTML = warriors.map((w) => {
            const title = ITEM_DEFS.warrior.tierNames[w.tier] || '原始战士';
            const loadout = computeWarriorLoadout(w);
            const gearBadges = loadout.linked.length > 0
              ? loadout.linked.map((g) => `<span class="inline-block rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-amber-200 border border-amber-400/30">${ITEM_DEFS[g.type].name} Lv.${g.tier}</span>`).join(' ')
              : `<span class="text-stone-400">未连接武器 (默认木棒)</span>`;
            return `
              <div class="rounded-xl bg-stone-900/85 border border-stone-700/70 p-2.5 space-y-1">
                <div class="flex items-center justify-between font-black">
                  <span class="text-white">${title}</span>
                  <span class="text-[11px] text-sky-300">${TIER_COLORS[w.tier].name} Lv.${w.tier}</span>
                </div>
                <div class="flex flex-wrap gap-1 pt-0.5">${gearBadges}</div>
              </div>
            `;
          }).join('');
        }

        updateSelectionBar();
      }

      // Button event listeners
      document.getElementById('btn-battle').addEventListener('click', () => {
        AudioFX.unlock();
        startBattleWave();
      });

      document.getElementById('btn-retreat').addEventListener('click', () => {
        endBattleWave(false, true);
      });

      document.getElementById('btn-refresh').addEventListener('click', () => {
        AudioFX.unlock();
        if (state.phase !== 'PREP') return;
        if (state.cash < state.refreshCost) {
          showToast(`钞票不足！刷新需要 💵${state.refreshCost}`);
          return;
        }
        state.cash -= state.refreshCost;
        state.trayItems = [rollRandomShopItem(false), rollRandomShopItem(false), rollRandomShopItem(false)];
        AudioFX.pickup();
        syncAllItemMeshes();
      });

      document.getElementById('btn-new-weapon').addEventListener('click', () => {
        AudioFX.unlock();
        if (state.phase !== 'PREP') return;
        if (state.newWeaponCharges <= 0) {
          showToast('本波免费新武器次数已用完，过关后自动恢复！');
          return;
        }
        let slotIdx = state.trayItems.findIndex((x) => x === null);
        if(slotIdx===-1)return showToast('先将一件物品放入背包，留出空投位置');
        const wepPool = ['plasma', 'axe', 'dagger', 'shield'];
        const chosen = wepPool[Math.floor(Math.random() * wepPool.length)];
        const tier = state.wave>=6?3:2;
        state.trayItems[slotIdx] = createItemObj(chosen, tier, -1, -1, false);
        state.newWeaponCharges--;
        spawnBagBurst(TRAY_SLOTS_X[slotIdx], TRAY_Y, 0x38bdf8);
        AudioFX.merge(2);
        showToast(`空投高阶武器：${ITEM_DEFS[chosen].name} Lv.${tier}！`);
        syncAllItemMeshes();
      });

      document.getElementById('btn-free-slot').addEventListener('click', () => {
        AudioFX.unlock();
        if (state.phase !== 'PREP') return;
        if (state.freeSlotCharges <= 0) {
          showToast('免费格子已领完！直接点击相邻棕色格可花 💵15 扩容');
          return;
        }
        state.unlockModeHighlight = true;
        // Find an adjacent locked cell to unlock immediately for instant gratification, while keeping highlight active!
        const candidates = [];
        for (let c = 0; c < GRID_COLS; c++) {
          for (let r = 0; r < GRID_ROWS; r++) {
            if (isCellUnlockable(c, r)) candidates.push([c, r]);
          }
        }
        if (candidates.length > 0) {
          const [uc, ur] = candidates[Math.floor(Math.random() * candidates.length)];
          state.unlocked[uc][ur] = true;
          state.freeSlotCharges--;
          const wp = gridToWorld(uc, ur, 1, 1);
          spawnBagBurst(wp.x, wp.y, 0xfef08a);
          AudioFX.unlockSlot();
          showToast(`已免费解锁 1 格！也可直接点击任意相邻棕色格子 (${state.freeSlotCharges}/5)`);
          updateAllHUD();
        } else {
          showToast('背包 35 格已全部满级解锁！');
        }
      });

      document.getElementById('btn-speed').addEventListener('click', () => {
        AudioFX.unlock();
        state.speedIdx = (state.speedIdx + 1) % state.speeds.length;
        const mult = state.speeds[state.speedIdx];
        document.getElementById('speed-label').textContent = `x${mult}`;
        AudioFX.pickup();
      });

      document.getElementById('btn-rotate-item').addEventListener('click', () => {
        const found = [...state.bagItems, ...state.trayItems.filter(Boolean)].find((it) => it.uid === state.selectedItemUid);
        if (found) rotateItemInPlace(found);
      });

      document.getElementById('btn-sell-item').addEventListener('click', () => {
        const found = [...state.bagItems, ...state.trayItems.filter(Boolean)].find((it) => it.uid === state.selectedItemUid);
        if (found) sellItem(found);
      });

      document.getElementById('btn-sound').addEventListener('click', () => {
        AudioFX.unlock();
        AudioFX.muted = !AudioFX.muted;
        document.getElementById('btn-sound').textContent = AudioFX.muted ? '🔇 静音' : '🔊 音效';
      });

      document.getElementById('btn-cam-reset').addEventListener('click', () => camCtrl.reset());
      document.getElementById('btn-side-reset-cam').addEventListener('click', () => camCtrl.reset());

      document.getElementById('btn-toggle-widescreen').addEventListener('click', () => {
        document.getElementById('app-shell').classList.toggle('widescreen-mode');
        onResize();
      });

      function openGameModal(title, desc) {
        state.paused = true;document.getElementById('btn-modal-preset').hidden=state.phase==='BATTLE';
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-desc').textContent = desc;
        document.getElementById('modal-stat-wave').textContent = `第 ${state.wave} 波`;
        document.getElementById('modal-stat-kills').textContent = `${state.totalKills}`;
        document.getElementById('modal-stat-tier').textContent = `${TIER_COLORS[state.highestTier].name} Lv.${state.highestTier}`;
        document.getElementById('game-modal').classList.remove('hidden');
      }

      function closeGameModal() {
        const btn=document.getElementById('btn-modal-restart');delete btn.dataset.confirm;btn.textContent='重新开局';
        state.paused = false;
        document.getElementById('game-modal').classList.add('hidden');
      }

      document.getElementById('btn-pause').addEventListener('click', () => {
        openGameModal('游戏暂停', '拖拽武器紧贴原始人即可为其装备3D武器，相同等级装备重叠即可合成进阶！');
      });

      document.getElementById('btn-modal-resume').addEventListener('click', closeGameModal);
      document.getElementById('btn-modal-preset').addEventListener('click',()=>{closeGameModal();formation()});
      document.getElementById('btn-modal-restart').addEventListener('click', () => {
        const btn=document.getElementById('btn-modal-restart');
        if(!btn.dataset.confirm){btn.dataset.confirm='y';btn.textContent='确认重开并清空本局';return}
        if (state.phase === 'BATTLE') endBattleWave(false, true);
        state.wave = 1;state.perks=upgrades.map(()=>0);state.draft=[];state.highestTier=2;state.nextUid=1;
        state.unlockModeHighlight=false;showDraft();
        state.cash = 60;
        state.baseHp = 100;
        state.freeSlotCharges = 5;
        state.newWeaponCharges = 2;
        state.totalKills = 0;
        state.tutorialDismissed = false;
        document.getElementById('tutorial-hand').classList.remove('hidden');
        initInitialBoard();
        syncAllItemMeshes();saveRun();
        closeGameModal();
      });

      // =========================================================================
      // 11. RESPONSIVE VIEWPORT SIZING & MAIN 60FPS ANIMATION LOOP
      // =========================================================================
      function updateViewportLayout() {
        const w = stageEl.clientWidth;
        const h = stageEl.clientHeight;
        if (w === 0 || h === 0) return;

        // Top battlefield camera aspect
        const topH = Math.round(h * state.splitRatio);
        battleCamera.aspect = w / topH;
        battleCamera.updateProjectionMatrix();

        // Bottom orthographic camera framing 5x7 backpack + tray cleanly at every aspect ratio
        const botH = Math.max(120, h - topH);
        const aspect = w / botH;
        const viewHeight = state.phase==='PREP' ? (w>h*1.2&&h<=610?13.6:15.2) : 10.3;
        let viewWidth = viewHeight * aspect;
        if (viewWidth < 7.2) {
          viewWidth = 7.2;
        }
        const effHeight = viewWidth / aspect;
        bagCamera.left = -viewWidth / 2;
        bagCamera.right = viewWidth / 2;
        bagCamera.top = effHeight / 2;
        bagCamera.bottom = -effHeight / 2;
        bagCamera.updateProjectionMatrix();

        // Reposition jagged comic divider & speed button
        const pct = (state.splitRatio * 100).toFixed(2);
        document.getElementById('split-divider').style.top = `${pct}%`;
        document.getElementById('btn-speed').style.top = `calc(${pct}% + 10px)`;
        document.getElementById('selection-bar').style.top = `calc(${pct}% + 12px)`;

        // Project 3D bunker roof position to screen for the floating Blue HP bar!
        const hpPos = new THREE.Vector3(-7.7, 3.32, 1.35);
        hpPos.project(battleCamera);
        const hpEl = document.getElementById('bunker-hp-wrap');
        if (hpPos.z < 1) {
          const sx = Math.max(8, Math.min(w - 90, (hpPos.x * 0.5 + 0.5) * w - 39));
          const sy = Math.max(46, Math.min(topH - 22, (-hpPos.y * 0.5 + 0.5) * topH));
          hpEl.style.left = `${sx}px`;
          hpEl.style.top = `${sy}px`;
        }
      }

      function onResize() {
        const w = stageEl.clientWidth;
        const h = stageEl.clientHeight;
        if (w > 0 && h > 0) {
          renderer.setSize(w, h, false);
          updateViewportLayout();
        }
      }
      window.addEventListener('resize', onResize);

      let lastTime = performance.now();

      function updateSimulation(dt, rawDt, elapsedSec) {
        // Smooth split-ratio transition between Prep (0.24) and Battle (0.45)
        if (Math.abs(state.splitRatio - state.targetSplitRatio) > 0.001) {
          state.splitRatio += (state.targetSplitRatio - state.splitRatio) * Math.min(1, rawDt * 8);
          updateViewportLayout();
        } else {
          // Keep bunker HP bar synced when orbiting camera
          updateViewportLayout();
        }

        // Shift backpack vertical center smoothly between Prep (room for tray) & Battle (centered!)
        const targetBagY = state.phase === 'PREP' ? 2.22 : -0.1;
        gridCenterY += (targetBagY - gridCenterY) * Math.min(1, rawDt * 9);
        backpackRoot.position.y = gridCenterY;

        const targetTrayY = state.phase === 'PREP' ? TRAY_Y : -9.5;
        shopTrayGroup.position.y += (targetTrayY - shopTrayGroup.position.y) * Math.min(1, rawDt * 9);

        // Keep non-dragged item meshes anchored to backpack / tray
        state.bagItems.forEach((it) => {
          if (drag.active && drag.item === it) return;
          const dims = getItemDims(it);
          const pos = gridToWorld(it.gx, it.gy, dims.w, dims.h);
          if (it.mesh) {
            it.mesh.position.x = pos.x;
            it.mesh.position.y = pos.y;
            const s = 1 + it.pulse * 0.14;
            it.mesh.scale.set(s, s, 1);
          }
          if (it.pulse > 0) it.pulse = Math.max(0, it.pulse - rawDt * 3.5);
        });
        state.trayItems.forEach((it, idx) => {
          if (!it || (drag.active && drag.item === it)) return;
          if (it.mesh) {
            it.mesh.position.x = TRAY_SLOTS_X[idx];
            it.mesh.position.y = shopTrayGroup.position.y + 0.02;
          }
        });
        rebuildSynergyBridges();
        refreshGridTileColors(elapsedSec);

        // Animate volcanic lava flow texture
        if (lavaScrollTex) {
          lavaScrollTex.offset.y -= rawDt * 0.22;
        }

        // Speed buff countdown display (14:38 homage)
        for (let i = state.bagParticles.length - 1; i >= 0; i--) {
          const p = state.bagParticles[i];
          p.life -= rawDt;
          p.mesh.position.x += p.vx * rawDt;
          p.mesh.position.y += p.vy * rawDt;
          p.mesh.material.opacity = Math.max(0, p.life / 0.45);
          if (p.life <= 0) {
            bagScene.remove(p.mesh);
            state.bagParticles.splice(i, 1);
          }
        }

        // Update 3D battlefield VFX particles
        for (let i = state.particles3D.length - 1; i >= 0; i--) {
          const p = state.particles3D[i];
          p.life -= dt;
          if (p.vx) p.mesh.position.x += p.vx * dt;
          if (p.vy) p.mesh.position.y += p.vy * dt;
          if (p.vz) p.mesh.position.z += p.vz * dt;
          if (p.scaleGrow) {
            p.mesh.scale.addScalar(p.scaleGrow * dt);
            p.mesh.material.opacity = Math.max(0, p.life * 3.5);
          }
          if (p.life <= 0) {
            battleScene.remove(p.mesh);
            state.particles3D.splice(i, 1);
          }
        }

        if (state.phase !== 'BATTLE') return;

        
        state.bagItems.forEach((it) => {
          const def = ITEM_DEFS[it.type];
          const haste = computeItemHaste(it);
          const rate=(1+haste+(haste>0?.35:.08)*state.perks[2]+(def.isUnit?.15*state.perks[4]:0))/def.cooldown;
          it.cdProgress += dt * rate;

          if (it.cdProgress >= 1) {
            it.cdProgress -= 1;
            it.pulse = 1;
            if (def.isUnit) {
              if (state.allies.length < 24) spawnAllyFromCard(it);
            } else {
              triggerWeaponCardSkill(it);
            }
          }

          // Update dark upper mask on the 3D card mesh:
          // remaining fraction = (1 - cdProgress) sits at the TOP of the card while bright card rises from bottom!
          if (it.cdMesh && it.mesh) {
            const rem = Math.max(0.001, 1 - it.cdProgress);
            const fullH = it.mesh.userData.cardH - 0.06;
            it.cdMesh.visible = true;
            it.cdMesh.scale.y = rem;
            it.cdMesh.position.y = (fullH * (1 - rem)) / 2;
          }
        });

        // 2. Spawn Wave Enemies from Right Side
        if (state.enemiesToSpawn.length > 0) {
          state.spawnClock -= dt;
          if (state.spawnClock <= 0) {
            const nextKind = state.enemiesToSpawn.shift();
            spawnEnemyUnit(nextKind);
            state.spawnClock = Math.max(0.55, 1.45 - state.wave * 0.07);
            updateAllHUD();
          }
        }

        // 3. Update Friendly 3D Warriors
        for (let i = state.allies.length - 1; i >= 0; i--) {
          const a = state.allies[i];
          if (a.hp <= 0) {
            battleScene.remove(a.mesh);
            state.allies.splice(i, 1);
            continue;
          }

          const nearest = findNearestEnemy(a.mesh.position, 99);
          // Shortest range weapon dictates how close warrior marches, while long-range weapons fire along the way!
          const stopRange = Math.min(...a.attacks.map((w) => w.range));
          let moving = false;

          if (nearest) {
            const dist = a.mesh.position.distanceTo(nearest.mesh.position);
            if (dist > stopRange) {
              const dir = nearest.mesh.position.clone().sub(a.mesh.position).normalize();
              a.mesh.position.x += dir.x * a.speed * dt;
              a.mesh.position.z += dir.z * a.speed * 0.7 * dt;
              moving = true;
            }
          } else if (a.mesh.position.x < 5.5) {
            a.mesh.position.x += a.speed * 0.7 * dt;
            moving = true;
          }

          // Limb walk animation
          const limbs = a.mesh.userData;
          if (moving) {
            a.walkPhase += dt * 11;
            const sw = Math.sin(a.walkPhase) * 0.48;
            limbs.leftLeg.rotation.z = sw;
            limbs.rightLeg.rotation.z = -sw;
            limbs.leftArm.rotation.z = -sw * 0.6;
          } else {
            limbs.leftLeg.rotation.z *= 0.85;
            limbs.rightLeg.rotation.z *= 0.85;
          }

          // Fire all equipped weapons independently!
          a.attacks.forEach((wep) => {
            wep.timer -= dt;
            if (wep.timer <= 0) {
              const tgt = findNearestEnemy(a.mesh.position, wep.range + 0.35);
              if (tgt) {
                wep.timer = wep.atkInterval;
                a.swingAnim = 1;
                fireWeaponAttack(a.mesh.position, tgt, wep, true);
              }
            }
          });

          if (a.swingAnim > 0) {
            a.swingAnim = Math.max(0, a.swingAnim - dt * 5);
            limbs.rightArm.rotation.z = -Math.sin(a.swingAnim * Math.PI) * 1.1;
          } else {
            limbs.rightArm.rotation.z = 0;
          }
        }

        // 4. Update Enemy Raiders
        const bunkerTargetPos = new THREE.Vector3(-7.7, 0, 0.55);
        for (let i = state.enemies.length - 1; i >= 0; i--) {
          const e = state.enemies[i];
          if (e.dead) {
            battleScene.remove(e.mesh);
            state.enemies.splice(i, 1);
            updateAllHUD();
            continue;
          }

          // Find nearest ally or march toward left white bunker
          let bestAlly = null;
          let bestDist = 999;
          for (const a of state.allies) {
            const d = e.mesh.position.distanceTo(a.mesh.position);
            if (d < bestDist) {
              bestDist = d;
              bestAlly = a;
            }
          }

          const distToBunker = Math.abs(e.mesh.position.x - bunkerTargetPos.x);
          const attackingAlly = bestAlly && bestDist <= e.range;
          const attackingBunker = !attackingAlly && distToBunker <= e.range;

          if (!attackingAlly && !attackingBunker) {
            const goal = bestAlly && bestDist < 6 ? bestAlly.mesh.position : bunkerTargetPos;
            const dir = goal.clone().sub(e.mesh.position).normalize();
            e.mesh.position.x += dir.x * e.speed * dt;
            e.mesh.position.z += dir.z * e.speed * 0.55 * dt;
            e.walkPhase += dt * 10;
            const sw = Math.sin(e.walkPhase) * 0.45;
            e.mesh.userData.leftLeg.rotation.z = sw;
            e.mesh.userData.rightLeg.rotation.z = -sw;
          } else {
            e.atkTimer -= dt;
            if (e.atkTimer <= 0) {
              e.atkTimer = e.atkInterval;
              if (attackingAlly && bestAlly) {
                if (e.range > 2.5) {
                  fireWeaponAttack(e.mesh.position, bestAlly.mesh.position, { type: 'enemy_shot', dmg: e.dmg }, false);
                } else {
                  const taken = Math.max(1, Math.round(e.dmg * (1 - bestAlly.armor)));
                  bestAlly.hp -= taken;
                  spawnBattlePopup(bestAlly.mesh.position, `-${taken}`, '#fb7185');
                }
              } else if (attackingBunker) {
                if (e.range > 2.5) {
                  fireWeaponAttack(e.mesh.position, bunkerTargetPos, { type: 'enemy_shot', dmg: e.dmg }, false);
                } else {
                  state.baseHp = Math.max(0, state.baseHp - e.dmg);
                  spawnBattlePopup(bunkerTargetPos, `-${e.dmg}`, '#ef4444');
                  updateAllHUD();
                }
              }
            }
          }
        }

        // 5. Update Projectiles
        for (let i = state.projectiles.length - 1; i >= 0; i--) {
          const p = state.projectiles[i];
          p.life -= dt;
          p.mesh.position.addScaledVector(p.dir, p.speed * dt);
          if (p.spin) p.mesh.rotation.y += dt * 18;

          let removeProj = p.life <= 0;

          if (p.fromAlly) {
            for (const e of state.enemies) {
              if (e.dead || p.hitSet.has(e)) continue;
              const dx = p.mesh.position.x - e.mesh.position.x;
              const dz = p.mesh.position.z - e.mesh.position.z;
              if (dx * dx + dz * dz < 0.55) {
                p.hitSet.add(e);
                damageEnemy(e, p.dmg, 0.12);
                if (!p.pierce) {
                  removeProj = true;
                  break;
                }
              }
            }
          } else {
            // Enemy projectile hitting allies or bunker
            for (const a of state.allies) {
              const dx = p.mesh.position.x - a.mesh.position.x;
              const dz = p.mesh.position.z - a.mesh.position.z;
              if (dx * dx + dz * dz < 0.5) {
                const taken = Math.max(1, Math.round(p.dmg * (1 - a.armor)));
                a.hp -= taken;
                spawnBattlePopup(a.mesh.position, `-${taken}`, '#fb7185');
                removeProj = true;
                break;
              }
            }
            if (!removeProj && p.mesh.position.x <= -7.5) {
              state.baseHp = Math.max(0, state.baseHp - p.dmg);
              spawnBattlePopup(bunkerTargetPos, `-${p.dmg}`, '#ef4444');
              updateAllHUD();
              removeProj = true;
            }
          }

          if (removeProj) {
            battleScene.remove(p.mesh);
            state.projectiles.splice(i, 1);
          }
        }

        // 6. Check Victory / Defeat Conditions
        if (state.baseHp <= 0) {
          endBattleWave(false, false);
          return;
        }
        if (state.enemiesToSpawn.length === 0 && state.enemies.length === 0) {
          state.waveEndingTimer += rawDt;
          if (state.waveEndingTimer > 0.55) {
            endBattleWave(true, false);
          }
        }
      }

      function renderDualViewports() {
        const w = stageEl.clientWidth;
        const h = stageEl.clientHeight;
        if (w <= 0 || h <= 0) return;

        const topH = Math.round(h * state.splitRatio);
        const botH = h - topH;

        renderer.setScissorTest(true);

        // 1. Render Top 3D Volcanic Lava Battlefield (WebGL Y=0 is bottom of canvas!)
        renderer.setViewport(0, botH, w, topH);
        renderer.setScissor(0, botH, w, topH);
        renderer.clear();
        renderer.render(battleScene, battleCamera);

        // 2. Render Bottom 3D Tactile Leather Backpack & Tabletop
        renderer.setViewport(0, 0, w, botH);
        renderer.setScissor(0, 0, w, botH);
        renderer.clearDepth();
        renderer.render(bagScene, bagCamera);

        renderer.setScissorTest(false);
      }

      let animFrameId = null;
      function animate(now) {
        animFrameId = requestAnimationFrame(animate);
        const rawDt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (!state.paused) {
          const simDt = rawDt * state.speeds[state.speedIdx];
          const n=Math.max(1,Math.ceil(simDt*60));
          for(let i=0;i<n;i++)updateSimulation(simDt/n,rawDt/n,now/1000);
        }
        renderDualViewports();
      }

      TideGame.mount(()=>{
        initInitialBoard();loadRun();showDraft();
        onResize();
        syncAllItemMeshes();
        if (animFrameId) cancelAnimationFrame(animFrameId);
        lastTime = performance.now();
        animFrameId=requestAnimationFrame(animate);
      },saveRun,paused=>{
        cancelAnimationFrame(animFrameId);cancelDrag();
        if(paused)AudioFX.ctx?.suspend().catch(()=>{});
        else{AudioFX.ctx?.resume().catch(()=>{});lastTime=performance.now();animFrameId=requestAnimationFrame(animate)}
      });
    })();
