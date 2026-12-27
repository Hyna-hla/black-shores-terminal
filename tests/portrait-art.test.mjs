import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHARACTER_LIST, resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';
import { stylePortrait } from '../tools/lib/portrait.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));

test('Compiled animation plates and fallback agree on enclosed gaps, ribbon ends and hat underpainting', async () => {
  // Coordinates in exported plates. Probe the centre of actual features,
  // independent of the editing masks. The tuft normally hides the hat seam.
  const probes = [
    ['aya','ahoge',749,228,false],
    ['cartethyia','back',178,526,true],
    // The chin hides these two duplicate locks at rest. Inspect the back alone.
    ['cartethyia','back',293,642,false,false],
    ['cartethyia','back',732,642,false,false],
    ['cartethyia','back',278,748,false,false],
    ['mutsumi','hair',256,600,true],
    ['mutsumi','back',337,686,false,false],
    ['mutsumi','back',681,686,false,false],
    ['iuno','back',296,632,false,false],
    ['iuno','back',722,632,false,false],
    ['sakiko','back',281,694,false,false],
    ['denia','back',737,800,false,false],
    ['lynae','backExtra',789,540,false,false],
    ['lynae','back',820,270,false],
    ['lynae','hair',807,807,false],
    ['jinhsi','back',222,711,false],
    ['jinhsi','back',802,711,false],
    ['anna','back',136,680,false],
    ['hiyuki','back',845,460,false],
    ['hsin','hair',241,651,false],
    ['carlotta','hair',131,710,false],
    // These joins are occluded by moving locks at rest. Test the
    // ribbon, spring and inner curl separately as well as the flat.
    ['carlotta','backExtra',184,405,true],
    ['carlotta','backExtra',838,405,true],
    ['carlotta','ahoge',521,101,true],
    ['morpheus','back',660,631,true],
    ['iuno','back',171,467,false],
    ['sakiko','back',173,706,false],
    ['suoming','back',156,751,true],
    ['furina','hair',346,925,true],
    ['cinderella','backExtra',549,138,true],
    ['sigrika','ahoge',515,140,false,false],
    ['sigrika','back',515,145,true],
    ['lily','frontExtra',109,620,false,false],
    ['lily','hair',109,620,true],
    ['lucielle','hair',250,474,true],
    ['lucielle','hair',769,474,true],
    ['phoebe','frontExtra',341,218,false,false],
    ['phoebe','frontExtra',643,375,true],
    ['furina','frontExtra',401,325,false,false],
    ['furina','hair',401,325,true],
    ['morpheus','hair',410,458,false,false],
  ];
  const cache = new Map();
  const sources = {};
  for (const [id,role] of probes) {
    if (!cache.has(id)) cache.set(id, JSON.parse(fs.readFileSync(resolvePackPath(root,id), 'utf8')));
    for (const layer of [role,'flat']) sources[id+'/'+layer] = cache.get(id).layers[layer];
  }
  async function sample(sources, probes) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const errors = [];
    for (const [path,url] of Object.entries(sources)) {
      const im = new Image();
      im.src = url;
      await im.decode();
      ctx.clearRect(0,0,1024,1024);
      ctx.drawImage(im,0,0);
      for (const [id,role,x,y,solid,checkFlat=true] of probes) {
        if (!checkFlat && path === id+'/flat') continue;
        if (path !== id+'/'+role && path !== id+'/flat') continue;
        const d = ctx.getImageData(x-1,y-1,3,3).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) n += solid ? d[i] >= 220 : d[i] <= 35;
        if (n < 7) errors.push({path,x,y,n});
      }
    }
    return errors;
  }
  await withHeadlessPage(async ({evaluate}) => {
    const failures = await evaluate('('+sample.toString()+')('+JSON.stringify(sources)+','+JSON.stringify(probes)+')');
    assert.deepEqual(failures, []);
  });
});

test('Illustrated cheeks taper continuously from both sides into the chin', async () => {
  // Measure from the centre of each painted face rather than the canvas
  // bounds. The latter include earrings, hair and the tips of long ears.
  const faces = [];
  for (const { id } of CHARACTER_LIST) {
    const filename = resolvePackPath(root, id);
    if (!fs.existsSync(filename)) continue;
    const { rig, layers } = JSON.parse(fs.readFileSync(filename, 'utf8'));
    if (rig.illustration && rig.eyes?.painted) faces.push([id, layers.face, rig.eyes.at]);
  }
  assert.ok(faces.length >= 43);
  async function spans(faces) {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const g = c.getContext('2d',{willReadFrequently:true});
    const issues = [];
    for (const [id,src,[left,right,y]] of faces) {
      const image = new Image();
      image.src=src;
      await image.decode();
      g.clearRect(0,0,1024,1024);
      g.drawImage(image,0,0,1024,1024);
      const a=g.getImageData(0,0,1024,1024).data;
      const solid=(x,y)=>a[4*(y*1024+x)+3]>128;
      const mid=Math.round((left+right)*512), eye=Math.round(y*1024);
      let end=eye;
      while (end<1024 && solid(mid,end)) end++;
      for (const dir of [-1,1]) {
        const span=t=>{
          const row=eye+Math.floor(t*(end-eye));
          let n=0;
          while (n<420 && solid(mid+dir*n,row)) ++n;
          return n;
        };
        const upper=span(.54), lower=span(.81);
        const ratio=lower/upper;
        if (!(ratio>.60 && ratio<.765 && span(.67)>lower && upper>span(.67))) {
          issues.push({id,dir,upper,lower,ratio});
        }
      }
    }
    return issues;
  }
  await withHeadlessPage(async ({evaluate}) => {
    assert.deepEqual(await evaluate('('+spans.toString()+')('+JSON.stringify(faces)+')'), []);
  });
});

test('Ear joins stay registered while the lower hair swings through a pointer reversal', async () => {
  const source = JSON.parse(fs.readFileSync(resolvePackPath(root, 'cartethyia'), 'utf8'));
  const { rig } = stylePortrait('cartethyia', source);
  // Draw the same three landmarks through both WebGL passes. A paired
  // render uses the same clock and spring state, with no shell or face
  // occluding the samples. It also detects a "fix" that freezes the tips.
  async function measure(rig) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const face = canvas.toDataURL();
    const g = canvas.getContext('2d', { willReadFrequently: true });
    for (const [x,y] of [[124,227],[388,227],[151,377]]) g.fillRect(x-5,y-5,10,10);
    const hair = canvas.toDataURL();
    // In this pack the rear tip continues down to v≈0.90. Measure it
    // inside the long golden strand, not at the shorter cheek lock.
    g.clearRect(0,330,512,182);
    g.fillRect(92,427,10,10);
    const back = canvas.toDataURL();
    const id = 'paired-temples';
    BotAvatar.define(id, { rig: { ...rig, backShell: null }, layers: { face, back, hair } });
    const av = document.createElement('bot-avatar');
    av.style.width = '220px';
    av.setAttribute('rig', id);
    av.setAttribute('pose', '35 -22');
    try {
      await new Promise((resolve, reject) => {
        av.addEventListener('load', resolve, { once: true });
        av.addEventListener('avatar-fallback', () => reject(Error('WebGL required')), { once: true });
        document.body.append(av);
      });
      av.resize();
      const { backTex, hairTex } = av;
      const w = canvas.width = canvas.height = av.canvas.width;
      function centers(front) {
        av.hairTex = front ? hairTex : null;
        av.backTex = front ? null : backTex;
        av.attributeChangedCallback('eye-style');
        g.clearRect(0,0,w,w);
        g.drawImage(av.canvas,0,0);
        const d = g.getImageData(0,0,w,w).data;
        const points = [[0,0,0],[0,0,0],[0,0,0]];
        for (let i = 0; i < w*w; i++) {
          const a = d[4*i+3];
          if (a < 10) continue;
          const x = i % w, y = Math.floor(i / w);
          const p = points[y > w*.59 ? 2 : x > w*.5 ? 1 : 0];
          p[0] += a*x;
          p[1] += a*y;
          p[2] += a;
        }
        return points.map(([x,y,n]) => {
          if (!n) throw Error('missing marker');
          return [x/n, y/n];
        });
      }
      let gap = 0, swing = 0, rearSwing = 0, anchor = 0;
      av.removeAttribute('pose');
      const rect = av.getBoundingClientRect();
      for (const side of [-1,1]) {
        av.lookAt(rect.left+110+side*760, rect.top-280);
        for (let i = 0; i < 22; i++) {
          av.step(1/60);
          if (i%4) continue;
          const rear = centers(false), front = centers(true);
          for (const j of [0,1]) {
            gap = Math.max(gap, Math.hypot(front[j][0]-rear[j][0], front[j][1]-rear[j][1]));
          }
          const lag = av.lockYaw;
          av.lockYaw = av.yaw;
          swing = Math.max(swing, Math.abs(centers(true)[2][0]-front[2][0]));
          av.lockYaw = lag;
          const tail = av.napeYaw;
          av.napeYaw = av.yaw;
          const noTail = centers(false);
          rearSwing = Math.max(rearSwing, Math.abs(noTail[2][0]-rear[2][0]));
          for (const j of [0,1]) anchor = Math.max(anchor, Math.abs(noTail[j][0]-rear[j][0]));
          av.napeYaw = tail;
          av.hairTex = hairTex;
          av.backTex = backTex;
        }
      }
      // Sample a full breathing cycle while waiting for the real head turn
      // to finish. Breathing must neither restart the springs nor snap off.
      av.setBreathing(true,id);
      av.setAttribute('blink','off');
      av.setGaze(0,-21);
      let firstRest = -1, awakeAfter = 0;
      const breathePose = [];
      for (let frame=0;frame<360;frame++) {
        av.breathStart = performance.now() - frame * 1000/60;
        if (av.step(1/60)) {
          if (firstRest < 0) firstRest = frame;
        } else if (firstRest >= 0) awakeAfter++;
        breathePose.push(av.fx.breathPitch ?? 0);
      }
      const breath = Math.max(...breathePose)-Math.min(...breathePose);
      const settled = av.napeYaw===av.yaw && av.napePitch===av.pitch;
      av.setBreathing(false);
      return { gap, swing, rearSwing, anchor, firstRest, awakeAfter, breath, settled };
    } finally {
      av.remove();
      BotAvatar.undefine(id);
    }
  }
  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    const { gap, swing, rearSwing, anchor, firstRest, awakeAfter, breath, settled } =
      await evaluate('('+measure.toString()+')('+JSON.stringify(rig)+')');
    assert.ok(gap < 0.5, 'detached temple by '+gap+'px');
    assert.ok(swing > 2, 'tip did not swing independently');
    assert.ok(anchor < 0.5 && rearSwing > 1, 'rear anchor / tip motion: '+anchor+' / '+rearSwing);
    assert.ok(firstRest >= 0 && firstRest < 210 && settled, 'did not settle with active breathing');
    assert.equal(awakeAfter, 0);
    assert.ok(breath > 2, 'breath pose was lost');
  });
});
