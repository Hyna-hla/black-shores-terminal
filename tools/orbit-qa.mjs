// Run from the omni-bot-pet root. Read source/staged assets without rebuilding them.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const [mode, out, ...ids] = process.argv.slice(2);
if (!['source', 'desktop'].includes(mode) || !out || !ids.length) {
  throw Error('Usage from project root: node orbit-qa.mjs source|desktop OUTPUT_DIR ID [ID ...]');
}
const local = file => import(pathToFileURL(resolve(file)).href);
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const { getCharacter, resolvePackPath } = await local('packages/roster/src/index.mjs');
const { withHeadlessPage } = await local('tools/lib/chrome-cdp.mjs');
const { stylePortrait } = await local('tools/lib/portrait.mjs');
const specs = [...new Set(ids)].map(id => {
  if (!/^[a-z0-9_-]+$/i.test(id)) throw Error('Invalid id: ' + id);
  return getCharacter(id);
});
const desktop = mode === 'desktop';
const vendor = 'apps/desktop/vendor/';
const core = read('packages/avatar-core/src/bot-avatar.js');
const engine = desktop ? read(vendor + 'bot-avatar.js') : core;
if (desktop && core !== engine) throw Error('Stale desktop engine. Re-stage before testing.');
mkdirSync(out, { recursive: true });

// Executed in a clean browser document. Drive the real renderer and spring loop.
async function sample(id, pack, size) {
  const key = 'qa-' + id + '-' + size;
  window.BotAvatar.define(key, pack);
  const av = document.createElement('bot-avatar');
  av.setAttribute('rig', key);
  av.setAttribute('blink', 'off');
  av.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:' + size + 'px';
  try {
    await new Promise((ok, fail) => {
      const timer = setTimeout(() => fail(Error('Texture load timeout')), 12000);
      av.addEventListener('avatar-fallback', () => fail(Error('WebGL fallback')), { once: true });
      av.addEventListener('load', () => { clearTimeout(timer); ok(); }, { once: true });
      document.body.append(av);
    });
    av.resize();
    for (const layer of ['eyes','back','hair','frontExtra','backExtra','ahoge']) {
      if (pack.layers[layer] && !av[layer + 'Tex']) throw Error('Missing texture: ' + layer);
    }
    const rect = av.getBoundingClientRect();
    if (Math.abs(rect.width - size) > 1) throw Error('Unexpected displayed width ' + rect.width);
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const point = (deg, radius = 580) => {
      const a = deg * Math.PI / 180;
      av.lookAt(x + radius * Math.cos(a), y + radius * Math.sin(a));
    };
    const wait = n => new Promise(done => {
      const tick = () => --n <= 0 ? done() : requestAnimationFrame(tick);
      requestAnimationFrame(tick);
    });
    const canvas = av.querySelector('canvas');
    const scratch = document.createElement('canvas');
    const ctx = scratch.getContext('2d', {willReadFrequently:true});
    const sheet = document.createElement('canvas');
    const cell = size + 32, row = cell + 23;
    sheet.width = cell * 6; sheet.height = row * 6;
    const g = sheet.getContext('2d');
    const samples = [];
    async function capture(label, frames) {
      await wait(frames);
      const {width:w, height:h} = canvas;
      scratch.width = w; scratch.height = h;
      ctx.drawImage(canvas, 0, 0);
      const pixels = ctx.getImageData(0, 0, w, h).data;
      let edge = 0, visible = 0;
      for (let i = 0; i < w*h; i++) {
        if (pixels[4*i+3] <= 8) continue;
        visible++;
        if (i%w < 2 || i%w >= w-2 || i < 2*w || i >= w*(h-2)) edge++;
      }
      const k = samples.length, col = k%6, line = Math.floor(k/6);
      const left = col*cell, top = line*row, dark = (col+line)%2 === 0;
      g.fillStyle = dark ? '#192333' : '#eef2f6';
      g.fillRect(left, top, cell, row);
      g.drawImage(scratch, left+6, top+6, cell-12, cell-12);
      g.fillStyle = edge || !visible ? '#e65038' : dark ? '#e0ebff' : '#203044';
      g.font = 'bold 13px monospace';
      g.fillText(label + (edge ? ' !' + edge : ''), left+10, top+cell+12);
      const offset = av.ahogeTex ? Math.hypot(av.ahogeYaw-av.yaw, av.ahogePitch-av.pitch) : null;
      samples.push({label, edge, visible, yaw:av.yaw, pitch:av.pitch, ahogeOffset:offset});
    }
    point(0,0); await capture('center', 24);
    for (let deg = 0; deg < 360; deg += 15) {
      point(deg); await capture('orbit ' + deg, 4);
    }
    for (let deg = 0; deg < 360; deg += 45) {
      point(deg); await capture('hold ' + deg, 24);
    }
    for (const deg of [180, 0]) {
      point(180-deg); await wait(24); point(deg);
      await capture(deg ? 'whip E-W' : 'whip W-E', 6);
    }
    point(0,0); await wait(42); av.poke(); await capture('poke', 4);
    const issues = samples.filter(s => s.edge || !s.visible).map(s => s.label);
    for (const axis of ['yaw','pitch']) {
      const angles = samples.map(s => s[axis]);
      if (!(Math.min(...angles)<0 && Math.max(...angles)>0)) issues.push('no motion: ' + axis);
    }
    if (pack.layers.ahoge && !samples.some(s => s.ahogeOffset > 0.05)) issues.push('no ahoge lag');
    return {size, samples, issues, png:sheet.toDataURL('image/png').split(',')[1]};
  } finally {
    av.remove();
    window.BotAvatar.undefine?.(key);
  }
}

await withHeadlessPage(async ({evaluate}) => {
  await evaluate(engine + '\n;void 0');
  const jobs=[]; for (const spec of specs) {
    const {id} = spec;
    const source = json(resolvePackPath(process.cwd(), id));
    const pack = desktop ? json(vendor + 'avatars/' + id + '.json') : source;
    if (desktop && !isDeepStrictEqual(pack, JSON.parse(JSON.stringify(stylePortrait(id, source, spec.portrait))))) {
      throw Error(id + ': stale desktop pack. Re-stage before testing.');
    }
    if (pack.version !== 2 || !pack.rig || !pack.layers) throw Error(id + ': expected v2');
    const required = [...spec.expectedLayers.required, ...(spec.expectedLayers.mustHaveExtras ?? [])];
    for (const name of required) if (!pack.layers[name]) throw Error(id + ': missing ' + name);
    if (!!pack.layers.ahoge !== !!pack.rig.ahoge) throw Error(id + ': ahoge layer/rig mismatch');
    for (const size of [120,220]) {
      const expr = '(' + sample.toString() + ')(' + JSON.stringify(id) + ',' + JSON.stringify(pack) + ',' + size + ')';
      jobs.push({id,size,expr});
    }
  }
  const count = Number(process.env.QA_PER_PAGE || 4);
  for(let start=0;start<jobs.length;start+=count){
    const part=jobs.slice(start,start+count);
    const outputs = await evaluate('Promise.all(['+part.map(j=>j.expr).join(',')+'])');
    for(const [n,{id,size}] of part.entries()){
      const {png, ...report}=outputs[n];
      const base = join(out, [id, mode, size].join('-'));
      writeFileSync(base + '.png', Buffer.from(png, 'base64'));
      writeFileSync(base + '.json', JSON.stringify({id, mode, ...report}, null, 2));
      console.log(base, report.samples.length, 'samples, issues:', report.issues);
      if (report.issues.length) process.exitCode = 1;
    }
  }
}, {width:1600, height:1280});
