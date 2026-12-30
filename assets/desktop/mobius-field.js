// Black Shores Terminal v3.8 — WebGL2 Transform Feedback 92K Pale-Gold × Gossamer Smoky-Obsidian ∞ Möbius Engine & One-Shot Opening
(() => {
  'use strict';

  const DEFAULT_PALETTE = Object.freeze([1.0, 0.945, 0.725, 0.25, 0.30, 0.38]); // Pale-Gold × Airy Smoky-Obsidian

  const MOBIUS_FUNC = `
  vec3 computeRestPos(vec3 spine, vec3 fN, vec3 fB, vec4 param, float time, float boot) {
    float u = param.x, kind = param.w;
    vec3 p;
    if (kind < 1.5) {
      float tauU = u * 6.2831853;
      vec3 breathe = fN * (sin(tauU * 2.0 - time * 0.80) * 0.022) + fB * (cos(tauU * 3.0 - time * 0.66) * 0.018);
      float ang = param.z - time * 0.58;
      p = spine + breathe + (cos(ang) * fN + sin(ang) * fB) * param.y;
    } else if (kind < 2.5) {
      float tauU = u * 6.2831853;
      float twist = tauU * 3.0 - time * 0.48 + param.z;
      float wave = sin(tauU * 6.0 - time * 1.50 + param.z * 2.0) * param.y + cos(tauU * 10.0 - time * 1.08) * (param.y * 0.26);
      p = spine + (cos(twist) * fN + sin(twist) * fB) * wave;
    } else {
      float ph = param.z, amp = param.y;
      p = spine + fN * (sin(u * 11.0 - time * 1.42 + ph) * amp + cos(u * 17.0 - time * 1.00 + ph * 1.6) * (amp * 0.32))
                + fB * (cos(u * 9.0 - time * 1.18 + ph * 1.2) * (amp * 0.70));
    }
    if (boot < 0.999) {
      float lead = kind >= 1.5 ? 0.0 : 0.10;
      float prog = clamp((boot - lead - u * 0.52) / 0.38, 0.0, 1.0);
      float ease = 1.0 - pow(1.0 - prog, 3.0);
      vec3 burst = spine * (1.32 - 0.32 * ease) + (fN * sin(u * 18.8 + param.z) + fB * cos(u * 18.8 + param.z)) * (0.78 * (1.0 - ease));
      p = mix(burst, p, ease);
    }
    return p;
  }`;

  const SIM_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec3 aSpine;
  layout(location = 1) in vec3 aFrameN;
  layout(location = 2) in vec3 aFrameB;
  layout(location = 3) in vec4 aParam;
  layout(location = 4) in vec3 aOff;
  layout(location = 5) in vec3 aVel;
  uniform vec2 uRes, uOrigin, uMouseA, uMouseB, uMouseVel, uWavePos;
  uniform float uScale, uTime, uBoot, uDt, uHover, uWaveT, uExplode;
  uniform mat3 uRot, uInvRot;
  out vec3 vOff, vVel;
  ${MOBIUS_FUNC}
  float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }
  void main() {
    vec3 rest = computeRestPos(aSpine, aFrameN, aFrameB, aParam, uTime, uBoot);
    vec3 off = aOff, vel = aVel;
    vec3 rp = uRot * (rest + off);
    float persp = 3.7 / max(0.45, 3.7 - rp.z * 0.72);
    vec2 screen = uOrigin + vec2(rp.x, -rp.y) * uScale * persp;

    if (uHover > 0.5) {
      vec2 ab = uMouseB - uMouseA;
      float ab2 = dot(ab, ab);
      float t = ab2 > 0.01 ? clamp(dot(screen - uMouseA, ab) / ab2, 0.0, 1.0) : 1.0;
      vec2 dv = screen - (uMouseA + ab * t);
      float d = length(dv);
      if (d < 84.0) {
        float f = pow(1.0 - d / 84.0, 1.65);
        vec2 dir = d > 0.1 ? dv / d : vec2(1.0, 0.0);
        vec2 tang = vec2(-dir.y, dir.x);
        float h = hash13(aSpine * 23.1 + aParam.z) - 0.5;
        vec2 sF = (dir * 2.65 + tang * (1.22 + h * 0.85) + uMouseVel * 0.0024) * f;
        vel += (uInvRot * vec3(sF.x, -sF.y, h * 2.6 * f)) * uDt * 5.6;
      }
    }

    if (uWaveT >= 0.0 && uWaveT <= 1.0) {
      vec2 dv = screen - uWavePos;
      float dist = length(dv);
      float band = exp(-pow(abs(dist - uWaveT * uScale * 3.2) / 36.0, 2.0)) * (1.0 - uWaveT);
      if (band > 0.002 && dist > 0.5) {
        vec2 dir = dv / dist;
        vel += (uInvRot * vec3(dir.x, -dir.y, (hash13(aSpine * 11.3) - 0.5)) * band * 2.6) * uDt * 9.5;
      }
    }

    if (uExplode > 0.001) {
      vec3 radial = normalize(rest - vec3(1.08, 0.0, 0.0) + vec3(0.001));
      float nearEye = exp(-length(rest - vec3(1.08, 0.0, 0.0)) * 1.35);
      vel += radial * (uExplode * nearEye * 2.4 * uDt);
    }

    vel = (vel - off * 20.5 * uDt) * exp(-4.85 * uDt);
    off += vel * uDt;
    if (dot(off, off) + dot(vel, vel) * 0.01 < 1e-7) {
      off = vec3(0.0);
      vel = vec3(0.0);
    }
    vOff = off;
    vVel = vel;
  }`;

  const SIM_FS = `#version 300 es
  precision lowp float;
  out vec4 fragColor;
  void main() { fragColor = vec4(0.0); }`;

  const REN_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec3 aSpine;
  layout(location = 1) in vec3 aFrameN;
  layout(location = 2) in vec3 aFrameB;
  layout(location = 3) in vec4 aParam;
  layout(location = 4) in vec4 aStyle;
  layout(location = 5) in vec3 aOff;
  layout(location = 6) in vec3 aVel;
  uniform vec2 uRes, uOrigin, uWavePos, uEditorialCalm;
  uniform vec4 uQuietEllipse, uCharWave;
  // The focus timer temporarily gathers the field into a progress ring.
  uniform vec4 uOrbit, uCourse;
  uniform vec2 uShape;
  uniform vec2 uEmote;
  uniform vec4 uStarlight;
  uniform float uScale, uDpr, uTime, uBoot, uNight, uWaveT, uDirKick, uOverScene;
  uniform vec3 uGoldCol, uDarkCol;
  uniform mat3 uRot;
  out vec3 vCol;
  out float vAlpha;
  out float vGlint;
  out float vBlur;
  ${MOBIUS_FUNC}
  void main() {
    vec3 rest = computeRestPos(aSpine, aFrameN, aFrameB, aParam, uTime, uBoot);
    rest.x += uDirKick * 0.085;
    vec3 rp = uRot * (rest + aOff);
    float persp = 3.7 / max(0.45, 3.7 - rp.z * 0.72);
    vec2 screen = uOrigin + vec2(rp.x, -rp.y) * uScale * persp;
    float turn = fract(aParam.x + aStyle.w * 0.002);
    float signal = 0.0;
    float lane = 0.0;
    float gathered = 0.0;
    float shaped = uShape.x+uShape.y;
    if (shaped>0.001 && uOrbit.w<0.999) {
      // Preserve strand identity, depth, pigment and the pointer's impulse
      // during transitions between the lemniscate, inclined paths and tide.
      float a = turn*6.2831853;
      float strand = aStyle.z<0.30 ? -1.0 : aStyle.z<0.60 ? 1.0 : sin(aParam.z+aStyle.w);
      float t = uTime*0.40;
      float dust = (aParam.w>1.5 ? .14 : .025)*sin(aParam.z+aStyle.w*2.0+t);
      float tilt = strand*.68+.16*sin(t);
      vec2 orbit = vec2(cos(a),sin(a)*(.74+.10*abs(strand)));
      orbit = mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*orbit*(1.27+dust+.042*rp.z);
      float flow = .109*cos(5.0*a-t+strand*.72)+.043*sin(8.0*a+2.0*t+strand);
      vec2 blossom = vec2(cos(a),sin(a))*(1.12+flow+dust+.072*strand+.024*rp.z);
      vec2 offset = (orbit*uShape.x+blossom*uShape.y)*uQuietEllipse.z;
      offset += vec2(aOff.x,-aOff.y)*uScale*shaped*.69;
      screen = screen*(1.0-shaped)+uQuietEllipse.xy*shaped+offset;
    }
    if (uOrbit.w > 0.001) {
      // The outer filaments keep a little of their original helical depth.
      // The face itself is left open even in the densest quality setting.
      float a = turn * 6.2831853;
      vec2 radial = vec2(sin(a),-cos(a));
      float ripple = sin(a*3.0+aParam.z-uCourse.w)*0.052 + (aStyle.z-0.5)*0.076;
      float radius = uOrbit.z * (1.0 + ripple + 0.022*rp.z);
      lane = uOrbit.w * smoothstep(0.042,0.22,aStyle.z);
      screen = mix(screen,uOrbit.xy + radial * radius,lane);
      float head = abs(fract(turn-uCourse.x+0.5)-0.5);
      signal = exp(-head*76.0);
      signal += (1.0-step(uCourse.x,turn))*0.54;
    }
    if (uEmote.y >= 0.0) {
      float t = uEmote.y;
      float beat = sin(3.14159*t);
      vec2 rel = screen-uQuietEllipse.xy;
      float r = max(1.0,length(rel));
      float sweep = sin((turn-t)*6.2831853);
      if (uEmote.x < 1.5) {
        screen += rel/r * (beat*11.0*sin(12.0*t-r*0.034));
      } else if (uEmote.x < 2.5) {
        screen += beat*(vec2(-rel.y,rel.x)*0.095+vec2(0.0,-8.0*sweep));
      } else if (uEmote.x < 3.5) {
        screen += beat*(vec2(5.0*sweep,-24.0*(0.3+aStyle.z))-0.075*rel);
      } else {
        float a = turn*6.2831853;
        float star = 7.0+22.0*pow(abs(cos(a*2.0)),6.0);
        vec2 top = uQuietEllipse.xy-vec2(0.,uQuietEllipse.w*0.90);
        gathered = smoothstep(0.0,0.40,t)*(1.0-smoothstep(0.64,1.0,t))*step(0.66,aStyle.z);
        float fill = sqrt(fract(aStyle.w*.913+aParam.z*.782+aStyle.z*8.3));
        screen = mix(screen,top+vec2(cos(a),sin(a))*star*fill,gathered);
      }
      signal += beat*(0.5+0.5*sweep);
    }
    float waveGlow = (uWaveT >= 0.0 && uWaveT <= 1.0)
      ? exp(-pow(abs(length(screen - uWavePos) - uWaveT * uScale * 3.2) / 36.0, 2.0)) * (1.0 - uWaveT)
      : 0.0;
    vec2 clip = (screen / uRes) * 2.0 - 1.0;
    gl_Position = vec4(clip.x, -clip.y, clamp(-rp.z * 0.22 + 0.5, 0.0, 1.0), 1.0);

    float dof = clamp((-0.35 - rp.z) * 0.95, 0.0, 1.0);
    float depthFade = mix(0.22, 1.0, smoothstep(-1.65, 1.15, rp.z));
    float disturb = clamp(length(aOff) * 3.6 + length(aVel) * 0.42, 0.0, 1.0);
    float pulse = pow(0.5 + 0.5 * sin(aParam.x * 6.2831853 * 3.0 - uTime * 2.3 + aStyle.w), 6.0) * 0.38;
    float sheen = clamp(0.5 + 0.5 * sin(aParam.z - uTime * 0.58 + 0.75), 0.0, 1.0);
    float bootVis = uBoot < 0.999
      ? smoothstep(0.0, 0.24, (uBoot - (aParam.w >= 1.5 ? 0.0 : 0.10) - aParam.x * 0.52) / 0.38)
      : 1.0;

    // Conservative vertical elliptical quiet halo around character face, headwear & pale hair crown
    vec2 qNorm = (screen - uQuietEllipse.xy) / max(vec2(56.0), uQuietEllipse.zw);
    float qDist = length(qNorm);
    float faceQuiet = mix(0.05, 1.0, smoothstep(0.52, 1.14, qDist));
    // Gentle outer rim condensation right outside hair silhouette (two asymmetric coastal arcs)
    float arcRimBoost = 1.0 + 0.22 * exp(-pow(abs(qDist - 1.24) / 0.26, 2.0));

    // Calm typography zone behind left companion editorial info (released in full during Immersive mode)
    float editorialQuiet = uEditorialCalm.y > 0.5
      ? 1.0
      : mix(0.36, 1.0, smoothstep(uEditorialCalm.x - 36.0, uEditorialCalm.x + 92.0, screen.x));

    // Champagne rim, pale yellow core, warm white glints. Never shade gold to ochre.
    vec3 ivorySpark   = vec3(1.0, 0.992, 0.93);
    vec3 paleGoldCore = mix(uGoldCol, ivorySpark, 0.11 * uNight);
    vec3 paleGoldRim  = mix(paleGoldCore, vec3(1.0, 0.915, 0.655), 0.58);
    vec3 blackCore    = mix(uDarkCol, max(uDarkCol, vec3(0.20, 0.24, 0.32)), uNight);
    vec3 blackRim     = mix(
      min(vec3(0.62, 0.68, 0.76), uDarkCol + vec3(0.16, 0.18, 0.21)),
      max(uDarkCol + vec3(0.18, 0.22, 0.28), vec3(0.36, 0.41, 0.50)),
      uNight
    );

    float mat = aStyle.z;
    bool isDarkMat = (mat >= 0.30 && mat < 0.60) || (mat >= 0.73 && mat < 0.88);
    vec3 col;
    if (mat < 0.16) col = mix(paleGoldCore, ivorySpark, sheen * 0.52 + pulse * 0.65);
    else if (mat < 0.30) col = mix(paleGoldRim, paleGoldCore, sheen * 0.58);
    else if (mat < 0.46) col = mix(blackCore, blackRim, 0.22 + sheen * 0.36);
    else if (mat < 0.60) col = mix(blackCore, blackRim, 0.48 + sheen * 0.45);
    else if (mat < 0.73) col = mix(paleGoldRim, paleGoldCore, 0.58 + pulse);
    else if (mat < 0.85) col = uNight > 0.5
      ? max(blackRim, vec3(0.36, 0.42, 0.52))
      : min(vec3(0.60, 0.66, 0.75), uDarkCol + vec3(0.14, 0.17, 0.22));
    else col = mix(paleGoldCore, ivorySpark, 0.72 + pulse);

    float glowAmt = clamp(disturb * 0.74 + waveGlow * 0.88, 0.0, 0.94);
    vec3 sparkTint = mix(ivorySpark, mix(ivorySpark, uCharWave.rgb, 0.72), clamp(waveGlow * uCharWave.a * 1.25, 0.0, 1.0));
    col = mix(col, (mat >= 0.30 && mat < 0.60) ? mix(blackRim, sparkTint, 0.58) : sparkTint, glowAmt);

    vCol = col;
    vGlint = (mat > 0.90 || glowAmt > 0.42 || pulse > 0.26) ? 1.0 : 0.0;
    vBlur = dof;
    // Gossamer smoky-obsidian attenuation + figure-ground quiet-halo & editorial calm zones
    float darkSoften = isDarkMat ? mix(0.42, 0.56, uNight) : 0.80;
    float baseAlpha = aStyle.y * darkSoften * depthFade * (1.0 - dof * 0.32) * bootVis * faceQuiet * editorialQuiet * arcRimBoost;
    vAlpha = clamp(baseAlpha * (1.0 + disturb * 0.44 + waveGlow * 0.82 + pulse * 0.42), 0.0, 0.86);
    float ptSz = aStyle.x * (isDarkMat ? 0.88 : 1.0) * persp * (1.0 + dof * 0.40 + disturb * 0.36 + waveGlow * 0.52 + (vGlint > 0.5 ? 0.30 : 0.0));
    // Preserve the helical geometry, depth and material assignment on illustrated scenes.
    // Give the obsidian and gold filaments enough separation against bright sky.
    if (uOverScene > 0.5) {
      vec3 lit = isDarkMat ? vec3(0.065, 0.185, 0.305) : paleGoldCore;
      vCol = mix(col, lit, (isDarkMat ? 0.72 : 0.16) * (1.0 - glowAmt));
      vAlpha = min(0.99, vAlpha * (isDarkMat ? 1.76 : 1.45));
      ptSz *= 1.10;
    }
    if (uStarlight.a>0.0 && !isDarkMat)
      vCol=mix(vCol,uStarlight.rgb,uStarlight.a*(0.42+0.26*sheen));
    if (lane>0.0 || uEmote.y>=0.0) {
      vec3 tide = uCourse.z>0.5 ? vec3(0.93,0.77,0.55) : vec3(0.38,0.93,1.0);
      vec3 ink = mix(vec3(0.053,0.28,0.51),tide,0.36+0.50*aStyle.z);
      if(turn>uCourse.x)ink=vec3(0.15,0.38,0.54);
      vec3 gold = vec3(1.0,0.855,0.45);
      if (uEmote.y>=0.0 && uEmote.x<3.5)
        gold = uEmote.x<1.5 ? vec3(0.52,0.96,1.0) : uEmote.x<2.5 ? vec3(1.0,0.75,0.88) : gold;
      vCol=mix(vCol,ink,lane*0.88);
      if(gathered>.5)gold=mix(gold,vec3(1.,.998,.924),1.0-smoothstep(3.,21.,length(screen-uQuietEllipse.xy+vec2(0.,uQuietEllipse.w*.90))));
      vCol=mix(vCol,gold,min(1.,signal*0.92+gathered));
      vAlpha=mix(vAlpha,clamp(aStyle.y*(0.18+signal*0.22),0.032,0.45),lane);
      vAlpha=min(0.97,vAlpha*(1.0+signal*0.75)+0.55*gathered);
      ptSz=mix(ptSz*(1.0+0.48*signal),1.05,gathered);
    }
    gl_PointSize = clamp(ptSz * uDpr, 1.0, 7.8);
  }`;

  const REN_FS = `#version 300 es
  precision mediump float;
  in vec3 vCol;
  in float vAlpha;
  in float vGlint;
  in float vBlur;
  out vec4 fragColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p);
    if (r > 0.5) discard;
    float disc = 1.0 - smoothstep(mix(0.06, 0.26, vBlur), 0.5, r);
    if (vGlint > 0.5 && vBlur < 0.45) {
      float crossRay = exp(-abs(p.x) * 18.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 18.0) * exp(-abs(p.x) * 5.0);
      float shape = clamp(disc * 0.78 + crossRay * 0.55, 0.0, 1.0);
      fragColor = vec4(vCol, clamp(vAlpha * shape, 0.0, 1.0));
    } else {
      fragColor = vec4(vCol, clamp(vAlpha * disc, 0.0, 1.0));
    }
  }`;

  function makeRng(seed = 2026999) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function norm3(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  function evalInfinity(u, sc = 1.0) {
    const t = u * Math.PI * 2;
    return [
      (1.94 * Math.cos(t) + 0.15 * Math.cos(2 * t)) * sc,
      (0.74 * Math.sin(2 * t) + 0.24 * Math.sin(t)) * sc,
      (0.58 * Math.sin(t) + 0.18 * Math.cos(2 * t)) * sc,
    ];
  }

  function frameAt(fn, u) {
    const eps = 0.0015;
    const p0 = fn((u - eps + 1) % 1);
    const p1 = fn((u + eps) % 1);
    const p = fn(u % 1);
    const T = norm3([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    const N = norm3(cross3(T, [0, 0, 1]));
    const B = norm3(cross3(T, N));
    return { p, N, B };
  }

  function buildMobiusData(quality = 'high') {
    const isHigh = quality !== 'standard';
    const TOTAL = isHigh ? 92000 : 64000;
    const ratio = TOTAL / 92000;
    const spine = new Float32Array(TOTAL * 3);
    const frameN = new Float32Array(TOTAL * 3);
    const frameB = new Float32Array(TOTAL * 3);
    const param = new Float32Array(TOTAL * 4);
    const style = new Float32Array(TOTAL * 4);
    const rand = makeRng(2026999);
    const TAU = Math.PI * 2;
    const TURNS = 6.0;
    const R = 0.34;
    let n = 0;

    function push(sp, fN, fB, u, rA, angP, kind, sz, al, mat, ph, jit = 0.0032) {
      if (n >= TOTAL) return;
      const i3 = n * 3;
      const i4 = n * 4;
      spine[i3] = sp[0] + (rand() - 0.5) * jit;
      spine[i3 + 1] = sp[1] + (rand() - 0.5) * jit;
      spine[i3 + 2] = sp[2] + (rand() - 0.5) * jit;
      frameN[i3] = fN[0];
      frameN[i3 + 1] = fN[1];
      frameN[i3 + 2] = fN[2];
      frameB[i3] = fB[0];
      frameB[i3 + 1] = fB[1];
      frameB[i3 + 2] = fB[2];
      param[i4] = u;
      param[i4 + 1] = rA;
      param[i4 + 2] = angP;
      param[i4 + 3] = kind;
      style[i4] = sz;
      style[i4 + 1] = al;
      style[i4 + 2] = mat;
      style[i4 + 3] = ph;
      n++;
    }

    const loop = (u) => evalInfinity(u, 1.0);
    const goldCount = Math.round(23000 * ratio);
    const darkCount = Math.round(14500 * ratio); // 47% lighter density than original heavy black rope

    for (let strand = 0; strand < 2; strand++) {
      const phOff = strand === 0 ? 0.0 : 2.72;
      const count = strand === 0 ? goldCount : darkCount;
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const { p, N, B } = frameAt(loop, u);
        const fil = i % 8;
        const ff = fil / 7 - 0.5;
        const isRim = fil === 0 || fil === 7;
        const baseAl = strand === 0 ? (isRim ? 0.90 : 0.72) : isRim ? 0.72 : 0.52;
        push(
          p,
          N,
          B,
          u,
          R + ff * 0.044,
          u * TURNS * TAU + phOff + ff * 0.15,
          0.0,
          isRim ? 1.85 : 1.38,
          baseAl,
          strand === 0 ? (isRim ? 0.22 : 0.10) : isRim ? 0.52 : 0.40,
          strand * 1.57,
        );
      }
    }

    const RUNGS = 64;
    const PER = Math.max(80, Math.floor((15500 * ratio) / RUNGS));
    for (let k = 0; k < RUNGS; k++) {
      const u = k / RUNGS;
      const { p, N, B } = frameAt(loop, u);
      const aG = u * TURNS * TAU;
      const aB = aG + 2.72;
      const gx = Math.cos(aG) * R;
      const gy = Math.sin(aG) * R;
      const bx = Math.cos(aB) * R;
      const by = Math.sin(aB) * R;
      const dx = bx - gx;
      const dy = by - gy;
      const dl = Math.hypot(dx, dy) || 1;
      for (let j = 0; j < PER; j++) {
        const t = j / (PER - 1);
        const dm = Math.abs(t - 0.5);
        if (dm < 0.026 && j % 3 !== 0) continue;
        const side = (j % 2 === 0 ? 1 : -1) * 0.012;
        const px = gx + dx * t - (dy / dl) * side;
        const py = gy + dy * t + (dx / dl) * side;
        const gem = dm < 0.075;
        push(
          p,
          N,
          B,
          u,
          Math.hypot(px, py),
          Math.atan2(py, px),
          1.0,
          gem ? 2.45 : 1.40,
          gem ? 0.98 : 0.78,
          gem ? 0.95 : t < 0.5 ? 0.14 : 0.44,
          k * 0.5,
          0.0020,
        );
      }
    }

    const ribbonPts = Math.max(320, Math.round(680 * ratio));
    for (let r = 0; r < 4; r++) {
      const ph = (r / 4) * Math.PI;
      const amp = 0.14 + r * 0.045;
      const isG = r % 2 === 0;
      for (let ln = 0; ln < 8; ln++) {
        const lf = ln / 7 - 0.5;
        const edge = ln === 0 || ln === 7;
        for (let i = 0; i < ribbonPts; i++) {
          const u = i / ribbonPts;
          const { p, N, B } = frameAt(loop, u);
          push(
            [p[0] + N[0] * lf * 0.06, p[1] + N[1] * lf * 0.06, p[2] + B[2] * lf * 0.06],
            N,
            B,
            u,
            amp,
            ph + lf * 0.18,
            2.0,
            edge ? 1.58 : 1.18,
            edge ? 0.84 : 0.48,
            isG ? 0.68 : 0.78,
            r * 1.1,
            0.0014,
          );
        }
      }
    }

    const outer = (u) => evalInfinity(u, 1.25);
    const outerPts = Math.max(1600, Math.round(3200 * ratio));
    for (let sub = 0; sub < 2; sub++) {
      for (let i = 0; i < outerPts; i++) {
        const u = i / outerPts;
        const { p, N, B } = frameAt(outer, u);
        push(
          p,
          N,
          B,
          u,
          0.04 + sub * 0.03,
          sub * 1.57,
          2.0,
          1.40,
          0.60,
          sub === 0 ? 0.68 : 0.78,
          0,
          0.002,
        );
      }
    }

    const rem = TOTAL - n;
    const perW = Math.max(30, Math.floor(rem / 45));
    for (let w = 0; w < 5; w++) {
      const ph = w * 1.25;
      const amp = 0.18 + (w % 3) * 0.06;
      const isG = w % 2 === 0;
      for (let ln = 0; ln < 9; ln++) {
        const lf = ln / 8 - 0.5;
        const edge = ln === 0 || ln === 8;
        for (let i = 0; i < perW && n < TOTAL; i++) {
          const u = i / (perW - 1);
          const x = -3.05 + u * 6.00;
          let y =
            (w - 2) * 0.36 * (0.45 + 0.55 * Math.pow(Math.abs(u - 0.5) * 2, 1.2)) +
            Math.sin(u * TAU + w * 0.8) * 0.24;
          const z = Math.cos(u * TAU + w * 1.1) * 0.48;
          const cd = Math.hypot(x - 1.10, y);
          if (cd < 0.78) y += (y >= 0 ? 1 : -1) * (1 - cd / 0.78) * 0.38;
          const sp = 0.10 * (0.35 + 0.65 * Math.sin(u * Math.PI));
          push(
            [x, y + lf * sp, z + lf * 0.045],
            [0, 1, 0],
            [0, 0, 1],
            u,
            amp,
            ph + lf * 0.20,
            3.0,
            edge ? 1.50 : 1.15,
            edge ? 0.74 : 0.42,
            isG ? 0.68 : 0.78,
            w * 0.9,
            0.0015,
          );
        }
      }
    }

    while (n < TOTAL) {
      const u = rand();
      const { p, N, B } = frameAt(loop, u);
      push(
        p,
        N,
        B,
        u,
        R + 0.08 + rand() * 0.34,
        rand() * TAU,
        0.0,
        1.15,
        0.28,
        rand() > 0.45 ? 0.14 : 0.48,
        0,
        0.012,
      );
    }

    return { count: TOTAL, spine, frameN, frameB, param, style };
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Mobius shader compile error: ' + info);
    }
    return sh;
  }

  function createMobiusPlanet() {
    if (!window.settingsAPI) return null;
    if (window.__ShoreMobiusInstance) return window.__ShoreMobiusInstance;

    const K = window.ShoreKinetics;
    const canvas = document.getElementById('planetCanvas');
    const app = document.querySelector('.app');
    if (!canvas || !app) return null;

    // Move #planetCanvas directly under .app so the 3D ∞ Möbius architecture spans the full viewport behind Spatial Glass Sheets
    if (canvas.parentElement !== app) {
      app.insertBefore(canvas, app.firstChild);
    }

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      document.documentElement.dataset.planet = 'off';
      return null;
    }

    let simP = null;
    let renP = null;
    try {
      simP = gl.createProgram();
      const sVs = compileShader(gl, gl.VERTEX_SHADER, SIM_VS);
      const sFs = compileShader(gl, gl.FRAGMENT_SHADER, SIM_FS);
      gl.attachShader(simP, sVs);
      gl.attachShader(simP, sFs);
      gl.transformFeedbackVaryings(simP, ['vOff', 'vVel'], gl.SEPARATE_ATTRIBS);
      gl.linkProgram(simP);
      gl.deleteShader(sVs);
      gl.deleteShader(sFs);
      if (!gl.getProgramParameter(simP, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(simP));
      }

      renP = gl.createProgram();
      const rVs = compileShader(gl, gl.VERTEX_SHADER, REN_VS);
      const rFs = compileShader(gl, gl.FRAGMENT_SHADER, REN_FS);
      gl.attachShader(renP, rVs);
      gl.attachShader(renP, rFs);
      gl.linkProgram(renP);
      gl.deleteShader(rVs);
      gl.deleteShader(rFs);
      if (!gl.getProgramParameter(renP, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(renP));
      }
    } catch (err) {
      console.warn('[v38-mobius] WebGL2 init failed:', err);
      document.documentElement.dataset.planet = 'off';
      return null;
    }

    const sL = Object.fromEntries(
      [
        'uRes',
        'uOrigin',
        'uScale',
        'uRot',
        'uInvRot',
        'uTime',
        'uBoot',
        'uDt',
        'uMouseA',
        'uMouseB',
        'uMouseVel',
        'uHover',
        'uWavePos',
        'uWaveT',
        'uExplode',
      ].map((k) => [k, gl.getUniformLocation(simP, k)]),
    );
    const rL = Object.fromEntries(
      [
        'uRes',
        'uOrigin',
        'uScale',
        'uDpr',
        'uTime',
        'uBoot',
        'uRot',
        'uNight',
        'uWavePos',
        'uWaveT',
        'uGoldCol',
        'uDarkCol',
        'uQuietEllipse',
        'uEditorialCalm',
        'uDirKick',
        'uOverScene',
        'uCharWave',
        'uOrbit','uCourse','uEmote','uStarlight','uShape',
      ].map((k) => [k, gl.getUniformLocation(renP, k)]),
    );

    // Strictly locked camera orientation (zero drag-rotation, zero wheel-zoom)
    const PITCH = 0.13;
    const YAW = 0.05;
    const cp = Math.cos(PITCH);
    const sp = Math.sin(PITCH);
    const cy = Math.cos(YAW);
    const sy = Math.sin(YAW);
    const RMat = new Float32Array([cy, sp * sy, cp * sy, 0, cp, -sp, -sy, sp * cy, cp * cy]);
    const invR = new Float32Array([
      RMat[0], RMat[3], RMat[6],
      RMat[1], RMat[4], RMat[7],
      RMat[2], RMat[5], RMat[8],
    ]);

    let quality = '';
    let enabled = true;
    let data = null;
    let gpu = null;
    let idx = 0;
    let W = 1200;
    let H = 760;
    let dpr = 1;
    let ox = 640;
    let oy = 380;
    let scale = 235;
    let eyeX = 880;
    let eyeY = 380;
    let quietRx = 148;
    let quietRy = 166;
    let editorialRight = 520;
    let targetEyeX = 880;
    let targetEyeY = 380;
    let eyeInitialized = false;
    let curSpeedMul = 1.0;
    let nightMix = 0.0;
    let charWaveCol = [1.0, 0.92, 0.72];
    let charWaveStrength = 0.0;
    let dirKickDir = 1;
    let dirKickStart = -1;

    let mx = -9999;
    let my = -9999;
    let pmx = -9999;
    let pmy = -9999;
    let mvx = 0;
    let mvy = 0;
    let hover = false;

    let waveX = 0;
    let waveY = 0;
    let waveStart = -1;
    let bootStart = -1;
    let bootDur = 920;
    let bootVal = 1.0;
    let explodeStart = -1;
    let simTime = 0;
    let calmMode = false;
    let palette = [...DEFAULT_PALETTE];
    let targetPalette = [...DEFAULT_PALETTE];
    let raf = 0;
    let lastT = 0;
    let frameCount = 0;
    // The particle camera is anchored to layout boxes, not the breathing child.
    // Cache those boxes until geometry changes. A 240 Hz display used to force
    // three synchronous bounding-box reads for every simulation step.
    const petbox = document.getElementById('petbox');
    const heroL = document.querySelector('#tab-home .hero-l');
    let bounds, geometryDirty = true, nextFrame = 0, activeUntil = 0;
    let focus = -1, focusHeld = false, orbitMix = 0, laneTime = 0;
    let mood = 0, moodAt = -1, starlight = [0,0,0,0];
    let shape='mobius',shapeOrbit=0,shapeTide=0;
    function setShape(value) {
      if(!['mobius','orbit','tide'].includes(value)||value===shape)return;
      shape=value;interact();startLoop();
    }
    function setFocus(progress, paused) {
      if (focus===progress && focusHeld===paused) return;
      focus = progress; focusHeld=paused;
      startLoop();
    }
    function setStarlight(rgb) {
      if(rgb?starlight[3]&&rgb.every((n,i)=>n===starlight[i]):!starlight[3])return;
      starlight = rgb ? [...rgb,1] : [0,0,0,0];
      startLoop();
    }
    function react(kind) {
      if (!shouldRun() || isReduced()) return;
      mood = ({cheek:1,cuddle:2,snack:3,complete:4})[kind] || 0;
      if (!mood) return;
      interact(); moodAt=performance.now();
      waveX=eyeX; waveY=eyeY; waveStart=moodAt;
      startLoop();
    }
    function invalidateGeometry() { geometryDirty = true; }
    function interact() { activeUntil = performance.now() + 1800; }

    function isReduced() {
      return Boolean(K?.isReduced?.());
    }

    function disposeGpu() {
      if (!gpu) return;
      for (const b of gpu.buffers) gl.deleteBuffer(b);
      for (const v of gpu.vaos) gl.deleteVertexArray(v);
      for (const t of gpu.tfs) gl.deleteTransformFeedback(t);
      gpu = null;
    }

    function configureQuality(nextQ) {
      const q = nextQ || K?.getPrefs?.()?.planet || 'high';
      document.documentElement.dataset.planet = q;
      if (q === 'off') {
        enabled = false;
        quality = 'off';
        stopLoop();
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return;
      }
      enabled = true;
      if (quality === q && gpu && data) return;
      quality = q;
      disposeGpu();
      data = buildMobiusData(q);
      const zero = new Float32Array(data.count * 3);
      const mkB = (arr, usage = gl.STATIC_DRAW) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, arr, usage);
        return b;
      };
      const bSp = mkB(data.spine);
      const bN = mkB(data.frameN);
      const bB = mkB(data.frameB);
      const bPa = mkB(data.param);
      const bSt = mkB(data.style);
      const off = [mkB(zero, gl.STREAM_COPY), mkB(zero, gl.STREAM_COPY)];
      const vel = [mkB(zero, gl.STREAM_COPY), mkB(zero, gl.STREAM_COPY)];
      const sV = [gl.createVertexArray(), gl.createVertexArray()];
      const rV = [gl.createVertexArray(), gl.createVertexArray()];
      const tf = [gl.createTransformFeedback(), gl.createTransformFeedback()];

      for (let i = 0; i < 2; i++) {
        gl.bindVertexArray(sV[i]);
        [
          [bSp, 0, 3],
          [bN, 1, 3],
          [bB, 2, 3],
          [bPa, 3, 4],
          [off[i], 4, 3],
          [vel[i], 5, 3],
        ].forEach(([b, loc, sz]) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, b);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, 0, 0);
        });

        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf[i]);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, off[i]);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, vel[i]);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);

        gl.bindVertexArray(rV[i]);
        [
          [bSp, 0, 3],
          [bN, 1, 3],
          [bB, 2, 3],
          [bPa, 3, 4],
          [bSt, 4, 4],
          [off[i], 5, 3],
          [vel[i], 6, 3],
        ].forEach(([b, loc, sz]) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, b);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, 0, 0);
        });
      }
      // Mandatory WebGL2 Transform Feedback unbind to prevent GL_INVALID_OPERATION dual-binding
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);

      idx = 0;
      gpu = {
        sV,
        rV,
        tf,
        buffers: [bSp, bN, bB, bPa, bSt, off[0], off[1], vel[0], vel[1]],
        vaos: [...sV, ...rV],
        tfs: tf,
      };
    }

    function computeEyeAndOrigin() {
      scale = app.dataset.land === 'points'
        ? Math.min(W * 0.145, H * 0.214)
        : Math.min(W * 0.198, H * 0.34);
      geometryDirty = false;
      const appRect = app.getBoundingClientRect();
      let cx = W * 0.72;
      let cy = H * 0.49;
      let qRx = Math.max(132, Math.min(182, scale * 0.68));
      let qRy = qRx * 1.12;
      if (petbox && appRect.width > 0) {
        const pr = petbox.getBoundingClientRect();
        if (pr.width > 40 && pr.height > 40) {
          cx = pr.left - appRect.left + pr.width * 0.5;
          cy = pr.top - appRect.top + pr.height * 0.48;
          // Conservative quiet boundary outside hair silhouette & unknown custom avatar frames
          qRx = Math.max(126, pr.width * 0.62);
          qRy = Math.max(138, pr.height * 0.64);
        }
      }
      if (heroL && appRect.width > 0) {
        const hr = heroL.getBoundingClientRect();
        if (hr.width > 40) {
          editorialRight = hr.right - appRect.left + 12;
        }
      } else {
        editorialRight = Math.min(520, W * 0.46);
      }
      targetEyeX = cx;
      targetEyeY = cy;
      quietRx = qRx;
      quietRy = qRy;
      if (!eyeInitialized) {
        eyeX = cx;
        eyeY = cy;
        eyeInitialized = true;
      }
      // Right eye of evalInfinity sits near (+1.08, +0.04, 0) in projected rest coordinates
      ox = eyeX - 1.08 * scale;
      oy = eyeY + 0.04 * scale;
    }

    function resize() {
      const r = app.getBoundingClientRect();
      bounds = canvas.getBoundingClientRect();
      W = Math.max(320, Math.round(r.width || window.innerWidth || 1200));
      H = Math.max(320, Math.round(r.height || window.innerHeight || 760));
      dpr = Math.min(1.85, window.devicePixelRatio || 1);
      const pw = Math.round(W * dpr);
      const ph = Math.round(H * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      computeEyeAndOrigin();
      if (enabled && shouldRun() && !raf)startLoop();
    }

    function shouldRun() {
      if (!enabled || !gpu || !data) return false;
      const doc = document.documentElement;
      if (document.hidden || doc.hasAttribute('data-window-hidden') || doc.hasAttribute('data-game-paused')) return false;
      if (app.classList.contains('v37-opening-hold') || window.ShoreDawn?.covered) return false;
      if (doc.classList.contains('journal-open') || doc.classList.contains('v38-arcade-open')) return false;
      if (doc.classList.contains('atlas-visible')) return false;
      // Strictly sleep WebGL particle loop on functional pages (04/05/06) so reading surfaces stay serene & GPU cost is 0%
      if (app.dataset.active && app.dataset.active !== 'home') return false;
      return true;
    }

    function isNightTone() {
      const doc = document.documentElement;
      return doc.dataset.theme === 'ink' || (doc.dataset.theme === 'qinglan' && doc.dataset.tone === 'low');
    }

    function renderFrame(now, dt, staticOnly = false) {
      if (!enabled || !gpu || !data) return;
      frameCount++;
      if (geometryDirty || staticOnly) computeEyeAndOrigin();
      const followRate = staticOnly || isReduced() ? 1.0 : Math.min(1, dt * 11.5);
      eyeX += (targetEyeX - eyeX) * followRate;
      eyeY += (targetEyeY - eyeY) * followRate;
      ox = eyeX - 1.08 * scale;
      oy = eyeY + 0.04 * scale;

      const standby = app.classList.contains('v37-standby');
      const targetSpeedMul = calmMode ? 0.44 : standby ? 0.52 : 1.0;
      curSpeedMul += (targetSpeedMul - curSpeedMul) * (staticOnly ? 1.0 : Math.min(1, dt * 2.4));
      if (!staticOnly) {
        simTime += dt * curSpeedMul;
      }

      const targetNight = isNightTone() ? 1.0 : 0.0;
      nightMix += (targetNight - nightMix) * (staticOnly || isReduced() ? 1.0 : Math.min(1, dt * 6.5));
      charWaveStrength = Math.max(0, charWaveStrength - dt * 1.25);

      for (let i = 0; i < 6; i++) {
        palette[i] += (targetPalette[i] - palette[i]) * Math.min(1, dt * 5.5);
      }

      if (bootStart >= 0) {
        const p = Math.min(1, Math.max(0, (now - bootStart) / bootDur));
        bootVal = p;
        if (p >= 1) bootStart = -1;
      } else {
        bootVal = 1.0;
      }

      let wt = -1;
      if (waveStart >= 0) {
        wt = (now - waveStart) / 980;
        if (wt > 1) {
          waveStart = -1;
          wt = -1;
        }
      }

      let explodeVal = 0;
      if (explodeStart >= 0) {
        const ep = (now - explodeStart) / 300;
        if (ep >= 1) explodeStart = -1;
        else explodeVal = Math.sin(ep * Math.PI) * 0.55;
      }

      let dirKickVal = 0;
      if (dirKickStart >= 0 && !staticOnly && !isReduced()) {
        const dp = (now - dirKickStart) / 300;
        if (dp >= 1) dirKickStart = -1;
        else dirKickVal = dirKickDir * Math.sin(dp * Math.PI) * (1 - dp * 0.45);
      }

      let drawIdx = idx;
      if (!staticOnly && !isReduced()) {
        const dst = 1 - idx;
        gl.useProgram(simP);
        gl.bindVertexArray(gpu.sV[idx]);
        gl.uniform2f(sL.uRes, W, H);
        gl.uniform2f(sL.uOrigin, ox, oy);
        gl.uniform1f(sL.uScale, scale);
        gl.uniformMatrix3fv(sL.uRot, false, RMat);
        gl.uniformMatrix3fv(sL.uInvRot, false, invR);
        gl.uniform1f(sL.uTime, simTime);
        gl.uniform1f(sL.uBoot, bootVal);
        gl.uniform1f(sL.uDt, dt);
        gl.uniform2f(sL.uMouseA, pmx, pmy);
        gl.uniform2f(sL.uMouseB, mx, my);
        gl.uniform2f(sL.uMouseVel, mvx, mvy);
        gl.uniform1f(sL.uHover, hover ? 1 : 0);
        gl.uniform2f(sL.uWavePos, waveX, waveY);
        gl.uniform1f(sL.uWaveT, wt);
        gl.uniform1f(sL.uExplode, explodeVal);

        gl.enable(gl.RASTERIZER_DISCARD);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, gpu.tf[dst]);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, data.count);
        gl.endTransformFeedback();
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        gl.disable(gl.RASTERIZER_DISCARD);
        gl.bindVertexArray(null);

        pmx = mx;
        pmy = my;
        mvx *= 0.72;
        mvy *= 0.72;
        idx = dst;
        drawIdx = dst;
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(renP);
      gl.bindVertexArray(gpu.rV[drawIdx]);
      gl.uniform2f(rL.uRes, W, H);
      gl.uniform2f(rL.uOrigin, ox, oy);
      gl.uniform1f(rL.uScale, scale);
      gl.uniform1f(rL.uDpr, dpr);
      gl.uniform1f(rL.uTime, simTime);
      gl.uniform1f(rL.uBoot, bootVal);
      gl.uniformMatrix3fv(rL.uRot, false, RMat);
      gl.uniform1f(rL.uNight, nightMix);
      gl.uniform2f(rL.uWavePos, waveX, waveY);
      gl.uniform1f(rL.uWaveT, wt);
      gl.uniform3f(rL.uGoldCol, palette[0], palette[1], palette[2]);
      gl.uniform3f(rL.uDarkCol, palette[3], palette[4], palette[5]);
      gl.uniform4f(rL.uQuietEllipse, eyeX, eyeY, quietRx, quietRy);
      gl.uniform2f(
        rL.uEditorialCalm,
        editorialRight,
        app.classList.contains('immersive') || app.classList.contains('v38-drawer-open') ? 1.0 : 0.0,
      );
      gl.uniform1f(rL.uDirKick, dirKickVal);
      gl.uniform1f(rL.uOverScene, app.dataset.land === 'points' ? 1 : 0);
      gl.uniform4f(rL.uCharWave, charWaveCol[0], charWaveCol[1], charWaveCol[2], charWaveStrength);
      const goal=focus>=0 ? 1 : 0;
      orbitMix=staticOnly?goal:orbitMix+(goal-orbitMix)*Math.min(1,dt*9.5);
      if(Math.abs(orbitMix-goal)<.002)orbitMix=goal;
      if(!focusHeld)laneTime+=dt;
      const blend=staticOnly?1:1-Math.exp(-dt*6.8);
      shapeOrbit+=((shape==='orbit'?1:0)-shapeOrbit)*blend;
      shapeTide+=((shape==='tide'?1:0)-shapeTide)*blend;
      gl.uniform2f(rL.uShape,shapeOrbit,shapeTide);
      gl.uniform4f(rL.uOrbit,eyeX,eyeY,Math.max(90,quietRx*1.042),orbitMix);
      gl.uniform4f(rL.uCourse,focus,-1,focusHeld?1:0,laneTime);
      const elapsed=moodAt<0?-1:(now-moodAt)/(mood===4?1780:mood===1?620:960);
      if(elapsed>=1||staticOnly)moodAt=-1;
      gl.uniform2f(rL.uEmote,mood,moodAt<0?-1:Math.max(0,elapsed));
      gl.uniform4fv(rL.uStarlight,starlight);
      gl.drawArrays(gl.POINTS, 0, data.count);
      gl.bindVertexArray(null);
    }

    function loop(now) {
      raf = 0;
      if (!shouldRun()) return;
      if (isReduced()) {
        renderFrame(now, 0.016, true);
        return;
      }
      // Keep physics in seconds and carry the next deadline across refresh
      // boundaries. Do not re-simulate missed frames after a blocked renderer.
      const active = now < activeUntil || waveStart >= 0 || bootStart >= 0 || explodeStart >= 0 || moodAt >= 0;
      const hz = active ? 60 : app.classList.contains('v37-standby') || calmMode ? 20 : 30;
      const step = 1000 / hz;
      if (active && nextFrame - now > step) nextFrame = lastT + step;
      if (now + 0.65 < nextFrame) {
        raf = requestAnimationFrame(loop);
        return;
      }
      nextFrame = now - nextFrame >= step ? now + step : nextFrame + step;
      const dt = lastT ? Math.min(0.055, Math.max(0.001, (now - lastT) / 1000)) : 0.016;
      lastT = now;
      renderFrame(now, dt, false);
      // Stationary puzzles and paused timers retain the last composited
      // frame until a resize, user action or clock transition wakes them.
      const held=focus>=0&&focusHeld;
      const settled=orbitMix===1&&moodAt<0&&waveStart<0&&bootStart<0&&explodeStart<0&&
        Math.abs(eyeX-targetEyeX)+Math.abs(eyeY-targetEyeY)<.25;
      if(!held||!settled)raf = requestAnimationFrame(loop);
    }

    function startLoop() {
      if (!shouldRun()) return;
      if (isReduced()) {
        renderFrame(performance.now(), 0.016, true);
        return;
      }
      if (!raf) {
        geometryDirty = true;
        nextFrame = 0;
        lastT = performance.now();
        raf = requestAnimationFrame(loop);
      }
    }

    function stopLoop() {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }

    function syncRunning() {
      invalidateGeometry();
      if (shouldRun()) startLoop();
      else stopLoop();
    }

    // Gentle fluid-spring pointer tracking across the entire viewport — ZERO camera drag-rotate & ZERO wheel-zoom!
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!shouldRun() || isReduced() || (focus>=0&&focusHeld)) {
          hover = false;
          return;
        }
        interact();
        const r = bounds || canvas.getBoundingClientRect();
        const inside =
          e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!inside) {
          hover = false;
          return;
        }
        const nx = e.clientX - r.left;
        const ny = e.clientY - r.top;
        if (!hover) {
          pmx = nx;
          pmy = ny;
          mx = nx;
          my = ny;
        }
        mvx = (nx - mx) * 32;
        mvy = (ny - my) * 32;
        mx = nx;
        my = ny;
        hover = true;
      },
      { passive: true },
    );

    window.addEventListener(
      'pointerleave',
      () => {
        hover = false;
        mvx = 0;
        mvy = 0;
      },
      { passive: true },
    );

    // Empty-background click triggers subtle expanding ring ripple; UI controls are strictly excluded
    app.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 || !shouldRun() || isReduced()) return;
        if (
          e.target.closest(
            'button, a, input, select, textarea, label, nav, aside, header, #petbox, #quickCast, #bank, #immerseDock, .hero-l, .v38-daily-card, #careBubble, .v38-drawer, #tab-roster .char-card, #tab-community .comm-card, #tab-community .note-card, #tab-appearance .section, #v37-sheet, #v37-cmd-wrap',
          )
        ) {
          return;
        }
        triggerShockwave(e.clientX, e.clientY);
      },
      { passive: true },
    );

    function triggerShockwave(clientX, clientY) {
      if (!shouldRun() || isReduced()) return;
      const r = canvas.getBoundingClientRect();
      waveX = typeof clientX === 'number' ? clientX - r.left : eyeX;
      waveY = typeof clientY === 'number' ? clientY - r.top : eyeY;
      waveStart = performance.now();
      K?.clickMark?.(clientX ?? r.left + waveX, clientY ?? r.top + waveY);
      startLoop();
    }

    function scatterAt(clientX, clientY, vx = 200, vy = -100) {
      if (!shouldRun() || isReduced()) return;
      const r = canvas.getBoundingClientRect();
      const nx = clientX - r.left;
      const ny = clientY - r.top;
      pmx = nx - vx * 0.02;
      pmy = ny - vy * 0.02;
      mx = nx;
      my = ny;
      mvx = vx;
      mvy = vy;
      hover = true;
      startLoop();
    }

    function coalesce(durationMs = 920) {
      if (!enabled) return;
      if (isReduced()) {
        bootVal = 1.0;
        bootStart = -1;
        renderFrame(performance.now(), 0.016, true);
        return;
      }
      bootDur = Math.max(240, Number(durationMs) || 920);
      bootStart = performance.now();
      bootVal = 0.0;
      startLoop();
    }

    function getScreenCenter() {
      const r = canvas.getBoundingClientRect();
      computeEyeAndOrigin();
      return { x: r.left + eyeX, y: r.top + eyeY, r: scale * 0.72 };
    }

    function setCalm(on) {
      calmMode = Boolean(on);
    }

    function setPalette(arr) {
      if (Array.isArray(arr) && arr.length >= 6) {
        targetPalette = arr.slice(0, 6).map((v) => Number(v) || 0);
        if (isReduced() && shouldRun()) {
          palette = [...targetPalette];
          renderFrame(performance.now(), 0.016, true);
        }
      }
    }

    function parseHexRgb01(hex) {
      const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
      if (!m) return null;
      const v = parseInt(m[1], 16);
      return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
    }

    window.addEventListener('v37-character-change', (e) => {
      invalidateGeometry();
      const parsedAcc = parseHexRgb01(e.detail?.accentColor);
      if (parsedAcc) charWaveCol = parsedAcc;
      if (!e.detail?.firstMount && !isReduced()) {
        const now = performance.now();
        explodeStart = now;
        dirKickStart = now;
        dirKickDir = Number(e.detail?.dir) < 0 ? -1 : 1;
        waveX = targetEyeX;
        waveY = targetEyeY;
        waveStart = now;
        charWaveStrength = parsedAcc ? 1.0 : 0.45;
      }
      startLoop();
    });

    window.addEventListener('v37-planet-pulse', () => {
      if (!shouldRun() || isReduced()) return;
      waveX = eyeX;
      waveY = eyeY;
      waveStart = performance.now();
      startLoop();
    });

    window.addEventListener('v37-immersive', () => {
      requestAnimationFrame(resize);
      setTimeout(resize, 200);
    });

    window.addEventListener('v37-prefs', (e) => {
      configureQuality(e.detail?.planet);
      if (shouldRun()) {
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
      if (shouldRun()) requestAnimationFrame(resize);
    });

    const mo = new MutationObserver(syncRunning);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-window-hidden', 'data-game-paused', 'data-theme', 'data-tone', 'data-planet'],
    });
    mo.observe(app, { attributes: true, attributeFilter: ['class', 'data-active', 'data-land'] });
    document.addEventListener('visibilitychange', syncRunning);
    const geometry = new ResizeObserver(resize);
    for (const el of [app, petbox, heroL, document.getElementById('stage')]) if (el) geometry.observe(el);
    app.addEventListener('transitionend', invalidateGeometry, true);
    app.addEventListener('animationend', invalidateGeometry, true);

    configureQuality(K?.getPrefs?.()?.planet || 'high');
    resize();
    syncRunning();

    const api = {
      engine: 'mobius-webgl2-v38',
      setFocus, setStarlight, setShape, react,
      coalesce,
      triggerShockwave,
      scatterAt,
      getScreenCenter,
      syncRunning,
      setCalm,
      setPalette,
      getRotation: () => ({ pitch: PITCH, yaw: YAW, scale, locked: true }),
      getStats: () => ({
        engine: 'mobius-webgl2-v38',
        enabled,
        quality,
        particles: data?.count || 0,
        shape, focus, focusHeld,
        calm: calmMode,
        cameraLocked: true,
        pitch: PITCH,
        yaw: YAW,
        scale,
        running: Boolean(raf),
        frameCount,
        glError: gl.getError(),
        docHidden: document.hidden,
        reduced: isReduced(),
      }),
    };
    window.__ShoreMobiusInstance = api;
    window.ShorePlanet = api;
    return api;
  }

  // =====================================================================
  // ONE-SHOT ~3.4s PALE-GOLD × SMOKY-OBSIDIAN MÖBIUS WAVE-CONVERGENCE OPENING
  // (Preserves { classic: true } red spider-lily lighthouse replay via classicOpening)
  // =====================================================================
  const OPENING_SEEN_KEY = 'omni-ui-opening-seen';

  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function easeOutCubic(x) {
    const t = Math.max(0, Math.min(1, x));
    return 1 - Math.pow(1 - t, 3);
  }

  function releaseHomeAfterOpening(skipStagger) {
    const K = window.ShoreKinetics;
    const app = document.querySelector('.app');
    if (!app) return;
    app.classList.remove('v37-opening-hold');
    window.ShorePlanet?.syncRunning?.();
    if (skipStagger || K?.effectiveMotion?.() !== 'full') return;
    const home = document.querySelector('#tab-home.active');
    if (home && app.dataset.active === 'home') {
      const nm = document.getElementById('partnerName');
      if (nm?.title && window.Lettering) {
        window.Lettering.render(nm, nm.title, { tier: 'name', size: 74 });
      }
      window.ShorePlanet?.coalesce?.(880);
      const els = [...home.querySelectorAll('[data-in]')];
      els.forEach((el, idx) => {
        if (el !== nm && K?.A) {
          K.A(
            el,
            [
              { opacity: 0, translate: '0 8px' },
              { opacity: 1, translate: 'none' },
            ],
            { duration: 260, delay: 90 + Math.min(5, idx) * 32, easing: K.E.expo },
          );
        }
      });
    }
  }

  function createMobiusOpeningRenderer(canvas, tone = 'soft', theme = 'qinglan') {
    const ctx = canvas.getContext('2d');
    const isLow = theme === 'ink' || (theme === 'qinglan' && tone === 'low');
    const isBright = theme === 'paper' || tone === 'bright';
    const bgTop = isLow ? '#3a5d84' : isBright ? '#cce2f7' : '#8cb3d8';
    const bgMid = isLow ? '#6287ad' : isBright ? '#edf6ff' : '#c6daea';
    const bgBot = isLow ? '#8fa8c2' : isBright ? '#e0eefb' : '#b2cbe2';

    const rng = makeRng(2026380);
    const motes = Array.from({ length: 340 }, (_, i) => ({
      u: i / 340,
      strand: i % 2,
      rad: 6 + rng() * 28,
      ph: rng() * Math.PI * 2,
      sz: 1.1 + Math.pow(rng(), 2) * 2.6,
      scatterX: (rng() - 0.5) * 1.4,
      scatterY: (rng() - 0.5) * 1.1,
    }));

    let W = 1280;
    let H = 760;
    let dpr = 1;

    function resize() {
      W = Math.max(320, window.innerWidth || 1280);
      H = Math.max(320, window.innerHeight || 760);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    function mobiusPoint2D(u, t, scale, cx, cy) {
      const a = u * Math.PI * 2;
      const x = (1.92 * Math.cos(a) + 0.15 * Math.cos(2 * a)) * scale;
      const y = (0.72 * Math.sin(2 * a) + 0.22 * Math.sin(a + t * 0.7)) * scale;
      const z = 0.58 * Math.sin(a) + 0.18 * Math.cos(2 * a);
      const persp = 3.6 / (3.6 - z * 0.65);
      return { x: cx + x * persp, y: cy - y * persp, persp, z };
    }

    function drawStarFlare(x, y, r, alpha) {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.16, 'rgba(255, 246, 214, 0.92)');
      g.addColorStop(0.45, 'rgba(255, 236, 172, 0.36)');
      g.addColorStop(1, 'rgba(255, 236, 172, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - r * 1.45, y);
      ctx.lineTo(x + r * 1.45, y);
      ctx.moveTo(x, y - r * 0.85);
      ctx.lineTo(x, y + r * 0.85);
      ctx.stroke();
      ctx.restore();
    }

    function render(sec) {
      ctx.clearRect(0, 0, W, H);

      // 1. Qinglan coastal horizon backdrop
      const bg = ctx.createLinearGradient(0, 0, W * 0.25, H);
      bg.addColorStop(0, bgTop);
      bg.addColorStop(0.54, bgMid);
      bg.addColorStop(1, bgBot);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const cx = W * 0.5;
      const cy = H * 0.5;
      const sc = Math.min(W * 0.19, H * 0.31);
      const conv = easeOutCubic(sec / 0.68);
      const twistSweep = smoothstep(0.0, 0.76, sec);

      // 2. Twin Pale-Gold & Smoky-Obsidian coastal arcs converging quickly (0 -> 0.76s)
      const STEPS = 150;
      for (let strand = 0; strand < 2; strand++) {
        const isGold = strand === 0;
        for (let fil = 0; fil < 2; fil++) {
          const ff = (fil - 0.5) * 9;
          ctx.save();
          ctx.beginPath();
          const maxStep = Math.max(8, Math.floor(STEPS * Math.min(1, twistSweep * 1.15)));
          for (let i = 0; i <= maxStep; i++) {
            const u = i / STEPS;
            const pt = mobiusPoint2D(u, sec * 1.6, sc, cx, cy);
            const helixAng = u * Math.PI * 2 * 6 + (isGold ? 0 : 2.72) - sec * 2.2;
            const hx = Math.cos(helixAng) * (20 + ff) * pt.persp;
            const hy = Math.sin(helixAng) * (14 + ff * 0.6) * pt.persp;
            const startX = isGold ? -60 + u * (W + 120) : W + 60 - u * (W + 120);
            const startY = cy + Math.sin(u * Math.PI * 3 + strand * 2.2) * H * 0.18;
            const px = startX + (pt.x + hx - startX) * conv;
            const py = startY + (pt.y + hy - startY) * conv;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = isGold
            ? fil === 0
              ? 'rgba(255, 241, 185, 0.86)'
              : 'rgba(255, 250, 222, 0.44)'
            : 'rgba(64, 78, 102, 0.36)';
          ctx.lineWidth = fil === 0 ? 1.9 : 1.0;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Beacon core ignites first (0 -> 0.42s), sweeping beam across water to brand mark (0.32 -> 1.02s)
      const veil = smoothstep(0.28, 0.86, sec) * (1 - smoothstep(1.08, 1.48, sec));
      if (veil > 0.01) {
        const sweepX = -W * 0.25 + smoothstep(0.26, 0.96, sec) * W * 1.5;
        ctx.save();
        const vg = ctx.createLinearGradient(sweepX - 200, 0, sweepX + 200, H * 0.42);
        vg.addColorStop(0, 'rgba(255, 255, 255, 0)');
        vg.addColorStop(0.48, `rgba(245, 251, 255, ${(0.50 * veil).toFixed(3)})`);
        vg.addColorStop(0.54, `rgba(255, 241, 185, ${(0.32 * veil).toFixed(3)})`);
        vg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      const flareAlpha = smoothstep(0.05, 0.38, sec) * (1 - smoothstep(0.92, 1.32, sec));
      drawStarFlare(cx, cy, 118 + 38 * Math.sin(sec * 3.2), flareAlpha * 0.86);
    }

    function dispose() {
      canvas.width = 1;
      canvas.height = 1;
    }

    return { render, resize, duration: 1.55, dispose };
  }

  function wrapShoreOpening(classicOpening) {
    if (!window.settingsAPI || !classicOpening) return classicOpening;
    const K = window.ShoreKinetics;

    function playDawnLighthouseOpening(opts = {}) {
      const result = classicOpening.replay({ ...opts, classic: !!opts.classic });
      window.ShoreOpeningScore?.start(classicOpening, opts);
      return result;
    }

    function maybePlay() {
      const policy = K?.getPrefs?.()?.opening || 'launch';
      if (policy === 'off' || K?.effectiveMotion?.() === 'off') {
        releaseHomeAfterOpening(true);
        return false;
      }
      const hashRoute = String(location.hash || '').replace(/^#/, '').trim();
      if (hashRoute && hashRoute !== 'home') {
        releaseHomeAfterOpening(true);
        return false;
      }
      if (policy === 'launch') {
        const bootToken = new URLSearchParams(location.search).get('boot') || 'v38-dawn-mobius';
        try {
          if (localStorage.getItem(OPENING_SEEN_KEY) === bootToken) {
            releaseHomeAfterOpening(false);
            return false;
          }
          localStorage.setItem(OPENING_SEEN_KEY, bootToken);
        } catch {}
      }
      playDawnLighthouseOpening();
      return true;
    }

    const brandHost = document.querySelector('.coastBrand');
    if (brandHost && !brandHost.dataset.replayBound) {
      brandHost.dataset.replayBound = '1';
      brandHost.title = '回到陪伴主页（右键或 Shift+点击可重播破晓灯塔开场艺术）';
      brandHost.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.__BS_CONTROL__?.openPage?.('home');
        playDawnLighthouseOpening();
      });
      brandHost.addEventListener('click', (e) => {
        if (e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          window.__BS_CONTROL__?.openPage?.('home');
          playDawnLighthouseOpening();
        }
      }, true);
    }

    const wrapped = {
      maybePlay,
      play: (opts = {}) => playDawnLighthouseOpening(opts),
      replay: (opts = {}) => playDawnLighthouseOpening(opts),
      skip() {
        window.ShoreOpeningScore?.stop();
        return classicOpening?.skip?.();
      },
      seek(t) {
        window.ShoreOpeningScore?.stop();
        return classicOpening?.seek?.(t);
      },
      get duration() {
        return classicOpening?.duration ?? 4.15;
      },
      get time() {
        return classicOpening?.time ?? 0;
      },
      isPlaying: () => Boolean(classicOpening?.isPlaying?.()),
    };
    window.ShoreOpening = wrapped;
    return wrapped;
  }

  // Share the original soft sprite and four-ray highlights with the landscape.
  window.ShorePointFragment = REN_FS;
  window.__ShoreMobiusInstalled = true;
  window.__ShoreMobiusCreate = createMobiusPlanet;
  window.__ShoreMobiusWrapOpening = wrapShoreOpening;
})();
