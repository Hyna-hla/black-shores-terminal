import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getCharacter } from '@omni-bot-pet/roster';

const CANONICAL_ROLE_ORDER = ['backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra'];

function resolveLayerRoles(spec) {
  const included = new Set([
    ...(spec.expectedLayers?.required || []),
    ...(spec.expectedLayers?.mustHaveExtras || []),
    ...(spec.expectedLayers?.optional || []),
  ]);
  return CANONICAL_ROLE_ORDER.filter((role) => included.has(role));
}

function buildOcclusionPrompt(role, spec) {
  const bd = spec.backdrop;
  const skin = spec.palette.skin;
  const shadow = spec.palette.hairShadow || spec.palette.hairPrimary;
  const common = `Exact 1024×1024 pixel-aligned transparent RGBA PNG (alpha=0 background, zero ${bd} fringe, do NOT shift, zoom, or redraw).`;

  switch (role) {
    case 'backExtra':
      return `Layer "backExtra" (behind main back hair) for ${spec.nameEn} (${spec.nameZh}): isolate ONLY detached or protruding rear floating elements (halos, long hairpins, rear floating ribbons). Exclude main skull hair, face, eyes, front bangs, and foreground accessories. ${common}`;
    case 'back':
      return `Layer "back" (main rear hair silhouette) for ${spec.nameEn} (${spec.nameZh}): keep ONLY the main back hair and skull silhouette (including attached buns/ponytails/twintails). Remove face, ears, eyes, bangs, hanging front side locks, backExtra, and frontExtra. Fill the occluded smooth oval directly behind the face with flat hair shadow ${shadow}; leave empty transparent space directly below the chin (no chin bowl). ${common}`;
    case 'face':
      return `Layer "face" (lineless porcelain mochi face) for ${spec.nameEn} (${spec.nameZh}): keep ONLY the clean round mouthless mochi face (and visible ears). Inpaint flat uniform skin ${skin} smoothly over removed bangs up to the natural hairline and paint out both eyes completely with ${skin}. Keep soft radial peach cheek blush + tiny tilted porcelain cheek highlight dots + subtle warm lower-chin subsurface glow. Strictly ZERO dark jaw/chin outer contour lineart. Preserve any canonical forehead mark if present. ${common}`;
    case 'eyes':
      return `Layer "eyes" (wuwaEye Gen-2 base sprites) for ${spec.nameEn} (${spec.nameZh}): isolate ONLY the two symmetric upright capsule/oval eyes in flat base iris tone ${spec.palette.eyes} with razor-clean edges (dynamic catchlights, gradients, and Tacet-Star sparkle are shaded live in WebGL). ${common}`;
    case 'hair':
      return `Layer "hair" (front bangs + hanging side locks) for ${spec.nameEn} (${spec.nameZh}): isolate ONLY the front bangs and cheek-framing side locks (preserving exact multi-tone palette primary=${spec.palette.hairPrimary}, secondary=${spec.palette.hairSecondary}, shadow=${shadow}, and crisp split-tone boundaries if asymmetric). Do NOT include crowns, horns, veils, hats, or rear hair. ${common}`;
    case 'frontExtra':
      return `Layer "frontExtra" (foreground headwear/accessories) for ${spec.nameEn} (${spec.nameZh}): isolate ONLY foreground headwear, horns, ribbons, clips, hats, flowers, or translucent veils (preserve true translucent alpha 0.40–0.86 for sheer veils) in accent tone ${spec.palette.extra || spec.palette.hairSecondary}. ${common}`;
    default:
      return `Layer "${role}" for ${spec.nameEn} (${spec.nameZh}). ${common}`;
  }
}

/**
 * Generate unambiguous lineless-mochi flat.png and 6-layer occlusion/separation prompts for `charId`.
 */
export function generatePromptManifest(charId) {
  const spec = getCharacter(charId);
  const mode = spec.batch === 'desktop-reset' ? 'desktop-reset' : 'new-cross-game';
  const layerRoles = resolveLayerRoles(spec);
  const { palette, backdrop, preset, gameId } = spec;

  const sourceLine =
    mode === 'desktop-reset' && spec.sourceImagePath
      ? `- Source Mode: desktop-reset — faithfully reinterpret "${spec.sourceImagePath}" into the unified lineless soft-chin mochi cel style.`
      : `- Source Mode: new-cross-game — design from scratch using official wiki references while matching the unified WuWa 7-pack lineless mochi baseline.`;

  const flatPrompt = [
    spec.promptDescriptor,
    '',
    'Unified Lineless Mochi Style Requirements (1024×1024 exact 1:1 square):',
    sourceLine,
    `- Lineless Soft-Chin Mochi Face: smooth flat porcelain mochi skin (${palette.skin}), plump rounded cheeks, completely mouthless and noseless, soft airbrushed radial peach cheek blush with small tilted porcelain highlight dots, subtle warm lower-chin subsurface glow, and STRICTLY NO dark jaw/chin outer contour lineart.`,
    `- Clean Chin Gap: leave generous empty background directly below the rounded chin curve while hanging side locks flank the cheeks (rig preset: ${preset}).`,
    `- Eyes: two symmetric upright vertical capsule/oval eyes in clear base tone (${palette.eyes}) with no sclera clutter (styled dynamically by wuwaEye Gen-2 shader).`,
    `- Hair Palette & Sheen: primary ${palette.hairPrimary}, secondary ${palette.hairSecondary}, shadow ${palette.hairShadow || palette.hairPrimary}, crisp multi-tone boundaries with zero muddy color bleeding and glossy crown sheen capped below L* 95.`,
    `- Backdrop: exact uniform solid ${backdrop} filling edge to edge — strictly NO #00FF00 green screen, NO gradients, NO drop shadows, NO watermark, NO text.`,
  ].join('\n');

  const occlusionPrompts = {};
  for (const role of layerRoles) {
    occlusionPrompts[role] = buildOcclusionPrompt(role, spec);
  }

  return {
    charId: spec.id,
    gameId,
    mode,
    backdrop,
    flatPrompt,
    occlusionPrompts,
    layerRoles,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const charId = process.argv[2];
  if (!charId) {
    console.error('usage: node tools/character-pipeline/prompt-manifest.mjs <charId>');
    process.exit(1);
  }
  console.log(JSON.stringify(generatePromptManifest(charId), null, 2));
}
