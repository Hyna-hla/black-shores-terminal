'use strict';

// One utterance owns the request, playback and animation timer. Late callbacks
// from an old source must not stop or restart the new one.
function createVoicePlayer({ context, amplitude, request = fetch }) {
  const media = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const doc = globalThis.document, root = doc?.documentElement;
  const quiet = () => media?.matches || root?.dataset.motion === 'off' || root?.dataset.motion === 'reduced';
  const hidden = () => doc?.hidden || root?.hasAttribute('data-window-hidden') || root?.hasAttribute('data-game-paused');
  let active, recent, fading;

  // A short shoulder at either end softens the change in slope. Use the
  // identical piecewise curve to pick up a cut in the middle of a ramp.
  const shape = t => t < .25 ? .6 * t : t > .75 ? .4 + .6 * t : 1.4 * t - .2;
  function ramp(param, start, end, from, to) {
    param.setValueAtTime(from, start);
    for (const t of [.25, .75, 1]) {
      param.linearRampToValueAtTime(from + (to - from) * shape(t), start + (end - start) * t);
    }
  }

  // The host shares its AudioContext with the radio, ambient mixer and touch
  // sounds. Retire only this source and its nodes, even if 'ended' never fires.
  function release(session, fade) {
    const { source, gain, analyser, audio } = session;
    if (!source) return;
    function disconnect() {
      if (session.disconnected) return;
      session.disconnected = true;
      if (fading === session) fading = null;
      clearTimeout(session.cleanup);
      globalThis.window?.removeEventListener?.('pagehide', disconnect, true);
      source.onended = null;
      source.disconnect();
      gain?.disconnect();
      analyser?.disconnect();
      session.retired?.();
    }
    if (session.started) {
      const now = audio.currentTime;
      try {
        if (fade && audio.state === 'running' && now > session.start && now < session.end) {
          const param = gain.gain;
          // Anchor the new ramp at the current envelope, even on the plateau
          // where the last automation event may be many seconds in the past.
          const level = shape(Math.min(1, (now - session.start) / session.attack, (session.end - now) / session.tail));
          fading?.disconnect();
          fading = session;
          session.disconnect = disconnect;
          session.finished = new Promise(resolve => { session.retired = resolve; });
          session.fadeEnd = Math.min(session.end, now + .018);
          param.cancelScheduledValues(now);
          ramp(param, now, session.fadeEnd, .92 * level, 0);
          source.onended = disconnect;
          globalThis.window?.addEventListener?.('pagehide', disconnect, { capture: true, once: true });
          session.cleanup = setTimeout(disconnect, 120);
          source.stop(session.fadeEnd + .002);
          return;
        }
        source.stop();
      } catch { /* The context may have closed during teardown. */ }
    }
    disconnect();
  }

  function stop(completed = false, immediate = false) {
    const session = active;
    if (!completed) recent = null;
    if (!session) return;
    active = null;
    if (completed) recent = { text: session.text, mode: session.mode, until: performance.now() + 360 };
    session.controller.abort();
    clearTimeout(session.envelope);
    clearTimeout(session.timeout);
    if (session.utterance) {
      session.utterance.onstart = session.utterance.onend = session.utterance.onerror = null;
      if (!completed) window.speechSynthesis.cancel();
    }
    release(session, !completed && !immediate);
    amplitude(0);
  }

  async function speak(mode, rawText) {
    const text = String(rawText || '').replace(/^\[[^\]]+\]\s*/, '').trim();
    if (!text || !['system', 'sovits'].includes(mode) || hidden()) return stop();
    if (active?.mode === mode && active.text === text) return;
    if (recent?.mode === mode && recent.text === text && performance.now() < recent.until) return;
    stop();
    const session = { mode, text, controller: new AbortController() };
    active = session;
    const finish = () => { if (active === session) stop(true); };
    const cancel = () => { if (active === session) stop(); };
    const { signal } = session.controller;
    const onVisibility = () => {
      if (hidden()) cancel();
      else session.syncMotion?.();
    };
    doc?.addEventListener('visibilitychange', onVisibility, { signal });
    media?.addEventListener?.('change', onVisibility, { signal });
    globalThis.window?.addEventListener?.('pagehide', () => {
      if (active === session) stop(false, true);
    }, { capture: true, signal });
    if (root) {
      const observer = new MutationObserver(onVisibility);
      observer.observe(root, { attributes: true, attributeFilter: ['data-window-hidden', 'data-game-paused', 'data-motion'] });
      signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    }
    const pump = read => {
      let value = 0, nextDuck = 0, last = performance.now() - 33, still;
      function tick() {
        if (active !== session) return;
        if (hidden()) return cancel();
        clearTimeout(session.envelope);
        const now = performance.now();
        if (now >= nextDuck) {
          globalThis.window?.duckMusic?.();
          nextDuck = now + 760;
        }
        const dt = Math.max(0, Math.min(80, now - last));
        last = now;
        still = quiet();
        if (!still) {
          const target = read();
          value += (target - value) * -Math.expm1(-dt / (target > value ? 36 : 120));
          amplitude(value < .005 ? 0 : value);
        } else if (value) {
          value = 0;
          amplitude(0);
        }
        if (active === session) session.envelope = setTimeout(tick, still ? 780 : 33);
      }
      session.syncMotion = () => { if (still !== quiet()) tick(); };
      tick();
    };
    session.timeout = setTimeout(cancel, 60000);
    try {
      if (mode === 'system') {
        if (fading) await fading.finished;
        if (active !== session) return;
        const synth = window.speechSynthesis;
        let voices = synth?.getVoices() || [];
        const chinese = () => voices.find(v => v.localService && /^(zh|cmn)/i.test(v.lang));
        if (!voices.length && synth) {
          await new Promise(resolve => {
            const ready = () => {
              clearTimeout(timer);
              synth.removeEventListener('voiceschanged', ready);
              signal.removeEventListener('abort', ready);
              resolve();
            };
            const timer = setTimeout(ready, 1500);
            synth.addEventListener('voiceschanged', ready);
            signal.addEventListener('abort', ready, { once: true });
          });
          if (active !== session) return;
          voices = synth.getVoices();
        }
        const voice = chinese();
        if (!voice) return cancel();
        const utterance = session.utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = voice;
        utterance.rate = 1.05;
        utterance.pitch = 1.18;
        utterance.onstart = () => {
          utterance.onstart = null;
          if (active !== session) return;
          const start = performance.now();
          pump(() => {
            const t = (performance.now() - start) * 0.018;
            return Math.max(0, Math.sin(t) * Math.sin(t * 0.37)) * 0.72;
          });
        };
        utterance.onend = finish;
        utterance.onerror = cancel;
        synth.speak(utterance);
        return;
      }

      const url = 'http://127.0.0.1:9880/?text=' + encodeURIComponent(text) + '&text_language=zh';
      const response = await request(url, { signal, redirect: 'error' });
      if (active !== session || !response.ok) return cancel();
      const bytes = await response.arrayBuffer();
      if (active !== session) return;
      const audio = session.audio = context();
      if (audio.state === 'suspended') await audio.resume();
      if (active !== session || audio.state !== 'running') return cancel();
      const buffer = await audio.decodeAudioData(bytes);
      if (active !== session || audio.state !== 'running' || !Number.isFinite(buffer.duration) || buffer.duration <= 0) return cancel();
      audio.addEventListener?.('statechange', () => {
        if (audio.state !== 'running') cancel();
      }, { signal });
      const source = session.source = audio.createBufferSource();
      const gain = session.gain = audio.createGain();
      const analyser = session.analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      const samples = new Float32Array(analyser.fftSize);
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(analyser);
      analyser.connect(audio.destination);
      const now = audio.currentTime;
      if (fading && (fading.audio !== audio || fading.fadeEnd <= now)) fading.disconnect();
      const start = session.start = Math.max(now, fading?.fadeEnd ?? now);
      const end = session.end = start + buffer.duration;
      session.attack = Math.min(.012, buffer.duration / 3);
      session.tail = Math.min(.026, buffer.duration / 3);
      ramp(gain.gain, start, start + session.attack, 0, .92);
      ramp(gain.gain, end - session.tail, end, .92, 0);
      source.onended = finish;
      source.start(start);
      session.started = true;
      clearTimeout(session.timeout);
      session.timeout = setTimeout(cancel, (end - now) * 1000 + 500);
      pump(() => {
        analyser.getFloatTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        return Math.min(1, Math.max(0, Math.sqrt(energy / samples.length) - .012) * 4.8);
      });
    } catch {
      cancel();
    }
  }

  return { speak, stop: () => stop() };
}

if (typeof module !== 'undefined') module.exports = { createVoicePlayer };
