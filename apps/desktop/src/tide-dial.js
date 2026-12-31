'use strict';
// Compact orbit around the live pet. The main process continues to own timer and save state.
window.createDial = function(stage, updateZones, play) {
  const box=document.getElementById('quick'),api=window.petAPI;
  let page='home',snap=true,basket=null,clock='idle',dx=0,dy=0,visibleSide=0;
  const home=[
    ['home','主页',()=>api.openSettings('home'),'home'],
    ['chat','对话',()=>api.dialAction('chat'),'chat'],
    ['books','角色库',()=>api.openSettings('roster'),'books'],
    ['more','更多',()=>api.showContextMenu(true),'more'],
    ['garden','菜圃',()=>api.openSettings('garden'),'plant'],
    ['heart','互动',()=>show('interact'),'heart',true]
  ];
  const title=()=>clock==='running'?'暂停':clock==='paused'?'继续':'专注';
  // Monochrome 24-unit outlines in farm stock order: radish, wheat, pumpkin.
  const cropMarks = [
    'M12 8C22 6 21 16 12 20C3 16 2 6 12 8ZM12 8Q11 3 6 3Q6 7 12 8Q13 2 18 2Q18 7 12 8ZM12 20l-1 2M8 12h3',
    'M12 22V9M12 10Q7 6 12 2Q17 6 12 10ZM12 14Q6 14 5 8Q11 8 12 14Q13 8 19 8Q18 14 12 14ZM12 20Q6 20 5 14Q11 14 12 20Q13 14 19 14Q18 20 12 20Z',
    'M12 7C1 4-2 22 12 20C26 22 23 4 12 7ZM12 7C6 7 6 20 12 20C18 20 18 7 12 7ZM12 7Q11 3 15 2',
  ];
  function options(){
    if(page==='home')return home;
    if(page==='basket'&&basket)return [
      ...basket.items.map((v,i)=>['crop-'+i,v.name,()=>api.feedCrop(i),'snack',false,v]),
      ['garden','菜圃',()=>api.openSettings('garden'),'plant'],
      ['back','返回',()=>show('interact'),'back',true],
      ['snack','点心',()=>play('snack'),'snack']
    ];
    return [
      ['snack','投喂',()=>basket?show('basket'):play('snack'),'snack',Boolean(basket)],
      ['orbit',title(),()=>api.dialAction('pomo25'),'timer'],
      ['audio','海浪',()=>api.dialAction('ambient-waves'),'waves'],
      snap?['dock','靠边',()=>api.dialAction('dock'),'dock']:['cheer','应援',()=>play('cheer'),'star'],
      ['back','返回',()=>show('home'),'back',true],
      ['heart','抱抱',()=>play('cuddle'),'heart']
    ];
  }
  function syncTone() {
    let light = false;
    try {
      light = localStorage.getItem('omni-ui-theme') === 'paper' ||
        ['soft', 'bright'].includes(localStorage.getItem('omni-ui-qinglan-tone'));
    } catch {}
    box.dataset.dialTone = light ? 'warm' : 'dark';
  }

  const ring = makeRing();
  const arc = ring.querySelector('.to-glide');
  box.append(ring);
  let buttons = [], angle = null, opener = null;

  function close() {
    if (box.hidden) return;
    box.hidden = true;
    stage.classList.remove('dial');
    opener = null;
    angle = null;
    arc.style.opacity = '0';
    arc.classList.remove('moving');
    updateZones();
  }

  function makeRing() {
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('viewBox', '0 0 400 400');
    ring.setAttribute('aria-hidden', 'true');
    // The centreline runs through the key centres. Only the spaces between keys have ticks.
    ring.innerHTML = `
      <defs>
        <radialGradient id="tide-band">
          <stop offset=".57" class="band-edge"/>
          <stop offset=".75" class="band-peak"/>
          <stop offset=".93" class="band-edge"/>
        </radialGradient>
      </defs>
      <circle cx="200" cy="200" r="200" fill="url(#tide-band)"/>
      <circle cx="200" cy="200" r="150" class="arc-bed"/>
      <circle cx="200" cy="200" r="150" class="arc-track"/>
      <g class="arc-ticks">
        ${[0, 60, 120, 180, 240, 300].map(a => `
          <g transform="rotate(${a} 200 200)">
            <path d="M200 45v10"/>
            <path class="minor" d="M189.4 48.4l.3 4M210.6 48.4l-.3 4"/>
          </g>`).join('')}
      </g>
      <g class="to-glide">
        <path d="M138.99 62.97A150 150 0 0 1 261.01 62.97"/>
      </g>`;
    return ring;
  }

  function point(button) {
    if (box.hidden) return;
    const index = buttons.indexOf(button);
    if (index < 0 || button.disabled) {
      arc.style.opacity = '0';
      return;
    }
    const target = 360 * (index + .5) / buttons.length;
    // Land on the first key immediately, then take the short arc across twelve o'clock.
    arc.classList.toggle('moving', angle !== null);
    angle = angle === null ? target : angle + ((target - angle + 180) % 360 + 360) % 360 - 180;
    arc.style.transform = `rotate(${angle}deg)`;
    arc.style.opacity = '1';
  }

  function layout() {
    if (box.hidden) return;
    const side = Math.min(innerWidth, innerHeight) * .96;
    const room = Math.min(visibleSide || Infinity, innerWidth - Math.abs(dx), innerHeight - Math.abs(dy));
    // Size the container itself so cqw and minimum font sizes use the visible area.
    const diameter = Math.min(side, Math.max(1, room - 8));
    box.style.setProperty('--dial-side', diameter + 'px');
    box.style.translate = `${dx * .5}px ${dy * .5}px`;
    stage.style.setProperty('--dial-offset', box.style.translate);
    const size = document.getElementById('pet').offsetWidth;
    stage.style.setProperty('--dial-scale', String(Math.min(.84 * diameter / side, diameter * .46 / size)));
    updateZones();
  }

  function updateClock(button) {
    button.dataset.clock = clock;
    button.title = clock === 'idle' ? '开始 25 分钟专注' : title() + '专注';
    button.setAttribute('aria-label', button.title);
    button.querySelector('.label').textContent = title();
    button.querySelector('.ti').replaceWith(tideIcon(clock === 'running' ? 'pause' : clock === 'paused' ? 'play' : 'timer'));
  }

  function show(dest, { fromKeys = !!box.querySelector('button:focus-visible'), opening = false } = {}) {
    const previous = page;
    page = dest;
    box.dataset.section = page;
    box.toggleAttribute('data-opening', opening);
    box.setAttribute('aria-label', { home: '桌宠快捷菜单', interact: '桌宠互动', basket: '菜圃投喂' }[page]);
    const items = options();
    // Keep the live ring mounted. Swap the complete set of faces in one turn, without
    // replaying the opening animation or publishing intermediate hit rectangles.
    const next = items.map(([id, label, handler, icon, sub, stock], i) => {
      const a = (i + .5) * 2 * Math.PI / items.length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.command = id;
      btn.style.setProperty('--order', i);
      btn.style.left = (50 + Math.sin(a) * 37.5) + '%';
      btn.style.top = (50 - Math.cos(a) * 37.5) + '%';
      // Keep button geometry stationary throughout entrance, hover and press.
      const face = document.createElement('span');
      face.className = 'orb-face';
      const txt = document.createElement('span');
      txt.className = 'label';
      txt.textContent = label;
      const mark = tideIcon(icon);
      if (stock && cropMarks[i]) mark.querySelector('path').setAttribute('d', cropMarks[i]);
      face.append(mark, txt);
      btn.append(face);
      if (stock || (id === 'garden' && basket?.ready)) {
        const n = stock ? stock.count : basket.ready;
        btn.title = stock ? label + ' · 剩余 ' + n + ' 份' : '菜圃 · ' + n + ' 块可收获';
        const badge = document.createElement('b');
        badge.setAttribute('aria-hidden', 'true');
        badge.textContent = n > 99 ? '99+' : String(n);
        btn.append(badge);
        btn.disabled = !!stock && !n;
      }
      if (id === 'orbit') updateClock(btn);
      if (id === 'audio') btn.title = '播放或关闭海浪声';
      if (id === 'more') btn.title = '完整桌宠菜单';
      btn.setAttribute('aria-label', btn.title || label);
      btn.onclick = e => {
        e.stopPropagation();
        if (!sub) close();
        handler();
      };
      return btn;
    });
    for (const button of buttons) button.remove();
    buttons = next;
    box.append(...buttons);
    layout();
    if (fromKeys) {
      const backTo = page === 'home' ? 'heart' : previous === 'basket' ? 'snack' : '';
      const target = box.querySelector(`button[data-command="${backTo}"]:enabled`) || box.querySelector('button:enabled');
      target?.focus({ preventScroll: true });
    } else point(box.querySelector('button:enabled:hover'));
  }

  box.onpointerdown = e => e.stopPropagation();
  box.onclick = e => { if (e.target === box) close(); };
  box.onpointerover = e => {
    const button = e.target.closest('button:enabled');
    if (button && !button.contains(e.relatedTarget)) point(button);
  };
  box.onpointerout = e => {
    const button = e.target.closest('button:enabled');
    if (button && !button.contains(e.relatedTarget)) point(box.querySelector('button:enabled:focus-visible'));
  };
  box.addEventListener('focusin', e => point(e.target));
  box.addEventListener('focusout', e => {
    // A stationary pointer must not insert a detour between two keyboard stops.
    if (!box.contains(e.relatedTarget)) point(box.querySelector('button:enabled:hover'));
  });
  window.addEventListener('blur', close);
  window.addEventListener('resize', layout);
  window.addEventListener('storage', e => {
    if (!e.key || e.key === 'omni-ui-theme' || e.key === 'omni-ui-qinglan-tone') syncTone();
  });
  window.addEventListener('keydown', e => {
    if (box.hidden || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (e.repeat) return;
      if (page === 'home') {
        const target = opener;
        close();
        target?.focus({ preventScroll: true });
      } else show(page === 'basket' ? 'interact' : 'home', { fromKeys: true });
      return;
    }
    // Native buttons activate once on Enter-down or Space-up, including assistive clicks.
    // Holding Enter must not cascade through a submenu into a feed command.
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.repeat) e.preventDefault();
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Tab'].includes(e.key)) return;
    const list = buttons.filter(button => !button.disabled);
    const i = list.indexOf(document.activeElement);
    const step = (e.key === 'Tab' && e.shiftKey) || e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    e.preventDefault();
    const start = step < 0 ? list.length - 1 : 0;
    list[i < 0 ? start : (i + step + list.length) % list.length]?.focus({ preventScroll: true });
  });
  api.onDial((canSnap, stock, off) => {
    snap = canSnap;
    basket = stock;
    dx = Number(off?.dx) || 0;
    dy = Number(off?.dy) || 0;
    visibleSide = Number(off?.room) || 0;
    clock = off?.clock || 'idle';
    if (box.hidden) opener = document.activeElement;
    syncTone();
    box.hidden = false;
    stage.classList.add('dial');
    show('home', { fromKeys: false, opening: true });
  });
  api.onHud(s => {
    if (!s.clock || s.clock === clock) return;
    clock = s.clock;
    if (!box.hidden && page === 'interact') updateClock(box.querySelector('[data-command="orbit"]'));
  });
  return { get visible() { return !box.hidden; }, element: box, close };
};
