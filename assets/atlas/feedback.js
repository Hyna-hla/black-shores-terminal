const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ease = 'cubic-bezier(.2,.76,.24,1)';

// Catch discrete wheel steps, leave high-resolution trackpads and native touch momentum alone.
// Thumbnail strips also accept vertical wheels, including small touchpad deltas.
export function wheelScroll(el, horizontal = false, enabled = () => true) {
  const pos = horizontal ? 'scrollLeft' : 'scrollTop';
  let goal = 0, frame = 0, last = 0, written = 0;
  function stop() { cancelAnimationFrame(frame); frame = 0; }
  function tick(t) {
    if (!el.isConnected || Math.abs(el[pos] - written) > 1 || !el.clientWidth) return stop();
    const dt = Math.max(1, Math.min(t-last, 64));
    last = t;
    const d = goal - el[pos];
    if (reduced.matches || Math.abs(d) <= 1) { el[pos] = goal; return stop(); }
    el[pos] += Math.sign(d) * Math.max(1, Math.abs(d) * (1 - Math.exp(-dt/46)));
    if (written === el[pos]) return stop();
    written = el[pos];
    frame = requestAnimationFrame(tick);
  }
  el.addEventListener('wheel', e => {
    if (!enabled() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || !e.cancelable ||
        !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) ||
        e.target.closest('input,textarea,select,.log-box,[contenteditable=true]')) return stop();
    const viewport = horizontal ? el.clientWidth : el.clientHeight;
    const max = (horizontal ? el.scrollWidth : el.scrollHeight) - viewport;
    if (max <= 0) return stop();
    const delta = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? viewport : 1);
    const fine = !e.deltaMode && (Math.abs(delta) < 64 || !Number.isInteger(delta));
    if (!horizontal && (fine || reduced.matches)) return stop();
    const here = el[pos];
    if (!frame || Math.sign(delta) !== Math.sign(goal - here)) goal = here;
    goal = Math.max(0, Math.min(max, goal + delta));
    if (goal === here) return stop();
    e.preventDefault();
    if (fine || reduced.matches) { stop(); el[pos] = goal; return; }
    if (!frame) {
      written = here;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }, { passive: false });
  for (const type of ['pointerdown', 'keydown']) el.addEventListener(type, stop, { passive: true });
  return stop;
}

// The two native hosts replace their note markup on a snapshot. Carry only the visible
// fraction forward and keep it paired with the correct account, role and game.
const meters = new WeakMap();
export function noteMeters(container, tag) {
  const previous = meters.get(container);
  const next = new Map();
  meters.set(container, next);
  return (note, projection, label) => {
    const key = JSON.stringify([note.accountId, note.gameId, note.uid, note.stamina.label]);
    const max = Math.max(1, Number(note.stamina.max) || 0);
    const value = Math.max(0, Math.min(max, projection.projectedCurrent));
    const ratio = value/max;
    const old = previous?.get(key);
    let from = old?.ratio ?? 0;
    if (old?.effect?.playState === 'running') {
      const progress = old.effect.effect.getComputedTiming().progress;
      if (progress != null) from = old.from + (old.ratio - old.from) * progress;
    }
    const bar = document.createElement('div');
    bar.className = 'note-bar';
    bar.setAttribute('role','meter');
    bar.setAttribute('aria-label',label);
    bar.setAttribute('aria-valuemin','0');
    bar.setAttribute('aria-valuemax',max);
    bar.setAttribute('aria-valuenow',value);
    const fill = document.createElement(tag);
    fill.className = 'note-fill' + (projection.isNearCap ? ' near' : '');
    fill.style.transformOrigin = 'left center';
    fill.style.transform = 'scaleX(' + ratio + ')';
    bar.append(fill);
    const state = { from, ratio };
    next.set(key, state);
    if (Math.abs(from-ratio) > .0001 && !reduced.matches && !document.hidden) {
      state.effect = fill.animate([{ transform:'scaleX('+from+')' },{ transform:fill.style.transform }],
        { duration: 180 + 270*Math.abs(ratio-from), easing:ease });
    }
    return bar;
  };
}

export function reveal(el, direction = 1) {
  if (!el || reduced.matches) return;
  el.animate([{ opacity:.65, transform:'translate3d(0,'+direction*8+'px,0)' },
    { opacity:1, transform:'none' }], { duration:190, easing:ease });
}
