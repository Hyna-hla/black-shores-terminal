'use strict';

// The animation owns time, including texture warmup, hidden windows and replay.
// A cue is local to one opening and never changes the radio's track or volume.
window.ShoreOpeningScore = (() => {
  const api = window.settingsAPI;
  const preference = 'shore-opening-music';
  const levels = { off: 0, soft: .36, normal: .82 };
  const choices = document.getElementById('openingMusic');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const doc = document.documentElement;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const reduced = () => media.matches || doc.dataset.motion === 'off' || doc.dataset.motion === 'reduced';
  let level = 'normal', previous = 'normal', active = null, radio = false;
  // Wait for the outgoing tail even when a replay shares the same clock.
  let fading = null;
  // Keep a computable envelope so an interrupt can start at the instantaneous
  // gain even on devices without AudioParam.cancelAndHoldAtTime().
  const shape = t => t < .25 ? .6 * t : t > .75 ? .4 + .6 * t : 1.4 * t - .2;
  function ramp(param, start, end, from, to) {
    param.setValueAtTime(from, start);
    for (const t of [.25, .75, 1]) {
      param.linearRampToValueAtTime(from + (to - from) * shape(t), start + (end - start) * t);
    }
  }
  try {
    const saved = localStorage.getItem(preference);
    if (Object.hasOwn(levels, saved)) level = saved;
  } catch {}

  function paint() {
    for (const button of choices.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.value === level));
    }
    if (!active) return;
    const on = level !== 'off';
    active.toggle.setAttribute('aria-pressed', String(on));
    active.toggle.title = (on ? '静音' : '开启') + '开屏配乐《潮光序》 · M';
  }
  function select(value, save = true) {
    if (!Object.hasOwn(levels, value) || value === level) return;
    if (level !== 'off') previous = level;
    level = value;
    if (save) try { localStorage.setItem(preference, level); } catch {}
    paint();
    active?.update();
  }
  choices.addEventListener('click', event => {
    const button = event.target.closest('button[data-value]');
    if (button) select(button.dataset.value);
  }, { signal });
  window.addEventListener('storage', event => {
    if (event.key === preference) select(event.newValue ?? 'normal', false);
  }, { signal });
  media.addEventListener('change', () => active?.update(), { signal });
  paint();

  const toggleSound = () => select(level === 'off' ? previous : 'off');
  const hidden = () => document.hidden || doc.hasAttribute('data-window-hidden') || doc.hasAttribute('data-game-paused');
  function stop() {
    const opening = active;
    active = null;
    opening?.dispose();
  }
  const unsubscribe = api.onMusic(state => {
    radio = !!state?.playing;
    if (radio) stop();
  });
  window.addEventListener('pagehide', event => {
    stop();
    fading?.finish();
    if (!event.persisted) {
      lifetime.abort();
      if (typeof unsubscribe === 'function') unsubscribe();
    }
  }, { signal });
  window.addEventListener('bootend', stop, { signal });
  // Register ahead of the opening's skip handler, which also uses Enter and Space.
  window.addEventListener('keydown', event => {
    if (!active || !active.clock.isPlaying() || event.ctrlKey || event.metaKey ||
        event.altKey || event.isComposing) return;
    const { toggle, skip } = active;
    if (event.key === 'Tab' && (event.target === skip || event.target === toggle)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      (event.target === skip ? toggle : skip).focus({ preventScroll: true });
    } else if (event.key.toLowerCase() === 'm' ||
               (event.target === toggle && [' ', 'Enter'].includes(event.key))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) toggleSound();
    }
  }, { capture: true, signal });

  function start(clock, options = {}) {
    const root = document.getElementById('v37-opening');
    if (signal.aborted || !root || radio || options.manual || !clock.isPlaying() || reduced() ||
        root.classList.contains('reduced')) return stop();
    const edit = options.classic ? 'classic' : root.classList.contains('cape') ? 'cape' : 'harbor';
    if (active?.clock === clock && active.root === root && active.edit === edit && !active.completed) return;
    stop();
    const skip = root.querySelector('button');
    const toggle = document.getElementById('openingSoundToggle').content.firstElementChild.cloneNode(true);
    toggle.addEventListener('click', event => {
      event.stopPropagation();
      if (active?.toggle === toggle) toggleSound();
    });
    root.append(toggle);

    const shared = window.ShoreAudio;
    let ctx, mix, buffer, voice, waiting, loading = false, ended = false, frame = 0;
    let remaining = 0, completed = false, switching = false, mixLevel, lastTime = -1, stalledAt = -1;
    // A skipped opening removes the root without firing bootend. Observe its
    // removal even when muted, while decoding, or while the clock is hidden.
    const visible = new MutationObserver(records => {
      if (ended) return;
      if (!root.isConnected) return stop();
      if (toggle.style.opacity !== skip.style.opacity) toggle.style.opacity = skip.style.opacity;
      if (records.some(r => r.target === doc || r.target === root)) update();
    });
    visible.observe(doc, { attributes: true, attributeFilter: ['data-window-hidden', 'data-game-paused', 'data-motion'] });
    visible.observe(root.parentNode, { childList: true });
    visible.observe(root, { attributes: true, attributeFilter: ['class'] });
    visible.observe(skip, { attributes: true, attributeFilter: ['style'] });
    toggle.style.opacity = skip.style.opacity;
    document.addEventListener('visibilitychange', update);
    window.addEventListener('shore-audio-change', update);

    const silent = () => hidden() || shared?.muted || level === 'off';
    function cancelFrame() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      waiting?.disconnect();
      waiting = null;
    }
    async function setRunning(run) {
      if (switching) return;
      switching = true;
      const context = ctx;
      try {
        if (shared) await shared.resume();
        else if (run) await context.resume();
        else await context.suspend();
      } catch {
        if (!ended) stop();
        return;
      } finally {
        switching = false;
      }
      // A minimize or a second toggle may have arrived during the transition.
      if (ended || context !== ctx) return;
      const running = context.state === 'running';
      if (running !== run && run === !silent()) return stop();
      update();
    }
    function idle() {
      if (!ctx || remaining || (!ended && !completed && !silent())) return;
      mix?.disconnect();
      mix = null;
      if (ended || completed) {
        buffer = null;
        const context = ctx;
        ctx = null;
        if (!shared && context.state !== 'closed') context.close().catch(() => {});
      } else if (!shared && ctx.state === 'running') setRunning(false);
    }
    function retire(cue) {
      if (cue.done) return;
      cue.done = true;
      const wasFading = fading === cue;
      if (wasFading) fading = null;
      clearTimeout(cue.cleanup);
      cue.source.onended = null;
      cue.source.disconnect();
      cue.gain?.disconnect();
      cue.endDuck?.();
      remaining--;
      if (voice === cue) {
        voice = null;
        completed = true;
        cancelFrame();
      }
      idle();
      if (wasFading) active?.update();
    }
    function release(fade) {
      if (!voice) return idle();
      const cue = voice;
      voice = null;
      const now = ctx.currentTime;
      const param = cue.gain.gain;
      try {
        if (ctx.state === 'running' && now > cue.start && now < cue.end) {
          const level = shape(Math.min(1, (now - cue.start) / cue.attack, (cue.end - now) / cue.tail));
          const end = Math.min(cue.end, now + fade);
          param.cancelScheduledValues(now);
          ramp(param, now, end, level, 0);
          // Suspended audio clocks may never reach the scheduled stop time.
          cue.cleanup = setTimeout(cue.finish, fade * 1000 + 120);
          fading = cue;
          cue.source.stop(end + .003);
          return;
        }
        cue.source.stop();
      } catch { /* Already stopped or the audio device has gone away. */ }
      retire(cue);
    }
    function dispose() {
      ended = true;
      cancelFrame();
      visible.disconnect();
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('shore-audio-change', update);
      toggle.remove();
      buffer = null;
      release(.032);
    }
    async function load() {
      loading = true;
      try {
        const bytes = await api.openingTrack(edit);
        if (ended) return;
        if (!bytes) return stop();
        if (silent() || reduced()) return;
        if (!shared) ctx = new AudioContext({ latencyHint: 'interactive' });
        const decoded = await ctx.decodeAudioData(bytes);
        if (ended) return;
        if (!Number.isFinite(decoded.duration) || decoded.duration <= 0) return stop();
        buffer = decoded;
      } catch {
        if (ended) return;
        stop();
      } finally {
        loading = false;
        if (!ended) update();
      }
    }
    function play(time) {
      const now = ctx.currentTime;
      // Preserve the first attack. When resuming mid-phrase, compensate for
      // the output queue so the next note lands on the visible frame.
      const queue = Math.min(.085, Math.max(0, (ctx.outputLatency || 0) + (ctx.baseLatency || 0)));
      const offset = time < .09 ? time : Math.min(time + queue, buffer.duration);
      const length = Math.min(buffer.duration - offset, Number.isFinite(clock.duration) ? clock.duration - time : Infinity);
      if (length < .08) {
        completed = true;
        return idle();
      }
      // Keep the stereo recording intact. Cue fades and preference changes
      // have separate gains, so adjusting volume never erases a scheduled tail.
      const source = ctx.createBufferSource();
      const attack = Math.min(time < .09 ? .028 : .048, length / 3);
      const tail = Math.min(.18, length / 3);
      const cue = { source, origin: now - time, start: now, end: now + length, attack, tail };
      cue.finish = () => retire(cue);
      remaining++;
      try {
        const gain = cue.gain = ctx.createGain();
        source.buffer = buffer;
        source.connect(gain).connect(mix);
        source.onended = cue.finish;
        ramp(gain.gain, now, now + attack, 0, 1);
        ramp(gain.gain, cue.end - tail, cue.end, 1, 0);
        source.start(now, offset, length);
        cue.endDuck = shared?.begin('ui');
        voice = cue;
      } catch (error) {
        retire(cue);
        throw error;
      }
    }
    function update() {
      cancelFrame();
      if (ended || completed) return;
      if (!root.isConnected || !clock.isPlaying() || reduced() || root.classList.contains('reduced')) return stop();
      if (silent()) return release(.018);
      if (loading || switching || fading) return;
      // A locked window waits for the first gesture without decoding or polling.
      if (shared && !ctx && !(ctx = shared.getContext())) return;
      if (!buffer) return load();
      if (ctx.state === 'suspended') return setRunning(true);
      if (ctx.state !== 'running') return stop();
      const time = clock.time;
      if (!Number.isFinite(time)) return stop();
      try {
        if (!mix) {
          mix = ctx.createGain();
          mixLevel = level;
          mix.gain.value = levels[level];
          mix.connect(shared ? shared.bus.ui : ctx.destination);
        } else if (mixLevel !== level) {
          mix.gain.setTargetAtTime(levels[level], ctx.currentTime, .021);
          mixLevel = level;
        }
        // Correct a stall once. A frozen animation must not keep re-triggering a note.
        if (voice && Math.abs(ctx.currentTime - voice.origin - time) > .16) {
          release(.03);
          stalledAt = time === lastTime ? time : -1;
        }
        if (!remaining && time > 0 && time !== stalledAt) play(time);
        lastTime = time;
        if (completed || fading) return;
        // During texture warmup or a frozen timeline, let the opening's own
        // progress marker wake us on the first advancing frame.
        const progress = (time <= 0 || time === stalledAt) && root.querySelector('.boot-progress');
        if (progress) {
          waiting = new MutationObserver(update);
          waiting.observe(progress, { attributes: true, attributeFilter: ['style'] });
        } else frame = requestAnimationFrame(update);
      } catch {
        stop();
      }
    }
    active = { root, clock, edit, skip, toggle, dispose, update, get completed() { return completed; } };
    paint();
    update();
  }
  return { start, stop };
})();
