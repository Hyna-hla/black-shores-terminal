import assert from 'node:assert/strict';
import test from 'node:test';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { listCharacters, listGames } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const src = file => readFileSync(new URL('../apps/desktop/src/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const uniforms = ['iChannel0', 'iChannel1', 'iChannel2', 'iChannel3', 'iMouse', 'iResolution'];
const hall = src('hall.js');

test('hall bundles the exact WebGL2 fragment source and shares the picking geometry', () => {
  const window = {};
  runInNewContext(src('hall-light.js'), {window});
  runInNewContext(src('hall-art.js'), {window});
  const shader = src('hall-light.glsl');
  assert.equal(window.HallLight.replaceAll('\r\n','\n'), shader);
  assert.match(hall, /#version 300 es\\n/);
  assert.match(hall, /precision highp float;\\nuniform vec3 iResolution;uniform vec4 iMouse;/);
  assert.match(hall, /uniform sampler2D iChannel0,iChannel1,iChannel2,iChannel3;/);
  assert.match(shader, /void mainImage\(out vec4 fragColor,\s*in vec2 fragCoord\)/);
  assert.doesNotMatch(shader, /#version|\b(?:gl_FragColor|texture2D|iTime)\b/);
  for (const key of uniforms) assert.match(shader, new RegExp('\\b' + key + '\\b'));
  const {units} = window.HallArt;
  for (const [name,key] of Object.entries({HALF_ROOM:'width', HEIGHT:'height', EYE:'eye', START:'origin',
    END:'end', PITCH:'pitch', FOCUS:'focal', PIER_HALF:'pier', RELIEF:'relief'})) {
    assert.equal(Number(shader.match(new RegExp('\\b' + name + '\\s*=\\s*([.\\d]+)'))?.[1]), units[key], name);
  }
});

test('hall scopes keyboard focus, tabular labels, reduced motion and resource lifetimes', () => {
  const css = src('hall.css');
  for (const rule of [/:focus-visible/, /font-variant-numeric:\s*tabular-nums/, /@layer shore-calm/,
    /@container style\(--shore-calm: 1\)/]) assert.match(css, rule);
  for (const hook of ['v.pause', 'v.resume', 'v.visible()', 'cancelAnimationFrame', 'webglcontextlost',
    'webglcontextrestored', 'deleteTexture', 'deleteShader', 'deleteProgram', 'WEBGL_lose_context']) {
    assert.ok(hall.includes(hook), hook);
  }
  assert.doesNotMatch(css + hall + src('hall-art.js'), /(?:url\(|src\s*=\s*['"])https?:\/\//i);
});

const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA']
  .map(key => join(process.env[key] || '', 'Microsoft/Edge/Application/msedge.exe')).find(p => existsSync(p));
// PNGs stay in memory unless a review directory is explicitly supplied.
const shots = process.env.HALL_CORRIDOR_SHOTS;

async function withSoftwareEdge(t, run) {
  // The shared CDP helper has no extra-args option. Only alter its one Edge launch in this test.
  const spawn = childProcess.spawn;
  const launch = t.mock.method(childProcess, 'spawn', (bin, args, options) => {
    assert.equal(bin, edge);
    return spawn(bin, ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...args], options);
  }, {times:1});
  syncBuiltinESMExports();
  try {
    await withHeadlessPage(run, {executablePath:edge, width:1440, height:900});
  } finally {
    launch.mock.restore();
    syncBuiltinESMExports();
  }
}

async function mount({navigate, evaluate:e}) {
  // Load the original art even while desktop-app.test is rebuilding vendor/.
  await navigate('/assets/actors/pixel-cast.json');
  const settings = src('settings.html');
  const styles = [...settings.matchAll(/<link rel="stylesheet" href="\.\/([^"]+)"/g)]
    .map(m => '<link rel="stylesheet" href="/apps/desktop/src/' + m[1] + '">').join('');
  const html = '<!doctype html><html lang="zh-CN" data-theme="qinglan" data-motion="off"><head>' +
    settings.match(/<meta http-equiv="Content-Security-Policy"[^>]+>/)[0] +
    '<link rel="icon" href="data:,">' + settings.match(/<style>[\s\S]*?<\/style>/)[0] + styles +
    '</head><body><button id="tsRosterHall"></button></body></html>';
  await e('document.open(); document.write(' + JSON.stringify(html) + '); document.close(); true');
  await e("document.readyState === 'complete' || new Promise(done=>addEventListener('load',()=>done(true),{once:true}))");
  const games = listGames();
  const entries = listCharacters().map(c => ({
    id:c.id, name:c.nameZh, nameEn:c.nameEn, greet:c.greet, gameId:c.gameId,
    gameName:games.find(g=>g.id===c.gameId)?.nameZh, path:'/' + c.packRelPath,
  }));
  await e('(' + installProbe.toString() + ')(' + JSON.stringify(entries) + ')');
  for (const file of ['tide-views', 'arcade-gallery', 'arcade-progress', 'arcade-archive', 'arcade-v38',
    'hall-light', 'hall-art', 'hall']) {
    const code = src(file + '.js').replaceAll('../vendor/scenes/', '/apps/android/scenes/')
      .replaceAll('../vendor/pier/tavern-cover.jpg', '/assets/atlas/pier/tavern-cover.jpg')
      .replaceAll('../vendor/pier/overdrive-cover.png', '/games/overdrive/assets/key-art.png');
    await e(code + '\n//# sourceURL=' + file + '.js');
  }
  await e("ShoreHall.open('all'); true");
}

// These probes observe the real GL calls, including re-compilation after context restoration.
function installProbe(characters) {
  window.$ = selector => document.querySelector(selector);
  window.settingsAPI = {};
  window.__BS_CONTROL__ = {
    getSnapshot: () => ({characters, current:{character:characters[0].id}}),
    async portrait(entry) {
      const {layers} = await (await fetch(entry.path)).json();
      return layers.flat || layers.face;
    },
  };
  localStorage.setItem('black-shores.arcade.v38.1', JSON.stringify({bests:{survivor:28160}}));
  const probe = window.probe = {errors:[], frames:[], uniforms:[], textures:0, programs:0, uploads:[]};
  const gl = WebGL2RenderingContext.prototype;
  function observe(name, record) {
    const original = gl[name];
    gl[name] = function (...args) {
      const result = original.apply(this, args);
      record.call(this, ...args);
      return result;
    };
  }
  observe('compileShader', function (shader) {
    if (!this.getShaderParameter(shader, this.COMPILE_STATUS)) probe.errors.push(this.getShaderInfoLog(shader));
  });
  observe('linkProgram', function (program) {
    if (!this.getProgramParameter(program, this.LINK_STATUS)) probe.errors.push(this.getProgramInfoLog(program));
    const n = this.getProgramParameter(program, this.ACTIVE_UNIFORMS);
    probe.uniforms = Array.from({length:n}, (_,i)=>this.getActiveUniform(program,i).name).sort();
  });
  observe('texImage2D', (...args) => probe.uploads.push(args.at(-1)));
  observe('drawArrays', function () {
    probe.frames.push([performance.now(), this.drawingBufferWidth, this.drawingBufferHeight]);
  });
  for (const key of ['Texture','Program']) {
    const count = key.toLowerCase() + 's';
    observe('create'+key, () => probe[count]++);
    observe('delete'+key, () => probe[count]--);
  }
  document.addEventListener('webglcontextlost', () => { probe.textures = probe.programs = 0; }, true);
  document.addEventListener('securitypolicyviolation', e => probe.errors.push(e.blockedURI));
  document.addEventListener('error', e => { if (e.target.src) probe.errors.push(e.target.src.slice(0,100)); }, true);
  window.until = predicate => new Promise((resolve,reject) => {
    const start = performance.now();
    function check() {
      if (predicate()) resolve(true);
      else if (performance.now()-start>20000) reject(Error('Timed out: ' + predicate + ' ' + probe.errors.join('\n')));
      else requestAnimationFrame(check);
    }
    check();
  });
  window.settle = () => new Promise(done => requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));
  window.checkDetailMotion = async () => {
    const animations = () => $('.hdetail').getAnimations({subtree:true});
    const effects = animations();
    for (const a of effects) {
      if (!(a instanceof CSSTransition) || !/^(opacity|color|background-color|border-(top-|bottom-|left-|right-)?color|outline-color)$/.test(a.transitionProperty) ||
          a.effect.getTiming().easing !== 'linear' || a.effect.getComputedTiming().endTime > 160)
        throw Error('Unexpected detail motion: ' + (a.transitionProperty || a.constructor.name));
    }
    await Promise.all(effects.map(a => a.finished));
    return animations().length;
  };
}

function inspectLayout() {
  const errors = [];
  const selectors = ['.hbrand','.hbar','.htop','.hinfo','.hhint','.hsteps','.hactions','.htip','.hfilters'];
  const boxes = [];
  for (const selector of selectors) {
    const el = $(selector);
    if (!el.offsetWidth) continue;
    const r = el.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) errors.push(selector + ' outside viewport');
    for (const [name,other] of boxes) {
      if (r.left < other.right && r.right > other.left && r.top < other.bottom && r.bottom > other.top)
        errors.push(selector + ' overlaps ' + name);
    }
    boxes.push([selector,r]);
  }
  for (const el of document.querySelectorAll('.htop button,.hsteps button,.hactions button,.hbar button,.hdetail[open],.hdetail button,.hroute small,.hcode')) {
    if (el.offsetWidth && (el.scrollWidth > el.clientWidth+1 || el.scrollHeight > el.clientHeight+1))
      errors.push('clipped ' + (el.dataset.h || el.className || el.title));
  }
  const detail = $('.hdetail');
  const input = $('.hbar input');
  const metrics = document.createElement('canvas').getContext('2d');
  metrics.font = getComputedStyle(input,'::placeholder').font;
  if (!input.value && metrics.measureText(input.placeholder).width+18 > input.clientWidth)
    errors.push('clipped search placeholder');
  if (detail.open) {
    const r = detail.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) errors.push('clipped dialog');
    if ($('.hpicture').getBoundingClientRect().right >= $('.hdetail section').getBoundingClientRect().left) errors.push('cover overlaps text');
  }
  return errors;
}

// Sample just the scene, without the opaque HUD and its white text.
function luminance() {
  const canvas = document.createElement('canvas');
  canvas.width = 144; canvas.height = 90;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.drawImage($('.hr'),0,0,144,90);
  const pixels = ctx.getImageData(0,0,144,90).data;
  let sum=0, high=0, clipped=0;
  for (let i=0;i<pixels.length;i+=4) {
    const y = .2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
    sum+=y;
    if (y>150) high++;
    if (y>245) clipped++;
  }
  return {mean:Math.round(sum*4/pixels.length),high,clipped};
}

if (edge || shots || process.platform === 'win32') test('Edge SwiftShader renders, suspends and restores the live hall',
  {timeout:90000}, async t => {
    assert.ok(edge, 'Microsoft Edge is required for hall screenshots');
    if (shots) mkdirSync(shots, {recursive:true});
    await withSoftwareEdge(t, async page => {
      const {evaluate:e, send, logs} = page;
      const settle = () => e('settle()');
      const click = name => e("$('[data-h=" + name + "]').click()");
      const key = async key => {
        for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key,code:key});
      };
      const checkScene = async name => {
        await settle();
        assert.deepEqual(await e('(' + inspectLayout.toString() + ')()'), [], name);
        const png = await page.screenshot();
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],await e('[innerWidth,innerHeight]'));
        if (shots) writeFileSync(join(shots, name+'.png'), png);
        assert.ok(png.length>30000, name);
        assert.equal(await e('gl.getError()'), 0, name);
        const levels = await e('(' + luminance.toString() + ')()');
        assert.ok(levels.mean > 25 && levels.mean < 165 && levels.high > 40 && levels.clipped < 13,
          name + ' ' + JSON.stringify(levels));
      };
      const ready = () => e("until(()=>$('.hall.ready') && probe.frames.length>0 && $('.hr').width===innerWidth)");
      const idle = async () => {
        const n = await e('probe.frames.length');
        await settle();
        assert.equal(await e('probe.frames.length'),n,'unexpected background draw');
      };
      const resources = async (textures,programs) => {
        assert.deepEqual(await e('[probe.textures,probe.programs]'),[textures,programs]);
        assert.equal(await e('probe.uploads.every(c=>!c.width && !c.height)'),true,'unreleased upload canvas');
      };
      await mount(page);
      await e("until(()=>$('.hall.ready'))");
      assert.deepEqual(await e('probe.errors'),[]);
      assert.deepEqual(await e('probe.uniforms'),uniforms);
      await ready();
      await e("window.gl=$('.hr').getContext('webgl2');true");
      assert.match(await e("gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)"),/SwiftShader/i);
      await resources(4,1);
      await checkScene('1440-hall');
      await idle();
      // Both rays reach the same book on the shelf plane, only the second clears the raised pier.
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1026,y:428});
      assert.equal(await e("$('.htip').hidden"),true,'picked a book through the column');
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1014,y:428});
      assert.equal(await e("$('.htip').hidden"),false);
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:720,y:430});
      await e("$('.hrail button:last-child').click()");
      await checkScene('1440-window');
      await key('Home');
      await settle();

      // Default motion uses a bounded preview. Its last frame is sharp and schedules no successor.
      await e('delete document.documentElement.dataset.motion; probe.frames=[];true');
      await click('next');
      await e("until(()=>probe.frames.length>1 && probe.frames.at(-1)[1]===innerWidth)");
      assert.equal(await e('probe.frames.some(([,w])=>w<innerWidth)'),true);
      await idle();
      await e("document.documentElement.dataset.motion='off';probe.frames=[];true");
      await key('d');
      await settle();
      assert.equal(await e('probe.frames.length'),1,'motion off must snap to the requested angle');
      await key('d');
      await settle();
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:985,y:440});
      assert.equal(await e("!$('.htip').hidden && $('.htip').getBoundingClientRect().right<850"),true,'plaque obscures the cover');
      const name = await e("$('.htip strong').textContent");
      await checkScene('1440-exhibit');
      for (const type of ['mousePressed','mouseReleased']) {
        await send('Input.dispatchMouseEvent',{type,x:985,y:440,button:'left',clickCount:1});
      }
      assert.equal(await e("$('.hdetail:modal h2').textContent"),name);
      await checkScene('1440-detail');
      await key('ArrowRight');
      assert.equal(await e('checkDetailMotion()'),0);
      await idle();
      await key('Escape');
      await settle();
      await key('Home');
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:720,y:430});
      await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await e('delete document.documentElement.dataset.motion;true');
      await page.setViewport(1024,700);
      await checkScene('1024-hall');
      await e('probe.frames=[];true');
      await click('next');
      await settle();
      assert.deepEqual(await e('probe.frames.map(([,w,h])=>[w,h])'),[[1024,700]]);
      await click('prev');
      await page.setViewport(850,640);
      await checkScene('850-hall');
      await key('Tab');
      assert.equal(await e("!!$('#tsHall :focus-visible') && getComputedStyle($('.hbar:has(input:focus-visible)')||document.activeElement).outlineWidth==='2px'"), true);
      await click('filter');
      await checkScene('850-filter');
      await e("$('[data-group=studio3d]').click()");
      assert.ok(await e("document.querySelectorAll('.hcard').length>0"));
      await e("$('.hcard').click()");
      await key('ArrowRight');
      assert.equal(await e('checkDetailMotion()'),0);
      await checkScene('850-detail');
      await key('Escape');
      await settle();
      await idle();
      const focused = await e("document.activeElement.dataset.key");
      assert.ok(focused);
      await e("document.documentElement.setAttribute('data-window-hidden','')");
      await settle();
      await resources(0,0);
      await e("document.documentElement.removeAttribute('data-window-hidden')");
      await e("until(()=>$('.hall.ready') && $('.hcard canvas').width>0)");
      assert.equal(await e('document.activeElement.dataset.key'),focused);
      await resources(4,1);
      await idle();
      await click('list');
      await settle();

      // Test the browser's actual context loss/restoration, not synthetic events.
      await e("window.loss=gl.getExtension('WEBGL_lose_context');loss.loseContext()");
      await e("until(()=>$('.hall.no-gl') && !$('.hlist').hidden)");
      assert.ok(await e("document.querySelectorAll('.hcard').length>0"));
      await idle();
      await e("probe.frames=[];loss.restoreContext()");
      await e("until(()=>!$('.hall.no-gl') && $('.hlist').hidden && probe.frames.length>0)");
      await resources(4,1);
      assert.deepEqual(await e('probe.uniforms'),uniforms);
      await checkScene('850-restored');

      await e("document.documentElement.setAttribute('data-window-hidden','')");
      await settle();
      await resources(0,0);
      await idle();
      await e("probe.frames=[];document.documentElement.removeAttribute('data-window-hidden')");
      await ready();
      await resources(4,1);
      await click('exit');
      assert.equal(await e("!$('#tsHall') && gl.isContextLost()"),true);
      await resources(0,0);
      await e("$('#tsRosterHall').click();$('[data-h=exit]').click()");
      await idle();
      await resources(0,0);
      assert.deepEqual(await e('probe.errors'),[]);
      assert.deepEqual(logs.filter(s=>/^\[(exception|console\.(error|warning|assert))\]/.test(s)),[]);
    });
  });
