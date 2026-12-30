// Single-game adapter. Only the terminal owns storage in embedded mode.
const TideGame = (() => {
  const embedded = window.parent !== window;
  const channel = 'black-shores.pier.v1';
  const send = (kind, payload = {}) => {
    if (embedded) window.parent.postMessage({ channel, kind, ...payload }, '*');
  };
  let stored = null, started = false, paused = false, awards = {}, flush, onPause;
  let lastSave = '', writeFailed = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let drain = Promise.resolve();
  function commit(force = false) {
    if (!started) return drain;
    function publish() {
      if (embedded && stored && (writeFailed || lastSave !== stored)) {
        lastSave = stored;
        send('save', { data: stored });
      }
    }
    try {
      const pending = flush(force);
      if (pending?.then) drain = pending.then(publish, () => send('writeError'));
      else publish();
    } catch { send('writeError'); }
    return drain;
  }
  function freeze(next) {
    if (paused === next || !started) return drain;
    paused = next;
    onPause(paused);
    return paused ? commit(true) : drain;
  }
  function mount(init, save, suspend) {
    flush = save;
    onPause = suspend;
    let starting=false;
    async function begin() {
      if (started||starting) return;
      starting=true;
      try { await init(); } catch(error) {
        console.error(error);
        send('failed',{reason:'启动失败，请返回后重试。'});return;
      }
      started = true;
      send('ready');
      setInterval(() => { if (!paused) commit(); }, 2600);
    }
    if (embedded) {
      window.addEventListener('message', async ev => {
        if (ev.source !== window.parent || ev.data?.channel !== channel) return;
        const msg = ev.data;
        if (msg.kind === 'init' && !started) {
          stored = lastSave = msg.data;
          awards = msg.awards;
          begin();
        }
        if (msg.kind === 'pause') freeze(true);
        if (msg.kind === 'resume') freeze(false);
        if (msg.kind === 'saved') writeFailed = !msg.ok;
        if (msg.kind === 'leave') {
          await freeze(true);
          if (started && writeFailed) await commit(true);
          send('left');
        }
      });
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat) send('back');
        }
      }, true);
      send('hello');
    } else {
      try {
        const drill = JSON.parse(localStorage.getItem('to_the_core_remake_v1'));
        const mint = JSON.parse(localStorage.getItem('coin_bounce_merge_v2'));
        awards = { crystal: drill?.veinBest >= 3, coin: mint?.rushBest >= 8 };
      } catch {}
      begin();
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        freeze(true);
        send('hidden');
      } else if (!embedded) freeze(false);
    });
    window.addEventListener('pagehide', () => commit(true));
  }
  window.addEventListener('error', () => { if (!started) send('failed'); });
  return {
    mount, embedded,
    progress(action){if(started&&!paused)send('progress',{action})},
    run(build) {
      let lifecycle;
      mount(() => { lifecycle = build(); }, () => lifecycle.save(), paused => lifecycle.suspend(paused));
    },
    get paused() { return paused; }, get awards() { return awards; },
    get reduced() { return reduced.matches; },
    getItem(key) { return embedded ? stored : localStorage.getItem(key); },
    setItem(key, data) {
      if (!embedded) { localStorage.setItem(key, data); return; }
      stored = data;
      if (started && !paused && lastSave !== stored) {
        lastSave = stored;
        send('save', { data });
      }
    },
    failed: reason => send('failed', { reason }),
  };
})();
