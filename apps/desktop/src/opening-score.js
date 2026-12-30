'use strict';

// The animation owns time, including texture warmup, hidden windows and replay.
// A cue is local to one opening and never changes the radio's track or volume.
window.ShoreOpeningScore = (() => {
  const api = window.settingsAPI;
  const preference = 'shore-opening-music';
  const levels = { off: 0, soft: .36, normal: .82 };
  const choices = document.getElementById('openingMusic');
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
  function select(value) {
    if (!Object.hasOwn(levels, value)) return;
    if (level !== 'off') previous = level;
    level = value;
    try { localStorage.setItem(preference, level); } catch {}
    paint();
    active?.update();
  }
  choices.addEventListener('click', event => {
    const button = event.target.closest('button[data-value]');
    if (button) select(button.dataset.value);
  });
  paint();

  const toggleSound = () => select(level === 'off' ? previous : 'off');
  const hidden = () => document.hidden || document.documentElement.hasAttribute('data-window-hidden');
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

  function start(clock, options) {
    stop();
    const root = document.getElementById('v37-opening');
    if (!root || radio || options.manual || !clock.isPlaying() || root.classList.contains('reduced')) return;
    const edit = options.classic ? 'classic' : root.classList.contains('cape') ? 'cape' : 'harbor';
    const skip = root.querySelector('button');
    const toggle = document.getElementById('openingSoundToggle').content.firstElementChild.cloneNode(true);
    toggle.addEventListener('click', event => {
      event.stopPropagation();
      toggleSound();
    });
    root.append(toggle);

    let ctx, buffer, voice, loading = false, ended = false, frame = 0;
    let remaining = 0, completed = false, waking = false;
    const visible = new MutationObserver(update);
    visible.observe(document.documentElement, { attributes: true, attributeFilter: ['data-window-hidden'] });
    document.addEventListener('visibilitychange', update);

    function release(fade) {
      if (!voice) return idle();
      const { source, gain } = voice;
      voice = null;
      const now = ctx.currentTime;
      gain.gain.cancelAndHoldAtTime(now);
      gain.gain.linearRampToValueAtTime(0, now + fade);
      source.stop(now + fade + .005);
    }
    function idle() {
      if (!ctx || remaining || ctx.state === 'closed') return;
      if (ended) ctx.close().catch(() => {});
      else if ((hidden() || level === 'off') && ctx.state === 'running') ctx.suspend().catch(() => {});
    }
    function dispose() {
      ended = true;
      cancelAnimationFrame(frame);
      visible.disconnect();
      document.removeEventListener('visibilitychange', update);
      toggle.remove();
      buffer = null;
      release(.075);
    }
    async function load() {
      loading = true;
      try {
        const bytes = await api.openingTrack(edit);
        if (ended) return;
        if (!bytes) return stop();
        ctx = new AudioContext({ latencyHint: 'interactive' });
        buffer = await ctx.decodeAudioData(bytes);
        if (!ended) update();
      } catch (error) {
        if (ended) return;
        console.warn('Opening music unavailable', error);
        stop();
      }
    }
    function play(time) {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer;
      source.connect(gain).connect(ctx.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        remaining--;
        if (voice?.source === source) {
          voice = null;
          completed = true;
        }
        idle();
      };
      const now = ctx.currentTime;
      // Preserve the first attack. When resuming mid-phrase, compensate for
      // the output queue so the next note lands on the visible frame.
      const queue = Math.min(.085, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
      const offset = time < .09 ? time : Math.min(time + queue, buffer.duration);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(levels[level], now + .035);
      source.start(now, offset);
      remaining++;
      voice = { source, gain, origin: now - offset, level };
    }
    function update() {
      cancelAnimationFrame(frame);
      if (ended) return;
      if (!root.isConnected || !clock.isPlaying()) return stop();
      if (hidden()) {
        release(.025);
        return;
      }
      frame = requestAnimationFrame(update);
      if (toggle.style.opacity !== skip.style.opacity) toggle.style.opacity = skip.style.opacity;
      if (level === 'off') return release(.055);
      if (!loading) load();
      const time = clock.time;
      if (!buffer || completed || time <= 0 || time >= buffer.duration - .10) return;
      if (ctx.state !== 'running') {
        if (!waking && ctx.state === 'suspended') {
          waking = true;
          ctx.resume().then(() => { waking = false; }).catch(() => { if (!ended) stop(); });
        }
        return;
      }
      // Only re-cue after a genuine render stall. Do not bend pitch on frame jitter.
      if (voice && Math.abs(ctx.currentTime - voice.origin - time) > .16) release(.03);
      if (!voice) play(time);
      if (voice.level !== level) {
        voice.gain.gain.setTargetAtTime(levels[level], ctx.currentTime, .024);
        voice.level = level;
      }
    }
    active = { clock, skip, toggle, dispose, update };
    paint();
    update();
  }
  return { start, stop };
})();
