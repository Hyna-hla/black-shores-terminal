'use strict';
// Offline only. Supply the original GLBs in the order shown in README.md.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const read = require('../phoebe/read.cjs');
const meshopt = require('../../games/overdrive/node_modules/meshoptimizer/meshopt_simplifier.js');
const { serialize } = require('node:v8');

async function reduce(file, id, triangles, size) {
  const m = read(file), n = m.pos.length / 3;
  const attrs = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    attrs.set(m.normal.subarray(3*i, 3*i+3), 5*i);
    attrs.set(m.uv.subarray(2*i, 2*i+2), 5*i+3);
  }
  // Preserve UV boundaries and high curvature on the ears, tail and silhouette.
  const [ix, error] = meshopt.simplifyWithAttributes(m.idx, m.pos, 3, attrs, 5,
    [.12, .12, .12, .43, .43], null, triangles * 3, .033, []);
  const remap = new Int32Array(n).fill(-1), keep = [];
  const indices = ix.map(i => {
    if (remap[i] < 0) { remap[i] = keep.length; keep.push(i); }
    return remap[i];
  });
  function take(a, k) {
    const b = new a.constructor(keep.length * k);
    keep.forEach((v,i) => b.set(a.subarray(v*k, v*k+k), i*k));
    return b;
  }
  const tex = m.j.materials[m.p.material].pbrMetallicRoughness.baseColorTexture.index;
  const jpeg = await sharp(m.image(m.j.textures[tex].source))
    .resize(size, size, {fit:'fill'}).jpeg({quality:94, chromaSubsampling:'4:4:4'}).toBuffer();
  const result = {pos:take(m.pos,3), normal:take(m.normal,3), uv:take(m.uv,2),
    idx:keep.length < 65536 ? new Uint16Array(indices) : indices, jpeg};
  fs.mkdirSync('proof', {recursive:true});
  fs.writeFileSync(path.join('proof', id + '.mesh'), serialize(result));
  console.log(id, m.idx.length / 3, '->', ix.length / 3, 'triangles,', keep.length, 'vertices, error', error, 'texture', jpeg.length);
}

(async () => {
  await meshopt.ready;
  meshopt.useExperimentalFeatures = true;
  await reduce(process.argv[2], 'pig', 30800, 1024);
  await reduce(process.argv[3], 'aemeath', 59800, 1536);
})().catch(e => {console.error(e); process.exitCode = 1;});