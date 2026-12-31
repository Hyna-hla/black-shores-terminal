import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { listCharacters } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';
import { actorBundle } from '../tools/lib/stage-atlas.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = file => readFileSync(join(root, 'apps/desktop/src', file), 'utf8');
const host = src('arcade-v38.js');
const window = {};
runInNewContext(src('arcade-gallery.js'), { window });
const gallery = window.ArcadeGallery;
const pier = [...host.match(/const PIER = \[([\s\S]*?)\n  \];/)[1].matchAll(/\['(\w+)'\s*,/g)].map(m => m[1]);
const modes = [...host.match(/const MODES = \[([\s\S]*?)\n  \];/)[1].matchAll(/\bid:\s*'(\w+)'/g)].map(m => m[1]);

test('every cabinet has a four-stop palette and self-contained stage and tile art', () => {
  assert.deepEqual(Object.keys(gallery).sort(), ['cover', 'icon', 'info', 'markup', 'sky']);
  for (const id of ['cabin','wall60','catomino','breeze','zombie','pizza','spaceport','sisyphus','frontier']) {
    assert.ok(pier.includes(id), id);
  }
  const ids = [...modes, ...pier];
  assert.deepEqual([...ids].sort(), Object.keys(gallery.sky).sort());
  assert.deepEqual([...ids].sort(), Object.keys(gallery.info).sort());
  const seen = new Set();
  ids.forEach((id, i) => {
    const colors = gallery.sky[id];
    assert.equal(new Set(colors).size, 4, id);
    assert.equal(colors.length, 4, id);
    colors.forEach(c => assert.match(c, /^#[\da-f]{6}$/i, id));
    assert.ok(gallery.info[id][0] && gallery.info[id][1], id);
    // Exhibits may also be mounted behind the lobby, including two large copies.
    for (const large of [true,false,true,false]) {
      const art = gallery.cover(id, i, large);
      assert.doesNotMatch(art, /undefined|NaN|Infinity/, id);
      assert.match(art, /class="ar-cover"/, id);
      if (['tavern','overdrive'].includes(id)) {
        assert.match(art, /^<img .*src="\.\.\/vendor\/pier\/[\w-]+\.(?:jpg|png)"/);
        continue;
      }
      assert.match(art, /^<svg [\s\S]+<\/svg>$/, id);
      const local = [...art.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
      assert.ok(local.length && /Gradient /.test(art), id);
      for (const key of local) {
        assert.ok(!seen.has(key), 'duplicate SVG id ' + key);
        seen.add(key);
      }
      for (const match of art.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) {
        assert.ok(local.includes(match[1]), id + ' references missing #' + match[1]);
      }
    }
  });
});

test('lobby mounts the host controls, labeled drawers and native save dialog', () => {
  const html = gallery.markup;
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  const required = 'v38aHeadSub v38aRunTabs v38aPierStatus v38aBtnPierPause v38aBtnStageBg arShowPose arIdentity arPortrait v38aHeroTag arEndPose arPickHint arTip v38aPoseTag v38aBFeats v38aTalentPill arSections tsArcadeHall arFiles v38aHeadTitle v38aBtnClose v38aBtnBack v38aBtnAudio v38aBtnJuice v38aCrysCount v38aLobbyPane v38aLobbyCv arStudioArt v38aBSub v38aBTitle arSynopsis v38aBRec arRules v38aBOpts v38aBtnGo arSetup arPetCats arCast arSceneTools v38aModeDeck v38aPierStrip v38aStudio3dStrip arShade arDrawer arDrawerName arKitTabs arKitBody arPair arCrewInfo v38aHeroBar v38aWeaponStrip v38aBlessBar v38aPoseBar v38aBCtrl arDismiss arDone';
  for (const id of required.split(' ')) assert.ok(ids.includes(id), id);
  for (const key of ['action','workshop','studio3d']) assert.ok(html.includes('data-section="' + key + '"'));
  for (const page of ['crew','loadout','poses','guide']) assert.ok(html.includes('data-body="' + page + '"'));
  assert.match(html, /id="arDrawer" role="dialog" aria-modal="true" aria-labelledby="arDrawerName"/);
  const files = src('arcade-files.js');
  assert.match(files, /createElement\('dialog'\)/);
  assert.match(files, /modal\.showModal\(\)/);
  assert.match(files, /aria-labelledby','arcadeFilesTitle/);
  for (const id of ['arcadeFilesDialog','afCount','afGames','afSync','afPath','afReview']) assert.ok(files.includes(id));
  for (const op of ['close','export','pick','previous','choose','sync','stop']) assert.ok(files.includes('data-op="' + op + '"'));
  assert.match(files, /role="status" aria-live="polite"/);
});

test('both surfaces support keyboard focus and both motion preferences', () => {
  for (const file of ['arcade-gallery.css','arcade-files.css']) {
    const css = src(file);
    assert.match(css, /prefers-reduced-motion:\s*reduce\b/);
    assert.match(css, /html\[data-motion=["']?off["']?\]/);
    assert.match(css, /:focus-visible/);
  }
});

// Set ARCADE_LOBBY_SHOTS to a temporary directory to retain the PNGs for visual review.
const shots = process.env.ARCADE_LOBBY_SHOTS;
const edge = ['PROGRAMFILES(X86)','PROGRAMFILES','LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(p => existsSync(p));

async function mount({ navigate, evaluate }) {
  // Serve original assets even while desktop-app.test.mjs is rebuilding vendor/.
  await navigate('/assets/actors/pixel-cast.json');
  const settings = src('settings.html');
  const styles = [...settings.matchAll(/<link rel="stylesheet" href="\.\/([^"]+)"/g)]
    .map(m => '<link rel="stylesheet" href="/apps/desktop/src/' + m[1] + '">').join('');
  const shell = '<!doctype html><html lang="zh-CN" data-theme="qinglan" data-motion="off"><head>' +
    settings.match(/<meta http-equiv="Content-Security-Policy"[^>]+>/)[0] +
    '<link rel="icon" href="data:,">' + settings.match(/<style>[\s\S]*?<\/style>/)[0] + styles +
    '</head><body><div class="app" hidden><nav id="mainNav"></nav><div id="shoreMorePanel"></div>' +
    '<div id="shoreTools"></div><span id="partnerName"></span></div></body></html>';
  await evaluate('document.open(); document.write(' + JSON.stringify(shell) + '); document.close(); true');
  await evaluate("document.readyState === 'complete' || new Promise(done=>addEventListener('load',()=>done(true),{once:true}))");
  await evaluate(actorBundle(root).program);
  const paths = Object.fromEntries(listCharacters().map(c => [c.id, '/' + c.packRelPath]));
  await evaluate('window.packs = ' + JSON.stringify(paths));
  await evaluate('(' + installFixture.toString() + ')()');
  await evaluate('window.layoutIssues = ' + layoutIssues.toString() + '; true');
  for (const file of ['arcade-gallery','arcade-progress','arcade-archive','arcade-files','tide-abyss',
    'tide-order','tide-camera','tide-combat','arcade-v38','shore-craft']) {
    const code = src(file + '.js').replaceAll('../vendor/pier/tavern-cover.jpg','/assets/atlas/pier/tavern-cover.jpg')
      .replaceAll('../vendor/pier/overdrive-cover.png','/games/overdrive/assets/key-art.png');
    await evaluate(code + '\n//# sourceURL=' + file + '.js');
  }
  await evaluate("ShoreArcadeV38.openOverlay('survivor')");
  await evaluate("Promise.all([...document.images].filter(i=>i.hasAttribute('src')).map(i=>i.decode())).then(()=>true)");
}

async function installFixture() {
  window.$ = selector => document.querySelector(selector);
  window.events = [];
  window.connected = false;
  const portraits = {};
  await Promise.all(IslandActors.roster.map(async ({id}) => {
    if (!packs[id]) return;
    const {layers} = await (await fetch(packs[id])).json();
    portraits[id] = layers.flat || layers.face;
  }));
  window.settingsAPI = {
    getPortrait: id => portraits[id],
    async arcadeFiles(op, payload) {
      events.push([op,payload]);
      if (op === 'status') return {folder:connected ? 'D:\\OneDrive\\黑海岸\\游乐场' : '', device:'1b67', prior:1798492512000};
      if (op === 'sync' && payload.choice) return {kind:'same'};
      if (op === 'sync') return {kind:'conflict', revision:'demo', options:[
        {id:'other',device:'96ab',savedAt:1798560960000,items:['arena','breeze','road','shelf']},
        {id:'third',device:'4fde',savedAt:1798492512000,items:['arena','road']}
      ]};
      throw Error('Unexpected IPC: ' + op);
    }
  };
  window.ShoreRetention = {
    getState: () => ({crystals:12680, unlockedBlessings:['b_aegis'], arcadeClears:3}),
    hasCrown: id => ['shorekeeper','lily','mornye','hutao','si','cinderella'].includes(id)
  };
  localStorage.setItem('black-shores.arcade.v38.1', JSON.stringify({bests:{survivor:28160}}));
  localStorage.setItem('shore.hall.bookmarks.1', '["breeze"]');
  localStorage.setItem('black-shores.pier.road.1','{"best":7}');
  localStorage.setItem('black-shores.pier.breeze.1','{"tide":2,"prosperity":681}');
}

// Run in the browser. Include the selection and the viewport in failures from the width sweep.
function layoutIssues() {
  const issues = [];
  const rect = el => el.getBoundingClientRect();
  const active = $('.ar-deck:not([hidden]) [aria-pressed=true]');
  const report = reason => issues.push(innerWidth + '×' + innerHeight + ' ' + active.dataset.game + ' ' + reason);
  const viewport = {left:0,top:0,right:innerWidth,bottom:innerHeight};
  function inside(el, bounds, label, inset = 0) {
    const r = rect(el);
    if (!r.width || !r.height || r.left < bounds.left + inset - 1 || r.right > bounds.right - inset + 1 ||
        r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1) report(label);
  }
  const top = rect($('.ar-top'));
  for (const selector of ['.ar-top-left','#arSections','.ar-top-right']) inside($(selector),top,selector);
  if (rect($('.ar-top-left')).right > rect($('#arSections')).left ||
      rect($('#arSections')).right > rect($('.ar-top-right')).left) report('navigation overlaps');
  const scene = rect($('.ar-scene'));
  let bottom = scene.top;
  for (const block of document.querySelectorAll('.ar-info > :not([hidden])')) {
    inside(block,scene,block.id || block.className);
    if (rect(block).top < bottom - 1) report('overlapping copy ' + block.id);
    if (block.scrollWidth > block.clientWidth + 2) report('overflowing copy ' + (block.id || block.className));
    bottom = rect(block).bottom;
  }
  const deck = active.parentElement;
  inside(deck,viewport,'deck');
  inside(active,rect(deck),'selection outside the rail',parseFloat(getComputedStyle(deck).paddingLeft));
  for (const label of deck.querySelectorAll('b,small,.ar-3d-tag')) {
    inside(label,rect(label.parentElement),'clipped ' + label.textContent);
    if (label.scrollWidth > label.clientWidth + 1) report('overflowing label ' + label.textContent);
  }
  if (!$('#arShade').hidden) {
    const drawer = rect($('#arDrawer'));
    inside($('#arDrawer'),viewport,'drawer');
    for (const s of ['#arDismiss','#arKitBody','#arDone']) inside($(s),drawer,s);
    if ($('#arKitBody').scrollWidth > $('#arKitBody').clientWidth + 1) report('wide drawer content');
    for (const kbd of document.querySelectorAll('#v38aBCtrl kbd')) {
      if (kbd.offsetWidth && rect(kbd).right > rect(kbd.nextElementSibling).left) report('overlapping keys');
    }
  }
  const modal = $('#arcadeFilesDialog');
  if (modal.open) {
    inside(modal,viewport,'save panel');
    for (const el of modal.children) inside(el,rect(modal),'save ' + el.tagName);
    if ($('.af-content').scrollWidth > $('.af-content').clientWidth + 1) report('wide save content');
  }
  return issues;
}

if (edge || shots || process.platform === 'win32') test('headless Edge renders the live lobby, equipment, guide and conflict review', {timeout:90000}, async () => {
  assert.ok(edge, 'Microsoft Edge is required to capture the lobby');
  if (shots) mkdirSync(shots, {recursive:true});
  await withHeadlessPage(async page => {
    const {evaluate:e, send, setViewport, logs} = page;
    await mount(page);
    const click = selector => e("$(" + JSON.stringify(selector) + ").click()");
    const select = id => click('.ar-deck [data-game=' + id + ']');
    const key = async key => {
      for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type, key, code:key});
    };
    const settle = () => e('new Promise(done => requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
    const shot = async name => {
      await settle();
      assert.deepEqual(await e('layoutIssues()'), [], name);
      const png = await page.screenshot();
      assert.ok(png.length > 10000, name);
      if (shots) writeFileSync(join(shots, png.readUInt32BE(16) + '-' + name + '.png'), png);
    };
    const checkStill = async () => {
      await settle();
      assert.deepEqual(await e(`['#v38aBtnGo','.ar-deck button.active','.ar-deck .ar-cover',
        '#arKitTabs button','#arcadeFilesDialog [data-op=close]'].filter(sel=>{
          const style = getComputedStyle($(sel));
          return style.transform !== 'none' || style.animationName !== 'none' || style.transitionDuration !== '0s';
        })`), []);
      assert.equal(await e("getComputedStyle($('#arKitTabs button'),'::after').transitionDuration"),'0s');
    };
    await e("document.fonts.ready.then(()=>true)");
    assert.deepEqual(await e("Object.keys(ArcadeFiles).sort()"), ['checkpoint','open','updateBadge']);
    assert.deepEqual(await e("[...document.querySelectorAll('.ar-deck [data-game]')].map(b=>b.dataset.game).sort()"),
      [...modes,...pier].sort());
    await e("document.activeElement.blur()");
    await shot('action');
    await e("$('#arSetup').focus(); $('#arSetup').click()");
    assert.equal(await e("$('#arDrawer').contains(document.activeElement) && $('.ar-rails').inert"),true);
    await shot('crew');
    await click('[data-kit=loadout]');
    await shot('loadout');
    await checkStill();
    await click('#arDone');
    assert.equal(await e("document.activeElement.id"),'arSetup');
    await click('#arSections [data-section=workshop]');
    await shot('workshop');
    for (const id of ['spaceport','sisyphus','frontier']) {
      await select(id);
      await shot(id);
    }
    await click('#arSections [data-section=studio3d]');
    for (const id of ['cabin','wall60','catomino','breeze','zombie','pizza']) {
      await select(id);
      await shot(id);
    }
    await e("$('#arRules').focus(); $('#arRules').click()");
    await shot('guide');
    await key('Escape');
    assert.equal(await e("document.activeElement.id"),'arRules');
    await e("$('#arFiles').focus(); $('#arFiles').click()");
    assert.equal(await e("$('#arcadeFilesDialog').matches(':modal') && document.activeElement.dataset.op"),'close');
    await shot('files');
    await key('Escape');
    assert.equal(await e("ShoreArcadeV38.isOpen() && document.activeElement.id"),'arFiles');
    // Delayed close events must not clear the review on a newly opened dialog.
    await e("window.connected=true; ArcadeFiles.open()");
    await shot('review');
    assert.equal(await e("document.activeElement.id"),'afReview');
    assert.equal(await e("$('#afReview').querySelectorAll('.af-meta').length"),3);
    assert.equal(await e("!!$('#arcadeFilesDialog footer.af-warn') && !!$('#afSync.af-connected')"),true);
    await key('Tab');
    assert.equal(await e("document.activeElement.matches('#afReview button:focus-visible')"),true);
    await click('#afReview .af-cancel');
    assert.equal(await e("$('#afReview').hidden && document.activeElement.dataset.op"),'close');
    assert.equal(await e("events.some(([op,p])=>op==='sync' && p.choice)"),false);
    await e("$('[data-op=sync]').focus(); $('[data-op=sync]').click()");
    await setViewport(1024,700);
    await shot('review');
    await click('#afReview button:nth-child(2)');
    assert.deepEqual(await e("events.filter(([op])=>op==='sync').at(-1).slice(1).map(p=>[p.choice,p.revision,!!p.data])"),
      [['other','demo',true]]);
    assert.equal(await e("$('#afReview').hidden && document.activeElement.dataset.op"),'sync');
    await click('[data-op=close]');
    assert.equal(await e("!$('#arcadeFilesDialog').open && document.activeElement.id"),'arFiles');
    await shot('pizza');
    await key('ArrowRight');
    await shot('cabin');
    assert.equal(await e("document.activeElement.dataset.game"),'cabin');
    assert.equal(await e("$('#v38aStudio3dStrip').scrollLeft"),0);
    await e("$('.ar-rail-step:last-child').focus(); $('.ar-rail-step:last-child').click()");
    await settle();
    assert.equal(await e("$('#v38aStudio3dStrip').scrollLeft > 0 && $('.ar-rail-step:last-child').disabled"),true);
    assert.equal(await e("document.activeElement.dataset.game"),'pizza');
    await key('ArrowLeft');
    assert.equal(await e("document.activeElement.dataset.game"),'pizza');
    await key('ArrowLeft');
    assert.equal(await e("document.activeElement.dataset.game"),'zombie');
    await shot('zombie');
    await click('#arSections [data-section=workshop]');
    await shot('workshop');
    await select('tavern');
    await shot('workshop-start');
    await click('#arRules');
    await settle();
    assert.equal(await e("$('#arKitBody').scrollHeight > $('#arKitBody').clientHeight"),true);
    assert.deepEqual(await e("$('#arKitBody').scrollTop=10000; layoutIssues()"),[]);
    await click('#arDismiss');
    await click('#arSections [data-section=action]');
    await shot('action');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion', value:'reduce'}]});
    await e('delete document.documentElement.dataset.motion');
    await select('rhythm');
    await checkStill();
    // Exercise every title and option group on both ends of the supported range and at rail breakpoints.
    for (const [width,height] of [[1024,700],[820,700],[1020,700],[1280,720],[1440,900],[1920,1080]]) {
      await setViewport(width,height);
      const issues = await e(`(async () => {
        const issues = [];
        for (const tile of document.querySelectorAll('.ar-deck [data-game]')) {
          tile.click();
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          issues.push(...layoutIssues());
        }
        return issues;
      })()`);
      assert.deepEqual(issues, []);
    }
    assert.deepEqual(logs.filter(l=>l.startsWith('[exception]')),[]);
  }, {executablePath:edge, width:1440, height:900});
});
