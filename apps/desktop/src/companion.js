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
  const reduceMedia = matchMedia('(prefers-reduced-motion:reduce)');
  const isReduced = () => (K ? K.isReduced() : reduceMedia.matches);
  const pad = (n, l = 2) => String(n).padStart(l, '0');

  const gesture = createPetGestures(pet);
  const { icon } = window.Shore;
  const scenes = [
    ['shores.png', '黑海岸 · 余晖'],
    ['beacon.png', '黑海岸 · 星轨'],
    ['mist.webp', '氤柔水境'],
    ['rinascita.jpg', '黎那汐塔'],
  ];
  const sceneURL = (idx) => 'url("../vendor/scenes/' + scenes[idx][0] + '")';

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
  const { islandFor } = window.OmniAtlas;

  let snapshot, active, displayed, chosen, listKey, lineTimer, turn = 0, dir = 1;
  let press, clickTimer, holdTimer, lineCounter = 1;
  let standbyTimer = 0;
  let sheetWireDispose = null, sheetFocus, closing, lastSelected;

  const atlasUp = () => document.documentElement.classList.contains('atlas-visible');
  const isHome = () =>
    !document.documentElement.classList.contains('journal-open') &&
    homeTab.classList.contains('active') &&
    !atlasUp() &&
    !document.documentElement.hasAttribute('data-window-hidden') && !document.hidden;

  const status = $('shoreLine');
  pet.maxFps = 30;
  pet.unbindTracking();

  window.OmniMotion?.wheelScroll?.(strip, true);

  function centerCast() {
    if (!active) return;
    const btn = strip.querySelector('button[aria-pressed="true"]');
    if (!btn) return;
    strip.scrollTo({
      left: btn.offsetLeft + (btn.offsetWidth - strip.clientWidth) / 2,
      behavior: isReduced() ? 'instant' : 'smooth',
    });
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
    if (lvEl) lvEl.textContent = 'LV.' + pad(lv);
    const timeEl = $('onlineTime');
    if (timeEl) timeEl.textContent = mins > 0 ? pad(mins, 4) + ' M' : pad(days, 4) + ' D';
  }

  function setLine(text) {
    status.textContent = text;
    status.title = text;
    status.getAnimations().filter(a => a.id === 'reply').forEach(a => a.cancel());
    if (!isReduced()) K.A(status,[{opacity:.45,translate:'0 3px'},{opacity:1,translate:'none'}],
      {duration:160,easing:K.E.out,id:'reply'});
  }
  function say(text) {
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
    }, 2800);
  }

  function act(kind, fallbackLine) {
    if (!active) return;
    if (kind === 'cheek') gesture.cheek(1);
    else if (kind === 'cuddle') gesture.cuddle();
    else if (kind === 'snack') gesture.snack();
    else gesture.play(kind);
    Promise.resolve(book.touch(kind)).then((res) => {
      if (!res?.reply && fallbackLine) say(fallbackLine);
    }).catch(() => {
      if (fallbackLine) say(fallbackLine);
    });
    api.action('companion', { clip: kind }).catch(() => showToast('桌宠暂时无法回应', true));
  }

  function choose(id, direction = 1) {
    dir = direction;
    chosen = id;
    update({ character: id }).then((ok) => {
      if (!ok && chosen === id) chosen = active.id;
    });
  }

  function step(delta) {
    const chars = snapshot?.characters || [];
    if (!chars.length) return;
    const current = chars.findIndex((c) => c.id === (chosen || active.id));
    choose(chars[(current + delta + chars.length) % chars.length].id, delta);
  }

  $('homeTrial').onclick = () => openPage('trial');
  const coast = window.Shore.install({ announce: (msg) => showToast(msg, true), react: act, step });
  const book = window.installShoreBook({
    stage,
    pet,
    say,
    go: openPage,
    error: (msg) => showToast(msg, true),
    scene: () => [1, 0, 2, 3][Number(localStorage.getItem('shore-scene')) || 0],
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

  // Move #shore-key into the unified 64px topbar cleanly (no clipping!)
  const shoreKey = $('shore-key');
  const topTools = $('topTools');
  if (shoreKey && topTools) {
    shoreKey.dataset.r = '';
    shoreKey.dataset.code = 'JOURNAL';
    topTools.insertBefore(shoreKey, $('landscape'));
  }

  // Register magnetic primary CTA

  // Keep the active character and keyboard focus stable while inspecting its archive.
  const sheetWrap = $('v37-sheet-wrap');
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
    window.Lettering.render($('shName'), active.name, { tier: 'name', size: 38, animate: !isReduced() });
    $('shGreet').textContent = active.greet || '';
    $('shOrigin').textContent = active.gameName || '黑海岸';
    const island = islandFor(active.id);
    $('shIsland').textContent = island.name + ' · ' + island.latin;
    $('shCode').textContent = 'BS-R' + numStr;
    getPortrait(active).then((src) => {
      if (src && active?.id === owner && sheetWrap.classList.contains('open') && !document.hidden) $('shImg').src = src;
    });

    sheetWrap.classList.add('open');
    sheetWrap.inert = false;
    shell.inert = true;
    $('shClose').focus({preventScroll:true});
    if (K && !K.isReduced()) {
      K.A(sheetWrap, [{opacity:0},{opacity:1}], {duration:160,easing:K.E.out});
      K.A(sheetBox, [{translate:'0 14px',scale:'.97'},{translate:'none',scale:'1'}], {duration:245,easing:K.E.expo});
      K.A(sheetBox.querySelector('.v37-sheet-paper'),
        [{translate:'-12px 0',rotate:'-2deg'},{translate:'none',rotate:'0deg'}],
        {duration:265, delay:35, easing:K.E.out});

      // Wireframe border draw around paper portrait card (reusing 7.1 engine)
      const cv = $('shWire');
      if (cv) {
        sheetWireDispose?.();
        const W = cv.clientWidth || 236;
        const H = cv.clientHeight || 360;
        const dpr = Math.min(1.5, devicePixelRatio || 1);
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const eng = K.createWireframeEngine(W, H);
        eng.addBox(3, 3, W - 6, H - 6, 1.2, 0.9, 0.15, 0.45);
        eng.addWire(3, 32, W - 3, 32, 0.7, 0.55, 0.35, 0.3);
        const cs = getComputedStyle(document.documentElement);
        const acc = cs.getPropertyValue('--acc').trim() || '#35e3c1';
        const t0 = performance.now();
        let alive = true;
        sheetWireDispose = () => { alive = false; eng.dispose(); cv.width = 1; cv.height = 1; };
        const tick = (now) => {
          if (!alive || !sheetWrap.classList.contains('open')) return;
          const t = (now - t0) / 1000;
          eng.render(t, ctx, { stroke: acc, tip: acc, bloom: Math.max(0, 0.5 - t * 0.35), lineAlpha: Math.max(0, 1 - Math.max(0, t - 1.1) * 1.4) });
          if (t < 1.85) requestAnimationFrame(tick);
          else { eng.dispose(); cv.width = 1; cv.height = 1; }
        };
        requestAnimationFrame(tick);
      }
    }
  }
  function closeQuickSheet() {
    if (!sheetWrap?.classList.contains('open') || closing) return false;
    sheetWireDispose?.();
    sheetWireDispose = null;
    shell.inert = false;
    sheetWrap.inert = true;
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
  sheetWrap.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const next = document.activeElement === $('shOpen3D') ? $('shClose') : $('shOpen3D');
    next.focus({preventScroll:true});
  });
  $('shClose')?.addEventListener('click', closeQuickSheet);
  sheetWrap?.addEventListener('click', (e) => { if (e.target === sheetWrap) closeQuickSheet(); });
  $('shOpen3D')?.addEventListener('click', () => {
    closeQuickSheet();
    openPage('model');
  });

  // Render the full scrollable character strip, including imported packs.
  function gallery() {
    const chars = snapshot.characters || [];
    const key = JSON.stringify(chars.map(c => [c.id, c.packVersion, c.name]));
    const rebuild = listKey !== key;
    if (!rebuild && lastSelected === active.id) return;
    const focused = strip.contains(document.activeElement);
    if (rebuild) {
      listKey = key;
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
          if (active.id === c.id) openQuickSheet();
          else choose(c.id, i < snapshot.characters.findIndex(n => n.id === active.id) ? -1 : 1);
        };
        img.alt = c.name;
        getPortrait(c).then(src => {
          if (src && img.isConnected && !document.hidden) img.src = src;
        });
        face.className = 'face';
        face.append(img);
        btn.append(num,face);
        fragment.append(btn);
      });
      strip.replaceChildren(fragment);
    }
    for (const [i,btn] of [...strip.children].entries()) {
      const c = chars[i];
      const on = c.id === active.id;
      if (!rebuild && !on && c.id !== lastSelected) continue;
      btn.setAttribute('aria-pressed', String(on));
      btn.tabIndex = on ? 0 : -1;
      btn.title = on ? c.name + ' · 查看档案' : '设为主宠 · ' + c.name;
      btn.setAttribute('aria-label',btn.title);
      if (focused && on) btn.focus({ preventScroll: true });
    }
    lastSelected = active.id;
    requestAnimationFrame(centerCast);
  }

  function updateRailMainPet(c) {
    const nameEl = $('mainPetName');
    const faceEl = $('mainFace');
    if (nameEl) nameEl.textContent = c.name;
    if (faceEl) {
      getPortrait(c).then((src) => {
        if (src && !document.hidden && snapshot.current.character === c.id && faceEl.src !== src) faceEl.src = src;
      });
    }
  }

  async function render(next) {
    if (next) snapshot = next;
    const current = snapshot?.current;
    const isVisible = isHome();
    shell.classList.toggle('obscured', !isVisible);
    pet.setSuspended(!isVisible);
    if (!document.hidden && current && snapshot?.characters?.length) {
      const curChar = snapshot.characters.find((i) => i.id === current.character);
      if (curChar) updateRailMainPet(curChar);
    }
    if (!isVisible || !current) {
      if (document.hidden && strip.querySelector('img:not([src])')) listKey = null;
      ++turn;
      clearPress();
      return;
    }
    const c = snapshot.characters.find((i) => i.id === current.character);
    if (!c) return;
    const changed = active?.id !== c.id || active?.packVersion !== c.packVersion;
    active = c;
    const idx = snapshot.characters.indexOf(c);
    const numStr = pad(idx + 1);
    const totalStr = pad(snapshot.characters.length);

    pet.setBreathing(current.ambientIdle !== false && !isReduced(), c.id);
    $('petIndex').textContent = 'N° ' + numStr;
    const totalEl = $('totalNum');
    if (totalEl) totalEl.textContent = '/ ' + totalStr;
    gallery();
    renderBondRows();

    const key = c.id + ':' + c.packVersion;
    const revision = ++turn;
    if (!changed && displayed === key) return;

    const firstMount = !displayed;
    clearPress();
    clearTimeout(lineTimer);
    stage.classList.remove('saying');

    const gameStr = `${GAME_EN[c.gameId] || (c.gameId || 'RESONATOR').toUpperCase()} / ${c.gameName || '黑海岸'}`;
    $('petRoman').classList.toggle('compact', (c.nameEn || '').length > 13);
    $('petRoman').title = c.nameEn || '';
    $('petOrigin').classList.toggle('compact', gameStr.length > 24);
    $('petOrigin').title = gameStr;
    $('petOrigin').textContent = gameStr;
    setLine(c.greet || '');
    const nm = $('partnerName');
    nm.title = c.name;
    window.Lettering.render(nm, c.name, { tier: 'name', size: 74, animate: !isReduced() && !window.ShoreOpening?.isPlaying() });
    if (K && !firstMount) {
      K.roll($('bigNum'), numStr, dir, 54);
      const g = $('ghostNum');
      if (g) {
        g.textContent = numStr;
        g.getAnimations().forEach(a => a.cancel());
        if (!isReduced()) K.A(g,[{opacity:0,translate:(dir*8)+'px 0'},{opacity:.55,translate:'none'}],
          {duration:240,easing:K.E.out});
      }
    } else {
      $('bigNum').textContent = numStr;
      const g = $('ghostNum');
      if (g) g.textContent = numStr;
    }

    const rowOrigin = $('rowOrigin');
    const rowCode = $('rowCode');
    if (rowOrigin) rowOrigin.textContent = islandFor(c.id).name;
    if (rowCode) rowCode.textContent = 'BS-R' + numStr;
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
    window.dispatchEvent(new CustomEvent('v37-character-change', {
      detail: { id: c.id, name: c.name, accentColor: c.accentColor, index: idx, dir, firstMount },
    }));

    chosen = c.id;
    const model = await api.getModel(c.id).catch(() => null);
    if (revision !== turn) return;
    if (!model) {
      showToast('角色预览加载失败', true);
      return;
    }
    window.BotAvatar.define('coast-live', model);
    if (!displayed) pet.setAttribute('rig', 'coast-live');
    displayed = key;
    if (!isReduced()) gesture.nudge(0.04);
  }

  function clearPress() {
    clearTimeout(holdTimer);
    clearTimeout(clickTimer);
    clickTimer = 0;
    press = null;
    stage.classList.remove('holding');
  }

  // Pet interaction gestures (priority over planet canvas behind it!)
  const petHit = $('petbox');
  petHit.onpointermove = (e) => {
    if (!isReduced()) pet.lookAt?.(e.clientX, e.clientY);
    if (press && e.pointerId === press.id && !press.long) {
      const dx = e.clientX - press.last;
      if (Math.abs(dx) >= 9) {
        const sign = Math.sign(dx);
        if (press.dir && sign !== press.dir) press.turns++;
        press.dir = sign;
        press.last = e.clientX;
        if (press.turns >= 2) {
          press.long = true;
          clearTimeout(holdTimer);
          coast.act('cuddle');
        }
      }
    }
    if (press && Math.hypot(press.x - e.clientX, press.y - e.clientY) > 10) {
      clearTimeout(holdTimer);
      press.moved = true;
      stage.classList.remove('holding');
    }
  };
  petHit.onpointerleave = () => pet.rest?.();
  petHit.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    petHit.setPointerCapture(e.pointerId);
    press = { id: e.pointerId, x: e.clientX, last: e.clientX, y: e.clientY, turns: 0, dir: 0 };
    stage.classList.add('holding');
    holdTimer = setTimeout(() => {
      if (press) {
        stage.classList.remove('holding');
        press.long = true;
        coast.act('cuddle');
      }
    }, 450);
  };
  petHit.onpointercancel = clearPress;
  petHit.onpointerup = (e) => {
    const p = press;
    clearTimeout(holdTimer);
    press = null;
    stage.classList.remove('holding');
    if (!p || p.long) return;
    if (p.moved) {
      const dx = e.clientX - p.x;
      if (Math.abs(dx) > Math.max(64, petHit.clientWidth * 0.22) && Math.abs(dx) > Math.abs(e.clientY - p.y) * 1.5) {
        step(dx < 0 ? 1 : -1);
      }
      return;
    }
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = 0;
      coast.act('starry');
    } else {
      clickTimer = setTimeout(() => {
        clickTimer = 0;
        coast.act('cheek');
      }, 232);
    }
  };
  stage.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      coast.act('cuddle');
    }
  };

  // Stage pointer parallax + live X/Y coordinate readout (P2 #19)
  homeTab.addEventListener('pointermove', (e) => {
    if (!isHome()) return;
    const r = homeTab.getBoundingClientRect();
    const lx = Math.max(0, e.clientX - r.left);
    const ly = Math.max(0, e.clientY - r.top);
    const cx = $('cx');
    const cy = $('cy');
    if (cx) cx.textContent = pad(Math.round(lx), 4);
    if (cy) cy.textContent = pad(Math.round(ly), 4);
    if (!isReduced()) {
      homeTab.style.setProperty('--mx', ((lx - r.width * 0.6) / Math.max(1, r.width * 0.5)).toFixed(3));
      homeTab.style.setProperty('--my', ((ly - r.height * 0.5) / Math.max(1, r.height * 0.5)).toFixed(3));
      pet.lookAt?.(e.clientX, e.clientY);
    }
  }, { passive: true });

  // Home Diagonal Split-Line Easter Egg (P1 #13: drag on home background outside pet/controls)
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
  homeTab.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || isReduced()) return;
    if (e.target.closest('button, #petbox, #bank, #immerseDock, #planetCanvas, .hero-l')) return;
    splitDrag = true;
    updateSplit(e.clientX, e.clientY);
  });
  window.addEventListener('pointermove', (e) => { if (splitDrag) updateSplit(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('pointerup', () => { splitDrag = false; }, { passive: true });
  homeTab.addEventListener('dblclick', (e) => {
    if (splitActive && !e.target.closest('button, #petbox')) clearSplit();
  });

  // Idle 60s Standby Mode on Home (7.2)
  function resetStandby() {
    if (shell.classList.contains('v37-standby')) shell.classList.remove('v37-standby');
    clearTimeout(standbyTimer);
    standbyTimer = setTimeout(() => {
      if (isHome() && !shell.classList.contains('immersive') && !sheetWrap?.classList.contains('open')) {
        shell.classList.add('v37-standby');
      }
    }, 60000);
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(ev, resetStandby, { passive: true });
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
  let calmTimer = 0;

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
      ['starry', '星星眼', 'ACT-04'],
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'im-btn';
      btn.dataset.r = '';
      btn.dataset.code = code;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = icon(kind);
      btn.onclick = () => coast.act(kind);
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
      setTimeout(syncImMusic, 40);
    };
    const radioEl = $('radio');
    if (radioEl && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncImMusic).observe(radioEl, { attributes: true, subtree: true, childList: true, characterData: true });
    }
    syncImMusic();
  }
  if (imExit) imExit.onclick = () => quiet(false);

  function bumpImmersiveHud() {
    clearTimeout(calmTimer);
    if (!shell.classList.contains('immersive')) {
      shell.classList.remove('immersive-calm');
      return;
    }
    shell.classList.remove('immersive-calm');
    calmTimer = setTimeout(() => {
      if (!shell.classList.contains('immersive')) return;
      if (!places.hidden) return;
      if (imDock?.matches(':hover') || document.querySelector('.top')?.matches(':hover')) return;
      shell.classList.add('immersive-calm');
    }, 3600);
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown']) {
    window.addEventListener(ev, bumpImmersiveHud, { passive: true });
  }

  function quiet(on) {
    shell.classList.toggle('immersive', on);
    if (!on) {
      clearTimeout(calmTimer);
      shell.classList.remove('immersive-calm');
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
    setTimeout(centerCast, 680);
    if (on) {
      bumpImmersiveHud();
      stage.focus({ preventScroll: true });
    }
  }
  if (imDock) imDock.inert = true;
  immerse.onclick = () => quiet(!shell.classList.contains('immersive'));
  $('showFile').onclick = () => openQuickSheet();
  $('focusPet').onclick = () => book.open(1);

  window.addEventListener('v37-prefs', () => {
    if (!active) return;
    pet.setBreathing(snapshot.current.ambientIdle !== false && !isReduced(), active.id);
    if (isReduced()) {
      window.Lettering.render($('partnerName'), active.name, { tier: 'name', size: 74, animate: false });
    }
  });

  // Scene switcher (preserved cleanly in topbar)
  const places = $('scenery');
  const spot = $('spot');
  const vista = $('vista');
  function expand(on) {
    places.hidden = !on;
    spot.setAttribute('aria-expanded', String(on));
    if (on && !isReduced()) {
      places.getAnimations().forEach(a => a.cancel());
      K.A(places,[{opacity:0,scale:'.96',translate:'0 -5px'},{opacity:1,scale:'1',translate:'none'}],{duration:175,easing:K.E.out});
    }
  }
  function scene(i, animate = true) {
    if (!scenes[i]) i = 0;
    const old = window.Shore.captureScene(vista);
    vista.style.backgroundImage = sceneURL(i);
    spot.innerHTML = icon('scene') + '<span>' + scenes[i][1] + '</span>' + icon('down');
    [...places.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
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
  places.addEventListener('keydown',e => {
    const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[e.key];
    if (!delta) return;
    e.preventDefault();
    const i = [...places.children].indexOf(document.activeElement);
    places.children[(i+delta+places.children.length)%places.children.length].focus();
  });
  $('landscape').addEventListener('focusout',e => {
    if (!e.currentTarget.contains(e.relatedTarget)) expand(false);
  });
  scene(Number(localStorage.getItem('shore-scene')), false);
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#landscape')) expand(false);
  });

  window.addEventListener('keydown', (e) => {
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

  window.addEventListener('pet-page', () => {
    clearSplit();
    render();
  });
  new ResizeObserver(centerCast).observe(strip);
  api.onVisibility(visible => {
    document.documentElement.toggleAttribute('data-window-hidden', !visible);
    render();
    window.ShorePlanet?.syncRunning();
  });
  document.addEventListener('visibilitychange', () => render());

  return { render, player: coast.player, book, step, choose, openQuickSheet, closeQuickSheet, quiet };
};
