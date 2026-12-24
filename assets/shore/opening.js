// One clock drives the sky, mark and handoff. The classic film remains available on demand.
import { A, E, getPrefs, effectiveMotion } from './kinetics.js';
import { createBootEngine } from './boot-engine.js';
import { DAWN_DURATION, DOCK_START, smooth } from './dawn.js';

const SEEN_KEY = 'omni-ui-opening-seen';

function revealShell(instant) {
  const app = document.querySelector('.app');
  app.classList.remove('v37-opening-hold');
  window.ShorePlanet?.syncRunning();
  if (instant || effectiveMotion() !== 'full') return;
  const home = document.querySelector('#tab-home.active');
  if (home && app.dataset.active === 'home') {
    const name = document.getElementById('partnerName');
    if (name?.title) window.Lettering.render(name, name.title, { tier: 'name', size: 74 });
    window.ShorePlanet?.coalesce(810);
    for (const [i, el] of [...home.querySelectorAll('[data-in]')].entries()) {
      if (el === name) continue;
      A(el, [{opacity:0, translate:'0 8px'}, {opacity:1, translate:'none'}],
        { duration: 270, delay: 110 + Math.min(5, i) * 34, easing: E.expo });
    }
  }
}

export function installOpening() {
  if (!window.settingsAPI) return null;
  const app = document.querySelector('.app');
  const root = document.documentElement;
  const brand = document.querySelector('.coastBrand img');
  let activeRun = null;

  function play(opts = {}) {
    activeRun?.finish(true);
    // Automatic playback obeys preferences. Replay is an explicit preview.
    const reduced = effectiveMotion() !== 'full' && !opts.force;
    const classic = !!opts.classic;
    const wrap = document.createElement('div');
    wrap.id = 'v37-opening';
    wrap.classList.toggle('classic', classic);
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', '黑海岸终端开场');
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden','true');
    const mark = document.createElement('img');
    mark.src = brand.src;
    mark.alt = '黑海岸终端';
    mark.className = 'boot-mark';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = '跳过 <kbd>Esc</kbd>';
    const progress = document.createElement('i');
    progress.className = 'boot-progress';
    wrap.append(cv, mark, progress, btn);
    document.body.append(wrap);

    let engine;
    try {
      const { theme, tone } = getPrefs();
      if (!reduced) engine = createBootEngine(cv, { dawn: !classic,
        tone: theme === 'qinglan' ? tone : 'soft',
        negative: opts.negative ?? false, subtitle: opts.subtitle ?? true,
        getViewport: () => ({w:innerWidth, h:innerHeight}) });
    } catch (error) {
      wrap.remove();
      revealShell(true);
      console.error('Opening unavailable', error);
      return;
    }

    const total = engine?.duration ?? .52;
    const dock = reduced ? .32 : classic ? total - .52 : DOCK_START;
    const previousFocus = document.activeElement;
    const wasInert = app.inert;
    let raf = 0, last = null, position = 0, manual = !!opts.manual, revealed = false;
    let target, width, height;
    const events = new AbortController();
    const signal = events.signal;

    function measure() {
      target = brand.getBoundingClientRect();
      width = Math.min(innerWidth * .52, innerHeight * .86, 940);
      height = width * 366 / 1327;
      mark.style.width = width + 'px';
      mark.style.height = height + 'px';
    }
    function cleanup(skipped) {
      if (activeRun !== run) return;
      activeRun = null;
      cancelAnimationFrame(raf);
      events.abort();
      observer.disconnect();
      engine?.dispose();
      cv.width = cv.height = 1;
      wrap.remove();
      app.inert = wasInert;
      app.classList.remove('boot-docking');
      if (!revealed) revealShell(true);
      if (previousFocus?.isConnected && previousFocus.offsetWidth) previousFocus.focus({ preventScroll: true });
      if (!skipped) window.dispatchEvent(new Event('bootend'));
    }

    function draw(t) {
      position = Math.max(0, Math.min(total, t));
      const u = smooth(dock, total, position);
      if (position >= dock && !revealed) {
        revealed = true;
        if (!classic && !reduced) app.classList.add('boot-docking');
        revealShell(reduced || manual);
      }
      if (position < dock && revealed) {
        revealed = false;
        app.classList.remove('boot-docking');
        app.classList.add('v37-opening-hold');
        window.ShorePlanet?.syncRunning();
      }
      engine?.render(position);
      cv.style.opacity = String(1 - (classic ? u : smooth(.56, 1, u)));
      if (reduced) wrap.style.opacity = String(1-u);
      if (!classic) {
        const v = reduced ? 0 : 1 - (1-u)**2.08;
        const h = reduced ? 1 : smooth(2.03, 2.98, position);
        const x = (innerWidth-width)*.5, y = (innerHeight-height)*.5;
        const size = 1 + (target.width/width-1)*v;
        mark.style.transform = 'translate3d(' + (x+(target.left-x)*v) + 'px,' +
          (y+(target.top-y)*v - 24*Math.sin(Math.PI*v)) + 'px,0) scale(' + size + ')';
        mark.style.opacity = String(reduced ? 1 : smooth(2.02,2.43,position));
        mark.style.maskImage = h>=1 ? 'none' : 'linear-gradient(102deg,#000 ' + (h*145-40) + '%,transparent ' + (h*145-6) + '%)';
      }
      btn.style.opacity = String(1-smooth(dock-.16, dock+.14, position));
      progress.style.transform = 'scaleX(' + position/total + ')';
      progress.style.opacity = String(1-u);
    }
    function frame(now) {
      raf = 0;
      if (activeRun !== run || manual) return;
      if (last !== null) position += (now-last)/1000;
      last = now;
      draw(position);
      if (position >= total) cleanup(false);
      else raf = requestAnimationFrame(frame);
    }
    function sync() {
      const hidden = document.hidden || root.hasAttribute('data-window-hidden');
      if (hidden || manual) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = null;
      } else if (!raf) raf = requestAnimationFrame(frame);
    }
    const run = {finish:cleanup, time:()=>position, duration:total, seek(t) {
      manual = true;
      sync();
      draw(t);
    }};
    activeRun = run;
    const observer = new MutationObserver(sync);
    observer.observe(root,{ attributes:true, attributeFilter:['data-window-hidden'] });
    document.addEventListener('visibilitychange', sync, {signal});
    window.addEventListener('resize', () => {
      measure();
      engine?.resize?.();
      draw(position);
    }, {signal});
    window.addEventListener('keydown', e => {
      if (e.key === 'Tab') { e.preventDefault(); btn.focus(); return; }
      if (['Escape','Enter',' '].includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        cleanup(true);
      } else if ((e.ctrlKey && e.key.toLowerCase()==='k') || /^[0-6]$/.test(e.key)) cleanup(true);
    }, {capture:true, signal});
    wrap.addEventListener('click',()=>cleanup(true), {signal});
    app.inert = true;
    app.classList.add('v37-opening-hold');
    wrap.classList.toggle('reduced', reduced);
    window.ShorePlanet?.syncRunning();
    measure();
    draw(0);
    sync();
  }

  function maybePlay() {
    const prefs = getPrefs();
    const pref = prefs.opening || 'launch';
    if (pref === 'off' || effectiveMotion() === 'off') {
      revealShell(true);
      return false;
    }
    if (pref === 'launch') {
      const bootId = new URLSearchParams(location.search).get('boot') || 'default';
      try {
        if (localStorage.getItem(SEEN_KEY) === bootId) {
          revealShell(true);
          return false;
        }
        localStorage.setItem(SEEN_KEY, bootId);
      } catch {}
    }
    play();
    return true;
  }

  function replay(opts = {}) {
    play({ ...opts, force: true });
  }

  function skip() {
    activeRun?.finish?.(true);
  }

  function seek(sec) {
    activeRun?.seek?.(sec);
  }

  const api = {
    maybePlay,
    replay,
    skip,
    seek,
    get duration() { return activeRun?.duration ?? DAWN_DURATION; },
    get time() { return activeRun ? activeRun.time() : 0; },
    isPlaying: () => !!activeRun,
  };
  window.ShoreOpening = api;
  return api;
}
