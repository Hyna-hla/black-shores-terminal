'use strict';

// Desktop Companion Home — v3.7 architectural layout, character-switch choreography,
// Resonance Archive sheet, live telemetry, diagonal split lens & standby mode.
window.createCompanion = function ({ api, update, openPage, showToast, getPortrait, runAction }) {
  const $ = (id) => document.getElementById(id);
  const K = window.ShoreKinetics;
  const pet = $('companion');
  const stage = $('cove');
  const stageWrap = $('stage');
  const strip = $('quickCast');
  const homeTab = $('tab-home');
  const shell = document.querySelector('.app');
  const sheetWrap = $('v37-sheet-wrap');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const listen = (target, type, fn, options) => target?.addEventListener(type, fn, { ...options, signal });
  const reduceMedia = matchMedia('(prefers-reduced-motion:reduce)');
  const isReduced = () => petMotionReduced(reduceMedia) || !!K?.isReduced();
  const pad = (n, l = 2) => String(n).padStart(l, '0');

  const gesture = createPetGestures(pet, reduceMedia, () => isReduced() || pet.suspended);
  const { icon } = window.Shore;
  const scenes = [
    ['shores.png', '黑海岸 · 余晖'],
    ['beacon.png', '黑海岸 · 星轨'],
    ['mist.webp', '氤柔水境'],
    ['rinascita.jpg', '黎那汐塔'],
    ['coast.png', '晴空灯塔'],
    ['garden.png', '海风花房'],
    ['deck.png', '暮色电台'],
    ['beacon.png', '莫比乌斯'],
    ['haven-day.png', '灯塔湾 · 昼夜'],
  ];
  function sceneFile(idx) {
    if (idx === 8) {
      const hr = new Date().getHours();
      return './landscapes/haven-' + (hr >= 6 && hr < 18 ? 'day' : 'night') + '.png';
    }
    return (idx >= 4 && idx < 7 ? './landscapes/' : '../vendor/scenes/') + scenes[idx][0];
  }
  const sceneURL = idx => 'url("' + sceneFile(idx) + '")';

  const GAME_EN = {
    wuwa: 'WUTHERING WAVES',
    genshin: 'GENSHIN IMPACT',
    hsr: 'HONKAI: STAR RAIL',
    arknights: 'ARKNIGHTS',
    endfield: 'ENDFIELD',
    'silver-palace': 'SILVER PALACE',
    nte: 'NEVERNESS TO EVERNESS',
    anime: 'CROSSOVER',
    custom: 'CUSTOM PACK',
  };

  let snapshot, active, displayed, chosen, pendingId = '', listKey, lineTimer, loadingTimer = 0, turn = 0, dir = 1;
  let loadingKey = '';
  let press, holdTimer, lineCounter = 1;
  let lastAction, replyRevision = 0;
  let standbyTimer = 0, castFrame = 0, centerTimer, radioTimer, radioObserver;
  let blurred = false, pageHidden = false;
  let sheetWireDispose = null, sheetFocus, closing, lastSelected;

  const atlasUp = () => document.documentElement.classList.contains('atlas-visible');
  const arcadeUp = () => document.documentElement.classList.contains('v38-arcade-open');
  const isHome = () =>
    !signal.aborted && !blurred && !pageHidden && pet.isConnected &&
    !document.documentElement.classList.contains('journal-open') &&
    !arcadeUp() &&
    homeTab.classList.contains('active') &&
    !atlasUp() &&
    !document.documentElement.hasAttribute('data-game-paused') &&
    !document.documentElement.hasAttribute('data-window-hidden') && !document.hidden;
  // Opening also makes .app inert. Let the first rig load behind it.
  const isStageLive = () => isHome() && !(sheetWrap.classList.contains('open') && !sheetWrap.inert);

  const status = $('shoreLine');
  pet.maxFps = 30;
  pet.unbindTracking();

  window.OmniMotion?.wheelScroll?.(strip, true);



  function nameSizeFor(name = '') {
    const len = [...String(name)].length;
    const narrow = window.innerWidth <= 960;
    if (len >= 10) return narrow ? 28 : 32;
    if (len >= 7) return narrow ? 34 : 40;
    if (len >= 5) return narrow ? 40 : 50;
    return narrow ? 54 : 66;
  }

  function syncCastEdges() {
    if (!strip || !strip.clientWidth) return;
    // Preserve both end portraits. Only mask edges that still hide more faces.
    strip.toggleAttribute('data-left',strip.scrollLeft>1);
    strip.toggleAttribute('data-last',strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1);
  }

  listen(strip, 'scroll', syncCastEdges, { passive: true });

  function centerCast(targetId) {
    if (!isHome()) return;
    const focusId = targetId || pendingId || active?.id;
    if (!focusId) return;
    const btn = strip.querySelector(`button[data-id="${CSS.escape(focusId)}"]`) || strip.querySelector('button[aria-pressed="true"]');
    if (!btn) return;
    strip.scrollTo({
      left: btn.offsetLeft + (btn.offsetWidth - strip.clientWidth) / 2,
      behavior: isReduced() ? 'instant' : 'smooth',
    });
    syncCastEdges();
  }

  function renderBondRows() {
    const v = book?.link?.value;
    const lv = v?.level || 1;
    const days = v?.p?.days || 1;
    const mins = v?.p?.minutes || 0;
    const bondEl = $('bondBars');
    if (bondEl) {
      bondEl.textContent = '';
      const filled = Math.max(1, Math.min(10, Math.round((lv / 6) * 10)));
      for (let i = 0; i < 10; i++) {
        const seg = document.createElement('i');
        if (i < filled) seg.className = 'f';
        bondEl.append(seg);
      }
    }
    const lvEl = $('bondLv');
    if (lvEl) lvEl.textContent = 'Lv.' + pad(lv);
    const timeEl = $('onlineTime');
    if (timeEl) timeEl.textContent = mins > 0 && days <= 1 ? `${mins} 分钟` : `${days} 天`;
  }

  function setLine(text) {
    if (status.textContent === text) return;
    status.textContent = text;
    status.title = text;
    status.getAnimations().filter(a => a.id === 'reply').forEach(a => a.cancel());
    if (isStageLive() && !isReduced()) K.A(status,[{opacity:.65,translate:'0 2px'},{opacity:1,translate:'none'}],
      {duration:160,easing:K.E.out,id:'reply'});
  }
  function say(text) {
    if (!isStageLive() || !text || (status.textContent === text && stage.classList.contains('saying'))) return;
    clearTimeout(lineTimer);
    setLine(text);
    lineCounter = (lineCounter % 6) + 1;
    const ln = $('lineNo');
    if (ln) ln.textContent = `LINE · ${pad(lineCounter)} / 06`;
    const sq = $('standbyQuote');
    if (sq) sq.textContent = text;
    stage.querySelector('.quiet-line').textContent = text;
    stage.classList.add('saying');
    lineTimer = setTimeout(() => {
      const baseLine = book.link.value?.greet || active?.greet || '';
      setLine(baseLine);
      stage.classList.remove('saying');
    }, Math.min(5200, Math.max(2600, 1500 + [...text].length * 85)));
  }

  const touchLines = { cuddle: '再摸一下，好吗？', cheek: '被你发现啦。', snack: '唔，好吃！' };
  function act(kind, fallbackLine = touchLines[kind], side = 1) {
    if (!active || !isStageLive() || pendingId) return;
    const now = performance.now();
    if (lastAction?.kind === kind && now - lastAction.time < (kind === 'cheek' ? 125 : 320)) return;
    lastAction = { kind, time: now };
    const revision = ++replyRevision;
    if (!isReduced() && !shell.classList.contains('immersive')) window.ShorePlanet?.react?.(kind);
    if (kind === 'cheek') gesture.cheek(side);
    else if (kind === 'cuddle') gesture.cuddle();
    else if (kind === 'snack') gesture.snack();
    else gesture.play(kind);
    window.ShoreRetention?.recordInteraction?.(active.id);
    // Use the same journal transaction, but deliver its reply only to the
    // character and gesture that requested it, even if IPC returns out of order.
    book.link.act('touch', { kind }).catch(() => null).then(res => {
      if (revision === replyRevision) say(res?.reply || fallbackLine);
    });
    api.action('companion', { clip: kind }).catch(() => showToast('桌宠暂时无法回应', true));
  }

  function markPendingSelection(id) {
    pendingId = id;
    for (const btn of strip.children) {
      const isTarget = btn.dataset.id === id;
      btn.classList.toggle('is-pending', isTarget);
      if (!isTarget) btn.classList.remove('is-loading');
    }
    centerCast(id);
    syncCastEdges();
  }

  const switchNotice = $('switchNotice');
  const undo = $('undoSwitch');
  let switchToken = 0, undoTimer, undoChoice;
  function clearUndo() {
    clearTimeout(undoTimer);
    undoChoice = null;
    if (undo === document.activeElement) strip.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    switchNotice.hidden = true;
  }

  function choose(id, direction = 1, offerUndo = true) {
    if (!id || id === snapshot?.current?.character && !pendingId) return;
    const previous = snapshot?.current?.character;
    const ticket = ++switchToken;
    clearUndo();
    dir = direction;
    chosen = id;
    // T = 0..80ms: Immediate selection feedback on bottom rail before async IPC & model load
    markPendingSelection(id);
    update({ character: id }).catch(() => false).then((ok) => {
      if (ticket !== switchToken) return;
      if (!ok && chosen === id && active) {
        chosen = active.id;
        clearLoadState();
        ++turn;
        pet.relay?.clear();
        if (isStageLive() && displayed) pet.setSuspended(false);
        gallery(active.id);
        centerCast(active.id);
      } else if (ok && offerUndo && previous && previous !== id && snapshot.current.character === id && isHome() && !shell.classList.contains('immersive')) {
        const next = snapshot.characters.find(c => c.id === id);
        const before = snapshot.characters.find(c => c.id === previous);
        if (!next || !before) return;
        undoChoice = { previous, id, direction };
        undo.title = '换回' + before.name;
        switchNotice.hidden = false;
        $('switchLine').textContent = '已换为' + next.name;
        undoTimer = setTimeout(clearUndo, 5500);
      }
    });
  }
  undo.onclick = () => {
    const choice = undoChoice;
    if (!choice || snapshot.current.character !== choice.id || !snapshot.characters.some(c => c.id === choice.previous)) return clearUndo();
    choose(choice.previous, -choice.direction, false);
  };

  function step(delta) {
    const chars = snapshot?.characters || [];
    if (!chars.length) return;
    const baseId = pendingId || chosen || active?.id || chars[0].id;
    const current = Math.max(0, chars.findIndex((c) => c.id === baseId));
    choose(chars[(current + delta + chars.length) % chars.length].id, delta);
  }

  const coast = window.Shore.install({ announce: (msg) => showToast(msg, true), react: act, step });
  const book = window.installShoreBook({
    stage,
    pet,
    say,
    go: openPage,
    error: (msg) => showToast(msg, true),
    scene: () => [1, 0, 2, 3, 1, 2, 0, 0][Number(localStorage.getItem('shore-scene')) || 0],
    resolve: (id) => snapshot?.characters.find((c) => c.id === id)?.name,
    ready: (id) => displayed?.startsWith(id + ':'),
    portrait: (id) => api.getPortrait(id),
    react: (kind) => api.action('companion', { clip: kind }),
    greet: (line, id) => {
      renderBondRows();
      if (active?.id === id && !stage.classList.contains('saying')) {
        if (status.textContent !== line) setLine(line);
      }
    },
  });

  // Dock #shore-key into left companion metadata baseline (unclutters top bar!)
  const shoreKey = $('shore-key');
  const journalSlot = $('homeJournalSlot');
  if (shoreKey && journalSlot) {
    shoreKey.dataset.r = '';
    shoreKey.dataset.code = 'JOURNAL';
    journalSlot.append(shoreKey);
  }

  // Register magnetic primary CTA

  // Keep the active character and keyboard focus stable while inspecting its archive.
  const sheetBox = $('v37-sheet');
  function openQuickSheet() {
    if (!active || !sheetWrap || (sheetWrap.classList.contains('open') && !closing)) return;
    if (closing) {
      closing.cancel();
      closing = null;
    }
    sheetFocus = document.activeElement;
    const owner = active.id;
    sheetWrap.getAnimations().forEach(a => a.cancel());
    sheetBox.getAnimations().forEach(a => a.cancel());
    $('shImg').removeAttribute('src');
    const chars = snapshot?.characters || [];
    const idx = Math.max(0, chars.findIndex((c) => c.id === active.id));
    const numStr = pad(idx + 1);
    $('shNo').textContent = numStr;
    $('shEn').textContent = (active.nameEn || active.id).toUpperCase();
    window.Lettering.render($('shName'), active.name, { tier: 'name', size: 36, animate: false });
    $('shGreet').textContent = active.greet || '';
    $('shOrigin').textContent = active.gameName || '黑海岸';
    const isl = window.OmniAtlas?.islandFor?.(active.id);
    const shIslandBtn = $('shIslandBtn');
    if (shIslandBtn) {
      shIslandBtn.textContent = (isl?.name || '听潮屿') + ' ↗';
      shIslandBtn.onclick = () => {
        closeQuickSheet();
        openPage('map');
      };
    }
    $('shCode').textContent = 'BS-R' + numStr;
    getPortrait(active).then((src) => {
      if (src && active?.id === owner && sheetWrap.classList.contains('open') && !document.hidden) $('shImg').src = src;
    });

    sheetWrap.classList.add('open');
    sheetWrap.inert = false;
    shell.inert = true;
    render();
    $('shClose').focus({preventScroll:true});
    const wire = $('shWire');
    if (wire && typeof wire.getContext === 'function') {
      sheetWireDispose?.();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = wire.parentElement?.getBoundingClientRect() || { width: 220, height: 280 };
      const w = Math.max(180, Math.round(rect.width || 220));
      const h = Math.max(220, Math.round(rect.height || 280));
      wire.width = w * dpr;
      wire.height = h * dpr;
      const wctx = wire.getContext('2d');
      let rafId = 0;
      const t0 = performance.now();
      const drawReticle = (prog) => {
        if (!wctx) return;
        wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        wctx.clearRect(0, 0, w, h);
        const cx = w * 0.5;
        const cy = h * 0.49;
        const r = Math.min(w, h) * 0.36;
        wctx.strokeStyle = 'rgba(15, 25, 38, 0.16)';
        wctx.lineWidth = 1;
        // Corner surveying brackets
        const m = 12, L = 11 * prog;
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const px = sx > 0 ? m : w - m;
          const py = sy > 0 ? m : h - m;
          wctx.beginPath();
          wctx.moveTo(px + sx * L, py);
          wctx.lineTo(px, py);
          wctx.lineTo(px, py + sy * L);
          wctx.stroke();
        }
        // Optical datum ring & crosshair ticks
        wctx.beginPath();
        wctx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
        wctx.stroke();
        wctx.strokeStyle = 'rgba(214, 173, 88, 0.34)';
        wctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          wctx.moveTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
          wctx.lineTo(cx + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5));
        }
        wctx.stroke();
      };
      if (isReduced()) {
        drawReticle(1);
      } else {
        const tick = (now) => {
          const p = !isHome() || isReduced() ? 1 : Math.min(1, (now - t0) / 360);
          drawReticle(1 - Math.pow(1 - p, 3));
          if (p < 1) rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      }
      sheetWireDispose = finish => {
        cancelAnimationFrame(rafId);
        if (finish) drawReticle(1);
        else wctx?.clearRect(0, 0, wire.width, wire.height);
      };
    }
    if (K && !isReduced()) {
      K.A(sheetWrap, [{opacity:0},{opacity:1}], {duration:150,easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
      K.A(sheetBox, [{transform:'translate3d(0, 10px, 0) scale(0.96)', opacity:0},{transform:'translate3d(0, 0, 0) scale(1)', opacity:1}], {duration:200,easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
    }
  }
  function closeQuickSheet() {
    if (!sheetWrap?.classList.contains('open') || closing) return false;
    sheetWireDispose?.();
    sheetWireDispose = null;
    shell.inert = false;
    sheetWrap.inert = true;
    render();
    sheetFocus?.focus({preventScroll:true});
    if (isReduced()) {
      sheetWrap.classList.remove('open');
    } else {
      K.A(sheetBox,[{scale:'1'},{scale:'.98'}],{duration:135, easing:K.E.out});
      const exit = closing = K.A(sheetWrap,[{opacity:1},{opacity:0}],{duration:135, easing:K.E.out});
      exit.finished.then(() => {
        if (closing !== exit) return;
        closing = null;
        sheetWrap.classList.remove('open');
      }, () => {});
    }
    return true;
  }
  listen(sheetWrap, 'keydown', e => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const next = document.activeElement === $('shOpen3D') ? $('shClose') : $('shOpen3D');
    next.focus({preventScroll:true});
  });
  listen($('shClose'), 'click', closeQuickSheet);
  listen(sheetWrap, 'click', (e) => { if (e.target === sheetWrap) closeQuickSheet(); });
  listen($('shOpen3D'), 'click', () => {
    closeQuickSheet();
    openPage('model');
  });

  // The full rig shares the same file as its thumbnail. Keep every choice
  // keyboard accessible, but only read selected, visible and adjacent packs.
  const pendingPortraits = new WeakMap();
  function loadFace(img) {
    const character = pendingPortraits.get(img);
    if (!character) return;
    portraitWindow.unobserve(img);
    pendingPortraits.delete(img);
    getPortrait(character).then(src => {
      if (src && img.isConnected) img.src = src;
    });
  }
  const portraitWindow = new IntersectionObserver(entries => {
    for (const item of entries) if (item.isIntersecting) loadFace(item.target);
  }, { root: strip, rootMargin: '0px 145px' });
  // Render the full scrollable character strip, including imported packs.
  function gallery(selectedId = active?.id) {
    const chars = snapshot.characters || [];
    const key = JSON.stringify(chars.map(c => [c.id, c.packVersion, c.name]));
    const rebuild = listKey !== key;
    if (!rebuild && lastSelected === selectedId) {
      syncCastEdges();
      return;
    }
    const focused = strip.contains(document.activeElement);
    if (rebuild) {
      listKey = key;
      portraitWindow.disconnect();
      const fragment = document.createDocumentFragment();
      chars.forEach((c, i) => {
        const btn = document.createElement('button');
        const num = document.createElement('i');
        const face = document.createElement('span');
        const img = new Image();
        num.textContent = pad(i + 1);
        btn.type = 'button';
        btn.dataset.id = c.id;
        btn.onclick = () => {
          const curId = pendingId || active?.id;
          if (curId === c.id && active?.id === c.id) openQuickSheet();
          else choose(c.id, i < snapshot.characters.findIndex(n => n.id === curId) ? -1 : 1);
        };
        img.alt = c.name;
        img.decoding = 'async';
        pendingPortraits.set(img,c);
        portraitWindow.observe(img);
        face.className = 'face';
        face.append(img);
        btn.append(num,face);
        fragment.append(btn);
      });
      strip.replaceChildren(fragment);
    }
    for (const [i,btn] of [...strip.children].entries()) {
      const c = chars[i];
      const on = c.id === selectedId;
      if (on) loadFace(btn.querySelector('img'));
      btn.classList.toggle('is-pending', c.id === pendingId && pendingId !== active?.id);
      if (!rebuild && !on && c.id !== lastSelected) continue;
      btn.setAttribute('aria-pressed', String(on));
      btn.tabIndex = on ? 0 : -1;
      btn.title = on ? c.name + ' · 查看档案' : '设为主宠 · ' + c.name;
      btn.setAttribute('aria-label',btn.title);
      if (focused && on) btn.focus({ preventScroll: true });
    }
    lastSelected = selectedId;
    const allRosterBtn = $('btnQuickAllRoster');
    if (allRosterBtn) allRosterBtn.textContent = `全部 ${chars.length} ↗`;
    window.ShoreRetention?.syncUi?.();
    cancelAnimationFrame(castFrame);
    if (isReduced()) centerCast(selectedId);
    else castFrame = requestAnimationFrame(() => centerCast(pendingId || active?.id || selectedId));
  }

  let railVersion = '';
  function updateRailMainPet(c) {
    const nameEl = $('mainPetName');
    const faceEl = $('mainFace');
    const key = c.id + ':' + c.packVersion;
    if (railVersion === key && faceEl?.getAttribute('src') && nameEl?.textContent === c.name) return;
    railVersion = key;
    if (nameEl) nameEl.textContent = c.name;
    if (faceEl) {
      getPortrait(c).then((src) => {
        if (src && railVersion === key && snapshot?.current?.character === c.id && faceEl.src !== src) faceEl.src = src;
      });
    }
  }

  const fallbackCard = $('petFallbackCard');
  const fallbackImg = $('petFallbackImg');
  const retryBtn = $('petRetryBtn');
  if (retryBtn) {
    retryBtn.onclick = (e) => {
      e.stopPropagation();
      displayed = '';
      render();
    };
  }

  function commitCharacterStage(c, idx, firstMount) {
    active = c;
    pendingId = '';
    const numStr = pad(idx + 1);
    const totalStr = pad(snapshot.characters.length);

    pet.setBreathing(snapshot.current.ambientIdle !== false && !isReduced(), c.id);
    $('petIndex').textContent = 'N° ' + numStr;
    const totalEl = $('totalNum');
    if (totalEl) totalEl.textContent = '/ ' + totalStr;
    updateRailMainPet(c);
    gallery(c.id);
    renderBondRows();

    const originText = c.gameName || GAME_EN[c.gameId] || '黑海岸';
    $('petRoman').title = c.nameEn || '';
    $('petOrigin').title = originText;
    $('petOrigin').textContent = originText;
    setLine(c.greet || '');

    const nm = $('partnerName');
    nm.title = c.name;
    const nameSz = nameSizeFor(c.name);
    window.Lettering.render(nm, c.name, {
      tier: 'name',
      size: nameSz,
      animate: !isReduced() && !window.ShoreOpening?.isPlaying(),
    });

    const bigNum = $('bigNum');
    if (bigNum) bigNum.textContent = numStr;
    const petbox = $('petbox');
    if (petbox) petbox.dataset.code = 'PET · ' + (c.nameEn || c.id).toUpperCase();
    const sq = $('standbyQuote');
    if (sq) sq.textContent = c.greet || '';
    const imName = $('imName');
    const imMeta = $('imMeta');
    const imCrumb = $('imCrumbName');
    if (imName) imName.textContent = c.name;
    if (imMeta) imMeta.textContent = `N° ${numStr} · ${(c.nameEn || c.id).toUpperCase()}`;
    if (imCrumb) imCrumb.textContent = c.name;

    coast.identify(c.id, c.nameEn, dir);
    book.identify(c.id, c.name);
    window.dispatchEvent(
      new CustomEvent('v37-character-change', {
        detail: { id: c.id, name: c.name, accentColor: c.accentColor, index: idx, dir, firstMount },
      }),
    );
  }

  function clearLoadState() {
    clearTimeout(loadingTimer);
    loadingKey = '';
    pendingId = '';
    for (const b of strip.querySelectorAll('.is-loading,.is-pending')) {
      b.classList.remove('is-loading', 'is-pending');
    }
  }

  async function render(next) {
    if (signal.aborted) return;
    if (next) snapshot = next;
    const current = snapshot?.current;
    const isVisible = isStageLive();
    if (undoChoice && (!isVisible || current?.character !== undoChoice.id)) clearUndo();
    shell.classList.toggle('obscured', !isVisible);
    // A roster change must also update the sidebar when the home stage is suspended.
    if (!document.hidden && current && snapshot?.characters?.length && (!active || !isVisible)) {
      const curChar = snapshot.characters.find((i) => i.id === current.character);
      if (curChar) updateRailMainPet(curChar);
    }
    if (!isVisible || !current) {
      ++replyRevision;
      pet.setSuspended(true);
      cancelAnimationFrame(castFrame);
      clearTimeout(centerTimer);
      clearTimeout(lineTimer);
      if (stage.classList.contains('saying')) setLine(book.link.value?.greet || active?.greet || '');
      stage.classList.remove('saying');
      if (!isHome()) sheetWireDispose?.(true);
      clearTimeout(standbyTimer);
      clearTimeout(calmTimer);
      standbyTimer = calmTimer = 0;
      releaseGaze();
      splitDrag = false;
      pet.relay?.clear();
      clearLoadState();
      ++turn;
      clearPress();
      return;
    }
    if (!standbyTimer && !shell.classList.contains('v37-standby')) resetStandby();
    if (!calmTimer && shell.classList.contains('immersive')) bumpImmersiveHud();
    const c = snapshot.characters.find((i) => i.id === current.character);
    if (!c) {
      ++turn;
      releaseGaze();
      clearPress();
      pet.setSuspended(true);
      clearLoadState();
      return;
    }
    const idx = snapshot.characters.indexOf(c);
    const key = c.id + ':' + c.packVersion;
    const switched = active?.id !== c.id;
    const changed = switched || active?.packVersion !== c.packVersion;

    if (!changed && displayed === key) {
      // A → B → A can reuse A immediately, but B must no longer commit.
      if (loadingKey || pendingId) {
        ++turn;
        clearLoadState();
        pet.relay?.clear();
        chosen = c.id;
      }
      pet.setSuspended(false);
      pet.setBreathing(current.ambientIdle !== false && !isReduced(), c.id);
      gallery(c.id);
      renderBondRows();
      return;
    }

    if (loadingKey === key) return;
    const revision = ++turn;
    const firstMount = !displayed;
    chosen = c.id;
    ++replyRevision;
    lastAction = null;
    releaseGaze();
    clearPress();
    clearTimeout(lineTimer);
    clearLoadState();
    loadingKey = key;
    stage.classList.remove('saying');

    // Capture the visible pose before pausing the outgoing rig. A late reply
    // cannot resume it or commit its gestures onto the new coast-live pack.
    if (!firstMount && !isReduced()) pet.relay?.before(dir);
    pet.setSuspended(true);
    pendingId = c.id;
    gallery(c.id);
    if (!firstMount) {
      loadingTimer = setTimeout(() => {
        if (revision !== turn) return;
        const pBtn = strip.querySelector(`button[data-id="${CSS.escape(c.id)}"]`);
        pBtn?.classList.add('is-loading');
      }, 120);
    }

    const model = await api.getModel(c.id).catch(() => null);
    if (revision !== turn) return;
    if (!isStageLive()) return clearLoadState();
    clearLoadState();

    // Phase 2 (Model Ready / Fallback): Commit Name, Metadata, Archive & Stage Rig in ONE atomic frame!
    commitCharacterStage(c, idx, firstMount);

    if (!model) {
      pet.relay?.clear();
      displayed = '';
      pet.style.opacity = '0';
      if (fallbackCard) {
        fallbackCard.hidden = false;
        if (fallbackImg) {
          fallbackImg.alt = c.name;
          getPortrait(c).then((src) => {
            if (src && active?.id === c.id) fallbackImg.src = src;
          });
        }
      }
      showToast('角色预览未就绪，已显示静态头像', true);
      return;
    }

    if (fallbackCard) fallbackCard.hidden = true;
    pet.style.opacity = '1';
    window.BotAvatar.define('coast-live', model);
    if (!displayed) pet.setAttribute('rig', 'coast-live');
    if (switched) pet.resetLook();
    displayed = key;
    pet.setSuspended(false);
  }

  function clearPress(e) {
    if (e && press?.id !== e.pointerId) return;
    pet.relay?.release();
    const previous = press;
    clearTimeout(holdTimer);
    press = null;
    stage.classList.remove('holding');
    if (previous && petHit.hasPointerCapture(previous.id)) petHit.releasePointerCapture(previous.id);
  }

  // Direct contact already moves the rig. Do not rotate or squash its
  // parent a second time via the toolbar's full-stage animation.
  const petHit = $('petbox');
  const stroke = () => act('cuddle');
  listen(petHit, 'pointermove', e => {
    if (!press || e.pointerId !== press.id || press.long) return;
    const dx = e.clientX - press.last;
    if (Math.abs(dx) >= press.stride) {
      const sign = Math.sign(dx);
      if (press.dir && sign !== press.dir) press.turns++;
      press.dir = sign;
      press.last = e.clientX;
      if (press.turns) pet.relay?.release();
      if (press.turns >= 2 && Math.abs(e.clientY - press.y) < press.stride * 3) {
        press.long = true;
        clearTimeout(holdTimer);
        stage.classList.remove('holding');
        stroke();
        return;
      }
    }
    if (Math.hypot(press.x - e.clientX, press.y - e.clientY) > 10) {
      clearTimeout(holdTimer);
      press.moved = true;
      const travel=e.clientX-press.x, chars=snapshot.characters;
      if (!press.turns && chars.length>1) {
        const i=chars.findIndex(c=>c.id===(pendingId||chosen||active?.id));
        const j=(i+(travel<0?1:-1)+chars.length)%chars.length;
        pet.relay?.pull(travel,e.clientY-press.y,Math.max(64,petHit.clientWidth*.22),chars[j],strip.children[j]?.querySelector('img')?.src);
      }
      stage.classList.remove('holding');
    }
  });
  listen(petHit, 'pointerdown', e => {
    if (!isStageLive() || pendingId || e.button !== 0 || !e.isPrimary || press || e.target.closest?.('button')) return;
    e.stopPropagation();
    petHit.setPointerCapture(e.pointerId);
    const box = petHit.getBoundingClientRect();
    press = { id: e.pointerId, x: e.clientX, last: e.clientX, y: e.clientY, turns: 0, dir: 0,
      stride: Math.min(18, Math.max(10, box.width * .04)), side: e.clientX < box.left + box.width / 2 ? -1 : 1 };
    if (!isReduced()) stage.classList.add('holding');
    holdTimer = setTimeout(() => {
      if (press && isStageLive()) {
        stage.classList.remove('holding');
        press.long = true;
        stroke();
      }
    }, 450);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) listen(petHit, type, clearPress);
  for (const type of ['blur', 'focus', 'pagehide', 'pageshow']) listen(window, type, () => {
    if (type === 'blur') blurred = true;
    if (type === 'focus') blurred = false;
    if (type === 'pagehide') pageHidden = true;
    if (type === 'pageshow') pageHidden = blurred = false;
    render();
  });
  listen(petHit, 'pointerup', e => {
    const p = press;
    if (!p || e.pointerId !== p.id) return;
    clearPress();
    if (p.long) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (p.moved || Math.hypot(dx, dy) > 10) {
      if (!p.turns && Math.abs(dx) > Math.max(64, petHit.clientWidth * 0.22) && Math.abs(dx) > Math.abs(dy) * 1.5) {
        step(dx < 0 ? 1 : -1);
      }
      return;
    }
    act('cheek', touchLines.cheek, p.side);
  });
  listen(stage, 'keydown', e => {
    if (e.target !== stage) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) stroke();
    }
  });

  // A high-rate mouse can produce many events between draws. Read the box
  // only for the last sample, and invalidate that sample on blur or a page change.
  let gazeFrame = 0, gazeX, gazeY;
  function releaseGaze() {
    cancelAnimationFrame(gazeFrame);
    gazeFrame = 0;
    if (pet.following) pet.rest();
  }
  function follow() {
    gazeFrame = 0;
    if (isStageLive() && !isReduced() && !pendingId && !pet.inactive) pet.lookAt(gazeX, gazeY);
  }
  listen(homeTab, 'pointermove', (e) => {
    if (!isStageLive() || isReduced() || pendingId || pet.inactive || !e.isPrimary) return;
    gazeX = e.clientX;
    gazeY = e.clientY;
    if (!gazeFrame) gazeFrame = requestAnimationFrame(follow);
  }, { passive: true });
  listen(homeTab, 'pointerleave', releaseGaze);
  listen(homeTab, 'pointercancel', releaseGaze);

  // Home Diagonal Split-Line Easter Egg (gated behind Alt+Drag so it never conflicts with particle sweep or pet gestures)
  const splitLens = $('v37-split-lens');
  const splitSvg = $('v37-split-line');
  let splitDrag = false;
  let splitActive = false;
  function updateSplit(clientX, clientY) {
    const r = homeTab.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    const slope = 0.53;
    const yLeft = y + x * slope;
    const yRight = y - (r.width - x) * slope;
    splitLens.style.clipPath = `polygon(0 ${yLeft.toFixed(1)}px, 100% ${yRight.toFixed(1)}px, 100% 100%, 0 100%)`;
    if (splitSvg) {
      splitSvg.textContent = '';
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      ln.setAttribute('x1', '0');
      ln.setAttribute('y1', yLeft.toFixed(1));
      ln.setAttribute('x2', String(r.width));
      ln.setAttribute('y2', yRight.toFixed(1));
      ln.setAttribute('stroke', 'var(--acc)');
      ln.setAttribute('stroke-width', '1.5');
      ln.setAttribute('stroke-dasharray', '6 4');
      splitSvg.append(ln);
    }
    splitActive = true;
  }
  function clearSplit() {
    if (!splitActive) return;
    splitActive = false;
    splitLens.style.clipPath = 'polygon(0 0,0 0,0 0)';
    if (splitSvg) splitSvg.textContent = '';
  }
  listen(homeTab, 'pointerdown', (e) => {
    if (!e.altKey || e.button !== 0 || isReduced()) return;
    if (e.target.closest('button, #petbox, #bank, #immerseDock, .hero-l')) return;
    splitDrag = true;
    updateSplit(e.clientX, e.clientY);
  });
  listen(window, 'pointermove', (e) => { if (splitDrag) updateSplit(e.clientX, e.clientY); }, { passive: true });
  listen(window, 'pointerup', () => { splitDrag = false; }, { passive: true });
  listen(homeTab, 'dblclick', (e) => {
    if (splitActive && !e.target.closest('button, #petbox')) clearSplit();
  });

  // Idle 60s Standby Mode on Home (7.2)
  let standbyDue = 0;
  function scheduleStandby() {
    const ms = standbyDue - performance.now();
    if (ms > 1) { standbyTimer = setTimeout(scheduleStandby, ms); return; }
    standbyTimer = 0;
    if (isStageLive() && !shell.classList.contains('immersive') && !sheetWrap?.classList.contains('open')) {
      releaseGaze();
      shell.classList.add('v37-standby');
    }
  }
  function resetStandby() {
    if (!isStageLive() || shell.classList.contains('immersive')) return;
    if (shell.classList.contains('v37-standby')) shell.classList.remove('v37-standby');
    standbyDue = performance.now() + 60000;
    if (!standbyTimer) standbyTimer = setTimeout(scheduleStandby, 60000);
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel']) {
    listen(window, ev, resetStandby, { passive: true });
  }
  resetStandby();

  // Immersive Mode + Floating Atmospheric Dock & Auto-Calm HUD
  const immerse = $('immerse');
  const imDock = $('immerseDock');
  const imPrev = $('imPrev');
  const imNext = $('imNext');
  const imActs = $('imActs');
  const imMusic = $('imMusic');
  const imTrack = $('imTrack');
  const imExit = $('imExit');
  let calmTimer = 0, calmDue = 0;

  if (imPrev) {
    imPrev.innerHTML = icon('left');
    imPrev.onclick = () => step(-1);
  }
  if (imNext) {
    imNext.innerHTML = icon('right');
    imNext.onclick = () => step(1);
  }
  if (imActs) {
    imActs.textContent = '';
    for (const [kind, label, code] of [
      ['cuddle', '摸摸头', 'ACT-01'],
      ['cheek', '戳脸', 'ACT-02'],
      ['snack', '投喂', 'ACT-03'],
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'im-btn';
      btn.dataset.r = '';
      btn.dataset.code = code;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = icon(kind);
      btn.onclick = () => act(kind);
      imActs.append(btn);
    }
  }
  function syncImMusic() {
    if (!imMusic) return;
    const radio = $('radio');
    const playing = !!radio?.classList.contains('playing');
    imMusic.classList.toggle('playing', playing);
    imMusic.setAttribute('aria-pressed', String(playing));
    const titleEl = radio?.querySelector('.recordLabel b');
    if (imTrack && titleEl?.textContent) imTrack.textContent = titleEl.textContent;
  }
  if (imMusic) {
    imMusic.onclick = () => {
      $('radio')?.querySelector('.playToggle')?.click();
      clearTimeout(radioTimer);
      radioTimer = setTimeout(syncImMusic, 40);
    };
    const radioEl = $('radio');
    if (radioEl && typeof MutationObserver !== 'undefined') {
      radioObserver = new MutationObserver(syncImMusic);
      radioObserver.observe(radioEl, { attributes: true, subtree: true, childList: true, characterData: true });
    }
    syncImMusic();
  }
  if (imExit) imExit.onclick = () => quiet(false);

  function settleHud() {
    calmTimer = 0;
    if (!isStageLive() || !shell.classList.contains('immersive')) return;
    const wait = calmDue - performance.now();
    if (wait > 1) { calmTimer = setTimeout(settleHud, wait); return; }
    if (!places.hidden || imDock?.matches(':hover') || document.querySelector('.top')?.matches(':hover')) return;
    shell.classList.add('immersive-calm');
  }
  function bumpImmersiveHud() {
    if (!shell.classList.contains('immersive') || !isStageLive()) return;
    shell.classList.remove('immersive-calm');
    calmDue = performance.now() + 3600;
    if (!calmTimer) calmTimer = setTimeout(settleHud, 3600);
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown']) {
    listen(window, ev, bumpImmersiveHud, { passive: true });
  }

  function quiet(on) {
    if (on) clearUndo();
    releaseGaze();
    clearTimeout(standbyTimer);
    standbyTimer = 0;
    shell.classList.toggle('immersive', on);
    if (!on) {
      clearTimeout(calmTimer);
      calmTimer = 0;
      shell.classList.remove('immersive-calm');
      resetStandby();
    }
    if (shell.classList.contains('v37-standby')) shell.classList.remove('v37-standby');
    for (const selector of ['.rail', '.hero-l', '#bank']) {
      const node = document.querySelector(selector);
      if (node) node.inert = on;
    }
    if (imDock) imDock.inert = !on;
    immerse.setAttribute('aria-pressed', String(on));
    immerse.title = on ? '退出沉浸模式 (Esc)' : '沉浸模式';
    immerse.setAttribute('aria-label', immerse.title);
    expand(false);
    syncImMusic();
    window.dispatchEvent(new CustomEvent('v37-immersive', { detail: { on } }));
    clearTimeout(centerTimer);
    centerTimer = setTimeout(centerCast, 680);
    if (on) {
      bumpImmersiveHud();
      stage.focus({ preventScroll: true });
    }
  }
  if (imDock) imDock.inert = true;
  immerse.onclick = () => quiet(!shell.classList.contains('immersive'));
  $('showFile').onclick = () => openQuickSheet();
  $('focusPet').onclick = () => {
    if (window.ShoreRetention?.openDrawer) window.ShoreRetention.openDrawer('focus');
    else book.open(1);
  };
  listen(document.querySelector('.coastBrand'), 'click', () => openPage('home'));

  function syncMotion() {
    if (!active) return;
    pet.setBreathing(snapshot.current.ambientIdle !== false && !isReduced(), active.id);
    if (isReduced()) {
      cancelAnimationFrame(castFrame);
      sheetWireDispose?.(true);
      releaseGaze();
      pet.relay?.clear();
      stage.classList.remove('holding');
      splitDrag = false;
      clearSplit();
      window.Lettering.render($('partnerName'), active.name, { tier: 'name', size: nameSizeFor(active.name), animate: false });
    }
    syncCastEdges();
  }
  listen(window, 'v37-prefs', syncMotion);
  listen(reduceMedia, 'change', syncMotion);
  listen(window, 'resize', () => {
    if (active && isHome()) {
      window.Lettering.render($('partnerName'), active.name, { tier: 'name', size: nameSizeFor(active.name), animate: false });
    }
    syncCastEdges();
  });

  // Scene switcher (preserved cleanly in topbar)
  const places = $('scenery');
  const spot = $('spot');
  const vista = $('vista');
  function expand(on) {
    if(places.hidden===!on && spot.getAttribute('aria-expanded')===String(on))return;
    places.hidden = !on;
    spot.setAttribute('aria-expanded', String(on));
    if (on && !isReduced()) {
      places.getAnimations().forEach(a => a.cancel());
      K.A(places,[{opacity:0,scale:'.96',translate:'0 -5px'},{opacity:1,scale:'1',translate:'none'}],{duration:175,easing:K.E.out});
    }
  }
  let boundaryTimer, liveScene, liveFile;
  function syncCoastTime() {
    clearTimeout(boundaryTimer);
    if (liveScene !== 8 || document.hidden) return;
    const now = new Date(), next = new Date(now);
    next.setHours(now.getHours() < 6 ? 6 : now.getHours() < 18 ? 18 : 30, 0, 0, 0);
    boundaryTimer = setTimeout(syncCoastTime, next - now + 100);
    if (liveFile !== sceneFile(8)) {
      liveFile = sceneFile(8);
      vista.style.backgroundImage = sceneURL(8);
      window.SeaParticles.scene(liveFile);
      places.querySelectorAll(':scope > button')[8]?.style.setProperty('--photo', sceneURL(8));
    }
  }
  listen(document, 'visibilitychange',syncCoastTime);
  function scene(i, animate = true) {
    if (!scenes[i]) i = 4;
    liveScene=i;
    liveFile=sceneFile(i);
    shell.classList.toggle('lighthouse-view', i === 8);
    syncCoastTime();
    shell.dataset.land = i === 7 ? 'mobius' : 'points';
    window.SeaParticles.scene(i === 7 ? '' : sceneFile(i));
    window.ShorePlanet?.syncRunning?.();
    const old = window.Shore.captureScene(vista);
    vista.style.backgroundImage = sceneURL(i);
    spot.innerHTML = icon('scene') + '<span>' + scenes[i][1] + '</span>' + icon('down');
    [...places.querySelectorAll(':scope > button')].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    expand(false);
    localStorage.setItem('shore-scene', String(i));
    if (animate && old && !isReduced()) window.Shore.flipScene(vista, old);
  }
  scenes.forEach(([, label], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.setProperty('--photo', sceneURL(i));
    b.onclick = () => {
      scene(i);
      spot.focus({ preventScroll: true });
    };
    places.append(b);
  });
  spot.onclick = (e) => {
    expand(places.hidden);
    if (!places.hidden && !e.detail) places.querySelector('[aria-pressed=true]')?.focus();
  };
  listen(places, 'keydown',e => {
    if(e.target.closest('.to-scene'))return;
    const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[e.key];
    if (!delta) return;
    e.preventDefault();
    const tiles=[...places.querySelectorAll(':scope > button')];
    const i=tiles.indexOf(document.activeElement);
    if(i>=0)tiles[(i+delta+tiles.length)%tiles.length].focus();
  });
  listen($('landscape'), 'focusout',e => {
    if (!e.currentTarget.contains(e.relatedTarget)) expand(false);
  });
  window.TideObjects.install({
    scenes,sceneFile,sceneURL,isHome,choose,getPortrait,snapshot:()=>snapshot,toast:showToast,
    commit(i){scene(i);spot.focus({preventScroll:true})},
    close(focus=true){expand(false);if(focus)spot.focus({preventScroll:true})}
  });
  const castLabel = $('toCast')?.querySelector('span');
  listen(window, 'haven-scene', () => { openPage('home'); scene(8); });
  if (castLabel) castLabel.textContent = '角色唱片';
  const initialScene = localStorage.getItem('shore-scene');
  const firstCoast = !localStorage.getItem('shore-coast-v39');
  scene(firstCoast && !Number(initialScene) ? 4 : Number(initialScene), false);
  localStorage.setItem('shore-coast-v39','1');
  listen(document, 'pointerdown', (e) => {
    if (!e.target.closest('#landscape')) expand(false);
  });

  listen(window, 'keydown', (e) => {
    if (document.querySelector('#v37-cmd-wrap.open')) return;
    if (e.key === 'Escape' && closeQuickSheet()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (sheetWrap.classList.contains('open') && !closing) return;
    if (e.key === 'Escape' && !places.hidden) {
      e.preventDefault();
      e.stopImmediatePropagation();
      expand(false);
      spot.focus();
      return;
    }
    if (!isHome() || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && shell.classList.contains('immersive')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      quiet(false);
      immerse.focus();
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || !places.hidden) return;
    if (e.target?.matches?.('input,textarea,select')) return;
    if (strip.contains(e.target) && (e.key === 'Home' || e.key === 'End')) {
      e.preventDefault();
      const dir = e.key === 'Home' ? -1 : 1;
      choose(snapshot.characters.at(dir === -1 ? 0 : -1).id,dir);
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  listen(window, 'pet-page', () => {
    clearSplit();
    // The journal takes its portrait synchronously just after this event.
    // Retire the GL layers after capture, still before the next animation frame.
    if (document.documentElement.classList.contains('journal-open')) queueMicrotask(render);
    else render();
  });
  const stripObserver = new ResizeObserver(() => { syncCastEdges(); centerCast(); });
  stripObserver.observe(strip);
  const preferences = new MutationObserver(records => {
    if (records.some(item => item.attributeName === 'data-motion')) syncMotion();
    if (records.some(item => item.attributeName !== 'data-motion')) render();
  });
  preferences.observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-motion', 'data-window-hidden', 'data-game-paused'],
  });
  const offPause = api.onRenderPause(paused => {
    if (signal.aborted) return;
    document.documentElement.toggleAttribute('data-game-paused', paused);
    render();
  });
  const offVisibility = api.onVisibility(visible => {
    if (signal.aborted) return;
    document.documentElement.toggleAttribute('data-window-hidden', !visible);
    render();
    window.ShorePlanet?.syncRunning();
  });
  listen(document, 'visibilitychange', () => render());
  pet.addEventListener('avatar-disconnect', () => {
    lifetime.abort();
    ++turn;
    ++switchToken;
    ++replyRevision;
    releaseGaze();
    clearPress();
    cancelAnimationFrame(castFrame);
    sheetWireDispose?.();
    closing?.cancel();
    for (const timer of [standbyTimer, calmTimer, lineTimer, loadingTimer, undoTimer, boundaryTimer, centerTimer, radioTimer])
      clearTimeout(timer);
    for (const observer of [stripObserver, portraitWindow, radioObserver, preferences]) observer?.disconnect();
    for (const unsubscribe of [offPause, offVisibility]) if (typeof unsubscribe === 'function') unsubscribe();
  }, { once: true });

  return { render, player: coast.player, book, step, choose, openQuickSheet, closeQuickSheet, quiet };
};
