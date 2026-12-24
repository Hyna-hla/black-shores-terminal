// Black Shores Terminal — Programmatic Canvas 2D Boot Animation Engine (v2 Cinematic)
// Source: BlackShoresBoot_v2 (10.8s, 2560x1130, 100% deterministic, zero external assets/fonts)
// Lazy-initialized on playback and cleanly disposed on completion/skip to retain zero idle RAM.
import { createDawn } from './dawn.js';
export const BOOT_WIDTH = 2560;
export const BOOT_HEIGHT = 1130;
export const BOOT_DURATION = 10.8;

export function createBootEngine(screenCanvas, options = {}) {
const dawn = options.dawn;
if (!dawn) {
  screenCanvas.width = BOOT_WIDTH;
  screenCanvas.height = BOOT_HEIGHT;
}
const out = screenCanvas.getContext('2d', { alpha: false });
const allocatedLayers = [];
const tau = Math.PI * 2;
const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const ease = (x) => 1 - (1 - cl(x)) ** 3;
const easeOutQuart = (x) => 1 - (1 - cl(x)) ** 4;
const W = 2560, H = 1130;

// Fixed deterministic PRNG (identical frames across live playback, seek, replay, and 60fps MP4 export)
let seed = 83;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

function layer(w = W, h = H) {
  const a = document.createElement('canvas');
  a.width = w; a.height = h;
  allocatedLayers.push(a);
  return a.getContext('2d');
}
function poly(c, color, ...a) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
  c.closePath();
  c.fill();
}
function grad(c, x, y, u, v, ...st) {
  const g = c.createLinearGradient(x, y, u, v);
  st.forEach((s, i) => g.addColorStop(i / (st.length - 1), s));
  return g;
}
function line(c, col, w, x, y, u, v) {
  c.strokeStyle = col; c.lineWidth = w;
  c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke();
}
function bloom(c, x, y, r, rgb, alpha = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [l, k] of [[0, 1], [0.09, 0.64], [0.35, 0.19], [1, 0]]) {
    g.addColorStop(l, 'rgba(' + rgb + ',' + (k * alpha) + ')');
  }
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// =====================================================================
// PART 1: PROCEDURAL ARCHITECTURE, RED SPIDER-LILY SEA & ATMOSPHERE
// =====================================================================
const rock = layer(), house = layer(), paths = [];
const sky = dawn ? null : layer(1280, 565);
const meadow = dawn ? null : layer(), lines = dawn ? null : layer(), glow = dawn ? null : layer(640, 283);
const noiseGrid = Float32Array.from({ length: 65536 }, () => rand() - 0.5);
function noise(x, y) {
  const a = Math.floor(x), b = Math.floor(y);
  let u = x - a, v = y - b;
  const i = (a + b * 256) & 65535;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (noiseGrid[i] * (1 - u) + noiseGrid[(i + 1) & 65535] * u) * (1 - v)
       + (noiseGrid[(i + 256) & 65535] * (1 - u) + noiseGrid[(i + 257) & 65535] * u) * v;
}
function fb(x, y) {
  return noise(x, y) + 0.5 * noise(2 * x, 2 * y) + 0.23 * noise(x * 4, y * 4) + 0.12 * noise(x * 8, y * 8) + 0.06 * noise(x * 16, y * 16);
}
function texture(c, k) {
  if (dawn) return;
  const im = c.getImageData(0, 0, W, H), d = im.data;
  for (let y = 270; y < 980; y++) {
    for (let x = 0; x < 1890; x++) {
      const i = (y * W + x) * 4;
      if (!d[i + 3]) continue;
      const q = k * (fb(x / 63, y / 46) * 0.75 + fb(x / 10, y / 16) * 0.4 + rand() * 0.48 - 0.23);
      d[i] += q; d[i + 1] += q; d[i + 2] += q;
    }
  }
  c.putImageData(im, 0, 0);
}

// The light opening borrows the same architecture without allocating the classic sky and ash simulation.
if (!dawn) {
// Moody twilight sky + crimson horizon bloom
const skyColors = [[3, 24, 42], [24, 52, 82], [62, 62, 94], [136, 38, 62], [182, 22, 42], [92, 26, 50], [28, 12, 28]];
const skyIm = sky.createImageData(1280, 565);
for (let y = 0; y < 565; y++) {
  for (let x = 0; x < 1280; x++) {
    const u = x / 1280, v = y / 565;
    const h = fb(u * 6, v * 9), f = fb(u * 6 + 5, v * 34 + 1.6 * h + Math.sin(5 * u));
    const m = cl(v + 0.034 * h + 0.021 * f + 0.017 * Math.sin(u * 8)) * 5.99, l = m | 0;
    const light = 7 - 26 * (u - 0.4) ** 2 + 15 * h + (f * 22 + fb(u * 7, v * 9) * 19) * Math.exp(-((v - 0.34) ** 2) * 35) + rand() * 2;
    for (let j = 0; j < 3; j++) {
      skyIm.data[(y * 1280 + x) * 4 + j] = skyColors[l][j] * (1 - m + l) + skyColors[l + 1][j] * (m - l) + light;
    }
    skyIm.data[(y * 1280 + x) * 4 + 3] = 255;
  }
}
sky.putImageData(skyIm, 0, 0);
bloom(sky, 570, 292, 420, '255,70,88', 0.28);
}

// Wireframe path registry with tangent vector & structural tier (0=lantern, 1=primary, 2=secondary)
function wire(x, y, u, v, w = 1, k = 0.85, t) {
  const mx = (x + u) * 0.5, my = (y + v) * 0.5;
  const dist = Math.hypot(mx - 1300, (my - 355) * 1.52);
  const start = t !== undefined ? t : 0.08 + dist * 0.00122 + rand() * 0.30;
  const tier = dist < 135 ? 0 : (w >= 1.15 ? 1 : 2);
  const segLen = Math.hypot(u - x, v - y) || 1;
  paths.push([x, y, u, v, w, k, start, 0.14 + segLen * 0.0009 + rand() * 0.22, tier, dist, (u - x) / segLen, (v - y) / segLen]);
}
function shape(c, col, ...a) {
  poly(c, col, ...a);
  for (let i = 0; i < a.length; i += 2) wire(a[i], a[i + 1], a[(i + 2) % a.length], a[(i + 3) % a.length], 1.18, 0.88);
}
function edge(c, col, w, x, y, u, v) { line(c, col, w, x, y, u, v); wire(x, y, u, v, Math.min(2, w), 0.9); }
function face(col, ...a) { shape(house, col, ...a); }
function beam(x, y, u, v, w = 3, col = '#292537') { edge(house, col, w, x, y, u, v); }
function pane(x, y, w, h, n, shine = 1) {
  face(grad(house, x, y, x + w * 0.35, y + h, '#343046', shine ? '#b9abc2' : '#5c5064', shine ? '#f0d4e0' : '#342e42'), x, y, x + w, y, x + w, y + h, x, y + h);
  for (let i = 0; i < n; i++) {
    const a = x + w * i / n;
    house.fillStyle = 'rgba(29,19,48,' + (rand() * 0.37) + ')';
    house.fillRect(a, y, w / n, h);
    beam(a, y, a, y + h, 2);
  }
  beam(x, y, x + w, y, 6); beam(x, y + h, x + w, y + h, 5);
}
function slab(x, y, w, d) {
  face(grad(house, x, y, x + w, y, '#5e5463', '#302637', '#201e30'), x, y, x + w, y, x + w - 3, y + d, x + 6, y + d);
  face('#564757', x - 8, y, x + 14, y - 7, x + w + 15, y - 7, x + w, y);
  beam(x, y, x + w, y, 2, '#938294');
  for (let j = 0; j < w; j += 18) wire(x + j, y, x + j + 3, y + d, 0.8, 0.46);
}

// Cliff faces & suspended foundations
shape(rock, grad(rock, 760, 584, 851, 869, '#625063', '#402737', '#1e1426'),
  530, 669, 760, 635, 918, 598, 1220, 537, 1544, 555, 1735, 685, 1696, 791, 1638, 838, 1568, 760, 1424, 817, 1388, 861, 1210, 853, 1050, 919, 796, 855, 708, 762, 619, 865, 565, 758);
rock.save(); rock.clip();
for (let i = 0; i < 2300; i++) {
  const x = 500 + rand() * 1240, y = 520 + rand() * 366, w = rand() ** 3 * 100 + 2;
  poly(rock, rand() > 0.55 ? '#c499b010' : '#10091f19', x, y, x + w, y - w * 0.4, x + w * 0.6, y + w * 0.65, x + w * 0.08, y + w);
}
for (let i = 0; i < 360; i++) {
  const x = 600 + rand() * 660, y = 695 - (x - 600) * 0.18 + rand() ** 2 * 125;
  line(rock, '#f4e2fb39', rand() * 3, x, y, x + rand() * 15, y - 6);
  wire(x, y, x + rand() * 9, y - 4, 0.7, 0.36);
}
rock.restore(); rock.save(); rock.globalCompositeOperation = 'source-atop';
for (let j = 0; j < 840; j++) {
  const x = 556 + rand() * 820, y = 669 - (x - 680) * 0.16 + rand() ** 2 * 162, w = rand() ** 3 * 78 + 4;
  const b = rand() > 0.5 ? '#160f2060' : '#cfabc318';
  poly(rock, b, x, y, x + w * 0.5, y - w * 0.22, x + w, y - w * 0.27, x + w * 0.43, y + w * 0.12, x - w * 0.16, y + w * 0.46);
  if (j % 3 === 0) line(rock, '#e2d8ee38', 0.95, x, y, x + w * 0.5, y - w * 0.22);
}
rock.restore(); texture(rock, 18);

for (const x of [36, 95, 127, 263, 284, 425, 448, 490, 511, 1754, 1847]) {
  const y = x < 540 ? 723 - x * 0.09 : 651;
  beam(x, y, x + (x < 540 ? -17 : 16), 908, x === 490 ? 32 : 5);
}
face('#241928', 0, 723, 436, 680, 437, 709, 0, 752); beam(0, 731, 440, 689, 3, '#514052');
for (let i = 0; i < 431; i += 30) { const y = 724 - i * 0.1; beam(i, y, i + 29, y + 20, 3, '#351f30'); }
slab(412, 659, 380, 43); slab(415, 655, 150, 52);
for (const x of [470, 497, 534]) beam(x, 615, x, 655, 5);
face('#221d31', 457, 616, 509, 603, 553, 615, 521, 624); beam(457, 616, 511, 604, 3, '#957383');
slab(764, 616, 273, 19); pane(863, 579, 78, 36, 6); face('#493649', 854, 580, 911, 560, 953, 567, 942, 582);
slab(935, 582, 162, 24); pane(962, 543, 120, 39, 10); slab(958, 532, 324, 15);
face('#433446', 1022, 576, 1034, 430, 1057, 428, 1068, 576); beam(1034, 430, 1030, 569, 6, '#9d92a5');
for (let i = 0; i < 8; i++) beam(1034, 449 + i * 14, 1058, 439 + i * 14, 2, '#716183');
face('#302739', 1203, 438, 1516, 480, 1531, 519, 1593, 541, 1617, 645, 1553, 605, 1234, 571);
pane(1293, 567, 289, 134, 11); beam(1293, 616, 1360, 616, 6); beam(1293, 668, 1426, 668, 9);
face('#342338', 1291, 565, 1585, 563, 1643, 653, 1580, 625, 1554, 609, 1554, 644, 1539, 644, 1539, 657, 1524, 657, 1524, 669, 1484, 669, 1484, 660, 1469, 660, 1469, 647, 1455, 647, 1455, 634, 1427, 634, 1360, 577, 1292, 577);
for (let x = 1462; x < 1515; x += 25) face('#b1a3b8', x, 504, x + 6, 488, x + 21, 490, x + 14, 506);
slab(1199, 557, 251, 17); pane(1260, 496, 91, 58, 4); beam(1302, 496, 1280, 554, 6); beam(1324, 496, 1334, 554, 5);
face('#242437', 1114, 438, 1193, 415, 1352, 408, 1448, 443, 1408, 494, 1322, 484, 1221, 446);
face('#605a6f', 1114, 438, 1193, 415, 1354, 410, 1415, 432, 1336, 455, 1232, 433);
face('#32334c', 1228, 425, 1356, 423, 1396, 436, 1319, 452);
for (let i = 0; i < 4; i++) pane(1152 + i * 17, 430 + i * 3, 18, 20 + i * 6, 2);
beam(1222, 430, 1339, 483, 7); beam(1300, 461, 1418, 432, 6);

// Lantern & triangulated glazing
const glass = grad(house, 1291, 293, 1291, 420, '#243e58', '#98acc8', '#dee6f6', '#faf2ff');
face(glass, 1236, 418, 1237, 340, 1244, 326, 1277, 308, 1333, 305, 1364, 322, 1365, 417);
face('#455065', 1238, 333, 1249, 314, 1286, 292, 1326, 292, 1366, 312, 1364, 326, 1332, 312, 1275, 315);
for (const [x, y, u, v] of [[1238, 340, 1276, 314], [1276, 314, 1334, 328], [1334, 328, 1364, 317], [1238, 361, 1276, 348], [1276, 348, 1334, 345], [1334, 345, 1365, 357], [1276, 314, 1276, 417], [1334, 315, 1334, 419], [1354, 313, 1355, 420], [1276, 348, 1334, 417], [1276, 417, 1334, 345], [1238, 412, 1276, 314], [1246, 329, 1263, 413], [1276, 314, 1334, 345], [1334, 345, 1366, 414], [1334, 415, 1361, 348]]) {
  beam(x, y, u, v, 2.6, '#49485e');
}
face('#494359', 1237, 379, 1262, 376, 1271, 386, 1271, 420, 1237, 420);
for (let i = 0; i < 6; i++) beam(1353, 312 + i * 17, 1368, 328 + i * 17, 4);
for (let i = 0; i < 33; i++) wire(1236 + rand() * 128, 414, 1295 + rand() * 25, 383 + rand() * 34, 0.72, 0.52);

slab(1700, 647, 127, 50);
face('#231c2e', 775, 841, 1060, 832, 1214, 766, 1364, 766, 1570, 672, 1622, 695, 1702, 645, 1752, 655, 1644, 744, 1573, 731, 1378, 826, 1223, 803, 1095, 881, 771, 878);
for (const [x, y, u, v] of [[776, 841, 1060, 832], [1060, 832, 1214, 766], [1214, 766, 1364, 766], [1364, 766, 1570, 672], [1622, 695, 1702, 645]]) {
  beam(x, y, u, v, 6, '#624353'); beam(x, y - 23, u, v - 23, 1.6, '#786275');
  for (let i = 0; i < 10; i++) { const a = x + (u - x) * i / 10, b = y + (v - y) * i / 10; beam(a, b, a, b - 23, 1.4, '#57404e'); }
}
for (const [x, y, h] of [[1221, 766, 190], [1267, 968, 176], [1413, 557, 56], [1553, 598, 49], [1666, 645, 60], [789, 614, 57]]) {
  beam(x, y, x, y - h, 4); beam(x - 5, y - h, x + 14, y - h, 3);
}

const ink = '#171625', steel = '#393448', shadow = '#100d20b0';
function detail(x, y, u, v, w = 1, c = '#86849d', weight = 0.52) {
  line(house, c, w, x, y, u, v);
  wire(x, y, u, v, Math.max(0.52, Math.min(1.35, w * 0.63)), weight);
}
function panel(x, y, w, h, col = steel) {
  const r = grad(house, x, y, x + w * 0.15, y + h, col, '#282432', '#1b1727');
  poly(house, r, x, y, x + w, y, x + w, y + h, x, y + h);
  detail(x, y, x + w, y, 1, '#bbbace60'); detail(x, y, x, y + h, 1, '#ac9aab44');
  detail(x + w, y, x + w, y + h, 1, '#0b0b193d'); detail(x, y + h, x + w, y + h, 2, shadow);
}
function duct(x, y, u, v, w) {
  detail(x + 3, y + 5, u + 3, v + 5, w + 4, '#0b071845');
  detail(x, y, u, v, w, '#211c2e');
  detail(x, y - w * 0.32, u, v - w * 0.32, 1.25, '#a697ac99');
}
function catenary(x, y, u, v, d, w = 1, color = '#221b31aa') {
  let a = x, b = y;
  for (let j = 1; j <= 18; j++) {
    const q = j / 18, h = x + (u - x) * q, k = y + (v - y) * q + 4 * d * q * (1 - q);
    detail(a, b, h, k, w, color, 0.37); a = h; b = k;
  }
}
function rail(x, y, u, v, h, n) {
  detail(x, y - h, u, v - h, 1.25, '#c6b8c788'); detail(x, y - h * 0.57, u, v - h * 0.57, 1, '#131121aa');
  for (let j = 0; j <= n; j++) {
    const a = x + (u - x) * j / n, b = y + (v - y) * j / n;
    detail(a, b, a, b - h, 1.65, '#15172a');
    line(house, '#c7b2c480', 0.65, a + 1, b, a + 1, b - h);
  }
}
function vent(x, y, w, h, n) {
  panel(x, y, w, h, '#151621');
  for (let j = 0; j < n; j++) { const k = y + 3 + j * (h - 5) / n; detail(x + 2, k, x + w - 2, k, 1, '#77728496'); }
}
function signal(x, y, h) {
  panel(x - 4, y - 11, 9, 11); duct(x, y, x, y - h, 3); detail(x, y - h, x, y - h - 18, 1.1);
  detail(x - 10, y - h + 3, x + 10, y - h + 3, 2, steel);
  detail(x - 6, y - h + 8, x + 8, y - h + 8, 1, ink); detail(x - 1, y - h, x + 6, y - h + 8, 1, ink);
}

face(grad(house, 1300, 286, 1300, 328, '#202635', '#596477', '#343448'), 1234, 330, 1245, 310, 1271, 296, 1290, 289, 1325, 290, 1357, 301, 1371, 314, 1370, 325, 1336, 312, 1276, 315);
for (let j = 0; j < 14; j++) { const a = j / 13, x = 1237 + 130 * a, y = 327 - 16 * Math.sin(a * 3.14) - 5 * a; detail(1295 + 22 * a, 291, x, y, 0.8, '#12172e8c'); }
for (let j = 0; j < 3; j++) { const h = 3 * j; detail(1236, 329 + h, 1277, 312 + h, 1.65, steel); detail(1277, 312 + h, 1332, 312 + h, 1.3, ink); detail(1332, 312 + h, 1369, 322 + h, 1.6, steel); }
house.save(); house.globalAlpha = 0.53;
panel(1288, 393, 33, 24); panel(1294, 378, 23, 26);
for (let j = 0; j < 9; j++) { const y = 349 + 4 * j; detail(1290, y, 1320, y, 1.5, '#85849b'); }
detail(1305, 344, 1305, 410, 5, '#737994'); house.restore();
bloom(house, 1304, 371, 84, '232,245,255', 0.94);
for (const x of [1237, 1276, 1333, 1355, 1365]) {
  detail(x, 326, x, 417, 2.3, '#181e37b8'); detail(x + 2, 329, x + 2, 414, 0.9, '#ffffff8c');
  for (const y of [331, 347, 387, 411]) panel(x - 2, y, 5, 4);
}
for (let j = 0; j < 3; j++) detail(1232, 413 + j * 3, 1370, 413 + j * 3, 2, j === 0 ? '#9899ad' : '#1f2435');
rail(1229, 420, 1376, 420, 13, 12); signal(1365, 327, 32);
for (const [x, y, h] of [[1202, 416, 27], [1437, 463, 20], [1513, 493, 32], [1616, 636, 49], [1018, 530, 25], [778, 614, 31], [541, 653, 36], [1054, 444, 42], [1715, 646, 22]]) signal(x, y, h);
for (let j = 0; j < 7; j++) { const a = 1225 + j * 17; detail(a, 423 + j * 2.9, a + 42, 413 + j * 2.55, 1, '#a7adbe75'); }
for (const [x, y, u, v] of [[1119, 437, 1192, 415], [1192, 415, 1320, 456], [1319, 456, 1413, 431], [1413, 431, 1445, 443], [1224, 435, 1316, 479], [1321, 476, 1428, 450]]) {
  duct(x, y, u, v, 5); detail(x, y + 6, u, v + 6, 1.2, '#9d9aac7d');
  for (let i = 0; i < 12; i++) { const a = x + (u - x) * i / 12, b = y + (v - y) * i / 12; detail(a, b, a, b + 5 + rand() * 7, 1.2, ink); }
}
for (const [x, y, w, h] of [[1217, 464, 35, 68], [1354, 489, 47, 64], [1433, 515, 71, 39], [1507, 522, 18, 56], [1532, 544, 43, 49], [1230, 577, 59, 121], [1449, 567, 85, 56], [1069, 550, 99, 25], [945, 589, 96, 20], [1178, 578, 31, 55], [820, 631, 53, 31]]) {
  const n = Math.ceil(w / 20);
  for (let j = 0; j < n; j++) { const a = x + j * w / n; panel(a, y, w / n - 1, h, '#51475a'); detail(a + 3, y + 4, a + 3, y + h - 3, 0.7, '#bbb5bd40'); }
  vent(x + 4, y + 6, Math.max(9, w * 0.5), h * 0.34, 5);
  for (let j = 0; j < 5; j++) { house.fillStyle = j % 2 ? '#a79caa99' : '#f0dcaa80'; house.fillRect(x + rand() * w, y + rand() * h, 1.5, 2); }
}
rail(956, 530, 1019, 530, 14, 5); rail(1075, 530, 1206, 530, 14, 9); rail(762, 613, 856, 613, 13, 8);
rail(1069, 551, 1216, 551, 15, 12); rail(1250, 553, 1434, 553, 17, 15); rail(436, 650, 764, 650, 16, 20);
for (let j = 0; j < 4; j++) catenary(1054, 457 + j * 7, 1214, 437 + j * 5, 32 + j * 3, 0.86);
catenary(1408, 488, 1552, 551, 39, 1.75); catenary(1553, 553, 1668, 592, 48, 1.4); catenary(784, 565, 1034, 493, 61, 1);
for (let j = 0; j < 3; j++) catenary(544, 623 + j * 4, 784, 569 + j * 9, 32 + j * 7, 1);
for (let j = 0; j < 10; j++) detail(1028, 465 + j * 10, 1055, 459 + j * 10, 1.8, '#262641');
duct(1041, 433, 1035, 572, 4); duct(1058, 438, 1064, 572, 4);
for (let i = 0; i < 22; i++) {
  const x = 1294 + i * 12.6, y = 568;
  let h = i < 3 ? 59 : i < 7 ? 96 : 129;
  if (i > 14) h = 130;
  const k = i < 3 ? 7 : i < 6 ? 8 : i < 11 ? 43 : i < 18 ? 102 : 79;
  if (h > k) {
    poly(house, grad(house, x, y + k, x, y + h, '#14152980', '#ffffff09'), x, y + k, x + 11, y + k, x + 11, y + h, x, y + h);
    detail(x, y + k, x, y + h, 0.92, '#241c3199'); detail(x, y + h - 9, x + 11, y + h - 9, 0.7, '#302332a8');
  }
}
for (const x of [1318, 1354, 1383, 1425, 1455, 1496, 1521, 1542]) {
  const y = x < 1330 ? 616 : x < 1386 ? 666 : 699;
  panel(x - 4, y - 6, 8, 6); detail(x, y, x + 2, y - 21, 1, steel);
}
duct(1294, 667, 1422, 667, 5); duct(1383, 701, 1531, 701, 6);
for (let j = 0; j < 3; j++) catenary(1230, 575 + j * 6, 1356, 575, 38 + j * 14, 1.3);
for (let j = 0; j < 18; j++) detail(1225 + j * 11, 559, 1229 + j * 11, 574, 1.4, '#1613219e');
for (const [x, y, u, v] of [[0, 725, 431, 681], [424, 658, 766, 658], [771, 842, 1061, 831], [1061, 831, 1212, 767], [1212, 767, 1361, 767], [1361, 767, 1570, 672], [1624, 695, 1706, 645], [1705, 646, 1826, 646]]) {
  const n = Math.ceil((u - x) / 27);
  for (let j = 0; j < n; j++) {
    const a = x + (u - x) * j / n, b = y + (v - y) * j / n, d = (u - x) / n, e = (v - y) / n;
    poly(house, grad(house, a, b, a, b + 27, '#474050', '#141320'), a, b, a + d, b + e, a + d, b + e + 26, a, b + 26);
    detail(a, b + 2, a, b + 26, 2.7, ink); detail(a, b + 4, a + d, b + e + 23, 3, '#151423'); detail(a, b + 23, a + d, b + e + 4, 1.4, '#625568');
    house.fillStyle = '#baa6b0'; house.fillRect(a + 2, b + 2, 2, 2);
  }
  duct(x, y, u, v, 5); duct(x, y + 26, u, v + 26, 4); detail(x, y + 32, u, v + 32, 2, shadow);
  if (x < 300) rail(x, y, u, v, 17, n * 2);
}
for (const x of [106, 271, 435, 504, 1682, 1758, 1821]) {
  const y = x < 460 ? 748 - x * 0.098 : 677;
  for (let j = -1; j <= 1; j += 2) duct(x + j * 13, y, x + j * 19, y + 191, 6);
  for (let j = 0; j < 5; j++) {
    const v = y + j * 37;
    detail(x - 13, v, x + 13, v + 37, 2.5, ink); detail(x + 13, v, x - 13, v + 37, 1.8, steel); panel(x - 17, v, 35, 5);
  }
}
for (let j = 0; j < 6; j++) catenary(517, 693 + j * 2, 791, 671 + j * 4, 57 + rand() * 40, 1.7, '#1c1329a0');
for (let j = 0; j < 5; j++) catenary(1367, 794, 1606, 728, 36 + j * 12, 1.5);
for (let j = 0; j < 5; j++) catenary(1074, 574, 1220, 602, 50 + j * 8, 1.25);
for (let i = 0; i < 200; i++) {
  const x = 745 + rand() * 475, y = 656 - (x - 745) * 0.151 + rand() * 135;
  if (rand() < 0.53) detail(x, y, x + 12 * rand(), y - 5 * rand(), rand() * 2, '#e3c9de47', 0.28);
}
for (let i = 0; i < 3; i++) { const a = 784 + i * 74, b = 662 - i * 9; duct(a, b, a + 27, b + 22, 5); duct(a + 27, b + 22, a + 45, b + 74, 4); panel(a + 12, b + 11, 18, 22); }
house.fillStyle = 'rgba(139,128,160,.57)'; house.font = 'bold 14px monospace'; house.fillText('07', 1438, 543);
texture(house, 11);
if (dawn) return createDawn({ out, rock, house, paths, layer, rand, fb, dispose, tone: options.tone });

// Red spider-lily meadow + volumetric scarlet tide mist
function horizon(x) { return 891 - 83 * Math.exp(-((x - 632) ** 2) / 52000) - 42 * Math.exp(-((x - 1596) ** 2) / 100000) + 27 * fb(x / 270, 1); }
for (let x = 0; x < W; x++) { const y = horizon(x); meadow.fillStyle = '#361222'; meadow.fillRect(x, y, 1, H - y); }
for (let i = 0; i < 76500; i++) {
  const x = rand() * W, y = horizon(x) + rand() * 342;
  if (y > H) continue;
  const value = cl(0.34 + 0.45 * fb(x / 116, y / 61) + 0.44 * fb(x / 457, y / 85) + rand() * 0.44 - 0.38 * (y - 846) / 310);
  const r = rand() ** 3 * (2 + (y - 785) * 0.02) + 0.4;
  meadow.fillStyle = 'rgb(' + (37 + 205 * value * value) + ',' + (10 + 28 * value) + ',' + (26 + 32 * value) + ')';
  meadow.fillRect(x, y, r * 1.32, r);
}
for (let j = 0; j < 103; j++) { const x = rand() * W, y = horizon(x) + rand() * 148; bloom(meadow, x, y, 20 + rand() * 74, '255,13,45', rand() * 0.82); }
for (let j = 0; j < 2600; j++) {
  const x = rand() * W, y = horizon(x) + rand() * 323, h = (rand() ** 3) * 76 + 4, r = (y - 700) * 0.011 + rand() * 4, d = h * (rand() - 0.32) * 0.53;
  line(meadow, '#260e20b0', 1.1, x, y, x + d, y - h);
  const lum = rand() ** 2;
  for (let i = 0; i < 4; i++) poly(meadow, 'rgba(' + (68 + 184 * lum) + ',21,' + (35 + lum * 30) + ',.82)', x + d, y - h, x + d + (rand() - 0.5) * r * 3, y - h - r * rand() * 2, x + d + r * (rand() - 0.5), y - h - r * 2.2);
}
bloom(meadow, 994, 941, 160, '255,20,45', 0.7);
const closeFlowers = layer(), flora = [];
function spiderLily(hue, phase) {
  const p = layer(160, 220); p.translate(80, 70); p.rotate((rand() - 0.5) * 0.47); p.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    p.save(); p.rotate(i * 0.65 - 2.08); p.translate(0, -9 - rand() * 13);
    for (let j = 0; j < 5; j++) {
      p.save(); p.rotate((j - 2) * 0.62 + rand() * 0.38);
      const r = 12 + rand() * 14;
      p.fillStyle = grad(p, 0, 0, 0, -r, '#630f22', hue, phase ? '#ff8371' : hue);
      p.beginPath(); p.moveTo(0, 0); p.bezierCurveTo(-7, -9, 5, -r - 8, 12, -r + 4); p.bezierCurveTo(2, -r - 4, 3, -4, 0, 0); p.fill();
      p.strokeStyle = hue; p.lineWidth = 0.9; p.beginPath(); p.moveTo(0, 0); p.quadraticCurveTo(-2, -r * 1.46, 12, -r * 1.52); p.stroke();
      p.fillStyle = phase ? '#ffc379' : hue; p.fillRect(11, -r * 1.52, 2.1, 1.6); p.restore();
    }
    p.restore();
  }
  return p.canvas;
}
for (let i = 0; i < 12; i++) flora.push(spiderLily(['#581126', '#881530', '#b90b28', '#ea112d', '#ff223b', '#ff3b49'][i % 6], i % 6 > 3));
function flower(c, x, y, s, l, d) {
  c.strokeStyle = l > 3 ? '#ad1531' : '#350b22'; c.lineWidth = 0.4 + s * 0.023;
  c.beginPath(); c.moveTo(x, y + s * 1.36); c.quadraticCurveTo(x + s * d * 0.26, y + s * 0.42, x + d * s, y); c.stroke();
  c.drawImage(flora[l], x + d * s - s * 0.5, y - s * 0.4375, s, s * 1.375);
}
for (let i = 0; i < 300; i++) { const x = rand() * W, y = horizon(x) + rand() * 180; bloom(meadow, x, y, 10 + rand() * 95, '247,12,43', rand() * 0.65); }
for (let i = 0; i < 5500; i++) {
  const x = rand() * W, y = horizon(x) - rand() * 13 + rand() * 317, s = (rand() * 0.79 + 0.2) * (18 + (y - 810) * 0.155);
  const l = cl(0.34 + 0.58 * fb(x / 125, y / 82) + rand() * 0.36 - (y - 843) * 0.0009);
  flower(meadow, x, y, s, Math.min(5, Math.floor(l * 6)) + (rand() < 0.5 ? 6 : 0), rand() - 0.5);
}
for (const [x, y] of [[89, 838], [424, 827], [707, 786], [839, 843], [981, 920], [1250, 878], [1472, 839], [1711, 848], [1907, 906], [2235, 880], [2450, 869]]) {
  bloom(meadow, x, y, 131, '255,12,42', 0.7);
  for (let i = 0; i < 64; i++) { const u = x + (rand() - 0.5) * 183, v = y + rand() * 65; flower(meadow, u, v, 13 + rand() * 36, 3 + Math.floor(rand() * 3), rand() - 0.5); }
}
for (let j = 0; j < 220; j++) { const x = rand() * W, y = 985 + rand() * 157; flower(closeFlowers, x, y, 48 + rand() * 106, Math.floor(rand() * 5), rand() - 0.5); }
meadow.globalCompositeOperation = 'source-atop';
meadow.fillStyle = grad(meadow, 0, 796, 0, 1130, '#45071635', '#27071b60', '#180616b0');
meadow.fillRect(0, 755, W, H - 755);
meadow.globalCompositeOperation = 'source-over';
const blurred = layer(); blurred.filter = 'blur(3px)'; blurred.drawImage(closeFlowers.canvas, 0, 0);

const fog = layer(900, 310);
for (let j = 0; j < 720; j++) bloom(fog, rand() * 900, rand() * 235, 24 + rand() * 96, '248,44,62', rand() * 0.052);
const smallRocks = layer();
for (let x = 0; x < W; x += 3) { const h = 819 + fb(x / 460, 1) * 89 + fb(x / 60, 9) * 14; smallRocks.fillStyle = '#50192b54'; smallRocks.fillRect(x, h, 3, 960 - h); }
for (let i = 0; i < 180; i++) { const x = rand() * W, y = 810 + rand() * 53; poly(smallRocks, '#38192738', x, y, x + rand() * 40, y - rand() * 26, x + rand() * 94, y + 7, x + 22, y + 8); }

const lamps = [[1413, 501, 1], [1553, 549, 1], [1056, 495, 1], [1222, 576], [1237, 765], [1267, 792], [1364, 769], [798, 836], [934, 837], [1419, 553], [1753, 655], [1848, 659], [1299, 473], [794, 685], [564, 650], [430, 672], [472, 693], [984, 708], [1153, 529], [1226, 703]];
// Upper zenith twinkling stars + atmospheric crimson embers + foreground soft bokeh petals
const skyStars = Array.from({ length: 115 }, () => [rand() * W, rand() * 435, rand() * tau, 0.7 + rand() ** 2.4 * 1.9, rand() < 0.32 ? '#cce8ff' : '#ffffff']);
const embers = Array.from({ length: 210 }, () => [rand() * W, rand() * H, rand() * tau, rand() ** 3 * 3.2 + 0.5]);
const fgBokeh = Array.from({ length: 28 }, () => [rand() * W, 760 + rand() * 380, rand() * tau, 9 + rand() * 18, 22 + rand() * 44, rand() < 0.72 ? '255,44,72' : '255,148,162']);
// Petal-ash rising from the spider-lily sea during 4.8-6.4s disintegration
const meadowPetals = Array.from({ length: 420 }, () => [
  rand() * W,
  810 + rand() * 310,
  4.75 + rand() * 1.15,
  0.85 + rand() * 1.05,
  210 + rand() * 440,
  140 + rand() * 280,
  rand() * tau,
  1.4 + rand() ** 2 * 3.4,
]);
for (const [x, y, w, h] of [[1228, 460, 31, 93], [1355, 487, 48, 69], [1078, 553, 110, 24], [1518, 554, 52, 36], [820, 636, 72, 22], [1162, 588, 41, 87], [1002, 594, 46, 32], [1642, 673, 68, 21], [519, 664, 175, 17], [1273, 710, 99, 35], [913, 674, 140, 23], [1240, 601, 29, 92], [1558, 582, 27, 44], [1448, 526, 64, 24]]) {
  for (let j = 0; j < 3; j++) {
    const dx = rand() * 8, dy = rand() * 5;
    wire(x + dx, y + dy, x + w, y + dy, 0.85, 0.54); wire(x + dx, y + dy, x + dx, y + h, 0.78, 0.63);
    wire(x + dx, y + h, x + w, y + h, 0.78, 0.61); wire(x + w, y + h, x + w, y + dy, 0.78, 0.65);
  }
  for (let j = 0; j < 9; j++) { const a = x + w * j / 9; wire(a, y, a, y + h, 0.62, 0.53); wire(a, y, a + w / 9, y + h, 0.8, 0.36); }
}
for (let j = 0; j < 4; j++) {
  const x = 828 + j * 83, y = 686 - j * 17;
  wire(x, y, x + 139, y - 37, 1, 0.53); wire(x, y, x + 9, y + 92, 1, 0.73); wire(x + 9, y + 92, x + 128, y + 61, 0.9, 0.51);
}

// =====================================================================
// PART 2: WAVEFRONT MATERIALIZATION, BURNING DISINTEGRATION & SWIRLING ASH
// =====================================================================
const stage = layer(), skyline = layer(), remains = layer(1920, 720), flare = layer(1920, 720), matBuf = layer(1920, 720);
skyline.drawImage(sky.canvas, 0, 0, W, H); skyline.drawImage(smallRocks.canvas, 0, 0);
remains.drawImage(rock.canvas, 0, -255); remains.drawImage(house.canvas, 0, -255);
const source = remains.getImageData(0, 0, 1920, 720), dest = remains.createImageData(1920, 720);
const src = new Uint32Array(source.data.buffer), dst = new Uint32Array(dest.data.buffer);
const fringe = flare.createImageData(1920, 720), lit = new Uint32Array(fringe.data.buffer);
const times = new Float32Array(src.length);
let active = [], ash = Array.from({ length: 6 }, () => []);
const survivorCandidates = [];

// Preserves piers-first -> body -> lantern-last disintegration timing (4.15 - 6.62s)
function decay(x, y) {
  const mottled = fb(x / 166 + 42, y / 119) + fb(x / 32, y / 32) * 0.44 + fb(x / 7, y / 6) * 0.24;
  return 4.14 + cl(1.20 - (y - 289) * 0.00160 - Math.abs(x - 1304) * 0.00058 + mottled * 0.31 + (rand() - 0.5) * 0.115) * 2.18
       + Math.max(0, 435 - y) * 0.00255 + cl((445 - y) / 70) * (0.20 * mottled + 0.09 * Math.sin(x * 0.045) + 0.09 * rand());
}

for (let i = 0; i < src.length; i++) {
  if (!(src[i] >>> 24)) continue;
  const x = i % 1920, y = 255 + (i / 1920 | 0), t = times[i] = decay(x, y);
  active.push(i);
  if (rand() > 0.148 || (src[i] >>> 24) < 70) continue;
  const bright = (src[i] & 255) > 127, r = rand();
  const id = r < 0.25 ? 0 : r < 0.44 ? 1 : r < 0.62 ? 2 : r < 0.75 ? 3 : (bright || r > 0.90 ? 5 : 4);
  const band = noise(x / 165, y / 83), life = 0.74 + rand() * 1.24;
  const vx = 165 + rand() ** 2 * 620 + band * 145;
  const vy = 62 + rand() ** 1.45 * 225 + band * 108;
  const ph = rand() * tau, sz = 0.75 + rand() ** 3.7 * 3.85, sp = rand() * 1.7 + 0.25;
  const tStart = t - 0.05;
  // Sub-pixel jitter (x + rand(), y + rand()) eliminates any pixel-grid Moire in dense ash clouds
  const jx = x + (rand() - 0.5) * 3.2, jy = y + (rand() - 0.5) * 3.2;
  ash[id].push(jx, jy, tStart, life, vx, vy, ph, sz, sp);
  if (tStart > 5.45 && tStart < 6.58 && (id >= 3 || y < 520) && rand() < 0.11) {
    survivorCandidates.push([jx, jy, tStart, life, vx, vy, ph, sz, sp]);
  }
}
ash = ash.map((a) => new Float32Array(a));
active = Uint32Array.from(active);

// Swirling wind-sheared monochrome storm ribbons (clustered denser around dissolving tower & sweeping upper-right)
const stormStreaks = Array.from({ length: 1850 }, (_, idx) => {
  const clustered = idx < 650;
  const sx = clustered ? (1300 + (rand() - 0.46) * 1450) : (rand() * (W + 460) - 230);
  const sy = clustered ? (440 + (rand() - 0.48) * 620) : (rand() * (H + 240) - 90);
  return [
    sx, sy,
    0.58 + rand() * 1.55,    // wind speed
    12 + rand() ** 2 * 52,   // ribbon arc length
    0.65 + rand() ** 2 * 2.1,// thickness
    rand() * tau,            // phase
    0.26 + rand() * 0.74,    // luminance
  ];
});
// Close foreground high-parallax ash streaks whipping past the camera lens for IMAX 3D storm depth
const fgStormStreaks = Array.from({ length: 85 }, () => [
  rand() * (W + 600) - 300,
  rand() * (H + 300) - 150,
  1.65 + rand() * 1.45,
  44 + rand() * 88,
  2.2 + rand() * 3.2,
  rand() * tau,
  0.14 + rand() * 0.24,
]);

const palette = ['#1d101be3', '#521827db', '#f42c3dc4', '#ff7050c0', '#e8dce0cc', '#fff8eeff'];
let broken = false;
function disintegrate(t) {
  broken = t > 4.05;
  for (let j = 0; j < active.length; j++) {
    const i = active[j], d = times[i] - t;
    dst[i] = d > 0 ? src[i] : 0;
    if (d > 0 && d < 0.175) {
      if (d < 0.048) {
        const a = Math.min(255, ((1 - d / 0.048) * 250) | 0);
        lit[i] = (a << 24) | 0x00cceeff; // incandescent white-amber inner rim
      } else {
        const a = Math.min(225, ((1 - (d - 0.048) / 0.127) * 210) | 0);
        lit[i] = (a << 24) | 0x003648ff; // vivid crimson outer burn
      }
    } else {
      lit[i] = 0;
    }
  }
  remains.putImageData(dest, 0, 0);
  flare.putImageData(fringe, 0, 0);
}

function evalAshPos(x, y, tStart, life, vx, vy, p, speed, t) {
  const dt = t - tStart;
  const u = cl(dt / life);
  const b = u * (0.62 + 0.38 * u);
  const vortex = Math.sin(y * 0.022 + x * 0.007 + t * 2.3 + speed * u);
  const swirl = Math.sin(x * 0.017 - y * 0.008 + u * 8);
  const X = x + b * vx + dt * (62 * vortex + Math.sin(p + dt * 5) * 24);
  const Y = y - b * vy + u * (54 * swirl + 48 * vortex + 30 * Math.sin(p + speed * dt * 5));
  return [X, Y, u, dt];
}

function drift(c, t) {
  const shear = smooth((t - 5.05) / 1.05);
  for (let j = 0; j < 6; j++) {
    const a = ash[j];
    c.fillStyle = palette[j];
    c.strokeStyle = palette[j];
    for (let i = 0; i < a.length; i += 9) {
      const dt = t - a[i + 2];
      if (dt < 0 || dt > a[i + 3]) continue;
      const u = dt / a[i + 3], x = a[i], y = a[i + 1], p = a[i + 6], speed = a[i + 8], b = u * (0.62 + 0.38 * u);
      const vortex = Math.sin(y * 0.022 + x * 0.007 + t * 2.3 + speed * u);
      const swirl = Math.sin(x * 0.017 - y * 0.008 + u * 8);
      const X = x + b * a[i + 4] + dt * (62 * vortex + Math.sin(p + dt * 5) * 24);
      const Y = y - b * a[i + 5] + u * (54 * swirl + 48 * vortex + 30 * Math.sin(p + speed * dt * 5));
      const r = a[i + 7] * (1 - u * u) * (0.81 + 0.26 * Math.sin(p + dt * 11));
      if (r < 0.32) continue;
      if (j >= 3 && (shear > 0.12 || a[i + 7] > 3.1) && u < 0.82) {
        // Curved aerodynamic wind-sheared ash filament
        const ang = -0.38 + 0.28 * Math.sin(Y * 0.006 + X * 0.002 + t * 1.8);
        const len = (5 + shear * 18) * (0.5 + a[i + 7] * 0.34);
        const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
        c.globalAlpha = (0.36 + 0.56 * (1 - u)) * (j === 5 ? 1 : 0.74);
        c.lineWidth = Math.max(0.7, r * 0.52);
        c.beginPath(); c.moveTo(X, Y); c.lineTo(X - dx, Y - dy); c.stroke();
        c.globalAlpha = 1;
      } else if (r > 2.5) {
        c.beginPath();
        c.moveTo(X - r, Y);
        c.lineTo(X + r * Math.cos(p + u * 15), Y - r * 0.78);
        c.lineTo(X + r, Y + 1);
        c.lineTo(X, Y + r * 0.75);
        c.fill();
      } else {
        c.fillRect(X, Y, r * (0.85 + u * 1.4), r * 0.9);
      }
    }
  }
  // Rising crimson spider-lily ember petals peeled from the flower sea (4.75 - 6.45s)
  if (t > 4.75 && t < 6.65) {
    c.save();
    for (let i = 0; i < meadowPetals.length; i++) {
      const [px0, py0, pt0, plife, pvx, pvy, pph, psz] = meadowPetals[i];
      const dt = t - pt0;
      if (dt < 0 || dt > plife) continue;
      const u = dt / plife;
      const px = px0 + u * pvx + Math.sin(pph + dt * 5) * 32;
      const py = py0 - u * (0.55 + 0.45 * u) * pvy + Math.cos(pph + dt * 3.5) * 20;
      c.globalAlpha = Math.sin(u * Math.PI) * 0.78;
      c.fillStyle = i % 4 === 0 ? '#ff9ea8' : '#ff2a46';
      c.fillRect(px, py, psz * 1.6, psz * 0.85);
    }
    c.restore();
  }
}

// Refined architectural hologram wireframe growth: depth-graded glacial/sapphire tiers, observatory sonar rings & tangent glints!
const wireTiers = ['#f8fcff', '#8fd2ff', '#4b80cc'];
function trace(t) {
  lines.clearRect(0, 0, W, H);
  // 1. Observatory sonar calibration pulses radiating outward from lantern core (0.04 - 2.35s)
  const ign = smooth(t / 0.16) * (1 - smooth((t - 1.25) / 0.85));
  if (ign > 0.01) {
    bloom(lines, 1300, 366, 98 + ign * 54, '196,232,255', ign * 0.46);
    bloom(lines, 1300, 366, 34 + ign * 14, '255,255,255', ign * 0.42);
    lines.save();
    lines.strokeStyle = 'rgba(218, 240, 255,' + (ign * 0.56) + ')';
    lines.lineWidth = 1.05;
    lines.beginPath(); lines.moveTo(1300, 274); lines.lineTo(1300, 456); lines.stroke();
    lines.beginPath(); lines.moveTo(1235, 366); lines.lineTo(1365, 366); lines.stroke();
    // Dual counter-rotating observatory calibration arcs
    const rot = t * 0.65;
    lines.strokeStyle = 'rgba(154, 214, 255,' + (ign * 0.46) + ')';
    lines.beginPath(); lines.arc(1300, 366, 74 + (1 - ign) * 24, rot - 0.55, rot + 1.05); lines.stroke();
    lines.beginPath(); lines.arc(1300, 366, 74 + (1 - ign) * 24, rot + 2.55, rot + 4.15); lines.stroke();
    lines.strokeStyle = 'rgba(120, 192, 255,' + (ign * 0.28) + ')';
    lines.beginPath(); lines.arc(1300, 366, 132 + t * 28, -rot + 0.4, -rot + 1.7); lines.stroke();
    lines.beginPath(); lines.arc(1300, 366, 132 + t * 28, -rot + 3.5, -rot + 4.8); lines.stroke();
    lines.restore();
  }
  // 2. Concentric holographic sonar rings expanding ahead of the architectural blueprint scan (0.12 - 2.35s)
  const scanR = ease(t / 2.05) * 1460;
  const scanA = smooth(t / 0.25) * (1 - smooth((t - 1.72) / 0.65));
  if (scanA > 0.01) {
    lines.save();
    for (let k = 0; k < 2; k++) {
      const rp = cl((t - 0.08 - k * 0.46) / 1.72);
      if (rp <= 0 || rp >= 1) continue;
      const rr = ease(rp) * 1420;
      const ra = Math.sin(rp * Math.PI) * (k === 0 ? 0.34 : 0.20);
      lines.strokeStyle = k === 0 ? 'rgba(165, 224, 255,' + ra + ')' : 'rgba(115, 190, 255,' + ra + ')';
      lines.lineWidth = k === 0 ? 1.35 : 0.9;
      lines.setLineDash(k === 0 ? [18, 12, 4, 12] : [6, 14]);
      lines.beginPath(); lines.arc(1300, 366, rr, 0, tau); lines.stroke();
    }
    lines.setLineDash([]);
    lines.restore();
  }
  // 3. Radial reality phase-forging rim (2.00 - 3.38s): glows right along the wireframe -> solid matter transition boundary!
  if (t > 1.98 && t < 3.42) {
    const mp = cl((t - 1.98) / 1.38);
    const forgeR = ease(mp) * 1420;
    const forgeA = Math.sin(mp * Math.PI) * 0.56;
    if (forgeA > 0.01 && forgeR > 20) {
      lines.save();
      const fg = lines.createRadialGradient(1300, 366, Math.max(1, forgeR - 58), 1300, 366, forgeR + 28);
      fg.addColorStop(0, 'rgba(110, 200, 255, 0)');
      fg.addColorStop(0.62, 'rgba(182, 232, 255,' + (forgeA * 0.52) + ')');
      fg.addColorStop(0.84, 'rgba(255, 118, 144,' + (forgeA * 0.34) + ')');
      fg.addColorStop(1, 'rgba(255, 68, 96, 0)');
      lines.strokeStyle = fg;
      lines.lineWidth = 42;
      lines.beginPath(); lines.arc(1300, 366, Math.max(22, forgeR - 12), 0, tau); lines.stroke();
      lines.strokeStyle = 'rgba(235, 248, 255,' + (forgeA * 0.72) + ')';
      lines.lineWidth = 1.25;
      lines.beginPath(); lines.arc(1300, 366, forgeR, 0, tau); lines.stroke();
      lines.restore();
    }
  }
  for (let i = 0; i < paths.length; i++) {
    const [x, y, u, v, w, o, start, d, tier, dist, tx, ty] = paths[i];
    const p = ease((t - start * 0.86) / (d * 0.90));
    if (p <= 0) continue;
    // Fade wireframe radially behind the reality materialization wavefront (2.05 - 3.55s)
    const matWave = 2.02 + dist * 0.00072;
    const wireStay = 1 - smooth((t - matWave) / 0.92);
    if (wireStay <= 0.004) continue;
    const e = x + p * (u - x), g = y + p * (v - y);
    const waveBoost = Math.exp(-(((dist - scanR) / 135) ** 2)) * scanA * 0.52;
    lines.globalAlpha = Math.min(1, (o + waveBoost) * cl((t - start * 0.86) * 9)) * wireStay;
    line(lines, wireTiers[tier], w, x, y, e, g);
    if (p < 0.995 && wireStay > 0.2) {
      // Crisp tangent-aligned luminous tip (clean architectural stroke head, zero messy crossbars!)
      lines.globalAlpha = 0.95 * wireStay;
      line(lines, '#b8e4ff', w + 1.0, e - tx * 8, g - ty * 8, e + tx * 2.5, g + ty * 2.5);
      lines.fillStyle = '#ffffff';
      lines.fillRect(e - 1.5, g - 1.5, 3.0, 3.0);
    }
  }
  lines.globalAlpha = 1;
  glow.clearRect(0, 0, 640, 283);
  glow.drawImage(lines.canvas, 0, 0, 640, 283);
}

const grain = layer(480, 270), dustPixels = grain.createImageData(480, 270);
for (let i = 0; i < dustPixels.data.length; i += 4) { const q = rand() * 255; dustPixels.data.set([q, q, q, 255], i); }
grain.putImageData(dustPixels, 0, 0);
const clouds = layer(1024, 360);
for (let i = 0; i < 4200; i++) {
  const x = rand() * 1024, y = rand() * 360, w = rand() * 48;
  bloom(clouds, x, y, w, '224,18,36', cl(0.14 + fb(x / 115, y / 88) * 0.22) * 0.45);
}
clouds.globalCompositeOperation = 'destination-in';
clouds.fillStyle = grad(clouds, 0, 0, 0, 360, '#0000', '#0009', '#000', '#0008', '#0000');
clouds.fillRect(0, 0, 1024, 360);

// =====================================================================
// PART 3: OPTION 1 EVOLVED 39-STROKE 3D VECTOR ENGINE & WAVE MORPHING
// =====================================================================
const LW = 1175, LH = 368, SW = 17.5;
const negative = options.negative !== false;
const showSubtitle = options.subtitle !== false;
const getViewport = typeof options.getViewport === 'function' ? options.getViewport : null;

// Asynchronous wave-crest choreography: distant fragments ignite first (7.12-7.85s),
// unifying ligatures & key crossbars close the five characters during 8.22-8.92s!
const RAW_STROKES = [
  // === 黑 ===
  { id: 'hei_l',     w: SW,      axis: 'Y',     a0:  85, t0: 7.12, dur: 0.36, z:  1, pts: [[116, 52], [96, 130]] },
  { id: 'hei_tr',    w: SW,      axis: 'Y',     a0: -82, t0: 7.66, dur: 0.40, z:  1, pts: [[116, 52], [255, 52], [236, 130]] },
  { id: 'hei_b',     w: SW,      axis: 'X',     a0:  82, t0: 8.22, dur: 0.34, z: -1, pts: [[96, 130], [236, 130]] },
  { id: 'hei_dl',    w: SW*0.9,  axis: 'dot',   a0:  82, t0: 8.34, dur: 0.25, z:  1, pts: [[137, 79], [144, 104]] },
  { id: 'hei_dr',    w: SW*0.9,  axis: 'dot',   a0: -82, t0: 8.42, dur: 0.25, z:  1, pts: [[219, 78], [203, 104]] },
  { id: 'hei_sp',    w: SW,      axis: 'Y',     a0:  86, t0: 7.46, dur: 0.38, z: -1, pts: [[183, 52], [154, 202]] },
  { id: 'hei_mh',    w: SW,      axis: 'X',     a0: -80, t0: 8.04, dur: 0.36, z:  1, pts: [[86, 167], [233, 167]] },
  { id: 'hei_bh',    w: SW,      axis: 'X',     a0:  82, t0: 8.50, dur: 0.34, z:  1, pts: [[64, 202], [240, 202]] },
  // Signature S-wave ligature: 黑 bottom -> 海 氵 (late unifying sweep!)
  { id: 'hei_hai_w', w: SW,      axis: 'sweep', a0:  68, t0: 8.02, dur: 0.58, z:  1, bez: [[42, 260, 74, 221, 122, 220, 152, 240], [152, 240, 185, 263, 232, 260, 272, 222], [272, 222, 304, 191, 314, 156, 300, 130], [300, 130, 291, 114, 308, 99, 322, 84], [322, 84, 331, 73, 327, 60, 316, 50]] },

  // === 海 ===
  { id: 'hai_p',     w: SW,      axis: 'dot',   a0:  80, t0: 8.16, dur: 0.26, z:  1, pts: [[374, 47], [366, 70]] },
  { id: 'hai_th',    w: SW,      axis: 'X',     a0: -82, t0: 7.82, dur: 0.36, z: -1, pts: [[366, 70], [477, 70]] },
  { id: 'hai_ml',    w: SW,      axis: 'Y',     a0:  84, t0: 7.56, dur: 0.38, z:  1, pts: [[364, 103], [333, 226]] },
  { id: 'hai_mb',    w: SW,      axis: 'X',     a0:  80, t0: 8.38, dur: 0.34, z: -1, pts: [[333, 226], [448, 226]] },
  { id: 'hai_rh',    w: SW,      axis: 'Y',     a0: -86, t0: 7.36, dur: 0.42, z:  1, pts: [[364, 103], [459, 103]], bez: [[459, 103, 450, 145, 440, 188, 430, 226], [430, 226, 424, 249, 412, 258, 396, 260]] },
  { id: 'hai_mh',    w: SW,      axis: 'X',     a0: -80, t0: 8.54, dur: 0.36, z:  1, pts: [[330, 163], [466, 163]] },
  { id: 'hai_d1',    w: SW*0.9,  axis: 'dot',   a0:  84, t0: 8.26, dur: 0.24, z:  1, pts: [[398, 125], [411, 142]] },
  { id: 'hai_d2',    w: SW*0.9,  axis: 'dot',   a0: -80, t0: 8.44, dur: 0.24, z:  1, pts: [[382, 185], [395, 202]] },

  // === 岸 ===
  { id: 'an_sl',     w: SW,      axis: 'Y',     a0:  82, t0: 7.72, dur: 0.32, z: -1, pts: [[542, 55], [534, 94]] },
  { id: 'an_sm',     w: SW,      axis: 'Y',     a0: -86, t0: 7.22, dur: 0.36, z:  1, pts: [[618, 46], [609, 94]] },
  { id: 'an_sr',     w: SW,      axis: 'Y',     a0:  80, t0: 7.98, dur: 0.32, z:  1, pts: [[689, 55], [680, 94]] },
  { id: 'an_sb',     w: SW,      axis: 'X',     a0:  82, t0: 8.18, dur: 0.34, z: -1, pts: [[534, 94], [680, 94]] },
  { id: 'an_ch',     w: SW,      axis: 'X',     a0: -80, t0: 7.88, dur: 0.36, z:  1, pts: [[522, 126], [682, 126]] },
  { id: 'an_cp',     w: SW,      axis: 'sweep', a0: -72, t0: 7.62, dur: 0.46, z:  1, bez: [[522, 126, 514, 158, 505, 190, 496, 216], [496, 216, 488, 238, 474, 252, 458, 261]] },
  { id: 'an_gh',     w: SW,      axis: 'X',     a0:  78, t0: 8.32, dur: 0.34, z: -1, pts: [[549, 161], [663, 161]] },
  { id: 'an_gv',     w: SW,      axis: 'Y',     a0:  86, t0: 7.28, dur: 0.38, z:  1, pts: [[604, 161], [581, 260]] },
  // Signature ligature: 岸 lower bar -> 终 纟 upper sweep (climax bridge!)
  { id: 'an_zh_b',   w: SW,      axis: 'sweep', a0:  66, t0: 8.30, dur: 0.56, z:  1, pts: [[529, 204], [656, 204]], bez: [[656, 204, 698, 204, 728, 184, 750, 152], [750, 152, 760, 138, 768, 126, 775, 117]] },

  // === 终 ===
  { id: 'zh_s2',     w: SW,      axis: 'Y',     a0: -82, t0: 7.76, dur: 0.40, z:  1, pts: [[766, 190], [707, 265], [758, 258]] },
  { id: 'zh_s3',     w: SW,      axis: 'X',     a0:  80, t0: 8.38, dur: 0.32, z: -1, pts: [[688, 317], [752, 299]] },
  { id: 'zh_dp',     w: SW,      axis: 'Y',     a0:  84, t0: 7.50, dur: 0.36, z:  1, pts: [[838, 117], [793, 178]] },
  { id: 'zh_dh',     w: SW,      axis: 'sweep', a0: -70, t0: 7.96, dur: 0.48, z:  1, pts: [[823, 142], [900, 142]], bez: [[900, 142, 876, 174, 854, 200, 834, 218], [834, 218, 814, 234, 796, 240, 774, 243]] },
  { id: 'zh_dn',     w: SW,      axis: 'sweep', a0:  72, t0: 8.12, dur: 0.42, z:  1, pts: [[818, 176], [897, 238]] },
  { id: 'zh_d1',     w: SW*0.92, axis: 'dot',   a0: -82, t0: 8.48, dur: 0.26, z:  1, pts: [[810, 251], [857, 272]] },
  // Signature ligature: 终 bottom -> 端 立 base (climax lock!)
  { id: 'zh_du_h',   w: SW,      axis: 'sweep', a0: -66, t0: 8.42, dur: 0.50, z:  1, pts: [[787, 290], [864, 322], [968, 291]] },

  // === 端 ===
  { id: 'du_lt',     w: SW,      axis: 'dot',   a0:  80, t0: 8.08, dur: 0.25, z:  1, pts: [[982, 121], [975, 155]] },
  { id: 'du_lh',     w: SW,      axis: 'X',     a0: -78, t0: 8.30, dur: 0.32, z: -1, pts: [[944, 155], [1004, 155]] },
  { id: 'du_ll',     w: SW,      axis: 'Y',     a0:  85, t0: 7.42, dur: 0.38, z:  1, pts: [[944, 185], [933, 271]] },
  { id: 'du_lr',     w: SW,      axis: 'Y',     a0: -83, t0: 7.86, dur: 0.36, z: -1, pts: [[990, 183], [957, 292]] },
  { id: 'du_sl',     w: SW,      axis: 'Y',     a0:  80, t0: 8.02, dur: 0.30, z:  1, pts: [[1040, 128], [1031, 169]] },
  { id: 'du_sm',     w: SW,      axis: 'Y',     a0: -84, t0: 7.54, dur: 0.34, z:  1, pts: [[1087, 118], [1077, 169]] },
  { id: 'du_sr',     w: SW,      axis: 'Y',     a0:  82, t0: 8.20, dur: 0.30, z: -1, pts: [[1131, 129], [1121, 169]] },
  { id: 'du_sb',     w: SW,      axis: 'X',     a0:  78, t0: 8.36, dur: 0.32, z:  1, pts: [[1031, 169], [1121, 169]] },
  { id: 'du_eh',     w: SW,      axis: 'X',     a0: -82, t0: 8.52, dur: 0.36, z:  1, pts: [[1012, 203], [1120, 203]] },
  { id: 'du_ep',     w: SW*0.92, axis: 'dot',   a0:  78, t0: 8.40, dur: 0.24, z: -1, pts: [[1060, 203], [1052, 238]] },
  { id: 'du_el',     w: SW,      axis: 'Y',     a0:  84, t0: 7.64, dur: 0.38, z:  1, pts: [[1008, 238], [984, 322]] },
  { id: 'du_ef',     w: SW,      axis: 'Y',     a0: -86, t0: 7.16, dur: 0.42, z:  1, pts: [[1008, 238], [1106, 238]], bez: [[1106, 238, 1099, 264, 1092, 290, 1086, 308], [1086, 308, 1082, 319, 1076, 322, 1068, 322]] },
  { id: 'du_ev1',    w: SW*0.94, axis: 'Y',     a0:  82, t0: 8.10, dur: 0.34, z: -1, pts: [[1042, 238], [1022, 315]] },
  { id: 'du_ev2',    w: SW*0.94, axis: 'Y',     a0: -82, t0: 8.28, dur: 0.34, z:  1, pts: [[1074, 238], [1054, 315]] },
];

const RAW_ECHOS = [
  { id: 'echo_1', w: 2.2, bez: [[58, 274, 88, 243, 126, 242, 155, 260], [155, 260, 190, 282, 240, 278, 284, 238], [284, 238, 306, 218, 316, 198, 323, 182]] },
  { id: 'echo_2', w: 2.1, bez: [[515, 222, 505, 242, 492, 256, 476, 267]] },
  { id: 'echo_3', w: 2.2, pts: [[620, 222], [668, 222]], bez: [[668, 222, 712, 222, 742, 200, 766, 164], [766, 164, 777, 148, 785, 136, 792, 126]] },
];

function samplePath(def, stepPx = 5.5) {
  const raw = [];
  if (def.pts && def.pts.length) {
    for (let i = 0; i < def.pts.length - 1; i++) {
      const [x0, y0] = def.pts[i], [x1, y1] = def.pts[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(2, Math.ceil(len / stepPx));
      for (let k = (i === 0 ? 0 : 1); k <= n; k++) {
        const u = k / n;
        raw.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]);
      }
    }
  }
  if (def.bez && def.bez.length) {
    for (let s = 0; s < def.bez.length; s++) {
      const [x0, y0, x1, y1, x2, y2, x3, y3] = def.bez[s];
      const approx = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
      const n = Math.max(6, Math.ceil(approx / stepPx));
      const startK = (raw.length > 0) ? 1 : 0;
      for (let k = startK; k <= n; k++) {
        const u = k / n, mu = 1 - u;
        const px = mu ** 3 * x0 + 3 * mu * mu * u * x1 + 3 * mu * u * u * x2 + u ** 3 * x3;
        const py = mu ** 3 * y0 + 3 * mu * mu * u * y1 + 3 * mu * u * u * y2 + u ** 3 * y3;
        raw.push([px, py]);
      }
    }
  }
  return raw;
}

function resamplePolyline(pts, count) {
  if (pts.length < 2) return pts;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum[cum.length - 1] || 1;
  const outPts = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / (count - 1)) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const segLen = (cum[seg + 1] - cum[seg]) || 1;
    const f = cl((target - cum[seg]) / segLen);
    outPts.push([
      pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f,
      pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f,
    ]);
  }
  return outPts;
}

function buildRoundedPolygon(pts, halfW) {
  const n = pts.length;
  if (n < 2) return [];
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    let dx, dy;
    if (i === 0) { dx = pts[1][0] - pts[0][0]; dy = pts[1][1] - pts[0][1]; }
    else if (i === n - 1) { dx = pts[n - 1][0] - pts[n - 2][0]; dy = pts[n - 1][1] - pts[n - 2][1]; }
    else {
      const dx1 = pts[i][0] - pts[i - 1][0], dy1 = pts[i][1] - pts[i - 1][1];
      const dx2 = pts[i + 1][0] - pts[i][0], dy2 = pts[i + 1][1] - pts[i][1];
      const l1 = Math.hypot(dx1, dy1) || 1, l2 = Math.hypot(dx2, dy2) || 1;
      dx = dx1 / l1 + dx2 / l2; dy = dy1 / l1 + dy2 / l2;
    }
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    left.push([pts[i][0] + nx * halfW, pts[i][1] + ny * halfW]);
    right.push([pts[i][0] - nx * halfW, pts[i][1] - ny * halfW]);
  }
  const polyOut = [];
  const sdx = pts[1][0] - pts[0][0], sdy = pts[1][1] - pts[0][1], sAng = Math.atan2(sdy, sdx);
  for (let k = 0; k <= 6; k++) { const a = sAng + Math.PI / 2 + (k / 6) * Math.PI; polyOut.push([pts[0][0] + Math.cos(a) * halfW, pts[0][1] + Math.sin(a) * halfW]); }
  for (let i = 1; i < n - 1; i++) polyOut.push(right[i]);
  const edx = pts[n - 1][0] - pts[n - 2][0], edy = pts[n - 1][1] - pts[n - 2][1], eAng = Math.atan2(edy, edx);
  for (let k = 0; k <= 6; k++) { const a = eAng - Math.PI / 2 + (k / 6) * Math.PI; polyOut.push([pts[n - 1][0] + Math.cos(a) * halfW, pts[n - 1][1] + Math.sin(a) * halfW]); }
  for (let i = n - 2; i >= 1; i--) polyOut.push(left[i]);
  return polyOut;
}

const STROKES = RAW_STROKES.map((def) => {
  const clPts = samplePath(def, 6);
  const fullPoly = buildRoundedPolygon(clPts, def.w * 0.5);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of fullPoly) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
  const localPoly = fullPoly.map(([x, y]) => [x - cx, y - cy]);
  let d = '';
  for (let i = 0; i < fullPoly.length; i++) d += (i === 0 ? 'M' : 'L') + fullPoly[i][0].toFixed(2) + ' ' + fullPoly[i][1].toFixed(2);
  d += 'Z';
  return {
    ...def,
    a0Rad: (def.a0 * Math.PI) / 180,
    clPts, cx, cy, minX, maxX, minY, maxY,
    localPoly,
    path2D: new Path2D(d),
    depth: def.axis === 'dot' ? 10 : 15,
  };
});

// Resample the 3 echo hairlines to 72 points so Wave 0 / Wave 1 / Wave 3 can geometrically MORPH right into them!
const ECHO_RESAMPLED = RAW_ECHOS.map((def) => {
  const pts = resamplePolyline(samplePath(def, 4), 72);
  let d = '';
  for (let i = 0; i < pts.length; i++) d += (i === 0 ? 'M' : 'L') + pts[i][0].toFixed(2) + ' ' + pts[i][1].toFixed(2);
  return { ...def, pts, path2D: new Path2D(d) };
});

// Pure procedural italicized vector glyph definitions for BLACK SHORES TERMINAL
// (100% font-independent & 100% bit-exact deterministic across OS/seek!)
const VEC_FONT = {
  A: [[[0,1],[0.5,0],[1,1]],[[0.18,0.68],[0.82,0.68]]],
  B: [[[0,1],[0,0],[0.62,0],[0.85,0.12],[0.85,0.34],[0.64,0.47],[0,0.47]],[[0.64,0.47],[0.92,0.58],[0.92,0.84],[0.68,1],[0,1]]],
  C: [[[0.92,0.16],[0.70,0],[0.30,0],[0.06,0.22],[0.02,0.52],[0.08,0.82],[0.32,1],[0.72,1],[0.94,0.84]]],
  E: [[[0.88,0],[0,0],[0,1],[0.90,1]],[[0,0.48],[0.74,0.48]]],
  H: [[[0,0],[0,1]],[[0.90,0],[0.90,1]],[[0,0.48],[0.90,0.48]]],
  I: [[[0.25,0],[0.25,1]]],
  K: [[[0,0],[0,1]],[[0.88,0],[0.06,0.52],[0.92,1]]],
  L: [[[0,0],[0,1],[0.82,1]]],
  M: [[[0,1],[0,0],[0.52,0.64],[1.04,0],[1.04,1]]],
  N: [[[0,1],[0,0],[0.90,1],[0.90,0]]],
  O: [[[0.48,0],[0.84,0.14],[0.96,0.50],[0.84,0.86],[0.48,1],[0.12,0.86],[0,0.50],[0.12,0.14],[0.48,0]]],
  R: [[[0,1],[0,0],[0.64,0],[0.88,0.14],[0.88,0.38],[0.64,0.52],[0,0.52]],[[0.52,0.52],[0.90,1]]],
  S: [[[0.88,0.14],[0.68,0],[0.28,0],[0.08,0.14],[0.08,0.34],[0.28,0.46],[0.68,0.54],[0.90,0.68],[0.90,0.86],[0.68,1],[0.24,1],[0.04,0.84]]],
  T: [[[0,0],[0.96,0]],[[0.48,0],[0.48,1]]],
};
const SUB_CHARS = [];
{
  const text = 'BLACK SHORES TERMINAL';
  const chH = 18.5, chW = 14.5, slant = -0.22;
  let x = 58, idx = 0;
  for (const ch of text) {
    if (ch === ' ') { x += 22; continue; }
    const wScale = ch === 'I' ? 0.52 : ch === 'M' ? 1.08 : 0.94;
    const w = chW * wScale;
    const strokes = (VEC_FONT[ch] || []).map((seg) =>
      seg.map(([u, v]) => [u * w + (1 - v) * chH * (-slant) - w * 0.5, v * chH - chH * 0.5])
    );
    SUB_CHARS.push({
      ch, strokes,
      cx: x + w * 0.5, cy: 311,
      t0: 7.76 + ((idx * 7) % 19) * 0.044,
      dur: 0.34,
    });
    x += w + 12.2;
    idx++;
  }
}

// Pure vertical snow-white -> pale glacier sky-blue gradient
const titleGrad = out.createLinearGradient(0, 48, 0, 326);
titleGrad.addColorStop(0, '#FFFFFF');
titleGrad.addColorStop(0.42, '#EAF6FF');
titleGrad.addColorStop(0.76, '#B8E0FF');
titleGrad.addColorStop(1, '#7EC2FC');

// Pre-rendered static lockup buffer for clean sheen masking (9.0 - 9.45s)
const lockupBuf = layer(LW + 40, LH + 40);
{
  lockupBuf.translate(20, 20);
  lockupBuf.fillStyle = titleGrad;
  for (const s of STROKES) lockupBuf.fill(s.path2D);
  lockupBuf.strokeStyle = 'rgba(184, 224, 255, 0.78)';
  lockupBuf.lineCap = 'round'; lockupBuf.lineJoin = 'round';
  for (const e of ECHO_RESAMPLED) { lockupBuf.lineWidth = e.w; lockupBuf.stroke(e.path2D); }
}

// 5 independent intersecting waveforms extending far into the dark wings (-400 -> LW+400)
// Waves 0, 1, 3 geometrically MORPH directly into echo_1, echo_3, echo_2 at 8.30-8.98s!
const WAVES = [
  { z: -1, t0: 6.76, growDur: 0.68, morphStart: 8.28, morphEnd: 8.96, dir:  1, baseY: 208, slope: -0.055, amp: 60, freq: 0.0088, speed: 3.5, phase: 0.3, envW: 480, lw: 1.85, col: '#dff1ff', dotRatio: 0.28, echoIdx: 0 },
  { z:  1, t0: 6.84, growDur: 0.64, morphStart: 8.34, morphEnd: 9.00, dir: -1, baseY: 186, slope: -0.040, amp: 54, freq: 0.0104, speed: 4.0, phase: 2.4, envW: 440, lw: 1.65, col: '#b8e2ff', dotRatio: 0.34, echoIdx: 2 },
  { z:  1, t0: 6.92, growDur: 0.60, morphStart: 8.25, morphEnd: 8.85, dir:  0, baseY: 158, slope:  0.020, amp: 44, freq: 0.0132, speed: 4.6, phase: 1.1, envW: 360, lw: 1.22, col: '#eef7ff', dotRatio: 0.50, echoIdx: -1 },
  { z: -1, t0: 7.00, growDur: 0.60, morphStart: 8.36, morphEnd: 8.94, dir:  1, baseY: 252, slope: -0.025, amp: 34, freq: 0.0112, speed: 3.1, phase: 4.1, envW: 410, lw: 1.15, col: '#95ceff', dotRatio: 0.44, echoIdx: 1 },
  { z:  1, t0: 7.06, growDur: 0.56, morphStart: 8.20, morphEnd: 8.80, dir: -1, baseY: 114, slope: -0.030, amp: 30, freq: 0.0120, speed: 3.8, phase: 5.2, envW: 390, lw: 1.05, col: '#d4ecff', dotRatio: 0.48, echoIdx: -1 },
];

// 220 real late-surviving ash embers; first 64 stream organically from the dying lantern into Wave 0's birth!
const SURVIVORS = [];
{
  const total = survivorCandidates.length;
  const count = Math.min(220, total);
  const step = Math.max(1, Math.floor(total / Math.max(1, count)));
  let sSeed = 90421;
  const sRand = () => ((sSeed = (Math.imul(sSeed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < count; k++) {
    const c = survivorCandidates[(k * step) % total];
    const lead = k < 64;
    const wIdx = lead ? 0 : (k % WAVES.length);
    const uNorm = lead
      ? cl(Math.pow(sRand(), 1.35) * 0.52 + (k / 64) * 0.08)
      : cl(sRand() * 0.94 + 0.03);
    SURVIVORS.push({
      ash: c, lead, wIdx, uNorm,
      pullStart: lead ? (6.54 + sRand() * 0.24) : (6.64 + sRand() * 0.28),
      pullDur: lead ? (0.38 + sRand() * 0.26) : (0.46 + sRand() * 0.30),
      arcAmp: lead ? (-18 - sRand() * 74) : ((sRand() - 0.5) * 145),
      latDrift: lead ? ((sRand() - 0.5) * 34) : ((sRand() - 0.5) * 58),
      size: lead ? (1.2 + sRand() * 2.1) : (1.1 + sRand() * 1.9),
      bright: lead ? (0.45 + sRand() * 0.55) : (0.35 + sRand() * 0.52),
    });
  }
}

function getTitleTransform(t) {
  const p = Math.max(0, t - 6.76);
  let safeScale = 1;
  if (getViewport) {
    const vp = getViewport();
    if (vp && vp.w > 0 && vp.h > 0 && vp.w > vp.h) {
      const va = vp.w / vp.h;
      if (va < W / H) {
        const visW = H * va;
        safeScale = Math.min(1, (visW * 0.84) / (LW * 1.24));
      }
    }
  }
  const z = (1.24 + 0.036 * (1 - smooth(p / 2.30))) * safeScale;
  return { cx: W * 0.5, cy: H * 0.5 + 8, z };
}

function evalWaveY(w, x, t) {
  const p = Math.max(0, t - w.t0);
  const envShift = w.dir === 1 ? (-260 + p * 820) : (w.dir === -1 ? (LW + 260 - p * 820) : LW * 0.5);
  const settle = smooth((t - w.morphStart) / (w.morphEnd - w.morphStart));
  const amp = w.amp * (1 - settle * 0.92) * (0.45 + 0.55 * smooth(p / 0.42));
  const env = Math.exp(-(((x - envShift) / (w.envW + p * 280)) ** 2));
  const wingFade = Math.sin(cl((x + 420) / (LW + 840)) * Math.PI);
  const slopeY = (x - LW * 0.5) * w.slope;
  return w.baseY + slopeY + amp * Math.sin(x * w.freq + w.phase + t * w.speed) * (0.36 + 0.64 * env) * (0.25 + 0.75 * wingFade);
}

// Draw waveform — and for echo-linked waves (0, 1, 3), geometrically MORPH into the exact Option 1 echo curve!
function drawWaveform(ctx, w, t, alpha) {
  if (t < w.t0) return;
  const grow = ease((t - w.t0) / w.growDur);
  const morph = smooth((t - w.morphStart) / (w.morphEnd - w.morphStart));
  const hasEcho = w.echoIdx >= 0;

  // Fully morphed into final echo hairline!
  if (hasEcho && morph >= 1) {
    const echo = ECHO_RESAMPLED[w.echoIdx];
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(184, 224, 255, 0.76)';
    ctx.lineWidth = echo.w;
    ctx.globalAlpha = alpha;
    ctx.stroke(echo.path2D);
    ctx.restore();
    return;
  }

  const fadeOut = hasEcho ? 1 : (1 - morph);
  const a = alpha * fadeOut * cl(grow * 2.4);
  if (a <= 0.004) return;

  const xMin = -380, xMax = LW + 380;
  let drawStart = xMin, drawEnd = xMax;
  if (w.dir === 1) { drawStart = xMin; drawEnd = xMin + (xMax - xMin) * grow; }
  else if (w.dir === -1) { drawEnd = xMax; drawStart = xMax - (xMax - xMin) * grow; }
  else {
    const mid = LW * 0.5, half = (xMax - xMin) * 0.5 * grow;
    drawStart = mid - half; drawEnd = mid + half;
  }

  // If morphing into echo curve (morph > 0), blend point-by-point into ECHO_RESAMPLED[w.echoIdx]!
  if (hasEcho && morph > 0.005) {
    const echo = ECHO_RESAMPLED[w.echoIdx];
    const N = echo.pts.length;
    // Soft optical-fiber outer glow pass before crisp morph core (vanishes cleanly as morph -> 1!)
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const wx = xMin + (xMax - xMin) * (0.14 + u * 0.72);
      const wy = evalWaveY(w, wx, t);
      const [ex, ey] = echo.pts[i];
      const px = wx + (ex - wx) * morph;
      const py = wy + (ey - wy) * morph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    if (morph < 0.95) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * (1 - morph) * 0.22;
      ctx.strokeStyle = '#7ec8ff';
      ctx.lineWidth = (w.lw + 4.4) * (1 - morph * 0.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(188, 226, 255, ' + (0.76 + 0.16 * (1 - morph)) + ')';
    ctx.lineWidth = w.lw + (echo.w - w.lw) * morph;
    ctx.globalAlpha = alpha;
    ctx.stroke();
    ctx.restore();
    // Softly fade out the outer extended wings as the core morphs into the echo line
    if (morph < 0.72) {
      drawWaveWings(ctx, w, t, drawStart, drawEnd, a * (1 - morph / 0.72), grow);
    }
    return;
  }

  drawWaveWings(ctx, w, t, drawStart, drawEnd, a, grow);
}

function drawWaveWings(ctx, w, t, drawStart, drawEnd, a, grow) {
  const samples = 170;
  const dx = (drawEnd - drawStart) / samples;
  if (Math.abs(dx) < 0.2) return;

  ctx.save();
  ctx.lineCap = 'round';
  let prevX = drawStart, prevY = evalWaveY(w, prevX, t);
  for (let i = 1; i <= samples; i++) {
    const x = drawStart + dx * i;
    const y = evalWaveY(w, x, t);
    const u = i / samples;
    const edgeFade = Math.sin(u * Math.PI);
    const headBoost = w.dir === 1 ? Math.exp(-(((1 - u) / 0.12) ** 2))
                    : w.dir === -1 ? Math.exp(-((u / 0.12) ** 2))
                    : Math.exp(-(((Math.abs(u - 0.5) - 0.45) / 0.11) ** 2));
    // Independent per-wave spatial shimmer so solid-to-dotted transitions NEVER align into vertical gaps across waves
    const dashSig = Math.sin(x * (0.044 + w.freq * 2.1) + w.phase * 4.3 - (w.dir || 1) * t * (6.8 + w.speed * 1.1));
    const dashFine = Math.sin(x * (0.115 + w.freq * 3.4) - w.phase * 2.1 + t * 9.2);
    const isGap = (headBoost < 0.24 && edgeFade < 0.66 && (dashSig < (-0.96 + w.dotRatio * 1.18) && dashFine < 0.35));
    if (!isGap) {
      // Ultra-soft optical-fiber ambient aura under luminous waveform core
      if (edgeFade > 0.22) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.14 * edgeFade;
        ctx.strokeStyle = '#74c4ff';
        ctx.lineWidth = w.lw * 3.4;
        ctx.beginPath(); ctx.moveTo(prevX, prevY); ctx.lineTo(x, y); ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = a * (0.18 + 0.82 * edgeFade + headBoost * 0.45);
      ctx.strokeStyle = headBoost > 0.48 ? '#ffffff' : w.col;
      ctx.lineWidth = w.lw * (0.55 + 0.60 * edgeFade + headBoost * 0.42);
      ctx.beginPath(); ctx.moveTo(prevX, prevY); ctx.lineTo(x, y); ctx.stroke();
    }
    prevX = x; prevY = y;
  }
  if (grow < 0.995) {
    const tipX = w.dir === 1 ? drawEnd : w.dir === -1 ? drawStart : drawEnd;
    const tipY = evalWaveY(w, tipX, t);
    ctx.globalAlpha = a;
    bloom(ctx, tipX, tipY, 18, '215,240,255', 0.92);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(tipX - 2, tipY - 2, 4, 4);
  }
  ctx.restore();
}

// 3D Perspective projection around stroke pivot (cx, cy)
function proj3D(cx, cy, lx, ly, lz, axis, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  let rx = lx, ry = ly, rz = lz;
  if (axis === 'X') {
    ry = ly * c - lz * s;
    rz = ly * s + lz * c;
  } else {
    rx = lx * c + lz * s;
    rz = -lx * s + lz * c;
    if (axis === 'dot') {
      const c2 = Math.cos(ang * 0.42), s2 = Math.sin(ang * 0.42);
      const ny = ry * c2 - rz * s2;
      const nz = ry * s2 + rz * c2;
      ry = ny; rz = nz;
    }
  }
  const F = 680;
  const k = F / Math.max(160, F - rz);
  return [cx + rx * k, cy + ry * k];
}

function tracePoly(ctx, pts) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

// Per-stroke 3D flip with directional bevel lighting, birth-node spark, ghost contour & velocity-gated prism dispersion
function drawStroke3D(ctx, s, t, masterAlpha) {
  if (t < s.t0) return;
  const u = cl((t - s.t0) / s.dur);
  if (u <= 0) return;

  // Settled exact static state: ZERO angle, ZERO dispersion, ZERO shift!
  if (u >= 1) {
    ctx.save();
    ctx.globalAlpha = masterAlpha;
    ctx.fillStyle = titleGrad;
    ctx.fill(s.path2D);
    ctx.restore();
    return;
  }

  // Birth node micro-spark right where the wave crest unlocks this stroke (first 0.14s)
  const birth = (t - s.t0) / 0.14;
  if (birth > 0 && birth < 1) {
    const ba = Math.sin(birth * Math.PI) * masterAlpha;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ba * 0.72;
    bloom(ctx, s.cx, s.cy, 22, '200,235,255', 0.75);
    ctx.strokeStyle = '#d8f0ff';
    ctx.lineWidth = 0.9;
    const br = 6 + birth * 14;
    ctx.beginPath();
    ctx.moveTo(s.cx - br, s.cy); ctx.lineTo(s.cx + br, s.cy);
    ctx.moveTo(s.cx, s.cy - br * 0.7); ctx.lineTo(s.cx, s.cy + br * 0.7);
    ctx.stroke();
    ctx.restore();
  }

  let localPoly = s.localPoly;
  if (s.axis === 'sweep' && u < 0.78) {
    const frac = smooth(u / 0.78);
    const count = Math.max(2, Math.round(s.clPts.length * frac));
    const sub = s.clPts.slice(0, count);
    localPoly = buildRoundedPolygon(sub, s.w * 0.5).map(([x, y]) => [x - s.cx, y - s.cy]);
  }

  const ang = s.a0Rad * (1 - easeOutQuart(u));
  const uPrev = cl((t - 0.016 - s.t0) / s.dur);
  const angPrev = s.a0Rad * (1 - easeOutQuart(uPrev));
  const angVel = Math.abs(ang - angPrev) / 0.016;

  const halfD = s.depth * 0.5;
  const front = localPoly.map(([lx, ly]) => proj3D(s.cx, s.cy, lx, ly, halfD, s.axis, ang));
  const back  = localPoly.map(([lx, ly]) => proj3D(s.cx, s.cy, lx, ly, -halfD, s.axis, ang));

  ctx.save();
  // 1. Faint trailing gray-blue ghost contour
  if (u < 0.80) {
    const uLag = cl((t - 0.036 - s.t0) / s.dur);
    if (uLag > 0) {
      const angLag = s.a0Rad * (1 - easeOutQuart(uLag));
      const ghost = localPoly.map(([lx, ly]) => proj3D(s.cx, s.cy, lx, ly, 0, s.axis, angLag));
      ctx.globalAlpha = masterAlpha * 0.34 * (1 - u / 0.80);
      ctx.strokeStyle = '#9bb2c9';
      ctx.lineWidth = 1.0;
      tracePoly(ctx, ghost);
      ctx.stroke();
    }
  }

  // 2. Velocity-gated blue / yellow / cyan razor prism dispersion (strictly 0 at rest!)
  if (angVel > 0.08 && u < 0.97) {
    const disp = Math.min(9.5, angVel * 1.55);
    const dAlpha = masterAlpha * Math.min(0.92, angVel * 0.21) * (1 - smooth((u - 0.72) / 0.24));
    if (dAlpha > 0.01) {
      const channels = [
        [-disp,        -disp * 0.20, '#2078ff', 2.4, 0.34],
        [ disp * 0.92,  disp * 0.16, '#ffe458', 2.2, 0.30],
        [-disp * 0.45,  disp * 0.34, '#46ecff', 1.6, 0.22],
      ];
      ctx.globalCompositeOperation = 'lighter';
      for (const [ox, oy, col, lw, fa] of channels) {
        ctx.save();
        ctx.translate(ox, oy);
        tracePoly(ctx, front);
        ctx.globalAlpha = dAlpha * fa;
        ctx.fillStyle = col; ctx.fill();
        ctx.globalAlpha = dAlpha;
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // 3. True 3D extruded bevel side walls with directional light shading (top-left bright ice -> bottom-right cool slate-blue)
  const sideVis = smooth((u - 0.05) / 0.16) * cl(Math.abs(ang) * 4.0);
  if (sideVis > 0.02) {
    const n = front.length;
    ctx.globalAlpha = masterAlpha * 0.88 * sideVis;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = front[j][0] - front[i][0], ey = front[j][1] - front[i][1];
      const el = Math.hypot(ex, ey) || 1;
      // Outward 2D normal dotted with top-left light vector (-0.65, -0.76)
      const shade = cl(0.5 + ((-ey / el) * (-0.65) + (ex / el) * (-0.76)) * 0.5);
      const sr = Math.round(78 + shade * 155);
      const sg = Math.round(132 + shade * 114);
      const sb = Math.round(196 + shade * 59);
      ctx.fillStyle = `rgb(${sr},${sg},${sb})`;
      ctx.beginPath();
      ctx.moveTo(front[i][0], front[i][1]);
      ctx.lineTo(front[j][0], front[j][1]);
      ctx.lineTo(back[j][0], back[j][1]);
      ctx.lineTo(back[i][0], back[i][1]);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = masterAlpha * 0.45 * (1 - smooth((u - 0.30) / 0.42));
    ctx.strokeStyle = '#cde8ff';
    ctx.lineWidth = 0.95;
    tracePoly(ctx, back);
    ctx.stroke();
  }

  // 4. Hollow wireframe shell -> solid snow-white-to-glacier-blue front face + dynamic Fresnel crystal rim catch!
  const fillA = smooth((u - 0.22) / 0.44);
  if (fillA > 0.01) {
    ctx.globalAlpha = masterAlpha * fillA;
    ctx.fillStyle = titleGrad;
    tracePoly(ctx, front);
    ctx.fill();
    // Dynamic Fresnel studio specular catch as rotating beveled face sweeps through key-light angle (~30 deg)
    const fresnel = Math.exp(-(((Math.abs(ang) - 0.52) / 0.26) ** 2)) * (1 - smooth((u - 0.82) / 0.16));
    if (fresnel > 0.04) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = masterAlpha * fillA * fresnel * 0.38;
      ctx.fillStyle = '#ffffff';
      tracePoly(ctx, front);
      ctx.fill();
      ctx.restore();
    }
  }
  const wireA = 1 - smooth((u - 0.30) / 0.48);
  if (wireA > 0.01) {
    ctx.globalAlpha = masterAlpha * wireA * 0.95;
    ctx.strokeStyle = '#f0f8ff';
    ctx.lineWidth = 1.25;
    tracePoly(ctx, front);
    ctx.stroke();
  }
  // 5. Crisp crystalline lock-in micro-flash right as the stroke snaps flush to 0 deg (zero residue at u >= 1!)
  if (u > 0.89 && u < 1.0) {
    const snapA = Math.sin(((u - 0.89) / 0.11) * Math.PI) * masterAlpha;
    if (snapA > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = snapA * 0.52;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      tracePoly(ctx, front);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

// Live wave-intersection resonance sparks (7.02 - 8.55s): crossing light strings ignite crisp interference glints
function drawWaveIntersections(ctx, t, masterAlpha) {
  if (t < 7.02 || t > 8.56) return;
  const envA = smooth((t - 7.02) / 0.28) * (1 - smooth((t - 8.15) / 0.41)) * masterAlpha;
  if (envA <= 0.01) return;
  const pairs = [[0, 1], [0, 2], [1, 3], [2, 4]];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [ia, ib] of pairs) {
    const wa = WAVES[ia], wb = WAVES[ib];
    if (t < Math.max(wa.t0 + 0.18, wb.t0 + 0.18)) continue;
    let prevDiff = evalWaveY(wa, -40, t) - evalWaveY(wb, -40, t);
    for (let x = 20; x <= LW + 40; x += 60) {
      const diff = evalWaveY(wa, x, t) - evalWaveY(wb, x, t);
      if ((prevDiff <= 0 && diff >= 0) || (prevDiff >= 0 && diff <= 0)) {
        const frac = Math.abs(prevDiff) / (Math.abs(prevDiff) + Math.abs(diff) + 1e-4);
        const ix = (x - 60) + frac * 60;
        const iy = evalWaveY(wa, ix, t);
        const pulse = 0.55 + 0.45 * Math.sin(t * 14 + ia * 2.1 + ix * 0.03);
        const a = envA * pulse * 0.72;
        ctx.globalAlpha = 1;
        bloom(ctx, ix, iy, 16, '180,232,255', a * 0.65);
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#e8f6ff';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(ix - 7, iy); ctx.lineTo(ix + 7, iy);
        ctx.moveTo(ix, iy - 5); ctx.lineTo(ix, iy + 5);
        ctx.stroke();
      }
      prevDiff = diff;
    }
  }
  ctx.restore();
}

// Pure procedural vector subtitle with mini 3D flip + dispersion (100% deterministic, zero system-font dependency!)
function drawSubtitle(ctx, t, masterAlpha) {
  if (!showSubtitle || t < 7.74) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const sc of SUB_CHARS) {
    if (t < sc.t0) continue;
    const u = cl((t - sc.t0) / sc.dur);
    const sx = Math.max(0.08, Math.cos((1 - easeOutQuart(u)) * 1.44));
    const vel = (1 - u) * 3.6;
    const drawGlyph = () => {
      ctx.beginPath();
      for (const seg of sc.strokes) {
        for (let i = 0; i < seg.length; i++) {
          if (i === 0) ctx.moveTo(seg[i][0], seg[i][1]);
          else ctx.lineTo(seg[i][0], seg[i][1]);
        }
      }
      ctx.stroke();
    };
    ctx.save();
    ctx.translate(sc.cx, sc.cy);
    ctx.scale(sx, 1);
    if (u < 0.92 && vel > 0.2) {
      const d = Math.min(3.8, vel * 1.05);
      ctx.lineWidth = 2.0;
      ctx.globalAlpha = masterAlpha * 0.50 * (1 - u);
      ctx.strokeStyle = '#2d84ff'; ctx.save(); ctx.translate(-d, 0); drawGlyph(); ctx.restore();
      ctx.strokeStyle = '#ffe35c'; ctx.save(); ctx.translate(d, 0); drawGlyph(); ctx.restore();
    }
    ctx.globalAlpha = masterAlpha * 0.88 * smooth(u / 0.45);
    ctx.strokeStyle = titleGrad;
    ctx.lineWidth = 2.15;
    drawGlyph();
    ctx.restore();
  }
  ctx.restore();
}

// Seamless physical bridge: dying lantern ash & gossamer silk threads drawn directly into Wave 0's birth (6.54 - 7.52s)
function drawAshToWaveBridge(t, camLeft, camTop, camZ) {
  if (t < 6.52 || t > 7.52) return;
  const tf = getTitleTransform(t);
  const globalFade = 1 - smooth((t - 7.08) / 0.44);
  if (globalFade <= 0.005) return;
  out.save();
  out.globalCompositeOperation = 'lighter';
  out.lineCap = 'round';

  // Two delicate gossamer silk strands pulled directly out of the dying lantern into Wave 0's left crest
  const strandIn = smooth((t - 6.62) / 0.22);
  const strandOut = 1 - smooth((t - 6.94) / 0.30);
  const strandA = strandIn * strandOut;
  if (strandA > 0.008) {
    const lx = camLeft + 1300 * camZ, ly = camTop + 368 * camZ;
    const w0 = WAVES[0];
    const grow0 = ease((Math.max(t, w0.t0) - w0.t0) / w0.growDur);
    const tipLocalX = -320 + grow0 * 960;
    const tipLocalY = evalWaveY(w0, tipLocalX, Math.max(t, w0.t0));
    const tx0 = tf.cx + (tipLocalX - LW * 0.5) * tf.z;
    const ty0 = tf.cy + (tipLocalY - LH * 0.5) * tf.z;
    const strandP = smooth((t - 6.62) / 0.38);
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const bend = sIdx === 0 ? -56 : 32;
      const c1x = lx - 240 - sIdx * 65, c1y = ly + 42 + bend * 0.5;
      const c2x = tx0 + 180 + sIdx * 90, c2y = ty0 + bend;
      const steps = 42;
      out.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = (i / steps) * strandP;
        const m = 1 - u;
        const px = m*m*m*lx + 3*m*m*u*c1x + 3*m*u*u*c2x + u*u*u*tx0;
        const py = m*m*m*ly + 3*m*m*u*c1y + 3*m*u*u*c2y + u*u*u*ty0 + Math.sin(u * 9 + t * 5 + sIdx * 2.2) * (6 * Math.sin(u * Math.PI));
        if (i === 0) out.moveTo(px, py); else out.lineTo(px, py);
      }
      out.strokeStyle = sIdx === 0 ? 'rgba(220,242,255,0.42)' : 'rgba(175,218,255,0.26)';
      out.lineWidth = sIdx === 0 ? 1.45 : 0.95;
      out.globalAlpha = strandA;
      out.stroke();
    }
  }

  for (const s of SURVIVORS) {
    const [ax, ay, at0, alife, avx, avy, aph, asz, asp] = s.ash;
    if (t < at0) continue;
    const [wx, wy] = evalAshPos(ax, ay, at0, alife, avx, avy, aph, asp, Math.min(t, s.pullStart + 0.14));
    const sx = camLeft + wx * camZ;
    const sy = camTop + wy * camZ;

    const wave = WAVES[s.wIdx];
    const txLocal = s.lead ? (-280 + s.uNorm * (LW + 140)) : (-80 + s.uNorm * (LW + 160));
    const tyLocal = evalWaveY(wave, txLocal, Math.max(t, wave.t0));
    const tx = tf.cx + (txLocal - LW * 0.5) * tf.z;
    const ty = tf.cy + (tyLocal - LH * 0.5) * tf.z;

    const pull = smooth((t - s.pullStart) / s.pullDur);
    const pullPrev = smooth((t - 0.020 - s.pullStart) / s.pullDur);
    const env = Math.sin(pull * Math.PI);
    const envPrev = Math.sin(pullPrev * Math.PI);
    const px = sx + (tx - sx) * pull + env * s.latDrift;
    const py = sy + (ty - sy) * pull + env * s.arcAmp;
    const px0 = sx + (tx - sx) * pullPrev + envPrev * s.latDrift;
    const py0 = sy + (ty - sy) * pullPrev + envPrev * s.arcAmp;

    const appear = smooth((t - 6.52) / 0.16);
    const colMix = pull;
    const r = Math.round(255 - colMix * 42);
    const g = Math.round(244 - colMix * 4);
    const b = Math.round(220 + colMix * 35);
    const sz = s.size * (1 - pull * 0.30);
    out.globalAlpha = appear * globalFade * s.bright * (0.52 + 0.48 * (1 - pull * 0.32));
    out.strokeStyle = `rgb(${r},${g},${b})`;
    out.lineWidth = sz * 0.80;
    out.beginPath(); out.moveTo(px0, py0); out.lineTo(px, py); out.stroke();
    out.fillStyle = '#ffffff';
    out.fillRect(px - sz * 0.38, py - sz * 0.38, sz * 0.76, sz * 0.76);
  }
  out.restore();
}

const sheenBuf = layer(LW + 40, LH + 40);
function drawTitle(t) {
  if (t < 6.74) return;
  const masterAlpha = 1 - smooth((t - 10.22) / 0.58);
  if (masterAlpha <= 0.002) return;
  const tf = getTitleTransform(t);

  out.save();
  out.translate(tf.cx, tf.cy);
  out.scale(tf.z, tf.z);
  out.translate(-LW * 0.5, -LH * 0.5);

  // Layer 0: Ultra-restrained deep glacier ambient halo strictly in the dark void behind settled wordmark (8.65 - 10.22s)
  const auraIn = smooth((t - 8.65) / 0.55) * masterAlpha;
  if (auraIn > 0.005) {
    out.save();
    out.globalCompositeOperation = 'lighter';
    const breathe = 0.92 + 0.08 * Math.sin((t - 8.65) * 2.2);
    const ag = out.createRadialGradient(LW * 0.5, LH * 0.52, 20, LW * 0.5, LH * 0.52, 560);
    ag.addColorStop(0, 'rgba(92, 178, 255,' + (0.095 * auraIn * breathe) + ')');
    ag.addColorStop(0.55, 'rgba(54, 128, 224,' + (0.040 * auraIn * breathe) + ')');
    ag.addColorStop(1, 'rgba(20, 60, 140, 0)');
    out.fillStyle = ag;
    out.fillRect(-160, -140, LW + 320, LH + 280);
    out.restore();
  }

  // Layer 1: Back waveforms (morphing into echo_1 & echo_2)
  for (const w of WAVES) if (w.z < 0) drawWaveform(out, w, t, masterAlpha);

  // Layer 1.5: Live wave-intersection interference sparks
  drawWaveIntersections(out, t, masterAlpha);

  // Layer 2: Back-depth strokes
  for (const s of STROKES) if (s.z < 0) drawStroke3D(out, s, t, masterAlpha);

  // Layer 3: Front-depth strokes
  for (const s of STROKES) if (s.z >= 0) drawStroke3D(out, s, t, masterAlpha);

  // Layer 4: Front waveforms (Wave 1 morphing cleanly into echo_3!)
  for (const w of WAVES) if (w.z > 0) drawWaveform(out, w, t, masterAlpha);

  // Layer 5: Deterministic procedural vector subtitle
  drawSubtitle(out, t, masterAlpha);

  // Layer 6: Liquid-moonlight specular sheen masked strictly inside settled strokes + 3 delicate micro-glints (8.90 - 9.48s)
  const shP = (t - 8.90) / 0.58;
  if (shP > 0 && shP < 1) {
    const shA = Math.sin(shP * Math.PI) * masterAlpha;
    sheenBuf.clearRect(0, 0, LW + 40, LH + 40);
    sheenBuf.drawImage(lockupBuf.canvas, 0, 0);
    sheenBuf.globalCompositeOperation = 'source-in';
    const sx = -260 + shP * (LW + 560);
    const sg = sheenBuf.createLinearGradient(sx - 155, 0, sx + 155, 132);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.36, 'rgba(210,242,255,' + (0.34 * shA) + ')');
    sg.addColorStop(0.50, 'rgba(255,255,255,' + (0.88 * shA) + ')');
    sg.addColorStop(0.64, 'rgba(210,242,255,' + (0.34 * shA) + ')');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sheenBuf.fillStyle = sg;
    sheenBuf.fillRect(0, 0, LW + 40, LH + 40);
    sheenBuf.globalCompositeOperation = 'source-over';
    out.save();
    out.globalCompositeOperation = 'lighter';
    out.drawImage(sheenBuf.canvas, -20, -20);
    // 3 tiny poised ice-white 4-point glints kissing the ligature vertices once (staggered along sheen wave!)
    for (const [gx, gy, sr, gPhase] of [[42, 260, 12.5, 0.24], [775, 117, 14.5, 0.56], [864, 322, 11.5, 0.68]]) {
      const localG = Math.exp(-(((shP - gPhase) / 0.24) ** 2)) * masterAlpha;
      if (localG < 0.03) continue;
      out.globalAlpha = localG * 0.88;
      bloom(out, gx, gy, sr * 2.4, '210,240,255', 0.72);
      out.fillStyle = '#ffffff';
      out.beginPath();
      out.moveTo(gx, gy - sr); out.quadraticCurveTo(gx + 1.0, gy, gx + sr * 0.72, gy);
      out.quadraticCurveTo(gx + 1.0, gy, gx, gy + sr); out.quadraticCurveTo(gx - 1.0, gy, gx - sr * 0.72, gy);
      out.quadraticCurveTo(gx - 1.0, gy, gx, gy - sr); out.fill();
    }
    out.restore();
  }

  out.restore();
}

// =====================================================================
// PART 4: MASTER TIMELINE RENDERER (10.8s, 100% BIT-EXACT DETERMINISTIC)
// =====================================================================
const duration = 10.8;

function render(t) {
  const c = stage;
  const skyIn = smooth((t - 2.15) / 1.15);
  const matter = smooth((t - 2.00) / 1.05);
  const field = smooth((t - 2.52) / 0.98);
  const fade = smooth((t - 5.10) / 1.88);
  const wind = smooth((t - 3.55) / 2.65);

  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);

  if (skyIn && t < 7.05) {
    c.globalAlpha = skyIn * (1 - fade * 0.99);
    // Subtle 2.5D parallax on distant skyline
    c.drawImage(skyline.canvas, (1 - smooth(t / 5)) * 18, 0);
    // Delicate twinkling stars in upper midnight sky
    const starA = skyIn * (1 - fade) * 0.75;
    if (starA > 0.02) {
      for (let i = 0; i < skyStars.length; i++) {
        const [sx, sy, sp, sr, scol] = skyStars[i];
        c.globalAlpha = starA * (0.28 + 0.72 * (0.5 + 0.5 * Math.sin(sp + t * 2.4)));
        c.fillStyle = scol;
        c.fillRect(sx, sy, sr, sr);
      }
      c.globalAlpha = 1;
    }
  }
  if (matter && t < 7.02) {
    if (t > 4.05 || broken) disintegrate(t);
    // Radial reality wavefront materialization (2.00 - 3.45s): lantern solidifies first while outer piers are still wireframe!
    if (t < 3.45) {
      const waveR = ease((t - 1.98) / 1.38) * 1420;
      matBuf.clearRect(0, 0, 1920, 720);
      matBuf.globalCompositeOperation = 'source-over';
      matBuf.drawImage(remains.canvas, 0, 0);
      matBuf.globalCompositeOperation = 'destination-in';
      const mg = matBuf.createRadialGradient(1300, 111, Math.max(1, waveR * 0.45), 1300, 111, Math.max(12, waveR));
      mg.addColorStop(0, 'rgba(0,0,0,1)');
      mg.addColorStop(0.72, 'rgba(0,0,0,0.92)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      matBuf.fillStyle = mg;
      matBuf.fillRect(0, 0, 1920, 720);
      matBuf.globalCompositeOperation = 'source-over';
      c.globalAlpha = cl(matter * 1.15);
      c.drawImage(matBuf.canvas, 0, 255);
    } else {
      c.globalAlpha = 1 - smooth((t - 6.60) / 0.34);
      c.drawImage(remains.canvas, 0, 255);
    }
    if (t >= 4.05) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.95;
      c.drawImage(flare.canvas, 0, 255);
      // Soft secondary heat bloom right along incandescent peeling frontier
      c.globalAlpha = 0.42;
      c.drawImage(flare.canvas, -3, 252, 1926, 726);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
  }
  if (t < 3.52) {
    trace(t);
    c.globalAlpha = 1;
    c.drawImage(lines.canvas, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.52; c.drawImage(glow.canvas, 0, 0, W, H);
    c.globalAlpha = 0.36; c.drawImage(glow.canvas, -5, -2.5, W + 10, H + 5);
    c.globalCompositeOperation = 'source-over';
  }
  if (skyIn && t < 7.05) {
    // Rising crimson tide mist billowing up around the cliff base (matching ref_build_sheet frames 6-9)
    const mistSurge = smooth((t - 2.30) / 1.35) * (1 - fade);
    c.globalAlpha = mistSurge * 0.62;
    c.drawImage(fog.canvas, -130 + t * 18, 665 - mistSurge * 72, 2820, 430);
    c.globalAlpha = field * (1 - fade);
    // Gentle 2.5D parallax on flower sea + deeper foreground bokeh sway
    c.drawImage(meadow.canvas, -14 - wind * 14, 0, W + 28, H);
    c.globalAlpha *= 0.70;
    c.drawImage(blurred.canvas, -68 + t * 14, Math.sin(t * 1.4) * 3, W + 136, H);

    // Building lamps + organic soft volumetric lantern aura (no hard-edge triangle!)
    c.globalCompositeOperation = 'lighter';
    for (const [x, y, ice] of lamps) {
      const death = times[(y - 255) * 1920 + x] || 5.0;
      c.globalAlpha = matter * cl((death - t) * 4.2) * (0.62 + 0.22 * Math.sin(t * 3 + x));
      bloom(c, x, y, 42, ice ? '56,210,255' : '68,52,255');
      bloom(c, x, y, 9, '175,185,255');
    }
    const lanAlive = matter * (1 - smooth((t - 6.20) / 0.50));
    if (lanAlive > 0.005) {
      const pulse = 0.90 + 0.10 * Math.sin(t * 4.0);
      c.globalAlpha = lanAlive;
      bloom(c, 1300, 368, 195 * pulse, '224,238,255', 0.76);
      bloom(c, 1300, 368, 76 * pulse, '255,255,255', 0.48);
      // Subtle horizontal anamorphic lighthouse lens streak (signature cinematic gleam!)
      const flareW = (280 + 95 * pulse) * lanAlive;
      const af = c.createLinearGradient(1300 - flareW, 368, 1300 + flareW, 368);
      af.addColorStop(0, 'rgba(160,218,255,0)');
      af.addColorStop(0.32, 'rgba(190,230,255,' + (0.16 * lanAlive) + ')');
      af.addColorStop(0.50, 'rgba(255,255,255,' + (0.46 * lanAlive) + ')');
      af.addColorStop(0.68, 'rgba(190,230,255,' + (0.16 * lanAlive) + ')');
      af.addColorStop(1, 'rgba(160,218,255,0)');
      c.fillStyle = af;
      c.fillRect(1300 - flareW, 365, flareW * 2, 6);
      // Soft feathered volumetric sweeping dual-lobe beacon across night haze (zero hard triangle edges!)
      const sweepFade = smooth((t - 2.35) / 0.70) * (1 - smooth((t - 4.75) / 0.85));
      if (sweepFade > 0.01) {
        const sweepAng = -0.34 + Math.sin((t - 2.35) * 0.85) * 0.24;
        for (const dirSign of [1, -1]) {
          c.save();
          c.translate(1300, 368);
          c.rotate(sweepAng + (dirSign < 0 ? Math.PI : 0));
          c.scale(1, 0.22);
          const br = dirSign > 0 ? 740 : 520;
          const bg = c.createRadialGradient(0, 0, 12, br * 0.42, 0, br);
          bg.addColorStop(0, 'rgba(230,244,255,' + (0.20 * sweepFade * pulse) + ')');
          bg.addColorStop(0.35, 'rgba(176,220,255,' + (0.09 * sweepFade * pulse) + ')');
          bg.addColorStop(1, 'rgba(120,180,255,0)');
          c.fillStyle = bg;
          c.beginPath(); c.arc(br * 0.42, 0, br, 0, tau); c.fill();
          c.restore();
        }
      }
      // Soft atmospheric mist scatter lobes hugging the lantern dome
      bloom(c, 1455, 318, 225, '210,232,255', 0.14 * pulse);
      bloom(c, 1145, 342, 185, '180,210,255', 0.10 * pulse);
    }
    // Foreground out-of-focus bokeh crimson petals drifting lazily across lower camera plane (2.6 - 5.3s)
    const bokehA = field * (1 - smooth((t - 4.85) / 0.85));
    if (bokehA > 0.01) {
      for (let i = 0; i < fgBokeh.length; i++) {
        const [bx0, by0, bp, br, bsp, brgb] = fgBokeh[i];
        const bx = (bx0 + t * bsp * 0.8 + Math.sin(bp + t * 1.4) * 28) % (W + 80) - 40;
        const by = by0 - (t - 2.5) * bsp * 0.55 + Math.cos(bp + t * 1.1) * 14;
        bloom(c, bx, by, br, brgb, bokehA * (0.24 + 0.16 * Math.sin(bp + t * 2.5)));
      }
    }
    c.globalCompositeOperation = 'source-over';

    c.globalAlpha = smooth((t - 3.30) / 1.50) * (1 - fade) * 0.94;
    c.drawImage(clouds.canvas, -280 + wind * 255, 675 - wind * 490, 2940, 720);
    for (const [x, y, p, r] of embers) {
      c.globalAlpha = field * (1 - fade) * (0.5 + 0.46 * Math.sin(p + 3 * t));
      const a = x + Math.sin(t + p) * 17 + t * 9, h = (y + H - 36 * t) % H;
      c.fillStyle = h > 600 ? '#ff5867' : '#e1ecff';
      c.fillRect(a, h, r, r);
      if (r > 2.3) bloom(c, a, h, r * 4, '192,174,194', 0.52);
    }
  }

  c.globalAlpha = 1;
  if (t > 3.92 && t < 7.20) drift(c, t);

  const z = 1.53 - 0.44 * smooth(t / 4.7) - 0.072 * wind;
  // Restrained damped micro-tremor right at the 6.40s photo-negative flash climax for graphic punch
  const negPulse = negative ? Math.exp(-(((t - 6.40) / 0.042) ** 2)) : 0;
  const shakeX = negPulse > 0.02 ? Math.sin(t * 210) * 3.8 * negPulse : 0;
  const shakeY = negPulse > 0.02 ? Math.cos(t * 175) * 2.6 * negPulse : 0;
  const left = (W - W * z) * 0.51 + shakeX;
  const top = (H - H * z) * (0.58 - 0.29 * (1 - smooth(t / 3))) + shakeY;

  out.globalAlpha = 1;
  out.globalCompositeOperation = 'source-over';
  out.lineCap = 'butt';
  out.lineJoin = 'miter';
  out.lineWidth = 1;
  out.setLineDash([]);
  out.fillStyle = '#000';
  out.fillRect(0, 0, W, H);

  const mono = smooth((t - 5.74) / 0.58);
  if (t < 7.25) {
    const sceneFadeOut = 1 - smooth((t - 6.60) / 0.54);
    if (sceneFadeOut > 0.002) {
      out.save();
      out.globalAlpha = sceneFadeOut;
      out.translate(left, top);
      out.scale(z, z);
      out.drawImage(c.canvas, 0, 0);
      out.restore();

      // Crush background shadow black level cleanly during monochrome climax so white ash & lantern burn against stark dark abyss!
      if (mono > 0.02) {
        const vig = out.createRadialGradient(W * 0.51, H * 0.43, 180, W * 0.51, H * 0.46, 1520);
        vig.addColorStop(0, 'rgba(0,0,0,' + (mono * 0.22) + ')');
        vig.addColorStop(0.55, 'rgba(0,0,0,' + (mono * 0.56) + ')');
        vig.addColorStop(1, 'rgba(0,0,0,' + (mono * 0.86) + ')');
        out.fillStyle = vig;
        out.fillRect(0, 0, W, H);
      }

      // Swirling aerodynamic wind-sheared ash currents (curved 3-point ribbons following curl wind field!)
      const stormA = smooth((t - 5.62) / 0.46) * (1 - smooth((t - 6.50) / 0.36));
      if (stormA > 0.01) {
        out.save();
        out.strokeStyle = '#f2f7ff';
        out.lineCap = 'round';
        const dtS = t - 5.62;
        for (let i = 0; i < stormStreaks.length; i++) {
          const [sx0, sy0, sp, len, lw, ph, br] = stormStreaks[i];
          const px = ((sx0 + dtS * 510 * sp) % (W + 360) + (W + 360)) % (W + 360) - 180;
          const py = ((sy0 - dtS * 215 * sp + Math.sin(ph + dtS * 3.8 + px * 0.002) * 28) % (H + 240) + (H + 240)) % (H + 240) - 120;
          const ang = -0.36 + 0.30 * Math.sin(py * 0.0052 + px * 0.0017 + t * 1.9);
          const L = len * (0.65 + 0.55 * mono);
          const mx = px - Math.cos(ang) * L * 0.5, my = py - Math.sin(ang) * L * 0.5 - Math.sin(ph) * 5;
          const ex = px - Math.cos(ang - 0.14) * L, ey = py - Math.sin(ang - 0.14) * L;
          out.globalAlpha = stormA * br * (0.30 + 0.70 * mono);
          out.lineWidth = lw;
          out.beginPath(); out.moveTo(px, py); out.quadraticCurveTo(mx, my, ex, ey); out.stroke();
        }
        // Close-up foreground high-parallax ash ribbons whipping past camera lens for 3D storm immersion
        for (let i = 0; i < fgStormStreaks.length; i++) {
          const [sx0, sy0, sp, len, lw, ph, br] = fgStormStreaks[i];
          const px = ((sx0 + dtS * 860 * sp) % (W + 520) + (W + 520)) % (W + 520) - 260;
          const py = ((sy0 - dtS * 340 * sp + Math.sin(ph + dtS * 4.5) * 34) % (H + 280) + (H + 280)) % (H + 280) - 140;
          const ang = -0.35 + 0.16 * Math.sin(ph + t * 2.4);
          const ex = px - Math.cos(ang) * len, ey = py - Math.sin(ang) * len;
          out.globalAlpha = stormA * br * (0.45 + 0.55 * mono);
          out.lineWidth = lw;
          out.beginPath(); out.moveTo(px, py); out.lineTo(ex, ey); out.stroke();
        }
        out.restore();
      }

      if (mono > 0.005) {
        out.save();
        out.globalCompositeOperation = 'saturation';
        out.fillStyle = 'rgba(0,0,0,' + mono + ')';
        out.fillRect(0, 0, W, H);
        out.restore();
      }
    }
  }

  // Crisp high-impact photo-negative flash (strikes at peak swirling ash storm + lone burning lantern)
  if (t > 5.70 && t < 7.20) {
    const impulse = negative ? 0.84 * Math.exp(-(((t - 6.40) / 0.038) ** 2)) : 0;
    if (impulse > 0.005) {
      out.save();
      out.globalCompositeOperation = 'difference';
      out.fillStyle = 'rgba(255,255,255,' + impulse + ')';
      out.fillRect(0, 0, W, H);
      out.restore();
    }
    const gA = (0.11 * mono + 0.20 * impulse) * (1 - smooth((t - 6.52) / 0.52));
    if (gA > 0.003) {
      out.save();
      out.globalCompositeOperation = 'screen';
      out.globalAlpha = gA;
      out.drawImage(grain.canvas, -(t * 2600 % 271), -(t * 990 % 168), W + 280, H + 180);
      out.restore();
    }
  }

  // Seamless physical ash-to-wave silk bridge
  drawAshToWaveBridge(t, left, top, z);

  // Waveform-triggered 3D stroke sequence + morphing echo curves + final sheen
  drawTitle(t);
}

  function dispose() {
    for (const cv of allocatedLayers) {
      cv.width = 1;
      cv.height = 1;
    }
    allocatedLayers.length = 0;
  }

  return { duration, render, dispose };
}
