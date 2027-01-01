'use strict';
// Desktop frame interactions. The page router and character renderer retain
// ownership of their own state, focus, scrolling and painting.
(() => {
  const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
  const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const fineHoverMQ = matchMedia('(hover: hover) and (pointer: fine)');
  const root = document.documentElement;
  const isOff = () => document.hidden || root.hasAttribute('data-window-hidden') || root.hasAttribute('data-ts-view') ||
    reducedMQ.matches || root.dataset.motion === 'off' || window.ShoreKinetics?.isOff?.();
  const isReduced = () => isOff() || root.dataset.motion === 'reduced' || window.ShoreKinetics?.isReduced?.();
  const canGlaze = () => !isReduced() && fineHoverMQ.matches;

  const effects = new WeakMap();
  function cancelAndPlay(el, frames, opts) {
    if (!el?.animate) return;
    effects.get(el)?.cancel();
    effects.set(el, el.animate(frames, opts));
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

  // The arcade deck retains its own local wave.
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

  function bindNavigation() {
    const nav = document.getElementById('mainNav');
    const more = document.getElementById('shoreMorePanel');
    const icons = {
      accounts: 'M3 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM16 4a3.5 3.5 0 0 1 0 6.5M17 13.5q4 1 4 6',
      videos: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
      github: 'M6 14V8m0 6q0-3 5-3t6-3M9 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
      btnStreakPill: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5',
      btnCrystalsPill: 'M3 9l4-5h10l4 5-9 12ZM3 9h18M9 9l3-5 3 5-3 12Z',
      cmdBtn: 'M9 9H6a3 3 0 1 1 3-3v12a3 3 0 1 1-3-3h12a3 3 0 1 1-3 3V6a3 3 0 1 1 3 3Z',
    };
    for (const btn of more.querySelectorAll('button')) {
      const d = icons[btn.dataset.extra || btn.id];
      if (!d || btn.querySelector('svg')) continue;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      const path = document.createElementNS(ns, 'path');
      svg.setAttribute('class', 'shore-ico');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('viewBox', '0 0 24 24');
      path.setAttribute('d', d);
      svg.append(path);
      btn.prepend(svg);
    }
    document.getElementById('findAnything')?.setAttribute('aria-keyshortcuts', 'Control+k');

    // Arrow keys move focus; Enter/Space retain the router's native click.
    // settings.js already owns Up/Down, Escape and focusout in the menu.
    function navigate(e) {
      if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const inRail = e.currentTarget === nav;
      if (!inRail && more.hidden) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.stopPropagation(); // Do not switch the companion behind the menu.
        return;
      }
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (e.key !== 'Home' && e.key !== 'End' && !(inRail && step)) return;
      const items = [...(inRail ? nav : more).querySelectorAll('button:enabled:not([hidden])')];
      const index = e.key === 'Home' ? 0 : e.key === 'End' ? -1
        : (items.indexOf(e.target) + step + items.length) % items.length;
      e.preventDefault();
      e.stopPropagation();
      items.at(index)?.focus();
    }
    nav.addEventListener('keydown', navigate);
    document.getElementById('shoreTools').addEventListener('keydown', navigate);
  }

  function bindShellMotion() {
    const app = document.querySelector('.app');
    const extras = document.querySelectorAll('#shoreMorePanel [data-extra]');
    const pet = document.querySelector('#petbox .breathe');
    const dial = document.getElementById('astroSvg');
    const title = document.getElementById('partnerName');
    function settleLettering() {
      const strokes = title.getAnimations({ subtree: true });
      if (isReduced()) {
        for (const stroke of strokes) {
          if (stroke.effect.getTiming().iterations === 1) stroke.finish();
        }
      }
      // Lettering leaves invisible tracing strokes with fill:both/forwards.
      // Retaining their blend layers softens the final SVG at fractional DPI.
      const traces = strokes.filter(({ effect }) =>
        ['both', 'forwards'].includes(effect.getTiming().fill) &&
        effect.getKeyframes().at(-1)?.opacity === '0');
      if (!traces.length) return;
      Promise.allSettled(traces.map(stroke => stroke.finished)).then(() => {
        for (const stroke of traces) {
          if (stroke.playState !== 'finished' || !stroke.effect.target.isConnected) continue;
          stroke.effect.target.style.display = 'none';
          stroke.cancel();
        }
      });
    }
    new MutationObserver(settleLettering).observe(title, { childList: true });
    settleLettering();

    let entry, before;
    function stopFlight() {
      effects.get(pet)?.cancel();
      effects.get(dial)?.cancel();
    }
    function syncMotion() {
      if (!isReduced()) return;
      before = null;
      entry?.cancel();
      entry = null;
      settleLettering();
      stopFlight();
      releaseGlaze();

      // A running transition keeps its original timing even after the CSS
      // duration changes. Drop only stale effects, not the new linear fades.
      const style = getComputedStyle(root);
      const calm = style.getPropertyValue('--shore-calm').trim() === '1';
      const limit = parseFloat(style.getPropertyValue('--d-fade-calm'));
      for (const animation of document.getAnimations()) {
        const target = animation.effect?.target;
        if (effects.get(target) === animation) animation.cancel();
        if (!calm || !(animation instanceof CSSTransition) ||
            !target.closest('.app, .v38-drawer, dialog.ts-view, #castShelf, #havenDialog, #lifeDialog')) continue;
        const { endTime, easing } = animation.effect.getComputedTiming();
        if (endTime > limit || easing !== 'linear') animation.cancel();
      }
    }
    reducedMQ.addEventListener('change', syncMotion);
    document.addEventListener('visibilitychange', syncMotion);
    new MutationObserver(syncMotion).observe(root, {
      attributes: true, attributeFilter: ['data-window-hidden', 'data-motion', 'data-ts-view'],
    });

    function syncRoute() {
      releaseGlaze();
      stopFlight();
      const tab = app.dataset.active;
      for (const button of extras) {
        if (button.dataset.extra === tab) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
      // Retune ShoreKinetics.enterPage's own effect. No second animation on
      // the cards, no delayed callbacks and no edits to a page's descendants.
      const page = document.getElementById('tab-' + tab);
      if (entry && entry.effect?.target !== page) {
        entry.cancel();
        entry = null;
      }
      if (!page?.classList.contains('active')) return;
      for (const animation of page.getAnimations()) {
        const frames = animation.effect?.getKeyframes();
        if (frames?.length !== 2 || frames[0].opacity !== '0.42' || frames[1].opacity !== '1') continue;
        // Kinetics strips translate in reduced mode but retains its fade.
        if (isReduced()) {
          animation.cancel();
          continue;
        }
        if (!frames[0].translate || frames[1].translate !== 'none') continue;
        // A transform on a full page would temporarily move fixed children
        // and expose a strip of the previous surface at the viewport edge.
        entry = animation;
        animation.effect.setKeyframes([{ opacity: .72 }, { opacity: 1 }]);
        animation.effect.updateTiming({ duration: 150, easing: EASE_OUT });
      }
    }
    syncRoute();
    new MutationObserver(syncRoute).observe(app, { attributes: true, attributeFilter: ['data-active'] });

    // Read only at a mode switch. Move the painted child, never the box
    // measured by the particle field. A reversal starts at the current pixels.
    function capturePet() {
      if (!isReduced()) {
        before = [pet, dial].map(el => el?.getBoundingClientRect());
      }
    }
    app.addEventListener('click', e => {
      if (e.target.closest('#immerse, #imExit')) capturePet();
    }, true);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && app.classList.contains('immersive')) capturePet();
    }, true);
    window.addEventListener('v37-immersive', ({ detail }) => {
      releaseGlaze();
      stopFlight();
      if (!detail.on) document.getElementById('immerse')?.focus({ preventScroll: true });
      const start = before;
      before = null;
      if (isReduced() || !start) return;
      const layers = [pet, dial];
      const end = layers.map(el => el?.getBoundingClientRect());
      layers.forEach((el, i) => {
        const from = start[i], to = end[i];
        if (!from?.width || !to?.width) return;
        const x = from.left - to.left + (from.width - to.width) / 2;
        const y = from.top - to.top + (from.height - to.height) / 2;
        // Compose after the dial's intrinsic centering transform.
        cancelAndPlay(el, [
          { transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` },
          { transform: 'none' },
        ], { duration: 215, easing: 'cubic-bezier(.2,.72,.23,1)', composite: 'add' });
      });
    });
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
    bindNavigation();
    bindShellMotion();
    watchArcadeMount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
