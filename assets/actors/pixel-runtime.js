// Native integer grid. Anchors are measured in the original coordinate space,
// with fourteen pixels of transparent headroom above it in each packed cell.
const CHAR_DB = new Map(actors.map(a=>[a.id,a]));
const PLAYABLE_IDS = actors.filter(a=>!a.story).map(a=>a.id);
const BONUS_IDS = actors.filter(a=>a.story).map(a=>a.id);
const CLOAKED_REVEAL_RULE = Object.freeze({
  hiddenForm: "rover-cloaked",
  whenPlayerIsRoverMale: "rover-female-hooded",
  whenPlayerIsOther: "rover-male-hooded",
  description: "男漂泊者看到的神秘兜帽人最终真容为女漂泊者兜帽态；其余所有角色（含女漂泊者）看到的最终真容均为男漂泊者兜帽态。"
});

function resolveCloakedReveal(playerId) {
  return playerId === "rover-male" ? "rover-female-hooded" : "rover-male-hooded";
}

// Weapon skins use the same blade pivot.
const WEAPON_SKINS = {
  character_accent: { id: "character_accent", name: "角色共鸣打刀（默认）", blade: "katana", bladeLen: 21, dynamic: true },
  gothic_katana: {
    id: "gothic_katana", name: "黑金暗银打刀", blade: "katana", bladeLen: 21,
    hilt: "#231c2c", guard: "#e9c37c", steelDark: "#7e7894", steelLight: "#ece8f8",
    vfxMain: "#fff8ff", vfxEdge: "#c99cf0", kunai: "#ece8f8"
  },
  lily_rapier: {
    id: "lily_rapier", name: "白百合细剑", blade: "rapier", bladeLen: 22,
    hilt: "#f8f4f8", guard: "#e9c37c", steelDark: "#d8a8cc", steelLight: "#fff6fb",
    vfxMain: "#fff5fa", vfxEdge: "#f48ac0", kunai: "#ffd8eb"
  },
  inari_crimson: {
    id: "inari_crimson", name: "绯红残月太刀", blade: "katana", bladeLen: 21,
    hilt: "#1c151c", guard: "#d8a858", steelDark: "#7a2030", steelLight: "#ffccd4",
    vfxMain: "#ffe6ea", vfxEdge: "#e8344c", kunai: "#ff5c72"
  },
  shore_cyan: {
    id: "shore_cyan", name: "黑海岸高频光刃", blade: "tech", bladeLen: 20,
    hilt: "#1a2232", guard: "#68d8ff", steelDark: "#3688c8", steelLight: "#d8f8ff",
    vfxMain: "#ecfcff", vfxEdge: "#44c8ff", kunai: "#7ae4ff"
  },
  none: { id: "none", name: "空手素体", blade: null, bladeLen: 0, vfxMain: "#ffffff", vfxEdge: "#8beeff", kunai: "#ffffff" }
};

let activeWeaponSkinId = "character_accent";
const spriteCache = new Map();

function resolveSkinForChar(charMeta, overrideSkinId) {
  const sid = overrideSkinId || activeWeaponSkinId;
  const base = Object.prototype.hasOwnProperty.call(WEAPON_SKINS, sid) ? WEAPON_SKINS[sid] : WEAPON_SKINS.character_accent;
  if (!base.dynamic) return base;
  const [c0, c1, c2] = charMeta.colors;
  return {
    id: "dyn_" + charMeta.id,
    name: base.name,
    blade: "katana",
    bladeLen: charMeta.bladeLen || 21,
    hilt: "#1e1828",
    guard: c2 || "#f4e0a0",
    steelDark: c1 || "#7c78a8",
    steelLight: "#f4f6ff",
    vfxMain: c2 || "#ffffff",
    vfxEdge: c0 || "#8beeff",
    kunai: c0 || "#e8f4ff"
  };
}

function getWeaponSprites(skin) {
  if (!skin.blade) return { weapon: null, sheathFull: null, sheathEmpty: null };
  if (spriteCache.has(skin.id)) return spriteCache.get(skin.id);

  const buildWeapon = () => {
    const c = document.createElement("canvas");
    c.width = 32; c.height = 12;
    const g = c.getContext("2d");
    const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    const outline = "#181220";
    for (let x = 2; x <= 6; x++) { px(x, 5, outline); px(x, 6, skin.hilt); px(x, 7, outline); }
    px(1, 6, skin.guard);
    for (let y = 3; y <= 9; y++) px(7, y, outline);
    for (let y = 4; y <= 8; y++) px(8, y, skin.guard);
    const tipX = 6 + (skin.bladeLen ?? 21);
    if (skin.blade === "katana") {
      for (let x = 9; x <= tipX - 1; x++) {
        const curve = x > tipX - 8 ? (x > tipX - 3 ? -2 : -1) : 0;
        px(x, 5 + curve, outline);
        px(x, 6 + curve, skin.steelLight);
        px(x, 7 + curve, skin.steelDark);
        px(x, 8 + curve, outline);
      }
      px(tipX, 4, skin.steelLight); px(tipX + 1, 4, outline); px(tipX, 5, skin.steelDark);
    } else if (skin.blade === "rapier") {
      px(9, 4, skin.guard); px(9, 8, skin.guard); px(10, 5, skin.guard); px(10, 7, skin.guard);
      for (let x = 9; x <= tipX; x++) {
        px(x, 5, outline); px(x, 6, skin.steelLight); px(x, 7, x < 17 ? skin.steelDark : outline);
      }
      px(tipX + 1, 6, skin.steelLight);
    } else {
      for (let x = 9; x <= tipX - 1; x++) {
        px(x, 4, outline); px(x, 5, skin.steelLight); px(x, 6, skin.guard); px(x, 7, skin.steelDark); px(x, 8, outline);
      }
      px(tipX, 5, skin.steelLight); px(tipX + 1, 6, skin.guard); px(tipX, 7, outline);
    }
    return c;
  };

  const buildSheath = (includeHilt) => {
    const c = document.createElement("canvas");
    c.width = 32; c.height = 12;
    const g = c.getContext("2d");
    const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    const outline = "#16111d";
    const scabbardBody = skin.hilt || "#241d2e";
    const scabbardRim = skin.guard || "#e9c37c";
    if (includeHilt) {
      px(2, 6, scabbardRim);
      for (let x = 3; x <= 7; x++) { px(x, 5, outline); px(x, 6, skin.hilt); px(x, 7, outline); }
      for (let y = 4; y <= 8; y++) { px(8, y, outline); px(9, y, scabbardRim); }
    }
    for (let x = 10; x <= 26; x++) {
      px(x, 5, outline); px(x, 6, scabbardBody); px(x, 7, skin.steelDark || "#4c445c"); px(x, 8, outline);
    }
    px(10, 6, scabbardRim); px(10, 7, scabbardRim);
    px(25, 6, scabbardRim); px(26, 6, scabbardRim); px(27, 6, outline); px(27, 7, outline);
    return c;
  };

  const bundle = { weapon: buildWeapon(), sheathFull: buildSheath(true), sheathEmpty: buildSheath(false) };
  spriteCache.set(skin.id, bundle);
  return bundle;
}

function getSheathPose(animKey) {
  if (animKey === "death" || animKey === "respawn") return null;
  if (animKey === "double_jump_flip") return { x: 40, y: 52, angleDeg: 145 };
  if (animKey === "sprint" || animKey === "dash") return { x: 37, y: 51, angleDeg: 158 };
  if (animKey === "wall_slide") return { x: 41, y: 51, angleDeg: 122 };
  if (animKey === "jump_anticipation" || animKey === "land") return { x: 38, y: 54, angleDeg: 144 };
  if (animKey === "jump_ascent" || animKey === "fall" || animKey === "wall_kick") return { x: 38, y: 49, angleDeg: 142 };
  return { x: 38, y: 51, angleDeg: 142 };
}

// Share one scratch surface across actors. Room for the tip, trail and mirrored recovery.
const BUF_W = 176, BUF_H = 160, CELL_OX = 48, CELL_OY = 40, PIVOT_X = 88, PIVOT_Y = 112;
let sharedBuf = null, sharedCtx = null;
function getNativeBuffer() {
  if (!sharedBuf) {
    sharedBuf = document.createElement("canvas");
    sharedBuf.width = BUF_W;
    sharedBuf.height = BUF_H;
    sharedCtx = sharedBuf.getContext("2d");
  }
  sharedCtx.setTransform(1, 0, 0, 1, 0, 0);
  sharedCtx.clearRect(0, 0, BUF_W, BUF_H);
  sharedCtx.imageSmoothingEnabled = false;
  return { canvas: sharedBuf, g: sharedCtx };
}

// The tip has a two-pixel bend on a katana. Use the same endpoint for
// collision markers and the trail, even when the attack is mirrored.
function bladeTip(fx, fy, angle, skin) {
  const theta = angle * Math.PI / 180;
  const length = skin.blade ? skin.bladeLen + 2 : 0;
  const bend = skin.blade === 'katana' ? -2 : 0;
  return [fx + Math.cos(theta) * length - Math.sin(theta) * bend,
          fy + Math.sin(theta) * length + Math.cos(theta) * bend];
}

function drawPixelSlashArc(g, fx, fy, tip, arc, skin, phase) {
  if (phase >= 1) return;
  const [tx, ty] = tip;
  const theta = Math.atan2(ty - fy, tx - fx);
  const blade = Math.hypot(tx - fx, ty - fy);
  const dot = (x, y, color) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const strength = 1 - phase * phase;
  if (arc === 'vfx_pierce_lance') {
    for (let i = 0; i < Math.round(10 * strength); i++) {
      const x = tx + Math.cos(theta) * i, y = ty + Math.sin(theta) * i;
      if (i < 5) { dot(x, y-1, skin.vfxEdge); dot(x, y+1, skin.vfxEdge); }
      dot(x, y, skin.vfxMain);
    }
    return;
  }
  // The base of the cut follows the wrist. The body occludes the far end.
  const rising = arc === 'arc_rising_2', heavy = arc === 'arc_cleave_3';
  const reverse = arc === 'arc_turn_chase';
  const sweep = rising ? 1.64 : reverse ? 1.42 : heavy ? -1.94 :
    arc === 'arc_horiz_1' ? -1.36 : -2.26;
  const radius = blade + (rising ? 6 : 9);
  const cx = tx - Math.cos(theta) * radius, cy = ty - Math.sin(theta) * radius;
  const n = Math.ceil(radius * Math.abs(sweep) * 1.6 * strength);
  for (let i = 0; i <= n; i++) {
    const u = i / n, angle = theta + sweep * (1-u) * strength;
    const cs = Math.cos(angle), sn = Math.sin(angle);
    const r = radius - (1-u) * (1-u) * 6;
    const width = 1 + Math.floor((heavy ? 6 : 4) * strength * Math.sin(u * 2.9));
    for (let j = width - 1; j >= 0; j--) {
      dot(cx + cs * (r-j), cy + sn * (r-j),
          u > .24 && j < Math.max(1, width * .48) ? skin.vfxMain : skin.vfxEdge);
    }
    if (strength > .65 && u > .46 && u < .81) {
      dot(cx + cs * (r-width-2), cy + sn * (r-width-2), skin.vfxEdge);
    }
  }
}

function drawQuickDrawGlint(g, gx, gy, p, colMain, colEdge) {
  const r = Math.max(1, Math.round((1 - Math.abs(p * 2 - 1)) * 5));
  g.fillStyle = colEdge;
  g.fillRect(Math.round(gx) - r, Math.round(gy), r * 2 + 1, 1);
  g.fillRect(Math.round(gx), Math.round(gy) - r, 1, r * 2 + 1);
  g.fillStyle = colMain;
  g.fillRect(Math.round(gx) - 1, Math.round(gy) - 1, 3, 3);
}

function parseMotionIndex(m) {
  const idx = typeof m === "number" ? m : actions.indexOf(m);
  if (!Number.isInteger(idx) || idx < 0 || idx >= 6) throw new RangeError("Unknown motion " + m);
  return idx;
}

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// Follow each drawing's exposure. Only insert the 140 ms blink on the third breath.
function pickIdleFrameIdx(timeSec) {
  const t = Math.round(timeSec * 1000) % 4740;
  const phase = t % 1580;
  if (phase < 300) return 0;
  if (phase < 580) return 1;
  if (phase < 880) return 2;
  if (phase < 1160) return 3;
  if (phase < 1300 && t >= 3160) return 4;
  return 5;
}

// Patrol animates the same rig for attacks, evades and hurt reactions. Match the
// leading shoulder and forward step together: both dashes and strikes lean forward.
function decodePatrolPose(poseFn, timeSec) {
  const p = {
    tilt: 0, head: 0, arm: [0,0,0,0], wrist: [0,0], x: 500, y: 668, air: 0,
    feet: [0,0,0,0], toe: [0,0], lag: 0, fringe: 0, curl: 0, look: 0,
    lid: 0, sheathed: false, near: false
  };
  poseFn(p);
  if (!p.sheathed) return null;
  const pose = (anim, fIdx = 0) => ({anim, fIdx, drawn: false, glint: 0, vfx: false});
  const shoulder = p.arm[2], elbow = p.arm[3], step = p.feet[2];
  if (p.near) {
    if (p.x < 485 && p.tilt < -9 && p.lid < .45 && shoulder > 24) {
      return pose("hitstun");
    }
    if (p.air < -5 && ((shoulder > 58 && p.tilt > 15) || (p.tilt < -10 && shoulder > 15))) {
      return pose("dash");
    }
    if (p.air < -18 && p.tilt > -10 && p.x <= 505 && shoulder < -8) return pose("throw_blade");
    if (step >= 18 || (p.x >= 506 && shoulder < 26)) {
      if (p.air < -35 && p.tilt < 0) return pose("air_spin_slash", 1);
      if (p.tilt > 20 && (elbow >= 10 || p.air < -24)) return pose("combo_slash_3_finisher", 1);
      if (p.wrist[1] < -20 || elbow < -17 && p.air < -6) return pose("combo_slash_2", 1);
      if (shoulder < 0 && p.tilt > 10) return pose("pierce_dash");
      return pose("combo_slash_1", 1);
    }
    if (shoulder < -15 || elbow < -68) return pose("combo_slash_3_finisher");
    return pose(elbow > 20 ? "combo_slash_2" : "combo_slash_1");
  }
  if (p.tilt > 3 || Math.abs(p.feet[0]) > 3 || Math.abs(step) > 3) {
    return pose("sprint", Math.floor(timeSec * 12) % 6);
  }
  return null;
}

function resolveAnimState(mIdx, u, timeSec, opts) {
  const effectsOn = opts.effects !== false;

  if (mIdx === 0) {
    // Patrol pose callback takes priority if provided
    if (typeof opts.pose === "function") {
      const decoded = decodePatrolPose(opts.pose, timeSec);
      if (decoded) return decoded;
    }
    // Jump phase (back-sheathed!)
    if (opts.jump !== undefined && opts.jump > 0.001) {
      const j = clamp01(opts.jumpPhase ?? opts.jump);
      if (j < 0.14) return { anim: "jump_anticipation", fIdx: 0, drawn: false, glint: 0, vfx: false };
      if (j < 0.48) return { anim: "jump_ascent", fIdx: 0, drawn: false, glint: 0, vfx: false };
      if (j < 0.72) return { anim: "double_jump_flip", fIdx: j < 0.60 ? 0 : 1, drawn: false, glint: 0, vfx: false };
      if (j < 0.90) return { anim: "fall", fIdx: 0, drawn: false, glint: 0, vfx: false };
      return { anim: "land", fIdx: 0, drawn: false, glint: 0, vfx: false };
    }
    // Harbor stun / dash / sprint
    if (opts.lean !== undefined && opts.lean <= -0.65) {
      return { anim: "hitstun", fIdx: Math.floor(timeSec * 10) % 2, drawn: false, glint: 0, vfx: false };
    }
    if (opts.lean !== undefined && opts.lean >= 0.85) {
      return { anim: "dash", fIdx: 0, drawn: false, glint: 0, vfx: false };
    }
    if (opts.run !== undefined) {
      const twoPi = Math.PI * 2;
      const ph = ((opts.run % twoPi) + twoPi) % twoPi;
      const fIdx = Math.floor((ph / twoPi) * 6) % 6;
      return { anim: "sprint", fIdx, drawn: false, glint: 0, vfx: false };
    }
    return { anim: "idle", fIdx: pickIdleFrameIdx(timeSec), drawn: false, glint: 0, vfx: false };
  }

  if (mIdx === 1) {
    // 3-hit combo attack (Quick-Draw!)
    const part = opts.part || 1;
    const anim = part === 2 ? "combo_slash_2" : (part >= 3 ? "combo_slash_3_finisher" : "combo_slash_1");
    const glint = (u >= 0.03 && u <= 0.22) ? (u - 0.03) / 0.19 : 0;
    if (u < 0.34) return { anim, fIdx: 0, drawn: true, glint, vfx: false };
    if (u < 0.78) return { anim, fIdx: 1, drawn: true, glint: 0, vfx: effectsOn };
    return { anim: "idle", fIdx: 0, drawn: u < 0.92, glint: 0, vfx: false };
  }

  if (mIdx === 2) {
    // Skill: Throw blade -> Pierce dash -> Turn-back slash
    if (u < 0.26) return { anim: "throw_blade", fIdx: u < 0.13 ? 0 : 1, drawn: false, glint: 0, vfx: effectsOn, throwKunai: u >= 0.13 };
    if (u < 0.58) {
      const g = (u >= 0.26 && u <= 0.36) ? (u - 0.26) / 0.10 : 0;
      return { anim: "pierce_dash", fIdx: 0, drawn: true, glint: g, vfx: effectsOn };
    }
    if (u < 0.86) return { anim: "turn_back_slash", fIdx: 0, drawn: true, glint: 0, vfx: effectsOn };
    return { anim: "idle", fIdx: 0, drawn: u < 0.94, glint: 0, vfx: false };
  }

  if (mIdx === 3) {
    // Ultimate: Gather -> Leap -> Air Spin Slash -> Heavy Finisher Cleave -> Land
    if (u < 0.14) return { anim: "jump_anticipation", fIdx: 0, drawn: false, glint: 0, vfx: false, ultAura: u / 0.14 };
    if (u < 0.26) return { anim: "jump_ascent", fIdx: 0, drawn: false, glint: 0, vfx: false, ultAura: 0.9 };
    if (u < 0.36) return { anim: "double_jump_flip", fIdx: u < 0.31 ? 0 : 1, drawn: false, glint: 0, vfx: false, ultAura: 1.0 };
    if (u < 0.62) {
      const spinStep = Math.floor((u - 0.36) * 28) % 2;
      const g = (u >= 0.36 && u <= 0.42) ? (u - 0.36) / 0.06 : 0;
      return { anim: "air_spin_slash", fIdx: spinStep, drawn: true, glint: g, vfx: effectsOn, ultAura: 1.0 };
    }
    if (u < 0.86) {
      const isHit = u >= 0.70;
      return { anim: "combo_slash_3_finisher", fIdx: isHit ? 1 : 0, drawn: true, glint: 0, vfx: effectsOn && isHit, ultAura: isHit ? 1.0 : 0.7 };
    }
    if (u < 0.94) return { anim: "land", fIdx: 0, drawn: false, glint: 0, vfx: false };
    return { anim: "idle", fIdx: 0, drawn: false, glint: 0, vfx: false };
  }

  if (mIdx === 4) {
    // Defeat: Hitstun -> Full 6-frame themed dissolve (bubbles / cloak vanish / petals)
    if (u < 0.22) return { anim: "hitstun", fIdx: u < 0.11 ? 0 : 1, drawn: false, glint: 0, vfx: false };
    const du = (u - 0.22) / 0.78;
    const dIdx = Math.min(5, Math.floor(du * 6));
    return { anim: "death", fIdx: dIdx, drawn: false, glint: 0, vfx: false };
  }

  // Victory (mIdx === 5): Respawn heroic rise -> calm triumphant stance
  if (u < 0.58) {
    const rIdx = Math.min(5, Math.floor((u / 0.58) * 6));
    return { anim: "respawn", fIdx: rIdx, drawn: false, glint: 0, vfx: false };
  }
  return { anim: "idle", fIdx: pickIdleFrameIdx(timeSec), drawn: false, glint: 0, vfx: false };
}

function renderNativeComposite(atlasImg, charMeta, st, skin) {
  const { canvas, g } = getNativeBuffer();
  const animDef = charMeta.anims[st.anim] || charMeta.anims.idle;
  const fArr = animDef.f[st.fIdx % animDef.f.length] || animDef.f[0];
  // [col, dur, x, y, ang, zFront, vis, arc, tx, ty]
  const col = fArr[0], fx = fArr[2], fy = fArr[3];
  const ang = fArr[4] + (st.rotate || 0);
  const tip = bladeTip(fx, fy, ang, skin);
  const zFront = fArr[5] === 1, vis = fArr[6] === 1, arc = fArr[7], tx = fArr[8], ty = fArr[9];
  const row = animDef.r;

  const sprites = getWeaponSprites(skin);
  const sp = getSheathPose(st.anim);

  g.save();
  g.translate(CELL_OX, CELL_OY);

  // Optional subtle pixel aura ring during ultimate
  if (st.ultAura && st.ultAura > 0.05) {
    const [c0, , c2] = charMeta.colors;
    g.save();
    g.globalAlpha = 0.35 * st.ultAura;
    g.fillStyle = c0;
    g.fillRect(28, 69, 24, 3);
    g.fillStyle = c2;
    g.fillRect(32, 70, 16, 2);
    g.restore();
  }

  // Layer 0 (Behind Back): Scabbard (full sword when sheathed; empty scabbard when drawn)
  const sheathImg = st.drawn ? sprites.sheathEmpty : sprites.sheathFull;
  if (sheathImg && sp) {
    g.save();
    const [ox, oy] = charMeta.rig.sheath[row * 12 + col];
    g.translate(sp.x + ox, sp.y + oy);
    g.rotate(sp.angleDeg * Math.PI / 180);
    g.drawImage(sheathImg, -9, -6);
    g.restore();
  }

  const drawBlade = () => {
    if (!st.drawn || !sprites.weapon || !vis) return;
    g.save();
    g.translate(fx, fy);
    g.rotate(ang * Math.PI / 180);
    g.drawImage(sprites.weapon, -5, -6);
    g.restore();
  };

  if (st.drawn && sprites.weapon && st.vfx && arc) {
    drawPixelSlashArc(g, fx, fy, tip, arc, skin, st.fade || 0);
  }
  if (!zFront) drawBlade();
  g.drawImage(atlasImg, col * 80, row * 96, 80, 96, 0, -14, 80, 96);
  if (zFront) {
    drawBlade();
    // Bring the actual cuff and knuckles in front of the grip.
    if (st.drawn && sprites.weapon && vis && fArr[10]) {
      for (let i = 0; i < 4; i++) {
        const tone = fArr[10][i];
        if (tone) {
          g.fillStyle = tone;
          g.fillRect(fx + (i & 1) - 1, fy + (i >> 1) - 1, 1, 1);
        }
      }
    }
  }

  // Quick-draw metallic cross-glint
  if (st.glint && st.glint > 0 && sprites.weapon) {
    drawQuickDrawGlint(g, fx, fy - 2, st.glint, "#ffffff", skin.guard || "#ffe89a");
  }

  // Thrown kunai flash on skill frame
  if (st.throwKunai && sprites.weapon && st.vfx && tx > 0) {
    g.fillStyle = skin.kunai || "#ffffff";
    g.fillRect(tx + 3, ty, 7, 2);
    g.fillStyle = "#181220";
    g.fillRect(tx + 10, ty, 2, 1);
  }

  g.restore();
  return { canvas, fx, fy, tip };
}

async function loadPixelActor(id, opts = {}) {
  const meta = CHAR_DB.get(id);
  if (!meta) throw new Error("Unknown actor " + id);

  const img = new Image();
  const base = opts.base || here;
  img.src = new URL(meta.img, base).href;
  await img.decode();
  if (img.naturalWidth !== 960 || img.naturalHeight !== 384) throw new Error('Sprite grid mismatch: ' + id);

  // Tower passes a parabolic elevation. Recover the descending half per actor.
  let elevation = 0, descending = false;

  let alive = true;
  const motions = meta.motions;

  function resolveTiming(motion, timeSec) {
    const mIdx = parseMotionIndex(motion);
    const dur = motions[mIdx].duration;
    const safeT = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
    const rawU = safeT / dur;
    let u = mIdx === 0 ? (rawU % 1) : clamp01(rawU);
    // Retain the existing per-character combat clock, including delayed finishers.
    const contact = motions[mIdx].contact / dur;
    const key = [0, .34, .58, .70][mIdx];
    if (key && contact > 0 && contact < 1) {
      u = u < contact ? key * (u / contact) : key + (1 - key) * (u - contact) / (1 - contact);
    }
    return {
      mIdx, u,
      safeT,
      ended: mIdx > 0 && rawU >= 1,
      contact: motions[mIdx].contact
    };
  }

  function draw(ctx, motion = "idle", timeSec = 0, drawOpts = {}) {
    if (!alive) throw new Error("Actor released");
    const { mIdx, u, safeT, ended, contact } = resolveTiming(motion, timeSec);
    const { x = 0, y = 0, height = 220, facing = 1 } = drawOpts;
    const dir = facing === -1 ? -1 : 1;
    const scale = height / meta.rig.height;

    // Expedition already draws all equipped swords. Return the hand without a second blade.
    const skin = typeof drawOpts.pose === "function" ? WEAPON_SKINS.none : resolveSkinForChar(meta, drawOpts.weaponSkin);
    if (mIdx === 0 && drawOpts.jump != null && drawOpts.jumpPhase == null) {
      const h = clamp01(drawOpts.jump);
      if (h !== elevation) descending = h < elevation;
      elevation = h;
      drawOpts = {...drawOpts, jumpPhase: .5 + (descending ? .5 : -.5) * Math.sqrt(1 - h)};
    }
    const st = resolveAnimState(mIdx, u, safeT, drawOpts);
    if (drawOpts.effects === false) { st.glint = 0; st.ultAura = 0; }
    // The wrist stays on its authored pixel during anticipation and follow-through.
    // Use elapsed seconds for the trail so a long cinematic never freezes a slash.
    if (mIdx === 1) {
      const sign = drawOpts.part === 2 ? -1 : 1;
      if (u < .34) st.rotate = -sign * Math.round(14 * Math.sin(Math.PI * u / .34));
      else if (u < .78) st.rotate = sign * Math.round(12 * Math.sin(Math.PI * (u-.34) / .44));
    }
    if (mIdx === 1 || (mIdx === 3 && u >= .70)) {
      st.fade = clamp01((safeT - contact) / (mIdx === 1 ? .22 : .33));
    } else if (mIdx === 2 && u >= .26) {
      st.fade = clamp01((u < .58 ? u - .26 : u - .58) / .19);
    }
    const comp = renderNativeComposite(img, meta, st, skin);

    ctx.save();
    try {
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(dir * scale, scale);
      ctx.drawImage(comp.canvas, -PIVOT_X, -PIVOT_Y);
    } finally {
      ctx.restore();
    }

    const toWorld = (nx, ny) => [Math.round(x) + (nx - 40) * dir * scale, Math.round(y) + (ny - 72) * scale];
    return {
      ended,
      contact,
      animation: st.anim, frame: st.fIdx,
      head: toWorld(40, 32),
      rightHand: toWorld(comp.fx, comp.fy),
      leftHand: toWorld(48, 52),
      tip: toWorld(...comp.tip),
      feet: [toWorld(35, 72), toWorld(45, 72)]
    };
  }

  function scene(ctx, motion = "ultimate", timeSec = 0, sceneOpts = {}) {
    if (!alive) throw new Error("Actor released");
    const { mIdx, u, safeT, ended, contact } = resolveTiming(motion, timeSec);
    const W = ctx.canvas.width || 1280;
    const H = ctx.canvas.height || 720;
    const [c0, c1, c2] = meta.colors;
    const isUlt = mIdx === 3;
    const useCam = isUlt && sceneOpts.camera !== false;

    ctx.save();
    try {
      ctx.resetTransform();
      ctx.clearRect(0, 0, W, H);

      // Same coastline as the arena.
      if (!sceneOpts.clear && typeof coast === "function") {
        ctx.drawImage(coast(!!sceneOpts.light), 0, 0, W, H);
      }

      // Dramatic backdrop tint & radiant pixel-art glow during ultimate/skills
      if (isUlt || mIdx === 2) {
        const tint = isUlt ? Math.sin(Math.PI * clamp01(u)) * 0.62 : Math.sin(Math.PI * clamp01(u)) * 0.25;
        if (tint > 0.01) {
          ctx.save();
          ctx.globalAlpha = tint;
          ctx.fillStyle = "#070b1e";
          ctx.fillRect(0, 0, W, H);
          const grad = ctx.createRadialGradient(W * 0.5, H * 0.56, W * 0.04, W * 0.5, H * 0.56, W * 0.45);
          grad.addColorStop(0, c0);
          grad.addColorStop(0.5, c1);
          grad.addColorStop(1, "rgba(7,11,30,0)");
          ctx.globalAlpha = tint * 0.55;
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
      }

      // Dynamic stage motion & camera punch
      let zoom = 1;
      let offsetX = 0, offsetY = 0;
      if (useCam) {
        zoom = 1 + 0.16 * Math.sin(Math.PI * clamp01(u));
        if (u >= 0.36 && u <= 0.62) offsetY = -H * 0.08 * Math.sin(Math.PI * (u - 0.36) / 0.26);
        if (u >= 0.68 && u <= 0.80) {
          offsetX = Math.sin(u * 240) * W * 0.008;
          offsetY += Math.cos(u * 190) * H * 0.006;
        }
      } else if (mIdx === 2 && u >= 0.28 && u <= 0.62) {
        offsetX = W * 0.08 * Math.sin(Math.PI * (u - 0.28) / 0.34);
      }

      const groundY = H * 0.79;
      const baseHeight = Math.min(H * 0.52, W * 0.33) * zoom;
      const charX = W * 0.5 + offsetX;
      const charY = groundY + offsetY;

      // Ground shadow ellipse
      if (!sceneOpts.clear) {
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = "#030918";
        ctx.beginPath();
        ctx.ellipse(charX, groundY + baseHeight * 0.02, baseHeight * 0.34, baseHeight * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Pixel afterimages during high-speed skill/ultimate slashes
      if (sceneOpts.effects !== false && ((isUlt && u >= 0.36 && u <= 0.84) || (mIdx === 2 && u >= 0.28 && u <= 0.78))) {
        for (let k = 2; k >= 1; k--) {
          ctx.save();
          ctx.globalAlpha = 0.18 / k;
          draw(ctx, mIdx, Math.max(0, safeT - k * 0.055), {
            x: charX - k * baseHeight * 0.14,
            y: charY,
            height: baseHeight,
            facing: 1,
            effects: false
          });
          ctx.restore();
        }
      }

      // Main crisp nearest-neighbor pixel fighter
      draw(ctx, mIdx, safeT, {
        x: charX,
        y: charY,
        height: baseHeight,
        facing: 1,
        effects: sceneOpts.effects !== false
      });

      // Cinematic letterbox bars during ultimate
      if (useCam) {
        const barH = Math.round(H * 0.075 * Math.sin(Math.PI * clamp01(u)));
        ctx.fillStyle = "#060a16";
        ctx.fillRect(0, 0, W, barH);
        ctx.fillRect(0, H - barH, W, barH);

        // Crisp slash flash on ultimate climax
        if (sceneOpts.effects !== false && u >= 0.70 && u <= 0.80) {
          ctx.save();
          ctx.globalAlpha = (1 - (u - 0.70) / 0.10) * 0.32;
          ctx.fillStyle = c2;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
      }
    } finally {
      ctx.restore();
    }

    return { ended, contact };
  }

  return {
    id: meta.id,
    name: meta.name,
    motions,
    colors: meta.colors,
    symbol: meta.symbol,
    draw,
    scene,
    release() {
      alive = false;
      img.removeAttribute("src");
    }
  };
}

const ROSTER_26 = Object.freeze(PLAYABLE_IDS.map(id => Object.freeze({ id, name: CHAR_DB.get(id).name })));
const BONUS_SKINS = Object.freeze(BONUS_IDS.map(id => Object.freeze({ id, name: CHAR_DB.get(id).name })));

root.IslandActors = Object.freeze({
  load: loadPixelActor,
  harborArt,
  roster: ROSTER_26,
  bonusSkins: BONUS_SKINS,
  actions,
  coast,
  enemy,
  prepareEnemy: () => readyCrab(here),
  cloakedRevealRule: CLOAKED_REVEAL_RULE,
  resolveCloakedReveal,
  weaponSkins: Object.freeze(Object.keys(WEAPON_SKINS)),
  setWeaponSkin(skinId) {
    if (Object.prototype.hasOwnProperty.call(WEAPON_SKINS, skinId)) activeWeaponSkinId = skinId;
    return activeWeaponSkinId;
  },
  getWeaponSkin() { return activeWeaponSkinId; },
  isPixelEngine: true,
  version: "48px-scheme-a-v2"
});
