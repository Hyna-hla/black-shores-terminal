// Black Shores Terminal v3.7 — Signature Effect 7.2: 3D Particle Planet ("潮汐星核")
// Native WebGL2 gl.POINTS renderer with Fibonacci + 3D Simplex noise continents, equatorial tide belt,
// 18°-tilted orbital ring, CPU Float32Array spring-inertia pointer scattering, drag orbit,
// click shockwave, character-switch explosion/color coalescence, and 0-cost rAF pause when off-home.
import { clamp, getPrefs, isReduced, isOff, clickMark } from './kinetics.js';

// Compact deterministic 3D Simplex Noise (Gustavson gradients, zero deps)
const GRAD3 = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];
const PERM = new Uint8Array(512);
(function buildPerm() {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 0x51a7b3c9;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
})();

function simplex3(xin, yin, zin) {
  const F3 = 1 / 3;
  const G3 = 1 / 6;
  const s = (xin + yin + zin) * F3;
  const i = Math.floor(xin + s);
  const j = Math.floor(yin + s);
  const k = Math.floor(zin + s);
  const t = (i + j + k) * G3;
  const x0 = xin - (i - t);
  const y0 = yin - (j - t);
  const z0 = zin - (k - t);
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) {
    if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
    else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
  } else {
    if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
    else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
    else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
  }
  const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
  const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
  const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
  const ii = i & 255, jj = j & 255, kk = k & 255;
  let n0 = 0, n1 = 0, n2 = 0, n3 = 0;
  let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
  if (t0 > 0) { const g = GRAD3[PERM[ii + PERM[jj + PERM[kk]]] % 12]; t0 *= t0; n0 = t0 * t0 * (g[0] * x0 + g[1] * y0 + g[2] * z0); }
  let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
  if (t1 > 0) { const g = GRAD3[PERM[ii + i1 + PERM[jj + j1 + PERM[kk + k1]]] % 12]; t1 *= t1; n1 = t1 * t1 * (g[0] * x1 + g[1] * y1 + g[2] * z1); }
  let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
  if (t2 > 0) { const g = GRAD3[PERM[ii + i2 + PERM[jj + j2 + PERM[kk + k2]]] % 12]; t2 *= t2; n2 = t2 * t2 * (g[0] * x2 + g[1] * y2 + g[2] * z2); }
  let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
  if (t3 > 0) { const g = GRAD3[PERM[ii + 1 + PERM[jj + 1 + PERM[kk + 1]]] % 12]; t3 *= t3; n3 = t3 * t3 * (g[0] * x3 + g[1] * y3 + g[2] * z3); }
  return 32 * (n0 + n1 + n2 + n3);
}

function fbm3(x, y, z) {
  return simplex3(x * 1.55, y * 1.55, z * 1.55) * 0.68 + simplex3(x * 3.3 + 4.1, y * 3.3 - 2.3, z * 3.3 + 1.7) * 0.32;
}

function hexToRgb01(hex) {
  if (!hex || typeof hex !== 'string') return null;
  const h = hex.trim().replace('#', '');
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16) / 255, parseInt(h[1] + h[1], 16) / 255, parseInt(h[2] + h[2], 16) / 255];
  }
  if (h.length >= 6) {
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }
  return null;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Generate Fibonacci sphere + noise continents + equatorial tide belt + 18°-tilted orbital ring
function buildPlanetGeometry(quality) {
  const high = quality === 'high';
  const sphereTarget = high ? 15200 : 8400;
  const ringTarget = high ? 2800 : 1600;
  const total = sphereTarget + ringTarget;
  const basePos = new Float32Array(total * 3);
  const meta = new Float32Array(total * 4); // [size, alpha, colorMix(0=base, 0.5=mid, 1=accent), phase]
  const kind = new Uint8Array(total); // 0=sphere, 1=ring
  const rand = mulberry32(0xB5372026);
  const golden = Math.PI * (3 - Math.sqrt(5));

  let idx = 0;
  // Oversample Fibonacci lattice so continent clusters are dense and oceans stay airy/translucent
  const candidates = Math.round(sphereTarget * 2.25);
  for (let i = 0; i < candidates && idx < sphereTarget; i++) {
    const y = 1 - (i / (candidates - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    const eqBand = Math.exp(-((y * 9.5) ** 2)); // Bright equatorial tide belt
    const n = fbm3(x, y, z);
    const isContinent = n > 0.06;
    const isCoast = n > 0.02 && n <= 0.14;

    let keepProb = 0.24;
    if (eqBand > 0.42) keepProb = 0.92;
    else if (isContinent) keepProb = 0.88;
    else if (isCoast) keepProb = 0.52;
    if (rand() > keepProb) continue;

    const elev = isContinent ? 1.0 + clamp(n, 0, 0.6) * 0.042 : 0.996 + eqBand * 0.015;
    basePos[idx * 3] = x * elev;
    basePos[idx * 3 + 1] = y * elev;
    basePos[idx * 3 + 2] = z * elev;

    let sz = 1.55;
    let al = 0.48;
    let mix = 0.18;
    if (eqBand > 0.42) {
      sz = 2.15 + rand() * 1.3;
      al = 0.84 + eqBand * 0.16;
      mix = 0.96;
    } else if (isContinent) {
      sz = 1.9 + clamp(n, 0, 0.6) * 1.85 + rand() * 0.6;
      al = 0.72 + clamp(n, 0, 0.5) * 0.35;
      mix = isCoast ? 0.98 : 0.65 + clamp(n, 0, 0.4) * 0.55;
    } else {
      sz = 1.25 + rand() * 0.5;
      al = 0.30 + rand() * 0.20;
      mix = 0.12;
    }
    meta[idx * 4] = sz;
    meta[idx * 4 + 1] = al;
    meta[idx * 4 + 2] = clamp(mix);
    meta[idx * 4 + 3] = rand() * Math.PI * 2;
    kind[idx] = 0;
    idx++;
  }

  // Fill any remaining sphere slots along equatorial resonance belt
  while (idx < sphereTarget) {
    const a = rand() * Math.PI * 2;
    const y = (rand() - 0.5) * 0.14;
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * (1.0 + rand() * 0.02);
    basePos[idx * 3] = Math.cos(a) * r;
    basePos[idx * 3 + 1] = y;
    basePos[idx * 3 + 2] = Math.sin(a) * r;
    meta[idx * 4] = 1.7 + rand() * 0.9;
    meta[idx * 4 + 1] = 0.78;
    meta[idx * 4 + 2] = 0.95;
    meta[idx * 4 + 3] = rand() * Math.PI * 2;
    kind[idx] = 0;
    idx++;
  }

  // 18°-tilted orbital ring with subtle Cassini gap around r = 1.40
  const tiltX = (18 * Math.PI) / 180;
  const tiltZ = (-11 * Math.PI) / 180;
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);

  for (let i = 0; i < ringTarget; i++) {
    const a = rand() * Math.PI * 2;
    let rad = 1.22 + rand() * 0.36;
    if (rad > 1.38 && rad < 1.42) rad += rad < 1.40 ? -0.026 : 0.026;
    const rx0 = Math.cos(a) * rad;
    const ry0 = (rand() - 0.5) * 0.028;
    const rz0 = Math.sin(a) * rad;
    // Tilt X then Z
    const y1 = ry0 * cx - rz0 * sx;
    const z1 = ry0 * sx + rz0 * cx;
    const x2 = rx0 * cz - y1 * sz;
    const y2 = rx0 * sz + y1 * cz;

    basePos[idx * 3] = x2;
    basePos[idx * 3 + 1] = y2;
    basePos[idx * 3 + 2] = z1;

    const rimBoost = Math.abs(rad - 1.24) < 0.035 || Math.abs(rad - 1.56) < 0.035 ? 1 : 0;
    meta[idx * 4] = (rimBoost ? 2.15 : 1.55) + rand() * 0.75;
    meta[idx * 4 + 1] = (rimBoost ? 0.92 : 0.64) + rand() * 0.2;
    meta[idx * 4 + 2] = rimBoost ? 0.98 : 0.62 + rand() * 0.32;
    meta[idx * 4 + 3] = rand() * Math.PI * 2;
    kind[idx] = 1;
    idx++;
  }

  return { count: total, basePos, meta, kind };
}

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aBase;
layout(location = 1) in vec4 aMeta;   // size, alpha, colorMix, phase
layout(location = 2) in vec2 aOffset; // CPU spring-inertia screen-px offset

uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uDpr;
uniform float uTime;
uniform mat3 uRot;
uniform vec3 uColBase;
uniform vec3 uColAcc;
uniform vec3 uColChar;
uniform float uExplode;     // 0..1 character-switch radial burst
uniform float uCoalesce;    // 0..1 opening convergence (1 = settled)
uniform vec2 uWaveOrigin;   // screen px
uniform float uWaveT;       // 0..1 shockwave progress (<0 = inactive)
uniform float uPaperMode;   // 0 = ink dark, 1 = paper light

out vec3 vColor;
out float vAlpha;

void main() {
  vec3 p = aBase;

  // Character-switch radial explosion + swirl
  if (uExplode > 0.001) {
    float ang = uExplode * (1.25 + aMeta.w * 0.25);
    float ca = cos(ang), sa = sin(ang);
    vec3 dir = normalize(p + vec3(0.0001));
    float push = uExplode * (0.48 + 0.34 * fract(aMeta.w * 3.17));
    p = p + dir * push;
    p.xz = mat2(ca, -sa, sa, ca) * p.xz;
  }

  // Opening peel-off convergence (from upper-left lighthouse sweep onto sphere)
  if (uCoalesce < 0.999) {
    float lag = clamp((uCoalesce - fract(aMeta.w * 0.618) * 0.34) / 0.66, 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - lag, 3.0);
    vec3 scatter = vec3(
      cos(aMeta.w * 5.1) * 1.9 - 0.85,
      sin(aMeta.w * 3.7) * 1.5 + 0.35,
      cos(aMeta.w * 2.3) * 1.2
    );
    p = mix(scatter, p, ease);
  }

  vec3 rp = uRot * p;
  float persp = 3.15 / (3.15 - rp.z * 0.62);
  vec2 screen = uCenter + vec2(rp.x, -rp.y) * uRadius * persp + aOffset;

  // Spherical click shockwave
  float waveGlow = 0.0;
  if (uWaveT >= 0.0 && uWaveT <= 1.0) {
    vec2 dv = screen - uWaveOrigin;
    float dist = length(dv);
    float ringR = uWaveT * uRadius * 2.35;
    float band = exp(-pow((dist - ringR) / 28.0, 2.0)) * (1.0 - uWaveT);
    if (dist > 0.5) {
      screen += (dv / dist) * band * 16.0;
    }
    waveGlow = band;
  }

  vec2 clip = (screen / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, clamp(-rp.z * 0.25 + 0.5, 0.0, 1.0), 1.0);

  // Back-hemisphere alpha attenuation (0.25 at rear -> 1.0 at front)
  float depthFade = mix(0.24, 1.0, smoothstep(-1.15, 0.72, rp.z));
  float twinkle = 0.80 + 0.20 * sin(uTime * 1.85 + aMeta.w);
  float scatterBoost = clamp(length(aOffset) / 36.0, 0.0, 1.0);

  float charBlend = uPaperMode > 0.5 ? 0.18 : 0.38;
  vec3 charTone = uPaperMode > 0.5 ? uColChar * 0.55 : uColChar;
  vec3 accentMix = mix(uColAcc, charTone, charBlend);
  vec3 col = mix(uColBase, accentMix, aMeta.z);
  col = mix(col, uPaperMode > 0.5 ? uColAcc * 0.75 : vec3(1.0), clamp(waveGlow * 0.85 + scatterBoost * 0.42, 0.0, 0.9));

  vColor = col;
  float coalAlpha = uCoalesce < 0.999 ? smoothstep(0.0, 0.35, uCoalesce) : 1.0;
  vAlpha = clamp(aMeta.y * depthFade * twinkle * coalAlpha * (1.0 + waveGlow * 0.75 + scatterBoost * 0.38), 0.0, 1.0);
  gl_PointSize = clamp((aMeta.x * persp * (1.0 + waveGlow * 0.55 + scatterBoost * 0.28)) * uDpr, 1.2, 8.2);
}
`;

const FRAG_SRC = `#version 300 es
precision mediump float;
in vec3 vColor;
in float vAlpha;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  if (r > 0.5) discard;
  float soft = smoothstep(0.5, 0.06, r);
  float core = smoothstep(0.26, 0.0, r) * 0.35;
  fragColor = vec4(vColor, clamp(vAlpha * (soft + core), 0.0, 1.0));
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const err = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('Planet shader error: ' + err);
  }
  return sh;
}

export function installParticlePlanet() {
  if (!window.settingsAPI) return null;
  const canvas = document.getElementById('planetCanvas');
  const stage = document.getElementById('stage');
  const shell = document.querySelector('.app');
  const homeTab = document.getElementById('tab-home');
  if (!canvas || !stage || !homeTab) return null;

  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: false,
    powerPreference: 'high-performance',
  });
  if (!gl) {
    document.documentElement.dataset.planet = 'off';
    return null;
  }

  let prog;
  try {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog));
    }
  } catch (err) {
    console.warn('[v37-planet] WebGL2 init failed, falling back to CSS rings:', err);
    document.documentElement.dataset.planet = 'off';
    return null;
  }

  const loc = {
    res: gl.getUniformLocation(prog, 'uRes'),
    center: gl.getUniformLocation(prog, 'uCenter'),
    radius: gl.getUniformLocation(prog, 'uRadius'),
    dpr: gl.getUniformLocation(prog, 'uDpr'),
    time: gl.getUniformLocation(prog, 'uTime'),
    rot: gl.getUniformLocation(prog, 'uRot'),
    colBase: gl.getUniformLocation(prog, 'uColBase'),
    colAcc: gl.getUniformLocation(prog, 'uColAcc'),
    colChar: gl.getUniformLocation(prog, 'uColChar'),
    explode: gl.getUniformLocation(prog, 'uExplode'),
    coalesce: gl.getUniformLocation(prog, 'uCoalesce'),
    waveOrigin: gl.getUniformLocation(prog, 'uWaveOrigin'),
    waveT: gl.getUniformLocation(prog, 'uWaveT'),
    paperMode: gl.getUniformLocation(prog, 'uPaperMode'),
  };

  const vao = gl.createVertexArray();
  const baseBuf = gl.createBuffer();
  const metaBuf = gl.createBuffer();
  const offsetBuf = gl.createBuffer();

  let geom = null;
  let offsets = null;
  let vel = null;
  let curQuality = '';
  let enabled = true;

  // Visual & physics state
  let cssW = 540;
  let cssH = 540;
  let dpr = 1;
  let centerX = 270;
  let centerY = 260;
  let baseRadius = 185;
  let radiusScale = 1;
  let targetRadiusScale = 1;

  let rotY = 0.45;
  let rotX = 0.22;
  let dragVelY = 0;
  let dragVelX = 0;
  let dragging = false;
  let dragStart = null;
  let dragMoved = false;

  let ptrX = -9999;
  let ptrY = -9999;
  let ptrVx = 0;
  let ptrVy = 0;
  let ptrInside = false;
  let physicsActive = false;

  // Colors (smoothly interpolated on character switch / theme change)
  let colBase = [0.76, 0.80, 0.85];
  let colAcc = [0.21, 0.89, 0.76];
  let colChar = [0.21, 0.89, 0.76];
  let targetCharCol = [0.21, 0.89, 0.76];
  let hasCharAccent = false;
  let paperMode = false;

  // One-shot animations
  let explodeStart = -1;
  let explodeDur = 900;
  let coalesceStart = -1;
  let coalesceDur = 950;
  let coalesceVal = 1;
  let waveOriginX = 0;
  let waveOriginY = 0;
  let waveStart = -1;

  // Frame loop management
  let rafId = 0;
  let lastNow = 0;
  let simTime = 0;
  let frameCount = 0;

  function readThemePalette() {
    const cs = getComputedStyle(document.documentElement);
    const prefs = getPrefs();
    const qinglan = prefs.theme === 'qinglan';
    paperMode = qinglan || prefs.theme === 'paper';
    const accHex = cs.getPropertyValue(qinglan ? '--acc' : '--accT').trim();
    const parsedAcc = hexToRgb01(accHex) || (paperMode ? [0, 0.42, 0.35] : [0.21, 0.89, 0.76]);
    colAcc = parsedAcc;
    colBase = qinglan ? [0.13, 0.29, 0.55] : [0.16, 0.19, 0.24];
    if (paperMode || !hasCharAccent) {
      targetCharCol = parsedAcc.slice();
      colChar = parsedAcc.slice();
    }
  }

  function loadQuality(q) {
    const prefs = getPrefs();
    const mode = q || prefs.planet || 'high';
    document.documentElement.dataset.planet = mode;
    if (mode === 'off') {
      enabled = false;
      stopLoop();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    enabled = true;
    if (curQuality === mode && geom) return;
    curQuality = mode;
    geom = buildPlanetGeometry(mode);
    offsets = new Float32Array(geom.count * 2);
    vel = new Float32Array(geom.count * 2);
    physicsActive = false;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, baseBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geom.basePos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, metaBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geom.meta, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, offsetBuf);
    gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    cssW = Math.max(240, Math.round(r.width || 540));
    cssH = Math.max(240, Math.round(r.height || 540));
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    centerX = cssW * 0.5;
    centerY = cssH * 0.48;
    const isImmersive = shell?.classList.contains('immersive');
    baseRadius = clamp(Math.min(cssW, cssH) * 0.40, 152, isImmersive ? 252 : 218);
    if (enabled && isHomeVisible()) renderFrame(performance.now(), 0.016, true);
  }

  function isHomeVisible() {
    if (!enabled || document.hidden || document.documentElement.hasAttribute('data-window-hidden')) return false;
    if (shell?.classList.contains('v37-opening-hold')) return false;
    if (document.documentElement.classList.contains('atlas-visible')) return false;
    if (document.documentElement.classList.contains('journal-open')) return false;
    if (!homeTab.classList.contains('active')) return false;
    return true;
  }

  function computeRotMat(rx, ry) {
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cx = Math.cos(rx), sx = Math.sin(rx);
    // Column-major mat3 for rotX * rotY
    return [
      cy,      sx * sy,  cx * sy,
      0,       cx,      -sx,
      -sy,     sx * cy,  cx * cy,
    ];
  }

  function stepCpuPhysics(dt, m, rad) {
    const N = geom.count;
    const bp = geom.basePos;
    const off = offsets;
    const vv = vel;
    const m0 = m[0], m1 = m[1], m2 = m[2];
    const m3 = m[3], m4 = m[4], m5 = m[5];
    const m6 = m[6], m7 = m[7], m8 = m[8];

    const hasPtr = ptrInside && !isReduced();
    const scatterR = 76;
    const scatterR2 = scatterR * scatterR;
    const stiff = 26.0;
    const damp = Math.exp(-5.4 * dt);

    // Soft pet-center attenuation so the pet face stays readable while rim scatters dramatically
    const petBox = document.getElementById('petbox');
    let petRx = 0, petRy = 0;
    if (petBox) {
      petRx = (petBox.offsetWidth || 260) * 0.32;
      petRy = (petBox.offsetHeight || 260) * 0.34;
    }
    const ptrOnPet = petRx > 0 && (((ptrX - centerX) / petRx) ** 2 + ((ptrY - centerY) / petRy) ** 2) < 1;
    const forceScale = ptrOnPet ? 0.38 : 1.0;

    let maxE = 0;
    const cx = centerX;
    const cy = centerY;
    const mx = ptrX;
    const my = ptrY;
    const mvx = clamp(ptrVx, -900, 900);
    const mvy = clamp(ptrVy, -900, 900);

    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      const i2 = i * 2;
      let ox = off[i2];
      let oy = off[i2 + 1];
      let vx = vv[i2];
      let vy = vv[i2 + 1];

      if (hasPtr) {
        const bx = bp[i3], by = bp[i3 + 1], bz = bp[i3 + 2];
        const rx = m0 * bx + m3 * by + m6 * bz;
        const ry = m1 * bx + m4 * by + m7 * bz;
        const rz = m2 * bx + m5 * by + m8 * bz;
        const persp = 3.15 / (3.15 - rz * 0.62);
        const sx = cx + rx * rad * persp + ox;
        const sy = cy - ry * rad * persp + oy;
        const dx = sx - mx;
        const dy = sy - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < scatterR2 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const f = 1 - d / scatterR;
          const f2 = f * f * forceScale;
          const inv = 1 / d;
          const nx = dx * inv;
          const ny = dy * inv;
          // Radial repulsion + tangential swirl + mouse velocity carry
          const kRad = 1580 * dt;
          const kSwirl = 620 * dt;
          vx += (nx * kRad - ny * kSwirl + mvx * 0.42 * dt * 14) * f2;
          vy += (ny * kRad + nx * kSwirl + mvy * 0.42 * dt * 14) * f2;
        }
      }

      if (ox !== 0 || oy !== 0 || vx !== 0 || vy !== 0) {
        vx = (vx - ox * stiff * dt) * damp;
        vy = (vy - oy * stiff * dt) * damp;
        ox += vx * dt;
        oy += vy * dt;
        const e = ox * ox + oy * oy + vx * vx * 0.01 + vy * vy * 0.01;
        if (e < 0.004) {
          ox = 0; oy = 0; vx = 0; vy = 0;
        } else if (e > maxE) {
          maxE = e;
        }
        off[i2] = ox;
        off[i2 + 1] = oy;
        vv[i2] = vx;
        vv[i2 + 1] = vy;
      }
    }

    ptrVx *= 0.72;
    ptrVy *= 0.72;

    gl.bindBuffer(gl.ARRAY_BUFFER, offsetBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, off);

    if (!hasPtr && maxE < 0.008) {
      physicsActive = false;
    }
  }

  function renderFrame(now, dt, forceStatic = false) {
    if (!enabled || !geom) return;
    frameCount++;

    const standby = shell?.classList.contains('v37-standby');
    const reduced = isReduced();
    if (!forceStatic && !reduced) {
      simTime += dt;
      if (!dragging) {
        const autoSpeed = standby ? 0.065 : 0.145;
        dragVelY += (autoSpeed - dragVelY) * Math.min(1, dt * 3.2);
        dragVelX *= Math.exp(-3.8 * dt);
        rotY += dragVelY * dt;
        rotX = clamp(rotX + dragVelX * dt, -0.78, 0.78);
        // Gentle inertial recovery toward canonical 0.22 tilt when not dragging
        rotX += (0.22 - rotX) * Math.min(1, dt * 0.65);
      }
    }

    // Smooth scale & character color interpolation
    radiusScale += (targetRadiusScale - radiusScale) * Math.min(1, dt * 6);
    for (let c = 0; c < 3; c++) {
      colChar[c] += (targetCharCol[c] - colChar[c]) * Math.min(1, dt * 5.2);
    }

    const rad = baseRadius * radiusScale;
    const rotMat = computeRotMat(rotX, rotY);

    // Character-switch explosion bell curve (900ms)
    let explodeVal = 0;
    if (explodeStart >= 0) {
      const p = (now - explodeStart) / explodeDur;
      if (p >= 1) {
        explodeStart = -1;
      } else if (!reduced) {
        explodeVal = Math.pow(Math.sin(p * Math.PI), 1.45);
      }
    }

    // Opening-to-planet coalescence curve
    if (coalesceStart >= 0) {
      const p = clamp((now - coalesceStart) / coalesceDur);
      coalesceVal = p;
      if (p >= 1) coalesceStart = -1;
    } else {
      coalesceVal = 1;
    }

    // Click shockwave progress
    let waveT = -1;
    if (waveStart >= 0) {
      const p = (now - waveStart) / 780;
      if (p >= 1) waveStart = -1;
      else waveT = p;
    }

    // Run CPU spring-inertia physics ONLY while active (steady-state = 0ms CPU!)
    if (physicsActive && !reduced) {
      stepCpuPhysics(dt, rotMat, rad);
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    if (paperMode) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    }

    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.uniform2f(loc.res, cssW, cssH);
    gl.uniform2f(loc.center, centerX, centerY);
    gl.uniform1f(loc.radius, rad);
    gl.uniform1f(loc.dpr, dpr);
    gl.uniform1f(loc.time, simTime);
    gl.uniformMatrix3fv(loc.rot, false, rotMat);
    gl.uniform3fv(loc.colBase, colBase);
    gl.uniform3fv(loc.colAcc, colAcc);
    gl.uniform3fv(loc.colChar, colChar);
    gl.uniform1f(loc.explode, explodeVal);
    gl.uniform1f(loc.coalesce, coalesceVal);
    gl.uniform2f(loc.waveOrigin, waveOriginX, waveOriginY);
    gl.uniform1f(loc.waveT, waveT);
    gl.uniform1f(loc.paperMode, paperMode ? 1 : 0);

    gl.drawArrays(gl.POINTS, 0, geom.count);
    gl.bindVertexArray(null);
  }

  function loop(now) {
    rafId = 0;
    if (!isHomeVisible()) return;
    if (isReduced()) {
      renderFrame(now, 0.016, true);
      return;
    }
    const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
    lastNow = now;
    renderFrame(now, dt, false);
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (!isHomeVisible()) return;
    if (isReduced()) {
      renderFrame(performance.now(), 0.016, true);
      return;
    }
    if (!rafId) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function syncRunning() {
    if (isHomeVisible()) startLoop();
    else stopLoop();
  }

  // Pointer scattering across stage (passive, never blocks #petbox)
  let lastPtrTime = 0;
  stage.addEventListener('pointermove', (e) => {
    if (!isHomeVisible() || isReduced()) return;
    const r = canvas.getBoundingClientRect();
    const nx = e.clientX - r.left;
    const ny = e.clientY - r.top;
    const now = performance.now();
    const dt = Math.max(0.008, (now - lastPtrTime) / 1000);
    lastPtrTime = now;
    if (ptrInside) {
      ptrVx = (nx - ptrX) / dt;
      ptrVy = (ny - ptrY) / dt;
    }
    ptrX = nx;
    ptrY = ny;
    ptrInside = true;
    physicsActive = true;
    if (dragging && dragStart) {
      const dx = e.clientX - dragStart.lastX;
      const dy = e.clientY - dragStart.lastY;
      if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 5) dragMoved = true;
      rotY += dx * 0.0075;
      rotX = clamp(rotX + dy * 0.006, -0.78, 0.78);
      dragVelY = clamp(dx * 0.14, -4.5, 4.5);
      dragVelX = clamp(dy * 0.12, -3.5, 3.5);
      dragStart.lastX = e.clientX;
      dragStart.lastY = e.clientY;
    }
  }, { passive: true });

  stage.addEventListener('pointerleave', () => {
    ptrInside = false;
    ptrVx = 0;
    ptrVy = 0;
  }, { passive: true });

  // Drag planet background to orbit, single click to emit shockwave
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || isReduced() || !isHomeVisible()) return;
    dragging = true;
    dragMoved = false;
    dragStart = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY };
    canvas.setPointerCapture?.(e.pointerId);
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved && e && typeof e.clientX === 'number') {
      triggerShockwave(e.clientX, e.clientY);
    }
    dragStart = null;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', () => { dragging = false; dragStart = null; });

  function triggerShockwave(clientX, clientY) {
    if (!isHomeVisible() || isReduced()) return;
    const r = canvas.getBoundingClientRect();
    waveOriginX = clientX - r.left;
    waveOriginY = clientY - r.top;
    waveStart = performance.now();
    // Add crisp local radial impulse to CPU scatter too
    ptrX = waveOriginX;
    ptrY = waveOriginY;
    ptrVx = 0;
    ptrVy = 0;
    ptrInside = true;
    physicsActive = true;
    setTimeout(() => { if (!dragging) ptrInside = false; }, 110);
    clickMark(clientX, clientY);
  }

  function scatterAt(clientX, clientY, vx = 240, vy = -120) {
    if (!isHomeVisible() || isReduced()) return;
    const r = canvas.getBoundingClientRect();
    ptrX = clientX - r.left;
    ptrY = clientY - r.top;
    ptrVx = vx;
    ptrVy = vy;
    ptrInside = true;
    physicsActive = true;
    startLoop();
  }

  function coalesce(durationMs = 950) {
    if (!enabled) return;
    if (isReduced()) {
      coalesceVal = 1;
      coalesceStart = -1;
      renderFrame(performance.now(), 0.016, true);
      return;
    }
    coalesceDur = durationMs;
    coalesceStart = performance.now();
    coalesceVal = 0;
    startLoop();
  }

  function getScreenCenter() {
    const r = canvas.getBoundingClientRect();
    return {
      x: r.left + centerX,
      y: r.top + centerY,
      r: baseRadius * radiusScale,
    };
  }

  // Event bindings
  window.addEventListener('v37-character-change', (e) => {
    const detail = e.detail || {};
    const parsed = hexToRgb01(detail.accentColor);
    hasCharAccent = !!parsed;
    targetCharCol = parsed || colAcc.slice();
    if (!detail.firstMount && !isReduced()) {
      explodeStart = performance.now();
      dragVelY = (detail.dir || 1) * 1.9;
    } else {
      colChar = targetCharCol.slice();
    }
    if (isHomeVisible() && isReduced()) renderFrame(performance.now(), 0.016, true);
  });

  window.addEventListener('v37-planet-pulse', () => {
    if (!isHomeVisible() || isReduced()) return;
    const r = canvas.getBoundingClientRect();
    waveOriginX = centerX;
    waveOriginY = centerY;
    waveStart = performance.now();
    void r;
  });

  window.addEventListener('v37-immersive', (e) => {
    targetRadiusScale = e.detail?.on ? 1.22 : 1.0;
    requestAnimationFrame(resize);
    setTimeout(resize, 180);
    setTimeout(resize, 680);
  });

  window.addEventListener('v37-prefs', (e) => {
    readThemePalette();
    loadQuality(e.detail?.planet);
    if (isHomeVisible()) {
      if (isReduced()) {
        stopLoop();
        renderFrame(performance.now(), 0.016, true);
      } else {
        startLoop();
      }
    }
  });

  window.addEventListener('pet-page', () => {
    syncRunning();
    if (isHomeVisible()) requestAnimationFrame(resize);
  });
  // Desktop-native tabs change independently of the Atlas pet-page event.
  new MutationObserver(syncRunning).observe(homeTab, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', syncRunning);
  const ro = new ResizeObserver(() => resize());
  ro.observe(stage);

  // Initial mount
  readThemePalette();
  loadQuality(getPrefs().planet);
  resize();
  syncRunning();

  const api = {
    coalesce,
    triggerShockwave,
    scatterAt,
    getScreenCenter,
    syncRunning,
    getStats: () => ({
      enabled,
      quality: curQuality,
      particles: geom?.count || 0,
      physicsActive,
      running: !!rafId,
      frameCount,
      homeVisible: isHomeVisible(),
      docHidden: document.hidden,
      reduced: isReduced(),
    }),
  };
  window.ShorePlanet = api;
  return api;
}
