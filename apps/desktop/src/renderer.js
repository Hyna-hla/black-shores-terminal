'use strict';

(() => {
  const pet = document.getElementById('pet');
  const stage = document.getElementById('stage');
  const bubble = document.getElementById('bubble');
  const bubbleGlass = bubble.querySelector('.bubble-glass');
  const hud = document.getElementById('hud');
  const chatHistory = document.getElementById('chatHistory');
  const chatCapsule = document.getElementById('chat-capsule');
  const chatInput = document.getElementById('chatInput');
  const chatSend = document.getElementById('chatSend');
  const chatPanel = document.getElementById('chatPanel');
  const chatLog = document.getElementById('chatLog');
  const chatTitle = document.getElementById('chatTitle');
  const chatProvider = document.getElementById('chatProvider');
  const chatChips = document.getElementById('chatChips');
  const hudText = document.getElementById('hudText');
  const stamina = hudText.querySelector('.stamina');
  const focusTime = hudText.querySelector('.focus-time');
  let historyOpen = false;
  let chatOpen = false;
  let chatBusy = false;
  let localTurn = 0;
  let chatSession = 0;
  let focusFrame = 0;

  function syncTheme() {
    try {
      document.documentElement.dataset.theme = localStorage.getItem('omni-ui-theme') === 'paper' ? 'paper' : 'dark';
    } catch { /* A window without storage keeps the default charcoal palette. */ }
  }
  syncTheme();
  window.addEventListener('storage', e => {
    if (!e.key || e.key === 'omni-ui-theme') syncTheme();
  });

  pet.unbindTracking?.();

  let currentState = {
    character: '',
    characterName: '黑海岸终端',
    size: 220,
    followCursor: false,
    lockedClickThrough: false,
  };

  const REACTIONS = [
    { clip: 'wink', lines: ['眨眨眼~ 收到我的信号了吗？', '哼哼，默契满分~ 😉'] },
    { clip: 'starry', lines: ['共鸣频率上升中！✦', '发现好东西啦！', '眼睛亮晶晶~'] },
    { clip: 'happy', lines: ['今天也很开心！', '收到你的信号啦~ ♪'] },
    { clip: 'cheer', lines: ['为你加油打气~ ♪', '冲呀！', '状态满格！'] },
    { clip: 'greet', lines: ['你好呀！', '随时听候调遣~'] },
    { clip: 'curious', lines: ['嗯？怎么啦？', '歪头盯——'] },
    { clip: 'shy', lines: ['呜…别一直盯着看啦…', '有点不好意思呢…'] },
    { clip: 'surprised', lines: ['哇！发现声匣了吗？！', '精神一振！'] },
    { clip: 'doze', lines: ['呼…差点睡着了…', '唔…我没打瞌睡哦！'] },
    { clip: 'angry', lines: ['别戳太多下啦！', '哼！(鼓脸)'] },
  ];
  let reactionIdx = 0;
  let toastTimer = 0;
  let gazeTimer = 0;
  let companionTimer = 0;

  // Let the rig carry the expression. Only show the item that was actually fed.
  const emoteLayer = document.getElementById('emote-layer');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function canAnimateUI() {
    return !document.hidden && !petMotionReduced(reducedMotion) &&
      !stage.matches('.peeking, .paused, .ghost');
  }
  function showFood(x, y, crop) {
    if (!canAnimateUI() || historyOpen || dial.visible) return;
    emoteLayer.replaceChildren();
    const box = pet.getBoundingClientRect();
    const px = typeof x === 'number' ? x : box.left + box.width * 0.5;
    const py = typeof y === 'number' ? y : box.top + box.height * 0.18;
    const el = document.createElement('span');
    el.className = 'emote snack';
    if (Number.isInteger(crop?.dish) && crop.dish >= 0 && crop.dish <= 2 && pet.relay) {
      el.innerHTML = pet.relay.plate(crop.dish);
      el.firstElementChild.setAttribute('width','48');
      el.firstElementChild.setAttribute('height','37');
    } else if (Number.isInteger(crop) && plantArt[crop]) {
      el.innerHTML = '<svg width="36" height="36" viewBox="-44 -46 88 85">' + plantArt[crop] + '</svg>';
    } else el.innerHTML = window.reactionMark('snack');
    // Leave room for the full plate, including its tilted entrance from below.
    el.style.left = `clamp(30px, ${px}px, 100% - 30px)`;
    el.style.top = `clamp(40px, ${py}px, 100% - 48px)`;
    el.style.setProperty('--tilt', `${(Math.random() * 28 - 14).toFixed(1)}deg`);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    el.addEventListener('animationcancel', () => el.remove(), { once: true });
    emoteLayer.appendChild(el);
  }

  function closeBubble() {
    clearTimeout(toastTimer);
    toastTimer = 0;
    const wasActionable = bubble.classList.contains('actionable');
    bubble.inert = true;
    bubble.classList.remove('visible', 'actionable');
    if (wasActionable) updateZones();
  }

  bubble.addEventListener('pointerdown', e => {
    if (bubble.classList.contains('actionable')) e.stopPropagation();
  });
  function renderBubble(text, duration, action = null) {
    if (!text || currentState.peek) return;
    const wasActionable = bubble.classList.contains('actionable');
    const txtSpan = document.createElement('span');
    txtSpan.textContent = text;
    bubbleGlass.replaceChildren(txtSpan);
    if (action && action.label && action.tab) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bubble-act-btn primary';
      btn.textContent = action.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeBubble();
        window.petAPI.openSettings?.(action.tab);
      });
      bubbleGlass.appendChild(btn);
      bubble.classList.add('actionable');
    } else {
      bubble.classList.remove('actionable');
    }
    bubble.classList.add('visible');
    bubble.inert = false;
    if (action || wasActionable) updateZones();
    clearTimeout(toastTimer);
    const baseMs = typeof duration === 'number'
      ? duration
      : Math.min(7200, Math.max(2200, 1500 + String(text).length * 55));
    // Passive speech is click-through. Page long lines in place so the ending
    // is readable without a wheel target or an enlarged hit rectangle.
    function advance() {
      if (!bubble.classList.contains('actionable') && txtSpan.clientHeight &&
          txtSpan.scrollTop + txtSpan.clientHeight < txtSpan.scrollHeight - 1) {
        const previous = txtSpan.scrollTop;
        txtSpan.scrollTop += txtSpan.clientHeight;
        if (txtSpan.scrollTop > previous) {
          toastTimer = setTimeout(advance, Math.min(4200, baseMs));
          return;
        }
      }
      closeBubble();
    }
    toastTimer = setTimeout(advance, action ? Math.max(5600, baseMs) : baseMs);
  }

  // System notices: visual bubble ONLY, never mechanically read by TTS
  function showToast(text, duration) {
    renderBubble(text, duration, null);
  }

  // Character lines & greetings: visual bubble + expressive TTS / SoVITS voice
  function sayLine(text, duration) {
    if (!text || currentState.peek) return;
    renderBubble(text, duration, null);
    if (!currentState.suspended) voice.speak(ttsMode, text);
  }

  const shore=window.connectShore({stage,pet,say:sayLine,showError:showToast,frameRate:()=>currentState.maxFps??60,
    visible:()=>!currentState.isBuddy && currentState.ambientIdle && !currentState.peek &&
      !currentState.lockedClickThrough && !currentState.suspended && !chatOpen && !dial.visible &&
      !pointerDownPos && !bubble.classList.contains('visible') && !stage.classList.contains('dragging')
  });
  let ttsMode = 'off';
  let sfxMute = false;
  let audioCtx;
  const context = () => audioCtx ??= new AudioContext();
  const voice = createVoicePlayer({ context, amplitude: value => pet.setVoiceAmplitude(value) });

  // Persistent procedural WebAudio ambient white-noise mixer hosted in desktop pet renderer
  // so closing Control Center never cuts off ocean waves, rain, or star chimes.
  const ambientEngine = (() => {
    const active = { waves: false, rain: false, chime: false };
    const nodes = {};
    let masterGain = null;
    let masterVol = 0.55;
    try { masterVol = Math.max(0.05, Math.min(1, Number(localStorage.getItem('omni-ambient-vol')) || 0.55)); } catch {}
    let duckMul = 1;
    let duckTimer = 0;
    let chimeTimer = 0;
    let suspended = false;

    function ensureBus() {
      const ac = context();
      if (!masterGain) {
        masterGain = ac.createGain();
        masterGain.gain.value = suspended ? 0 : masterVol * duckMul;
        masterGain.connect(ac.destination);
      }
      if (ac.state === 'suspended' && !suspended) ac.resume().catch(() => {});
      return ac;
    }

    function createNoiseBuffer(ac, seconds = 4, brownian = false) {
      const len = ac.sampleRate * seconds;
      const buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          if (brownian) {
            last = (last + 0.024 * white) / 1.024;
            data[i] = last * 3.1;
          } else {
            data[i] = white * 0.45;
          }
        }
      }
      return buf;
    }

    function startTrack(kind) {
      if (nodes[kind]) return;
      const ac = ensureBus();
      if (kind === 'waves') {
        const src = ac.createBufferSource();
        src.buffer = createNoiseBuffer(ac, 5, true);
        src.loop = true;
        const filter = ac.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 340;
        filter.Q.value = 0.85;
        const lfo = ac.createOscillator();
        const lfoGain = ac.createGain();
        lfo.frequency.value = 0.11;
        lfoGain.gain.value = 210;
        lfo.connect(lfoGain).connect(filter.frequency);
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.001, ac.currentTime);
        gain.gain.linearRampToValueAtTime(0.55, ac.currentTime + 0.8);
        src.connect(filter).connect(gain).connect(masterGain);
        src.start();
        lfo.start();
        nodes.waves = {
          stop() {
            try {
              gain.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.35);
              src.stop(ac.currentTime + 0.38);
              lfo.stop(ac.currentTime + 0.38);
            } catch {}
          },
        };
      } else if (kind === 'rain') {
        const src = ac.createBufferSource();
        src.buffer = createNoiseBuffer(ac, 4, false);
        src.loop = true;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1350;
        bp.Q.value = 0.65;
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.001, ac.currentTime);
        gain.gain.linearRampToValueAtTime(0.28, ac.currentTime + 0.6);
        src.connect(bp).connect(gain).connect(masterGain);
        src.start();
        nodes.rain = {
          stop() {
            try {
              gain.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.3);
              src.stop(ac.currentTime + 0.34);
            } catch {}
          },
        };
      } else if (kind === 'chime') {
        const scale = [523.25, 622.25, 698.46, 783.99, 932.33, 1046.5];
        const ringOnce = () => {
          chimeTimer = 0;
          if (!active.chime || suspended || !audioCtx) return;
          const now = audioCtx.currentTime + 0.02;
          const freq = scale[Math.floor(Math.random() * scale.length)];
          const osc = audioCtx.createOscillator();
          const osc2 = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'sine';
          osc2.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          osc2.frequency.setValueAtTime(freq * 2.003, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.085, now + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
          osc.connect(g);
          osc2.connect(g);
          g.connect(masterGain);
          osc.start(now);
          osc2.start(now);
          osc.stop(now + 2.45);
          osc2.stop(now + 2.45);
          chimeTimer = setTimeout(ringOnce, 2600 + Math.random() * 2400);
        };
        ringOnce();
        nodes.chime = {
          stop() {
            clearTimeout(chimeTimer);
            chimeTimer = 0;
          },
        };
      }
    }

    function report() {
      window.petAPI.reportAmbient?.({ ...active, volume: masterVol });
    }

    function syncGain(tc = 0.08) {
      if (masterGain && audioCtx) {
        const target = suspended ? 0 : masterVol * duckMul;
        masterGain.gain.setTargetAtTime(target, audioCtx.currentTime, tc);
      }
    }

    return {
      command(op, val) {
        if (op === 'toggle' && val in active) {
          active[val] = !active[val];
          if (active[val]) startTrack(val);
          else if (nodes[val]) { nodes[val].stop(); delete nodes[val]; }
          report();
        } else if (op === 'volume') {
          masterVol = Math.max(0.05, Math.min(1, Number(val) || 0.55));
          try { localStorage.setItem('omni-ambient-vol', String(masterVol)); } catch {}
          syncGain(0.08);
          report();
        } else if (op === 'stop') {
          clearTimeout(duckTimer);
          duckMul = 1;
          syncGain();
          for (const k of Object.keys(active)) {
            active[k] = false;
            if (nodes[k]) { nodes[k].stop(); delete nodes[k]; }
          }
          report();
        } else if (op === 'status') {
          report();
        }
      },
      duck() {
        if (!(active.waves || active.rain || active.chime) || !masterGain) return;
        clearTimeout(duckTimer);
        duckMul = 0.36;
        syncGain(0.06);
        duckTimer = setTimeout(() => {
          duckTimer = 0;
          duckMul = 1;
          syncGain(0.32);
        }, 1070);
      },
      setSuspended(on) {
        if (suspended === Boolean(on)) return;
        suspended = Boolean(on);
        syncGain(0.12);
        if (suspended) nodes.chime?.stop();
        if (!suspended && active.chime && !chimeTimer) {
          if (nodes.chime) { nodes.chime.stop(); delete nodes.chime; }
          startTrack('chime');
        }
      },
      dispose() {
        clearTimeout(duckTimer);
        for (const track of Object.values(nodes)) track.stop();
        audioCtx?.close().catch(() => {});
      },
    };
  })();

  const origDuckMusic = window.duckMusic;
  window.duckMusic = () => {
    origDuckMusic?.();
    ambientEngine.duck();
  };
  window.petAPI.onAmbient?.((op, val) => ambientEngine.command(op, val));
  window.addEventListener('pagehide', e => {
    cancelAnimationFrame(focusFrame);
    cancelPress();
    clearGazeTimers();
    closeBubble();
    cancelChatTurn();
    voice.stop();
    ++soundRequest;
    stopSfx();
    if (!e.persisted) {
      maskObserver.disconnect();
      motionObserver.disconnect();
      ambientEngine.dispose();
    }
  });

  let pokeCombo = 0;
  let lastPokeAt = 0;

  const RILING_CUES = ['tap', 'cheek', 'double', 'cuddle', 'snack'];
  const sfxRawCache = new Map();
  const sfxBufferCache = new Map();
  const sfxDecodeInflight = new Map();
  let activeSfxSource = null;
  let lastSfxPlayAt = -Infinity;

  // Finish a replaced cry just below audibility, including when the user taps mid-vowel.
  function stopSfx() {
    if (!activeSfxSource) return;
    const { src, gain } = activeSfxSource;
    activeSfxSource = null;
    const now = src.context.currentTime;
    gain.gain.setTargetAtTime(0, now, .003);
    src.stop(now + .020);
  }

  // Prefetch the allowlisted WAV files so touching the pet doesn't wait on IPC.
  if (typeof window.petAPI?.loadSfx === 'function') {
    for (const cue of RILING_CUES) {
      window.petAPI.loadSfx(cue)
        .then((bytes) => {
          if (bytes && bytes.byteLength > 44) sfxRawCache.set(cue, bytes);
        })
        .catch(() => {});
    }
  }

  function decodeRilingCue(cue) {
    if (sfxBufferCache.has(cue)) return Promise.resolve(sfxBufferCache.get(cue));
    if (sfxDecodeInflight.has(cue)) return sfxDecodeInflight.get(cue);
    const task = (async () => {
      let bytes = sfxRawCache.get(cue);
      if (!bytes && typeof window.petAPI?.loadSfx === 'function') {
        bytes = await window.petAPI.loadSfx(cue);
        if (bytes && bytes.byteLength > 44) sfxRawCache.set(cue, bytes);
      }
      if (!bytes || !bytes.byteLength) return null;
      const ctx = context();
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const decoded = await ctx.decodeAudioData(ab);
      sfxBufferCache.set(cue, decoded);
      return decoded;
    })()
      .catch(() => null)
      .finally(() => sfxDecodeInflight.delete(cue));
    sfxDecodeInflight.set(cue, task);
    return task;
  }

  // 4 Character Voice Archetypes + subtle +-3.5% organic pitch variation (user custom audio stays 1.0x)
  function resolveVoiceArchetype(charId = '') {
    const id = String(charId).toLowerCase();
    if (/shorekeeper|jinhsi|robin|furina|columbina|carlotta|cartethyia|phoebe/.test(id)) {
      return { rate: 1.10, shelfHz: 2600, shelfDb: 2.5 }; // Celestial Bell
    }
    if (/camellya|encore|klee|lily|mint|march|sparkle|amiya|vivian/.test(id)) {
      return { rate: 1.05, shelfHz: 2200, shelfDb: 1.4 }; // Crisp Key
    }
    if (/changli|yinlin|kafka|acheron|skadi|texas|sakiko|perlica|chen/.test(id)) {
      return { rate: 0.93, shelfHz: 1800, shelfDb: -1.6 }; // Cool Crystal
    }
    return { rate: 1.0, shelfHz: 0, shelfDb: 0 }; // Soft Spirit
  }

  function startSfxBuffer(buffer, isCustom = false) {
    if (!buffer || sfxMute) return false;
    window.duckMusic?.();
    try {
      const ctx = context();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      stopSfx();
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffer;
      if (isCustom) {
        src.playbackRate.value = 1;
        src.connect(gain);
      } else {
        const arch = resolveVoiceArchetype(currentState.character);
        const jitter = 1 + (Math.random() * 0.07 - 0.035);
        src.playbackRate.value = Number((arch.rate * jitter).toFixed(4));
        if (arch.shelfHz) {
          const eq = ctx.createBiquadFilter();
          eq.type = 'highshelf';
          eq.frequency.value = arch.shelfHz;
          eq.gain.value = arch.shelfDb;
          src.connect(eq).connect(gain);
        } else {
          src.connect(gain);
        }
      }
      gain.gain.value = 0.88;
      gain.connect(ctx.destination);
      src.onended = () => {
        if (activeSfxSource?.src === src) activeSfxSource = null;
      };
      src.start();
      activeSfxSource = { src, gain };
      return true;
    } catch {
      return false;
    }
  }

  // Keep the user's recording at its original speed for every gesture and both pets.
  // Each change gets a fresh promise. Old decodes cannot win a race against mute or replacement.
  let soundRequest = 0;
  let customClip;
  function refreshTouchSound() {
    ++soundRequest;
    stopSfx();
    customClip = window.petAPI.loadSfx('custom').then(bytes => {
      if (!bytes?.byteLength) return null;
      return context().decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    }).catch(() => null);
  }
  window.petAPI.onTouchSound(refreshTouchSound);
  refreshTouchSound();

  async function playRilingCue(cue = 'tap') {
    if (sfxMute) return;
    const now = performance.now();
    if (cue !== 'snack' && now - lastSfxPlayAt < (cue === 'double' ? 80 : 180)) return;
    lastSfxPlayAt = now;
    const request = ++soundRequest;
    const userBuf = await customClip;
    const buffer = userBuf || await decodeRilingCue(RILING_CUES.includes(cue) ? cue : 'tap');
    if (request === soundRequest && !sfxMute && buffer) startSfxBuffer(buffer, Boolean(userBuf));
  }

  function handleMochiClickCombo(isCheek = false) {
    const now = performance.now();
    pokeCombo = (now - lastPokeAt < 1400) ? (pokeCombo + 1) : 1;
    lastPokeAt = now;
    if (isCheek) {
      playRilingCue('cheek');
    } else {
      playRilingCue('tap');
    }

    if (pokeCombo >= 10 && pokeCombo % 5 === 0) {
      motion.play('angry');
      motion.nudge(0.22);
      sayLine('呜…脸颊要被你戳扁啦！', 2200);
      return true; // 已接管高连击彩蛋反应
    }
    if (pokeCombo === 5) {
      motion.play('shy');
      motion.nudge(0.16);
      sayLine('怎、怎么一直戳我呀…', 2200);
      return true;
    }
    return false;
  }

  function bounds(el, pad = 0) {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad };
  }

  function updateZones() {
    const zones = [];
    if(dial.visible){
      zones.push({...bounds(dial.element),round:true});
      dial.element.querySelectorAll('button').forEach(b=>zones.push(bounds(b,1)));
    }
    if (chatOpen) zones.push(bounds(chatCapsule));
    if (historyOpen) zones.push(bounds(chatPanel));
    if (bubble.matches('.visible.actionable') && bubble.getClientRects().length) {
      zones.push(bounds(bubble, 4));
    }
    window.petAPI.setHitZones(zones);
  }

  const chooseCharacter = createCharacterLoader({
    load: id => window.petAPI.loadPack(id),
    define: (id, pack) => window.BotAvatar.define(id, pack),
    release: id => window.BotAvatar.undefine(id),
    select: id => {
      const old = pet.getAttribute('rig');
      if (old !== id) {
        if(old && !currentState.peek && !currentState.lockedClickThrough) pet.relay?.before();
        pet.setAttribute('rig', id);
      }
    },
    failed: error => {
      console.error(error);
      showToast('角色加载失败', 2200);
    },
  });

  // Read the first WebGL frame synchronously, before the compositor discards it.
  // The normalized silhouette survives resizing. Only the CSS bounds change.
  let silhouette = null;
  let revision = 0;
  let fallbackImage = null;
  function maskBounds() {
    if (!fallbackImage) {
      const box = bounds(pet.canvas);
      const transform = getComputedStyle(pet.canvas).transform;
      if (transform === 'none') return box;
      const { a, b } = new DOMMatrixReadOnly(transform);
      // Undo the rotated square's extra bounding-box width before testing alpha.
      const side = (box.right - box.left) / (Math.abs(a) + Math.abs(b));
      const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
      return { left: cx - side / 2, right: cx + side / 2, top: cy - side / 2, bottom: cy + side / 2, cos: a, sin: b };
    }
    const { left, top, width, height } = pet.getBoundingClientRect();
    const pad = (1 - fallbackImage.zoom) / 2;
    return { left: left + pad * width, top: top + pad * height,
      right: left + (1 - pad) * width, bottom: top + (1 - pad) * height };
  }
  const motion = createPetMotion(pet, () => {
    if (silhouette) window.petAPI.moveMask(maskBounds());
  });
  function publishMask() {
    window.petAPI.sendAlphaMask(silhouette && { mask: silhouette, rect: maskBounds(), revision });
  }
  pet.addEventListener('load', () => {
    fallbackImage = null;
    bakeAlphaMask64(pet.canvas);
  });
  pet.addEventListener('avatar-fallback', ({ detail }) => {
    const img = new Image();
    fallbackImage = { img, zoom: detail.zoom };
    silhouette = null;
    publishMask();
    img.onload = () => {
      if (fallbackImage?.img === img) bakeAlphaMask64(img);
    };
    img.src = detail.flat;
  });
  pet.canvas.addEventListener('webglcontextlost', () => window.petAPI.graphicsLost(), { once: true });
  const maskObserver = new ResizeObserver(() => {
    if (silhouette) publishMask();
  });
  maskObserver.observe(pet.canvas);
  window.addEventListener('resize', () => {
    if (silhouette) publishMask();
    updateZones();
  });
  const MASK_DIM = 64;
  const maskOffscreen = document.createElement('canvas');
  maskOffscreen.width = MASK_DIM;
  maskOffscreen.height = MASK_DIM;
  const maskCtx = maskOffscreen.getContext('2d', { willReadFrequently: true });

  function bakeAlphaMask64(srcCanvas) {
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return;
    maskCtx.clearRect(0, 0, MASK_DIM, MASK_DIM);
    maskCtx.drawImage(srcCanvas, 0, 0, MASK_DIM, MASK_DIM);
    const raw = maskCtx.getImageData(0, 0, MASK_DIM, MASK_DIM).data;
    const rawGrid = new Uint8Array(MASK_DIM * MASK_DIM);
    let opaqueCount = 0;
    for (let i = 0; i < MASK_DIM * MASK_DIM; i++) {
      if (raw[i * 4 + 3] >= 22) {
        rawGrid[i] = 1;
        opaqueCount++;
      }
    }
    if (!opaqueCount) {
      silhouette = null;
      publishMask();
      return;
    }
    // 做 1 格邻域膨胀（3x3 Dilation），保证边缘细发丝、蝶翼尖端与轻微转头视差下依然 100% 顺手点中
    const dilated = new Uint8Array(MASK_DIM * MASK_DIM);
    for (let y = 0; y < MASK_DIM; y++) {
      for (let x = 0; x < MASK_DIM; x++) {
        let hit = 0;
        for (let dy = -1; dy <= 1 && !hit; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= MASK_DIM) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx >= 0 && nx < MASK_DIM && rawGrid[ny * MASK_DIM + nx]) {
              hit = 1;
              break;
            }
          }
        }
        dilated[y * MASK_DIM + x] = hit;
      }
    }
    revision++;
    silhouette = dilated;
    publishMask();
  }

  // Keep the face clear until the user explicitly opens history.
  function setHistory(open) {
    historyOpen = chatOpen && open;
    if (historyOpen) emoteLayer.replaceChildren();
    stage.classList.toggle('history', historyOpen);
    chatPanel.classList.toggle('open', historyOpen);
    chatPanel.inert = !historyOpen;
    chatHistory.setAttribute('aria-expanded', String(historyOpen));
    motion.showHistory(historyOpen, canAnimateUI());
    updateZones();
    if (historyOpen) scrollChatToEnd();
  }

  function scrollChatToEnd() {
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  // An IPC reply can settle after closing, clearing, or changing characters.
  // It must neither write to nor unlock a subsequent conversation.
  function cancelChatTurn() {
    ++chatSession;
    chatLog.querySelector('.thinking')?.remove();
    if (chatBusy) setChatBusy(false);
  }

  function clearChatMessages(notifyMain) {
    cancelChatTurn();
    chatLog.textContent = '';
    localTurn = 0;
    const empty = document.getElementById('chatWelcome').content.cloneNode(true);
    empty.querySelector('span').textContent = currentState.chatReady
      ? '写下第一句话，或选一个话题。' : '离线轻聊 · 试试问我哪些作物熟了，或者我们认识多久了。';
    chatLog.appendChild(empty);
    if (notifyMain) window.petAPI.clearChat?.();
  }

  function appendMessage(role, text, extraClass) {
    const emptyEl = chatLog.querySelector('.chat-empty');
    if (emptyEl) emptyEl.remove();
    const el = document.createElement('div');
    el.className = 'msg ' + role + (extraClass ? ' ' + extraClass : '');
    if (extraClass === 'thinking') {
      el.setAttribute('aria-label', '思考中');
      for (let i = 0; i < 3; i++) el.appendChild(document.createElement('i'));
    } else {
      el.textContent = text;
    }
    chatLog.appendChild(el);
    while(chatLog.childElementCount>60)chatLog.firstElementChild.remove();
    scrollChatToEnd();
    return el;
  }

  function toggleChatCapsule(force) {
    dial.close();
    cancelAnimationFrame(focusFrame);
    chatOpen = typeof force === 'boolean' ? force : !chatOpen;
    chatCapsule.classList.toggle('open', chatOpen);
    chatCapsule.inert = !chatOpen;
    setHistory(false);
    stage.classList.toggle('chat-open', chatOpen);
    if (chatOpen) {
      if (!chatLog.childElementCount) clearChatMessages(false);
      chatTitle.textContent = currentState.characterName.split(' (')[0];
      if (!currentState.chatReady) showToast('离线轻聊，问问我今天的进度吧。', 2600);
      focusFrame = requestAnimationFrame(() => {
        if (!chatOpen) return;
        chatInput.focus({ preventScroll: true });
        scrollChatToEnd();
      });
    } else {
      cancelChatTurn();
      chatInput.blur();
      closeBubble();
      window.petAPI.chatClosed?.();
    }
  }
  chatHistory.addEventListener('click', () => {
    setHistory(!historyOpen);
    chatInput.focus({ preventScroll: true });
  });
  document.getElementById('chatClose').addEventListener('click', () => toggleChatCapsule(false));
  window.petAPI.onChatReset(() => clearChatMessages(false));
  document.getElementById('chatSettings').addEventListener('click', (e) => {
    e.stopPropagation();
    window.petAPI.openSettings?.('assistant');
  });
  document.getElementById('chatClear').addEventListener('click', (e) => {
    e.stopPropagation();
    clearChatMessages(true);
    showToast('已清空对话上下文~', 1800);
  });
  chatChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    e.stopPropagation();
    submitChat(chip.getAttribute('data-say') || '');
  });
  for (const panel of [chatCapsule, chatPanel]) {
    panel.addEventListener('pointerdown', e => e.stopPropagation());
    panel.addEventListener('contextmenu', e => e.stopPropagation());
  }
  window.addEventListener('keydown', e => {
    if (chatOpen && !e.isComposing && e.key === 'Escape') toggleChatCapsule(false);
  });

  function syncSend() {
    chatSend.disabled = chatBusy || !chatInput.value.trim();
  }
  chatInput.addEventListener('input', syncSend);
  function setChatBusy(busy) {
    chatBusy = busy;
    for (const panel of [chatCapsule, chatPanel]) panel.setAttribute('aria-busy', String(busy));
    chatSend.title = busy ? '等待回复' : '发送';
    chatSend.setAttribute('aria-label', chatSend.title);
    chatInput.placeholder = busy ? '共鸣信号传输中…' : currentState.chatReady ? '和我聊聊…' : '离线轻聊…';
    for (const chip of chatChips.children) chip.disabled = busy;
    syncSend();
  }

  function appendLocalReply(msg, { reply, clip, jump, minutes }) {
    appendMessage('user', msg);
    const message = appendMessage('pet', reply);
    motion.play(clip);
    sayLine(reply, jump === 'community' ? 4600 : 4200);
    if (!jump) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.textContent = {
      community: '打开体力便笺', garden: '打开菜圃', focus: '陪我专注', history: '同行足迹',
      now: '记录心情', prefs: '设置称呼', trial: '前往试炼',
    }[jump];
    const tab = jump === 'garden' || jump === 'community' ? jump : 'journal-' + jump + (minutes ? '-' + minutes : '');
    button.onclick = () => window.petAPI.openSettings(tab);
    message.append(document.createElement('br'), button);
    scrollChatToEnd();
  }

  async function submitChat(raw) {
    const msg = String(raw || '').trim();
    if (!chatOpen || !msg || chatBusy) return;
    const session = chatSession;
    const offline = !currentState.chatReady;
    chatInput.value = '';
    setChatBusy(true);
    let pendingEl;
    try {
      if (offline) {
        if (/体力|波片|树脂|开拓力|理智|电量|活力|便笺/.test(msg)) {
          const notes = Array.isArray(currentState.notesSummary) ? currentState.notesSummary : [];
          const reply = notes.length
            ? '实时便笺：' + notes.slice(0, 4).map(n => `${n.gameName} ${n.cur}/${n.max}${n.isFull ? '(已满)' : ''}`).join(' · ')
            : '还没有已同步的游戏体力便笺，点下方按钮去登录或手动校准吧~';
          appendLocalReply(msg, { reply, clip: notes.some(n => n.isFull) ? 'surprised' : 'happy', jump: 'community' });
        } else {
          const view = await shore.act('read');
          if (session !== chatSession) return;
          appendLocalReply(msg, window.shoreReply(view || shore.value, chatTitle.textContent, msg, localTurn++));
        }
        return;
      }
      appendMessage('user', msg);
      pendingEl = appendMessage('pet', '', 'thinking');
      const res = await window.petAPI.askChat(msg);
      if (session !== chatSession) return;
      if (res?.ok) {
        const replyText = String(res.reply || '')
          .replace(/^\[(happy|cheer|shy|wink|angry|sleepy|surprised|dizzy)\]\s*/i, '')
          .trim();
        appendMessage('pet', replyText || '……');
      } else if (!res?.cancelled) {
        appendMessage('sys', res?.error || '请检查外接模型设置和网络连接');
        if (res?.error) showToast(res.error, 3600);
      }
    } catch {
      if (session !== chatSession) return;
      const error = offline ? '暂时无法读取轻聊内容，请稍后再试。' : '请检查外接模型设置和网络连接';
      appendMessage('sys', error);
      showToast(error, 2600);
    } finally {
      pendingEl?.remove();
      if (session === chatSession) {
        setChatBusy(false);
        scrollChatToEnd();
      }
    }
  }

  chatCapsule.addEventListener('submit', async (e) => {
    e.preventDefault();
    await submitChat(chatInput.value);
  });
  window.petAPI.onToggleChat(() => toggleChatCapsule());

  // Head-pat gesture
  let lastPatX = null;
  let lastPatDir = 0;
  let patFlips = 0;
  let lastPatTime = 0;
  let nextPatAt = 0;

  function checkHeadPat(x, y, hit) {
    if (!hit || currentState.peek || performance.now() < nextPatAt) return;
    const box = pet.getBoundingClientRect();
    const relY = (y - box.top) / Math.max(1, box.height);
    if (relY < 0.02 || relY > 0.42) return;
    const now = performance.now();
    if (now - lastPatTime > 700) {
      patFlips = 0;
      lastPatX = x;
      lastPatDir = 0;
    }
    lastPatTime = now;
    if (lastPatX != null) {
      const dx = x - lastPatX;
      if (Math.abs(dx) > Math.min(16, box.width * 0.08)) {
        const dir = Math.sign(dx);
        if (lastPatDir && dir !== lastPatDir) {
          patFlips++;
          if (patFlips >= 2) {
            patFlips = 0;
            motion.play('happy');
            motion.nudge(0.12);
            playRilingCue('cuddle');
            shore.touch('cuddle');
            nextPatAt = now + 1300;
          }
        }
        lastPatDir = dir;
        lastPatX = x;
      }
    } else {
      lastPatX = x;
    }
  }

  // Drag-and-drop routing: .json 渲染角色包 / .png & 酒馆角色卡 .json → 人设卡导入
  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.png')) {
        const b64 = await readFileAsBase64(file);
        const res = await window.petAPI.importCharaCard(file.name, b64);
        if (res && !res.ok) showToast(res.error || '角色卡解析失败', 3200);
        return;
      }
      if (!lower.endsWith('.json')) return;
      const text = await file.text();
      let parsed = null;
      try { parsed = JSON.parse(text); } catch {}
      const core = parsed && (parsed.data || parsed);
      const isCharaCard = parsed && !(parsed.layers && parsed.layers.face) &&
        (core?.description || core?.personality || core?.system_prompt);
      if (isCharaCard) {
        const b64 = await readFileAsBase64(file);
        const res = await window.petAPI.importCharaCard(file.name, b64);
        if (res && !res.ok) showToast(res.error || '角色卡解析失败', 3200);
        return;
      }
      await window.petAPI.importPackJson(file.name, text);
    } catch {
      showToast('角色包格式无效', 2200);
    }
  });

  let pointerDownPos = null;
  let holdTimer;
  let lastTapTime = -Infinity;
  let snackReady = 0;

  function cuddle() {
    motion.cuddle();
    playRilingCue('cuddle');
  }

  function snack(crop) {
    if (performance.now() < snackReady && crop == null) return;
    snackReady = performance.now() + 980;
    const box = pet.getBoundingClientRect();
    motion.snack();
    showFood(box.left + box.width / 2, box.top + box.height * 0.8, crop);
    playRilingCue('snack');
  }

  function stopPress() {
    clearTimeout(holdTimer);
    pointerDownPos = null;
    const wasDragging = stage.classList.contains('dragging');
    stage.classList.remove('dragging');
    pet.classList.remove('dragging');
    if (wasDragging && bubble.matches('.visible.actionable')) updateZones();
  }

  function cancelPress() {
    if (!pointerDownPos) return;
    stopPress();
    window.petAPI.stopDrag('cancel');
  }
  window.addEventListener('blur', cancelPress);

  window.addEventListener('pointerdown', e => {
    if (dial.visible) return;
    if (currentState.lockedClickThrough || currentState.suspended || pointerDownPos) return;
    if (e.button === 1) {
      e.preventDefault();
      snack();shore.touch('snack');
      return;
    }
    if (e.button !== 0) return;
    try { e.target.setPointerCapture(e.pointerId); } catch { return; }
    const box = pet.getBoundingClientRect();
    const press = pointerDownPos = {
      x: e.screenX, y: e.screenY, lastX: e.screenX, dir: 0, flips: 0, id: e.pointerId,
      u: (e.clientX - box.left) / box.width, v: (e.clientY - box.top) / box.height,
      docked: Boolean(currentState.peek),
    };
    window.petAPI.startDrag(e.clientX, e.clientY);
    if (press.docked) return;
    motion.nudge(0.055);
    holdTimer = setTimeout(() => {
      press.held = true;
      cuddle();shore.touch('cuddle');
    }, 520);
  });

  window.addEventListener('pointermove', e => {
    const press = pointerDownPos;
    if (!press || e.pointerId !== press.id) return;
    if (!press.drag && Math.hypot(e.screenX - press.x, e.screenY - press.y) > 5) {
      press.drag = true;
      clearTimeout(holdTimer);
      stage.classList.add('dragging');
      pet.classList.add('dragging');
      if (bubble.matches('.visible.actionable')) updateZones();
    }
    const dx = e.screenX - press.lastX;
    if (Math.abs(dx) > 36) {
      const dir = Math.sign(dx);
      if (press.dir && dir !== press.dir) press.flips++;
      press.dir = dir;
      press.lastX = e.screenX;
    }
  });

  const endPointer = event => {
    const press = pointerDownPos;
    if (!press || event.pointerId !== press.id) return;
    const released = event.type === 'pointerup';
    const moved = press.drag || (released && Math.hypot(event.screenX - press.x, event.screenY - press.y) > 5);
    stopPress();
    window.petAPI.stopDrag(!released ? 'cancel' : moved ? 'drag' : 'tap');
    if (!released || moved || press.held || press.docked) {
      if (released && press.flips >= 4) {
        motion.play('dizzy');
        playRilingCue('cheek');
        shore.touch('dizzy');
      }
      return;
    }
    const now = performance.now();
    if (now - lastTapTime < 240) {
      lastTapTime = -Infinity;
      motion.play('wink');
      playRilingCue('double');
      shore.touch('wink');
      return;
    }
    lastTapTime = now;
    // Zero-delay tactile response on pointerup (upgrades seamlessly to wink if 2nd tap arrives within 240ms)
    const isCheek = press.v > 0.50 && Math.abs(press.u - 0.5) > 0.115;
    if (handleMochiClickCombo(isCheek)) return;
    shore.touch(press.v < 0.37 ? 'cuddle' : isCheek ? 'cheek' : 'tap');
    if (press.v < 0.37) {
      motion.play('nod');
    } else if (isCheek) {
      motion.cheek(Math.sign(press.u - 0.5));
    } else {
      const hr = new Date().getHours();
      const nightPool = ['doze', 'curious', 'wink', 'shy'];
      const clip = (hr >= 23 || hr < 6) && reactionIdx % 3 === 0
        ? nightPool[(reactionIdx++) % nightPool.length]
        : REACTIONS[reactionIdx++ % REACTIONS.length].clip;
      motion.play(clip);
    }
  };

  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  window.addEventListener('lostpointercapture', endPointer);

  const dial = createDial(stage, () => {
    updateZones();
    // Dock-side menus translate and shrink the live pet without resizing its canvas.
    if (silhouette) window.petAPI.moveMask(maskBounds());
  }, clip => {
    shore.touch(clip);
    if (clip === 'snack') snack();
    else if (clip === 'cuddle') cuddle();
    else motion.play(clip);
  });
  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (dial.visible) {
      dial.close();
      if (!e.shiftKey) return;
    }
    window.petAPI.showContextMenu(e.shiftKey || chatOpen);
  });

  window.addEventListener(
    'wheel',
    (e) => {
      if (!e.altKey) return;
      e.preventDefault();
      window.petAPI.resizeStep(e.deltaY < 0 ? 1 : -1);
    },
    { passive: false },
  );

  window.petAPI.onCursor(({ x, y, inside, hit }) => {
    if (pointerDownPos || dial.visible) return;
    if (currentState.followCursor) pet.lookAt?.(x, y);
    if (currentState.lockedClickThrough || currentState.suspended || chatOpen) return;
    if (currentState.peek) motion.approach(x, y);
    else {
      if (inside) checkHeadPat(x, y, hit);
    }
  });

  const tally = document.getElementById('input-tally');
  function clearGazeTimers() {
    if (gazeTimer || companionTimer) pet.rest?.();
    clearTimeout(gazeTimer);
    clearTimeout(companionTimer);
    gazeTimer = companionTimer = 0;
  }
  // CSS cannot stop Web Animations already running when the preference changes.
  function syncEffects() {
    if (canAnimateUI()) return;
    emoteLayer.replaceChildren();
    for (const animation of tally.getAnimations({ subtree: true })) animation.cancel();
  }
  const motionObserver = new MutationObserver(syncEffects);
  motionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  reducedMotion.addEventListener('change', syncEffects);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelPress();
      syncEffects();
    }
  });
  function paintCounts(counts, animate) {
    for (const id of ['keys', 'clicks']) {
      const value = document.getElementById('tally-' + id);
      const text = counts[id].toLocaleString('zh-CN');
      if (value.textContent === text) continue;
      value.textContent = text;
      if (animate) {
        const icon = value.previousElementSibling;
        icon.getAnimations().forEach(a => a.cancel());
        icon.animate([{ transform: 'translateY(1px) scale(.85)' }, { transform: 'translateY(-1px) scale(1.13)' }, {}],
          { duration: 175, easing: 'ease-out' });
      }
    }
  }
  window.petAPI.onInputCounts(counts => {
    if (!tally.hidden) paintCounts(counts, canAnimateUI() && tally.checkVisibility());
  });
  window.petAPI.onState(st => {
    tally.hidden = !st.inputCounts;
    if (st.inputCounts) paintCounts(st.inputCounts, false);
    const previous = currentState;
    currentState = st;
    pet.setSuspended(st.suspended);
    stage.classList.toggle('paused',Boolean(st.suspended));
    pet.setBreathing(st.ambientIdle!==false && !st.peek,st.character);
    ambientEngine.setSuspended(Boolean(st.suspended));
    if (st.suspended) window.stopMusic?.();
    if (st.suspended || st.peek || st.lockedClickThrough) pet.relay?.clear();
    const switched = previous.character !== st.character || previous.packVersion !== st.packVersion;
    if (st.suspended || st.lockedClickThrough) cancelPress();
    if (switched || st.suspended || st.lockedClickThrough || (st.peek && !previous.peek)) {
      clearTimeout(holdTimer);
      clearGazeTimers();
      lastTapTime = -Infinity;
      voice.stop();
      ++soundRequest;
      stopSfx();
      closeBubble();
      emoteLayer.replaceChildren();
    }
    if (switched || st.chatRevision !== previous.chatRevision) clearChatMessages(false);
    if (st.characterName) chatTitle.title = chatTitle.textContent = st.characterName.split(' (')[0];
    chatProvider.title = chatProvider.textContent = st.chatReady ? st.provider : '离线轻聊';
    if (!chatBusy) chatInput.placeholder = st.chatReady ? '和我聊聊…' : '离线轻聊…';
    pet.maxFps = shore.value?.prefs.economy ? 24 : (st.maxFps ?? 60);
    shore.identify(st.character,st.characterName);
    if (st.size !== previous.size) {
      stage.style.setProperty('--pet-size', st.size + 'px');
      if (bubble.matches('.visible.actionable')) updateZones();
    }
    if (st.peek && chatOpen) toggleChatCapsule(false);
    stage.classList.toggle('ghost', Boolean(st.lockedClickThrough));
    stage.classList.toggle('auto-game', Boolean(st.autoGameGhost));
    stage.classList.toggle('crowned', Boolean(st.hasCrown));
    stage.dataset.halo = st.activeHalo || 'origin';
    stage.classList.toggle('peeking', Boolean(st.peek));
    if (st.peek) stage.dataset.edge = st.peek.edge;
    else delete stage.dataset.edge;
    if (st.peek || st.lockedClickThrough || st.suspended) syncEffects();
    if (st.peek || st.lockedClickThrough || st.suspended || switched) dial.close();
    motion.configure(st);
    if (!st.followCursor && previous.followCursor) pet.rest?.();
    chooseCharacter(st.character, st.packVersion);
  });

  window.petAPI.onHud(({ wpText = '', pomoText = '', clock = 'idle' }) => {
    if (hud.dataset.clock !== clock) hud.dataset.clock = clock;
    if (stamina.textContent !== wpText) stamina.textContent = wpText;
    if (focusTime.textContent !== pomoText) focusTime.textContent = pomoText;
    hud.classList.toggle('visible', Boolean(wpText || pomoText));
  });

  function paperAvailable(){
    return !currentState.peek&&!currentState.suspended&&!historyOpen&&!chatOpen&&!document.hidden&&
      !pet.classList.contains('dragging')&&!stage.classList.contains('dial');
  }
  window.petAPI.onPlayAction((clip, crop) => {
    if(clip==='happy'&&crop?.companion){
      if(pointerDownPos||dial.visible||chatOpen||currentState.lockedClickThrough)return;
      pet.lookAt?.(crop.x,crop.y);
      clearTimeout(companionTimer);
      companionTimer = setTimeout(() => {
        companionTimer = 0;
        if (!currentState.followCursor) pet.lookAt?.(innerWidth / 2, innerHeight / 2);
      }, 1400);
    }
    if(clip==='paper')return window.petAPI.paperReady(crop,paperAvailable()?pet.getBoundingClientRect().width:0);
    if(clip==='paper-contact'){
      if (paperAvailable() && canAnimateUI()) {
        motion.nudge(.1);motion.play('happy');
      }
      return;
    }
    if (clip === 'cheek') { motion.cheek(1); playRilingCue('cheek'); return; }
    if (clip === 'wink') playRilingCue('double');
    if (clip === 'cuddle') return cuddle();
    if (clip === 'snack') return snack(crop);
    if (clip === 'land') return motion.nudge(0.10);
    if (typeof clip === 'string' && clip.startsWith('expr:')) {
      pet.setAttribute('expression', clip.slice(5));
      return;
    }
    if (clip === 'cheer' || clip === 'starry' || clip === 'surprised') {
      motion.nudge(0.16);
    }
    motion.play(clip);
  });

  window.petAPI.onToast((msg) => {
    showToast(msg);
  });
  window.petAPI.onSay?.((msg) => {
    sayLine(msg);
  });
  window.petAPI.onActionToast?.((data) => {
    if (!data?.text) return;
    renderBubble(data.text, 6800, data.actionLabel && data.tab ? { label: data.actionLabel, tab: data.tab } : null);
  });

  window.petAPI.onHavenPrompt?.(notice => {
    if (!notice?.text || !paperAvailable() || currentState.isBuddy || currentState.lockedClickThrough ||
        pointerDownPos || dial.visible || bubble.classList.contains('visible')) return;
    const isNote=notice.kind==='note';
    renderBubble(notice.text, isNote?24_000:20_000);
    if(isNote)bubble.querySelector('span').classList.add('pet-note-text');
    const row=document.createElement('div');
    row.className='haven-buttons';
    let busy=false;
    const choices=isNote?[['dismiss','知道了'],['later','10 分钟后'],['done','完成']]
      :[['done',notice.kind==='task'?'完成':'做到了'],['later','10 分钟后']];
    for (const [id,label] of choices) {
      const btn=document.createElement('button');
      btn.className=id==='done'?'bubble-act-btn primary':'bubble-act-btn';btn.type='button';btn.textContent=label;
      if(isNote)btn.title=({dismiss:'这次先收起，之后照常提醒',later:'推迟 10 分钟再提醒',done:'完成这条便签，不再提醒'})[id];
      btn.onclick=async e=>{
        e.stopPropagation();
        if (busy || !row.isConnected) return;
        busy=true;
        if(id==='dismiss'){closeBubble();return}
        for (const option of row.children) option.disabled = true;
        const ok=await window.petAPI.answerHaven(notice.ticket,id).catch(()=>false);
        if (!row.isConnected || bubble.inert) return;
        closeBubble();
        showToast(!ok?'提醒已更新，去小站看看吧。':id==='later'?'好，稍后再提醒你。':isNote?'便签已完成，不再提醒啦。':'好，今天的小站里记下了。',2400);
      };
      row.append(btn);
    }
    bubbleGlass.append(row);
    bubble.classList.add('actionable');
    updateZones();
    window.petAPI.answerHaven(notice.ticket,'shown').then(ok=>{
      if (!ok && row.isConnected) closeBubble();
    }).catch(()=>{if(row.isConnected) closeBubble()});
  });

  // Phase 15: 双共鸣者贴贴对视（主副宠互看 ±14°，2.6s 后自然恢复自由视线）
  window.petAPI.onBuddyResonance?.((info) => {
    if (!info || !pet) return;
    pet.setGaze?.(info.yaw || 0, info.pitch || 0);
    if (info.clip) motion.play(info.clip);
    motion.nudge(0.14);
    clearTimeout(gazeTimer);
    gazeTimer = setTimeout(() => {
      gazeTimer = 0;
      pet.rest?.();
    }, 2600);
  });

  // 桌宠动作桥接命令：agent 状态 / 果冻戳 / 语音振幅包络
  window.petAPI.onBridgeCmd((cmd) => {
    if (!cmd || typeof cmd !== 'object') return;
    if (cmd.type === 'agent') {
      pet.setAgentState?.(cmd.state);
    } else if (cmd.type === 'poke') {
      motion.nudge(cmd.strength);
    } else if (cmd.type === 'voice') {
      pet.setVoiceAmplitude?.(cmd.amp);
    } else if (cmd.type === 'groove') {
      window.underlyingGroove(cmd.bpm);
    } else if (cmd.type === 'sfx-mute') {
      sfxMute = cmd.mute;
      if (sfxMute) { ++soundRequest; stopSfx(); }
    } else if (cmd.type === 'tts-mode') {
      if (ttsMode !== cmd.mode) voice.stop();
      ttsMode = cmd.mode || 'off';
    }
  });
})();
