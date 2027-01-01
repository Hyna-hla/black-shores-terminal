'use strict';

// Each renderer has its own Web Audio realm. The control centre owns its
// clock. The persistent player lends us its existing clock and owns its lifetime.
((host) => {
  if (!host || host.ShoreAudio) return;
  const doc = host.document, root = doc?.documentElement;
  const player = !!host.petAPI && !host.settingsAPI;
  const bus = {};
  const noop = () => {};
  const focusLevel = 10 ** (-2 / 20);
  let ctx, master, lowpass, focus, analyser, samples, link;
  let night = false, focused = false, unlocked = false, disposed = false;
  let blurred = false, away = false, timer = 0, foreground = 0, remoteDuck = false;
  const hidden = () => blurred || away || !!doc?.hidden || doc?.visibilityState === 'hidden' ||
    !!root?.hasAttribute?.('data-window-hidden') || !!root?.hasAttribute?.('data-game-paused');
  let muted = !player && hidden();

  function hold(param, time) {
    const level = param.value;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(time);
    else param.cancelScheduledValues(time);
    // A new linear ramp otherwise starts at the previous event, possibly
    // hundreds of milliseconds before focus was actually restored.
    param.setValueAtTime(level, time);
    return level;
  }

  function getContext(borrowed) {
    if (disposed || muted) return null;
    if (ctx && ctx.state !== 'closed') return ctx;
    const AC = host.AudioContext || host.webkitAudioContext;
    const gesture = host.navigator?.userActivation;
    if (player ? !borrowed : !AC || !(unlocked || gesture?.isActive || gesture?.hasBeenActive)) return null;
    let ac;
    try {
      ac = player ? borrowed : new AC({ latencyHint: 'interactive' });
      const output = ac.createGain(), compressor = ac.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 12;
      compressor.ratio.value = 3;
      compressor.attack.value = .003;
      compressor.release.value = .25;
      output.connect(compressor);
      compressor.connect(ac.destination);
      const meter = ac.createAnalyser();
      meter.fftSize = 1024;
      compressor.connect(meter);

      const ui = ac.createGain(), ambience = ac.createGain(), voice = ac.createGain();
      const filter = ac.createBiquadFilter(), trim = ac.createGain();
      filter.type = 'lowpass';
      filter.frequency.value = 8000;
      if (night) filter.frequency.setTargetAtTime(4500, ac.currentTime, 30);
      trim.gain.value = focused ? focusLevel : 1;
      if (remoteDuck) ambience.gain.value = .5;
      filter.connect(ambience);
      ambience.connect(trim);
      trim.connect(output);
      ui.connect(output);
      voice.connect(output);
      Object.assign(bus, { ui, ambience, voice });
      ctx = ac;
      master = output;
      lowpass = filter;
      focus = trim;
      analyser = meter;
      samples = new Float32Array(meter.fftSize);
      foreground = 0;
      return ctx;
    } catch {
      if (!player) try { ac?.close()?.catch(noop); } catch {}
      return null;
    }
  }

  async function resume() {
    const ac = getContext();
    if (!ac) return null;
    try {
      if (ac.state !== 'running') await ac.resume();
      return !muted && ac === ctx && ac.state === 'running' ? ac : null;
    } catch { return null; }
  }

  // Pass only mix state across windows. Never send PCM, rewrite a saved
  // volume, or create a second copy of the persistent ambience.
  function publish() {
    if (!player && link) link.postMessage({ night, focused, duck: foreground > 0 && !muted && !disposed });
  }
  function duck() {
    publish();
    if (!ctx || ctx.state === 'closed') return;
    const gain = bus.ambience.gain, t = ctx.currentTime;
    if (foreground || remoteDuck) {
      hold(gain, t);
      gain.setTargetAtTime(.5, t, .06);
    } else gain.setTargetAtTime(1, t + .15, .25);
  }
  // A release belongs to one voice. A late ended event cannot unduck a newer
  // sound, even if it starts during the 150 ms hold after the previous one.
  function begin(kind) {
    const ac = ctx;
    if (!ac || ac.state === 'closed' || (kind !== 'ui' && kind !== 'voice')) return noop;
    if (++foreground === 1) duck();
    let ended = false;
    return () => {
      if (ended || ctx !== ac) return;
      ended = true;
      if (!--foreground) duck();
    };
  }

  function setNightMode(on) {
    if (night === !!on) return;
    night = !!on;
    lowpass?.frequency.setTargetAtTime(night ? 4500 : 8000, ctx.currentTime, 30);
    publish();
  }
  function setFocusMode(on) {
    if (focused === !!on) return;
    focused = !!on;
    focus?.gain.setTargetAtTime(focused ? focusLevel : 1, ctx.currentTime, .08);
    publish();
  }
  function readRMS() {
    if (!analyser || ctx.state !== 'running') return 0;
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    return Math.sqrt(sum / samples.length);
  }

  function changed() {
    if (host.dispatchEvent && host.Event) host.dispatchEvent(new host.Event('shore-audio-change'));
  }
  function sync() {
    if (player || disposed || muted === hidden()) return;
    muted = hidden();
    if (foreground) publish();
    clearTimeout(timer);
    const ac = ctx;
    if (ac && ac.state !== 'closed') {
      const gain = master.gain, t = ac.currentTime;
      const level = hold(gain, t);
      if (muted) {
        gain.setTargetAtTime(0, t, .08);
        // Finish the exponential tail before 100 ms, including compressor lookahead.
        gain.setValueAtTime(level * Math.exp(-.07 / .08), t + .07);
        gain.linearRampToValueAtTime(0, t + .093);
        timer = setTimeout(async () => {
          if (!muted || ac !== ctx) return;
          try { await ac.suspend(); } catch { return; }
          if (!muted && ac === ctx) await resume();
        }, 400);
      } else {
        gain.linearRampToValueAtTime(1, t + .25);
        void resume();
      }
    }
    changed();
  }

  function unlock(event) {
    if (!event.isTrusted || disposed) return;
    unlocked = true;
    for (const type of gestures) host.removeEventListener?.(type, unlock, true);
    changed();
  }
  if (host.BroadcastChannel && (player || host.settingsAPI?.ambient)) {
    try { link = new host.BroadcastChannel('shore-ambience-mix'); } catch {}
    if (link) {
      link.onmessage = ({ data }) => {
        if (!player) { if (data === 'read') publish(); return; }
        if (typeof data?.duck !== 'boolean') return;
        setFocusMode(data.focused);
        setNightMode(data.night);
        if (remoteDuck !== data.duck) { remoteDuck = data.duck; duck(); }
      };
      if (player) link.postMessage('read');
      else publish();
    }
  }
  const gestures = player ? [] : ['pointerdown', 'keydown', 'touchend', 'click'];
  for (const type of gestures) host.addEventListener?.(type, unlock, true);
  host.addEventListener?.('blur', () => { blurred = true; sync(); });
  host.addEventListener?.('focus', () => { blurred = false; sync(); });
  doc?.addEventListener?.('visibilitychange', sync);
  const observer = !player && root && host.MutationObserver ? new host.MutationObserver(sync) : null;
  observer?.observe(root, { attributes: true, attributeFilter: ['data-window-hidden', 'data-game-paused'] });
  host.addEventListener?.('pageshow', () => { away = false; sync(); });
  host.addEventListener?.('pagehide', event => {
    if (event.persisted) { away = true; sync(); return; }
    disposed = true;
    clearTimeout(timer);
    observer?.disconnect();
    publish();
    link?.close();
    link = null;
    if (!player) try { ctx?.close()?.catch(noop); } catch {}
  });

  host.ShoreAudio = Object.freeze({
    bus, getContext, resume, begin, setNightMode, setFocusMode, readRMS,
    get context() { return ctx; },
    get master() { return master; },
    get lowpass() { return lowpass; },
    get analyser() { return analyser; },
    get muted() { return muted; },
  });
})(typeof window === 'undefined' ? null : window);
