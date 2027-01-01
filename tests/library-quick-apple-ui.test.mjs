import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const src = file => readFileSync(new URL('../apps/desktop/src/' + file, import.meta.url), 'utf8');
const settings = src('settings.html');
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
const themes = ['qinglan', 'paper', 'low'];
// By default capture only in memory. Set LIBRARY_QUICK_SHOTS_DIR for a visual review.
const shots = process.env.LIBRARY_QUICK_SHOTS_DIR;

test('library, GitHub, tools and popup keep local themes, focus and motion controls', () => {
  for (const name of ['game-library', 'github', 'efficiency-tools']) {
    const css = src(name + '.css').replace(/[\s"']/g, '');
    for (const token of ['[data-theme=paper]', '[data-tone=low]', ':focus-visible', 'font-variant-numeric:tabular-nums']) {
      assert.ok(css.includes(token), name + ' missing ' + token);
    }
    assert.doesNotMatch(css, /transition:none!important|@import|url\((?:https?:)?\/\//i);
    assert.ok(settings.includes('./' + name + '.css'));
  }
  const shell = src('v38-spatial.css').replace(/[\s"']/g, '');
  for (const token of ['@layershore-calm', '#pages>.tab', 'html[data-motion=off]', 'html[data-motion=reduced]',
    'prefers-reduced-motion:reduce', 'transition-duration:var(--d-fade-calm)!important']) {
    assert.ok(shell.includes(token), 'library panels missing ' + token);
  }
  const popup = (src('shore-tokens.css') + src('quick-panel.css')).replace(/[\s"']/g, '');
  for (const token of ['[data-theme=paper]', '[data-tone=low]', ':focus-visible', 'font-variant-numeric:tabular-nums',
    'prefers-reduced-motion:reduce', 'html[data-motion=off]', 'html[data-motion=reduced]', 'animation:none!important',
    '@layershore-calm', 'transition-duration:var(--d-fade-calm)!important',
    'transition-property:opacity,color,background-color,border-color,outline-color!important']) {
    assert.ok(popup.includes(token), 'quick-panel missing ' + token);
  }
  assert.doesNotMatch(popup, /@import|url\((?:https?:)?\/\//i);
  assert.ok(settings.includes('./quick-panel.css'));
  for (const id of ['tab-games', 'gameSearch', 'glView', 'glCards', 'glCategories', 'glFiles', 'glHall', 'glTotal',
    'glEmpty', 'glReset', 'glScroll', 'tab-tools', 'etSurface', 'etAll', 'etSwitch', 'etNav', 'tab-github',
    'ghCheck', 'ghAuto', 'ghStatus', 'ghResult', 'ghInfo', 'ghNotes', 'ghTransfer', 'ghProgress', 'ghDownload',
    'ghInstall', 'ghCancel', 'ghGo', 'ghVersion', 'ghLast', 'ghPolicy', 'ghStars', 'ghCopy', 'ghProgressText']) {
    assert.equal(settings.split('id="' + id + '"').length, 2, id);
  }
});

test('quick popup preserves its exact CSP, single root and three local dependencies', () => {
  const html = src('quick-panel.html');
  assert.equal(html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1],
    "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'");
  assert.equal(html.match(/<main id="quickRoot">/g)?.length, 1);
  assert.deepEqual([...html.matchAll(/\b(?:src|href)="([^"]+)"/gi)].map(m => m[1]), ['shore-tokens.css', 'quick-panel.css', 'quick-view.js']);
  assert.doesNotMatch(html, /(?:https?:|\/\/|@import|<base\b|<style\b|\son\w+=)/i);
  assert.doesNotMatch(src('quick-view.js'), /\b(?:fetch|WebSocket|XMLHttpRequest|import)\s*\(|\.innerHTML\s*=/);
});

// These are the only mocked boundaries. No personal search index, external
// repository, updater, clipboard, downloaded content or Electron profile is used.
function bridge(standalone) {
  const calls = window.calls = [];
  const commands = { search: '快捷搜索', games: '游戏库', notes: '桌宠便签', pin: '截图钉图',
    clipboard: '剪贴板', stash: '暂存区', resources: '资源侦探', chat: '桌宠轻聊' };
  const state = window.toolState = {
    hotkey: 'Ctrl+Alt+Space', wheelkey: 'Ctrl+Alt+Q', mouse: true, side: 5, commands,
    slots: Object.entries(commands).map(([action, label]) => ({ action, label })),
    extra: ['D:\\画册\\黑海岸', 'D:\\文档\\' + 'Black-Shores-Terminal-Design-Archive-'.repeat(3) + '界面设计'],
  };
  async function call(op, data) {
    calls.push([op, data]);
    if (op === 'fit') window.fitHeight = Math.min(490, Math.max(218, Math.ceil(data.height)));
    if (op === 'state') return state;
    if (op === 'remove-folder') { state.extra.splice(data.index, 1); return state; }
    if (op === 'search') {
      if (data.query === '2 GB 转 MB') return { result: '2048 MB' };
      if (data.query === '单项') return { items: [{ id: 'only', type: 'file', name: '单项.pdf', path: 'D:\\单项.pdf', reveal: false }] };
      if (data.query === '无匹配') return { items: [] };
      if (data.query === '失败') return { error: '暂时无法读取所选目录，请稍后重试。' };
      const names = ['黑海岸终端', '黑海岸工作室', '黑海岸 · 设计说明.pdf', '黑海岸终端更新清单.xlsx',
        '黑海岸终端 · 图标与字体规范.png', 'Black-Shores-Terminal-'.repeat(5) + '检查记录.txt',
        '黑海岸终端应用指南.docx', '黑海岸草图.psd', '黑海岸 · 版本变更.md', '黑海岸夜景.webp'];
      return { items: names.map((name, i) => ({ id: 'r' + i, name, type: i < 2 ? 'app' : 'file',
        path: (i < 2 ? 'C:\\Program Files\\' : 'D:\\文档\\项目记录\\') + name + (i < 2 ? '.exe' : ''), reveal: i === 7 })) };
    }
    return { ok: true };
  }
  if (standalone) {
    window.quickAPI = { call };
  } else {
    window.settingsAPI = {
      flushArcadeStorage() { calls.push(['flush']); },
      tools: (scope, op, data) => scope === 'quick' ? call(op, data) : Promise.reject(Error(scope)),
      onUpdateProgress(fn) { window.transfer = fn; },
      async github(op, value) {
        calls.push(['github', op, value]);
        if (op === 'check') return window.release;
        return { ok: true, phase: 'idle' };
      },
    };
    window.release = { ok: true, newer: true, installer: true, remoteVersion: '3.20.0', stars: 1234,
      publishedAt: '2026-12-30', size: 875560960, notes: '游戏库支持紧凑列表与分类搜索。\n优化快捷搜索的键盘导航，修复长文件名的显示问题。' };
  }
  window.$ = selector => document.querySelector(selector);
  window.framesReady = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
  window.setTheme = name => {
    const theme = name === 'paper' ? 'paper' : 'qinglan';
    // Keep the saved Qinglan tone while using paper, like the actual preference store.
    const tone = name === 'qinglan' ? 'soft' : 'low';
    localStorage.setItem('omni-ui-theme', theme);
    localStorage.setItem('omni-ui-qinglan-tone', tone);
    localStorage.setItem('omni-ui-motion', 'off');
    if (standalone) dispatchEvent(new StorageEvent('storage', { key: 'omni-ui-qinglan-tone' }));
    else {
      Object.assign(document.documentElement.dataset, { theme, tone, motion: 'off' });
      $('#btnQuickTone').textContent = name === 'paper' ? '纸面' : name === 'low' ? '低亮' : '柔光';
    }
  };
  window.query = async text => {
    const input = $('.qs-input'), list = $('.qs-list');
    input.focus();
    input.value = text;
    input.dispatchEvent(new Event('input'));
    if (list.inert) await new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (!list.inert) { observer.disconnect(); resolve(); }
      });
      observer.observe(list, { attributes: true });
    });
    return framesReady();
  };
  addEventListener('securitypolicyviolation', e => console.error('CSP', e.violatedDirective, e.blockedURI));
  addEventListener('error', e => { if (e.target !== window) console.error('resource', e.target.src || e.target.href); }, true);
}

// Use the actual settings layout and stylesheet order, without racing the
// desktop-app test that removes and rebuilds vendor/ in another process.
async function mountSettings(page) {
  const { navigate, evaluate } = page;
  // Claim the loopback origin on an inert document. Supply the same icon before
  // first paint so Edge never falls back to probing the server's /favicon.ico.
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: "document.addEventListener('DOMContentLoaded',()=>document.head.append(Object.assign(document.createElement('link'),{rel:'icon',href:'/assets/brand/app-icon.png'})),{once:true})",
  });
  await navigate('/assets/actors/pixel-cast.json');
  const shell = settings.slice(0, settings.indexOf('<section class="tab" id="tab-haven"'))
    .replace('./shore-tokens.css', '/apps/desktop/src/shore-tokens.css')
    .replace('../vendor/app-icon.png', '/assets/brand/app-icon.png');
  const links = ['kinetics', 'flip', 'desktop', 'qinglan'].map(n => '/assets/shore/' + n + '.css')
    .concat([...settings.matchAll(/<link rel="stylesheet" href="\.\/([^"]+)"/g)]
      .filter(m => m[1] !== 'shore-tokens.css')
      .map(m => '/apps/desktop/src/' + m[1]));
  const html = shell + '</div></main></div>' + links.map(href => '<link rel="stylesheet" href="' + href + '">').join('') + '</body></html>';
  await evaluate('document.open();document.write(' + JSON.stringify(html) + ');document.close();true');
  await evaluate("document.readyState==='complete'||new Promise(r=>addEventListener('load',()=>r(true),{once:true}))");
  await evaluate('(' + bridge + ')(false)');
  await evaluate("if([...document.querySelectorAll('link[rel=stylesheet]')].some(link=>!link.sheet))throw Error('stylesheet failed')");
  for (const file of ['arcade-gallery', 'arcade-progress', 'arcade-archive', 'arcade-files', 'arcade-v38',
    'game-library', 'quick-view', 'efficiency-tools']) {
    const script = src(file + '.js').replaceAll('../vendor/pier/tavern-cover.jpg', '/assets/atlas/pier/tavern-cover.jpg')
      .replaceAll('../vendor/pier/overdrive-cover.png', '/games/overdrive/assets/key-art.png');
    await evaluate(script + '\n//# sourceURL=' + file + '.js');
  }
  const js = src('settings.js');
  const start = js.indexOf('const ghLastKey='), end = js.indexOf("$('findAnything').onclick", start);
  assert.ok(start >= 0 && end > start);
  await evaluate("(()=>{ const $=id=>document.getElementById(id), api=settingsAPI, snap={version:'3.19.1',current:{installed:true}};" +
    "const update=async v=>calls.push(['update',v]), showToast=()=>{};" + js.slice(start, end) + '})()');
  await evaluate('(' + function shellUI() {
    $('.coastBrand').innerHTML = '<img src="/assets/shore/logo.svg" alt="黑海岸终端">';
    $('#mainFace').src = '/assets/brand/app-icon.png';
    $('#mainPetName').textContent = '小潮';
    $('#ghVersion').textContent = '当前版本 v3.19.1';
    $('#ghAuto').checked = true;
    $('#vista').style.backgroundImage = 'url(/apps/desktop/src/landscapes/coast.png)';
    window.openTab = async (id, tool) => {
      const tab = $('#tab-' + id);
      $('.app').dataset.active = id;
      $('#crumbName').textContent = tab.getAttribute('aria-label');
      for (const el of document.querySelectorAll('#pages > .tab')) el.classList.toggle('active', el === tab);
      for (const nav of document.querySelectorAll('#mainNav [data-tab]')) nav.classList.toggle('active', nav.dataset.tab === id);
      const active = $('#mainNav .active'), marker = $('#v38DockVernier');
      marker.hidden = !active;
      if (active) { marker.style.height = active.offsetHeight + 'px'; marker.style.transform = 'translateY(' + active.offsetTop + 'px)'; }
      if (id === 'games') GameLibrary.enter();
      if (id === 'github') { tab.scrollTop = 0; await $('#ghCheck').onclick(); }
      if (id === 'tools') await EfficiencyTools.enter(tool);
      await Promise.all([...tab.querySelectorAll('img')].map(img => img.decode()));
      return framesReady();
    };
  } + ')()');
}

// Check real text boxes (including every off-screen card) and composite the
// computed foreground against its ancestors, including the dark cover badges.
function audit() {
  const root = document.querySelector('#quickRoot, #pages > .tab.active');
  const issues = [];
  for (const entry of performance.getEntriesByType('resource')) {
    if (entry.responseStatus >= 400 || (/^https?:/.test(entry.name) && new URL(entry.name).origin !== location.origin))
      issues.push('resource ' + entry.name);
  }
  const rgb = value => value.match(/[\d.]+/g).map(Number);
  const blend = ([r, g, b, a = 1], bg) => [r, g, b].map((v, i) => v * a + bg[i] * (1 - a));
  function background(el) {
    if (!el) return [255, 255, 255];
    const c = rgb(getComputedStyle(el).backgroundColor);
    if (c.length === 3) return c;
    return blend(c, el.matches('.gl-cats, .gl-like') ? [255, 255, 255] : background(el.parentElement));
  }
  function luminance(c) {
    return c.map(n => n / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
      .reduce((sum, x, i) => sum + x * [.2126, .7152, .0722][i], 0);
  }
  function contrast(el, color) {
    const bg = background(el), a = luminance(bg), b = luminance(blend(rgb(color), bg));
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  }
  if (!root?.clientWidth || root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth)
    return ['missing panel or horizontal overflow'];
  if (root.id === 'quickRoot' && root.scrollHeight > innerHeight + 1) issues.push('popup exceeds window');
  if (root.classList.contains('gl-compact')) {
    const badge = root.querySelector('.gl-cats');
    if (badge && badge.getBoundingClientRect().left < badge.closest('article').querySelector('.gl-art').getBoundingClientRect().right)
      issues.push('interaction badge overlaps the compact cover');
  }
  for (const el of root.querySelectorAll('*')) {
    if (!(el instanceof HTMLElement) || !el.getClientRects().length || !el.clientWidth) continue;
    const style = getComputedStyle(el), name = el.id || el.className || el.textContent.slice(0, 24);
    if (el.scrollWidth > el.clientWidth + 1 && !el.matches('input')) issues.push(name + ' horizontal overflow');
    if (el.scrollHeight > el.clientHeight + 1 && (/hidden|clip/.test(style.overflowY) || el.matches('.qs-ring button span')))
      issues.push(name + ' clipped height');
    if (el.matches('button,input,select')) {
      const duration = document.documentElement.dataset.motion === 'off' ? '0.08s' : '0.12s';
      if (style.transitionDuration !== duration || style.transitionTimingFunction !== 'linear' ||
          style.transitionProperty !== 'opacity, color, background-color, border-color, outline-color' ||
          [style.animationName, style.transform, style.translate, style.scale, style.rotate].some(v => v !== 'none'))
        issues.push(name + ' unexpected calm motion');
    }
    const placeholder = el.matches('input:placeholder-shown');
    if (placeholder || el.matches('select') || [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) {
      const ratio = contrast(el, placeholder ? getComputedStyle(el, '::placeholder').color : style.color);
      if (ratio < 4.5) issues.push(name + ' contrast ' + ratio.toFixed(2));
    }
  }
  for (const label of root.querySelectorAll('.gl-copy, .et-text, .qs-desc')) {
    const bounds = label.getBoundingClientRect();
    const siblings = label.closest('.gl-card, .et-item, .qs-item');
    for (const control of siblings?.querySelectorAll('.gl-like, .gl-cats, .gl-detail, .qs-go, .et-item > svg') || []) {
      const r = control.getBoundingClientRect();
      if (r.left < bounds.right - 1 && r.right > bounds.left + 1 && r.top < bounds.bottom - 1 && r.bottom > bounds.top + 1) {
        const text = label.firstElementChild.getBoundingClientRect();
        if (r.left < text.right && r.right > text.left && r.top < text.bottom && r.bottom > text.top)
          issues.push('control over ' + label.textContent);
      }
    }
  }
  return [...new Set(issues)];
}

async function check(page, name, capture = true) {
  await page.evaluate('document.fonts.ready.then(framesReady)');
  // Check the settled palette in both the settings panels and standalone popup.
  await page.evaluate(`Promise.all($('#quickRoot, #pages > .tab.active').getAnimations({subtree: true})
    .filter(a => a instanceof CSSTransition).map(a => a.finished)).then(() => true)`);
  if (capture) {
    const png = await page.screenshot();
    assert.ok(png.length > 2500, name + ' empty screenshot');
    if (shots) {
      mkdirSync(shots, { recursive: true });
      writeFileSync(join(shots, name + '.png'), png);
    }
  }
  assert.deepEqual(await page.evaluate('(' + audit + ')()'), [], name);
  assert.deepEqual(page.logs.filter(line => /^\[(exception|console\.(error|assert))\]/.test(line)), [], name);
}

async function key(page, key, vk, modifiers = 0) {
  for (const type of ['keyDown', 'keyUp']) {
    await page.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers,
      code: key.length === 1 ? 'Key' + key.toUpperCase() : key });
  }
}

test('Edge renders the three control-center panels and exercises their real controls', { timeout: 90000 }, async () => {
  await withHeadlessPage(async page => {
    const { evaluate, setViewport } = page;
    await mountSettings(page);
    for (const [width, height] of [[850, 660], [1024, 720], [1440, 900]]) {
      await setViewport(width, height);
      for (const theme of themes) {
        const id = theme + '-' + width;
        await evaluate("setTheme('" + theme + "');openTab('games')");
        await evaluate("$('.gl-covers').click();$('#glFiles').classList.toggle('af-attention',innerWidth===850)");
        assert.ok(await evaluate("document.querySelectorAll('.gl-card').length === ShoreArcadeV38.catalog().length"));
        await check(page, 'games-' + id);
        await evaluate("$('#glView').click()");
        await check(page, 'list-' + id);
        await evaluate("openTab('github')");
        assert.equal(await evaluate("$('#ghResult').dataset.state"), 'update');
        await check(page, 'github-' + id);
        await evaluate("transfer({phase:'downloading',version:'3.20.0',percent:57})");
        await check(page, 'progress-' + id, width === 1024);
        await evaluate("transfer({phase:'idle'});openTab('tools')");
        await check(page, 'tools-' + id);
        await evaluate("openTab('tools','search')");
        await check(page, 'folders-' + id, width !== 1024);
        await evaluate("openTab('tools','wheel')");
        assert.ok(await evaluate("$('.et-options').getBoundingClientRect().right>$('.et-preview').getBoundingClientRect().right"));
        await check(page, 'slots-' + id);
      }
    }
    await evaluate("openTab('games')");
    await key(page, 'ArrowDown', 40);
    assert.ok(await evaluate("document.activeElement.matches('.gl-open:focus-visible')"));
    await key(page, 'ArrowRight', 39);
    assert.ok(await evaluate("document.activeElement===document.querySelectorAll('.gl-open')[1]"));
    await evaluate("$('.gl-like').click();$('#glCategories [data-kind=liked]').click()");
    assert.equal(await evaluate("$('#glCards').childElementCount"), 1);
    await evaluate("$('.gl-like').click()");
    assert.ok(await evaluate("!$('#glEmpty').hidden&&document.activeElement.id==='glReset'"));
    await check(page, 'games-empty-low');
    await evaluate("$('#glReset').click();openTab('tools')");
    await evaluate("$('.et-launch').focus()");
    await key(page, 'ArrowDown', 40);
    assert.equal(await evaluate('document.activeElement.dataset.tool'), 'stash');
    await key(page, 'ArrowRight', 39);
    assert.equal(await evaluate('document.activeElement.dataset.tool'), 'disk');
    await evaluate("openTab('tools','search').then(()=>query('黑海岸'))");
    await check(page, 'embedded-low');
    await key(page, 'Escape', 27);
    assert.equal(await evaluate("$('.qs-input').value"), '');
    await evaluate("toolState.extra.push('C:/A','C:/B','C:/C','C:/D');openTab('tools','search')");
    await evaluate("$('.et-folders .et-action').click()");
    assert.equal(await evaluate("calls.some(([op])=>op==='add-folder')"), false);
    await check(page, 'folders-full', false);
    await evaluate("toolState.mouse=false;toolState.slots[1]={label:'Visual Studio Code Insiders'};openTab('tools','wheel')");
    await evaluate("$('.qs-custom.qs-spoke').focus()");
    assert.ok(await evaluate("$('.et-options select').disabled"));
    await check(page, 'custom-slot');
    await evaluate("release={ok:false};openTab('github')");
    await evaluate("$('#ghAuto').disabled=true;$('#ghPolicy').textContent='目录版请先安装 Windows 版，即可开启自动更新。'");
    await check(page, 'offline-low');
    await evaluate("transfer({phase:'ready',version:'3.20.0'});$('#ghInstall').click()");
    assert.deepEqual(await evaluate('calls.at(-1).slice(0,2)'), ['github', 'install']);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await evaluate("document.documentElement.dataset.motion='full'");
    for (const panel of ['games', 'github', 'tools']) {
      await evaluate("openTab('" + panel + "')");
      await check(page, 'reduced-' + panel, false);
    }
  }, { executablePath: edge });
});

test('Edge fits the native search and wheel, preserves key bindings and follows live preferences', { timeout: 60000 }, async () => {
  await withHeadlessPage(async page => {
    const { evaluate, send, setViewport, navigate } = page;
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: '(' + bridge + ")(true);localStorage.setItem('omni-ui-motion','off');",
    });
    const fit = async width => {
      const height = await evaluate('fitHeight');
      assert.ok(height >= 218 && height <= 490);
      await setViewport(width, height);
    };
    await setViewport(660, 265);
    await navigate('/apps/desktop/src/quick-panel.html#search');
    assert.ok(await evaluate("document.activeElement.matches('.qs-input')"));
    for (const theme of themes) {
      await evaluate("setTheme('" + theme + "');query('')");
      await fit(660);
      assert.equal(await evaluate("getComputedStyle($('#quickRoot')).colorScheme"), theme === 'low' ? 'dark' : 'light');
      await check(page, 'quick-start-' + theme);
      await evaluate("query('黑海岸')");
      await fit(660);
      assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.qs-group-head'),h=>h.textContent)"), ['软件2', '文件8']);
      await check(page, 'quick-results-' + theme);
      await key(page, 'ArrowDown', 40);
      assert.ok(await evaluate("$('.qs-input').getAttribute('aria-activedescendant')===$('.qs-item.focus').id"));
      assert.ok(await evaluate("getComputedStyle($('.qs-bar'),'::after').outlineStyle==='solid'"));
      await key(page, 'Enter', 13, 8);
      assert.deepEqual(await evaluate('calls.at(-1)'), ['open', { id: 'r1', reveal: true }]);
      await key(page, 'u', 85, 2);
      assert.equal(await evaluate("$('.qs-input').value"), '');
      await evaluate("query('2 GB 转 MB')");
      await fit(660);
      await key(page, 'Enter', 13);
      assert.ok(await evaluate("$('.qs-result.copied')?.textContent.includes('2048 MB')"));
      await check(page, 'quick-math-' + theme);
    }
    await evaluate("query('单项')");
    await fit(660);
    assert.ok(await evaluate("$('.qs-list').scrollHeight<=$('.qs-list').clientHeight+1"));
    await check(page, 'quick-single');
    await setViewport(390, 265);
    for (const [name, text] of [['empty', '无匹配'], ['error', '失败'], ['wrap', '黑海岸']]) {
      await evaluate("query('" + text + "')");
      await fit(390);
      await check(page, 'quick-narrow-' + name);
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 170, y: 140, deltaX: 0, deltaY: 380 });
    await evaluate('new Promise(resolve=>{let n=0;function tick(){if(++n>60||document.querySelector(".qs-item.focus").id!==document.querySelector(".qs-item").id)resolve(true);else requestAnimationFrame(tick)}tick()})');
    assert.ok(await evaluate("$('.qs-list').scrollTop>0 && $('.qs-item.focus')!==$('.qs-item') && document.activeElement===$('.qs-input')"));
    await key(page, 'ArrowDown', 40);
    await check(page, 'quick-scroll');
    await key(page, 'Escape', 27);
    assert.deepEqual(await evaluate('calls.at(-1).slice(0,1)'), ['close']);
    await setViewport(430, 430);
    await navigate('/apps/desktop/src/quick-panel.html?mode=wheel#wheel');
    assert.equal(await evaluate('document.querySelectorAll(".qs-spoke").length'), 8);
    await key(page, 'ArrowRight', 39);
    assert.ok(await evaluate("document.activeElement.matches('.qs-spoke:focus-visible')"));
    for (const theme of themes) {
      await evaluate("setTheme('" + theme + "')");
      await check(page, 'wheel-' + theme);
    }
    await key(page, '3', 51);
    assert.deepEqual(await evaluate('calls.at(-1)'), ['slot', { index: 2 }]);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await evaluate("document.documentElement.dataset.motion='full'");
    await check(page, 'wheel-reduced', false);
  }, { executablePath: edge });
});
