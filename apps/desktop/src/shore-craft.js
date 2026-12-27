'use strict';
/* =========================================================================
   Black Shores Terminal — Shore Craft Kinetics & Spatial Exhibition Layer
   - Compositor-only leaf pointer glaze (zero child style recalc / zero layout thrash)
   - Non-uniform choreographed view & deck waves (<= 320ms, interruptible)
   - Sliding compositor tab beacon & 3D Space Studio spatial emergence + parallax
   - Respects prefers-reduced-motion, data-motion="off|reduced" & pointer: fine
   ========================================================================= */
(() => {
  const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
  const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const fineHoverMQ = matchMedia('(hover: hover) and (pointer: fine)');

  const motionLevel = () => document.documentElement.dataset.motion || 'full';
  const isReduced = () =>
    reducedMQ.matches ||
    motionLevel() === 'off' ||
    motionLevel() === 'reduced' ||
    Boolean(window.ShoreKinetics?.isReduced?.());
  const isOff = () =>
    reducedMQ.matches ||
    motionLevel() === 'off' ||
    Boolean(window.ShoreKinetics?.isOff?.());
  const canGlaze = () => !isReduced() && fineHoverMQ.matches;

  function cancelAndPlay(el, frames, opts) {
    if (!el || typeof el.animate !== 'function') return;
    try {
      for (const a of el.getAnimations()) a.cancel();
      el.animate(frames, opts);
    } catch {}
  }

  /* -----------------------------------------------------------------------
     1. COMPOSITOR-ONLY LEAF POINTER GLAZE
     Uses a single zero-child <i class="craft-glaze"> inside a clipped wrapper.
     Bounding rect is cached on pointerenter so pointermove does ZERO layout reads
     and updates ONLY transform: translate3d() on the leaf node.
     ----------------------------------------------------------------------- */
  const GLAZE_SELECTOR = [
    '#tab-home .hero-l',
    '#tab-roster #charGrid .char-card',
    '#tab-community .v38-comm-col',
    '#v38ArcadeOverlay .ar-deck button',
  ].join(',');

  let activeHost = null;
  let activeGlaze = null;
  let activeRect = null;
  let pendingX = 0;
  let pendingY = 0;
  let glazeRaf = 0;

  function ensureGlazeLeaf(host) {
    let clip = host.querySelector(':scope > .craft-glaze-clip');
    if (!clip) {
      clip = document.createElement('span');
      clip.className = 'craft-glaze-clip';
      clip.setAttribute('aria-hidden', 'true');
      const leaf = document.createElement('i');
      leaf.className = 'craft-glaze';
      if (host.closest('#v38ArcadeOverlay')) leaf.classList.add('is-dark');
      clip.appendChild(leaf);
      host.appendChild(clip);
      return leaf;
    }
    return clip.firstElementChild;
  }

  function flushGlaze() {
    glazeRaf = 0;
    if (!activeGlaze || !activeRect) return;
    const x = pendingX - activeRect.left;
    const y = pendingY - activeRect.top;
    activeGlaze.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }

  function releaseGlaze() {
    if (glazeRaf) {
      cancelAnimationFrame(glazeRaf);
      glazeRaf = 0;
    }
    if (activeGlaze) activeGlaze.classList.remove('is-lit');
    activeHost = null;
    activeGlaze = null;
    activeRect = null;
  }

  document.addEventListener('pointerover', (ev) => {
    if (!canGlaze() || ev.pointerType !== 'mouse') return;
    const host = ev.target?.closest?.(GLAZE_SELECTOR);
    if (!host || host === activeHost) return;
    releaseGlaze();
    activeHost = host;
    activeGlaze = ensureGlazeLeaf(host);
    activeRect = host.getBoundingClientRect();
    pendingX = ev.clientX;
    pendingY = ev.clientY;
    flushGlaze();
    activeGlaze.classList.add('is-lit');
  }, { passive: true });

  document.addEventListener('pointermove', (ev) => {
    if (!activeHost || !activeGlaze) return;
    if (!canGlaze()) {
      releaseGlaze();
      return;
    }
    pendingX = ev.clientX;
    pendingY = ev.clientY;
    if (!glazeRaf) glazeRaf = requestAnimationFrame(flushGlaze);
  }, { passive: true });

  document.addEventListener('pointerout', (ev) => {
    if (!activeHost) return;
    const next = ev.relatedTarget;
    if (next && activeHost.contains(next)) return;
    releaseGlaze();
  }, { passive: true });

  window.addEventListener('blur', releaseGlaze);
  window.addEventListener('resize', () => {
    if (activeHost) activeRect = activeHost.getBoundingClientRect();
  }, { passive: true });

  /* -----------------------------------------------------------------------
     2. NON-UNIFORM CHOREOGRAPHED PAGE SWITCH WAVES (<= 320ms, Interruptible)
     Lead travels most (10px), Support follows with shrinking gaps,
     Decoration fades gently without movement.
     ----------------------------------------------------------------------- */
  const NON_UNIFORM_GAPS = [0, 26, 48, 66, 82, 96, 108, 118];

  function animateWave(elements, { distance = 10, duration = 220, scale = 0.985 } = {}) {
    if (isOff()) return;
    const gentle = isReduced();
    elements.forEach((el, i) => {
      if (!el || el.hidden) return;
      const delay = gentle ? 0 : (NON_UNIFORM_GAPS[Math.min(i, NON_UNIFORM_GAPS.length - 1)]);
      const dist = gentle ? 0 : Math.max(4, distance - Math.min(i, 4));
      const frames = gentle
        ? [{ opacity: 0.4 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: `translate3d(0, ${dist}px, 0) scale(${scale})` },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          ];
      cancelAndPlay(el, frames, {
        duration: gentle ? 140 : duration,
        delay,
        easing: EASE_OUT,
        fill: 'backwards',
      });
    });
  }

  function runPageChoreography(tab) {
    if (!tab || isOff()) return;
    if (tab === 'home') {
      const card = document.querySelector('#tab-home .hero-l');
      if (card) animateWave([card], { distance: 10, duration: 240, scale: 0.986 });
    } else if (tab === 'roster') {
      const cards = [...document.querySelectorAll('#tab-roster #charGrid .char-card')].slice(0, 12);
      if (cards.length) animateWave(cards, { distance: 10, duration: 220, scale: 0.984 });
    } else if (tab === 'community') {
      const cols = [...document.querySelectorAll('#tab-community .v38-comm-col, #tab-community #notesBody > .section:last-child')];
      if (cols.length) animateWave(cols, { distance: 10, duration: 230, scale: 0.988 });
    } else if (tab === 'appearance') {
      const secs = [...document.querySelectorAll('#tab-appearance .section')].slice(0, 3);
      if (secs.length) animateWave(secs, { distance: 9, duration: 220, scale: 0.99 });
      const idx = document.getElementById('appearanceIndex');
      if (idx && !isReduced()) {
        cancelAndPlay(idx, [{ opacity: 0 }, { opacity: 1 }], { duration: 190, easing: EASE_OUT });
      }
    }
  }

  function bindAppTabObserver() {
    const app = document.querySelector('.app');
    if (!app) return;
    let lastTab = app.dataset.active || 'home';
    new MutationObserver(() => {
      const cur = app.dataset.active;
      if (!cur || cur === lastTab) return;
      lastTab = cur;
      requestAnimationFrame(() => runPageChoreography(cur));
    }).observe(app, { attributes: true, attributeFilter: ['data-active'] });
  }

  /* -----------------------------------------------------------------------
     3. STAR SEA ARCADE & FLAGSHIP 「3D SPACE STUDIO」 EXHIBITION ENHANCEMENTS
     - Atmospheric refraction layer (.craft-ar-atmo)
     - Compositor sliding section beacon (.craft-ar-beacon)
     - Non-uniform deck wave on section change
     - Spatial depth emergence & subtle pointer parallax on 3D artwork
     - Live semantic status class on #v38aPierStatus
     ----------------------------------------------------------------------- */
  function enhanceArcadeOverlay(overlay) {
    if (!overlay || overlay.dataset.craftBound === '1') return;
    overlay.dataset.craftBound = '1';

    // A. Inject non-interactive spatial atmosphere layer into .ar-scene
    const scene = overlay.querySelector('.ar-scene');
    if (scene && !scene.querySelector('.craft-ar-atmo')) {
      const atmo = document.createElement('div');
      atmo.className = 'craft-ar-atmo';
      atmo.setAttribute('aria-hidden', 'true');
      scene.insertBefore(atmo, scene.firstChild);
    }

    // B. Sliding compositor beacon inside #arSections
    const sections = overlay.querySelector('#arSections');
    let beacon = null;
    if (sections && !sections.querySelector('.craft-ar-beacon')) {
      beacon = document.createElement('i');
      beacon.className = 'craft-ar-beacon';
      beacon.setAttribute('aria-hidden', 'true');
      sections.appendChild(beacon);
      sections.classList.add('has-beacon');
    } else if (sections) {
      beacon = sections.querySelector('.craft-ar-beacon');
    }

    const syncBeacon = (instant = false) => {
      if (!sections || !beacon) return;
      const activeBtn = sections.querySelector('button[aria-pressed="true"]');
      if (!activeBtn || !activeBtn.offsetWidth) {
        beacon.style.opacity = '0';
        return;
      }
      if (instant || isOff()) beacon.style.transition = 'none';
      const pad = Math.min(10, activeBtn.offsetWidth * 0.08);
      const w = Math.max(24, activeBtn.offsetWidth - pad * 2);
      const x = activeBtn.offsetLeft + pad;
      beacon.style.opacity = '1';
      beacon.style.width = `${w}px`;
      beacon.style.transform = `translate3d(${x}px, 0, 0)`;
      if (instant || isOff()) {
        void beacon.offsetWidth;
        beacon.style.transition = '';
      }
    };

    if (sections) {
      new MutationObserver(() => requestAnimationFrame(() => syncBeacon(false))).observe(sections, {
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-pressed'],
      });
      window.addEventListener('resize', () => syncBeacon(true), { passive: true });
    }

    // C. Observe section / visibility transitions on overlay
    let lastSection = overlay.dataset.section || '';
    let wasHidden = overlay.hidden;
    new MutationObserver(() => {
      const curSection = overlay.dataset.section || '';
      const nowHidden = overlay.hidden;
      if (wasHidden && !nowHidden) {
        requestAnimationFrame(() => syncBeacon(true));
      }
      wasHidden = nowHidden;

      if (!nowHidden && curSection && curSection !== lastSection) {
        lastSection = curSection;
        requestAnimationFrame(() => {
          syncBeacon(false);
          const deck =
            curSection === 'studio3d'
              ? overlay.querySelector('#v38aStudio3dStrip')
              : curSection === 'workshop'
                ? overlay.querySelector('#v38aPierStrip')
                : overlay.querySelector('#v38aModeDeck');
          if (deck && !deck.hidden) {
            animateWave([...deck.querySelectorAll('button')], {
              distance: curSection === 'studio3d' ? 12 : 9,
              duration: 240,
              scale: 0.982,
            });
          }
        });
      }
    }).observe(overlay, { attributes: true, attributeFilter: ['data-section', 'hidden', 'data-view'] });

    // D. Spatial depth emergence when #arStudioArt swaps 3D exhibit artwork
    const studioArt = overlay.querySelector('#arStudioArt');
    if (studioArt) {
      new MutationObserver(() => {
        const svg = studioArt.querySelector('.ar-cover');
        if (!svg || isOff()) return;
        const frames = isReduced()
          ? [{ opacity: 0.45 }, { opacity: 1 }]
          : [
              { opacity: 0.32, transform: 'translate3d(16px, 4px, 0) scale(1.036)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            ];
        cancelAndPlay(svg, frames, {
          duration: isReduced() ? 160 : 300,
          easing: EASE_OUT,
        });
      }).observe(studioArt, { childList: true });
    }

    // E. Subtle compositor pointer parallax on 3D artwork (studio3d & workshop)
    if (scene && studioArt) {
      let sceneRect = null;
      let px = 0;
      let py = 0;
      let paraRaf = 0;

      const applyParallax = () => {
        paraRaf = 0;
        const svg = studioArt.querySelector('.ar-cover');
        if (!svg || !sceneRect || studioArt.hidden) return;
        const nx = (px - sceneRect.left) / Math.max(1, sceneRect.width) - 0.5;
        const ny = (py - sceneRect.top) / Math.max(1, sceneRect.height) - 0.5;
        const tx = (-nx * 10).toFixed(2);
        const ty = (-ny * 6).toFixed(2);
        svg.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.02)`;
      };

      scene.addEventListener('pointerenter', () => {
        if (!canGlaze() || studioArt.hidden) return;
        sceneRect = scene.getBoundingClientRect();
      }, { passive: true });

      scene.addEventListener('pointermove', (ev) => {
        if (!sceneRect || !canGlaze() || studioArt.hidden) return;
        px = ev.clientX;
        py = ev.clientY;
        if (!paraRaf) paraRaf = requestAnimationFrame(applyParallax);
      }, { passive: true });

      scene.addEventListener('pointerleave', () => {
        sceneRect = null;
        if (paraRaf) {
          cancelAnimationFrame(paraRaf);
          paraRaf = 0;
        }
        const svg = studioArt.querySelector('.ar-cover');
        if (svg) svg.style.transform = '';
      }, { passive: true });
    }

    // F. Semantic state classes on #v38aPierStatus ("载入中" vs "自动保存"/"已保存"/"已读档")
    const pierStatus = overlay.querySelector('#v38aPierStatus');
    if (pierStatus) {
      const syncStatusClass = () => {
        const txt = (pierStatus.textContent || '').trim();
        const loading = txt.includes('载入') || txt.includes('加载');
        pierStatus.classList.toggle('is-loading', loading);
        pierStatus.classList.toggle('is-saved', !loading && txt.length > 0);
      };
      syncStatusClass();
      new MutationObserver(syncStatusClass).observe(pierStatus, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }

    requestAnimationFrame(() => syncBeacon(true));
  }

  function watchArcadeMount() {
    const existing = document.getElementById('v38ArcadeOverlay');
    if (existing) enhanceArcadeOverlay(existing);
    new MutationObserver((records) => {
      for (const rec of records) {
        for (const node of rec.addedNodes) {
          if (node.nodeType === 1 && node.id === 'v38ArcadeOverlay') {
            enhanceArcadeOverlay(node);
          }
        }
      }
    }).observe(document.body, { childList: true });
  }

  function init() {
    bindAppTabObserver();
    watchArcadeMount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
