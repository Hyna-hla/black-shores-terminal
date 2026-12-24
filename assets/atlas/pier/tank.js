(function () {
      'use strict';

      // --- DOM Refs ---
      const appRoot = document.getElementById('appRoot');
      const viewport3d = document.getElementById('viewport3d');
      const brandDot = document.getElementById('brandDot');
      const valTilt = document.getElementById('valTilt');
      const valAccel = document.getElementById('valAccel');
      const valSource = document.getElementById('valSource');
      const btnCamPreset = document.getElementById('btnCamPreset');
      const btnMode = document.getElementById('btnMode');
      const btnHideDock = document.getElementById('btnHideDock');
      const btnGyro = document.getElementById('btnGyro');
      const btnTap = document.getElementById('btnTap');
      const btnShake = document.getElementById('btnShake');
      const btnFeed = document.getElementById('btnFeed');
      const btnEco = document.getElementById('btnEco');
      const ecoPanel = document.getElementById('ecoPanel');
      const btnCloseEco = document.getElementById('btnCloseEco');
      const btnAddTetra = document.getElementById('btnAddTetra');
      const btnAddKoi = document.getElementById('btnAddKoi');
      const btnAddJelly = document.getElementById('btnAddJelly');
      const btnResetEco = document.getElementById('btnResetEco');
      const ecoCountEl = document.getElementById('ecoCount');
      const waterLevelSlider = document.getElementById('waterLevelSlider');
      const waterLevelVal = document.getElementById('waterLevelVal');
      const btnAmbience = document.getElementById('btnAmbience');
      const sandPanel = document.getElementById('sandPanel');
      const btnSand = document.getElementById('btnSand');
      const btnCloseSand = document.getElementById('btnCloseSand');
      const treasureCount = document.getElementById('treasureCount');
      const btnSandBuild = document.getElementById('btnSandBuild');
      const btnSandPack = document.getElementById('btnSandPack');
      const btnSandDig = document.getElementById('btnSandDig');
      const btnSandTower = document.getElementById('btnSandTower');
      const btnSandOff = document.getElementById('btnSandOff');
      const btnLayoutAtoll = document.getElementById('btnLayoutAtoll');
      const btnLayoutMoat = document.getElementById('btnLayoutMoat');
      const btnLayoutShoal = document.getElementById('btnLayoutShoal');
      const btnLayoutFlat = document.getElementById('btnLayoutFlat');
      const btnTidalSurge = document.getElementById('btnTidalSurge');
      const btnBrushSize = document.getElementById('btnBrushSize');
      const btnBubbler = document.getElementById('btnBubbler');
      const btnTheme = document.getElementById('btnTheme');
      const btnClock = document.getElementById('btnClock');
      const btnSound = document.getElementById('btnSound');
      const btnWake = document.getElementById('btnWake');
      const tiltSlider = document.getElementById('tiltSlider');
      const sliderVal = document.getElementById('sliderVal');
      const hintCaption = document.getElementById('hintCaption');
      const toastEl = document.getElementById('toast');
      const swatches = document.querySelectorAll('.swatch');

      // --- Themes ---
      const THEMES = [
        {
          name: '澄光浅湾',
          waterColor: 0x1ee8ff,
          waterRim: 0xb8fcff,
          edgeColor: 0x45eaff,
          sandDry: [0.68, 0.54, 0.32],
          sandWet: [0.24, 0.48, 0.52],
          sandDeep: [0.14, 0.17, 0.23],
          jellyColor: 0xd8a8ff,
          mantaColor: 0x38f2ff,
          crabColor: 0xff6b52,
          clockColor: '#a8f8ff',
          led: [255, 78, 92]
        },
        {
          name: '深海幽蓝',
          waterColor: 0x2563eb,
          waterRim: 0x7dd3fc,
          edgeColor: 0x38bdf8,
          sandDry: [0.60, 0.50, 0.34],
          sandWet: [0.18, 0.38, 0.58],
          sandDeep: [0.09, 0.14, 0.24],
          jellyColor: 0x7dd3fc,
          mantaColor: 0x60a5fa,
          crabColor: 0xf97316,
          clockColor: '#93c5fd',
          led: [56, 242, 255]
        },
        {
          name: '樱花霓虹',
          waterColor: 0xf472b6,
          waterRim: 0xfbcfe8,
          edgeColor: 0xf472b6,
          sandDry: [0.72, 0.54, 0.48],
          sandWet: [0.48, 0.28, 0.56],
          sandDeep: [0.20, 0.12, 0.20],
          jellyColor: 0xf9a8d4,
          mantaColor: 0xe879f9,
          crabColor: 0xfb7185,
          clockColor: '#fbcfe8',
          led: [176, 102, 255]
        },
        {
          name: '翡翠森境',
          waterColor: 0x10b981,
          waterRim: 0xa7f3d0,
          edgeColor: 0x34d399,
          sandDry: [0.66, 0.56, 0.34],
          sandWet: [0.16, 0.48, 0.40],
          sandDeep: [0.10, 0.18, 0.15],
          jellyColor: 0xbef264,
          mantaColor: 0x5eead4,
          crabColor: 0xfbbf24,
          clockColor: '#a7f3d0',
          led: [255, 190, 72]
        }
      ];

      // --- State ---
      const state = {
        pureMode: false,
        dockHidden: false,
        ecoOpen: false,
        sandOpen: false,
        sandTool: 'off', // 'off' | 'build' | 'pack' | 'dig' | 'tower'
        sandLayout: 'shoal',
        sandBrushIdx: 1, // 0: 小, 1: 中, 2: 大
        tidalSurgeFrames: 0,
        camPresetIdx: 0, // 0: 45°斜角, 1: 正面平视, 2: 俯视沙堡
        soundOn: true,
        ambienceOn: false,
        showClock: false,
        bubblerOn: true,
        waterFillPct: 82,
        themeIndex: 0,
        ledRgb: [255, 78, 92],
        gyroActive: false,
        wakeLock: null,

        // Physics & IMU
        targetTiltDeg: 0,
        currentTiltDeg: 0,
        tiltVel: 0,
        accelX: 0,
        accelMag: 0,
        time: 0,
        lastSandSfxTs: 0,

        // Orbit Camera
        camYaw: 0.38,
        camPitch: 0.32,
        camDist: 8.65,
        targetYaw: 0.38,
        targetPitch: 0.32,
        targetDist: 8.65,

        // Pointer
        pointerDown: false,
        pointerMoved: false,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0
      };

      const STORAGE_KEY = 'cyber_fish_tank_3d_v1_prefs';
      const BRUSH_RADII = [2.2, 3.6, 5.2];
      const BRUSH_LABELS = ['小', '中', '大'];
      const CAM_PRESETS = [
        { name: '立体斜角', yaw: 0.38, pitch: 0.32, dist: 8.65 },
        { name: '正面摆件', yaw: 0.0, pitch: 0.12, dist: 9.2 },
        { name: '俯视沙堡', yaw: 0.25, pitch: 0.92, dist: 8.0 }
      ];

      function currentTheme() {
        return THEMES[state.themeIndex] || THEMES[0];
      }

      // Keep the sand height field and treasure coordinates, not a thumbnail.
      let savedScene = null, restoring = false, morsels = 0;
      const encodeField = a => Array.from(a, v => Math.round(v * 1000));
      // Take a real crop of the live rig. At most one small image per species.
      const kinds={clown:'珊瑚小丑',tang:'蓝吊',pink:'桃花鲈',jelly:'月水母',manta:'小蝠鲼',crab:'招潮蟹',tetra:'霓虹灯',koi:'丹顶锦鲤',solar:'日冕蝶鱼'};
      const album={}, journal=document.getElementById('journal'),lab=document.getElementById('lab');
      const btnJournal=document.getElementById('btnJournal'), btnLab=document.getElementById('btnLab');
      function closeTools(){
        lab.classList.remove('open');journal.classList.remove('open');
        btnLab.classList.remove('active');btnJournal.classList.remove('active');
      }
      for(const [el,btn] of [[journal,btnJournal],[lab,btnLab]]){
        btn.onclick=()=>{
          const open=!el.classList.contains('open');toggleEcoPanel(false);toggleSandPanel(false);closeTools();
          if(open){el.classList.add('open');btn.classList.add('active')}
          resize3D();
        };
        el.querySelector('.eco-close').onclick=()=>{closeTools();resize3D()};
      }
      function unlocked(){return morsels>=12&&Object.keys(album).length>=4}
      function updateBook(){
        const total=Object.keys(album).length;
        document.getElementById('found').textContent=total+' / 9';
        document.getElementById('diveTip').textContent=total===9?'图鉴已集齐 · 点生物可重拍':unlocked()?'日冕蝶鱼已入住 · 点它留影':'点生物留影 '+Math.min(total,4)+'/4　喂食 '+morsels+'/12';
        document.getElementById('book').replaceChildren(...Object.entries(kinds).map(([id,title])=>{
          const cell=document.createElement('div'),name=document.createElement('span');
          name.textContent=title;
          if(album[id]){
            const img=document.createElement('img');img.src=album[id];img.alt=title;
            cell.append(img);
          }else{
            const hint=document.createElement('small');
            hint.textContent=id==='solar'?'完成观察':id==='koi'||id==='tetra'?'在生灵里放养':'待留影';
            cell.append(hint);
          }
          cell.append(name);return cell;
        }));
        if(unlocked()&&!fishes.some(f=>f.kind==='solar')){
          addCyberKoi(true);if(!restoring)showToast('新伙伴 · 日冕蝶鱼游进了浅湾');
        }
      }
      function photograph(e){
        const rect=renderer.domElement.getBoundingClientRect();
        const list=[...fishes,...jellies.map(j=>({...j,kind:'jelly'})),{...manta,kind:'manta'},{...crab,kind:'crab'}];
        let best=null,score=Infinity;
        for(const f of list){
          const p=f.group.getWorldPosition(new THREE.Vector3()).project(camera);
          const x=(p.x+1)*rect.width/2,y=(1-p.y)*rect.height/2;
          const d=Math.hypot(e.clientX-rect.left-x,e.clientY-rect.top-y);
          if(d<Math.max(23,rect.height*.068) && d<score){score=d;best={id:f.kind,x,y}}
        }
        if(!best)return false;
        const {id,x,y}=best;
        const c=document.createElement('canvas');c.width=144;c.height=92;
        const src=renderer.domElement,ratio=src.width/rect.width,w=Math.min(src.width,Math.max(94*ratio,src.height*.205));
        renderer.render(scene,camera);
        c.getContext('2d').drawImage(src,x*ratio-w/2,y*ratio-w*46/144,w,w*92/144,0,0,144,92);
        const fresh=!album[id];album[id]=c.toDataURL('image/jpeg',.8);
        showToast((fresh?'新发现 · ':'留影更新 · ')+kinds[id]);updateBook();savePrefs();
        return true;
      }
      function snapshot() {
        return {
          layout: state.sandLayout,
          height: encodeField(sandH), moisture: encodeField(sandWet),
          flags: sandFlags.map(f => [f.ix, f.iz, f.color]),
          treasure: buriedTreasures.map(t => [t.x, t.z, t.baseH, t.found]),
          tetra: fishes.filter(f => f.kind === 'tetra').length,
          koi: fishes.filter(f => f.kind === 'koi').length,
          jelly: jellies.length, population: fishes.length + jellies.length + 2,
          view: [state.targetYaw, state.targetPitch, state.targetDist], morsels, album, coral:orchard.map(c=>[c.x,c.z,c.hue,Math.round(c.age*100)/100]),
          hidden: [...hiddenPrizes]
        };
      }

      function restoreScene() {
        restoring = true;
        const s = savedScene;
        applySandLayout(['atoll', 'moat', 'shoal', 'flat'].includes(s?.layout) ? s.layout : 'shoal');
        if (s && [s.height,s.moisture].every(a => Array.isArray(a) && a.length === sandH.length && a.every(Number.isFinite))) {
          for (let i = 0; i < sandH.length; i++) {
            sandH[i] = THREE.MathUtils.clamp(s.height[i] / 1000, .08, 1.72);
            sandWet[i] = THREE.MathUtils.clamp(s.moisture[i] / 1000, 0, 1);
          }
          sandFlags.length = 0;
          flagsGroup.clear();
          if (Array.isArray(s.flags)) for (const v of s.flags.slice(0, 32)) {
            if (Array.isArray(v) && v.slice(0,2).every(n => Number.isInteger(n) && n>=0 && n<SAND_N) && Number.isInteger(v[2])) addFlagAtGrid(...v);
          }
          buriedTreasures.forEach((t, i) => {
            const a = s.treasure?.[i];
            if (!Array.isArray(a) || !a.slice(0,3).every(Number.isFinite) || Math.abs(a[0])>1.6 || Math.abs(a[1])>1.6) return;
            const {gx,gz} = worldToGrid(a[0], a[1]);
            Object.assign(t, {x:a[0],z:a[1],ix:Math.round(gx),iz:Math.round(gz),baseH:a[2],found:!!a[3],popPhase:1});
            t.mesh.visible=t.found;
            t.hintRing.visible=!t.found;
          });
          updateTreasureCounterUI();
          updateSandGeometry();
          if (Array.isArray(s.view) && s.view.length===3 && s.view.every(Number.isFinite)) {
            state.camYaw=state.targetYaw=s.view[0];
            state.camPitch=state.targetPitch=THREE.MathUtils.clamp(s.view[1],-.08,1.22);
            state.camDist=state.targetDist=THREE.MathUtils.clamp(s.view[2],5,12.5);
          }
        }
        initFlora3D();
        createDefaultCreatures();
        for(let n=0;n<Math.min(15,s?.koi||0);n++)addCyberKoi();
        for(let n=0;n<Math.min(15,s?.tetra||0);n+=5)addNeonTetraSchool();
        for(let n=1;n<Math.min(4,s?.jelly||1);n++)addJellyfish();
        morsels=Math.max(0,Math.min(12,Math.floor(s?.morsels||0)));
        if(Array.isArray(s?.hidden))s.hidden.forEach(v=>hiddenPrizes.add(v));
        for(const k in kinds){
          const uri=s?.album?.[k];
          if(typeof uri==='string'&&uri.length<24000&&uri.startsWith('data:image/jpeg;base64,'))album[k]=uri;
        }
        const garden=Array.isArray(s?.coral)?s.coral:[[-1.1,-.59,0,1],[1.14,-.64,1,1],[-1.24,.98,2,1],[1.05,1.09,0,.86]];
        for(const p of garden.slice(0,16))if(Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)&&[0,1,2].includes(p[2]))plant(...p);
        updateBook();restoring=false; savedScene=null;
        buildShelf();
      }

      const hiddenPrizes = new Set();
      const prizes = [];
      const shelf = document.getElementById('shelf');
      // All three keepsakes live in world space and sit on the player's sand.
      function buildShelf() {
        const material = (color) => new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.24,metalness:.18,roughness:.31});
        const make = (id, name, x, hint, shape) => {
          const g=new THREE.Group();
          const part=(geo,color,px,py,pz)=>{
            const mesh=new THREE.Mesh(geo,material(color));
            mesh.position.set(px,py,pz);g.add(mesh);return mesh;
          };
          part(new THREE.CylinderGeometry(.22,.27,.085,10),0x32748a,0,.037,0);
          const lid=shape(part);
          const btn=document.createElement('button');
          btn.className='ctrl-btn';
          btn.onclick=()=>{
            if(btn.getAttribute('aria-disabled')==='true'){showToast(hint);return;}
            if(!hiddenPrizes.delete(id))hiddenPrizes.add(id);
            refreshShelf();savePrefs();
          };
          shelf.append(btn);
          const item={id,g,lid,x,z:1.12,btn,name,hint};
          prizes.push(item);prismGroup.add(g);
        };
        make('pearl','月光贝',.06,'让鱼和螃蟹吃到 12 粒饲料',part=>{
          for(let i=-3;i<=3;i++){
            const a=i*.28;
            const p=part(new THREE.SphereGeometry(.058,8,6),i%2?0xff99bc:0xffd2cc,Math.sin(a)*.19,.145,Math.cos(a)*.15-.08);
            p.scale.set(1,.68,3.4);p.rotation.y=a;
          }
          return part(new THREE.SphereGeometry(.112,16,10),0xdffcff,0,.255,0);
        });
        make('crystal','星芯晶簇',-1.05,'在掘地求芯的一趟飞行里采到 3 枚蓝晶',part=>{
          for(const i of [-1,1])part(new THREE.ConeGeometry(.092,.32,5),0x4f8bff,i*.142,.22,0).rotation.z=-i*.4;
          const m=part(new THREE.OctahedronGeometry(.164),0x54faff,0,.344,0);m.scale.y=1.82;return m;
        });
        make('coin','纪念金章',1.07,'在硬币工厂的冲压挑战里达成 8 连击',part=>{
          const m=part(new THREE.CylinderGeometry(.206,.206,.075,24),0xffa620,0,.298,0);
          m.rotation.x=Math.PI/2;
          for(const z of [-1,1]){
            const star=new THREE.Mesh(new THREE.OctahedronGeometry(.133),material(0xffef9a));
            star.scale.set(.82,.39,1.12);star.position.y=z*.05;m.add(star);
          }
          return m;
        });
        refreshShelf();
      }

      function refreshShelf() {
        for(const p of prizes){
          const won=p.id==='pearl'?morsels>=12:TideGame.awards[p.id];
          const show=!!won&&!hiddenPrizes.has(p.id);
          p.g.visible=show;
          p.btn.textContent=p.name+(won?(show?' ✓':' ＋'):p.id==='pearl'?' '+morsels+'/12':' · 未获');
          p.btn.classList.toggle('active',show);
          p.btn.title=won?'点击切换摆放':p.hint;
          p.btn.setAttribute('aria-disabled',String(!won));
        }
        document.getElementById('feedTrack').textContent=morsels===12?'月光贝已收集':'喂食 '+morsels+' / 12';
      }

      function meal(){
        for(const c of orchard)c.age=Math.min(1,c.age+.07);
        if(morsels>=12)return;
        morsels++;refreshShelf();updateBook();
        if(morsels===12){
          showToast('月光贝开了！在「生灵」里摆放你的纪念品');
          spawnSparkles3D(.06,getSandYAt(.06,1.12)+.34,1.12,0xb6ffff,18);
          savePrefs();
        }
      }
      function settlePrizes(){
        for(const p of prizes){
          if(!p.g.visible)continue;
          p.g.position.set(p.x,getSandYAt(p.x,p.z),p.z);
          p.lid.rotation.y=state.time*.75;
          if(p.id==='coin')p.lid.rotation.z=state.time*.75;
          if(p.id==='pearl')p.lid.position.y=.255+Math.sin(state.time*2.6)*.042;
        }
      }

      function savePrefs() {
        if (restoring) return;
        try {
          TideGame.setItem(STORAGE_KEY, JSON.stringify({
            themeIndex: state.themeIndex,
            showClock: state.showClock,
            soundOn: state.soundOn,
            bubblerOn: state.bubblerOn,
            waterFillPct: state.waterFillPct,
            ledRgb: state.ledRgb, scene: snapshot()
          }));
        } catch (_) {}
      }

      function loadPrefs() {
        try {
          const raw = TideGame.getItem(STORAGE_KEY);
          if (!raw) return;
          const p = JSON.parse(raw);
          savedScene = p.scene;
          if (typeof p.themeIndex === 'number') state.themeIndex = p.themeIndex % THEMES.length;
          if (typeof p.showClock === 'boolean') state.showClock = p.showClock;
          if (typeof p.soundOn === 'boolean') state.soundOn = p.soundOn;
          if (typeof p.bubblerOn === 'boolean') state.bubblerOn = p.bubblerOn;
          if (typeof p.waterFillPct === 'number') state.waterFillPct = Math.max(52, Math.min(82, p.waterFillPct));
          if (Array.isArray(p.ledRgb) && p.ledRgb.length === 3) state.ledRgb = p.ledRgb;
        } catch (_) {}
      }

      // --- Toast ---
      let toastTimer = null;
      function showToast(msg) {
        if (restoring) return;
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2300);
      }

      // --- Procedural Web Audio ---
      let audioCtx = null;
      let ambienceNode = null;
      let ambienceGain = null;

      function ensureAudio() {
        if (restoring || TideGame.paused) return null;
        if (!state.soundOn) return null;
        if (!audioCtx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (Ctx) audioCtx = new Ctx();
        }
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
        return audioCtx;
      }

      function startAmbience() {
        const ac = ensureAudio();
        if (!ac || ambienceNode) return;
        const bufSize = ac.sampleRate * 2;
        const buffer = ac.createBuffer(1, bufSize, ac.sampleRate);
        const out = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufSize; i++) {
          const white = Math.random() * 2 - 1;
          out[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = out[i];
          out[i] *= 1.9;
        }
        const src = ac.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ac.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 280;
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.001, ac.currentTime);
        gain.gain.linearRampToValueAtTime(0.06, ac.currentTime + 0.8);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        src.start();
        ambienceNode = src;
        ambienceGain = gain;
      }

      function stopAmbience() {
        if (!ambienceNode || !audioCtx) return;
        try {
          ambienceGain.gain.linearRampToValueAtTime(0.0001, audioCtx.currentTime + 0.3);
          const n = ambienceNode;
          setTimeout(() => { try { n.stop(); } catch (_) {} }, 350);
        } catch (_) {}
        ambienceNode = null;
        ambienceGain = null;
      }

      function playTapSound() {
        const ac = ensureAudio();
        if (!ac) return;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(760, ac.currentTime);
        osc.frequency.exponentialRampToValueAtTime(210, ac.currentTime + 0.11);
        gain.gain.setValueAtTime(0.11, ac.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.13);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start();
        osc.stop(ac.currentTime + 0.14);
      }

      function playBubbleSound(pitch = 480) {
        const ac = ensureAudio();
        if (!ac) return;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitch * 0.72, ac.currentTime);
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.45, ac.currentTime + 0.08);
        gain.gain.setValueAtTime(0.05, ac.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.09);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start();
        osc.stop(ac.currentTime + 0.1);
      }

      function playChimeSound() {
        const ac = ensureAudio();
        if (!ac) return;
        const now = ac.currentTime;
        [660, 880, 1175].forEach((freq, i) => {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.045);
          gain.gain.setValueAtTime(0.055, now + i * 0.045);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.2);
          osc.connect(gain);
          gain.connect(ac.destination);
          osc.start(now + i * 0.045);
          osc.stop(now + i * 0.045 + 0.22);
        });
      }

      function playSloshSound() {
        const ac = ensureAudio();
        if (!ac) return;
        const dur = 0.26;
        const bufSize = Math.floor(ac.sampleRate * dur);
        const buffer = ac.createBuffer(1, bufSize, ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
        }
        const src = ac.createBufferSource();
        src.buffer = buffer;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(560, ac.currentTime);
        filter.frequency.exponentialRampToValueAtTime(240, ac.currentTime + dur);
        filter.Q.value = 1.6;
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.11, ac.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        src.start();
      }

      function playSandSound(mode = 'build') {
        if (!state.soundOn) return;
        const nowTs = Date.now();
        if (nowTs - state.lastSandSfxTs < 85) return;
        state.lastSandSfxTs = nowTs;
        const ac = ensureAudio();
        if (!ac) return;
        const dur = mode === 'tower' ? 0.16 : 0.08;
        const bufSize = Math.floor(ac.sampleRate * dur);
        const buffer = ac.createBuffer(1, bufSize, ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 1.3);
        }
        const src = ac.createBufferSource();
        src.buffer = buffer;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = mode === 'dig' ? 680 : (mode === 'pack' ? 420 : (mode === 'tower' ? 520 : 960));
        filter.Q.value = 1.4;
        const gain = ac.createGain();
        gain.gain.setValueAtTime(mode === 'tower' ? 0.075 : 0.04, ac.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        src.start();
      }

      // =========================================================================
      // THREE.JS 3D SCENE SETUP
      // =========================================================================
      if (typeof THREE === 'undefined') {
        TideGame.failed('鱼缸的离线渲染组件未加载。');
        viewport3d.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#94a3b8;font-size:13px;">未找到本地 3D 引擎</div>';
        return;
      }

      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch (err) {
        TideGame.failed('当前设备无法启用 WebGL 2，请检查图形加速。');
        viewport3d.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#94a3b8;font-size:13px;">当前浏览器环境不支持 WebGL 3D 渲染</div>';
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      viewport3d.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);

      // Balanced Studio Lighting (rich shadows & sculptural sand relief, zero white blowout)
      const ambientLight = new THREE.AmbientLight(0xd9ecff, 1.18);
      scene.add(ambientLight);

      const topLight = new THREE.DirectionalLight(0xfff2d9, 1.84);
      topLight.position.set(4.5, 8.5, 5.5);
      scene.add(topLight);

      const rimLight = new THREE.DirectionalLight(0x4ee8ff, 1.42);
      rimLight.position.set(-5, 4, -4.5);
      scene.add(rimLight);

      // Master hardware rig (base + acrylic cube + water + sand + life)
      const TANK_W = 4.0;
      const TANK_H = 3.5;
      const TANK_D = 4.0;
      const HALF_W = TANK_W * 0.5;
      const HALF_D = TANK_D * 0.5;

      const hardwareRig = new THREE.Group();
      scene.add(hardwareRig);

      // --- 1. White 3D-Printed Hardware Base + Breathing LED ---
      const baseGroup = new THREE.Group();
      hardwareRig.add(baseGroup);

      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x0c2c46,
        roughness: 0.52,
        metalness: 0.06
      });
      const baseMain = new THREE.Mesh(new THREE.BoxGeometry(4.44, .34, 4.3), baseMat);
      baseMain.position.set(0, -0.21, 0);
      baseGroup.add(baseMain);

      // Top chamfered lip on base
      const baseLip = new THREE.Mesh(
        new THREE.BoxGeometry(4.36, 0.12, 4.18),
        new THREE.MeshStandardMaterial({ color: 0x174a61, roughness: 0.42, metalness: 0.08 })
      );
      baseLip.position.set(0, -0.04, 0);
      baseGroup.add(baseLip);

      // Soft radial-diffused breathing LED glow through the white matte shell
      const ledCanvas = document.createElement('canvas');
      ledCanvas.width = 128;
      ledCanvas.height = 128;
      const lctx = ledCanvas.getContext('2d');
      const lg = lctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      lg.addColorStop(0, 'rgba(255,255,255,1)');
      lg.addColorStop(0.35, 'rgba(255,255,255,0.65)');
      lg.addColorStop(0.75, 'rgba(255,255,255,0.16)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = lg;
      lctx.fillRect(0, 0, 128, 128);
      const ledGlowTex = new THREE.CanvasTexture(ledCanvas);

      const ledMat = new THREE.MeshBasicMaterial({
        color: 0xff4e5c,
        map: ledGlowTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      });
      const baseLedMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.23), ledMat);
      baseLedMesh.position.set(0, -0.23, 2.156);
      baseGroup.add(baseLedMesh);

      // Soft LED point light illuminating base & upward into prism
      const ledPointLight = new THREE.PointLight(0xff4e5c, 1.4, 7.5);
      ledPointLight.position.set(0, -0.25, 1.6);
      hardwareRig.add(ledPointLight);

      const underGlowLight = new THREE.PointLight(0xff4e5c, 0.9, 5.2);
      underGlowLight.position.set(0, 0.45, 0);
      hardwareRig.add(underGlowLight);

      // --- 2. Transparent 3D Acrylic Prism Cube ---
      const prismGroup = new THREE.Group();
      hardwareRig.add(prismGroup);

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x0b1628,
        transparent: true,
        opacity: 0.11,
        roughness: 0.08,
        metalness: 0.1,
        side: THREE.BackSide,
        depthWrite: false
      });
      const glassCube = new THREE.Mesh(new THREE.BoxGeometry(TANK_W, TANK_H, TANK_D), glassMat);
      glassCube.position.set(0, TANK_H * 0.5, 0);
      prismGroup.add(glassCube);

      const edgeMat = new THREE.LineBasicMaterial({ color: 0x45eaff, transparent: true, opacity: 0.52 });
      const glassEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(TANK_W, TANK_H, TANK_D)),
        edgeMat
      );
      glassEdges.position.set(0, TANK_H * 0.5, 0);
      prismGroup.add(glassEdges);

      // Dark bottom tray inside prism
      // Underwater view on the inside of all four panes, continuous in local space.
      const abyss = new THREE.ShaderMaterial({
        side:THREE.BackSide,transparent:true,depthWrite:false,
        uniforms:{pulse:{value:0},surface:{value:2.62},lagoon:{value:new THREE.Color(0x23bfdd)}},
        vertexShader:`varying vec3 loc;
          void main(){ loc=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader:`uniform float pulse,surface;
          uniform vec3 lagoon;
          varying vec3 loc;
          void main(){
            float u=(loc.y+1.75)/surface;
            if(u>=1.0)discard;
            float x=loc.x*1.37+loc.z*.91;
            float y=loc.y+1.75;
            float waves=.033*sin(x*5.2+pulse)+.05*sin(x*2.7-pulse*.52);
            float l=x-y*.63+waves;
            float ray=pow(max(0.,.54+.46*sin(4.*l+pulse*.21)),4.)*.14
                  +pow(max(0.,.5+.5*sin(12.1*l+pulse*.33)),9.)*.065;
            vec3 c=mix(vec3(.002,.018,.073),lagoon*.44,pow(u,1.65));
            c+=(vec3(.24,.74,.83)*ray+lagoon*.25*pow(u,7.))*u;
            float ridge=.63+.11*sin(x*1.7)+.084*sin(6.*x)+.09*sin(x*3.8);
            c*=1.-.45*smoothstep(y-.18,y+.18,ridge);
            gl_FragColor=vec4(c,.96);
            #include <colorspace_fragment>
          }`
      });
      const seaWall=new THREE.Mesh(new THREE.BoxGeometry(3.987,3.5,3.987),abyss);
      seaWall.position.y=1.75;seaWall.renderOrder=-5;prismGroup.add(seaWall);
      const specks=new THREE.BufferGeometry(),dots=[];
      for(let i=0;i<145;i++)dots.push((Math.random()-.5)*3.68,.35+Math.random()*1.95,(Math.random()-.5)*3.68);
      specks.setAttribute('position',new THREE.Float32BufferAttribute(dots,3));
      const plankton=new THREE.Points(specks,new THREE.PointsMaterial({color:0xc6fffb,size:.015,opacity:.52,transparent:true,depthWrite:false}));
      prismGroup.add(plankton);
      for(const [height,tint,thickness] of [[-.136,0xffde99,.027],[-.34,0x6baecf,.02]]){
        const trim=new THREE.Mesh(new THREE.BoxGeometry(4.46,thickness,4.31),new THREE.MeshBasicMaterial({color:tint}));
        trim.position.y=height;baseGroup.add(trim);
      }
      const bottomTray = new THREE.Mesh(
        new THREE.BoxGeometry(TANK_W - 0.02, 0.06, TANK_D - 0.02),
        new THREE.MeshStandardMaterial({ color: 0x081322, roughness: 0.8 })
      );
      bottomTray.position.set(0, 0.01, 0);
      prismGroup.add(bottomTray);

      // --- 3. 3D Holographic Floating Clock ---
      const clockCanvas = document.createElement('canvas');
      clockCanvas.width = 256;
      clockCanvas.height = 96;
      const clockCtx = clockCanvas.getContext('2d');
      const clockTex = new THREE.CanvasTexture(clockCanvas);
      const clockMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.85, 0.7),
        new THREE.MeshBasicMaterial({ map: clockTex, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide })
      );
      clockMesh.position.set(0, TANK_H - 0.45, -HALF_D + 0.35);
      prismGroup.add(clockMesh);

      let lastClockSec = -1;
      function updateClockTexture() {
        clockMesh.visible = state.showClock;
        if (!state.showClock) return;
        const now = new Date();
        if (now.getSeconds() === lastClockSec) return;
        lastClockSec = now.getSeconds();

        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
        const dateStr = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${days[now.getDay()]} · ${ss}s`;

        clockCtx.clearRect(0, 0, 256, 96);
        clockCtx.textAlign = 'center';
        clockCtx.textBaseline = 'middle';
        clockCtx.fillStyle = currentTheme().clockColor;
        clockCtx.shadowColor = currentTheme().clockColor;
        clockCtx.shadowBlur = 12;
        clockCtx.font = '600 44px "Inter", monospace';
        const sep = now.getSeconds() % 2 === 0 ? ':' : ' ';
        clockCtx.fillText(`${hh}${sep}${mm}`, 128, 38);
        clockCtx.shadowBlur = 4;
        clockCtx.font = '500 16px "Inter", monospace';
        clockCtx.globalAlpha = 0.76;
        clockCtx.fillText(dateStr, 128, 76);
        clockCtx.globalAlpha = 1;
        clockTex.needsUpdate = true;
      }

      // =========================================================================
      // 4. TRUE 3D SCULPTABLE SANDCASTLE TERRAIN (36 x 36 HEIGHTFIELD)
      // =========================================================================
      const SAND_N = 36;
      const SAND_SIZE = TANK_W - 0.08;
      const sandH = new Float32Array(SAND_N * SAND_N);   // height in world units [0.08 .. 1.65]
      const sandWet = new Float32Array(SAND_N * SAND_N); // moisture & compaction [0 .. 1]
      const sandGeo = new THREE.PlaneGeometry(SAND_SIZE, SAND_SIZE, SAND_N - 1, SAND_N - 1);
      sandGeo.rotateX(-Math.PI / 2);

      // Initialize vertex colors
      const sandColors = new Float32Array(SAND_N * SAND_N * 3);
      sandGeo.setAttribute('color', new THREE.BufferAttribute(sandColors, 3));

      const sandMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.08
      });
      // Use local sand coordinates so ripples stay on the floor when the tank tilts.
      sandMat.onBeforeCompile=program=>{
        program.uniforms.reefTime=abyss.uniforms.pulse;
        program.vertexShader='varying vec3 bed;\n'+program.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nbed=position;');
        program.fragmentShader='uniform float reefTime; varying vec3 bed;\n'+program.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 surf=bed.xz;
          float t=reefTime*.59;
          vec2 wave=surf*9.+sin(surf.yx*5.+t)*.62;
          float tile=sin(wave.x+t)+sin(wave.y-t*.8)+.74*sin(wave.x+wave.y*.61+t*.75);
          float glint=1.-smoothstep(.0,.31,abs(tile+.14*sin(wave.x*2.5+t)));
          vec2 grain=fract(floor(surf*230.)*vec2(.1031,.11369));
          grain+=dot(grain.yx,grain.xy+33.33);
          float salt=fract((grain.x+grain.y)*grain.x);
          float ridge=.5+.5*sin(32.*surf.y+sin(5.*surf.x+surf.y)*2.7+sin(11.*surf.y+.45*surf.x));
          float margin=smoothstep(1.07,2.08,max(abs(surf.x),abs(surf.y)));
          float shade=1.-.38*margin-.17*smoothstep(.15,1.6,-surf.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.14,.42,.53),margin*.37);
          diffuseColor.rgb*=shade*(.91+.21*salt+.065*ridge*ridge);
          diffuseColor.rgb+=vec3(.13,.23,.24)*glint*shade*(.52+.46*sin(surf.x*1.6+t));
        `);
      };
      const sandMesh = new THREE.Mesh(sandGeo, sandMat);
      prismGroup.add(sandMesh);

      // 4-sided solid sand skirt so terrain never looks like a floating thin sheet at the glass edges!
      function makeSkirtGeometry() {
        const g = new THREE.BufferGeometry();
        const verts = new Float32Array(SAND_N * 2 * 3);
        const cols = new Float32Array(SAND_N * 2 * 3);
        const indices = [];
        for (let i = 0; i < SAND_N - 1; i++) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          indices.push(a, b, c, b, d, c);
        }
        g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        g.setIndex(indices);
        return g;
      }
      const skirtMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
      const skirtFront = new THREE.Mesh(makeSkirtGeometry(), skirtMat);
      const skirtBack = new THREE.Mesh(makeSkirtGeometry(), skirtMat);
      const skirtLeft = new THREE.Mesh(makeSkirtGeometry(), skirtMat);
      const skirtRight = new THREE.Mesh(makeSkirtGeometry(), skirtMat);
      prismGroup.add(skirtFront, skirtBack, skirtLeft, skirtRight);

      // 3D Sculpting Brush Cursor Ring
      const brushRingMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.34, 32),
        new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false })
      );
      brushRingMesh.rotation.x = -Math.PI / 2;
      brushRingMesh.visible = false;
      prismGroup.add(brushRingMesh);

      function sandIdx(ix, iz) {
        return iz * SAND_N + ix;
      }

      function worldToGrid(x, z) {
        const gx = ((x / SAND_SIZE) + 0.5) * (SAND_N - 1);
        const gz = ((z / SAND_SIZE) + 0.5) * (SAND_N - 1);
        return {
          gx: Math.max(0, Math.min(SAND_N - 1, gx)),
          gz: Math.max(0, Math.min(SAND_N - 1, gz))
        };
      }

      function gridToWorld(ix, iz) {
        return {
          x: ((ix / (SAND_N - 1)) - 0.5) * SAND_SIZE,
          z: ((iz / (SAND_N - 1)) - 0.5) * SAND_SIZE
        };
      }

      function getSandYAt(x, z) {
        const { gx, gz } = worldToGrid(x, z);
        const ix0 = Math.floor(gx), ix1 = Math.min(SAND_N - 1, ix0 + 1);
        const iz0 = Math.floor(gz), iz1 = Math.min(SAND_N - 1, iz0 + 1);
        const tx = gx - ix0, tz = gz - iz0;
        const h00 = sandH[sandIdx(ix0, iz0)];
        const h10 = sandH[sandIdx(ix1, iz0)];
        const h01 = sandH[sandIdx(ix0, iz1)];
        const h11 = sandH[sandIdx(ix1, iz1)];
        return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
      }

      function updateSandGeometry() {
        const th = currentTheme();
        const pos = sandGeo.attributes.position.array;
        const col = sandGeo.attributes.color.array;
        const t = state.time;

        for (let iz = 0; iz < SAND_N; iz++) {
          for (let ix = 0; ix < SAND_N; ix++) {
            const idx = sandIdx(ix, iz);
            const h = sandH[idx];
            const w = sandWet[idx];
            pos[idx * 3 + 1] = h;

            // Sculptural relief shading: deep teal shadow inside carved moats, warm golden crest on hills, cool cyan-tinted sheen on wet-fortified walls!
            const caustic = Math.max(0, Math.sin(t * 2.7 + ix * 0.48 + iz * 0.32) * Math.cos(t * 1.9 - iz * 0.42)) * 0.11;
            const ao = Math.min(1.0, Math.max(0.61, 0.60 + h * 0.78));
            const wetMix = Math.max(0, (w - 0.45) / 0.55) * 0.55;
            const r = (th.sandDry[0] * (1 - wetMix) + th.sandWet[0] * wetMix) * ao + caustic * 0.45;
            const g = (th.sandDry[1] * (1 - wetMix) + th.sandWet[1] * wetMix) * ao + caustic * 0.85;
            const b = (th.sandDry[2] * (1 - wetMix) + th.sandWet[2] * wetMix) * ao + caustic;
            col[idx * 3] = Math.min(1, r);
            col[idx * 3 + 1] = Math.min(1, g);
            col[idx * 3 + 2] = Math.min(1, b);
          }
        }
        sandGeo.attributes.position.needsUpdate = true;
        sandGeo.attributes.color.needsUpdate = true;
        sandGeo.computeVertexNormals();

        // Update 4 edge skirts
        const half = SAND_SIZE * 0.5;
        function fillSkirt(mesh, getCoord) {
          const p = mesh.geometry.attributes.position.array;
          const c = mesh.geometry.attributes.color.array;
          for (let i = 0; i < SAND_N; i++) {
            const { x, z, h } = getCoord(i);
            // top vertex
            p[i * 6] = x; p[i * 6 + 1] = h; p[i * 6 + 2] = z;
            c[i * 6] = th.sandDry[0] * 0.65; c[i * 6 + 1] = th.sandDry[1] * 0.65; c[i * 6 + 2] = th.sandDry[2] * 0.65;
            // bottom vertex
            p[i * 6 + 3] = x; p[i * 6 + 4] = 0.02; p[i * 6 + 5] = z;
            c[i * 6 + 3] = th.sandDeep[0]; c[i * 6 + 4] = th.sandDeep[1]; c[i * 6 + 5] = th.sandDeep[2];
          }
          mesh.geometry.attributes.position.needsUpdate = true;
          mesh.geometry.attributes.color.needsUpdate = true;
          mesh.geometry.computeVertexNormals();
        }
        fillSkirt(skirtFront, (i) => ({ x: ((i / (SAND_N - 1)) - 0.5) * SAND_SIZE, z: half, h: sandH[sandIdx(i, SAND_N - 1)] }));
        fillSkirt(skirtBack, (i) => ({ x: ((i / (SAND_N - 1)) - 0.5) * SAND_SIZE, z: -half, h: sandH[sandIdx(i, 0)] }));
        fillSkirt(skirtLeft, (i) => ({ x: -half, z: ((i / (SAND_N - 1)) - 0.5) * SAND_SIZE, h: sandH[sandIdx(0, i)] }));
        fillSkirt(skirtRight, (i) => ({ x: half, z: ((i / (SAND_N - 1)) - 0.5) * SAND_SIZE, h: sandH[sandIdx(SAND_N - 1, i)] }));
      }

      // --- 3D Sandcastle Flags & Buried 3D Treasures ---
      const flagsGroup = new THREE.Group();
      prismGroup.add(flagsGroup);
      const sandFlags = []; // { ix, iz, group, flagMesh, phase }

      const treasuresGroup = new THREE.Group();
      prismGroup.add(treasuresGroup);
      const buriedTreasures = [];
      let treasureGraceFrames = 0;

      const TREASURE_CATALOG = [
        { icon: '⭐', name: '霓虹海星', color: 0xfde047 },
        { icon: '🐚', name: '珍珠贝壳', color: 0xf9a8d4 },
        { icon: '🍾', name: '漂流瓶', color: 0x67e8f9 },
        { icon: '💎', name: '赛博水晶', color: 0xc084fc },
        { icon: '⚓', name: '迷你船锚', color: 0x94a3b8 },
        { icon: '👑', name: '沉船皇冠', color: 0xfbbf24 }
      ];

      function addFlagAtGrid(ix, iz, colorHex = 0xff4e5c) {
        // Remove nearby flag to prevent clutter
        for (let k = sandFlags.length - 1; k >= 0; k--) {
          if (Math.hypot(sandFlags[k].ix - ix, sandFlags[k].iz - iz) < 4) {
            flagsGroup.remove(sandFlags[k].group);
            sandFlags.splice(k, 1);
          }
        }
        const g = new THREE.Group();
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.018, 0.52, 6),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.3 })
        );
        pole.position.y = 0.26;
        g.add(pole);

        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(0.28, -0.08);
        shape.lineTo(0, -0.18);
        shape.closePath();
        const flagMesh = new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide })
        );
        flagMesh.position.set(0.01, 0.50, 0);
        g.add(flagMesh);

        const w = gridToWorld(ix, iz);
        g.position.set(w.x, sandH[sandIdx(ix, iz)], w.z);
        flagsGroup.add(g);
        sandFlags.push({ ix, iz, group: g, flagMesh, color: colorHex, phase: Math.random() * Math.PI * 2 });
        if (sandFlags.length > 8) {
          const old = sandFlags.shift();
          flagsGroup.remove(old.group);
        }
      }

      function updateTreasureCounterUI() {
        const found = buriedTreasures.filter((t) => t.found).length;
        treasureCount.textContent = `${found}/${buriedTreasures.length}`;
      }

      function spawnBuriedTreasures() {
        while (treasuresGroup.children.length > 0) {
          treasuresGroup.remove(treasuresGroup.children[0]);
        }
        buriedTreasures.length = 0;
        treasureGraceFrames = 70;

        const positions = [
          [-1.25, -1.1], [1.2, -1.05], [-1.15, 1.15],
          [1.22, 1.1], [0.0, 1.32], [-0.05, -1.3]
        ];
        positions.forEach(([bx, bz], idx) => {
          const x = bx + (Math.random() - 0.5) * 0.25;
          const z = bz + (Math.random() - 0.5) * 0.25;
          const { gx, gz } = worldToGrid(x, z);
          const ix = Math.round(gx), iz = Math.round(gz);
          // Ensure decent sand cover
          if (sandH[sandIdx(ix, iz)] < 0.36) {
            for (let dz = -2; dz <= 2; dz++) {
              for (let dx = -2; dx <= 2; dx++) {
                const nx = ix + dx, nz = iz + dz;
                if (nx >= 0 && nx < SAND_N && nz >= 0 && nz < SAND_N) {
                  sandH[sandIdx(nx, nz)] = Math.max(sandH[sandIdx(nx, nz)], 0.38);
                }
              }
            }
          }
          const surf = sandH[sandIdx(ix, iz)];
          const depth = Math.max(0.11, surf - (0.16 + Math.random() * 0.08));
          const meta = TREASURE_CATALOG[idx % TREASURE_CATALOG.length];

          // Glowing 3D treasure gem/star mesh
          const mesh = new THREE.Mesh(
            idx % 2 === 0 ? new THREE.OctahedronGeometry(0.14, 0) : new THREE.DodecahedronGeometry(0.13, 0),
            new THREE.MeshStandardMaterial({
              color: meta.color,
              emissive: meta.color,
              emissiveIntensity: 0.55,
              roughness: 0.2,
              metalness: 0.5
            })
          );
          mesh.visible = false;
          treasuresGroup.add(mesh);

          // Subtle glowing radar hint ring right above buried spot
          const hintRing = new THREE.Mesh(
            new THREE.RingGeometry(0.08, 0.14, 18),
            new THREE.MeshBasicMaterial({ color: meta.color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
          );
          hintRing.rotation.x = -Math.PI / 2;
          treasuresGroup.add(hintRing);

          buriedTreasures.push({
            ix, iz, x, z, baseH: depth, found: false, popPhase: 0,
            mesh, hintRing, icon: meta.icon, name: meta.name, color: meta.color
          });
        });
        updateTreasureCounterUI();
      }

      function stampCastleTowerAt(wx, wz, addFlag = true) {
        const { gx, gz } = worldToGrid(wx, wz);
        const cx = Math.round(gx), cz = Math.round(gz);
        const baseLevel = Math.max(0.28, sandH[sandIdx(cx, cz)]);
        const towerTop = Math.min(1.52, baseLevel + 0.52);
        const rad = 4;

        for (let dz = -rad - 2; dz <= rad + 2; dz++) {
          for (let dx = -rad - 2; dx <= rad + 2; dx++) {
            const ix = cx + dx, iz = cz + dz;
            if (ix < 1 || ix >= SAND_N - 1 || iz < 1 || iz >= SAND_N - 1) continue;
            const d = Math.hypot(dx, dz);
            const id = sandIdx(ix, iz);
            if (d <= rad * 0.72) {
              // Crenellated 3D battlements on rim!
              const isCornerMerlon = (Math.abs(dx) >= 2 && Math.abs(dz) >= 2);
              const merlon = isCornerMerlon ? 0.11 : 0.0;
              sandH[id] = Math.max(sandH[id], Math.min(1.62, towerTop + merlon));
              sandWet[id] = Math.min(1.0, Math.max(sandWet[id], 0.94));
            } else if (d <= rad + 2) {
              const ramp = Math.max(0, 1 - (d - rad * 0.72) / (rad * 0.28 + 2));
              sandH[id] = Math.max(sandH[id], baseLevel + (towerTop - baseLevel) * ramp * 0.6);
              sandWet[id] = Math.min(1.0, Math.max(sandWet[id], 0.78));
            }
          }
        }
        if (addFlag) addFlagAtGrid(cx, cz, 0xff4e5c);
        spawnSparkles3D(wx, towerTop + 0.1, wz, 0xfde68a, 14);
        playSandSound('tower');
      }

      function applySandLayout(layoutName, announce = false) {
        state.sandLayout = layoutName;
        while (flagsGroup.children.length > 0) flagsGroup.remove(flagsGroup.children[0]);
        sandFlags.length = 0;

        for (let iz = 0; iz < SAND_N; iz++) {
          for (let ix = 0; ix < SAND_N; ix++) {
            const u = ix / (SAND_N - 1);
            const v = iz / (SAND_N - 1);
            const id = sandIdx(ix, iz);
            if (layoutName === 'atoll') {
              // Classic Sandcastle circular island + ring moat + central fortified castle!
              const r = Math.hypot(u - 0.5, v - 0.5);
              if (r < 0.22) {
                sandH[id] = 0.42 + Math.cos((r / 0.22) * Math.PI * 0.5) * 0.52;
                sandWet[id] = 0.88;
              } else if (r < 0.36) {
                sandH[id] = 0.16; // ring moat!
                sandWet[id] = 0.42;
              } else {
                sandH[id] = 0.34 + Math.sin(u * 8) * Math.cos(v * 8) * 0.05;
                sandWet[id] = 0.52;
              }
            } else if (layoutName === 'moat') {
              // Twin 3D castles separated by a winding central river channel
              const dL = Math.hypot(u - 0.26, v - 0.5);
              const dR = Math.hypot(u - 0.74, v - 0.5);
              const hillL = Math.exp(-(dL * dL) / 0.025) * 0.68;
              const hillR = Math.exp(-(dR * dR) / 0.025) * 0.68;
              const riverX = 0.5 + Math.sin(v * Math.PI * 2) * 0.06;
              const canal = Math.exp(-Math.pow((u - riverX) / 0.09, 2)) * 0.22;
              sandH[id] = Math.max(0.11, 0.35 + hillL + hillR - canal);
              sandWet[id] = (hillL > 0.15 || hillR > 0.15) ? 0.90 : 0.44;
            } else if (layoutName === 'shoal') {
              // Sweeping diagonal tropical sandbar & deep coral basin
              const diag = (1 - u) * 0.6 + (1 - v) * 0.4;
              sandH[id] = 0.16 + Math.pow(diag, 1.7) * 0.72 + Math.sin(u * 10 + v * 6) * 0.04;
              sandWet[id] = 0.48 + diag * 0.38;
            } else {
              // Clean gentle flat seabed
              sandH[id] = 0.30 + Math.sin(u * 6) * Math.cos(v * 6) * 0.03;
              sandWet[id] = 0.50;
            }
          }
        }

        if (layoutName === 'atoll') {
          stampCastleTowerAt(0, 0, true);
        } else if (layoutName === 'moat') {
          stampCastleTowerAt(-0.92, 0, true);
          stampCastleTowerAt(0.92, 0, false);
          addFlagAtGrid(Math.round(SAND_N * 0.74), Math.round(SAND_N * 0.5), 0x38f2ff);
        }
        spawnBuriedTreasures();
        updateSandGeometry();

        if (announce) {
          const labels = { atoll: '环礁沙堡', moat: '双塔护城河', shoal: '绵延沙洲', flat: '平缓沙床' };
          playSandSound('tower');
          showToast(`已切换 3D 海滩布局：${labels[layoutName] || layoutName}（新宝藏已埋藏）`);
        }
      }

      function sculptSandAt(wx, wz) {
        const tool = state.sandTool;
        if (tool === 'off') return;
        if (tool === 'coral')return transplant(wx,wz);
        if (tool === 'tower') {
          stampCastleTowerAt(wx, wz, true);
          return;
        }
        const { gx, gz } = worldToGrid(wx, wz);
        const rad = BRUSH_RADII[state.sandBrushIdx] || 3.6;
        const iMin = Math.max(0, Math.floor(gx - rad));
        const iMax = Math.min(SAND_N - 1, Math.ceil(gx + rad));
        const jMin = Math.max(0, Math.floor(gz - rad));
        const jMax = Math.min(SAND_N - 1, Math.ceil(gz + rad));

        for (let iz = jMin; iz <= jMax; iz++) {
          for (let ix = iMin; ix <= iMax; ix++) {
            const d = Math.hypot(ix - gx, iz - gz);
            if (d > rad) continue;
            const falloff = Math.cos((d / rad) * Math.PI * 0.5);
            const id = sandIdx(ix, iz);
            if (tool === 'build') {
              const headroom = Math.max(0.05, 1 - sandH[id] / 1.72);
              sandH[id] = Math.min(1.68, sandH[id] + 0.055 * falloff * headroom);
              sandWet[id] = Math.min(1.0, sandWet[id] + 0.12 * falloff);
            } else if (tool === 'pack') {
              sandWet[id] = Math.min(1.0, sandWet[id] + 0.22 * falloff);
              if (ix > 0 && ix < SAND_N - 1 && iz > 0 && iz < SAND_N - 1) {
                const avg = (sandH[sandIdx(ix - 1, iz)] + sandH[sandIdx(ix + 1, iz)] + sandH[sandIdx(ix, iz - 1)] + sandH[sandIdx(ix, iz + 1)]) * 0.25;
                sandH[id] += (avg - sandH[id]) * 0.14 * falloff;
              }
            } else if (tool === 'dig') {
              sandH[id] = Math.max(0.08, sandH[id] - 0.068 * falloff);
              sandWet[id] = Math.max(0.15, sandWet[id] - 0.06 * falloff);
            }
          }
        }
        const sy = getSandYAt(wx, wz);
        spawnSparkles3D(wx, sy + 0.08, wz, tool === 'pack' ? 0x38f2ff : (tool === 'dig' ? 0xfb7185 : 0xfde68a), 3);
        if (tool === 'dig' && Math.random() < 0.35) spawnBubble3D(wx, sy + 0.05, wz);
        playSandSound(tool);
      }

      // =========================================================================
      // 5. 3D ANIMATED TRANSLUCENT WATER SURFACE + WAVE PHYSICS
      // =========================================================================
      const WATER_N = 26;
      const WATER_SIZE = TANK_W - 0.06;
      const waterDisp = new Float32Array(WATER_N * WATER_N);
      const waterVel = new Float32Array(WATER_N * WATER_N);

      const waterGeo = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, WATER_N - 1, WATER_N - 1);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshPhysicalMaterial({
        color: 0x1ee8ff,
        emissive: 0x062c42,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.22,
        roughness: 0.12,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      prismGroup.add(waterMesh);

      // Glowing 3D waterline rim around glass edges
      const rimPts = [];
      for (let i = 0; i < WATER_N * 4; i++) rimPts.push(new THREE.Vector3());
      const rimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);
      const rimMat = new THREE.LineBasicMaterial({ color: 0xb8fcff, transparent: true, opacity: 0.92 });
      const waterRimLine = new THREE.LineLoop(rimGeo, rimMat);
      prismGroup.add(waterRimLine);

      function getBaseWaterY() {
        return TANK_H * (state.waterFillPct / 100);
      }

      function getWaterSurfaceYAt(x, z) {
        const tiltRad = (state.currentTiltDeg * Math.PI) / 180;
        const clamped = Math.max(-0.62, Math.min(0.62, tiltRad));
        const slope = Math.tan(clamped);
        // Clockwise tilt (+deg, right down) -> local water surface rises on right (or tilts opposite rig so world stays flat!)
        // In Three.js, rotating rig by -tiltRad (clockwise from front) drops +X downward;
        // thus in local coordinates water surface must rise with +X: +x * slope!
        const baseY = getBaseWaterY() + x * slope;
        const gx = Math.max(0, Math.min(WATER_N - 1, Math.round(((x / WATER_SIZE) + 0.5) * (WATER_N - 1))));
        const gz = Math.max(0, Math.min(WATER_N - 1, Math.round(((z / WATER_SIZE) + 0.5) * (WATER_N - 1))));
        return Math.max(0.45, Math.min(TANK_H - 0.06, baseY + waterDisp[gz * WATER_N + gx]));
      }

      function splashWater3D(wx, wz, force = 0.22) {
        const cx = Math.round(((wx / WATER_SIZE) + 0.5) * (WATER_N - 1));
        const cz = Math.round(((wz / WATER_SIZE) + 0.5) * (WATER_N - 1));
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            const ix = cx + dx, iz = cz + dz;
            if (ix >= 0 && ix < WATER_N && iz >= 0 && iz < WATER_N) {
              const fall = Math.max(0, 1 - Math.hypot(dx, dz) / 2.6);
              waterVel[iz * WATER_N + ix] += force * fall;
            }
          }
        }
      }

      function updateWater3D() {
        const tiltPush = state.tiltVel * 0.015 + state.accelX * 0.012;
        for (let iz = 0; iz < WATER_N; iz++) {
          for (let ix = 0; ix < WATER_N; ix++) {
            const id = iz * WATER_N + ix;
            const d = waterDisp[id];
            // Spring restore + ambient gentle ripple
            const ambient = Math.sin(state.time * 2.2 + ix * 0.45 + iz * 0.35) * 0.0022;
            waterVel[id] += (-0.08 * d + ambient) - waterVel[id] * 0.055;
            if (Math.abs(tiltPush) > 0.0005) {
              const side = (ix / (WATER_N - 1)) - 0.5;
              waterVel[id] += side * tiltPush;
            }
          }
        }
        // 2D Wave propagation
        for (let iz = 0; iz < WATER_N; iz++) {
          for (let ix = 0; ix < WATER_N; ix++) {
            const id = iz * WATER_N + ix;
            let avg = 0, cnt = 0;
            if (ix > 0) { avg += waterDisp[id - 1]; cnt++; }
            if (ix < WATER_N - 1) { avg += waterDisp[id + 1]; cnt++; }
            if (iz > 0) { avg += waterDisp[id - WATER_N]; cnt++; }
            if (iz < WATER_N - 1) { avg += waterDisp[id + WATER_N]; cnt++; }
            waterVel[id] += (avg / cnt - waterDisp[id]) * 0.22;
          }
        }
        const tiltRad = (state.currentTiltDeg * Math.PI) / 180;
        const slope = Math.tan(Math.max(-0.62, Math.min(0.62, tiltRad)));
        const baseY = getBaseWaterY();
        const pos = waterGeo.attributes.position.array;

        for (let iz = 0; iz < WATER_N; iz++) {
          for (let ix = 0; ix < WATER_N; ix++) {
            const id = iz * WATER_N + ix;
            waterDisp[id] = Math.max(-0.32, Math.min(0.32, waterDisp[id] + waterVel[id]));
            const wx = ((ix / (WATER_N - 1)) - 0.5) * WATER_SIZE;
            pos[id * 3 + 1] = Math.max(0.45, Math.min(TANK_H - 0.06, baseY + wx * slope + waterDisp[id]));
          }
        }
        waterGeo.attributes.position.needsUpdate = true;
        waterGeo.computeVertexNormals();

        // Update glowing waterline rim around the 4 glass panes
        const rp = waterRimLine.geometry.attributes.position.array;
        const half = WATER_SIZE * 0.5;
        let ptr = 0;
        const pushPt = (x, y, z) => { rp[ptr++] = x; rp[ptr++] = y; rp[ptr++] = z; };
        for (let i = 0; i < WATER_N; i++) {
          const x = ((i / (WATER_N - 1)) - 0.5) * WATER_SIZE;
          pushPt(x, pos[( (WATER_N - 1) * WATER_N + i ) * 3 + 1], half);
        }
        for (let i = WATER_N - 1; i >= 0; i--) {
          const z = ((i / (WATER_N - 1)) - 0.5) * WATER_SIZE;
          pushPt(half, pos[( i * WATER_N + (WATER_N - 1) ) * 3 + 1], z);
        }
        for (let i = WATER_N - 1; i >= 0; i--) {
          const x = ((i / (WATER_N - 1)) - 0.5) * WATER_SIZE;
          pushPt(x, pos[i * 3 + 1], -half);
        }
        for (let i = 0; i < WATER_N; i++) {
          const z = ((i / (WATER_N - 1)) - 0.5) * WATER_SIZE;
          pushPt(-half, pos[( i * WATER_N ) * 3 + 1], z);
        }
        waterRimLine.geometry.attributes.position.needsUpdate = true;
      }

      // =========================================================================
      // 6. 3D AQUASCAPE (CORALS, SEAWEEDS, ANEMONES, BUBBLER) & CREATURES
      // =========================================================================
      const floraGroup = new THREE.Group();
      prismGroup.add(floraGroup);
      const seaweeds = [];

      function initFlora3D() {
        while (floraGroup.children.length > 0) floraGroup.remove(floraGroup.children[0]);
        seaweeds.length = 0;

        // Corner Oxygen Bubbler Stone
        const bubblerStone = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.22, 0.08, 12),
          new THREE.MeshStandardMaterial({ color: 0x38f2ff, emissive: 0x168099, emissiveIntensity: 0.7 })
        );
        bubblerStone.name = 'bubblerStone';
        floraGroup.add(bubblerStone);

        // Neon Seaweeds around perimeter
        const swCoords = [
          [-1.55, -1.4, 0x22d3ee], [-1.62, 0.85, 0x34d399], [-1.3, 1.55, 0x10b981],
          [1.52, -1.35, 0x38f2ff], [1.60, 0.65, 0xa855f7], [1.32, 1.52, 0x2dd4bf],
          [-0.8, -1.62, 0xf472b6], [0.75, -1.58, 0xfb923c]
        ];
        const reefRock=new THREE.IcosahedronGeometry(1,1);
        const rockMat=new THREE.MeshStandardMaterial({flatShading:true,roughness:.92});
        swCoords.forEach(([x, z, col], idx) => {
          const g = new THREE.Group();
          const high=z<0;
          const pink=idx===1||idx===4||idx===7;
          const leaf=new THREE.BufferGeometry(),v=[],cs=[],faces=[];
          const base=new THREE.Color(pink?0x982c70:0x045e70);
          for(let i=0;i<15;i++){
            const a=i*2.4+.49*idx, h=(high?1.38:.61)*(.55+.48*Math.sin(3.8*i+idx)**2);
            const lean=.095+.225*Math.cos(i*3.3)**2;
            const top=new THREE.Color(pink?(i%2?0xffceb2:0xf87177):(i%2?0x64f2c5:0xc7ef87));
            const offset=v.length/3;
            for(let k=0;k<=8;k++){
              const t=k/8,r=t*lean+.068*Math.sin(t*6+a)+.09*t*t;
              const w=(pink?.04:.078)*Math.pow(Math.sin(t*Math.PI),.6)+.003;
              const color=base.clone().lerp(top,t*t);
              for(const side of [-1,0,1]){
                const fold=r+(1-Math.abs(side))*.35*w;
                v.push(Math.cos(a)*fold-Math.sin(a)*w*side,t*h,Math.sin(a)*fold+Math.cos(a)*w*side);
                const light=1+.29*side;
                cs.push(color.r*light,color.g*light,color.b*light);
              }
              const q=offset+k*3;
              if(k)faces.push(q-3,q-2,q,q,q-2,q+1,q-2,q-1,q+1,q+1,q-1,q+2);
            }
          }
          leaf.setAttribute('position',new THREE.Float32BufferAttribute(v,3));leaf.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));
          leaf.setIndex(faces);leaf.computeVertexNormals();
          g.add(new THREE.Mesh(leaf,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide})));
          const groupRock=new THREE.InstancedMesh(reefRock,rockMat,13);
          const rockPose=new THREE.Object3D(),hue=new THREE.Color();
          for(let i=0;i<13;i++){
            const a=i*2.4+idx,r=i<4?.16+.042*i:.26+.096*Math.sin(i)**2;
            const rad=i<4?.115+.038*((idx+i)%3):.037+.031*Math.cos(i)**2;
            rockPose.position.set(Math.cos(a)*r,.01,Math.sin(a)*r);
            rockPose.rotation.set(.24*Math.cos(i),a,.25*Math.sin(i));
            rockPose.scale.set(rad*(i<4?1.36:1),rad*(high&&i<4?1.22:.66),rad);
            rockPose.updateMatrix();groupRock.setMatrixAt(i,rockPose.matrix);
            hue.setHex([0x376483,0x5598a2,0x365675,0x537394,0xcda79a,0x9dcdbf][i<4?(i+idx)%4:(idx+i)%6]);
            groupRock.setColorAt(i,hue);
          }
          groupRock.position.set(x,getSandYAt(x,z),z);floraGroup.add(groupRock);
          g.position.set(x, getSandYAt(x, z), z);
          floraGroup.add(g);
          seaweeds.push({ group: g, groupRock, x, z, phase: idx * 1.1 });
        });
      }

      // --- 3D Creatures ---
      // Build each colony as one mesh. Its roots track the deformable sand.
      const orchard=[];
      function plant(x,z,hue,age=.04){
        const verts=[],colors=[],indices=[];
        const shade=new THREE.Color([0xc53654,0x763dcd,0xc67123][hue]);
        const tip=new THREE.Color([0xffcba0,0xeec2ff,0xffec7d][hue]);
        const g=new THREE.BufferGeometry();
        function limb(origin,angle,len,w,level,spin){
          const end=origin.clone().add(new THREE.Vector3(Math.sin(angle)*Math.cos(spin),Math.cos(angle),Math.sin(angle)*Math.sin(spin)).multiplyScalar(len));
          const axis=end.clone().sub(origin).normalize();
          const u=axis.clone().cross(new THREE.Vector3(0,0,1)).normalize(),v=axis.clone().cross(u);
          const start=verts.length/3;
          for(let ring=0;ring<3;ring++)for(let n=0;n<6;n++){
            const th=n*Math.PI/3,r=w*[1,.69,level?.55:.025][ring];
            const p=origin.clone().lerp(end,[0,.77,1][ring]).addScaledVector(u,r*Math.sin(th)).addScaledVector(v,r*Math.cos(th));
            const c=shade.clone().lerp(tip,Math.min(1,p.y*1.4+(!level&&ring===2?.54:0)));
            verts.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);
            if(ring){
              const i=start+ring*6+n,j=start+ring*6+(n+1)%6;
              indices.push(i-6,i,j,j,j-6,i-6);
            }
          }
          if(level>0){
            limb(end,angle*.48-.51,len*.74,w*.74,level-1,spin+.26);
            limb(end,angle*.48+.67,len*.82,w*.69,level-1,spin-.53);
          }
        }
        for(let n=0;n<5;n++)limb(new THREE.Vector3(),n*.21-.42,.164+n*.019,.052,3,n*1.31+x+z);
        g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
        g.setIndex(indices);g.computeVertexNormals();
        const colony=new THREE.Mesh(g,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.6}));
        colony.rotation.y=x+z;prismGroup.add(colony);orchard.push({x,z,hue,age,colony});
      }
      function transplant(x,z){
        const idx=orchard.findIndex(p=>Math.hypot(x-p.x,z-p.z)<.29);
        if(idx>=0){
          const [{colony}]=orchard.splice(idx,1);
          prismGroup.remove(colony);colony.geometry.dispose();colony.material.dispose();showToast('已移走这簇珊瑚');
        }else{
          if(orchard.length>=16)return showToast('珊瑚已满，点现有珊瑚根部可移走');
          plant(x,z,orchard.length%3);spawnBubble3D(x,getSandYAt(x,z)+.15,z);
        }
        savePrefs();
      }
      const creaturesGroup = new THREE.Group();
      prismGroup.add(creaturesGroup);

      let fishes = [];
      let jellies = [];
      let manta = null;
      let crab = null;

      // Keep fine markings independent of the number of triangles on the body.
      const markings = new Map();
      function fishSkin(kind,bodyHex,accentHex){
        const key=[kind,bodyHex,accentHex].join('/');
        if(markings.has(key))return markings.get(key);
        const w=256,h=128,pixels=new Uint8Array(w*h*4);
        const ink=new THREE.Color(0x152947),trim=new THREE.Color(accentHex);
        const light=new THREE.Color(0xfff4d7),base=new THREE.Color(bodyHex),color=new THREE.Color();
        const blend=(v,edge)=>THREE.MathUtils.smoothstep(v,edge-.014,edge+.014);
        for(let j=0;j<h;j++){
          const lat=(j+.5)*Math.PI/h, y=-Math.cos(lat),radius=Math.sin(lat);
          for(let i=0;i<w;i++){
            const x=-Math.cos((i+.5)*Math.PI*2/w)*radius, at=(j*w+i)*4;
            color.copy(base);
            if(kind==='clown'){
              const d=Math.min(Math.abs(x-.38+.084*y-.045*y*y),Math.abs(x+.19+.135*Math.cos(y*3)),Math.abs(x+.79));
              color.lerp(ink,1-blend(d,.154)).lerp(trim,1-blend(d,.117));
            }else if(kind==='tang'){
              color.setHex(0x228bfa);
              const stripe=Math.abs(y-.21+.34*x-.26*Math.sin(4*x));
              color.lerp(ink,Math.max(1-blend(stripe,.14),blend(y,.31+.21*Math.sin(4*x))));
              color.lerp(trim,1-blend(x,-.72+.19*Math.abs(y)));
            }else if(kind==='koi'){
              color.lerp(trim,Math.max(blend(Math.sin(6*x+2*y)+Math.sin(3*y-4*x),.47),blend(x,.68)));
              color.lerp(ink,(1-blend(x,-.54))*blend(y,.075*Math.sin(x*14)));
            }else if(kind==='tetra'){
              color.lerp(x<.18?trim:ink,1-blend(y,.04-.14*x));
              color.lerp(light,(1-blend(Math.abs(y-.09+.14*x),.056))*.91);
            }else if(kind==='solar'){
              color.lerp(trim,blend(Math.sin(14*x+1.9*y),-.2)*.76);
              color.lerp(ink,1-blend(Math.hypot(x+.48,y-.34),.17));
              color.lerp(light,1-blend(Math.hypot(x+.48,y-.34),.071));
            }else{
              const d=Math.abs(y-.48*x+.14*Math.cos(x*5));
              color.lerp(trim,1-blend(d,.094));
              for(let k=0;k<4;k++)color.lerp(light,.94*(1-blend(Math.hypot(x+.49-k*.21,y-.18-k*.105),.059-.006*k)));
            }
            color.lerp(light,Math.max(0,-y-.21)*.92);
            color.multiplyScalar(1-.26*Math.max(0,y)**2).convertLinearToSRGB();
            pixels[at]=255*color.r;pixels[at+1]=255*color.g;pixels[at+2]=255*color.b;pixels[at+3]=255;
          }
        }
        const texture=new THREE.DataTexture(pixels,w,h);
        texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=true;
        texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
        texture.needsUpdate=true;markings.set(key,texture);return texture;
      }

      function createFishMesh(kind, bodyHex, accentHex) {
        const g=new THREE.Group(), tailPivot=new THREE.Group();
        const long=kind==='koi'||kind==='tetra', round=kind==='tang'||kind==='pink';
        const size=kind==='tetra'?.62:kind==='koi'?1.27:1;
        g.scale.setScalar(size);
        const finTint=kind==='clown'?0xff7720:accentHex;
        const bodyGeo=new THREE.SphereGeometry(.205,28,18);
        const body=new THREE.Mesh(bodyGeo,new THREE.MeshStandardMaterial({map:fishSkin(kind,bodyHex,accentHex),roughness:.48}));
        body.scale.set(1.55,long?.62:round?1.12:.87,.61);g.add(body);
        function fin(parent,x,y,z,len,w,tint,angle){
          const path=new THREE.Shape();path.moveTo(0,0);
          path.bezierCurveTo(-len*.25,w*.89,-len*.83,w*.45,-len,w);
          path.quadraticCurveTo(-len*.82,w*.13,-len*.42,-w*.14);path.lineTo(0,0);
          const mesh=new THREE.Mesh(new THREE.ShapeGeometry(path,6),new THREE.MeshBasicMaterial({color:tint,side:THREE.DoubleSide}));
          mesh.position.set(x,y,z);mesh.rotation.z=angle;parent.add(mesh);
        }
        tailPivot.position.x=-.246;g.add(tailPivot);
        for(const side of [-1,1]){
          fin(tailPivot,0,0,0,long?.32:.24,side*(round?.165:.146),finTint,0);
          fin(g,.079,0,.114*side,.195,-.108,finTint,.18);
          const eye=new THREE.Mesh(new THREE.SphereGeometry(.046,12,8),new THREE.MeshBasicMaterial({color:0x071628}));
          eye.position.set(.185,.035,.097*side);g.add(eye);
          const spark=new THREE.Mesh(new THREE.SphereGeometry(.015,7,6),new THREE.MeshBasicMaterial({color:0xffffff}));
          spark.position.set(.196,.051,.138*side);g.add(spark);
        }
        fin(g,.097,long?.084:.13,0,.29,long?.102:.164,finTint,0);
        return {group:g,tailPivot};
      }

      function createJellyMesh(scale = 1.0) {
        const g = new THREE.Group();
        const th = currentTheme();
        const bellMat = new THREE.MeshPhysicalMaterial({
          color: th.jellyColor,
          emissive: th.jellyColor,
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: 0.62,
          roughness: 0.15,
          side: THREE.DoubleSide
        });
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.22 * scale, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), bellMat);
        g.add(bell);
        const ring=new THREE.Mesh(new THREE.TorusGeometry(.21*scale,.012*scale,6,24),
          new THREE.MeshBasicMaterial({color:0xffd7fa}));
        ring.rotation.x=Math.PI/2;ring.position.y=-.028*scale;bell.add(ring);
        const heart=new THREE.Mesh(new THREE.SphereGeometry(.089*scale,10,7),new THREE.MeshBasicMaterial({color:0xffb5ed,transparent:true,opacity:.56}));
        heart.position.y=.04*scale;bell.add(heart);

        const tentacles = [];
        const tentMat = new THREE.MeshBasicMaterial({ color: th.jellyColor, transparent: true, opacity: 0.65 });
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * scale, 0.004 * scale, 0.36 * scale, 5), tentMat);
          tMesh.position.set(Math.cos(ang) * 0.11 * scale, -0.18 * scale, Math.sin(ang) * 0.11 * scale);
          g.add(tMesh);
          tentacles.push(tMesh);
        }
        return { group: g, bell, tentacles };
      }

      function createMantaMesh(){
        const group=new THREE.Group();
        const mat=new THREE.MeshStandardMaterial({color:currentTheme().mantaColor,
          emissive:currentTheme().mantaColor,emissiveIntensity:.14,roughness:.56,side:THREE.DoubleSide});
        const white=new THREE.MeshBasicMaterial({color:0xc9fff7});
        const ink=new THREE.MeshStandardMaterial({color:0x113456,roughness:.31});
        function oval(parent,material,x,y,z,rx,ry,rz){
          const m=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),material);
          m.position.set(x,y,z);m.scale.set(rx,ry,rz);parent.add(m);return m;
        }
        oval(group,ink,.015,0,0,.255,.097,.202);
        oval(group,white,.034,-.044,0,.236,.064,.19);
        const wings=[];
        for(const side of [-1,1]){
          const shape=new THREE.Shape();
          shape.moveTo(.22,0);shape.bezierCurveTo(.17,.17,.04,.40,-.16,.57);
          shape.bezierCurveTo(-.11,.37,-.13,.18,-.31,.03);shape.lineTo(.22,0);
          const wing=new THREE.Mesh(new THREE.ShapeGeometry(shape,13),mat);
          wing.scale.y=side;wing.position.z=.055*side;group.add(wing);wings.push(wing);
          for(let i=0;i<4;i++)oval(wing,white,.052-.047*i,side*(.11+.081*i),-.012,.036-i*.005,.015,.012);
          oval(group,ink,.179,.041,side*.126,.062,.044,.046);
          oval(group,white,.201,.064,side*.150,.014,.014,.014);
          const horn=oval(group,mat,.245,-.008,.102*side,.10,.029,.031);horn.rotation.z=.26;
        }
        const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.18,0,0),new THREE.Vector3(-.39,.014,0),new THREE.Vector3(-.62,.123,0)]);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(curve,9,.012,6),ink));
        return {group,wingL:wings[0],wingR:wings[1]};
      }

      function createCrabMesh() {
        const g = new THREE.Group();
        const col = currentTheme().crabColor;
        const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.35 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mat);
        body.scale.set(1.25, 0.65, 1.0);
        body.position.y = 0.09;
        g.add(body);

        const clawL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mat);
        clawL.position.set(-0.18, 0.14, 0.11);
        const clawR = clawL.clone();
        clawR.position.x = 0.18;
        g.add(clawL, clawR);

        const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const eL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
        eL.position.set(-0.055, 0.17, 0.09);
        const eR = eL.clone();
        eR.position.x = 0.055;
        g.add(eL, eR);
        for(const side of [-1,1]){
          const iris=new THREE.Mesh(new THREE.SphereGeometry(.013,8,6),new THREE.MeshBasicMaterial({color:0x24203c}));
          iris.position.set(.055*side,.174,.11);g.add(iris);
          for(let k=0;k<3;k++){
            const leg=new THREE.Mesh(new THREE.CylinderGeometry(.011,.019,.125,6),mat);
            leg.rotation.z=side*.94;leg.position.set(side*(.17+k*.008),.051,k*.064-.09);g.add(leg);
          }
        }
        return { group: g, clawL, clawR };
      }

      function updateEcoCount() {
        ecoCountEl.textContent = fishes.length + jellies.length + (manta ? 1 : 0) + (crab ? 1 : 0);
      }

      function createDefaultCreatures() {
        creaturesGroup.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});creaturesGroup.clear();
        fishes = [];
        jellies = [];

        const specs = [
          { kind: 'clown', body: 0xff8c2a, accent: 0xffffff, x: -1.22, y: 2.16, z: 0.46, cruise: .008 },
          { kind: 'tang', body: 0x22d3ee, accent: 0xffe64d, x: 1.18, y: 2.28, z: -.36, cruise: -.009 },
          { kind: 'pink', body: 0xff5ca8, accent: 0xfef08a, x: -.82, y: 1.49, z: .88, cruise: .012 }
        ];
        specs.forEach((sp) => {
          const { group, tailPivot } = createFishMesh(sp.kind, sp.body, sp.accent);
          group.position.set(sp.x, sp.y, sp.z);
          creaturesGroup.add(group);
          fishes.push({
            kind: sp.kind, group, tailPivot,
            x: sp.x, y: sp.y, z: sp.z,
            vx: sp.cruise,
            vy: 0, vz: (Math.random() - 0.5) * 0.012,
            tailPhase: Math.random() * 6,
            scared: 0,
            preferredY: sp.y
          });
        });

        // 1 Jellyfish
        const jm = createJellyMesh(1.0);
        jm.group.position.set(-.48, 1.95, -1.06);
        creaturesGroup.add(jm.group);
        jellies.push({
          ...jm, x: -.48, y: 1.95, z: -1.06,
          vx: 0.004, vy: 0.002, vz: 0.003,
          pulsePhase: 0, scared: 0
        });

        // 1 Manta Ray
        const mm = createMantaMesh();
        mm.group.position.set(.82, 1.26, .78);
        creaturesGroup.add(mm.group);
        manta = { ...mm, x: .82, y: 1.26, z: .78, vx: .007, vy: 0, vz: -.006, wingPhase: 0, scared: 0 };

        // 1 Crab
        const cm = createCrabMesh();
        const cx = 0.2, cz = 0.85;
        cm.group.position.set(cx, getSandYAt(cx, cz), cz);
        creaturesGroup.add(cm.group);
        crab = { ...cm, x: cx, z: cz, vx: 0.006, vz: 0.003, clawWave: 0 };

        updateEcoCount();
      }

      function addNeonTetraSchool() {
        if (fishes.length >= 18) {
          showToast('鱼缸生物已经很热闹啦（上限 18 条鱼）');
          return;
        }
        const toAdd = Math.min(5, 18 - fishes.length);
        for (let i = 0; i < toAdd; i++) {
          const { group, tailPivot } = createFishMesh('tetra', 0x00f5ff, 0xff2e63);
          const x = (Math.random() - 0.5) * 1.8;
          const y = 1.6 + Math.random() * 0.7;
          const z = (Math.random() - 0.5) * 1.8;
          group.position.set(x, y, z);
          creaturesGroup.add(group);
          fishes.push({
            kind: 'tetra', group, tailPivot, x, y, z,
            vx: 0.02, vy: 0, vz: (Math.random() - 0.5) * 0.015,
            tailPhase: Math.random() * 6, scared: 0, preferredY: 1.85
          });
        }
        playChimeSound();
        spawnSparkles3D(0, 1.9, 0, 0x38f2ff, 12);
        updateEcoCount();
        showToast(`已放生 ${toAdd} 条 3D 霓虹灯鱼（自动群游）`);
      }

      function addCyberKoi(rare=false) {
        if (!rare && fishes.length >= 18) {
          showToast('鱼缸生物已经很热闹啦（上限 18 条鱼）');
          return;
        }
        const { group, tailPivot } = rare?createFishMesh('solar',0xffbe37,0xa5284d):createFishMesh('koi', 0xfff5ee, 0xff4757);
        const x = (Math.random() - 0.5) * 1.4;
        const y = 1.9;
        const z = (Math.random() - 0.5) * 1.4;
        group.position.set(x, y, z);
        creaturesGroup.add(group);
        fishes.push({
          kind: rare?'solar':'koi', group, tailPivot, x, y, z,
          vx: 0.013, vy: 0, vz: 0.008,
          tailPhase: Math.random() * 6, scared: 0, preferredY: 1.9
        });
        playChimeSound();
        spawnSparkles3D(x, y, z, 0xff6b6b, 10);
        updateEcoCount();
        showToast('已放生一条 3D 电子锦鲤');
      }

      function addJellyfish() {
        if (jellies.length >= 4) {
          showToast('水母数量已达上限（4 只）');
          return;
        }
        const jm = createJellyMesh(0.85 + Math.random() * 0.25);
        const x = (Math.random() - 0.5) * 2.0;
        const y = 2.0;
        const z = (Math.random() - 0.5) * 2.0;
        jm.group.position.set(x, y, z);
        creaturesGroup.add(jm.group);
        jellies.push({
          ...jm, x, y, z, vx: 0.003, vy: 0.002, vz: -0.003,
          pulsePhase: Math.random() * 6, scared: 0
        });
        playBubbleSound(560);
        spawnSparkles3D(x, y, z, currentTheme().jellyColor, 10);
        updateEcoCount();
        showToast('已新增一只 3D 荧光水母');
      }

      // --- 3D Particles: Bubbles, Foods, Sparkles ---
      const fxGroup = new THREE.Group();
      prismGroup.add(fxGroup);

      const bubbles3D = [];
      const foods3D = [];
      const sparkles3D = [];

      const bubbleGeo = new THREE.SphereGeometry(0.045, 8, 8);
      const bubbleMat = new THREE.MeshPhysicalMaterial({
        color: 0xcffafe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.62,
        roughness: 0.08
      });

      const foodGeo = new THREE.SphereGeometry(0.042, 7, 7);
      const foodMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

      function spawnBubble3D(x, y, z, scale = 1.0) {
        if (bubbles3D.length > 56) return;
        const m = new THREE.Mesh(bubbleGeo, bubbleMat);
        m.scale.setScalar(scale * (0.65 + Math.random() * 0.7));
        m.position.set(x, y, z);
        fxGroup.add(m);
        bubbles3D.push({ mesh: m, x, y, z, vy: 0.016 + Math.random() * 0.014, wobble: Math.random() * 6 });
      }

      const mote=new THREE.SphereGeometry(.032,6,6);
      function spawnSparkles3D(x, y, z, colorHex, count = 10) {
        const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
        const geo = mote;
        for (let i = 0; i < count; i++) {
          if (sparkles3D.length > 70) break;
          const m = new THREE.Mesh(geo, mat.clone());
          m.position.set(x, y, z);
          fxGroup.add(m);
          sparkles3D.push({
            mesh: m,
            vx: (Math.random() - 0.5) * 0.06,
            vy: (Math.random() - 0.3) * 0.06,
            vz: (Math.random() - 0.5) * 0.06,
            life: 1.0
          });
        }
      }

      function triggerFeed() {
        playBubbleSound(620);
        for (let i = 0; i < 6; i++) {
          if (foods3D.length >= 24) break;
          const x = (Math.random() - 0.5) * 2.6;
          const z = (Math.random() - 0.5) * 2.6;
          const y = getWaterSurfaceYAt(x, z) - 0.05;
          const m = new THREE.Mesh(foodGeo, foodMat);
          m.position.set(x, y, z);
          fxGroup.add(m);
          foods3D.push({ mesh: m, x, y, z, vy: -0.011 - Math.random() * 0.006, onSand: false });
          splashWater3D(x, z, -0.05);
        }
      }

      function triggerShake(intensity = 1.0) {
        playSloshSound();
        state.accelX = (Math.random() > 0.5 ? 1 : -1) * 3.8 * intensity;
        state.accelMag = Math.min(3.5, 1.8 * intensity);
        for (let i = 0; i < 5; i++) {
          splashWater3D((Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 0.36 * intensity);
        }
        for (const f of fishes) {
          f.scared = Math.min(1, f.scared + 0.85);
          f.vx += (Math.random() - 0.5) * 0.06;
          f.vz += (Math.random() - 0.5) * 0.06;
        }
        for (const j of jellies) j.scared = 1;
        if (manta) manta.scared = 1;
      }

      function triggerTidalSurge() {
        state.tidalSurgeFrames = 140;
        playSloshSound();
        showToast('🌊 3D 三连潮汐涌入！看看你的湿沙堡垒能不能扛住海浪');
      }

      function triggerTapAt(wx, wy, wz) {
        // Check Crab tap
        if (crab && Math.hypot(wx - crab.x, wz - crab.z) < 0.45 && Math.abs(wy - getSandYAt(crab.x, crab.z)) < 0.5) {
          crab.clawWave = 1.5;
          crab.vx = (Math.random() > 0.5 ? 1 : -1) * 0.032;
          crab.vz = (Math.random() - 0.5) * 0.025;
          playChimeSound();
          spawnSparkles3D(crab.x, getSandYAt(crab.x, crab.z) + 0.15, crab.z, currentTheme().crabColor, 12);
          spawnBubble3D(crab.x, getSandYAt(crab.x, crab.z) + 0.2, crab.z, 1.2);
          return;
        }
        // Check Unearthed Treasure tap
        for (const tr of buriedTreasures) {
          if (!tr.found) continue;
          if (Math.hypot(wx - tr.x, wz - tr.z) < 0.45) {
            tr.popPhase = 0.05;
            playChimeSound();
            spawnSparkles3D(tr.x, getSandYAt(tr.x, tr.z) + 0.2, tr.z, tr.color, 14);
            return;
          }
        }
        playTapSound();
        splashWater3D(wx, wz, 0.28);
        spawnSparkles3D(wx, wy, wz, currentTheme().waterRim, 10);
        for (let i = 0; i < 4; i++) {
          spawnBubble3D(wx + (Math.random() - 0.5) * 0.4, wy, wz + (Math.random() - 0.5) * 0.4);
        }
        for (const f of fishes) {
          const dx = f.x - wx, dy = f.y - wy, dz = f.z - wz;
          const d = Math.hypot(dx, dy, dz) || 1;
          if (d < 2.2) {
            f.scared = 1.0;
            f.vx += (dx / d) * 0.045;
            f.vy += (dy / d) * 0.03;
            f.vz += (dz / d) * 0.045;
          }
        }
      }

      // =========================================================================
      // 7. 3D WATER-SAND PHYSICS & MAIN SIMULATION LOOP
      // =========================================================================
      function updateSandPhysics3D(gravX) {
        let dirty = false;

        // 1. 4-neighbor Angle-of-Repose Slumping (wet-compacted walls hold steep; dry sand slumps!)
        for (let iz = 0; iz < SAND_N; iz++) {
          for (let ix = 0; ix < SAND_N; ix++) {
            const id = sandIdx(ix, iz);
            const h0 = sandH[id];
            const w0 = sandWet[id];
            // Check right neighbor (+X) and down neighbor (+Z)
            if (ix < SAND_N - 1) {
              const idR = id + 1;
              const avgW = (w0 + sandWet[idR]) * 0.5;
              const maxSlope = 0.032 + avgW * 0.165;
              const tiltBias = gravX * 0.042 * (1 - avgW * 0.72);
              const diff = (h0 - sandH[idR]) + tiltBias;
              if (Math.abs(diff) > maxSlope) {
                const flow = (Math.abs(diff) - maxSlope) * (0.20 - avgW * 0.12) * Math.sign(diff);
                const n0 = h0 - flow, n1 = sandH[idR] + flow;
                if (n0 >= 0.08 && n1 >= 0.08 && n0 <= 1.72 && n1 <= 1.72) {
                  sandH[id] = n0;
                  sandH[idR] = n1;
                  dirty = true;
                }
              }
            }
            if (iz < SAND_N - 1) {
              const idD = id + SAND_N;
              const avgW = (w0 + sandWet[idD]) * 0.5;
              const maxSlope = 0.032 + avgW * 0.165;
              const diff = sandH[id] - sandH[idD];
              if (Math.abs(diff) > maxSlope) {
                const flow = (Math.abs(diff) - maxSlope) * (0.20 - avgW * 0.12) * Math.sign(diff);
                const n0 = sandH[id] - flow, n1 = sandH[idD] + flow;
                if (n0 >= 0.08 && n1 >= 0.08 && n0 <= 1.72 && n1 <= 1.72) {
                  sandH[id] = n0;
                  sandH[idD] = n1;
                  dirty = true;
                }
              }
            }
          }
        }

        // 2. Wave & Tidal Surge Erosion
        const stress = Math.abs(state.accelX) * 0.35 + Math.abs(state.tiltVel) * 0.18 + (state.tidalSurgeFrames > 0 ? 1.15 : 0);
        if (stress > 0.38) {
          for (let iz = 1; iz < SAND_N - 1; iz++) {
            for (let ix = 1; ix < SAND_N - 1; ix++) {
              const id = sandIdx(ix, iz);
              const avgN = (sandH[id - 1] + sandH[id + 1] + sandH[id - SAND_N] + sandH[id + SAND_N]) * 0.25;
              const peak = sandH[id] - avgN;
              if (peak > 0.008) {
                const resist = 1 - sandWet[id] * 0.75;
                const erode = Math.min(peak * 0.35, stress * 0.0022 * resist);
                sandH[id] = Math.max(0.08, sandH[id] - erode);
                sandH[id - 1] += erode * 0.25;
                sandH[id + 1] += erode * 0.25;
                sandH[id - SAND_N] += erode * 0.25;
                sandH[id + SAND_N] += erode * 0.25;
                sandWet[id] = Math.max(0.25, sandWet[id] - stress * 0.0014);
                dirty = true;
              }
            }
          }
        }

        // 3. Update flags height & wave flutter
        for (let k = sandFlags.length - 1; k >= 0; k--) {
          const fl = sandFlags[k];
          const h = sandH[sandIdx(fl.ix, fl.iz)];
          if (h < 0.26) {
            flagsGroup.remove(fl.group);
            sandFlags.splice(k, 1);
          } else {
            fl.group.position.y = h;
            fl.flagMesh.rotation.y = Math.sin(state.time * 6.5 + fl.phase) * 0.38;
          }
        }

        // 4. Update Buried Treasures discovery & animation
        if (treasureGraceFrames > 0) treasureGraceFrames--;
        for (const tr of buriedTreasures) {
          const surf = sandH[sandIdx(tr.ix, tr.iz)];
          if (!tr.found) {
            tr.hintRing.visible = true;
            tr.hintRing.position.set(tr.x, surf + 0.025, tr.z);
            const pulse = 0.75 + 0.45 * Math.sin(state.time * 4 + tr.ix);
            tr.hintRing.scale.setScalar(pulse);
            tr.hintRing.material.opacity = 0.22 + 0.28 * (0.5 + 0.5 * Math.sin(state.time * 4 + tr.ix));
            if (treasureGraceFrames === 0 && surf <= tr.baseH + 0.045) {
              tr.found = true;
              tr.popPhase = 0.01;
              tr.mesh.visible = true;
              tr.hintRing.visible = false;
              playChimeSound();
              spawnSparkles3D(tr.x, surf + 0.15, tr.z, tr.color, 16);
              spawnBubble3D(tr.x, surf + 0.18, tr.z, 1.3);
              updateTreasureCounterUI();
              const found = buriedTreasures.filter((t) => t.found).length;
              showToast(`发掘 3D 隐藏宝藏：${tr.icon} ${tr.name} (${found}/${buriedTreasures.length})`);
            }
          } else {
            tr.popPhase = Math.min(1, tr.popPhase + 0.05);
            const lift = (1 - tr.popPhase) * 0.45;
            tr.mesh.position.set(tr.x, surf + 0.14 + lift + Math.sin(state.time * 2.8 + tr.ix) * 0.04, tr.z);
            tr.mesh.rotation.y += 0.028;
            tr.mesh.rotation.x += 0.012;
          }
        }

        // Always update sand geometry for live animated caustic shimmer
        updateSandGeometry();
        return dirty;
      }

      function updateThemeVisuals() {
        const th = currentTheme();
        waterMat.color.setHex(th.waterColor);
        abyss.uniforms.lagoon.value.setHex(th.waterColor);
        rimMat.color.setHex(th.waterRim);
        edgeMat.color.setHex(th.edgeColor);
        for (const j of jellies) {
          j.bell.material.color.setHex(th.jellyColor);
          j.bell.material.emissive.setHex(th.jellyColor);
        }
        if (manta) {
          manta.wingL.material.color.setHex(th.mantaColor);
          manta.wingL.material.emissive.setHex(th.mantaColor);
        }
        if (crab) {
          crab.group.children[0].material.color.setHex(th.crabColor);
          crab.group.children[0].material.emissive.setHex(th.crabColor);
        }
        lastClockSec = -1;
        updateClockTexture();
      }

      function setLedRgb(r, g, b) {
        state.ledRgb = [r, g, b];
        const isOff = r === 0 && g === 0 && b === 0;
        const hex = isOff ? 0x000000 : ((r << 16) | (g << 8) | b);
        ledMat.color.setHex(hex);
        ledMat.opacity = isOff ? 0.04 : 0.88;
        ledPointLight.color.setHex(hex);
        underGlowLight.color.setHex(hex);
        brandDot.style.background = isOff ? '#38f2ff' : `rgb(${r},${g},${b})`;
        brandDot.style.boxShadow = isOff ? '0 0 12px #38f2ff' : `0 0 12px rgb(${r},${g},${b})`;
      }

      function syncControlUI() {
        btnTheme.textContent = '水色 · '+currentTheme().name;
        document.getElementById('reefName').textContent=currentTheme().name;
        appRoot.dataset.reef=state.themeIndex;
        btnClock.classList.toggle('active', state.showClock);
        btnBubbler.classList.toggle('active', state.bubblerOn);
        btnSound.classList.toggle('active', state.soundOn);
        btnSound.textContent = state.soundOn ? '🔊 音效' : '🔇 静音';
        waterLevelSlider.value = String(state.waterFillPct);
        waterLevelVal.textContent = `${state.waterFillPct}%`;
        setLedRgb(state.ledRgb[0], state.ledRgb[1], state.ledRgb[2]);
        const rgbKey = state.ledRgb.join(',');
        swatches.forEach((s) => s.classList.toggle('active', s.dataset.rgb === rgbKey));
        updateThemeVisuals();
      }

      function updateScene() {
        state.time += 1/60;
        abyss.uniforms.pulse.value=TideGame.reduced?0:state.time;
        abyss.uniforms.surface.value=getBaseWaterY();
        plankton.position.y=TideGame.reduced?0:.08*Math.sin(state.time*.55);
        plankton.scale.y=getBaseWaterY()/2.61;

        // Smooth IMU / Slider tilt
        const prevTilt = state.currentTiltDeg;
        state.currentTiltDeg += (state.targetTiltDeg - state.currentTiltDeg) * 0.14;
        state.tiltVel = state.currentTiltDeg - prevTilt;
        state.accelX *= 0.89;
        state.accelMag *= 0.91;

        // Rotate hardwareRig in desktop simulation mode (1:1 clockwise = -Z rotation in Three.js)
        const tiltRad = (state.currentTiltDeg * Math.PI) / 180;
        if (!state.pureMode && !state.gyroActive) {
          hardwareRig.rotation.z = -tiltRad;
        } else {
          hardwareRig.rotation.z = 0;
        }

        // Pure mode hides white base & zooms camera gently into the prism
        baseGroup.visible = !state.pureMode;
        const targetDist = (state.pureMode ? Math.min(state.targetDist, 6.4) : state.targetDist) * Math.max(1,1.025 / camera.aspect);
        state.camYaw += (state.targetYaw - state.camYaw) * 0.12;
        state.camPitch += (state.targetPitch - state.camPitch) * 0.12;
        state.camDist += (targetDist - state.camDist) * 0.12;

        const lookY = state.pureMode ? 1.65 : 1.23;
        camera.position.set(
          Math.sin(state.camYaw) * Math.cos(state.camPitch) * state.camDist,
          lookY + Math.sin(state.camPitch) * state.camDist,
          Math.cos(state.camYaw) * Math.cos(state.camPitch) * state.camDist
        );
        camera.lookAt(0, lookY, 0);

        // Breathing LED intensity
        const isLedOff = state.ledRgb[0] === 0 && state.ledRgb[1] === 0 && state.ledRgb[2] === 0;
        const breath = 0.65 + 0.35 * Math.sin(state.time * 2.1);
        ledPointLight.intensity = isLedOff ? 0 : 0.95 * breath;
        underGlowLight.intensity = isLedOff ? 0 : 0.42 * breath;
        ledMat.opacity = isLedOff ? 0.04 : (0.55 + 0.38 * breath);

        valTilt.textContent = `${state.currentTiltDeg.toFixed(1)}°`;
        valAccel.textContent = `${state.accelMag.toFixed(2)}G`;

        // Rolling 3-wave tidal surge
        if (state.tidalSurgeFrames > 0) {
          state.tidalSurgeFrames--;
          const ph = (140 - state.tidalSurgeFrames) * 0.14;
          const waveX = Math.sin(ph) * 1.5;
          state.accelX += Math.cos(ph) * 0.35;
          if (state.tidalSurgeFrames % 7 === 0) {
            splashWater3D(waveX, (Math.random() - 0.5) * 2.0, 0.25 * Math.cos(ph));
          }
          if (state.tidalSurgeFrames === 95 || state.tidalSurgeFrames === 48) playSloshSound();
        }

        const gravX = Math.sin(tiltRad);
        updateWater3D();
        updateSandPhysics3D(gravX);
        settlePrizes();
        updateClockTexture();

        // Anchor flora & bubbler onto sculpted 3D sand
        const bubblerStone = floraGroup.getObjectByName('bubblerStone');
        if (bubblerStone) {
          bubblerStone.visible = state.bubblerOn;
          const bx = 1.45, bz = -1.35;
          bubblerStone.position.set(bx, getSandYAt(bx, bz) + 0.03, bz);
          if (state.bubblerOn && Math.random() < 0.22) {
            spawnBubble3D(bx + (Math.random() - 0.5) * 0.16, getSandYAt(bx, bz) + 0.1, bz + (Math.random() - 0.5) * 0.16, 0.85);
          }
        }
        for(const c of orchard){
          c.age=Math.min(1,c.age+.00043);const y=getSandYAt(c.x,c.z);
          c.colony.position.set(c.x,y-.026,c.z);
          c.colony.scale.setScalar(Math.max(.08,Math.min(.17+.9*c.age,(getBaseWaterY()-y)*1.22)));
        }
        for (const sw of seaweeds) {
          sw.group.position.y = getSandYAt(sw.x, sw.z) - 0.02;
          sw.groupRock.position.y=sw.group.position.y;
          sw.group.rotation.z = Math.sin(state.time * 1.8 + sw.phase) * 0.12 - gravX * 0.28;
          sw.group.rotation.x = Math.cos(state.time * 1.4 + sw.phase) * 0.08;
        }

        if (state.ambienceOn && state.soundOn && Math.random() < 0.008) {
          playBubbleSound(340 + Math.random() * 240);
        }

        // Update 3D Bubbles
        if (Math.random() < 0.05) {
          const rx = (Math.random() - 0.5) * 3.0;
          const rz = (Math.random() - 0.5) * 3.0;
          spawnBubble3D(rx, getSandYAt(rx, rz) + 0.06, rz, 0.7);
        }
        for (let i = bubbles3D.length - 1; i >= 0; i--) {
          const b = bubbles3D[i];
          b.wobble += 0.09;
          b.x += Math.sin(b.wobble) * 0.004 - gravX * 0.008;
          b.z += Math.cos(b.wobble * 0.8) * 0.004;
          b.y += b.vy;
          b.mesh.position.set(b.x, b.y, b.z);
          if (b.y >= getWaterSurfaceYAt(b.x, b.z) - 0.03) {
            fxGroup.remove(b.mesh);
            bubbles3D.splice(i, 1);
          }
        }

        // Update 3D Foods
        for (let i = foods3D.length - 1; i >= 0; i--) {
          const p = foods3D[i];
          const sy = getSandYAt(p.x, p.z) + 0.04;
          if (!p.onSand) {
            p.x = Math.max(-1.8, Math.min(1.8, p.x + gravX * 0.006));
            p.y += p.vy;
            if (p.y <= sy) {
              p.y = sy;
              p.onSand = true;
            }
          } else {
            p.y = sy;
          }
          p.mesh.position.set(p.x, p.y, p.z);
        }

        // Update 3D Sparkles
        for (let i = sparkles3D.length - 1; i >= 0; i--) {
          const sp = sparkles3D[i];
          sp.mesh.position.x += sp.vx;
          sp.mesh.position.y += sp.vy;
          sp.mesh.position.z += sp.vz;
          sp.vx *= 0.94; sp.vy *= 0.94; sp.vz *= 0.94;
          sp.life -= 0.032;
          sp.mesh.material.opacity = Math.max(0, sp.life);
          if (sp.life <= 0) {
            fxGroup.remove(sp.mesh);sp.mesh.material.dispose();
            sparkles3D.splice(i, 1);
          }
        }

        // Update 3D Fishes (strictly bounded between tilted water surface and sculpted 3D sandcastle!)
        for (const f of fishes) {
          f.scared = Math.max(0, f.scared - 0.015);
          f.tailPhase += (f.kind === 'tetra' ? 0.28 : 0.2) + f.scared * 0.28;
          f.tailPivot.rotation.y = Math.sin(f.tailPhase) * (0.60 + f.scared * 0.35);

          // Boids schooling for Neon Tetras
          if (f.kind === 'tetra' && f.scared < 0.2) {
            let cx = 0, cy = 0, cz = 0, cnt = 0;
            for (const o of fishes) {
              if (o === f || o.kind !== 'tetra') continue;
              const d = Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z);
              if (d > 0 && d < 1.2) {
                cx += o.x; cy += o.y; cz += o.z; cnt++;
                if (d < 0.35) {
                  f.vx -= (o.x - f.x) * 0.004;
                  f.vz -= (o.z - f.z) * 0.004;
                }
              }
            }
            if (cnt > 0) {
              f.vx += (cx / cnt - f.x) * 0.0008;
              f.vy += (cy / cnt - f.y) * 0.0008;
              f.vz += (cz / cnt - f.z) * 0.0008;
            }
          }

          // Seek floating food
          let targetFood = null, minD = 999;
          if (foods3D.length > 0 && f.scared < 0.2) {
            for (const p of foods3D) {
              if (p.onSand) continue;
              const d = Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z);
              if (d < minD) { minD = d; targetFood = p; }
            }
          }
          if (targetFood) {
            const dx = targetFood.x - f.x, dy = targetFood.y - f.y, dz = targetFood.z - f.z;
            const d = Math.hypot(dx, dy, dz) || 1;
            f.vx += (dx / d) * 0.003;
            f.vy += (dy / d) * 0.003;
            f.vz += (dz / d) * 0.003;
            if (d < 0.22) {
              fxGroup.remove(targetFood.mesh);
              foods3D.splice(foods3D.indexOf(targetFood), 1);
              meal();
              playChimeSound();
              spawnSparkles3D(f.x, f.y, f.z, 0xfef08a, 8);
              spawnBubble3D(f.x, f.y + 0.08, f.z, 0.8);
            }
          } else {
            f.vx += (Math.random() - 0.5) * 0.0014 + gravX * 0.0008;
            f.vz += (Math.random() - 0.5) * 0.0014;
            const surfY = getWaterSurfaceYAt(f.x, f.z) - 0.28;
            const sandFloor = getSandYAt(f.x, f.z) + 0.30;
            const desiredY = Math.max(sandFloor, Math.min(surfY, f.preferredY+.14*Math.sin(.94*state.time+f.tailPhase)));
            f.vy += (desiredY - f.y) * 0.002 + (Math.random() - 0.5) * 0.0008;
          }

          for(const o of fishes){
            if(o===f)continue;
            const dx=f.x-o.x,dy=f.y-o.y,dz=f.z-o.z;
            const dist=Math.hypot(dx,dy,dz)||.01;
            const span=o.kind==='tetra'&&f.kind==='tetra'?.41:.78;
            if(dist<span){
              const k=(span-dist)*(targetFood?.002:.009)/dist;
              f.vx+=dx*k;f.vy+=dy*k;f.vz+=dz*k;
            }
          }
          f.vy*=.965;
          const maxSpd = (f.kind === 'tetra' ? 0.026 : targetFood ? 0.021 : 0.016) + f.scared * 0.045;
          const spd = Math.hypot(f.vx, f.vy, f.vz);
          if (spd > maxSpd) {
            f.vx = (f.vx / spd) * maxSpd;
            f.vy = (f.vy / spd) * maxSpd;
            f.vz = (f.vz / spd) * maxSpd;
          }
          f.x += f.vx; f.y += f.vy; f.z += f.vz;

          const pad = f.kind==='koi'?1.32:f.kind==='tetra'?1.66:1.52;
          if (f.x < -pad) { f.x = -pad; f.vx = Math.abs(f.vx) + 0.005; }
          if (f.x > pad) { f.x = pad; f.vx = -Math.abs(f.vx) - 0.005; }
          if (f.z < -pad) { f.z = -pad; f.vz = Math.abs(f.vz) + 0.005; }
          if (f.z > pad) { f.z = pad; f.vz = -Math.abs(f.vz) - 0.005; }
          const maxY = getWaterSurfaceYAt(f.x, f.z) - 0.22;
          const minY = Math.min(maxY - 0.1, getSandYAt(f.x, f.z) + 0.26);
          if (f.y > maxY) { f.y = maxY; f.vy = -Math.abs(f.vy) - 0.003; }
          if (f.y < minY) { f.y = minY; f.vy = Math.abs(f.vy) + 0.004; }

          f.group.position.set(f.x, f.y, f.z);
          const yaw = Math.atan2(-f.vz, f.vx);
          f.group.rotation.y += Math.atan2(Math.sin(yaw-f.group.rotation.y),Math.cos(yaw-f.group.rotation.y))*.22;
          f.group.rotation.z = Math.max(-0.35, Math.min(0.35, f.vy * 12));
        }

        // Update 3D Jellyfish
        for (const j of jellies) {
          j.scared = Math.max(0, j.scared - 0.015);
          j.pulsePhase += 0.06 + j.scared * 0.04;
          const p = Math.sin(j.pulsePhase);
          j.bell.scale.set(1 - p * 0.14, 1 + p * 0.16, 1 - p * 0.14);
          if (p > 0.8) j.vy += 0.0022;
          j.vy -= 0.0005;
          j.vx = j.vx * 0.98 + (Math.random() - 0.5) * 0.0006;
          j.vz = j.vz * 0.98 + (Math.random() - 0.5) * 0.0006;
          j.vy *= 0.97;
          j.x += j.vx; j.y += j.vy; j.z += j.vz;

          const pad = 1.55;
          if (j.x < -pad) { j.x = -pad; j.vx = Math.abs(j.vx) + 0.004; }
          if (j.x > pad) { j.x = pad; j.vx = -Math.abs(j.vx) - 0.004; }
          if (j.z < -pad) { j.z = -pad; j.vz = Math.abs(j.vz) + 0.004; }
          if (j.z > pad) { j.z = pad; j.vz = -Math.abs(j.vz) - 0.004; }
          const maxY = getWaterSurfaceYAt(j.x, j.z) - 0.28;
          const minY = Math.min(maxY - 0.1, getSandYAt(j.x, j.z) + 0.45);
          if (j.y > maxY) { j.y = maxY; j.vy = -0.005; }
          if (j.y < minY) { j.y = minY; j.vy = 0.008; }
          j.group.position.set(j.x, j.y, j.z);
          j.tentacles.forEach((t, idx) => {
            t.rotation.z = Math.sin(state.time * 3 + idx) * 0.16;
          });
        }

        // Update 3D Manta Ray
        if (manta) {
          manta.scared = Math.max(0, manta.scared - 0.015);
          manta.wingPhase += 0.08 + manta.scared * 0.06;
          const flap = Math.sin(manta.wingPhase) * 0.38;
          manta.wingL.rotation.x = Math.PI / 2 + flap;
          manta.wingR.rotation.x = Math.PI / 2 - flap;
          manta.vx += (Math.random() - 0.5) * 0.0008;
          manta.vz += (Math.random() - 0.5) * 0.0008;
          const maxS = 0.018 + manta.scared * 0.03;
          const sp = Math.hypot(manta.vx, manta.vz) || 1;
          if (sp > maxS) { manta.vx = (manta.vx / sp) * maxS; manta.vz = (manta.vz / sp) * maxS; }
          manta.x += manta.vx; manta.z += manta.vz;
          const pad = 1.5;
          if (manta.x < -pad) { manta.x = -pad; manta.vx = Math.abs(manta.vx) + 0.005; }
          if (manta.x > pad) { manta.x = pad; manta.vx = -Math.abs(manta.vx) - 0.005; }
          if (manta.z < -pad) { manta.z = -pad; manta.vz = Math.abs(manta.vz) + 0.005; }
          if (manta.z > pad) { manta.z = pad; manta.vz = -Math.abs(manta.vz) - 0.005; }
          const maxY = getWaterSurfaceYAt(manta.x, manta.z) - 0.35;
          const minY = Math.min(maxY - 0.1, getSandYAt(manta.x, manta.z) + 0.36);
          const targetY = Math.max(minY, Math.min(maxY, 1.25 + Math.sin(state.time * 1.2) * 0.16));
          manta.y += (targetY - manta.y) * 0.04;
          manta.group.position.set(manta.x, manta.y, manta.z);
          const heading=Math.atan2(-manta.vz,manta.vx)-manta.group.rotation.y;
          manta.group.rotation.y+=Math.atan2(Math.sin(heading),Math.cos(heading))*.145;
        }

        // Update 3D Crab (walks across 3D sand hills & moats!)
        if (crab) {
          crab.clawWave = Math.max(0, crab.clawWave - 0.02);
          let sandFood = null, minD = 999;
          for (const p of foods3D) {
            if (!p.onSand) continue;
            const d = Math.hypot(p.x - crab.x, p.z - crab.z);
            if (d < minD) { minD = d; sandFood = p; }
          }
          if (sandFood) {
            const dx = sandFood.x - crab.x, dz = sandFood.z - crab.z;
            const d = Math.hypot(dx, dz) || 1;
            crab.vx += (dx / d) * 0.0025;
            crab.vz += (dz / d) * 0.0025;
            if (d < 0.22) {
              fxGroup.remove(sandFood.mesh);
              foods3D.splice(foods3D.indexOf(sandFood), 1);
              meal();
              crab.clawWave = 1.3;
              playChimeSound();
              spawnSparkles3D(crab.x, getSandYAt(crab.x, crab.z) + 0.16, crab.z, 0xfef08a, 10);
            }
          } else if (Math.random() < 0.015) {
            crab.vx = (Math.random() - 0.5) * 0.018;
            crab.vz = (Math.random() - 0.5) * 0.018;
          }
          crab.vx *= 0.98; crab.vz *= 0.98;
          crab.x = Math.max(-1.55, Math.min(1.55, crab.x + crab.vx));
          crab.z = Math.max(-1.55, Math.min(1.55, crab.z + crab.vz));
          const cy = getSandYAt(crab.x, crab.z);
          crab.group.position.set(crab.x, cy, crab.z);
          const lift = Math.sin(state.time * 8) * (0.02 + crab.clawWave * 0.06);
          crab.clawL.position.y = 0.14 + lift;
          crab.clawR.position.y = 0.14 - lift;
        }
      }

      let rafId = null;
      let lastTick=0, owed=0;
      function animate(now=performance.now()) {
        if(TideGame.paused)return;
        owed+=lastTick?Math.min(67,now-lastTick):1000/60;
        lastTick=now;
        if(owed < 1000/60-.2){rafId=requestAnimationFrame(animate);return;}
        while(owed>=1000/60-.2){updateScene(); owed-=1000/60;}
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
      }

      // =========================================================================
      // 8. PIXEL-PERFECT RESIZE & 3D RAYCAST INTERACTION
      // =========================================================================
      function resize3D() {
        const rect = viewport3d.getBoundingClientRect();
        const w = Math.max(10, Math.round(rect.width));
        const h = Math.max(10, Math.round(rect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => resize3D()).observe(viewport3d);
      }
      window.addEventListener('resize', resize3D);

      const raycaster = new THREE.Raycaster();
      const pointerNDC = new THREE.Vector2();
      const helperPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4);

      function getLocalSandHit(clientX, clientY) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObject(sandMesh, false);
        if (hits.length > 0) {
          return hardwareRig.worldToLocal(hits[0].point.clone());
        }
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(helperPlane, pt)) {
          const local = hardwareRig.worldToLocal(pt);
          if (Math.abs(local.x) <= HALF_W && Math.abs(local.z) <= HALF_D) return local;
        }
        return null;
      }

      viewport3d.addEventListener('pointerdown', (e) => {
        state.pointerDown = true;
        state.pointerMoved = false;
        state.startX = e.clientX;
        state.startY = e.clientY;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        viewport3d.setPointerCapture(e.pointerId);
        if (state.sandTool !== 'off') {
          const hit = getLocalSandHit(e.clientX, e.clientY);
          if (hit) sculptSandAt(hit.x, hit.z);
        }
      });

      viewport3d.addEventListener('pointermove', (e) => {
        if (state.sandTool !== 'off') {
          const hit = getLocalSandHit(e.clientX, e.clientY);
          if (hit) {
            brushRingMesh.visible = true;
            const rScale = state.sandTool === 'tower' ? 1.15 : (0.65 + state.sandBrushIdx * 0.42);
            brushRingMesh.scale.setScalar(rScale);
            const colMap = { build: 0xfde047, pack: 0x38f2ff, dig: 0xfb7185, tower: 0xf59e0b };
            brushRingMesh.material.color.setHex(colMap[state.sandTool] || 0xfde047);
            brushRingMesh.position.set(hit.x, getSandYAt(hit.x, hit.z) + 0.04, hit.z);
            if (state.pointerDown && !['tower','coral'].includes(state.sandTool)) {
              sculptSandAt(hit.x, hit.z);
            }
          } else {
            brushRingMesh.visible = false;
          }
        } else {
          brushRingMesh.visible = false;
        }

        if (!state.pointerDown) return;
        const dx = e.clientX - state.lastX;
        const dy = e.clientY - state.lastY;
        if (Math.hypot(e.clientX - state.startX, e.clientY - state.startY) > 6) {
          state.pointerMoved = true;
        }
        if (state.sandTool === 'off') {
          state.targetYaw -= dx * 0.0085;
          state.targetPitch = Math.max(-0.08, Math.min(1.22, state.targetPitch + dy * 0.007));
        }
        state.lastX = e.clientX;
        state.lastY = e.clientY;
      });

      viewport3d.addEventListener('pointerup', (e) => {
        if (!state.pointerDown) return;
        state.pointerDown = false;
        if (!state.pointerMoved && state.sandTool === 'off') {
          if(photograph(e))return;
          const hit = getLocalSandHit(e.clientX, e.clientY);
          if (hit) {
            triggerTapAt(hit.x, Math.max(hit.y + 0.25, 1.1), hit.z);
          } else {
            triggerTapAt(0, 1.7, 0);
          }
        }
      });

      viewport3d.addEventListener('pointercancel', () => {
        state.pointerDown = false;
        brushRingMesh.visible = false;
      });

      viewport3d.addEventListener('pointerleave', () => {
        brushRingMesh.visible = false;
      });

      viewport3d.addEventListener('wheel', (e) => {
        e.preventDefault();
        state.targetDist = Math.max(5.0, Math.min(12.5, state.targetDist + e.deltaY * 0.006));
      }, { passive: false });

      // =========================================================================
      // 9. REAL 6-AXIS IMU & ALL UI CONTROLS
      // =========================================================================
      let lastShakeTs = 0;
      let gyroSignal = false;
      function onDeviceOrientation(e) {
        if(!Number.isFinite(e.gamma)||TideGame.paused)return;
        gyroSignal=true;
        if (!state.gyroActive||TideGame.paused) return;
        if (typeof e.gamma === 'number') {
          state.targetTiltDeg = Math.max(-38, Math.min(38, e.gamma * 0.85));
        }
      }

      function onDeviceMotion(e) {
        if (!state.gyroActive||TideGame.paused) return;
        const acc = e.acceleration || e.accelerationIncludingGravity;
        if (!acc) return;
        const gForce = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0) / 9.81;
        state.accelMag = Math.max(state.accelMag * 0.7, gForce);
        state.accelX = Math.max(-5, Math.min(5, (acc.x || 0) * 0.35));
        const now = Date.now();
        if (e.acceleration && gForce > 1.35 && now - lastShakeTs > 450) {
          lastShakeTs = now;
          triggerShake(Math.min(1.6, gForce * 0.65));
        }
      }

      async function toggleGyro() {
        if (state.gyroActive) {
          state.gyroActive = false;
          window.removeEventListener('deviceorientation', onDeviceOrientation);
          window.removeEventListener('devicemotion', onDeviceMotion);
          btnGyro.classList.remove('active');
          btnGyro.textContent = '📱 开启陀螺仪';
          valSource.textContent = '桌面模拟';
          state.targetTiltDeg = parseFloat(tiltSlider.value) || 0;
          showToast('已切换回桌面模拟模式');
          return;
        }
        if (typeof window.DeviceOrientationEvent === 'undefined') {
          showToast('当前设备不支持陀螺仪，可用底部滑块模拟倾斜');
          return;
        }
        try {
          if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
            const res = await DeviceMotionEvent.requestPermission();
            if (res !== 'granted') { showToast('未获得传感器权限'); return; }
          }
          if (typeof DeviceOrientationEvent.requestPermission === 'function') {
            const res2 = await DeviceOrientationEvent.requestPermission();
            if (res2 !== 'granted') { showToast('未获得陀螺仪权限'); return; }
          }
          state.gyroActive = true;
          window.addEventListener('deviceorientation', onDeviceOrientation);
          gyroSignal=false;
          setTimeout(()=>{if(state.gyroActive&&!gyroSignal){ toggleGyro();showToast('未收到传感器数据，请用下方滑杆控制倾斜'); }},2300);
          window.addEventListener('devicemotion', onDeviceMotion);
          btnGyro.classList.add('active');
          btnGyro.textContent = '📱 陀螺仪已开';
          valSource.textContent = '真六轴IMU';
          showToast('六轴传感器已开启，试着倾斜或轻摇手机！');
        } catch (_) {
          showToast('传感器需在手机 HTTPS 环境下授权使用');
        }
      }

      btnGyro.addEventListener('click', toggleGyro);
      btnTap.addEventListener('click', () => triggerTapAt((Math.random() - 0.5) * 2, 1.8, (Math.random() - 0.5) * 2));
      btnShake.addEventListener('click', () => triggerShake(1.1));
      btnFeed.addEventListener('click', triggerFeed);

      btnCamPreset.addEventListener('click', () => {
        state.camPresetIdx = (state.camPresetIdx + 1) % CAM_PRESETS.length;
        const p = CAM_PRESETS[state.camPresetIdx];
        state.targetYaw = p.yaw;
        state.targetPitch = p.pitch;
        state.targetDist = p.dist;
        showToast(`3D 视角已切换：${p.name}`);
      });

      function toggleEcoPanel(forceVal) {
        state.ecoOpen = typeof forceVal === 'boolean' ? forceVal : !state.ecoOpen;
        if (state.ecoOpen && state.sandOpen) toggleSandPanel(false);
        ecoPanel.classList.toggle('open', state.ecoOpen);
        if(state.ecoOpen)closeTools();btnEco.classList.toggle('active', state.ecoOpen);resize3D();
      }
      btnEco.addEventListener('click', () => toggleEcoPanel());
      btnCloseEco.addEventListener('click', () => toggleEcoPanel(false));
      btnAddTetra.addEventListener('click', addNeonTetraSchool);
      btnAddKoi.addEventListener('click', ()=>addCyberKoi());
      btnAddJelly.addEventListener('click', addJellyfish);
      btnResetEco.addEventListener('click', () => {
        createDefaultCreatures();updateBook();
        playBubbleSound(440);
        showToast('已恢复默认 3D 鱼缸生态');
      });

      function setSandTool(tool) {
        state.sandTool = tool;document.getElementById('btnCoral').classList.toggle('active',tool==='coral');
        const map = { build: btnSandBuild, pack: btnSandPack, dig: btnSandDig, tower: btnSandTower, off: btnSandOff };
        Object.entries(map).forEach(([k, el]) => el.classList.toggle('active', k === tool));
        const activeSculpt = tool !== 'off';
        viewport3d.classList.toggle('sculpting', activeSculpt);
        btnSand.classList.toggle('sand-active', activeSculpt);
        if (!activeSculpt) brushRingMesh.visible = false;
        const tips = {
          build: '3D 沙堡模式：在沙床上按住拖动立体堆砌湿沙 · 点「🎥 视角」可俯视雕塑',
          pack: '3D 沙堡模式：涂抹夯实湿沙墙，泛起青蓝光泽并大幅提升抗浪能力',
          dig: '3D 沙堡模式：深挖护城河与河道，发掘沙底微光雷达提示的 6 种隐藏宝藏！',
          tower: '3D 沙堡模式：点击沙床任意位置，一键压印带红旗的立体城垛塔楼',
          off: '拖拽旋转 3D 鱼缸视角 · 滚轮缩放 · 点击敲缸惊鱼或逗小螃蟹 · 打开「🏰 沙堡」立体堆砌'
        };
        hintCaption.textContent = tips[tool] || tips.off;
      }

      function toggleSandPanel(forceVal) {
        state.sandOpen = typeof forceVal === 'boolean' ? forceVal : !state.sandOpen;
        if (state.sandOpen && state.ecoOpen) toggleEcoPanel(false);
        if (!state.sandOpen) setSandTool('off');
        sandPanel.classList.toggle('open', state.sandOpen);
        if(state.sandOpen)closeTools();btnSand.classList.toggle('active', state.sandOpen);resize3D();
        if (state.sandOpen && state.sandTool === 'off') {
          setSandTool('build');
          // Gently tilt camera slightly higher so 3D sand sculpting is super comfortable!
          if (state.targetPitch < 0.52) state.targetPitch = 0.58;
        }
      }
      btnSand.addEventListener('click', () => toggleSandPanel());
      btnCloseSand.addEventListener('click', () => toggleSandPanel(false));
      document.getElementById('btnCoral').onclick=()=>{setSandTool('coral');showToast('点沙床种植 · 再点根部移走 · 喂食促进生长')};
      btnSandBuild.addEventListener('click', () => { setSandTool('build'); showToast('已选工具：🪣 3D 堆湿沙'); });
      btnSandPack.addEventListener('click', () => { setSandTool('pack'); showToast('已选工具：🧱 夯实加固湿沙'); });
      btnSandDig.addEventListener('click', () => { setSandTool('dig'); showToast('已选工具：⛏️ 挖护城河与寻宝'); });
      btnSandTower.addEventListener('click', () => { setSandTool('tower'); showToast('已选工具：🏰 3D 塔楼模具（点击盖塔）'); });
      btnSandOff.addEventListener('click', () => { setSandTool('off'); showToast('已切回 3D 自由旋转视角与敲缸模式'); });
      btnLayoutAtoll.addEventListener('click', () => applySandLayout('atoll', true));
      btnLayoutMoat.addEventListener('click', () => applySandLayout('moat', true));
      btnLayoutShoal.addEventListener('click', () => applySandLayout('shoal', true));
      btnLayoutFlat.addEventListener('click', () => applySandLayout('flat', true));
      btnTidalSurge.addEventListener('click', triggerTidalSurge);
      btnBrushSize.addEventListener('click', () => {
        state.sandBrushIdx = (state.sandBrushIdx + 1) % BRUSH_RADII.length;
        const lbl = BRUSH_LABELS[state.sandBrushIdx];
        btnBrushSize.textContent = `🖌️ 笔刷: ${lbl}`;
        showToast(`3D 沙堡笔刷已切换为：${lbl}`);
      });

      waterLevelSlider.addEventListener('input', () => {
        state.waterFillPct = parseInt(waterLevelSlider.value, 10);
        waterLevelVal.textContent = `${state.waterFillPct}%`;
        splashWater3D(0, 0, 0.14);
        savePrefs();
      });

      btnAmbience.addEventListener('click', () => {
        if (!state.soundOn) {
          state.soundOn = true;
          btnSound.classList.add('active');
          btnSound.textContent = '🔊 音效';
        }
        state.ambienceOn = !state.ambienceOn;
        btnAmbience.classList.toggle('active', state.ambienceOn);
        if (state.ambienceOn) {
          startAmbience();
          showToast('已开启水下白噪音');
        } else {
          stopAmbience();
          showToast('已关闭水下白噪音');
        }
      });

      btnBubbler.addEventListener('click', () => {
        state.bubblerOn = !state.bubblerOn;
        btnBubbler.classList.toggle('active', state.bubblerOn);
        savePrefs();
        if (state.bubblerOn) playBubbleSound(420);
        showToast(state.bubblerOn ? '氧气气泵已开启' : '已切换静谧模式');
      });

      btnTheme.addEventListener('click', () => {
        state.themeIndex = (state.themeIndex + 1) % THEMES.length;
        const th = currentTheme();
        state.ledRgb = [...th.led];
        syncControlUI();
        savePrefs();
        playBubbleSound(580);
        showToast(`已切换 3D 主题：${th.name}`);
      });

      btnClock.addEventListener('click', () => {
        state.showClock = !state.showClock;
        btnClock.classList.toggle('active', state.showClock);
        updateClockTexture();
        savePrefs();
        showToast(state.showClock ? '已开启 3D 悬浮时钟' : '已隐藏悬浮时钟');
      });

      btnSound.addEventListener('click', () => {
        state.soundOn = !state.soundOn;
        btnSound.classList.toggle('active', state.soundOn);
        btnSound.textContent = state.soundOn ? '🔊 音效' : '🔇 静音';
        if (!state.soundOn && state.ambienceOn) {
          state.ambienceOn = false;
          btnAmbience.classList.remove('active');
          stopAmbience();
        }
        savePrefs();
        if (state.soundOn) playBubbleSound(540);
      });

      btnWake.addEventListener('click', async () => {
        if (state.wakeLock) {
          try { await state.wakeLock.release(); } catch (_) {}
          state.wakeLock = null;
          btnWake.classList.remove('active');
          showToast('已关闭屏幕常亮');
          return;
        }
        if ('wakeLock' in navigator) {
          try {
            state.wakeLock = await navigator.wakeLock.request('screen');
            btnWake.classList.add('active');
            showToast('屏幕常亮已开启，可放桌面当 3D 摆件');
            state.wakeLock.addEventListener('release', () => {
              state.wakeLock = null;
              btnWake.classList.remove('active');
            });
          } catch (_) {
            showToast('当前环境限制了常亮权限');
          }
        } else {
          showToast('当前浏览器不支持 Wake Lock 常亮接口');
        }
      });

      btnMode.addEventListener('click', () => {
        toggleEcoPanel(false);toggleSandPanel(false);closeTools();
        state.pureMode = !state.pureMode;
        appRoot.classList.toggle('pure-mode', state.pureMode);
        btnMode.textContent = state.pureMode ? '返回' : '纯享';
        btnHideDock.style.display = state.pureMode ? 'inline-block' : 'none';
        if (!state.pureMode) {
          state.dockHidden = false;
          appRoot.classList.remove('dock-hidden');
          btnHideDock.textContent = '隐藏栏';
        }
        resize3D();
      });

      btnHideDock.addEventListener('click', () => {
        state.dockHidden = !state.dockHidden;
        appRoot.classList.toggle('dock-hidden', state.dockHidden);
        btnHideDock.textContent = state.dockHidden ? '显示栏' : '隐藏栏';
        if (state.dockHidden) { toggleEcoPanel(false); toggleSandPanel(false); }
        resize3D();
      });

      tiltSlider.addEventListener('input', () => {
        const v = parseFloat(tiltSlider.value);
        sliderVal.textContent = `${v}°`;
        if (!state.gyroActive) state.targetTiltDeg = v;
      });

      swatches.forEach((btn) => {
        btn.addEventListener('click', () => {
          const [r, g, b] = btn.dataset.rgb.split(',').map(Number);
          setLedRgb(r, g, b);
          swatches.forEach((s) => s.classList.remove('active'));
          btn.classList.add('active');
          savePrefs();
        });
      });

      window.addEventListener('keydown', (e) => {
        if (TideGame.paused || e.target.matches('input,button'))return;
        if (e.code === 'Space') { e.preventDefault(); triggerShake(1.0); }
        else if (e.key === 'f' || e.key === 'F') triggerFeed();
      });

      TideGame.mount(() => {
        loadPrefs();
        restoreScene();
        syncControlUI();
        resize3D();
        if (rafId) cancelAnimationFrame(rafId);
        animate();
      }, savePrefs, paused => {
        state.pointerDown = false;
        cancelAnimationFrame(rafId);
        if(paused){
          audioCtx?.suspend().catch(()=>{});
          state.wakeLock?.release().catch(()=>{});
        }else{
          if(state.soundOn) audioCtx?.resume().catch(()=>{});
          lastTick=0; animate();
        }
      });
    })();
