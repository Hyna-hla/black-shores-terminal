import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script, runInNewContext } from 'node:vm';
import { listCharacters } from '@omni-bot-pet/roster';
import { actorBundle } from '../tools/lib/stage-atlas.mjs';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = name => readFileSync(join(root, 'apps/desktop/src', name), 'utf8');
const host = src('arcade-v38.js');
const modes = ['survivor', 'rhythm', 'spire', 'brawl', 'patrol'];
const studio = ['cabin', 'wall60', 'catomino', 'breeze', 'zombie', 'pizza'];

// Keep these probes inside the test copy. The production API has no extra entry points.
const instrument = code => host.replace(/\}\)\(\);\s*$/, () => code + '\n})();');

test('arcade host parses and preserves game registration, save keys and public method arities', () => {
  new Script(host, {filename:'arcade-v38.js'});
  const window = {settingsAPI:{}, addEventListener() {}};
  const env = {window, Path2D:class {}, performance, matchMedia:() => ({matches:false})};
  runInNewContext(src('arcade-gallery.js'), env);
  runInNewContext(instrument('window.keys = [SAVE_KEY, PIER_CHANNEL, PIER, [...STUDIO3D_KEYS]];'), env);
  const [save, channel, pier, keys] = window.keys;
  assert.equal(save, 'black-shores.arcade.v38.1');
  assert.equal(channel, 'black-shores.pier.v1');
  assert.deepEqual([...keys], studio);
  // Cover every column (including title, description, artwork and order) without hashing JS whitespace.
  assert.equal(createHash('sha256').update(JSON.stringify(pier)).digest('hex'),
    '0c3eea9667a3fb32442e057c94fd6113f3cc3b49f4dc49dcefb85a20798bb394');
  const api = window.ShoreArcadeV38;
  assert.deepEqual(Object.fromEntries(Object.entries(api).map(([name, fn]) => [name, fn.length])), {
    saveNames:0, savesIdle:0, rereadSaves:0, catalog:0, exhibits:0, openStudio3D:1,
    fromHall:2, openOverlay:0, closeOverlay:0, isOpen:0, back:0, launchMode:1,
    openPierGame:2, stopArena:0, finishRun:5, getState:0,
  });
  const catalog = [...api.catalog()];
  assert.deepEqual(catalog.filter(c => c.kind === 'studio3d').map(c => c.id), studio);
  assert.deepEqual(catalog.filter(c => c.kind === 'action').map(c => c.id).sort(),
    [...modes, 'tactics', 'harbor'].sort());
  assert.deepEqual(Object.keys(api.saveNames()), Array.from(pier, p => p[0]));
});

test('impact budgets bound concurrent bursts, invalid input, camera travel and hold duration', () => {
  const window = {settingsAPI:{}, addEventListener() {}};
  const media = {matches:false};
  window.matchMedia = () => media;
  const document = {documentElement:{dataset:{}}};
  let now = 100;
  runInNewContext(instrument(`
    els = {arenaPane:{toggleAttribute(){}}, comboPill:{style:{}}};
    window.fx = {
      start(mode){ gs = {mode}; syncArenaMotion(gs); },
      toggle(){ juiceOn = !juiceOn; syncArenaMotion(gs); },
      sync(){ syncArenaMotion(gs); },
      fireJuice, addPopup,
      snapshot(phase) {
        shakeT = phase;
        return { trauma, stopUntil, offset:cameraOffset(gs), n:sparks.length, labels:popups.length,
          cuts:slashBursts.length, finite:sparks.every(p => [p.x,p.y,p.vx,p.vy,p.t,p.d,p.s].every(Number.isFinite)) };
      },
    };`), {window, document, Path2D:class {}, matchMedia:() => media, performance:{now:() => now}});
  const fx = window.fx;
  for (const mode of modes) {
    fx.start(mode);
    fx.fireJuice(NaN, 40, 0, 0, '#fff', 1);
    fx.fireJuice(1, Infinity, 0, 0, '#fff', 999);
    fx.fireJuice(1, 40, NaN, 0, '#fff', 1);
    assert.equal(fx.snapshot(0).n, 0);
    for (let i = 0; i < 250; i++) {
      fx.fireJuice(8, 9000, 150, 120, '#ffe4a0', 1e7, 0.4);
      fx.addPopup('hit', 100, 100);
    }
    const s = fx.snapshot(0);
    assert.ok(s.finite && s.n > 0 && s.n <= 112 && s.cuts > 0 && s.cuts <= 12 && s.labels <= 16);
    assert.equal(s.trauma, mode === 'rhythm' ? 0 : 1);
    assert.equal(s.stopUntil, mode === 'rhythm' ? 0 : now + 70);
    for (let i = 0; i < 80; i++) {
      const [x, y] = fx.snapshot(i / 8).offset;
      assert.ok(Math.abs(x) <= 5 && Math.abs(y) <= 3);
    }
    now += 30;
    fx.fireJuice(0.5, 10);
    assert.equal(fx.snapshot(0).stopUntil, s.stopUntil);
    const quiet = () => {
      fx.fireJuice(1, 50, 0, 0, '#fff', 10, 1);
      const q = fx.snapshot(1);
      assert.deepEqual([q.trauma, q.stopUntil, q.n, q.cuts, ...q.offset], [0,0,0,0,0,0]);
    };
    fx.toggle(); quiet(); fx.toggle();
    media.matches = true; fx.sync(); quiet();
    media.matches = false; document.documentElement.dataset.motion = 'off'; fx.sync(); quiet();
    delete document.documentElement.dataset.motion; fx.sync();
  }
});

// ARCADE_FEEL_SHOTS optionally retains the PNGs outside the checkout for visual review.
const shots = process.env.ARCADE_FEEL_SHOTS;
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);

async function mount({navigate, evaluate:e}) {
  // Read source assets directly. desktop-app.test.mjs may be staging vendor/ concurrently.
  await navigate('/assets/actors/pixel-cast.json');
  const settings = src('settings.html');
  const links = [...settings.matchAll(/<link rel="stylesheet" href="\.\/([^"]+)"/g)]
    .map(([,p]) => '<link rel="stylesheet" href="/apps/desktop/src/' + p + '">').join('');
  const shell = '<!doctype html><html lang="zh-CN" data-theme="qinglan"><head>' +
    settings.match(/<meta http-equiv="Content-Security-Policy"[^>]+>/)[0] +
    '<link rel="icon" href="data:,">' + settings.match(/<style>[\s\S]*?<\/style>/)[0] + links +
    '</head><body></body></html>';
  await e('document.open();document.write(' + JSON.stringify(shell) + ');document.close();true');
  await e("document.readyState==='complete'||new Promise(ok=>addEventListener('load',()=>ok(true),{once:true}))");
  await e(actorBundle(root).program);
  // Actor URLs resolve beside pixel-cast.json. The host's dynamic styles resolve beside settings.html.
  await e("history.replaceState(null,'','/apps/desktop/src/settings.html')");
  const pack = listCharacters().find(c => c.id === 'shorekeeper');
  const {layers} = JSON.parse(readFileSync(join(root, pack.packRelPath), 'utf8'));
  await e('window.portrait=' + JSON.stringify(layers.flat || layers.face) + ';true');
  await e('(' + install.toString() + ')()');
  const game = instrument(`
    window.state = () => gs;
    window.fx = () => [trauma, stopUntil, sparks.length, slashBursts.length, ghosts.length, ...cameraOffset(gs)];
    window.impact = fireJuice;
    window.readyArt = () => !!(actors.get('shorekeeper') && harborArt?.wardens && harborArt?.port);
    window.tower = {spJump,spShield};
  `);
  for (const name of ['arcade-gallery', 'arcade-progress', 'arcade-archive', 'arcade-files', 'tide-order', 'tide-harbor', 'arcade-v38']) {
    const code = name === 'arcade-v38' ? game : src(name + '.js');
    await e(code.replaceAll('../vendor/pier/tavern-cover.jpg', '/assets/atlas/pier/tavern-cover.jpg')
      .replaceAll('../vendor/pier/overdrive-cover.png', '/games/overdrive/assets/key-art.png') + '\n//# sourceURL=' + name + '.js');
  }
  await e("ShoreArcadeV38.openOverlay('survivor',{characterId:'shorekeeper',autoLaunch:true})");
  await e("$('#v38aBtnAudio').click(); frame(); document.fonts.ready.then(()=>true)");
  assert.equal(await e('readyArt()'), true);
  await e('window.checkLayout=' + checkLayout.toString() + ';true');
}

function install() {
  window.$ = s => document.querySelector(s);
  window.settingsAPI = {getPortrait:id => id === 'shorekeeper' ? portrait : null};
  window.errors = [];
  addEventListener('error', e => errors.push(e.message || e.target.href || e.target.src || e.target.tagName), true);
  addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  // Advance the real RAF callbacks on a deterministic clock. No substitute renderer or simulation.
  const queue = new Map();
  let id = 0, now = 100;
  performance.now = () => now;
  window.requestAnimationFrame = fn => { queue.set(++id, fn); return id; };
  window.cancelAnimationFrame = id => queue.delete(id);
  window.frame = (n = 1, dt = 1/60) => {
    for (let i = 0; i < n; i++) {
      now += dt * 1000;
      const batch = [...queue.values()];
      queue.clear();
      for (const fn of batch) fn(now);
    }
  };
  window.key = (key, down = true) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {key, bubbles:true, cancelable:true}));
  window.tap = k => { key(k); key(k, false); };
  window.hitNext = (offset = 0) => {
    const n = state().notes.find(n => !n.hit);
    const at = n.t + offset;
    while (state().t + 0.04 < at) frame(1, 0.04);
    if (state().t < at) frame(1, at - state().t);
    const k = ['d', 'f', ' '][n.lane];
    key(k);
    if (n.kind === 'hold') while (state().t < n.endT - 0.035) frame(1, 0.021);
    key(k, false);
  };
}

function checkLayout() {
  const issues = [];
  const rect = el => el.getBoundingClientRect();
  for (const root of document.querySelectorAll('.v38a-hud,.v38a-meters,.v38a-mhead,.v38a-sbox,.v38a-foot,.v38a-bag-card,.v38a-bag-info,.v38a-bag-actions')) {
    if (!root.offsetWidth) continue;
    const box = rect(root);
    let end = -1;
    if (root.scrollWidth > root.clientWidth + 2 || root.scrollHeight > root.clientHeight + 2) issues.push(root.className + ' overflow');
    for (const c of root.children) {
      if (!c.offsetWidth) continue;
      const r = rect(c);
      if (r.left < box.left - 1 || r.top < box.top - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1) issues.push(c.id + ' outside ' + root.className);
      if (!root.matches('.v38a-bag-card') && r.left < end - 1) issues.push('overlap ' + c.id);
      if (root.matches('.v38a-mhead') && c.scrollWidth > c.clientWidth + 1) issues.push('clipped ' + c.id);
      end = r.right;
    }
  }
  const cv = $('#v38aGameCv');
  if (cv.width !== Math.round(cv.clientWidth * devicePixelRatio) || cv.height !== Math.round(cv.clientHeight * devicePixelRatio)) issues.push('canvas size');
  const thumbnail = document.createElement('canvas');
  thumbnail.width = 32;
  thumbnail.height = 16;
  const ctx = thumbnail.getContext('2d');
  ctx.drawImage(cv, 0, 0, 32, 16);
  const pixels = new Uint32Array(ctx.getImageData(0, 0, 32, 16).data.buffer);
  if (new Set(pixels).size < 12) issues.push('empty arena');
  if (/NaN|Infinity|undefined/.test($('.v38a-hud').innerText)) issues.push('HUD value');
  for (const fill of document.querySelectorAll('.v38a-meter:not([hidden]) .v38a-fill')) {
    const pct = parseFloat(fill.style.width);
    if (!(pct >= 0 && pct <= 100)) issues.push(fill.id + ' invalid gauge');
  }
  return issues;
}

function climb() {
  const floors = [0], st = state();
  for (let k = 0; !st.settled && k < 1500; k++) {
    if (st.meteors.some(m => m.side === st.side && m.warn > 0)) tap('a');
    if (!st.shot && $('#v38aBtnSpireShot').classList.contains('pulse')) {
      const height = tower.spJump(st, st.t + 0.08), shield = tower.spShield(st, st.t + 0.16);
      if (height < 0.55 || (shield !== null && Math.abs(shield) < 0.3 && st.fever < 100)) throw Error('unsafe tower cue');
      tap(' ');
    }
    const before = st.floor;
    frame();
    if (st.floor !== before) floors.push(st.floor);
  }
  return {floors, hearts:st.hearts, settled:st.settled};
}

if (edge || shots || process.platform === 'win32') test('headless Edge plays and captures the five built-in arenas', {timeout:90000}, async t => {
  assert.ok(edge, 'Microsoft Edge is required for arena captures');
  if (shots) mkdirSync(shots, {recursive:true});
  await withHeadlessPage(async page => {
    const {evaluate:e, send, setViewport, logs} = page;
    const motionPreference = value => send('Emulation.setEmulatedMedia', {
      features:[{name:'prefers-reduced-motion', value}],
    });
    await motionPreference('no-preference');
    await mount(page);
    const play = async mode => {
      await e(`ShoreArcadeV38.launchMode('${mode}')`);
      assert.equal(await e('frame();ShoreArcadeV38.getState().runningMode'), mode);
    };
    const shot = async name => {
      assert.deepEqual(await e('checkLayout()'), [], name);
      assert.deepEqual(await e('errors'), [], name);
      const png = await page.screenshot();
      assert.ok(png.length > 30000, name + ' unexpectedly blank');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], await e('[innerWidth,innerHeight]'));
      if (shots) writeFileSync(join(shots, name + '.png'), png);
    };
    const point = selector => e(`(()=>{const r=$('${selector}').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    const mouse = (type, p, buttons) => send('Input.dispatchMouseEvent', {
      type, ...p, button:'left', buttons, clickCount:type === 'mouseMoved' ? 0 : 1,
    });

    await t.test('survivor earns the first evolution, hits a boss and respects the perspective floor', async () => {
      await e(`const field = state(), cv = $('#v38aGameCv');
        field.shards.push({x:field.x, y:field.y-18, v:4}); frame();
        $('[data-pk="0"]').click(); frame(20);
        field.t=13; field.spawnCd=0; frame();
        const boss = field.foes.find(f=>f.boss);
        boss.x = cv.clientWidth * 0.67; boss.y = cv.clientHeight * 0.71;
        field.pylon.prog = 64;
        field.shards.push({x:cv.clientWidth*0.18,y:cv.clientHeight*0.67,v:1},
          {x:cv.clientWidth*0.77,y:cv.clientHeight*0.84,v:5});
        field.aimX=boss.x; field.aimY=boss.y-46; tap('j'); frame(4)`);
      assert.deepEqual(await e('[field.mobiusEvo,field.lv,field.xpNeed,boss.hp,field.jCuts.length]'), [true,2,8,576,1]);
      await shot('survivor');
      assert.equal(await e(`key('w'); frame(40); key('w',false);
        [field,field.pylon,...field.foes].every(f=>f.y>=cv.clientHeight*0.55)`), true);
    });

    await t.test('rhythm keeps its beat through EARLY, LATE, fever and held clashes', async () => {
      await play('rhythm');
      assert.match(await e('hitNext(-0.132); frame(4); state().judgement.detail'), /EARLY\s+132 ms/);
      await shot('rhythm-early');
      assert.match(await e('hitNext(0.121); frame(3); state().judgement.detail'), /LATE\s+121 ms/);
      assert.equal(await e('for(let i=0;i<20 && state().combo<15;i++) hitNext();state().combo>=15'), true);
      assert.equal(await e('frame(2);state().eclipse>0 && state().eclipse<1'), true);
      await e(`for(let i=0;i<12 && state().notes.find(n=>!n.hit).kind!=='hold';i++) hitNext();
        const hold=state().notes.find(n=>!n.hit);
        while (state().t<hold.t) frame(1,0.02)`);
      const button = await point('#v38aFootControls button:nth-child(2)');
      await mouse('mousePressed', button, 1);
      const start = await e('state().t');
      const offsets = await e('Array.from({length:12},()=>{frame();return state().heroYOff})');
      assert.ok(offsets[0] < 0 && new Set(offsets).size === 1, 'held clash should keep a steady stance');
      assert.ok(Math.abs((await e('state().t')) - start - 0.2) < 1e-6);
      assert.deepEqual(await e('[state().judgement.grade,state().eclipse,fx()[0],fx()[1],fx()[4]]'), ['CLASH',1,0,0,0]);
      await shot('rhythm');
      await e('frame(25)');
      await mouse('mouseReleased', button, 0);
      assert.equal(await e('hold.hit && state().holdPointer == null && state().hp===100'), true);
    });

    await t.test('spire draws the meteor and wall trail, then climbs all twelve floors from live cues', async () => {
      await play('spire');
      await e("frame(28);tap(' ');frame(24)");
      assert.equal(await e('state().floor'), 1);
      await shot('spire-landing');
      await e("frame(65,0.04);tap('d');frame(9)");
      assert.equal(await e('state().meteors[0].warn>0 && fx()[4]>0 && fx()[4]<=6'), true);
      await shot('spire');
      await play('spire');
      assert.deepEqual(await e('(' + climb.toString() + ')()'), {
        floors:Array.from({length:13}, (_, i) => i), hearts:3, settled:true,
      });
      assert.match(await e("$('#v38aClockTxt').textContent"), /^12F/);
      await play('spire');
      assert.equal(await e("tap(' ');frame(15);state().hearts"), 2);
    });

    await t.test('brawl previews real pointer drops, rejects invalid rotations and keeps drafts local', async () => {
      await play('brawl');
      const spare = await point('[data-gear="4"]'), slot = await point('[data-slot="17"]');
      const gear = 'state().items.map(({uid,gx,gy,r})=>[uid,gx,gy,r])';
      const initial = await e(gear);
      await mouse('mousePressed', spare, 1);
      await mouse('mouseMoved', slot, 1);
      assert.deepEqual(await e(gear), initial);
      assert.match(await e("$('#v38aBagHint').innerText"), /×1\.80/);
      await shot('brawl');
      await mouse('mouseReleased', slot, 0);
      const placed = await e(gear);
      assert.deepEqual(placed.at(-1), [4,2,3,0]);
      assert.equal(await e('state().synMult'), 1.8);
      const second = await point('[data-slot="18"]'), corner = await point('[data-slot="4"]');
      await mouse('mousePressed', second, 1);
      await mouse('mouseMoved', corner, 1);
      await e("tap('r')");
      await mouse('mouseReleased', corner, 0);
      assert.deepEqual(await e(gear), placed);
      assert.match(await e("$('#v38aBagHint').innerText"), /超出星盘/);
      await e("$('#v38aBagGrid').children[1].click()");
      assert.deepEqual(await e(gear), placed);
      assert.match(await e("$('#v38aBagHint').innerText"), /格位重叠/);
      await e("$('#v38aBagGrid').children[4].click()");
      assert.deepEqual((await e(gear)).at(-1), [4,4,0,1]);
      await e("$('#v38aBtnBagFight').click();frame(56)");
      assert.equal(await e("state().phase==='fight' && state().activeGear.length===4"), true);
      await shot('brawl-fight');
      await e("frame(140,0.04);$('[data-bg]').click();frame()");
      assert.deepEqual(await e('[state().round,state().items.length,state().phase]'), [2,5,'prep']);
      await play('brawl');
      assert.deepEqual(await e(gear), initial);
    });

    await t.test('patrol renders the six trajectories, applies each crystal once and clears transient effects', async () => {
      await play('patrol');
      await e('frame(24)');
      assert.equal(await e('state().slashes.length'), 6);
      await shot('patrol');
      assert.deepEqual(await e('frame(12);[state().atkMult,state().pickups.length,state().crystals.length]'), [1.2,1,1]);
      await shot('patrol-pickup');
      await e("const run=state();run.x=run.crystals[0].x;run.y=run.crystals[0].y;tap('j');frame(26)");
      assert.deepEqual(await e('[run.maxHp,run.crystals.length,run.atkMult]'), [220,0,1.2]);
      await e('run.volleyCd=100; frame(60)');
      assert.equal(await e('run.recoil>0 && run.hp===194 && fx()[2]>0'), true);
      await e('run.x=80;frame(42)');
      assert.deepEqual(await e('[run.pickups.length,run.slashes.length,...fx().slice(2)]'), [0,0,0,0,0,0,0]);
    });

    await t.test('motion controls drop an in-flight impulse immediately, then real-time attenuation settles', async () => {
      await play('survivor');
      const quiet = [0,0,0,0,0,0,0];
      const burst = 'impact(1,70,110,100,"#ffeab4",24,0.3);';
      assert.equal(await e(burst + 'frame();fx()[0]>0 && fx()[2]>0'), true);
      assert.deepEqual(await e("$('#v38aBtnJuice').click();" + burst + 'fx()'), quiet);
      await e("$('#v38aBtnJuice').click();document.documentElement.dataset.motion='off';frame()");
      assert.deepEqual(await e(burst + 'fx()'), quiet);
      await motionPreference('reduce');
      await e('delete document.documentElement.dataset.motion;frame()');
      assert.deepEqual(await e(burst + 'fx()'), quiet);
      await motionPreference('no-preference');
      await e('frame();' + burst + 'frame(2);' + burst + 'frame(35)');
      assert.equal(await e('fx()[1] <= performance.now() && fx().every(Number.isFinite)'), true);
      assert.deepEqual(await e('[fx()[0],...fx().slice(2)]'), [0,0,0,0,0,0]);
    });

    await t.test('small HUD stays within the viewport and harbor relinquishes the canvas on mode change', async () => {
      await setViewport(820, 700);
      await play('harbor');
      assert.equal(await e("$('#v38ArcadeOverlay').hasAttribute('data-bell')"), true);
      for (const mode of modes) {
        await play(mode);
        assert.equal(await e("$('#v38ArcadeOverlay').hasAttribute('data-bell')"), false);
        assert.deepEqual(await e('checkLayout()'), [], mode);
      }
      assert.deepEqual(await e('errors'), []);
      assert.deepEqual(logs.filter(l => /^\[(exception|console.error)\]/.test(l)), []);
    });
  }, {executablePath:edge, width:1280, height:780});
});
