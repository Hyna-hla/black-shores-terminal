'use strict';
// The gallery constructs every tile before it can launch a single game. Older
// catalogues have workshop entries without a sky. Never replace supplied art.
{
  const gallery = window.ArcadeGallery;
  if (gallery?.sky?.breeze && gallery.info) for (const id of Object.keys(gallery.info)) {
    gallery.sky[id] ??= gallery.sky.breeze;
  }
}

// Keep the atlas' camera, raycaster, section tool and character buttons. The
// desktop view only moves their controls and adds a presentation layer.
(() => {
  let root, studio, scene, renderer;
  const paths = {
    day:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    dusk:'M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2m14 0 2-2',
    night:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11ZM17 3v6m-3-3h6',
    tools:'M3 6h6m4 0h8M3 18h10m4 0h4M3 12h2m4 0h12M9 4v4m8 8v4M5 10v4',
    people:'M4 20v-2c0-5 11-5 11 0v2M9.5 4a3.5 3.5 0 1 0 .1 0M16 5a3 3 0 0 1 0 6m1 3q4 1 4 5',
    glide:'M2 10 22 3 15 21l-4-7-9-4Zm9 4L22 3M11 14l-1 5 3-2',
    back:'M9 5l-7 7 7 7M2 12h14a5 5 0 0 1 5 5v2',
    compass:'M12 1v3m0 16v3M1 12h3m16 0h3M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 7l-2.5 6.5L7 17l3.5-6.5L16 7Z',
    pause:'M8 5v14m8-14v14', play:'M6 4v16l13-8z'
  };
  const icon = id => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[id]}"/></svg>`;
  const button = (id, label, glyph, text = '') =>
    `<button type="button" id="${id}" aria-label="${label}" title="${label}">${icon(glyph)}${text}</button>`;

  // Three r166 emits 'observe' synchronously when creating a renderer/scene.
  // Listen only for this map's initial mount, without changing any prototype
  // or taking ownership of a renderer used by another view.
  function observeSea(field) {
    if (scene || !field || field.querySelector('canvas')) return;
    const existing = window.__THREE_DEVTOOLS__;
    const events = existing || new EventTarget();
    if (!events.addEventListener) return;
    if (!existing) window.__THREE_DEVTOOLS__ = events;
    function observe({detail}) {
      if (detail.isWebGLRenderer) renderer = detail;
      if (detail.isScene && renderer?.domElement.parentNode === field) scene = detail;
    }
    events.addEventListener('observe', observe);
    queueMicrotask(() => {
      events.removeEventListener('observe', observe);
      if (!existing && window.__THREE_DEVTOOLS__ === events) delete window.__THREE_DEVTOOLS__;
      if (!scene) renderer = null;
      connect();
    });
  }
  function connect() {
    if (studio || !root || !window.TideStudio?.attachAtlas || window.OmniAtlas.page !== 'map') return;
    const $ = id => root.getElementById(id);
    const map = $('tab-map'), field = $('sea'), tools = $('chartTools'), key = map.querySelector('.atlas-key');
    if (!field.querySelector('canvas') || !root.host.hasAttribute('desktop')) return;
    map.dataset.studio = '';
    const viewport = document.createElement('div');
    viewport.id = 'tidalViewport';
    const backdrop = document.createElement('div');
    backdrop.id = 'tidalScene';
    backdrop.innerHTML = '<canvas id="tidalWater" aria-hidden="true"></canvas>';
    viewport.append(backdrop);
    map.prepend(viewport);
    backdrop.append(field);
    const strip = document.createElement('div');
    strip.id = 'isleBar';
    strip.innerHTML = `<div class="isleRose">${icon('compass')}<div><strong>潮汐群岛</strong></div></div>
      <div class="isleCapsule" id="isleLight" role="group" aria-label="海岛光照">
        ${button('isleDay','白昼','day')}${button('isleDusk','暮色','dusk')}${button('isleNight','星夜','night')}
      </div>`;
    strip.querySelector('.isleRose div').append($('holding'));
    tools.classList.add('isleCapsule');
    const games = tools.querySelector('[data-arcade]');
    if (games && !games.title) games.title = games.textContent.trim();
    tools.insertAdjacentHTML('beforeend',button('isleGear','海图道具','tools','<span>道具</span>'));
    strip.append(tools);
    map.append(strip);
    const dock = document.createElement('div');
    dock.id = 'isleDock';
    dock.innerHTML = `<div id="isleDestinations" class="isleCapsule"></div>
      <div id="isleActions">${button('isleTeam','驻岛角色','people','驻岛角色')}
      ${button('isleFly','海岸滑翔','glide','海岸滑翔')}</div>`;
    map.append(dock);
    $('isleDestinations').append($('islandList'), $('zoomHall'));
    key.id = 'isleRoster';
    key.hidden = true;
    key.classList.add('islePanel');
    map.insertAdjacentHTML('beforeend', `<div class="islePanel" id="isleKit" hidden>
      <strong>海图道具</strong>
      <button type="button" data-layer="pins" aria-pressed="true">岛屿标记</button>
      <button type="button" data-layer="chart" aria-pressed="true">测绘网格</button>
      <button type="button" data-layer="waves" aria-pressed="true">水面波光</button>
      <div class="isleHelp"></div></div>
      <div id="isleFlight" hidden>
        <canvas aria-hidden="true"></canvas>
        <div class="flightReadout"><b>${icon('glide')}海岸滑翔</b><span>拖动或按方向键转向</span></div>
        <div class="isleCapsule">${button('islePause','暂停滑翔','pause')}${button('isleLand','返回海图','back','返回海图')}</div>
      </div>`);
    $('isleKit').querySelector('.isleHelp').append($('mapTip'));
    $('mapNote').hidden = true;
    const ui = window.TideStudio.attachAtlas(root, scene, renderer);
    studio = ui;
    const fly = $('isleFly'), flight = $('isleFlight'), pause = $('islePause');
    const panels = [[$('isleGear'), $('isleKit')], [$('isleTeam'), key]];
    function panel(which) {
      for (const [trigger, box] of panels) {
        box.hidden = box !== which;
        trigger.setAttribute('aria-expanded', String(!box.hidden));
      }
    }
    for (const [trigger, box] of panels) {
      trigger.setAttribute('aria-controls', box.id);
      trigger.setAttribute('aria-expanded','false');
      trigger.onclick = () => panel(box.hidden ? box : null);
    }
    map.addEventListener('pointerdown', e => {
      if (!panels.some(pair => pair.some(el => el.contains(e.target)))) panel(null);
    }, true);
    const lights = [...$('isleLight').children];
    function light(index) {
      lights.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
      ui.light(['day','dusk','night'][index]);
    }
    let followsTheme = true;
    const theme = () => { if (followsTheme) light(document.documentElement.dataset.theme === 'paper' ? 0 : 2); };
    new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    lights.forEach((b,i) => b.onclick = () => { followsTheme = false; light(i); });
    theme();
    for (const b of $('isleKit').querySelectorAll('[data-layer]')) b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      ui.layer(b.dataset.layer, on);
    };
    const glider = window.ShoreGlide(flight.querySelector('canvas'), backdrop);
    function hold(on) {
      pause.title = on ? '继续滑翔' : '暂停滑翔';
      pause.setAttribute('aria-label', pause.title);
      pause.innerHTML = icon(on ? 'play' : 'pause');
      flight.toggleAttribute('data-paused', on);
      glider.pause(on);
      ui.pause(on);
    }
    function flying(on, focus = true) {
      panel(null);
      map.toggleAttribute('data-flying', on);
      strip.hidden = dock.hidden = on;
      flight.hidden = !on;
      glider.show(on);
      hold(false);
      if (focus) (on ? $('isleLand') : fly).focus({preventScroll:true});
    }
    fly.onclick = () => flying(true);
    $('isleLand').onclick = () => flying(false);
    pause.onclick = () => hold(!flight.hasAttribute('data-paused'));
    window.addEventListener('pet-page', () => {
      if (window.OmniAtlas.page !== 'map') {
        if (!flight.hidden) flying(false, false);
        panel(null);
      }
    });
    return ui;
  }
  function mount() {
    root = document.getElementById('omni-atlas')?.shadowRoot;
    if (!root || studio || window.OmniAtlas?.page !== 'map') return;
    observeSea(root.getElementById('sea'));
    queueMicrotask(connect);
  }
  // This capture listener runs before the atlas' map hotkeys. Escape closes
  // the transient layer first, without navigating out of the atlas.
  window.addEventListener('keydown', e => {
    if (!studio || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        window.OmniAtlas.page !== 'map' || document.documentElement.matches('.v38-arcade-open,[data-ts-view]')) return;
    const flight = root.getElementById('isleFlight');
    if (!flight.hidden) {
      if (e.key === 'Escape') root.getElementById('isleLand').click();
      else if (e.key.toLowerCase() === 'p' && !e.repeat) root.getElementById('islePause').click();
      else if (e.key.startsWith('Arrow')) flight.querySelector('canvas').dispatchEvent(new CustomEvent('steer',{detail:e.key}));
      else if (!['home','o','v','1','2','3'].includes(e.key.toLowerCase())) return;
    } else {
      const open = root.querySelector('#tab-map .islePanel:not([hidden])');
      if (!open || e.key !== 'Escape') return;
      const trigger = root.querySelector(`[aria-controls="${open.id}"]`);
      trigger.click();trigger.focus({preventScroll:true});
    }
    e.preventDefault();e.stopImmediatePropagation();
  }, true);
  window.addEventListener('pet-page', mount, true);
  window.addEventListener('DOMContentLoaded', mount, {once:true});
  mount();
})();

// Extend the desktop atlas through its shadow root and public navigation events.
// The original transport still owns dragging, seating, ejecting and pet selection.
(() => {
  const api = window.settingsAPI;
  const toast = (s,err=false)=>window.__BS_CONTROL__.showToast(s,err);
  let installed=false;
  function mount() {
    const root=document.getElementById('omni-atlas')?.shadowRoot;
    if(installed||!root)return;
    installed=true;
    const $=id=>root.getElementById(id);
    const css=document.createElement('link');
    css.rel='stylesheet';css.href='./island-studio.css';root.append(css);
    const shelf=$('tab-shelf'), beds=$('beds'), sites=$('gardenSites');
    const selected=()=>$('bookcase').querySelector('.volume[aria-pressed=true]:not([hidden])');
    const island=()=>[...sites.children].findIndex(b=>b.getAttribute('aria-pressed')==='true');
    const labels=['萝卜','麦','南瓜'];
    let state,serial=0,busy=false,round,showing=false,attempt=[],timer;
    shelf.querySelector('.shelf-tools').insertAdjacentHTML('afterbegin',
      '<button type="button" id="repairTape"><i>▶</i> 修复卡带 <b></b></button>');
    const repair=$('repairTape');
    const panel=document.createElement('dialog');
    panel.id='signalDesk';
    panel.setAttribute('aria-labelledby','signalHeading');
    panel.innerHTML=`<div class="waveTop"><span>BS &nbsp; / &nbsp; MEMORY RECORDER</span><button id="exitTape" aria-label="关闭修复台">×</button></div>
      <h2 id="signalHeading"></h2><p id="signalRule"></p>
      <div class="tapeWindow"><i></i><div id="signalLine"></div><i></i></div>
      <div id="pads"><button data-key="0">▲ <kbd>1</kbd></button><button data-key="1">● <kbd>2</kbd></button><button data-key="2">◆ <kbd>3</kbd></button></div>
      <div id="signalMessage" role="status"></div>
      <button id="listenTape"></button><small>每面首次修复获得 1 滴晨露，三面完成解锁全息封套</small>`;
    root.append(panel);
    const pads=[...$('pads').children], glyphs=['▲','●','◆'];
    const start=$('listenTape'), msg=$('signalMessage');
    function selectTape(){
      const active=selected();
      const rank=state?.studio.masters[active?.dataset.id]||0;
      repair.disabled=!active;
      repair.querySelector('b').textContent=rank+'/3';
      for(const btn of shelf.querySelectorAll('.volume')){
        const n=state?.studio.masters[btn.dataset.id]||0;
        if(btn.dataset.rank===String(n))continue;
        btn.dataset.rank=n;
        btn.querySelector('.caseFace small').textContent=n===3?'✦ HOLOGRAPHIC':('SIDE  A    /    '+'★'.repeat(n)+'☆'.repeat(3-n));
      }
    }
    function stop(){
      clearTimeout(timer);showing=false;round=null;
      pads.forEach(p=>p.classList.remove('on'));
    }
    panel.onclose=()=>{stop();repair.focus({preventScroll:true})};
    $('exitTape').onclick=()=>panel.close();
    const enablePads=on=>pads.forEach(p=>p.disabled=!on);
    async function prepare(id,name){
      stop();
      const rev=++serial;
      const result=await api.garden('signal',id).catch(()=>null);
      if(rev!==serial||!shelf.classList.contains('active'))return;
      if(!result?.pattern){toast(result?.error||'无法读取卡带',true);return}
      round={...result,id,name};
      const side=Math.min(round.level,2);
      $('signalHeading').textContent=name+'  /  '+['A 面 · 顺录','B 面 · 倒带','隐藏轨 · 镜像'][side];
      $('signalRule').textContent=['记住亮起的符号，按相同顺序输入。','从最后一个符号开始，倒序输入。','顺序不变，互换 ▲ 和 ◆，保留 ●。'][side];
      $('signalLine').textContent='· '.repeat(round.pattern.length);
      start.textContent='播放灯号';start.disabled=false;
      msg.textContent='共 '+round.pattern.length+' 拍  ·  点击按键或用数字 1 / 2 / 3 输入';
      enablePads(false);
      if(!panel.open)panel.showModal();
      start.focus();
    }
    repair.onclick=()=>{
      const btn=selected();
      if(btn)prepare(btn.dataset.id,btn.querySelector('.caseSide strong').textContent);
    };
    start.onclick=()=>{
      if(!round)return;
      if(round.done){prepare(round.id,round.name);return}
      clearTimeout(timer);attempt=[];showing=true;start.disabled=true;enablePads(false);
      msg.textContent='记住灯号…';let i=0;
      function step(){
        if(!round||!panel.open)return;
        if(i===round.pattern.length){
          showing=false;
          $('signalLine').textContent='· '.repeat(i);
          msg.textContent='轮到你了';enablePads(true);start.disabled=false;start.textContent='重播灯号';return;
        }
        const n=round.pattern[i++];
        $('signalLine').textContent=glyphs[n]+'  '+i+'/'+round.pattern.length;
        pads[n].classList.add('on');
        timer=setTimeout(()=>{pads[n].classList.remove('on');$('signalLine').textContent='';timer=setTimeout(step,185)},520);
      }
      step();
    };
    async function input(n){
      if(!round||showing||pads[n].disabled)return;
      attempt.push(n);
      $('signalLine').textContent=attempt.map(i=>glyphs[i]).join(' ');
      if(attempt.length<round.pattern.length)return;
      enablePads(false);start.disabled=true;
      const current=round;
      const result=await run('master',round.id,attempt);
      if(!round||current!==round)return;
      start.disabled=false;
      msg.textContent=result?.error||result?.message||'写入失败，请重试';
      round.done=!!result&&!result.error;
      start.textContent=round.done?(round.level>=2?'再来一局':'下一轨'):'重新播放';
    }
    pads.forEach((p,i)=>p.onclick=()=>input(i));
    document.addEventListener('keydown',e=>{
      if(!panel.open)return;
      e.stopImmediatePropagation();
      if(e.key==='Escape'){e.preventDefault();panel.close()}
      if(!e.repeat&&/^[123]$/.test(e.key))input(Number(e.key)-1);
    },true);

    $('feedCrop').insertAdjacentHTML('beforebegin',`<div id="orderSlip">
      <div class="stampLine">本岛订单 <b id="shipped"></b></div>
      <strong id="dish"></strong><div id="ingredients"></div>
      <button type="button" id="deliver" disabled></button>
    </div>`);
    sites.insertAdjacentHTML('afterend',`<div id="dewBar">
      <button id="hasten" type="button" disabled><svg viewBox="0 0 20 24"><path fill="#81f3ff" d="M10 1Q4 9 2 14a8.3 8.3 0 1 0 16 0Q16 9 10 1"/><path fill="none" stroke="white" stroke-width="1.8" d="M5 14q-1 5 4 5"/></svg>
      晨露 <b id="dewCount">0</b><i></i>用 1 滴 · 全岛加速 45 秒</button>
      <span id="fieldNotice" role="status">同一排种齐三种作物并浇水，额外获得 1 滴晨露</span></div>`);
    $('deliver').onclick=()=>run('deliver',island(),state.studio.shipments[island()]);
    $('hasten').onclick=()=>run('hasten',island());
    function render(){
      if(!state)return;
      selectTape();
      const site=island();
      if(site<0)return;
      const {studio,orders,stock}=state, recipe=orders[site];
      $('shipped').textContent='已交付 '+studio.shipments[site]+' 单';
      $('dish').textContent=recipe.name;
      $('ingredients').replaceChildren();
      recipe.need.forEach((need,i)=>{
        if(!need)return;
        const badge=document.createElement('span');
        badge.textContent=labels[i]+' '+stock[i]+'/'+need;
        badge.classList.toggle('enough',stock[i]>=need);
        $('ingredients').append(badge);
      });
      const ready=recipe.need.every((n,i)=>n<=stock[i]);
      $('deliver').disabled=busy||!ready;
      $('deliver').textContent=(ready?'交付':'备料中')+'  ·  晨露 +'+recipe.dew;
      $('dewCount').textContent=studio.dew;
      $('hasten').disabled=busy||!studio.dew||!beds.querySelector('[data-action="grow"]');
    }
    const fieldHint=$('fieldNotice').textContent;
    let noticeTimeout;
    function report(text){
      clearTimeout(noticeTimeout);
      $('fieldNotice').dataset.feedback='true';
      $('fieldNotice').textContent=text;
      noticeTimeout=setTimeout(()=>{delete $('fieldNotice').dataset.feedback;$('fieldNotice').textContent=fieldHint},2800);
    }
    let request=0;
    async function refresh(){
      if(!['garden','shelf'].includes(window.OmniAtlas.page)){
        if(panel.open)panel.close();serial++;return;
      }
      const stamp=++request;
      const data=await api.garden('studio').catch(()=>null);
      if(stamp!==request||!data?.studio)return;
      state=data;render();
    }
    async function run(op,slot,crop){
      if(busy)return;
      busy=true;
      try{
        const res=await api.garden(op,slot,crop);
        if(op!=='master')report(res?.error||res?.message||'请重新操作');
        return res;
      }catch{toast('无法读写同行存档',true)}
      finally{busy=false;refresh()}
    }
    const bookObserver=new MutationObserver(selectTape);
    bookObserver.observe($('bookcase'),{attributes:true,subtree:true,attributeFilter:['aria-pressed','hidden']});
    const gardenObserver=new MutationObserver(records=>{
      if (records.some(r=>r.type==='childList'||r.target.getAttribute(r.attributeName)!==r.oldValue)) refresh();
    });
    gardenObserver.observe(sites,{attributes:true,subtree:true,attributeOldValue:true,attributeFilter:['aria-pressed']});
    gardenObserver.observe(beds,{attributes:true,subtree:true,attributeFilter:['data-action']});
    gardenObserver.observe($('seeds'),{childList:true,subtree:true});
    window.addEventListener('pet-page',refresh);
    api.onGardenChange(refresh);
    refresh();
  }
  window.addEventListener('pet-page',mount);
  mount();
})();
