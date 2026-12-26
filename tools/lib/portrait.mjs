// Shared desktop and Android art direction. Values are relative to the painted face, not window pixels.
//                     yaw  up  down   eye depth   spacing   lift    zoom
const portraits = {
  denia:          [16, 11,  9, 0.64, 0.97,  0.002, 1.25],
  aemeath:        [15, 10,  9, 0.61, 0.95,  0.001, 1.17],
  shorekeeper:    [15, 10,  9, 0.62, 0.97,  0.000, 1.16],
  qingxiao:       [16, 10,  9, 0.67, 0.96,  0.009, 1.10],
  lily:           [15, 11,  9, 0.66, 0.95, -0.003, 1.29],
  'rover-female': [14, 10,  8, 0.58, 0.94,  0.002, 1.10],
  'rover-male':   [15, 10,  8, 0.65, 0.95,  0.001, 1.12],
};

// In the built-in 1024px art the jaw outline was split between the skin
// and the independently swinging locks. Keep its whole curve on the face.
function repairAemeathLayers(layers) {
  const jaw = 'M248 680V686C248 747 364 781 447 781S650 752 650 703V680';
  const face = jaw + 'H1024V0H0V680Z';
  const locks = 'M0 0H1024V1024H0Z M258 690H651Q645 722 634 740L612 774V803H272V756Q271 730 258 709Z';
  // Fill only under the new edge where it extends past the flat original.
  const skin = '<path fill="#fdede7" d="M272 718H636L596 790H292Z"/>';
  const rim = '<path d="' + jaw + '" stroke="#e9a296" stroke-width="5" fill="none"/>';
  // The source matte cuts the ponytail at x=717 and leaves the end of the
  // front curl on the back layer. Keep the two silhouettes separate in motion.
  const pony = 'M0 0H1024V1024H0Z M629 674Q665 663 709 654L724 698Q702 758 731 822C749 867 745 918 707 944H627Z';
  const base = '<path fill="#cc5a74" d="M657 639Q655 706 693 781Q708 828 751 816L757 623Z"/>';
  const strand = '<path fill="#f9a5b6" d="M673 600L707 599Q714 676 684 738L666 747Z"/>' +
    '<path fill="#faadbd" d="M673 647Q685 613 707 599Q719 691 641 752L656 728Z"/>' +
    '<path fill="#e47c93" d="M645 745Q710 700 707 599Q717 692 682 731L674 735Z"/>' +
    '<path fill="#fabab8" d="M684 782C691 818 756 865 708 909Q716 888 708 868Q706 893 683 906L678 853Z"/>' +
    '<path stroke="#cf556b" stroke-width="5" fill="none" stroke-linejoin="round" d="M694 729C674 811 763 856 708 909Q716 889 708 868Q705 891 684 906"/>';
  const accent = '<path fill="#f9bab9" d="M679 780Q690 798 702 813L699 828L681 808Z"/>' +
    '<path stroke="#ce536a" stroke-width="5" fill="none" d="M695 729C680 785 718 828 727 859"/>';
  function clip(url, paths, under = '', over = '', outside = '') {
    if (!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(url)) return url;
    const mask = paths.map(d => '<path clip-rule="evenodd" d="' + d + '"/>').join('');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">' +
      '<defs><clipPath id="jaw">' + mask + '</clipPath></defs>' +
      outside + '<g clip-path="url(#jaw)">' + under + '<image width="1024" height="1024" href="' + url + '"/>' + over + '</g>' + '</svg>';
    return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  }
  // The static WebGL fallback needs both the side locks and the face.
  return {
    ...layers,
    face: clip(layers.face, [face], skin, rim),
    back: clip(layers.back, [pony], '', '', base),
    hair: clip(layers.hair, [locks], strand, accent),
    flat: clip(layers.flat, [face, locks], skin + base + strand, rim + accent),
  };
}

export function stylePortrait(id, pack, customPortrait) {
  const rig = pack.rig;
  if (!rig) return pack;
  // Never double-scale eye travel or depths if a pack is already portrait-calibrated.
  if (rig.portrait) return pack;

  const calibration = customPortrait
    ?? (Object.hasOwn(portraits, id) ? portraits[id] : null)
    ?? [15, 10, 9, 0.62, 0.96, 0.001, rig.zoom ?? 1.16];
  const [yaw, up, down, depth, spacing, lift, zoom] = calibration;
  const isLegacyAemeath = id === 'aemeath' && !rig.eyes?.painted && pack.meta?.source !== 'handoff';
  const layers = isLegacyAemeath ? repairAemeathLayers(pack.layers) : pack.layers;
  // Increase eye travel without changing head angles or spring timing.
  // Allow a larger upward glance under the bangs than down toward the blush.
  const eyes = rig.eyes;
  const eyeGain = value => value * 1.2;
  // Si's ears and buns are painted into the back layer, the earrings into
  // frontExtra. Keep their roots on the same temple surface as the fringe.
  const temples = id === 'si' && rig.locks ? {
    backRecess: false,
    hairSide: [0.13, 0.185],
    bumps: [
      ...(rig.bumps ?? []),
      ...[0.206, 0.794].map(x => ({
        x, y: 0.675, rx: 0.102, ry: 0.275, depth: 0.041, mode: 'add',
      })),
    ],
    // The back matte duplicates the upper locks down to v≈0.78. Let only
    // the part below the earrings swing free, retaining the full head turn.
    locks: { ...rig.locks, root: 0.758, full: 0.91, rootBlur: 0.04, swing: 0.56, maxSwing: 0.17 },
  } : null;
  return {
    ...pack,
    layers,
    rig: {
      ...rig,
      zoom,
      headYaw: [-yaw, yaw],
      headPitch: [-up, down],
      eyes: eyes
        ? { ...eyes, perDeg: eyeGain(eyes.perDeg), x: eyes.x.map(eyeGain), y: [-0.042, 0.033] }
        : eyes,
      portrait: { depth, spacing, lift, verticalFollow: 0.00115 },
      hairDepth: rig.hairDepth * 0.72,
      backDepth: rig.backDepth * 0.65,
      ...(pack.meta?.fitVersion!==1 || pack.layers?.backExtra
        ? { backExtraDepth: (rig.backExtraDepth ?? -0.14) * 0.55 } : {}),
      ...(pack.layers?.frontExtra && pack.meta?.fitVersion===1
        ? {frontExtraDepth:(rig.frontExtraDepth ?? 0.085) * 0.75}:{}),
      locks: rig.locks && { ...rig.locks, rootBlur: 0.085 },
      ...temples,
    },
  };
}
