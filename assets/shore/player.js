// In Electron only the primary pet owns a music stream. The control centre
// subscribes to this stream, so closing it never starts a second copy.
export const tracks = [
  { id: 'dusk', bpm: 76, beats: 4, measures: 34, peaks: [61, 62, 63, 67, 70, 66, 72, 71, 71, 76, 67, 64, 74, 77, 86, 77, 84, 83, 86, 80, 85, 77, 74, 81, 82, 78, 85, 86, 78, 89, 92, 94, 90, 86, 72, 70, 67, 73, 74, 68, 77, 76, 73, 72, 60, 56, 58, 54, 46, 26, 17], name: '潮汐未眠', en: 'Nocturne of Tides', cover: 'shores.png' },
  { id: 'harbor', bpm: 102, beats: 3, measures: 50, peaks: [74, 78, 86, 71, 76, 76, 88, 74, 77, 89, 91, 83, 81, 87, 93, 77, 84, 91, 94, 90, 86, 91, 90, 84, 80, 91, 88, 85, 81, 85, 85, 81, 81, 92, 78, 81, 84, 89, 84, 72, 76, 86, 77, 76, 87, 85, 76, 58, 44, 24, 16], name: '寄往晴昼', en: 'A Letter to Daylight', cover: 'mist.webp' },
];
// Tempo breathes by bar. Use the same tempo map as the acoustic arrangement
// so seeking and looping both jump to the right beat without a second timer.
const tempo = [1.02,.98,.982,1.052,.994,.967,.964,1.036];
function groove(track, elapsed) {
  const {bpm,beats,measures}=track;
  let t=elapsed-.18;
  for(let m=0;m<measures;m++) {
    const scale=m>=measures-3 ? [1.022,1.067,1.155][m-measures+3] : tempo[m%8];
    const rate=bpm/scale;
    if(t<beats*60/rate) return {rate,phase:((m*beats+t*rate/60)%2)*Math.PI*2};
    t-=beats*60/rate;
  }
  return {rate:0,phase:0};
}
export function sway(pet, state, fallback=0) {
  if (!pet?.setGrooveBpm) return;
  const moving = state?.playing && state?.dance && !matchMedia('(prefers-reduced-motion:reduce)').matches;
  const beat = moving ? groove(tracks[state.index], state.elapsed) : {rate:fallback};
  if (pet.grooveBpm !== beat.rate) pet.setGrooveBpm(beat.rate);
  if (moving && beat.rate) pet.groovePhase = beat.phase;
}
export function transport(base, publish, mayPlay = () => true) {
  const audio = new Audio();
  let dance = localStorage.getItem('omni-music-dance') !== 'off';
  audio.preload = 'none';
  audio.loop = true;
  const saved = Number(localStorage.getItem('omni-shore-volume') ?? 38);
  let volume = Number.isFinite(saved) ? Math.max(0, Math.min(100, saved)) : 38;
  let index = localStorage.getItem('omni-shore-song') === tracks[1].id ? 1 : 0;
  let previous = -1, epoch = 0, wanted = false, fade, restore, duck = 1, queued = 0;
  audio.volume = 0;
  const level = () => volume / 100 * duck;
  function report(error = '') {
    publish({index, volume, dance, playing: wanted, elapsed: audio.currentTime || 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : 0, error});
  }
  function ramp(to, ms, done) {
    clearInterval(fade);
    const from = audio.volume, at = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - at) / ms);
      audio.volume = Math.max(0, Math.min(1, from + (to - from) * t * (2 - t)));
      if (t === 1) { clearInterval(fade); done?.(); }
    };
    fade = setInterval(step, 18);
  }
  function pause(now = false) {
    ++epoch;
    wanted = false;
    clearInterval(fade);
    if (now) { audio.volume = 0; audio.pause(); }
    else ramp(0, 150, () => audio.pause());
    report();
  }
  async function play() {
    const turn = ++epoch;
    if (!mayPlay()) { pause(true); return report('当前处于静音模式'); }
    clearInterval(fade);
    wanted = true;
    if (previous !== index) {
      audio.volume = 0;
      audio.src = base + tracks[index].id + '.ogg';
      previous = index;
    }
    report();
    try {
      await audio.play();
      if (epoch !== turn) return;
      ramp(level(), 440);
      report();
    } catch {
      if (epoch !== turn) return;
      wanted = false;
      report('暂时无法播放，请重试');
    }
  }
  audio.ontimeupdate = () => { if (wanted) report(); };
  audio.onloadedmetadata = () => {
    if (queued) { audio.currentTime = queued * audio.duration; queued = 0; }
    report();
  };
  function send(op, n) {
    if (op === 'status') return report();
    if (op === 'dance') {
      dance = !dance;
      localStorage.setItem('omni-music-dance',dance?'on':'off');
      return report();
    }
    if (op === 'toggle') return wanted ? pause() : play();
    if (op === 'stop') return pause(true);
    if (op === 'volume' && Number.isFinite(n)) {
      volume = Math.min(100, Math.max(0, n));
      localStorage.setItem('omni-shore-volume', String(volume));
      if (wanted) ramp(level(), 45);
      report();
    }
    if (op === 'duck' && wanted) {
      clearTimeout(restore);
      duck = .32;
      ramp(level(), 68);
      restore = setTimeout(() => { duck = 1; if (wanted) ramp(level(), 560); }, 1070);
    }
    if (op === 'seek' && n >= 0 && n <= 1) {
      if (Number.isFinite(audio.duration)) audio.currentTime = n * audio.duration;
      else queued = n;
      report();
    }
    if (op === 'next' || (op === 'select' && tracks[n])) {
      index = op === 'next' ? (index + 1) % tracks.length : n;
      localStorage.setItem('omni-shore-song', tracks[index].id);
      queued = 0;
      if (index === previous && wanted) return;
      // A direct play on the initiating gesture also works in Android WebView.
      if (!window.petAPI || audio.paused) return play();
      const rev = ++epoch;
      ramp(0, 145, () => { if (rev === epoch) play(); });
    }
  }
  window.addEventListener('pagehide', () => pause(true));
  return send;
}

export function mountPlayer(slot, base, icon, announce) {
  const api = window.settingsAPI;
  let current, scrubbing = false;
  slot.innerHTML = '<button class="recordLabel" title="曲目与音量" aria-label="打开曲目与音量" aria-expanded="false">' +
    '<i class="disc"></i><span><b></b><small></small></span></button>' +
    '<div class="bars" aria-hidden="true"></div>' +
    '<button class="playToggle" aria-label="播放配乐"></button>' +
    '<button class="skipTrack" aria-label="下一首" title="下一首">'+icon('skip')+'</button>';
  const $ = name => slot.querySelector('.'+name);
  const bars = $('bars');
  const panel = document.createElement('dialog');
  panel.className = 'musicSheet';
  panel.setAttribute('aria-label', '海岸电台');
  panel.innerHTML = '<div class="musicHead"><h2>海岸电台</h2><button aria-label="关闭电台">'+icon('close')+'</button></div>' +
    tracks.map((t,i) => '<button class="song" data-song="'+i+'"><i></i><span><b>'+t.name+'</b><small>'+t.en+'</small></span>'+icon('play')+'</button>').join('')+
    '<div class="timeline"><output>0:00</output><input aria-label="播放进度" type="range" min="0" max="1000" step="1"><output>0:00</output></div>'+
    '<button class="syncDance" aria-pressed="true">随音乐律动<i></i></button>' +
    '<label class="trackGain">'+icon('volume')+'<input aria-label="配乐音量" type="range" min="0" max="100"><output></output></label>';
  document.body.append(panel);
  const options = [...panel.querySelectorAll('.song')];
  const dance = panel.querySelector('.syncDance');
  dance.onclick = () => send('dance');
  const range = panel.querySelector('.trackGain input'), seek = panel.querySelector('.timeline input');
  const cover = (el,i) => el.style.backgroundImage = 'url("'+base+'scenes/'+tracks[i].cover+'")';
  options.forEach((b,i) => {cover(b.firstChild,i); b.onclick = () => send(current.index===i?'toggle':'select',i);});
  const time = n => Math.floor(n/60) + ':' + String(Math.floor(n%60)).padStart(2,'0');
  const paint = input => input.style.setProperty('--amount', input.value / input.max * 100 + '%');
  function update(state) {
    const {index, playing, volume, elapsed, duration, error} = state;
    if (error) announce(error);
    if (index !== current?.index) {
      const t = tracks[index];
      cover($('disc'),index);
      $('recordLabel').querySelector('b').textContent = t.name;
      $('recordLabel').querySelector('small').textContent = t.en;
      $('recordLabel').setAttribute('aria-label',t.name+'，曲目与音量');
      bars.innerHTML = t.peaks.map(h=>'<i style="height:'+h+'%"></i>').join('');
    }
    if (playing !== current?.playing || index !== current?.index) {
      slot.classList.toggle('playing', playing);
      $('playToggle').innerHTML = icon(playing?'pause':'play');
      $('playToggle').title = playing?'暂停配乐':'播放配乐';
      $('playToggle').setAttribute('aria-label',$('playToggle').title);
      options.forEach((b,i) => {
        b.setAttribute('aria-pressed',String(index===i));
        b.lastChild.replaceWith(document.createRange().createContextualFragment(icon(index===i && playing?'pause':'play')));
      });
    }
    current = state;
    const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
    dance.disabled=reduce;
    dance.firstChild.textContent=reduce?'系统已减弱动态效果':'随音乐律动';
    dance.setAttribute('aria-pressed',String(!reduce && state.dance));
    sway(document.getElementById(api?'companion':'pet'),state);
    const percent = duration ? elapsed/duration : 0;
    bars.style.setProperty('--pos',percent*100+'%');
    if (document.activeElement !== range) range.value = volume;
    range.nextSibling.textContent = volume+'%';
    if (!scrubbing) {seek.value = percent*1000; seek.previousSibling.textContent=time(elapsed);}
    seek.nextSibling.textContent=time(duration);
    seek.disabled = !duration;
    paint(range); paint(seek);
  }
  const send = api ? api.music : transport(base, update, () => window.AndroidPet?.canPlayUiSounds?.() ?? true);
  if (api) api.onMusic(update);
  else document.addEventListener('visibilitychange', () => { if(document.hidden) send('stop'); });
  matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change',()=>send('status'));
  range.oninput = () => { paint(range); send('volume', Number(range.value)); };
  seek.oninput = () => { scrubbing=true; paint(seek); seek.previousSibling.textContent=time(seek.value*current.duration/1000); };
  seek.onchange = () => { scrubbing=false; send('seek',seek.value/1000); };
  seek.onpointercancel = () => { scrubbing=false; };
  $('playToggle').onclick = () => send('toggle');
  $('skipTrack').onclick = () => send('next');
  $('recordLabel').onclick = () => {
    panel.showModal();
    $('recordLabel').setAttribute('aria-expanded','true');
    send('status');
  };
  panel.querySelector('.musicHead button').onclick = () => panel.close();
  panel.onclose = () => { scrubbing=false; $('recordLabel').setAttribute('aria-expanded','false'); };
  panel.onclick = e => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
  };
  panel.onkeydown = e => { if(e.key==='Escape') e.stopPropagation(); };
  update({index:0,playing:false,dance:true,volume:38,elapsed:0,duration:0});
  send('status');
  return {send, close(){if(!panel.open) return false; panel.close(); return true;}};
}
