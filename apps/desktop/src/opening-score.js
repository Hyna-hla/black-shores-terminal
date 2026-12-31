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
  const reduced = () => media.matches || doc.dataset.motion === 'off' || doc.dataset.motion === 'reduced';
  let level = 'normal', previous = 'normal', active = null, radio = false;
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
  });
  window.addEventListener('storage', event => {
    if (event.key === preference) select(event.newValue ?? 'normal', false);
  });
  media.addEventListener('change', () => active?.update());
  paint();

  const toggleSound = () => select(level === 'off' ? previous : 'off');
  const hidden = () => document.hidden || doc.hasAttribute('data-window-hidden') || doc.hasAttribute('data-game-paused');
  function stop() {
    active?.dispose();
    active = null;
  }
  api.onMusic(state => {
    radio = !!state?.playing;
    if (radio) stop();
  });
  window.addEventListener('pagehide', stop);
  window.addEventListener('bootend', stop);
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
  }, true);

  function start(clock, options = {}) {
    if (active?.clock === clock && active.root === document.getElementById('v37-opening') && !options.manual) return;
    stop();
    const root = document.getElementById('v37-opening');
    if (!root || radio || options.manual || !clock.isPlaying() || reduced() || root.classList.contains('reduced')) return;
    const edit = options.classic ? 'classic' : root.classList.contains('cape') ? 'cape' : 'harbor';
    const skip = root.querySelector('button');
    const toggle = document.getElementById('openingSoundToggle').content.firstElementChild.cloneNode(true);
    toggle.addEventListener('click', event => {
      event.stopPropagation();
      toggleSound();
    });
    root.append(toggle);

    let ctx, mix, buffer, voice, waiting, loading = false, ended = false, frame = 0;
    let remaining = 0, completed = false, switching = false, mixLevel, lastTime = -1, stalledAt = -1;
    // A skipped opening removes the root without firing bootend. Observe its
    // removal even when muted, while decoding, or while the clock is hidden.
    const visible = new MutationObserver(records => {
      if (ended) return;
      if (!root.isConnected) return stop();
      if (toggle.style.opacity !== skip.style.opacity) toggle.style.opacity = skip.style.opacity;
      if (records.some(r => r.target === doc)) update();
    });
    visible.observe(doc, { attributes: true, attributeFilter: ['data-window-hidden', 'data-game-paused', 'data-motion'] });
    visible.observe(root.parentNode, { childList: true });
    visible.observe(skip, { attributes: true, attributeFilter: ['style'] });
    toggle.style.opacity = skip.style.opacity;
    document.addEventListener('visibilitychange', update);

    const silent = () => hidden() || level === 'off';
    function cancelFrame() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      waiting?.disconnect();
      waiting = null;
    }
    async function setRunning(run) {
      if (switching) return;
      switching = true;
      try {
        if (run) await ctx.resume();
        else await ctx.suspend();
      } catch {
        if (!ended) stop();
        return;
      } finally {
        switching = false;
      }
      // A minimize or a second toggle may have arrived during the transition.
      if (!ended) update();
    }
    function idle() {
      if (!ctx || remaining || ctx.state === 'closed') return;
      if (ended || completed) {
        mix?.disconnect();
        buffer = null;
        ctx.close().catch(() => {});
      } else if (silent() && ctx.state === 'running') setRunning(false);
    }
    function retire(cue) {
      if (cue.done) return;
      cue.done = true;
      clearTimeout(cue.cleanup);
      cue.source.onended = null;
      cue.source.disconnect();
      cue.gain.disconnect();
      remaining--;
      if (voice === cue) {
        voice = null;
        completed = true;
        cancelFrame();
      }
      idle();
    }
    function release(fade) {
      if (!voice) return idle();
      const cue = voice;
      voice = null;
      const now = ctx.currentTime;
      const param = cue.gain.gain;
      try {
        if (ctx.state === 'running' && now > cue.start && now < cue.end) {
          const level = Math.min(1, (now - cue.start) / cue.attack, (cue.end - now) / cue.tail);
          const end = Math.min(cue.end, now + fade);
          param.cancelScheduledValues(now);
          param.setValueAtTime(level, now);
          param.linearRampToValueAtTime(0, end);
          cue.source.stop(end + .003);
          // Suspended audio clocks may never reach the scheduled stop time.
          cue.cleanup = setTimeout(() => retire(cue), fade * 1000 + 120);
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
        ctx = new AudioContext({ latencyHint: 'interactive' });
        const decoded = await ctx.decodeAudioData(bytes);
        if (ended) return;
        if (!Number.isFinite(decoded.duration) || decoded.duration <= 0) return stop();
        buffer = decoded;
        mix = ctx.createGain();
        mix.gain.value = levels[level];
        mixLevel = level;
        mix.connect(ctx.destination);
      } catch (error) {
        if (ended) return;
        console.warn('Opening music unavailable', error);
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
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      const attack = Math.min(time < .09 ? .028 : .048, length / 3);
      const tail = Math.min(.18, length / 3);
      const cue = { source, gain, origin: now - time, start: now, end: now + length, attack, tail };
      remaining++;
      try {
        source.buffer = buffer;
        source.connect(gain).connect(mix);
        source.onended = () => retire(cue);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(1, now + attack);
        gain.gain.setValueAtTime(1, now + length - tail);
        gain.gain.linearRampToValueAtTime(0, now + length);
        source.start(now, offset, length);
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
      if (loading || switching) return;
      if (!buffer) return load();
      if (ctx.state === 'suspended') return setRunning(true);
      if (ctx.state !== 'running') return stop();
      const time = clock.time;
      if (!Number.isFinite(time)) return stop();
      try {
        if (mixLevel !== level) {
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
        if (completed) return;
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
    active = { root, clock, skip, toggle, dispose, update };
    paint();
    update();
  }
  return { start, stop };
})();
