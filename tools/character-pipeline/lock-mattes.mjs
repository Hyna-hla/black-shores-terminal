// Non-destructive mattes in the 1024px handoff coordinate system. The source
// "back" sheets include most of the finished bangs. At rest the second drawing
// is hidden, but it must never become a second moving lock. Keep the solid
// upper skull, and trace the INSIDE edge of actual rear tails below the ears.
// Each tuple gives the skull centre and radii, then optional keep paths:
// a left cut mirrored about the centre, and/or independent asymmetric parts.
export const rearShapes = {
  aemeath: [463, 405, 345, 316, '', 'M490 0H1024V1024H757Q770 846 677 757Q796 571 731 273Z'],
  anna: [511, 457, 217, 192, 'M0 180H446Q373 430 375 510Q361 615 417 725L440 1024H0Z'],
  aya: [505, 444, 281, 254],
  cartethyia: [509, 376, 321, 280, 'M0 245Q277 333 298 468C307 622 261 690 328 836L378 1024H0Z'],
  cinderella: [519, 425, 286, 235, 'M0 827Q177 730 222 582Q345 499 368 588Q259 692 397 890L422 1024H0Z'],
  denia: [488, 421, 275, 252, '', 'M0 0H1024V1024H705Q746 770 684 664L693 433L601 11H323Q196 401 284 699L201 1024H0Z'],
  elyms: [505, 461, 300, 258, 'M0 708Q167 608 237 567Q267 656 383 774L418 1024H0Z'],
  feiying: [512, 535, 298, 280, 'M0 457Q114 417 248 433Q251 664 277 787L255 1024H0Z'],
  hutao: [510, 438, 308, 241, 'M0 400H170Q240 530 304 647L428 1024H0Z'],
  iuno: [510, 378, 280, 265, 'M0 0H318Q262 436 293 562Q307 663 311 714L349 1024H0Z'],
  lacrimosa: [511, 420, 318, 258, 'M0 325Q121 415 181 444Q219 753 357 858L392 1024H0Z'],
  lily: [514, 414, 296, 257, 'M0 876Q139 777 191 636Q212 566 286 534Q238 737 157 978H0Z'],
  lucielle: [510, 434, 228, 210, 'M0 190H305C266 483 354 542 431 623C375 646 353 717 370 759L372 809H0Z'],
  mornye: [515, 473, 293, 250, 'M0 671Q118 648 215 517Q268 516 319 559Q262 671 335 869L352 1024H0Z'],
  morpheus: [512, 386, 295, 258, 'M0 0H425Q286 154 284 297Q342 594 269 802L270 1024H0Z'],
  mutsumi: [511, 374, 300, 287, 'M0 250Q212 254 301 379Q329 534 304 702L445 1024H0Z'],
  qingxiao: [511, 416, 316, 266, '', 'M0 516Q231 519 314 602Q495 712 708 610Q810 510 1024 523V1024H0Z'],
  'rover-female': [505, 468, 342, 323, 'M0 774Q132 611 195 515L270 533Q183 749 388 984L420 1024H0Z'],
  'rover-male': [510, 468, 338, 329, 'M90 784Q185 780 166 616L325 588Q287 787 414 943L418 1024H90Z'],
  sakiko: [510, 354, 288, 264, 'M0 126Q232 176 275 306Q286 574 259 770L373 1024H0Z'],
  shorekeeper: [512, 440, 305, 268, 'M0 357L218 398Q239 635 339 749Q220 890 0 840Z'],
  shu: [510, 421, 293, 244, 'M0 250H253Q269 569 351 824L449 1024H0Z'],
  si: [511, 422, 291, 266, 'M0 222H282Q274 492 317 712L291 1024H0Z'],
  sigrika: [506, 421, 279, 268, 'M0 270Q202 264 275 442Q292 702 158 819L137 1024H0Z'],
  'silver-wolf': [551, 469, 292, 267, '', 'M0 0L354 0Q206 536 225 665Q320 671 382 770L415 1024H0Z M1024 846Q837 705 795 543L731 572L646 1024H1024Z'],
  surtr: [510, 419, 302, 260, 'M0 291H204Q238 448 291 643L376 1024H0Z'],
};

// Executed inside the existing maker page, only for the checked-in handoff
// sheets. Keep work/*.png immutable and preserve the original eyes and pivot.
export async function separateLocks(id, shape, sources, repairCheeks) {
  if (!shape) return;
  const [cx, cy, rx, ry, side, other] = shape;
  const layers = {};
  const plate = async key => {
    if (layers[key]) return layers[key].getContext('2d');
    const im = new Image();
    im.src = sources[key];
    await im.decode();
    if (im.width !== 1024 || im.height !== 1024) throw Error(id + ': update 1024px hair matte for new artwork');
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    layers[key] = c;
    return g;
  };
  const back = await plate('back');
  const mask = document.createElement('canvas');
  mask.width = mask.height = 1024;
  const m = mask.getContext('2d');
  m.beginPath();
  m.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  m.fill();
  // The shared cap follows the same depth on both sheets. The high side
  // buns, ears and ribbons must keep their roots above the moving locks.
  if (['mutsumi', 'morpheus', 'si', 'sakiko', 'sigrika', 'iuno', 'lucielle', 'shu', 'anna'].includes(id)) {
    m.fillRect(0, 0, 1024, cy);
  }
  // Preserve the joint under braids, the hood, ponytails and the far ear.
  // They share pixels at the root, only the free lengths separate.
  const bridge = {
    lucielle: [219, 402, 578, 242],
    sigrika: [158, 317, 715, 300],
    'silver-wolf': [160, 289, 494, 288],
    'rover-female': [92, 388, 834, 280],
    'rover-male': [113, 408, 774, 283],
    cinderella: [130, 273, 743, 340],
    lacrimosa: [182, 315, 659, 285],
    shorekeeper: [114, 343, 750, 267],
    lily: [211, 459, 610, 216],
  }[id];
  if (bridge) {
    m.beginPath();
    m.roundRect(...bridge, 78);
    m.fill();
  }
  if (other) m.fill(new Path2D(other));
  if (side) {
    m.fill(new Path2D(side));
    m.setTransform(-1, 0, 0, 1, 2 * cx, 0);
    m.fill(new Path2D(side));
  }
  back.globalCompositeOperation = 'destination-in';
  back.drawImage(mask, 0, 0);
  const cut = (g, d) => {
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fill(new Path2D(d)); g.restore();
  };
  if (id === 'lily') {
    // The handoff face is cut to both moving locks, including two points
    // of their pink line art. Keep the central face and the original chin.
    const face = await plate('face');
    const patch = new Image();
    patch.src = sources.cheeks;
    await patch.decode();
    // Register the underpaint to the existing two cheek glints at y=672.
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, 1024, 1024);
    m.drawImage(patch, 0, 0, 1024, 1024);
    const cheeks = m.getImageData(0, 0, 1024, 1024).data;
    const base = face.getImageData(0, 0, 1024, 1024);
    const skin = base.data;
    const ramp = x => Math.max(0, Math.min(1, x));
    const jawTint = [160, 117, 146];
    // Follow the tangents of the temples and the existing 2px jaw stroke.
    // Sample inside the opaque paint, never the white fringe outside it.
    for (let y = 545; y < 745; y++) {
      const t = (y - 545) / 200;
      const left = 305 - 11*t + 8*t*t + 43.5*t**6;
      const right = 720 + 9*t - 9*t*t - 43*t**6;
      const inset = Math.ceil(316 + 44*t**3);
      for (const side of [1, -1]) {
        const edge = side === 1 ? left : right;
        const glint = side === 1 ? 345 : 658;
        for (let u = 285; u < 380; u++) {
          const x = side === 1 ? u : 1024-u;
          const i = (1024*y + x)*4;
          const d = (x + .5 - edge)*side;
          const j = (1024*y + (side === 1 ? Math.max(inset,x) : Math.min(1024-inset,x)))*4;
          const glintMask = ramp((Math.hypot(x-glint, (y-672)*1.5)-5)/3);
          const w = ramp((380-u)/21)*ramp((y-545)/35)*glintMask;
          const shade = ramp((2.25-d)/.97)*ramp((y-603)/110);
          for (let c = 0; c < 3; c++) {
            const color = cheeks[j+c]*(1-shade) + jawTint[c]*shade;
            skin[i+c] += (color-skin[i+c])*w;
          }
          skin[i+3] += (255*ramp(d+.5)-skin[i+3])*ramp((y-545)/9);
        }
      }
    }
    face.putImageData(base, 0, 0);
    // At the peak of a side swing, the old rear plate ended in a
    // horizontal cut. Taper a little of the recessed hair shadow behind
    // both roots, without copying the pink foreground tips onto the back.
    for (const mirror of [false, true]) {
      back.save();
      if (mirror) back.setTransform(-1, 0, 0, 1, 1024, 0);
      back.globalCompositeOperation = 'source-over';
      const shade = back.createLinearGradient(233, 615, 300, 712);
      shade.addColorStop(0, '#aa8ac1');
      shade.addColorStop(.68, '#8d6b98');
      shade.addColorStop(1, '#6b4b72');
      back.fillStyle = shade;
      back.fill(new Path2D('M235 590 Q294 610 373 580 L357 652 C324 699 286 713 256 721 C246 724 245 716 244 706 Q240 648 235 590Z'));
      back.restore();
    }
  }
  if (id === 'lucielle') {
    // The tucked root triangle starts eight pixels below the actual stem.
    // Continue the original edge colours through that gap under the crown.
    const stem = await plate('ahoge');
    stem.clearRect(468, 222, 52, 40);
    stem.drawImage(stem.canvas, 470, 208, 43, 4, 470, 211, 43, 26);
    // Cover the tan underpainting between the blonde locks with the same
    // forehead as the face. Leave the existing fringe shadows on top.
    const face = await plate('face');
    face.globalCompositeOperation = 'destination-over';
    const skin = face.createLinearGradient(0, 414, 0, 571);
    skin.addColorStop(0, '#efc8bd');
    skin.addColorStop(.72, '#ffede6');
    face.fillStyle = skin;
    face.fill(new Path2D('M315 554C324 320 685 320 706 554L666 593H352Z'));
    cut(face, 'M366 707L390 715L402 722L399 730H365Z M659 703L630 713L612 722L616 731H659Z');
    // Continue the jaw line behind the cheek. Its outer thirds used to
    // travel with the hair, leaving a little bar under each side of the jaw.
    face.fillStyle = '#8a4d40';
    face.fill(new Path2D('M339 660C349 704 426 740 510 740C594 740 669 708 684 660Z'));
    // Follow the weave around the first three plaits. The rectangular
    // separation in the handoff also caught the jaw and two short rear tips.
    const hair = await plate('hair');
    cut(hair, 'M250 629H282Q274 653 287 677Q277 696 291 719Q281 738 295 763H250Z'
      + ' M353 649L338 660Q353 684 339 707Q350 728 341 749H409V649Z'
      + ' M659 659L684 662Q670 689 683 710Q664 731 679 752H629V659Z'
      + ' M729 630L727 661Q743 690 726 707Q739 735 719 751H770V630Z');
  }
  if (id === 'aya') {
    // The underpainting stops exactly at the fringe in the supplied sheet.
    // Extend skin BEHIND the edge, retaining the cheek, jaw and highlight.
    const face = await plate('face');
    face.globalCompositeOperation = 'destination-over';
    const skin = face.createLinearGradient(0, 407, 0, 806);
    skin.addColorStop(0, '#ffeae3');
    skin.addColorStop(.47, '#fff0e7');
    skin.addColorStop(.79, '#ffd8d0');
    skin.addColorStop(1, '#ffded7');
    face.fillStyle = skin;
    face.fill(new Path2D('M257 649C239 519 367 405 505 405C651 404 784 507 756 649Q752 737 671 787Q516 842 339 787Q263 746 257 649Z'));
    // The face sheet contains a second set of painted fringe outlines. Only
    // replace the forehead patch, fading out well before the pupils.
    face.globalCompositeOperation = 'source-atop';
    const forehead = face.createLinearGradient(0, 418, 0, 640);
    forehead.addColorStop(0, '#ffe2d9');
    forehead.addColorStop(.62, '#ffede4');
    forehead.addColorStop(1, 'rgba(255,240,231,0)');
    face.fillStyle = forehead;
    face.fillRect(250, 390, 516, 251);
    const hair = await plate('hair');
    cut(hair, 'M310 772Q330 799 319 836L400 842V772Z M704 772Q672 800 681 837L604 842V772Z');
    // The diagonal root crosses the headband. Remove only the white chips
    // from the moving stem and close the stationary arc all the way across.
    const stem = await plate('ahoge');
    cut(stem, 'M370 180L424 180Q440 226 490 268L490 282H370Z M472 180L461 180Q462 196 474 216Z');
    const rim = await plate('frontExtra');
    rim.clearRect(410, 198, 111, 76);
    rim.save();
    rim.beginPath(); rim.rect(409, 196, 113, 85); rim.clip();
    const stripe = (path, color, width) => {
      rim.lineWidth = width; rim.strokeStyle = color; rim.stroke(new Path2D(path));
    };
    const arc = 'M406 237Q459 221 527 226';
    stripe(arc, '#606b8a', 41);
    stripe(arc, '#cecbdc', 35);
    stripe('M406 233Q459 217 527 222', '#faf9fe', 26);
    rim.restore();
  }
  if (id === 'rover-male') {
    // Extend the nape up behind the ears, suppress the baked-in ear and
    // jaw shadows on the rear plate. Keep the original pointed tips.
    back.globalCompositeOperation = 'source-atop';
    const nape = back.createLinearGradient(0, 686, 0, 945);
    nape.addColorStop(0, 'rgba(43,42,48,0)');
    nape.addColorStop(.29, '#282631');
    nape.addColorStop(.77, 'rgba(39,37,46,.64)');
    nape.addColorStop(1, 'rgba(54,49,63,.48)');
    back.fillStyle = nape;
    back.fillRect(0, 686, 1024, 338);
    // The two grey nape tips on the jaw sheet are copies of the back tips.
    const g = await plate('face');
    const jaw = g.getImageData(280, 883, 460, 83);
    const p = jaw.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i] < 190 && p[i] - p[i + 1] < 14) p[i + 3] = 0;
    }
    g.putImageData(jaw, 280, 883);
  }
  if (id === 'rover-female') {
    // Close the notched cutout behind the gold hanging ribbons with the
    // opposing lock. The ribbons and hair clips stay on their original layer.
    const near = document.createElement('canvas');
    near.width = near.height = 1024;
    near.getContext('2d').drawImage(back.canvas, 0, 0);
    back.globalCompositeOperation = 'source-over';
    back.save();
    back.clip(new Path2D('M792 608L912 563L1015 642V974H733L782 824Z'));
    back.clearRect(0, 0, 1024, 1024);
    back.setTransform(-1, 0, 0, 1, 1010, 0);
    back.drawImage(near, 0, 0);
    back.restore();
  }
  if (id === 'sigrika') back.clearRect(0, 0, 206, 285);
  if (id === 'cartethyia') {
    (await plate('hair')).clearRect(0, 880, 1024, 144);
    cut(back, 'M235 596Q238 739 295 814L315 813L281 585Z M782 596Q782 750 730 814L691 813L741 585Z');
  }
  if (id === 'shorekeeper') {
    cut(await plate('frontExtra'), 'M120 323L167 323Q183 338 185 375L134 394Z');
  }
  if (id === 'shu') {
    const hair = await plate('hair');
    hair.clearRect(343, 846, 44, 42);
    // The tip of the ear was cut out with the independently moving pin.
    const pin = await plate('backExtra');
    const tip = new Path2D('M877 527H925V543L890 575H877Z');
    back.save();
    back.globalCompositeOperation = 'source-over';
    back.clip(tip);
    back.drawImage(pin.canvas, 0, 0);
    back.restore();
    pin.globalCompositeOperation = 'destination-out';
    pin.fill(tip);
    pin.clearRect(840, 645, 41, 56);
    back.globalCompositeOperation = 'destination-over';
    back.fillStyle = '#f0c967';
    back.fill(new Path2D('M816 602L840 606Q844 647 867 681L832 675Z'));
  }
  if (id === 'anna') {
    const face = await plate('face');
    // Two slivers of the side locks travelled out from behind the rose.
    cut(face, 'M226 573L260 573L253 619L249 681H216Z M241 608H260L265 627L248 687H231Z'
      + ' M671 646L707 637L710 677L674 706Z');
    face.globalCompositeOperation = 'destination-over';
    face.fillStyle = '#f9d9d0';
    face.fill(new Path2D('M265 534L299 553L296 580L269 570Z M737 540L771 553L756 571L731 581Z'));
  }
  if (id === 'aemeath') cut(back, 'M580 790Q678 776 733 730Q751 847 774 863L774 1000H580Z');
  if (id === 'silver-wolf') back.clearRect(309, 117, 138, 100);
  if (id === 'elyms' || id === 'lacrimosa') {
    // Return the square of hair cut out with the tuft to the stationary
    // parting. Leave a small overlap so the spring cannot open a seam.
    const hair = await plate('hair');
    const stem = await plate('ahoge');
    hair.clearRect(425, 125, 31, 54);
    hair.globalCompositeOperation = 'destination-over';
    hair.drawImage(stem.canvas, 400, 184, 230, 56, 400, 184, 230, 56);
    stem.clearRect(400, 191, 230, 55);
  }
  if (id === 'elyms') {
    cut(back, 'M272 672Q274 742 359 827L406 726Z M741 672Q739 742 654 827L607 726Z');
    cut(await plate('hair'), 'M235 741Q295 776 344 754L356 833H232Z M777 741Q717 776 668 754L656 833H780Z');
    const g = await plate('face');
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = '#ffe6df';
    g.fill(new Path2D('M269 605C240 712 307 781 388 798H623Q751 756 737 605Z'));
  }
  if (id === 'feiying') {
    const face = await plate('face');
    cut(face, 'M260 864L303 865Q345 901 390 910V954H260Z M762 864L712 865Q675 900 625 915V954H762Z');
    const bow = await plate('backExtra');
    bow.globalCompositeOperation = 'destination-over';
    bow.fillStyle = '#982038';
    bow.fill(new Path2D('M272 337Q314 335 336 296L440 272L615 240L680 273Q698 343 761 347L715 388Q512 289 305 377Z'));
  }
  // Tiny islands left behind on accessory cutouts. This pass is restricted
  // to the named sheets; detached jewellery, ribbons and halos stay intact.
  const scraps = {
    // Disconnected eye outlines and flyaway specks on the front sheet.
    si: ['hair', 52],
    sakiko: ['hair', 64],
    feiying: ['hair', 35],
    surtr: ['hair', 20],
    denia: ['hair', 20],
    anna: ['hair', 30],
    'silver-wolf': ['back', 880],
    elyms: ['back', 1090],
    lily: ['frontExtra', 500],
    cinderella: ['hair', 460],
    morpheus: ['hair', 230],
    shorekeeper: ['hair', 180],
    shu: ['hair', 135],
    'rover-female': ['hair', 80],
    sigrika: ['hair', 1200],
  }[id];
  if (scraps) {
    const [key, limit] = scraps;
    const g = await plate(key);
    const im = g.getImageData(0, 0, 1024, 1024), data = im.data;
    const { label, mapMask } = window.AvatarMaker._lib;
    const mask = mapMask(im.width * im.height, i => data[4*i + 3] >= 12);
    const { lab, comps } = label(mask, im.width, im.height);
    const remove = new Set(comps.filter(c => c.area <= limit).map(c => c.id));
    for (let i = 0; i < lab.length; ++i) {
      if (!lab[i] || remove.has(lab[i])) data[4*i + 3] = 0;
    }
    g.putImageData(im, 0, 0);
  }
  if (id === 'elyms') {
    cut(await plate('hair'), 'M338 604Q356 550 403 577L420 603V613H338Z M590 606Q594 586 608 581V606Z');
  }
  if (repairCheeks) await repairCheeks(id, plate, cut);
  return layers;
}
