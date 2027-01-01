import turn from '../sfx/turn.wav';
import book from '../sfx/book.wav';
import plant from '../sfx/plant.wav';
import water from '../sfx/water.wav';
import harvest from '../sfx/harvest.wav';

// Bundled samples are decoded on demand. No audio runs while browsing the shelf.
const samples = new Map(Object.entries({ book, plant, water, harvest, turn }));
const cache = new Map();
const key = 'omni-ui-sounds';
let enabled = false, allowed, ctx, active, request = 0, last = -Infinity;
let destination = null, input, output, noise, lastStrike;
const amplitude = db => 10 ** (db / 20);

// Relay actual transport progress across the Atlas shadow boundary, independently
// of the UI sound toggle. A paused or stalled player sends no tape movement.
let transportClock;
globalThis.addEventListener?.('pet-page', () => {
  transportClock?.disconnect();
  transportClock = null;
  const host = document.getElementById('omni-atlas');
  const shelf = host?.shadowRoot?.querySelector('#tab-shelf.active');
  const bars = document.querySelector('#radio .bars');
  if (!shelf || host.hidden || !bars) return;
  const progress = () => parseFloat(bars.style.getPropertyValue('--pos')) || 0;
  let previous = progress();
  transportClock = new MutationObserver(() => {
    const next = progress(), step = next - previous;
    previous = next;
    // Ignore seeks and track changes instead of spinning through the skipped section.
    if (step <= 0 || step > 1 || document.hidden || shelf.hasAttribute('data-still') ||
        !bars.closest('#radio.playing')) return;
    const reels = shelf.querySelector('#bookcase.online.inserted .handling .winder');
    if (reels) reels.style.setProperty('--tape-travel', Number(reels.style.getPropertyValue('--tape-travel')) + step);
  });
  transportClock.observe(bars, { attributes: true, attributeFilter: ['style'] });
});

// Adopt the bus's context before creating any voices. Never close a borrowed context.
// connect(null) restores lazy local playback.
export function connect(node = null) {
  if (node === destination) return;
  if (ctx && node?.context === ctx) {
    output.disconnect();
    output.connect(node);
  } else if (ctx) {
    cancel();
    output.disconnect();
    if (!destination) ctx.close().catch(() => {});
    ctx = input = output = noise = null;
  }
  destination = node;
}

function effectsInput() {
  const quiet = document.documentElement.dataset.motion === 'off' ||
    document.getElementById('omni-atlas')?.dataset.motion === 'off';
  const level = quiet ? amplitude(-4) : 1;
  if (!input) {
    ctx = destination?.context ?? new AudioContext();
    const limiter = ctx.createWaveShaper();
    // Leave room for simultaneous hits before the shaper's [-1, 1] input clamp.
    // Unity below the knee, then approach -1 dBFS smoothly, with no attack delay.
    const headroom = 8, knee = .5, span = amplitude(-1) - knee;
    limiter.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i / 2048 - 1) * headroom;
      const over = Math.abs(x) - knee;
      return over <= 0 ? x : Math.sign(x) * (knee + over / Math.hypot(1, over / span));
    });
    input = ctx.createGain();
    input.gain.value = 1 / headroom;
    output = ctx.createGain();
    output.gain.value = level;
    input.connect(limiter).connect(output).connect(destination ?? ctx.destination);
  } else if (Math.abs(output.gain.value - level) > .0001) {
    output.gain.setTargetAtTime(level, ctx.currentTime, .001);
  }
  return input;
}

function fadeOut() {
  if (!active) return;
  const { source, volume } = active;
  active = null;
  volume.gain.setTargetAtTime(0, ctx.currentTime, .004);
  source.stop(ctx.currentTime + .025);
}

function cancel() {
  ++request;
  fadeOut();
}

export function bindEffects(toggle, initial, canPlay = () => true) {
  allowed = canPlay;
  enabled = initial;
  try {
    const value = localStorage.getItem(key);
    if (value !== null) enabled = value === 'on';
  } catch {}
  function sync() {
    if (toggle.type === 'checkbox') toggle.checked = enabled;
    else toggle.setAttribute('aria-checked', String(enabled));
  }
  sync();
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    sync();
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
    if (enabled) playEffect('book');
    else cancel();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
}

export async function playEffect(cue) {
  const now = performance.now();
  if (!enabled || document.hidden || now - last < 155 || !samples.has(cue)) return;
  try {
    if (!allowed()) return;
    const turn = ++request;
    last = now;
    const mix = effectsInput();
    if (!destination && ctx.state !== 'running') await ctx.resume();
    if (request !== turn) return;
    if (!cache.has(cue)) cache.set(cue, ctx.decodeAudioData(samples.get(cue).slice().buffer));
    const buffer = await cache.get(cue);
    if (request !== turn || performance.now() - now > 220) return;
    fadeOut();
    const source = ctx.createBufferSource(), volume = ctx.createGain();
    source.buffer = buffer;
    source.connect(volume).connect(mix);
    source.onended = () => {
      source.disconnect();
      volume.disconnect();
      if (active?.source === source) active = null;
    };
    active = { source, volume };
    source.start();
  } catch {
    // A blocked audio device must not break navigation or a completed garden action.
    cache.delete(cue);
  }
}

// Mechanical cues are short, filtered bursts. The detent, guide, drive
// and two-stage latch each excite a different part of the housing.
const strikes={
  cut:[[0,465,.029,.033],[.016,115,.032,.028]],
  pierce:[[0,1400,.019,.024],[.012,720,.064,.017],[.029,209,.034,.021]],
  slam:[[0,89,.113,.066],[.006,228,.052,.038],[.021,956,.032,.015],[.064,66,.08,.035]],
  pluck:[[0,912,.012,.022],[.008,460,.04,.022],[.026,266,.05,.015]],
  spark:[[0,1790,.02,.024],[.011,702,.014,.019],[.038,1531,.025,.013],[.042,122,.046,.029]],
  spin:[[0,642,.046,.025],[.028,966,.039,.014],[.046,156,.041,.022]],
  cleave:[[0,154,.052,.051],[.016,1812,.044,.018],[.05,85,.105,.037]],
  evade:[[0,622,.05,.025],[.027,1244,.055,.023]],
  warn:[[0,223,.105,.034],[.123,224,.082,.035]],
  crash:[[0,105,.12,.064],[.01,1960,.09,.019],[.046,72,.245,.055],[.091,529,.119,.02]],
  rise:[[0,392,.16,.052],[.08,588,.22,.05],[.16,784,.34,.041],[.24,1176,.29,.024]],
  shatter:[[0,116,.24,.07],[.008,2108,.07,.035],[.047,1460,.084,.038],[.14,750,.12,.042],[.2,233,.15,.04]],
  release:[[0,1420,.013,.038],[.042,455,.045,.045]],
  guide:[[0,980,.012,.022]],
  feed:[[0,149,.145,.029],[.06,263,.098,.008]],
  lock:[[0,255,.042,.072],[.012,1870,.009,.031],[.067,560,.021,.046]],
  close:[[0,359,.021,.041],[.02,1320,.01,.016]]
};

function variation() {
  let cents = Math.floor(Math.random() * 51) - 25;
  const db = (Math.floor(Math.random() * 25) - 12) / 10;
  if (lastStrike?.cents === cents && lastStrike.db === db) cents += cents === 25 ? -1 : 1;
  lastStrike = { cents, db };
  return lastStrike;
}

function burst(source, type, frequency, at, attack, duration, peak) {
  const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  filter.type = type;
  filter.frequency.value = frequency;
  if (type === 'bandpass') filter.Q.value = 1.2;
  const end = at + duration;
  // A source may round its start to the sample just before the scheduled attack.
  gain.gain.value = 0;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(.00009, end - .0003);
  gain.gain.linearRampToValueAtTime(0, end);
  source.connect(filter).connect(gain).connect(input);
  source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  // Sample different positions in one short noise buffer so rapid clicks don't add in phase.
  if (type === 'bandpass') source.start(at, Math.random() * (noise.duration - .009));
  else source.start(at);
  source.stop(end);
}

export function mechanical(name) {
  if (!enabled || document.hidden || !Object.hasOwn(strikes, name)) return;
  try {
    if (!allowed()) return;
    effectsInput();
    if (!destination && ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!noise) {
      noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .04), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const { cents, db } = variation();
    const start = ctx.currentTime + .004, feed = name === 'feed';
    for (const [delay, freq, decay, level] of strikes[name]) {
      const at = start + delay, peak = level * amplitude(db);
      const osc = ctx.createOscillator();
      osc.type = feed ? 'sawtooth' : 'triangle';
      osc.detune.value = cents;
      osc.frequency.setValueAtTime(freq, at);
      osc.frequency.exponentialRampToValueAtTime(freq * (feed ? .69 : .41), at + decay * 2.4);
      burst(osc, 'lowpass', feed ? 490 : 4100, at, feed ? .048 : .0016, decay * 2.55, peak);

      const click = ctx.createBufferSource();
      click.buffer = noise;
      click.detune.value = cents;
      burst(click, 'bandpass', 2800, at, .00035, .004 + Math.random() * .004, peak * .85);
    }
  } catch { /* Offline WebViews may deny audio until the next explicit input. */ }
}
