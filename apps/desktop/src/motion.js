'use strict';

function petMotionReduced(media) {
  const level = document.documentElement.dataset.motion;
  return media.matches || level === 'off' || level === 'reduced';
}

// Pet clips use the rig's action mixer, so changing gestures blends the previous
// pose out and keeps the eye, hair and accessory physics running.
function createPetMotion(pet, syncRect) {
  const controller = new AbortController();
  const { signal } = controller;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const root = document.documentElement;
  const stage = pet.closest('#stage');
  const frozen = () => stage?.matches('.paused,.peeking,.ghost,.page-hidden');
  const ease = getComputedStyle(root).getPropertyValue('--ease-out').trim() || 'cubic-bezier(.22,1,.36,1)';
  // The floating window does not load the control center's preferences module.
  function syncPreference() {
    try {
      const value = localStorage.getItem('omni-ui-motion');
      if (value === 'off' || value === 'reduced' || value === 'full') root.dataset.motion = value;
      else delete root.dataset.motion;
    } catch {}
  }
  if (window.petAPI && !window.ShoreKinetics) {
    if (!root.dataset.motion) syncPreference();
    window.addEventListener('storage', e => {
      if (!e.key || e.key === 'omni-ui-motion') syncPreference();
    }, { signal });
  }
  let flight;
  let frame;
  let peek;
  let expanded = false;
  let history = false;
  let blocked = false;
  let size = 220;
  let character, version;

  const resting = () => signal.aborted || blocked || document.hidden || pet.suspended || pet.inactive || petMotionReduced(reduced) ||
    root.hasAttribute('data-window-hidden') || root.hasAttribute('data-game-paused');
  const gestures = createPetGestures(pet, reduced, () => resting() || !!peek);

  function pose() {
    let x = innerWidth / 2, y = innerHeight / 2, scale = 1;
    if (peek) {
      const { edge, diameter, along } = peek;
      const side = edge === 'left' || edge === 'right';
      const offset = diameter * (expanded ? 0.40 : side ? 0.25 : edge === 'bottom' ? 0.28 : 0.12);
      x = !side ? along : edge === 'left' ? offset : innerWidth - offset;
      y = side ? along : edge === 'top' ? offset : innerHeight - offset;
      scale = diameter * (expanded ? 1.085 : 1) / size;
    } else if (history) {
      const room = innerHeight - 44 - Math.min(238, innerHeight * 0.55);
      y = room / 2;
      scale = Math.max(.1, Math.min(1, (room - 12) / size));
    }
    return 'translate(' + (x - innerWidth / 2) + 'px,' + (y - innerHeight / 2) + 'px) scale(' + scale + ')';
  }

  // Only rotate the artwork. Use the same center as the hit silhouette.
  function lean(animate) {
    const direction = peek?.edge === 'left' ? 1 : peek?.edge === 'right' ? -1 : 0;
    const tilt = resting() ? 0 : direction * (expanded ? 7 : 14);
    pet.canvas.style.transitionDuration = animate ? '' : '0s';
    pet.canvas.style.transform = tilt ? 'rotate(' + tilt + 'deg)' : '';
  }

  function cancelFlight() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (flight) {
      flight.onfinish = flight.oncancel = null;
      flight.cancel();
    }
    flight = null;
  }

  function settle() {
    cancelFlight();
    pet.style.transform = pose();
    // Resize the backing texture only after changing size, never at each interpolated scale.
    if (pet.tex) pet.resize();
    syncRect();
  }

  function layout(animate, shift, duration = 250) {
    if (signal.aborted) return;
    animate = animate && !resting() && !peek && !frozen();
    const from = animate ? getComputedStyle(pet).transform : 'none';
    const to = pose();
    cancelFlight();
    pet.style.transform = to;
    lean(animate);
    if (!animate) return settle();
    const start = new DOMMatrix().translate(Number.isFinite(shift?.x) ? shift.x : 0, Number.isFinite(shift?.y) ? shift.y : 0);
    if (from !== 'none') start.multiplySelf(new DOMMatrix(from));
    flight = pet.animate([{ transform: start.toString() }, { transform: to }], { duration, easing: ease });
    const current = flight;
    flight.onfinish = flight.oncancel = () => { if (flight === current) settle(); };
    // Send only geometry during transitions. No pixel readback.
    function track() {
      if (flight !== current) return;
      if (resting() || !pet.isConnected) return layout(false);
      syncRect();
      if (flight === current) frame = requestAnimationFrame(track);
    }
    track();
  }

  function configure(st) {
    const switched = character != null && (character !== st.character || version !== st.packVersion);
    character = st.character;
    version = st.packVersion;
    const next = st.peek?.diameter > 0 && Number.isFinite(st.peek.diameter) && Number.isFinite(st.peek.along) ? st.peek : null;
    const changed = next?.edge !== peek?.edge || next?.diameter !== peek?.diameter;
    const slid = next?.along !== peek?.along;
    const resized = Number.isFinite(st.size) && st.size > 0 && size !== st.size;
    const wasExpanded = expanded;
    const wasBlocked = blocked;
    blocked = !!(st.suspended || st.lockedClickThrough);
    if (changed || blocked || switched) expanded = false;
    if (resized) size = st.size;
    peek = next;
    if (blocked || peek || switched) endDrag();
    if (switched || changed || slid || resized || st.shift || wasExpanded !== expanded || wasBlocked !== blocked)
      layout(!switched && Boolean(st.shift), st.shift);
  }

  function approach(x, y) {
    if (!peek || !hover.matches || resting() || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const { edge, diameter, along } = peek;
    const dx = x - (edge === 'left' ? 0 : edge === 'right' ? innerWidth : along);
    const dy = y - (edge === 'top' ? 0 : edge === 'bottom' ? innerHeight : along);
    const near = Math.hypot(dx, dy) < diameter * (expanded ? 1.42 : 1.12);
    if (near === expanded) return;
    expanded = near;
    layout(true, null, near ? 205 : 235);
  }

  function showHistory(show, animate = true) {
    if (history === show) return;
    history = show;
    layout(animate, null, 180);
  }

  // Sample only while the host owns a press. Its existing drag threshold,
  // capture, window positioning and single native 'land' cue remain authoritative.
  let sample;
  function trackDrag(e) {
    if (!sample || sample.id !== e.pointerId || !Number.isFinite(e.screenX) || !Number.isFinite(e.screenY)) return;
    // The host has already applied its native drag threshold. Set the targets
    // once and let the compositor handle lift, reversal and spring return.
    if (!sample.lifted && !resting() && !peek && pet.classList.contains('dragging')) {
      sample.lifted = true;
      pet.style.setProperty('--shadow-lift', '.8');
      pet.style.setProperty('--shadow-opacity', '.12');
    }
    const ms = e.timeStamp - sample.time;
    if (ms < 5) return;
    if (ms < 100 && !peek && !resting() && pet.classList.contains('dragging')) {
      pet._dragVelocity?.((e.screenX - sample.x) * 1000 / ms, (e.screenY - sample.y) * 1000 / ms);
    }
    sample.x = e.screenX;
    sample.y = e.screenY;
    sample.time = e.timeStamp;
  }
  function endDrag(e) {
    if (!sample || (e && e.pointerId !== sample.id)) return;
    if (sample.lifted) {
      pet.style.removeProperty('--shadow-lift');
      pet.style.removeProperty('--shadow-opacity');
    }
    sample = null;
    window.removeEventListener('pointermove', trackDrag);
    pet._dragVelocity?.(0, 0);
  }
  window.addEventListener('pointerdown', e => {
    if (sample || e.button !== 0 || !e.isPrimary || peek || resting()) return;
    sample = { id: e.pointerId, x: e.screenX, y: e.screenY, time: e.timeStamp };
    window.addEventListener('pointermove', trackDrag, { passive: true, signal });
  }, { signal });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(type, endDrag, { signal });
  function syncActivity() {
    endDrag();
    expanded = false;
    layout(false);
  }

  // Fractional DPI rounding can emit a resize during a snap.
  window.addEventListener('resize', () => {
    if (!flight) layout(false);
  }, { signal });
  pet.canvas.addEventListener('transitionend', syncRect, { signal });
  pet.canvas.addEventListener('webglcontextlost', syncActivity, { signal });
  for (const type of ['blur', 'focus', 'pagehide', 'pageshow']) window.addEventListener(type, syncActivity, { signal });
  reduced.addEventListener('change', syncActivity, { signal });
  document.addEventListener('visibilitychange', syncActivity, { signal });
  const observer = new MutationObserver(syncActivity);
  observer.observe(root, {
    attributes: true, attributeFilter: ['data-motion', 'data-window-hidden', 'data-game-paused'],
  });
  // Hide inert shells on the inner opacity transition's own clock, including
  // shortened reversals. No visibility animation, timeout or delayed hit zone.
  const exits = new WeakMap();
  const windowObserver = new MutationObserver(records => {
    for (const { target } of records) {
      if (target === stage) {
        const paused = frozen();
        pet.setMotionPaused?.(paused);
        if (paused && (sample || flight)) syncActivity();
        continue;
      }
      const fade = target.inert && petMotionReduced(reduced) &&
        target.querySelector('.glass').getAnimations().find(a => a.transitionProperty === 'opacity');
      target.toggleAttribute('data-glass-exit', !!fade);
      exits.set(target, fade);
      if (fade) {
        const finish = () => {
          if (exits.get(target) === fade) target.removeAttribute('data-glass-exit');
        };
        fade.finished.then(finish, finish);
      }
    }
  });
  if (stage) {
    windowObserver.observe(stage, { attributes: true, attributeFilter: ['class'] });
    for (const box of stage.querySelectorAll('#bubble.speech, .chat-capsule, .chat-panel'))
      windowObserver.observe(box, { attributes: true, attributeFilter: ['inert'] });
  }
  pet.addEventListener('avatar-disconnect', () => {
    controller.abort();
    observer.disconnect();
    windowObserver.disconnect();
    endDrag();
    cancelFlight();
  }, { once: true });
  return { configure, approach, showHistory, ...gestures };
}

// Used on Android without Electron's window placement or mouse handling.
function createPetGestures(pet, reduced = matchMedia('(prefers-reduced-motion: reduce)'),
  resting = () => document.hidden || pet.suspended || pet.inactive || petMotionReduced(reduced)) {
  function play(clip) {
    return resting() ? Promise.resolve() : pet.play(clip);
  }

  function nudge(strength) {
    if (!resting()) pet.poke(strength);
  }

  function cheek(side) {
    side = side < 0 ? -1 : 1;
    play({ tracks: {
      x: [[0, 0], [.085, -side * .021, 'out'], [.255, side * .004], [.47, 0]],
      roll: [[0, 0], [.125, side * 5.5, 'out'], [.325, -side * 1.1], [.56, 0]],
      lid: [[0, 'from'], [.075, 0], [.155, 0], [.34, 'base', 'out']],
      bend: [[0, 'from'], [0.12, 1], [0.28, 'base']],
    } });
    nudge(.095);
  }

  function cuddle() {
    play({ tracks: {
      lid: [[0, 'from'], [0.16, 0], [1.3, 0], [1.58, 'base']],
      bend: [[0, 'from'], [0.22, 1], [1.25, 1], [1.45, 'base']],
      pitch: [[0, 0], [.28, -4.5, 'out'], [1.16, -2.8], [1.58, 0]],
      roll: [[0, 0], [.32, -5.8], [.81, 4.2], [1.21, -1.7], [1.58, 0]],
      x: [[0, 0], [.27, -.017], [.74, .013], [1.14, -.005], [1.53, 0]],
    } });
    nudge(0.08);
  }

  function snack() {
    play({ tracks: {
      pitch: [[0, 0], [0.19, -7], [0.36, 8], [0.54, 0], [0.68, 6], [0.9, -3], [1.34, 0]],
      lid: [[0, 'from'], [0.18, 1], [0.34, 0], [1, 0], [1.26, 'base']],
      bend: [[0, 'from'], [0.38, 1], [1, 1], [1.18, 'base']],
      sy: [[0, 0], [0.2, 0.03], [0.34, -0.052], [0.5, 0.02], [0.67, -0.035], [0.94, 0, 'outBack']],
      y: [[0, 0], [0.2, 0.025], [0.36, -0.01], [0.51, 0.01], [0.66, -0.006], [0.95, 0]],
    } });
  }

  return { play, nudge, cheek, cuddle, snack };
}
