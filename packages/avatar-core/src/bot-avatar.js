/*
 * <bot-avatar> — a flat bot avatar that looks at the cursor, faking 3D.
 *
 * How it works
 *   Like a person: the eyes go first, the head follows a little.
 *   - Head: the illustration is lifted onto a depth-relief mesh (an ellipsoid for the
 *     skull + soft bumps such as a hair bun) and rotated in 3D with WebGL. A single
 *     drawing only survives a small fake rotation, so the head turn is kept to ~±15°
 *     around the pose the drawing already has.
 *   - Volume: front hair floats in front of the face and back hair sinks behind it
 *     (parallax, faded out at the outline so the silhouette never doubles), the back hair
 *     is also drawn on a back-of-skull shell so the side turning away stays round, the
 *     side locks hang straight down from the temples (and swing a little), the turn
 *     darkens the side that rotates away (shading delta vs. the rest pose only), and a
 *     mild perspective makes the near side fuller. At rest it all matches the drawing.
 *   - Eyes: the shader erases the eyes and redraws them shifted inside the face, so the
 *     gaze can point well past what the head turn covers. Two ways to supply them:
 *     "sprite" (Rin and the packs: the eyes alone as their own layer, already painted out
 *     of the face — rig.eyes.mode = 'sprite'; with
 *     rig.eyes.at = [left u, right u, v] the sprite is also resized by rig.eyes.scale;
 *     rig.eyes.light brightens (> 1) or darkens (< 1) the sprite's color;
 *     rig.eyes.tint = [r, g, b] (0-255) paints the (flat-colored) eyes in that color instead;
 *     for eyes of two colors both also take a pair [left eye, right eye] (as on the picture),
 *     a null tint leaving that eye its own color),
 *     or "mask" (an eye-coverage mask over src; only rigs['rin-side'] still uses it).
 *
 * Usage
 *   <bot-avatar rig="rin" back="back.png" src="face.png" hair="front_hair.png" eyes="eyes.png">
 *   </bot-avatar>
 *
 *   Or with an avatar pack (one JSON file with rig + layers, made by the playground maker /
 *   avatar-maker.js from any character):
 *   <bot-avatar pack="my-avatar.json"></bot-avatar>          (fetched; needs http)
 *   BotAvatar.define('mine', pack); <bot-avatar rig="mine">   (already in memory)
 *
 *   rig      key of BotAvatar.rigs (geometry + limits for that drawing) or of a defined pack
 *   pack     URL of an avatar pack JSON; its rig and layers are used (attributes still win)
 *   src      head layer (or the whole drawing); square power-of-two works best. Must be
 *            same-origin or CORS-enabled (WebGL can't read tainted images); data: URLs work.
 *   hair     optional front-hair layer drawn slightly in front of the head (parallax)
 *   back     optional back-hair layer drawn behind src (then src is just the face)
 *   back-extra  optional rear floating layer (halo, hairpin) drawn behind back/backShell
 *   front-extra optional front translucent/crown layer (veil, horns) drawn in front of hair
 *   eyes     optional eye layer. mask mode: R = eye coverage, G = where eyes may show (the
 *            face), B = area to paint out (eyes grown a little; falls back to R).
 *            sprite mode: the eyes themselves (RGBA).
 *   eye-style   optional 'wuwa' | 'solid' (overrides rig.eyes.style live without reload)
 *   fallback optional flat image shown when WebGL is unavailable (defaults to the pack's
 *            flat drawing, else src)
 *   track    "hover" (default) – follow the pointer only while it is inside the closest
 *                                [data-bot-zone] ancestor (e.g. a chat row), else idle;
 *            "page"            – follow the pointer anywhere in the window.
 *   pose     "yaw pitch" gaze in degrees – freeze the look direction (static/debug).
 *   idle     "yaw pitch" in degrees – where it looks while not following the pointer
 *            (overrides rig.idle; Rin and the maker's packs use "12 -9", a little up-right).
 *            yaw > 0 looks to the viewer's right, pitch < 0 looks up.
 *   expression  held expression: "neutral" (default), "happy" (^ ^ eyes), "angry" (slanted
 *            lids). Switching goes through a blink. More in BotAvatar.expressions.
 *   blink    "off" – no idle blinking (it also doesn't blink with `pose` or reduced motion).
 *   legibility-halo  "auto" (default) for transparent backgrounds, "on" or "off".
 *                    el.legibilityHalo also accepts true/false. WebGL 1 keeps the original pass.
 *
 *   el.play('blink' | 'nod' | 'shake' | 'happy' | 'angry') plays an action on top of the
 *   pointer following and returns a promise for its end. Actions are keyframed curves
 *   (BotAvatar.clips; add your own). The eye shapes (closed line, ^ arcs, angry slant) are
 *   drawn by the shader from the eye layer, so every pack gets them without new images.
 *
 *   Every attribute is also a property (el.pack = 'x.json', el.pose = [10, -5], el.idle = [0, 0]).
 *   BotAvatar.undefine(id) frees a pack registered with define(). Vue / React wrappers:
 *   the @bot-avatar/vue and @bot-avatar/react packages. Full docs: docs/en (docs/zh in Chinese).
 *   Importing this file on a server (SSR) is a no-op.
 *
 * All avatars share one offscreen WebGL context and blit into their own 2D canvas,
 * so a long list doesn't run into the browser's WebGL context limit. Frames are only
 * rendered while something is moving.
 */
(() => {
  'use strict';
  // No DOM (server-side rendering in Node): nothing to register. Loaded twice (a <script>
  // tag and a bundler import): keep the first one.
  if (typeof window === 'undefined' || typeof HTMLElement === 'undefined') return;
  if (window.customElements?.get('bot-avatar')) return;

  const DEG = Math.PI / 180;
  const GRID = 112; // mesh resolution (GRID x GRID quads)

  // ---------------------------------------------------------------------------
  // Rigs: everything that is specific to one drawing. Coordinates are texture UV
  // (0..1, y down); depth is in the same units (1 = texture width). Angles in degrees,
  // +yaw = looking to the viewer's right, +pitch = looking down.
  // ---------------------------------------------------------------------------
  const rigs = {
    // Front view (generated from the original art), split into a head layer and a
    // front-hair layer so the bangs slide over the forehead when the head turns.
    rin: {
      head: { x: 0.5, y: 0.585, rx: 0.367, ry: 0.325, depth: 0.32, profile: 0.8 },
      bumps: [
        { x: 0.49, y: 0.19, r: 0.2, depth: 0.08, mode: 'max' }, // hair bun (on top, set back)
        // The face sits on the front of the head like a mask: the chin is forward, not on
        // the skull's rim, so the whole jawline turns with the face instead of staying put.
        // Wide + gentle (power 1) so the slope falls off in the hair / below the chin.
        { x: 0.5, y: 0.66, rx: 0.4, ry: 0.38, depth: 0.33, power: 1, mode: 'max' },
        { x: 0.5, y: 0.75, r: 0.3, depth: 0.03, mode: 'add' }, // mochi cheeks
      ],
      outlineFill: 0, // small turns don't need the outline stretched back out (it widens the face)
      // Layer depths: front hair floats in front of the head, back hair (+ bun) sits behind
      // it, so turning slides them past each other (the main thing that kills the cut-out look).
      hairDepth: 0.06,
      backDepth: -0.07,
      // The drawing only shows the front of the head; without a back, turning just squeezes
      // the far side of the outline flat. The back-hair layer also gets drawn on the back
      // half of the skull (an ellipsoid shell this deep), so the far side stays round.
      // It fades out toward the chin (taper, UV y range) — looking up must not show hair
      // under the chin.
      // In each direction the shell repeats the color right at the drawing's outline (measured
      // from the back layer), so it continues the hair it folds out of. `uv` is the fallback
      // when the layer can't be read back: a copy scaled this much toward the head's center.
      backShell: { depth: 0.34, taper: [0.62, 0.88], uv: 0.92 },
      // Side locks (front-hair layer, outside `x`): below `root` (UV y) they hang straight
      // down from the temple instead of following the cheek, fully from `full` on; they
      // trail behind when the head turns and swing back (`swing` = how much, per radian of lag).
      // `straighten` [from, to, dx]: the generated front view has the locks curl in around
      // the jaw below `from` (~0.095 UV by the tips at `to`); push that part back out by up
      // to dx (∝ t²) so they fall straight like in the original art. Much more and the tips
      // flare outward.
      // `rootBlur`: how much the depth a lock hangs at is smoothed across its columns (UV).
      // `width` [scale, from, to]: below the bangs (from → to, UV y) the locks are narrowed
      // toward `center` (UV distance of each lock's center line from the middle);
      // `length`: the hanging part is stretched down by this factor.
      locks: {
        root: 0.54, full: 0.68, x: [0.36, 0.64], center: 0.29, rootBlur: 0.06, swing: 0.35, maxSwing: 0.14,
        straighten: [0.72, 0.9, 0.055], width: [0.72, 0.64, 0.74], length: 1.12,
      },
      shade: 0.45, // turn shading strength (0 = flat); rest pose is unaffected
      camera: 3.2, // perspective distance; smaller = stronger perspective
      rest: { yaw: 0, pitch: 0 }, // the drawing faces the viewer
      idle: { yaw: 12, pitch: -9 }, // where she looks when not following (up-right, like the recording)
      // How far the head may turn. Past ~20° from the drawn pose the face visibly warps;
      // looking down is tighter because the bangs then cover the eyes.
      headYaw: [-18, 18],
      headPitch: [-12, 8],
      // Where the gaze can point. Whatever the head can't cover, the eyes make up.
      gazeYaw: [-40, 40],
      gazePitch: [-28, 28],
      eyes: {
        // Their own layer (painted out of the face), like the maker's packs: moved, resized,
        // reshaped and recolored in the shader. `at`: left eye u, right eye u, eye v.
        mode: 'sprite',
        at: [0.3702, 0.6336, 0.6521],
        perDeg: 0.0006, // eye shift (UV) per degree the head didn't turn
        // Shift limits (UV). Twice this was too much: looking far left / right, the eye on the
        // side turning away ran under the side hair.
        x: [-0.0175, 0.0175],
        y: [-0.0125, 0.011],
      },
      reach: 1.4,
      overflow: 0.1,
    },

    // The original ¾ drawing (looks right). Kept for reference; it can't turn far.
    'rin-side': {
      // Ellipsoid that stands in for the skull. profile 0.5 = true ellipsoid, 1 = flatter
      // rim (less smearing of hair drawn at the outline when that side turns toward you).
      head: { x: 0.523, y: 0.577, rx: 0.42, ry: 0.374, depth: 0.38, profile: 1 },
      bumps: [
        { x: 0.245, y: 0.25, r: 0.22, depth: 0.13, mode: 'max' }, // hair bun (separate lump)
        { x: 0.7, y: 0.71, r: 0.24, depth: 0.035, mode: 'add' }, // cheek volume on the face
      ],
      rest: { yaw: 25, pitch: 6 }, // where the drawing already looks
      // How far the head may turn. Past ~15° from the drawn pose the face visibly warps.
      headYaw: [10, 37],
      headPitch: [-3, 14],
      // Where the gaze can point. Whatever the head can't cover, the eyes make up.
      gazeYaw: [-40, 40],
      gazePitch: [-28, 28],
      eyes: {
        iris: [140, 85, 121], // flat eye color in the drawing
        skin: [253, 243, 232], // face color around the eyes
        perDeg: 0.0011, // eye shift (UV) per degree the head didn't turn
        x: [-0.03, 0.014], // shift limits (UV): room before hair / the face edge
        y: [-0.012, 0.022],
      },
      reach: 1.4, // pointer distance (in avatar widths) at which the gaze is ~60% of max
      overflow: 0.14, // canvas bleed around the box so turning never clips
    },
  };

  // Avatar packs registered with BotAvatar.define(): id → layer URLs { backExtra, back, face, hair, eyes, frontExtra, flat }.
  const packs = {};
  const packFetches = new Map();

  // Springs (per-second units). The eyes are quick, the head lags behind them.
  const HEAD_SPRING = { stiffness: 121, damping: 1 };
  const PITCH_SPRING = { stiffness: 105, damping: 1 };
  const REST_SPRING = { stiffness: 72, damping: 1 };
  const EYE_SPRING = { stiffness: 729, damping: 1 };
  const LOCK_SPRING = { stiffness: 74, damping: 0.76 };
  const NAPE_SPRING = { stiffness: 390, damping: 0.94 }; // a short delay along the hanging length
  const BACK_EXTRA_SPRING = { stiffness: 90, damping: 0.84 }; // rear ornaments / floating ponytail lag
  const AHOGE_SPRING = { stiffness: 148, damping: 0.68 };
  const AHOGE_BOB_SPRING = { stiffness: 182, damping: 0.73 };
  const JELLY_SPRING = { stiffness: 360, damping: 0.46 };
  const DRAG_SPRING = { stiffness: 210, damping: 0.72 };
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
  const root = document.documentElement;
  const reduced = () => reduceMotion?.matches || root.dataset.motion === 'off' || root.dataset.motion === 'reduced';
  // A floating pet may start with showInactive(). Pause on an actual loss of focus.
  let blurred = false, pageHidden = false;
  const hidden = () => blurred || pageHidden || document.hidden ||
    root.hasAttribute('data-window-hidden') || root.hasAttribute('data-game-paused');

  // One observer also covers embedded avatars whose host never calls setBreathing().
  const mounted = new Set();
  function syncActivity(event) {
    if (event?.type === 'blur') blurred = true;
    if (event?.type === 'focus') blurred = false;
    if (event?.type === 'pagehide') pageHidden = true;
    if (event?.type === 'pageshow') pageHidden = blurred = false;
    if (hidden() || reduced()) pagePointer = null;
    for (const av of mounted) av.syncActivity();
    if (event?.type === 'pagehide' && !event.persisted) {
      for (const av of mounted) av.disconnectedCallback();
    }
  }
  const activityObserver = new MutationObserver(syncActivity);
  function watchActivity(on) {
    const listen = on ? 'addEventListener' : 'removeEventListener';
    for (const name of ['blur', 'focus', 'pagehide', 'pageshow']) window[listen](name, syncActivity);
    document[listen]('visibilitychange', syncActivity);
    reduceMotion?.[listen]?.('change', syncActivity);
    if (on) activityObserver.observe(root, {
      attributes: true, attributeFilter: ['data-motion', 'data-window-hidden', 'data-game-paused'],
    });
    else {
      activityObserver.disconnect();
      blurred = pageHidden = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Geometry
  // ---------------------------------------------------------------------------
  function smax(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + (h * h * k) / 4;
  }

  function headReliefAt(h, u, v) {
    const nx = (u - h.x) / h.rx;
    const ny = (v - h.y) / h.ry;
    return h.depth * Math.pow(Math.max(0, 1 - nx * nx - ny * ny), h.profile ?? 0.5);
  }

  function reliefAt(rig, u, v) {
    let z = headReliefAt(rig.head, u, v);
    const smaxK = rig.smoothShade ? 0.14 : 0.05;
    for (const b of rig.bumps || []) {
      const dx = (u - b.x) / (b.rx ?? b.r);
      const dy = (v - b.y) / (b.ry ?? b.r);
      const d2 = dx * dx + dy * dy;
      if (b.mode === 'add') {
        const q = Math.max(0, 1 - d2);
        z += b.depth * q * q; // soft swelling on the surface
      } else {
        // separate lump, smoothly unioned: power 0.5 = round cap, 1 = gentle dome
        z = smax(z, b.depth * Math.pow(Math.max(0, 1 - d2), b.power ?? 0.5), smaxK);
      }
    }
    if (rig.portrait) {
      // A round, shallow facial plane keeps the cheek and temple from folding
      // over each other on a diagonal. Retain relief on the outer hair.
      const h = rig.head;
      const x = (u - h.x) / h.rx;
      const y = (v - h.y) / h.ry - 0.24;
      const d = x * x + y * y;
      const cap = h.depth * (0.72 - 0.32 * d);
      z += (cap - z) * 0.78 * (1 - smoothstep(0.56, 1.65, d));
    }
    return z;
  }

  const smoothstep = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  // Back of the skull: an ellipsoid half-shell behind the drawing plane, on a mesh of rings
  // that follow the head ellipse (a square grid would make its outline ragged — it *is*
  // the outline on the side turning away). Shallower toward the chin (taper), so looking
  // up doesn't grow hair under the chin.
  function buildBackMesh(rig) {
    const h = rig.head;
    const { depth, taper: [t0, t1], minDepth = 0.05, chinInset = 0 } = rig.backShell;
    // Some painted packs already have a complete, independently shaded rear
    // scalp. Its support mesh must stay inside that contour on a diagonal turn.
    const radius = rig.backShell.radius ?? 1;
    const RINGS = [0, 0.25, 0.45, 0.6, 0.72, 0.82, 0.89, 0.94, 0.97, 0.985, 0.995, 1];
    const SEG = 192;
    const nv = 1 + (RINGS.length - 1) * SEG;
    const pos = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    const nrm = new Float32Array(nv * 3);
    const put = (k, r, a) => {
      const nx = r * Math.cos(a);
      const ny = r * Math.sin(a); // v-down
      const vRaw = h.y + ny * h.ry;
      const chinK = smoothstep(t0, t1, vRaw);
      const inset = chinInset > 0 && ny > 0 ? 1 - chinInset * chinK * ny : 1;
      const u = h.x + nx * inset * h.rx * radius;
      const v = h.y + ny * inset * h.ry * radius;
      const d = depth * Math.max(minDepth, 1 - chinK) * radius;
      const z = -d * Math.sqrt(Math.max(0, 1 - r * r));
      pos.set([u - 0.5, 0.5 - v, z], k * 3);
      uv.set([u, v], k * 2);
      // outward normal of the ellipsoid (u/rx)² + (v/ry)² + (z/d)² = 1, model y-up
      const dSafe = Math.max(d, 1e-3);
      const n = [nx / h.rx, -ny / h.ry, z / (dSafe * dSafe)];
      const len = Math.hypot(...n) || 1;
      nrm.set(n.map((c) => c / len), k * 3);
    };
    put(0, 0, 0);
    for (let i = 1; i < RINGS.length; i++)
      for (let j = 0; j < SEG; j++) put(1 + (i - 1) * SEG + j, RINGS[i], (j / SEG) * 2 * Math.PI);
    const idx = [];
    for (let j = 0; j < SEG; j++) idx.push(0, 1 + j, 1 + ((j + 1) % SEG));
    for (let i = 1; i < RINGS.length - 1; i++) {
      const a0 = 1 + (i - 1) * SEG;
      const b0 = a0 + SEG;
      for (let j = 0; j < SEG; j++) {
        const j1 = (j + 1) % SEG;
        idx.push(a0 + j, b0 + j, a0 + j1, a0 + j1, b0 + j, b0 + j1);
      }
    }
    return { pos, uv, nrm, hang: new Float32Array(nv), root: new Float32Array(nv * 3), idx: new Uint16Array(idx) };
  }

  // Same falloff as the layer offset in the vertex shader (full inside, 0 at the rim).
  function insideAt(rig, u, v) {
    const h = rig.head;
    const nx = (u - h.x) / h.rx;
    const ny = (v - h.y) / h.ry;
    return smoothstep(0, 0.4, 1 - nx * nx - ny * ny);
  }

  // Front hair depth at height v. With rig.hairRamp [v0, v1] the layer lies in the back
  // hair's plane down to v0 and floats out to hairDepth by v1: where bangs and back hair are
  // one mass of hair (the crown, the hairband) they move together, and only the loose
  // tips slide over the face.
  // rig.hairSide [x0, x1] (UV distance from the middle) does the same sideways: toward the
  // head's side the front hair settles into the back hair's plane, so the two layers' hair
  // texture doesn't visibly slide apart where they meet.
  function hairDzAt(rig, v, u = 0.5) {
    const b = rig.backDepth ?? -0.08;
    let d = rig.hairDepth ?? 0.05;
    const r = rig.hairRamp;
    if (r) d = b + (d - b) * smoothstep(r[0], r[1], v);
    const sd = rig.hairSide;
    if (sd) d = b + (d - b) * (1 - smoothstep(sd[0], sd[1], Math.abs(u - 0.5)));
    return d;
  }

  // The illustrated heads split the same temple across two plates. The old
  // rear plane reached full recession ABOVE the ear, while the front lock
  // was already swinging. Keep both on the scalp to the eye line. Release
  // the tip and the nape independently below it, in units of this head.
  function joinTemples(rig) {
    const L = rig.locks, h = rig.head, eye = rig.eyes?.at?.[2];
    if (!rig.illustration || !L || !h || !Number.isFinite(eye) || rig.backRecess != null) return rig;
    const root = Math.max(L.root, eye + 0.05 * h.ry);
    return {
      ...rig,
      hairSide: [0.36 * h.rx, 0.56 * h.rx],
      locks: {
        ...L, root, full: Math.max(L.full, root + 0.38 * h.ry),
        rootBlur: Math.min(L.rootBlur ?? 0.05, 0.16 * h.rx),
      },
      backRecess: { from: eye + 0.03 * h.ry, to: eye + 0.50 * h.ry, joined: true },
    };
  }

  // How much a point of the front hair hangs freely (0 = stuck to the head, 1 = hangs).
  function lockWeight(rig, u, v) {
    const L = rig.locks;
    if (!L) return 0;
    const side = Math.max(1 - smoothstep(L.x[0] - 0.03, L.x[0] + 0.03, u), smoothstep(L.x[1] - 0.03, L.x[1] + 0.03, u));
    return side * smoothstep(L.root, L.full, v);
  }

  function buildMesh(rig) {
    const n = GRID + 1;
    const pos = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const nrm = new Float32Array(n * n * 3);
    const hang = new Float32Array(n * n);
    const root = new Float32Array(n * n * 3);
    const e = 1 / GRID;
    // Depth each lock column hangs at: the head surface (+ the front-hair layer offset) at
    // root height, smoothed across columns by `rootBlur` (UV). Unsmoothed, it follows the
    // steep rim of the head and neighbouring columns converge when the head turns (the
    // strand gets squeezed into a faint line); one depth for the whole lock instead pushes
    // its outer edge far forward, and turning then opens a hole next to the ear.
    let rootZ = null;
    if (rig.locks) {
      const L = rig.locks;
      const useTempleRelief =
        rig.backRecess !== false &&
        (rig.backRecess || rig.eyes?.style === 'wuwa' || rig.backExtra || rig.frontExtra || rig.ahoge || rig.smoothShade);
      const zAt = (u) => {
        const baseZ = useTempleRelief
          ? 0.45 * headReliefAt(rig.head, u, L.root) + 0.55 * reliefAt(rig, u, L.root)
          : reliefAt(rig, u, L.root);
        return baseZ + hairDzAt(rig, L.root, u) * insideAt(rig, u, L.root);
      };
      const s = L.rootBlur ?? 0;
      const taps = s > 0 ? Array.from({ length: 25 }, (_, t) => ((t - 12) / 12) * 3 * s) : [0];
      const w = taps.map((d) => (s > 0 ? Math.exp(-0.5 * (d / s) ** 2) : 1));
      const wsum = w.reduce((a, b) => a + b, 0);
      rootZ = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const u = i / GRID;
        rootZ[i] = taps.reduce((acc, d, t) => acc + w[t] * zAt(u + d), 0) / wsum;
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const u = i / GRID;
        const v = j / GRID;
        const k = j * n + i;
        pos[k * 3] = u - 0.5;
        pos[k * 3 + 1] = 0.5 - v; // model space is y-up
        pos[k * 3 + 2] = reliefAt(rig, u, v);
        uv[k * 2] = u;
        uv[k * 2 + 1] = v;
        // surface normal from the relief slope (model space: +x right, +y up, +z to viewer)
        const dzdx = (reliefAt(rig, u + e, v) - reliefAt(rig, u - e, v)) / (2 * e);
        const dzdy = -(reliefAt(rig, u, v + e) - reliefAt(rig, u, v - e)) / (2 * e);
        const len = Math.hypot(dzdx, dzdy, 1);
        nrm[k * 3] = -dzdx / len;
        nrm[k * 3 + 1] = -dzdy / len;
        nrm[k * 3 + 2] = 1 / len;
        // each column of a lock hangs from the point straight above it at root height
        hang[k] = lockWeight(rig, u, v);
        if (rootZ) root.set([u - 0.5, 0.5 - rig.locks.root, rootZ[i]], k * 3);
      }
    }
    const idx = new Uint16Array(GRID * GRID * 6);
    let p = 0;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const a = j * n + i;
        idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], p);
        p += 6;
      }
    }
    return { pos, uv, nrm, hang, root, idx };
  }

  // Rotation that takes the drawing's own pose to the requested head direction:
  // R = Ry(yaw) · Rx(pitch − rest.pitch) · Ry(−rest.yaw). Row-major. (Head tilt — roll — is
  // applied in the vertex shader after this, in the picture plane.)
  function headMatrix(rig, yawDeg, pitchDeg) {
    const ry = (a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
    const rx = (a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
    const mul = (A, B) => {
      const C = new Array(9).fill(0);
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++)
          for (let k = 0; k < 3; k++) C[r * 3 + c] += A[r * 3 + k] * B[k * 3 + c];
      return C;
    };
    return mul(mul(ry(yawDeg * DEG), rx((pitchDeg - rig.rest.pitch) * DEG)), ry(-rig.rest.yaw * DEG));
  }

  // How big the drawing is in the element's box: `zoom` scales it about the box's center (a
  // drawing whose wide hair leaves a smaller face than another's can be brought to the same
  // face size). The canvas reaches `overflow` past the box on each side (so turning never
  // clips), grown along with the zoom.
  const zoomOf = (rig) => rig.zoom ?? 1;
  const bleedOf = (rig) => {
    const w = widenOf(rig);
    const out = w && w.k > 0 ? widenX(w, 1) - 1 : 0; // how far widening moves the sides out
    const ext = Math.max(0.5, rig.extraExtent ?? 0.5);
    return Math.max(rig.overflow, (ext + rig.overflow + out) * zoomOf(rig) - 0.5);
  };

  // rig.faceWidth: the drawing stretched sideways about the head's center — by the full factor
  // over the middle (eyes, cheeks), easing back to 1 between WIDEN × head.rx out, so the face
  // gets wider and the hair at the sides moves out with it without getting thicker. A model-
  // space x (from the head's center) maps to widenX(); the vertex shader's widen() is the same.
  const WIDEN = [0.6, 1.1];
  function widenOf(rig) {
    const s = rig.faceWidth ?? 1;
    return s === 1 ? null : { k: s - 1, a: WIDEN[0] * rig.head.rx, b: WIDEN[1] * rig.head.rx };
  }
  function widenX(w, x) {
    const d = Math.abs(x);
    const t = Math.min(1, Math.max(0, (d - w.a) / (w.b - w.a)));
    // ∫₀^d (1 − smoothstep(a, b, ·)): the extra stretch, full inside a, none past b
    return x + Math.sign(x) * w.k * (Math.min(d, w.a) + (w.b - w.a) * (t - t ** 3 + t ** 4 / 2));
  }
  const widenSlope = (w, x) => 1 + w.k * (1 - smoothstep(w.a, w.b, Math.abs(x)));
  function unwidenX(w, y) {
    let x = y / (1 + w.k); // exact in the middle; Newton converges monotonically from there
    for (let i = 0; i < 6; i++) x -= (widenX(w, x) - y) / widenSlope(w, x);
    return x;
  }

  const toColumnMajor = (m) => new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);

  // A drawing only has the front of the head, so after rotating, the side that should
  // reveal the back of the skull comes up short (outline shrinks by ~cos θ). Measure the
  // rotated front shell against a full ellipsoid and return how far to stretch each side
  // back out, per axis: [min, max, shortfallAtMin, shortfallAtMax] relative to the pivot.
  const SHELL = (() => {
    const pts = [[0, 0]];
    for (const r of [1, 0.97, 0.9, 0.8, 0.65, 0.45, 0.2])
      for (let i = 0; i < 64; i++) pts.push([r * Math.cos((i / 64) * 2 * Math.PI), r * Math.sin((i / 64) * 2 * Math.PI)]);
    return pts;
  })();

  function outlineStretch(rig, m) {
    const h = rig.head;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [nx, ny] of SHELL) {
      const x = nx * h.rx;
      const y = -ny * h.ry;
      const z = headReliefAt(h, h.x + x, h.y - y);
      const px = m[0] * x + m[1] * y + m[2] * z;
      const py = m[3] * x + m[4] * y + m[5] * z;
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
    }
    const ex = Math.hypot(m[0] * h.rx, m[1] * h.ry, m[2] * h.depth);
    const ey = Math.hypot(m[3] * h.rx, m[4] * h.ry, m[5] * h.depth);
    return [
      [x0, x1, Math.max(0, x0 + ex), Math.max(0, ex - x1)],
      [y0, y1, Math.max(0, y0 + ey), Math.max(0, ey - y1)],
    ];
  }

  // The back shell's colors come from the drawing's outline. The shell folds out of it, so
  // what shows on it should continue the hair right at the outline next to it on screen —
  // sampling the drawing further inward the further back it goes (a scaled-down copy) shows
  // the hair near the rim mirrored, and its strands never meet the front's at the seam.
  // For each direction around the head (SHELL_MAP texels, angle as in buildBackMesh) this
  // measures from the back layer: RGB = the color right at the outline (solid pixels in a thin
  // band just inside it; the antialiased edge itself can be off-color, and further in, a
  // narrow lock along the outline is missed), A = how deep the outline lies there (the head's
  // relief plus the back layer's offset, which hasn't faded out yet where the outline lies
  // inside the head ellipse; SHELL_Z0..SHELL_Z1 → 0..1). The fragment shader follows each
  // shell pixel's line of sight to that depth and takes the color of the outline in the
  // direction it gets there — under pitch the shell is shifted vertically against the front,
  // so the direction the shell vertex itself lies in is not the one.
  const SHELL_MAP = 1024;
  const SHELL_Z0 = -0.25;
  const SHELL_Z1 = 0.5;
  // Defaults for rig.backShell.fade / flow (see shellColor): the outline's details blend into the
  // hair color around them over `fade` (how far past the head ellipse on screen, in its radii),
  // and slope down by `flow` (radii up per radius back).
  const SHELL_FADE = 0.2;
  const SHELL_FLOW = 1.5;
  function measureShellMap(img, rig) {
    const N = 1024;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, N, N);
    const d = cx.getImageData(0, 0, N, N).data;
    cv.width = 0;
    const at = (u, v) => {
      const x = Math.floor(u * N);
      const y = Math.floor(v * N);
      return x >= 0 && y >= 0 && x < N && y < N ? (y * N + x) * 4 : -1;
    };
    const h = rig.head;
    // Directions are taken on screen: with rig.faceWidth, x from the head's center is widened
    // (the head's half width becomes rxw), and a point there shows the drawing at unwidenX().
    const w = widenOf(rig);
    const rxw = w ? widenX(w, h.rx) : h.rx;
    const uOf = w ? (x) => h.x + unwidenX(w, x) : (x) => h.x + x;
    const W = SHELL_MAP;
    const col = new Float32Array(W * 3);
    const map = new Uint8Array(W * 4);
    for (let j = 0; j < W; j++) {
      const a = ((j + 0.5) / W) * 2 * Math.PI; // texel centers
      const dx = Math.cos(a) * rxw;
      const dy = Math.sin(a) * h.ry;
      const len = Math.hypot(dx, dy);
      const px = 1 / N / len; // one pixel along this direction, in head-ellipse radii
      // first way out from the middle of the head (the back layer is solid under the face);
      // past the ellipse (a bun, big hair) the shell meets the head at its rim
      let t = 0.3;
      for (let i; t < 1 && (i = at(uOf(t * dx), h.y + t * dy)) >= 0 && d[i + 3] >= 128; ) t += 0.5 * px;
      t = Math.min(t, 1);
      // average the solid pixels 1.5–6 px inside (further in if there are none)
      let r = 0, g = 0, b = 0, n = 0;
      for (let k = 1.5; k <= 24 && (n === 0 || k <= 6); k += 0.5) {
        const i = at(uOf((t - k * px) * dx), h.y + (t - k * px) * dy);
        if (i < 0 || d[i + 3] < 250) continue;
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
      }
      if (n) col.set([r / n, g / n, b / n], j * 3);
      const u = uOf(t * dx);
      const v = h.y + t * dy;
      const z = reliefAt(rig, u, v) + (rig.backDepth ?? -0.08) * insideAt(rig, u, v);
      map[j * 4 + 3] = Math.round(Math.min(1, Math.max(0, (z - SHELL_Z0) / (SHELL_Z1 - SHELL_Z0))) * 255);
    }
    for (let j = 0; j < W; j++)
      for (let c = 0; c < 3; c++) {
        // soften single-texel steps (1024 texels ≈ 2 px of the drawing each)
        const s = col[((j + W - 1) % W) * 3 + c] + 2 * col[j * 3 + c] + col[((j + 1) % W) * 3 + c];
        map[j * 4 + c] = Math.round(s / 4);
      }
    return map;
  }

  // ---------------------------------------------------------------------------
  // Eye layer measurements (for the expressions)
  // ---------------------------------------------------------------------------
  // Each eye's center and half size (uv) — the bounding box of the coverage (mask: R) or
  // alpha (sprite), split into left / right at the middle — and each eye's own color (sprite:
  // the average of its inner part, unpremultiplied; the two differ for eyes of two colors).
  function measureEyes(img, mode) {
    const N = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, N, N);
    const d = cx.getImageData(0, 0, N, N).data;
    cv.width = 0;
    const ch = mode === 2 ? 3 : 0;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < N * N; i++)
      if (d[i * 4 + ch] > 127) {
        sum += i % N;
        n++;
      }
    if (n < 8) return null;
    const mid = sum / n;
    const B = [0, 1].map(() => ({ x0: N, x1: -1, y0: N, y1: -1 }));
    for (let i = 0; i < N * N; i++) {
      if (d[i * 4 + ch] <= 127) continue;
      const x = i % N;
      const y = (i / N) | 0;
      const b = B[x < mid ? 0 : 1];
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y);
      b.y1 = Math.max(b.y1, y);
    }
    if (B.some((b) => b.x1 < 0)) return null;
    const box = (b) => [(b.x0 + b.x1 + 1) / 2 / N, (b.y0 + b.y1 + 1) / 2 / N, (b.x1 - b.x0 + 1) / 2 / N, (b.y1 - b.y0 + 1) / 2 / N];
    const [L, R] = B.map(box);
    const colors = [L, R].map(([u, v, hu, hv]) => {
      const color = [0, 0, 0];
      const dark = [0, 0, 0];
      let m = 0;
      let dm = 0;
      if (mode === 2)
        for (let y = Math.floor((v - hv) * N); y <= (v + hv) * N; y++)
          for (let x = Math.floor((u - hu) * N); x <= (u + hu) * N; x++) {
            const k = (y * N + x) * 4;
            const r2 = ((x + 0.5) / N - u) ** 2 / hu ** 2 + ((y + 0.5) / N - v) ** 2 / hv ** 2;
            if (x < 0 || y < 0 || x >= N || y >= N || r2 > 0.36 || d[k + 3] < 230) continue;
            const r = d[k], g = d[k + 1], b = d[k + 2];
            color[0] += r / 255;
            color[1] += g / 255;
            color[2] += b / 255;
            m++;
            if (Math.min(r, g, b) < 215) {
              dark[0] += r / 255;
              dark[1] += g / 255;
              dark[2] += b / 255;
              dm++;
            }
          }
      if (dm >= 4) return dark.map((c) => c / dm);
      return m ? color.map((c) => c / m) : [0.3, 0.3, 0.35];
    });
    return { L, R, colors };
  }

  // rig.eyes.light / tint: one value for both eyes, or a pair [left eye, right eye] (as on the
  // picture) for eyes of two colors. → [left, right]; light 1 = as drawn, tint null = own color.
  function eyeLights(eyes) {
    const l = eyes.light;
    return (Array.isArray(l) ? l : [l, l]).map((v) => v || 1);
  }
  function eyeTints(eyes) {
    const t = eyes.tint;
    if (!t) return [null, null];
    return typeof t[0] === 'number' ? [t, t] : [t[0] || null, t[1] || null];
  }

  // ---------------------------------------------------------------------------
  // Shared WebGL renderer
  // ---------------------------------------------------------------------------
  const VS = `
    attribute vec3 aPos;
    attribute vec2 aUV;
    attribute vec3 aNrm;
    attribute float aHang; // side locks: how freely this point hangs (0 = stuck to the head)
    attribute vec3 aRoot;  // ...and the point it hangs from
    uniform mat3 uRot;
    uniform vec3 uPivot;
    uniform vec4 uSX;     // outline stretch, see outlineStretch()
    uniform vec4 uSY;
    uniform highp float uCam;   // camera distance in model units (mild perspective)
    uniform float uScale; // NDC per model unit
    uniform float uDz;    // layer offset toward the viewer (front hair +, back hair −)
    uniform vec3 uRamp;   // front hair: v0, v1, offset at and above v0 (v1 <= v0: no ramp)
    uniform sampler2D uFloat; // front hair float map (R): 1 over the face, 0 over the hair mass
    uniform vec3 uFloatK; // x: on (1), y/z: smoothstep range of the map, w unused
    uniform vec3 uSide;   // front hair: x0, x1 (UV distance from the middle), back-plane offset (x1 <= x0: off)
    uniform vec4 uHeadE;  // head ellipse in model space (cx, cy, rx, ry)
    uniform vec3 uLight;  // fixed light direction (model space)
    uniform float uShade; // strength of the turn shading
    uniform float uSmoothShade; // 1.0: crease-free C^inf Half-Lambert shading (no terminator line on chibi faces)
    uniform mediump float uBackPass; // drawing the back shell (shared with the FS → same precision)
    uniform vec3 uBackUV;  // back shell texture lookup: center (uv) + inward scale
    uniform float uHang;   // 1 while drawing the front hair (locks hang), else 0
    uniform float uSwing;  // lock swing angle (radians, + = tips to the right)
    uniform vec3 uStraight; // lock straightening: from (v), to (v), max outward shift
    uniform vec3 uLockW;    // lock width: scale, from (v), to (v)
    uniform float uLockC;   // lock center line (|x| from the middle)
    uniform float uLockLen; // lock length scale below the root
    uniform float uMove;    // 1 while an action moves the head (tilt / hop / squash), else 0
    uniform vec3 uRoll;     // head tilt in the picture plane: cos, sin, angle (radians, + = counter-clockwise)
    uniform vec4 uBody;     // offset x, y (model units) and scale x, y about uAnchor
    uniform vec2 uAnchor;   // bottom of the head: squashing keeps it in place
    uniform vec4 uWiden;    // rig.faceWidth: factor − 1 (0 = off), where it eases out (from, to), center x
    uniform float uFlatPlane; // 1.0: flat rigid plane at z = uDz (skips inside falloff & head relief)
    uniform float uUnlit;     // 1.0: vShade = 1.0 (skips directional turn darkening/brightening)
    uniform float uJellyX;    // mouthless jelly: horizontal volume-keeping scale about the pivot (1.0 = off)
    uniform float uWingFlap;  // backExtra wing fold amount (0.0 = off)
    uniform vec2 uFlapAnchor; // wing-fold UV anchor (the wing root)
    uniform vec4 uBackRecess; // v0, v1, nape depth, protect temple attachments
    uniform vec4 uNape;       // rear bend, tip bend, nod follow, front tip lag
    uniform vec4 uAhoge;      // ahoge independent spring: (pivotU, pivotV, angleRad, bobAmount)
    uniform float uAhogeSpan; // ahoge UV reach from root pivot to tip (0 = off)
    varying vec2 vUV;
    varying float vShade;
    varying float vShadeIn; // back shell seen from the inside (see the end of main)
    varying vec3 vView;     // back shell: the point turned with the head (before stretch / actions)
    varying float vRimZ;    // |n2.z| for analytical back-shell horizon anti-aliasing

    // Smoothly push the short side(s) of [s.x, s.y] out by s.z / s.w; linear past the ends.
    float stretch(float x, vec4 s) {
      float span = s.y - s.x;
      float tl = (s.y - x) / span;
      float tr = (x - s.x) / span;
      float wl = tl <= 1.0 ? max(tl, 0.0) * max(tl, 0.0) : 2.0 * tl - 1.0;
      float wr = tr <= 1.0 ? max(tr, 0.0) * max(tr, 0.0) : 2.0 * tr - 1.0;
      return x - s.z * wl + s.w * wr;
    }

    // Wider face (see widenX): x stretched about the center, fully up to uWiden.y from it,
    // easing back to unstretched by uWiden.z.
    float widen(float x) {
      float d = abs(x - uWiden.w);
      float t = clamp((d - uWiden.y) / (uWiden.z - uWiden.y), 0.0, 1.0);
      float g = min(d, uWiden.y) + (uWiden.z - uWiden.y) * (t - t * t * t + 0.5 * t * t * t * t);
      return x + sign(x - uWiden.w) * uWiden.x * g;
    }

    void main() {
      // Layers separate inside the head (bangs in front of the face, back hair behind it)
      // but meet at the outline, where front and back are the same hair — otherwise the
      // silhouette doubles up when they slide apart.
      vec2 e = (aPos.xy - uHeadE.xy) / uHeadE.zw;
      float inside = smoothstep(0.0, 0.4, 1.0 - dot(e, e)); // full offset except near the rim
      float dz = uDz;
      if (uRamp.y > uRamp.x) dz = mix(uRamp.z, uDz, smoothstep(uRamp.x, uRamp.y, aUV.y));
      if (uHang > 0.5 && uFloatK.x > 0.5) dz = mix(uRamp.z, dz, smoothstep(uFloatK.y, uFloatK.z, texture2D(uFloat, aUV).r));
      if (uSide.y > uSide.x) dz = mix(dz, uSide.z, smoothstep(uSide.x, uSide.y, abs(aUV.x - 0.5)));
      vec3 a = uFlatPlane > 0.5 ? vec3(aPos.xy, uDz) : aPos + vec3(0.0, 0.0, dz * inside);
      // Lower back hair sits behind the skull pivot rather than inheriting the forward chin bump,
      // so pitching up/down never drags hair near the chin along with the chin.
      if (uBackRecess.y > uBackRecess.x) {
        float rt = smoothstep(uBackRecess.x, uBackRecess.y, aUV.y);
        // The lower centre retreats first. Ears and earrings share the
        // outer scalp until the loose lengths below them can fall away.
        float ear = smoothstep(0.55, 1.08, abs(e.x)) * (1.0 - smoothstep(0.8, 1.62, -e.y));
        rt *= 1.0 - uBackRecess.w * ear;
        a.z = mix(a.z, uBackRecess.z, rt);
      }
      // Independent ahoge spring-pendulum bend & elastic bob rooted at uAhoge.xy on the crown.
      if (uAhogeSpan > 0.0 && (uAhoge.z != 0.0 || uAhoge.w != 0.0)) {
        vec2 pivModel = vec2(uAhoge.x - 0.5, 0.5 - uAhoge.y);
        float dist = length(aUV - uAhoge.xy);
        float wb = smoothstep(0.0, uAhogeSpan * 0.85, dist);
        vec2 rel = a.xy - pivModel;
        float ang = uAhoge.z * wb;
        float ca = cos(ang), sa = sin(ang);
        a.xy = pivModel + vec2(ca * rel.x - sa * rel.y, sa * rel.x + ca * rel.y);
        a.y += uAhoge.w * wb * uAhogeSpan * 0.65;
      }
      // Side locks: the hanging part lies in its root's depth plane, a vertical strand.
      float wh = aHang * uHang;
      if (wh > 0.0) {
        // Reshape the drawn lock: straighten the tips, slim it, make it a bit longer.
        float side = sign(aUV.x - 0.5);
        float t = clamp((aUV.y - uStraight.x) / (uStraight.y - uStraight.x), 0.0, 1.0);
        a.x += side * uStraight.z * t * t * wh;
        float cx = side * uLockC;
        a.x = cx + (a.x - cx) * mix(1.0, uLockW.x, wh * smoothstep(uLockW.y, uLockW.z, aUV.y));
        a.y = aRoot.y + (a.y - aRoot.y) * mix(1.0, uLockLen, wh);
      }
      vec3 r = aRoot; // depth already includes the front-hair offset
      a.z = mix(a.z, r.z, wh);
      vec3 nrm = aNrm;
      if (uWiden.x != 0.0) {
        a.x = widen(a.x);
        r.x = widen(r.x);
        // stretched sideways → flatter in x
        float k = 1.0 + uWiden.x * (1.0 - smoothstep(uWiden.y, uWiden.z, abs(aPos.x - uWiden.w)));
        nrm = normalize(vec3(aNrm.x / k, aNrm.yz));
      }
      // Pre-shrink by the perspective factor at rest, so the unrotated pose projects to
      // exactly the drawing (no fish-eye bulge, layers at different depths stay aligned).
      a.xy *= 1.0 - a.z / uCam;
      r.xy *= 1.0 - r.z / uCam;
      vec3 p = uRot * (a - uPivot);
      if (uBackRecess.w > 0.5) {
        // A rear plate can include ears, earrings and hair. Leave the whole
        // ear rigid. Only the length hanging below it can trail a turn.
        float drop = aUV.y - mix(uBackRecess.x, uBackRecess.y, 0.64);
        if (drop > 0.0) {
          float reach = drop / uHeadE.w;
          float looseWeight = smoothstep(0.0, 0.54, reach);
          float bend = mix(uNape.x, uNape.y, smoothstep(0.22, 1.0, reach));
          // At a diagonal, rotating the full length with the skull shears
          // the tips sideways. Hang it from the turned nape under gravity.
          float len = drop * (1.0 - a.z / uCam);
          vec3 rigid = uRot * vec3(0.0, -len, 0.0);
          vec3 loose = len * vec3(sin(bend), uNape.z - cos(bend), 0.0);
          p += looseWeight * (loose - rigid);
        }
      }
      if (wh > 0.0) {
        // The root turns with the head; below it the lock keeps hanging straight down
        // (gravity doesn't turn with the head), swung about the root by uSwing. The tilt
        // applied below turns everything, so the hanging part is turned back by as much.
        vec2 d = a.xy - r.xy;
        // Braids and long locks bend progressively. A short bang uses the
        // fast response only, rather than jumping to the slower tip angle.
        float distal = smoothstep(0.32, 1.16, -d.y / uHeadE.w);
        float bend = uSwing - uRoll.z + uNape.w * distal;
        float c = cos(bend), s = sin(bend);
        vec3 hung = uRot * (r - uPivot) + vec3(c * d.x - s * d.y, s * d.x + c * d.y, a.z - r.z);
        p = mix(p, hung, wh);
      }
      // Project the fringe after its swing, so its eye mask stays on the face.
      vView = p + uPivot;
      p.x = stretch(p.x, uSX);
      p.y = stretch(p.y, uSY);
      // Mouthless chibi jelly: horizontal volume-keeping compression about the pivot
      // (strict != guard: untouched at the 1.0 identity default → v1 pixel hash intact).
      if (uJellyX != 1.0) {
        p.x *= uJellyX;
      }
      // Shorekeeper-style wing micro-flap on the rigid backExtra plane only.
      if (uFlatPlane > 0.5 && uWingFlap != 0.0) {
        vec2 rel = aUV - uFlapAnchor;
        float wingMask = clamp(length(rel) * 1.8, 0.0, 1.0);
        p.x -= rel.x * uWingFlap * 0.16 * wingMask;
        p.y += abs(rel.x) * uWingFlap * 0.08 * wingMask;
      }
      if (uMove > 0.5) {
        // Actions: tilt about the head's center, then hop / squash about the bottom of the head.
        p.xy = mat2(uRoll.x, uRoll.y, -uRoll.y, uRoll.x) * p.xy + uPivot.xy;
        p.xy = uAnchor + (p.xy - uAnchor) * uBody.zw + uBody.xy;
        p.z += uPivot.z;
      } else {
        p += uPivot;
      }
      float w = 1.0 - p.z / uCam;
      gl_Position = vec4(p.xy * uScale, -p.z * w, w);
      vUV = uBackPass > 0.5 ? uBackUV.xy + (aUV - uBackUV.xy) * uBackUV.z : aUV;
      vec3 n2All = uRot * nrm;
      vRimZ = abs(n2All.z);
      if (uUnlit > 0.5) {
        vShade = 1.0;
        vShadeIn = 1.0;
      } else if (uSmoothShade > 0.5) {
        // Crease-free C^inf Half-Lambert delta shading: zero dot(n,L)=0 terminator cliff on flat anime mochi faces!
        vec3 n2 = n2All;
        vec3 n0 = uBackPass > 0.5 ? normalize(vec3(nrm.xy, 0.001)) : nrm;
        float h2 = 0.5 + 0.5 * dot(n2, uLight);
        float h0 = 0.5 + 0.5 * dot(n0, uLight);
        float d = h2 * h2 - h0 * h0;
        vShade = 1.0 + uShade * (0.72 * d);
        vec3 nf = vec3(nrm.xy, -nrm.z);
        float hf2 = 0.5 + 0.5 * dot(uRot * nf, uLight);
        float hf0 = 0.5 + 0.5 * dot(nf, uLight);
        vShadeIn = 1.0 + uShade * (0.72 * (hf2 * hf2 - hf0 * hf0));
      } else {
        // Only the *change* in lighting is applied, so the rest pose is exactly the drawing:
        // the side turning toward the light brightens a touch, the side turning away dims.
        // Brightening is damped: the skin is already near white and would just wash out.
        vec3 n2 = n2All;
        // The back shell only ever shows texels from near the outline, drawn as lit at the rim.
        vec3 n0 = uBackPass > 0.5 ? normalize(vec3(nrm.xy, 0.001)) : nrm;
        float d = max(dot(n2, uLight), 0.0) - max(dot(n0, uLight), 0.0);
        vShade = 1.0 + uShade * (d < 0.0 ? d : 0.3 * d);
        // Where the drawing's outline lies inside the head ellipse, turning shows the back shell
        // from the inside through the gap; it stands in for the front of the head there, so
        // it's shaded with the front's normal (else it's darker than the outline next to it).
        vec3 nf = vec3(nrm.xy, -nrm.z);
        float df = max(dot(uRot * nf, uLight), 0.0) - max(dot(nf, uLight), 0.0);
        vShadeIn = 1.0 + uShade * (df < 0.0 ? df : 0.3 * df);
      }
    }`;
  const FS = `
    precision mediump float;
    uniform sampler2D uTex;    // the drawing, premultiplied
    uniform sampler2D uEyes;   // mode 1: r = eye coverage, g = where eyes may show, b = erase area
                               // mode 2: the eyes themselves (the face layer has them painted out)
    uniform float uEyeMode;    // 0 = no eyes, 1 = coverage mask, 2 = eye sprite, 3 = portrait fringe, 4 = through-hair eyes overlay
    uniform vec2 uEyeShift;    // UV offset of the eyes
    uniform vec4 uEyeAt;       // sprite: left eye u, right eye u, eye v, size (scaled about each)
    uniform vec2 uEyeWide;     // sprite: rig.faceWidth's stretch at the left / right eye (undone: they keep their shape)
    uniform vec2 uEyeLight;    // sprite: brightness factor of the eye color (left eye, right eye)
    uniform vec4 uEyeTintL;    // sprite: rgb = a color that replaces the left eye's color when w > 0.5
    uniform vec4 uEyeTintR;    // ...and the right eye's
    uniform vec2 uEyeHide;     // x > 0.5 hides left eye, y > 0.5 hides right eye (e.g. bandaged eye)
    uniform vec3 uIris;
    uniform vec3 uSkin;
    uniform float uCutoff;
    uniform float uAlpha;     // layer opacity multiplier (default 1.0)
    uniform sampler2D uFringe;
    uniform vec4 uPortrait; // projected left/right eye centers, common baseline and signed turn
    uniform vec4 uPaintHair; // local contrast, reflected colour, sheen height, silhouette light
    uniform vec4 uPaintFace; // fringe, cheek weight, undertone, painted iris depth
    uniform vec3 uSurface;   // 0 skip, 1 back, 2 bangs, 3 ornament; signed yaw and pitch
    uniform highp float uCam;
    uniform float uEyeStyle;  // 0 = solid, 1 = wuwa, 2 = wuwa+portrait, 3 = painted, 4 = painted+portrait
    uniform float uBackPass;
    uniform float uBackFade;   // the back shell fades in as the head leaves the drawn pose
    uniform float uShellRim;   // analytical horizon rim feather on back shell (0 = off)
    // Expressions. uForm = 0: the eyes exactly as drawn. 1: reshape them —
    uniform float uForm;
    uniform vec3 uFormK;       // lid (1 open → 0 closed), bend (closed line → ^ arc), cut (angry slant)
    uniform vec4 uEyeExtra;    // x: wink (0..1 right eye ^), y: star (0..1 Tacet-Star glint), z: squeeze (0..1 > < chevron), w: shy (0..1 rosy cheek flush)
    uniform vec4 uEyeL;        // left / right eye in the eye texture: center (uv), half size (uv)
    uniform vec4 uEyeR;
    uniform vec3 uEyeColL;     // the left eye's color (for the closed / ^ strokes)
    uniform vec3 uEyeColR;     // ...and the right eye's
    uniform float uPx;         // eye-texture uv per screen pixel (antialiasing)
    varying vec2 vUV;
    varying float vShade;
    varying float vShadeIn;
    varying vec3 vView;
    varying float vRimZ;
    // Back shell colors from the outline (see measureShellMap); uShellOn 0 = use vUV instead.
    uniform float uShellOn;
    uniform sampler2D uShellMap;
    uniform mat3 uShellR;    // the head rotation (uRot, at this shader's precision)
    uniform vec4 uShellHead; // head ellipse in model space: center x, y, rx, ry
    uniform float uShellCam; // camera distance
    uniform vec2 uShellFx;   // how deep back the outline's details fade out, how much they droop
    uniform vec4 uChibiFx;   // x: blushBoost, y: thinkingPhase (>0 active), z: twinkleEnergy, w: twinkleTime

    // The color of the outline that the back shell pixel at vView continues: follow the line
    // of sight from the camera to the depth the outline lies at (it differs per direction, so
    // twice), un-apply the rest-pose perspective pre-shrink, and take the direction from the
    // head's center.
    vec3 shellColor() {
      vec3 piv = vec3(uShellHead.xy, 0.0);
      vec3 cam = vec3(0.0, 0.0, uShellCam);
      vec3 c0 = (cam - piv) * uShellR; // in the head's own frame (v * M = transpose(M) * v)
      vec3 dv = (vView - cam) * uShellR;
      vec3 a0 = (vView - piv) * uShellR + piv;
      vec2 q = (a0.xy / (1.0 - a0.z / uShellCam) - uShellHead.xy) / uShellHead.zw;
      for (int i = 0; i < 2; i++) {
        // (bias: full detail; at the angle's wrap the lookup would otherwise pick the 1×1 mip)
        float z = texture2D(uShellMap, vec2(atan(-q.y, q.x) / 6.2831853, 0.5), -16.0).a;
        z = ${SHELL_Z0.toFixed(3)} + z * ${(SHELL_Z1 - SHELL_Z0).toFixed(3)};
        vec2 xy = c0.xy + dv.xy * ((z - c0.z) / dv.z) + piv.xy;
        q = (xy / (1.0 - z / uShellCam) - uShellHead.xy) / uShellHead.zw;
      }
      // Repeated unchanged all the way back, a lock at the outline turns into a hard-edged band
      // straight across the back of the head. Hair falls: going back, take the outline a little
      // higher up (on the sides; nothing changes on top), so its details slope down…
      // "Back" = how far past the head's ellipse this pixel is on screen (in ellipse radii, on
      // the outline's plane). Not the shell's own depth: through the gap where the drawing's
      // outline lies inside the ellipse, the shell is seen from the inside, much deeper back.
      float back = max(length(q) - 1.0, 0.0);
      q.y += uShellFx.y * back;
      // Mipmapped (small sizes), so look up with two parametrizations of the angle and use the
      // one that doesn't wrap around near this pixel (the wrap would pick the 1×1 mip).
      float u = atan(-q.y, q.x) / 6.2831853; // y down, like uv; −0.5 … 0.5
      vec3 c1 = texture2D(uShellMap, vec2(u, 0.5)).rgb;
      vec3 c2 = texture2D(uShellMap, vec2(fract(u), 0.5)).rgb;
      vec3 c = abs(u) < 0.25 ? c1 : c2;
      // …and fade into the hair color around them (±20°).
      vec3 m = vec3(0.0);
      for (int i = -2; i <= 2; i++) {
        float w = 3.0 - abs(float(i));
        m += w * texture2D(uShellMap, vec2(u + float(i) / 36.0, 0.5), -16.0).rgb;
      }
      return mix(c, m / 9.0, smoothstep(0.0, uShellFx.x, back));
    }

    // A sprite eye's color (premultiplied): brightness-scaled, or replaced by the tint.
    vec3 spriteRgb(vec4 e, bool right) {
      vec4 tint = right ? uEyeTintR : uEyeTintL;
      return tint.w > 0.5 ? tint.rgb * e.a : min(e.rgb * (right ? uEyeLight.y : uEyeLight.x), vec3(e.a));
    }

    // WuWa Gen-2 Gemstone Eye Shader: upper lash vignette + concentric dark pupil core + lower crescent luminescence + 4-point Tacet-Star catchlights.
    // When uEyeStyle > 2.5 (hand-painted sprite mode), preserves the sprite's bespoke iris gradients, emblems, and catchlights 1:1 while keeping starry sparkle active.
    vec4 wuwaEye(vec4 e, vec2 ts, bool right, float lidNow, float bendNow) {
      if (uEyeStyle <= 0.5 || e.a <= 0.001) return e;
      vec4 g = right ? uEyeR : uEyeL;
      vec2 n = (ts - g.xy) / max(g.zw, vec2(1e-4)); // ts = un-squashed eye-tex UV
      vec2 pShift = clamp(uEyeShift * 14.0, vec2(-0.14), vec2(0.14));
      float hlFade = smoothstep(0.35, 0.75, lidNow) * (1.0 - smoothstep(0.0, 0.25, bendNow));
      float rMin = max(min(g.z, g.w), 1e-4);
      float aa = max(uPx / rMin, 1e-4);

      // Optional central 4-point Resonator Tacet-Star sparkle (starry expression / action!)
      float starAmt = uEyeExtra.y * hlFade;
      float centerStar = 0.0;
      if (starAmt > 0.005) {
        vec2 ds = (ts - (g.xy + vec2(0.02, 0.06) * g.zw + 0.6 * pShift * g.zw)) / (rMin * (0.75 + 0.35 * starAmt));
        float ast = pow(abs(ds.x) + 1e-5, 0.54) + pow(abs(ds.y) + 1e-5, 0.54);
        centerStar = starAmt * (1.0 - smoothstep(0.72 - aa * 1.5, 0.72 + aa * 1.5, ast)) * (1.0 - smoothstep(0.52, 0.75, length(ds)));
      }

      vec3 rawCol = e.rgb / e.a;
      if (uEyeStyle > 2.5) {
        // Work inside each authored iris. Warm and cool eyes, individual
        // emblems, white catchlights and liner all keep their own pigment.
        if (uPaintFace.w > 0.0) {
          float value = dot(rawCol, vec3(0.25,0.63,0.12));
          float glass = hlFade * uPaintFace.w * smoothstep(0.08,0.36,value)
                      * (1.0 - smoothstep(0.78,0.96,value));
          float rim = smoothstep(0.61,1.05,length(n * vec2(0.96,0.89)));
          float top = 1.0 - smoothstep(-0.58,0.38,n.y);
          // The broad lower reflection follows the line of sight with
          // parallax. No second dot or pupil drawn over the artist's mark.
          vec2 arc = n - vec2(0.8*pShift.x,0.45*pShift.y);
          float gleam = 1.0 - smoothstep(0.02,0.32,abs(arc.y+0.34*arc.x*arc.x-0.60));
          gleam *= 1.0 - smoothstep(0.27,0.91,abs(arc.x));
          vec3 pigment = rawCol + (rawCol-vec3(value))*0.13;
          pigment *= 1.0 - 0.19*top - 0.17*rim;
          pigment += gleam * (1.0-pigment) * 0.28;
          rawCol = mix(rawCol,clamp(pigment,0.0,1.0),min(glass,1.0));
        }
        vec3 finalRgb = mix(rawCol, vec3(1.0), clamp(0.96 * centerStar, 0.0, 1.0));
        e.rgb = min(finalRgb * e.a, vec3(e.a)); // strict premultiplied clamp
        return e;
      }

      float topShadow = 1.0 - 0.24 * (1.0 - smoothstep(-0.82, 0.08, n.y));
      // Concentric dark pupil core for crystalline anime depth
      vec2 pc = (n - vec2(pShift.x * 0.45, -0.05 + pShift.y * 0.45)) * vec2(1.15, 0.92);
      float pupilCore = 1.0 - 0.24 * (1.0 - smoothstep(0.16, 0.46, length(pc)));
      // Luminous lower-iris crescent arc
      float crescent = smoothstep(0.02, 0.82, n.y) * (1.0 - smoothstep(0.55, 1.02, abs(n.x)));
      float rimArc = smoothstep(0.38, 0.88, length(n * vec2(1.0, 0.92))) * smoothstep(0.10, 0.65, n.y);
      float botGlow = 0.24 * crescent + 0.14 * rimArc;
      vec3 base = rawCol * topShadow * pupilCore;
      // Enrich chroma slightly in the lower luminous crescent
      vec3 vivid = clamp(rawCol * 1.18 + vec3(0.06, 0.04, 0.05), 0.0, 1.0);
      base = clamp(base + botGlow * (0.40 + 0.60 * vivid), 0.0, 1.0);

      vec2 d1 = (ts - (g.xy + vec2(-0.30, -0.34) * g.zw + pShift * g.zw)) / rMin;
      vec2 d2 = (ts - (g.xy + vec2(0.28, 0.34) * g.zw - 0.5 * pShift * g.zw)) / rMin;
      // Primary catchlight: crisp round core + delicate 4-point star flare
      float h1Disk = 1.0 - smoothstep(0.19 - aa, 0.19 + aa, length(d1));
      float starD1 = pow(abs(d1.x) + 1e-5, 0.60) + pow(abs(d1.y) + 1e-5, 0.60);
      float h1Star = (1.0 - smoothstep(0.46 - aa * 1.4, 0.46 + aa * 1.4, starD1)) * (1.0 - smoothstep(0.26, 0.38, length(d1)));
      float h1 = max(h1Disk, 0.78 * h1Star);
      float h2 = 1.0 - smoothstep(0.098 - aa, 0.098 + aa, length(d2));

      float hlTotal = clamp((0.94 * h1 + 0.68 * h2) * hlFade + 0.96 * centerStar, 0.0, 1.0);
      if (uEyeStyle > 1.5) {
        float rim = smoothstep(0.67, 1.0, length(n * vec2(0.98, 0.94)));
        base *= 1.0 - 0.20 * rim - 0.12 * (1.0 - smoothstep(-0.8, 0.4, n.y));
        base += vec3(0.10, 0.075, 0.048) * exp(-45.0 * pow(abs(n.y - 0.56 + 0.18*n.x*n.x), 2.0)) * (1.0-rim);
        hlTotal = max(hlTotal, hlFade * (1.0 - smoothstep(0.19, 0.33 + aa, length(d1))));
      }
      vec3 finalRgb = mix(base, vec3(1.0), hlTotal);
      e.rgb = min(finalRgb * e.a, vec3(e.a)); // strict premultiplied clamp
      return e;
    }

    // The drawn eye at t (premultiplied); a negative bias keeps a squashed lookup sharp.
    vec4 eyeTex(vec2 t, float bias, bool right) {
      vec4 e = texture2D(uEyes, t, bias);
      if (uEyeMode <= 1.5) return vec4(uIris, 1.0) * e.r;
      e.rgb = spriteRgb(e, right);
      return wuwaEye(e, t, right, uForm > 0.5 ? uFormK.x : 1.0, uForm > 0.5 ? uFormK.y : 0.0);
    }

    // Signed distance to an arc (iq): p from the circle's center, y up, symmetric about +y;
    // sc = sin / cos of half the aperture, ra = radius, rb = half thickness.
    float sdArc(vec2 p, vec2 sc, float ra, float rb) {
      p.x = abs(p.x);
      return (sc.y * p.x > sc.x * p.y ? length(p - sc * ra) : abs(length(p) - ra)) - rb;
    }

    // Signed distance to a line segment from a to b (iq) — used for > < squeezed chevron eyes.
    float sdSeg(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
      return length(pa - ba * h);
    }

    // The eye at t (eye-texture uv) with the expression applied, premultiplied.
    vec4 formedEye(vec2 t) {
      bool right = t.x > 0.5 * (uEyeL.x + uEyeR.x);
      if ((right ? uEyeHide.y : uEyeHide.x) > 0.5) return vec4(0.0);
      vec4 g = right ? uEyeR : uEyeL;
      float winkR = right ? uEyeExtra.x : 0.0;
      float lid = mix(uFormK.x, 0.0, winkR);
      float bend = mix(uFormK.y, 1.0, winkR);
      float cut = uFormK.z * (1.0 - winkR);
      float sqz = uEyeExtra.z;
      vec4 e = vec4(0.0);
      if (lid > 0.04) {
        // Lids: the drawn eye squashed toward its center.
        vec2 ts = vec2(t.x, g.y + (t.y - g.y) / lid);
        e = eyeTex(ts, log2(lid), right);
        if (cut > 0.0) {
          // Angry: the upper lid comes down at a slant, lowest at the inner corner.
          vec2 n = (ts - g.xy) / g.zw;
          n.x *= right ? -1.0 : 1.0; // −1 outer side … +1 inner side
          float k = 0.75 * cut;
          float d = (n.y - mix(-1.25, -0.5, cut) - k * n.x) * g.w * lid;
          d /= sqrt(1.0 + k * k * (g.w * lid / g.z) * (g.w * lid / g.z));
          e *= smoothstep(-0.6 * uPx, 0.6 * uPx, d);
        }
      }
      // Closed: thin rounded line, happy ^ arc, or squeezed > < chevron when uEyeExtra.z > 0.
      float th = (1.0 - smoothstep(0.1, 0.5, lid)) * max(mix(0.2, 0.26, max(bend, sqz)) * g.z, 0.9 * uPx);
      if (th > 0.0) {
        vec2 a = vec2(t.x - g.x, g.y - t.y); // y up
        float hw = 0.92 * g.z;
        float d;
        if (sqz > 0.35 && winkR < 0.2) {
          // Squeezed > (left eye) and < (right eye) anime chevron arcs pointing inward!
          float dir = right ? -1.0 : 1.0;
          vec2 tip = vec2(dir * hw * 0.68, 0.0);
          vec2 topArm = vec2(-dir * hw * 0.82, hw * 0.62);
          vec2 botArm = vec2(-dir * hw * 0.82, -hw * 0.62);
          d = min(sdSeg(a, topArm, tip), sdSeg(a, botArm, tip)) - th * 0.95;
        } else if (bend < 0.01) {
          d = length(vec2(max(abs(a.x) - hw, 0.0), a.y)) - th;
        } else {
          float S = bend * 0.62 * hw;  // height of the arc
          float R = (hw * hw + S * S) / (2.0 * S);
          d = sdArc(a - vec2(0.0, 0.5 * S - R), vec2(hw / R, (R - S) / R), R, th);
        }
        float cov = 1.0 - smoothstep(-0.6 * uPx, 0.6 * uPx, d);
        e += vec4(right ? uEyeColR : uEyeColL, 1.0) * max(cov - e.a, 0.0);
      }
      return e;
    }

    vec2 portraitPlane() {
      return vec2(0.5) + vec2(1.0, -1.0) * vView.xy / (1.0 - vView.z / uCam);
    }

    // Same eye footprint in the face and hair passes. Blend UVs across the
    // bridge so mip selection stays continuous at small desktop sizes.
    vec2 portraitEyeUV(vec2 plane) {
      float span = max(0.001, uPortrait.y - uPortrait.x);
      float blend = smoothstep(0.30, 0.70, (plane.x - uPortrait.x) / span);
      float farEye = mix(max(0.0, -uPortrait.w), max(0.0, uPortrait.w), blend);
      vec2 size = vec2(1.10 - 0.40 * farEye, 0.96 - 0.06 * farEye);
      vec2 source = mix(uEyeL.xy, uEyeR.xy, blend);
      vec2 center = vec2(mix(uPortrait.x, uPortrait.y, blend), uPortrait.z);
      return source + (plane - center) / (uEyeAt.w * size);
    }

    // In plate coordinates the wash stays attached to the cheeks when the
    // eyes dart, wink or look through a fringe. Never alter silhouette alpha.
    vec3 skinPaint(vec4 c) {
      float span = max(uEyeAt.y-uEyeAt.x,0.10);
      vec2 axis = (vUV - vec2(0.5*(uEyeAt.x+uEyeAt.y),uEyeAt.z))/span;
      vec2 cheek = vec2(abs(axis.x)-0.63,axis.y-0.30);
      float rose = 1.0-smoothstep(0.0,0.38,length(cheek*vec2(0.90,1.65)));
      float jaw = smoothstep(0.48,0.96,length(axis*vec2(0.82,1.02)));
      float chin = smoothstep(0.39,0.79,axis.y);
      vec2 fall = span*vec2(0.017-0.09*uSurface.y,0.052+0.055*uSurface.z);
      float soft = texture2D(uFringe,vUV-fall,2.25).a;
      float nearEdge = texture2D(uFringe,vUV-fall*0.44,0.85).a;
      float shade = (soft*0.58+nearEdge*0.42)*uPaintFace.x;
      vec3 blush = mix(vec3(1.0,0.44,0.56),vec3(1.0,0.55,0.40),uPaintFace.z);
      vec3 ink = c.rgb*(1.0 - shade*vec3(0.067,0.157,0.133)
                       - jaw*vec3(0.013,0.039,0.032) - chin*vec3(0.007,0.039,0.040));
      // Keep already painted blush and the tiny white cheek marks legible.
      float intensity = smoothstep(0.47,0.88,c.g/max(c.a,0.001));
      return mix(ink,blush*c.a,0.245*uPaintFace.y*rose*intensity);
    }

    // One existing mip level supplies both the local ink contrast and the
    // silhouette coverage. Normalize premultiplied neighbours before use.
    vec3 strandPaint(vec4 c) {
      vec4 soft = texture2D(uTex,vUV,1.60);
      vec3 src = c.rgb / max(c.a,0.001);
      vec3 diff = src - soft.rgb / max(soft.a,0.001);
      float tone = dot(src,vec3(0.26,0.62,0.12));
      float light = smoothstep(0.16,0.68,tone);
      float weight = uPaintHair.x;
      float back = uSurface.x < 1.5 ? 1.0 : 0.0;
      float trim = uSurface.x > 2.5 ? 1.0 : 0.0;
      float side = (vUV.x-0.5) * 2.0;
      float roll = side+0.20+uSurface.y*0.78;
      float line = uPaintHair.z + 0.165*roll*roll + uSurface.z*0.16;
      float silk = (1.0-smoothstep(0.0,0.12,abs(vUV.y-line)))
                 * (1.0-smoothstep(0.35,1.04,abs(roll)));
      vec3 reflection = mix(vec3(0.60,0.81,1.0),vec3(1.0,0.82,0.61),uPaintHair.y*0.5+0.5);
      vec3 rgb = src + clamp(diff,vec3(-0.15),vec3(0.15))
                       * (0.36*weight*smoothstep(0.40,0.93,soft.a));
      // Separate underlayers and cool the recesses, sparing dark outlines.
      float foot = smoothstep(uPaintHair.z+0.04,uPaintHair.z+0.46,vUV.y);
      float shade = (0.022+0.049*foot + 0.067*back)*(1.0-trim*0.65);
      rgb *= 1.0 - weight*shade*vec3(1.0,0.92,0.60)*smoothstep(0.12,0.55,tone);
      rgb += weight*(src-tone)*0.065;
      // The sheen follows existing strokes. It is not a stripe across ink.
      float sheen = silk*(0.062+0.12*light)*(1.0-0.56*back)*(1.0-0.57*trim);
      sheen *= smoothstep(0.055,0.34,tone) * (1.0+clamp(diff.g*5.0,-0.88,1.5));
      float rim = max(0.0,c.a-soft.a)*uPaintHair.w*(0.19+0.14*abs(side));
      rgb += (1.0-rgb)*reflection*(sheen*weight+rim);
      return clamp(rgb,0.0,1.0)*c.a;
    }

    void main() {
      // The back shell continues the outline next to it (see shellColor); solid — its edge is
      // the mesh's. Without the map (layer pixels unreadable) it shows a scaled-down drawing.
      vec4 c = uBackPass > 0.5 && uShellOn > 0.5 ? vec4(shellColor(), 1.0) : texture2D(uTex, vUV);
      if (uEyeMode > 2.5 && uEyeMode < 3.5) {
        // Keep 40% of the original paint over each eye. Scale premultiplied
        // RGBA together. A blink reveals just its curved stroke, never a hole.
        vec2 plane = portraitPlane();
        vec2 t = portraitEyeUV(plane);
        bool isLeft = plane.x < (uPortrait.x + uPortrait.y) * 0.5;
        float eyeVis = 1.0 - (isLeft ? uEyeHide.x : uEyeHide.y);
        float coverage = eyeVis * (uForm > 0.5 ? formedEye(t).a : texture2D(uEyes, t).a);
        c *= 1.0 - 0.60 * coverage;
      } else if (uEyeMode > 1.5) {
        // Mode 2: shifted (and resized) eyes over the face, only where there is face (premultiplied "over").
        // Mode 4 (eyesOnly): eyes-only premultiplied pass drawn translucently over front bangs (透发眼).
        bool eyesOnly = uEyeMode > 3.5;
        vec2 p = vUV - uEyeShift;
        bool left = p.x < 0.5 * (uEyeAt.x + uEyeAt.y);
        vec2 o = vec2(left ? uEyeAt.x : uEyeAt.y, uEyeAt.z);
        vec2 t = o + (p - o) * vec2(left ? uEyeWide.x : uEyeWide.y, 1.0) / uEyeAt.w;
        bool isPortrait = (uEyeStyle > 1.5 && uEyeStyle < 2.5) || uEyeStyle > 3.5;
        if (!eyesOnly && uPaintFace.x > 0.0) c.rgb = skinPaint(c);
        if (!eyesOnly && isPortrait) {
          vec2 plane = portraitPlane();
          left = plane.x < (uPortrait.x + uPortrait.y) * 0.5;
          vec2 center = vec2(left ? uPortrait.x : uPortrait.y, uPortrait.z);
          float span = max(0.001, uPortrait.y - uPortrait.x);
          if (uPaintFace.x <= 0.0) {
            vec2 shadowUV = vUV - vec2(0.003, 0.011);
            float shadow = texture2D(uFringe, shadowUV, 2.3).a;
            vec2 cheek = (plane - center) / span - vec2(left ? -0.092 : 0.092, 0.32);
            float flush = 1.0 - smoothstep(0.0, 0.34, length(cheek * vec2(0.92, 1.65)));
            float under = smoothstep(0.33, 0.73, (plane.y-center.y)/span);
            c.rgb *= 1.0 - shadow * vec3(0.053, 0.125, 0.105) - under * vec3(0.006, 0.04, 0.045);
            c.rgb = mix(c.rgb, vec3(1.0,0.54,0.60)*c.a, 0.16 * flush);
          }
          t = portraitEyeUV(plane);
          p = vec2(uEyeAt.x, uEyeAt.z) + (plane - uPortrait.xz) * ((uEyeAt.y - uEyeAt.x) / span);
        }
        float eyeVis = 1.0 - (left ? uEyeHide.x : uEyeHide.y);
        vec4 e;
        if (uForm > 0.5) {
          e = formedEye(t) * c.a;
        } else {
          e = texture2D(uEyes, t) * c.a;
          e.rgb = spriteRgb(e, !left);
          if (uEyeStyle > 0.5) e = wuwaEye(e, t, !left, 1.0, 0.0);
        }
        e *= eyeVis;
        if (eyesOnly) {
          c = e;
        } else {
          c.rgb = e.rgb + c.rgb * (1.0 - e.a);
        }
        // Grok-style AI thinking: rotating twin-star orbit ring inside the bean eyes
        // (t is the eye-texture UV the uEyeL / uEyeR geometry lives in).
        if (uChibiFx.y > 0.001 && eyeVis > 0.5 && (!eyesOnly || c.a > 0.01)) {
          vec2 dL = (t - uEyeL.xy) / max(uEyeL.zw, vec2(0.001));
          vec2 dR = (t - uEyeR.xy) / max(uEyeR.zw, vec2(0.001));
          vec2 dEye = (dot(dL, dL) < dot(dR, dR)) ? dL : dR;
          float r = length(dEye);
          if (r < 0.95) {
            float ang = uChibiFx.y * 6.2831853;
            vec2 orb1 = vec2(cos(ang), sin(ang)) * 0.48;
            vec2 orb2 = -orb1;
            float ring = smoothstep(0.10, 0.0, abs(r - 0.48)) * 0.35;
            float dot1 = smoothstep(0.24, 0.02, length(dEye - orb1));
            float dot2 = smoothstep(0.18, 0.02, length(dEye - orb2)) * 0.75;
            float glow = clamp(ring + dot1 + dot2, 0.0, 1.0) * c.a;
            vec3 starCol = mix(uIris, vec3(1.0), 0.72);
            c.rgb = mix(c.rgb, starCol * c.a, glow * 0.85);
            c.rgb = min(c.rgb, vec3(c.a)); // strict premultiplied clamp
          }
        }
        // Optional bashful rosy cheek-bridge flush during shy action (+ chibi blush warmth)
        float shyAmt = uChibiFx.x > 0.0 ? clamp(uEyeExtra.w + uChibiFx.x, 0.0, 1.0) : uEyeExtra.w;
        if (!eyesOnly && shyAmt > 0.005 && c.a > 0.01) {
          float midX = 0.5 * (uEyeAt.x + uEyeAt.y);
          float spanX = max(abs(uEyeAt.y - uEyeAt.x), 0.12);
          float cy = uEyeAt.z + 0.30 * spanX;
          float bL = 1.0 - smoothstep(0.0, 0.42 * spanX, length((p - vec2(uEyeAt.x - 0.12 * spanX, cy)) * vec2(1.0, 1.65)));
          float bR = 1.0 - smoothstep(0.0, 0.42 * spanX, length((p - vec2(uEyeAt.y + 0.12 * spanX, cy)) * vec2(1.0, 1.65)));
          float bM = 1.0 - smoothstep(0.0, 0.52 * spanX, length((p - vec2(midX, cy - 0.05 * spanX)) * vec2(0.85, 2.2)));
          float flush = shyAmt * (1.0 - e.a) * clamp(0.32 * max(bL, bR) + 0.16 * bM, 0.0, 0.36);
          c.rgb = mix(c.rgb, vec3(0.97, 0.56, 0.60) * c.a, flush);
        }
      } else if (uEyeMode > 0.5) {
        vec4 m = texture2D(uEyes, vUV);
        float moved = (uForm > 0.5 ? formedEye(vUV - uEyeShift).a : texture2D(uEyes, vUV - uEyeShift).r) * m.g;
        // Paint the drawn eyes out with skin (they sit on plain skin), then redraw them shifted.
        // The erase area (b) is a little larger than the eyes so no faint rim stays behind.
        float erase = max(clamp(m.r * 3.0, 0.0, 1.0), m.b);
        // Reshaped (closed, ^) eyes leave the whole erased area in view; at small sizes the
        // blurred (mipmapped) drawing smears the old eye past the soft edge of b → erase harder.
        if (uForm > 0.5) erase = clamp(max(m.r * 3.0, m.b * 2.5), 0.0, 1.0);
        c.rgb = mix(c.rgb, uSkin * c.a, erase);
        c.rgb = mix(c.rgb, uIris * c.a, moved);
      }
      if (uSurface.x > 0.5 && uBackPass < 0.5) c.rgb = strandPaint(c);
      if (uBackPass > 0.5) {
        c *= uBackFade;
        if (uShellRim > 0.0) c *= smoothstep(0.0, uShellRim, vRimZ);
      }
      c *= uAlpha;
      if (c.a < uCutoff) discard;
      c.rgb *= uBackPass > 0.5 && !gl_FrontFacing ? vShadeIn : vShade;
      if (uEyeStyle > 0.5) c.rgb = min(c.rgb, vec3(c.a));
      // Starry veil / wing highlight twinkle: spatial-phase shimmer on bright star pixels only.
      if (uChibiFx.z > 0.001 && c.a > 0.05) {
        vec3 unpre = c.rgb / max(c.a, 0.001);
        float luma = dot(unpre, vec3(0.299, 0.587, 0.114));
        if (luma > 0.78) {
          float cellHash = fract(sin(dot(floor(vUV * 96.0), vec2(12.9898, 78.233))) * 43758.5453);
          float pulse = 0.5 + 0.5 * sin(uChibiFx.w * 5.5 + cellHash * 6.2831853);
          float spark = smoothstep(0.78, 0.96, luma) * pulse * uChibiFx.z * 0.42;
          c.rgb += vec3(spark) * c.a;
          c.rgb = min(c.rgb, vec3(c.a)); // strict premultiplied clamp
        }
      }
      gl_FragColor = c;
    }`;

  // The resolved drawing already contains the coverage of every strand and accessory.
  // Only the *additional* coverage of each radius goes into its ring. Opaque paint
  // stays byte-identical and translucent edges remain premultiplied.
  const HALO_VS = `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }`;
  const HALO_FS = `#version 300 es
    precision highp float;
    uniform sampler2D image;
    uniform vec2 pixel, edge;
    out vec4 color;
    // A shared canvas may still hold a larger avatar outside this viewport.
    float alphaAt(vec2 uv) { return texture(image, min(uv, edge)).a; }
    float rim(vec2 uv, vec2 d) {
      vec2 x = vec2(d.x, 0.0), y = vec2(0.0, d.y);
      vec2 a = d * 0.707107, b = vec2(a.x, -a.y);
      return max(max(max(alphaAt(uv+x), alphaAt(uv-x)), max(alphaAt(uv+y), alphaAt(uv-y))),
                 max(max(alphaAt(uv+a), alphaAt(uv-a)), max(alphaAt(uv+b), alphaAt(uv-b))));
    }
    void main() {
      vec2 uv = gl_FragCoord.xy / vec2(textureSize(image, 0));
      vec4 src = texelFetch(image, ivec2(gl_FragCoord.xy), 0);
      if (src.a == 1.0) { color = src; return; }
      float inner = max(src.a, rim(uv, pixel));
      float black = 0.18 * (inner - src.a);
      float white = 0.14 * max(0.0, rim(uv, 2.0 * pixel) - inner);
      color = src + vec4(vec3(white), black + white);
    }`;

  class Renderer {
    constructor(direct = null) {
      this.direct = direct;
      this.canvas = direct?.canvas ?? document.createElement('canvas');
      const options = {
        alpha: true,
        premultipliedAlpha: true,
        // The desktop packs already render at 2x on each axis. A second 4x
        // MSAA resolve on that supersampled surface is pure bandwidth cost.
        antialias: !(direct?.config.supersample >= 2),
        depth: true,
      };
      const gl = this.canvas.getContext('webgl2', options) ||
        this.canvas.getContext('webgl', { ...options, antialias: true });
      if (!gl) throw new Error('bot-avatar: WebGL unavailable');
      this.gl = gl;
      this.meshes = new Map();
      this.textures = new Map();
      this.decoding = new Map();
      this.eyeGeos = new Map();
      this.floatMaps = new Map();
      this.shellMaps = new Map();
      this.active = new Set();
      this.owners = new Map();
      this.frame = 0;
      this.last = 0;
      this.tick = this.tick.bind(this);
      this.lost = gl.isContextLost();
      this.onLoss = event => {
        event.preventDefault();
        this.lost = true;
        for (const av of mounted) {
          if (currentRenderer(av) !== this) continue;
          av.syncActivity();
          // The shared surface already has a 2D copy. A direct drawing buffer
          // is empty until the layers have been uploaded to the restored GL.
          if (this.direct) av.showPoster();
        }
      };
      this.onRestore = () => {
        this.lost = false;
        for (const av of mounted) if (currentRenderer(av) === this) av.syncActivity();
      };
      this.canvas.addEventListener('webglcontextlost', this.onLoss);
      this.canvas.addEventListener('webglcontextrestored', this.onRestore);
    }

    link(vertex, fragment) {
      const gl = this.gl;
      const prog = gl.createProgram();
      const compile = (type, src) => {
        const s = gl.createShader(type);
        try {
          gl.shaderSource(s, src);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
          gl.attachShader(prog, s);
        } finally {
          gl.deleteShader(s);
        }
      };
      try {
        compile(gl.VERTEX_SHADER, vertex);
        compile(gl.FRAGMENT_SHADER, fragment);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      } catch (error) {
        gl.deleteProgram(prog);
        throw error;
      }
      return prog;
    }

    prepare() {
      const gl = this.gl;
      if (this.program) return;
      const prog = this.program = this.link(VS, FS);
      gl.useProgram(prog);
      const U = (name) => gl.getUniformLocation(prog, name);
      this.loc = {
        aPos: gl.getAttribLocation(prog, 'aPos'),
        aUV: gl.getAttribLocation(prog, 'aUV'),
        aNrm: gl.getAttribLocation(prog, 'aNrm'),
        aHang: gl.getAttribLocation(prog, 'aHang'),
        aRoot: gl.getAttribLocation(prog, 'aRoot'),
        uHang: U('uHang'),
        uSwing: U('uSwing'),
        uStraight: U('uStraight'),
        uLockW: U('uLockW'),
        uLockC: U('uLockC'),
        uLockLen: U('uLockLen'),
        uBackPass: U('uBackPass'),
        uBackUV: U('uBackUV'),
        uBackFade: U('uBackFade'),
        uShellRim: U('uShellRim'),
        uLight: U('uLight'),
        uShade: U('uShade'),
        uSmoothShade: U('uSmoothShade'),
        uRot: U('uRot'),
        uPivot: U('uPivot'),
        uSX: U('uSX'),
        uSY: U('uSY'),
        uCam: U('uCam'),
        uScale: U('uScale'),
        uDz: U('uDz'),
        uRamp: U('uRamp'),
        uSide: U('uSide'),
        uFloatK: U('uFloatK'),
        uHeadE: U('uHeadE'),
        uWiden: U('uWiden'),
        uFlatPlane: U('uFlatPlane'),
        uUnlit: U('uUnlit'),
        uJellyX: U('uJellyX'),
        uWingFlap: U('uWingFlap'),
        uFlapAnchor: U('uFlapAnchor'),
        uBackRecess: U('uBackRecess'),
        uNape: U('uNape'),
        uAhoge: U('uAhoge'),
        uAhogeSpan: U('uAhogeSpan'),
        uChibiFx: U('uChibiFx'),
        uCutoff: U('uCutoff'),
        uAlpha: U('uAlpha'),
        uPortrait: U('uPortrait'),
        uPaintFace: U('uPaintFace'),
        uPaintHair: U('uPaintHair'),
        uSurface: U('uSurface'),
        uEyeStyle: U('uEyeStyle'),
        uEyeMode: U('uEyeMode'),
        uEyeShift: U('uEyeShift'),
        uEyeAt: U('uEyeAt'),
        uEyeWide: U('uEyeWide'),
        uEyeLight: U('uEyeLight'),
        uEyeTintL: U('uEyeTintL'),
        uEyeTintR: U('uEyeTintR'),
        uEyeHide: U('uEyeHide'),
        uIris: U('uIris'),
        uSkin: U('uSkin'),
        uMove: U('uMove'),
        uRoll: U('uRoll'),
        uBody: U('uBody'),
        uAnchor: U('uAnchor'),
        uForm: U('uForm'),
        uFormK: U('uFormK'),
        uEyeExtra: U('uEyeExtra'),
        uEyeL: U('uEyeL'),
        uEyeR: U('uEyeR'),
        uEyeColL: U('uEyeColL'),
        uEyeColR: U('uEyeColR'),
        uPx: U('uPx'),
        uShellOn: U('uShellOn'),
        uShellR: U('uShellR'),
        uShellHead: U('uShellHead'),
        uShellCam: U('uShellCam'),
        uShellFx: U('uShellFx'),
      };
      gl.enableVertexAttribArray(this.loc.aPos);
      gl.enableVertexAttribArray(this.loc.aUV);
      gl.enableVertexAttribArray(this.loc.aNrm);
      gl.enableVertexAttribArray(this.loc.aHang);
      gl.enableVertexAttribArray(this.loc.aRoot);
      gl.uniform1i(U('uTex'), 0);
      gl.uniform1i(U('uEyes'), 1);
      gl.uniform1i(U('uFloat'), 2);
      gl.uniform3f(U('uFloatK'), 0, 0, 1);
      gl.uniform1i(U('uShellMap'), 3);
      gl.uniform1i(U('uFringe'), 4);
      gl.uniform1f(U('uShellOn'), 0);
      gl.uniform1f(U('uShellRim'), 0);
      gl.uniform1f(U('uFlatPlane'), 0);
      gl.uniform1f(U('uUnlit'), 0);
      gl.uniform1f(U('uJellyX'), 1);
      gl.uniform1f(U('uWingFlap'), 0);
      gl.uniform2f(U('uFlapAnchor'), 0.38, 0.42);
      gl.uniform4f(U('uBackRecess'), 0, 0, 0, 0);
      gl.uniform4f(U('uAhoge'), 0.5, 0.25, 0, 0);
      gl.uniform1f(U('uAhogeSpan'), 0);
      gl.uniform4f(U('uChibiFx'), 0, 0, 0, 0);
      gl.uniform1f(U('uSmoothShade'), 0);
      gl.uniform1f(U('uAlpha'), 1);
      gl.uniform1f(U('uEyeStyle'), 0);
      gl.uniform2f(U('uEyeHide'), 0, 0);
      gl.uniform4f(U('uEyeExtra'), 0, 0, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.SCISSOR_TEST);
    }

    // Copy only the current viewport on the GPU. One texture per renderer
    // serves all rigs without changing their projection or reading pixels back.
    compositeHalo(av) {
      const gl = this.gl;
      if (!gl.texStorage2D || !av.haloEnabled) return;
      if (!this.halo) {
        const program = this.link(HALO_VS, HALO_FS);
        this.halo = { program, texture: gl.createTexture(),
          pixel: gl.getUniformLocation(program, 'pixel'), edge: gl.getUniformLocation(program, 'edge') };
      }
      const halo = this.halo;
      const { width: w, height: h } = av.canvas;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, halo.texture);
      if (halo.width !== this.canvas.width || halo.height !== this.canvas.height) {
        halo.width = this.canvas.width;
        halo.height = this.canvas.height;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, halo.width, halo.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
      gl.useProgram(halo.program);
      gl.uniform2f(halo.pixel, av.pixelsPerCss / halo.width, av.pixelsPerCss / halo.height);
      gl.uniform2f(halo.edge, (w - .5) / halo.width, (h - .5) / halo.height);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.useProgram(this.program);
    }

    releaseHalo() {
      if (!this.halo) return;
      if (!this.lost) {
        this.gl.deleteTexture(this.halo.texture);
        this.gl.deleteProgram(this.halo.program);
      }
      this.halo = null;
    }

    mesh(rigName, back = false) {
      const key = back ? `${rigName}|back` : rigName;
      let m = this.meshes.get(key);
      if (m) return m;
      const gl = this.gl;
      const data = back ? buildBackMesh(rigs[rigName]) : buildMesh(rigs[rigName]);
      const buf = (target, arr) => {
        const b = gl.createBuffer();
        gl.bindBuffer(target, b);
        gl.bufferData(target, arr, gl.STATIC_DRAW);
        return b;
      };
      m = {
        pos: buf(gl.ARRAY_BUFFER, data.pos),
        uv: buf(gl.ARRAY_BUFFER, data.uv),
        nrm: buf(gl.ARRAY_BUFFER, data.nrm),
        hang: buf(gl.ARRAY_BUFFER, data.hang),
        root: buf(gl.ARRAY_BUFFER, data.root),
        idx: buf(gl.ELEMENT_ARRAY_BUFFER, data.idx),
        count: data.idx.length,
      };
      this.meshes.set(key, m);
      return m;
    }

    // Drop the meshes of a rig whose geometry changed (they're rebuilt on the next draw).
    forget(rigName) {
      for (const key of [rigName, `${rigName}|back`]) {
        const m = this.meshes.get(key);
        if (!m) continue;
        if (!this.lost) for (const b of [m.pos, m.uv, m.nrm, m.hang, m.root, m.idx]) this.gl.deleteBuffer(b);
        this.meshes.delete(key);
      }
    }

    // Geometry and texture upload share a single decode per layer.
    async withImage(src, consume) {
      let job = this.decoding.get(src);
      if (!job) {
        job = {};
        const img = new Image();
        job.ready = new Promise((resolve, reject) => {
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('bot-avatar: failed to load ' + src.slice(0, 64)));
          job.cancel = () => {
            job.retired = true;
            img.onload = img.onerror = null;
            img.removeAttribute('src');
            resolve(null);
          };
          img.src = src;
        });
        this.decoding.set(src, job);
      }
      try {
        const image = await job.ready;
        // A late decode must never upload to a replacement context or rig.
        if (job.retired || !this.program || this.lost || this.gl.isContextLost()) return null;
        return consume(image);
      } finally {
        if (this.decoding.get(src) === job) this.decoding.delete(src);
      }
    }

    // Only mounted, visible consumers own GPU data. The pack registry can
    // outlive them. Count pending uploads too, including shared derived maps.
    retain(av, resources) {
      const previous = this.owners.get(av);
      if (resources) this.owners.set(av, { id: av.rigName, resources });
      else this.owners.delete(av);
      if (!previous) return;
      const used = new Set();
      let keepMesh = false;
      for (const owner of this.owners.values()) {
        if (owner.id === previous.id) keepMesh = true;
        for (const item of owner.resources) used.add(item);
      }
      if (!keepMesh) this.forget(previous.id);
      for (const cache of [this.textures, this.shellMaps, this.floatMaps, this.eyeGeos]) {
        for (const [key, item] of cache) {
          if (used.has(item)) continue;
          cache.delete(key);
          if (cache === this.textures && this.decoding.has(key)) {
            this.decoding.get(key).cancel();
            this.decoding.delete(key);
          }
          if (cache !== this.eyeGeos && !this.lost) {
            item.then(tex => { if (tex && !this.gl.isContextLost()) this.gl.deleteTexture(tex); }, () => {});
          }
        }
      }
      if (!this.owners.size && this.program) {
        this.releaseHalo();
        if (!this.lost) {
          this.gl.useProgram(null);
          this.gl.deleteProgram(this.program);
        }
        this.program = this.loc = null;
      }
    }

    dispose() {
      this.releaseHalo();
      this.canvas.removeEventListener('webglcontextlost', this.onLoss);
      this.canvas.removeEventListener('webglcontextrestored', this.onRestore);
      // A direct canvas can be reattached and the host listens for real GPU
      // failures on it. Only explicitly lose our private offscreen context.
      this.canvas.width = this.canvas.height = 1;
      if (!this.direct && !this.lost) this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    // Resolves to a GL texture; shared between avatars with the same src.
    texture(src) {
      let t = this.textures.get(src);
      if (t) return t;
      t = this.withImage(src, img => {
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        const pot = (x) => (x & (x - 1)) === 0;
        if (pot(img.width) && pot(img.height)) {
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        } else {
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tex;
      });
      this.textures.set(src, t);
      t.catch(() => {
        if (this.textures.get(src) === t) this.textures.delete(src);
      });
      return t;
    }

    // The back shell's outline map for this back layer and head (see measureShellMap), as a
    // mipmapped SHELL_MAP × 1 texture; null if the image can't be read back (then the shell
    // falls back to a scaled-down lookup, rig.backShell.uv).
    shellMap(src, rig) {
      const key = `${JSON.stringify([rig.head, rig.bumps ?? null, rig.backDepth ?? null, rig.faceWidth ?? 1])}|${src}`;
      let t = this.shellMaps.get(key);
      if (t) return t;
      t = this.withImage(src, img => {
        const map = measureShellMap(img, rig);
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHELL_MAP, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, map);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); // angle wraps around
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.activeTexture(gl.TEXTURE0);
        return tex;
      }).catch(() => null);
      this.shellMaps.set(key, t);
      return t;
    }

    // Where the eyes are in an eye layer, for the expressions: per eye the center and half
    // size (uv), plus their color (sprite). Mask mode reads the coverage (R), sprite the
    // alpha. Measured once per layer on a small copy; null if there's nothing to find (or the
    // image can't be read back).
    eyeGeometry(src, mode) {
      const key = `${mode}|${src}`;
      let g = this.eyeGeos.get(key);
      if (g) return g;
      g = this.withImage(src, img => {
        return measureEyes(img, mode);
      }).catch(() => null);
      this.eyeGeos.set(key, g);
      return g;
    }

    // Front hair float map: where the hair lies over the face (1) vs. over the hair mass (0),
    // from the face layer's alpha blurred by `blur` (UV). Used for the front hair's depth:
    // hair over hair stays in the back hair's plane (one continuous surface), only what hangs
    // over the face floats. Small LUMINANCE texture; null if it can't be built.
    floatMap(src, blur) {
      const key = `${blur}|${src}`;
      let t = this.floatMaps.get(key);
      if (t) return t;
      t = this.withImage(src, img => {
        const N = 128;
        const cv = document.createElement('canvas');
        cv.width = cv.height = N;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(img, 0, 0, N, N);
        const px = cx.getImageData(0, 0, N, N).data;
        cv.width = 0;
        let a = new Float32Array(N * N);
        for (let i = 0; i < N * N; i++) a[i] = px[i * 4 + 3] / 255;
        // separable box blur ×3 ≈ gaussian
        const r = Math.max(1, Math.round(blur * N));
        const pass = (src2, horiz) => {
          const out = new Float32Array(N * N);
          for (let y = 0; y < N; y++)
            for (let x = 0; x < N; x++) {
              let s2 = 0;
              for (let d = -r; d <= r; d++) {
                const xx = Math.min(N - 1, Math.max(0, (horiz ? x : y) + d));
                s2 += horiz ? src2[y * N + xx] : src2[xx * N + x];
              }
              out[y * N + x] = s2 / (2 * r + 1);
            }
          return out;
        };
        for (let k = 0; k < 3; k++) a = pass(pass(a, true), false);
        const bytes = new Uint8Array(N * N);
        for (let i = 0; i < N * N; i++) bytes[i] = Math.round(Math.min(1, a[i]) * 255);
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, N, N, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.activeTexture(gl.TEXTURE0);
        return tex;
      }).catch(() => null);
      this.floatMaps.set(key, t);
      return t;
    }

    draw(av, halo = true) {
      const { gl, loc } = this;
      const w = av.canvas.width;
      const h = av.canvas.height;
      if (!w || !h || !av.tex || av.inactive || !this.program || this.lost || gl.isContextLost()) return;
      if (this.canvas.width < w || this.canvas.height < h) {
        this.canvas.width = Math.max(this.canvas.width, w);
        this.canvas.height = Math.max(this.canvas.height, h);
      }
      const rig = av.config;
      const m = this.mesh(av.rigName);

      gl.viewport(0, 0, w, h);
      gl.scissor(0, 0, w, h);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const bind = (mm) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, mm.pos);
        gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, mm.uv);
        gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, mm.nrm);
        gl.vertexAttribPointer(loc.aNrm, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, mm.hang);
        gl.vertexAttribPointer(loc.aHang, 1, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, mm.root);
        gl.vertexAttribPointer(loc.aRoot, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
      };
      bind(m);
      gl.uniform1f(loc.uBackPass, 0);
      gl.uniform1f(loc.uFlatPlane, 0);
      gl.uniform1f(loc.uUnlit, 0);
      gl.uniform1f(loc.uJellyX, 1);
      gl.uniform1f(loc.uWingFlap, 0);
      gl.uniform4f(loc.uChibiFx, 0, 0, 0, 0);
      gl.uniform1f(loc.uAlpha, 1);
      gl.uniform1f(loc.uHang, 0);
      gl.uniform3f(loc.uRamp, 0, 0, 0);
      gl.uniform3f(loc.uSide, 0, 0, 0);
      gl.uniform3f(loc.uFloatK, 0, 0, 1);
      gl.uniform1f(loc.uShellOn, 0);
      const fx = av.fx;
      const [yaw, motionPitch] = av.headPose();
      // Breathing is a sampled whole-head pose, not a fresh pointer impulse.
      // Including it in the spring targets keeps the idle renderer awake.
      const pitch = clamp(motionPitch + (fx.breathPitch || 0),
        [rig.headPitch[0] - ACTION_MARGIN, rig.headPitch[1] + ACTION_MARGIN]);
      const lk = rig.locks;
      // swing angle from how far the locks trail the head, softly capped at maxSwing
      const swing = lk?.maxSwing > 0
        ? lk.maxSwing * Math.tanh(((av.lockYaw - yaw) * DEG * lk.swing + av.breeze) / lk.maxSwing) : 0;
      gl.uniform1f(loc.uSwing, swing);
      // Always set the entire uniform. A shared program can render a
      // separate classic (non-illustrated) character on the very next draw.
      if (rig.backRecess?.joined && lk?.maxSwing > 0 && !av.still) {
        const tip = lk.maxSwing * Math.tanh((av.napeYaw - yaw) * DEG * lk.swing / lk.maxSwing);
        const bob = 0.033 * Math.tanh((av.napePitch - motionPitch) * 0.07);
        const tilt = (av.breeze || 0) * 0.52 - (fx.roll || 0) * DEG * 0.55;
        gl.uniform4f(loc.uNape, swing * 0.52 + tilt, tip * 0.76 + tilt, bob, (tip - swing) * 0.60);
      } else {
        gl.uniform4f(loc.uNape, 0, 0, 0, 0);
      }
      gl.uniform3fv(loc.uStraight, lk?.straighten ?? [0.5, 1, 0]);
      gl.uniform3fv(loc.uLockW, lk?.width ?? [1, 0, 1]);
      gl.uniform1f(loc.uLockC, lk?.center ?? 0);
      gl.uniform1f(loc.uLockLen, lk?.length ?? 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, av.eyesTex);

      const rot = headMatrix(rig, yaw, pitch);
      const [sx, sy] = outlineStretch(rig, rot);
      const fill = rig.outlineFill ?? 1;
      sx[2] *= fill;
      sx[3] *= fill;
      sy[2] *= fill;
      sy[3] *= fill;
      gl.uniformMatrix3fv(loc.uRot, false, toColumnMajor(rot));
      gl.uniform4fv(loc.uSX, sx);
      gl.uniform4fv(loc.uSY, sy);
      gl.uniform3f(loc.uPivot, rig.head.x - 0.5, 0.5 - rig.head.y, 0);
      gl.uniform4f(loc.uHeadE, rig.head.x - 0.5, 0.5 - rig.head.y, rig.head.rx, rig.head.ry);
      const wide = widenOf(rig);
      gl.uniform4f(loc.uWiden, wide ? wide.k : 0, wide ? wide.a : 0, wide ? wide.b : 1, rig.head.x - 0.5);
      gl.uniform1f(loc.uCam, rig.camera ?? 4);
      gl.uniform1f(loc.uScale, (2 * zoomOf(rig)) / (1 + 2 * bleedOf(rig)));
      const L = rig.light ?? [-0.35, 0.55, 0.76];
      const ll = Math.hypot(...L) || 1;
      gl.uniform3f(loc.uLight, L[0] / ll, L[1] / ll, L[2] / ll);
      gl.uniform1f(loc.uShade, rig.shade ?? 0);
      gl.uniform1f(loc.uSmoothShade, rig.smoothShade ? 1 : 0);
      // Actions: head tilt, hop, squash (volume-keeping: wider when squashed).
      // Mouthless jelly rides the same volume-keeping pipeline: vertical × (1 + jelly),
      // horizontal ÷ sqrt(1 + jelly) about the pivot (uJellyX) — identity at jelly = 0.
      const jelly = av.jelly || 0;
      const jellyActive = Math.abs(jelly) > 1e-4;
      const roll = fx.roll - (rig.portrait && !av.still ? 0.14 * yaw : 0);
      const moving = roll !== 0 || fx.x !== 0 || fx.y !== 0 || fx.sy !== 0 || jellyActive;
      const ra = moving ? roll * DEG : 0;
      const squash = Math.max(0.5, 1 + fx.sy);
      gl.uniform1f(loc.uMove, moving ? 1 : 0);
      gl.uniform3f(loc.uRoll, Math.cos(ra), Math.sin(ra), ra);
      gl.uniform4f(loc.uBody, fx.x, fx.y, 1 / Math.sqrt(squash), squash * (1 + jelly));
      gl.uniform1f(loc.uJellyX, jellyActive ? 1 / Math.sqrt(Math.max(0.5, 1 + jelly)) : 1);
      gl.uniform2f(loc.uAnchor, rig.head.x - 0.5, 0.5 - (rig.head.y + rig.head.ry));
      const eyes = av.eyesTex && rig.eyes;
      const eyeX = av.eyeShiftX();
      const eyeMode = !eyes ? 0 : rig.eyes.mode === 'sprite' ? 2 : 1;
      // Expressions reshape the eyes (needs their measured size, see eyeGeometry()).
      const geo = eyes && av.eyeGeo;
      const hasExtraEye = (fx.wink || 0) > 0.001 || (fx.star || 0) > 0.001 || (fx.squeeze || 0) > 0.001 || (fx.shy || 0) > 0.001;
      const form = !!geo && (fx.lid < 0.999 || fx.bend > 0.001 || fx.cut > 0.001 || (fx.wink || 0) > 0.001 || (fx.squeeze || 0) > 0.001);
      const eyeStyle = av.getAttribute('eye-style') || rig.eyes?.style || 'solid';
      const paintedEyes = eyeMode === 2 && !!geo && rig.eyes?.painted === true;
      const wuwaEyes = eyeMode === 2 && !!geo && (paintedEyes || eyeStyle === 'wuwa' || (fx.star || 0) > 0.001);
      // Grok-style thinking star-orbit bean eyes need the measured eye geometry too.
      const thinking = av.thinkingEyes();
      gl.uniform1f(loc.uForm, form ? 1 : 0);
      const portrait = wuwaEyes && eyes.at && av.hairTex && rig.portrait;
      const ink = paintedEyes && eyes.at && av.hairTex && rig.illustration;
      const finish = Array.isArray(ink?.face) && Array.isArray(ink?.hair) &&
        ink.face.length === 4 && ink.hair.length === 4 &&
        ink.face.every(Number.isFinite) && ink.hair.every(Number.isFinite);
      if (finish) {
        gl.uniform4fv(loc.uPaintFace, ink.face);
        gl.uniform4fv(loc.uPaintHair, ink.hair);
      } else {
        gl.uniform4f(loc.uPaintFace, 0, 0, 0, 0);
      }
      const turn = Math.sin(yaw * DEG);
      const nod = Math.sin(pitch * DEG);
      gl.uniform1f(loc.uEyeStyle, paintedEyes ? (portrait ? 4 : 3) : (portrait ? 2 : wuwaEyes ? 1 : 0));
      if (portrait || finish) {
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, av.hairTex);
        gl.activeTexture(gl.TEXTURE0);
      }
      if (portrait) {
        // Project a single binocular baseline before roll and squash. Curvature of
        // the relief still moves the face, but cannot shear or pinch the irises.
        const [l, r, v] = eyes.irisFraction ? [geo.L[0],geo.R[0],eyes.at[2]] : eyes.at;
        const h = rig.head;
        const mid = (l + r) * 0.5;
        const x = mid + turn * h.depth * portrait.depth + eyeX * 0.82;
        const y = v - portrait.lift + nod * h.depth * 0.63 + av.ey * 0.82;
        const half = (r - l) * 0.5 * portrait.spacing * (rig.faceWidth ?? 1) * (1 - 0.65 * turn * turn);
        gl.uniform4f(loc.uPortrait, x - half, x + half, y, turn);
      }
      gl.uniform4f(
        loc.uEyeExtra,
        hasExtraEye ? Math.max(0, Math.min(1, fx.wink || 0)) : 0,
        hasExtraEye ? Math.max(0, Math.min(1.2, fx.star || 0)) : 0,
        hasExtraEye ? Math.max(0, Math.min(1, fx.squeeze || 0)) : 0,
        hasExtraEye ? Math.max(0, Math.min(1, fx.shy || 0)) : 0,
      );
      const lights = eyeMode === 2 ? eyeLights(rig.eyes) : [1, 1];
      const tints = eyeMode === 2 ? eyeTints(rig.eyes) : [null, null];
      if (form || wuwaEyes || thinking) {
        const size = eyeMode === 2 && rig.eyes.at ? rig.eyes.scale || 1 : 1;
        gl.uniform4fv(loc.uEyeL, geo.L);
        gl.uniform4fv(loc.uEyeR, geo.R);
        gl.uniform1f(loc.uPx, (1 + 2 * bleedOf(rig)) / w / size / zoomOf(rig));
      }
      if (thinking) {
        // uIris is otherwise only bound in mask mode; the thinking ring mixes toward it.
        const ic = geo.colors?.[0] || rig.eyes?.iris || [120, 160, 255];
        gl.uniform3f(loc.uIris, ic[0] / 255, ic[1] / 255, ic[2] / 255);
      }
      if (form) {
        // per eye: the tint, else its own color (sprite) or the iris color (mask), scaled by light
        const col = (k) =>
          tints[k] ? tints[k].map((c) => c / 255) : (eyeMode === 2 ? geo.colors[k] : rig.eyes.iris.map((c) => c / 255)).map((c) => Math.min(1, c * lights[k]));
        gl.uniform3f(loc.uFormK, Math.max(0, fx.lid), clamp(fx.bend, [0, 1.3]), clamp(fx.cut, [0, 1.2]));
        gl.uniform3fv(loc.uEyeColL, col(0));
        gl.uniform3fv(loc.uEyeColR, col(1));
      }
      gl.uniform2f(loc.uEyeHide, 0, 0);
      if (eyes) {
        const hid = rig.eyes.hidden;
        gl.uniform2f(loc.uEyeHide, hid?.[0] ? 1 : 0, hid?.[1] ? 1 : 0);
        gl.uniform2f(loc.uEyeShift, eyeX, av.ey);
        if (eyeMode === 2) {
          const at = rig.eyes.at;
          gl.uniform4f(loc.uEyeAt, at?.[0] ?? 0.5, at?.[1] ?? 0.5, at?.[2] ?? 0.5, at ? rig.eyes.scale || 1 : 1);
          const slope = (u) => (wide ? widenSlope(wide, u - rig.head.x) : 1);
          gl.uniform2f(loc.uEyeWide, slope(at?.[0] ?? 0.5), slope(at?.[1] ?? 0.5));
          gl.uniform2f(loc.uEyeLight, lights[0], lights[1]);
          for (const [k, u] of [[0, loc.uEyeTintL], [1, loc.uEyeTintR]]) {
            const t = tints[k];
            gl.uniform4f(u, (t?.[0] ?? 0) / 255, (t?.[1] ?? 0) / 255, (t?.[2] ?? 0) / 255, t ? 1 : 0);
          }
        }
        if (eyeMode === 1) {
          gl.uniform3fv(loc.uIris, rig.eyes.iris.map((c) => c / 255));
          gl.uniform3fv(loc.uSkin, rig.eyes.skin.map((c) => c / 255));
        }
      }
      const layer = (tex, dz, withEyes) => {
        const surface = !finish || tex === av.tex ? 0 :
          tex === av.backTex ? 1 : tex === av.hairTex || tex === av.ahogeTex ? 2 :
          tex === av.backExtraTex && rig.backExtra?.unlit !== false ? 0 : 3;
        gl.uniform3f(loc.uSurface, surface, turn, nod);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1f(loc.uDz, dz);
        gl.uniform1f(loc.uEyeMode, withEyes ? eyeMode : 0);
      };

      // A single rigid hat may be split for draw order. Both passes must project
      // the same seam; a plane for the lining would slide against the curved brim.
      const setCrownDepth = () => {
        const fe = rig.frontExtra;
        const side = fe?.side ?? rig.hairSide;
        if (side) gl.uniform3f(loc.uSide, side[0], side[1], rig.backDepth ?? -0.08);
        const r = fe?.ramp ?? rig.hairRamp ?? [0.25, 0.55];
        gl.uniform1f(loc.uHang, 0);
        gl.uniform3f(loc.uRamp, r[0], r[1], rig.backDepth ?? -0.08);
      };

      // Stage 1: other back extras keep their independent plane and motion.
      if (av.backExtraTex) {
        const be = rig.backExtra;
        const paired = be?.matchFront && av.frontExtraTex && rig.frontExtra?.mode === 'crown';
        const lagYaw = !paired && be?.lag > 0 ? yaw + (av.backExtraYaw - yaw) * Math.min(1, be.lag / 0.15) : yaw;
        const beRot = lagYaw === yaw ? rot : headMatrix(rig, lagYaw, pitch);
        if (beRot !== rot) {
          const [bsx, bsy] = outlineStretch(rig, beRot);
          bsx[2] *= fill;
          bsx[3] *= fill;
          bsy[2] *= fill;
          bsy[3] *= fill;
          gl.uniformMatrix3fv(loc.uRot, false, toColumnMajor(beRot));
          gl.uniform4fv(loc.uSX, bsx);
          gl.uniform4fv(loc.uSY, bsy);
        }
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.uniform1f(loc.uCutoff, 0.002);
        if (paired) setCrownDepth();
        else gl.uniform1f(loc.uFlatPlane, 1);
        gl.uniform1f(loc.uUnlit, be?.unlit === false ? 0 : 1);
        // Bounded wing micro-flap + starry twinkle while the afterglow energy lasts.
        const flapE = paired ? 0 : av.flapEnergy || 0;
        if (flapE > 1e-3) {
          gl.uniform1f(loc.uWingFlap, Math.sin((av.fxClock || 0) * 11.0) * flapE);
          gl.uniform4f(loc.uChibiFx, 0, 0, av.twinkleEnergy || 0, av.fxClock || 0);
        }
        layer(av.backExtraTex, paired ? rig.frontExtraDepth ?? 0.085 : rig.backExtraDepth ?? -0.14, false);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
        if (paired) {
          gl.uniform3f(loc.uRamp, 0, 0, 0);
          gl.uniform3f(loc.uSide, 0, 0, 0);
        }
        gl.uniform1f(loc.uWingFlap, 0);
        gl.uniform4f(loc.uChibiFx, 0, 0, 0, 0);
        gl.uniform1f(loc.uFlatPlane, 0);
        gl.uniform1f(loc.uUnlit, 0);
        if (beRot !== rot) {
          gl.uniformMatrix3fv(loc.uRot, false, toColumnMajor(rot));
          gl.uniform4fv(loc.uSX, sx);
          gl.uniform4fv(loc.uSY, sy);
        }
      }

      // Back hair (+ bun): sits behind the face, so it drifts the other way when she turns
      // and the face slides across it. Painted first, no depth.
      if (av.backTex) {
        if (rig.backShell) {
          // First the back of the skull, with the same hair. Only its rim ever shows: on the
          // side turning away, where the front shrinks, it keeps the outline round. Depth-
          // tested against itself (the part folding toward the viewer wins), then cleared.
          const bm = this.mesh(av.rigName, true);
          bind(bm);
          // measured for this head; a redefined rig falls back until its own map is in
          const map = av.shellMap && av.shellMapFor === rig.head ? av.shellMap : null;
          if (map) {
            gl.activeTexture(gl.TEXTURE3);
            gl.bindTexture(gl.TEXTURE_2D, map);
            gl.uniformMatrix3fv(loc.uShellR, false, toColumnMajor(rot));
            // (on screen: with rig.faceWidth the head is wider, see measureShellMap)
            const rxw = wide ? widenX(wide, rig.head.rx) : rig.head.rx;
            gl.uniform4f(loc.uShellHead, rig.head.x - 0.5, 0.5 - rig.head.y, rxw, rig.head.ry);
            gl.uniform1f(loc.uShellCam, rig.camera ?? 4);
            gl.uniform2f(loc.uShellFx, rig.backShell.fade ?? SHELL_FADE, rig.backShell.flow ?? SHELL_FLOW);
          }
          gl.uniform1f(loc.uShellOn, map ? 1 : 0);
          layer(av.backTex, 0, false);
          gl.uniform1f(loc.uBackPass, 1);
          gl.uniform3f(loc.uBackUV, rig.head.x, rig.head.y, rig.backShell.uv ?? 1);
          // Hidden at the drawn pose (the drawing is shown exactly as drawn there), so fade
          // it in over the first few degrees of turning.
          const turned = Math.acos(Math.min(1, Math.max(-1, (rot[0] + rot[4] + rot[8] - 1) / 2))) / DEG;
          gl.uniform1f(loc.uBackFade, smoothstep(0, 0.08, turned));
          gl.uniform1f(loc.uShellRim, rig.backShell.rimFeather ?? 0);
          gl.enable(gl.DEPTH_TEST);
          gl.depthMask(true);
          gl.depthFunc(gl.LESS);
          gl.colorMask(false, false, false, false);
          gl.uniform1f(loc.uCutoff, 0.5);
          gl.drawElements(gl.TRIANGLES, bm.count, gl.UNSIGNED_SHORT, 0);
          gl.colorMask(true, true, true, true);
          gl.depthMask(false);
          gl.depthFunc(gl.LEQUAL);
          gl.uniform1f(loc.uCutoff, 0.002);
          gl.drawElements(gl.TRIANGLES, bm.count, gl.UNSIGNED_SHORT, 0);
          gl.depthMask(true);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          gl.uniform1f(loc.uBackPass, 0);
          gl.uniform1f(loc.uShellOn, 0);
          gl.uniform1f(loc.uShellRim, 0);
          bind(m);
        }
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.uniform1f(loc.uCutoff, 0.002);
        const useBackRecess =
          rig.backRecess !== false &&
          (rig.backRecess || rig.eyes?.style === 'wuwa' || rig.backExtra || rig.frontExtra || rig.ahoge || rig.smoothShade);
        if (useBackRecess) {
          const br = typeof rig.backRecess === 'object' ? rig.backRecess : null;
          const v0 = br?.from ?? rig.head.y - 0.14 * rig.head.ry;
          const v1 = br?.to ?? rig.head.y + 0.28 * rig.head.ry;
          const tz = br?.z ?? -0.24 * rig.head.rx;
          gl.uniform4f(loc.uBackRecess, v0, v1, tz, br?.joined ? 1 : 0);
        }
        layer(av.backTex, rig.backDepth ?? -0.08, false);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
        if (useBackRecess) gl.uniform4f(loc.uBackRecess, 0, 0, 0, 0);
      }

      // Helper for optional independent spring-physics ahoge (呆毛) layer.
      const drawAhoge = () => {
        if (!av.ahogeTex) return;
        const ah = rig.ahoge || {};
        const piv = ah.pivot || [rig.head.x, Math.max(0.08, rig.head.y - rig.head.ry * 0.92)];
        const span = ah.span ?? 0.14;
        const maxAng = finite(ah.maxAngle, 0.45);
        // Compress the last few degrees instead of pinning the tip against a hard stop.
        const sway = (yaw - av.ahogeYaw) * DEG * (ah.sway ?? 1.85) - fx.roll * DEG * 0.45;
        const angle = maxAng > 0 ? maxAng * Math.tanh(sway / maxAng) : 0;
        const lift = (motionPitch - av.ahogePitch) * DEG * (ah.bob ?? 1.5) + jelly * 1.4 + av.breeze * .36;
        const bob = 0.32 * Math.tanh(lift / 0.32);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.uniform1f(loc.uCutoff, 0.002);
        gl.uniform4f(loc.uAhoge, piv[0], piv[1], angle, bob);
        gl.uniform1f(loc.uAhogeSpan, span);
        // The strand may cross the band in front but share the crown's root depth.
        layer(av.ahogeTex, ah.depth ?? (ah.behindHair || ah.matchCrown ? rig.backDepth ?? -0.04 : rig.hairDepth ?? 0.03), false);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
        gl.uniform4f(loc.uAhoge, 0.5, 0.25, 0, 0);
        gl.uniform1f(loc.uAhogeSpan, 0);
      };

      // Main layer (face, or the whole head without a back layer).
      // Pass 1: depth only, from its solid part. Whatever folds behind the front of the
      // head when it turns is then hidden in pass 2.
      if (rig.faceShade != null) gl.uniform1f(loc.uShade, rig.faceShade);
      // Chibi face pass: blush warmth + thinking star-orbit phase (zeros = strict identity).
      gl.uniform4f(loc.uChibiFx, av.blushBoost || 0, thinking ? (av.fxClock || 0) * 0.85 + 0.01 : 0, 0, 0);
      // Portrait shading only changes RGB. Skip eye and fringe samples in the depth pass.
      layer(av.tex, 0, eyes && !portrait);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
      gl.colorMask(false, false, false, false);
      gl.uniform1f(loc.uCutoff, 0.5);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);

      // Pass 2: color with soft (antialiased) edges, no depth writes.
      if (portrait) gl.uniform1f(loc.uEyeMode, eyeMode);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      gl.uniform1f(loc.uCutoff, 0.002);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
      if (rig.faceShade != null) gl.uniform1f(loc.uShade, rig.shade ?? 0);
      gl.uniform4f(loc.uChibiFx, 0, 0, 0, 0);

      // Back-sourced ahoge sprouts behind the front-hair crown contour so its tucked root stays hidden.
      if (av.ahogeTex && rig.ahoge?.behindHair) drawAhoge();

      // Front hair, floating in front of the head so it slides over the forehead / cheeks
      // when the head turns. Always on top.
      if (av.hairTex) {
        gl.disable(gl.DEPTH_TEST);
        layer(av.hairTex, rig.hairDepth ?? 0.05, false);
        if (portrait) gl.uniform1f(loc.uEyeMode, 3);
        if (rig.hairRamp) gl.uniform3f(loc.uRamp, rig.hairRamp[0], rig.hairRamp[1], rig.backDepth ?? -0.08);
        if (rig.hairSide) gl.uniform3f(loc.uSide, rig.hairSide[0], rig.hairSide[1], rig.backDepth ?? -0.08);
        const fm = rig.hairFloat && av.floatTex;
        if (fm) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, fm);
          gl.activeTexture(gl.TEXTURE0);
          gl.uniform3f(loc.uFloatK, 1, rig.hairFloat[1], rig.hairFloat[2]);
          if (!rig.hairRamp) gl.uniform3f(loc.uRamp, 1, 0, rig.backDepth ?? -0.08);
        }
        gl.uniform1f(loc.uHang, 1);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
        gl.uniform1f(loc.uHang, 0);
        gl.uniform3f(loc.uRamp, 0, 0, 0);
        gl.uniform3f(loc.uSide, 0, 0, 0);
        gl.uniform3f(loc.uFloatK, 0, 0, 1);
      }

      // Stage 5.5: through-hair eyes (透发眼) — translucent eye pass over front bangs on the face
      // mesh (dz=0, Stage 4 depth test) so gaze, blink, wink, starry & dizzy align 1:1 with the face eyes.
      const throughHair =
        !portrait && eyeMode === 2 && av.hairTex && Number(rig.eyes?.throughHair) > 0
          ? Math.max(0, Math.min(1, Number(rig.eyes.throughHair)))
          : 0;
      if (throughHair > 0) {
        if (rig.faceShade != null) gl.uniform1f(loc.uShade, rig.faceShade);
        gl.uniform4f(loc.uChibiFx, 0, thinking ? (av.fxClock || 0) * 0.85 + 0.01 : 0, 0, 0);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.depthFunc(gl.LEQUAL);
        gl.uniform1f(loc.uCutoff, 0.002);
        gl.uniform1f(loc.uAlpha, throughHair);
        gl.uniform3f(loc.uSurface, 0, turn, nod);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, av.tex);
        gl.uniform1f(loc.uDz, 0);
        gl.uniform1f(loc.uEyeMode, 4);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
        gl.uniform1f(loc.uAlpha, 1);
        gl.uniform1f(loc.uEyeMode, 0);
        gl.uniform4f(loc.uChibiFx, 0, 0, 0, 0);
        if (rig.faceShade != null) gl.uniform1f(loc.uShade, rig.shade ?? 0);
        gl.disable(gl.DEPTH_TEST);
      }

      // Stage 6: frontExtra (translucent veil or anchored crown/horns/ornaments) over front hair.
      if (av.frontExtraTex) {
        const fe = rig.frontExtra;
        const isVeil = fe?.mode === 'veil';
        const feSide = fe?.side ?? rig.hairSide;
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.uniform1f(loc.uCutoff, 0.002);
        gl.uniform1f(loc.uAlpha, fe?.opacity ?? 1.0);
        layer(av.frontExtraTex, rig.frontExtraDepth ?? 0.085, false);
        if (isVeil) {
          if (feSide) gl.uniform3f(loc.uSide, feSide[0], feSide[1], rig.backDepth ?? -0.08);
          gl.uniform1f(loc.uHang, 1);
          gl.uniform1f(loc.uSwing, swing * (fe?.swingScale ?? 0.65));
        } else {
          setCrownDepth();
        }
        // Starry veil / crown highlight twinkle (bounded afterglow energy).
        gl.uniform4f(loc.uChibiFx, 0, 0, av.twinkleEnergy || 0, av.fxClock || 0);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
        gl.uniform4f(loc.uChibiFx, 0, 0, 0, 0);
        gl.uniform1f(loc.uAlpha, 1);
        gl.uniform1f(loc.uHang, 0);
        gl.uniform3f(loc.uRamp, 0, 0, 0);
        gl.uniform3f(loc.uSide, 0, 0, 0);
        gl.uniform1f(loc.uSwing, swing);
      }

      // Stage 7: front-sourced independent ahoge (呆毛) with lively spring sway & elastic bob.
      if (av.ahogeTex && !rig.ahoge?.behindHair) drawAhoge();

      if (halo) this.compositeHalo(av);
      if (this.direct) return;
      // Viewport (0,0) is the bottom-left of the GL canvas.
      av.ctx.globalCompositeOperation = 'copy';
      av.ctx.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, w, h);
    }

    wake(av) {
      if (!av.canAnimate() || !av.tex || this.lost || !this.program) return;
      this.active.add(av);
      if (!this.frame) {
        this.last = performance.now();
        this.deadline = this.last;
        this.frame = requestAnimationFrame(this.tick);
      }
    }

    sleep(av) {
      this.active.delete(av);
      if (!this.active.size && this.frame) {
        cancelAnimationFrame(this.frame);
        this.frame = 0;
      }
    }

    tick(now) {
      if (this.lost || !this.active.size) return;
      // Keep the physics clock in elapsed seconds. Carry the deadline across refresh
      // boundaries so non-divisible rates (e.g. 144 Hz -> 60 fps) don't drift.
      const limit = finite(this.direct?.maxFps);
      if (limit > 0) {
        if (now + 0.5 < this.deadline) {
          this.frame = requestAnimationFrame(this.tick);
          return;
        }
        const period = 1000 / limit;
        this.deadline = now - this.deadline >= period ? now + period : this.deadline + period;
      } else {
        this.deadline = now;
      }
      const dt = Math.max(0, Math.min((now - this.last) / 1000, 1 / 20));
      this.last = now;
      for (const av of this.active) {
        if (av.step(dt)) this.active.delete(av);
        this.draw(av);
      }
      this.frame = this.active.size ? requestAnimationFrame(this.tick) : 0;
    }
  }

  let renderer = null;
  // One opt-in direct surface per document. Ordinary elements continue to share
  // the offscreen renderer, even when embedded alongside the direct surface.
  let directOwner = null;
  const directRenderer = () => directOwner?.deref()?.surface;
  const currentRenderer = av => av.direct ? av.surface : renderer;
  const getRenderer = av => av.direct
    ? (av.surface ??= new Renderer(av))
    : (renderer ??= new Renderer());

  // ---------------------------------------------------------------------------
  // Pointer tracking (one window listener for "page" avatars)
  // ---------------------------------------------------------------------------
  const pageAvatars = new Set();
  let pagePointer = null;
  const pageMove = e => {
    pagePointer = { x: e.clientX, y: e.clientY };
    for (const av of pageAvatars) av.lookAt(pagePointer.x, pagePointer.y);
  };
  const pageRest = () => {
    pagePointer = null;
    for (const av of pageAvatars) av.rest();
  };

  // Exact damped oscillator for a held target. Reuse the four coefficients for
  // both axes and all substeps of the same size, including critical damping.
  function spring(x, v, target, cfg, h, limits) {
    if (cfg.h !== h) {
      const decay = cfg.damping * Math.sqrt(cfg.stiffness);
      const freq = Math.sqrt(Math.max(0, cfg.stiffness - decay * decay));
      const envelope = Math.exp(-decay * h);
      const cos = envelope * Math.cos(freq * h);
      const sin = envelope * (freq ? Math.sin(freq * h) / freq : h);
      cfg.h = h;
      cfg.xx = cos + decay * sin;
      cfg.xv = sin;
      cfg.vx = -cfg.stiffness * sin;
      cfg.vv = cos - decay * sin;
    }
    const error = x - target;
    const next = target + error * cfg.xx + v * cfg.xv;
    // Don't accumulate outward velocity behind a clipped eye or head angle.
    if (limits && (next < limits[0] || next > limits[1])) return [clamp(next, limits), 0];
    return [next, error * cfg.vx + v * cfg.vv];
  }

  // ---------------------------------------------------------------------------
  // Expressions and actions
  // ---------------------------------------------------------------------------
  // The pointer is unpredictable, so following it is done with springs; actions are known
  // ahead, so they are keyframed (eased curves) and added on top.
  //
  // Channels. Eyes (absolute): lid 1 open → 0 closed, bend 0 → 1 (the closed line bends
  // into a ^, happy), cut 0 → 1 (upper lids slanting down to the inner corners, angry).
  // Head (added to the pointer-following pose): yaw / pitch / roll in degrees (+roll = tilt
  // counter-clockwise), x / y offset in model units (1 = the avatar's width, +y = up), sy
  // squash (−0.05 = 5% lower; it gets a little wider to keep its volume).
  const EYE_CHANNELS = new Set(['lid', 'bend', 'cut', 'wink', 'star', 'squeeze', 'shy']);
  const BODY_CHANNELS = ['yaw', 'pitch', 'roll', 'x', 'y', 'sy'];
  const LAYERS = ['expr', 'action', 'blink']; // later ones win on the eyes
  const ACTION_MARGIN = 6; // degrees an action may take the head past headYaw / headPitch
  const HANDOFF = 0.14; // s: blend out one snapshot of the interrupted gesture

  // Held expressions (the `expression` attribute): where the eyes rest.
  const EXPRESSIONS = {
    neutral: { lid: 1, bend: 0, cut: 0, wink: 0, star: 0, squeeze: 0, shy: 0 },
    happy: { lid: 0, bend: 1, cut: 0, wink: 0, star: 0, squeeze: 0, shy: 0 },
    angry: { lid: 0.9, bend: 0, cut: 1, wink: 0, star: 0, squeeze: 0, shy: 0 },
    sleepy: { lid: 0.85, bend: 0, cut: 0, wink: 0, star: 0, squeeze: 0, shy: 0 },
    wink: { lid: 1, bend: 0, cut: 0, wink: 1, star: 0.55, squeeze: 0, shy: 0.35 },
    starry: { lid: 1, bend: 0, cut: 0, wink: 0, star: 1, squeeze: 0, shy: 0.25 },
  };

  // Curves for the segment that ends at a key: names or cubic-bezier [x1, y1, x2, y2]
  // (y outside 0..1 overshoots).
  const EASE = {
    linear: [0, 0, 1, 1],
    in: [0.42, 0, 1, 1],
    out: [0, 0, 0.58, 1],
    inOut: [0.42, 0, 0.58, 1],
    outBack: [0.34, 1.56, 0.64, 1],
  };
  function bezier([x1, y1, x2, y2], x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const B = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 24; i++) {
      const v = B(t, x1, x2);
      if (Math.abs(v - x) < 1e-5) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return B(t, y1, y2);
  }

  // A track is a list of keys [time (s), value, ease = 'inOut']. Eye values may also be
  // 'base' (what the eyes hold under this clip, live) or 'from' (their value when it started).
  function sampleTrack(keys, t, base, from) {
    const val = (v) => (v === 'base' ? base : v === 'from' ? from : v);
    if (t <= keys[0][0]) return val(keys[0][1]);
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1, ease] = keys[i];
      if (t < t1) {
        const [t0, v0] = keys[i - 1];
        const e = bezier(EASE[ease] || (Array.isArray(ease) ? ease : EASE.inOut), (t - t0) / (t1 - t0));
        const a = val(v0);
        return a + (val(v1) - a) * e;
      }
    }
    return val(keys[keys.length - 1][1]);
  }

  const durations = new WeakMap();
  const clipDuration = (clip) => {
    let d = durations.get(clip);
    if (d == null) {
      d = Math.max(0, ...Object.values(clip.tracks).map((k) => finite(k?.at(-1)?.[0])));
      durations.set(clip, d);
    }
    return d;
  };

  // Built-in actions: el.play(name). layer 'blink' plays over whatever else is going on;
  // other clips replace each other. Every track ends where it started (0 / 'base').
  const CLIPS = {
    blink: { layer: 'blink', tracks: { lid: [[0, 'from'], [0.075, 0, 'in'], [0.117, 0], [0.265, 'base', 'out']] } },
    blink2: {
      layer: 'blink',
      tracks: { lid: [[0, 'from'], [0.07, 0, 'in'], [0.11, 0], [0.22, 'base', 'out'],
        [0.29, 'base'], [0.36, 0, 'in'], [0.40, 0], [0.55, 'base', 'out']] },
    },
    nod: { tracks: { pitch: [[0, 0], [0.17, 9], [0.36, -2], [0.54, 6], [0.78, 0]] } },
    shake: { tracks: { yaw: [[0, 0], [0.14, -11, 'out'], [0.33, 10], [0.51, -7], [0.67, 4], [0.84, 0]] } },
    // Eyes close into ^ ^ (through a blink), two little hops, a happy sway, then back.
    happy: {
      tracks: {
        lid: [[0, 'from'], [0.09, 0, 'in'], [1.45, 0], [1.62, 'base', 'out']],
        bend: [[0.06, 'from'], [0.22, 1, 'outBack'], [1.3, 1], [1.45, 'base', 'in']],
        y: [[0.08, 0], [0.24, 0.045, 'out'], [0.4, 0, 'in'], [0.55, 0.035, 'out'], [0.7, 0, 'in']],
        sy: [
          [0, 0], [0.08, -0.06, 'out'], [0.16, 0.04, 'out'], [0.26, 0], [0.4, 0, 'in'], [0.43, -0.05, 'out'],
          [0.5, 0.03, 'out'], [0.58, 0], [0.7, 0, 'in'], [0.73, -0.04, 'out'], [0.9, 0, 'outBack'],
        ],
        roll: [[0.05, 0], [0.32, 8], [0.72, -6], [1.1, 4], [1.55, 0]],
        pitch: [[0, 0], [0.25, -5], [1.3, -5], [1.62, 0]],
      },
    },
    // Lids slant down, head lowers, a short angry shiver and a huff, then back.
    angry: {
      tracks: {
        cut: [[0, 'from'], [0.2, 1, 'out'], [1.55, 1], [1.8, 'base']],
        lid: [[0, 'from'], [0.2, 0.9, 'out'], [1.55, 0.9], [1.8, 'base']],
        bend: [[0, 'from'], [0.12, 0, 'out'], [1.62, 0], [1.8, 'base']],
        pitch: [[0, 0], [0.22, 7, 'out'], [1.5, 7], [1.8, 0]],
        yaw: [[0.22, 0], [0.27, 2.5], [0.32, -2.5], [0.37, 2.2], [0.42, -2.2], [0.47, 1.8], [0.52, -1.4], [0.57, 1], [0.62, 0]],
        sy: [[0.75, 0], [0.88, 0.05, 'out'], [1.02, -0.03], [1.18, 0]],
      },
    },
    // Inquisitive anime head-tilt with a cute double-blink mid-tilt.
    curious: {
      tracks: {
        roll: [[0, 0], [0.28, 11, 'outBack'], [1.05, 11], [1.38, 0, 'inOut']],
        pitch: [[0, 0], [0.26, -3.5, 'out'], [1.05, -3.5], [1.38, 0]],
        y: [[0, 0], [0.22, 0.018, 'out'], [1.05, 0.012], [1.38, 0]],
        lid: [
          [0, 'from'], [0.30, 'base'], [0.37, 0, 'in'], [0.48, 'base', 'out'],
          [0.56, 'base'], [0.63, 0, 'in'], [0.75, 'base', 'out'], [1.38, 'base'],
        ],
      },
    },
    // Sleepy nod-off: eyelids droop, head drifts down, then jolts awake with a startled blink.
    doze: {
      tracks: {
        lid: [
          [0, 'from'], [0.45, 0.34, 'out'], [1.15, 0.08, 'inOut'], [1.55, 0, 'in'],
          [1.66, 1, 'out'], [1.78, 0, 'in'], [1.92, 'base', 'out'], [2.25, 'base'],
        ],
        bend: [[0, 'from'], [0.3, 0, 'out'], [1.95, 0], [2.25, 'base']],
        pitch: [[0, 0], [0.55, 5, 'inOut'], [1.48, 11, 'in'], [1.65, -4.5, 'outBack'], [1.95, 0, 'out'], [2.25, 0]],
        y: [[0, 0], [1.48, -0.018, 'in'], [1.64, 0.028, 'out'], [1.88, 0, 'inOut'], [2.25, 0]],
        sy: [[0, 0], [1.48, -0.035], [1.64, 0.03, 'out'], [1.86, 0], [2.25, 0]],
      },
    },
    // Alert perk-up hop (!): quick crouch, upward pop, and rapid blink.
    surprised: {
      tracks: {
        sy: [[0, 0], [0.07, -0.065, 'out'], [0.18, 0.055, 'out'], [0.34, -0.02, 'in'], [0.52, 0, 'outBack'], [0.95, 0]],
        y: [[0, 0], [0.07, -0.01, 'out'], [0.20, 0.052, 'out'], [0.38, 0, 'in'], [0.95, 0]],
        pitch: [[0, 0], [0.18, -6, 'out'], [0.68, -4], [0.95, 0]],
        lid: [[0, 'from'], [0.08, 1, 'out'], [0.52, 1], [0.60, 0, 'in'], [0.72, 'base', 'out'], [0.95, 'base']],
        bend: [[0, 'from'], [0.08, 0, 'out'], [0.72, 0], [0.95, 'base']],
        cut: [[0, 'from'], [0.08, 0, 'out'], [0.72, 0], [0.95, 'base']],
      },
    },
    // Rhythmic left-right bouncy cheer sway with happy ^ ^ eyes.
    cheer: {
      tracks: {
        lid: [[0, 'from'], [0.08, 0, 'in'], [1.68, 0], [1.85, 'base', 'out']],
        bend: [[0.05, 'from'], [0.20, 1, 'outBack'], [1.55, 1], [1.72, 'base', 'in']],
        x: [[0, 0], [0.25, -0.022, 'out'], [0.65, 0.022, 'inOut'], [1.05, -0.02, 'inOut'], [1.45, 0.018, 'inOut'], [1.82, 0, 'out']],
        roll: [[0, 0], [0.25, 9, 'out'], [0.65, -9, 'inOut'], [1.05, 8, 'inOut'], [1.45, -7, 'inOut'], [1.82, 0, 'out']],
        y: [
          [0, 0], [0.14, 0.032, 'out'], [0.28, 0, 'in'],
          [0.52, 0.032, 'out'], [0.68, 0, 'in'],
          [0.92, 0.03, 'out'], [1.08, 0, 'in'],
          [1.32, 0.028, 'out'], [1.50, 0, 'in'], [1.85, 0],
        ],
        sy: [
          [0, 0], [0.28, -0.04, 'out'], [0.40, 0.02],
          [0.68, -0.04, 'out'], [0.80, 0.02],
          [1.08, -0.035, 'out'], [1.20, 0.015],
          [1.50, -0.03, 'out'], [1.72, 0, 'outBack'], [1.85, 0],
        ],
      },
    },
    // Playful asymmetric wink (😉): right eye curves into ^ while left eye sparkles with a Tacet-Star.
    wink: {
      tracks: {
        wink: [[0, 'from'], [0.11, 1, 'outBack'], [0.96, 1], [1.16, 'base', 'inOut']],
        star: [[0, 'from'], [0.14, 0.85, 'out'], [0.92, 0.85], [1.16, 'base', 'out']],
        shy: [[0, 'from'], [0.16, 0.45, 'out'], [0.95, 0.45], [1.18, 'base', 'out']],
        roll: [[0, 0], [0.18, -9.5, 'outBack'], [0.92, -8], [1.22, 0, 'inOut']],
        pitch: [[0, 0], [0.18, -3, 'out'], [0.92, -2.5], [1.22, 0]],
        y: [[0, 0], [0.14, 0.024, 'out'], [0.32, 0, 'in'], [1.22, 0]],
      },
    },
    // Resonator Tacet-Star awakening (✨): glowing 4-point stars bloom in both pupils with a radiant float.
    starry: {
      tracks: {
        star: [[0, 'from'], [0.18, 1.15, 'outBack'], [1.32, 1.05], [1.62, 'base', 'inOut']],
        shy: [[0, 'from'], [0.22, 0.4, 'out'], [1.30, 0.35], [1.62, 'base', 'out']],
        lid: [[0, 'from'], [0.10, 1, 'out'], [1.45, 1], [1.62, 'base']],
        bend: [[0, 'from'], [0.10, 0, 'out'], [1.45, 0], [1.62, 'base']],
        sy: [[0, 0], [0.09, -0.05, 'out'], [0.24, 0.045, 'out'], [0.48, 0, 'outBack'], [1.62, 0]],
        y: [[0, 0], [0.09, -0.008, 'out'], [0.28, 0.046, 'out'], [0.85, 0.018, 'inOut'], [1.55, 0, 'inOut'], [1.62, 0]],
        pitch: [[0, 0], [0.24, -5.5, 'out'], [1.20, -3.5], [1.62, 0]],
        roll: [[0, 0], [0.45, 5, 'out'], [1.05, -4, 'inOut'], [1.62, 0]],
      },
    },
    // Bashful blush & fidget (//): lowers head, averts gaze, rosy flush on cheeks, gentle shy sway.
    shy: {
      tracks: {
        shy: [[0, 'from'], [0.25, 1, 'out'], [1.55, 1], [1.90, 'base', 'inOut']],
        lid: [[0, 'from'], [0.22, 0.62, 'out'], [1.50, 0.58], [1.90, 'base', 'out']],
        bend: [[0, 'from'], [0.20, 0, 'out'], [1.60, 0], [1.90, 'base']],
        pitch: [[0, 0], [0.28, 7.5, 'out'], [1.52, 6.5], [1.90, 0, 'inOut']],
        yaw: [[0, 0], [0.30, -8.5, 'out'], [0.82, -4.5, 'inOut'], [1.32, -8, 'inOut'], [1.90, 0, 'inOut']],
        roll: [[0, 0], [0.35, 5.5, 'inOut'], [0.85, -4.5, 'inOut'], [1.35, 4.5, 'inOut'], [1.90, 0]],
        x: [[0, 0], [0.35, -0.012], [0.85, 0.012], [1.35, -0.010], [1.90, 0]],
        sy: [[0, 0], [0.28, -0.028, 'out'], [1.50, -0.022], [1.90, 0]],
      },
    },
    // Dizzy figure-8 wobble (>_<): squeezed chevron eyes + wobbly swirl, shaken off with a double-blink.
    dizzy: {
      tracks: {
        lid: [
          [0, 'from'], [0.09, 0, 'in'], [1.38, 0],
          [1.50, 1, 'out'], [1.60, 0, 'in'], [1.72, 1, 'out'], [1.95, 'base', 'out'],
        ],
        squeeze: [[0, 'from'], [0.09, 1, 'out'], [1.38, 1], [1.48, 0, 'linear'], [1.95, 'base']],
        bend: [[0, 'from'], [0.09, 0, 'out'], [1.50, 0], [1.95, 'base']],
        yaw: [[0, 0], [0.22, -11, 'out'], [0.55, 11, 'inOut'], [0.88, -9, 'inOut'], [1.20, 8, 'inOut'], [1.46, -3, 'out'], [1.70, 0]],
        pitch: [[0, 0], [0.16, -5], [0.38, 7], [0.72, -5], [1.05, 6], [1.38, 2], [1.72, 0]],
        roll: [[0, 0], [0.25, 10, 'out'], [0.60, -10, 'inOut'], [0.95, 8, 'inOut'], [1.28, -6, 'inOut'], [1.68, 0]],
        x: [[0, 0], [0.25, -0.018], [0.60, 0.018], [0.95, -0.014], [1.28, 0.010], [1.68, 0]],
      },
    },
    // Upbeat Resonator greeting bow (👋): cheerful hop up, warm polite bow with ^ ^ smile, springy return.
    greet: {
      tracks: {
        lid: [[0, 'from'], [0.14, 1], [0.26, 0, 'in'], [0.98, 0], [1.18, 'base', 'out'], [1.35, 'base']],
        bend: [[0, 'from'], [0.22, 0], [0.36, 1, 'outBack'], [0.96, 1], [1.14, 'base', 'in'], [1.35, 'base']],
        shy: [[0, 'from'], [0.32, 0.35, 'out'], [1.0, 0.35], [1.35, 'base']],
        y: [[0, 0], [0.16, 0.038, 'out'], [0.34, -0.008, 'in'], [0.92, -0.005], [1.25, 0, 'outBack'], [1.35, 0]],
        pitch: [[0, 0], [0.16, -4.5, 'out'], [0.42, 9.5, 'outBack'], [0.88, 8.5], [1.28, 0, 'inOut'], [1.35, 0]],
        sy: [[0, 0], [0.16, 0.025, 'out'], [0.40, -0.035, 'out'], [0.90, -0.02], [1.26, 0, 'outBack'], [1.35, 0]],
      },
    },
    // Mouthless chibi face-poke (>_<): quick squeeze chevron, bashful blush bloom, tiny jelly hop.
    poke: {
      tracks: {
        squeeze: [[0, 'from'], [0.07, 1, 'out'], [0.28, 0.4, 'inOut'], [0.52, 'base', 'out']],
        shy: [[0, 'from'], [0.12, 0.85, 'out'], [0.75, 'base', 'inOut']],
        y: [[0, 0], [0.08, 0.025, 'out'], [0.26, -0.015, 'outBack'], [0.48, 0, 'inOut']],
      },
    },
    // Shorekeeper-style wing flutter: gentle happy bend sway, shy shimmer, soft roll.
    flutter: {
      tracks: {
        bend: [[0, 'from'], [0.16, 0.9, 'out'], [0.72, 0.9], [0.95, 'base', 'inOut']],
        shy: [[0, 'from'], [0.20, 0.55, 'out'], [0.95, 'base', 'inOut']],
        roll: [[0, 0], [0.22, 4, 'out'], [0.55, -3, 'inOut'], [0.90, 0, 'out']],
      },
    },
  };

  // Switching the held expression: through a blink when the eye shape changes (close,
  // swap while closed, open into the new one — hides the switch), else a direct morph.
  function expressionClip(from, to) {
    const needBlink = (from.bend || 0) >= 0.01 || (to.bend || 0) > 0 || Math.abs((from.wink || 0) - (to.wink || 0)) > 0.3;
    if (!needBlink)
      return {
        tracks: {
          lid: [[0, from.lid], [0.24, to.lid, 'out']],
          cut: [[0, from.cut], [0.24, to.cut, 'out']],
          bend: [[0, from.bend], [0.24, to.bend]],
          wink: [[0, from.wink || 0], [0.24, to.wink || 0, 'out']],
          star: [[0, from.star || 0], [0.24, to.star || 0, 'out']],
          squeeze: [[0, from.squeeze || 0], [0.24, to.squeeze || 0, 'out']],
          shy: [[0, from.shy || 0], [0.24, to.shy || 0, 'out']],
        },
      };
    return {
      tracks: {
        lid: [[0, from.lid], [0.1, 0, 'in'], [0.28, to.lid, 'out']],
        bend: [[0, from.bend], [0.1, 0, 'in'], [0.28, to.bend, to.bend > 0 ? 'outBack' : 'out']],
        cut: [[0, from.cut], [0.1, from.cut], [0.11, to.cut, 'linear']],
        wink: [[0, from.wink || 0], [0.1, 0, 'in'], [0.28, to.wink || 0, 'outBack']],
        star: [[0, from.star || 0], [0.1, 0], [0.28, to.star || 0, 'out']],
        squeeze: [[0, from.squeeze || 0], [0.1, 0], [0.28, to.squeeze || 0, 'out']],
        shy: [[0, from.shy || 0], [0.28, to.shy || 0, 'out']],
      },
    };
  }

  // ---------------------------------------------------------------------------
  // The element
  // ---------------------------------------------------------------------------
  class BotAvatar extends HTMLElement {
    static rigs = rigs;
    static packs = packs;
    static clips = CLIPS; // el.play(name); add your own: BotAvatar.clips.wave = { tracks: { … } }
    static expressions = EXPRESSIONS; // el.expression = name; e.g. BotAvatar.expressions.sleepy = { lid: 0.35, bend: 0, cut: 0 }

    // Register an avatar pack (see avatar-maker.js) under `id`; <bot-avatar rig="id"> then
    // uses its rig and layers. Re-defining an id updates the avatars already showing it
    // (keeping their pose, for live editing); an avatar that was waiting for this id —
    // e.g. rendered by a framework before its pack arrived — starts from its idle pose.
    static define(id, pack) {
      if (!pack || !pack.rig || !pack.layers) throw new Error('bot-avatar: not an avatar pack');
      const old = packs[id];
      const { portrait } = pack.rig;
      const invalidPortrait = portrait && (!Number.isFinite(portrait.depth) ||
        !Number.isFinite(portrait.lift) || !Number.isFinite(portrait.spacing) || portrait.spacing <= 0);
      const rig = joinTemples(pack.rig);
      rigs[id] = invalidPortrait ? { ...rig, portrait: null } : rig;
      packs[id] = pack.layers;
      renderer?.forget(id);
      directRenderer()?.forget(id);
      for (const el of mounted) if (el.rigName === id) el.reset(!!old);
    }

    // Forget a pack registered with define() and free its GPU memory. Safe to call while an
    // element still shows it (e.g. from a framework's unmount hook, before the element is
    // removed): the cleanup waits a tick and skips ids that are still on the page.
    static undefine(id) {
      const old = packs[id];
      if (!old) return;
      setTimeout(() => {
        if (old !== packs[id]) return;
        for (const el of mounted)
          if ((el.getAttribute('pack') || el.getAttribute('rig')) === id) return;
        delete packs[id];
        delete rigs[id];
        renderer?.forget(id);
        directRenderer()?.forget(id);
      });
    }

    static get observedAttributes() {
      return ['pose', 'idle', 'src', 'eyes', 'hair', 'back', 'back-extra', 'front-extra', 'ahoge', 'eye-style', 'rig', 'pack', 'track', 'expression', 'blink', 'legibility-halo'];
    }

    constructor() {
      super();
      this.canvas = document.createElement('canvas');
      this.canvas.setAttribute('aria-hidden', 'true');
      this.direct = typeof WeakRef === 'function' && this.hasAttribute('data-direct-webgl') && !directOwner?.deref();
      if (this.direct) directOwner = new WeakRef(this);
      this.ctx = this.direct ? null : this.canvas.getContext('2d');
      // gaze target (where we want to look), head pose, eye shift (UV) — each with velocity
      this.gy = this.gp = 0;
      this.yaw = this.pitch = this.vy = this.vp = 0;
      this.ex = this.ey = this.vex = this.vey = 0;
      this.lockYaw = this.vLock = 0; // the side locks trail the head yaw
      this.napeYaw = this.napePitch = this.vNapeYaw = this.vNapePitch = 0;
      this.backExtraYaw = this.vBackExtra = 0; // rear ornaments trail with optional lag spring
      this.ahogeYaw = this.vAhogeYaw = 0; // independent ahoge horizontal spring follower
      this.ahogePitch = this.vAhogePitch = 0; // independent ahoge vertical elastic bob follower
      this._pokeDir = 1;
      this.contact = 0;
      this.following = false; // looking at the pointer (else resting at the idle pose)
      this.still = reduced();
      this.inactive = hidden();
      this.drag = null;
      // expression + playing actions (one clip per layer, see LAYERS) → this.fx, the current
      // value of every channel
      this.expr = EXPRESSIONS.neutral;
      this.layers = { expr: null, action: null, blink: null };
      this.handoff = null;
      this.fx = this.computeFx();
      this.blinkTimer = 0;
      this.gazeTrail = [];
      this.microSaccade = null;
      this.breathTimer = 0;
      this.breathEnabled = false;
      this.breathStart = 0;
      this.breeze = 0;
      this.breathWeight = this.breathFocus = 0;
      this.onBreath = () => this.resumeBreath();
      // Mouthless chibi expressiveness: jelly spring, blush warmth, bounded wing/twinkle afterglow.
      this.jelly = 0;
      this.vJelly = 0;
      this.jellyTarget = 0;
      this.blushBoost = 0;
      this.flapEnergy = 0;
      this.twinkleEnergy = 0;
      this.fxClock = 0;
      this.agentState = 'idle';
      this.grooveBpm = 0; // optional BPM groove mode (0 = fully off → zero idle RAF)
      this.groovePhase = 0;
      this.clearTextures();
      this.onEnter = (e) => this.lookAt(e.clientX, e.clientY);
      this.onMove = (e) => this.lookAt(e.clientX, e.clientY);
      this.onLeave = () => this.rest();
      this.onWindowResize = () => this.resize();
    }

    get rigName() {
      const id = this.getAttribute('pack') || this.getAttribute('rig');
      return rigs[id] ? id : 'rin';
    }
    get config() {
      return rigs[this.rigName];
    }

    connectedCallback() {
      // A framework may have set properties before this element was upgraded; those own
      // properties would hide the attribute-backed accessors below, so move them over.
      for (const name of REFLECTED)
        if (Object.prototype.hasOwnProperty.call(this, name)) {
          const v = this[name];
          delete this[name];
          this[name] = v;
        }
      if (!mounted.size) watchActivity(true);
      mounted.add(this);
      if (this.direct) directOwner = new WeakRef(this);
      if (!this.canvas.isConnected) this.append(this.canvas);
      this.ro = new ResizeObserver(() => this.resize());
      this.still = reduced() || !!this.motionPaused;
      this.inactive = hidden() || !!this.suspended;
      this.watchSize(!this.inactive);
      this.bindTracking();
      this.expr = EXPRESSIONS[this.getAttribute('expression')] || EXPRESSIONS.neutral;
      this.fx = this.computeFx();
      this.reset();
    }

    watchSize(on) {
      if (on) {
        this.ro.observe(this);
        addEventListener('resize', this.onWindowResize); // zoom / DPR changes
      } else {
        this.ro?.disconnect();
        removeEventListener('resize', this.onWindowResize);
      }
    }

    clearTextures() {
      this.tex = this.eyesTex = this.eyeGeo = this.hairTex = this.floatTex = null;
      this.shellMap = this.shellMapFor = this.backTex = null;
      this.backExtraTex = this.frontExtraTex = this.ahogeTex = null;
    }

    stopFrames() {
      currentRenderer(this)?.sleep(this);
      clearTimeout(this.breathTimer);
      clearTimeout(this.blinkTimer);
      this.breathTimer = this.blinkTimer = 0;
      const request = this.loading?.request;
      this.loading = null;
      if (request && --request.readers === 0 && packFetches.get(request.url) === request) {
        packFetches.delete(request.url);
        request.controller.abort();
      }
    }

    releaseGraphics() {
      this.stopFrames();
      currentRenderer(this)?.retain(this, null);
      this.clearTextures();
    }

    // (Re)start from the rig's idle pose and load the layers. keepPose: only pick up a
    // changed rig / new layers (live editing) without snapping the gaze back.
    reset(keepPose = false) {
      if (!this.isConnected) return;
      const r = this.config;
      if (!keepPose) {
        this.clearActions();
        this.resetLook();
      }
      // (Re)start the mouthless chibi state from a clean, zero-energy slate.
      this.clearEnergy();
      this.agentState = 'idle';
      this.style.setProperty('--bot-avatar-bleed', `${(bleedOf(r) * 100).toFixed(2)}%`);
      return this.load();
    }

    disconnectedCallback() {
      if (!mounted.delete(this)) return;
      if (!mounted.size) watchActivity(false);
      this.watchSize(false);
      this.unbindTracking();
      this.releaseGraphics();
      this.clearActions();
      this.clearEnergy();
      this.relay?.clear();
      if (this.direct) {
        this.surface?.dispose();
        this.surface = null;
        if (directOwner?.deref() === this) directOwner = null;
      } else {
        this.canvas.width = this.canvas.height = 1;
        if (renderer && !renderer.owners.size) {
          renderer.dispose();
          renderer = null;
        }
      }
      this.dispatchEvent(new Event('avatar-disconnect'));
    }

    clearActions() {
      for (const name of LAYERS) this.layers[name]?.done();
      this.layers = { expr: null, action: null, blink: null };
      this.handoff = null;
      this.fx = this.computeFx();
    }

    clearEnergy() {
      this.gazeTrail.length = 0;
      this.microSaccade = null;
      this.drag = null;
      this.contact = 0;
      this.jelly = this.vJelly = this.jellyTarget = 0;
      this.blushBoost = this.flapEnergy = this.twinkleEnergy = this.fxClock = 0;
      this.breeze = this.breathWeight = this.breathFocus = 0;
      this.breathSample = undefined;
    }

    attributeChangedCallback(name) {
      if (!this.isConnected) return;
      if (name === 'rig' || name === 'pack') this.reset();
      else if (['src', 'eyes', 'hair', 'back', 'back-extra', 'front-extra', 'ahoge'].includes(name)) this.load();
      if (name === 'legibility-halo') this.syncHalo();
      if (name === 'eye-style' || name === 'legibility-halo') currentRenderer(this)?.draw(this);
      if (name === 'track') {
        this.unbindTracking();
        this.bindTracking();
      }
      if (name === 'pose') {
        if (this.hasAttribute('pose')) this.applyPose();
        else {
          this.rest();
          if (this.breathEnabled) this.resumeBreath();
        }
      }
      if (name === 'idle' && !this.following) this.rest(); // turn to the new idle pose
      if (name === 'expression') this.setExpression(this.getAttribute('expression'));
      if (name === 'blink' || name === 'pose') {
        this.gazeTrail.length = 0;
        this.microSaccade = null;
        this.scheduleBlink();
      }
    }

    bindTracking() {
      this.tracking = true;
      if (!this.canAnimate() || this.zone || pageAvatars.has(this)) return;
      if (this.getAttribute('track') === 'page') {
        if (!pageAvatars.size) {
          addEventListener('pointermove', pageMove, { passive: true });
          root.addEventListener('pointerleave', pageRest);
        }
        pageAvatars.add(this);
        if (pagePointer) this.lookAt(pagePointer.x, pagePointer.y);
        return;
      }
      this.zone = this.closest('[data-bot-zone]') || this;
      this.zone.addEventListener('pointerenter', this.onEnter);
      this.zone.addEventListener('pointermove', this.onMove, { passive: true });
      this.zone.addEventListener('pointerleave', this.onLeave);
    }

    unbindTracking() {
      this.tracking = false;
      this.detachTracking();
    }

    detachTracking() {
      if (pageAvatars.delete(this) && !pageAvatars.size) {
        removeEventListener('pointermove', pageMove);
        root.removeEventListener('pointerleave', pageRest);
        pagePointer = null;
      }
      if (!this.zone) return;
      this.zone.removeEventListener('pointerenter', this.onEnter);
      this.zone.removeEventListener('pointermove', this.onMove);
      this.zone.removeEventListener('pointerleave', this.onLeave);
      this.zone = null;
    }

    async load() {
      this.stopFrames();
      // The canvas retains its last composite until the entire new frame is
      // ready. Never draw the outgoing textures using the incoming geometry.
      this.clearTextures();
      if (!mounted.has(this) || hidden() || this.suspended || currentRenderer(this)?.lost) {
        currentRenderer(this)?.retain(this, null);
        if (currentRenderer(this)?.lost && this.direct) this.showPoster();
        return;
      }
      const packUrl = this.getAttribute('pack');
      if (packUrl && !packs[packUrl]) {
        currentRenderer(this)?.retain(this, null);
        // One request per URL, canceled only when its last reader leaves.
        let request = packFetches.get(packUrl);
        if (!request) {
          const controller = new AbortController();
          request = { url: packUrl, controller, readers: 0 };
          request.ready = fetch(packUrl, { signal: controller.signal })
            .then(r => {
              if (!r.ok) throw new Error(`bot-avatar: ${packUrl}: ${r.status}`);
              return r.json();
            })
            .finally(() => {
              if (packFetches.get(packUrl) === request) packFetches.delete(packUrl);
            });
          packFetches.set(packUrl, request);
        }
        request.readers++;
        const token = this.loading = { request };
        try {
          const pack = await request.ready;
          if (this.loading === token && !packs[packUrl]) BotAvatar.define(packUrl, pack);
        } catch {
          if (this.loading === token) this.showPoster(true);
        }
        return;
      }
      const pk = packs[this.rigName];
      const attr = (name, layer) => this.getAttribute(name) || pk?.[layer] || null;
      const src = attr('src', 'face');
      const eyes = attr('eyes', 'eyes');
      const hair = attr('hair', 'hair');
      const back = attr('back', 'back');
      const backExtra = attr('back-extra', 'backExtra');
      const frontExtra = attr('front-extra', 'frontExtra');
      const ahoge = attr('ahoge', 'ahoge');
      if (!src) {
        currentRenderer(this)?.retain(this, null);
        this.canvas.width = this.canvas.height = 1;
        return;
      }
      const token = (this.loading = {});
      try {
        const r = getRenderer(this);
        if (r.lost || r.gl.isContextLost()) return this.syncActivity();
        r.prepare();
        const rig = this.config;
        const layers = [src, eyes, hair, back, backExtra, frontExtra, ahoge];
        const textures = layers.map(url => url && r.texture(url));
        const maps = [
          rig.hairFloat && hair ? r.floatMap(src, rig.hairFloat[0]) : null,
          rig.backShell && back ? r.shellMap(back, rig) : null,
          eyes && rig.eyes ? r.eyeGeometry(eyes, rig.eyes.mode === 'sprite' ? 2 : 1) : null,
        ];
        r.retain(this, [...textures, ...maps]);
        const [tex, floatTex, shellMap, eyeGeo] = await Promise.all([
          Promise.all(textures.map((item, i) => i && item ? item.catch(() => null) : item)),
          ...maps,
        ]);
        if (token !== this.loading || r.lost || r.gl.isContextLost()) return;
        if (!this.canvas.isConnected) {
          this.append(this.canvas);
          this.inactive = false;
          this.watchSize(true);
          if (this.tracking) this.bindTracking();
        }
        [this.tex, this.eyesTex, this.hairTex, this.backTex, this.backExtraTex, this.frontExtraTex, this.ahogeTex] = tex;
        // Liner wings increase the bounding box, but blinking, gaze, orbit
        // glints and curved lids all need the iris centre, on either side.
        const anchor=rig.eyes?.irisFraction;
        if (eyeGeo && Array.isArray(anchor) && anchor.length===2 && anchor.every(v=>v>0&&v<1)) {
          const fit=(v,i)=>[v[0]+(2*anchor[i]-1)*v[2],v[1],v[2]*(rig.eyes.irisWidth??1),v[3]];
          this.eyeGeo={...eyeGeo,L:fit(eyeGeo.L,0),R:fit(eyeGeo.R,1)};
        } else this.eyeGeo = eyeGeo;
        this.floatTex = floatTex;
        this.shellMap = shellMap;
        this.shellMapFor = rig.head; // measured for this head; a redefined rig waits for its own
        if (!this.following) [this.ex, this.ey] = this.eyeTarget();
        this.resize(false);
        // The desktop takes its hit mask synchronously in 'load'. Give it the
        // original silhouette before adding decorative pixels in the same frame.
        const maskFirst = this.direct && this.hasAttribute('data-mask-before-halo');
        r.draw(this, !maskFirst);
        this.loading = null;
        if (this.poster) {
          this.style.removeProperty('background');
          this.poster = false;
        }
        this.scheduleBlink();
        const [hy, hp] = this.headTarget();
        if (this.busy() || this.breathEnabled || this.following || hy !== this.yaw || hp !== this.pitch) r.wake(this);
        this.dispatchEvent(new Event('load'));
        if (maskFirst && this.tex === tex[0] && !r.lost) r.compositeHalo(this);
      } catch {
        if (token !== this.loading || currentRenderer(this)?.gl.isContextLost()) return;
        this.showPoster(true);
      }
    }

    showPoster(fallback = false) {
      const pk = packs[this.rigName];
      const flat = this.getAttribute('fallback') || pk?.flat || this.getAttribute('src') || pk?.face;
      if (flat) {
        this.poster = true;
        this.style.background = `center / ${(zoomOf(this.config) * 100).toFixed(1)}% no-repeat url("${flat}")`;
      }
      if (fallback) {
        this.canvas.remove();
        this.syncActivity();
        if (flat) this.dispatchEvent(new CustomEvent('avatar-fallback', { detail: { flat, zoom: zoomOf(this.config) } }));
      }
    }

    syncHalo() {
      const mode = this.getAttribute('legibility-halo');
      const transparent = el => {
        const { backgroundColor, backgroundImage } = getComputedStyle(el);
        // Transparent paint can carry any RGB value, including white.
        return backgroundImage === 'none' &&
          (/^rgba\(.*?,\s*0\)$/.test(backgroundColor) || /\/\s*0%?\)$/.test(backgroundColor));
      };
      this.haloEnabled = mode == null || mode === 'auto'
        ? (this.poster || transparent(this)) && transparent(this.canvas)
        : !['off', 'false', 'none', '0'].includes(mode);
    }

    resize(draw = true) {
      if (this.inactive || (draw && this.loading)) return;
      const ss = this.config.supersample ?? 1;
      const dpr = Math.min((window.devicePixelRatio || 1) * ss, 4);
      const box = this.getBoundingClientRect();
      const cssSide = box.width * (1 + 2 * bleedOf(this.config));
      const rawSide = Math.round(cssSide * dpr);
      const side = ss > 1 ? Math.min(rawSide, 1536) : rawSide;
      const previousHalo = this.haloEnabled;
      this.syncHalo();
      if (cssSide) this.pixelsPerCss = side / cssSide;
      if (side && side !== this.canvas.width) {
        this.canvas.width = this.canvas.height = side;
        if (this.ctx) {
          this.ctx.imageSmoothingEnabled = true;
          if ('imageSmoothingQuality' in this.ctx) this.ctx.imageSmoothingQuality = 'high';
        }
        if (draw) currentRenderer(this)?.draw(this);
      } else if (draw && side && previousHalo !== this.haloEnabled) currentRenderer(this)?.draw(this);
    }

    // Head goes as far as it's allowed toward the gaze; eyes cover the rest of the way
    // from wherever the head currently is (so they lead while the head catches up).
    headTarget() {
      const r = this.config;
      return [clamp(this.gy, r.headYaw), clamp(this.gp, r.headPitch)];
    }
    eyeTarget() {
      const e = this.config.eyes;
      if (!e || !this.eyesTex) return [0, 0];
      // Keep some vertical gaze even after the head catches up. Otherwise
      // small up/down pointer movements move only the head once it settles.
      const follow = this.config.portrait?.verticalFollow;
      const y = (this.gp - this.pitch) * e.perDeg + (Number.isFinite(follow) ? this.gp * follow : 0);
      return [clamp((this.gy - this.yaw) * e.perDeg, e.x), clamp(y, e.y)];
    }

    // A small refixation of the eyes alone, after the lids have reopened.
    // Keep it out of the head and hair springs and the user's gaze target.
    eyeShiftX() {
      const move = this.microSaccade;
      if (!move || move.age <= .08) return this.ex;
      const e = this.config.eyes;
      const weight = smoothstep(.08, .115, move.age) * (1 - smoothstep(.135, .225, move.age));
      return clamp(this.ex + move.direction * .6 * e.perDeg * weight, e.x);
    }

    resetNape(yaw, pitch) {
      this.napeYaw = yaw;
      this.napePitch = pitch;
      this.vNapeYaw = this.vNapePitch = 0;
    }

    resetLook() {
      this.gazeTrail.length = 0;
      this.microSaccade = null;
      const pose = this.getAttribute('pose');
      const idle = this.idlePose();
      const [y, p] = pose ? pose.trim().split(/[\s,]+/).map(Number) : [idle.yaw, idle.pitch];
      this.following = this.returning = false;
      this.breeze = 0;
      this.gy = finite(y);
      this.gp = finite(p);
      [this.yaw, this.pitch] = this.headTarget();
      [this.ex, this.ey] = this.eyeTarget();
      this.vy = this.vp = this.vex = this.vey = 0;
      this.lockYaw = this.headPose()[0];
      this.vLock = 0;
      this.backExtraYaw = this.lockYaw;
      this.vBackExtra = 0;
      const [, headPitchNow] = this.headPose();
      this.resetNape(this.lockYaw, headPitchNow);
      this.ahogeYaw = this.lockYaw;
      this.vAhogeYaw = 0;
      this.ahogePitch = headPitchNow;
      this.vAhogePitch = 0;
    }

    applyPose() {
      if (!this.hasAttribute('pose')) return;
      clearTimeout(this.breathTimer);
      this.breathTimer = 0;
      this.fx = this.computeFx();
      this.resetLook();
      currentRenderer(this)?.draw(this);
    }

    // Look toward a viewport point. The gaze saturates smoothly with distance, so the
    // face looks straight at you when the pointer sits on it and fully away when far.
    lookAt(px, py) {
      if (!this.canAnimate() || this.hasAttribute('pose') || !Number.isFinite(px) || !Number.isFinite(py)) return;
      const r = this.config;
      const box = this.getBoundingClientRect();
      if (!(box.width > 0 && box.height > 0)) return;
      const z = zoomOf(r);
      const dx = px - (box.left + box.width * (0.5 + (r.head.x - 0.5) * z));
      const dy = py - (box.top + box.height * (0.5 + (r.head.y - 0.5) * z));
      const distance = Math.hypot(dx, dy);
      const dead = clamp(box.width * 0.018, [2, 6]);
      const gain = smoothstep(dead, 2.5 * dead, distance) / Math.hypot(distance, box.width * (r.reach || 1.4));
      const nx = dx * gain;
      const ny = dy * gain;
      const [y0, y1] = r.gazeYaw;
      const [p0, p1] = r.gazePitch;
      const yaw = nx * (nx < 0 ? -y0 : y1), pitch = ny * (ny < 0 ? -p0 : p1);
      // Compare to the last accepted target, so small deliberate movements accumulate.
      if (this.following && Math.abs(yaw - this.gy) < .08 && Math.abs(pitch - this.gp) < .08 &&
          (distance > dead || (!this.gy && !this.gp))) return;
      this.following = true;
      this.setGaze(yaw, pitch);
    }

    rest() {
      this.following = false;
      if (this.hasAttribute('pose')) return;
      const idle = this.idlePose();
      if (this.still) {
        this.resetLook();
        if (!this.inactive) currentRenderer(this)?.draw(this);
      } else this.setGaze(idle.yaw, idle.pitch, true);
    }

    // Where it looks while not following the pointer: the `idle` attribute ("yaw pitch",
    // degrees), else the rig's idle pose. The head turns as far as headYaw / headPitch
    // allow and the eyes cover the rest, like when it follows the pointer.
    idlePose() {
      const a = this.getAttribute('idle');
      if (a) {
        const [y, p] = a.trim().split(/[\s,]+/).map(Number);
        if (Number.isFinite(y)) return { yaw: y, pitch: Number.isFinite(p) ? p : 0 };
      }
      return this.config.idle ?? this.config.rest;
    }

    setGaze(yaw, pitch, returning = false) {
      if (!this.canAnimate() || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return;
      this.returning = returning;
      if (yaw === this.gy && pitch === this.gp) return;
      this.gy = yaw;
      this.gp = pitch;
      if (returning) this.gazeTrail.length = 0;
      else if (this.canBlink()) this.trackSweep(clamp(yaw, this.config.headYaw));
      if (this.tex) getRenderer(this).wake(this);
    }

    // An opt-in layer for live companions only. Portraits, posed models, and
    // workshop previews can still sleep indefinitely. Waking during the rest
    // timer uses the regular high-frequency renderer immediately.
    setBreathing(enabled, identity = '') {
      const changed = identity && identity !== this.breathId;
      if (changed) {
        this.breathId = identity;
        let hash = 0;
        for (const letter of identity) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
        this.breathPeriod = 4300 + hash % 1040;
      }
      if (!changed && !!enabled === this.breathEnabled) return;
      if (changed || (enabled && !this.breathWeight)) {
        this.breathStart = this.breathSample = performance.now();
        this.breathWeight = this.breathFocus = 0;
      }
      this.breathEnabled = !!enabled;
      this.resumeBreath();
    }

    resumeBreath() {
      clearTimeout(this.breathTimer);
      this.breathTimer = 0;
      if (!this.hasAttribute('pose')) currentRenderer(this)?.wake(this);
    }

    breathe(dt) {
      if (this.breathTimer) {
        clearTimeout(this.breathTimer);
        this.breathTimer = 0;
      }
      this.breeze = 0;
      if ((!this.breathEnabled && !this.breathWeight) || this.hasAttribute('pose')) return false;
      // Follow changes in attention without stepping the whole head vertically
      // when a gesture starts or ends. Ambient sampling does not hold the RAF.
      const now = performance.now();
      // The renderer resets its frame clock when waking from an idle timer.
      const elapsedMs = Math.max(0, now - (this.breathSample ?? now));
      // A throttled timer or a long decode must not skip a whole inhale.
      this.breathStart += Math.max(0, elapsedMs - Math.max(100, (this.breathDelay || 40) + 40));
      dt = Math.max(dt, Math.min(.1, elapsedMs / 1000));
      this.breathSample = now;
      const quiet = !this.breathEnabled || this.grooveBpm || this.agentState !== 'idle';
      const target = quiet ? 0 : this.layers.action || this.drag ? .34 : 1;
      this.breathWeight += (target - this.breathWeight) * -Math.expm1(-dt / (target === 1 ? .22 : .11));
      this.breathFocus += (Number(this.following) - this.breathFocus) * -Math.expm1(-dt / .16);
      if (quiet && this.breathWeight < .001) {
        this.breathWeight = 0;
        return false;
      }
      // Faster inhalation, longer exhalation and a short rest. The fringe
      // follows the head with phase lag instead of scaling the canvas.
      const elapsed = (now - this.breathStart) / (this.breathPeriod || 4800);
      const cycles = elapsed + .035 * Math.sin(elapsed * 1.7);
      const phase = cycles % 1;
      const theta = Math.PI * (phase < .39 ? phase / .39 : 1 + Math.min(1,(phase-.39)/.54));
      const volume = .5 - .5 * Math.cos(theta);
      const drift = Math.sin(cycles * Math.PI);
      const weight = this.breathWeight;
      const fx = this.fx;
      fx.y += weight * (.018 * volume - .008);
      fx.sy += weight * .008 * (volume - .5);
      fx.breathPitch = weight * (1.0 - 2.45 * volume);
      fx.roll += weight * drift * (1.05 - .55 * this.breathFocus);
      this.breeze = weight * (.016 * Math.sin(cycles * Math.PI * 2 - .75) + .009 * drift);
      return true;
    }

    // The host owns window position and the hit mask. Only the rig trails a
    // drag. Let the drive decay even if the pointer stops sending samples.
    _dragVelocity(x, y) {
      if (!this.canAnimate() || this.hasAttribute('pose')) return;
      if (!this.drag && !x && !y) return;
      const d = this.drag ??= { x: 0, y: 0, vx: 0, vy: 0 };
      d.tx = Math.tanh(finite(x) / 900);
      d.ty = Math.tanh(finite(y) / 900);
      currentRenderer(this)?.wake(this);
    }

    // Advance the actions and the springs; returns true once everything has settled.
    step(dt) {
      if (!this.canAnimate()) return true;
      dt = clamp(finite(dt), [0, .1]);
      const previous = this.fx;
      this.contact = Math.max(0, this.contact - 1.4 * dt);
      this.advance(dt);
      const breathing = this.breathe(dt);
      // Keep the keyframe clock distinct from the maximum physical impulse.
      dt = Math.min(dt, .05);
      const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
      const h = dt / steps;
      const [hy, hp] = this.headTarget();
      const hasBackExtraLag = (this.config.backExtra?.lag ?? 0) > 0;
      const hasAhoge = !!this.ahogeTex;
      const hasNape = this.config.backRecess?.joined && this.config.locks?.maxSwing > 0;
      const rig = this.config;
      const drag = this.drag;
      if (drag) {
        const decay = Math.exp(-h * 15);
        for (let i = 0; i < steps; i++) {
          [drag.x, drag.vx] = spring(drag.x, drag.vx, drag.tx, DRAG_SPRING, h);
          [drag.y, drag.vy] = spring(drag.y, drag.vy, drag.ty, DRAG_SPRING, h);
          drag.tx *= decay;
          drag.ty *= decay;
        }
        this.fx.roll -= 4.2 * drag.x;
        this.fx.x -= .009 * drag.x;
        this.fx.pitch -= 1.6 * drag.y;
        this.fx.sy += .022 * Math.abs(drag.y);
        if (Math.hypot(drag.tx, drag.ty, drag.x, drag.y, drag.vx / 12, drag.vy / 12) < .002) this.drag = null;
      }
      for (let i = 0; i < steps; i++) {
        [this.yaw, this.vy] = spring(this.yaw, this.vy, hy, this.returning ? REST_SPRING : HEAD_SPRING, h, rig.headYaw);
        [this.pitch, this.vp] = spring(this.pitch, this.vp, hp, this.returning ? REST_SPRING : PITCH_SPRING, h, rig.headPitch);
        const [ex, ey] = this.eyeTarget();
        [this.ex, this.vex] = spring(this.ex, this.vex, ex, EYE_SPRING, h, rig.eyes?.x);
        [this.ey, this.vey] = spring(this.ey, this.vey, ey, EYE_SPRING, h, rig.eyes?.y);
        // Hair follows the path through this frame, not its final pose for
        // every substep. This keeps accessory lag consistent at 24 and 120 Hz.
        const t = (i + .5) / steps;
        const [headYawNow, headPitchNow] = this.headPose(
          previous.yaw + (this.fx.yaw - previous.yaw) * t,
          previous.pitch + (this.fx.pitch - previous.pitch) * t);
        [this.lockYaw, this.vLock] = spring(this.lockYaw, this.vLock, headYawNow, LOCK_SPRING, h);
        if (hasNape) {
          [this.napeYaw, this.vNapeYaw] = spring(this.napeYaw, this.vNapeYaw, this.lockYaw, NAPE_SPRING, h);
          [this.napePitch, this.vNapePitch] = spring(this.napePitch, this.vNapePitch, headPitchNow, NAPE_SPRING, h);
        }
        if (hasBackExtraLag) {
          [this.backExtraYaw, this.vBackExtra] = spring(this.backExtraYaw, this.vBackExtra, headYawNow, BACK_EXTRA_SPRING, h);
        } else {
          this.backExtraYaw = headYawNow;
          this.vBackExtra = 0;
        }
        if (hasAhoge) {
          [this.ahogeYaw, this.vAhogeYaw] = spring(this.ahogeYaw, this.vAhogeYaw, headYawNow, AHOGE_SPRING, h);
          [this.ahogePitch, this.vAhogePitch] = spring(this.ahogePitch, this.vAhogePitch, headPitchNow, AHOGE_BOB_SPRING, h);
        } else {
          this.ahogeYaw = headYawNow;
          this.vAhogeYaw = 0;
          this.ahogePitch = headPitchNow;
          this.vAhogePitch = 0;
        }
        // Underdamped jelly spring (volume-keeping squash & stretch), sub-stepped like the rest.
        [this.jelly, this.vJelly] = spring(this.jelly, this.vJelly, this.jellyTarget, JELLY_SPRING, h);
      }
      // Optional BPM groove: one soft jelly nod per beat (guarded — default 0 keeps the
      // zero-idle-RAF contract and the v1 pixel baseline byte-identical).
      if (this.grooveBpm > 0) {
        this.groovePhase = (this.groovePhase + dt * (this.grooveBpm / 60) * Math.PI * 2) % (Math.PI * 4);
        this.jelly = Math.sin(this.groovePhase) * 0.032;
        this.jellyTarget = this.jelly;
        this.vJelly = 0;
        this.fx.roll += Math.sin(this.groovePhase * .5) * 3.2;
      }
      // Bounded exponential decay: blush / wing-flap / twinkle afterglow settles to zero in
      // ~1.8–2.4s, so the renderer can drop this avatar from its active set (zero idle RAF).
      const decayFast = Math.exp(-dt * 4.6);
      const decaySlow = Math.exp(-dt * 3.1);
      this.blushBoost = this.blushBoost > 1e-3 ? this.blushBoost * decaySlow : 0;
      this.flapEnergy = this.flapEnergy > 1e-3 ? this.flapEnergy * decayFast : 0;
      this.twinkleEnergy =
        (this.agentState === 'thinking' || this.agentState === 'speaking') && this.frontExtraTex
          ? Math.max(0.65, this.twinkleEnergy)
          : this.twinkleEnergy > 1e-3 ? this.twinkleEnergy * decaySlow : 0;
      if (this.flapEnergy > 0 || this.twinkleEnergy > 0 || this.thinkingEyes()) {
        this.fxClock = (this.fxClock + dt) % 600;
      }
      const [ex, ey] = this.eyeTarget();
      const done =
        !this.busy() &&
        Math.abs(hy - this.yaw) < 0.02 &&
        Math.abs(hp - this.pitch) < 0.02 &&
        Math.abs(this.vy) < 0.05 &&
        Math.abs(this.vp) < 0.05 &&
        Math.abs(ex - this.ex) < 2e-5 &&
        Math.abs(ey - this.ey) < 2e-5 &&
        Math.abs(this.vex) < 1e-4 &&
        Math.abs(this.vey) < 1e-4 &&
        Math.abs(this.lockYaw - this.yaw) < 0.05 &&
        Math.abs(this.vLock) < 0.2 &&
        (!hasNape ||
          (Math.abs(this.napeYaw - this.yaw) < 0.05 && Math.abs(this.vNapeYaw) < 0.2 &&
            Math.abs(this.napePitch - this.pitch) < 0.05 && Math.abs(this.vNapePitch) < 0.2)) &&
        (!hasBackExtraLag || (Math.abs(this.backExtraYaw - this.yaw) < 0.05 && Math.abs(this.vBackExtra) < 0.2)) &&
        (!hasAhoge ||
          (Math.abs(this.ahogeYaw - this.yaw) < 0.05 &&
            Math.abs(this.vAhogeYaw) < 0.2 &&
            Math.abs(this.ahogePitch - this.pitch) < 0.05 &&
            Math.abs(this.vAhogePitch) < 0.2));
      if (done) {
        this.yaw = hy;
        this.pitch = hp;
        [this.ex, this.ey] = this.eyeTarget();
        this.vy = this.vp = this.vex = this.vey = 0;
        this.lockYaw = this.yaw;
        this.vLock = 0;
        this.resetNape(this.yaw, this.pitch);
        this.backExtraYaw = this.yaw;
        this.vBackExtra = 0;
        this.ahogeYaw = this.yaw;
        this.vAhogeYaw = 0;
        this.ahogePitch = this.pitch;
        this.vAhogePitch = 0;
        this.jelly = this.jellyTarget;
        this.vJelly = 0;
        this.blushBoost = 0;
        this.flapEnergy = 0;
        this.twinkleEnergy = 0;
        // The ambient pass yields the animation loop between samples.
        if (breathing) this.breathTimer = setTimeout(this.onBreath, this.breathDelay || 40);
      }
      return done;
    }

    // ---- expressions and actions ----

    // Play an action: a name from BotAvatar.clips ('blink', 'nod', 'shake', 'happy',
    // 'angry') or a clip { tracks: { channel: [[time, value, ease], …] }, layer? }.
    // Resolves when it's over (or replaced by another action, or the element is removed).
    play(what) {
      const clip = typeof what === 'string' ? CLIPS[what] : what;
      if (!clip?.tracks) return Promise.reject(new Error(`bot-avatar: unknown action "${what}"`));
      if (!this.canAnimate()) return Promise.resolve();
      const layer = clip.layer === 'blink' ? 'blink' : 'action';
      if (layer === 'blink' && this.fx.lid < 0.5) return Promise.resolve(); // eyes are shut already (^ ^)
      if (clip.tracks.lid) this.microSaccade = null;
      if (layer === 'action') {
        // Head tracks already drive the tuft. Reserve the extra impulse for contact.
        if (this.backExtraTex) this.flapEnergy = Math.max(this.flapEnergy, .46);
        if (this.frontExtraTex || this.backExtraTex) this.twinkleEnergy = Math.max(this.twinkleEnergy, .58);
        if (clip.tracks.lid && this.layers.blink) {
          this.layers.blink.done();
          this.layers.blink = null;
        }
        // A burst must not sum dozens of squashes, or restart their unseen future keys.
        if (this.layers.action) this.handoff = { pose: this.computeFx(), age: 0 };
      }
      return new Promise((done) => {
        this.layers[layer]?.done();
        this.layers[layer] = { clip, t: 0, end: clipDuration(clip), from: { ...this.fx }, done };
        if (this.tex) getRenderer(this).wake(this);
      });
    }

    // Hold an expression (the `expression` attribute): 'neutral' | 'happy' | 'angry'.
    setExpression(name) {
      const to = EXPRESSIONS[name] || EXPRESSIONS.neutral;
      if (to === this.expr) return;
      const from = this.computeFx(['expr']);
      this.expr = to;
      this.layers.expr?.done();
      this.layers.expr = null;
      if (this.tex && this.canAnimate()) {
        const clip = expressionClip(from, to);
        this.layers.expr = { clip, t: 0, end: clipDuration(clip), from, done() {} };
        getRenderer(this).wake(this);
      } else {
        this.fx = this.computeFx();
        if (!this.inactive && this.isConnected) currentRenderer(this)?.draw(this);
      }
    }

    // ---- mouthless chibi interactions (jelly poke / voice envelope / AI agent state) ----

    /** Trigger a volume-keeping jelly squash & stretch with blush warmth and a bounded
     *  wing-flap / star-twinkle afterglow (face poke, head pat, speech bubble pop). */
    poke(strength = 0.14) {
      if (!this.canAnimate()) return;
      // Allow an immediate stronger follow-up, but only inject the difference.
      // Capping velocity alone still lets repeated inputs compress every frame.
      const s = clamp(finite(Number(strength), .14), [.02, .3]) - this.contact;
      if (s <= 0) return;
      this.contact += s;
      this.vJelly = Math.max(-3.4, this.vJelly - s * 14);
      if (this.ahogeTex) {
        this._pokeDir = -this._pokeDir;
        this.vAhogeYaw = clamp(this.vAhogeYaw + this._pokeDir * s * 630, [-145, 145]);
        this.vAhogePitch = Math.max(-125, this.vAhogePitch - s * 520);
      }
      this.blushBoost = Math.min(.6, this.blushBoost + s * 1.8);
      if (this.backExtraTex) this.flapEnergy = Math.max(this.flapEnergy, s * 3);
      if (this.frontExtraTex || this.backExtraTex) this.twinkleEnergy = Math.max(this.twinkleEnergy, s * 3);
      if (this.tex) getRenderer(this).wake(this);
    }

    /** Feed a 0..1 real-time voice / music amplitude envelope: the mouthless dango head
     *  bounces softly with the sound (no mouth, no lip-sync — volume-keeping jelly only). */
    setVoiceAmplitude(amp) {
      if (!this.canAnimate()) return;
      const a = clamp(finite(Number(amp)), [0, 1]);
      if (!a && !this.jellyTarget) return;
      this.jellyTarget = a * .068;
      if (a > .01 && this.frontExtraTex) this.twinkleEnergy = Math.max(this.twinkleEnergy, a * .45);
      if (this.tex) getRenderer(this).wake(this);
    }

    /** Set the assistant state: idle, thinking, reading, speaking or sleepy. Thinking swaps the
     *  bean eyes for a rotating twin-star orbit ring; leaving it blinks back to normal. */
    setAgentState(state) {
      const next = ['thinking', 'speaking', 'reading', 'sleepy'].includes(state) ? state : 'idle';
      if (this.agentState === next) return;
      const prev = this.agentState;
      this.agentState = next;
      this.scheduleBlink();
      if (next === 'idle') this.jellyTarget = 0;
      if (prev === 'thinking' && next !== 'thinking') this.play('blink');
      if ((next === 'thinking' || next === 'speaking') && this.frontExtraTex && this.canAnimate())
        this.twinkleEnergy = Math.max(this.twinkleEnergy, 0.8);
      if (this.tex) getRenderer(this).wake(this);
    }

    /** Optional music-beat groove mode: 0 (default) = fully off, so the zero-idle-RAF
     *  baseline is untouched. While > 0 the dango head gives one soft jelly nod per beat
     *  and sways ±3.2° in roll; setGrooveBpm(0) lets the spring settle back within ~0.3s
     *  and the renderer drops the avatar from its active set again. */
    setGrooveBpm(bpm = 0) {
      const val = clamp(finite(Number(bpm)), [0, 200]);
      this.grooveBpm = val;
      this.groovePhase = 0;
      if (val === 0) this.jellyTarget = 0;
      if (this.tex) getRenderer(this).wake(this);
    }

    thinkingEyes() {
      return !this.still && this.agentState === 'thinking' && !!this.eyesTex && !!this.eyeGeo && this.config.eyes?.mode === 'sprite';
    }

    busy() {
      if (!this.canAnimate()) return false;
      // Bounded chibi energy keeps the RAF loop alive only while something is actually
      // moving; once it decays below threshold (and no thinking state), the avatar sleeps.
      const chibiBusy =
        this.grooveBpm > 0 ||
        Math.abs(this.jelly - this.jellyTarget) > 1e-4 ||
        Math.abs(this.vJelly) > 1e-4 ||
        this.blushBoost > 1e-3 ||
        this.flapEnergy > 1e-3 ||
        this.twinkleEnergy > 1e-3 ||
        this.thinkingEyes();
      return !!(this.layers.expr || this.layers.action || this.layers.blink || this.microSaccade || this.handoff || this.drag || chibiBusy);
    }

    advance(dt) {
      if (this.microSaccade && (this.microSaccade.age += dt) >= .225) this.microSaccade = null;
      for (const name of LAYERS) {
        const c = this.layers[name];
        if (!c) continue;
        c.t += dt;
        if (c.t >= c.end) {
          this.layers[name] = null;
          if ((c.clip === CLIPS.blink || c.clip === CLIPS.blink2) && this.canBlink()) {
            this.microSaccade = { age: c.t - c.end, direction: this.ex > 0 ? -1 : 1 };
          }
          c.done();
        }
      }
      if (this.handoff && (this.handoff.age += dt) >= HANDOFF) this.handoff = null;
      this.fx = this.computeFx();
    }

    // Every channel's value right now: the expression, then the clips layered on top.
    computeFx(layers = LAYERS) {
      const fx = { ...EXPRESSIONS.neutral, ...this.expr, yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, sy: 0 };
      if (this.agentState === 'sleepy' && this.expr === EXPRESSIONS.neutral && !this.still) fx.lid = EXPRESSIONS.sleepy.lid;
      const apply = (c) => {
        for (const ch in c.clip.tracks) {
          const keys = c.clip.tracks[ch];
          if (!keys?.length) continue;
          if (EYE_CHANNELS.has(ch)) fx[ch] = finite(sampleTrack(keys, c.t, fx[ch], c.from[ch]), fx[ch]);
          else if (BODY_CHANNELS.includes(ch)) fx[ch] += finite(sampleTrack(keys, c.t, 0, 0));
        }
      };
      for (const name of layers) {
        const c = this.layers[name];
        if (c) apply(c);
        if (name === 'action' && this.handoff) {
          const { pose, age } = this.handoff;
          const w = 1 - smoothstep(0, HANDOFF, age);
          for (const ch of BODY_CHANNELS) if (pose[ch]) fx[ch] += w * (pose[ch] - fx[ch]);
          for (const ch of EYE_CHANNELS) {
            if (!c?.clip.tracks[ch] && pose[ch] != null) fx[ch] += w * (pose[ch] - (fx[ch] || 0));
          }
        }
      }
      if (this.still) for (const ch of BODY_CHANNELS) fx[ch] = 0;
      return fx;
    }

    // Head direction with the action's motion added (allowed a little past the follow limits).
    headPose(yaw = this.fx.yaw, pitch = this.fx.pitch) {
      if (!yaw && !pitch) return [this.yaw, this.pitch];
      const r = this.config;
      const m = ACTION_MARGIN;
      return [
        clamp(this.yaw + yaw, [r.headYaw[0] - m, r.headYaw[1] + m]),
        clamp(this.pitch + pitch, [r.headPitch[0] - m, r.headPitch[1] + m]),
      ];
    }


    // Repaint the current pose while its WebGL drawing buffer is valid.
    // Preserve the old rig's bleed even after the element has a new rig.
    captureFrame() {
      const r = currentRenderer(this);
      if (!r || !this.tex || !this.canvas.isConnected || !this.canvas.width) return null;
      const sheet = document.createElement('canvas');
      sheet.width = sheet.height = Math.min(this.canvas.width, 720);
      const bleed = bleedOf(this.config) * 100;
      sheet.style.cssText = 'position:absolute;left:-'+bleed+'%;top:-'+bleed+'%;width:'+(100+2*bleed)+'%;height:auto;pointer-events:none';
      r.draw(this);
      sheet.getContext('2d').drawImage(this.canvas, 0, 0, sheet.width, sheet.height);
      return sheet;
    }

    // Snapshot a single, open-eyed frame while the companion is behind its journal.
    // Use the existing device and textures, restoring the live pose before compositing.
    printPortrait() {
      const r=currentRenderer(this);
      if(!r||!this.tex||!this.canvas.isConnected||!this.canvas.width)return null;
      const old={fx:this.fx,yaw:this.yaw,pitch:this.pitch,ex:this.ex,ey:this.ey,
        lockYaw:this.lockYaw,backExtraYaw:this.backExtraYaw,jelly:this.jelly,
        napeYaw:this.napeYaw,napePitch:this.napePitch,breeze:this.breeze,ahogeYaw:this.ahogeYaw,ahogePitch:this.ahogePitch};
      try{
        Object.assign(this,{fx:this.computeFx([]),yaw:0,pitch:-1,ex:0,ey:0,lockYaw:0,backExtraYaw:0,jelly:0,
          napeYaw:0,napePitch:-1,breeze:0,ahogeYaw:0,ahogePitch:-1});
        r.draw(this);
        const sheet=document.createElement('canvas');
        sheet.width=sheet.height=Math.min(this.canvas.width,640);
        const c=sheet.getContext('2d');
        c.drawImage(this.canvas,0,0,sheet.width,sheet.height);
        return sheet.toDataURL('image/png');
      }finally{
        Object.assign(this,old);
        r.draw(this);
      }
    }

    setSuspended(value) {
      if (!!this.suspended === !!value) return;
      this.suspended = !!value;
      this.syncActivity();
    }

    // Docked and click-through pets keep a visible frame without an idle loop.
    setMotionPaused(value) {
      if (!!this.motionPaused === !!value) return;
      this.motionPaused = !!value;
      this.syncActivity();
    }

    canAnimate() {
      return mounted.has(this) && this.isConnected && !this.inactive && !this.still;
    }

    syncActivity() {
      if (!mounted.has(this)) return;
      const r = currentRenderer(this);
      const inactive = hidden() || !!this.suspended || !this.canvas.isConnected || !!r?.lost || !!r?.gl.isContextLost();
      const still = reduced() || !!this.motionPaused;
      if (this.inactive === inactive && this.still === still) return;
      const wasInactive = this.inactive;
      this.inactive = inactive;
      this.still = still;
      if (inactive !== wasInactive) this.watchSize(!inactive);
      if (!this.canAnimate()) {
        this.detachTracking();
        r?.sleep(this);
        clearTimeout(this.breathTimer);
        this.breathTimer = 0;
        this.clearActions();
        this.clearEnergy();
        this.resetLook();
        if (still || hidden() || r?.lost) this.relay?.clear();
      } else if (this.tracking) this.bindTracking();
      if (inactive) return this.releaseGraphics();
      if (wasInactive) return this.load();
      this.scheduleBlink();
      if (still) r?.draw(this);
      else r?.wake(this);
    }

    canBlink() {
      return this.canAnimate() && this.tex && this.eyeGeo && !this.hasAttribute('pose') &&
        !['off', 'false', 'none'].includes(this.getAttribute('blink')) && !reduced() && !hidden();
    }

    naturalBlink(sweep) {
      if (!this.canBlink() || this.layers.action || this.layers.expr || this.layers.blink ||
          this.microSaccade || this.fx.lid <= .6 || this.fx.wink || this.drag) return false;
      const b = this.getBoundingClientRect();
      if (!b.width || b.bottom <= 0 || b.right <= 0 || b.top >= innerHeight || b.left >= innerWidth) return false;
      this.play(!sweep && Math.random() < .1 ? 'blink2' : 'blink');
      return true;
    }

    trackSweep(yaw) {
      const now = performance.now(), trail = this.gazeTrail;
      while (trail.length && now - trail[0].time > 150) trail.shift();
      // Count accumulated motion, not just consecutive pointer packets. Consume
      // the entire sweep even on a miss so a high polling rate gets one roll.
      if (trail.some(p => Math.abs(yaw - p.yaw) > 22)) {
        trail.length = 0;
        if (Math.random() < .35 && this.naturalBlink(true)) this.scheduleBlink();
      }
      trail.push({ time: now, yaw });
    }

    scheduleBlink() {
      clearTimeout(this.blinkTimer);
      this.blinkTimer = 0;
      if (!this.canBlink()) return;
      const factor = this.agentState === 'speaking' ? .8 :
        this.agentState === 'thinking' || this.agentState === 'reading' ? 1.4 : 1;
      this.blinkTimer = setTimeout(() => {
        this.naturalBlink(false);
        this.scheduleBlink();
      }, (2600 + (Math.random() + Math.random()) * 1900) * factor);
    }

    // For tools: show an action frozen at time t (s), e.g. tools/poses.html?act=happy&t=0.3.
    _seek(what, t) {
      const clip = typeof what === 'string' ? CLIPS[what] : what;
      const layer = clip.layer === 'blink' ? 'blink' : 'action';
      this.layers[layer] = { clip, t, end: clipDuration(clip), from: this.computeFx(['expr']), done() {} };
      this.fx = this.computeFx();
      this.lockYaw = this.headPose()[0];
      this.backExtraYaw = this.lockYaw;
      this.ahogeYaw = this.lockYaw;
      this.ahogePitch = this.headPose()[1];
      this.resetNape(this.lockYaw, this.ahogePitch);
      currentRenderer(this)?.draw(this);
    }
  }

  // Every attribute is also a string property (el.rig = 'mine', el.pose = [10, -5]), so
  // frameworks that prefer setting properties (React 19, Vue) just work. null removes it.
  const REFLECTED_ATTRS = {
    rig: 'rig',
    pack: 'pack',
    track: 'track',
    pose: 'pose',
    idle: 'idle',
    src: 'src',
    eyes: 'eyes',
    hair: 'hair',
    back: 'back',
    backExtra: 'back-extra',
    frontExtra: 'front-extra',
    ahoge: 'ahoge',
    eyeStyle: 'eye-style',
    legibilityHalo: 'legibility-halo',
    fallback: 'fallback',
    expression: 'expression',
    blink: 'blink',
  };
  const REFLECTED = Object.keys(REFLECTED_ATTRS);
  for (const name of REFLECTED) {
    const attr = REFLECTED_ATTRS[name];
    Object.defineProperty(BotAvatar.prototype, name, {
      configurable: true,
      get() {
        return this.getAttribute(attr);
      },
      set(v) {
        if (attr === 'legibility-halo' && typeof v === 'boolean') this.setAttribute(attr, v ? 'on' : 'off');
        else if (v == null || v === false) this.removeAttribute(attr);
        else this.setAttribute(attr, Array.isArray(v) ? v.join(' ') : String(v));
      },
    });
  }

  // Base styles: the element is the layout box; the canvas bleeds past it.
  const style = document.createElement('style');
  style.textContent = `
    bot-avatar { display: inline-block; position: relative; width: 48px; aspect-ratio: 1; flex: none; }
    bot-avatar > canvas {
      position: absolute; inset: calc(-1 * var(--bot-avatar-bleed, 0%));
      width: calc(100% + 2 * var(--bot-avatar-bleed, 0%)); height: auto; aspect-ratio: 1;
      pointer-events: none;
    }`;
  document.head.prepend(style);

  window.BotAvatar = BotAvatar;
  customElements.define('bot-avatar', BotAvatar);
})();
