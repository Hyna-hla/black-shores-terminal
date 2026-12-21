(() => {
  'use strict';

  const SOUND_KEY = 'omni-pet-sound';
  const motionOff = matchMedia('(prefers-reduced-motion: reduce)');
  const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1c2 8 3 9 11 11-8 2-9 3-11 11C10 15 9 14 1 12 9 10 10 9 12 1Z"/></svg>';
  const CLIPS = ['happy', 'greet', 'curious', 'shy', 'nod', 'starry', 'cheer'];

  // Browser previews use the same allowlisted, original-speed clips as the native app.
  const files = new Map([['tap','tap'],['cheek','cheek'],['dizzy','cheek'],
    ['cuddle','cuddle'],['snack','snack'],['double','double']]);
  let webClip, lastWebPlayMs = -Infinity;
  function playWebFallback(cue, preview = false) {
    const now = performance.now();
    if (!preview && now - lastWebPlayMs < (cue === 'double' ? 80 : 180)) return;
    lastWebPlayMs = now;
    webClip?.pause();
    webClip = new Audio('vendor/sfx/riling_' + (files.get(cue) || 'tap') + '.wav');
    webClip.volume = .92;
    webClip.play().catch(() => {});
  }

  window.petAudio = {
    isEnabled() {
      const host = window.AndroidPet;
      if (host?.isPetSoundOn) {
        try { return Boolean(host.isPetSoundOn()); } catch {}
      }
      return localStorage.getItem(SOUND_KEY) !== 'off';
    },
    setEnabled(on) {
      const val = Boolean(on);
      localStorage.setItem(SOUND_KEY, val ? 'on' : 'off');
      if (!val) webClip?.pause();
      try { window.AndroidPet?.setPetSoundOn?.(val); } catch {}
    },
    customName() {
      try { return window.AndroidPet?.getCustomAudioName?.() || ''; } catch { return ''; }
    },
    play(cue = 'tap') {
      if (!this.isEnabled()) return;
      window.shorePlayer?.send('duck');
      const host = window.AndroidPet;
      if (host?.playPetCry) {
        try { host.playPetCry(cue); return; } catch {}
      }
      playWebFallback(cue);
    },
    preview(cue = 'cuddle') {
      window.shorePlayer?.send('duck');
      const host = window.AndroidPet;
      if (host?.previewPetCry) {
        try { return String(host.previewPetCry(cue) || 'ok'); } catch { return 'error'; }
      }
      playWebFallback(cue, true);
      return 'ok';
    },
    openPicker() {
      const host = window.AndroidPet;
      if (host?.openAudioPicker) {
        host.openAudioPicker();
        return true;
      }
      return false;
    },
    clearCustom() {
      try { window.AndroidPet?.clearCustomAudio?.(); } catch {}
    },
  };

  window.bindPetStage = function bindPetStage(options) {
    const {
      zone,
      stage,
      pet,
      gestures,
      getMode = () => 'full',
      onSpeech = () => {},
    } = options;

    let clipIdx = 0;
    let downPt = null;
    let activeMode = 'off';
    let captureTarget = null;
    let moved = false;
    let patFlips = 0;
    let shakeFlips = 0;
    let lastSweepX = null;
    let lastSweepDir = 0;
    const doubleWindow = 260;
    let tapTimer = 0;
    let restTimer = 0;
    let arcTimer = 0, holdTimer;
    function cancelHold() {
      clearTimeout(holdTimer);
      stage.classList.remove('holding');
    }

    function pulseArc() {
      if (motionOff.matches) return;
      const arc = stage.querySelector('.stage-arc');
      if (!arc || getComputedStyle(arc).display === 'none') return;
      clearTimeout(arcTimer);
      arc.classList.remove('pulsing');
      void arc.getBoundingClientRect();
      arc.classList.add('pulsing');
      arcTimer = setTimeout(() => arc.classList.remove('pulsing'), 480);
    }

    function spawnSparkles(clientX, clientY, count = 2) {
      if (motionOff.matches) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const bx = typeof clientX === 'number' ? clientX - rect.left : rect.width * 0.5;
      const by = typeof clientY === 'number' ? clientY - rect.top : rect.height * 0.34;
      for (let i = 0; i < count; i++) {
        const existing = stage.querySelectorAll('.pet-sparkle');
        if (existing.length >= 6) existing[0].remove();
        const el = document.createElement('span');
        el.className = 'pet-sparkle';
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = STAR_SVG;
        const spread = (i - (count - 1) / 2) * 18 + (Math.random() * 10 - 5);
        el.style.left = Math.max(12, Math.min(rect.width - 12, bx + spread * 0.45)) + 'px';
        el.style.top = Math.max(12, Math.min(rect.height - 12, by + (Math.random() * 8 - 4))) + 'px';
        el.style.setProperty('--sx', spread.toFixed(1) + 'px');
        el.style.setProperty('--sy', (22 + Math.random() * 14).toFixed(1) + 'px');
        const remove = () => el.remove();
        el.addEventListener('animationend', remove, { once: true });
        setTimeout(remove, 680);
        stage.appendChild(el);
      }
    }

    function trackTouch(e) {
      const b = pet.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      pet.lookAt?.(cx + 2 * (e.clientX - cx), cy + 2.6 * (e.clientY - cy));
    }

    function triggerGesture(kind, opts = {}) {
      stage.dispatchEvent(new CustomEvent('tidal-reply',{detail:kind}));
      const remember=()=>stage.dispatchEvent(new CustomEvent('shore-touch',{detail:kind}));
      if(opts.speech!==false&&!opts.awaitDouble)remember();
      clearTimeout(tapTimer);
      tapTimer = 0;
      const b = pet.getBoundingClientRect();
      const cx = opts.x ?? (b.left + b.width * 0.5);
      const cy = opts.y ?? (b.top + b.height * (kind === 'cuddle' ? 0.24 : 0.45));
      if (kind === 'cuddle') {
        gestures.cuddle();
        window.petAudio.play('cuddle');
        window.petHaptic?.('confirm');
        pulseArc();
        spawnSparkles(cx, cy, 3);
      } else if (kind === 'cheek') {
        gestures.cheek(opts.side || 1);
        window.petAudio.play('cheek');
        window.petHaptic?.('tick');
        pulseArc();
        spawnSparkles(cx, cy, 2);
      } else if (kind === 'snack') {
        gestures.snack();
        window.petAudio.play('snack');
        window.petHaptic?.('confirm');
        pulseArc();
        spawnSparkles(cx, cy, 3);
      } else if (kind === 'double') {
        pet.play?.('wink');
        gestures.nudge(0.12);
        window.petAudio.play('double');
        window.petHaptic?.('confirm');
        pulseArc();
        spawnSparkles(cx, cy, 3);
      } else if (kind === 'dizzy') {
        pet.play?.('dizzy');
        window.petAudio.play('dizzy');
        window.petHaptic?.('medium');
      } else {
        pet.play?.(CLIPS[clipIdx++ % CLIPS.length]);
        gestures.nudge(0.1);
        // Motion and haptics are immediate. Double taps should only play the two-note take.
        if (opts.awaitDouble) {
          tapTimer = setTimeout(() => {
            tapTimer = 0;
            if (!document.hidden && getMode() === 'full' && !document.documentElement.classList.contains('atlas-visible')) {
              remember();window.petAudio.play('tap');
            }
          }, doubleWindow);
        } else window.petAudio.play('tap');
        window.petHaptic?.('light');
        pulseArc();
        spawnSparkles(cx, cy, 2);
      }
    }

    function onDown(e) {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target.closest('button')) return;
      const mode = getMode();
      if (mode === 'off') return;
      if (mode === 'mini' && !stage.contains(e.target)) return;

      clearTimeout(restTimer);
      activeMode = mode;
      captureTarget = mode === 'mini' ? null : zone;
      if (captureTarget) {
        try { captureTarget.setPointerCapture(e.pointerId); } catch {}
      }
      document.body.classList.add('pet-touching');
      window.petTilt?.setTouching?.(true);
      downPt = { id: e.pointerId, x: e.clientX, y: e.clientY };
      moved = false;
      cancelHold();
      if (mode === 'full' && stage.contains(e.target)) {
        stage.classList.add('holding');
        holdTimer = setTimeout(() => {
          cancelHold();
          if (!downPt || moved || getMode() !== 'full' || document.hidden ||
              document.documentElement.classList.contains('atlas-visible')) return;
          moved = true;
          triggerGesture('cuddle');
        }, 450);
      }
      patFlips = 0;
      shakeFlips = 0;
      lastSweepX = e.clientX;
      lastSweepDir = 0;
      trackTouch(e);
    }

    function onMove(e) {
      if (!downPt || e.pointerId !== downPt.id) return;
      if (Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) > 8) { moved = true; cancelHold(); }
      trackTouch(e);

      if (activeMode !== 'full') return;
      const box = pet.getBoundingClientRect();
      const relY = (e.clientY - box.top) / Math.max(1, box.height);
      if (lastSweepX != null) {
        const dx = e.clientX - lastSweepX;
        if (relY >= 0 && relY <= 0.44 && Math.abs(dx) > 16) {
          const dir = Math.sign(dx);
          if (lastSweepDir && dir !== lastSweepDir) {
            patFlips++;
            if (patFlips >= 3) {
              patFlips = 0;
              shakeFlips = 0;
              triggerGesture('cuddle', { x: e.clientX, y: box.top + box.height * 0.2 });
            }
          }
          lastSweepDir = dir;
          lastSweepX = e.clientX;
        } else if (Math.abs(dx) > 48) {
          const dir = Math.sign(dx);
          if (lastSweepDir && dir !== lastSweepDir) {
            shakeFlips++;
            if (shakeFlips >= 4) {
              shakeFlips = 0;
              triggerGesture('dizzy');
            }
          }
          lastSweepDir = dir;
          lastSweepX = e.clientX;
        }
      }
    }

    function onEnd(e) {
      if (!downPt || e.pointerId !== downPt.id) return;
      cancelHold();
      const wasTap = !moved && e.type === 'pointerup';
      const pt = downPt;
      const mode = activeMode;
      downPt = null;
      activeMode = 'off';
      captureTarget = null;
      document.body.classList.remove('pet-touching');
      window.petTilt?.setTouching?.(false);

      if (wasTap) {
        if (mode === 'mini') {
          pet.play?.('wink');
          gestures.nudge(0.08);
          window.petAudio.play('tap');
          window.petHaptic?.('light');
        } else {
          const box = pet.getBoundingClientRect();
          const u = (pt.x - box.left) / Math.max(1, box.width);
          const v = (pt.y - box.top) / Math.max(1, box.height);
          const isCheek = v > 0.46 && v < 0.78 && u > 0.12 && u < 0.88 && Math.abs(u - 0.5) > 0.11;
          if (isCheek) {
            triggerGesture('cheek', { side: Math.sign(u - 0.5), x: pt.x, y: pt.y });
          } else {
            triggerGesture(tapTimer ? 'double' : 'tap', { x: pt.x, y: pt.y, awaitDouble: true });
          }
        }
      }

      restTimer = setTimeout(() => {
        if (!downPt) pet.rest?.();
      }, 1100);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelHold(); clearTimeout(tapTimer); tapTimer = 0; }
    });
    zone.addEventListener('pointerdown', onDown);
    zone.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    zone.addEventListener('lostpointercapture', onEnd);
    stage.addEventListener('lostpointercapture', onEnd);

    stage.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const mode = getMode();
      if (mode === 'off') return;
      e.preventDefault();
      if (mode === 'mini') {
        pet.play?.('wink');
        window.petAudio.play('tap');
        window.petHaptic?.('light');
      } else {
        triggerGesture('tap');
      }
    });

    return { pulseArc, spawnSparkles, triggerGesture };
  };
})();
