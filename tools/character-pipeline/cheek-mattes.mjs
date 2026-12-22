// Compiled in the maker page, before cropping and eye projection. Coordinates
// refer to the original 1024px handoff, never to the runtime portrait crop.
// Trace only the part of the cheek obscured by a moving lock. Each profile
// has a pair of blush glints (xL, xR, y), followed by y, xL, xR scanlines.
// Start above the notch, finish on an intact section of the original jaw.
// Ear tips, hanging jewellery and the two off-centre faces are asymmetric.
export async function repairCheeks(id, plate, cut) {
  const profile = {
    shorekeeper: [[354,669,710], [588,280,748, 658,280,748, 706,285,742, 750,302,725, 785,339,690, 805,382,644, 814,406,618]],
    aemeath: [[290,624,749], [593,240,681, 639,232,687, 699,230,688, 746,235,684, 781,249,673, 811,283,640, 836,337,585]],
    qingxiao: [[338,679,713], [578,269,756, 618,269,755, 645,272,753, 667,276,748, 712,291,728, 757,320,699, 789,358,662, 814,412,609]],
    denia: [[340,638,670], [527,272,705, 563,265,709, 610,264,710, 663,269,705, 707,289,688, 740,324,655, 765,375,605]],
    'rover-female': [[298,706,790], [650,229,778, 704,231,775, 753,236,770, 797,249,759, 845,269,741, 879,309,700, 904,370,638]],
    'rover-male': [[302,724,819], [689,217,809, 732,220,805, 775,225,799, 824,237,788, 866,258,770, 897,287,738, 919,319,701, 936,359,664, 944,387,637]],
    cartethyia: [[347,678,631], [573,281,740, 624,286,735, 659,296,725, 682,310,711, 701,334,688, 726,391,632]],
    iuno: [[359,661,666], [550,303,716, 599,305,714, 644,309,710, 678,314,705, 702,321,697, 728,340,677, 753,391,627]],
    mornye: [[352,669,726], [601,290,740, 648,293,737, 690,298,732, 725,304,726, 757,316,711, 786,346,681, 803,378,655, 815,404,623]],
    sigrika: [[344,674,683], [653,296,721, 686,294,725, 708,296,724, 729,305,716, 758,338,677, 783,396,622]],
    hutao: [[369,649,690], [576,292,726, 622,293,724, 664,297,721, 696,302,717, 724,314,703, 750,341,677, 775,395,621]],
    si: [[346,675,691], [566,285,740, 623,286,738, 668,289,734, 704,294,729, 734,305,716, 766,339,682, 791,395,625]],
    sakiko: [[344,681,622], [591,299,725, 622,301,722, 649,306,718, 674,317,706, 695,342,681, 720,398,623]],
    mutsumi: [[352,666,646], [620,280,740, 656,283,739, 681,287,735, 707,299,724, 733,333,690, 758,392,631]],
    'silver-wolf': [[386,715,747], [616,327,782, 678,327,779, 722,330,775, 758,338,767, 781,351,752, 802,376,729, 827,429,674]],
    feiying: [[336,686,818], [697,272,753, 748,274,750, 791,277,746, 824,282,739, 853,296,723, 882,327,694, 897,355,662, 907,381,634]],
    shu: [[350,671,660], [554,300,725, 604,301,722, 651,303,719, 686,309,713, 707,318,704, 731,347,674, 756,403,620]],
    surtr: [[344,670,688], [566,288,724, 617,290,720, 667,295,714, 705,305,707, 731,319,694, 750,337,679, 775,387,628]],
    morpheus: [[353,671,647], [581,303,720, 622,307,717, 652,310,715, 679,317,708, 699,330,694, 715,351,674, 740,406,618]],
    cinderella: [[379,659,655], [531,334,721, 565,333,725, 606,336,723, 645,341,719, 686,349,707, 703,358,695, 719,368,681, 744,415,632]],
    elyms: [[335,675,721], [587,285,727, 630,280,733, 671,280,733, 711,285,726, 741,295,715, 766,311,696, 781,329,679, 806,378,626]],
    lacrimosa: [[347,665,714], [587,291,729, 636,292,726, 678,295,723, 705,299,719, 732,308,711, 762,336,682, 787,386,630]],
    aya: [[336,675,720], [646,257,757, 676,265,749, 709,280,734, 746,303,708, 781,332,676, 795,356,647, 806,381,619]],
    lucielle: [[375,639,649], [570,353,671, 601,347,677, 633,345,678, 659,347,675, 682,354,665, 699,364,654, 714,385,634, 724,405,612]],
    anna: [[393,634,615], [515,381,643, 554,365,659, 592,362,662, 625,364,660, 646,370,655, 663,384,641, 681,415,609]],
  }[id];
  if (!profile) return; // Lily has a dedicated painted patch.
  const [[lx, rx, gy], rows] = profile;
  const face = await plate('face');
  const back = await plate('back');
  const fill = (g, mode, style, path) => {
    g.save();
    g.globalCompositeOperation = mode;
    g.fillStyle = style;
    g.fill(new Path2D(path));
    g.restore();
  };
  const gradient = (g, top, bottom, a, b) => {
    const paint = g.createLinearGradient(0, top, 0, bottom);
    paint.addColorStop(0, a);
    paint.addColorStop(1, b);
    return paint;
  };

  // Ear lobes are part of the rigid face. Leave the external contours and
  // metalwork intact, but continue skin behind the sideburns at the joint.
  const ears = {
    qingxiao: [652,752, 'M248 670Q266 662 282 673L312 732L275 711Z M774 671Q753 661 741 673L711 732L749 712Z'],
    denia: [551,699, 'M698 557Q739 564 750 588L722 687L682 675Z'],
    'rover-female': [681,788, 'M212 742Q237 753 254 717L272 802Q237 797 216 772Z M744 735Q770 764 807 734Q794 776 735 793Z'],
    'rover-male': [724,831, 'M155 730Q186 744 226 752L262 841L194 814Z M785 747Q831 761 867 735L831 811L765 841Z'],
    mornye: [669,746, 'M266 687Q285 690 307 673L331 751L284 730Z M721 678Q745 693 774 684L745 729L703 744Z'],
    sigrika: [612,666, 'M253 621L335 618L327 688L273 650Z M674 618L777 617L738 649L698 687Z'],
    sakiko: [526,640, 'M230 555Q253 526 306 550L321 639L269 618Q234 610 230 555Z M708 550Q770 526 793 555Q789 607 747 618L705 639Z'],
    mutsumi: [533,676, 'M202 575Q228 543 285 566L305 659Q225 680 202 575Z M731 563Q782 541 819 575Q796 673 725 658Z'],
    morpheus: [520,628, 'M222 549Q261 523 312 549L323 627L259 608Q225 596 222 549Z M707 546Q758 520 801 548Q792 599 755 607L691 626Z'],
    anna: [488,606, 'M252 523Q328 540 389 508L378 597Q332 577 288 571Z M636 518Q697 536 775 520L735 574L645 600Z'],
  }[id];
  if (ears) fill(face, 'destination-over', gradient(face, ears[0], ears[1], '#fff0ea', '#f8d5ce'), ears[2]);
  if (id === 'anna') {
    // Continue the forehead behind the bangs. Keep the original rose, chain,
    // ear studs and the scalloped border of the hat on their original plates.
    fill(face, 'destination-over', gradient(face, 386, 540, '#f9d7c9', '#fff0e9'),
      'M360 559C309 351 708 351 665 559L651 581H372Z');
    cut(face, 'M303 585L359 604L355 734H294L300 645L316 636Z M675 607L719 571L715 631L736 697L726 737H671Z M223 632L260 620L265 682L228 701Z M719 582L724 564L730 563L725 578Z');
  }

  // Replace only the second, baked-in ink strokes inside the moving fringe.
  // Fade the patch into the original skin, keeping the actual eyes separate.
  const shadows = {
    cinderella: [[531,607,97,33]],
    elyms: [[512,649,92,24]],
    feiying: [[510,752,93,34]],
    sigrika: [[315,625,39,28]],
    mornye: [[351,684,56,29]],
    'rover-female': [[271,732,30,22], [724,739,30,22], [520,631,90,32]],
    'rover-male': [[261,754,34,21], [758,757,31,19]],
    si: [[333,703,15,12], [682,702,15,13], [514,544,126,32]],
    sakiko: [[501,490,86,33]],
    mutsumi: [[512,509,120,32]],
  }[id];
  for (const [x,y,w,h] of shadows || []) {
    face.save();
    face.globalCompositeOperation = 'source-over';
    face.translate(x,y);
    face.scale(w,h);
    const paint = face.createRadialGradient(0,0,0,0,0,1);
    const tone = y < 565 ? '253,239,238' : '253,241,238';
    paint.addColorStop(.68, 'rgb(' + tone + ')');
    paint.addColorStop(1, 'rgba(' + tone + ',0)');
    face.fillStyle = paint;
    face.fillRect(-1,-1,2,2);
    face.restore();
  }

  // The handoff for these three stopped at the fringe and includes a
  // second hairline on the skin. Blend the extension on the face only.
  const fringe = { anna:[360,664,395,573], lucielle:[310,706,371,568], aya:[269,742,442,620] }[id];
  if (fringe) {
    const [x1,x2,y1,y2] = fringe;
    face.save();
    face.globalCompositeOperation = 'source-atop';
    const tint = face.createLinearGradient(0,y1,0,y2);
    tint.addColorStop(0,'#f6d5cc');
    tint.addColorStop(.65,'#ffede5');
    tint.addColorStop(.85,'#ffefe7');
    tint.addColorStop(1,'rgba(255,239,231,0)');
    face.fillStyle = tint;
    face.fillRect(x1,y1,x2-x1,y2-y1);
    face.restore();
  }

  // Hermite interpolation in y keeps the cheek tangent continuous through
  // the turn. The contour has coverage in normal distance, not horizontal
  // distance, so the line doesn't thin out at the chin.
  const first = rows[0], last = rows.length - 3, end = rows[last];
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { const t = clamp(x); return t*t*(3 - 2*t); };
  function edge(i, side, y) {
    const slope = k => {
      const l = Math.max(0, k-3), r = Math.min(last, k+3);
      return (rows[r+side]-rows[l+side]) / (rows[r]-rows[l]);
    };
    const dy = rows[i+3] - rows[i], t = (y-rows[i])/dy;
    return rows[i+side]*(1-smooth(t)) + rows[i+3+side]*smooth(t)
      + dy*t*(1-t)*((1-t)*slope(i) - t*slope(i+3));
  }
  const frame = face.getImageData(0, first, 1024, end-first+1);
  const p = frame.data;
  const at = (x,y) => ((y-first)*1024+x)*4;
  const mid = Math.round((lx+rx)/2);
  const ink = {
    shorekeeper: [124,105,129], qingxiao: [162,125,149], iuno: [144,116,135],
    'silver-wolf': [143,97,76], sigrika: [112,59,52], hutao: [110,61,56],
    si: [124,80,75], elyms: [130,71,74], lacrimosa: [112,68,65],
    aya: [119,78,80], lucielle: [123,64,56], anna: [193,129,107],
  }[id] || [164,115,111];
  // Same-row background skin plus the original flush measured just below
  // each glint. No mirroring of asymmetric shading, no repaint of eye pixels.
  for (const side of [1,2]) {
    const dir = side === 1 ? 1 : -1, glint = side === 1 ? lx : rx;
    const sample = at(glint+dir*6,gy+8);
    const cheek = p.slice(sample, sample+3);
    // Keep both diagonals of Mornye's triangle and the full scroll of
    // Qingxiao's jade pendant, even where they touch the cheek.
    const accessoryLimit = {
      qingxiao: y => (side===1 ? 285 : 734) + dir*clamp((y-720)/50)*27,
      mornye: y => (side===1 ? 312 : 713) + dir*Math.max(0,y-749)*.46,
      anna: () => side===1 ? 345 : 684,
    }[id];
    let i = 0;
    for (let y=first; y<=end; y++) {
      if (y>rows[i+3]) i += 3;
      const x0 = edge(i, side, y);
      const normal = Math.hypot(1, edge(i,side,y+.5) - edge(i,side,y-.5));
      const mix = smooth((y-first)/15)*smooth((end-y)/11);
      const underEar = ears && y>=ears[0] && y<=ears[1] && (id!=='denia' || side===2);
      const barrier = accessoryLimit?.(y);
      // Robust local skin colour outside the inked fringe and chin stroke.
      const base = [0,1,2].map(c => {
        const row = [];
        for (let dx=-24;dx<=24;dx+=6) {
          const k = at(mid+dx,y);
          if (p[k]>244 && p[k+1]>224 && p[k+3]>250) row.push(p[k+c]);
        }
        return row.length ? row.sort((a,b)=>a-b)[row.length>>1] : [253,240,236][c];
      });
      const span = id==='aya' || id==='si' ? 75 : 54;
      for (let x=Math.floor(x0)-180; x<=Math.ceil(x0)+180; x++) {
        const d = (x+.5-x0)*dir;
        if (d>span*normal || (d<0 && (underEar || (barrier && y>gy-28 && dir*(x-barrier)<0)))) continue;
        const j = at(x,y);
        const a = underEar ? 1 : clamp(d/normal+.5);
        const original = p[j+3]/255;
        const opacity = original + (a-original)*mix;
        const guard = smooth((Math.hypot(x-glint,(y-gy)*1.45)-6)/6);
        const patch = (1-smooth((d/normal-span*.58)/(span*.42)))*guard;
        const blend = original > .98 ? mix*patch : (opacity>0 ? mix*a/opacity : 0);
        const blush = Math.exp(-.5*(((x-glint-dir*8)/44)**2 + ((y-gy-3)/24)**2));
        const line = (underEar ? 0 : smooth((y-gy+34)/72))*clamp(2.25-d/normal);
        if (opacity>0 && blend>0) for (let c=0;c<3;c++) {
          const tint = base[c]*(1-blush) + cheek[c]*blush;
          const tone = tint*(1-line) + ink[c]*line;
          p[j+c] += (tone-p[j+c])*blend;
        }
        p[j+3] = Math.round(opacity*255);
      }
    }
  }
  face.putImageData(frame,0,first);

  // The inverse defect is a sliver of cheek on the FRONT plate. Remove
  // skin chroma only inside these small, inspected gaps between hair tips.
  const gaps = {
    iuno: [[241,608,260,654],[759,600,785,657]],
    si: [[294,653,318,701]],
    morpheus: [[308,584,351,662],[681,586,719,669]],
    shu: [[674,570,709,632]],
    cinderella: [[348,633,377,674],[680,602,721,677]],
  }[id];
  if (gaps) {
    const hair = await plate('hair');
    for (const [l,t,r,b] of gaps) {
      const patch = hair.getImageData(l,t,r-l,b-t);
      const rgba = patch.data;
      for (let i=0; i<rgba.length; i+=4) {
        const [red,green,blue] = [rgba[i],rgba[i+1],rgba[i+2]];
        const skin = Math.min(smooth((red-green-3)/12), smooth((red-148)/60), smooth((blue-green+22)/19));
        rgba[i+3] *= 1-skin;
      }
      hair.putImageData(patch,l,t);
    }
  }

  // Repair the hair underneath moving ears, rather than damping its spring.
  // All paths are in the handoff frame. Mirror just the local crescent at
  // the roots; never mirror the actual braids, earrings or loose tails.
  const both = (axis, paint) => {
    for (const flip of [false, true]) {
      back.save();
      back.globalCompositeOperation = 'source-over';
      if (flip) back.setTransform(-1,0,0,1,2*axis,0);
      paint(flip);
      back.restore();
    }
  };
  // Feather the short ends into the surrounding strands. Fill from the
  // part first covered by the ear, leaving the lower tips sharp.
  const temp = document.createElement('canvas');
  temp.width = temp.height = 1024;
  const layer = temp.getContext('2d');
  const ribbon = (path, x, end, colors) => {
    const [start,solid,fade,stop] = {
      qingxiao: [688,731,873,918], mornye: [586,665,798,818],
      sakiko: [490,520,639,710], mutsumi: [529,599,764,771],
      morpheus: [492,526,612,650],
    }[id];
    layer.clearRect(0,0,1024,1024);
    const dye = layer.createLinearGradient(x,0,end,0);
    colors.forEach((color,i) => dye.addColorStop(i/(colors.length-1),color));
    layer.fillStyle = dye;
    layer.fill(new Path2D(path));
    layer.save();
    layer.globalCompositeOperation = 'destination-in';
    const ramp = layer.createLinearGradient(0,start,0,stop);
    ramp.addColorStop(0,'#0000');
    ramp.addColorStop((solid-start)/(stop-start),'#000');
    ramp.addColorStop((fade-start)/(stop-start),'#000');
    ramp.addColorStop(1,'#0000');
    layer.fillStyle = ramp;
    layer.fillRect(0,0,1024,1024);
    layer.restore();
    if (id==='morpheus' || id==='qingxiao') back.globalCompositeOperation = 'source-atop';
    back.drawImage(temp,0,0);
  };
  if (id==='mornye') both(513, () => {
    // Original handoff contains a spare purple tassel on the rear plate.
    cut(back, 'M269 801L281 775L384 775V1024H247Q266 932 272 798Z');
    ribbon('M200 574C205 660 216 745 275 787Q286 796 302 795Q288 782 274 755Q302 789 332 789Q317 778 306 748Q318 773 360 780Q319 725 354 564Z',
      207,355,['#bdb7db00','#a8a5cc','#9089b2','#817ca0','#766f92']);
    ribbon('M207 597Q213 735 290 769Q244 718 246 672Z',
      202,275,['#b2aed400','#c5c1e1','#a8a1cc','#8c85b2']);
  });
  if (id==='qingxiao') both(510, () => {
    // Jade knot silhouettes were also baked into the dark under-hair.
    ribbon('M196 666Q260 688 365 741Q353 856 284 927Q192 845 196 666Z',
      193,365,['#2450a300','#21478e','#234690','#284c92','#31549900']);
  });
  if (id==='sakiko') both(511, () => {
    ribbon('M213 476Q212 575 217 665Q239 701 276 742Q289 700 300 592L292 483Z',
      213,302,['#909cc000','#99a8cb','#99a8cb','#b6c1dd','#a3afce','#7d89ae00']);
    ribbon('M249 488Q236 606 270 720Q251 610 260 500Z',
      247,267,['#7e90b3','#adb9d7','#a5b1d300']);
  });
  if (id==='mutsumi') both(511, () => {
    cut(back,'M246 628Q253 674 284 745L303 795L372 883H430L395 619Z');
    ribbon('M195 519Q217 680 294 754Q268 703 266 666Q281 707 327 739Q299 664 328 514Z',
      212,320,['#e2e8db00','#d3dacc','#bdc6b9','#aab3a7','#949e96']);
  });
  if (id==='morpheus') both(514, () => {
    ribbon('M182 473Q204 568 182 653L244 688L276 477Z',
      188,253,['#7c604500','#9b8068','#a78d74','#bca693','#c3ae9600']);
    ribbon('M213 496Q211 588 195 650Q224 598 224 520Z',
      206,224,['#76583b00','#816449','#bfa98c00']);
  });

  // A short tapered continuation behind a temple, restricted to the root.
  // The lower opening between the chin and the free ends stays transparent.
  const roots = {
    shorekeeper: [512,291,714,'#6e98d3','#3b5e96'],
    aemeath: [462,236,749,'#dc7d92','#945367'],
    denia: [488,270,676,'#d798b4','#875571'],
    sakiko: [511,280,662,'#a3afce','#7684a6'],
    mutsumi: [510,292,689,'#bbc6b7','#a3ad9c'],
    cartethyia: [510,281,661,'#e1bd99','#af856c'],
    iuno: [510,308,675,'#5c6698','#30325c'],
    si: [511,291,693,'#afbfac','#768974'],
    sigrika: [509,291,701,'#d4762f','#984126'],
    hutao: [510,298,704,'#7f444d','#512130'],
    'silver-wolf': [552,330,744,'#8284a4','#464866'],
    feiying: [512,280,828,'#ea8ab1','#b84a76'],
    shu: [510,307,670,'#c68b40','#715331'],
    surtr: [508,299,679,'#a12837','#691429'],
    cinderella: [524,340,685,'#668ad7','#435792'],
    elyms: [505,282,716,'#9d9ece','#626896'],
    lacrimosa: [510,297,706,'#393643','#251e2a'],
    aya: [505,294,722,'#5781bf','#334f8c'],
    lucielle: [511,345,654,'#cd9259','#945e38'],
    anna: [512,359,620,'#d19765','#a3633e'],
  }[id];
  if (roots) {
    const [axis,x,y,light,dark] = roots;
    both(axis, right => {
      back.translate(x,y);
      const tint = gradient(back,-96,26,light,dark);
      fill(back,'destination-over',tint,'M-39 -108Q-36 0 18 32Q6 9 9 -7Q19 13 46 22Q29 -16 65 -107Z');
      if (id==='lacrimosa' && right) {
        fill(back,'source-atop',gradient(back,-98,33,'#b0acbf00','#8f8c9f'),
          'M-31 -84Q-23 9 36 36L65 -62Z');
      }
    });
  }

  // Continue the existing strand tangents under hard cuts on the handoff.
  // Draw behind the source lock so its painted details stay on top.
  const onLocks = async (axis, apply) => {
    const hair = await plate('hair');
    for (const right of [false,true]) {
      hair.save();
      if (right) hair.setTransform(-1,0,0,1,axis*2,0);
      apply(hair,right);
      hair.restore();
    }
  };
  if (id==='sakiko') await onLocks(511, hair => {
    const shadow = gradient(hair,634,938,'#9ca5c8','#7680a7');
    fill(hair,'destination-over',shadow,
      'M247 596Q260 693 241 750C244 787 307 766 291 836Q336 879 287 913Q305 951 348 922L316 888L337 813L293 623Z');
    cut(hair, 'M186 608L246 608Q260 690 246 752C251 787 312 772 296 840Q321 868 297 895Q289 909 294 925Q308 946 354 927L330 993H165Z');
    // Keep the reflected edge of the S curl behind the shorter plate.
    fill(hair,'destination-over','#b3bfdc','M253 650Q256 708 249 750Q256 778 308 786L305 700Z');
  });
  if (id==='mutsumi') {
    const root = gradient(back,605,782,'#c7cfc2','#a1ab9f');
    both(511, () => {
      fill(back,'destination-over',root,'M184 534Q216 748 332 803Q290 758 289 672Q308 710 350 745L338 550Z');
      fill(back,'destination-over','#a4ad9e','M195 586Q230 738 320 775L293 628Z');
    });
  }
  if (id==='mornye') {
    await onLocks(513, hair => {
      fill(hair,'destination-over',gradient(hair,617,700,'#c5c1e1','#aaa4cc'),
        'M154 651Q238 655 284 612L269 603L202 615Z');
      // Tuck the underside into the existing outer flick.
      fill(hair,'destination-over',gradient(hair,616,684,'#c6c2e1','#a3a0c7'),
        'M155 653Q228 647 231 640Q246 674 286 685Q270 670 282 602L236 610Z');
    });
    // Restore both pointed ears behind the notch, but not the stud.
    fill(face, 'destination-over', gradient(face,668,715,'#ffe9e3','#f9d3cd'),
      'M249 675Q273 693 307 694L296 715Q263 708 249 675Z M780 676Q752 692 725 691L733 719Q766 707 780 676Z');
  }
  if (id==='cinderella') await onLocks(521, hair => {
    // The blunt nib below the last curled blue lock came from the rear
    // curl. Narrow it to the lock's own tip instead of moving the rear hair.
    cut(hair,'M236 643Q268 694 324 711Q336 727 371 739L408 726V820H194Z');
    fill(hair,'destination-over',gradient(hair,647,741,'#7191da','#405f9c'),
      'M224 629Q250 671 287 677Q294 702 336 724Q327 716 326 708Q343 736 377 746Q349 723 353 675L288 613Z');
    fill(hair,'destination-over','#7194d5','M309 682Q310 711 358 732Q344 718 340 681Z');
    fill(hair,'destination-over','#557ac2','M236 633Q242 660 271 669L292 622Z');
  });
  if (id==='anna') {
    // Remove loose brown fragments next to the studs. Close the thin
    // broken line under the chin, independently of the moving earrings.
    const hair = await plate('hair');
    cut(hair, 'M730 560L774 550L791 607H728Z M233 573L268 566L270 608H215Z');
    const edge = new Path2D('M403 673C449 704 577 703 624 673');
    face.save();
    face.globalCompositeOperation='source-over';
    face.beginPath();
    face.rect(357,674,309,38);
    face.clip();
    face.clearRect(351,674,320,41);
    face.fillStyle='#fff0e9';
    face.fill(edge);
    face.restore();
  }
}
