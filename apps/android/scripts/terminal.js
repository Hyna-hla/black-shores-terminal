(() => {
  const doc = document.documentElement, theme = document.getElementById('theme');
  const motionOff = matchMedia('(prefers-reduced-motion:reduce)');
  const places = { shores: '黑海岸 · 余晖', beacon: '黑海岸 · 星轨', mist: '氤柔水境', rinascita: '黎那汐塔' };
  const landscape = document.getElementById('btnBg');
  const caption = document.createElement('span');
  caption.className = 'place-name';
  caption.innerHTML = '<svg viewBox="0 0 24 24"><path d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/></svg><span></span>';
  const shell = document.querySelector('.shell');
  shell.prepend(caption);
  const sceneButton = document.getElementById('stageScene');
  const motes = document.createElement('div');
  motes.className = 'sky-motes';
  motes.setAttribute('aria-hidden', 'true');
  motes.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i>';
  shell.prepend(motes);
  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  shell.prepend(backdrop);

  window.petHaptic = kind => {
    try { window.AndroidPet?.haptic?.(kind || 'light'); } catch {}
  };

  window.syncSegThumb = (container, active) => {
    if (!container || !active) return;
    let thumb = container.querySelector(':scope > .seg-thumb');
    const isNew = !thumb;
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'seg-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      container.prepend(thumb);
      container.classList.add('has-thumb');
    }
    const place = (snap) => {
      const w = active.offsetWidth;
      if (!w) return false;
      if (snap || thumb.dataset.sized !== '1') {
        thumb.style.transition = 'none';
        thumb.style.width = w + 'px';
        thumb.style.transform = 'translate3d(' + active.offsetLeft + 'px,0,0)';
        thumb.dataset.sized = '1';
        void thumb.offsetWidth;
        thumb.style.removeProperty('transition');
      } else {
        thumb.style.width = w + 'px';
        thumb.style.transform = 'translate3d(' + active.offsetLeft + 'px,0,0)';
      }
      return true;
    };
    if (!place(isNew)) requestAnimationFrame(() => place(true));
  };

  window.__applySafeInsets = (top = 0, bottom = 0, left = 0, right = 0) => {
    const px = v => Math.max(0, Number(v) || 0) + 'px';
    doc.style.setProperty('--safe-top', px(top));
    doc.style.setProperty('--safe-bottom', px(bottom));
    doc.style.setProperty('--safe-left', px(left));
    doc.style.setProperty('--safe-right', px(right));
  };
  try {
    const raw = window.AndroidAppearance?.getSafeInsets?.();
    if (raw) {
      const parts = String(raw).split(',').map(Number);
      if (parts.length >= 2) window.__applySafeInsets(parts[0], parts[1], parts[2] || 0, parts[3] || 0);
    }
  } catch {}

  const sceneKey = () => 'omni-backdrop-' + doc.dataset.theme;
  const positionKey = id => 'omni-position-' + id;
  const hasScene = id => Object.prototype.hasOwnProperty.call(places, id);
  function focus(id) {
    const stored = localStorage.getItem(positionKey(id));
    return stored !== null && /^\d{1,3}$/.test(stored) && Number(stored) <= 100 ? Number(stored) : null;
  }
  // Live framing updates ONLY the leaf .backdrop node to avoid full-tree :root style recalc.
  // Explicitly write var(--focus) on null so committed :root --position never shadows reset/default previews.
  function frame(position) {
    if (position == null) backdrop.style.setProperty('--position', 'var(--focus)');
    else backdrop.style.setProperty('--position', Math.max(0, Math.min(100, position)) + '%');
  }
  function commitPosition(position) {
    backdrop.style.removeProperty('--position');
    if (position == null) doc.style.removeProperty('--position');
    else doc.style.setProperty('--position', Math.max(0, Math.min(100, position)) + '%');
  }
  function applyScene(id, position, commit = false) {
    if (!hasScene(id)) id = doc.dataset.theme === 'light' ? 'mist' : 'shores';
    const previous = doc.dataset.sky;
    const flip = previous && previous !== id && !motionOff.matches && window.Shore;
    const old = flip && flip.captureScene(backdrop);
    doc.dataset.sky = id;
    const pos = position === undefined ? focus(id) : position;
    if (commit) commitPosition(pos); else frame(pos);
    if (old) flip.flipScene(backdrop,old);
    window.AndroidAppearance?.setSkyBright?.(id === 'mist');
    caption.lastChild.textContent = places[id];
    landscape.title = '切换场景，当前为' + places[id];
    landscape.setAttribute('aria-label', landscape.title);
    sceneButton.setAttribute('aria-label', landscape.title);
    sceneButton.querySelector('.place-label').textContent = places[id];
  }
  function select(id, position) {
    if (!hasScene(id)) return;
    if (position === null) localStorage.removeItem(positionKey(id));
    else if (Number.isInteger(position)) localStorage.setItem(positionKey(id), String(position));
    localStorage.setItem(sceneKey(), id);
    applyScene(id, position === undefined ? focus(id) : position, true);
  }
  window.landscapes = {
    places,
    select,
    preview: (id, pos) => applyScene(id, pos, false),
    focus,
    frame,
    restore: () => applyScene(localStorage.getItem(sceneKey()), undefined, true),
    defaultFocus: () => parseFloat(getComputedStyle(doc).getPropertyValue('--focus')),
  };
  if (!landscape.dataset.action) {
    const keys = Object.keys(places);
    sceneButton.onclick = () => landscape.click();
    landscape.onclick = () => {
      select(keys[(keys.indexOf(doc.dataset.sky) + 1) % keys.length]);
      window.petHaptic('tick');
      window.petVoiceToast?.(places[doc.dataset.sky]);
    };
  }
  const setTheme = value => {
    doc.dataset.theme = value;
    applyScene(localStorage.getItem(sceneKey()), undefined, true);
    window.AndroidAppearance?.useLightTheme(value === 'light');
    theme.title = value === 'dark' ? '切换浅色' : '切换深色';
    theme.setAttribute('aria-label', theme.title);
    const tint = document.querySelector('meta[name=theme-color]');
    if (tint) tint.content = getComputedStyle(doc).getPropertyValue('--stage-base').trim();
  };
  theme.innerHTML = '<svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4.3 4.3l1.4 1.4m12.6 12.6 1.4 1.4M4.3 19.7l1.4-1.4M18.3 5.7l1.4-1.4"/></svg>' +
    '<svg class="moon" viewBox="0 0 24 24"><path d="M20 15a9 9 0 0 1-11-11A9 9 0 1 0 20 15Z"/><path d="M17 2v6m-3-3h6"/></svg>';

  // Shared 2.5D tilt parallax controller (persisted, battery-safe, auto-gated by stage/visibility/reduced-motion).
  const TILT_KEY = 'omni-tilt-parallax';
  let tiltEnabled = localStorage.getItem(TILT_KEY) !== 'off';
  let tiltActive = false, tiltTouching = false;
  function clearTiltOffset() {
    backdrop.style.removeProperty('--tilt-x');
    backdrop.style.removeProperty('--tilt-y');
    document.body.classList.remove('tilt-active');
  }
  function syncTilt() {
    const b = document.body;
    const stageOpen = !doc.classList.contains('atlas-visible') && !doc.classList.contains('journal-open') && b.dataset.tab === 'home' && !b.classList.contains('compact') &&
      !b.classList.contains('sheet-up') && !b.classList.contains('framing') && !b.classList.contains('toolsOpen');
    const shouldRun = tiltEnabled && stageOpen && !doc.classList.contains('studio-open') && !document.hidden && !motionOff.matches;
    if (shouldRun !== tiltActive) {
      tiltActive = shouldRun;
      window.AndroidPet?.setGyro?.(shouldRun);
      if (!shouldRun) {
        clearTiltOffset();
        if (!tiltTouching) document.getElementById('pet')?.rest?.();
      }
    }
  }
  window.__onNativeTilt = (gx, gy) => {
    if (!tiltActive || document.hidden || motionOff.matches) return;
    const cx = Math.max(-1, Math.min(1, Number(gx) || 0));
    const cy = Math.max(-1, Math.min(1, Number(gy) || 0));
    document.body.classList.add('tilt-active');
    backdrop.style.setProperty('--tilt-x', (-cx * 6).toFixed(2) + 'px');
    backdrop.style.setProperty('--tilt-y', (-cy * 4.5).toFixed(2) + 'px');
    if (!tiltTouching) {
      const pet = document.getElementById('pet');
      if (pet?.lookAt) {
        const box = pet.getBoundingClientRect();
        if (box.width) {
          pet.lookAt(box.left + box.width * (.5 + cx * .65), box.top + box.height * (.5 + cy * .65));
        }
      }
    }
  };
  window.petTilt = {
    isEnabled: () => tiltEnabled,
    setEnabled(on) {
      tiltEnabled = Boolean(on);
      localStorage.setItem(TILT_KEY, tiltEnabled ? 'on' : 'off');
      syncTilt();
    },
    sync: syncTilt,
    setTouching(v) { tiltTouching = Boolean(v); },
  };

  let lastObscured = false;
  function syncStage() {
    const visible = !doc.classList.contains('atlas-visible') && !doc.classList.contains('journal-open') && document.body.dataset.tab === 'home' &&
      (!document.body.classList.contains('compact') || document.body.classList.contains('framing'));
    window.AndroidAppearance?.setStageVisible?.(visible);
    const obscured = doc.classList.contains('journal-open') || doc.classList.contains('atlas-visible') || doc.classList.contains('studio-open') || document.hidden;
    const petEl = document.getElementById('pet');
    if (obscured !== lastObscured || Boolean(petEl?.suspended) !== obscured) petEl?.setSuspended?.(obscured);
    lastObscured = obscured;
    syncTilt();
  }
  setTheme(doc.dataset.theme || 'dark');
  syncStage();
  window.addEventListener('pet-page', syncStage);
  new MutationObserver(syncStage).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-tab'] });
  motionOff.addEventListener?.('change', syncTilt);
  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('page-hidden', document.hidden);
    syncStage();
  });
  theme.onclick = () => {
    setTheme(doc.dataset.theme === 'dark' ? 'light' : 'dark');
    localStorage.setItem('omni-theme', doc.dataset.theme);
    window.petHaptic('tick');
  };
  const mic = document.getElementById('quickVoice'), host = window.AndroidPet;
  window.refreshTerminal = () => {
    if (document.hidden) return;
    window.updateGreeting?.();
    const on = !!host?.voiceOn?.();
    const floating = !!host?.isFloatingRunning?.();
    const name = window.wakeName?.() || '小灵';
    const rosterFloat = document.getElementById('rosterFloat');
    if (rosterFloat) {
      rosterFloat.textContent = floating ? '关闭悬浮窗' : '开启悬浮窗';
      rosterFloat.setAttribute('aria-pressed', String(floating));
    }
    const floatButton = document.getElementById('floatQuick') || document.getElementById('btnFloat');
    if (floatButton) {
      floatButton.setAttribute('aria-pressed', String(floating));
      const sm = floatButton.querySelector('small');
      if (sm) sm.textContent = floating ? '已悬浮' : '悬浮窗';
    }
    if (mic) {
      mic.setAttribute('aria-pressed', String(on));
      const sm = mic.querySelector('small');
      if (sm) sm.textContent = on ? '嗨，' + name : '语音唤醒';
    }
  };
  const old = window.onVoiceReply;
  let reset;
  window.onVoiceReply = (msg, listening) => {
    old?.(msg, listening);
    clearTimeout(reset);
    mic?.classList.add('hearing');
    reset = setTimeout(() => mic?.classList.remove('hearing'), 2500);
  };
  function paintSlider(el) {
    const percent = (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min)) * 100;
    if (Number.isFinite(percent)) el.style.setProperty('--amount', percent + '%');
  }
  function decorate() {
    document.querySelectorAll('input[type=range]').forEach(paintSlider);
    document.querySelectorAll('select:not([hidden]):not(.native-select)').forEach(source => {
      if (source.closest('.inline-row')) return;
      const wrap = document.createElement('div');
      wrap.className = 'custom-list';
      source.after(wrap);
      source.hidden = true;
      const opener = document.createElement('button'), items = document.createElement('div');
      wrap.append(opener, items);
      items.hidden = true;
      const label = source.labels?.[0]?.textContent || source.getAttribute('aria-label') || '选择';
      items.setAttribute('role', 'radiogroup');
      items.setAttribute('aria-label', label);
      const update = () => {
        source.closest('.wake-field')?.parentElement.classList.toggle('choosing', !items.hidden);
        opener.textContent = source.options[source.selectedIndex]?.textContent || '请选择';
        opener.setAttribute('aria-label', label + '，' + opener.textContent);
        opener.setAttribute('aria-expanded', String(!items.hidden));
        for (let i = 0; i < items.children.length; i++) {
          items.children[i].setAttribute('aria-checked', String(i === source.selectedIndex));
        }
      };
      const rebuild = () => {
        items.textContent = '';
        for (let i = 0; i < source.options.length; i++) {
          const option = document.createElement('button');
          option.type = 'button';
          items.append(option);
          option.setAttribute('role', 'radio');
          option.textContent = source.options[i].textContent;
          option.onclick = () => {
            source.selectedIndex = i;
            items.hidden = true;
            update();
            source.dispatchEvent(new Event('change', { bubbles: true }));
            opener.focus({ preventScroll: true });
          };
        }
        opener.disabled = source.disabled;
        update();
      };
      source._syncCustomList = rebuild;
      opener.type = 'button';
      opener.onclick = () => {
        items.hidden = !items.hidden;
        update();
        if (!items.hidden) items.scrollIntoView({ block: 'nearest' });
      };
      rebuild();
    });
  }
  new MutationObserver(records => {
    if (records.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches('select,input[type=range]') || n.querySelector('select,input[type=range]'))))) decorate();
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('input', event => {
    if (event.target.matches('input[type=range]')) paintSlider(event.target);
  });
  document.addEventListener('click', () => { decorate(); });
  window.refreshTerminal();
  decorate();
  setInterval(window.refreshTerminal, 1700);
})();
