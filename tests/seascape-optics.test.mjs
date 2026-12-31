import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
const src = file => readFileSync(new URL('../apps/desktop/src/' + file, import.meta.url), 'utf8');
// Set SEASCAPE_SHOTS to an existing temporary directory to keep the review PNGs.
const shots = process.env.SEASCAPE_SHOTS;
const views = [
  ['qinglan', 1440, 900, 'qinglan', 'soft'],
  ['paper', 1440, 900, 'paper', 'soft'],
  ['low', 1440, 900, 'qinglan', 'low'],
  ['medium', 1024, 680, 'qinglan', 'soft'],
  ['narrow', 850, 600, 'qinglan', 'low'],
];

// The shared CDP launcher has no extraArgs option. Scope extra ANGLE flags to
// its one browser spawn and restore the built-in before the first page loads.
async function withSwiftShader(t, run) {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required');
  const spawn = childProcess.spawn;
  const launch = t.mock.method(childProcess, 'spawn', (exe, args, opts) => {
    if (!args?.includes('--headless=new')) return spawn(exe, args, opts);
    launch.mock.restore();
    syncBuiltinESMExports();
    return spawn(exe, ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...args], opts);
  });
  syncBuiltinESMExports();
  try {
    await withHeadlessPage(run, { width: 1440, height: 900, executablePath: edge });
  } finally {
    launch.mock.restore();
    syncBuiltinESMExports();
  }
}

// Use the shipping page, its full CSS cascade, point sprite, lighthouse paths
// and opening transport. No Electron session, audio playback or remote data.
async function mount() {
  const $ = selector => document.querySelector(selector);
  const root = document.documentElement, app = $('.app');
  const load = file => new Promise((resolve, reject) => {
    const node = document.createElement('script');
    node.src = file;
    node.onload = resolve;
    node.onerror = () => reject(Error('Cannot load ' + file));
    document.head.append(node);
  });
  window.settingsAPI = { onMusic() {}, music() {}, onHaven() {}, onChanged() {}, async haven() {} };
  localStorage.setItem('omni-ui-motion', 'off');
  localStorage.setItem('omni-ui-planet', 'standard');
  localStorage.setItem('shore-sky-light', 'dawn');
  localStorage.setItem('shore-sky-weather', 'clear');
  // Deliberately select the harbour route exercised by ShoreDawnGL, not ShoreCape.
  for (const file of ['tide-sky', 'tide-light', 'tide-harbor', 'tide-dawn-gl', 'tide-dawn', 'coast-radio'])
    await load('./' + file + '.js');
  for (const file of ['atlas', 'mobius-field', 'lettering']) await load('/assets/desktop/' + file + '.js');
  app.dataset.land = 'points';
  Shore.install({ announce() {} });
  const brand = $('.coastBrand img');
  brand.src = '/assets/shore/logo.svg';
  const portrait = '/tools/character-pipeline/work/shorekeeper/flat.png';
  $('#companion').style.cssText = 'display:block;width:100%;aspect-ratio:1;background:center/contain no-repeat url(' + portrait + ')';
  $('#mainFace').src = portrait;
  $('#mainPetName').textContent = '守岸人';
  $('#shoreLine').textContent = '今天的海面很平静。要一起去灯塔看看吗？';
  $('#spot').innerHTML = Shore.icon('scene') + '<span>晴空灯塔</span>' + Shore.icon('down');
  Lettering.render($('#partnerName'), '守岸人', { tier: 'name', size: 66, animate: false });
  $('#quickCast').innerHTML = ['shorekeeper', 'denia', 'changli', 'camellya', 'carlotta', 'chisa'].map((id, i) =>
    '<button aria-pressed="' + !i + '"><span class="face"><img alt="" src="/tools/character-pipeline/work/' +
    id + '/flat.png"></span></button>').join('');
  await brand.decode();
  await load('./haven-ui.js');
  await load('./seascape.js');
  await load('./particle-looks.js');
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
  async function waitFor(check) {
    const start = performance.now();
    while (!check()) {
      if (performance.now() - start > 12000) throw Error('Timeout waiting for ' + check);
      await frame();
    }
  }
  const coast = './landscapes/coast.png';
  $('#vista').style.backgroundImage = 'url("' + coast + '")';
  SeaParticles.scene(coast);
  await waitFor(() => SeaParticles.getStats().draws > 0 && !SeaParticles.getStats().pending);
  // Inspect only after the application has requested its opaque, unmultisampled buffer.
  const gl = $('#shorePoints').getContext('webgl2');
  const renderer = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  window.proof = { $, root, app, gl, frame, waitFor, async settle() { await frame(); await frame(); } };
  const attributes = gl.getContextAttributes();
  if (attributes.alpha || attributes.antialias) throw Error('Unexpected sea compositing or sampling mode');
  await document.fonts.ready;
  return renderer;
}

async function capture(page, name, width, height) {
  const png = await page.screenshot();
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
  assert.ok(png.length > 30000, 'Blank capture ' + name);
  if (shots) writeFileSync(join(shots, name + '.png'), png);
  return png;
}

// Check the actual linked program rather than accepting a silent CSS/2D fallback.
function inspectGL(canvas) {
  const gl = canvas.getContext('webgl2'), program = gl.getParameter(gl.CURRENT_PROGRAM);
  if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('No linked program on ' + canvas.id);
  const stages = gl.getAttachedShaders(program);
  if (stages.length !== 2 || stages.some(s => !gl.getShaderParameter(s, gl.COMPILE_STATUS)))
    throw Error(stages.map(s => gl.getShaderInfoLog(s)).join('\n'));
  return gl.getError();
}

function inspectPanel() {
  const { $ } = proof, panel = $('#orbitPalette');
  const bounds = el => el.getBoundingClientRect();
  const within = (r, outer) => r.x >= outer.x && r.y >= outer.y && r.right <= outer.right && r.bottom <= outer.bottom;
  const rect = bounds(panel);
  if (!panel.matches(':popover-open') || !within(rect, new DOMRect(0, 0, innerWidth, innerHeight)) ||
      panel.scrollHeight > panel.clientHeight + 1 || panel.scrollWidth > panel.clientWidth + 1)
    throw Error('Clipped panel ' + JSON.stringify(rect));
  for (const selector of ['.hero-l', '#petbox', '#careBubble', '.paren', '#bank', 'header.top', '.rail']) {
    const r = bounds($(selector));
    if (r.width && r.height && r.left < rect.right && r.top < rect.bottom && r.right > rect.left && r.bottom > rect.top)
      throw Error('Panel overlaps ' + selector + ' ' + JSON.stringify([r, rect]));
  }
  for (const button of [...panel.querySelectorAll('button'), $('#orbitLooks')]) {
    const r = bounds(button), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!r.width || !r.height || !button.contains(hit) || (button.id !== 'orbitLooks' && !within(r, rect)))
      throw Error('Hidden control ' + button.ariaLabel);
  }
  for (const group of panel.querySelectorAll('[role=group]')) {
    if (group.querySelectorAll('[aria-pressed=true]').length !== 1 ||
        group.querySelectorAll('button[tabindex="0"]').length !== 1) throw Error('Selection or tab stop missing');
  }
  const css = getComputedStyle(panel);
  if (css.backgroundImage !== 'none' || getComputedStyle($('#localWatch')).fontVariantNumeric !== 'tabular-nums')
    throw Error('Unexpected surface or numeral style');
  return css.backgroundColor;
}

// Measure the composited PNG. Reading a WebGL default framebuffer after
// presentation would instead inspect a cleared buffer on several drivers.
async function measure(png, coast = false) {
  const img = new Image();
  img.src = 'data:image/png;base64,' + png;
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight;
  const ctx = new OffscreenCanvas(w, h).getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  let samples = 0, white = 0, total = 0, step = 0, prev, sea = 0, sky = 0;
  const levels = new Set();
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++) {
      // Keep the mostly white navigation and paper card out of the coastal exposure probe.
      if (coast && (x < w*.46 || y < h*.24 || y > h*.63)) continue;
      samples++;
      const i = (y * w + x) * 4, r = data[i], g = data[i+1], b = data[i+2];
      const luma = (54*r + 183*g + 19*b) / 256;
      if (Math.min(r, g, b) >= 250) white++;
      total += luma;
      if (coast) continue;
      if (x > w * .04 && x < w * .21 && y < h * .35) {
        sum += luma;
        levels.add(Math.round(luma));
      }
      if (y < h * .25) sky += luma;
      if (y >= h * .75) sea += luma;
    }
    if (y < h * .35) {
      if (prev !== undefined) step = Math.max(step, Math.abs(sum - prev) / (w * .17));
      prev = sum;
    }
  }
  if (coast) return {white: white/samples, mean: total/samples};
  return { white: white/samples, mean: total/samples, sky: 4*sky/(w*h), sea: 4*sea/(w*h), levels: levels.size, step };
}

async function key(page, key) {
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', {type, key, code: key});
}

async function keyboard(page) {
  const e = page.evaluate;
  const press = name => key(page, name);
  await e("orbitLooks.focus()");
  await press('ArrowDown');
  await e("proof.waitFor(()=>orbitLooks.ariaExpanded==='true')");
  assert.equal(await e("document.activeElement.dataset.curve"), 'mobius');
  await press('ArrowRight');
  assert.deepEqual(await e("[document.activeElement.dataset.curve,document.activeElement.ariaPressed,ShorePlanet.getStats().shape]"),
    ['orbit', 'false', 'mobius']);
  assert.equal(await e("document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineWidth"), '2px');
  await press('Enter');
  await press('ArrowDown');
  await press('ArrowLeft');
  assert.equal(await e('orToneName.textContent'), '杏桃');
  await press('Home');
  await press('ArrowRight');
  await press('Enter');
  assert.deepEqual(await e("[ShorePlanet.getStats().shape,localStorage.getItem('shore-particle-shape'),localStorage.getItem('shore-particle-tone'),orToneName.textContent]"),
    ['orbit', 'orbit', '1', '鎏金']);
  await press('ArrowUp');
  await press('End');
  await press('Enter');
  await press('Escape');
  await e("proof.waitFor(()=>orbitLooks.ariaExpanded==='false')");
  assert.equal(await e('document.activeElement.id'), 'orbitLooks');
  await press('ArrowUp');
  await e("proof.waitFor(()=>orbitLooks.ariaExpanded==='true')");
  assert.equal(await e('document.activeElement.dataset.tone'), '1');
  await e("astroSvg.dataset.clock='active';proof.settle()");
  assert.equal(await e('orPNote.dataset.state'), 'focus');
  await e("delete astroSvg.dataset.clock;proof.root.dataset.planet='off';proof.settle()");
  assert.equal(await e('orPNote.dataset.state'), 'off');
  await e("proof.root.dataset.planet='standard';proof.settle()");
  assert.equal(await e('orPNote.dataset.state'), 'ready');
  await press('Home');
  await press('Enter');
  await press('ArrowUp');
  await press('Home');
  await press('Enter');
  await e("dispatchEvent(new Event('pet-page'));proof.settle()");
  assert.equal(await e("orbitPalette.matches(':popover-open')"), false);
}

async function seaLifecycle() {
  const { gl, app, root, frame, settle, waitFor } = proof;
  const stats = SeaParticles.getStats;
  const check = (ok, why) => { if (!ok) throw Error(why + ' ' + JSON.stringify(stats())); };
  const still = () => !stats().settling && !stats().pending;
  const texture = () => gl.getParameter(gl.TEXTURE_BINDING_2D);
  const first = texture();
  ShoreKinetics.setPref('motion', 'full');
  const draws = stats().draws;
  SeaParticles.scene('./landscapes/haven-day.png');
  await waitFor(() => stats().draws > draws);
  check(stats().settling && gl.isTexture(first), 'No live transition');
  const changes = [
    value => dispatchEvent(new Event(value ? 'blur' : 'focus')),
    value => root.toggleAttribute('data-window-hidden', value),
    value => {
      if (value) Object.defineProperty(document, 'hidden', {configurable: true, value: true});
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    value => { app.dataset.active = value ? 'appearance' : 'home'; },
  ];
  for (const change of changes) {
    change(true);
    const before = stats().draws;
    root.dataset.tone = root.dataset.tone === 'low' ? 'soft' : 'low';
    dispatchEvent(new Event('resize'));
    await settle();
    check(stats().draws === before && still() && !gl.isTexture(first), 'Hidden instance did work or retained old texture');
    change(false);
    await waitFor(() => stats().draws > before && still());
  }
  const previous = texture();
  SeaParticles.scene('./landscapes/haven-night.png');
  await waitFor(() => texture() !== previous);
  root.dataset.motion = 'off';
  await settle();
  check(still() && !gl.isTexture(previous), 'Motion off did not finish the transition');
  const ext = gl.getExtension('WEBGL_lose_context');
  const once = name => new Promise(resolve => gl.canvas.addEventListener(name, () => resolve(), {once:true}));
  const lost = once('webglcontextlost');
  ext.loseContext();
  await lost;
  check(still() && app.hasAttribute('data-coast-fallback'), 'Lost canvas did not reveal the painting');
  root.setAttribute('data-window-hidden', '');
  await frame();
  const before = stats().draws, restored = once('webglcontextrestored');
  ext.restoreContext();
  await restored;
  await settle();
  check(stats().draws === before && !gl.getParameter(gl.CURRENT_PROGRAM), 'Hidden context rebuilt prematurely');
  root.removeAttribute('data-window-hidden');
  await waitFor(() => stats().draws > before && still());
  check(!app.hasAttribute('data-coast-fallback') && gl.getError() === gl.NO_ERROR, 'Restored paint failed');
  const last = texture();
  SeaParticles.scene('');
  check(!gl.isTexture(last) && still(), 'Clearing the scene retained the final texture');
  ShoreKinetics.setPref('motion', 'off');
  SeaParticles.scene('./landscapes/coast.png');
  await waitFor(() => !app.hasAttribute('data-coast-fallback') && still());
}

async function startDawn() {
  const { $, settle } = proof;
  ShoreKinetics.setPref('motion', 'full');
  ShoreOpening.replay({manual:true});
  await $('#v37-opening .boot-mark').decode();
  ShoreOpening.seek(2.1);
  await settle();
  const canvas = $('#v37-opening canvas[data-dawn=webgl2]');
  if (!canvas?.offsetWidth) throw Error('Dawn GPU path was not presented');
  const gl = canvas.getContext('webgl2');
  proof.dawn = {gl, canvas, program: gl.getParameter(gl.CURRENT_PROGRAM),
    buffer: gl.getParameter(gl.ARRAY_BUFFER_BINDING), texture: gl.getParameter(gl.TEXTURE_BINDING_2D)};
}

async function dawnLifecycle() {
  const { $, root, dawn: { gl, canvas }, settle, waitFor } = proof;
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const ext = gl.getExtension('WEBGL_lose_context');
  const once = name => new Promise(resolve => canvas.addEventListener(name, () => resolve(), {once:true}));
  const lost = once('webglcontextlost');
  ext.loseContext();
  await lost;
  await settle();
  const fallback = $('#v37-opening canvas');
  check(!canvas.offsetWidth && fallback.offsetWidth && fallback.getContext('2d'), '2D route unavailable on context loss');
  const pixel = fallback.getContext('2d').getImageData(32, 32, 1, 1).data;
  check(pixel[3] === 255 && pixel[2] > 40, 'Blank 2D fallback');
  root.setAttribute('data-window-hidden', '');
  const restored = once('webglcontextrestored');
  ext.restoreContext();
  await restored;
  await settle();
  check(!gl.getParameter(gl.CURRENT_PROGRAM), 'Dawn warmed up while hidden');
  root.removeAttribute('data-window-hidden');
  await waitFor(() => canvas.offsetWidth && gl.getParameter(gl.CURRENT_PROGRAM));
  check(!fallback.offsetWidth && ShoreOpening.time === 2.1 && gl.getError() === gl.NO_ERROR, 'Wrong restored frame');
  const program = gl.getParameter(gl.CURRENT_PROGRAM);
  const location = gl.getUniformLocation(program, 'mark');
  dispatchEvent(new Event('blur'));
  ShoreOpening.seek(3.7);
  await settle();
  check(gl.getUniform(program, location)[0] === 0, 'Dawn advanced on blur');
  dispatchEvent(new Event('focus'));
  await settle();
  check(gl.getUniform(program, location)[0] > .8, 'Dawn did not repaint a paused seek');
  ShoreOpening.seek(2.1);
  proof.dawn = {gl, canvas, program, buffer: gl.getParameter(gl.ARRAY_BUFFER_BINDING),
    texture: gl.getParameter(gl.TEXTURE_BINDING_2D)};
}

async function stopDawn(disableMotion) {
  const { $, waitFor, dawn: { gl, canvas, program, buffer, texture } } = proof;
  if (!gl.isProgram(program) || !gl.isBuffer(buffer) || !gl.isTexture(texture)) throw Error('Missing dawn resources');
  if (disableMotion) ShoreKinetics.setPref('motion', 'off');
  else ShoreOpening.skip();
  await waitFor(() => !$('#v37-opening'));
  if (gl.isProgram(program) || gl.isBuffer(buffer) || gl.isTexture(texture) ||
      canvas.width !== 1 || canvas.height !== 1 || ShoreDawn.covered) throw Error('Dawn resources or home lock retained');
  ShoreKinetics.setPref('motion', 'off');
}

test('Seascape | local resources, motion and three-theme controls', () => {
  for (const file of ['particle-looks', 'seascape']) {
    const css = src(file + '.css').replace(/[\s"']/g, '');
    for (const rule of ['[data-theme=paper]', '[data-tone=low]', ':focus-visible', 'tabular-nums',
      '[data-motion=off]', '[data-window-hidden]', 'prefers-reduced-motion:reduce']) assert.ok(css.includes(rule), file + ' ' + rule);
  }
  for (const file of ['particle-looks.js', 'particle-looks.css', 'seascape.js', 'seascape.css', 'tide-dawn-gl.js', 'tide-dawn.js'])
    assert.doesNotMatch(src(file), /https?:\/\/|@import\b|\bfetch\s*\(/);
});

test('Seascape and dawn | headless Edge with SwiftShader', {timeout: 120000}, async t => {
  await withSwiftShader(t, async page => {
    const {send, navigate, evaluate: e} = page;
    const run = fn => e('(' + fn + ')()');
    await send('Emulation.setFocusEmulationEnabled', {enabled:true});
    await send('Emulation.setScriptExecutionDisabled', {value:true});
    await navigate('/apps/desktop/src/settings.html');
    await send('Emulation.setScriptExecutionDisabled', {value:false});
    try {
      assert.match(await run(mount), /SwiftShader/i);
      assert.deepEqual(await e('[Object.keys(SeaParticles).sort(), Object.keys(ShoreDawn).sort(), Object.keys(ShoreDawnGL)]'),
        [['getStats','scene'], ['draft','duration','flight'], ['create']]);
      assert.equal(await e('(' + inspectGL + ')(shorePoints)'), 0);
      await t.test('keyboard preview, apply, focus return and disabled states', () => keyboard(page));
      const surfaces = new Set();
      for (const [name,w,h,theme,tone] of views) {
        await t.test(name + ' ' + w + '×' + h + ' | layout and optical range', async () => {
          await page.setViewport(w,h);
          await e("ShoreKinetics.setPref('theme','" + theme + "');ShoreKinetics.setPref('tone','" + tone + "');proof.settle()");
          await e('orbitLooks.click();proof.waitFor(()=>orbitLooks.ariaExpanded==="true")');
          await e('proof.settle()');
          surfaces.add(await run(inspectPanel));
          assert.equal(await e('(' + inspectGL + ')(shorePoints)'), 0);
          assert.equal(await e("SeaParticles.getStats().pending || !!proof.app.dataset.coastFallback"), false);
          const coast = await capture(page, name+'-coast', w,h);
          const sea = await e('(' + measure + ')("' + coast.toString('base64') + '",true)');
          assert.ok(sea.white < .01 && sea.mean > 42 && sea.mean < 225, JSON.stringify(sea));
          if (name === 'qinglan' || name === 'narrow') {
            await e("careText.textContent='休息一下，看看远处吧。';careBubble.hidden=false;proof.settle()");
            await run(inspectPanel);
            await e("careBubble.hidden=true;proof.settle()");
          }
          await e('orbitPalette.hidePopover();proof.settle()');
          await run(startDawn);
          assert.equal(await e('(' + inspectGL + ')(proof.dawn.canvas)'), 0);
          const png = await capture(page, name+'-dawn', w,h);
          const stats = await e('(' + measure + ')("' + png.toString('base64') + '")');
          assert.ok(stats.white < .001 && stats.mean > 50 && stats.mean < 215, JSON.stringify(stats));
          assert.ok(stats.sky > stats.sea + 20 && stats.levels > 35 && stats.step < 6, JSON.stringify(stats));
          if (name === 'narrow') await run(dawnLifecycle);
          await e('(' + stopDawn + ')(' + (name === 'medium') + ')');
        });
      }
      assert.equal(surfaces.size, 3);
      await t.test('scene interruption, visibility, blur, context restore and texture release', () => run(seaLifecycle));
      await t.test('OS reduced motion stops transitions and explicit opening replay', async () => {
        await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
        await e("ShoreKinetics.setPref('motion','full');proof.settle()");
        const before = await e('SeaParticles.getStats().draws');
        await e("SeaParticles.scene('./landscapes/haven-day.png');orbitLooks.click();proof.waitFor(()=>SeaParticles.getStats().draws>"+before+")");
        await e('proof.settle()');
        assert.deepEqual(await e('[SeaParticles.getStats().draws,SeaParticles.getStats().settling,SeaParticles.getStats().pending,orbitPalette.getAnimations({subtree:true}).length]'),
          [before+1,false,false,0]);
        await e("orbitPalette.hidePopover();ShoreOpening.replay({manual:true});proof.settle()");
        assert.equal(await e('ShoreOpening.isPlaying() || !!document.querySelector("canvas[data-dawn]")'), false);
        await e("proof.waitFor(()=>!document.querySelector('#v37-opening'))");
        await e("dispatchEvent(new PageTransitionEvent('pagehide'))");
        assert.equal(await e('proof.gl.getParameter(proof.gl.CURRENT_PROGRAM) !== null || SeaParticles.getStats().pending'), false);
      });
    } finally {
      assert.deepEqual(page.logs.filter(line => /^\[(exception|console\.error)|Dawn GPU unavailable|Dawn canvas fallback|Opening skipped|\[coast\]/.test(line)), []);
    }
  });
});
