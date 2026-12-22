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
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') await ctx.resume();
    if (!cache.has(cue)) cache.set(cue, ctx.decodeAudioData(samples.get(cue).slice().buffer));
    const buffer = await cache.get(cue);
    if (request !== turn || performance.now() - now > 220) return;
    fadeOut();
    const source = ctx.createBufferSource(), volume = ctx.createGain();
    source.buffer = buffer;
    source.connect(volume).connect(ctx.destination);
    source.onended = () => { if (active?.source === source) active = null; };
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
export function mechanical(name){
  if(!enabled||document.hidden||!strikes[name])return;
  try{
    if(!allowed())return;
    ctx??=new AudioContext();
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
    const start=ctx.currentTime+.004;
    for(const [delay,freq,decay,level] of strikes[name]){
      const at=start+delay;
      const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      osc.type=name==='feed'?'sawtooth':'triangle';
      osc.frequency.setValueAtTime(freq,at);
      osc.frequency.exponentialRampToValueAtTime(freq*(name==='feed'?.69:.41),at+decay*2.4);
      filter.type='lowpass';filter.frequency.value=name==='feed'?490:4100;
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(level,at+(name==='feed'?.048:.0016));
      gain.gain.exponentialRampToValueAtTime(.00009,at+decay*2.5);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(at);osc.stop(at+decay*2.55);
      osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();};
    }
  }catch{ /* Offline WebViews may deny audio until the next explicit input. */ }
}
