// Black Shores Terminal — Boot Animation Orchestrator (v2)
// Hosts the 10.8s programmatic Canvas 2D boot sequence:
//   0.00–2.30s  Holographic lighthouse wireframe growth from lantern outward
//   2.00–4.20s  Radial reality wavefront materialization, red spider-lily sea & crimson tide mist
//   4.20–6.95s  Piers-first -> body -> lantern-last disintegration, curl wind-field ash storm & negative flash
//   6.52–7.52s  Dying lantern ash & gossamer silk bridge drawn into 5 intersecting waveforms
//   7.12–9.05s  Wave-triggered 39-stroke 3D bevel flips, velocity-gated dispersion & wave-to-echo morphing
//   8.90–10.8s  Ice-white specular lock-in sheen, settled logotype hold & smooth dissolve into Control Center
import { A, E, clamp, getPrefs, effectiveMotion, enterPage, uiTick } from './kinetics.js';
import { createBootEngine, BOOT_WIDTH, BOOT_HEIGHT, BOOT_DURATION } from './boot-engine.js';

const SEEN_KEY = 'omni-ui-opening-seen';

// Staggered Shell UI Entrance (called as title card dissolves into Control Center, or on skip/reduced)
function revealShell(instant = false) {
  const app = document.querySelector('.app');
  if (app) app.classList.remove('v37-opening-hold');

  if (instant || effectiveMotion() !== 'full') {
    return;
  }

  // 1. Brand wordmark glyph-by-glyph rise + emblem rotate-in
  const emblem = document.querySelector('.rail .coastBrand .v37-emblem');
  if (emblem) {
    A(emblem, [
      { transform: 'rotate(-90deg) scale(.35)', opacity: 0 },
      { transform: 'rotate(0deg) scale(1)', opacity: 1 },
    ], { duration: 720, delay: 40, easing: E.snap });
  }
  const wm = document.getElementById('wordmark');
  if (wm) {
    const txt = wm.dataset.orig || wm.textContent || '黑海岸终端';
    wm.dataset.orig = txt;
    wm.textContent = '';
    [...txt].forEach((ch, i) => {
      const sp = document.createElement('span');
      sp.className = 'glyph';
      sp.textContent = ch;
      wm.append(sp);
      A(sp, [
        { opacity: 0, transform: 'translateY(14px) skewX(-12deg)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 540, delay: 70 + i * 52, easing: E.expo });
    });
  }

  // 2. Nav items slide in staggered
  document.querySelectorAll('.rail .nav-item').forEach((item, i) => {
    A(item, [
      { opacity: 0, transform: 'translateX(-18px)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 520, delay: 110 + i * 38, easing: E.expo });
  });

  // 3. Topbar hairline draws left-to-right
  const hl = document.querySelector('.top .hl');
  if (hl) {
    hl.style.transformOrigin = 'left center';
    A(hl, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 680, delay: 140, easing: E.expo });
  }

  // 4. Home page staggered reveal
  const home = document.getElementById('tab-home');
  if (home && home.classList.contains('active')) {
    enterPage(home, 180);
  }
}

export function installOpening() {
  if (!window.settingsAPI) return null;

  let activeRun = null;

  function play(opts = {}) {
    if (activeRun) activeRun.finish(true);

    const motion = effectiveMotion();
    if (motion === 'off' && !opts.force) {
      revealShell(true);
      return;
    }

    const wrap = document.createElement('div');
    wrap.id = 'v37-opening';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483500;overflow:hidden;background:#000;pointer-events:auto;';

    // Reduced motion: serene 700ms ice-blue-to-white brand veil
    if (motion === 'reduced' && !opts.force) {
      wrap.style.display = 'grid';
      wrap.style.placeItems = 'center';
      const mark = document.createElement('div');
      mark.style.cssText = 'text-align:center;font:700 24px "Microsoft YaHei UI",sans-serif;letter-spacing:.26em;background:linear-gradient(180deg,#ffffff 0%,#eaf6ff 45%,#b8e0ff 78%,#7ec2fc 100%);-webkit-background-clip:text;color:transparent;';
      mark.innerHTML = '<div>黑海岸终端</div><div style="font:500 10px \'Cascadia Mono\',monospace;letter-spacing:.34em;margin-top:10px;opacity:.78">BLACK SHORES TERMINAL</div>';
      wrap.append(mark);
      document.body.append(wrap);
      const a = A(wrap, [{ opacity: 1 }, { opacity: 0 }], { duration: 620, delay: 180, easing: E.out, fill: 'forwards' });
      const done = () => {
        wrap.remove();
        revealShell(true);
        activeRun = null;
      };
      activeRun = { finish: done, seek: () => {}, time: () => 0 };
      if (a) a.finished.then(done, done);
      else setTimeout(done, 820);
      return;
    }

    const app = document.querySelector('.app');
    if (app) app.classList.add('v37-opening-hold');

    const cv = document.createElement('canvas');
    cv.width = BOOT_WIDTH;
    cv.height = BOOT_HEIGHT;
    cv.setAttribute('aria-label', '黑海岸终端建筑生成、消散与波纹字标开机动画');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:cover;object-position:50% 50%;cursor:pointer;';

    const syncFit = () => {
      cv.style.objectFit = window.innerWidth <= window.innerHeight ? 'contain' : 'cover';
    };
    syncFit();

    // Subtle cut-corner Skip button on bottom-right (fades gently during final title dissolve)
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'cut-sm';
    skipBtn.textContent = '跳过开场 · ESC';
    skipBtn.style.cssText = [
      'position:absolute;right:26px;bottom:22px;z-index:5;height:34px;padding:0 15px;',
      'border:1px solid rgba(184,224,255,0.28);background:rgba(4,7,12,0.62);backdrop-filter:blur(6px);',
      'color:#e6f4ff;font:600 11px "Cascadia Mono","Microsoft YaHei UI",monospace;letter-spacing:.18em;',
      'cursor:pointer;transition:border-color .2s,background .2s,opacity .25s;',
    ].join('');

    wrap.append(cv, skipBtn);
    document.body.append(wrap);

    const urlParams = new URLSearchParams(location.search);
    const engine = createBootEngine(cv, {
      negative: opts.negative !== undefined ? opts.negative : urlParams.get('negative') !== '0',
      subtitle: opts.subtitle !== undefined ? opts.subtitle : urlParams.get('subtitle') !== '0',
      getViewport: () => ({ w: window.innerWidth, h: window.innerHeight }),
    });

    let rafId = 0;
    let manualPaused = !!opts.manual;
    let shellRevealed = false;
    let planetCoalesced = false;
    let endedDispatched = false;
    let position = 0;
    let t0 = -1;
    const TOTAL = engine.duration || BOOT_DURATION;

    function cleanup(skipped = false) {
      if (!activeRun) return;
      activeRun = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', syncFit);
      engine.dispose();
      cv.width = 1;
      cv.height = 1;
      wrap.remove();
      if (!shellRevealed) {
        shellRevealed = true;
        revealShell(skipped);
      }
      if (skipped) {
        window.ShorePlanet?.syncRunning?.();
      }
      if (!skipped && !endedDispatched) {
        endedDispatched = true;
        window.dispatchEvent(new Event('bootend'));
      }
    }

    function onKey(e) {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        uiTick('click');
        cleanup(true);
      }
    }
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', syncFit, { passive: true });
    skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      uiTick('click');
      cleanup(true);
    });
    cv.addEventListener('click', () => {
      uiTick('click');
      cleanup(true);
    });

    function renderAt(t) {
      position = Math.max(0, Math.min(TOTAL, t));
      engine.render(position);

      // Keep skip button unobtrusive and dissolve it as the final title settles
      const btnAlpha = position < 9.65 ? 0.86 : clamp(1 - (position - 9.65) / 0.45) * 0.86;
      skipBtn.style.opacity = String(btnAlpha);

      // Seamless dissolve into live Control Center & 3D Particle Planet during final 0.62s fade-out
      if (!manualPaused) {
        if (position >= 10.16 && !shellRevealed) {
          shellRevealed = true;
          revealShell(false);
        }
        if (position >= 10.18 && !planetCoalesced) {
          planetCoalesced = true;
          window.ShorePlanet?.coalesce?.(960);
        }
        wrap.style.opacity = position < 10.18 ? '1' : String(clamp(1 - (position - 10.18) / 0.62));
      } else {
        wrap.style.opacity = '1';
      }
    }

    function seek(sec) {
      if (!activeRun) return;
      manualPaused = true;
      cancelAnimationFrame(rafId);
      renderAt(sec);
    }

    activeRun = { finish: cleanup, seek, time: () => position };

    function frame(now) {
      if (!activeRun || manualPaused) return;
      if (t0 < 0) t0 = now;
      const t = (now - t0) / 1000;
      if (t >= TOTAL) {
        renderAt(TOTAL);
        cleanup(false);
        return;
      }
      renderAt(t);
      rafId = requestAnimationFrame(frame);
    }

    renderAt(0);
    if (!manualPaused) {
      rafId = requestAnimationFrame(frame);
    }
  }

  function maybePlay() {
    const prefs = getPrefs();
    const pref = prefs.opening || 'launch';
    if (pref === 'off') {
      revealShell(true);
      return false;
    }
    if (pref === 'launch') {
      const bootId = new URLSearchParams(location.search).get('boot') || 'default';
      try {
        if (localStorage.getItem(SEEN_KEY) === bootId) {
          revealShell(true);
          return false;
        }
        localStorage.setItem(SEEN_KEY, bootId);
      } catch {}
    }
    play();
    return true;
  }

  function replay(opts = {}) {
    play({ ...opts, force: true });
  }

  function skip() {
    activeRun?.finish?.(true);
  }

  function seek(sec) {
    activeRun?.seek?.(sec);
  }

  const api = {
    maybePlay,
    replay,
    skip,
    seek,
    duration: BOOT_DURATION,
    get time() { return activeRun ? activeRun.time() : 0; },
    isPlaying: () => !!activeRun,
  };
  window.ShoreOpening = api;
  return api;
}
