// Black Shores Terminal v3.7 — Signature Effect 7.1: Architectural Wireframe Opening ("黑海岸终端塔")
// 100% original procedural Black Shores Lighthouse geometry (zero copied reference coordinates):
// coastal rock steps, 3 distant islands, giant tidal-gate arc, tapered lighthouse tower,
// trussed walkways, zigzag external stairs, faceted lantern room, resonance antenna mast.
// Timeline (4.6s): 0-2.2s bottom-to-top wireframe print + bloom -> 1.8-3.5s grayscale facade + grain + difference wedges
// -> 3.15s lantern ignition + sweeping beam -> 3.55-4.55s particle peel-off coalescing into Home's 3D Particle Planet + staggered UI entrance.
import { A, E, clamp, ease3, getPrefs, effectiveMotion, createWireframeEngine, enterPage, uiTick } from './kinetics.js';

const SEEN_KEY = 'omni-ui-opening-seen';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGrainPattern(ctx, darkTheme) {
  const g = document.createElement('canvas');
  g.width = 96;
  g.height = 96;
  const gx = g.getContext('2d');
  const img = gx.createImageData(96, 96);
  const rand = mulberry32(0x370796);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = darkTheme ? (160 + ((rand() * 85) | 0)) : (20 + ((rand() * 65) | 0));
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 18 + ((rand() * 26) | 0);
  }
  gx.putImageData(img, 0, 0);
  return ctx.createPattern(g, 'repeat');
}

// Procedural Black Shores Terminal Tower ("黑海岸终端塔")
function buildTowerScene(W, H) {
  const eng = createWireframeEngine(W, H);
  const rand = mulberry32(0xB50737);
  const horizonY = H * 0.77;
  const cx = W * 0.56;
  const baseY = horizonY + H * 0.04;
  const towerH = Math.min(H * 0.62, 460);
  const topY = baseY - towerH;
  const baseW = Math.min(W * 0.072, 74);
  const topW = baseW * 0.44;
  const lanternY = topY + towerH * 0.14;
  const lanternH = towerH * 0.115;

  const planes = []; // { pts: [[x,y],...], shade: 0..1, delay: s }
  const peelSeeds = []; // Sampled wireframe points for beam peel-off

  const sampleLine = (x1, y1, x2, y2, n = 3) => {
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      peelSeeds.push({
        x: x1 + (x2 - x1) * f,
        y: y1 + (y2 - y1) * f,
        phase: rand(),
        size: 1.5 + rand() * 2.2,
      });
    }
  };

  // 1. Drafting horizon & coastal datum grid (near-to-far)
  eng.addWire(W * 0.06, horizonY, W * 0.94, horizonY, 0.75, 0.42, 0.04, 0.65);
  eng.addWire(cx, topY - 56, cx, baseY + 52, 0.5, 0.22, 0.08, 0.75);
  for (let i = 1; i <= 4; i++) {
    const ry = horizonY + i * 16 + i * i * 3;
    const span = W * (0.28 + i * 0.07);
    eng.addWire(cx - span, ry, cx + span * 0.82, ry, 0.55, 0.24 - i * 0.035, 0.14 + i * 0.06, 0.5);
  }

  // 2. Giant Circular Tidal Gate Arc behind tower (far depth layer)
  const gateR = Math.min(W, H) * 0.36;
  const gateY = horizonY - gateR * 0.16;
  const arcPts = [];
  const innerArcPts = [];
  for (let i = 0; i <= 36; i++) {
    const a = Math.PI * 1.07 + (i / 36) * Math.PI * 0.86;
    arcPts.push([cx + Math.cos(a) * gateR, gateY + Math.sin(a) * gateR]);
    innerArcPts.push([cx + Math.cos(a) * (gateR * 0.89), gateY + Math.sin(a) * (gateR * 0.89)]);
    if (i % 6 === 0) {
      eng.addWire(
        cx + Math.cos(a) * (gateR * 0.89),
        gateY + Math.sin(a) * (gateR * 0.89),
        cx + Math.cos(a) * (gateR * 1.03),
        gateY + Math.sin(a) * (gateR * 1.03),
        0.7, 0.36, 0.78 + i * 0.015, 0.25,
      );
    }
  }
  eng.addPolyline(arcPts, 1.15, 0.62, 0.68, 0.022, 0.34);
  eng.addPolyline(innerArcPts, 0.65, 0.34, 0.86, 0.02, 0.32);

  // 3. Three Distant Island Silhouettes (听潮屿 left, 云帆岬 mid-left, 星簇礁 right)
  // 3a. Echo Isle (domed rotunda)
  const ix1 = W * 0.19;
  const iy1 = horizonY;
  const echoPoly = [
    [ix1 - 88, iy1], [ix1 - 62, iy1 - 18], [ix1 - 32, iy1 - 24],
    [ix1 - 24, iy1 - 48], [ix1, iy1 - 62], [ix1 + 24, iy1 - 48],
    [ix1 + 32, iy1 - 22], [ix1 + 70, iy1 - 12], [ix1 + 92, iy1],
  ];
  eng.addPolyline(echoPoly, 0.8, 0.54, 0.62, 0.045, 0.36);
  planes.push({ pts: echoPoly, shade: 0.24, delay: 2.05 });

  // 3b. Sail Cape (twin arched acoustic shells)
  const ix2 = W * 0.36;
  const sailPoly = [
    [ix2 - 58, iy1], [ix2 - 44, iy1 - 14], [ix2 - 22, iy1 - 40],
    [ix2 - 4, iy1 - 18], [ix2 + 12, iy1 - 34], [ix2 + 34, iy1 - 14], [ix2 + 54, iy1],
  ];
  eng.addPolyline(sailPoly, 0.75, 0.48, 0.76, 0.04, 0.34);
  planes.push({ pts: sailPoly, shade: 0.2, delay: 2.15 });

  // 3c. Prism Reef (three spire-flower masts)
  const ix3 = W * 0.84;
  const reefPoly = [
    [ix3 - 76, iy1], [ix3 - 48, iy1 - 15], [ix3 - 12, iy1 - 24], [ix3 + 36, iy1 - 18], [ix3 + 82, iy1],
  ];
  eng.addPolyline(reefPoly, 0.8, 0.5, 0.84, 0.04, 0.32);
  planes.push({ pts: reefPoly, shade: 0.22, delay: 2.2 });
  for (const [ox, h] of [[-22, 54], [6, 70], [32, 46]]) {
    eng.addWire(ix3 + ox, iy1 - 18, ix3 + ox, iy1 - 18 - h, 0.8, 0.52, 0.98 + rand() * 0.15, 0.32);
    eng.addWire(ix3 + ox - 11, iy1 - 18 - h + 6, ix3 + ox + 11, iy1 - 18 - h + 6, 0.7, 0.45, 1.12, 0.22);
  }

  // 4. Stepped Coastal Basalt Rock Terraces (foreground foundation, earliest growth)
  const rockSteps = [
    [[cx - 196, baseY + 38], [cx - 148, baseY + 14], [cx - 88, baseY + 8], [cx - 56, baseY - 10], [cx + 68, baseY - 10], [cx + 104, baseY + 12], [cx + 178, baseY + 26], [cx + 210, baseY + 38]],
    [[cx - 124, baseY + 8], [cx - 90, baseY - 14], [cx - 46, baseY - 22], [cx + 50, baseY - 22], [cx + 88, baseY - 10], [cx + 122, baseY + 8]],
  ];
  rockSteps.forEach((poly, k) => {
    eng.addPolyline(poly, 1.05 - k * 0.15, 0.78, 0.06 + k * 0.12, 0.035, 0.36);
    planes.push({ pts: poly, shade: 0.36 + k * 0.12, delay: 1.82 + k * 0.1 });
  });
  // Vertical basalt facet seams
  for (const dx of [-132, -88, -48, 0, 50, 94, 140]) {
    eng.addWire(cx + dx, baseY + 34, cx + dx * 0.86, baseY - 12, 0.65, 0.4, 0.14 + Math.abs(dx) * 0.001, 0.28);
  }

  // 5. Tapered Lighthouse Tower Shaft (bottom-to-top)
  const shaftBotY = baseY - 22;
  const shaftTopY = lanternY + lanternH;
  const lxBot = cx - baseW;
  const rxBot = cx + baseW;
  const lxTop = cx - topW;
  const rxTop = cx + topW;
  const midBot = cx - baseW * 0.14;
  const midTop = cx - topW * 0.14;

  // Lit left facet & shaded right facet planes
  planes.push({
    pts: [[lxBot, shaftBotY], [midBot, shaftBotY], [midTop, shaftTopY], [lxTop, shaftTopY]],
    shade: 0.66,
    delay: 1.9,
  });
  planes.push({
    pts: [[midBot, shaftBotY], [rxBot, shaftBotY], [rxTop, shaftTopY], [midTop, shaftTopY]],
    shade: 0.38,
    delay: 1.96,
  });

  // Main outer & spine structural edges growing bottom -> top
  eng.addWire(lxBot, shaftBotY, lxTop, shaftTopY, 1.45, 0.96, 0.24, 0.85);
  eng.addWire(rxBot, shaftBotY, rxTop, shaftTopY, 1.45, 0.96, 0.28, 0.85);
  eng.addWire(midBot, shaftBotY, midTop, shaftTopY, 0.95, 0.72, 0.34, 0.82);
  sampleLine(lxBot, shaftBotY, lxTop, shaftTopY, 22);
  sampleLine(rxBot, shaftBotY, rxTop, shaftTopY, 22);
  sampleLine(midBot, shaftBotY, midTop, shaftTopY, 14);

  // Horizontal structural ribs + slit observation windows
  const tiers = 9;
  for (let i = 0; i <= tiers; i++) {
    const f = i / tiers;
    const y = shaftBotY - (shaftBotY - shaftTopY) * f;
    const xl = lxBot + (lxTop - lxBot) * f;
    const xr = rxBot + (rxTop - rxBot) * f;
    const st = 0.32 + f * 0.76;
    eng.addWire(xl, y, xr, y, i % 3 === 0 ? 1.05 : 0.65, 0.68, st, 0.32);
    if (i > 0 && i < tiers && i % 2 === 1) {
      const ww = (xr - xl) * 0.22;
      eng.addBox(cx - ww * 0.5, y + 6, ww, 14, 0.75, 0.75, st + 0.1, 0.24);
    }
    sampleLine(xl, y, xr, y, 4);
  }

  // 6. External Zigzag Steel Stairwell climbing the left flank
  const stairLevels = 6;
  for (let i = 0; i < stairLevels; i++) {
    const f0 = i / stairLevels;
    const f1 = (i + 1) / stairLevels;
    const y0 = shaftBotY - (shaftBotY - shaftTopY) * (f0 * 0.82);
    const y1 = shaftBotY - (shaftBotY - shaftTopY) * (f1 * 0.82);
    const edge0 = lxBot + (lxTop - lxBot) * (f0 * 0.82);
    const edge1 = lxBot + (lxTop - lxBot) * (f1 * 0.82);
    const out = 22;
    const xA = i % 2 === 0 ? edge0 : edge0 - out;
    const xB = i % 2 === 0 ? edge1 - out : edge1;
    const st = 0.48 + f0 * 0.74;
    eng.addWire(xA, y0, xB, y1, 0.85, 0.76, st, 0.26);
    eng.addWire(edge0 - out, y0, edge0, y0, 0.65, 0.52, st + 0.05, 0.2);
    sampleLine(xA, y0, xB, y1, 3);
  }
  eng.addWire(lxBot - 22, shaftBotY, lxTop - 16, shaftBotY - (shaftBotY - shaftTopY) * 0.82, 0.7, 0.52, 0.52, 0.78);

  // 7. Two Trussed Cantilevered Walkways (lower deck & upper service bridge)
  for (const [frac, spanL, spanR, h, st] of [
    [0.44, 138, 96, 16, 0.84],
    [0.78, 86, 152, 14, 1.12],
  ]) {
    const y = shaftBotY - (shaftBotY - shaftTopY) * frac;
    const xl = cx - spanL;
    const xr = cx + spanR;
    eng.addWire(xl, y, xr, y, 1.15, 0.88, st, 0.44);
    eng.addWire(xl, y - h, xr, y - h, 0.9, 0.74, st + 0.08, 0.42);
    // Diagonal truss X-bracing
    const bays = Math.max(5, Math.round((xr - xl) / 28));
    const stepX = (xr - xl) / bays;
    for (let b = 0; b < bays; b++) {
      const bx0 = xl + b * stepX;
      const bx1 = bx0 + stepX;
      eng.addWire(bx0, y, bx1, y - h, 0.6, 0.48, st + 0.14 + b * 0.028, 0.22);
      eng.addWire(bx0, y - h, bx1, y, 0.5, 0.34, st + 0.18 + b * 0.028, 0.22);
    }
    // Diagonal under-struts back to tower shaft
    const shaftHalf = baseW + (topW - baseW) * frac;
    eng.addWire(xl + 16, y, cx - shaftHalf, y + 36, 0.9, 0.7, st + 0.1, 0.3);
    eng.addWire(xr - 16, y, cx + shaftHalf, y + 36, 0.9, 0.7, st + 0.12, 0.3);
    sampleLine(xl, y, xr, y, 10);
  }

  // 8. Faceted Lantern Room + Gallery Deck
  const galW = topW * 1.48;
  eng.addBox(cx - galW, shaftTopY - 8, galW * 2, 8, 1.15, 0.9, 1.18, 0.32);
  const lanW = topW * 1.06;
  const lanTop = lanternY;
  const lanBot = shaftTopY - 8;
  eng.addBox(cx - lanW, lanTop, lanW * 2, lanBot - lanTop, 1.25, 0.95, 1.28, 0.36);
  planes.push({
    pts: [[cx - lanW, lanBot], [cx + lanW, lanBot], [cx + lanW, lanTop], [cx - lanW, lanTop]],
    shade: 0.2,
    delay: 2.15,
  });
  // Mullions inside lantern room
  for (let m = -2; m <= 2; m++) {
    const mx = cx + (m / 2.6) * lanW;
    eng.addWire(mx, lanBot, mx, lanTop, 0.75, 0.72, 1.38 + Math.abs(m) * 0.04, 0.26);
  }
  // Faceted cap roof
  const capApexY = lanTop - 26;
  const capPoly = [[cx - lanW * 1.15, lanTop], [cx - lanW * 0.45, capApexY + 8], [cx, capApexY], [cx + lanW * 0.45, capApexY + 8], [cx + lanW * 1.15, lanTop]];
  eng.addPolyline(capPoly, 1.2, 0.92, 1.46, 0.04, 0.28);
  planes.push({ pts: capPoly, shade: 0.78, delay: 2.18 });
  sampleLine(cx - lanW, lanTop, cx + lanW, lanBot, 10);

  // 9. Upper Resonance Antenna Mast & Diamond Calibration Crest
  const mastTop = Math.max(38, capApexY - towerH * 0.21);
  eng.addWire(cx, capApexY, cx, mastTop, 1.3, 0.96, 1.56, 0.48);
  // Cross arms + diamond crest
  const dY = mastTop + 26;
  eng.addPolyline([[cx, dY - 14], [cx + 14, dY], [cx, dY + 14], [cx - 14, dY], [cx, dY - 14]], 1.05, 0.9, 1.78, 0.03, 0.22);
  eng.addWire(cx - 28, dY + 26, cx + 28, dY + 26, 0.85, 0.74, 1.72, 0.26);
  eng.addWire(cx - 16, dY + 42, cx + 16, dY + 42, 0.75, 0.68, 1.66, 0.24);
  sampleLine(cx, capApexY, cx, mastTop, 12);

  // Blueprint elevation ticks on right edge of tower
  for (const [ey, label] of [[baseY - 22, 'EL +00.0M'], [shaftBotY - (shaftBotY - shaftTopY) * 0.44, 'EL +42.0M'], [lanTop, 'EL +86.5M'], [mastTop, 'BS-TOWER 01']]) {
    eng.addWire(cx + galW + 46, ey, cx + galW + 78, ey, 0.6, 0.4, 1.42, 0.28);
    void label;
  }

  return {
    eng,
    planes,
    peelSeeds,
    lantern: { x: cx, y: (lanTop + lanBot) * 0.5, w: lanW, h: lanBot - lanTop },
    mastTop: { x: cx, y: mastTop },
    horizonY,
    cx,
    elevLabels: [
      [cx + galW + 84, baseY - 22, 'EL +00.0M'],
      [cx + galW + 84, shaftBotY - (shaftBotY - shaftTopY) * 0.44, 'EL +42.0M'],
      [cx + galW + 84, lanTop, 'EL +86.5M'],
      [cx + galW + 84, mastTop, 'BS-TOWER 01'],
    ],
  };
}

// Staggered Shell UI Entrance (called at 3.65s or on skip/reduced)
function revealShell(instant = false) {
  const app = document.querySelector('.app');
  if (app) app.classList.remove('v37-opening-hold');

  if (instant || effectiveMotion() !== 'full') {
    return;
  }

  // 1. Brand wordmark glyph-by-glyph rise + emblem rotate-in
  const emblem = document.querySelector('.rail .coastBrand .v37-emblem');
  if (emblem) {
    A(emblem, [
      { transform: 'rotate(-90deg) scale(.35)', opacity: 0 },
      { transform: 'rotate(0deg) scale(1)', opacity: 1 },
    ], { duration: 720, delay: 40, easing: E.snap });
  }
  const wm = document.getElementById('wordmark');
  if (wm) {
    const txt = wm.dataset.orig || wm.textContent || '黑海岸终端';
    wm.dataset.orig = txt;
    wm.textContent = '';
    [...txt].forEach((ch, i) => {
      const sp = document.createElement('span');
      sp.className = 'glyph';
      sp.textContent = ch;
      wm.append(sp);
      A(sp, [
        { opacity: 0, transform: 'translateY(14px) skewX(-12deg)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 540, delay: 70 + i * 52, easing: E.expo });
    });
  }

  // 2. Nav items slide in staggered
  document.querySelectorAll('.rail .nav-item').forEach((item, i) => {
    A(item, [
      { opacity: 0, transform: 'translateX(-18px)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 520, delay: 110 + i * 38, easing: E.expo });
  });

  // 3. Topbar hairline draws left-to-right
  const hl = document.querySelector('.top .hl');
  if (hl) {
    hl.style.transformOrigin = 'left center';
    A(hl, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 680, delay: 140, easing: E.expo });
  }

  // 4. Home page staggered reveal
  const home = document.getElementById('tab-home');
  if (home && home.classList.contains('active')) {
    enterPage(home, 180);
  }
}

export function installOpening() {
  if (!window.settingsAPI) return null;

  let activeRun = null;

  function play(opts = {}) {
    if (activeRun) activeRun.finish(true);

    const motion = effectiveMotion();
    if (motion === 'off' && !opts.force) {
      revealShell(true);
      return;
    }

    const wrap = document.createElement('div');
    wrap.id = 'v37-opening';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483500;overflow:hidden;pointer-events:auto;';

    const cs = getComputedStyle(document.documentElement);
    const prefs = getPrefs();
    const dark = prefs.theme !== 'paper';
    const bgCol = cs.getPropertyValue('--ink').trim() || (dark ? '#0b0d10' : '#e6e5e0');
    const fgCol = cs.getPropertyValue('--paper').trim() || (dark ? '#ecebe6' : '#111317');
    const accCol = cs.getPropertyValue(dark ? '--acc' : '--accT').trim() || '#35e3c1';
    const muteCol = cs.getPropertyValue('--mute').trim() || '#8b919a';

    // Reduced motion: serene 600ms dark-veil + emblem fade-in
    if (motion === 'reduced' && !opts.force) {
      wrap.style.background = bgCol;
      wrap.style.display = 'grid';
      wrap.style.placeItems = 'center';
      const mark = document.createElement('div');
      mark.style.cssText = `text-align:center;color:${fgCol};font:700 18px "Microsoft YaHei UI",sans-serif;letter-spacing:.28em;`;
      mark.innerHTML = `<div style="color:${accCol};font:10px 'Cascadia Mono',monospace;letter-spacing:.34em;margin-bottom:8px">BLACK SHORES TERMINAL</div><div>黑海岸终端</div>`;
      wrap.append(mark);
      document.body.append(wrap);
      const a = A(wrap, [{ opacity: 1 }, { opacity: 0 }], { duration: 600, delay: 140, easing: E.out, fill: 'forwards' });
      const done = () => {
        wrap.remove();
        revealShell(true);
        activeRun = null;
      };
      activeRun = { finish: done };
      if (a) a.finished.then(done, done);
      else setTimeout(done, 760);
      return;
    }

    const app = document.querySelector('.app');
    if (app) app.classList.add('v37-opening-hold');

    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;cursor:pointer;';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Bottom-right cut-corner Skip button
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'cut-sm';
    skipBtn.textContent = '跳过开场 · ESC';
    skipBtn.style.cssText = `
      position:absolute;right:28px;bottom:24px;z-index:5;height:36px;padding:0 16px;
      border:1px solid ${dark ? 'rgba(236,235,230,.32)' : 'rgba(17,19,23,.32)'};
      background:${dark ? 'rgba(11,13,16,.84)' : 'rgba(230,229,224,.88)'};
      color:${fgCol};font:600 11px "Cascadia Mono","Microsoft YaHei UI",monospace;letter-spacing:.18em;
      cursor:pointer;
    `;

    // Bottom-left telemetry tag
    const tag = document.createElement('div');
    tag.style.cssText = `
      position:absolute;left:32px;bottom:28px;z-index:4;pointer-events:none;
      font:10px "Cascadia Mono",monospace;letter-spacing:.26em;color:${muteCol};
    `;
    tag.textContent = 'BS-TOWER 01 // ARCHITECTURAL WIREFRAME BOOT';

    wrap.append(cv, tag, skipBtn);
    document.body.append(wrap);

    const scene = buildTowerScene(W, H);
    const grain = makeGrainPattern(ctx, dark);
    const planeCv = document.createElement('canvas');
    planeCv.width = Math.round(W * dpr);
    planeCv.height = Math.round(H * dpr);
    const pctx = planeCv.getContext('2d');
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let shellRevealed = false;
    let planetCoalesced = false;
    const t0 = performance.now();
    const TOTAL = 4.65;

    function cleanup(skipped = false) {
      if (!activeRun) return;
      activeRun = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKey, true);
      scene.eng.dispose();
      cv.width = 1;
      cv.height = 1;
      planeCv.width = 1;
      planeCv.height = 1;
      wrap.remove();
      if (!shellRevealed) {
        shellRevealed = true;
        revealShell(skipped);
      }
      if (skipped) {
        window.ShorePlanet?.syncRunning?.();
      }
    }

    function onKey(e) {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        uiTick('click');
        cleanup(true);
      }
    }
    window.addEventListener('keydown', onKey, true);
    skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      uiTick('click');
      cleanup(true);
    });
    cv.addEventListener('click', () => {
      uiTick('click');
      cleanup(true);
    });

    activeRun = { finish: cleanup };

    function render(now) {
      if (!activeRun) return;
      const t = (now - t0) / 1000;

      // Trigger planet coalescence & staggered shell reveal at 3.60s
      if (t >= 3.6 && !shellRevealed) {
        shellRevealed = true;
        revealShell(false);
      }
      if (t >= 3.62 && !planetCoalesced) {
        planetCoalesced = true;
        window.ShorePlanet?.coalesce?.(960);
      }

      if (t >= TOTAL) {
        cleanup(false);
        return;
      }

      const bgAlpha = t < 3.55 ? 1 : clamp(1 - (t - 3.55) / 0.85);
      const structureAlpha = t < 3.62 ? 1 : clamp(1 - (t - 3.62) / 0.72);
      const hudAlpha = t < 3.18 ? 1 : clamp(1 - (t - 3.18) / 0.36);
      tag.style.opacity = String(hudAlpha);
      skipBtn.style.opacity = String(hudAlpha);

      ctx.clearRect(0, 0, W, H);
      // Solid backdrop fading away smoothly to reveal the live Home stage & Planet
      ctx.fillStyle = bgCol;
      ctx.globalAlpha = bgAlpha;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural dot grid
      ctx.globalAlpha = bgAlpha * 0.16;
      ctx.strokeStyle = muteCol;
      ctx.lineWidth = 0.6;
      for (let gx = 64; gx < W; gx += 128) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Phase 2 (1.8-3.6s): Grayscale ink-to-paper architectural planes with procedural source-atop grain
      if (t > 1.75 && structureAlpha > 0.01) {
        pctx.clearRect(0, 0, W, H);
        let anyPlane = false;
        for (const pl of scene.planes) {
          const p = ease3((t - pl.delay) / 0.95);
          if (p <= 0) continue;
          anyPlane = true;
          const lum = dark
            ? Math.round(16 + pl.shade * 58)
            : Math.round(220 - pl.shade * 78);
          pctx.globalAlpha = p * 0.86 * structureAlpha;
          pctx.fillStyle = `rgb(${lum},${lum + 2},${lum + 4})`;
          pctx.beginPath();
          pl.pts.forEach(([x, y], i) => (i === 0 ? pctx.moveTo(x, y) : pctx.lineTo(x, y)));
          pctx.closePath();
          pctx.fill();
        }
        if (anyPlane && grain) {
          pctx.globalCompositeOperation = 'source-atop';
          pctx.globalAlpha = 0.7 * structureAlpha;
          pctx.fillStyle = grain;
          pctx.fillRect(0, 0, W, H);
          pctx.globalCompositeOperation = 'source-over';
          pctx.globalAlpha = 1;
        }
        ctx.drawImage(planeCv, 0, 0, W, H);
      }

      // Phase 1 & ongoing: Wireframe print + dual-pass bloom
      if (structureAlpha > 0.01) {
        const bloom = t < 2.2
          ? (dark ? 0.72 : 0.22)
          : (dark ? 0.72 - clamp((t - 2.2) / 1.2) * 0.48 : 0.14);
        scene.eng.render(t, ctx, {
          stroke: fgCol,
          tip: accCol,
          bloom: bloom * structureAlpha,
          lineAlpha: structureAlpha * (t > 2.2 ? 0.82 : 0.96),
          clear: false,
        });
      }

      // Phase 2b (2.0-3.5s): Two slow difference-blended light wedges
      if (t > 1.95 && t < 3.85) {
        const wp = Math.sin(clamp((t - 1.95) / 1.9) * Math.PI);
        ctx.save();
        ctx.globalCompositeOperation = 'difference';
        ctx.globalAlpha = wp * (dark ? 0.14 : 0.09);
        ctx.fillStyle = fgCol;
        const shift1 = (t - 1.95) * 95;
        ctx.beginPath();
        ctx.moveTo(W * 0.18 + shift1, 0);
        ctx.lineTo(W * 0.34 + shift1, 0);
        ctx.lineTo(W * 0.14 + shift1, H);
        ctx.lineTo(W * 0.02 + shift1, H);
        ctx.closePath();
        ctx.fill();

        const shift2 = (t - 1.95) * -65;
        ctx.beginPath();
        ctx.moveTo(W * 0.78 + shift2, 0);
        ctx.lineTo(W * 0.87 + shift2, 0);
        ctx.lineTo(W * 0.66 + shift2, H);
        ctx.lineTo(W * 0.59 + shift2, H);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Elevation monospace annotations
      if (t > 1.35 && structureAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = clamp((t - 1.35) / 0.45) * 0.62 * structureAlpha;
        ctx.fillStyle = muteCol;
        ctx.font = '10px "Cascadia Mono", Consolas, monospace';
        for (const [lx, ly, txt] of scene.elevLabels) {
          ctx.fillText(txt, lx, ly + 3);
        }
        ctx.restore();
      }

      // Phase 3 (3.15s+): Lantern ignition in accent color + sweeping beacon beam
      if (t >= 3.12) {
        const lp = ease3((t - 3.12) / 0.38);
        const beamFade = t < 3.85 ? 1 : clamp(1 - (t - 3.85) / 0.65);
        const { x: lx, y: ly, w: lw, h: lh } = scene.lantern;

        ctx.save();
        ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
        // Sweeping volumetric light cone pivoting toward the Home stage planet
        const sweepAng = -0.72 + clamp((t - 3.15) / 1.15) * 1.18;
        const beamLen = Math.max(W, H) * 0.92;
        const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, beamLen);
        grad.addColorStop(0, accCol);
        grad.addColorStop(0.28, dark ? 'rgba(53,227,193,0.22)' : 'rgba(0,108,89,0.16)');
        grad.addColorStop(1, 'rgba(53,227,193,0)');
        ctx.globalAlpha = lp * beamFade * (dark ? 0.56 : 0.34);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.arc(lx, ly, beamLen, sweepAng - 0.16, sweepAng + 0.16);
        ctx.closePath();
        ctx.fill();

        // Ignited lantern core & concentric pulse ring
        ctx.globalAlpha = lp * structureAlpha;
        ctx.fillStyle = accCol;
        ctx.fillRect(lx - lw * 0.72, ly - lh * 0.34, lw * 1.44, lh * 0.68);
        const ringR = 12 + ease3((t - 3.15) / 0.75) * 76;
        ctx.strokeStyle = accCol;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = (1 - clamp((t - 3.15) / 0.85)) * 0.85;
        ctx.beginPath();
        ctx.arc(lx, ly, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Top antenna beacon ping
        ctx.globalAlpha = lp * structureAlpha;
        ctx.beginPath();
        ctx.arc(scene.mastTop.x, scene.mastTop.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Phase 4 (3.55-4.55s): Wireframe particles peel off and converge into Home's 3D Particle Planet
      if (t >= 3.52) {
        const target = window.ShorePlanet?.getScreenCenter?.() || { x: W * 0.68, y: H * 0.48, r: 175 };
        ctx.save();
        ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
        for (let i = 0; i < scene.peelSeeds.length; i++) {
          const s = scene.peelSeeds[i];
          const localP = clamp((t - 3.52 - s.phase * 0.34) / 0.72);
          if (localP <= 0 || localP >= 1) continue;
          const e = ease3(localP);
          // Target point distributed around the live planet sphere perimeter
          const ang = s.phase * Math.PI * 6.283 + i * 0.37;
          const rad = target.r * (0.35 + (i % 7) * 0.11);
          const tx = target.x + Math.cos(ang) * rad;
          const ty = target.y + Math.sin(ang) * rad * 0.82;
          // Arc outward slightly along the sweeping beam before converging
          const arc = Math.sin(localP * Math.PI) * (36 + s.phase * 48);
          const px = s.x + (tx - s.x) * e + arc * 0.6;
          const py = s.y + (ty - s.y) * e - arc * 0.45;
          const alpha = Math.sin(localP * Math.PI) * 0.92;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = i % 3 === 0 ? fgCol : accCol;
          ctx.fillRect(px - s.size * 0.5, py - s.size * 0.5, s.size, s.size);
        }
        ctx.restore();
      }

      // Brand header watermark during opening
      if (t > 0.3 && t < 3.85) {
        const titleA = clamp((t - 0.3) / 0.5) * clamp((3.85 - t) / 0.45);
        ctx.save();
        ctx.globalAlpha = titleA;
        ctx.fillStyle = accCol;
        ctx.font = '700 10px "Cascadia Mono", Consolas, monospace';
        ctx.fillText('00 // BLACK SHORES TERMINAL · v3.7', 34, 46);
        ctx.fillStyle = fgCol;
        ctx.font = '700 22px "Microsoft YaHei UI", sans-serif';
        ctx.fillText('黑海岸终端', 34, 74);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    }

    rafId = requestAnimationFrame(render);
  }

  function maybePlay() {
    const prefs = getPrefs();
    const pref = prefs.opening || 'launch';
    if (pref === 'off') {
      revealShell(true);
      return false;
    }
    if (pref === 'launch') {
      const bootId = new URLSearchParams(location.search).get('boot') || 'default';
      try {
        if (localStorage.getItem(SEEN_KEY) === bootId) {
          revealShell(true);
          return false;
        }
        localStorage.setItem(SEEN_KEY, bootId);
      } catch {}
    }
    play();
    return true;
  }

  function replay() {
    play({ force: true });
  }

  function skip() {
    activeRun?.finish?.(true);
  }

  const api = { maybePlay, replay, skip, isPlaying: () => !!activeRun };
  window.ShoreOpening = api;
  return api;
}
