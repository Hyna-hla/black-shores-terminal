// =========================================================================
    // 1. Web Audio Synthesized SFX
    // =========================================================================
    const SFX = {
      ctx: null,
      muted: false,
      lastStepTime: 0,

      init() {
        if (this.ctx) {
          if (this.ctx.state === 'suspended') this.ctx.resume();
          return;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      },

      playMorph() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(740, now + 0.14);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      },

      playStep(intensity = 0.5) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        if (now - this.lastStepTime < 0.09) return;
        this.lastStepTime = now;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110 + intensity * 85, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.06);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.07);
      },

      playBoost() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const notes = [440, 587.33, 880];
        notes.forEach((f, i) => {
          const t = this.ctx.currentTime + i * 0.045;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.07, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t);
          osc.stop(t + 0.16);
        });
      },

      playWin(won) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23, 311.13];
        notes.forEach((f, i) => {
          const t = this.ctx.currentTime + i * 0.09;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = won ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.09, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t);
          osc.stop(t + 0.30);
        });
      }
    };

    // =========================================================================
    // 2. Preset Limb Geometries (Normalized Local Axle Offsets in [-1.45, +1.45] units)
    // =========================================================================
    const LIMB_PRESETS = {
      // Compact curved runner blade: rolls fast & ducks cleanly under low hanging grey ceilings!
      wheel: [
        [0, 0], [0.16, -0.20], [0.28, -0.42], [0.22, -0.62],
        [0.02, -0.68], [-0.22, -0.62], [-0.30, -0.40]
      ],
      // Tall forward-hooking climbing claw: hooks onto high stairs & hauls the chassis up!
      claw: [
        [0, 0], [0.05, -0.42], [0.16, -0.86], [0.38, -1.18],
        [0.74, -1.28], [1.02, -1.06], [0.96, -0.76]
      ],
      // Long S-curved spring stilt: vaults across lava trenches & tall hurdles!
      stilt: [
        [0, 0], [-0.12, -0.45], [-0.04, -0.95], [0.28, -1.32],
        [0.75, -1.38], [1.05, -1.15]
      ]
    };

    // =========================================================================
    // 3. Multi-Terrain 3D Race Tracks (Floor Blocks, Stairs, Lava Gaps, Low Grey Ceilings)
    // =========================================================================
    const LAVA_Y = -4.2;

    const TRACKS = [
      {
        name: '赛道 1 · 矮墙与高阶梯',
        hint: '先用短圆轮钻过下垂灰墙，再画长弯钩腿爬上三层高台阶！',
        finishX: 46,
        blocks: [
          [-4, 15, 0, 'normal'],
          [15, 19, 0.82, 'normal'],
          [19, 23, 1.64, 'normal'],
          [23, 27, 2.46, 'normal'],
          [27, 36, 2.46, 'boost'],
          [37.5, 50, 2.20, 'island']
        ],
        ceilings: [
          [6.5, 11.5, 1.74, 7.5]
        ]
      },
      {
        name: '赛道 2 · 熔岩断桥连跳',
        hint: '利用跨坑高跷腿跃过三段滚烫熔岩裂谷，矮墙前记得缩腿！',
        finishX: 50,
        blocks: [
          [-4, 9.5, 0, 'normal'],
          [11.1, 20.5, 0.2, 'boost'],
          [22.2, 33.5, 0.5, 'normal'],
          [35.2, 42.5, 1.1, 'normal'],
          [44.0, 54, 1.1, 'island']
        ],
        ceilings: [
          [25.5, 30.0, 2.24, 8.0]
        ]
      },
      {
        name: '赛道 3 · 巨型天梯接极速隧道',
        hint: '先画超长弯钩爬上四级巨梯，进灰色矮隧道前立刻换成短速滑轮！',
        finishX: 52,
        blocks: [
          [-4, 8, 0, 'normal'],
          [8, 11.5, 0.85, 'normal'],
          [11.5, 15, 1.70, 'normal'],
          [15, 18.5, 2.55, 'normal'],
          [18.5, 22, 3.40, 'normal'],
          [22, 38, 3.40, 'normal'],
          [38, 44, 2.60, 'boost'],
          [45.5, 56, 2.40, 'island']
        ],
        ceilings: [
          [24.5, 34.5, 5.14, 10.5]
        ]
      },
      {
        name: '赛道 4 · 终极混合障碍赛',
        hint: '矮墙、熔岩沟、高阶梯轮番登场，考验实时画腿变形手速！',
        finishX: 56,
        blocks: [
          [-4, 11, 0, 'normal'],
          [12.6, 21, 0.3, 'normal'],
          [21, 25, 1.15, 'normal'],
          [25, 29, 2.00, 'normal'],
          [29, 41, 2.00, 'boost'],
          [42.6, 48.5, 2.40, 'normal'],
          [50.0, 60, 2.30, 'island']
        ],
        ceilings: [
          [3.5, 8.0, 1.74, 7.5],
          [32.0, 37.5, 3.74, 9.5]
        ]
      }
    ];

    // =========================================================================
    // 4. Procedural Textures (Shared Universe with Game 1: Fiery Lava, Checkered Flag, Clouds)
    // =========================================================================
    function createLavaTexture() {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(size, size);
      const tau = Math.PI * 2;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = (x / size) * tau;
          const v = (y / size) * tau;
          const n =
            Math.sin(u * 2 + Math.cos(v * 2)) * 0.36 +
            Math.cos(v * 3 - Math.sin(u * 3)) * 0.28 +
            Math.sin((u + v) * 4) * 0.18 +
            Math.cos((u * 6 - v * 5) + Math.sin(u * 2)) * 0.14;
          const t = Math.min(Math.max((n + 0.85) / 1.7, 0), 1);
          let r, g, b;
          if (t < 0.34) {
            const k = t / 0.34;
            r = 180 + k * 60; g = 20 + k * 42; b = 4;
          } else if (t < 0.7) {
            const k = (t - 0.34) / 0.36;
            r = 240 + k * 15; g = 62 + k * 155; b = 6 + k * 14;
          } else {
            const k = (t - 0.7) / 0.3;
            r = 255; g = 217 + k * 38; b = 20 + k * 190;
          }
          const idx = (y * size + x) * 4;
          img.data[idx] = r; img.data[idx + 1] = g; img.data[idx + 2] = b; img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(10, 3.5);
      return tex;
    }

    function createCheckeredTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      const cols = 8, rows = 5;
      const cw = canvas.width / cols, ch = canvas.height / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#18181b' : '#ffffff';
          ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
        }
      }
      return new THREE.CanvasTexture(canvas);
    }

    // =========================================================================
    // 5. Three.js Scene, Lighting & Responsive Follow + Orbit Camera
    // =========================================================================
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();

    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16; skyCanvas.height = 256;
    const sCtx = skyCanvas.getContext('2d');
    const sGrad = sCtx.createLinearGradient(0, 0, 0, 256);
    sGrad.addColorStop(0, '#7eb8dc');
    sGrad.addColorStop(0.6, '#a9d6ef');
    sGrad.addColorStop(1, '#d2ecfa');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 16, 256);
    scene.background = new THREE.CanvasTexture(skyCanvas);

    const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xffba85, 0.85);
    hemiLight.position.set(0, 18, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffdf7, 0.8);
    dirLight.position.set(12, 18, 14);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    scene.add(dirLight);

    // Lava Ocean spanning entire track length
    const lavaTex = createLavaTexture();
    const lavaTop = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 32),
      new THREE.MeshBasicMaterial({ map: lavaTex })
    );
    lavaTop.rotation.x = -Math.PI / 2;
    lavaTop.position.set(30, LAVA_Y, -1.5);
    scene.add(lavaTop);

    const lavaFront = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 7),
      new THREE.MeshBasicMaterial({ color: 0xd9614c, transparent: true, opacity: 0.82 })
    );
    lavaFront.position.set(30, LAVA_Y - 3.5, 10.5);
    scene.add(lavaFront);

    // Camera Follow + Free User Drag Orbit Offset
    const camState = {
      presetIndex: 0, // 0 = 3D斜视跟拍, 1 = 正侧视横版, 2 = 远景全局
      userThetaOffset: 0,
      userPhiOffset: 0,
      userRadiusScale: 1.0,
      dragging: false,
      lastX: 0,
      lastY: 0,
      smoothFocus: new THREE.Vector3(2, 1.2, -0.8)
    };

    const CAM_PRESETS = [
      { label: '🎥 视角：3D斜视', theta: 0.34, phi: 1.38, radius: 15.5, leadX: 3.2 },
      { label: '🎥 视角：横版正侧', theta: 0.02, phi: 1.50, radius: 16.0, leadX: 2.8 },
      { label: '🎥 视角：高空俯瞰', theta: 0.45, phi: 1.15, radius: 21.5, leadX: 4.0 }
    ];

    function updateCamera(playerX, playerY, dt) {
      const preset = CAM_PRESETS[camState.presetIndex];
      const compact = camera.aspect<.85;
      const targetX = playerX + (compact?Math.min(1.55,preset.leadX*.46):preset.leadX);
      const targetY = Math.max(playerY+(compact?-.38:.46),compact?-.4:.5);
      camState.smoothFocus.x += (targetX - camState.smoothFocus.x) * Math.min(1, dt * 7);
      camState.smoothFocus.y += (targetY - camState.smoothFocus.y) * Math.min(1, dt * 5);

      const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
      const portraitMult = aspect < 0.85 ? Math.min(1.7,Math.max(1.27,.63/aspect)) : 1.0;
      const r = preset.radius * camState.userRadiusScale * portraitMult;
      const theta = preset.theta + camState.userThetaOffset;
      const phi = Math.min(Math.max(preset.phi + camState.userPhiOffset, 0.35), 1.66);

      camera.position.set(
        camState.smoothFocus.x + r * Math.sin(phi) * Math.sin(theta),
        camState.smoothFocus.y + r * Math.cos(phi) + 0.6,
        camState.smoothFocus.z + r * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(camState.smoothFocus.x, camState.smoothFocus.y - 0.5, camState.smoothFocus.z);

      // Move shadow light along with the race
      dirLight.position.set(camState.smoothFocus.x + 8, 18, 14);
      dirLight.target.position.set(camState.smoothFocus.x, 0, 0);
      dirLight.target.updateMatrixWorld();
    }

    // =========================================================================
    // 6. Build Racer Visuals (White-Shirt Ragdoll Pilot + Drive Pod + 2 Alternating 3D Tubular Limbs)
    // =========================================================================
    function createRacerUnit(primaryHex, emissiveHex, zLane) {
      const group = new THREE.Group();
      group.position.z = zLane;

      const bodyGroup = new THREE.Group();
      group.add(bodyGroup);

      // Rounded Drive Pod Chassis
      const podMat = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.32, metalness: 0.1 });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.2 });

      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.76), podMat);
      pod.castShadow = true;
      bodyGroup.add(pod);

      // Left & Right Axle Hubs (matching the pink dual-wheel pulley hubs from Game 1!)
      [-0.44, 0.44].forEach((zOff) => {
        const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 10, 20), podMat);
        hubRing.position.set(0, 0, zOff);
        bodyGroup.add(hubRing);

        const axlePin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12), rimMat);
        axlePin.rotation.x = Math.PI / 2;
        axlePin.position.set(0, 0, zOff);
        bodyGroup.add(axlePin);
      });

      // Same White-Shirt / Dark-Pants / Brown-Hair Character Pilot sitting on top of the Drive Pod!
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b594, roughness: 0.55 });
      const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x593e25, roughness: 0.65 });

      const pilotGroup = new THREE.Group();
      pilotGroup.position.set(-0.04, 0.36, 0);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.48, 12), shirtMat);
      torso.position.y = 0.24;
      torso.rotation.z = -0.18; // Leaning forward eagerly into the race!
      pilotGroup.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), skinMat);
      head.position.set(0.08, 0.60, 0);
      pilotGroup.add(head);

      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hair.position.set(0.06, 0.61, 0);
      hair.rotation.z = 0.2;
      pilotGroup.add(hair);

      // Arms holding front handlebar on pod
      [-0.18, 0.18].forEach((zArm) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.38, 8), skinMat);
        arm.position.set(0.16, 0.26, zArm);
        arm.rotation.z = -1.05;
        pilotGroup.add(arm);
      });

      const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.52, 10), rimMat);
      handleBar.rotation.x = Math.PI / 2;
      handleBar.position.set(0.32, 0.16, 0);
      pilotGroup.add(handleBar);

      bodyGroup.add(pilotGroup);

      // Left & Right 3D Limb Pivots (offset by 180 degrees phase)
      const limbMat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.14,
        roughness: 0.3,
        metalness: 0.06
      });
      const leftLimbPivot = new THREE.Group();
      leftLimbPivot.position.set(0, 0, 0.46);
      const rightLimbPivot = new THREE.Group();
      rightLimbPivot.position.set(0, 0, -0.46);

      group.add(leftLimbPivot);
      group.add(rightLimbPivot);

      scene.add(group);

      return {
        group,
        bodyGroup,
        pilotGroup,
        leftLimbPivot,
        rightLimbPivot,
        limbMat,
        limbPoints: [], // Sampled 2D points [[lx, ly], ...] relative to axle
        maxReach: 0.8,
        x: 0,
        y: 1.5,
        vx: 0,
        vy: 0,
        tilt: 0,
        phase: 0,
        spinSpeed: 8.5,
        boostTimer: 0,
        finished: false
      };
    }

    const player = createRacerUnit(0xec4899, 0x9d174d, 0.9);
    const rival = createRacerUnit(0x06b6d4, 0x0e7490, -1.35);

    // Rebuild 3D extruded tube meshes on both left & right axles from 2D local stroke points
    function setRacerLimbShape(racer, pts2D) {
      while (racer.leftLimbPivot.children.length > 0) {
        const c = racer.leftLimbPivot.children[0];
        if (c.geometry) c.geometry.dispose();
        racer.leftLimbPivot.remove(c);
      }
      while (racer.rightLimbPivot.children.length > 0) {
        const c = racer.rightLimbPivot.children[0];
        if (c.geometry) c.geometry.dispose();
        racer.rightLimbPivot.remove(c);
      }

      const vecs = pts2D.map((p) => new THREE.Vector3(p[0], p[1], 0));
      const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5);
      const segs = 22;
      const sampled = [];
      let maxR = 0.35;
      for (let i = 0; i <= segs; i++) {
        const v = curve.getPointAt(i / segs);
        sampled.push([v.x, v.y]);
        const r = Math.hypot(v.x, v.y);
        if (r > maxR) maxR = r;
      }
      racer.limbPoints = sampled;
      racer.maxReach = maxR;

      const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.085, 10, false);
      const tipPt = vecs[vecs.length - 1];
      const footCapGeo = new THREE.SphereGeometry(0.105, 10, 10);

      [racer.leftLimbPivot, racer.rightLimbPivot].forEach((piv) => {
        const mesh = new THREE.Mesh(tubeGeo.clone(), racer.limbMat);
        mesh.castShadow = true;
        piv.add(mesh);

        const cap = new THREE.Mesh(footCapGeo.clone(), racer.limbMat);
        cap.position.copy(tipPt);
        piv.add(cap);
      });
    }

    // =========================================================================
    // 7. Track 3D Builder & Terrain Query Functions
    // =========================================================================
    const trackGroup = new THREE.Group();
    scene.add(trackGroup);
    const checkTex = createCheckeredTexture();
    let flagGeo = null;
    let flagBasePos = null;

    function buildTrackScene(trackIdx) {
      while (trackGroup.children.length > 0) {
        const old=trackGroup.children[0];old.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});trackGroup.remove(old);
      }
      flagGeo = null;
      const trk = TRACKS[trackIdx];

      const dirtMat = new THREE.MeshStandardMaterial({ color: 0xa47746, roughness: 0.85, flatShading: true });
      const grassMat = new THREE.MeshStandardMaterial({ color: 0x2f9138, roughness: 0.55, flatShading: true });
      const boostMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.25,
        roughness: 0.35
      });
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xa2a9b8, roughness: 0.55 });
      const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x333842, roughness: 0.6 });

      // Build Terrain Blocks spanning both player & rival lanes (z in [-2.8, +2.3])
      trk.blocks.forEach(([x0, x1, topY, kind]) => {
        const w = x1 - x0;
        const cx = (x0 + x1) / 2;

        if (kind === 'island') {
          // Signature octagonal green-topped cliff island at the finish line!
          const radius = Math.max(w * 0.42, 3.2);
          const islGroup = new THREE.Group();
          islGroup.position.set(trk.finishX + 1.2, topY, -0.2);

          const dirtH = topY - LAVA_Y + 3.5;
          const dirt = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, dirtH, 8), dirtMat);
          dirt.position.y = -0.32 - dirtH / 2;
          dirt.rotation.y = Math.PI / 8;
          islGroup.add(dirt);

          const grass = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.03, 0.34, 8), grassMat);
          grass.position.y = -0.17;
          grass.rotation.y = Math.PI / 8;
          grass.receiveShadow = true;
          islGroup.add(grass);

          // Waving Checkered Finish Flag Gate
          const poleH = 3.2;
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.065, poleH, 12),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.28 })
          );
          pole.position.set(-1.2, poleH / 2, 1.5);
          islGroup.add(pole);

          const ball = new THREE.Mesh(
            new THREE.SphereGeometry(0.15, 14, 14),
            new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.45, roughness: 0.25 })
          );
          ball.position.set(-1.2, poleH + 0.09, 1.5);
          islGroup.add(ball);

          const flagW = 1.6, flagH = 0.96;
          flagGeo = new THREE.PlaneGeometry(flagW, flagH, 14, 6);
          flagBasePos = Float32Array.from(flagGeo.attributes.position.array);
          const flag = new THREE.Mesh(
            flagGeo,
            new THREE.MeshStandardMaterial({ map: checkTex, side: THREE.DoubleSide, roughness: 0.5 })
          );
          flag.position.set(-1.2 - flagW / 2 - 0.04, poleH - flagH / 2 - 0.1, 1.5);
          islGroup.add(flag);

          // Checkered ground finish strip across both lanes
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.04, 4.8),
            new THREE.MeshStandardMaterial({ map: checkTex })
          );
          strip.position.set(-1.2, 0.02, 0);
          islGroup.add(strip);

          trackGroup.add(islGroup);
        } else {
          const depth = 4.6;
          const totalH = topY - LAVA_Y + 3.2;
          const base = new THREE.Mesh(new THREE.BoxGeometry(w, totalH - 0.26, depth), dirtMat);
          base.position.set(cx, topY - 0.26 - (totalH - 0.26) / 2, -0.22);
          base.receiveShadow = true;
          trackGroup.add(base);

          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.06, 0.28, depth + 0.14),
            kind === 'boost' ? boostMat : grassMat
          );
          cap.position.set(cx, topY - 0.13, -0.22);
          cap.receiveShadow = true;
          trackGroup.add(cap);
        }
      });

      // Build Low Hanging Grey Ceiling Walls (forcing short compact wheels to duck!)
      trk.ceilings.forEach(([x0, x1, bottomY, topY]) => {
        const w = x1 - x0;
        const h = topY - bottomY;
        const cx = (x0 + x1) / 2;
        const cy = (bottomY + topY) / 2;

        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4.8), wallMat);
        wall.position.set(cx, cy, -0.22);
        wall.castShadow = true;
        trackGroup.add(wall);

        const darkCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.16, 4.84), wallCapMat);
        darkCap.position.set(cx, bottomY + 0.06, -0.22);
        trackGroup.add(darkCap);
      });
    }

    function queryFloorAt(track, x) {
      let bestY = -999;
      let kind = 'gap';
      for (const [x0, x1, topY, k] of track.blocks) {
        if (x >= x0 && x <= x1 && topY > bestY) {
          bestY = topY;
          kind = k;
        }
      }
      return { y: bestY, kind };
    }

    // =========================================================================
    // 8. Real-Time Multi-Point Rotating Limb-Terrain Rigid-Body Physics
    // =========================================================================
    const fxParticles = [];
    function spawnBurst(x, y, z, hex, count = 12) {
      const geo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
      const mat = new THREE.MeshBasicMaterial({ color: hex });
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        const a = Math.random() * Math.PI * 2;
        const s = 1.5 + Math.random() * 3.8;
        scene.add(m);
        fxParticles.push({
          mesh: m,
          vx: Math.cos(a) * s,
          vy: Math.abs(Math.sin(a)) * s + 1.2,
          vz: (Math.random() - 0.5) * 2.4,
          life: 0.45 + Math.random() * 0.25
        });
      }
    }

    function showToast(msg, grad = 'from-pink-500 to-rose-600') {
      const layer = document.getElementById('toast-layer');
      const el = document.createElement('div');
      el.className = `toast-pop absolute left-1/2 top-20 px-4 py-1.5 rounded-full bg-gradient-to-r ${grad} text-white font-extrabold text-xs sm:text-sm shadow-lg whitespace-nowrap`;
      el.textContent = msg;
      layer.appendChild(el);
      setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 1500);
    }

    function stepRacerPhysics(racer, track, dt, isPlayer) {
      if (racer.finished) return;

      const G = 20.0;
      const CHASSIS_HALF_W = 0.45;
      const CHASSIS_HALF_H = 0.36;
      const substeps = 4;
      const h = dt / substeps;

      for (let step = 0; step < substeps; step++) {
        if (racer.boostTimer > 0) racer.boostTimer -= h;
        const boostMult = racer.boostTimer > 0 ? 1.45 : 1.0;

        // Clockwise leg rotation (negative angle in standard XY) propels racer forward (+X)!
        const omega = -(isPlayer ? 6.8 : 6.1) * boostMult;
        racer.phase += omega * h;

        racer.vy -= G * h;
        // Gentle air drag
        racer.vx *= 1 - 1.35 * h;

        let groundedPoints = 0;
        let maxPenetrationY = 0;
        let driveVxSum = 0;
        let hitBoost = false;
        let ceilingStuck = false;

        // Evaluate both Left Limb (phase) and Right Limb (phase + PI) against terrain & ceilings
        for (let legIdx = 0; legIdx < 2; legIdx++) {
          const ang = racer.phase + legIdx * Math.PI;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);

          for (let i = 2; i < racer.limbPoints.length; i += 2) {
            const lx = racer.limbPoints[i][0];
            const ly = racer.limbPoints[i][1];
            // World offset of this limb sample relative to axle
            const rx = lx * cosA - ly * sinA;
            const ry = lx * sinA + ly * cosA;
            const wx = racer.x + rx;
            const wy = racer.y + ry;

            // 1. Check Floor Contact & Step Hooking!
            const fl = queryFloorAt(track, wx);
            if (fl.y > -100 && wy < fl.y + 0.08 && wy > fl.y - 0.95) {
              const pen = fl.y + 0.08 - wy;
              if (pen > maxPenetrationY) maxPenetrationY = pen;
              groundedPoints++;
              if (fl.kind === 'boost') hitBoost = true;

              // Tangential velocity of this rotating foot point relative to axle:
              // v_foot_x = -omega * ry. Ground reaction pushes axle with -v_foot_x = +omega * ry!
              // Since foot is below axle (ry < 0) and omega < 0, omega * ry > 0 -> strong forward propulsion!
              const pushVx = Math.max(-0.5, omega * ry) * 1.15;
              driveVxSum += pushVx;
            }

            // 2. Check Low Ceiling Collision (Long legs smash into low hanging grey ceilings and jam!)
            for (const [cx0, cx1, cBot, cTop] of track.ceilings) {
              if (wx >= cx0 && wx <= cx1 && wy >= cBot - 0.06 && wy <= cTop) {
                ceilingStuck = true;
                if (wy < cBot + 0.45) {
                  racer.vy = Math.min(racer.vy, -1.5);
                  racer.y -= (wy - (cBot - 0.06)) * 0.45;
                }
                racer.vx *= 0.72;
              }
            }
          }
        }

        if (groundedPoints > 0) {
          racer.y += maxPenetrationY * 0.75;
          if (racer.vy < 0) racer.vy = 0;
          const targetDriveVx = (driveVxSum / groundedPoints) * (ceilingStuck ? 0.25 : 1.0);
          racer.vx += (targetDriveVx - racer.vx) * Math.min(1, h * 15);
          if (isPlayer && targetDriveVx > 1.8) {
            SFX.playStep(Math.min(1, targetDriveVx / 9));
          }
        }

        if (hitBoost && racer.boostTimer <= 0.05) {
          racer.boostTimer = 1.1;
          racer.vx = Math.max(racer.vx, 8.8);
          if (isPlayer) {
            SFX.playBoost();
            showToast('⚡ 黄金加速带！', 'from-amber-400 to-orange-500');
          }
        }

        // Integrate position
        const nextX = racer.x + racer.vx * h;
        racer.y += racer.vy * h;

        // 3. Chassis Box vs Vertical Stair Risers & Floor
        const frontFloor = queryFloorAt(track, nextX + CHASSIS_HALF_W);
        const centerFloor = queryFloorAt(track, nextX);
        if (centerFloor.y > -100 && racer.y - CHASSIS_HALF_H < centerFloor.y) {
          racer.y = centerFloor.y + CHASSIS_HALF_H;
          if (racer.vy < 0) racer.vy = 0;
          // Chassis belly scraping without leg lift creates heavy friction!
          racer.vx *= 1 - 7.5 * h;
        }

        // Block chassis from tunneling horizontally into a tall vertical stair wall
        if (frontFloor.y > -100 && racer.y - CHASSIS_HALF_H + 0.16 < frontFloor.y) {
          // Blocked by vertical step riser until a hook-leg lifts racer.y above frontFloor.y!
          racer.vx = Math.min(racer.vx, 0.15);
        } else {
          racer.x = Math.max(-2.5, nextX);
        }

        // 4. Chassis + Pilot Head vs Low Grey Ceiling Wall!
        const PILOT_TOP_H = 0.78;
        for (const [cx0, cx1, cBot, cTop] of track.ceilings) {
          if (racer.x + CHASSIS_HALF_W > cx0 && racer.x - CHASSIS_HALF_W < cx1) {
            if (racer.y + PILOT_TOP_H > cBot && racer.y - CHASSIS_HALF_H < cTop) {
              // If tall legs lifted the pilot's head into the grey wall face, push down or block!
              if (racer.x < cx0 + 0.25) {
                racer.x = cx0 - CHASSIS_HALF_W;
                racer.vx = 0;
              } else {
                racer.y = Math.min(racer.y, cBot - PILOT_TOP_H);
                racer.vy = Math.min(racer.vy, 0);
              }
            }
          }
        }

        // 5. Fall into Lava Pit -> Respawn right before the gap with slight time penalty!
        if (racer.y < LAVA_Y + 0.25) {
          spawnBurst(racer.x, LAVA_Y + 0.2, racer.group.position.z, 0xff9f1c, 18);
          // Find nearest preceding solid block
          let safeX = 0, safeY = 1.6;
          for (const [bx0, bx1, bTop] of track.blocks) {
            if (bx0 < racer.x - 0.3) {
              safeX = Math.max(bx0 + 0.8, Math.min(racer.x - 2.2, bx1 - 1.0));
              safeY = bTop + 1.4;
            }
          }
          racer.x = safeX;
          racer.y = safeY;
          racer.vx = 0;
          racer.vy = 0;
          if (isPlayer) {
            falls++;showToast('🌋 落入熔岩！已回到岸边，试试换更长的高跷腿跨坑', 'from-rose-500 to-orange-600');
          }
          break;
        }
      }

      // AI Rival smart adaptive morphing so it puts up a fun, fair race!
      if (!isPlayer) {
        updateRivalAI(racer, track);
      }

      // Sync 3D visual transforms
      racer.group.position.x = racer.x;
      racer.group.position.y = racer.y;
      const targetTilt = Math.min(Math.max(-racer.vx * 0.025 + racer.vy * 0.03, -0.28), 0.28);
      racer.tilt += (targetTilt - racer.tilt) * Math.min(1, dt * 10);
      racer.bodyGroup.rotation.z = racer.tilt;
      racer.leftLimbPivot.rotation.z = racer.phase;
      racer.rightLimbPivot.rotation.z = racer.phase + Math.PI;
    }

    function updateRivalAI(ai, track) {
      // Look 2.2 units ahead to pick between compact wheel (under ceiling) vs climbing claw (stairs/gaps)
      const lookX = ai.x + 2.0;
      let underCeiling = false;
      for (const [cx0, cx1] of track.ceilings) {
        if (lookX >= cx0 - 1.2 && ai.x <= cx1 + 0.6) {
          underCeiling = true;
          break;
        }
      }
      const curFl = queryFloorAt(track, ai.x);
      const aheadFl = queryFloorAt(track, lookX);
      const desiredShape = underCeiling
        ? 'wheel'
        : aheadFl.kind === 'gap'
          ? 'stilt'
          : aheadFl.y > curFl.y + 0.3
            ? 'claw'
            : 'wheel';

      if (ai.currentPreset !== desiredShape) {
        ai.currentPreset = desiredShape;
        // Scale rival limbs slightly gentler (0.90x) so thoughtful player drawing beats the AI!
        setRacerLimbShape(
          ai,
          LIMB_PRESETS[desiredShape].map(([x, y]) => [x * 0.9, y * 0.9])
        );
      }
    }

    // =========================================================================
    // 9. 2D Limb Sketchpad Canvas (Real-Time Live Drawing -> Instant 3D Morph!)
    // =========================================================================
    const padCanvas = document.getElementById('limb-pad');
    const padCtx = padCanvas.getContext('2d');
    const PAD_CX = 112;
    const PAD_CY = 46;
    const PAD_SCALE = 64; // 64 px = 1.0 meter in 3D world

    let currentPadStroke = LIMB_PRESETS.wheel.map(([x, y]) => [x, y]);
    let isDrawingPad = false;
    let rawPadPixels = [];

    function renderPadCanvas(ptsNorm) {
      padCtx.clearRect(0, 0, padCanvas.width, padCanvas.height);

      // Ghost silhouette of the Drive Pod & Axle Center
      padCtx.save();
      padCtx.fillStyle = 'rgba(236, 72, 153, 0.12)';
      padCtx.strokeStyle = 'rgba(236, 72, 153, 0.35)';
      padCtx.lineWidth = 1.5;
      padCtx.beginPath();
      padCtx.roundRect(PAD_CX - 26, PAD_CY - 20, 52, 40, 10);
      padCtx.fill();
      padCtx.stroke();

      // Drawn Pink Limb Stroke
      if (ptsNorm && ptsNorm.length >= 2) {
        padCtx.strokeStyle = '#ec4899';
        padCtx.lineWidth = 9;
        padCtx.lineCap = 'round';
        padCtx.lineJoin = 'round';
        padCtx.beginPath();
        ptsNorm.forEach(([nx, ny], idx) => {
          const px = PAD_CX + nx * PAD_SCALE;
          const py = PAD_CY - ny * PAD_SCALE;
          if (idx === 0) padCtx.moveTo(px, py);
          else padCtx.lineTo(px, py);
        });
        padCtx.stroke();
      }

      // Axle Pivot Pin in Center
      padCtx.fillStyle = '#1e293b';
      padCtx.beginPath();
      padCtx.arc(PAD_CX, PAD_CY, 7, 0, Math.PI * 2);
      padCtx.fill();
      padCtx.fillStyle = '#ffffff';
      padCtx.beginPath();
      padCtx.arc(PAD_CX, PAD_CY, 3, 0, Math.PI * 2);
      padCtx.fill();
      padCtx.restore();
    }

    // Fallback if roundRect not on older canvas contexts
    if (!CanvasRenderingContext2D.prototype.roundRect) {
      CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) {
        this.rect(x, y, w, h);
      };
    }

    function padEventToNorm(e) {
      const rect = padCanvas.getBoundingClientRect();
      const scaleX = padCanvas.width / rect.width;
      const scaleY = padCanvas.height / rect.height;
      const px = (e.clientX - rect.left) * scaleX;
      const py = (e.clientY - rect.top) * scaleY;
      const nx = Math.min(Math.max((px - PAD_CX) / PAD_SCALE, -1.45), 1.55);
      const ny = Math.min(Math.max((PAD_CY - py) / PAD_SCALE, -1.48), 0.75);
      return [nx, ny];
    }

    function applyNewPlayerLimb(ptsNorm, countMorph = true) {
      currentPadStroke = ptsNorm;
      renderPadCanvas(ptsNorm);
      setRacerLimbShape(player, ptsNorm);
      // Pop player up slightly if new taller legs extend below current floor
      const fl = queryFloorAt(TRACKS[raceState.trackIndex], player.x);
      if (fl.y > -100 && player.y < fl.y + player.maxReach * 0.7) {
        player.y = fl.y + Math.min(player.maxReach * 0.85, 1.35);
      }
      if (countMorph && raceState.running && startWait<=0) {
        raceState.morphCount++;
        SFX.playMorph();
        spawnBurst(player.x, player.y, player.group.position.z, 0xec4899, 10);
      }
    }

    padCanvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      SFX.init();
      isDrawingPad = true;
      padCanvas.setPointerCapture(e.pointerId);
      const pt = padEventToNorm(e);
      // Always anchor stroke start cleanly to axle center (0, 0) so the leg attaches solidly!
      rawPadPixels = [[0, 0], pt];
      renderPadCanvas(rawPadPixels);
    });

    padCanvas.addEventListener('pointermove', (e) => {
      if (!isDrawingPad) return;
      e.stopPropagation();
      const pt = padEventToNorm(e);
      const last = rawPadPixels[rawPadPixels.length - 1];
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) >= 0.10 && rawPadPixels.length < 28) {
        rawPadPixels.push(pt);
        renderPadCanvas(rawPadPixels);
      }
    });

    function finishPadStroke(e) {
      if (!isDrawingPad) return;
      isDrawingPad = false;
      if (rawPadPixels.length >= 2) {
        const tipDist = Math.hypot(
          rawPadPixels[rawPadPixels.length - 1][0],
          rawPadPixels[rawPadPixels.length - 1][1]
        );
        if (tipDist > 0.22) {
          applyNewPlayerLimb(rawPadPixels, true);
        } else {
          renderPadCanvas(currentPadStroke);
        }
      }
    }

    padCanvas.addEventListener('pointerup', finishPadStroke);
    padCanvas.addEventListener('pointercancel', finishPadStroke);

    // =========================================================================
    // 10. Race Loop, Track Management & UI Controls
    // =========================================================================
    const raceState = {
      trackIndex: 0,
      running: true,
      elapsed: 0,
      morphCount: 0,
      over: false
    };

    // Choice of race or solo time trial. Recorded samples run on simulation time.
    const raceKey='black-shores.draw-race.1', raceBtn=document.getElementById('race-start');
    let book={laps:{},solo:false}, trace=[], falls=0, frameDebt=0, serial=0, ahead='',startWait=0;
    const ghost=new THREE.Mesh(new THREE.BoxGeometry(.94,.74,.78),
      new THREE.MeshBasicMaterial({color:0xfffaad,transparent:true,opacity:.44,depthWrite:false}));
    ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(ghost.geometry),new THREE.LineBasicMaterial({color:0xfff5b2})));
    scene.add(ghost);
    function saveRace(){
      book.muted=SFX.muted;book.index=raceState.trackIndex;
      TideGame.setItem(raceKey,JSON.stringify(book));
    }
    function suggestion(track,x){
      if(track.ceilings.some(([l,r])=>x>l-3.6&&x<r+.65))return 'wheel';
      for(let i=1;i<track.blocks.length;i++){
        const [prevL,prevR,y]=track.blocks[i-1],[l,,h]=track.blocks[i];
        if(x<prevL)break;
        if(l>prevR+.1&&x>prevR-3.65&&x<l+.15)return 'stilt';
        if(h>y+.35&&x>l-3.2&&x<l+.45)return 'claw';
      }
      return '';
    }
    function coach(){
      const track=TRACKS[raceState.trackIndex],key=suggestion(track,player.x);
      const hint=({wheel:'低门 · 收短腿',stilt:'断桥 · 跨坑',claw:'台阶 · 抓高处'})[key]||'直道 · 加速';
      const lap=book.laps[raceState.trackIndex];
      document.getElementById('coach').textContent=hint+'　'+raceState.elapsed.toFixed(1)+' s　'+(lap?'纪录 '+lap.time.toFixed(2)+' s':'未完赛');
      if(ahead!==key){
        document.querySelectorAll('.preset-btn').forEach(b=>b.classList.toggle('suggest',key===b.dataset.preset));
        ahead=key;
      }
    }
    function tickRace(dt,trk){
      if(!raceState.running||raceState.over)return;
      if(startWait>0){
        startWait-=dt;raceBtn.textContent=String(Math.max(1,Math.ceil(startWait*2)));
        if(startWait<=0)raceBtn.hidden=true;
        return;
      }
      raceState.elapsed+=dt;
      stepRacerPhysics(player,trk,dt,true);
      if(!book.solo)stepRacerPhysics(rival,trk,dt,false);
      const lt=raceState.elapsed*8,frame=Math.floor(lt);
      if(frame>=trace.length&&frame<960)trace.push([+player.x.toFixed(2),+player.y.toFixed(2),+player.tilt.toFixed(2)]);
      const best=book.laps[raceState.trackIndex]?.trace, a=best?.[frame], b=best?.[frame+1];
      ghost.visible=!!(a&&b);
      if(ghost.visible){
        const interp=i=>a[i]+(b[i]-a[i])*(lt-frame);
        ghost.position.set(interp(0),interp(1),player.group.position.z-.08);ghost.rotation.z=interp(2);
      }
      if(player.x>=trk.finishX)finishRace(true);
      else if(!book.solo && rival.x>=trk.finishX)finishRace(false);
    }
    raceBtn.onclick=()=>{
      if(raceState.running||TideGame.paused)return;
      SFX.init();raceState.running=true;startWait=1.5;raceBtn.disabled=true;
    };
    document.getElementById('time-trial').onclick=()=>{book.solo=!book.solo;resetRace()};
    document.getElementById('save-leg').onclick=()=>{
      book.limb=currentPadStroke.map(p=>p.slice());saveRace();showToast('已收录这副腿型 · 按 4 再次装配');
    };
    document.getElementById('load-leg').onclick=()=>{
      if(!book.limb)return showToast('先画一副腿，再点收藏');
      applyNewPlayerLimb(book.limb,raceState.running&&startWait<=0);
    };
    window.addEventListener('keydown',e=>{
      if(e.repeat||TideGame.paused||raceState.over)return;
      if(['1','2','3'].includes(e.key))document.querySelectorAll('.preset-btn')[Number(e.key)-1].click();
      if(e.key==='4')document.getElementById('load-leg').click();
      if(e.code==='Space'&&!raceState.running){e.preventDefault();raceBtn.click()}
    });
    function resetRace(trackIdx = raceState.trackIndex) {
      raceState.trackIndex = (trackIdx + TRACKS.length) % TRACKS.length;
      raceState.elapsed = 0;
      raceState.morphCount = 0;
      raceState.over = false;
      raceState.running=false;frameDebt=0;serial++;startWait=0;falls=0;trace=[];ghost.visible=false;
      raceBtn.disabled=false;raceBtn.hidden=false;raceBtn.textContent='开始比赛';
      rival.group.visible=!book.solo;
      document.getElementById('rival-dot').hidden=book.solo;
      document.getElementById('time-trial').textContent=book.solo?'单人计时 ⇄':'双人竞速 ⇄';

      document.getElementById('result-modal').classList.add('hidden');
      document.getElementById('result-modal').classList.remove('flex');

      const trk = TRACKS[raceState.trackIndex];
      document.getElementById('track-title').textContent = trk.name;
      document.getElementById('track-hint').textContent = trk.hint;

      document.querySelectorAll('.trk-btn').forEach((b) => {
        const idx = Number(b.dataset.track);
        b.className =
          idx === raceState.trackIndex
            ? 'trk-btn w-7 h-7 rounded-lg text-xs font-bold bg-pink-500 text-white shadow-sm btn-tap'
            : 'trk-btn w-7 h-7 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-pink-100 btn-tap';
      });

      buildTrackScene(raceState.trackIndex);

      [player, rival].forEach((r) => {
        r.x = 0;r.group.position.x=0;r.group.position.y=1.25;r.tilt=0;r.leftLimbPivot.rotation.z=0;r.rightLimbPivot.rotation.z=Math.PI;
        r.y = 1.25;
        r.vx = 0;
        r.vy = 0;
        r.phase = 0;
        r.boostTimer = 0;
        r.finished = false;
        r.currentPreset = null;
      });

      applyNewPlayerLimb(currentPadStroke, false);
      setRacerLimbShape(rival, LIMB_PRESETS.wheel.map(([x, y]) => [x * 0.9, y * 0.9]));
      camState.smoothFocus.set(camera.aspect<.85?1.4:2.5,1.2,-.2);

      saveRace();coach();
    }

    function finishRace(playerWon) {
      if (raceState.over) return;
      raceState.over = true;
      player.finished = true;
      rival.finished = true;
      SFX.playWin(playerWon);

      const previous=book.laps[raceState.trackIndex],record=playerWon&&(!previous||previous.time>raceState.elapsed);
      const stars=playerWon?1+(falls===0)+(raceState.morphCount<=5):0;
      if(playerWon){
        const lap=record?{time:raceState.elapsed,trace}:previous;
        lap.stars=Math.max(stars,previous?.stars||0);book.laps[raceState.trackIndex]=lap;
        saveRace();
        if(!TideGame.reduced)spawnBurst(player.x,player.y,player.group.position.z,0xffd72f,32);
      }
      const matchId=serial;
      setTimeout(() => {
        if (!raceState.over||matchId!==serial) return;
        const icon = document.getElementById('modal-icon');
        const title = document.getElementById('modal-title');
        const desc = document.getElementById('modal-desc');
        if (playerWon) {
          icon.textContent = '🏆';
          icon.className = 'w-16 h-16 mx-auto mb-3 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl shadow-inner';
          title.textContent = (record?'新纪录 ':'顺利完赛 ')+'★'.repeat(stars);
          desc.textContent = '个人最佳 '+book.laps[raceState.trackIndex].time.toFixed(2)+' 秒 · 零落水和变形不超过 5 次各得一星。下次可追逐金色残影。';
        } else {
          icon.textContent = '🥈';
          icon.className = 'w-16 h-16 mx-auto mb-3 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center text-3xl shadow-inner';
          title.textContent = '惜败半步！';
          desc.textContent = 'AI 对手抢先触线，试试在矮墙前切短轮、阶梯前换弯钩腿反超它！';
        }
        document.getElementById('stat-time').textContent = `${raceState.elapsed.toFixed(1)}s`;
        document.getElementById('stat-morphs').textContent = `${raceState.morphCount} 次`;
        document.getElementById('btn-modal-next').textContent =
          raceState.trackIndex < TRACKS.length - 1 ? '下一赛道 →' : '回到赛道 1';
        const modal = document.getElementById('result-modal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
      }, 450);
    }

    // 3D Viewport Free Camera Orbit & Zoom
    renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    renderer.domElement.addEventListener('pointerdown', (e) => {
      SFX.init();
      camState.dragging = true;
      camState.lastX = e.clientX;
      camState.lastY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    });
    renderer.domElement.addEventListener('pointermove', (e) => {
      if (!camState.dragging) return;
      const dx = e.clientX - camState.lastX;
      const dy = e.clientY - camState.lastY;
      camState.lastX = e.clientX;
      camState.lastY = e.clientY;
      camState.userThetaOffset -= dx * 0.006;
      camState.userPhiOffset = Math.min(Math.max(camState.userPhiOffset - dy * 0.006, -0.7), 0.25);
    });
    renderer.domElement.addEventListener('pointerup', () => {
      camState.dragging = false;
    });
    renderer.domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        camState.userRadiusScale = Math.min(Math.max(camState.userRadiusScale + e.deltaY * 0.001, 0.55), 1.85);
      },
      { passive: false }
    );

    // UI Buttons
    document.querySelectorAll('.trk-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        resetRace(Number(btn.dataset.track));
      });
    });

    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.preset;
        if (LIMB_PRESETS[key]) {
          applyNewPlayerLimb(
            LIMB_PRESETS[key].map(([x, y]) => [x, y]),
            true
          );
        }
      });
    });

    document.getElementById('btn-cam-view').addEventListener('click', () => {
      camState.presetIndex = (camState.presetIndex + 1) % CAM_PRESETS.length;
      camState.userThetaOffset = 0;
      camState.userPhiOffset = 0;
      camState.userRadiusScale = 1.0;
      document.getElementById('btn-cam-view').textContent = CAM_PRESETS[camState.presetIndex].label;
    });

    document.getElementById('btn-restart').addEventListener('click', () => {
      resetRace(raceState.trackIndex);
    });

    document.getElementById('btn-mute').addEventListener('click', () => {
      SFX.muted = !SFX.muted;
      document.getElementById('btn-mute').textContent = SFX.muted ? '🔇' : '🔊';
    });

    document.getElementById('btn-modal-retry').addEventListener('click', () => {
      resetRace(raceState.trackIndex);
    });

    document.getElementById('btn-modal-next').addEventListener('click', () => {
      resetRace(raceState.trackIndex + 1);
    });

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Main Animation Loop
    let lastTime = performance.now();
    let rafId = null;

    function animate(now) {
      rafId = requestAnimationFrame(animate);
      const dt = Math.max(0,Math.min((now - lastTime) / 1000, 0.1));
      lastTime = now;

      lavaTex.offset.x += dt * 0.05;
      lavaTex.offset.y += dt * 0.025;

      const trk = TRACKS[raceState.trackIndex];

      if (!raceState.over) {
        frameDebt+=dt;
        while(frameDebt>=1/90){tickRace(1/90,trk);frameDebt-=1/90}
        coach();
        const pPct = Math.min(100, Math.max(0, (player.x / trk.finishX) * 100));
        const rPct = Math.min(100, Math.max(0, (rival.x / trk.finishX) * 100));
        document.getElementById('player-dot').style.left = `${pPct}%`;
        document.getElementById('rival-dot').style.left = `${rPct}%`;
        document.getElementById('speed-readout').textContent = `${Math.max(0, player.vx).toFixed(1)} m/s`;
      }

      // Wave checkered flag
      if (flagGeo && flagBasePos) {
        const pos = flagGeo.attributes.position;
        const flagW = 1.6;
        const t = now * 0.0065;
        for (let i = 0; i < pos.count; i++) {
          const bx = flagBasePos[i * 3];
          const by = flagBasePos[i * 3 + 1];
          const d = Math.max(0, flagW / 2 - bx);
          pos.setZ(i, Math.sin(d * 4.2 - t + by) * 0.12 * (d / flagW));
        }
        pos.needsUpdate = true;
      }

      // Particles
      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const p = fxParticles[i];
        p.life -= dt;
        if (p.life <= 0) {
          scene.remove(p.mesh);if(!fxParticles.some(q=>q!==p&&q.mesh.geometry===p.mesh.geometry)){p.mesh.material.dispose();p.mesh.geometry.dispose()}
          fxParticles.splice(i, 1);
          continue;
        }
        p.vy -= 12 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const s = Math.max(0.01, p.life * 1.6);
        p.mesh.scale.set(s, s, s);
      }

      updateCamera(player.x, player.y, dt);
      renderer.render(scene, camera);
    }

    TideGame.mount(() => {
      try{
        const d=JSON.parse(TideGame.getItem(raceKey));
        if(d?.laps)book=d;
      }catch{}
      SFX.muted=!!book.muted;
      document.getElementById('btn-mute').textContent=SFX.muted?'🔇':'🔊';
      if (rafId) cancelAnimationFrame(rafId);
      resetRace(Number.isInteger(book.index)?book.index:0);
      lastTime = performance.now();
      animate(lastTime);
    },saveRace,paused=>{
      cancelAnimationFrame(rafId);isDrawingPad=false;
      if(paused)SFX.ctx?.suspend().catch(()=>{});
      else{SFX.ctx?.resume().catch(()=>{});lastTime=performance.now();rafId=requestAnimationFrame(animate)}
    });
