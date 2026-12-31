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
    let theme = 'qinglan';
    try { theme = localStorage.getItem('omni-ui-theme') || 'qinglan'; } catch {}
    box.dataset.dialTone = theme === 'paper' ? 'warm' : 'dark';
  }

  function close() {
    if (box.hidden) return;
    box.hidden = true;
    stage.classList.remove('dial');
    updateZones();
  }

  function makeRing() {
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('viewBox', '0 0 400 400');
    ring.setAttribute('aria-hidden', 'true');
    // Minimalist concentric hairline track with a quiet neutral band behind the ring.
    ring.innerHTML = `
      <defs>
        <radialGradient id="tide-band">
          <stop offset=".60" class="band-edge"/>
          <stop offset=".76" class="band-peak"/>
          <stop offset=".90" class="band-edge"/>
          <stop offset="1" class="band-edge"/>
        </radialGradient>
      </defs>
      <circle cx="200" cy="200" r="182" fill="url(#tide-band)"/>
      <circle cx="200" cy="200" r="150" class="arc-track"/>
      <g class="to-glide">
        <path d="M138.99 62.97A150 150 0 0 1 261.01 62.97"/>
      </g>` +
      [0, 60, 120, 180, 240, 300].map(angle => `
        <circle cx="200" cy="50" r="1.6" class="arc-dot" transform="rotate(${angle} 200 200)"/>`).join('');
    return ring;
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

  function show(dest) {
    syncTone();
    const fromKeys = box.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    const previous = page;
    page = dest;
    box.dataset.section = page;
    const items = options();
    const ring = makeRing();
    const arc = ring.querySelector('.to-glide');
    box.replaceChildren(ring);
    let angle = 0;
    function point(i) {
      const target = 360 * (i + .5) / items.length;
      angle += ((target - angle + 180) % 360 + 360) % 360 - 180;
      arc.style.transform = `rotate(${angle}deg)`;
      arc.style.opacity = '1';
    }
    function reset() {
      const target = box.querySelector('button:enabled:hover,button:enabled:focus-visible');
      if (target) point([...box.querySelectorAll('button')].indexOf(target));
      else arc.style.opacity = '0';
    }
    items.forEach(([id, label, handler, icon, sub, stock], i) => {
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
      if (stock && window.plantArt?.[i]) {
        mark.setAttribute('viewBox', '-44 -46 88 85');
        mark.innerHTML = window.plantArt[i];
      }
      face.append(mark, txt);
      btn.append(face);
      if (stock || (id === 'garden' && basket?.ready)) {
        const n = stock ? stock.count : basket.ready;
        btn.title = stock ? label + ' · 剩余 ' + n + ' 份' : '菜圃 · ' + n + ' 块可收获';
        const badge = document.createElement('b');
        badge.textContent = n > 99 ? '99+' : String(n);
        face.append(badge);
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
      btn.onpointerenter = () => { if (!btn.disabled) point(i); };
      btn.onfocus = () => point(i);
      btn.onpointerleave = btn.onblur = reset;
      box.append(btn);
    });
    layout();
    if (fromKeys) {
      const backTo = page === 'home' ? 'heart' : previous === 'basket' ? 'snack' : '';
      const target = box.querySelector(`button[data-command="${backTo}"]:enabled`) || box.querySelector('button:enabled');
      target?.focus({ preventScroll: true });
    }
  }

  box.onpointerdown = e => e.stopPropagation();
  box.onclick = e => { if (e.target === box) close(); };
  window.addEventListener('blur', close);
  window.addEventListener('resize', layout);
  window.addEventListener('storage', e => {
    if (!e.key || e.key === 'omni-ui-theme') syncTone();
  });
  window.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (page === 'home') close();
      else show(page === 'basket' ? 'interact' : 'home');
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Tab'].includes(e.key)) return;
    const list = Array.from(box.querySelectorAll('button:enabled'));
    const i = list.indexOf(document.activeElement);
    const step = e.shiftKey || e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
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
    box.hidden = false;
    stage.classList.add('dial');
    show('home');
  });
  api.onHud(s => {
    if (!s.clock || s.clock === clock) return;
    clock = s.clock;
    if (!box.hidden && page === 'interact') updateClock(box.querySelector('[data-command="orbit"]'));
  });
  return { get visible() { return !box.hidden; }, element: box, close };
};
