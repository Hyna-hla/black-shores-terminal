import { addTrapGeometry, isTrap, type TrapName } from './traps';
import {
  BIOME_PALETTES,
  FLOOR_HEIGHT,
  GATE_META,
  MIN_EXIT_GAP,
  SHAFT_WIDTH,
} from './constants';
import { createRng, hashFloorSeed, pickOne } from './prng';
import type {
  DirectiveId,
  FloorDef,
  FloorKind,
  GateType,
  MutatorId,
  Pin,
  Segment,
  SlotSensorDef,
  SpinnerDef,
  UpperTemplateId,
} from './types';

const TUTORIAL_GATES: GateType[] = [
  'slide_gate',
  'vortex_holes',
  'charge_lock',
  'updraft_funnel',
  'rotating_rings',
];

const UPPER_TEMPLATES: UpperTemplateId[] = [
  'plinko_grid',
  'dual_spinners',
  'bumper_corridor',
  'zigzag_prisms',
  'splitter_diamond',
  'asymmetric_funnel',
];

const INTRO:TrapName[]=['switches','polarity','shutters','fold'];
const ALL_MUTATORS: MutatorId[] = [
  'fast_cycle',
  'narrow_gap',
  'hyper_lips',
  'cross_wind',
  'guard_paddle',
  'overcharge',
];

export function isBossFloor(floorIndex: number, directiveId?: DirectiveId | null): boolean {
  if (floorIndex <= 0) return false;
  const interval = directiveId === 'boss_gauntlet' ? 5 : 10;
  return floorIndex % interval === 0;
}

export function getBossMaxHp(floorIndex: number, directiveId?: DirectiveId | null): number {
  const tier = Math.max(1, Math.floor(floorIndex / 5));
  // Smooth escalating Boss integrity curve: F10=120, F20=520, F30=1900, F50=18000, F100=3.5M
  const base = Math.round(45 * Math.pow(1.62, tier));
  return directiveId === 'boss_gauntlet' ? Math.round(base * 1.4) : base;
}

export function getUnlockedGatePool(floorIndex: number): GateType[] {
  const pool: GateType[] = [...TUTORIAL_GATES];
  if (floorIndex >= 11) pool.push('cyber_seesaw');
  if (floorIndex >= 16) pool.push('rogue_flippers');
  if (floorIndex >= 21) pool.push('rhythm_stargate');
  return pool;
}

function buildSlotSensors(baseY: number): SlotSensorDef[] {
  return [
    { x: 112, y: baseY + 175, r: 22, reelIndex: 0 },
    { x: 240, y: baseY + 148, r: 22, reelIndex: 1 },
    { x: 368, y: baseY + 175, r: 22, reelIndex: 2 },
  ];
}

function buildCornerWedges(baseY: number, segments: Segment[]): void {
  // Subtle angled top-side guides so incoming marbles disperse cleanly into the chamber
  segments.push(
    { x1: 0, y1: baseY + 62, x2: 26, y2: baseY + 95, thickness: 4, restitution: 0.55, kind: 'wall' },
    { x1: SHAFT_WIDTH, y1: baseY + 62, x2: SHAFT_WIDTH - 26, y2: baseY + 95, thickness: 4, restitution: 0.55, kind: 'wall' },
    // Mid-side nudges so balls never hug vertical side walls straight to the bottom
    { x1: 0, y1: baseY + 250, x2: 20, y2: baseY + 280, thickness: 4, restitution: 0.65, kind: 'wall' },
    { x1: 20, y1: baseY + 280, x2: 0, y2: baseY + 310, thickness: 4, restitution: 0.65, kind: 'wall' },
    { x1: SHAFT_WIDTH, y1: baseY + 250, x2: SHAFT_WIDTH - 20, y2: baseY + 280, thickness: 4, restitution: 0.65, kind: 'wall' },
    { x1: SHAFT_WIDTH - 20, y1: baseY + 280, x2: SHAFT_WIDTH, y2: baseY + 310, thickness: 4, restitution: 0.65, kind: 'wall' },
  );
}

function buildUpperObstacles(
  template: UpperTemplateId,
  baseY: number,
  pins: Pin[],
  segments: Segment[],
  spinners: SpinnerDef[],
): void {
  if(isTrap(template)) {
    addTrapGeometry(template,baseY,pins,segments);
  } else if (template === 'plinko_grid') {
    const rows = 5;
    for (let row = 0; row < rows; row++) {
      const cols = row % 2 === 0 ? 7 : 6;
      const y = baseY + 115 + row * 62;
      const margin = row % 2 === 0 ? 54 : 85;
      const span = SHAFT_WIDTH - margin * 2;
      for (let col = 0; col < cols; col++) {
        const x = margin + (cols > 1 ? (span * col) / (cols - 1) : span / 2);
        const isBumper = row === 2 && (col === 1 || col === 5);
        pins.push({
          x,
          y,
          r: isBumper ? 13 : 6,
          restitution: isBumper ? 0.95 : 0.68,
          kind: isBumper ? 'bumper' : 'peg',
        });
      }
    }
  } else if (template === 'dual_spinners') {
    spinners.push(
      { cx: 145, cy: baseY + 245, radius: 58, blades: 4, speed: 1.55 },
      { cx: 335, cy: baseY + 245, radius: 58, blades: 4, speed: -1.55 },
    );
    // Upper guide pegs + center bumper
    for (const x of [76, 158, 240, 322, 404]) {
      pins.push({ x, y: baseY + 122, r: 6, restitution: 0.7, kind: 'peg' });
    }
    pins.push({ x: 240, y: baseY + 210, r: 15, restitution: 0.96, kind: 'bumper' });
    for (const x of [88, 180, 300, 392]) {
      pins.push({ x, y: baseY + 355, r: 7, restitution: 0.72, kind: 'peg' });
    }
  } else if (template === 'bumper_corridor') {
    const bumpers: [number, number, number][] = [
      [140, 145, 16],
      [340, 145, 16],
      [240, 225, 19],
      [115, 305, 16],
      [365, 305, 16],
      [240, 365, 14],
    ];
    for (const [bx, by, br] of bumpers) {
      pins.push({ x: bx, y: baseY + by, r: br, restitution: 0.98, kind: 'bumper' });
    }
    for (const x of [68, 240, 412]) {
      pins.push({ x, y: baseY + 110, r: 6, restitution: 0.68, kind: 'peg' });
    }
    for (const x of [175, 305]) {
      pins.push({ x, y: baseY + 285, r: 6, restitution: 0.7, kind: 'peg' });
    }
  } else if (template === 'zigzag_prisms') {
    segments.push(
      { x1: 35, y1: baseY + 135, x2: 190, y2: baseY + 185, thickness: 5, restitution: 0.75, kind: 'chute' },
      { x1: 445, y1: baseY + 215, x2: 280, y2: baseY + 265, thickness: 5, restitution: 0.75, kind: 'chute' },
      { x1: 45, y1: baseY + 305, x2: 205, y2: baseY + 350, thickness: 5, restitution: 0.75, kind: 'chute' },
    );
    pins.push(
      { x: 265, y: baseY + 150, r: 12, restitution: 0.92, kind: 'bumper' },
      { x: 200, y: baseY + 255, r: 12, restitution: 0.92, kind: 'bumper' },
      { x: 315, y: baseY + 338, r: 11, restitution: 0.88, kind: 'bumper' },
    );
    for (const x of [95, 365, 130, 340]) {
      pins.push({ x, y: baseY + (x < 200 ? 225 : 125), r: 6, restitution: 0.7, kind: 'peg' });
    }
  } else if (template === 'splitter_diamond') {
    // Central neon prism diamond + flanking pegs
    segments.push(
      { x1: 240, y1: baseY + 175, x2: 175, y2: baseY + 245, thickness: 5, restitution: 0.82, kind: 'chute' },
      { x1: 240, y1: baseY + 175, x2: 305, y2: baseY + 245, thickness: 5, restitution: 0.82, kind: 'chute' },
      { x1: 175, y1: baseY + 245, x2: 240, y2: baseY + 310, thickness: 5, restitution: 0.72, kind: 'chute' },
      { x1: 305, y1: baseY + 245, x2: 240, y2: baseY + 310, thickness: 5, restitution: 0.72, kind: 'chute' },
    );
    for (const [px, py] of [
      [88, 135], [392, 135], [75, 225], [405, 225],
      [115, 315], [365, 315], [160, 375], [320, 375],
    ]) {
      pins.push({ x: px, y: baseY + py, r: 7, restitution: 0.76, kind: 'peg' });
    }
    pins.push(
      { x: 115, y: baseY + 260, r: 12, restitution: 0.92, kind: 'bumper' },
      { x: 365, y: baseY + 260, r: 12, restitution: 0.92, kind: 'bumper' },
    );
  } else {
    // asymmetric_funnel
    segments.push(
      { x1: 30, y1: baseY + 145, x2: 165, y2: baseY + 215, thickness: 5, restitution: 0.65, kind: 'chute' },
      { x1: 450, y1: baseY + 185, x2: 305, y2: baseY + 245, thickness: 5, restitution: 0.65, kind: 'chute' },
    );
    spinners.push({ cx: 240, cy: baseY + 310, radius: 64, blades: 3, speed: 1.75 });
    for (const [px, py] of [
      [215, 128], [285, 138], [105, 278], [385, 285], [120, 370], [360, 370],
    ]) {
      pins.push({ x: px, y: baseY + py, r: 7, restitution: 0.74, kind: 'peg' });
    }
  }
}

function buildBossFloor(floorIndex: number, seed: number, directiveId?: DirectiveId | null): FloorDef {
  const baseY = (floorIndex - 1) * FLOOR_HEIGHT;
  const biome = BIOME_PALETTES[2]; // Crimson Firewall palette
  const pins: Pin[] = [];
  const segments: Segment[] = [];
  buildCornerWedges(baseY, segments);

  // Side ricochet bumpers that help bounce marbles back into the central Boss Core!
  pins.push(
    { x: 64, y: baseY + 210, r: 16, restitution: 1.02, kind: 'bumper' },
    { x: 416, y: baseY + 210, r: 16, restitution: 1.02, kind: 'bumper' },
    { x: 58, y: baseY + 380, r: 16, restitution: 1.04, kind: 'bumper' },
    { x: 422, y: baseY + 380, r: 16, restitution: 1.04, kind: 'bumper' },
    { x: 140, y: baseY + 120, r: 8, restitution: 0.8, kind: 'peg' },
    { x: 340, y: baseY + 120, r: 8, restitution: 0.8, kind: 'peg' },
  );

  // Funnel bottom walls guiding to wide center exit once core shatters
  segments.push(
    { x1: 0, y1: baseY + 530, x2: 185, y2: baseY + 605, thickness: 6, restitution: 0.6, kind: 'chute' },
    { x1: SHAFT_WIDTH, y1: baseY + 530, x2: 295, y2: baseY + 605, thickness: 6, restitution: 0.6, kind: 'chute' },
  );

  let title = `防火墙核心 F${String(floorIndex).padStart(2, '0')}`;
  if (floorIndex === 50) title = '主脑外壳 // MAINFRAME SHELL';
  else if (floorIndex === 100) title = '赛博奇点 // CYBER SINGULARITY';

  return {
    floorIndex,
    seed,
    kind: 'boss',
    gateType: 'rotating_rings',
    upperTemplate: 'bumper_corridor',
    mutators: [],
    biome,
    title,
    code: 'BOSS_CORE',
    pins,
    segments,
    spinners: [],
    slotSensors: [],
    baseGapWidth: 96,
    bossMaxHp: getBossMaxHp(floorIndex, directiveId),
  };
}

function buildAnomalyFloor(floorIndex: number, seed: number, kind: 'vault' | 'zero_g'): FloorDef {
  const baseY = (floorIndex - 1) * FLOOR_HEIGHT;
  const biome = kind === 'vault' ? BIOME_PALETTES[1] : BIOME_PALETTES[3];
  const pins: Pin[] = [];
  const segments: Segment[] = [];
  buildCornerWedges(baseY, segments);

  if (kind === 'vault') {
    // Closed floor bumpers at bottom so marbles bounce wildly inside the coin vault during the 18s raid
    pins.push(
      { x: 96, y: baseY + 545, r: 18, restitution: 1.05, kind: 'bumper' },
      { x: 240, y: baseY + 565, r: 16, restitution: 1.05, kind: 'bumper' },
      { x: 384, y: baseY + 545, r: 18, restitution: 1.05, kind: 'bumper' },
    );
    return {
      floorIndex,
      seed,
      kind: 'vault',
      gateType: 'charge_lock',
      upperTemplate: 'plinko_grid',
      mutators: [],
      biome,
      title: '打砖块金库',
      code: 'DATA_VAULT',
      pins,
      segments,
      spinners: [],
      slotSensors: [],
      baseGapWidth: 96,
      bossMaxHp: 0,
    };
  }

  // zero_g pulsar ring
  pins.push(
    { x: 74, y: baseY + 170, r: 14, restitution: 0.98, kind: 'bumper' },
    { x: 406, y: baseY + 170, r: 14, restitution: 0.98, kind: 'bumper' },
    { x: 74, y: baseY + 425, r: 14, restitution: 0.98, kind: 'bumper' },
    { x: 406, y: baseY + 425, r: 14, restitution: 0.98, kind: 'bumper' },
  );
  segments.push(
    { x1: 0, y1: baseY + 540, x2: 195, y2: baseY + 610, thickness: 5, restitution: 0.7, kind: 'chute' },
    { x1: SHAFT_WIDTH, y1: baseY + 540, x2: 285, y2: baseY + 610, thickness: 5, restitution: 0.7, kind: 'chute' },
  );
  return {
    floorIndex,
    seed,
    kind: 'zero_g',
    gateType: 'updraft_funnel',
    upperTemplate: 'bumper_corridor',
    mutators: [],
    biome,
    title: '零重力星环',
    code: 'ZERO_G',
    pins,
    segments,
    spinners: [],
    slotSensors: buildSlotSensors(baseY),
    baseGapWidth: 84,
    bossMaxHp: 0,
  };
}

export function generateFloorDef(
  worldSeed: number,
  floorIndex: number,
  prevGateType?: GateType,
  directiveId?: DirectiveId | null,
): FloorDef {
  const seed = hashFloorSeed(worldSeed, floorIndex);
  const rng = createRng(seed);

  if (isBossFloor(floorIndex, directiveId)) {
    return buildBossFloor(floorIndex, seed, directiveId);
  }

  // Deterministic Anomaly floors from F12+ (~every 7-8 floors, never overwriting Boss)
  if (floorIndex >= 12 && floorIndex % 7 === 5) {
    const anomalyKind: FloorKind = Math.floor(floorIndex / 7) % 2 === 1 ? 'vault' : 'zero_g';
    return buildAnomalyFloor(floorIndex, seed, anomalyKind);
  }

  let gateType: GateType;
  let upperTemplate: UpperTemplateId;
  const mutators: MutatorId[] = [];

  if (floorIndex <= 5) {
    gateType = TUTORIAL_GATES[floorIndex - 1];
    upperTemplate = UPPER_TEMPLATES[floorIndex - 1];
  } else {
    const pool = getUnlockedGatePool(floorIndex).filter((g) => g !== prevGateType);
    // Guarantee newly introduced archetypes appear immediately on milestone floors F11, F16, F21
    if (floorIndex === 11) gateType = 'cyber_seesaw';
    else if (floorIndex === 16) gateType = 'rogue_flippers';
    else if (floorIndex === 21) gateType = 'rhythm_stargate';
    else gateType = pickOne(rng, pool);

    // Preserve the old gate/affix RNG stream. Introduce each new trap on its own
    // floor before combining it with the full pool of lower mechanisms.
    upperTemplate = pickOne(rng, UPPER_TEMPLATES);
    if (floorIndex<=9) upperTemplate=INTRO[floorIndex-6];
    else if (![11,16,21].includes(floorIndex) && (floorIndex%2===0 || (floorIndex>=25 && floorIndex%3===0))) {
      upperTemplate=INTRO[(floorIndex+Math.floor(floorIndex/2)+worldSeed)%INTRO.length];
    }

    const mutCount = floorIndex >= 11 ? 2 : 1;
    const candidates = ALL_MUTATORS.filter((m) => {
      if (m === 'overcharge' && gateType !== 'charge_lock' && gateType !== 'rotating_rings') {
        return false;
      }
      return true;
    });
    for (let i = 0; i < mutCount && candidates.length > 0; i++) {
      const idx = Math.floor(rng() * candidates.length);
      mutators.push(candidates.splice(idx, 1)[0]);
    }
  }

  const baseY = (floorIndex - 1) * FLOOR_HEIGHT;
  const pins: Pin[] = [];
  const segments: Segment[] = [];
  const spinners: SpinnerDef[] = [];

  buildCornerWedges(baseY, segments);
  buildUpperObstacles(upperTemplate, baseY, pins, segments, spinners);

  // Add charge nodes for charge_lock gate
  if (gateType === 'charge_lock') {
    const nodes: [number, number][] = [
      [78, 465],
      [402, 465],
      [118, 525],
      [362, 525],
    ];
    nodes.forEach(([nx, ny], idx) => {
      pins.push({ x: nx, y: baseY + ny, r: 12, restitution: 0.92, kind: 'charge_node', index: idx });
    });
  }

  // Compute base gap width respecting hard minimum MIN_EXIT_GAP (36px)
  let baseGapWidth = 36;
  if (gateType === 'updraft_funnel') baseGapWidth = 36;
  else if (gateType === 'vortex_holes') baseGapWidth = 40;
  else if (gateType === 'charge_lock') baseGapWidth = 46;
  else if (gateType === 'rotating_rings') baseGapWidth = 38;
  else if (gateType === 'cyber_seesaw') baseGapWidth = 40;
  else if (gateType === 'rogue_flippers') baseGapWidth = 40;
  else if (gateType === 'rhythm_stargate') baseGapWidth = 42;

  if (mutators.includes('narrow_gap')) {
    baseGapWidth -= 6;
  }
  const depthTighten = floorIndex > 5 ? Math.min(6, Math.floor((floorIndex - 5) / 6)) : 0;
  baseGapWidth = Math.max(MIN_EXIT_GAP, baseGapWidth - depthTighten);

  const biome = BIOME_PALETTES[Math.floor((floorIndex - 1) / 3) % BIOME_PALETTES.length];
  const meta = GATE_META[gateType];

  return {
    floorIndex,
    seed,
    kind: 'normal',
    gateType,
    upperTemplate,
    mutators,
    biome,
    title: meta.name,
    code: meta.code,
    pins,
    segments,
    spinners,
    slotSensors: buildSlotSensors(baseY),
    baseGapWidth,
    bossMaxHp: 0,
  };
}
